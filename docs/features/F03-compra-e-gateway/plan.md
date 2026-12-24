# F03: plano

1. `003_tickets.sql`: `tickets` (com `checked_in_at`) e `gateway_charges`.
2. Conta real de vagas em `src/events/seats.ts` e regra R03 na edição.
3. `purchaseTicket` com a trava do evento.
4. Gateway simulado e laço de baixa.
5. Formulário de compra, esgotado e "Meus ingressos".
6. Testes, com a rajada repetida em eventos novos e a prova de que ela falha sem a trava.
