import { randomUUID } from 'expo-crypto';

import { addDays, type Day } from '@/lib/dates';
import { type DayStatus, type Meal, missingMeals, type Per100, type Unit } from '@/lib/nutrition';

import { all, changed, first, run, transaction } from './db';
import { type Food, remember } from './foods';

export type Entry = Per100 & {
  id: string; day: Day; meal: Meal; food_key: string; name: string; brand: string | null; unit: Unit; qty: number;
};

export const listDay = (day: Day) => all<Entry>('select * from diary_entries where day = ? and deleted = 0 order by created_at', day);
export const listMeal = (day: Day, meal: Meal) =>
  all<Entry>('select * from diary_entries where day = ? and meal = ? and deleted = 0 order by created_at', day, meal);
export const getEntry = (id: string) => first<Entry>('select * from diary_entries where id = ? and deleted = 0', id);

const insert = (e: Omit<Entry, 'id'>, id: string, at: number) =>
  run(
    `insert into diary_entries (id, day, meal, food_key, name, brand, unit, qty, kcal, protein, carbs, fat, created_at, updated_at)
     values (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    id, e.day, e.meal, e.food_key, e.name, e.brand, e.unit, e.qty, e.kcal, e.protein, e.carbs, e.fat, at, at,
  );

/** Valorile nutriționale se copiază în jurnal, deci o corectare ulterioară nu schimbă trecutul. */
export async function addEntry(day: Day, meal: Meal, food: Food, qty: number): Promise<string> {
  if (food.kcal === null) throw new Error('Produsul nu are calorii');
  const id = randomUUID();
  await remember(food);
  await insert(
    { day, meal, food_key: food.key, name: food.name, brand: food.brand, unit: food.unit, qty, kcal: food.kcal, protein: food.protein, carbs: food.carbs, fat: food.fat },
    id, Date.now(),
  );
  changed();
  return id;
}

export async function updateEntry(id: string, meal: Meal, qty: number) {
  await run('update diary_entries set meal = ?, qty = ?, dirty = 1, updated_at = max(?, updated_at + 1) where id = ?', meal, qty, Date.now(), id);
  changed();
}

/** Fiecare aliment cu masa lui, ca „Anulează” să le pună înapoi și când veneau din mese diferite. */
export async function moveEntries(moves: { id: string; meal: Meal }[]) {
  await transaction(async () => {
    for (const { id, meal } of moves) {
      await run('update diary_entries set meal = ?, dirty = 1, updated_at = max(?, updated_at + 1) where id = ?', meal, Date.now(), id);
    }
  });
  changed();
}

export async function setEntriesDeleted(ids: string[], deleted: boolean) {
  await transaction(async () => {
    for (const id of ids) {
      await run('update diary_entries set deleted = ?, dirty = 1, updated_at = max(?, updated_at + 1) where id = ?', deleted ? 1 : 0, Date.now(), id);
    }
  });
  changed();
}

export async function copyMeal(from: Day, meal: Meal, to: Day): Promise<string[]> {
  const entries = await listMeal(from, meal);
  const ids = entries.map(() => randomUUID());
  const at = Date.now();
  await transaction(async () => {
    for (const [i, e] of entries.entries()) await insert({ ...e, day: to }, ids[i], at + i);
  });
  changed();
  return ids;
}

// ───────────── Limita de calorii ─────────────

export type Goal = { valid_from: Day; kcal: number };
export const listGoals = () => all<Goal>('select valid_from, kcal from goals where deleted = 0 order by valid_from');

/** Limita valabilă în ziua dată; zilele dinainte de prima limită o folosesc pe prima. */
export function limitFor(goals: Goal[], day: Day): number | null {
  let found = goals[0]?.kcal ?? null;
  for (const g of goals) if (g.valid_from <= day) found = g.kcal;
  return found;
}

export async function setLimit(from: Day, kcal: number) {
  await run(
    `insert into goals (valid_from, kcal, updated_at) values (?, ?, ?)
     on conflict (valid_from) do update set kcal = excluded.kcal, deleted = 0, dirty = 1, updated_at = max(excluded.updated_at, updated_at + 1)`,
    from, kcal, Date.now(),
  );
  changed();
}

// ───────────── Zile complete și mese sărite ─────────────

const NO_STATUS: DayStatus = { skipped: [], complete: false };

export async function getStatus(day: Day): Promise<DayStatus> {
  const row = await first<{ skipped: string; complete: number }>('select skipped, complete from day_status where day = ? and deleted = 0', day);
  return row ? { skipped: JSON.parse(row.skipped), complete: row.complete === 1 } : NO_STATUS;
}

export async function setStatus(day: Day, status: DayStatus) {
  await run(
    `insert into day_status (day, skipped, complete, updated_at) values (?, ?, ?, ?)
     on conflict (day) do update set skipped = excluded.skipped, complete = excluded.complete, deleted = 0, dirty = 1, updated_at = max(excluded.updated_at, updated_at + 1)`,
    day, JSON.stringify(status.skipped), status.complete ? 1 : 0, Date.now(),
  );
  changed();
}

// ───────────── Calendar ─────────────

export type DaySummary = { day: Day; kcal: number; missing: Meal[] };

export async function summaries(from: Day, to: Day): Promise<Map<Day, DaySummary>> {
  const rows = await all<{ day: Day; kcal: number; meals: string }>(
    `select day, sum(round(kcal * qty / 100)) kcal, group_concat(distinct meal) meals
     from diary_entries where deleted = 0 and day between ? and ? group by day`, from, to);
  const statuses = await all<{ day: Day; skipped: string; complete: number }>('select * from day_status where deleted = 0 and day between ? and ?', from, to);
  const byDay = new Map(statuses.map((s) => [s.day, { skipped: JSON.parse(s.skipped), complete: s.complete === 1 } as DayStatus]));
  return new Map(rows.map((r) => [r.day, { day: r.day, kcal: r.kcal, missing: missingMeals(r.meals.split(',') as Meal[], byDay.get(r.day)) }]));
}

export type TopFood = { food_key: string; name: string; times: number; kcal: number };

/** Ultimele 30 de zile, cu tot cu ziua dată. Fiecare adăugare se numără o dată, indiferent de cantitate. */
export const topFoods = (until: Day, by: 'times' | 'kcal', limit = 20) =>
  all<TopFood>(
    `select food_key, name, count(*) times, sum(round(kcal * qty / 100)) kcal, max(created_at) last
     from diary_entries where deleted = 0 and day between ? and ? group by food_key order by ${by} desc, last desc limit ?`,
    addDays(until, -29), until, limit);

// ───────────── Greutate ─────────────

export type Weight = { day: Day; kg: number };
export const listWeights = () => all<Weight>('select day, kg from weights where deleted = 0 order by day');

export async function setWeight(day: Day, kg: number | null) {
  if (kg === null) {
    await run('update weights set deleted = 1, dirty = 1, updated_at = max(?, updated_at + 1) where day = ?', Date.now(), day);
  } else {
    await run(
      `insert into weights (day, kg, updated_at) values (?, ?, ?)
       on conflict (day) do update set kg = excluded.kg, deleted = 0, dirty = 1, updated_at = max(excluded.updated_at, updated_at + 1)`,
      day, kg, Date.now(),
    );
  }
  changed();
}
