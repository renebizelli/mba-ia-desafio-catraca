# F06: contrato

## Pré-requisitos

`npm run up`, com os atrasos padrão. Contas da seed. Os ingressos vêm da vitrine, e o status é lido em "Meus ingressos".

## Itens

| Item | Como verificar | Esperado |
| --- | --- | --- |
| K1 | Evento publicado com um ingresso `0001` confirmado, um `0002` recusado e um `0003` pendente: cancelar na página de gestão antes de 30 s | A página mostra o evento cancelado |
| K2 | Status dos três ingressos do K1 em até 10 s | Estornado, recusado e cancelado |
| K3 | Os mesmos status 45 s depois da compra com `0003` | Iguais aos do K2 |
| K4 | Vitrine, `/eventos/{id}` e `POST` de compra do evento do K1 | Fora da vitrine, `404` e compra recusada sem ingresso novo |
| K5 | Página de gestão do evento do K1 | Sem formulário de edição e sem botões de publicar e cancelar |
| K6 | `POST` direto de editar, publicar e cancelar no evento do K1 | `409` nos três; nada muda |
| K7 | `POST` direto de cancelar em um rascunho | `409`; continua rascunho e ainda pode ser publicado |
| K8 | `POST` de cancelar no evento de A como B, como participante e sem login | `404`, `403` e ida para `/entrar`; o evento continua publicado |
| K9 | Em 3 eventos novos com lotação 50: 30 compras simultâneas e o cancelamento no meio delas; ler os status no banco | Nenhum ingresso `pending` ou `confirmed`, nem na hora nem 6 s depois |

## Mapeamento

| Critério | Itens |
| --- | --- |
| F06-C1 | K1, K7 |
| F06-C2 | K2 |
| F06-C3 | K5, K6 |
| F06-C4 | K8 |
| X11 | K4 |
| X12 | K3 |
| X13 | K9 |
