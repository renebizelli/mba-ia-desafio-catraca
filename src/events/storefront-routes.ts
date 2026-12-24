import type { FastifyInstance, FastifyReply, FastifyRequest } from 'fastify';
import type { Pool } from '../db.ts';
import { html, type SafeHtml } from '../http/html.ts';
import { sendNotFound, sendPage } from '../http/page.ts';
import type { EventParams } from './access.ts';
import { formatDisplay } from './dates.ts';
import { formatMoney } from './money.ts';
import { type EventRow, findOnSale, listOnSale } from './repository.ts';

function eventDetails(event: EventRow): SafeHtml {
  return html`<dl>
  <dt>Início</dt><dd>${formatDisplay(event.startsAt)}</dd>
  <dt>Local</dt><dd>${event.venue}</dd>
  <dt>Preço</dt><dd>${formatMoney(event.priceCents)}</dd>
  <dt>Vagas disponíveis</dt><dd>${event.availableSeats}</dd>
</dl>`;
}

/** The public page of an event on sale. */
export function sendEventPage(request: FastifyRequest, reply: FastifyReply, event: EventRow): FastifyReply {
  return sendPage(request, reply, {
    title: event.name,
    body: html`<section>${eventDetails(event)}</section>`,
  });
}

export function registerStorefrontRoutes(app: FastifyInstance, pool: Pool): void {
  app.get('/', async (request, reply) => {
    const events = await listOnSale(pool);
    return sendPage(request, reply, {
      title: 'Eventos',
      body: html`${events.length === 0 && html`<p>Nenhum evento à venda.</p>`}
${events.map((event) => html`<div class="card">
  <h2><a href="/eventos/${event.id}">${event.name}</a></h2>
  ${eventDetails(event)}
</div>`)}`,
    });
  });

  app.get<{ Params: EventParams }>('/eventos/:id', async (request, reply) => {
    const event = await findOnSale(pool, request.params.id);
    return event ? sendEventPage(request, reply, event) : sendNotFound(request, reply);
  });
}
