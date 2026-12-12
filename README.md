# MatchVagas

Monitor de vagas de tecnologia que reúne oportunidades de várias fontes públicas, filtra por stack e calcula o quanto cada vaga combina com o seu currículo.

A compatibilidade é calculada de forma determinística (sem LLM): o sistema identifica as tecnologias do currículo e da vaga, separa requisitos de diferenciais e considera a senioridade. O resultado é explicável: você vê o que já tem e o que falta.

![Lista de vagas](docs/screenshots/vagas.png)

| Vagas para você | Detalhe da vaga |
| --- | --- |
| ![Compatibilidade](docs/screenshots/compatibilidade.png) | ![Detalhe](docs/screenshots/detalhe.png) |

## Funcionalidades

- Coleta periódica de vagas em APIs públicas (Remotive, Arbeitnow e os repositórios de vagas [backend-br](https://github.com/backend-br/vagas) e [frontendbr](https://github.com/frontendbr/vagas) no GitHub).
- Extração de tecnologias e senioridade do texto da vaga, com distinção entre requisitos e diferenciais.
- Busca e filtros por stack, senioridade, trabalho remoto e texto.
- Cadastro de currículo (texto) com detecção automática de skills e opção de completar a lista manualmente.
- Ranking de vagas por compatibilidade e explicação por vaga: skills que você tem, requisitos que faltam e diferenciais.
- Conta de usuário com sessão segura e possibilidade de apagar o currículo a qualquer momento.

## Stack

| Camada | Tecnologias |
| --- | --- |
| Front-end | React 19, TypeScript, Vite, React Router, TanStack Query |
| API | Node.js, NestJS 12, TypeScript, TypeORM, class-validator, Zod |
| Dados | PostgreSQL 17 (arrays com índice GIN), Redis 8 (rate limiting distribuído) |
| Qualidade | Vitest, Supertest, Testing Library, Oxlint, Prettier |
| Infra | Docker, Docker Compose, Nginx, GitHub Actions, Dependabot |

## Arquitetura

```mermaid
flowchart LR
  subgraph Fontes públicas
    R[Remotive API]
    A[Arbeitnow API]
    G[GitHub Issues<br/>backend-br / frontendbr]
  end

  Web[React SPA] -->|/api| Nginx
  Nginx --> API[NestJS API]
  API --> PG[(PostgreSQL)]
  API --> RD[(Redis)]
  Cron[Agendador] --> Ingestion
  subgraph API
    Auth[Auth]
    Jobs[Jobs]
    Resumes[Resumes]
    Matching[Matching]
    Ingestion[Ingestion]
    Skills[Skills]
  end
  Ingestion --> R & A & G
```

A API é organizada em módulos por domínio, cada um com controller (HTTP), service (regras de negócio) e entidades (persistência):

```
apps/
├── api/src
│   ├── config/          validação das variáveis de ambiente (Zod)
│   ├── common/          filtro de exceções, cliente HTTP, rate limit com Redis, utilitários de texto
│   ├── database/        opções do TypeORM e migrations
│   ├── modules/
│   │   ├── auth/        cadastro, login, JWT, refresh token com rotação, guards
│   │   ├── users/
│   │   ├── skills/      catálogo de tecnologias e extrator
│   │   ├── jobs/        listagem e filtros
│   │   ├── ingestion/   fontes de vagas (Strategy) e coleta agendada
│   │   ├── resumes/
│   │   └── matching/    cálculo de compatibilidade
│   └── cli/             scripts: coleta manual, dados de demonstração, promover admin
└── web/src
    ├── api/             cliente HTTP com renovação automática de sessão
    ├── auth/            contexto de autenticação e rotas protegidas
    ├── components/
    └── pages/
```

Decisões de design:

- **Fontes de vagas como Strategy.** Cada fonte implementa `JobSource`. Para adicionar uma nova basta criar a classe e registrá-la no `IngestionModule`; o restante do pipeline (normalização, extração de skills, upsert) não muda.
- **Cálculo de compatibilidade isolado** em `MatchCalculator`, uma classe pura sem dependências de banco, fácil de testar e de evoluir.
- **Dados externos são tratados como não confiáveis.** As respostas das APIs passam por schemas Zod, URLs que não sejam http(s) são descartadas e o HTML é convertido em texto puro antes de ser salvo.

## Como a compatibilidade é calculada

1. As tecnologias são extraídas com um catálogo de aproximadamente 80 skills e seus sinônimos (`Node.js`, `nodejs`, `node` → `nodejs`). Termos ambíguos como `REST`, `Express`, `Spring` e `SOLID` só contam quando escritos com a grafia técnica.
2. Na vaga, skills do título e da seção de requisitos são **obrigatórias** (peso 1). Skills que aparecem depois de "Diferenciais", "Desejável" ou "Nice to have" são **diferenciais** (peso 0,35).
3. No currículo, algumas skills implicam outras: NestJS implica Node.js e TypeScript, Jest implica testes automatizados, e assim por diante.
4. `score = soma dos pesos que você tem / soma dos pesos da vaga`.
5. Se a vaga for de um nível acima do seu, o score é multiplicado por 0,9; dois níveis, por 0,75; três ou mais, por 0,6.

## Segurança

| Tema | Como foi tratado |
| --- | --- |
| Senhas | Argon2id com os parâmetros recomendados pela OWASP (19 MiB, 2 iterações). Senha de 10 a 128 caracteres, com letras e números. |
| Sessão | Access token JWT (HS256, 15 min, `issuer` e `audience` verificados, algoritmo fixo) guardado só em memória no front. Refresh token opaco em cookie `HttpOnly`, `SameSite=Strict`, `Secure` em produção e restrito a `/api/auth`. |
| Refresh token | Salvo no banco apenas como hash SHA-256, comparado em tempo constante, rotacionado a cada uso. Se um token já usado reaparecer, toda a família de tokens é revogada (detecção de roubo). |
| Enumeração de usuários | Login responde a mesma mensagem para e-mail inexistente e senha errada e executa um hash fictício para igualar o tempo de resposta. |
| Força bruta e abuso | Rate limiting global (120 req/min por IP) e mais restrito em cadastro e login (5 req/min), com armazenamento em Redis para funcionar com várias instâncias. |
| Validação de entrada | `ValidationPipe` com `whitelist` e `forbidNonWhitelisted`, DTOs com limites de tamanho, UUIDs validados, skills validadas contra o catálogo e corpo das requisições limitado a 100 KB. Variáveis de ambiente validadas com Zod na inicialização (a API não sobe com segredo fraco). |
| SQL injection | Consultas parametrizadas via TypeORM. Os curingas `%` e `_` da busca são escapados. |
| XSS | Descrições de vagas convertidas em texto puro no back-end. O front não usa `dangerouslySetInnerHTML`, valida o protocolo dos links externos e abre-os com `rel="noopener noreferrer"`. Nginx envia Content Security Policy restritiva. |
| CSRF | Cookie `SameSite=Strict` e verificação do cabeçalho `Origin` nas rotas que usam o cookie. |
| Cabeçalhos | Helmet na API, CSP e demais cabeçalhos de segurança no Nginx, `x-powered-by` desativado. |
| Erros e logs | Filtro global que não expõe stack traces. Logs estruturados (Pino) com `X-Request-Id` e redação de `Authorization`, `Cookie` e `Set-Cookie`. |
| Coleta de dados | Apenas APIs públicas e oficiais, sem scraping de HTML. HTTPS obrigatório, timeout, limite de tamanho de resposta, redirecionamentos bloqueados e URLs fixas no código (sem SSRF). Coleta a cada 6 horas para respeitar os limites de uso. |
| Contêineres | Imagens com usuário sem privilégios, sistema de arquivos somente leitura na API e `no-new-privileges`. |
| Dependências | `npm audit` no CI e Dependabot semanal. |
| Privacidade | O usuário pode apagar o currículo; ao excluir a conta, currículo e sessões são removidos em cascata. |

## Como rodar

### Com Docker (recomendado)

Requisitos: Docker e Docker Compose.

```bash
cp .env.example .env
# edite o .env: defina POSTGRES_PASSWORD e um JWT_ACCESS_SECRET aleatório
docker compose up -d --build
```

Acesse http://localhost:8080. A primeira coleta de vagas roda no próximo horário do agendamento. Para coletar na hora ou carregar dados de exemplo:

```bash
docker compose exec api npm run ingest
docker compose exec api npm run seed:demo
```

### Em modo de desenvolvimento

Requisitos: Node.js 22.12 ou superior com npm 11, PostgreSQL e (opcionalmente) Redis.

```bash
npm install
cp apps/api/.env.example apps/api/.env   # ajuste DATABASE_URL e JWT_ACCESS_SECRET
npm run build -w @match-vagas/api
npm run seed:demo -w @match-vagas/api    # opcional
npm run dev:api                          # http://localhost:3000/api  (Swagger em /api/docs)
npm run dev:web                          # http://localhost:5173
```

As migrations rodam automaticamente quando a API inicia.

Para liberar a rota de coleta manual (`POST /api/admin/ingestion/run`), promova um usuário a administrador:

```bash
npm run user:promote -w @match-vagas/api -- seu@email.com
```

## Testes e qualidade

```bash
npm run lint          # Oxlint
npm run format:check  # Prettier
npm run typecheck     # TypeScript em modo strict
npm test              # testes unitários da API e do front
npm run test:e2e      # testes e2e da API (precisa de um PostgreSQL de teste)
```

Os testes e2e usam por padrão `postgres://matchvagas:matchvagas@localhost:5432/matchvagas_test`; altere com a variável `DATABASE_URL`. O teste do armazenamento de rate limit no Redis roda quando `REDIS_TEST_URL` está definida.

O que é coberto:

- **Unitários:** extrator de skills, catálogo e implicações, cálculo de compatibilidade, conversão de HTML e Markdown, fonte do GitHub, serviço de autenticação (hash, rotação, reuso de token) e rate limit no Redis.
- **E2E (API real + PostgreSQL):** cadastro, login, rotação e revogação de refresh token, verificação de origem, logout, rate limit, filtros e paginação, escape de curingas, validação de entrada, currículo, compatibilidade e autorização de administrador.
- **Front-end:** renovação automática de sessão no cliente HTTP, tratamento de erros, validação de links externos e componentes.

O GitHub Actions executa tudo isso a cada push e pull request, além de auditar dependências e construir as imagens Docker.

## Endpoints principais

| Método | Rota | Acesso | Descrição |
| --- | --- | --- | --- |
| POST | `/api/auth/register` | público | Cria conta e inicia sessão |
| POST | `/api/auth/login` | público | Inicia sessão |
| POST | `/api/auth/refresh` | cookie | Renova a sessão (rotação do refresh token) |
| POST | `/api/auth/logout` | cookie | Encerra a sessão |
| GET | `/api/auth/me` | autenticado | Dados do usuário |
| GET | `/api/skills` | público | Catálogo de tecnologias |
| GET | `/api/jobs` | público | Lista vagas (`q`, `stack`, `remote`, `seniority`, `source`, `page`, `pageSize`) |
| GET | `/api/jobs/:id` | público | Detalhe da vaga |
| GET | `/api/jobs/:id/match` | autenticado | Compatibilidade com a vaga |
| GET | `/api/me/matches` | autenticado | Vagas ordenadas por compatibilidade (`minScore`, `remote`) |
| GET/PUT/DELETE | `/api/me/resume` | autenticado | Consulta, salva ou apaga o currículo |
| POST | `/api/admin/ingestion/run` | admin | Executa a coleta na hora |
| GET | `/api/health` | público | Verificação de saúde |

A documentação interativa (Swagger) fica em `/api/docs` fora do ambiente de produção.

## Fontes de vagas e termos de uso

| Fonte | Observação |
| --- | --- |
| [Remotive](https://remotive.com/api-documentation) | API pública de vagas remotas. Os termos pedem poucas requisições por dia e que a Remotive seja citada como fonte com link para a vaga original, o que o MatchVagas faz. |
| [Arbeitnow](https://www.arbeitnow.com/blog/job-board-api) | API pública e gratuita de vagas. |
| GitHub Issues | Vagas publicadas como issues em [backend-br/vagas](https://github.com/backend-br/vagas) e [frontendbr/vagas](https://github.com/frontendbr/vagas), lidas pela API oficial do GitHub. Um `GITHUB_TOKEN` opcional aumenta o limite de requisições. |

Todas as vagas guardam o link para a publicação original e a fonte. Vagas com mais de 60 dias são removidas automaticamente.

## Próximos passos

- Upload de currículo em PDF com extração de texto em processo isolado.
- Alertas por e-mail quando surgirem vagas acima de um score escolhido.
- Verificação de e-mail e recuperação de senha.
- Histórico de candidaturas por vaga.

## Licença

[MIT](LICENSE)
