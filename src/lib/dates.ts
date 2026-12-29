/** O zi din jurnal este o dată locală „AAAA-LL-ZZ”, nu un moment UTC. */
export type Day = string;

const pad = (n: number) => String(n).padStart(2, '0');

export function toDay(date: Date): Day {
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
}

export const today = (): Day => toDay(new Date());

export function parseDay(day: Day): Date {
  const [y, m, d] = day.split('-').map(Number);
  return new Date(y, m - 1, d);
}

export function isDay(value: unknown): value is Day {
  return typeof value === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(value) && toDay(parseDay(value)) === value;
}

export function addDays(day: Day, n: number): Day {
  const date = parseDay(day);
  date.setDate(date.getDate() + n);
  return toDay(date);
}

export function atTime(day: Day, time: string): Date {
  const date = parseDay(day);
  const [h, m] = time.split(':').map(Number);
  date.setHours(h, m, 0, 0);
  return date;
}

export const MONTHS = [
  'ianuarie', 'februarie', 'martie', 'aprilie', 'mai', 'iunie',
  'iulie', 'august', 'septembrie', 'octombrie', 'noiembrie', 'decembrie',
];
export const WEEKDAYS = ['Duminică', 'Luni', 'Marți', 'Miercuri', 'Joi', 'Vineri', 'Sâmbătă'];

export function dayTitle(day: Day, now: Day = today()): string {
  const date = parseDay(day);
  const rest = `${date.getDate()} ${MONTHS[date.getMonth()]}`;
  if (day === now) return `Azi, ${rest}`;
  if (day === addDays(now, -1)) return `Ieri, ${rest}`;
  if (day === addDays(now, 1)) return `Mâine, ${rest}`;
  return `${WEEKDAYS[date.getDay()]}, ${rest}`;
}

/** Zilele lunii, cu `null` pentru celulele goale dinainte de 1. Săptămâna începe luni. */
export function monthGrid(year: number, month: number): (Day | null)[] {
  const lead = (new Date(year, month, 1).getDay() + 6) % 7;
  const count = new Date(year, month + 1, 0).getDate();
  return [
    ...Array<null>(lead).fill(null),
    ...Array.from({ length: count }, (_, i) => toDay(new Date(year, month, i + 1))),
  ];
}

/** Cele șapte zile ale săptămânii în care cade ziua, de luni până duminică. */
export function weekOf(day: Day): Day[] {
  const lead = (parseDay(day).getDay() + 6) % 7;
  return Array.from({ length: 7 }, (_, i) => addDays(day, i - lead));
}
