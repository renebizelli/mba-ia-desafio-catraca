import { createHash, randomBytes } from 'node:crypto';
import type { FastifyInstance, FastifyReply, FastifyRequest } from 'fastify';
import type { Role, User } from '../accounts/repository.ts';
import type { Pool } from '../db.ts';
import { html } from './html.ts';
import { sendPage } from './page.ts';

declare module 'fastify' {
  interface FastifyRequest {
    user: User | null;
  }
}

const COOKIE = 'catraca_session';
const MAX_AGE_SECONDS = 7 * 24 * 60 * 60;

const hashToken = (token: string): string => createHash('sha256').update(token).digest('hex');

/** Fills `request.user` in every route registered after this call. */
export function loadSessions(app: FastifyInstance, pool: Pool): void {
  app.decorateRequest('user', null);
  app.addHook('preHandler', async (request) => {
    const token = request.cookies[COOKIE];
    if (!token) return;
    const { rows } = await pool.query<User>(
      `SELECT u.id, u.name, u.email, u.role
         FROM sessions s JOIN users u ON u.id = s.user_id
        WHERE s.token_hash = $1 AND s.expires_at > now()`,
      [hashToken(token)],
    );
    request.user = rows[0] ?? null;
  });
}

export async function startSession(pool: Pool, reply: FastifyReply, userId: string): Promise<void> {
  const token = randomBytes(32).toString('base64url');
  await pool.query(
    `INSERT INTO sessions (token_hash, user_id, expires_at) VALUES ($1, $2, now() + make_interval(secs => $3))`,
    [hashToken(token), userId, MAX_AGE_SECONDS],
  );
  reply.setCookie(COOKIE, token, { path: '/', httpOnly: true, sameSite: 'lax', maxAge: MAX_AGE_SECONDS });
}

export async function endSession(pool: Pool, request: FastifyRequest, reply: FastifyReply): Promise<void> {
  const token = request.cookies[COOKIE];
  if (token) await pool.query('DELETE FROM sessions WHERE token_hash = $1', [hashToken(token)]);
  reply.clearCookie(COOKIE, { path: '/' });
}

/** Route guard: visitors go to the login page and other roles receive 403. */
export function requireRole(role: Role) {
  return async (request: FastifyRequest, reply: FastifyReply): Promise<FastifyReply | undefined> => {
    if (!request.user) return reply.redirect('/entrar', 303);
    if (request.user.role === role) return undefined;
    return sendPage(request, reply, {
      status: 403,
      title: 'Acesso negado',
      body: html`<p>Esta página não está disponível para a sua conta.</p>`,
    });
  };
}
