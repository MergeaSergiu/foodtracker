import { getMeta } from '@/db/db';
import { getLimit, listDay } from '@/db/diary';
import { type Day, today } from '@/lib/dates';
import { totals } from '@/lib/nutrition';
import { type DayWidget, dayWidget } from '@/lib/widget';

/** Citește din baza de pe telefon, deci merge și fără internet, și cu aplicația închisă. */
export async function readDay(day: Day = today()): Promise<DayWidget> {
  const account = await getMeta<{ active: boolean }>('account');
  return dayWidget(totals(await listDay(day)), await getLimit(day), account?.active === true);
}
