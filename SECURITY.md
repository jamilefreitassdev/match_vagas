# Segurança

## Como relatar uma vulnerabilidade

Não abra uma issue pública. Use a aba **Security → Report a vulnerability** do repositório no GitHub para enviar o relato de forma privada.

## Modelo de ameaças

| Ativo | Ameaça | Controles |
| --- | --- | --- |
| Contas | Força bruta, credential stuffing, enumeração | Argon2id; rate limit por IP; bloqueio de 15 min por conta após 10 falhas (senha ou código 2FA); cookie de dispositivo confiável para que o bloqueio não impeça o dono de entrar; mesma resposta e mesmo tempo para e-mail inexistente e senha errada; cadastro e recuperação sempre respondem `202`; 2FA opcional com TOTP |
| Recuperação de conta | Tomada de conta pelo link de e-mail | Tokens aleatórios de 256 bits, guardados como hash, de uso único e com validade curta; links montados com `APP_URL`; redefinir a senha encerra todas as sessões e avisa por e-mail |
| Sessões | Roubo de token, sequestro de sessão | Access token curto e só em memória; refresh token opaco, `HttpOnly`, `SameSite=Strict`, com hash no banco, rotação e revogação da família ao detectar reuso |
| Autorização | Escalada de privilégio, IDOR | Papel lido do banco a cada requisição; rotas de currículo e compatibilidade usam apenas o id da sessão; corpo com campos extras é rejeitado |
| Banco de dados | SQL injection | Consultas parametrizadas; curingas do `LIKE` escapados; validação de tipos e enums antes de chegar ao banco |
| Navegador | XSS, clickjacking, CSRF, redirecionamento aberto | Conteúdo externo convertido em texto; nada de `dangerouslySetInnerHTML`; CSP restritiva; `X-Frame-Options: DENY`; verificação de `Origin`; redirecionamento só para caminhos internos |
| Disponibilidade | Payloads grandes, ReDoS, abuso da API | Corpo limitado a 100 KB; regex com repetições limitadas e testadas; paginação com teto; rate limit |
| Coleta de vagas | SSRF, conteúdo malicioso das fontes | URLs fixas no código, HTTPS obrigatório, redirecionamentos bloqueados, timeout e limite de tamanho; respostas validadas com Zod; links que não sejam http(s) descartados |
| Segredos | Vazamento ou valor fraco | Segredos só por variável de ambiente; `.env` fora do Git; a API não inicia com segredo curto ou de exemplo; segredo do 2FA criptografado com AES-256-GCM; logs ocultam `Authorization` e cookies; gitleaks no CI |
| Cadeia de suprimentos | Action ou dependência comprometida | GitHub Actions fixadas por SHA; `npm audit` no CI; Dependabot |

## Ataques cobertos por testes automatizados

Arquivo `apps/api/test/security.e2e-spec.ts`, executado contra a API real com PostgreSQL:

- JWT com `alg: none`, assinado com outro segredo, expirado, com outra audiência e com papel `admin` forjado.
- Token de acesso de conta já excluída.
- Cookie de refresh malformado, com id inexistente ou com segredo trocado.
- SQL injection na busca (`' OR '1'='1`, `DROP TABLE`, `UNION SELECT`).
- Operadores no lugar de valores (`{"$ne": null}`), arrays e poluição de protótipo (`__proto__`).
- Parâmetros duplicados ou com tipo errado.
- XSS armazenado no currículo e caractere nulo.
- IDOR: uma pessoa tentando ler, apagar ou sobrescrever o currículo de outra.
- Força bruta distribuída em vários IPs contra a mesma conta.
- CORS para origem não autorizada, cabeçalhos de segurança e `Cache-Control: no-store`.
- JSON malformado, corpo acima do limite e `X-Request-Id` malicioso.
- Ausência de hash de senha e detalhes internos nas respostas.

Arquivo `apps/api/test/account.e2e-spec.ts`:

- Link de confirmação e de redefinição usados duas vezes, adulterados ou de outra finalidade.
- Token de acesso emitido antes de uma troca ou redefinição de senha.
- Reuso do mesmo código TOTP, código de recuperação usado duas vezes, desafio do 2FA usado como token de acesso.
- Segredo do 2FA gravado em texto puro (o teste lê a coluna direto do banco).
- Bloqueio de conta contornado pelo dono com o cookie de dispositivo confiável, e cookie de dispositivo forjado.

Além disso, o CI roda o OWASP ZAP (baseline) contra a aplicação completa no Docker Compose e o gitleaks em todo o histórico do Git.

Testes unitários complementares cobrem os guards, a validação de tokens, o bloqueio de conta, o filtro de exceções, a validação das variáveis de ambiente e a resistência das regex a ReDoS. No front, há testes para links externos perigosos, redirecionamento aberto e renderização de HTML malicioso como texto.

## Limitações conhecidas

- O tempo de resposta do cadastro pode ser um pouco diferente para e-mails novos e já cadastrados, porque só o primeiro grava no banco. O hash da senha roda nos dois casos para reduzir essa diferença, e o rate limit dificulta medições em massa.
- O cookie de dispositivo confiável é emitido para o navegador em que o login deu certo. Quem nunca entrou naquele navegador continua sujeito ao bloqueio de 15 minutos.
- Os e-mails são enviados em segundo plano. Se o servidor SMTP estiver fora do ar, o envio falha e fica registrado no log; a pessoa pode pedir o reenvio.
- O OWASP ZAP roda em modo baseline (passivo). Uma varredura ativa autenticada ainda não faz parte do CI.
