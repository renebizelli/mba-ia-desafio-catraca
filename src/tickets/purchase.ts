import { type Pool, withTransaction } from '../db.ts';
import { lockEvent } from '../events/repository.ts';
import { simulateAnswer } from '../gateway/simulator.ts';
import { scheduleAnswer } from '../gateway/worker.ts';
import { insertTicket, type TicketRow } from './repository.ts';

export interface PurchaseRequest {
  eventId: string;
  buyerEmail: string;
  /** The participant's account, or null when a partner sells the ticket. */
  buyerId: string | null;
  cardNumber: string;
}

export type PurchaseResult =
  | { ok: true; ticket: TicketRow }
  | { ok: false; reason: 'event_not_available' | 'sold_out' };

export function isValidCardNumber(value: unknown): value is string {
  return typeof value === 'string' && /^[0-9]{16}$/.test(value);
}

/**
 * Buys one ticket, for every sales channel. The ticket starts pending and already takes a seat.
 * The event lock comes before the seat count, so purchases of the same event run one at a time (R07).
 */
export function purchaseTicket(pool: Pool, request: PurchaseRequest): Promise<PurchaseResult> {
  return withTransaction<PurchaseResult>(pool, async (tx) => {
    const event = await lockEvent(tx, request.eventId);
    if (event?.status !== 'published') return { ok: false, reason: 'event_not_available' };
    if (event.occupiedSeats >= event.capacity) return { ok: false, reason: 'sold_out' };

    const ticket = await insertTicket(tx, {
      eventId: event.id,
      buyerId: request.buyerId,
      buyerEmail: request.buyerEmail,
      priceCents: event.priceCents,
    });
    await scheduleAnswer(tx, ticket.id, simulateAnswer(request.cardNumber));
    return { ok: true, ticket };
  });
}
