import { plain } from '@/lib/format';
import type { Meal, Per100, Unit } from '@/lib/nutrition';

import { all, changed, first, run } from './db';

export type Food = Omit<Per100, 'kcal'> & {
  /** `own:<uuid>`, `off:<cod>` sau `usda:<id>` */
  key: string;
  kcal: number | null;
  barcode: string | null;
  name: string;
  brand: string | null;
  unit: Unit;
  serving_g: number | null;
  serving_label: string | null;
  /** Doar pentru produsele din baza proprie. */
  status?: ProductStatus;
};
export type ProductStatus = 'de_verificat' | 'verificat';

export type Product = {
  id: string; barcode: string | null; name: string; brand: string | null; unit: Unit;
  kcal: number; protein: number; carbs: number; fat: number;
  status: ProductStatus; photo_path: string | null; photo_local: string | null; updated_at: number;
};

export const productFood = (p: Product): Food => ({
  key: `own:${p.id}`, barcode: p.barcode, name: p.name, brand: p.brand, unit: p.unit,
  kcal: p.kcal, protein: p.protein, carbs: p.carbs, fat: p.fat, serving_g: null, serving_label: null, status: p.status,
});

// ───────────── Baza proprie ─────────────

export const listProducts = () => all<Product>('select * from community_products where deleted = 0 order by created_at desc');
export const getProduct = (id: string) => first<Product>('select * from community_products where id = ? and deleted = 0', id);
export const productByBarcode = (code: string) =>
  first<Product>('select * from community_products where barcode = ? and deleted = 0', code);

export type ProductInput = Omit<Product, 'updated_at' | 'photo_path'>;

export async function saveProduct(p: ProductInput) {
  await run(
    `insert into community_products (id, barcode, name, brand, unit, kcal, protein, carbs, fat, status, photo_local, created_at, updated_at)
     values (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
     on conflict (id) do update set barcode = excluded.barcode, name = excluded.name, brand = excluded.brand, unit = excluded.unit,
       kcal = excluded.kcal, protein = excluded.protein, carbs = excluded.carbs, fat = excluded.fat, status = excluded.status,
       photo_local = excluded.photo_local, deleted = 0, dirty = 1, updated_at = max(excluded.updated_at, updated_at + 1)`,
    p.id, p.barcode, p.name, p.brand, p.unit, p.kcal, p.protein, p.carbs, p.fat, p.status, p.photo_local, Date.now(), Date.now(),
  );
  changed();
}

export async function setProductStatus(id: string, status: ProductStatus) {
  await run('update community_products set status = ?, dirty = 1, updated_at = max(?, updated_at + 1) where id = ?', status, Date.now(), id);
  changed();
}

/** Întoarce `false` dacă produsul nu poate fi readus, pentru că alt produs are acum același cod. */
export async function setProductDeleted(id: string, deleted: boolean): Promise<boolean> {
  const done = await run(
    `update community_products set deleted = ?1, dirty = 1, updated_at = max(?2, updated_at + 1)
     where id = ?3 and (?1 = 1 or barcode is null or not exists (
       select 1 from community_products o where o.barcode = community_products.barcode and o.deleted = 0 and o.id <> ?3))`,
    deleted ? 1 : 0, Date.now(), id,
  );
  changed();
  return done > 0;
}

// ───────────── Alimente văzute, păstrate pentru mersul fără internet ─────────────

export async function remember(food: Food) {
  if (food.key.startsWith('own:')) return;
  await run(
    `insert into foods (food_key, barcode, food, search, seen_at) values (?, ?, ?, ?, ?)
     on conflict (food_key) do update set barcode = excluded.barcode, food = excluded.food, search = excluded.search, seen_at = excluded.seen_at`,
    food.key, food.barcode, JSON.stringify(food), plain(`${food.name} ${food.brand ?? ''}`), Date.now(),
  );
}

