# Relatório da revisão de segurança do MatchVagas

Data: 12/12/2026
Escopo: todo o repositório (API NestJS, front React, Docker Compose, Nginx, CI e dependências), na versão do commit `14c3281` ("Primeira versão do MatchVagas").

## Como a revisão foi feita

1. Leitura do código de cada módulo, procurando as classes de falha do OWASP Top 10 e do OWASP API Security Top 10: autenticação, autorização, injeção, XSS, CSRF, SSRF, exposição de dados, configuração, negação de serviço e segredos.
2. **Antes de corrigir qualquer coisa**, escrevi testes de ataque automatizados (`apps/api/test/security.e2e-spec.ts`) e os rodei contra a API real, com PostgreSQL. Dos 31 testes, **6 falharam** na versão original. Essas falhas confirmaram os problemas encontrados na leitura.
3. Corrigi cada problema e escrevi testes unitários para cada correção.
4. Para o ReDoS, rodei os testes novos contra o código antigo para confirmar que o problema era real. A execução travou e foi interrompida depois de 120 segundos.
5. Rodei a suíte completa: lint, formatação, tipos, testes unitários, testes e2e com Redis e sem Redis, build e `npm audit`.

## Resumo

| # | Problema | Gravidade | Situação |
| --- | --- | --- | --- |
| 1 | ReDoS ao converter Markdown e HTML das vagas | **Alta** | Corrigido |
| 2 | Papel (admin/usuário) lido do token, sem consultar o banco | Média | Corrigido |
| 3 | Token de acesso continuava válido depois da exclusão da conta | Média | Corrigido |
| 4 | Força bruta distribuída: o limite era só por IP | Média | Corrigido |
| 5 | A API aceitava o segredo JWT de exemplo do `.env.example` | Média | Corrigido |
| 6 | Cookie de refresh forjado causava erro 500 | Baixa | Corrigido |
| 7 | Respostas com tokens podiam ser guardadas em cache | Baixa | Corrigido |
| 8 | Cadastro simultâneo com o mesmo e-mail causava erro 500 | Baixa | Corrigido |
| 9 | Redirecionamento após login aceitava `//site-externo` | Baixa | Corrigido |
| 10 | O ranking de compatibilidade carregava 500 descrições completas por requisição | Baixa | Corrigido |
| 11 | O cabeçalho `Authorization` aceitava partes extras | Informativa | Corrigido |
| 12 | Arquivo `dump.rdb` do Redis incluído na cópia do projeto | Baixa | Resolvido por você + `.gitignore` |
| 13 | Duas vulnerabilidades baixas em dependências de desenvolvimento | Baixa | Corrigido na segunda rodada (ver abaixo) |

Critério de gravidade:

- **Alta:** qualquer pessoa na internet pode derrubar o serviço ou acessar dados sem ter conta.
- **Média:** depende de uma condição extra, como ter uma conta ou um erro de configuração, mas tem impacto real.
- **Baixa:** impacto limitado, como erro 500, vazamento improvável ou ganho pequeno para o atacante.
- **Informativa:** boa prática, sem ataque prático conhecido.

---

## Problemas encontrados

### 1. ReDoS ao converter Markdown e HTML das vagas

- **Gravidade:** Alta
- **Arquivos:** `apps/api/src/common/text/markdown-to-text.ts` e `apps/api/src/common/text/html-to-text.ts`

**O que era.** Algumas expressões regulares usadas para limpar o texto das vagas tinham repetições sem limite seguidas de um caractere obrigatório, por exemplo `(\*\*|__)(.+?)\1`, `\[([^\]]+)\]\(...\)`, `<!--[\s\S]*?-->` e `<(p|div|...)\b[^>]*>`. Quando o caractere de fechamento não aparece, o motor de regex tenta todas as combinações possíveis. O tempo cresce de forma quadrática com o tamanho do texto.

**Como um ataque exploraria.** As vagas do `backend-br/vagas` e do `frontendbr/vagas` são issues do GitHub, e qualquer pessoa com conta no GitHub pode criar uma. Bastaria publicar uma issue com dezenas de milhares de `[` ou `**a` sem fechamento. Na coleta seguinte, a API passaria minutos processando esse texto. Como o Node.js executa o código em uma única thread, **a API inteira pararia de responder** durante esse tempo: login, listagem de vagas, tudo. O ataque se repetiria a cada coleta, a cada 6 horas, até a issue ser apagada.

**Confirmação.** Rodei os testes de ReDoS contra o código antigo e a execução foi interrompida depois de 120 segundos sem terminar. Com a correção, cada caso termina em poucos milissegundos.

