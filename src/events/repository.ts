import type { Db, Transaction } from '../db.ts';
import { newId } from '../ids.ts';
import { AVAILABLE_SEATS_SQL, OCCUPIED_SEATS_SQL } from './seats.ts';

export type EventStatus = 'draft' | 'published' | 'cancelled';

/** The fields that the organizer fills in. */
export interface EventData {
  name: string;
  venue: string;
  startsAt: Date;
  capacity: number;
  priceCents: number;
}

export interface EventRow extends EventData {
  id: string;
  organizerId: string;
  status: EventStatus;
  availableSeats: number;
}

const COLUMNS = `e.id, e.organizer_id AS "organizerId", e.name, e.venue, e.starts_at AS "startsAt",
  e.capacity, e.price_cents AS "priceCents", e.status, (${AVAILABLE_SEATS_SQL})::int AS "availableSeats"`;

export async function insertEvent(db: Db, organizerId: string, data: EventData): Promise<string> {
  const id = newId('evt');
  await db.query(
    `INSERT INTO events (id, organizer_id, name, venue, starts_at, capacity, price_cents)
     VALUES ($1, $2, $3, $4, $5, $6, $7)`,
    [id, organizerId, data.name, data.venue, data.startsAt, data.capacity, data.priceCents],
  );
  return id;
}

export async function updateEvent(tx: Transaction, id: string, data: EventData): Promise<void> {
  await tx.query(
    'UPDATE events SET name = $2, venue = $3, starts_at = $4, capacity = $5, price_cents = $6 WHERE id = $1',
    [id, data.name, data.venue, data.startsAt, data.capacity, data.priceCents],
  );
}

export async function setEventStatus(tx: Transaction, id: string, status: EventStatus): Promise<void> {
  await tx.query('UPDATE events SET status = $2 WHERE id = $1', [id, status]);
}

/** Events on sale: published and not cancelled (R02). */
export async function listOnSale(db: Db): Promise<EventRow[]> {
  const { rows } = await db.query<EventRow>(
    `SELECT ${COLUMNS} FROM events e WHERE e.status = 'published' ORDER BY e.starts_at, e.id`,
  );
  return rows;
}

export async function findOnSale(db: Db, id: string): Promise<EventRow | null> {
  const { rows } = await db.query<EventRow>(
    `SELECT ${COLUMNS} FROM events e WHERE e.id = $1 AND e.status = 'published'`,
    [id],
  );
  return rows[0] ?? null;
}

export async function listByOrganizer(db: Db, organizerId: string): Promise<EventRow[]> {
  const { rows } = await db.query<EventRow>(
    `SELECT ${COLUMNS} FROM events e WHERE e.organizer_id = $1 ORDER BY e.starts_at, e.id`,
    [organizerId],
  );
  return rows;
}

export async function findByOwner(db: Db, id: string, organizerId: string): Promise<EventRow | null> {
  const { rows } = await db.query<EventRow>(
    `SELECT ${COLUMNS} FROM events e WHERE e.id = $1 AND e.organizer_id = $2`,
    [id, organizerId],
  );
  return rows[0] ?? null;
}

/** The current state of a locked event. */
export interface LockedEvent {
  id: string;
  status: EventStatus;
  capacity: number;
  priceCents: number;
  occupiedSeats: number;
}

/**
 * Locks the event row until the end of the transaction and then reads its state.
 * Every operation that takes seats, edits or cancels the event calls this first.
 *
 * The lock and the count are two statements on purpose: in READ COMMITTED, a statement
 * that waited for the lock would still count the tickets with its old snapshot.
 */
export async function lockEvent(tx: Transaction, id: string): Promise<LockedEvent | null> {
  const lock = await tx.query('SELECT 1 FROM events WHERE id = $1 FOR UPDATE', [id]);
  if (lock.rowCount === 0) return null;
  const { rows } = await tx.query<LockedEvent>(
    `SELECT e.id, e.status, e.capacity, e.price_cents AS "priceCents", (${OCCUPIED_SEATS_SQL})::int AS "occupiedSeats"
       FROM events e WHERE e.id = $1`,
    [id],
  );
  return rows[0]!;
}
