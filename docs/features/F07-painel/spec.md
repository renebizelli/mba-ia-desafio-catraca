# F07 Painel do evento: spec

Critérios: F07-C1 a F07-C3 e X14 a X21. Consome de F02: página de gestão e dono verificado. De F03: ingressos, valor pago e conta de vagas. De F04: vendas da API. De F05: `checked_in_at`. De F06: `refunded` e `cancelled`.

## Provê

`src/dashboard/dashboard.ts`: `loadDashboard(db, eventId)` com `confirmed`, `pending`, `checkIns`, `availableSeats`, `revenueCents` e `refunded`.

## Decisões

- **Sem número guardado**: tudo sai de uma única consulta nos ingressos, no momento da página. Não há contador que possa divergir.
- **Uma consulta**: os seis números vêm da mesma leitura, então combinam entre si.
- **Receita**: soma de `tickets.price_cents` dos confirmados. Nunca usa o preço atual do evento e nunca soma estorno.
- **Check-ins**: só ingressos `confirmed` com `checked_in_at`. O ingresso estornado que entrou não conta.
- **Vagas**: usa `OCCUPIED_SEATS_SQL`, a mesma conta da compra e da API. Evento cancelado mostra 0.
- **Canal**: a consulta não separa vitrine e API.
- **Página sempre atual**: `sendManagePage` lê o evento e o painel na hora de montar a página. A resposta de um check-in ou de uma edição recusada já mostra os números novos.
- **Tela**: seção "Painel" na página de gestão, com os rótulos exatos da R12, sempre visível.

## Integração

Esta feature vem depois do merge das três da wave 4. O contrato dela verifica os encontros entre elas.
