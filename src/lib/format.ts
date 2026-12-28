/** Formatare românească: 1.130 și 13,5. Fără Intl, ca să arate la fel pe orice telefon. */
export function int(n: number): string {
  const v = Math.round(n);
  const text = String(Math.abs(v)).replace(/\B(?=(\d{3})+$)/g, '.');
  return v < 0 ? `-${text}` : text;
}

export function dec(n: number, digits = 1): string {
  const f = 10 ** digits;
  return String(Math.round(n * f) / f).replace('.', ',');
}

/** „19 zile”, dar „20 de zile”. */
export function count(n: number, one: string, many: string): string {
  if (n === 1) return `1 ${one}`;
  const last = n % 100;
  return `${int(n)} ${n !== 0 && (last === 0 || last >= 20) ? 'de ' : ''}${many}`;
}

export function plain(text: string): string {
  return text.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');
}

/** Acceptă „13,5” și „13.5”; orice altceva este `null`. */
export function parseNumber(text: string): number | null {
  const t = text.trim();
  return /^\d+([.,]\d+)?$/.test(t) ? Number(t.replace(',', '.')) : null;
}

/** „9:5” nu e o oră; „9:05” devine „09:05”. */
export function parseTime(text: string): string | null {
  const m = /^(\d{1,2})[:.](\d{2})$/.exec(text.trim());
  if (!m || Number(m[1]) > 23 || Number(m[2]) > 59) return null;
  return `${m[1].padStart(2, '0')}:${m[2]}`;
}
