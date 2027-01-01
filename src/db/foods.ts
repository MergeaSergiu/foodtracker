import { plain } from '@/lib/format';
import type { Meal, Per100, Unit } from '@/lib/nutrition';

import { all, changed, edit, first, run, upsert } from './db';
import { holdPhoto } from './photos';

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

export async function saveProduct(product: ProductInput) {
  await upsert('community_products', 'id', product, { created_at: Date.now() });
  changed();
}

export async function setProductStatus(id: string, status: ProductStatus) {
  await edit('community_products', 'id', [id], { status });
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
  if (done) holdPhoto(id, deleted);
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

/** Lipsesc din rezultat alimentele necunoscute și produsele șterse din baza proprie. */
async function getFoods(keys: string[]): Promise<Map<string, Food>> {
  const own = keys.filter((k) => k.startsWith('own:')).map((k) => k.slice(4));
  const products = own.length
    ? await all<Product>('select * from community_products where deleted = 0 and id in (select value from json_each(?))', JSON.stringify(own))
    : [];
  // Varianta din `foods` e cea mai nouă, deci vine a doua și o înlocuiește pe cea din favorite.
  const rows = keys.length > own.length
    ? await all<{ food_key: string; food: string }>(
        `with wanted as (select value from json_each(?))
         select food_key, food, 1 as turn from favorites where food_key in wanted
         union all select food_key, food, 2 from foods where food_key in wanted order by turn`, JSON.stringify(keys))
    : [];
  return new Map([
    ...products.map((p) => [`own:${p.id}`, productFood(p)] as const),
    ...rows.filter((r) => !r.food_key.startsWith('own:')).map((r) => [r.food_key, JSON.parse(r.food) as Food] as const),
  ]);
}
export const getFood = async (key: string): Promise<Food | null> => (await getFoods([key])).get(key) ?? null;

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
  const rows = await all<{ food_key: string }>('select food_key from favorites where deleted = 0 order by updated_at desc');
  const foods = await getFoods(rows.map((r) => r.food_key));
  return rows.map((r) => foods.get(r.food_key)).filter((f) => f !== undefined);
};
export const isFavorite = async (key: string) =>
  (await first('select 1 from favorites where food_key = ? and deleted = 0', key)) !== null;

export async function setFavorite(food: Food, on: boolean) {
  await upsert('favorites', 'food_key', { food_key: food.key, food: JSON.stringify(food), deleted: on ? 0 : 1 });
  changed();
}

// ───────────── Din jurnal: ce mănânci des, ce ai mâncat ultima dată ─────────────

export type Suggestion = { food: Food; qty: number };

type JournalFood = Per100 & { food_key: string; name: string; brand: string | null; unit: Unit; qty: number };

async function toSuggestions(rows: JournalFood[]): Promise<Suggestion[]> {
  const foods = await getFoods(rows.map((r) => r.food_key));
  return rows
    .map(({ food_key, name, brand, unit, qty, kcal, protein, carbs, fat }): Suggestion | null => {
      const food = foods.get(food_key);
      if (food && food.kcal !== null) return { food, qty };
      // Un produs șters din baza proprie nu se mai propune.
      if (food_key.startsWith('own:')) return null;
      const barcode = food_key.startsWith('off:') ? food_key.slice(4) : null;
      return { food: { key: food_key, barcode, name, brand, unit, kcal, protein, carbs, fat, serving_g: null, serving_label: null }, qty };
    })
    .filter((s) => s !== null);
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