**Correção.** Todas as repetições passaram a ter limite: links até 300 caracteres no texto e 2.048 na URL, comentários até 2.000 caracteres e atributos de tag até 500. A remoção de `**`, `__` e crases passou a ser uma substituição simples, sem grupo de captura. A busca do nome da empresa no título da issue também passou a analisar no máximo 300 caracteres.

**Testes.** `apps/api/src/common/text/redos.spec.ts`, com 14 casos. Cada conversor recebe 6 entradas maliciosas (negrito sem fechamento, colchetes, links quebrados, comentários, tags e imagens sem fechamento) e precisa terminar em menos de 500 ms. Também há testes para o extrator de skills com 280 mil caracteres e para o título de issue patológico.

### 2. Papel (admin/usuário) lido do token, sem consultar o banco

- **Gravidade:** Média
- **Arquivo:** `apps/api/src/modules/auth/jwt-auth.guard.ts`

**O que era.** O guard de autenticação validava a assinatura do JWT e usava o campo `role` que estava dentro do token. O banco não era consultado.

**Como um ataque exploraria.**
- Se um administrador fosse rebaixado, ele continuaria com poderes de admin até o token expirar (15 minutos).
- Se o segredo JWT vazasse (veja o problema 5), um atacante poderia gerar um token com `role: "admin"` para qualquer conta e acessar `POST /api/admin/ingestion/run`.

**Correção.** A cada requisição autenticada, o guard busca o usuário pelo id (`sub`) do token e usa o papel que está no banco. O custo é uma consulta por chave primária. O `sub` também passou a ser validado como UUID antes da consulta.

**Testes.**
- E2E: "não confia no papel escrito no token: o papel vem do banco". Um token assinado corretamente com `role: admin` para uma conta comum recebe `403`.
- Unitário (`guards.spec.ts`): "usa o papel salvo no banco, não o do token".

### 3. Token de acesso continuava válido depois da exclusão da conta

- **Gravidade:** Média
- **Arquivo:** `apps/api/src/modules/auth/jwt-auth.guard.ts`

**O que era.** Ao excluir a conta, os refresh tokens eram apagados, mas o access token já emitido continuava válido por até 15 minutos.

**Como um ataque exploraria.** Quem tivesse um access token de uma conta excluída, por exemplo em um computador compartilhado, continuaria acessando rotas protegidas. Ao tentar salvar um currículo, a API respondia **500** porque o usuário não existia mais. Isso gerava erro interno e ruído nos logs.

**Correção.** É a mesma do problema 2: se o usuário do token não existe, a resposta é `401`.

**Testes.**
- E2E: "invalida o token de acesso de uma conta excluída". `GET` e `PUT /api/me/resume` respondem `401` depois da exclusão.
- Unitário: "rejeita token de usuário que não existe mais".

### 4. Força bruta distribuída: o limite era só por IP

- **Gravidade:** Média
- **Arquivos:** `apps/api/src/modules/auth/auth.service.ts` e os novos `apps/api/src/modules/auth/login-attempts/*`

**O que era.** O login tinha um limite de 5 tentativas por minuto **por IP**. Não havia limite por conta.

**Como um ataque exploraria.** Com uma botnet ou uma lista de proxies, um atacante faz 5 tentativas por minuto a partir de cada IP. Com mil IPs, são 5 mil senhas por minuto contra a mesma conta.

**Correção.** Criei o `LoginAttemptsService`:
- Conta as senhas erradas **por conta**, independente do IP.
- Após 10 falhas em 15 minutos, a conta fica bloqueada até o fim da janela, **mesmo que a senha certa seja enviada**. A resposta é `429` com o cabeçalho `Retry-After`.
- Um login bem-sucedido zera o contador.
- A chave é o SHA-256 do e-mail normalizado, então o e-mail não fica salvo em texto no Redis.
- Com `REDIS_URL` definido, o contador fica no Redis e é compartilhado entre instâncias. Sem Redis, fica em memória.

Também criei o `RedisModule`, com uma única conexão compartilhada pelo rate limit e pelo bloqueio de conta. Antes, o rate limit abria a própria conexão.

**Efeito colateral conhecido.** Alguém pode errar a senha de propósito para bloquear outra pessoa por 15 minutos. A janela curta limita o impacto. O assunto está registrado em `SECURITY.md`.

**Testes.**
- E2E: "bloqueia a conta após muitas tentativas, mesmo vindas de IPs diferentes". São 10 tentativas, cada uma de um IP diferente, e depois a senha certa recebe `429` com `Retry-After`.
- Unitários (`login-attempts.service.spec.ts`, 5 casos): bloqueio no limite, e-mail com maiúsculas e espaços, isolamento entre contas, liberação depois da janela e zeragem após sucesso.
- Unitário (`auth.service.spec.ts`): "bloqueia a conta após muitas senhas erradas, mesmo com a senha certa depois".

