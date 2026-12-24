import type { FastifyRequest } from 'fastify';
import { field } from '../http/form.ts';
import { html, type SafeHtml } from '../http/html.ts';
import { formatInput, parseInput } from './dates.ts';
import { formatAmount, parseMoney } from './money.ts';
import type { EventData } from './repository.ts';

const MAX_TEXT = 200;
const MAX_CAPACITY = 1_000_000;
const MAX_PRICE_CENTS = 100_000_000;

/** What the person typed, so the form can come back with the same text. */
export interface EventFormValues {
  name: string;
  venue: string;
  startsAt: string;
  capacity: string;
  price: string;
}

export const EMPTY_FORM: EventFormValues = { name: '', venue: '', startsAt: '', capacity: '', price: '' };

export function readForm(request: FastifyRequest): EventFormValues {
  const read = (name: keyof EventFormValues): string => field(request, name).trim();
  return {
    name: read('name'),
    venue: read('venue'),
    startsAt: read('startsAt'),
    capacity: read('capacity'),
    price: read('price'),
  };
}

export function toForm(event: EventData): EventFormValues {
  return {
    name: event.name,
    venue: event.venue,
    startsAt: formatInput(event.startsAt),
    capacity: String(event.capacity),
    price: formatAmount(event.priceCents),
  };
}

export type Validation = { ok: true; data: EventData } | { ok: false; error: string };

export function validateForm(form: EventFormValues, now: Date): Validation {
  const fail = (error: string): Validation => ({ ok: false, error });

  if (!form.name || form.name.length > MAX_TEXT) return fail(`Informe o nome, com até ${MAX_TEXT} caracteres.`);
  if (!form.venue || form.venue.length > MAX_TEXT) return fail(`Informe o local, com até ${MAX_TEXT} caracteres.`);

  const startsAt = parseInput(form.startsAt);
  if (!startsAt) return fail('Informe uma data e hora de início válidas.');
  if (startsAt <= now) return fail('A data de início precisa estar no futuro.');

  const capacity = /^\d{1,9}$/.test(form.capacity) ? Number(form.capacity) : 0;
  if (capacity < 1 || capacity > MAX_CAPACITY) return fail('A lotação precisa ser um número inteiro, no mínimo 1.');

  const priceCents = parseMoney(form.price);
  if (!priceCents || priceCents > MAX_PRICE_CENTS) return fail('O preço precisa ser um valor em reais maior que zero.');

  return { ok: true, data: { name: form.name, venue: form.venue, startsAt, capacity, priceCents } };
}

export function renderForm(action: string, button: string, form: EventFormValues): SafeHtml {
  return html`<form method="post" action="${action}">
  <label>Nome <input name="name" value="${form.name}" required></label>
  <label>Local <input name="venue" value="${form.venue}" required></label>
  <label>Data e hora de início <input name="startsAt" type="datetime-local" value="${form.startsAt}" required></label>
  <label>Lotação <input name="capacity" type="number" min="1" step="1" value="${form.capacity}" required></label>
  <label>Preço em reais <input name="price" inputmode="decimal" placeholder="100,00" value="${form.price}" required></label>
  <button>${button}</button>
</form>`;
}
