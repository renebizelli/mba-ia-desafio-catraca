# F06 Cancelamento de evento: spec

Critérios: F06-C1 a F06-C4, X11, X12 e X13. Consome de F02: `findOwnedEvent`, `lockEvent`, página de gestão. Consome de F03: tabela `tickets` e a baixa do gateway, que só toca em ingresso `pending`.

## Provê

- `src/cancellation/cancel-event.ts`: `cancelEvent(pool, eventId)` devolve `cancelled` ou `not_published`.
- O evento `cancelled` e os ingressos `refunded` e `cancelled`, lidos por F04, F05 e F07.

## Decisões

- **Uma transação só**: `lockEvent`, evento para `cancelled` e ingressos no mesmo commit. Não existe momento com o evento cancelado e o ingresso confirmado. O prazo de 10 s da R11 é cumprido na hora.
- **Um único `UPDATE` nos ingressos**, com `CASE`: `confirmed` vira `refunded` e `pending` vira `cancelled`. Dois comandos separados deixariam passar o ingresso que o gateway confirma entre um e outro.
- **Compra simultânea**: a compra usa a mesma trava. Ou ela termina antes e é cancelada junto, ou espera e encontra o evento cancelado.
- **Resposta atrasada**: F03 já a ignora. Esta feature prova isso com teste.
- **Recusado** continua recusado. O check-in já feito continua registrado, mas o ingresso fica estornado.
- **Tela**: seção "Cancelar evento" só em evento publicado. O `POST /organizador/eventos/:id/cancelar` volta para a página de gestão. Em evento não publicado, responde `409` com mensagem.
- **Página do evento cancelado**: mostra o status e os dados, sem formulário de edição, sem publicar e sem cancelar.