### 5. A API aceitava o segredo JWT de exemplo do `.env.example`

- **Gravidade:** Média
- **Arquivo:** `apps/api/src/config/env.schema.ts`

**O que era.** A validação só exigia 32 caracteres. O valor de exemplo do `.env.example` (`troque-por-um-segredo-aleatorio-com-pelo-menos-32-caracteres`) tem mais que isso e era aceito.

**Como um ataque exploraria.** Se alguém subisse o projeto sem trocar o segredo, qualquer pessoa que lesse o repositório público poderia assinar tokens válidos para qualquer conta. Antes da correção 2, isso incluía tokens de administrador.

**Correção.** A API não inicia se o segredo:
- contiver `troque`, `changeme`, `exemplo` ou `example`;
- tiver menos de 10 caracteres diferentes (por exemplo, `aaaa…`);
- tiver menos de 32 caracteres.

A mensagem de erro informa qual variável está errada, mas não mostra o valor.

**Testes.** `apps/api/src/config/env.schema.spec.ts`, com 7 casos: configuração válida, segredo curto, segredo de exemplo, segredo com pouca variedade, banco que não é PostgreSQL, variáveis vazias tratadas como ausentes e ausência do segredo na mensagem de erro.

> Confira o seu `.env`: se o `JWT_ACCESS_SECRET` ainda for o valor de exemplo, a API não vai iniciar depois desta atualização. Gere um segredo novo com `node -e "console.log(require('crypto').randomBytes(48).toString('base64url'))"`.

### 6. Cookie de refresh forjado causava erro 500

- **Gravidade:** Baixa
- **Arquivo:** `apps/api/src/modules/auth/token.service.ts`

**O que era.** O formato do refresh token era validado com `[0-9a-f-]{36}`, que aceita `000000000000000000000000000000000000`. Esse valor não é um UUID, e o PostgreSQL rejeitava a consulta com erro.

**Como um ataque exploraria.** Um cookie forjado gerava um erro 500 e um log de erro com stack trace a cada requisição. Isso servia para encher os logs, esconder ataques reais no meio do ruído e sondar o comportamento interno.

**Correção.** A validação passou a usar o formato exato de UUID v4. O `sub` do JWT também é validado como UUID.

**Testes.**
- E2E: 3 cookies adulterados (texto qualquer, id com zeros, `' OR 1=1 --`) e um token com id real e segredo trocado. Todos recebem `401`.
- Unitários (`token.service.spec.ts`): 6 formatos inválidos de token opaco, `sub` com SQL injection, outro emissor e algoritmo HS512.

### 7. Respostas com tokens podiam ser guardadas em cache

- **Gravidade:** Baixa
- **Arquivo:** `apps/api/src/setup-app.ts`

**O que era.** As respostas de login, cadastro, refresh e dados pessoais não tinham `Cache-Control`.

**Como um ataque exploraria.** Em um computador compartilhado ou atrás de um proxy mal configurado, o access token e os dados do currículo poderiam ficar em cache e ser lidos por outra pessoa.

**Correção.** Todas as respostas da API passaram a ter `Cache-Control: no-store`.

**Teste.** E2E: "impede cache de respostas com tokens".

### 8. Cadastro simultâneo com o mesmo e-mail causava erro 500

- **Gravidade:** Baixa
- **Arquivo:** `apps/api/src/modules/auth/auth.service.ts`

**O que era.** O cadastro verificava se o e-mail existia e depois inseria o registro. Duas requisições simultâneas passavam pela verificação, e a segunda falhava na restrição `UNIQUE` do banco com erro 500.

**Correção.** O erro de violação de unicidade do PostgreSQL (código `23505`) passou a virar `409 E-mail já cadastrado`.

**Teste.** Unitário: "converte cadastro simultâneo com o mesmo e-mail em 409".

### 9. Redirecionamento após login aceitava `//site-externo`

- **Gravidade:** Baixa
- **Arquivos:** `apps/web/src/pages/AuthPages.tsx` e `apps/web/src/lib/format.ts`

**O que era.** Depois do login, o front redirecionava para o caminho guardado em `location.state.from` se ele começasse com `/`. O valor `//evil.com` também começa com `/`, e navegadores o interpretam como outro site.

**Como um ataque exploraria.** Hoje esse valor só é definido pelo próprio app, então a exploração não é direta. Mas qualquer mudança futura que leve esse valor para a URL abriria um redirecionamento para uma página falsa de login.

**Correção.** A função `safeRedirectPath` só aceita caminhos internos: começam com uma barra, não têm uma segunda barra ou contrabarra logo depois e não têm espaços.

