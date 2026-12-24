# Catraca

Venda de ingressos para eventos pequenos: vitrine, área do organizador e API de parceiros.

## Como rodar

Pré-requisitos: Linux ou macOS, Docker com Compose, Git e Node.js LTS. Não é preciso rodar `npm install`.

| Ação | Comando |
| --- | --- |
| Subir, com a seed | `npm run up` |
| Derrubar | `npm run down` |
| Gates (documentação, tipos e testes) | `npm run gates` |

## Endereços

| O que | Endereço |
| --- | --- |
| Produto (`$WEB`) | `http://localhost:3080` |
| API de parceiros (`$API`) | `http://localhost:3080` |

## Credenciais

| Conta | E-mail | Senha |
| --- | --- | --- |
| Organizador A | `organizador.a@catraca.test` | `catraca-a` |
| Organizador B | `organizador.b@catraca.test` | `catraca-b` |
| Participante | `participante@catraca.test` | `catraca-p` |

Chave de parceiro (`$KEY`): `catraca-parceiro-local`
