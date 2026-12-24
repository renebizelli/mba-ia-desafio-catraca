# PRD: Catraca

A Catraca vende ingressos para eventos pequenos. Este documento divide o brief em features que se conectam.
As regras R01 a R13 são as do brief, com o mesmo número.

## 1. Pessoas e sistemas

| Quem | O que faz |
| --- | --- |
| Visitante | Vê a vitrine sem login |
| Participante | Cria a conta, compra ingressos e vê os próprios ingressos |
| Organizador | Vem da seed. Cria e opera os próprios eventos |
| Parceiro | Sistema externo. Vende pela API com uma chave |

## 2. Features

Cada feature diz o que **provê** e o que **consome**. Uma feature só usa das outras o que está nesta tabela.

| ID | Feature | Provê | Consome |
| --- | --- | --- | --- |
| F01 | Contas e acesso (e harness) | usuário da sessão; proteção de rota por papel; seed de contas; layout das páginas; comandos do ambiente | nada |
| F02 | Eventos e vitrine | evento (status `draft`, `published`, `cancelled`); evento à venda; página de gestão com dono verificado; trava da linha do evento | F01 |
| F03 | Compra, vagas e gateway | ingresso (status, código, valor pago, `checkedInAt`); `purchaseTicket`; cálculo de vagas; baixa da resposta do gateway; "Meus ingressos" | F01, F02 |
| F04 | API de parceiros | as três rotas do contrato fixo | F02, F03 |
| F05 | Check-in | marca de entrada no ingresso (`checkedInAt`) | F02, F03 |
| F06 | Cancelamento de evento | evento `cancelled`; ingressos `refunded` e `cancelled` | F02, F03 |
| F07 | Painel do evento | os seis números da R12 | F02, F03, F04, F05, F06 |

Dois pontos evitam dependência entre F04, F05 e F06, para que rodem em paralelo:

- F02 já define os três status do evento. F04 e F05 leem o status `cancelled` sem depender de quem o grava (F06).
- F03 já define os cinco status do ingresso e o campo `checkedInAt`, nulo até a F05 gravar.

O encontro dessas três features é verificado na F07, que vem depois delas (seção 6).

## 3. Grafo de dependências

```mermaid
graph LR
  F01 --> F02
  F01 --> F03
  F02 --> F03
  F02 --> F04
  F03 --> F04
  F02 --> F05
  F03 --> F05
  F02 --> F06
  F03 --> F06
  F02 --> F07
  F03 --> F07
  F04 --> F07
  F05 --> F07
  F06 --> F07
```

## 4. Waves

| Wave | Features | Modo |
| --- | --- | --- |
| 1 | F01 | sozinha |
| 2 | F02 | sozinha |
| 3 | F03 | sozinha |
| 4 | F04, F05, F06 | **paralela**: uma worktree, uma branch e um PR por feature |
| 5 | F07 | sozinha; fecha a integração |

## 5. Critérios de aceite por feature

### F01 Contas e acesso

- **F01-C1** O visitante cria uma conta de participante com nome, e-mail e senha, entra e sai. (R13)
- **F01-C2** E-mail repetido, e-mail mal formado e senha errada são rejeitados com mensagem, sem criar sessão. (R13)
- **F01-C3** Visitante e participante não acessam a área de organizador. (R13)
- **F01-C4** A seed cria dois organizadores e um participante, e roda de novo sem erro. (R13)
- **F01-C5** Um comando sobe, um derruba e um roda os gates. Depois de derrubar, nenhuma porta responde e nenhum container continua.
- **F01-C6** O cadastro nunca cria organizador, mesmo com campo extra no formulário. (R13)

### F02 Eventos e vitrine

- **F02-C1** O organizador cria um evento com nome, início, local, lotação e preço. Lotação menor que 1, lotação não inteira, preço zero e campo vazio são rejeitados. (R01)
- **F02-C2** Data de início no passado é rejeitada ao criar e ao editar. (R01)
- **F02-C3** O evento nasce rascunho e não aparece na vitrine. Depois de publicado, aparece. (R02)
- **F02-C4** Cada evento tem uma página de gestão com URL própria, onde o dono edita e publica. (R04)
- **F02-C5** O organizador vê só os próprios eventos na lista, e a URL de gestão de um evento alheio não mostra nenhum dado dele, em leitura e em escrita. (R13)

