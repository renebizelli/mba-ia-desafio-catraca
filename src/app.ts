import cookie from '@fastify/cookie';
import formbody from '@fastify/formbody';
import Fastify, { type FastifyError, type FastifyInstance } from 'fastify';
import { registerAccountRoutes } from './accounts/routes.ts';
import type { Config } from './config.ts';
import type { Pool } from './db.ts';
import { html } from './http/html.ts';
import { sendNotFound, sendPage } from './http/page.ts';
import { loadSessions, requireRole } from './http/session.ts';

/** Routes for people: HTML pages with a session. */
async function registerWeb(web: FastifyInstance, pool: Pool): Promise<void> {
  await web.register(cookie);
  await web.register(formbody);
  loadSessions(web, pool);

  web.setNotFoundHandler(sendNotFound);
  web.setErrorHandler<FastifyError>((error, request, reply) => {
    const status = error.statusCode && error.statusCode < 500 ? error.statusCode : 500;
    if (status === 500) request.log.error(error);
    return sendPage(request, reply, {
      status,
      title: 'Não foi possível concluir',
      body: html`<p>A operação falhou. Volte e tente de novo.</p>`,
    });
  });

  registerAccountRoutes(web, pool);

  web.get('/', (request, reply) => sendPage(request, reply, { title: 'Eventos', body: html`<p>Nenhum evento à venda.</p>` }));
  web.get('/organizador', { preHandler: requireRole('organizer') }, (request, reply) =>
    sendPage(request, reply, { title: 'Meus eventos', body: html`<p>Você ainda não criou eventos.</p>` }));
}

export async function buildApp(_config: Config, pool: Pool, options: { logger?: boolean } = {}): Promise<FastifyInstance> {
  const app = Fastify({ logger: options.logger ?? false });
  app.get('/health', { logLevel: 'silent' }, async () => ({ status: 'ok' }));
  await app.register((web) => registerWeb(web, pool));
  await app.ready();
  return app;
}
