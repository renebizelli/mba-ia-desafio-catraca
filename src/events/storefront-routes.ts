import type { FastifyInstance, FastifyReply, FastifyRequest } from 'fastify';
import type { User } from '../accounts/repository.ts';
import type { Pool } from '../db.ts';
import { html, type SafeHtml } from '../http/html.ts';
import { errorBox, sendNotFound, sendPage } from '../http/page.ts';
import type { EventParams } from './access.ts';
import { formatDisplay } from './dates.ts';
import { formatMoney } from './money.ts';
import { type EventRow, findOnSale, listOnSale } from './repository.ts';

export const SOLD_OUT = 'Ingressos esgotados';

function eventDetails(event: EventRow): SafeHtml {
  return html`<dl>
  <dt>Início</dt><dd>${formatDisplay(event.startsAt)}</dd>
  <dt>Local</dt><dd>${event.venue}</dd>
  <dt>Preço</dt><dd>${formatMoney(event.priceCents)}</dd>
  <dt>Vagas disponíveis</dt><dd>${event.availableSeats}</dd>
</dl>
${event.availableSeats === 0 && html`<p><strong>${SOLD_OUT}</strong></p>`}`;
}

function purchaseSection(event: EventRow, user: User | null): SafeHtml | false {
  if (event.availableSeats === 0) return false;
  if (!user) return html`<p><a href="/entrar">Entre</a> ou <a href="/cadastro">crie uma conta</a> para comprar.</p>`;
  return user.role === 'participant' && html`<section>
  <h2>Comprar ingresso</h2>
  <form method="post" action="/eventos/${event.id}/comprar">
    <label>Número do cartão (16 dígitos) <input name="cardNumber" inputmode="numeric" autocomplete="off" required></label>
    <button>Comprar</button>
  </form>
</section>`;
}

/** The public page of an event on sale, with the reason when a purchase was rejected. */
export function sendEventPage(
  request: FastifyRequest,
  reply: FastifyReply,
  event: EventRow,
  rejection?: { status: number; error: string },
): FastifyReply {
  return sendPage(request, reply, {
    title: event.name,
    status: rejection?.status ?? 200,
    body: html`${errorBox(rejection?.error)}
<section>${eventDetails(event)}</section>
${purchaseSection(event, request.user)}`,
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
