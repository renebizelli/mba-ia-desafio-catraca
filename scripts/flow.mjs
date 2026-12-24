// Steps 2 to 16 of the evaluator's flow, against the product that is running.
// Uses the standard gateway delays, so it takes about one minute. Needs only Node.
import assert from 'node:assert/strict';
import { webPort } from './compose.mjs';

const WEB = process.env.WEB || `http://localhost:${webPort}`;
const KEY = process.env.PARTNER_API_KEY || 'catraca-parceiro-local';
const run = Date.now().toString(36);
const DAY = 86_400_000;

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
const localDate = (days) => new Date(Date.now() + days * DAY - 3 * 3_600_000).toISOString().slice(0, 16);
const step = (name) => console.log(`ok  ${name}`);

/** A person with a browser. */
class Browser {
  #cookie = '';

  async request(path, form) {
    const response = await fetch(WEB + path, {
      method: form ? 'POST' : 'GET',
      redirect: 'manual',
      headers: this.#cookie ? { cookie: this.#cookie } : {},
      body: form && new URLSearchParams(form),
    });
    const [cookie] = response.headers.getSetCookie();
    if (cookie) this.#cookie = cookie.split(';')[0];
    return { status: response.status, location: response.headers.get('location') ?? '', text: await response.text() };
  }

  static async signIn(email, password) {
    const browser = new Browser();
    assert.equal((await browser.request('/entrar', { email, password })).status, 303, `login of ${email}`);
    return browser;
  }
}

async function api(method, path, { body, key = KEY } = {}) {
  const headers = { ...(key && { 'x-api-key': key }), ...(body && { 'content-type': 'application/json' }) };
  const response = await fetch(`${WEB}/api/partner${path}`, { method, headers, body: body && JSON.stringify(body) });
  return { status: response.status, body: await response.json() };
}

const purchase = (eventId, ending, email = 'parceiro@example.com') =>
  api('POST', `/events/${eventId}/purchases`, { body: { buyerEmail: email, cardNumber: `400000000000${ending}` } });
const listed = async (eventId) => (await api('GET', '/events')).body.find((event) => event.id === eventId);
const ticketStatus = async (id) => (await api('GET', `/tickets/${id}`)).body.status;

async function waitForStatus(id, status, limitMs) {
  const deadline = Date.now() + limitMs;
  while ((await ticketStatus(id)) !== status) {
    assert.ok(Date.now() < deadline, `${id} is not ${status} after ${limitMs} ms`);
    await sleep(200);
  }
}

const manage = (id) => `/organizador/eventos/${id}`;
const eventForm = (name, capacity, price, days = 30) => ({ name, venue: 'Bar', startsAt: localDate(days), capacity, price });

async function createEvent(organizer, form, publish = true) {
  const { status, location } = await organizer.request('/organizador/eventos', form);
  assert.equal(status, 303, `create ${form.name}`);
  const id = /evt_\w+/.exec(location)[0];
  if (publish) assert.equal((await organizer.request(`${manage(id)}/publicar`, {})).status, 303);
  return id;
}

/** Checks numbers of the dashboard by their labels. */
async function expectDashboard(organizer, id, expected) {
  const { text } = await organizer.request(manage(id));
  for (const [label, value] of Object.entries(expected)) {
    const found = new RegExp(`<dt>${label}</dt>\\s*<dd>([^<]*)</dd>`).exec(text)?.[1];
    assert.equal(found, String(value), `${label} of ${id}`);
  }
}

async function expectCheckIn(organizer, id, code, message) {
  const { text } = await organizer.request(`${manage(id)}/check-in`, { code });
  assert.ok(text.includes(message), `check-in ${code}: ${message}`);
}

async function sellAndCheckIn(a, b) {
  const name = `E1 ${run}`;
  const visitor = new Browser();
  const e1 = await createEvent(a, eventForm(name, 2, '100,00'), false);
  assert.ok(!(await visitor.request('/')).text.includes(name));
  assert.equal(await listed(e1), undefined);
  step('2 draft is hidden');

  assert.equal((await a.request('/organizador/eventos', eventForm(`Ontem ${run}`, 2, '100,00', -1))).status, 422);
  step('3 past date is rejected');

  await a.request(`${manage(e1)}/publicar`, {});
  assert.ok((await visitor.request('/')).text.includes(name));
  const onSale = await listed(e1);
  assert.deepEqual([onSale.availableSeats, onSale.priceCents], [2, 10000]);
  step('4 published event is on sale');

  const ana = new Browser();
  await ana.request('/cadastro', { name: 'Ana', email: `ana-${run}@example.com`, password: 'segredo' });
  assert.equal((await ana.request(`/eventos/${e1}/comprar`, { cardNumber: '4000000000000001' })).status, 303);
  const pending = (await ana.request('/meus-ingressos')).text;
  assert.match(pending, /pendente/);
  const c1 = /<code>(\w+)<\/code>/.exec(pending)[1];
  await sleep(5_000);
  assert.match((await ana.request('/meus-ingressos')).text, /confirmado/);
  step('5 storefront purchase is confirmed in 5 s');

  const second = await purchase(e1, '0004');
  const boughtAt = Date.now();
  assert.deepEqual([second.status, second.body.status], [202, 'pending']);
  const { ticketId: t2, code: c2 } = second.body;
  assert.equal((await listed(e1)).availableSeats, 0);
  step('6 pending purchase takes the seat');

  assert.deepEqual(await purchase(e1, '0001'), { status: 409, body: { error: 'sold_out' } });
  assert.match((await ana.request(`/eventos/${e1}`)).text, /Ingressos esgotados/);
  step('7 sold out in both channels');

  await sleep(boughtAt + 29_000 - Date.now());
  assert.equal(await ticketStatus(t2), 'pending');
  await sleep(boughtAt + 45_000 - Date.now());
  assert.equal(await ticketStatus(t2), 'declined');
  assert.equal((await listed(e1)).availableSeats, 1);
  await waitForStatus((await purchase(e1, '0001')).body.ticketId, 'confirmed', 5_000);
  step('8 refusal frees the seat');

  assert.equal((await a.request(`${manage(e1)}/editar`, eventForm(name, 1, '100,00'))).status, 422);
  assert.equal((await a.request(`${manage(e1)}/editar`, eventForm(name, 3, '150,00'))).status, 303);
  await waitForStatus((await purchase(e1, '0001')).body.ticketId, 'confirmed', 5_000);
  await expectDashboard(a, e1, {
    Confirmados: 3, Pendentes: 0, 'Check-ins': 0, 'Vagas disponíveis': 0, Receita: 'R$ 350,00', Estornados: 0,
  });
  step('9 capacity, price and revenue');

  await expectCheckIn(a, e1, c1, 'Entrada liberada');
  await expectCheckIn(a, e1, c1, 'Ingresso já utilizado');
  await expectCheckIn(a, e1, c2, 'Ingresso não confirmado');
  await expectCheckIn(a, e1, 'ZZZZZZZZ', 'Ingresso inválido para este evento');
  await expectDashboard(a, e1, { 'Check-ins': 1, Confirmados: 3 });
  step('10 check-in messages');

  assert.ok(!(await b.request('/organizador')).text.includes(name));
  const seeded = await Browser.signIn('participante@catraca.test', 'catraca-p');
  for (const person of [b, seeded, visitor]) assert.ok(!(await person.request(manage(e1))).text.includes(name));
  const e2 = await createEvent(b, eventForm(`E2 ${run}`, 1, '20,00'));
  await expectCheckIn(a, e1, (await purchase(e2, '0001')).body.code, 'Ingresso inválido para este evento');
  step('11 other people see nothing');
}

