import { randomBytes } from 'node:crypto';

/** Creates an id such as `evt_5f0c...`. */
export function newId(prefix: 'usr' | 'evt' | 'tkt'): string {
  return `${prefix}_${randomBytes(9).toString('hex')}`;
}
