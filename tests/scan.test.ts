import { afterEach, describe, expect, it, vi } from 'vitest';

import { lookupBarcode } from '@/db/catalog';
import { addEntry, listDay } from '@/db/diary';
import { remember, saveProduct } from '@/db/foods';
import { openFood, quickAdd, quickCopy } from '@/hooks/use-add-food';
import { showUndo } from '@/ui/toast';

import { visited } from './fakes/native';
import { put, server } from './fakes/supabase';
import { food, freshPhone, product, TODAY, YESTERDAY } from './support';

vi.mock('@/ui/toast', () => ({ showUndo: vi.fn() }));
freshPhone();
afterEach(() => void vi.unstubAllGlobals());

const CODE = '5449000000996';
const catalog = (part = {}) => put('off_products', { code: CODE, name: 'Din catalog', unit: 'ml', kcal: 42, protein: 0, carbs: 10.6, fat: 0, ...part });
const off = (product: object | null) => {
  const fetch = vi.fn(async () => ({ status: product ? 200 : 404, ok: !!product, json: async () => ({ product }) }));
  vi.stubGlobal('fetch', fetch);
  return fetch;
};
const FULL = { product_name: 'Din OFF', quantity: '330 ml', nutriments: { 'energy-kcal_100g': 40, proteins_100g: 1, carbohydrates_100g: 2, fat_100g: 3 } };

describe('scanarea unui cod', () => {
  it('produsul propriu câștigă în fața catalogului', async () => {
    catalog();
    await saveProduct(product('a', { barcode: CODE, name: 'Al meu' }));
    expect(await lookupBarcode(CODE)).toMatchObject({ found: { key: 'own:a', name: 'Al meu' } });
  });
  it('ia un produs complet din catalog, fără să întrebe Open Food Facts', async () => {
    catalog();
    const fetch = off(FULL);
    expect(await lookupBarcode(CODE)).toMatchObject({ found: { key: `off:${CODE}`, barcode: CODE, kcal: 42 } });
    expect(fetch).not.toHaveBeenCalled();
  });
  it('completează din Open Food Facts un produs fără valori', async () => {
    catalog({ kcal: null });
    off(FULL);
    expect(await lookupBarcode(CODE)).toMatchObject({ found: { name: 'Din OFF', kcal: 40, unit: 'ml' } });
  });
  it('ignoră o porție imposibilă din Open Food Facts', async () => {
    off({ ...FULL, serving_quantity: -30 });
    expect(await lookupBarcode(CODE)).toMatchObject({ found: { serving_g: null } });
  });
  it('spune dacă produsul nu există sau dacă nu e internet', async () => {
    off(null);
    expect(await lookupBarcode(CODE)).toEqual({ found: null, offline: false });
    server.offline = true;
    vi.stubGlobal('fetch', async () => { throw new Error('Network request failed'); });
    expect(await lookupBarcode(CODE)).toEqual({ found: null, offline: true });
  });
  it('fără internet folosește produsul văzut înainte', async () => {
    await remember(food(`off:${CODE}`, { barcode: CODE, name: 'Văzut' }));
    server.offline = true;
    expect(await lookupBarcode(CODE)).toMatchObject({ found: { name: 'Văzut' } });
  });
});

describe('adăugarea rapidă', () => {
  it('folosește cantitatea de data trecută, apoi porția, apoi 100', async () => {
    await quickAdd(food('off:1', { serving_g: 40 }), TODAY, 'pranz');
    await quickAdd(food('off:2'), TODAY, 'pranz');
    await addEntry(YESTERDAY, 'pranz', food('off:3', { serving_g: 40 }), 65);
    await quickAdd(food('off:3', { serving_g: 40 }), TODAY, 'pranz');
    expect((await listDay(TODAY)).map((e) => e.qty).toSorted((a, b) => a - b)).toEqual([40, 65, 100]);
  });
  it('sare peste o porție imposibilă păstrată pe telefon', async () => {
    await quickAdd(food('off:1', { serving_g: -30 }), TODAY, 'pranz');
    await quickAdd(food('off:2', { serving_g: 1e9 }), TODAY, 'pranz');
    expect((await listDay(TODAY)).map((e) => e.qty)).toEqual([100, 100]);
  });
  it('se poate anula', async () => {
    await quickAdd(food('off:1', { name: 'Măr' }), TODAY, 'pranz');
    const [text, undo] = vi.mocked(showUndo).mock.lastCall!;
    expect(text).toBe('Măr, adăugat la prânz');
    await undo();
    expect(await listDay(TODAY)).toEqual([]);
  });
  it('copiază masa de ieri și o poate anula', async () => {
    await addEntry(YESTERDAY, 'cina', food('off:1'), 10);
    await addEntry(YESTERDAY, 'cina', food('off:2'), 10);
    await quickCopy(YESTERDAY, 'cina', TODAY);
    expect(await listDay(TODAY)).toHaveLength(2);
    const [text, undo] = vi.mocked(showUndo).mock.lastCall!;
    expect(text).toBe('2 alimente adăugate');
    await undo();
    expect(await listDay(TODAY)).toEqual([]);
  });
  it('un produs fără calorii deschide formularul, altfel alegi porția', async () => {
    await quickAdd(food('off:1', { kcal: null }), TODAY, 'cina');
    await openFood(food('off:2'), TODAY, 'cina');
    expect(visited).toMatchObject([{ pathname: '/produs', params: { din: 'off:1' } }, { pathname: '/portie', params: { key: 'off:2' } }]);
    expect(await listDay(TODAY)).toEqual([]);
  });
});
