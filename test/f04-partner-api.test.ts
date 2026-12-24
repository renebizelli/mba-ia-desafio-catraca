import assert from 'node:assert/strict';
import { test } from 'node:test';
import { buy, CARD, createDraft, createPublished, settled, startApp, ticketsOf, unique } from './support.ts';

const ctx = await startApp();
const organizer = await ctx.organizerA();
// Real HTTP: the burst must arrive on separate connections, and odd URLs must reach the server as written.
const API = await ctx.app.listen({ host: '127.0.0.1', port: 0 });
const KEY = ctx.config.partnerApiKey;

interface Answer {
  status: number;
  body: any;
}

async function call(path: string, options: { key?: string | null; body?: string; type?: string } = {}): Promise<Answer> {
  const { key = KEY, body, type = 'application/json' } = options;
  const response = await fetch(`${API}/api/partner${path}`, {
    method: body === undefined ? 'GET' : 'POST',
    headers: { ...(key !== null && { 'x-api-key': key }), ...(body !== undefined && { 'content-type': type }) },
    ...(body !== undefined && { body }),
  });
  return { status: response.status, body: await response.json() };
}

const validBody = (changes: Record<string, unknown> = {}): string =>
  JSON.stringify({ buyerEmail: `carga-${unique()}@example.com`, cardNumber: CARD.approved, ...changes });

const purchase = (eventId: string, body = validBody()): Promise<Answer> =>
  call(`/events/${eventId}/purchases`, { body });

const listed = async (eventId: string): Promise<any> =>
  (await call('/events')).body.find((event: any) => event.id === eventId);

const failure = (status: number, error: string): Answer => ({ status, body: { error } });

test('F04-C1 without the key or with a wrong one, every route answers 401', async () => {
  const eventId = await createPublished(organizer);
  for (const key of [null, '', 'errada', `${KEY}x`]) {
    for (const answer of [
      await call('/events', { key }),
      await call(`/events/${eventId}/purchases`, { key, body: validBody() }),
      await call('/events/evt_nada/purchases', { key, body: '{quebrado' }),
      await call('/events', { key, body: 'texto', type: 'application/xml' }),
      await call('/tickets/tkt_nada', { key }),
      await call('/nada', { key }),
      await call('/tickets/%E0%A4%A', { key }),
      await call(`/tickets/${'a'.repeat(300)}`, { key }),
    ]) {
      assert.deepEqual(answer, failure(401, 'unauthorized'), String(key));
    }
  }
  assert.equal((await ticketsOf(ctx.pool, eventId)).length, 0);
});

test('F04-C2 X06 the list shows the events on sale, with the same data as the screen', async () => {
  const startsAt = '2099-03-10T21:30';
  const eventId = await createPublished(organizer, { capacity: '2', price: '100,00', startsAt, name: 'Na API' });
  const draft = await createDraft(organizer);
  const cancelled = await createPublished(organizer);
  await ctx.pool.query(`UPDATE events SET status = 'cancelled' WHERE id = $1`, [cancelled]);

  assert.deepEqual(await listed(eventId), {
    id: eventId,
    name: 'Na API',
    startsAt: '2099-03-10T21:30:00-03:00',
    priceCents: 10000,
    availableSeats: 2,
  });
  assert.match((await ctx.visitor().get(`/eventos/${eventId}`)).body, /10\/03\/2099 21:30/);
  for (const hidden of [draft, cancelled]) {
    assert.equal(await listed(hidden), undefined);
    assert.deepEqual(await purchase(hidden), failure(404, 'event_not_available'));
  }
});

test('F04-C3 a purchase answers 202 with a pending ticket that takes a seat', async () => {
  const eventId = await createPublished(organizer, { capacity: '2' });
  const answer = await purchase(eventId, validBody({ cardNumber: CARD.slowDeclined, buyerEmail: ' Ana@Example.com ' }));
  const [ticket] = await ticketsOf(ctx.pool, eventId);

  assert.deepEqual(answer, { status: 202, body: { ticketId: ticket!.id, code: ticket!.code, status: 'pending' } });
  assert.equal((await listed(eventId)).availableSeats, 1);
  const { rows } = await ctx.pool.query('SELECT buyer_id, buyer_email FROM tickets WHERE id = $1', [ticket!.id]);
  assert.deepEqual(rows, [{ buyer_id: null, buyer_email: 'ana@example.com' }]);
});

