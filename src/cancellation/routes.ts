import type { FastifyInstance } from 'fastify';
import type { Pool } from '../db.ts';
import { findOwnedEvent } from '../events/access.ts';
import { managePath, sendManagePage } from '../events/manage-page.ts';
import { sendNotFound } from '../http/page.ts';
import { requireRole } from '../http/session.ts';
import { cancelEvent } from './cancel-event.ts';

const NOT_PUBLISHED = 'Só é possível cancelar um evento publicado.';

export async function cancellationRoutes(area: FastifyInstance, { pool }: { pool: Pool }): Promise<void> {
  area.addHook('preHandler', requireRole('organizer'));

  area.post('/organizador/eventos/:id/cancelar', async (request, reply) => {
    const event = await findOwnedEvent(pool, request);
    if (!event) return sendNotFound(request, reply);
    if ((await cancelEvent(pool, event.id)) === 'cancelled') {
      return reply.redirect(`${managePath(event.id)}?ok=cancelado`, 303);
    }
    // Read again: the event may have changed while the transaction waited for the lock.
    const current = (await findOwnedEvent(pool, request))!;
    return sendManagePage(request, reply, current, { status: 409, error: NOT_PUBLISHED });
  });
}
