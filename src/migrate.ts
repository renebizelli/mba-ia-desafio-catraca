import { readdir, readFile } from 'node:fs/promises';
import { type Pool, withTransaction } from './db.ts';

const directory = new URL('../db/migrations/', import.meta.url);
const LOCK_KEY = 7_201_001;

/** Applies each file of db/migrations once, in name order. Safe to run in parallel processes. */
export async function migrate(pool: Pool): Promise<void> {
  const files = (await readdir(directory)).filter((name) => name.endsWith('.sql')).sort();
  await withTransaction(pool, async (tx) => {
    await tx.query('SELECT pg_advisory_xact_lock($1)', [LOCK_KEY]);
    await tx.query('CREATE TABLE IF NOT EXISTS migrations (name text PRIMARY KEY, applied_at timestamptz NOT NULL DEFAULT now())');
    const { rows } = await tx.query<{ name: string }>('SELECT name FROM migrations');
    const applied = new Set(rows.map((row) => row.name));
    for (const file of files) {
      if (applied.has(file)) continue;
      await tx.query(await readFile(new URL(file, directory), 'utf8'));
      await tx.query('INSERT INTO migrations (name) VALUES ($1)', [file]);
    }
  });
}
