import type { FastifyRequest } from 'fastify';
import type { Db } from '../db.ts';
import { type EventRow, findByOwner } from './repository.ts';

export interface EventParams {
  id: string;
}

/** The event of the route, only when the signed-in organizer owns it (R13). */
export async function findOwnedEvent(db: Db, request: FastifyRequest): Promise<EventRow | null> {
  const { user } = request;
  if (user?.role !== 'organizer') return null;
  return findByOwner(db, (request.params as EventParams).id, user.id);
}