test('F04-C4 purchase errors come in the order 422, 404, 409', async () => {
  const eventId = await createPublished(organizer, { capacity: '1' });
  const invalid = [
    '{quebrado',
    '',
    'null',
    '[]',
    '"texto"',
    validBody({ buyerEmail: undefined }),
    validBody({ buyerEmail: 'ana@' }),
    validBody({ buyerEmail: 'a\u0000na@example.com' }),
    validBody({ buyerEmail: ['ana@example.com'] }),
    validBody({ cardNumber: '123' }),
    validBody({ cardNumber: 4000000000000001 }),
    validBody({ cardNumber: undefined }),
  ];
  for (const event of [eventId, 'evt_nada', '%00']) {
    for (const body of invalid) {
      assert.deepEqual(await purchase(event, body), failure(422, 'invalid_request'), body);
    }
  }
  for (const type of ['text/plain', 'application/x-www-form-urlencoded', 'nada']) {
    const answer = await call(`/events/${eventId}/purchases`, { body: validBody(), type });
    assert.deepEqual(answer, failure(422, 'invalid_request'), type);
  }
  assert.equal((await ticketsOf(ctx.pool, eventId)).length, 0);

  assert.deepEqual(await purchase('evt_nada'), failure(404, 'event_not_available'));
  assert.equal((await purchase(eventId)).status, 202);
  assert.deepEqual(await purchase(eventId), failure(409, 'sold_out'));
  assert.match((await ctx.visitor().get(`/eventos/${eventId}`)).body, /Ingressos esgotados/);
});

test('F04-C4 F04-C5 odd ids answer 404 with JSON', async () => {
  for (const id of ['evt_nada', '%00', 'evt_%00x', '%E0%A4%A', '%', 'a%20b', 'a'.repeat(300)]) {
    assert.deepEqual(await purchase(id), failure(404, 'event_not_available'), id);
    assert.deepEqual(await call(`/tickets/${id}`), failure(404, 'ticket_not_found'), id);
  }
  // Outside the partner API a malformed URL keeps the answer of Fastify.
  assert.equal((await fetch(`${API}/eventos/%`)).status, 400);
});

test('F04-C5 X08 the query shows a ticket of any channel, with the same code and status', async () => {
  const ana = await ctx.participant();
  const eventId = await createPublished(organizer, { capacity: '2' });
  await buy(ana, eventId, CARD.declined);
  const fromApi = (await purchase(eventId)).body;
  const tickets = await settled(ctx.pool, eventId);
  const page = (await ana.get('/meus-ingressos')).body;

  for (const ticket of tickets) {
    assert.deepEqual(await call(`/tickets/${ticket.id}`), {
      status: 200,
      body: { ticketId: ticket.id, code: ticket.code, eventId, status: ticket.status, checkedIn: false },
    });
  }
  assert.deepEqual(tickets.map((ticket) => ticket.status), ['declined', 'confirmed']);
  assert.match(page, new RegExp(tickets[0]!.code));
  assert.equal(tickets[1]!.id, fromApi.ticketId);

  await ctx.pool.query('UPDATE tickets SET checked_in_at = now() WHERE id = $1', [fromApi.ticketId]);
  assert.equal((await call(`/tickets/${fromApi.ticketId}`)).body.checkedIn, true);
});

test('X07 30 simultaneous purchases over HTTP never exceed the capacity', async () => {
  for (let round = 0; round < 10; round += 1) {
    const eventId = await createPublished(organizer, { capacity: '5' });
    const answers = await Promise.all(Array.from({ length: 30 }, () => purchase(eventId)));
    const count = (status: number): number => answers.filter((answer) => answer.status === status).length;
    assert.deepEqual([count(202), count(409)], [5, 25], `round ${round}`);
    assert.equal((await ticketsOf(ctx.pool, eventId)).length, 5);
    assert.equal((await listed(eventId)).availableSeats, 0);
  }
});

test('X07 the storefront and the API take the same seats', async () => {
  const ana = await ctx.participant();
  const eventId = await createPublished(organizer, { capacity: '2' });
  await buy(ana, eventId);
  assert.equal((await listed(eventId)).availableSeats, 1);
  assert.equal((await purchase(eventId)).status, 202);
  assert.equal((await listed(eventId)).availableSeats, 0);
  assert.deepEqual(await purchase(eventId), failure(409, 'sold_out'));
  assert.equal((await buy(ana, eventId)).status, 409);
});
