# F04 API de parceiros: spec

Critérios: F04-C1 a F04-C5, X06, X07 e X08. Consome de F02: `listOnSale`. Consome de F03: `purchaseTicket`, `isValidCardNumber`, `findTicketById`.

## Provê

As três rotas do contrato fixo, em `src/partner/routes.ts`: `GET /api/partner/events`, `POST /api/partner/events/:eventId/purchases` e `GET /api/partner/tickets/:ticketId`.

## Decisões

- **Um plugin isolado** do Fastify com o prefixo `/api/partner`, registrado em `src/app.ts`. Ele tem o próprio tratamento de erro e só responde JSON.
- **Chave**: verificada no gancho `onRequest`, antes da leitura do corpo. Um corpo quebrado sem chave responde `401`. A comparação usa tempo constante. A chave vem de `PARTNER_API_KEY`.
- **Ordem dos erros da compra**: `401`, `422 invalid_request`, `404 event_not_available`, `409 sold_out`.
- **Corpo inválido**: JSON quebrado, tipo de conteúdo errado, corpo ausente, campo ausente, campo que não é texto, e-mail mal formado ou cartão sem 16 dígitos respondem sempre `422`, nunca `400`, `415` ou `500`.
- **Sem regra própria**: a rota não conta vagas nem lê tabela. Ela chama F02 e F03 e traduz o resultado para HTTP.
- **Comprador**: `buyerId` nulo; o e-mail fica no ingresso.
- **`startsAt`**: ISO 8601 com `-03:00`, sem milissegundos, por `formatIso` de `src/events/dates.ts`.
- **Identificador estranho** (longo, com `%00`, com espaço) responde `404`, nunca `500`.
- **URL mal codificada ou longa demais** (acréscimo da implementação): o Fastify recusa essa URL antes de qualquer plugin, com `400` ou `414`, sem passar pela chave. Por isso `src/app.ts` liga `frameworkErrors`. Sob `/api/partner/`, ele confere a chave e responde `404`, mesmo na compra com corpo inválido. Fora do prefixo, a resposta do Fastify não muda.
- **Rota desconhecida** sob o prefixo, com a chave certa, responde `404` com `not_found`. Falha interna responde `500` com `internal_error`. O brief não define esses dois casos.
- **E-mail**: passa por `normalizeEmail` e `isValidEmail` de F01. E-mail com o caractere NUL é mal formado, porque o banco não o aceita.
