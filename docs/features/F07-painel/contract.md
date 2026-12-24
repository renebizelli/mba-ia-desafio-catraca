# F07: contrato

## Pré-requisitos

`npm run up`, com os atrasos padrão. Contas da seed e chave de parceiro. Eventos novos criados como organizador A.

## Itens

| Item | Como verificar | Esperado |
| --- | --- | --- |
| K1 | Página de gestão de um evento novo, lotação 3, R$ 100,00 | Confirmados 0, Pendentes 0, Check-ins 0, Vagas disponíveis 3, Receita R$ 0,00, Estornados 0 |
| K2 | Comprar na vitrine com `0001` e ler o painel antes e depois da resposta | Pendentes 1 e Vagas 2; depois, Confirmados 1, Pendentes 0 e Receita R$ 100,00 |
| K3 | Mudar o preço para R$ 150,00 e comprar pela API com `0001` | Confirmados 2, Receita R$ 250,00, Vagas 1 |
| K4 | Comprar pela API com `0002` e esperar | Só muda enquanto está pendente; depois volta aos números do K3 |
| K5 | Check-in do ingresso da API do K3; ler o painel e consultar o ingresso na API | Check-ins 1, Confirmados 2; `checkedIn` `true` |
| K6 | Comprar pela API com `0003` e cancelar o evento antes de 30 s | Confirmados 0, Pendentes 0, Check-ins 0, Vagas 0, Receita R$ 0,00, Estornados 2 |
| K7 | O mesmo painel 45 s depois da compra com `0003` | Igual ao do K6 |
| K8 | Na API, depois do cancelamento: listagem, compra e consulta dos ingressos | Fora da listagem; `404` com `event_not_available`; dois `refunded` e um `cancelled` |
| K9 | Check-in no evento cancelado com o código que já entrou | `Evento cancelado` |
| K10 | Página de gestão como B, como participante e sem login | Nenhum número do evento |
| K11 | `npm run gates` | Código de saída 0 |

## Mapeamento

| Critério | Itens |
| --- | --- |
| F07-C1 | K1 |
| F07-C2 | K2, K3, K4, K5, K6 |
| F07-C3 | K10 |
| X14 | K6 |
| X15 | K3 |
| X16 | K3, K4 |
| X17 | K5 |
| X18 | K6, K7 |
| X19 | K5 |
| X20 | K8 |
| X21 | K9 |
