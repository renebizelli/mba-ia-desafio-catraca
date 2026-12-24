import type { Db } from '../db.ts';
import { newId } from '../ids.ts';

export type Role = 'participant' | 'organizer';

export interface User {
  id: string;
  name: string;
  email: string;
  role: Role;
}

export async function insertUser(db: Db, user: Omit<User, 'id'> & { passwordHash: string }): Promise<User> {
  const { rows } = await db.query<User>(
    `INSERT INTO users (id, name, email, password_hash, role) VALUES ($1, $2, $3, $4, $5)
     RETURNING id, name, email, role`,
    [newId('usr'), user.name, user.email, user.passwordHash, user.role],
  );
  return rows[0]!;
}

export async function findCredentials(db: Db, email: string): Promise<{ id: string; role: Role; passwordHash: string } | null> {
  const { rows } = await db.query<{ id: string; role: Role; passwordHash: string }>(
    'SELECT id, role, password_hash AS "passwordHash" FROM users WHERE email = $1',
    [email],
  );
  return rows[0] ?? null;
}
