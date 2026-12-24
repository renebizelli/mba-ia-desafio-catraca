# F03: contrato

## Pré-requisitos

`npm run up`, com os atrasos padrão. Contas da seed. Eventos novos criados como organizador A.

## Itens

| Item | Como verificar | Esperado |
| --- | --- | --- |
| K1 | Conta nova compra com final `0001`; abrir `/meus-ingressos` na hora | A compra responde em menos de 1 s; o ingresso está pendente, com nome do evento e código |
| K2 | Recarregar até 5 s depois do K1 | Confirmado |
| K3 | Evento com lotação 1: comprar com final `0002`; olhar a vitrine antes e depois da resposta | Pendente: `Ingressos esgotados`. Em até 5 s: recusado e 1 vaga disponível |
| K4 | Comprar com `0003` e com `0004`, e olhar aos 29 s e aos 41 s | Aos 29 s, pendentes. Aos 41 s, um confirmado e um recusado |
| K5 | Comprar com o final `1234` | Recusado em até 5 s |
| K6 | Comprar com `123`, com 17 dígitos e com letras | Rejeitado com mensagem; nenhum ingresso novo |
| K7 | Evento lotado: abrir `/eventos/{id}` e enviar `POST` de compra direto | Os dois exibem `Ingressos esgotados`; nenhum ingresso novo |
| K8 | Duas rodadas, cada uma em evento novo com lotação 5: 30 `POST` de compra simultâneos com sessão válida | Exatamente 5 compras aceitas e 25 com `Ingressos esgotados`, por rodada |
| K9 | Outro participante abre `/meus-ingressos` | Não vê os ingressos do K1; os códigos vistos são todos diferentes |
| K10 | Comprar com `0001`; `docker compose restart app` antes da resposta; esperar a volta e mais 5 s | Confirmado |
| K11 | `POST` de compra em rascunho e, no banco, em evento com status `cancelled` | Recusado; nenhum ingresso |
| K12 | Evento com 2 vagas ocupadas e lotação 2: editar para 1 e depois para 3 | 1 é rejeitado e nada muda; 3 é aceito e a venda volta |
| K13 | Comprar a R$ 100,00; mudar o preço para R$ 150,00; comprar de novo; ler `price_cents` em `tickets` | 10000 e 15000 |

## Mapeamento

| Critério | Itens |
| --- | --- |
| F03-C1 | K1, K3 |
| F03-C2 | K2, K3, K4, K5 |
| F03-C3 | K2, K3, K4 |
| F03-C4 | K6 |
| F03-C5 | K3, K7 |
| F03-C6 | K8 |
| F03-C7 | K1, K9 |
| F03-C8 | K10 |
| X02 | K1, K9 |
| X03 | K11 |
| X04 | K12 |
| X05 | K13 |