**Teste.** `apps/web/src/lib/format.test.ts`, com 8 casos: `//evil.com`, `/\evil.com`, `https://…`, `javascript:`, valores que não são texto e caminhos válidos.

### 10. O ranking de compatibilidade carregava 500 descrições completas

- **Gravidade:** Baixa (desempenho e abuso de recursos)
- **Arquivos:** `apps/api/src/modules/jobs/jobs.service.ts` e `apps/api/src/modules/matching/matching.service.ts`

**O que era.** `GET /api/me/matches` buscava até 500 vagas com todas as colunas, incluindo a descrição, que pode ter até 20 mil caracteres. Eram até cerca de 10 MB lidos do banco por requisição, só para descartar a descrição depois.

**Como um ataque exploraria.** Um usuário autenticado podia chamar essa rota repetidamente, dentro do limite de 120 por minuto, e sobrecarregar o banco e a memória.

**Correção.** A consulta passou a selecionar só as colunas do resumo.

**Teste.** Os testes e2e de compatibilidade já existentes continuam passando com o mesmo resultado.

### 11. O cabeçalho `Authorization` aceitava partes extras

- **Gravidade:** Informativa
- **Arquivo:** `apps/api/src/modules/auth/jwt-auth.guard.ts`

`Bearer token lixo` era aceito, porque o resto era ignorado. Agora o cabeçalho precisa ter exatamente duas partes.

**Teste.** Unitário: 6 formatos inválidos de `Authorization`.

### 12. Arquivo `dump.rdb` do Redis na cópia do projeto

- **Gravidade:** Baixa

O erro foi meu. Iniciei o Redis de testes dentro de `apps/api`, e ele gravou o arquivo `dump.rdb` nessa pasta, que entrou na cópia enviada para o seu computador. O arquivo só tinha contadores de rate limit do ambiente de teste, sem senhas ou dados pessoais. Você removeu o arquivo e incluiu `*.rdb` no `.gitignore`. Conferi o histórico do Git: ele não aparece em nenhum commit. Agora o Redis de testes roda fora do projeto e sem persistência.

### 13. Vulnerabilidades em dependências

- **Gravidade:** Baixa

O `npm audit` aponta 2 vulnerabilidades de gravidade baixa em `minimatch`, usado pelo `@nestjs/cli`, que é ferramenta de desenvolvimento. Elas não entram na imagem de produção e ainda não têm correção publicada. As dependências de produção têm **0 vulnerabilidades**. O CI falha se surgir uma vulnerabilidade moderada ou maior em produção, ou alta em desenvolvimento, e o Dependabot abre PRs semanais.

---

## O que foi verificado e estava correto

