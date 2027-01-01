import { int } from './format';
import { type Macro, macroGoals, SUMMARY_MACROS, type Totals } from './nutrition';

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
  macros: { id: Macro; name: string; color: string; letter: string; grams: string; goal: string; progress: number }[];
};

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
    macros: SUMMARY_MACROS.map(({ id, name, color }) => ({
      id, name, color, letter: name[0], grams: int(total[id]), goal: int(goals[id]), progress: part(total[id], goals[id]),
    })),
  };
}
