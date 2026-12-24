/** `R$ 1.234,50` */
export function formatMoney(cents: number): string {
  return `R$ ${formatAmount(cents)}`;
}

/** `1.234,50` */
export function formatAmount(cents: number): string {
  const whole = String(Math.trunc(cents / 100)).replace(/\B(?=(\d{3})+$)/g, '.');
  return `${whole},${String(cents % 100).padStart(2, '0')}`;
}

/** Reads `100`, `100,5`, `100.50` or `1.000,00` as cents. Returns null for any other text. */
export function parseMoney(value: string): number | null {
  const text = value.replace(/^R\$\s*/, '');
  const plain = /^\d{1,3}(\.\d{3})+(,\d{1,2})?$/.test(text) ? text.replaceAll('.', '') : text;
  const match = /^(\d{1,9})(?:[.,](\d{1,2}))?$/.exec(plain);
  return match ? Number(match[1]) * 100 + Number((match[2] ?? '').padEnd(2, '0')) : null;
}