| Área | O que conferi | Como |
| --- | --- | --- |
| SQL injection | Todas as consultas usam parâmetros do TypeORM. Os curingas `%` e `_` do `ILIKE` são escapados. Enums e UUIDs são validados antes do banco. | 4 payloads e2e (`' OR '1'='1`, `DROP TABLE`, `UNION SELECT`, `\`), conferindo que a tabela continua intacta |
| Injeção de operadores (estilo NoSQL) | `{"$ne": null}` e arrays no lugar do e-mail são rejeitados pela validação | 3 casos e2e |
| Poluição de protótipo | `__proto__` no corpo não altera o papel nem o `Object.prototype` | 1 caso e2e |
| Mass assignment | Campos extras, como `role` no cadastro e `userId` no currículo, são rejeitados com `400` | E2E |
| XSS | O back salva texto puro. O front não usa `dangerouslySetInnerHTML`, renderiza HTML malicioso como texto e não cria link para `javascript:` | 1 caso e2e e 3 testes no front |
| IDOR | Nenhuma rota de dados pessoais recebe id de usuário: tudo vem da sessão. Uma pessoa não consegue ler, apagar nem sobrescrever o currículo de outra. | 2 casos e2e |
| Senhas | Argon2id com 19 MiB, 2 iterações e paralelismo 1 (recomendação da OWASP). Só o hash é salvo, e ele nunca aparece nas respostas. | Unitário e e2e |
| Enumeração no login | Mesma mensagem e mesmo tempo (hash fictício) para e-mail inexistente e senha errada | E2E |
| JWT | Algoritmo fixo HS256 (`alg: none` e HS512 rejeitados), `issuer`, `audience` e expiração verificados | 4 casos e2e e 3 unitários |
| Refresh token | Opaco, 256 bits, salvo como hash, comparação em tempo constante, rotação e revogação da família ao detectar reuso | E2E e unitários |
| Cookies | `HttpOnly`, `SameSite=Strict`, `Path=/api/auth` e `Secure` em produção | E2E |
| CSRF | Verificação de `Origin` em refresh e logout, com rejeição de `null`, URLs inválidas e domínios parecidos (`localhost:5173.evil.com`) | E2E e 7 unitários |
| CORS | Só origens da lista recebem `Access-Control-Allow-Origin` | E2E |
| Cabeçalhos | Helmet (CSP, `nosniff`, `X-Frame-Options`), sem `X-Powered-By`; CSP restritiva no Nginx | E2E |
| Erros | JSON malformado recebe `400`, corpo acima de 100 KB recebe `413`, e erros inesperados não mostram detalhes nem stack trace | 2 casos e2e e 4 unitários |
| Logs | `Authorization`, `Cookie` e `Set-Cookie` são ocultados. `X-Request-Id` só é aceito se for seguro. | E2E |
| Swagger | Desativado em produção | E2E |
| SSRF na coleta | URLs fixas no código, só HTTPS, redirecionamentos bloqueados, timeout de 15 s e limite de 10 MB | Leitura do código |
| Dados das fontes | Validados com Zod; links que não sejam http(s) são descartados | Unitário |
| Segredos no Git | O `.env` não está versionado e não há chaves, `.pem` nem `.rdb` no histórico | `git ls-files` e `git log --all` na sua pasta |
| Contêineres | Usuário sem privilégios, sistema de arquivos somente leitura na API, `no-new-privileges`, Postgres e Redis sem portas expostas | Leitura do `docker-compose.yml` e dos Dockerfiles |
| CI | Permissões mínimas (`contents: read`) | Leitura do workflow |

---

## Todos os testes adicionados nesta revisão

### API: testes e2e de segurança (novo arquivo `apps/api/test/security.e2e-spec.ts`, 31 testes)

**Tokens de acesso forjados**
1. Rejeita token com algoritmo `none`.
2. Rejeita token assinado com outro segredo.
3. Rejeita token expirado ou de outra audiência.
4. Não confia no papel escrito no token: o papel vem do banco.
5. Invalida o token de acesso de uma conta excluída.

**Refresh token**
6. a 8. Rejeitam 3 cookies adulterados.
9. Rejeita token com id válido e segredo trocado.

**Injeção**
10. a 13. Tratam 4 payloads de SQL injection na busca como texto literal.
14. a 16. Rejeitam 3 e-mails maliciosos no login.
17. Rejeita poluição de protótipo no corpo.
18. Rejeita parâmetros duplicados ou com tipo errado.

**XSS e conteúdo armazenado**
19. Devolve o currículo como texto, sem interpretar HTML.
20. Aceita caracteres nulos sem erro 500.

**Controle de acesso (IDOR)**
21. Uma pessoa nunca vê nem altera o currículo de outra.
22. Ignora `userId` enviado no corpo.

**Força bruta**
23. Bloqueia a conta após muitas tentativas, mesmo vindas de IPs diferentes.

**CORS, cabeçalhos e respostas**
24. Não libera CORS para origens desconhecidas.
25. Envia cabeçalhos de segurança e não revela a tecnologia.
26. Impede cache de respostas com tokens.
27. Nunca devolve hash de senha ou dados internos.
28. Responde 400 para JSON malformado, sem stack trace.
29. Responde 413 para corpos grandes demais.
30. Não expõe a rota de documentação fora do desenvolvimento.
31. Não aceita `X-Request-Id` malicioso.

### API: testes unitários novos

| Arquivo | Testes | O que cobrem |
| --- | --- | --- |
| `src/modules/auth/guards.spec.ts` (novo) | 19 | JwtAuthGuard (rotas públicas, 6 cabeçalhos inválidos, papel do banco, usuário removido), RolesGuard (3) e OriginGuard (7 origens) |
| `src/modules/auth/token.service.spec.ts` (novo) | 12 | Assinatura e validação, 3 tokens adulterados, entropia e unicidade, 6 formatos inválidos de token opaco, comparação em tempo constante |
| `src/modules/auth/login-attempts/login-attempts.service.spec.ts` (novo) | 5 | Bloqueio, normalização do e-mail, isolamento entre contas, expiração e zeragem |
| `src/common/filters/all-exceptions.filter.spec.ts` (novo) | 4 | Erro inesperado sem detalhes, mensagens de validação, status HTTP e `Retry-After` |
| `src/config/env.schema.spec.ts` (novo) | 7 | Segredo curto, de exemplo e com pouca variedade; banco inválido; variáveis vazias; segredo fora da mensagem de erro |
| `src/common/text/redos.spec.ts` (novo) | 14 | Entradas maliciosas no Markdown, no HTML, no extrator de skills e no título de issue |
| `src/modules/auth/auth.service.spec.ts` (ampliado) | +2 | Cadastro simultâneo e bloqueio de conta |

### Front-end: testes novos

| Arquivo | Testes | O que cobrem |
| --- | --- | --- |
| `src/lib/format.test.ts` (ampliado) | +8 | Redirecionamento aberto |
| `src/components/JobCard.test.tsx` (novo) | 1 | Título e empresa com HTML malicioso renderizados como texto |
| `src/pages/JobDetailPage.test.tsx` (novo) | 2 | Sem link para `javascript:`; link externo com `target="_blank"` e `rel="noopener noreferrer"` |

### Totais

| Suíte | Antes | Depois |
| --- | --- | --- |
| API, unitários | 38 | 101 |
| API, e2e | 18 | 49 |
| Front-end | 12 | 23 |
| **Total** | **68** | **173** |

Todos passam. Lint, formatação, checagem de tipos e build também estão sem erros. Os testes e2e foram executados duas vezes: com Redis, como em produção, e sem Redis, com armazenamento em memória.

## Outras mudanças

- **CI** (`.github/workflows/ci.yml`): os testes e2e rodam com Redis (`REDIS_URL`) e depois sem Redis. A auditoria de dependências ficou mais rígida para produção (moderada) e passou a incluir desenvolvimento (alta).
- **Testes e2e**: `TRUST_PROXY=true` simula o Nginx na frente da API. O Redis de teste é limpo entre os testes.
- **README**: tabela de segurança atualizada, nota sobre `docker-compose` com hífen no Docker Desktop do Windows e lista de testes.
- **SECURITY.md** (novo): como relatar vulnerabilidades, modelo de ameaças e limitações conhecidas.

## O que não foi testado e próximos passos recomendados (primeira rodada)

Todos os itens desta lista foram resolvidos na segunda rodada, descrita a seguir.

---

# Segunda rodada: correção de todo o resto

Data: 12/12/2026. Pedido: corrigir tudo o que ficou na lista de próximos passos e nas limitações conhecidas.

## Resumo

| # | Item pendente | Gravidade original | Situação |
| --- | --- | --- | --- |
| 14 | Enumeração de contas pelo cadastro (`409` para e-mail existente) | Baixa | Corrigido com confirmação de e-mail |
| 15 | Sem recuperação de senha | Funcionalidade | Implementado |
| 16 | Sem verificação em duas etapas | Funcionalidade | Implementado (TOTP + códigos de recuperação) |
| 17 | O bloqueio por conta podia ser usado para impedir o dono de entrar | Baixa | Corrigido com cookie de dispositivo confiável |
| 18 | Tokens de acesso continuavam válidos depois de trocar a senha | Média | Corrigido (só existia porque agora dá para trocar a senha) |
| 19 | GitHub Actions referenciadas por tag | Baixa | Fixadas por SHA |
| 20 | Sem varredura de segredos | Informativa | gitleaks no CI |
| 21 | Sem teste dinâmico da aplicação no ar | Informativa | OWASP ZAP baseline no CI |
| 22 | Vulnerabilidades em dependências de desenvolvimento | Baixa (uma delas **Alta**, ver abaixo) | Corrigido: `npm audit` com 0 vulnerabilidades |
| 23 | Segredos fracos no seu `.env` local | Média | `JWT_ACCESS_SECRET` trocado; `POSTGRES_PASSWORD` depende de um passo seu |

## 14. Confirmação de e-mail e fim da enumeração no cadastro

- **Problema:** `POST /api/auth/register` respondia `409` quando o e-mail já existia. Com isso, qualquer pessoa descobria quem tinha conta, o que ajuda phishing e credential stuffing.
- **Como seria explorado:** um script tenta cadastrar uma lista de e-mails e anota quais respondem `409`.
- **Correção:**
  - O cadastro responde sempre `202` com a mesma mensagem e não abre sessão.
  - E-mail novo: a conta é criada e recebe um link de confirmação (24 horas, uso único).
  - E-mail já cadastrado e confirmado: o dono recebe um aviso de tentativa de cadastro, com o link de recuperação de senha.
  - E-mail cadastrado mas não confirmado: o link de confirmação é reenviado.
  - O hash da senha é calculado nos três casos, para aproximar o tempo de resposta.
  - O login só funciona com o e-mail confirmado. A resposta `403 EMAIL_NOT_VERIFIED` só aparece depois que a senha é conferida, então não revela nada a quem não sabe a senha.
  - As contas que já existiam no banco foram marcadas como confirmadas pela migration, para ninguém ficar trancado para fora.
- **Arquivos:** `account.service.ts`, `account.controller.ts`, `email-tokens/*`, `mail/*`, migration `1765584000000-account-security.ts`.
- **Testes:** `auth.e2e-spec.ts` ("cadastra sem iniciar sessão…", "não revela se o e-mail já está cadastrado"), `account.e2e-spec.ts` (link de outra finalidade, link antigo invalidado, link expirado, reenvio para e-mail inexistente), `account.service.spec.ts` (cadastro simultâneo, e-mail existente).

## 15. Recuperação de senha

- `POST /api/auth/forgot-password` responde sempre `202`.
- O link vale 30 minutos e uma única vez, e pedir outro invalida o anterior.
- No banco fica só o hash SHA-256 do token. Um vazamento do banco não dá acesso aos links.
- Os links são montados com `APP_URL`, nunca com o cabeçalho `Host`. Isso impede o ataque de *host header poisoning*, em que o atacante faz o link do e-mail apontar para o site dele.
- Ao redefinir: todas as sessões são encerradas, o bloqueio da conta é zerado, o e-mail passa a contar como confirmado (a pessoa provou que o recebe) e um aviso "sua senha foi alterada" é enviado.
- No máximo 5 e-mails por hora para o mesmo endereço, para que o formulário não vire ferramenta de spam.
- O front tira o token da barra de endereço assim que a página abre, para ele não ficar no histórico nem vazar em capturas de tela.
- **Testes:** `account.e2e-spec.ts` ("não revela se o e-mail existe", "troca a senha uma única vez e derruba todas as sessões antigas", "desbloqueia a conta depois da redefinição", "limita a quantidade de e-mails…"), `AuthPages.test.tsx`.

## 16. Verificação em duas etapas (TOTP)

- Compatível com Google Authenticator, Aegis, 1Password e afins (RFC 6238, 6 dígitos, 30 segundos, tolerância de 1 período).
- O segredo é gravado criptografado com AES-256-GCM, com a chave `TOTP_ENCRYPTION_KEY` (nova variável obrigatória) e o id do usuário como dado associado. Copiar o segredo cifrado para outra conta não funciona.
- Cada código só pode ser usado uma vez: o último período usado fica salvo e a atualização é condicional no banco, então duas requisições simultâneas com o mesmo código não passam juntas.
- 10 códigos de recuperação de uso único, guardados como hash e mostrados uma única vez.
- Ativar exige a senha e um código válido. Desativar exige a senha e um código. Os dois enviam aviso por e-mail.
- No login, a senha certa devolve um desafio (JWT com audiência própria, 5 minutos) em vez da sessão. O desafio não funciona como token de acesso.
- Códigos errados contam para o bloqueio da conta, igual a senhas erradas.
- O QR code é gerado no navegador (biblioteca `qrcode`), sem mandar o segredo para nenhum serviço externo.
- **Testes:** `account.e2e-spec.ts` ("guarda o segredo criptografado no banco", "exige o segundo fator no login e bloqueia reuso do mesmo código", "aceita cada código de recuperação uma única vez", "exige senha e código para desativar"), `token.service.spec.ts` ("separa tokens de acesso e desafios de 2FA"), `SecurityPage.test.tsx`.

## 17. Bloqueio de conta usado contra o próprio dono

- **Problema:** depois de 10 senhas erradas, a conta ficava bloqueada por 15 minutos para todo mundo. Um atacante podia repetir isso e impedir a vítima de entrar.
- **Correção:** quem entra com sucesso recebe o cookie `rv_device` (`HttpOnly`, `SameSite=Strict`, 180 dias), assinado com HMAC-SHA256 e ligado ao e-mail. Com ele o bloqueio não se aplica. O atacante, que não tem esse cookie, continua bloqueado.
- **Testes:** `account.e2e-spec.ts` ("deixa o dono entrar durante um ataque de força bruta à conta", que também testa um cookie forjado), `login-attempts.service.spec.ts`.

## 18. Tokens de acesso depois de trocar a senha

- **Problema encontrado durante a implementação:** com troca e redefinição de senha, um access token roubado continuaria valendo até expirar (15 minutos) mesmo depois de a vítima trocar a senha.
- **Primeira tentativa e erro:** comparar a data de emissão do token (`iat`, em segundos) com a data da troca. O teste e2e mostrou que um token emitido no mesmo segundo da troca continuava válido.
- **Correção:** o token carrega a versão da senha (`pwv`, a data da última troca em milissegundos) e o guard exige que ela seja igual à do banco. Tokens sem `pwv` são recusados.
- **Testes:** `guards.spec.ts` ("rejeita token emitido antes da última troca de senha"), `token.service.spec.ts`, `account.e2e-spec.ts`.

## 19 a 21. CI: Actions por SHA, gitleaks e OWASP ZAP

- Todas as Actions usam o SHA do commit, com a versão em comentário: `actions/checkout` v7.0.1, `actions/setup-node` v7.2.0, `zaproxy/action-baseline` v0.15.0. Uma tag pode ser movida para um código malicioso; um SHA não.
- **gitleaks v8.30.1** roda em todo o histórico do Git. O arquivo `.gitleaks.toml` libera apenas os arquivos de teste e o `.env.example`, que têm senhas fictícias. Rodei o gitleaks aqui: o histórico e o código atual ficam limpos, e um token do GitHub de verdade colocado no código continua sendo detectado.
- **OWASP ZAP baseline:** o CI gera um `.env` descartável, sobe a aplicação completa com Docker Compose e roda o ZAP contra `http://localhost:8080`. O relatório fica como artefato da execução.

## 22. Dependências e um erro meu

- As duas vulnerabilidades baixas de desenvolvimento foram resolvidas atualizando o `@nestjs/cli` para 12.0.15 e forçando o `minimatch` 11.0.12 ou superior (`overrides` no `package.json`).
- **Erro meu na rodada anterior:** o `npm audit fix` que rodei rebaixou o `@nestjs/cli` para 12.0.13, que trazia uma versão do `minimatch` com vulnerabilidade **alta** (ReDoS). É uma dependência só de desenvolvimento, não vai para a imagem de produção, mas o passo `npm audit --audit-level=high` do CI teria falhado. Agora `npm audit` mostra 0 vulnerabilidades.

## 23. Seu `.env`

- `JWT_ACCESS_SECRET` foi trocado por um valor aleatório. Como consequência, quem estava logado precisa entrar de novo.
- `TOTP_ENCRYPTION_KEY` foi adicionada com um valor aleatório de 32 bytes. Sem ela o Docker Compose não sobe. **Não perca essa chave:** sem ela, quem ativou o 2FA não consegue mais entrar.
- `POSTGRES_PASSWORD` continua fraca. Não troquei porque o banco já foi criado com ela e mudar só o `.env` quebraria a conexão. Os passos estão na mensagem que acompanha este relatório e no README.
- Nenhum valor secreto foi exibido: os scripts que mexeram no arquivo só mostravam "ok" ou "falhou".

## Testes da segunda rodada

| Arquivo | Testes | O que cobre |
| --- | --- | --- |
| `apps/api/test/account.e2e-spec.ts` (novo) | 14 | Confirmação de e-mail, redefinição e troca de senha, anti-spam de e-mail, dispositivo confiável e cookie forjado, 2FA completo |
| `apps/api/test/auth.e2e-spec.ts` (reescrito) | 10 | Cadastro sem enumeração e sem sessão, login só com e-mail confirmado |
| `apps/api/src/modules/auth/account.service.spec.ts` (novo) | 7 | Regras de cadastro, redefinição, troca de senha e exclusão |
| `apps/api/src/modules/auth/auth.service.spec.ts` (reescrito) | 8 | Login, desafio 2FA, e-mail não confirmado, rotação de tokens |
| `token.service.spec.ts`, `guards.spec.ts`, `login-attempts.service.spec.ts`, `env.schema.spec.ts` (ampliados) | +6 | Versão da senha no token, desafio 2FA separado, dispositivo confiável, chave do 2FA e SMTP obrigatórios |
| `apps/web/src/pages/AuthPages.test.tsx` (novo) | 7 | Cadastro, reenvio de confirmação, login com 2FA, token removido da URL, token malformado, recuperação de senha |
| `apps/web/src/pages/SecurityPage.test.tsx` (novo) | 3 | Ativar 2FA com QR code local, desativar, trocar senha |
| `apps/web/src/api/client.test.ts` (ampliado) | +2 | Código de erro da API |

| Suíte | Primeira rodada | Agora |
| --- | --- | --- |
| API, unitários | 101 | 114 |
| API, e2e | 49 | 63 |
| Front-end | 23 | 35 |
| **Total** | **173** | **212** |

Todos passam, com os e2e rodados com Redis e sem Redis. Lint, formatação, tipos, build e `npm audit` sem erros.

## O que ainda não foi testado

- **Docker e CI:** meu ambiente não tem Docker, então não construí as imagens nem rodei o Mailpit, o ZAP ou o job do gitleaks no GitHub Actions. O gitleaks eu rodei direto, sem Docker. A primeira execução real será no GitHub depois do seu push, ou no seu Docker Desktop.
- **Envio por SMTP real:** os testes usam uma caixa de e-mail em memória. O Mailpit valida o envio local; em produção é preciso configurar `SMTP_URL`.
- **ZAP ativo:** o CI roda o modo baseline, que só observa as respostas. Uma varredura ativa e autenticada fica como próximo passo.
