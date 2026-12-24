# F05: contrato

## Pré-requisitos

`npm run up`, com os atrasos padrão. Contas da seed. Os ingressos vêm da vitrine. Para o K3, o evento é cancelado no banco: `docker compose exec db psql -U catraca -c "UPDATE events SET status='cancelled' WHERE id='...'"`.

## Itens

| Item | Como verificar | Esperado |
| --- | --- | --- |
| K1 | Código `ZZZZZZZZ` na página de gestão | `Ingresso inválido para este evento` |
| K2 | Código confirmado de outro evento do mesmo organizador | `Ingresso inválido para este evento` |
| K3 | Evento cancelado: código do próprio evento; depois `ZZZZZZZZ` | `Evento cancelado`; depois `Ingresso inválido para este evento` |
| K4 | Código de um ingresso pendente e de um recusado | `Ingresso não confirmado` nos dois |
| K5 | Código copiado de "Meus ingressos", depois da confirmação | `Entrada liberada` |
| K6 | O mesmo código de novo | `Ingresso já utilizado` |
| K7 | Um código novo confirmado, em 10 `POST` simultâneos | Exatamente uma `Entrada liberada` e nove `Ingresso já utilizado` |
| K8 | `POST` de check-in no evento de A como B, como participante e sem login | `404`, `403` e ida para `/entrar`; o ingresso continua sem entrada |
| K9 | Status do ingresso do K5 em "Meus ingressos" | Continua confirmado |

## Mapeamento

| Critério | Itens |
| --- | --- |
| F05-C1 | K1, K2 |
| F05-C2 | K3 |
| F05-C3 | K4 |
| F05-C4 | K5, K6, K7, K9 |
| F05-C5 | K8 |
| X09 | K2, K8 |
| X10 | K4, K5 |
