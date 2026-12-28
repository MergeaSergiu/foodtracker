import { router } from 'expo-router';

import { addEntry, copyMeal, setEntriesDeleted } from '@/db/diary';
import { type Food, lastQty, remember } from '@/db/foods';
import { count } from '@/lib/format';
import { type Meal, mealOf } from '@/lib/nutrition';
import { showToast } from '@/ui/toast';

const undo = (ids: string[]) => ({ label: 'Anulează', onPress: () => void setEntriesDeleted(ids, true) });

/** Produsul fără calorii deschide formularul de completare, nu un mesaj de eroare. */
export async function openFood(food: Food, zi: string, masa: Meal, replace = false) {
  await remember(food);
  const go = replace ? router.replace : router.push;
  if (food.kcal === null) go({ pathname: '/produs', params: { din: food.key, zi, masa } });
  else go({ pathname: '/portie', params: { key: food.key, zi, masa } });
}

/** O singură atingere: cantitatea de data trecută, porția de pe ambalaj sau 100. */
export async function quickAdd(food: Food, zi: string, masa: Meal, qty?: number) {
  if (food.kcal === null) return openFood(food, zi, masa);
  const amount = qty ?? (await lastQty(food.key)) ?? food.serving_g ?? 100;
  const id = await addEntry(zi, masa, food, amount);
  showToast(`${food.name}, adăugat ${mealOf(masa).add.slice('Adaugă '.length)}`, undo([id]));
}

export async function quickCopy(from: string, masa: Meal, zi: string) {
  const ids = await copyMeal(from, masa, zi);
  showToast(count(ids.length, 'aliment adăugat', 'alimente adăugate'), undo(ids));
}
