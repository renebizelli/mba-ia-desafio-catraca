import type { FastifyInstance } from 'fastify';
import type { Pool } from '../db.ts';
import { findOwnedEvent } from '../events/access.ts';
import { sendManagePage } from '../events/manage-page.ts';
import { field } from '../http/form.ts';
import { sendNotFound } from '../http/page.ts';
import { requireRole } from '../http/session.ts';
import { checkIn } from './check-in.ts';

/** The check-in of the event owner (R10, R13). */
export async function checkInRoutes(area: FastifyInstance, { pool }: { pool: Pool }): Promise<void> {
  area.addHook('preHandler', requireRole('organizer'));

  area.post('/organizador/eventos/:id/check-in', async (request, reply) => {
    const event = await findOwnedEvent(pool, request);
    if (!event) return sendNotFound(request, reply);
    const result = await checkIn(pool, event.id, field(request, 'code'));
    return sendManagePage(request, reply, event, { checkIn: result });
  });
}
