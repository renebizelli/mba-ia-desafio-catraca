import { randomInt } from 'node:crypto';
import type { Db, Transaction } from '../db.ts';
import { newId } from '../ids.ts';

export type TicketStatus = 'pending' | 'confirmed' | 'declined' | 'cancelled' | 'refunded';

export interface TicketRow {
  id: string;
  eventId: string;
  code: string;
  status: TicketStatus;
  priceCents: number;
  checkedInAt: Date | null;
}

export interface NewTicket {
  eventId: string;
  buyerId: string | null;
  buyerEmail: string;
  priceCents: number;
}

const COLUMNS = `t.id, t.event_id AS "eventId", t.code, t.status, t.price_cents AS "priceCents", t.checked_in_at AS "checkedInAt"`;

/** No characters that people mix up when they read or type a code. */
const CODE_ALPHABET = '23456789ABCDEFGHJKMNPQRSTUVWXY';
const CODE_LENGTH = 8;

function newCode(): string {
  return Array.from({ length: CODE_LENGTH }, () => CODE_ALPHABET[randomInt(CODE_ALPHABET.length)]).join('');
}

/** Inserts a pending ticket. A repeated code produces another code. */
export async function insertTicket(tx: Transaction, ticket: NewTicket): Promise<TicketRow> {
  for (;;) {
    const { rows } = await tx.query<TicketRow>(
      `INSERT INTO tickets AS t (id, event_id, buyer_id, buyer_email, code, price_cents)
       VALUES ($1, $2, $3, $4, $5, $6)
       ON CONFLICT (code) DO NOTHING
       RETURNING ${COLUMNS}`,
      [newId('tkt'), ticket.eventId, ticket.buyerId, ticket.buyerEmail, newCode(), ticket.priceCents],
    );
    if (rows[0]) return rows[0];
  }
}

export async function findTicketById(db: Db, id: string): Promise<TicketRow | null> {
  const { rows } = await db.query<TicketRow>(`SELECT ${COLUMNS} FROM tickets t WHERE t.id = $1`, [id]);
  return rows[0] ?? null;
}

export interface BoughtTicket extends TicketRow {
  eventName: string;
  startsAt: Date;
}

export async function listTicketsOfBuyer(db: Db, buyerId: string): Promise<BoughtTicket[]> {
  const { rows } = await db.query<BoughtTicket>(
    `SELECT ${COLUMNS}, e.name AS "eventName", e.starts_at AS "startsAt"
       FROM tickets t JOIN events e ON e.id = t.event_id
      WHERE t.buyer_id = $1 ORDER BY t.created_at DESC, t.id`,
    [buyerId],
  );
  return rows;
}
