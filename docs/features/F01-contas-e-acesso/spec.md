# F01 Contas e acesso: spec

Critérios: F01-C1 a F01-C6 do [PRD](../../PRD.md). Consome: nada.

## Provê

| O que | Onde | Contrato |
| --- | --- | --- |
| Aplicação | `src/app.ts` | `buildApp(config, db)` devolve o Fastify com as rotas de todas as features |
| Transação | `src/db.ts` | `withTransaction(pool, fn)` faz commit, ou rollback no erro |
| Usuário da sessão | `src/http/session.ts` | `request.user` é `null` ou `{ id, name, email, role }` |
| Proteção por papel | `src/http/session.ts` | `requireRole(role)`: sem login vai para `/entrar`; papel errado recebe `403` |
| HTML | `src/http/html.ts` | a função de template `html` escapa todo valor; `sendPage` põe o layout |
| Seed | `src/seed.ts` | dois organizadores e um participante, idempotente |
| Migrations | `src/migrate.ts`, `db/migrations/NNN_nome.sql` | aplica cada arquivo uma vez, na ordem do nome, com trava |

## Decisões

- **Stack**: Node 24 em container, TypeScript sem etapa de build (o Node remove os tipos), Fastify e PostgreSQL 16. O HTML sai do servidor em formulários simples, sem JavaScript no navegador.
- **Senha**: `scrypt` com sal por conta. **Sessão**: token aleatório no cookie `HttpOnly` e `SameSite=Lax`; o banco guarda só o hash do token. Sair apaga a sessão no banco.
- **E-mail**: gravado em minúsculas, com restrição `UNIQUE`. A corrida entre dois cadastros iguais é decidida pelo banco.
- **Papel**: o cadastro grava `participant` fixo e ignora qualquer campo extra.
- **Login errado**: a mensagem é a mesma para e-mail inexistente e senha errada.
- **Ambiente**: os scripts em `scripts/` são Node puro, sem `npm install` no host. `CATRACA_PROJECT` e `WEB_PORT` isolam uma worktree da outra.
- **Gates**: rodam em outro projeto do Compose (`<projeto>-gates`), com banco próprio e sem portas, e podem rodar com o produto no ar.

## Dados

`users(id, name, email, password_hash, role)` e `sessions(token_hash, user_id, expires_at)`.

## Rotas

`GET|POST /cadastro`, `GET|POST /entrar`, `POST /sair`, `GET /organizador`, `GET /health`.
