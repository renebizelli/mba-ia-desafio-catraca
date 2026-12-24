import assert from 'node:assert/strict';
import { test } from 'node:test';
import { SEED_ACCOUNTS, seed } from '../src/seed.ts';
import { startApp, unique } from './support.ts';

const ctx = await startApp();
const account = () => ({ name: 'Ana Souza', email: `ana-${unique()}@example.com`, password: 'segredo' });

test('F01-C1 creates an account, signs out and signs in', async () => {
  const browser = ctx.visitor();
  const form = account();
  assert.equal((await browser.post('/cadastro', form)).status, 303);
  assert.match((await browser.get('/')).body, /Ana Souza/);

  await browser.post('/sair');
  const visitorHome = (await browser.get('/')).body;
  assert.doesNotMatch(visitorHome, /Ana Souza/);
  assert.match(visitorHome, /Entrar/);

  assert.equal((await browser.post('/entrar', form)).status, 303);
  assert.match((await browser.get('/')).body, /Ana Souza/);
});

test('F01-C2 rejects bad data without a session', async () => {
  const form = account();
  await ctx.visitor().post('/cadastro', form);
  const attempts: [string, Record<string, string>, RegExp][] = [
    ['/cadastro', { ...form, email: form.email.toUpperCase() }, /já está cadastrado/],
    ['/cadastro', { ...form, email: 'ana@' }, /e-mail válido/],
    ['/cadastro', { ...account(), name: '  ' }, /Informe o nome/],
    ['/entrar', { ...form, password: 'errada' }, /E-mail ou senha incorretos/],
    ['/entrar', { email: `x-${form.email}`, password: 'errada' }, /E-mail ou senha incorretos/],
  ];
  for (const [url, body, message] of attempts) {
    const reply = await ctx.visitor().post(url, body);
    assert.equal(reply.status, 422);
    assert.match(reply.body, message);
    assert.equal(reply.hasCookie, false);
  }
});

test('F01-C3 keeps visitors and participants out of the organizer area', async () => {
  const visitor = await ctx.visitor().get('/organizador');
  assert.deepEqual([visitor.status, visitor.location], [303, '/entrar']);
  assert.equal((await (await ctx.participant()).get('/organizador')).status, 403);
  assert.equal((await (await ctx.organizerA()).get('/organizador')).status, 200);
});

test('F01-C4 the seed can run again', async () => {
  await seed(ctx.pool);
  await seed(ctx.pool);
  const { rows } = await ctx.pool.query('SELECT email FROM users WHERE email = ANY($1)', [
    SEED_ACCOUNTS.map((item) => item.email),
  ]);
  assert.equal(rows.length, 3);
  assert.equal((await (await ctx.organizerB()).get('/organizador')).status, 200);
});

test('F01-C6 the sign-up form never creates an organizer', async () => {
  const browser = ctx.visitor();
  await browser.post('/cadastro', { ...account(), role: 'organizer' });
  assert.equal((await browser.get('/organizador')).status, 403);
});

test('user text is escaped in the page', async () => {
  const browser = ctx.visitor();
  await browser.post('/cadastro', { ...account(), name: '<b>x</b>' });
  const { body } = await browser.get('/');
  assert.match(body, /&lt;b&gt;x&lt;\/b&gt;/);
  assert.doesNotMatch(body, /<b>x/);
});
