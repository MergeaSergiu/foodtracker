import { addDays, parseDay, today } from '@/lib/dates';

import { readDay } from './data';
import summary from './summary-ios';

export function registerWidget() {}

/** iOS primește de acum și ziua următoare, ca widgetul să treacă singur la ea la miezul nopții. */
export async function updateWidget() {
  const day = today();
  const next = addDays(day, 1);
  summary.updateTimeline([
    { date: new Date(), props: await readDay(day) },
    { date: parseDay(next), props: await readDay(next) },
  ]);
}
