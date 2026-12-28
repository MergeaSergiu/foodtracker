import { File } from 'expo-file-system';
import type { SQLiteBindValue } from 'expo-sqlite';
import { useSyncExternalStore } from 'react';
import { AppState, Platform } from 'react-native';

import { supabase } from '@/lib/supabase';

import { all, dirtyCount, getMeta, onUserChange, refresh, run, setMeta, transaction, wipe } from './db';

type Row = Record<string, unknown>;
type Table = { name: string; key: string; columns: string[]; json?: string; bool?: string };

/** Produsele înaintea jurnalului, ca un jurnal descărcat să le găsească deja. */
const TABLES: Table[] = [
  { name: 'community_products', key: 'id', columns: ['barcode', 'name', 'brand', 'unit', 'kcal', 'protein', 'carbs', 'fat', 'status', 'photo_path', 'created_at'] },
  { name: 'goals', key: 'valid_from', columns: ['kcal'] },
  { name: 'diary_entries', key: 'id', columns: ['day', 'meal', 'food_key', 'name', 'brand', 'unit', 'qty', 'kcal', 'protein', 'carbs', 'fat', 'created_at'] },
  { name: 'day_status', key: 'day', columns: ['skipped', 'complete'], json: 'skipped', bool: 'complete' },
  { name: 'weights', key: 'day', columns: ['kg'] },
  { name: 'favorites', key: 'food_key', columns: ['food'], json: 'food' },
];
const PAGE = 500;

const toServer = (t: Table, row: Row, userId: string): Row => {
  const out: Row = { user_id: userId };
  for (const c of [t.key, ...t.columns, 'updated_at']) out[c] = row[c];
  if (t.json) out[t.json] = JSON.parse(row[t.json] as string);
  if (t.bool) out[t.bool] = row[t.bool] === 1;
  out.deleted = row.deleted === 1;
  return out;
};

const toLocal = (t: Table, row: Row): SQLiteBindValue[] =>
  [t.key, ...t.columns, 'updated_at', 'deleted'].map((c) => {
    const value = row[c];
    if (c === t.json) return JSON.stringify(value);
    return typeof value === 'boolean' ? Number(value) : (value as SQLiteBindValue);
  });

async function uploadPhotos(userId: string) {
  const rows = await all<{ id: string; photo_local: string }>(
    'select id, photo_local from community_products where photo_local is not null and deleted = 0');
  for (const { id, photo_local } of rows) {
    const path = `${userId}/${id}.jpg`;
    if (Platform.OS !== 'web' && !new File(photo_local).exists) {
      await run('update community_products set photo_local = null where id = ?', id);
      continue;
    }
    const body = Platform.OS === 'web' ? await (await fetch(photo_local)).arrayBuffer() : await new File(photo_local).arrayBuffer();
    const { error } = await supabase.storage.from('etichete').upload(path, body, { contentType: 'image/jpeg', upsert: true });
    if (error) throw error;
    // photo_local se golește doar dacă utilizatorul nu a făcut între timp altă fotografie.
    await run(
      'update community_products set photo_path = ?, photo_local = null, dirty = 1, updated_at = max(?, updated_at + 1) where id = ? and photo_local = ?',
      path, Date.now(), id, photo_local);
  }
}

/** Clasele 22 și 23 din Postgres: date invalide sau o regulă a tabelului încălcată. */
const isRowError = (error: unknown) => /^2[23]/.test((error as { code?: string }).code ?? '');

/** Fără internet, restul tabelelor ar aștepta degeaba câteva secunde fiecare. */
const isOffline = (error: unknown) => /fetch|network/i.test(String((error as { message?: string }).message));

async function push(t: Table, userId: string) {
  const onConflict = t.key === 'id' ? 'id' : `user_id,${t.key}`;
  let failure: unknown;
  let after = 0;
  for (;;) {
    // Ordinea după updated_at contează: o ștergere ajunge înaintea produsului nou cu același cod.
    const rows = await all<Row & { updated_at: number }>(`select rowid rid, * from ${t.name} where dirty = 1 order by updated_at, rowid limit ${PAGE} offset ${after}`);
    if (!rows.length) break;
    const send = async (batch: typeof rows) => {
      const { error } = await supabase.from(t.name).upsert(batch.map((r) => toServer(t, r, userId)), { onConflict });
      if (error) throw error;
      await transaction(async () => {
        for (const r of batch) await run(`update ${t.name} set dirty = 0 where ${t.key} = ? and updated_at = ?`, r[t.key] as string, r.updated_at);
      });
    };
    try {
      await send(rows);
    } catch (error) {
      // Un rând e refuzat de Postgres. Le trimitem pe rând, ca restul să nu rămână blocate.
      if (!isRowError(error)) throw error;
      for (const r of rows) {
        await send([r]).catch((e) => {
          if (!isRowError(e)) throw e;
          failure = e;
          after++;
        });
      }
    }
  }
  if (failure) throw failure;
}

