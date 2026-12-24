import { buildApp } from './app.ts';
import { loadConfig } from './config.ts';
import { createPool } from './db.ts';
import { migrate } from './migrate.ts';
import { seed } from './seed.ts';

const config = loadConfig();
const pool = createPool(config.databaseUrl);
await migrate(pool);
await seed(pool);

const app = await buildApp(config, pool, { logger: true });
await app.listen({ host: '0.0.0.0', port: config.port });

for (const signal of ['SIGINT', 'SIGTERM'] as const) {
  process.once(signal, async () => {
    await app.close();
    await pool.end();
    process.exit(0);
  });
}
