import assert from 'node:assert/strict';
import { test } from 'node:test';
import { parseInput } from '../src/events/dates.ts';
import { formatMoney, parseMoney } from '../src/events/money.ts';
import { createDraft, createPublished, type EventInput, eventForm, manageUrl, startApp, unique } from './support.ts';

const ctx = await startApp();
const [organizerA, organizerB] = [await ctx.organizerA(), await ctx.organizerB()];
const daysFromNow = (days: number): string => new Date(Date.now() + days * 86_400_000).toISOString().slice(0, 16);

async function countEvents(): Promise<number> {
  const { rows } = await ctx.pool.query<{ total: number }>('SELECT count(*)::int AS total FROM events WHERE name LIKE $1', ['Inválido%']);
  return rows[0]!.total;
}

test('F02-C1 rejects invalid event data', async () => {
  const invalid: Partial<EventInput>[] = [
    { capacity: '0' }, { capacity: '1.5' }, { capacity: '-1' }, { capacity: 'x' }, { capacity: '9999999999' },
    { price: '0' }, { price: '-5' }, { price: 'abc' }, { price: '' }, { venue: '' }, { startsAt: '' },
  ];
  for (const changes of invalid) {
    const reply = await organizerA.post('/organizador/eventos', eventForm({ name: `Inválido ${unique()}`, ...changes }));
    assert.equal(reply.status, 422, JSON.stringify(changes));
    assert.match(reply.body, /role="alert"/);
  }
  assert.equal((await organizerA.post('/organizador/eventos', eventForm({ name: ' ' }))).status, 422);
  assert.equal(await countEvents(), 0);
});

test('F02-C2 rejects a start date in the past, on creation and on edit', async () => {
  const past = eventForm({ name: 'Inválido', startsAt: daysFromNow(-1) });
  const created = await organizerA.post('/organizador/eventos', past);
  assert.equal(created.status, 422);
  assert.match(created.body, /precisa estar no futuro/);

  const id = await createDraft(organizerA, { name: 'Data original' });
  const edited = await organizerA.post(`${manageUrl(id)}/editar`, past);
  assert.equal(edited.status, 422);
  assert.match((await organizerA.get(manageUrl(id))).body, /<h1>Data original<\/h1>/);
});

test('F02-C3 a draft stays out of the storefront until it is published', async () => {
  const name = `Jazz ${unique()}`;
  const id = await createDraft(organizerA, { name });
  assert.doesNotMatch((await ctx.visitor().get('/')).body, new RegExp(name));
  assert.equal((await ctx.visitor().get(`/eventos/${id}`)).status, 404);

  await organizerA.post(`${manageUrl(id)}/publicar`);
  assert.match((await ctx.visitor().get('/')).body, new RegExp(name));
  assert.match((await ctx.visitor().get(`/eventos/${id}`)).body, /R\$ 100,00/);
});

test('F02-C4 the owner edits the event on its management page', async () => {
  const id = await createPublished(organizerA);
  const name = `Novo ${unique()}`;
  const reply = await organizerA.post(`${manageUrl(id)}/editar`, eventForm({ name, price: '1.250,50' }));
  assert.equal(reply.status, 303);
  for (const page of [await organizerA.get(manageUrl(id)), await ctx.visitor().get(`/eventos/${id}`)]) {
    assert.match(page.body, new RegExp(name));
    assert.match(page.body, /R\$ 1\.250,50/);
  }
});

test('F02-C5 other organizers see and change nothing', async () => {
  const name = `Secreto ${unique()}`;
  const id = await createDraft(organizerA, { name });
  assert.doesNotMatch((await organizerB.get('/organizador')).body, new RegExp(name));

  const replies = [
    await organizerB.get(manageUrl(id)),
    await organizerB.post(`${manageUrl(id)}/editar`, eventForm({ name: 'Invadido' })),
    await organizerB.post(`${manageUrl(id)}/publicar`),
  ];
  for (const reply of replies) {
    assert.equal(reply.status, 404);
    assert.doesNotMatch(reply.body, new RegExp(name));
  }
  const page = (await organizerA.get(manageUrl(id))).body;
  assert.match(page, new RegExp(name));
  assert.match(page, /Rascunho/);
});

test('X01 only organizers create events, and the event belongs to them', async () => {
  const participant = await ctx.participant();
  const name = `Inválido ${unique()}`;
  assert.equal((await participant.post('/organizador/eventos', eventForm({ name }))).status, 403);
  assert.equal((await ctx.visitor().post('/organizador/eventos', eventForm({ name }))).location, '/entrar');
  assert.equal(await countEvents(), 0);

  const mine = `Meu ${unique()}`;
  const id = await createDraft(organizerA, { name: mine });
  assert.match((await organizerA.get('/organizador')).body, new RegExp(mine));
  for (const browser of [participant, ctx.visitor()]) {
    assert.doesNotMatch((await browser.get(manageUrl(id))).body, new RegExp(mine));
  }
});

test('reads and writes money and dates', () => {
  const amounts: [string, number | null][] = [
    ['100', 10000], ['100,00', 10000], ['100.5', 10050], ['1.000,00', 100000], ['1.000', 100000], ['R$ 20,00', 2000],
    ['1,000', null], ['', null], ['1e3', null],
  ];
  for (const [text, cents] of amounts) assert.equal(parseMoney(text), cents, text);
  assert.equal(formatMoney(123456789), 'R$ 1.234.567,89');
  assert.equal(parseInput('2027-02-31T10:00'), null);
  assert.equal(parseInput('2027-02-01T10:00')?.toISOString(), '2027-02-01T13:00:00.000Z');
});
