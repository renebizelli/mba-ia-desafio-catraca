import cookie from '@fastify/cookie';
import formbody from '@fastify/formbody';
import Fastify, { type FastifyError, type FastifyInstance } from 'fastify';
import { registerAccountRoutes } from './accounts/routes.ts';
import { cancellationRoutes } from './cancellation/routes.ts';
import { checkInRoutes } from './checkin/routes.ts';
import type { Config } from './config.ts';
import type { Pool } from './db.ts';
import { organizerEventRoutes } from './events/organizer-routes.ts';
import { registerStorefrontRoutes } from './events/storefront-routes.ts';
import { startGatewayWorker } from './gateway/worker.ts';
import { html } from './http/html.ts';
import { sendNotFound, sendPage } from './http/page.ts';
import { loadSessions } from './http/session.ts';
import { PARTNER_PREFIX, partnerFrameworkErrors, partnerRoutes } from './partner/routes.ts';
import { participantRoutes } from './tickets/routes.ts';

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
  registerStorefrontRoutes(web, pool);
  await web.register(organizerEventRoutes, { pool });
  await web.register(checkInRoutes, { pool });
  await web.register(participantRoutes, { pool });
  await web.register(cancellationRoutes, { pool });
}

export async function buildApp(config: Config, pool: Pool, options: { logger?: boolean } = {}): Promise<FastifyInstance> {
  const app = Fastify({
    logger: options.logger ?? false,
    frameworkErrors: partnerFrameworkErrors(config.partnerApiKey),
  });
  app.get('/health', { logLevel: 'silent' }, async () => ({ status: 'ok' }));
  await app.register((web) => registerWeb(web, pool));
  await app.register(partnerRoutes, { prefix: PARTNER_PREFIX, pool, apiKey: config.partnerApiKey });
  const stopGateway = startGatewayWorker(config.databaseUrl, (error) => app.log.error(error));
  app.addHook('onClose', stopGateway);
  await app.ready();
  return app;
}
