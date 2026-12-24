# Catraca: guia dos agentes

A Catraca vende ingressos para eventos pequenos. Leia este arquivo primeiro. Depois leia o PRD e a pasta da sua feature.

## Comandos

Só exigem Docker e Node LTS. Não rode `npm install` para usar o produto.

| Comando | O que faz |
| --- | --- |
| `npm run up` | Sobe o produto com a seed em `http://localhost:3080` |
| `npm run down` | Derruba tudo que a subida iniciou. Os dados ficam no volume |
| `npm run gates` | Valida a documentação, confere os tipos e roda os testes em um ambiente separado |
| `npm run flow` | Roda os passos 2 a 16 do fluxo do avaliador contra o produto que está no ar (cerca de 1 minuto) |
| `npm run seed` | Roda a seed de novo no produto que está no ar |
| `npm run reset` | Derruba e apaga os dados |

Para isolar uma worktree, defina `CATRACA_PROJECT` (nome do projeto no Compose) e `WEB_PORT` antes do comando. Exemplo: `CATRACA_PROJECT=catraca-f05 WEB_PORT=3085 npm run up`.

## Mapa dos artefatos

| O que | Onde |
| --- | --- |
| Brief dividido em features, grafo e waves | `docs/PRD.md` |
| Spec, plano e contrato | `docs/features/<feature>/spec.md`, `plan.md`, `contract.md` |
| Relatórios de avaliação | `docs/features/<feature>/reports/` |
| Estado do projeto | `docs/state.json` |
| Código | `src/<assunto>/` |
| Banco | `db/migrations/` |
| Testes | `test/<feature>-*.test.ts` |

## Regras do produto que atravessam features

1. Toda operação que muda vagas, evento ou cancela abre uma transação e chama `lockEvent` **antes** de ler qualquer coisa.
2. A conta de vagas ocupadas existe em um lugar só: `src/events/seats.ts`. Não repita a conta.
3. A resposta do gateway só muda ingresso `pending`.
4. Toda rota de `/organizador/eventos/:id` passa por `findOwnedEvent`. Evento alheio é igual a evento inexistente: `404`.
5. Dinheiro é inteiro em centavos. O ingresso guarda o valor pago.
6. As mensagens entre crases no PRD são exatas. Não mude nem uma letra.
7. O número do cartão nunca vai para o banco nem para o log.

## Regras do código

- TypeScript sem etapa de build: use só sintaxe que o Node remove (sem `enum`, sem `namespace`, sem propriedade no construtor) e importe com a extensão `.ts`.
- Todo HTML sai da função `html`, que escapa os valores. Não concatene texto em HTML.
- Todo valor vai para o SQL como parâmetro.
- Migration publicada não muda. Crie um arquivo novo.
- Nomes de código em inglês. Texto da tela e documentação em português.
- Faça só o que a spec pede. Se a spec estiver errada, corrija a spec no mesmo PR e diga por quê.

## Fluxo de trabalho

1. Crie a branch `feat/<ID>-<nome>` a partir da `main`. Em wave paralela, use uma worktree por feature.
2. Siga o plano. Faça um commit por etapa.
3. Rode `npm run gates` antes de dizer que terminou.
4. Abra o PR. Cite a feature e os critérios.
5. Um agente **novo**, sem a conversa do implementador, avalia a branch contra o contrato.
6. Item reprovado volta para o implementador. A avaliação seguinte é um relatório novo.
7. O merge usa merge commit, para que o commit avaliado continue no histórico.
8. Atualize `docs/state.json`.

## Regras do avaliador

- Leia só o contrato, a spec, o PRD, este arquivo e o README. Exercite o produto no ar. Não aceite teste automatizado como prova única de um item.
- Não corrija código. Reprove e descreva o que viu.
- Grave `reports/<AAAA-MM-DD>-<NN>.md` com data, commit avaliado, ferramenta, modelo e, para cada item, o veredito e a evidência.
- Nunca altere um relatório commitado.
