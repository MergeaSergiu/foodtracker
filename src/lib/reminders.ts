import { addDays, atTime, type Day, toDay } from './dates';
import { type DayStatus, isMeal, MAIN_MEALS, type Meal, mealOf, missingMeals } from './nutrition';

export type ReminderId = 'mic_dejun' | 'pranz' | 'cina' | 'rezumat' | 'ieri';
export type ReminderSettings = Record<ReminderId, { on: boolean; time: string }>;

/** Toate sunt oprite la început. */
export const DEFAULT_REMINDERS: ReminderSettings = {
  mic_dejun: { on: false, time: '09:00' },
  pranz: { on: false, time: '13:30' },
  cina: { on: false, time: '20:00' },
  rezumat: { on: false, time: '21:30' },
  ieri: { on: false, time: '09:00' },
};

export type Planned = { at: Date; title: string; body: string; url: string };
export type DayState = { meals: Meal[]; status: DayStatus };

/** Reminderele de masă și rezumatul se pregătesc pe o săptămână și se reiau la fiecare deschidere. */
const DAYS_AHEAD = 7;
/** „Ieri a rămas incomplet” se oprește singură după trei zile fără aplicație. */
const INCOMPLETE_AHEAD = 3;

const list = (names: string[]) => (names.length < 2 ? names.join('') : `${names.slice(0, -1).join(', ')} și ${names.at(-1)}`);

/** Ce notificări trebuie programate acum. Zilele care lipsesc din `days` sunt goale. */
export function planReminders(settings: ReminderSettings, days: Map<Day, DayState>, now: Date): Planned[] {
  const today = toDay(now);
  const plan: Planned[] = [];
  const add = (item: Planned) => {
    if (item.at > now) plan.push(item);
  };
  const missing = (day: Day) => {
    const state = days.get(day);
    return missingMeals(state?.meals ?? [], state?.status);
  };

  for (let i = 0; i < DAYS_AHEAD; i++) {
    const day = addDays(today, i);
    for (const meal of MAIN_MEALS) {
      const reminder = isMeal(meal) && settings[meal as 'mic_dejun' | 'pranz' | 'cina'];
      if (reminder && reminder.on && missing(day).includes(meal)) {
        add({ at: atTime(day, reminder.time), title: `Nu ai adăugat ${mealOf(meal).missing}`, body: 'Treci acum în jurnal ce ai mâncat?', url: `/adauga?zi=${day}&masa=${meal}` });
      }
    }
    if (settings.rezumat.on) {
      add({ at: atTime(day, settings.rezumat.time), title: 'Rezumatul zilei e gata', body: 'Vezi câte calorii ai adunat azi.', url: `/?zi=${day}` });
    }
  }
  if (settings.ieri.on) {
    // De ieri (dacă ora încă nu a trecut) până la trei dimineți de acum încolo.
    for (let i = -1; i < INCOMPLETE_AHEAD; i++) {
      const day = addDays(today, i);
      const meals = missing(day);
      if (!meals.length) continue;
      add({
        at: atTime(addDays(day, 1), settings.ieri.time),
        title: `Ieri nu ai adăugat ${list(meals.map((m) => mealOf(m).missing))}`,
        body: meals.length === 1 ? 'Completezi acum?' : 'Le completezi acum?',
        url: `/?zi=${day}`,
      });
    }
  }
  return plan.sort((a, b) => a.at.getTime() - b.at.getTime());
}
