import type { Db } from '../db.ts';
import { AVAILABLE_SEATS_SQL } from '../events/seats.ts';

/** The numbers of one event (R12), for the sales of every channel. */
export interface Dashboard {
  confirmed: number;
  pending: number;
  checkIns: number;
  availableSeats: number;
  revenueCents: number;
  refunded: number;
}

/** Reads every number in one statement, so they always match each other. */
export async function loadDashboard(db: Db, eventId: string): Promise<Dashboard> {
  const { rows } = await db.query<Dashboard>(
    `SELECT sales.*, (${AVAILABLE_SEATS_SQL})::int AS "availableSeats"
       FROM events e CROSS JOIN LATERAL (
         SELECT count(*) FILTER (WHERE status = 'confirmed')::int AS confirmed,
                count(*) FILTER (WHERE status = 'pending')::int AS pending,
                count(*) FILTER (WHERE status = 'confirmed' AND checked_in_at IS NOT NULL)::int AS "checkIns",
                coalesce(sum(price_cents) FILTER (WHERE status = 'confirmed'), 0)::double precision AS "revenueCents",
                count(*) FILTER (WHERE status = 'refunded')::int AS refunded
           FROM tickets WHERE event_id = e.id
       ) sales
      WHERE e.id = $1`,
    [eventId],
  );
  return rows[0]!;
}