async function cancelEvent(a) {
  const name = `E3 ${run}`;
  const e3 = await createEvent(a, eventForm(name, 5, '50,00'));
  const { ticketId: t5 } = (await purchase(e3, '0003')).body;
  const boughtAt = Date.now();
  const { ticketId: t6, code: c6 } = (await purchase(e3, '0001')).body;
  await waitForStatus(t6, 'confirmed', 5_000);
  await a.request(`${manage(e3)}/cancelar`, {});
  step('12 event is cancelled');

  assert.ok(!(await new Browser().request('/')).text.includes(name));
  assert.equal(await listed(e3), undefined);
  assert.deepEqual(await purchase(e3, '0001'), { status: 404, body: { error: 'event_not_available' } });
  await waitForStatus(t6, 'refunded', 10_000);
  await waitForStatus(t5, 'cancelled', 10_000);
  assert.ok(!(await a.request(manage(e3))).text.includes('/editar'));
  assert.equal((await a.request(`${manage(e3)}/editar`, eventForm(name, 9, '50,00'))).status, 409);
  step('13 cancelled event leaves the sale and refunds');

  await sleep(boughtAt + 45_000 - Date.now());
  assert.deepEqual([await ticketStatus(t5), await ticketStatus(t6)], ['cancelled', 'refunded']);
  await expectCheckIn(a, e3, c6, 'Evento cancelado');
  await expectDashboard(a, e3, {
    Confirmados: 0, Pendentes: 0, 'Check-ins': 0, 'Vagas disponíveis': 0, Receita: 'R$ 0,00', Estornados: 1,
  });
  step('14 late answer changes nothing');
}

async function burst(a) {
  for (const label of ['E4', 'E5']) {
    const id = await createEvent(a, eventForm(`${label} ${run}`, 5, '10,00'));
    const replies = await Promise.all(Array.from({ length: 30 }, (_, n) => purchase(id, '0001', `carga${n}@example.com`)));
    const count = (status) => replies.filter((reply) => reply.status === status).length;
    assert.deepEqual([count(202), count(409)], [5, 25], label);
    await sleep(6_000);
    await expectDashboard(a, id, { Confirmados: 5, 'Vagas disponíveis': 0 });
    step(`15 burst on ${label}: 5 x 202 and 25 x 409`);
  }
}

async function apiErrors() {
  const body = { buyerEmail: 'a@example.com', cardNumber: '4000000000000001' };
  for (const key of [null, 'errada']) {
    for (const call of [['GET', '/events', { key }], ['POST', '/events/x/purchases', { key, body }], ['GET', '/tickets/x', { key }]]) {
      assert.deepEqual(await api(...call), { status: 401, body: { error: 'unauthorized' } });
    }
  }
  const invalid = await api('POST', '/events/x/purchases', { body: { ...body, cardNumber: '123' } });
  assert.deepEqual(invalid, { status: 422, body: { error: 'invalid_request' } });
  assert.deepEqual(await api('GET', '/tickets/nada'), { status: 404, body: { error: 'ticket_not_found' } });
  step('16 API errors');
}

const a = await Browser.signIn('organizador.a@catraca.test', 'catraca-a');
const b = await Browser.signIn('organizador.b@catraca.test', 'catraca-b');
const results = await Promise.allSettled([sellAndCheckIn(a, b), cancelEvent(a), burst(a), apiErrors()]);
const failures = results.filter((result) => result.status === 'rejected');
for (const { reason } of failures) console.error('FAIL', reason);
console.log(failures.length === 0 ? '\nFluxo aprovado.' : `\nFluxo reprovado: ${failures.length} parte(s).`);
process.exit(failures.length === 0 ? 0 : 1);
