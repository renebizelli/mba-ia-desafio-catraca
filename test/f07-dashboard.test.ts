import assert from 'node:assert/strict';
import { test } from 'node:test';
import { type Browser, buy, CARD, createDraft, createPublished, eventForm, manageUrl, settled, startApp } from './support.ts';

const ctx = await startApp();
const organizer = await ctx.organizerA();

type Numbers = [confirmed: string, pending: string, checkIns: string, seats: string, revenue: string, refunded: string];
const LABELS = ['Confirmados', 'Pendentes', 'Check-ins', 'Vagas disponíveis', 'Receita', 'Estornados'];

const readDashboard = (body: string) =>
  LABELS.map((label) => new RegExp(`<dt>${label}</dt><dd>([^<]*)</dd>`).exec(body)?.[1]);

async function expectDashboard(eventId: string, expected: Numbers): Promise<void> {
  assert.deepEqual(readDashboard((await organizer.get(manageUrl(eventId))).body), expected);
}

async function partner(method: 'GET' | 'POST', path: string, cardNumber?: string) {
  const response = await ctx.app.inject({
    method,
    url: `/api/partner${path}`,
    headers: { 'x-api-key': ctx.config.partnerApiKey },
    ...(cardNumber && { payload: { buyerEmail: 'ana@example.com', cardNumber } }),
  });
  return { status: response.statusCode, body: response.json() };
}

const sell = (eventId: string, card: string) => partner('POST', `/events/${eventId}/purchases`, card);
const checkIn = (browser: Browser, eventId: string, code: string) => browser.post(`${manageUrl(eventId)}/check-in`, { code });

test('F07-C1 a new event shows the six numbers', async () => {
  await expectDashboard(await createDraft(organizer, { capacity: '3' }), ['0', '0', '0', '3', 'R$ 0,00', '0']);
});

test('F07-C2 X14 to X21 the numbers follow both channels, the check-in and the cancellation', async () => {
  const ana = await ctx.participant();
  const eventId = await createPublished(organizer, { capacity: '4', price: '100,00' });

  await buy(ana, eventId);
  await expectDashboard(eventId, ['0', '1', '0', '3', 'R$ 0,00', '0']);
  const [first] = await settled(ctx.pool, eventId);
  await expectDashboard(eventId, ['1', '0', '0', '3', 'R$ 100,00', '0']);

  await organizer.post(`${manageUrl(eventId)}/editar`, eventForm({ capacity: '4', price: '150,00' }));
  const second = (await sell(eventId, CARD.approved)).body;
  await sell(eventId, CARD.declined);
  await expectDashboard(eventId, ['1', '2', '0', '1', 'R$ 100,00', '0']);
  await settled(ctx.pool, eventId);
  await expectDashboard(eventId, ['2', '0', '0', '2', 'R$ 250,00', '0']);

  // The page that answers the check-in already counts the entry.
  assert.deepEqual(readDashboard((await checkIn(organizer, eventId, second.code)).body), ['2', '0', '1', '2', 'R$ 250,00', '0']);
  assert.equal((await partner('GET', `/tickets/${second.ticketId}`)).body.checkedIn, true);
  await checkIn(organizer, eventId, second.code);
  await expectDashboard(eventId, ['2', '0', '1', '2', 'R$ 250,00', '0']);

  const late = (await sell(eventId, CARD.slowApproved)).body;
  await organizer.post(`${manageUrl(eventId)}/cancelar`);
  const cancelled: Numbers = ['0', '0', '0', '0', 'R$ 0,00', '2'];
  await expectDashboard(eventId, cancelled);
  await new Promise((resolve) => setTimeout(resolve, 2_500));
  await expectDashboard(eventId, cancelled);

  assert.ok(!(await partner('GET', '/events')).body.some((event: { id: string }) => event.id === eventId));
  assert.deepEqual(await sell(eventId, CARD.approved), { status: 404, body: { error: 'event_not_available' } });
  const status = async (id: string) => (await partner('GET', `/tickets/${id}`)).body.status;
  assert.deepEqual([await status(first!.id), await status(second.ticketId), await status(late.ticketId)], ['refunded', 'refunded', 'cancelled']);
  assert.match((await checkIn(organizer, eventId, second.code)).body, /Evento cancelado/);
});

test('F07-C3 only the owner sees the numbers', async () => {
  const eventId = await createPublished(organizer);
  for (const browser of [await ctx.organizerB(), await ctx.participant(), ctx.visitor()]) {
    assert.doesNotMatch((await browser.get(manageUrl(eventId))).body, /Receita/);
  }
});

test('a rejected change shows the event as it is now', async () => {
  const eventId = await createPublished(organizer);
  await organizer.post(`${manageUrl(eventId)}/cancelar`);
  for (const action of ['editar', 'publicar', 'cancelar']) {
    const reply = await organizer.post(`${manageUrl(eventId)}/${action}`, eventForm());
    assert.equal(reply.status, 409);
    assert.doesNotMatch(reply.body, /\/editar"|\/publicar"|\/cancelar"/);
  }
});
