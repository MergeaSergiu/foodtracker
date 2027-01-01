import { beforeEach, describe, expect, it, vi } from 'vitest';

import { getMeta, setMeta } from '@/db/db';
import { addEntry, getEntry, listDay, loadDay, setLimit, setStatus, updateEntry } from '@/db/diary';
import { getProduct, listFavorites, saveProduct, setFavorite, setProductDeleted } from '@/db/foods';
import { keepPhoto } from '@/db/photos';
import { signOut } from '@/db/session';
import { startSync, sync } from '@/db/sync';

import { files } from './fakes/native';
import { raw, stats } from './fakes/sqlite';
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
});

describe('fotografiile etichetelor', () => {
  const DAY = 24 * 3_600_000;

  it('nu lasă copii în cache-ul camerei', async () => {
    const original = 'file:///cache/ImagePicker/original.jpg';
    files.set(original, Date.now());
    const kept = await keepPhoto(original);
    expect([...files.keys()]).toEqual([kept]);
  });
  it('se șterg de pe telefon după ce ajung pe server', async () => {
    await saveProduct(product('a', { photo_local: await keepPhoto('file:///cache/a.jpg') }));
    expect(files.size).toBe(1);
    expect(await sync()).toBe(true);
    expect(await getProduct('a')).toMatchObject({ photo_path: 'u1/a.jpg', photo_local: null });
    expect(files.size).toBe(0);
  });
  it('rămân pe telefon cât timp nu au ajuns pe server', async () => {
    vi.spyOn(console, 'warn').mockImplementation(() => {});
    await saveProduct(product('a', { photo_local: await keepPhoto('file:///cache/a.jpg') }));
    server.offline = true;
    vi.setSystemTime(Date.now() + 3 * DAY);
    expect(await sync()).toBe(false);
    expect(files.size).toBe(1);
  });
  it('una care nu mai există nu oprește sincronizarea', async () => {
    await saveProduct(product('b', { photo_local: 'file:///lipsa.jpg' }));
    expect(await sync()).toBe(true);
    expect(await getProduct('b')).toMatchObject({ photo_path: null, photo_local: null });
  });
  it('cele nefolosite se șterg după o zi, nu cât poate fi deschis formularul', async () => {
    await keepPhoto('file:///cache/veche.jpg');
    files.set('file:///cache/ImagePicker/veche.jpg', Date.now());
    vi.setSystemTime(Date.now() + 2 * DAY);
    const fresh = await keepPhoto('file:///cache/noua.jpg');
    await sync();
    expect([...files.keys()]).toEqual([fresh]);
  });
  it('una netrimisă nu se șterge, chiar dacă adresa ei e scrisă altfel', async () => {
    const uri = await keepPhoto('file:///cache/a.jpg');
    await saveProduct(product('a', { photo_local: uri.replace('/documente', '/alt/drum') }));
    raw.exec('update community_products set deleted = 1'); // nu se trimite, dar e încă în ultima zi
    files.set(uri, Date.now() - 3 * DAY);
    await sync();
    expect(files.has(uri)).toBe(true);
  });
  it('cea a unui produs șters rămâne cât se poate anula ștergerea', async () => {
    await saveProduct(product('a', { photo_local: await keepPhoto('file:///cache/a.jpg') }));
    vi.setSystemTime(Date.now() + 2 * DAY);
    await setProductDeleted('a', true);
    await sync();
    expect(files.size).toBe(1);
    vi.setSystemTime(Date.now() + 2 * DAY);
    await sync();
    expect(files.size).toBe(0);
  });
  it('se șterg toate la ieșirea din cont', async () => {
    await keepPhoto('file:///cache/a.jpg');
    files.set('file:///cache/ImagePicker/a.jpg', Date.now());
    expect(await signOut()).toBe(true);
    expect(files.size).toBe(0);
  });
});

