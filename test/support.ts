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

/** Starts the app against the gates database. Every test creates its own data. */
export async function startApp(): Promise<TestContext> {
  const config = loadConfig();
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
