import { type Pool, type Transaction, withTransaction } from '../db.ts';
import { lockEvent } from '../events/repository.ts';
import type { TicketStatus } from '../tickets/repository.ts';

export type CheckInResult = 'invalid' | 'event_cancelled' | 'not_confirmed' | 'already_used' | 'granted';

interface DoorTicket {
  id: string;
  status: TicketStatus;
  checkedInAt: Date | null;
}

async function findTicketOfEvent(tx: Transaction, eventId: string, code: string): Promise<DoorTicket | null> {
  const { rows } = await tx.query<DoorTicket>(
    'SELECT id, status, checked_in_at AS "checkedInAt" FROM tickets WHERE event_id = $1 AND code = $2',
    [eventId, code],
  );
  return rows[0] ?? null;
}

/**
 * Lets the holder of the code in, or says why not. The first true reason of R10 wins.
 * The event lock makes simultaneous check-ins and a cancellation happen one at a time.
 */
export function checkIn(pool: Pool, eventId: string, code: string): Promise<CheckInResult> {
  return withTransaction(pool, async (tx) => {
    const event = await lockEvent(tx, eventId);
    const ticket = await findTicketOfEvent(tx, eventId, code.trim().toUpperCase());
    if (!event || !ticket) return 'invalid';
    if (event.status === 'cancelled') return 'event_cancelled';
    if (ticket.status !== 'confirmed') return 'not_confirmed';
    if (ticket.checkedInAt) return 'already_used';
    await tx.query('UPDATE tickets SET checked_in_at = now() WHERE id = $1', [ticket.id]);
    return 'granted';
  });
}