describe('fotografia unui produs șters', () => {
  const MINUTE = 60_000;
  const later = (ms: number) => vi.advanceTimersByTime(ms);
  beforeEach(() => {
    vi.useFakeTimers({ now: Date.UTC(2027, 0, 2, 10) });
  });
  /** Un produs cu fotografia deja pe server. */
  const sent = async () => {
    await saveProduct(product('a', { photo_local: await keepPhoto('file:///cache/a.jpg') }));
    await sync();
    expect([...server.photos]).toEqual(['u1/a.jpg']);
  };

  it('se șterge și de pe server, după ce nu se mai poate anula', async () => {
    await sent();
    await setProductDeleted('a', true);
    await sync();
    expect(server.photos.size).toBe(1);
    later(MINUTE + 1000);
    expect(await sync()).toBe(true);
    expect(server.photos.size).toBe(0);
    expect(server.tables.community_products).toMatchObject([{ id: 'a', deleted: true, photo_path: null }]);
    expect(row('community_products', 'id', 'a')!.dirty).toBe(0);
  });
  it('se șterge singură cât aplicația e deschisă', async () => {
    await sent();
    const stop = startSync();
    await setProductDeleted('a', true);
    await vi.advanceTimersByTimeAsync(MINUTE + 5000);
    stop();
    expect(server.photos.size).toBe(0);
  });
  it('rămâne dacă anulezi ștergerea', async () => {
    await sent();
    await setProductDeleted('a', true);
    await sync();
    await setProductDeleted('a', false);
    later(5 * MINUTE);
    await sync();
    expect(server.photos.size).toBe(1);
    expect(await getProduct('a')).toMatchObject({ photo_path: 'u1/a.jpg' });
  });
  it('rămâne cât mesajul cu „Anulează” așteaptă în fundal, oricât ar fi ceasul', async () => {
    await sent();
    await setProductDeleted('a', true);
    vi.setSystemTime(Date.now() + 10 * MINUTE);
    await sync();
    expect(server.photos.size).toBe(1);
  });
  it('se șterge la revenirea internetului', async () => {
    vi.spyOn(console, 'warn').mockImplementation(() => {});
    await sent();
    server.offline = true;
    await setProductDeleted('a', true);
    later(5 * MINUTE);
    expect(await sync()).toBe(false);
    expect(server.photos.size).toBe(1);
    server.offline = false;
    await sync();
    expect(server.photos.size).toBe(0);
  });
  it('rămâne dacă produsul a fost schimbat mai târziu pe alt dispozitiv', async () => {
    await sent();
    await setProductDeleted('a', true);
    later(5 * MINUTE);
    put('community_products', { ...server.tables.community_products[0], name: 'Readus', deleted: false, updated_at: Date.now() });
    await sync();
    expect(server.photos.size).toBe(1);
    expect(await getProduct('a')).toMatchObject({ name: 'Readus', photo_path: 'u1/a.jpg' });
  });
  it('alt dispozitiv nu o șterge cât ștergerea încă se poate anula', async () => {
    server.photos.add('u1/b.jpg');
    const { photo_local: _, ...remote } = product('b');
    put('community_products', { ...remote, photo_path: 'u1/b.jpg', deleted: true, created_at: 1, updated_at: Date.now() - 2000 });
    await sync();
    expect(server.photos.size).toBe(1);
    later(MINUTE + 1000);
    await sync();
    expect(server.photos.size).toBe(0);
  });
  it('se șterge și când trimiterea ei a reușit fără să aflăm', async () => {
    const uri = await keepPhoto('file:///cache/a.jpg');
    await saveProduct(product('a', { photo_local: uri }));
    server.photos.add('u1/a.jpg');
    await setProductDeleted('a', true);
    later(MINUTE + 1000);
    await sync();
    expect(server.photos.size).toBe(0);
    expect(files.size).toBe(0);
  });
  it('se șterge și cea a unui produs șters de o versiune mai veche', async () => {
    server.photos.add('u1/vechi.jpg').add('u1/alta.jpg');
    const { photo_local: _, ...remote } = product('vechi');
    put('community_products', { ...remote, photo_path: 'u1/vechi.jpg', deleted: true, created_at: 1, updated_at: Date.UTC(2026, 11, 30) });
    put('community_products', { ...remote, id: 'alta', photo_path: 'u1/alta.jpg', created_at: 1, updated_at: Date.UTC(2026, 11, 30) });
    await sync();
    expect([...server.photos]).toEqual(['u1/alta.jpg']);
  });
  it('dacă serverul nu o poate șterge, mai încearcă', async () => {
    vi.spyOn(console, 'warn').mockImplementation(() => {});
    await sent();
    await setProductDeleted('a', true);
    later(2 * MINUTE);
    server.keepsPhotos = true;
    expect(await sync()).toBe(false);
    expect(row('community_products', 'id', 'a')!.photo_path).toBe('u1/a.jpg');
    server.keepsPhotos = false;
    expect(await sync()).toBe(true);
    expect(server.photos.size).toBe(0);
  });
  it('rămâne dacă nu am aflat ce s-a schimbat pe server', async () => {
    vi.spyOn(console, 'warn').mockImplementation(() => {});
    await sent();
    await setProductDeleted('a', true);
    later(2 * MINUTE);
    server.onRead = async () => { throw new Error('500'); };
    expect(await sync()).toBe(false);
    expect(server.photos.size).toBe(1);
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
