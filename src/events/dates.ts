/** All dates of the product use the São Paulo offset. */
const OFFSET = '-03:00';
const OFFSET_MS = 3 * 60 * 60 * 1000;

const toLocal = (date: Date): string => new Date(date.getTime() - OFFSET_MS).toISOString();

/** `2026-12-05T21:00`, the value of a `datetime-local` field. */
export function formatInput(date: Date): string {
  return toLocal(date).slice(0, 16);
}

/** `2026-12-05T21:00:00-03:00`. */
export function formatIso(date: Date): string {
  return toLocal(date).slice(0, 19) + OFFSET;
}

/** `05/12/2026 21:00`. */
export function formatDisplay(date: Date): string {
  const [day, time] = formatInput(date).split('T') as [string, string];
  return `${day.split('-').reverse().join('/')} ${time}`;
}

/** Reads the value of a `datetime-local` field. Returns null when the date does not exist. */
export function parseInput(value: string): Date | null {
  const match = /^(\d{4}-\d{2}-\d{2}T\d{2}:\d{2})(:\d{2}(\.\d{1,3})?)?$/.exec(value);
  if (!match) return null;
  const date = new Date(`${match[1]}:00${OFFSET}`);
  // Some engines turn February 31 into March 3, so the value must survive the round trip.
  return !Number.isNaN(date.getTime()) && formatInput(date) === match[1] ? date : null;
}
