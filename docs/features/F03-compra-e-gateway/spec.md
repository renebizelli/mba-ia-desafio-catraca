# F03 Compra, vagas e gateway: spec

Critérios: F03-C1 a F03-C8, X02, X03, X04 e X05. Consome de F01: sessão e papel. Consome de F02: `lockEvent`, evento à venda, edição do evento.

## Provê

| O que | Onde | Contrato |
| --- | --- | --- |
| Compra | `src/tickets/purchase.ts` | `purchaseTicket(pool, { eventId, buyerEmail, buyerId, cardNumber })` devolve `{ ok: true, ticket }` ou `{ ok: false, reason }`, com `reason` `event_not_available` ou `sold_out` |
| Cartão | `src/tickets/purchase.ts` | `isValidCardNumber(value)`: texto com exatamente 16 dígitos |
| Ingresso | `src/tickets/repository.ts` | `TicketRow` com `status`, `code`, `priceCents`, `checkedInAt`; `findTicketById` |
| Baixa | `src/gateway/worker.ts` | aplica a resposta só em ingresso `pending` |
| Vagas ocupadas | `src/events/seats.ts` | pendentes mais confirmados |

## Lotação sob concorrência (R07)

`purchaseTicket` abre uma transação e trava a **linha do evento** (`lockEvent`). Só depois conta as vagas ocupadas e grava o ingresso. A segunda compra do mesmo evento espera a primeira terminar e já conta o ingresso dela. Compras de eventos diferentes não esperam umas pelas outras.

A edição (R03) e o cancelamento (R11) usam a mesma trava. Por isso a lotação não diminui no meio de uma compra.

A prova é um teste que repete a rajada de 30 compras em 10 eventos novos, com conexões reais. O mesmo teste precisa falhar se a trava for retirada.

## Gateway simulado e assíncrono (R06, R08)

1. A transação da compra grava o ingresso `pending` e uma linha em `gateway_charges`, com o resultado e a hora da resposta (`due_at`). A resposta HTTP sai logo depois do commit.
2. Um laço no processo da aplicação busca a cada 200 ms as linhas vencidas, com `FOR UPDATE SKIP LOCKED`.
3. A baixa é `UPDATE tickets ... WHERE id = $1 AND status = 'pending'`. Uma resposta atrasada não encontra o ingresso pendente e não muda nada.

A baixa tem uma conexão só dela, fora do conjunto usado pelas compras. Assim uma rajada não a deixa no fim da fila. O commit da baixa não espera o disco (`synchronous_commit = off`): se o banco cair nesse instante, a resposta continua vencida e é entregue de novo. O commit da compra continua esperando o disco.

Esta decisão veio depois do primeiro merge. O CI em Linux mostrou uma confirmação que passou de 5 s com o disco ocupado.

A hora fica no banco, então um reinício não perde nenhuma resposta. O número do cartão não é gravado: só o resultado que ele produz.

Os atrasos padrão ficam dentro das faixas do brief, com folga: 2,0 a 4,0 s e 31 a 38 s. `GATEWAY_FAST_MS` e `GATEWAY_SLOW_MS` (formato `min-max`) mudam os atrasos só nos testes.

## Código do ingresso

Oito caracteres de um alfabeto sem `0`, `1`, `I`, `L`, `O` e `Z`, com restrição `UNIQUE`. Colisão gera outro código.

## Rotas

`POST /eventos/:id/comprar` (participante) e `GET /meus-ingressos`.
