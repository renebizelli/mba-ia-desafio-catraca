# F04: contrato

## Pré-requisitos

`npm run up`, com os atrasos padrão. `$API` é o endereço do produto e `$KEY` é a chave do README. Eventos novos criados como organizador A.

## Itens

| Item | Como verificar | Esperado |
| --- | --- | --- |
| K1 | As três rotas sem `X-Api-Key` e com chave errada | `401` e `{"error":"unauthorized"}` nas seis chamadas |
| K2 | Compra sem chave, com o corpo `{quebrado` | `401`, não `422` |
| K3 | Listagem com um rascunho e um publicado (lotação 2, R$ 100,00) | Só o publicado, com exatamente `id`, `name`, `startsAt`, `priceCents` 10000 e `availableSeats` 2; `startsAt` é o instante da tela |
| K4 | Compra com final `0004` | `202` com exatamente `ticketId`, `code` e `status` `pending`; `availableSeats` cai 1 |
| K5 | Compra com JSON quebrado, sem corpo, sem `buyerEmail`, com e-mail `ana@`, com cartão `123` e com cartão numérico | `422` e `{"error":"invalid_request"}` em todas |
| K6 | Corpo inválido em evento inexistente | `422` |
| K7 | Corpo válido em evento inexistente, em rascunho e, no banco, `cancelled` | `404` e `{"error":"event_not_available"}` |
| K8 | Corpo válido em evento lotado | `409` e `{"error":"sold_out"}`; a vitrine exibe `Ingressos esgotados` |
| K9 | Consultar o ingresso do K4 e um comprado na vitrine | `200` com exatamente `ticketId`, `code`, `eventId`, `status` e `checkedIn` `false`; código igual ao de "Meus ingressos" |
| K10 | Consultar um `ticketId` inexistente e o id `%00` | `404` e `{"error":"ticket_not_found"}` |
| K11 | Duas rodadas da rajada do brief (30 compras, lotação 5), cada uma em evento novo | 5 `202` e 25 `409` em cada rodada |
| K12 | Lotação 2: comprar uma vaga na vitrine e uma na API | `availableSeats` vai a 1 e a 0; a terceira compra falha nos dois canais |

## Mapeamento

| Critério | Itens |
| --- | --- |
| F04-C1 | K1, K2 |
| F04-C2 | K3 |
| F04-C3 | K4 |
| F04-C4 | K5, K6, K7, K8 |
| F04-C5 | K9, K10 |
| X06 | K3, K7 |
| X07 | K11, K12 |
| X08 | K9 |