export async function getFood(key: string): Promise<Food | null> {
  if (key.startsWith('own:')) {
    const product = await getProduct(key.slice(4));
    return product && productFood(product);
  }
  const row =
    (await first<{ food: string }>('select food from foods where food_key = ?', key)) ??
    (await first<{ food: string }>('select food from favorites where food_key = ?', key));
  return row && JSON.parse(row.food);
}

export async function cachedByBarcode(code: string): Promise<Food | null> {
  const row = await first<{ food: string }>('select food from foods where barcode = ? order by seen_at desc', code);
  return row && JSON.parse(row.food);
}

/** Baza proprie și alimentele deja folosite. Merge și fără internet. */
export async function searchLocal(query: string): Promise<Food[]> {
  const words = plain(query).split(/[^\p{L}\p{N}]+/u).filter(Boolean);
  if (!words.length) return [];
  const matches = (text: string) => words.every((w) => plain(text).includes(w));
  const own = (await listProducts()).filter((p) => matches(`${p.name} ${p.brand ?? ''} ${p.barcode ?? ''}`)).map(productFood);
  const seen = await all<{ food: string }>(
    `select food from foods where ${words.map(() => 'instr(search, ?) > 0').join(' and ')} order by seen_at desc limit 20`,
    ...words,
  );
  return [...own, ...seen.map((r) => JSON.parse(r.food) as Food)];
}

// ───────────── Favorite ─────────────

export const listFavorites = async () => {
  const rows = await all<{ food_key: string; food: string }>('select food_key, food from favorites where deleted = 0 order by updated_at desc');
  const foods = await Promise.all(rows.map((r) => getFood(r.food_key)));
  return foods.filter((f): f is Food => f !== null);
};
export const isFavorite = async (key: string) =>
  (await first('select 1 from favorites where food_key = ? and deleted = 0', key)) !== null;

export async function setFavorite(food: Food, on: boolean) {
  await run(
    `insert into favorites (food_key, food, deleted, updated_at) values (?, ?, ?, ?)
     on conflict (food_key) do update set food = excluded.food, deleted = excluded.deleted, dirty = 1, updated_at = max(excluded.updated_at, updated_at + 1)`,
    food.key, JSON.stringify(food), on ? 0 : 1, Date.now(),
  );
  changed();
}

// ───────────── Din jurnal: ce mănânci des, ce ai mâncat ultima dată ─────────────

export type Suggestion = { food: Food; qty: number };

type JournalFood = Per100 & { food_key: string; name: string; brand: string | null; unit: Unit; qty: number };

async function toSuggestions(rows: JournalFood[]): Promise<Suggestion[]> {
  const list = await Promise.all(
    rows.map(async (r): Promise<Suggestion | null> => {
      const food = await getFood(r.food_key);
      if (food && food.kcal !== null) return { food, qty: r.qty };
      // Un produs șters din baza proprie nu se mai propune.
      if (r.food_key.startsWith('own:')) return null;
      const { qty, food_key, ...rest } = r;
      return { food: { ...rest, key: food_key, barcode: food_key.startsWith('off:') ? food_key.slice(4) : null, serving_g: null, serving_label: null }, qty };
    }),
  );
  return list.filter((s) => s !== null);
}

// SQLite ia celelalte coloane din rândul cu max(created_at), adică ultima adăugare.
const JOURNAL = `select food_key, name, brand, unit, qty, kcal, protein, carbs, fat, max(created_at) last, count(*) times
  from diary_entries where deleted = 0`;

export const frequentFoods = async (meal: Meal, since: string, limit = 6) =>
  toSuggestions(await all<JournalFood>(`${JOURNAL} and meal = ? and day >= ? group by food_key having times > 1 order by times desc, last desc limit ?`, meal, since, limit));

export const recentFoods = async (limit = 12) =>
  toSuggestions(await all<JournalFood>(`${JOURNAL} group by food_key order by last desc limit ?`, limit));

export async function lastQty(key: string): Promise<number | null> {
  const row = await first<{ qty: number }>('select qty from diary_entries where food_key = ? and deleted = 0 order by created_at desc limit 1', key);
  return row?.qty ?? null;
}
