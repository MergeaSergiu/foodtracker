import { energy, firstBrand, grams, normalizeBarcode, num, unitFromQuantity } from '../src/lib/off';

export const REQUIRED_COLUMNS = [
  'code', 'product_name', 'quantity', 'brands', 'countries_tags', 'serving_size', 'serving_quantity',
  'unique_scans_n', 'last_modified_t', 'energy-kcal_100g', 'energy-kj_100g', 'energy_100g',
  'proteins_100g', 'carbohydrates_100g', 'fat_100g', 'fiber_100g', 'sugars_100g', 'salt_100g',
] as const;
type Column = (typeof REQUIRED_COLUMNS)[number];

export type OffRow = {
  code: string; name: string; brand: string | null; unit: 'g' | 'ml';
  kcal: number | null; protein: number | null; carbs: number | null; fat: number | null;
  fiber: number | null; sugars: number | null; salt: number | null;
  serving_g: number | null; serving_label: string | null;
  in_ro: boolean; scans: number; modified_at: string | null;
};

/**
 * Se păstrează toate produsele vândute în România, chiar și fără valori (numele ajută la completare),
 * plus cele din alte țări cu valori complete și minimum 5 scanări.
 */
export function offRow(cells: string[], index: Record<string, number>): OffRow | null {
  const get = (column: Column) => cells[index[column]] ?? '';
  const inRo = get('countries_tags').split(',').includes('en:romania');
  const scans = num(get('unique_scans_n')) ?? 0;
  if (!inRo && scans < 5) return null;

  const name = get('product_name').trim().replace(/\s+/g, ' ').slice(0, 160);
  const code = normalizeBarcode(get('code'));
  if (!name || !code || code.length > 14) return null;

  const kcal = energy(get('energy-kcal_100g'), get('energy-kj_100g') || get('energy_100g'));
  const protein = grams(get('proteins_100g'));
  const carbs = grams(get('carbohydrates_100g'));
  const fat = grams(get('fat_100g'));
  if (!inRo && (kcal === null || protein === null || carbs === null || fat === null)) return null;

  const serving = num(get('serving_quantity'));
  const modified = num(get('last_modified_t'));
  return {
    code, name, brand: firstBrand(get('brands')), unit: unitFromQuantity(get('quantity')),
    kcal, protein, carbs, fat,
    fiber: grams(get('fiber_100g')), sugars: grams(get('sugars_100g')), salt: grams(get('salt_100g')),
    serving_g: serving !== null && serving > 0 && serving <= 2000 ? serving : null,
    serving_label: get('serving_size').trim().slice(0, 60) || null,
    in_ro: inRo, scans, modified_at: modified ? new Date(modified * 1000).toISOString() : null,
  };
}

const escape = (value: string) =>
  value.replace(/\\/g, '\\\\').replace(/\t/g, '\\t').replace(/\r/g, '\\r').replace(/\n/g, '\\n').replaceAll('\0', '');

/** Ordinea trebuie să fie aceeași cu COLUMNS din import-off.ts. */
export function toCopyLine(row: OffRow): string {
  return (
    [
      row.code, row.name, row.brand, row.unit, row.kcal, row.protein, row.carbs, row.fat, row.fiber, row.sugars,
      row.salt, row.serving_g, row.serving_label, row.in_ro, row.scans, row.modified_at,
    ]
      .map((v) => (v === null ? '\\N' : escape(String(v))))
      .join('\t') + '\n'
  );
}
