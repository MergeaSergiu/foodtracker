import { energy, firstBrand, grams, num, normalizeBarcode, unitFromQuantity } from '@/lib/off';
import { supabase } from '@/lib/supabase';

import { cachedByBarcode, type Food, productByBarcode, productFood, remember } from './foods';

type Row = Omit<Food, 'key'> & { source: string; id: string };

const toFood = ({ source, id, ...rest }: Row): Food => ({ ...rest, key: `${source}:${id}` });

export async function searchCatalog(query: string, signal: AbortSignal): Promise<Food[]> {
  const { data, error } = await supabase.rpc('search_foods', { q: query }).abortSignal(signal);
  if (error) throw error;
  return (data as Row[]).map(toFood);
}

const isComplete = (f: Food | null) => f !== null && f.kcal !== null && f.protein !== null && f.carbs !== null && f.fat !== null;

async function withTimeout<T>(ms: number, work: (signal: AbortSignal) => PromiseLike<T>): Promise<T> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), ms);
  try {
    return await work(controller.signal);
  } finally {
    clearTimeout(timer);
  }
}

async function fromServer(code: string): Promise<Food | null> {
  const { data, error } = await withTimeout(6000, (signal) =>
    supabase
      .from('off_products')
      .select('code, name, brand, unit, kcal, protein, carbs, fat, serving_g, serving_label')
      .eq('code', code)
      .abortSignal(signal)
      .maybeSingle(),
  );
  if (error) throw error;
  if (!data) return null;
  const { code: id, ...rest } = data;
  return { ...rest, key: `off:${id}`, barcode: id };
}

/** Rezerva pentru produse apărute între două importuri. Limita OFF e de 15 citiri pe minut. */
async function fromOff(code: string): Promise<Food | null> {
  const contact = process.env.EXPO_PUBLIC_OFF_CONTACT;
  const fields = 'product_name,brands,quantity,serving_size,serving_quantity,nutriments';
  const res = await withTimeout(8000, (signal) =>
    fetch(`https://world.openfoodfacts.org/api/v2/product/${code}?fields=${fields}`, {
      signal,
      headers: { 'User-Agent': `FoodTracker/1.0 (${contact || 'personal use'})` },
    }),
  );
  if (res.status === 404) return null;
  if (!res.ok) throw new Error(`Open Food Facts: ${res.status}`);
  const { product } = await res.json();
  const name = String(product?.product_name ?? '').trim().slice(0, 160);
  if (!name) return null;
  const n = product.nutriments ?? {};
  return {
    key: `off:${code}`, barcode: code, name, brand: firstBrand(product.brands), unit: unitFromQuantity(product.quantity),
    kcal: energy(n['energy-kcal_100g'], n['energy-kj_100g'] ?? n['energy_100g']),
    protein: grams(n.proteins_100g), carbs: grams(n.carbohydrates_100g), fat: grams(n.fat_100g),
    serving_g: num(product.serving_quantity) || null, serving_label: product.serving_size?.trim().slice(0, 60) || null,
  };
}

export type Lookup = { found: Food } | { found: null; offline: boolean };

/**
 * Întâi baza proprie, ca valorile corectate de tine să câștige, apoi catalogul, apoi Open Food Facts.
 * Fără internet se folosesc produsele deja văzute.
 */
export async function lookupBarcode(raw: string): Promise<Lookup> {
  const code = normalizeBarcode(raw);
  const own = await productByBarcode(code);
  if (own) return { found: productFood(own) };

  let food: Food | null = null;
  let offline = false;
  try {
    food = await fromServer(code);
  } catch {
    offline = true;
    food = await cachedByBarcode(code);
  }
  if (!isComplete(food)) {
    try {
      const fresh = await fromOff(code);
      if (fresh && (!food || isComplete(fresh))) food = fresh;
    } catch {
      // Rămâne ce am găsit până aici.
      offline ||= food === null;
    }
  }
  if (!food) return { found: null, offline };
  await remember(food);
  return { found: food };
}
