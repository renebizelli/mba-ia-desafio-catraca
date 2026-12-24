# F02: contrato

## Pré-requisitos

`npm run up`. Contas da seed: organizador A, organizador B e participante (README).

## Itens

| Item | Como verificar | Esperado |
| --- | --- | --- |
| K1 | Como A, criar evento (lotação 2, R$ 100,00, mês seguinte) | Vai para a página de gestão do evento, com status rascunho |
| K2 | Criar com lotação 0, lotação 1,5, preço 0 e nome vazio, um de cada vez | Cada um é rejeitado com mensagem; a lista não cresce |
| K3 | Criar com a data de ontem | Rejeitado com mensagem; a lista não cresce |
| K4 | Editar o evento do K1 para a data de ontem | Rejeitado; a data anterior continua |
| K5 | Abrir `/` sem login antes e depois de publicar o evento do K1 | Antes não aparece; depois aparece com nome, local, data e preço |
| K6 | Abrir `/eventos/{id}` de um rascunho sem login | `404`, sem dado do evento |
| K7 | Como A, editar nome e preço na página de gestão | Os valores novos aparecem na gestão e na vitrine |
| K8 | Como B, abrir `/organizador` e a URL de gestão do evento de A | A lista não mostra o evento; a URL responde `404` sem nome nem número dele |
| K9 | Como B, enviar `POST` de editar e publicar no evento de A | `404`, e o evento de A não muda |
| K10 | Como participante e sem login, abrir a URL de gestão do evento de A | `403` e ida para `/entrar`, sem dado do evento |
| K11 | Como participante, `POST /organizador/eventos` com dados válidos | `403`, e nenhum evento é criado |

## Mapeamento

| Critério | Itens |
| --- | --- |
| F02-C1 | K1, K2 |
| F02-C2 | K3, K4 |
| F02-C3 | K1, K5, K6 |
| F02-C4 | K1, K7 |
| F02-C5 | K8, K9, K10 |
| X01 | K1, K11 |
