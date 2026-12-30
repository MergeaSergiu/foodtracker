import { int } from './format';
import { macroGoals, type Totals } from './nutrition';

/** Tot ce arată widgetul, gata formatat: pe iOS, codul lui nu are acces la funcțiile aplicației. */
export type DayWidget = {
  signedIn: boolean;
  over: boolean;
  /** Între 0 și 1. */
  progress: number;
  kcal: string;
  limit: string;
  left: string;
  leftLabel: string;
  macros: { id: 'carbs' | 'fat' | 'protein'; name: string; letter: string; grams: string; goal: string; progress: number }[];
};

const NAMES = [
  { id: 'carbs', name: 'Carbohidrați', letter: 'C' },
  { id: 'fat', name: 'Grăsimi', letter: 'G' },
  { id: 'protein', name: 'Proteine', letter: 'P' },
] as const;

const part = (value: number, of: number) => (of > 0 ? Math.min(1, Math.max(0, value / of)) : 0);

export function dayWidget(total: Totals, limit: number, signedIn = true): DayWidget {
  const goals = macroGoals(limit);
  const over = total.kcal > limit;
  return {
    signedIn,
    over,
    progress: part(total.kcal, limit),
    kcal: int(total.kcal),
    limit: int(limit),
    left: int(Math.abs(limit - total.kcal)),
    leftLabel: over ? 'peste limită' : 'libere',
    macros: NAMES.map((m) => ({ ...m, grams: int(total[m.id]), goal: int(goals[m.id]), progress: part(total[m.id], goals[m.id]) })),
  };
}