### F03 Compra, vagas e gateway

- **F03-C1** A compra na vitrine nasce pendente, já ocupa vaga e responde sem esperar o gateway. (R05, R06)
- **F03-C2** O gateway simulado segue o final do cartão: `0001` aprova e `0002` recusa em 2 a 5 s; `0003` aprova e `0004` recusa em 30 a 40 s; outro final recusa em 2 a 5 s. (R08)
- **F03-C3** Aprovado vira confirmado. Recusado vira recusado e libera a vaga. (R05, R08)
- **F03-C4** Cartão sem 16 dígitos é rejeitado antes de criar o ingresso. (R06)
- **F03-C5** Sem vaga, a vitrine exibe `Ingressos esgotados`, no lugar da compra e como resposta à tentativa. (R07)
- **F03-C6** Compras simultâneas nunca passam da lotação, em rodadas repetidas com eventos novos. (R07)
- **F03-C7** "Meus ingressos" mostra evento, status e código de cada ingresso do participante, e só os dele. O código é único. (R09)
- **F03-C8** A resposta do gateway sobrevive a um reinício do produto: o ingresso pendente é resolvido depois da volta. (R08)

### F04 API de parceiros

- **F04-C1** As três rotas respondem `401` com `unauthorized` sem chave ou com chave errada, antes de qualquer outra verificação. (R06)
- **F04-C2** A listagem traz só eventos à venda, com os campos do contrato. (R02, R05)
- **F04-C3** A compra responde `202` com `ticketId`, `code` e `pending`. (R06)
- **F04-C4** Os erros da compra saem na ordem `422`, `404`, `409`, com os códigos do contrato. (R06, R07)
- **F04-C5** A consulta mostra um ingresso de qualquer canal, com `checkedIn`. Inexistente responde `404` com `ticket_not_found`. (R06)

### F05 Check-in

- **F05-C1** Código que não existe e código de outro evento exibem `Ingresso inválido para este evento`. (R10)
- **F05-C2** Em evento cancelado, código do próprio evento exibe `Evento cancelado`. (R10)
- **F05-C3** Ingresso não confirmado exibe `Ingresso não confirmado`. (R10)
- **F05-C4** A primeira passagem exibe `Entrada liberada` e a segunda, `Ingresso já utilizado`, mesmo com duas tentativas simultâneas. (R10)
- **F05-C5** Só o dono do evento faz o check-in. (R10, R13)

### F06 Cancelamento de evento

- **F06-C1** O dono cancela um evento publicado. Rascunho não pode ser cancelado. (R11)
- **F06-C2** Em até 10 s, os confirmados passam a estornados e os pendentes a cancelados. (R11)
- **F06-C3** O evento cancelado não pode ser editado, publicado nem cancelado de novo, na tela e na requisição direta. (R11)
- **F06-C4** Só o dono cancela o evento. (R11, R13)

### F07 Painel do evento

- **F07-C1** A página de gestão mostra Confirmados, Pendentes, Check-ins, Vagas disponíveis, Receita e Estornados. (R04, R12)
- **F07-C2** Os seis números batem com o estado dos ingressos em cada momento do evento. (R12)
- **F07-C3** Só o dono vê o painel. (R12, R13)

## 6. Critérios cross-feature

Há pelo menos um critério para cada seta do grafo. A coluna "Contrato" diz qual contrato o verifica.

