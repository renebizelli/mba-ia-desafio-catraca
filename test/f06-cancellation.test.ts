import assert from 'node:assert/strict';
import { test } from 'node:test';
import { setTimeout } from 'node:timers/promises';
import {
  type Browser, buy, CARD, createDraft, createPublished, eventForm, manageUrl, type Reply, settled, startApp, ticketsOf,
} from './support.ts';

const ctx = await startApp();
const organizer = await ctx.organizerA();
const CANCEL_FORM = /action="\/organizador\/eventos\/\w+\/cancelar"/;

const cancel = (browser: Browser, eventId: string): Promise<Reply> => browser.post(`${manageUrl(eventId)}/cancelar`);

const statusesOf = async (eventId: string): Promise<string[]> =>
  (await ticketsOf(ctx.pool, eventId)).map((ticket) => ticket.status);

async function eventStatus(eventId: string): Promise<string> {
  const { rows } = await ctx.pool.query<{ status: string }>('SELECT status FROM events WHERE id = $1', [eventId]);
  return rows[0]!.status;
}

/** Waits until the gateway has answered every purchase of the event, even the cancelled ones. */
async function allAnswersDelivered(eventId: string): Promise<void> {
  const deadline = Date.now() + 10_000;
  for (;;) {
    const { rowCount } = await ctx.pool.query(
      `SELECT 1 FROM gateway_charges c JOIN tickets t ON t.id = c.ticket_id
        WHERE t.event_id = $1 AND c.settled_at IS NULL`,
      [eventId],
    );
    if (rowCount === 0) return;
    if (Date.now() > deadline) throw new Error('The gateway did not answer in time');
    await setTimeout(50);
  }
}

test('F06-C1 the owner cancels a published event, and a draft cannot be cancelled', async () => {
  const eventId = await createPublished(organizer);
  const page = (await organizer.get(manageUrl(eventId))).body;
  assert.match(page, CANCEL_FORM);
  assert.match(page, /não pode ser desfeita/);

  const reply = await cancel(organizer, eventId);
  assert.deepEqual([reply.status, reply.location], [303, `${manageUrl(eventId)}?ok=cancelado`]);
  const after = (await organizer.get(reply.location!)).body;
  assert.match(after, /O cancelamento foi concluído\./);
  assert.match(after, /<dd>Cancelado<\/dd>/);

  const draft = await createDraft(organizer);
  assert.doesNotMatch((await organizer.get(manageUrl(draft))).body, CANCEL_FORM);
  const rejected = await cancel(organizer, draft);
  assert.equal(rejected.status, 409);
  assert.match(rejected.body, /Só é possível cancelar um evento publicado\./);
  assert.equal(await eventStatus(draft), 'draft');
  assert.equal((await organizer.post(`${manageUrl(draft)}/publicar`)).status, 303);
});

test('F06-C2 confirmed tickets are refunded, pending ones cancelled and declined ones stay', async () => {
  const ana = await ctx.participant();
  const eventId = await createPublished(organizer);
  await buy(ana, eventId);
  await buy(ana, eventId, CARD.declined);
  await settled(ctx.pool, eventId);
  await buy(ana, eventId, CARD.slowApproved);
  await ctx.pool.query(`UPDATE tickets SET checked_in_at = now() WHERE event_id = $1 AND status = 'confirmed'`, [eventId]);

  await cancel(organizer, eventId);
  assert.deepEqual(await statusesOf(eventId), ['refunded', 'declined', 'cancelled']);
  const mine = (await ana.get('/meus-ingressos')).body;
  for (const label of ['estornado', 'recusado', 'cancelado']) assert.match(mine, new RegExp(`<td>${label}</td>`));
  const { rowCount } = await ctx.pool.query(
    'SELECT 1 FROM tickets WHERE event_id = $1 AND checked_in_at IS NOT NULL',
    [eventId],
  );
  assert.equal(rowCount, 1);
});

