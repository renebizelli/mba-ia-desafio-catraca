import type { FastifyInstance, FastifyReply, FastifyRequest } from 'fastify';
import { isUniqueViolation, type Pool } from '../db.ts';
import { field } from '../http/form.ts';
import { html } from '../http/html.ts';
import { errorBox, sendPage } from '../http/page.ts';
import { endSession, startSession } from '../http/session.ts';
import { isValidEmail, normalizeEmail } from './email.ts';
import { hashPassword, verifyPassword } from './password.ts';
import { findCredentials, insertUser, type User } from './repository.ts';

const MIN_PASSWORD = 6;
const MAX_TEXT = 200;

interface AccountForm {
  name: string;
  email: string;
  error?: string;
}

const homeOf = (role: User['role']): string => (role === 'organizer' ? '/organizador' : '/');

function sendSignUp(request: FastifyRequest, reply: FastifyReply, form: AccountForm): FastifyReply {
  return sendPage(request, reply, {
    title: 'Criar conta',
    status: form.error ? 422 : 200,
    body: html`${errorBox(form.error)}
<form method="post" action="/cadastro">
  <label>Nome <input name="name" value="${form.name}" autocomplete="name" required></label>
  <label>E-mail <input name="email" type="email" value="${form.email}" autocomplete="email" required></label>
  <label>Senha (mínimo de ${MIN_PASSWORD} caracteres) <input name="password" type="password" autocomplete="new-password" required></label>
  <button>Criar conta</button>
</form>`,
  });
}

function sendSignIn(request: FastifyRequest, reply: FastifyReply, form: Omit<AccountForm, 'name'>): FastifyReply {
  return sendPage(request, reply, {
    title: 'Entrar',
    status: form.error ? 422 : 200,
    body: html`${errorBox(form.error)}
<form method="post" action="/entrar">
  <label>E-mail <input name="email" type="email" value="${form.email}" autocomplete="email" required></label>
  <label>Senha <input name="password" type="password" autocomplete="current-password" required></label>
  <button>Entrar</button>
</form>
<p><a href="/cadastro">Criar conta de participante</a></p>`,
  });
}

function validateSignUp(name: string, email: string, password: string): string | undefined {
  if (!name) return 'Informe o nome.';
  if (name.length > MAX_TEXT) return `O nome pode ter até ${MAX_TEXT} caracteres.`;
  if (!isValidEmail(email)) return 'Informe um e-mail válido.';
  if (password.length < MIN_PASSWORD) return `A senha precisa ter pelo menos ${MIN_PASSWORD} caracteres.`;
  if (password.length > MAX_TEXT) return `A senha pode ter até ${MAX_TEXT} caracteres.`;
  return undefined;
}

export function registerAccountRoutes(app: FastifyInstance, pool: Pool): void {
  app.get('/cadastro', (request, reply) => sendSignUp(request, reply, { name: '', email: '' }));
  app.get('/entrar', (request, reply) => sendSignIn(request, reply, { email: '' }));

  app.post('/cadastro', async (request, reply) => {
    const name = field(request, 'name').trim();
    const email = normalizeEmail(field(request, 'email'));
    const password = field(request, 'password');

    const error = validateSignUp(name, email, password);
    if (error) return sendSignUp(request, reply, { name, email, error });

    let user: User;
    try {
      // The role is fixed: organizers only come from the seed (R13).
      user = await insertUser(pool, { name, email, role: 'participant', passwordHash: await hashPassword(password) });
    } catch (cause) {
      if (!isUniqueViolation(cause, 'users_email_key')) throw cause;
      return sendSignUp(request, reply, { name, email, error: 'Este e-mail já está cadastrado.' });
    }
    await startSession(pool, reply, user.id);
    return reply.redirect(homeOf(user.role), 303);
  });

  app.post('/entrar', async (request, reply) => {
    const email = normalizeEmail(field(request, 'email'));
    const credentials = await findCredentials(pool, email);
    if (!credentials || !(await verifyPassword(field(request, 'password'), credentials.passwordHash))) {
      return sendSignIn(request, reply, { email, error: 'E-mail ou senha incorretos.' });
    }
    await startSession(pool, reply, credentials.id);
    return reply.redirect(homeOf(credentials.role), 303);
  });

  app.post('/sair', async (request, reply) => {
    await endSession(pool, request, reply);
    return reply.redirect('/', 303);
  });
}
