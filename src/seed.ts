import { pathToFileURL } from 'node:url';
import { hashPassword } from './accounts/password.ts';
import type { Role } from './accounts/repository.ts';
import { loadConfig } from './config.ts';
import { createPool, type Pool } from './db.ts';
import { newId } from './ids.ts';

interface SeedAccount {
  name: string;
  email: string;
  password: string;
  role: Role;
}

/** Local demonstration accounts, documented in the README. */
export const SEED_ACCOUNTS: SeedAccount[] = [
  { name: 'Organizador A', email: 'organizador.a@catraca.test', password: 'catraca-a', role: 'organizer' },
  { name: 'Organizador B', email: 'organizador.b@catraca.test', password: 'catraca-b', role: 'organizer' },
  { name: 'Participante', email: 'participante@catraca.test', password: 'catraca-p', role: 'participant' },
];

/** Creates the accounts, or restores their documented name, password and role. */
export async function seed(pool: Pool): Promise<void> {
  for (const account of SEED_ACCOUNTS) {
    await pool.query(
      `INSERT INTO users (id, name, email, password_hash, role) VALUES ($1, $2, $3, $4, $5)
       ON CONFLICT (email) DO UPDATE
         SET name = EXCLUDED.name, password_hash = EXCLUDED.password_hash, role = EXCLUDED.role`,
      [newId('usr'), account.name, account.email, await hashPassword(account.password), account.role],
    );
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const pool = createPool(loadConfig().databaseUrl);
  try {
    await seed(pool);
    console.log(`Seed aplicada: ${SEED_ACCOUNTS.length} contas.`);
  } finally {
    await pool.end();
  }
}
