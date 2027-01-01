import { describe, expect, it, vi } from 'vitest';

import { addEntry } from '@/db/diary';
import {
  frequentFoods, getFood, isFavorite, lastQty, listFavorites, listProducts, productByBarcode, recentFoods, remember, saveProduct, searchLocal,
  setFavorite, setProductDeleted, setProductStatus,
} from '@/db/foods';

import { stats } from './fakes/sqlite';
import { food, freshPhone, product, row, TODAY, YESTERDAY } from './support';

freshPhone();

describe('baza proprie', () => {
  it('editarea păstrează locul în listă și fotografia trimisă', async () => {
    await saveProduct(product('a'));
    vi.advanceTimersByTime(1000);
    await saveProduct(product('b'));
    const created = row('community_products', 'id', 'a')!.created_at;
    vi.advanceTimersByTime(1000);
    await saveProduct(product('a', { name: 'Nou', kcal: 5 }));
    expect((await listProducts()).map((p) => p.name)).toEqual(['Produs b', 'Nou']);
    expect(row('community_products', 'id', 'a')).toMatchObject({ created_at: created, kcal: 5, dirty: 1 });
  });
  it('verifică, șterge și readuce', async () => {
    await saveProduct(product('a', { barcode: '96385074' }));
    await setProductStatus('a', 'verificat');
    expect((await productByBarcode('96385074'))?.status).toBe('verificat');
    await setProductDeleted('a', true);
    expect(await productByBarcode('96385074')).toBeNull();
    expect(await setProductDeleted('a', false)).toBe(true);
  });
  it('nu readuce un produs al cărui cod e folosit acum de altul', async () => {
    await saveProduct(product('a', { barcode: '96385074' }));
    await setProductDeleted('a', true);
    await saveProduct(product('b', { barcode: '96385074' }));
    expect(await setProductDeleted('a', false)).toBe(false);
    expect((await listProducts()).map((p) => p.id)).toEqual(['b']);
  });
});

describe('alimente cunoscute', () => {
  it('găsește un aliment văzut, unul favorit și unul propriu; cel șters nu mai există', async () => {
    await remember(food('off:1', { name: 'Văzut' }));
    await setFavorite(food('usda:2', { name: 'Favorit' }), true);
    await saveProduct(product('a'));
    expect((await getFood('off:1'))?.name).toBe('Văzut');
    expect((await getFood('usda:2'))?.name).toBe('Favorit');
    expect((await getFood('own:a'))?.name).toBe('Produs a');
    await setProductDeleted('a', true);
    expect(await getFood('own:a')).toBeNull();
    expect(await getFood('off:404')).toBeNull();
  });
  it('varianta văzută ultima dată câștigă în fața celei din favorite', async () => {
    await setFavorite(food('off:1', { kcal: 1 }), true);
    await remember(food('off:1', { kcal: 2 }));
    expect((await listFavorites()).map((f) => f.kcal)).toEqual([2]);
  });
  it('favoritele apar de la cel mai nou și dispar când le scoți', async () => {
    for (const key of ['off:1', 'off:2', 'off:3']) {
      vi.advanceTimersByTime(1000);
      await setFavorite(food(key), true);
    }
    await setFavorite(food('off:2'), false);
    expect((await listFavorites()).map((f) => f.key)).toEqual(['off:3', 'off:1']);
    expect([await isFavorite('off:1'), await isFavorite('off:2')]).toEqual([true, false]);
  });
  it('caută fără diacritice, cu toate cuvintele, întâi în baza proprie', async () => {
    await remember(food('off:1', { name: 'Brânză de vaci', brand: 'Lăptar' }));
    await remember(food('off:2', { name: 'Brânză topită' }));
    await saveProduct(product('a', { name: 'Vaci cu brânză' }));
    expect((await searchLocal('branza VACI')).map((f) => f.key)).toEqual(['own:a', 'off:1']);
    expect(await searchLocal(' ,. ')).toEqual([]);
  });
});

describe('sugestii din jurnal', () => {
  it('propune ce mănânci des la o masă, cu ultima cantitate', async () => {
    await addEntry(YESTERDAY, 'pranz', food('off:1'), 100);
    vi.advanceTimersByTime(1000);
    await addEntry(TODAY, 'pranz', food('off:1'), 70);
    await addEntry(TODAY, 'pranz', food('off:2'), 100);
    await addEntry(TODAY, 'cina', food('off:3'), 100);
    expect((await frequentFoods('pranz', '2026-12-01')).map((s) => [s.food.key, s.qty])).toEqual([['off:1', 70]]);
    expect(await lastQty('off:1')).toBe(70);
    expect(await lastQty('off:404')).toBeNull();
  });
  it('nu mai propune un produs propriu șters', async () => {
    await saveProduct(product('a'));
    await addEntry(TODAY, 'pranz', food('own:a'), 100);
    expect(await recentFoods()).toHaveLength(1);
    await setProductDeleted('a', true);
    expect(await recentFoods()).toEqual([]);
  });
  it('citește oricâte alimente cu același număr de comenzi', async () => {
    for (let i = 0; i < 12; i++) await addEntry(TODAY, 'pranz', food(`off:${i}`), 100);
    stats.calls = 0;
    expect(await recentFoods()).toHaveLength(12);
    expect(stats.calls).toBeLessThanOrEqual(3);
  });
});
