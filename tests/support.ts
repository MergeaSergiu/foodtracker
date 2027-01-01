import { afterEach, beforeEach, vi } from 'vitest';

import { all } from '@/db/db';
import type { Food, ProductInput } from '@/db/foods';

import { files, visited } from './fakes/native';
import { raw, stats } from './fakes/sqlite';
import { resetServer } from './fakes/supabase';

export const TODAY = '2026-12-29';
export const YESTERDAY = '2026-12-28';

/** Fiecare test pornește cu baza goală, serverul gol și ceasul la 29 decembrie 2026, ora 12. */
export function freshPhone() {
  beforeEach(async () => {
    vi.useFakeTimers({ now: new Date(2026, 11, 29, 12) });
    await all('select 1');
    for (const { name } of raw.prepare("select name from sqlite_master where type = 'table'").all()) raw.exec(`delete from ${name}`);
    resetServer();
    visited.length = 0;
    files.clear();
    stats.calls = 0;
  });
  afterEach(() => void vi.useRealTimers());
}

export const food = (key: string, part: Partial<Food> = {}): Food => ({
  key, barcode: null, name: `Aliment ${key}`, brand: null, unit: 'g', kcal: 200, protein: 10, carbs: 20, fat: 5, serving_g: null, serving_label: null, ...part,
});
export const product = (id: string, part: Partial<ProductInput> = {}): ProductInput => ({
  id, barcode: null, name: `Produs ${id}`, brand: null, unit: 'g', kcal: 100, protein: 1, carbs: 2, fat: 3, status: 'de_verificat', photo_local: null, ...part,
});
/** Rândul brut din baza telefonului. */
export const row = (table: string, key: string, value: string) => raw.prepare(`select * from ${table} where ${key} = ?`).get(value);
/** Ce face `sync` după o trimitere reușită. */
export const markSent = () => ['diary_entries', 'community_products', 'goals', 'weights', 'day_status', 'favorites'].forEach((t) => raw.exec(`update ${t} set dirty = 0`));
