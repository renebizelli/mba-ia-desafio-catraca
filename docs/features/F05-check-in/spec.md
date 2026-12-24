# F05 Check-in: spec

Critérios: F05-C1 a F05-C5, X09 e X10. Consome de F02: `findOwnedEvent`, `lockEvent`, página de gestão. Consome de F03: tabela `tickets` com `checked_in_at`.

## Provê

- `src/checkin/check-in.ts`: `checkIn(pool, eventId, code)` devolve `invalid`, `event_cancelled`, `not_confirmed`, `already_used` ou `granted`.
- A marca `checked_in_at` no ingresso, lida pela F04 (`checkedIn`) e pela F07 (Check-ins).

## Decisões

- **Ordem**: a função segue a lista da R10, de cima para baixo. O código de outro evento é `invalid` mesmo se este evento estiver cancelado.
- **Trava**: transação com `lockEvent` primeiro. Duas entradas com o mesmo código dão uma `granted` e uma `already_used`. Um cancelamento simultâneo acontece todo antes ou todo depois.
- **Não é status**: só `checked_in_at` muda; o status continua `confirmed`.
- **Código**: sem espaços nas pontas e em maiúsculas antes da busca.
- **Tela**: seção "Check-in" na página de gestão, com o campo `code`. O `POST /organizador/eventos/:id/check-in` devolve a própria página de gestão com a mensagem exata.
- **Evento cancelado**: o campo continua disponível e vale a lista.
- **Dono**: a rota passa por `findOwnedEvent`. Evento alheio responde `404`.
