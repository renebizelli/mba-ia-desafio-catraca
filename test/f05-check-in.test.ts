import assert from 'node:assert/strict';
import { test } from 'node:test';
import { type Browser, buy, CARD, createPublished, manageUrl, type Reply, settled, startApp, ticketsOf } from './support.ts';

const ctx = await startApp();
const organizer = await ctx.organizerA();
const ana = await ctx.participant();

const INVALID = 'Ingresso inválido para este evento';
const CANCELLED = 'Evento cancelado';
const NOT_CONFIRMED = 'Ingresso não confirmado';
const USED = 'Ingresso já utilizado';
const GRANTED = 'Entrada liberada';
const MESSAGES = [INVALID, CANCELLED, NOT_CONFIRMED, USED, GRANTED];

const checkIn = (browser: Browser, eventId: string, code: string): Promise<Reply> =>
  browser.post(`${manageUrl(eventId)}/check-in`, { code });

/** The check-in messages of a page. */
const messagesIn = (reply: Reply): string[] => MESSAGES.filter((message) => reply.body.includes(message));

async function ownerSees(eventId: string, code: string): Promise<string[]> {
  const reply = await checkIn(organizer, eventId, code);
  assert.equal(reply.status, 200);
  return messagesIn(reply);
}

/** A published event with one ticket that already has the answer of the gateway. */
async function eventWithTicket(card = CARD.approved): Promise<{ eventId: string; code: string }> {
  const eventId = await createPublished(organizer);
  await buy(ana, eventId, card);
  const [ticket] = await settled(ctx.pool, eventId);
  return { eventId, code: ticket!.code };
}

const cancel = (eventId: string) => ctx.pool.query(`UPDATE events SET status = 'cancelled' WHERE id = $1`, [eventId]);

async function checkedInAt(code: string): Promise<Date | null> {
  const { rows } = await ctx.pool.query('SELECT checked_in_at FROM tickets WHERE code = $1', [code]);
  return rows[0].checked_in_at;
}

test('F05-C1 an unknown code is invalid for the event', async () => {
  const { eventId } = await eventWithTicket();
  for (const code of ['ZZZZZZZZ', '', "' OR 1=1 --"]) {
    assert.deepEqual(await ownerSees(eventId, code), [INVALID]);
  }
});

test('F05-C2 a cancelled event lets nobody in, but another code is still invalid', async () => {
  const { eventId, code } = await eventWithTicket();
  const other = await eventWithTicket();
  await cancel(eventId);
  assert.deepEqual(await ownerSees(eventId, code), [CANCELLED]);
  assert.deepEqual(await ownerSees(eventId, 'ZZZZZZZZ'), [INVALID]);
  assert.deepEqual(await ownerSees(eventId, other.code), [INVALID]);
  assert.equal(await checkedInAt(code), null);
});

test('F05-C3 a ticket that is not confirmed does not enter', async () => {
  const eventId = await createPublished(organizer);
  await buy(ana, eventId, CARD.slowApproved);
  const [pending] = await ticketsOf(ctx.pool, eventId);
  assert.deepEqual(await ownerSees(eventId, pending!.code), [NOT_CONFIRMED]);
  assert.equal(await checkedInAt(pending!.code), null);

  const declined = await eventWithTicket(CARD.declined);
  assert.deepEqual(await ownerSees(declined.eventId, declined.code), [NOT_CONFIRMED]);

  for (const status of ['cancelled', 'refunded']) {
    await ctx.pool.query('UPDATE tickets SET status = $2 WHERE code = $1', [declined.code, status]);
    assert.deepEqual(await ownerSees(declined.eventId, declined.code), [NOT_CONFIRMED]);
  }
});

test('F05-C4 the code enters once, typed in any case, and the ticket stays confirmed', async () => {
  const { eventId, code } = await eventWithTicket();
  assert.deepEqual(await ownerSees(eventId, ` ${code.toLowerCase()} `), [GRANTED]);
  const first = await checkedInAt(code);
  assert.ok(first);
  assert.deepEqual(await ownerSees(eventId, code), [USED]);
  assert.deepEqual(await checkedInAt(code), first);
  assert.equal((await ticketsOf(ctx.pool, eventId))[0]!.status, 'confirmed');
});

test('F05-C4 simultaneous check-ins of the same code grant one entry', async () => {
  for (let round = 0; round < 5; round += 1) {
    const { eventId, code } = await eventWithTicket();
    const replies = await Promise.all(Array.from({ length: 10 }, () => checkIn(organizer, eventId, code)));
    const messages = replies.flatMap(messagesIn).sort();
    assert.deepEqual(messages, [GRANTED, ...Array<string>(9).fill(USED)].sort(), `round ${round}`);
  }
});

test('F05-C5 X09 only the owner checks in', async () => {
  const { eventId, code } = await eventWithTicket();
  assert.equal((await checkIn(await ctx.organizerB(), eventId, code)).status, 404);
  assert.equal((await checkIn(ana, eventId, code)).status, 403);
  assert.equal((await checkIn(ctx.visitor(), eventId, code)).location, '/entrar');
  assert.equal(await checkedInAt(code), null);
});

test('X09 the check-in is on the management page in every status, and another event of the owner is invalid', async () => {
  const { eventId, code } = await eventWithTicket();
  const second = await createPublished(organizer);
  assert.deepEqual(await ownerSees(second, code), [INVALID]);

  const action = `action="${manageUrl(eventId)}/check-in"`;
  for (const status of ['draft', 'published', 'cancelled']) {
    await ctx.pool.query('UPDATE events SET status = $2 WHERE id = $1', [eventId, status]);
    const page = await organizer.get(manageUrl(eventId));
    assert.ok(page.body.includes(action), status);
    assert.deepEqual(messagesIn(page), []);
  }
});

test('X10 the code of "Meus ingressos" enters only after the gateway approves', async () => {
  const buyer = await ctx.participant();
  const eventId = await createPublished(organizer);
  await buy(buyer, eventId, CARD.slowApproved);
  const code = /<code>(\w+)<\/code>/.exec((await buyer.get('/meus-ingressos')).body)![1]!;
  assert.deepEqual(await ownerSees(eventId, code), [NOT_CONFIRMED]);

  // Makes the answer of the slow card due now.
  await ctx.pool.query('UPDATE gateway_charges SET due_at = now() WHERE settled_at IS NULL');
  await settled(ctx.pool, eventId);
  assert.deepEqual(await ownerSees(eventId, code), [GRANTED]);
  assert.match((await buyer.get('/meus-ingressos')).body, /<td>confirmado<\/td>/);
});
