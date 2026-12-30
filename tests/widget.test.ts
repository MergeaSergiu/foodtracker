import type { ReactElement } from 'react';
import { requestWidgetUpdate, type WidgetInfo } from 'react-native-android-widget';
import { describe, expect, test, vi } from 'vitest';

import { setMeta } from '@/db/db';
import { addEntry, setLimit } from '@/db/diary';
import { type DayWidget, dayWidget } from '@/lib/widget';
import { updateWidget } from '@/widget/update.android';

import { stats } from './fakes/sqlite';
import { food, freshPhone, TODAY } from './support';

vi.mock('react-native-android-widget', () => ({ requestWidgetUpdate: vi.fn(), registerWidgetTaskHandler: vi.fn() }));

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

describe('widgetul de pe Android', () => {
  freshPhone();
  const draw = async () => {
    const drawn: ReactElement<{ data: DayWidget }>[] = [];
    vi.mocked(requestWidgetUpdate).mockImplementation(async ({ renderWidget }) => void drawn.push(await renderWidget({ width: 320, height: 160 } as WidgetInfo) as ReactElement<{ data: DayWidget }>));
    await updateWidget();
    return drawn.map((w) => w.props.data);
  };

  test('arată ziua curentă pe amândouă, citită o singură dată', async () => {
    await setMeta('account', { active: true });
    await setLimit(TODAY, 1500);
    await addEntry(TODAY, 'pranz', food('off:1'), 100);
    stats.calls = 0;
    const [wide, small] = await draw();
    expect(wide).toMatchObject({ signedIn: true, kcal: '200', limit: '1.500', left: '1.300' });
    expect(small).toBe(wide);
    expect(stats.calls).toBe(3);
  });
  test('fără cont, cere autentificarea', async () => {
    expect((await draw())[0].signedIn).toBe(false);
  });
});
