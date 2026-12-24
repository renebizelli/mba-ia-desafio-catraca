import type { FastifyRequest } from 'fastify';

/** Reads a text field of a submitted form. A missing or repeated field is an empty text. */
export function field(request: FastifyRequest, name: string): string {
  const body = request.body;
  if (typeof body !== 'object' || body === null || !Object.hasOwn(body, name)) return '';
  const value = (body as Record<string, unknown>)[name];
  // PostgreSQL text does not accept the NUL character.
  return typeof value === 'string' ? value.replaceAll('\0', '') : '';
}
