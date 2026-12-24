import type { FastifyInstance } from 'fastify';
import { type Pool, withTransaction } from '../db.ts';
import { html } from '../http/html.ts';
import { errorBox, sendNotFound, sendPage } from '../http/page.ts';
import { requireRole } from '../http/session.ts';
import { findOwnedEvent } from './access.ts';
import { formatDisplay } from './dates.ts';
import { EMPTY_FORM, readForm, renderForm, validateForm } from './event-form.ts';
import { managePath, sendManagePage, STATUS_LABELS } from './manage-page.ts';
import { type EventData, insertEvent, listByOrganizer, lockEvent, setEventStatus, updateEvent } from './repository.ts';

const CANCELLED = 'O evento está cancelado e não pode ser alterado.';

/** Saves the edit, or returns why it was rejected. */
function editEvent(pool: Pool, id: string, data: EventData): Promise<{ status: number; error: string } | null> {
  return withTransaction(pool, async (tx) => {
    const current = await lockEvent(tx, id);
    if (current?.status === 'cancelled') return { status: 409, error: CANCELLED };
    if (current && data.capacity < current.occupiedSeats) {
      return { status: 422, error: `A lotação não pode ser menor que as vagas ocupadas (${current.occupiedSeats}).` };
    }
    await updateEvent(tx, id, data);
    return null;
  });
}

function publishEvent(pool: Pool, id: string): Promise<string | null> {
  return withTransaction(pool, async (tx) => {
    const current = await lockEvent(tx, id);
    if (current?.status === 'cancelled') return CANCELLED;
    if (current?.status === 'published') return 'O evento já está publicado.';
    await setEventStatus(tx, id, 'published');
    return null;
  });
}

/** The organizer area. The hook protects every route of this plugin (R13). */
export async function organizerEventRoutes(area: FastifyInstance, { pool }: { pool: Pool }): Promise<void> {
  area.addHook('preHandler', requireRole('organizer'));

  area.get('/organizador', async (request, reply) => {
    const events = await listByOrganizer(pool, request.user!.id);
    return sendPage(request, reply, {
      title: 'Meus eventos',
      body: html`<p><a href="/organizador/eventos/novo">Criar evento</a></p>
${events.length === 0 && html`<p>Você ainda não criou eventos.</p>`}
${events.map((event) => html`<div class="card">
  <h2><a href="${managePath(event.id)}">${event.name}</a></h2>
  <p>${formatDisplay(event.startsAt)}, ${event.venue}. ${STATUS_LABELS[event.status]}</p>
</div>`)}`,
    });
  });

  area.get('/organizador/eventos/novo', (request, reply) =>
    sendPage(request, reply, {
      title: 'Criar evento',
      body: renderForm('/organizador/eventos', 'Criar evento', EMPTY_FORM),
    }));

  area.post('/organizador/eventos', async (request, reply) => {
    const form = readForm(request);
    const result = validateForm(form, new Date());
    if (!result.ok) {
      return sendPage(request, reply, {
        title: 'Criar evento',
        status: 422,
        body: html`${errorBox(result.error)}${renderForm('/organizador/eventos', 'Criar evento', form)}`,
      });
    }
    const id = await insertEvent(pool, request.user!.id, result.data);
    return reply.redirect(`${managePath(id)}?ok=criado`, 303);
  });

  area.get('/organizador/eventos/:id', async (request, reply) => {
    const event = await findOwnedEvent(pool, request);
    return event ? sendManagePage(request, reply, event) : sendNotFound(request, reply);
  });

  area.post('/organizador/eventos/:id/editar', async (request, reply) => {
    const event = await findOwnedEvent(pool, request);
    if (!event) return sendNotFound(request, reply);
    if (event.status === 'cancelled') return sendManagePage(request, reply, event, { status: 409, error: CANCELLED });

    const form = readForm(request);
    const result = validateForm(form, new Date());
    if (!result.ok) return sendManagePage(request, reply, event, { status: 422, error: result.error, form });

    const rejection = await editEvent(pool, event.id, result.data);
    if (rejection) return sendManagePage(request, reply, event, { ...rejection, form });
    return reply.redirect(`${managePath(event.id)}?ok=editado`, 303);
  });

  area.post('/organizador/eventos/:id/publicar', async (request, reply) => {
    const event = await findOwnedEvent(pool, request);
    if (!event) return sendNotFound(request, reply);
    const error = await publishEvent(pool, event.id);
    if (error) return sendManagePage(request, reply, event, { status: 409, error });
    return reply.redirect(`${managePath(event.id)}?ok=publicado`, 303);
  });
}
