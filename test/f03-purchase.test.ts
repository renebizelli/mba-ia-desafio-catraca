import assert from 'node:assert/strict';
import { test } from 'node:test';
import { setTimeout } from 'node:timers/promises';
import { simulateAnswer } from '../src/gateway/simulator.ts';
import { startGatewayWorker } from '../src/gateway/worker.ts';
import { buy, CARD, createDraft, createPublished, eventForm, manageUrl, settled, startApp, ticketsOf } from './support.ts';

const ctx = await startApp();
const organizer = await ctx.organizerA();
const SOLD_OUT = /Ingressos esgotados/;

test('F03-C1 X02 a purchase starts pending, takes a seat and belongs to the buyer', async () => {
  const [ana, other] = [await ctx.participant(), await ctx.participant()];
  const eventId = await createPublished(organizer, { capacity: '2', name: 'Pendente' });
  const reply = await buy(ana, eventId, CARD.slowApproved);
  assert.deepEqual([reply.status, reply.location], [303, '/meus-ingressos']);

  const [ticket] = await ticketsOf(ctx.pool, eventId);
  const page = (await ana.get('/meus-ingressos')).body;
  assert.match(page, /Pendente/);
  assert.match(page, /<td>pendente<\/td>/);
  assert.match(page, new RegExp(ticket!.code));
  assert.match((await ana.get(`/eventos/${eventId}`)).body, /Vagas disponíveis<\/dt><dd>1</);
  assert.doesNotMatch((await other.get('/meus-ingressos')).body, new RegExp(ticket!.code));
});

test('F03-C2 the card ending decides the answer', () => {
  const expected: [string, boolean, 'fast' | 'slow'][] = [
    [CARD.approved, true, 'fast'], [CARD.declined, false, 'fast'],
    [CARD.slowApproved, true, 'slow'], [CARD.slowDeclined, false, 'slow'], ['4000000000001234', false, 'fast'],
  ];
  for (const [card, approved, speed] of expected) {
    const answer = simulateAnswer(card);
    assert.equal(answer.approved, approved, card);
    assert.equal(answer.delayMs < 1000 ? 'fast' : 'slow', speed, card);
  }
});

test('F03-C3 approval confirms the ticket and refusal frees the seat', async () => {
  const ana = await ctx.participant();
  const eventId = await createPublished(organizer, { capacity: '1' });
  await buy(ana, eventId, CARD.declined);
  assert.match((await ana.get(`/eventos/${eventId}`)).body, SOLD_OUT);
  assert.equal((await settled(ctx.pool, eventId))[0]!.status, 'declined');

  assert.equal((await buy(ana, eventId)).status, 303);
  assert.deepEqual((await settled(ctx.pool, eventId)).map((ticket) => ticket.status), ['declined', 'confirmed']);
});

test('F03-C4 a card without 16 digits creates no ticket', async () => {
  const ana = await ctx.participant();
  const eventId = await createPublished(organizer);
  for (const card of ['', '123', '40000000000000011', '400000000000000a', '٤٠٠٠٠٠٠٠٠٠٠٠٠٠٠١']) {
    const reply = await buy(ana, eventId, card);
    assert.equal(reply.status, 422);
    assert.match(reply.body, /16 dígitos/);
  }
  assert.equal((await ticketsOf(ctx.pool, eventId)).length, 0);
});

test('F03-C5 a sold out event says so, on the page and in the answer', async () => {
  const ana = await ctx.participant();
  const eventId = await createPublished(organizer, { capacity: '1' });
  await buy(ana, eventId);
  for (const reply of [await ana.get(`/eventos/${eventId}`), await ctx.visitor().get('/'), await buy(ana, eventId)]) {
    assert.match(reply.body, SOLD_OUT);
  }
  assert.doesNotMatch((await ana.get(`/eventos/${eventId}`)).body, /name="cardNumber"/);
  assert.equal((await ticketsOf(ctx.pool, eventId)).length, 1);
});