test('F06-C3 a cancelled event is not edited, published or cancelled again', async () => {
  const eventId = await createPublished(organizer, { name: 'Definitivo' });
  await cancel(organizer, eventId);

  const page = (await organizer.get(manageUrl(eventId))).body;
  // The check-in form stays: R10 has a message for cancelled events.
  assert.doesNotMatch(page, /action="[^"]*\/(editar|publicar|cancelar)"/);

  const replies = [
    await organizer.post(`${manageUrl(eventId)}/editar`, eventForm({ name: 'Mudado' })),
    await organizer.post(`${manageUrl(eventId)}/publicar`),
    await cancel(organizer, eventId),
  ];
  assert.deepEqual(replies.map((reply) => reply.status), [409, 409, 409]);
  const { rows } = await ctx.pool.query('SELECT name, status FROM events WHERE id = $1', [eventId]);
  assert.deepEqual(rows[0], { name: 'Definitivo', status: 'cancelled' });
});

test('F06-C4 only the owner cancels the event', async () => {
  const eventId = await createPublished(organizer);
  assert.equal((await cancel(await ctx.organizerB(), eventId)).status, 404);
  assert.equal((await cancel(await ctx.participant(), eventId)).status, 403);
  assert.equal((await cancel(ctx.visitor(), eventId)).location, '/entrar');
  assert.equal(await eventStatus(eventId), 'published');
});

test('X11 a cancelled event leaves the storefront and does not sell', async () => {
  const ana = await ctx.participant();
  const eventId = await createPublished(organizer, { name: 'Sai da vitrine' });
  assert.match((await ctx.visitor().get('/')).body, /Sai da vitrine/);
  await cancel(organizer, eventId);

  assert.doesNotMatch((await ctx.visitor().get('/')).body, /Sai da vitrine/);
  assert.equal((await ana.get(`/eventos/${eventId}`)).status, 404);
  assert.equal((await buy(ana, eventId)).status, 404);
  assert.equal((await ticketsOf(ctx.pool, eventId)).length, 0);
});

test('X12 a gateway answer that arrives after the cancellation changes nothing', async () => {
  const ana = await ctx.participant();
  const eventId = await createPublished(organizer);
  await buy(ana, eventId, CARD.slowApproved);
  await buy(ana, eventId, CARD.slowDeclined);
  await cancel(organizer, eventId);
  assert.deepEqual(await statusesOf(eventId), ['cancelled', 'cancelled']);

  await allAnswersDelivered(eventId);
  assert.deepEqual(await statusesOf(eventId), ['cancelled', 'cancelled']);
});

test('X13 purchases simultaneous to the cancellation leave no live ticket', async () => {
  const ana = await ctx.participant();
  for (let round = 0; round < 8; round += 1) {
    const eventId = await createPublished(organizer, { capacity: '50' });
    const purchases: Promise<Reply>[] = [];
    let cancellation: Promise<Reply> | undefined;
    let cancelled = false;
    let sold = 0;
    // Keeps buying until the cancellation answers. It starts after some sales, in the middle of the others.
    while (!cancelled && purchases.length < 45) {
      purchases.push(buy(ana, eventId).then((reply) => {
        if (reply.status === 303 && ++sold === 3) {
          cancellation = cancel(organizer, eventId).finally(() => (cancelled = true));
        }
        return reply;
      }));
      await setTimeout(5);
    }
    purchases.push(buy(ana, eventId));
    await Promise.all(purchases);
    assert.equal((await cancellation!).status, 303, `round ${round}`);
    // A purchase that starts after the answer of the cancellation is always rejected.
    purchases.push(buy(ana, eventId));

    const statuses = (await Promise.all(purchases)).map((reply) => reply.status);
    const count = (status: number): number => statuses.filter((item) => item === status).length;
    assert.equal(count(303) + count(404), statuses.length, `round ${round}: ${statuses}`);
    assert.ok(count(303) >= 3 && count(404) >= 1, `round ${round}: ${statuses}`);

    const assertNoneAlive = async (): Promise<void> => {
      const tickets = await statusesOf(eventId);
      assert.equal(tickets.length, count(303), `round ${round}`);
      assert.deepEqual(tickets.filter((status) => status !== 'cancelled' && status !== 'refunded'), [], `round ${round}`);
    };
    await assertNoneAlive();
    await allAnswersDelivered(eventId);
    await assertNoneAlive();
  }
});
