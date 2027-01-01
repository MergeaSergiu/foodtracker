import { randomUUID } from 'expo-crypto';

import { addDays, type Day } from '@/lib/dates';
import { type DayStatus, isQty, type Level, level, type Meal, MEALS, missingMeals, type Per100, type Unit } from '@/lib/nutrition';

import { all, changed, edit, first, run, transaction, upsert } from './db';
import { type Food, remember } from './foods';

export type Entry = Per100 & {
  id: string; day: Day; meal: Meal; food_key: string; name: string; brand: string | null; unit: Unit; qty: number;
};

export const listDay = (day: Day) => all<Entry>('select * from diary_entries where day = ? and deleted = 0 order by created_at', day);
export const listMeal = (day: Day, meal: Meal) =>
  all<Entry>('select * from diary_entries where day = ? and meal = ? and deleted = 0 order by created_at', day, meal);
export const getEntry = (id: string) => first<Entry>('select * from diary_entries where id = ? and deleted = 0', id);

const checkQty = (qty: number) => {
  if (!isQty(qty)) throw new Error(`Cantitate imposibilă: ${qty}`);
};

const insert = (e: Omit<Entry, 'id'>, id: string, at: number) =>
  run(
    `insert into diary_entries (id, day, meal, food_key, name, brand, unit, qty, kcal, protein, carbs, fat, created_at, updated_at)
     values (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    id, e.day, e.meal, e.food_key, e.name, e.brand, e.unit, e.qty, e.kcal, e.protein, e.carbs, e.fat, at, at,
  );

/** Valorile nutriționale se copiază în jurnal, deci o corectare ulterioară nu schimbă trecutul. */
export async function addEntry(day: Day, meal: Meal, food: Food, qty: number): Promise<string> {
  if (food.kcal === null) throw new Error('Produsul nu are calorii');
  checkQty(qty);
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
  checkQty(qty);
  await edit('diary_entries', 'id', [id], { meal, qty });
  changed();
}

/** Fiecare aliment cu masa lui, ca „Anulează” să le pună înapoi și când veneau din mese diferite. */
export async function moveEntries(moves: { id: string; meal: Meal }[]) {
  await transaction(async () => {
    for (const { id: meal } of MEALS) {
      const ids = moves.filter((m) => m.meal === meal).map((m) => m.id);
      if (ids.length) await edit('diary_entries', 'id', ids, { meal });
    }
  });
  changed();
}

export async function setEntriesDeleted(ids: string[], deleted: boolean) {
  await edit('diary_entries', 'id', ids, { deleted: deleted ? 1 : 0 });
  changed();
}

export async function copyMeal(from: Day, meal: Meal, to: Day): Promise<string[]> {
  const entries = (await listMeal(from, meal)).filter((e) => isQty(e.qty));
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

export const DEFAULT_LIMIT = 2000;

/** Limita valabilă în ziua dată; zilele dinainte de prima limită o folosesc pe prima. */
function limitFor(goals: Goal[], day: Day): number {
  let found = goals[0]?.kcal ?? DEFAULT_LIMIT;
  for (const g of goals) if (g.valid_from <= day) found = g.kcal;
  return found;
}
export const getLimit = async (day: Day) => limitFor(await listGoals(), day);

export async function setLimit(from: Day, kcal: number) {
  await upsert('goals', 'valid_from', { valid_from: from, kcal });
  changed();
}

// ───────────── Zile complete și mese sărite ─────────────

const NO_STATUS: DayStatus = { skipped: [], complete: false };

/** Zilele fără nimic marcat lipsesc din rezultat. */
export async function statuses(from: Day, to: Day): Promise<Map<Day, DayStatus>> {
  const rows = await all<{ day: Day; skipped: string; complete: number }>(
    'select day, skipped, complete from day_status where deleted = 0 and day between ? and ?', from, to);
  return new Map(rows.map((r) => [r.day, { skipped: JSON.parse(r.skipped), complete: r.complete === 1 }]));
}

export async function setStatus(day: Day, status: DayStatus) {
  await upsert('day_status', 'day', { day, skipped: JSON.stringify(status.skipped), complete: status.complete ? 1 : 0 });
  changed();
}

/** „Am sărit masa” și „Anulează”. Anularea redeschide și o zi marcată completă. */
export const setSkipped = (day: Day, status: DayStatus, meal: Meal, on: boolean) =>
  setStatus(day, on ? { ...status, skipped: [...status.skipped, meal] } : { complete: false, skipped: status.skipped.filter((m) => m !== meal) });

export type DayData = { entries: Entry[]; status: DayStatus; limit: number };

/** Tot ce arată ecranele unei zile. */
export async function loadDay(day: Day): Promise<DayData> {
  return { entries: await listDay(day), status: (await statuses(day, day)).get(day) ?? NO_STATUS, limit: await getLimit(day) };
}

// ───────────── Calendar ─────────────

export type DaySummary = { kcal: number; limit: number; level: Level; missing: Meal[] };

export async function summaries(from: Day, to: Day): Promise<Map<Day, DaySummary>> {
  const rows = await all<{ day: Day; kcal: number; meals: string }>(
    `select day, sum(round(kcal * qty / 100)) kcal, group_concat(distinct meal) meals
     from diary_entries where deleted = 0 and day between ? and ? group by day`, from, to);
  const [marked, goals] = [await statuses(from, to), await listGoals()];
  return new Map(rows.map(({ day, kcal, meals }) => {
    const limit = limitFor(goals, day);
    return [day, { kcal, limit, level: level(kcal, limit), missing: missingMeals(meals.split(',') as Meal[], marked.get(day)) }];
  }));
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
  if (kg === null) await edit('weights', 'day', [day], { deleted: 1 });
  else await upsert('weights', 'day', { day, kg });
  changed();
}
