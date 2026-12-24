import { randomBytes } from 'node:crypto';
import { after } from 'node:test';
import type { FastifyInstance } from 'fastify';
import { buildApp } from '../src/app.ts';
import { type Config, loadConfig } from '../src/config.ts';
import { createPool, type Pool } from '../src/db.ts';
import { migrate } from '../src/migrate.ts';
import { SEED_ACCOUNTS, seed } from '../src/seed.ts';

export const unique = (): string => randomBytes(5).toString('hex');

export interface Reply {
  status: number;
  location: string | undefined;
  body: string;
  hasCookie: boolean;
}

/** A person with a browser: keeps the session cookie between requests. */
export class Browser {
  private cookie = '';
  private readonly app: FastifyInstance;

  constructor(app: FastifyInstance) {
    this.app = app;
  }

  get(url: string): Promise<Reply> {
    return this.send('GET', url);
  }

  post(url: string, form: Record<string, string> = {}): Promise<Reply> {
    return this.send('POST', url, form);
  }

  private async send(method: 'GET' | 'POST', url: string, form?: Record<string, string>): Promise<Reply> {
    const response = await this.app.inject({
      method,
      url,
      headers: {
        ...(this.cookie && { cookie: this.cookie }),
        ...(form && { 'content-type': 'application/x-www-form-urlencoded' }),
      },
      ...(form && { payload: new URLSearchParams(form).toString() }),
    });
    const session = response.cookies.find((item) => item.name === 'catraca_session');
    if (session) this.cookie = session.value ? `${session.name}=${session.value}` : '';
    return {
      status: response.statusCode,
      location: response.headers.location as string | undefined,
      body: response.body,
      hasCookie: Boolean(session?.value),
    };
  }
}

export interface TestContext {
  app: FastifyInstance;
  pool: Pool;
  config: Config;
  visitor(): Browser;
  organizerA(): Promise<Browser>;
  organizerB(): Promise<Browser>;
  participant(): Promise<Browser>;
}

/** Creates an empty database, so test files do not see each other's data or gateway answers. */
async function createDatabase(serverUrl: string): Promise<string> {
  const name = `test_${unique()}`;
  const server = createPool(serverUrl);
  await server.query(`CREATE DATABASE ${name}`);
  await server.end();
  const url = new URL(serverUrl);
  url.pathname = `/${name}`;
  return url.href;
}

/** Starts the app with its own database. */
export async function startApp(): Promise<TestContext> {
  const loaded = loadConfig();
  const config = { ...loaded, databaseUrl: await createDatabase(loaded.databaseUrl) };
  const pool = createPool(config.databaseUrl);
  await migrate(pool);
  await seed(pool);
  const app = await buildApp(config, pool);
  after(async () => {
    await app.close();
    await pool.end();
  });

  const visitor = (): Browser => new Browser(app);
  const signIn = async (index: number): Promise<Browser> => {
    const { email, password } = SEED_ACCOUNTS[index]!;
    const browser = visitor();
    await browser.post('/entrar', { email, password });
    return browser;
  };
  return {
    app,
    pool,
    config,
    visitor,
    organizerA: () => signIn(0),
    organizerB: () => signIn(1),
    participant: async () => {
      const browser = visitor();
      await browser.post('/cadastro', { name: 'Ana', email: `ana-${unique()}@example.com`, password: 'segredo' });
      return browser;
    },
  };
}

export interface EventInput {
  name: string;
  venue: string;
  startsAt: string;
  capacity: string;
  price: string;
}

/** A valid event form, 30 days from now. */
export function eventForm(changes: Partial<EventInput> = {}): EventInput & Record<string, string> {
  const startsAt = new Date(Date.now() + 30 * 86_400_000).toISOString().slice(0, 16);
  return { name: `Show ${unique()}`, venue: 'Bar do Zé', startsAt, capacity: '10', price: '100,00', ...changes };
}

export const manageUrl = (eventId: string): string => `/organizador/eventos/${eventId}`;

/** Creates an event through the organizer's form and returns its id. */
export async function createDraft(organizer: Browser, changes: Partial<EventInput> = {}): Promise<string> {
  const reply = await organizer.post('/organizador/eventos', eventForm(changes));
  const id = /eventos\/(evt_\w+)/.exec(reply.location ?? '')?.[1];
  if (!id) throw new Error(`Event not created: ${reply.status}`);
  return id;
}

export async function createPublished(organizer: Browser, changes: Partial<EventInput> = {}): Promise<string> {
  const id = await createDraft(organizer, changes);
  await organizer.post(`${manageUrl(id)}/publicar`);
  return id;
}

export const CARD = {
  approved: '4000000000000001',
  declined: '4000000000000002',
  slowApproved: '4000000000000003',
  slowDeclined: '4000000000000004',
};

/** Buys on the storefront. Returns the reply of the purchase. */
export function buy(browser: Browser, eventId: string, cardNumber = CARD.approved): Promise<Reply> {
  return browser.post(`/eventos/${eventId}/comprar`, { cardNumber });
}

export interface StoredTicket {
  id: string;
  code: string;
  status: string;
  price: number;
}

/** The tickets of an event, from the oldest to the newest. */
export async function ticketsOf(pool: Pool, eventId: string): Promise<StoredTicket[]> {
  const { rows } = await pool.query<StoredTicket>(
    'SELECT id, code, status, price_cents AS price FROM tickets WHERE event_id = $1 ORDER BY created_at, id',
    [eventId],
  );
  return rows;
}

/** Waits until no ticket of the event is pending. */
export async function settled(pool: Pool, eventId: string): Promise<StoredTicket[]> {
  const deadline = Date.now() + 10_000;
  for (;;) {
    const tickets = await ticketsOf(pool, eventId);
    if (tickets.every((ticket) => ticket.status !== 'pending')) return tickets;
    if (Date.now() > deadline) throw new Error('The gateway did not answer in time');
    await new Promise((resolve) => setTimeout(resolve, 50));
  }
}
