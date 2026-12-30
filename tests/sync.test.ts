import { describe, expect, it, vi } from 'vitest';

import { getMeta, setMeta } from '@/db/db';
import { addEntry, getEntry, listDay, loadDay, setLimit, setStatus, updateEntry } from '@/db/diary';
import { getProduct, listFavorites, saveProduct, setFavorite } from '@/db/foods';
import { signOut } from '@/db/session';
import { sync } from '@/db/sync';

import { stats } from './fakes/sqlite';
import { put, server } from './fakes/supabase';
import { food, freshPhone, product, row, TODAY } from './support';

freshPhone();

const remote = (id: string, part = {}) => ({
  id, day: TODAY, meal: 'cina', food_key: 'off:1', name: 'De pe server', brand: null, unit: 'g', qty: 50, kcal: 100, protein: null, carbs: 1.5, fat: 0,
  created_at: 1, updated_at: 1, ...part,
});

describe('trimitere', () => {
  it('trimite ce s-a schimbat, cu tipurile din Postgres, apoi nu mai are nimic de trimis', async () => {
    const id = await addEntry(TODAY, 'pranz', food('off:1'), 100);
    await setStatus(TODAY, { skipped: ['cina'], complete: true });
    await setFavorite(food('off:1'), true);
    expect(await sync()).toBe(true);
    expect(server.tables.diary_entries).toMatchObject([{ id, user_id: 'u1', deleted: false }]);
    expect(server.tables.day_status).toMatchObject([{ skipped: ['cina'], complete: true }]);
    expect(server.tables.favorites[0].food).toMatchObject({ key: 'off:1' });
    expect(row('diary_entries', 'id', id)!.dirty).toBe(0);
  });
  it('fără internet păstrează modificările și le trimite la următoarea încercare', async () => {
    vi.spyOn(console, 'warn').mockImplementation(() => {});
    const id = await addEntry(TODAY, 'pranz', food('off:1'), 100);
    server.offline = true;
    expect(await sync()).toBe(false);
    expect(row('diary_entries', 'id', id)!.dirty).toBe(1);
    server.offline = false;
    expect(await sync()).toBe(true);
    expect(server.tables.diary_entries).toHaveLength(1);
  });
  it('un rând refuzat nu le oprește pe celelalte', async () => {
    vi.spyOn(console, 'warn').mockImplementation(() => {});
    const bad = await addEntry(TODAY, 'pranz', food('off:1', { name: 'Refuzat' }), 100);
    await addEntry(TODAY, 'pranz', food('off:2', { name: 'Bun' }), 100);
    server.rejects = (_, r) => r.name === 'Refuzat';
    expect(await sync()).toBe(false);
    expect(server.tables.diary_entries.map((r) => r.name)).toEqual(['Bun']);
    expect(row('diary_entries', 'id', bad)!.dirty).toBe(1);
  });
  it('trimite fotografia etichetei și uită una care nu mai există pe telefon', async () => {
    await saveProduct(product('a', { photo_local: 'file:///a.jpg' }));
    await saveProduct(product('b', { photo_local: 'file:///lipsa.jpg' }));
    expect(await sync()).toBe(true);
    expect(await getProduct('a')).toMatchObject({ photo_path: 'u1/a.jpg', photo_local: null });
    expect(await getProduct('b')).toMatchObject({ photo_path: null, photo_local: null });
  });
});

describe('primire', () => {
  it('aduce datele contului pe un telefon nou, cu puține comenzi', async () => {
    for (let i = 0; i < 1200; i++) put('diary_entries', remote(`e${i}`, { deleted: i === 0 }));
    put('goals', { valid_from: '2026-12-01', kcal: 1750, updated_at: 1 });
    put('day_status', { day: TODAY, skipped: ['pranz'], complete: false, updated_at: 1 });
    put('favorites', { food_key: 'off:9', food: food('off:9', { name: 'Măr „roșu”' }), updated_at: 1 });
    expect(await sync()).toBe(true);
    expect(stats.calls).toBeLessThan(50);
    const day = await loadDay(TODAY);
    expect(day.entries).toHaveLength(1199);
    expect(day.entries[0]).toMatchObject({ protein: null, carbs: 1.5, qty: 50 });
    expect(day).toMatchObject({ limit: 1750, status: { skipped: ['pranz'], complete: false } });
    expect((await listFavorites())[0].name).toBe('Măr „roșu”');
  });
  it('câștigă ultima modificare, oriunde a fost făcută', async () => {
    const id = await addEntry(TODAY, 'pranz', food('off:1'), 100);
    await sync();
    put('diary_entries', remote(id, { qty: 1, updated_at: Date.now() + 5000 }));
    await sync();
    expect((await getEntry(id))?.qty).toBe(1);
    vi.advanceTimersByTime(60_000);
    await updateEntry(id, 'pranz', 77);
    put('diary_entries', remote(id, { qty: 2, updated_at: Date.now() - 1000 }));
    await sync();
    expect((await getEntry(id))?.qty).toBe(77);
  });
  it('o versiune veche de pe server nu acoperă o modificare încă netrimisă', async () => {
    vi.spyOn(console, 'warn').mockImplementation(() => {});
    const id = await addEntry(TODAY, 'pranz', food('off:1'), 77);
    server.rejects = () => true;
    put('diary_entries', remote(id, { qty: 2, updated_at: Date.now() - 1000 }));
    await sync();
    expect((await getEntry(id))?.qty).toBe(77);
  });
  it('nu pierde ce adaugi în timp ce o descărcare eșuează', async () => {
    vi.spyOn(console, 'warn').mockImplementation(() => {});
    put('diary_entries', remote('e1'));
    let added: string | undefined;
    server.onRead = async (table) => {
      if (table !== 'diary_entries' || added) return;
      added = await addEntry(TODAY, 'gustare', food('off:5'), 10);
      server.offline = true;
    };
    expect(await sync()).toBe(false);
    expect(await getEntry(added!)).not.toBeNull();
  });
});

describe('ieșirea din cont', () => {
  it('șterge telefonul numai după ce totul a ajuns în cont', async () => {
    vi.spyOn(console, 'warn').mockImplementation(() => {});
    await setLimit(TODAY, 1500);
    await setMeta('profile', { kg: '80' });
    server.offline = true;
    expect(await signOut()).toBe(false);
    expect((await loadDay(TODAY)).limit).toBe(1500);
    server.offline = false;
    expect(await signOut()).toBe(true);
    expect((await loadDay(TODAY)).limit).toBe(2000);
    expect(await getMeta('profile')).toBeNull();
    expect(server.tables.goals).toHaveLength(1);
  });
  it('cu „Ieși oricum” renunță la ce nu a plecat', async () => {
    vi.spyOn(console, 'warn').mockImplementation(() => {});
    await addEntry(TODAY, 'pranz', food('off:1'), 100);
    server.offline = true;
    expect(await signOut(true)).toBe(true);
    expect(await listDay(TODAY)).toEqual([]);
  });
});
