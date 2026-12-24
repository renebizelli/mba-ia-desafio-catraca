import { type Pool, withTransaction } from '../db.ts';
import { lockEvent, setEventStatus } from '../events/repository.ts';

/**
 * Cancels a published event and its live tickets in one commit (R11).
 * The event lock makes simultaneous purchases happen wholly before or wholly after.
 */
export function cancelEvent(pool: Pool, eventId: string): Promise<'cancelled' | 'not_published'> {
  return withTransaction<'cancelled' | 'not_published'>(pool, async (tx) => {
    const event = await lockEvent(tx, eventId);
    if (event?.status !== 'published') return 'not_published';
    await setEventStatus(tx, eventId, 'cancelled');
    // One statement: a ticket that the gateway confirms at this moment cannot escape between two.
    await tx.query(
      `UPDATE tickets SET status = CASE status WHEN 'confirmed' THEN 'refunded' ELSE 'cancelled' END
        WHERE event_id = $1 AND status IN ('pending', 'confirmed')`,
      [eventId],
    );
    return 'cancelled';
  });
}