async function pull(t: Table): Promise<number> {
  const cursorKey = `cursor:${t.name}`;
  const cursor = await getMeta<string>(cursorKey);
  // Zece secunde în urmă, pentru scrieri care se terminau chiar atunci. Rândurile repetate nu schimbă nimic.
  const since = cursor ? new Date(Date.parse(cursor) - 10_000).toISOString() : '1970-01-01T00:00:00Z';
  const fields = [t.key, ...t.columns, 'updated_at', 'deleted'];
  const sql = `insert into ${t.name} as t (${fields.join(', ')}, dirty) values (${fields.map(() => '?').join(', ')}, 0)
    on conflict (${t.key}) do update set ${fields.slice(1).map((c) => `${c} = excluded.${c}`).join(', ')}, dirty = 0
    where excluded.updated_at > t.updated_at or (t.dirty = 0 and excluded.updated_at <> t.updated_at)`;
  let written = 0;
  let last = cursor;
  for (let from = 0; ; from += PAGE) {
    const { data, error } = await supabase
      .from(t.name).select([...fields, 'synced_at'].join(', '))
      .gte('synced_at', since).order('synced_at').order(t.key).range(from, from + PAGE - 1);
    if (error) throw error;
    const rows = data as unknown as Row[];
    await transaction(async () => {
      for (const row of rows) written += await run(sql, ...toLocal(t, row));
    });
    if (rows.length) last = rows[rows.length - 1].synced_at as string;
    if (rows.length < PAGE) break;
  }
  if (last && last !== cursor) await setMeta(cursorKey, last);
  return written;
}

// ───────────── Când se sincronizează ─────────────

export type SyncStatus = { state: 'idle' | 'running' | 'failed'; pending: number; last: number | null };
let status: SyncStatus = { state: 'idle', pending: 0, last: null };
const listeners = new Set<() => void>();
const setSyncStatus = (next: Partial<SyncStatus>) => {
  status = { ...status, ...next };
  listeners.forEach((f) => f());
};
export const useSyncStatus = () =>
  useSyncExternalStore((f) => { listeners.add(f); return () => void listeners.delete(f); }, () => status, () => status);

let running: Promise<boolean> | null = null;
let again = false;

async function once(): Promise<boolean> {
  const { data } = await supabase.auth.getSession();
  const userId = data.session?.user.id;
  if (!userId) return false;
  let failure: unknown;
  // O problemă la fotografii sau la un tabel nu oprește restul datelor.
  const attempt = async (work: () => Promise<unknown>) => {
    if (failure && isOffline(failure)) return;
    try {
      await work();
    } catch (error) {
      failure ??= error;
    }
  };
  let written = 0;
  await attempt(() => uploadPhotos(userId));
  for (const t of TABLES) await attempt(() => push(t, userId));
  for (const t of TABLES) await attempt(async () => { written += await pull(t); });
  if (written) refresh();
  if (failure) {
    console.warn('Sincronizarea nu s-a terminat', failure);
    return false;
  }
  await setMeta('synced_at', Date.now());
  return true;
}

/** Întoarce `true` dacă totul a ajuns pe server. Apelurile simultane împart aceeași sincronizare. */
export function sync(): Promise<boolean> {
  if (running) {
    again = true;
    return running;
  }
  running = (async () => {
    setSyncStatus({ state: 'running' });
    let ok = false;
    try {
      do {
        again = false;
        ok = await once();
      } while (again);
    } catch (error) {
      console.warn('Sincronizare eșuată', error);
      ok = false;
    }
    running = null;
    setSyncStatus({ state: ok ? 'idle' : 'failed', pending: await dirtyCount(), last: await getMeta<number>('synced_at') });
    return ok;
  })();
  return running;
}

export function startSync(): () => void {
  let timer: ReturnType<typeof setTimeout> | undefined;
  const offWrite = onUserChange(() => {
    dirtyCount().then((pending) => setSyncStatus({ pending }));
    clearTimeout(timer);
    timer = setTimeout(sync, 1500);
  });
  const app = AppState.addEventListener('change', (state) => {
    if (state === 'active') sync();
  });
  // Cât aplicația e deschisă și ceva nu a plecat, mai încercăm.
  const retry = setInterval(() => {
    if (status.state === 'failed') sync();
  }, 30_000);
  sync();
  return () => {
    offWrite();
    app.remove();
    clearTimeout(timer);
    clearInterval(retry);
  };
}

/** Șterge datele de pe telefon, după ce se termină sincronizarea în curs. */
export async function forgetDevice() {
  await running;
  await wipe();
  setSyncStatus({ state: 'idle', pending: 0, last: null });
}
