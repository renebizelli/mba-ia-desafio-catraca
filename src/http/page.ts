import type { FastifyReply, FastifyRequest } from 'fastify';
import { html, type SafeHtml } from './html.ts';

const STYLE = html`<style>
  :root { color-scheme: light; font-family: system-ui, sans-serif; line-height: 1.5; color: #1d1d1f; background: #f4f4f6; }
  body { margin: 0 auto; max-width: 60rem; padding: 0 1rem 3rem; }
  header { display: flex; flex-wrap: wrap; gap: 1rem; align-items: center; padding: 1rem 0; }
  header .brand { font-weight: 700; font-size: 1.25rem; margin-right: auto; }
  header form { margin: 0; }
  section, .card { background: #fff; border-radius: .75rem; padding: 1rem 1.25rem; margin: 1rem 0; }
  label { display: block; margin: .75rem 0; }
  input { display: block; box-sizing: border-box; width: 100%; max-width: 26rem; padding: .5rem; font: inherit; }
  button { padding: .5rem 1rem; font: inherit; cursor: pointer; }
  table { border-collapse: collapse; width: 100%; }
  th, td { text-align: left; padding: .5rem; border-bottom: 1px solid #ddd; }
  dl { display: grid; grid-template-columns: max-content 1fr; gap: .25rem 1rem; margin: 0; }
  dt { color: #555; } dd { margin: 0; font-weight: 600; }
  .error { background: #fde8e8; color: #8a1c1c; padding: .75rem 1rem; border-radius: .5rem; }
  .notice { background: #e3f4e6; color: #17512a; padding: .75rem 1rem; border-radius: .5rem; }
</style>`;

export interface Page {
  title: string;
  body: SafeHtml;
  status?: number;
}

export function sendPage(request: FastifyRequest, reply: FastifyReply, page: Page): FastifyReply {
  const { user } = request;
  const document = html`<!doctype html>
<html lang="pt-BR">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${page.title} | Catraca</title>
${STYLE}
</head>
<body>
<header>
  <a class="brand" href="/">Catraca</a>
  ${user?.role === 'organizer' && html`<a href="/organizador">Meus eventos</a>`}
  ${user?.role === 'participant' && html`<a href="/meus-ingressos">Meus ingressos</a>`}
  ${user
    ? html`<span>${user.name}</span><form method="post" action="/sair"><button>Sair</button></form>`
    : html`<a href="/entrar">Entrar</a><a href="/cadastro">Criar conta</a>`}
</header>
<main>
<h1>${page.title}</h1>
${page.body}
</main>
</body>
</html>`;
  return reply
    .code(page.status ?? 200)
    .header('cache-control', 'no-store')
    .type('text/html; charset=utf-8')
    .send(document.text);
}

export function sendNotFound(request: FastifyRequest, reply: FastifyReply): FastifyReply {
  return sendPage(request, reply, { status: 404, title: 'Página não encontrada', body: html`<p>O endereço não existe.</p>` });
}

export function errorBox(message: string | null | undefined): SafeHtml {
  return message ? html`<p class="error" role="alert">${message}</p>` : html``;
}

export function noticeBox(message: string | null | undefined): SafeHtml {
  return message ? html`<p class="notice" role="status">${message}</p>` : html``;
}
