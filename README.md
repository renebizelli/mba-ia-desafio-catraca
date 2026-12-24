# Catraca

Venda de ingressos para eventos pequenos: vitrine, área do organizador e API de parceiros.

## Como rodar

Pré-requisitos: Linux ou macOS, Docker com Compose, Git e Node.js LTS. Não é preciso rodar `npm install`.

| Ação | Comando |
| --- | --- |
| Subir, com a seed | `npm run up` |
| Derrubar | `npm run down` |
| Gates (documentação, tipos e testes) | `npm run gates` |

A primeira subida baixa e monta as imagens. O comando só termina quando o produto responde.

Comandos extras: `npm run seed` roda a seed de novo, `npm run reset` derruba e apaga os dados, e `npm run flow` roda os passos 2 a 16 do fluxo do avaliador contra o produto no ar.

Se a porta 3080 estiver ocupada, defina outra: `WEB_PORT=3090 npm run up`.

## Endereços

| O que | Endereço |
| --- | --- |
| Produto (`$WEB`) | `http://localhost:3080` |
| API de parceiros (`$API`) | `http://localhost:3080` |

## Credenciais

| Conta | E-mail | Senha |
| --- | --- | --- |
| Organizador A | `organizador.a@catraca.test` | `catraca-a` |
| Organizador B | `organizador.b@catraca.test` | `catraca-b` |
| Participante | `participante@catraca.test` | `catraca-p` |

Chave de parceiro (`$KEY`): `catraca-parceiro-local`

## Mapa dos artefatos

| Artefato | Onde |
| --- | --- |
| PRD | [docs/PRD.md](docs/PRD.md) |
| Arquivo de estado | [docs/state.json](docs/state.json) |
| Guia dos agentes | [AGENTS.md](AGENTS.md) (o `CLAUDE.md` aponta para ele) |

Cada pasta de feature tem `spec.md`, `plan.md`, `contract.md` e `reports/`.

| Feature | Pasta | Wave | PR |
| --- | --- | --- | --- |
| F01 Contas e acesso | [F01-contas-e-acesso](docs/features/F01-contas-e-acesso) | 1 | [1](https://github.com/renebizelli/mba-ia-desafio-catraca/pull/1) |
| F02 Eventos e vitrine | [F02-eventos-e-vitrine](docs/features/F02-eventos-e-vitrine) | 2 | [2](https://github.com/renebizelli/mba-ia-desafio-catraca/pull/2) |
| F03 Compra, vagas e gateway | [F03-compra-e-gateway](docs/features/F03-compra-e-gateway) | 3 | [3](https://github.com/renebizelli/mba-ia-desafio-catraca/pull/3) e correção [8](https://github.com/renebizelli/mba-ia-desafio-catraca/pull/8) |
| F04 API de parceiros | [F04-api-de-parceiros](docs/features/F04-api-de-parceiros) | 4, paralela | [6](https://github.com/renebizelli/mba-ia-desafio-catraca/pull/6) |
| F05 Check-in | [F05-check-in](docs/features/F05-check-in) | 4, paralela | [4](https://github.com/renebizelli/mba-ia-desafio-catraca/pull/4) |
| F06 Cancelamento de evento | [F06-cancelamento](docs/features/F06-cancelamento) | 4, paralela | [5](https://github.com/renebizelli/mba-ia-desafio-catraca/pull/5) |
| F07 Painel do evento | [F07-painel](docs/features/F07-painel) | 5 | [7](https://github.com/renebizelli/mba-ia-desafio-catraca/pull/7) |

### PRs da wave paralela

Três agentes implementaram F04, F05 e F06 ao mesmo tempo, cada um na sua worktree e na sua branch.

| PR | Primeiro commit | Último commit da implementação |
| --- | --- | --- |
| [F04, PR 6](https://github.com/renebizelli/mba-ia-desafio-catraca/pull/6) | 24/12/2026 16:34:04 | 16:35:41 |
| [F05, PR 4](https://github.com/renebizelli/mba-ia-desafio-catraca/pull/4) | 24/12/2026 16:32:54 | 16:34:44 |
| [F06, PR 5](https://github.com/renebizelli/mba-ia-desafio-catraca/pull/5) | 24/12/2026 16:33:37 | 16:34:38 |

O merge da F06 teve um conflito em `src/app.ts` e quebrou um teste. O teste supunha uma página cancelada sem formulários, mas a F05 mantém o check-in nela.

## Decisões

### Stack

- **Node 24 e TypeScript, sem etapa de build.** O Node remove os tipos e roda o código direto. Há menos peças entre o agente e o resultado.
- **Fastify com HTML no servidor.** O brief dispensa atualização em tempo real, então formulários simples bastam. Não há JavaScript no navegador, e um script testa a tela como uma pessoa a usa.
- **PostgreSQL 16.** A R07 precisa de transação e de trava de linha. O banco também guarda as respostas pendentes do gateway, sem fila separada.
- **Tudo em container.** O host só precisa de Docker e Node, sem instalar dependências.

### Lotação sob concorrência (R07)

A compra abre uma transação e trava a linha do evento com `SELECT ... FOR UPDATE`. Só depois ela conta as vagas ocupadas e grava o ingresso. As compras do mesmo evento passam uma por vez; as de eventos diferentes não se esperam.

A trava e a contagem são dois comandos. Em um comando só, a compra que esperou a trava contaria os ingressos com a leitura antiga.

A edição, o check-in e o cancelamento usam a mesma trava. A conta de vagas existe em um lugar só, `src/events/seats.ts`.

A prova:

- os testes repetem a rajada de 30 compras em 10 eventos novos pela vitrine e em outros 10 pela API, com HTTP real;
- sem o `FOR UPDATE`, o mesmo teste falha na primeira rodada, então ele detecta o defeito;
- os avaliadores repetiram a rajada no produto no ar.

### Resposta assíncrona do gateway

1. A transação da compra grava o ingresso pendente e a resposta futura do gateway, com a hora de entrega. A requisição responde logo depois.
2. Um laço no processo busca a cada 200 ms as respostas vencidas, com `FOR UPDATE SKIP LOCKED`. Ele tem conexão própria, e o commit dele não espera o disco.
3. A resposta só muda ingresso `pending`. Uma resposta que chega depois do cancelamento não muda nada.

A hora fica no banco, então um reinício não perde respostas. O número do cartão não é gravado. Os atrasos padrão são de 2 a 4 s e de 31 a 38 s, dentro das faixas do brief. `GATEWAY_FAST_MS` e `GATEWAY_SLOW_MS` encurtam os atrasos só nos gates.

### Avaliação isolada do implementador

- Cada avaliação foi feita por um subagente novo do Claude Code, sem a conversa do implementador.
- O avaliador recebeu só o caminho do checkout, a feature e as regras. Ele trabalhou em uma worktree própria, no commit avaliado, com banco e porta próprios.
- Ele exercitou o produto no ar e escreveu os próprios scripts. Teste automatizado não vale como prova única.
- O merge usa merge commit, para que o commit citado no relatório continue no histórico da `main`.
- `npm run gates` confere a rastreabilidade: cada regra em um critério, cada seta do grafo em um critério cross-feature e cada critério em um item de contrato.
