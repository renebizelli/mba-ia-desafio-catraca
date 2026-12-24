# F02 Eventos e vitrine: spec

Critérios: F02-C1 a F02-C5 e X01. Consome de F01: `requireRole`, `request.user`, `html`, `withTransaction`.

## Provê

| O que | Onde | Contrato |
| --- | --- | --- |
| Evento | `src/events/repository.ts` | `EventRow` com `status` `draft`, `published` ou `cancelled` |
| Trava do evento | `src/events/repository.ts` | `lockEvent(tx, id)` faz `SELECT ... FOR UPDATE`. Quem muda vagas, evento ou cancela chama esta função primeiro |
| Evento à venda | `src/events/repository.ts` | `listOnSale(db)` e `findOnSale(db, id)`: publicados, com `availableSeats` |
| Vagas ocupadas | `src/events/seats.ts` | `OCCUPIED_SEATS_SQL`, o único lugar com a conta da R05. Em F02 vale 0; F03 troca pela conta real |
| Dono verificado | `src/events/access.ts` | `findOwnedEvent(db, request)`: o evento só se o organizador logado for o dono; senão `null` |
| Página de gestão | `src/events/manage-page.ts` | `renderManagePage(...)`: F05, F06 e F07 acrescentam a sua seção |

## Decisões

- **Dono**: a consulta filtra por `id` **e** `organizer_id`. Evento alheio e evento inexistente dão a mesma página `404`, sem dado nenhum.
- **Dinheiro**: centavos em inteiro. O formulário aceita `100,00`, `100.00`, `100` e `1.000,00`.
- **Data**: campo `datetime-local` lido em `-03:00`. Data que não existe (31 de fevereiro) é rejeitada.
- **Validação**: no servidor, com o formulário de volta, os valores digitados e status `422`.
- **Edição**: dentro de uma transação, com `lockEvent`. Evento cancelado recebe `409`.
- **Limites técnicos**: nome e local até 200 caracteres, lotação até 1.000.000 e preço até R$ 1.000.000,00.

## Dados

`events(id, organizer_id, name, venue, starts_at, capacity, price_cents, status)`, com `CHECK` de lotação e preço.

## Rotas

`GET /`, `GET /eventos/:id`, `GET /organizador`, `GET /organizador/eventos/novo`, `POST /organizador/eventos`, `GET /organizador/eventos/:id`, `POST /organizador/eventos/:id/editar`, `POST /organizador/eventos/:id/publicar`.
