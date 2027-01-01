/** Reguli comune pentru datele Open Food Facts, folosite de aplicație și de scriptul de import. */

export type Nutrition = { kcal: number | null; protein: number | null; carbs: number | null; fat: number | null };
export const isComplete = (n: Nutrition) => n.kcal !== null && n.protein !== null && n.carbs !== null && n.fat !== null;

export function num(value: unknown): number | null {
  if (value === null || value === undefined || value === '') return null;
  const n = typeof value === 'number' ? value : Number(String(value).trim().replace(',', '.'));
  return Number.isFinite(n) ? n : null;
}

const round = (n: number) => Math.round(n * 100) / 100;

/** O valoare imposibilă la 100 g devine „necunoscută”, niciodată zero. */
export function grams(value: unknown): number | null {
  const n = num(value);
  return n !== null && n >= 0 && n <= 100 ? round(n) : null;
}

/** kcal la 100 g; dacă lipsesc sau sunt imposibile, se calculează din kJ. */
export function energy(kcal: unknown, kj: unknown): number | null {
  const direct = num(kcal);
  if (direct !== null && direct >= 0 && direct <= 950) return round(direct);
  const joules = num(kj);
  if (joules !== null && joules >= 0 && joules / 4.184 <= 950) return round(joules / 4.184);
  return null;
}

/** Porția de pe ambalaj, în grame. */
export function serving(value: unknown): number | null {
  const n = num(value);
  return n !== null && n > 0 && n <= 2000 ? n : null;
}

/** Forma standard a unui cod de bare: 8 cifre pentru EAN-8, altfel 13 (UPC-A primește un zero în față). */
export function normalizeBarcode(raw: string): string {
  const digits = raw.replace(/\D/g, '').replace(/^0+/, '');
  if (!digits) return '';
  return digits.padStart(digits.length <= 8 ? 8 : 13, '0');
}

/** Verifică cifra de control EAN/UPC. */
export function isValidBarcode(raw: string): boolean {
  const code = normalizeBarcode(raw);
  if (code.length !== 8 && code.length !== 13) return false;
  let sum = 0;
  for (let i = 0; i < code.length - 1; i++) {
    sum += Number(code[code.length - 2 - i]) * (i % 2 === 0 ? 3 : 1);
  }
  return (10 - (sum % 10)) % 10 === Number(code[code.length - 1]);
}

/** Băuturile au valorile la 100 ml. OFF nu spune asta direct, dar cantitatea de pe ambalaj da. */
export function unitFromQuantity(quantity: string | null | undefined): 'g' | 'ml' {
  return /\d\s*(ml|cl|dl|l|litr\w*)\b/i.test(quantity ?? '') ? 'ml' : 'g';
}

export function firstBrand(brands: string | null | undefined): string | null {
  return brands?.split(',')[0]?.trim().slice(0, 80) || null;
}
