import type { FastifyReply, FastifyRequest } from 'fastify';
import type { CheckInResult } from '../checkin/check-in.ts';
import { checkInSection } from '../checkin/section.ts';
import { loadDashboard } from '../dashboard/dashboard.ts';
import { dashboardSection } from '../dashboard/section.ts';
import type { Db } from '../db.ts';
import { html, type SafeHtml } from '../http/html.ts';
import { errorBox, noticeBox, sendNotFound, sendPage } from '../http/page.ts';
import { findOwnedEvent } from './access.ts';
import { formatDisplay } from './dates.ts';
import { type EventFormValues, renderForm, toForm } from './event-form.ts';
import { formatMoney } from './money.ts';
import type { EventRow, EventStatus } from './repository.ts';

export const STATUS_LABELS: Record<EventStatus, string> = {
  draft: 'Rascunho',
  published: 'Publicado',
  cancelled: 'Cancelado',
};

/** Messages that a redirect may ask for. The address carries only the key. */
const NOTICES: Record<string, string> = {
  criado: 'Evento criado como rascunho.',
  editado: 'Evento atualizado.',
  publicado: 'Evento publicado.',
  cancelado: 'O cancelamento foi concluído.',
};

export interface ManagePageState {
  status?: number;
  error?: string;
  /** The rejected edit, to show again what the person typed. */
  form?: EventFormValues;
  /** The answer to a check-in attempt. */
  checkIn?: CheckInResult;
}

export const managePath = (eventId: string): string => `/organizador/eventos/${eventId}`;

function summarySection(event: EventRow): SafeHtml {
  return html`<section>
  <h2>Evento</h2>
  <dl>
    <dt>Status</dt><dd>${STATUS_LABELS[event.status]}</dd>
    <dt>Início</dt><dd>${formatDisplay(event.startsAt)}</dd>
    <dt>Local</dt><dd>${event.venue}</dd>
    <dt>Lotação</dt><dd>${event.capacity}</dd>
    <dt>Preço</dt><dd>${formatMoney(event.priceCents)}</dd>
  </dl>
</section>`;
}

function publishSection(event: EventRow): SafeHtml | false {
  return event.status === 'draft' && html`<section>
  <h2>Publicar</h2>
  <p>O evento publicado aparece na vitrine e aceita compras.</p>
  <form method="post" action="${managePath(event.id)}/publicar"><button>Publicar evento</button></form>
</section>`;
}

function editSection(event: EventRow, form: EventFormValues | undefined): SafeHtml | false {
  return event.status !== 'cancelled' && html`<section>
  <h2>Editar</h2>
  ${renderForm(`${managePath(event.id)}/editar`, 'Salvar', form ?? toForm(event))}
</section>`;
}

function cancelSection(event: EventRow): SafeHtml | false {
  return event.status === 'published' && html`<section>
  <h2>Cancelar evento</h2>
  <p>Os ingressos confirmados são estornados e os pendentes são cancelados. Esta ação não pode ser desfeita.</p>
  <form method="post" action="${managePath(event.id)}/cancelar"><button>Cancelar evento</button></form>
</section>`;
}

/** The management page of the event of the route, read now, or 404 when the person does not own it. */
export async function sendManagePage(
  db: Db,
  request: FastifyRequest,
  reply: FastifyReply,
  state: ManagePageState = {},
): Promise<FastifyReply> {
  const event = await findOwnedEvent(db, request);
  if (!event) return sendNotFound(request, reply);
  const dashboard = await loadDashboard(db, event.id);
  const { ok = '' } = request.query as { ok?: string };
  const notice = Object.hasOwn(NOTICES, ok) ? NOTICES[ok] : null;
  return sendPage(request, reply, {
    title: event.name,
    status: state.status ?? 200,
    body: html`<p><a href="/organizador">Voltar para meus eventos</a></p>
${errorBox(state.error)}
${!state.error && noticeBox(notice)}
${summarySection(event)}
${dashboardSection(dashboard)}
${checkInSection(`${managePath(event.id)}/check-in`, state.checkIn)}
${publishSection(event)}
${editSection(event, state.form)}
${cancelSection(event)}`,
  });
}
