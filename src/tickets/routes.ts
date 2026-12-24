import type { FastifyInstance } from 'fastify';
import type { Pool } from '../db.ts';
import type { EventParams } from '../events/access.ts';
import { formatDisplay } from '../events/dates.ts';
import { findOnSale } from '../events/repository.ts';
import { sendEventPage, SOLD_OUT } from '../events/storefront-routes.ts';
import { field } from '../http/form.ts';
import { html } from '../http/html.ts';
import { sendNotFound, sendPage } from '../http/page.ts';
import { requireRole } from '../http/session.ts';
import { isValidCardNumber, purchaseTicket } from './purchase.ts';
import { listTicketsOfBuyer, type TicketStatus } from './repository.ts';

const STATUS_LABELS: Record<TicketStatus, string> = {
  pending: 'pendente',
  confirmed: 'confirmado',
  declined: 'recusado',
  cancelled: 'cancelado',
  refunded: 'estornado',
};

/** What the participant does: buys and sees the own tickets. */
export async function participantRoutes(area: FastifyInstance, { pool }: { pool: Pool }): Promise<void> {
  area.addHook('preHandler', requireRole('participant'));

  area.post<{ Params: EventParams }>('/eventos/:id/comprar', async (request, reply) => {
    const eventId = request.params.id;
    const user = request.user!;
    const cardNumber = field(request, 'cardNumber').trim();

    let rejection: { status: number; error: string };
    if (isValidCardNumber(cardNumber)) {
      const result = await purchaseTicket(pool, { eventId, buyerEmail: user.email, buyerId: user.id, cardNumber });
      if (result.ok) return reply.redirect('/meus-ingressos', 303);
      if (result.reason === 'event_not_available') return sendNotFound(request, reply);
      rejection = { status: 409, error: SOLD_OUT };
    } else {
      rejection = { status: 422, error: 'O número do cartão precisa ter 16 dígitos.' };
    }
    const event = await findOnSale(pool, eventId);
    return event ? sendEventPage(request, reply, event, rejection) : sendNotFound(request, reply);
  });

  area.get('/meus-ingressos', async (request, reply) => {
    const tickets = await listTicketsOfBuyer(pool, request.user!.id);
    return sendPage(request, reply, {
      title: 'Meus ingressos',
      body: html`<section>
${tickets.length === 0
    ? html`<p>Você ainda não comprou ingressos.</p>`
    : html`<p>Recarregue a página para ver a resposta do pagamento.</p>
<table>
  <thead><tr><th>Evento</th><th>Início</th><th>Status</th><th>Código</th></tr></thead>
  <tbody>${tickets.map((ticket) => html`<tr>
    <td>${ticket.eventName}</td><td>${formatDisplay(ticket.startsAt)}</td><td>${STATUS_LABELS[ticket.status]}</td><td><code>${ticket.code}</code></td>
  </tr>`)}</tbody>
</table>`}
</section>`,
    });
  });
}
