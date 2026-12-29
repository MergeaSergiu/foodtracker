import { expect, test } from 'vitest';

import { dayWidget } from '@/lib/widget';

const total = { kcal: 1290, carbs: 138.4, fat: 45, protein: 81.6 };

test('widgetul arată caloriile rămase și macronutrienții', () => {
  const w = dayWidget(total, 2150);
  expect(w).toMatchObject({ kcal: '1.290', limit: '2.150', left: '860', leftLabel: 'libere', over: false });
  expect(w.progress).toBeCloseTo(0.6);
  expect(w.macros.map((m) => `${m.letter} ${m.grams}/${m.goal}`)).toEqual(['C 138/242', 'G 45/72', 'P 82/134']);
});

test('peste limită, bara se oprește la capăt', () => {
  expect(dayWidget({ ...total, kcal: 2460 }, 2150)).toMatchObject({ left: '310', leftLabel: 'peste limită', over: true, progress: 1 });
  expect(dayWidget({ ...total, kcal: 2150 }, 2150)).toMatchObject({ left: '0', leftLabel: 'libere', over: false });
});
