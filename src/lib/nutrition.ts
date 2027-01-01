export type Meal = 'mic_dejun' | 'pranz' | 'cina' | 'gustare';
export type Unit = 'g' | 'ml';
export type Macro = 'protein' | 'carbs' | 'fat';

export const MEALS: { id: Meal; name: string; color: string; missing: string; to: string }[] = [
  { id: 'mic_dejun', name: 'Mic dejun', color: '#F6BE3B', missing: 'micul dejun', to: 'la micul dejun' },
  { id: 'pranz', name: 'Prânz', color: '#E4593A', missing: 'prânzul', to: 'la prânz' },
  { id: 'cina', name: 'Cină', color: '#14233F', missing: 'cina', to: 'la cină' },
  { id: 'gustare', name: 'Gustare', color: '#1F4FC4', missing: 'gustarea', to: 'la gustare' },
];
export const mealOf = (id: Meal) => MEALS.find((m) => m.id === id)!;
export const isMeal = (value: unknown): value is Meal => MEALS.some((m) => m.id === value);
/** Gustarea nu contează când verificăm dacă ziua e completă. */
export const MAIN_MEALS = ['mic_dejun', 'pranz', 'cina'] as const satisfies Meal[];
export const isMainMeal = (meal: Meal) => MAIN_MEALS.some((m) => m === meal);

/** Masa propusă după ora curentă, când scanerul e deschis fără o masă aleasă. */
export function mealForHour(hour: number): Meal {
  if (hour >= 4 && hour < 11) return 'mic_dejun';
  if (hour >= 11 && hour < 16) return 'pranz';
  if (hour >= 18 && hour < 23) return 'cina';
  return 'gustare';
}

export const MACROS: { id: Macro; name: string; short: string; color: string; kcal: number }[] = [
  { id: 'protein', name: 'Proteine', short: 'Proteine', color: '#7B3FA0', kcal: 4 },
  { id: 'carbs', name: 'Carbohidrați', short: 'Carbo', color: '#2F9E8F', kcal: 4 },
  { id: 'fat', name: 'Grăsimi', short: 'Grăsimi', color: '#F08AA8', kcal: 9 },
];

/** Ordinea din rezumatul zilei și din widget; în jurnal, proteinele sunt primele. */
export const SUMMARY_MACROS = (['carbs', 'fat', 'protein'] as const).map((id) => MACROS.find((m) => m.id === id)!);

/** Valori la 100 g sau 100 ml. `null` înseamnă necunoscut. */
export type Per100 = { kcal: number; protein: number | null; carbs: number | null; fat: number | null };

export const MAX_QTY = 5000;
/** O cantitate pe care jurnalul o acceptă. */
export const isQty = (qty: number | null | undefined): qty is number => typeof qty === 'number' && qty > 0 && qty <= MAX_QTY;

export const portion = (per100: number, qty: number) => (per100 * qty) / 100;

export type Totals = { kcal: number } & Record<Macro, number>;

export function totals(entries: (Per100 & { qty: number })[]): Totals {
  const sum = { kcal: 0, protein: 0, carbs: 0, fat: 0 };
  for (const e of entries) {
    // kcal se rotunjesc pe produs, ca suma din listă să dea exact totalul afișat.
    sum.kcal += Math.round(portion(e.kcal, e.qty));
    for (const m of MACROS) sum[m.id] += portion(e[m.id] ?? 0, e.qty);
  }
  return sum;
}

/** 25% proteine, 45% carbohidrați, 30% grăsimi, din caloriile zilei. */
export function macroGoals(kcal: number): Record<Macro, number> {
  return {
    protein: Math.round((kcal * 0.25) / 4),
    carbs: Math.round((kcal * 0.45) / 4),
    fat: Math.round((kcal * 0.3) / 9),
  };
}

export const kcalFromMacros = (m: Record<Macro, number>) => Math.round(4 * m.protein + 4 * m.carbs + 9 * m.fat);

/** Eticheta e credibilă dacă energia e aproape de cea calculată din macronutrienți. */
export function energyFits(kcal: number, macros: Record<Macro, number>): boolean {
  const expected = kcalFromMacros(macros);
  return Math.abs(expected - kcal) <= Math.max(15, 0.2 * expected);
}

export type Level = 'ok' | 'warn' | 'bad';

/** Verde până la limită inclusiv, portocaliu până la +10%, roșu peste. */
export function level(kcal: number, limit: number): Level {
  if (kcal <= limit) return 'ok';
  return kcal * 10 <= limit * 11 ? 'warn' : 'bad';
}

export type Profile = { sex: 'f' | 'm'; kg: number; cm: number; age: number; activity: number };

export const ACTIVITY = [
  { factor: 1.2, name: 'Sedentar', hint: 'Mai mult stai jos' },
  { factor: 1.375, name: 'Puțin activ', hint: 'Mișcare de 1–3 ori pe săptămână' },
  { factor: 1.55, name: 'Activ', hint: 'Mișcare de 3–5 ori pe săptămână' },
  { factor: 1.725, name: 'Foarte activ', hint: 'Mișcare aproape zilnic' },
];

/** Mifflin-St Jeor, rotunjit la 50 kcal. */
export function suggestLimit({ sex, kg, cm, age, activity }: Profile): number {
  const base = 10 * kg + 6.25 * cm - 5 * age + (sex === 'm' ? 5 : -161);
  return Math.round((base * activity) / 50) * 50;
}

export type DayStatus = { skipped: Meal[]; complete: boolean };

export function missingMeals(logged: Iterable<Meal>, status?: DayStatus | null): Meal[] {
  if (status?.complete) return [];
  const have = new Set([...logged, ...(status?.skipped ?? [])]);
  return MAIN_MEALS.filter((m) => !have.has(m));
}
