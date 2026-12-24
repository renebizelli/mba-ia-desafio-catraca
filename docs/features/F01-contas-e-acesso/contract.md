# F01: contrato

## Pré-requisitos

Docker e Node LTS. `npm run up` na raiz. `$WEB` é `http://localhost:3080` (ou a porta de `WEB_PORT`). Credenciais no README.

## Itens

| Item | Como verificar | Esperado |
| --- | --- | --- |
| K1 | Criar conta em `/cadastro`; sair; entrar em `/entrar` | O nome aparece na página depois do cadastro e da entrada; depois de sair, aparece "Entrar" |
| K2 | Cadastrar o mesmo e-mail de novo, com outra caixa de letras | Mensagem de e-mail já cadastrado, sem cookie de sessão |
| K3 | Cadastrar com e-mail `ana@` e com nome vazio | Rejeitado com mensagem |
| K4 | Entrar com senha errada e com e-mail inexistente | A mesma mensagem nos dois casos, sem cookie de sessão |
| K5 | `GET /organizador` sem login | Vai para `/entrar` |
| K6 | `GET /organizador` como participante | `403`, sem conteúdo da área |
| K7 | Entrar com os dois organizadores e o participante da seed | Os três entram; os organizadores abrem `/organizador` |
| K8 | `npm run seed` duas vezes | Código de saída 0 nas duas; as contas continuam funcionando |
| K9 | `npm run gates` | Código de saída 0, com testes automatizados na saída |
| K10 | `npm run down`; `curl $WEB`; `docker ps` | A porta não responde e não há container do projeto |
| K11 | `npm run up` depois do K10 | Sobe sem erro e as credenciais da seed funcionam |
| K12 | `POST /cadastro` com o campo extra `role=organizer` | A conta criada recebe `403` em `/organizador` |
| K13 | Cadastrar com o nome `<b>x</b>` | O nome aparece como texto, sem virar HTML |

## Mapeamento

| Critério | Itens |
| --- | --- |
| F01-C1 | K1, K13 |
| F01-C2 | K2, K3, K4 |
| F01-C3 | K5, K6 |
| F01-C4 | K7, K8 |
| F01-C5 | K9, K10, K11 |
| F01-C6 | K12 |