test('F03-C6 simultaneous purchases never exceed the capacity', async () => {
  const ana = await ctx.participant();
  for (let round = 0; round < 10; round += 1) {
    const eventId = await createPublished(organizer, { capacity: '5' });
    const replies = await Promise.all(Array.from({ length: 30 }, () => buy(ana, eventId)));
    const count = (status: number): number => replies.filter((reply) => reply.status === status).length;
    assert.deepEqual([count(303), count(409)], [5, 25], `round ${round}`);
    assert.equal((await ticketsOf(ctx.pool, eventId)).length, 5);
  }
});

test('F03-C8 an answer that was due while the product was off is delivered later', async () => {
  const { app, pool, config, organizerA, participant } = await startApp();
  const eventId = await createPublished(await organizerA());
  await buy(await participant(), eventId);
  await app.close();
  await setTimeout(500);
  assert.equal((await ticketsOf(pool, eventId))[0]!.status, 'pending');

  const errors: unknown[] = [];
  const stop = startGatewayWorker(config.databaseUrl, (error) => errors.push(error));
  assert.equal((await settled(pool, eventId))[0]!.status, 'confirmed');
  await stop();
  assert.deepEqual(errors, []);
});

test('F03-C3 answers arrive while every connection of the purchases is busy', async () => {
  const ana = await ctx.participant();
  const eventId = await createPublished(organizer);
  await buy(ana, eventId);
  const busy = await Promise.all(Array.from({ length: 20 }, () => ctx.pool.connect()));
  await setTimeout(800);
  const { rows } = await busy[0]!.query('SELECT status FROM tickets WHERE event_id = $1', [eventId]);
  for (const connection of busy) connection.release();
  assert.deepEqual(rows, [{ status: 'confirmed' }]);
});

test('X03 drafts and cancelled events do not sell', async () => {
  const ana = await ctx.participant();
  const draft = await createDraft(organizer);
  const cancelled = await createPublished(organizer);
  await ctx.pool.query(`UPDATE events SET status = 'cancelled' WHERE id = $1`, [cancelled]);
  for (const eventId of [draft, cancelled, 'evt_nada']) {
    assert.equal((await buy(ana, eventId)).status, 404);
    assert.equal((await ticketsOf(ctx.pool, eventId)).length, 0);
  }
});

test('X04 the capacity never goes below the occupied seats', async () => {
  const ana = await ctx.participant();
  const eventId = await createPublished(organizer, { capacity: '2' });
  await buy(ana, eventId);
  await buy(ana, eventId, CARD.slowApproved);
  const edit = (capacity: string) => organizer.post(`${manageUrl(eventId)}/editar`, eventForm({ capacity }));

  const rejected = await edit('1');
  assert.equal(rejected.status, 422);
  assert.match(rejected.body, /vagas ocupadas \(2\)/);
  assert.equal((await buy(ana, eventId)).status, 409);
  assert.equal((await edit('3')).status, 303);
  assert.equal((await buy(ana, eventId)).status, 303);
});

test('X05 a new price only applies to later purchases', async () => {
  const ana = await ctx.participant();
  const eventId = await createPublished(organizer, { price: '100,00' });
  await buy(ana, eventId);
  await organizer.post(`${manageUrl(eventId)}/editar`, eventForm({ price: '150,00' }));
  await buy(ana, eventId);
  assert.deepEqual((await ticketsOf(ctx.pool, eventId)).map((ticket) => ticket.price), [10000, 15000]);
});

test('visitors and organizers do not buy', async () => {
  const eventId = await createPublished(organizer);
  assert.equal((await buy(ctx.visitor(), eventId)).location, '/entrar');
  assert.equal((await buy(organizer, eventId)).status, 403);
  assert.equal((await ticketsOf(ctx.pool, eventId)).length, 0);
});
