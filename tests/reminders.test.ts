import { describe, expect, it } from 'vitest';

import { type DayState, DEFAULT_REMINDERS, planReminders, type ReminderId, type ReminderSettings } from '@/lib/reminders';

const on = (...ids: ReminderId[]): ReminderSettings =>
  Object.fromEntries(Object.entries(DEFAULT_REMINDERS).map(([id, r]) => [id, { ...r, on: ids.includes(id as ReminderId) }])) as ReminderSettings;
const none = { skipped: [], complete: false };
const full: DayState = { meals: ['mic_dejun', 'pranz', 'cina'], status: none };
const local = (d: Date) => `${d.getMonth() + 1}-${d.getDate()} ${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
const now = new Date(2026, 11, 28, 10, 0);

describe('notificări', () => {
  it('nu programează nimic cât timp toate sunt oprite', () => {
    expect(planReminders(DEFAULT_REMINDERS, new Map(), now)).toEqual([]);
  });
  it('sare peste masa deja adăugată azi și peste ora trecută', () => {
    const days = new Map([['2026-12-28', { meals: ['pranz'], status: none } as DayState]]);
    const plan = planReminders(on('mic_dejun', 'pranz'), days, now);
    expect(local(plan[0].at)).toBe('12-29 09:00');
    expect(plan.filter((p) => p.title.includes('prânzul'))).toHaveLength(6);
    expect(plan[0].url).toBe('/adauga?zi=2026-12-29&masa=mic_dejun');
  });
  it('sare peste masa marcată ca sărită', () => {
    const days = new Map([['2026-12-28', { meals: [], status: { skipped: ['cina'], complete: false } } as DayState]]);
    expect(local(planReminders(on('cina'), days, now)[0].at)).toBe('12-29 20:00');
  });
  it('anunță ziua incompletă a doua zi, cel mult trei dimineți', () => {
    const plan = planReminders(on('ieri'), new Map([['2026-12-28', { meals: ['pranz'], status: none } as DayState]]), now);
    expect(plan.map((p) => local(p.at))).toEqual(['12-29 09:00', '12-30 09:00', '12-31 09:00']);
    expect(plan[0]).toMatchObject({ title: 'Ieri nu ai adăugat micul dejun și cina', url: '/?zi=2026-12-28' });
  });
  it('ziua de ieri contează doar dacă ora nu a trecut și lipsește ceva', () => {
    const early = new Date(2026, 11, 28, 7, 0);
    expect(planReminders(on('ieri'), new Map(), early)[0].url).toBe('/?zi=2026-12-27');
    expect(planReminders(on('ieri'), new Map([['2026-12-27', full]]), early)[0].url).toBe('/?zi=2026-12-28');
  });
  it('păstrează ora locală peste schimbarea orei', () => {
    const plan = planReminders(on('rezumat'), new Map(), new Date(2026, 9, 23, 12, 0));
    expect(new Set(plan.map((p) => p.at.getHours()))).toEqual(new Set([21]));
    expect(plan).toHaveLength(7);
  });
});