| ID | Seta | Critério | Contrato |
| --- | --- | --- | --- |
| X01 | F01 → F02 | O organizador da seed entra e cria um evento que fica dele; o participante com sessão válida recebe recusa na mesma rota. (R13) | F02 |
| X02 | F01 → F03 | Uma conta criada no cadastro compra, e o ingresso aparece em "Meus ingressos" só para essa conta. (R09) | F03 |
| X03 | F02 → F03 | Só evento publicado aceita compra; rascunho e cancelado recusam. (R02) | F03 |
| X04 | F02 → F03 | A edição rejeita lotação menor que as vagas ocupadas e aceita aumento, que volta a permitir venda. (R03, R05) | F03 |
| X05 | F02 → F03 | A mudança de preço vale só para as compras seguintes; o ingresso guarda o valor pago. (R03) | F03 |
| X06 | F02 → F04 | Um evento publicado na tela aparece na API com `priceCents`, `startsAt` e `availableSeats` iguais aos da tela; rascunho e cancelado respondem `event_not_available`. (R02) | F04 |
| X07 | F03 → F04 | 30 compras simultâneas pela API em lotação 5 dão 5 `202` e 25 `409`; compra pela vitrine ocupa vaga na API e o inverso também. (R05, R07) | F04 |
| X08 | F03 → F04 | O ingresso comprado na vitrine é consultado pela API com o mesmo código e status. (R06, R08) | F04 |
| X09 | F02 → F05 | O check-in fica na página de gestão e usa a verificação de dono dela; código de outro evento do mesmo dono é inválido. (R04, R10) | F05 |
| X10 | F03 → F05 | O código de "Meus ingressos" libera a entrada só depois que o gateway aprova. (R09, R10) | F05 |
| X11 | F02 → F06 | O evento cancelado na página de gestão sai da vitrine e recusa compra. (R02, R11) | F06 |
| X12 | F03 → F06 | A resposta do gateway que chega depois do cancelamento não muda nenhum ingresso. (R08, R11) | F06 |
| X13 | F03 → F06 | Compra simultânea ao cancelamento não deixa ingresso pendente ou confirmado no evento cancelado. (R06, R11) | F06 |
| X14 | F02 → F07 | O painel do evento cancelado mostra zero vagas disponíveis. (R05, R12) | F07 |
| X15 | F03 → F07 | A receita soma o valor pago em cada compra, com preços diferentes no mesmo evento. (R03, R12) | F07 |
| X16 | F04 → F07 | As vendas da API entram nos seis números como as da vitrine. (R12) | F07 |
| X17 | F05 → F07 | Cada entrada liberada soma um em Check-ins e não muda Confirmados. (R10, R12) | F07 |
| X18 | F06 → F07 | Depois do cancelamento, a receita, os confirmados e os check-ins vão a zero, e o estorno aparece só em Estornados. (R11, R12) | F07 |
| X19 | F04 + F05 | Depois do check-in de um ingresso da API, a consulta mostra `checkedIn: true`. (R10) | F07 |
| X20 | F04 + F06 | Depois do cancelamento, o evento sai da listagem da API, a compra responde `404` e os ingressos mostram `refunded` e `cancelled`. (R11) | F07 |
| X21 | F05 + F06 | O check-in depois do cancelamento feito na tela exibe `Evento cancelado`, mesmo para quem já tinha entrado. (R10, R11) | F07 |

X19, X20 e X21 não são setas: são encontros entre features da mesma wave. Eles ficam no contrato da F07, porque só existem depois do merge das três.

## 7. Decisões sobre pontos abertos do brief

- As datas usam o fuso de São Paulo (`-03:00`).
- Rascunho não é cancelado: a R11 fala de evento publicado.
- Só participante compra na vitrine. Organizador logado vê a vitrine, sem o formulário de compra.
- O código do ingresso aceita minúsculas e espaços nas pontas no check-in.
- O brief não limita a venda depois do início do evento. O produto não cria esse limite. Pelo mesmo motivo, um rascunho com a data vencida pode ser publicado: a R01 fala de criar e editar.

## 8. Fora de escopo

- Deploy e qualquer ambiente além do local.
- Gateway real, e-mail e notificações.
- App mobile e qualidade visual.
- Cadastro de organizador pelo produto.
- Mais de um ingresso por compra, mapa de assentos, cancelamento ou transferência pelo participante.
- Atualização em tempo real: a pessoa recarrega a página.
- Recuperação de senha e edição de conta.
- Gestão de chaves de parceiro pela interface: há uma chave, na configuração.
