import { createHash, timingSafeEqual } from 'node:crypto';
import type { FastifyError, FastifyInstance, FastifyReply, FastifyRequest } from 'fastify';
import { isValidEmail, normalizeEmail } from '../accounts/email.ts';
import type { Pool } from '../db.ts';
import { formatIso } from '../events/dates.ts';
import { listOnSale } from '../events/repository.ts';
import { isValidCardNumber, purchaseTicket } from '../tickets/purchase.ts';
import { findTicketById } from '../tickets/repository.ts';

export const PARTNER_PREFIX = '/api/partner';

const sendError = (reply: FastifyReply, status: number, error: string): FastifyReply =>
  reply.code(status).send({ error });

const digest = (value: string): Buffer => createHash('sha256').update(value).digest();

/** Compares in constant time. The hashes make both sides the same length. */
function hasKey(request: FastifyRequest, apiKey: string): boolean {
  const given = request.headers['x-api-key'];
  return typeof given === 'string' && timingSafeEqual(digest(given), digest(apiKey));
}

/** An id with NUL matches nothing, and the database refuses it as a parameter. */
const isStorable = (value: string): boolean => !value.includes('\0');

/** The buyer of a purchase request, or null when the body is not valid. */
function readPurchase(body: unknown): { buyerEmail: string; cardNumber: string } | null {
  if (typeof body !== 'object' || body === null) return null;
  const { buyerEmail, cardNumber } = body as Record<string, unknown>;
  if (typeof buyerEmail !== 'string' || !isValidCardNumber(cardNumber)) return null;
  const email = normalizeEmail(buyerEmail);
  return isStorable(email) && isValidEmail(email) ? { buyerEmail: email, cardNumber } : null;
}

/** The partner API: JSON only, with its own key and its own errors. */
export async function partnerRoutes(api: FastifyInstance, { pool, apiKey }: { pool: Pool; apiKey: string }): Promise<void> {
  // onRequest runs before the body is read, also for unknown routes of the prefix.
  api.addHook('onRequest', async (request, reply) => {
    if (!hasKey(request, apiKey)) return sendError(reply, 401, 'unauthorized');
  });
  api.setNotFoundHandler((_request, reply) => sendError(reply, 404, 'not_found'));
  api.setErrorHandler<FastifyError>((error, request, reply) => {
    // A 4xx here comes from reading the body: broken JSON, wrong content type, too large.
    if (error.statusCode && error.statusCode < 500) return sendError(reply, 422, 'invalid_request');
    request.log.error(error);
    return sendError(reply, 500, 'internal_error');
  });

  api.get('/events', async () =>
    (await listOnSale(pool)).map((event) => ({
      id: event.id,
      name: event.name,
      startsAt: formatIso(event.startsAt),
      priceCents: event.priceCents,
      availableSeats: event.availableSeats,
    })),
  );

  api.post<{ Params: { eventId: string } }>('/events/:eventId/purchases', async (request, reply) => {
    const purchase = readPurchase(request.body);
    if (!purchase) return sendError(reply, 422, 'invalid_request');
    const { eventId } = request.params;
    if (!isStorable(eventId)) return sendError(reply, 404, 'event_not_available');

    const result = await purchaseTicket(pool, { ...purchase, eventId, buyerId: null });
    if (!result.ok) return sendError(reply, result.reason === 'sold_out' ? 409 : 404, result.reason);
    const { id, code, status } = result.ticket;
    return reply.code(202).send({ ticketId: id, code, status });
  });

  api.get<{ Params: { ticketId: string } }>('/tickets/:ticketId', async (request, reply) => {
    const { ticketId } = request.params;
    const ticket = isStorable(ticketId) ? await findTicketById(pool, ticketId) : null;
    if (!ticket) return sendError(reply, 404, 'ticket_not_found');
    const { id, code, eventId, status, checkedInAt } = ticket;
    return { ticketId: id, code, eventId, status, checkedIn: checkedInAt !== null };
  });
}

const notFoundCode = (url: string): string => {
  if (url.startsWith(`${PARTNER_PREFIX}/tickets/`)) return 'ticket_not_found';
  if (url.startsWith(`${PARTNER_PREFIX}/events/`)) return 'event_not_available';
  return 'not_found';
};

/**
 * Fastify rejects a malformed or too long URL before any plugin runs. In the partner API
 * that URL is an unknown id: the key is checked and the answer is 404. Elsewhere nothing changes.
 */
export function partnerFrameworkErrors(apiKey: string) {
  return (error: FastifyError, request: FastifyRequest, reply: FastifyReply): void => {
    if (!request.url.startsWith(`${PARTNER_PREFIX}/`)) reply.send(error);
    else if (!hasKey(request, apiKey)) sendError(reply, 401, 'unauthorized');
    else sendError(reply, 404, notFoundCode(request.url));
  };
}
