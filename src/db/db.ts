import { openDatabaseAsync, type SQLiteBindValue, type SQLiteDatabase } from 'expo-sqlite';
import { useEffect, useEffectEvent, useState, useSyncExternalStore } from 'react';

const SYNCED = 'updated_at integer not null, deleted integer not null default 0, dirty integer not null default 1';

/** Fiecare element e o versiune a bazei locale. Se adaugă la final, nu se modifică cele vechi. */
const MIGRATIONS = [
  `create table diary_entries (
     id text primary key, day text not null, meal text not null, food_key text not null, name text not null, brand text,
     unit text not null, qty real not null, kcal real not null, protein real, carbs real, fat real,
     created_at integer not null, ${SYNCED});
   create index diary_entries_day on diary_entries (day);
   create table community_products (
     id text primary key, barcode text, name text not null, brand text, unit text not null,
     kcal real not null, protein real not null, carbs real not null, fat real not null,
     status text not null, photo_path text, photo_local text, created_at integer not null, ${SYNCED});
   create index community_products_barcode on community_products (barcode);
   create table goals (valid_from text primary key, kcal integer not null, ${SYNCED});
   create table weights (day text primary key, kg real not null, ${SYNCED});
   create table day_status (day text primary key, skipped text not null, complete integer not null, ${SYNCED});
   create table favorites (food_key text primary key, food text not null, ${SYNCED});
   create table foods (food_key text primary key, barcode text, food text not null, search text not null, seen_at integer not null);
   create index foods_barcode on foods (barcode);
   create table meta (key text primary key, value text not null);`,
];
export const SYNCED_TABLES = ['diary_entries', 'community_products', 'goals', 'weights', 'day_status', 'favorites'] as const;

let opening: Promise<SQLiteDatabase> | undefined;

async function open() {
  const db = await openDatabaseAsync('foodtracker.db');
  await db.execAsync('pragma journal_mode = wal');
  const row = await db.getFirstAsync<{ user_version: number }>('pragma user_version');
  for (let v = row?.user_version ?? 0; v < MIGRATIONS.length; v++) {
    await db.withTransactionAsync(async () => {
      await db.execAsync(MIGRATIONS[v]);
      await db.execAsync(`pragma user_version = ${v + 1}`);
    });
  }
  return db;
}

const database = () => (opening ??= open());

export async function all<T>(sql: string, ...args: SQLiteBindValue[]): Promise<T[]> {
  return (await database()).getAllAsync<T>(sql, args);
}
export async function first<T>(sql: string, ...args: SQLiteBindValue[]): Promise<T | null> {
  return (await database()).getFirstAsync<T>(sql, args);
}
/** Întoarce câte rânduri s-au schimbat. */
export async function run(sql: string, ...args: SQLiteBindValue[]): Promise<number> {
  return (await (await database()).runAsync(sql, args)).changes;
}

let queue: Promise<unknown> = Promise.resolve();
/** Tranzacțiile rulează una după alta, pentru că toate folosesc aceeași conexiune. */
export function transaction(work: () => Promise<void>): Promise<void> {
  const next = queue.then(async () => (await database()).withTransactionAsync(work));
  queue = next.catch(() => {});
  return next;
}

// ───────────── Reîmprospătarea ecranelor ─────────────

let version = 0;
const screens = new Set<() => void>();
const writers = new Set<() => void>();

/** Datele locale s-au schimbat: ecranele recitesc. */
export function refresh() {
  version++;
  screens.forEach((f) => f());
}
/** Utilizatorul a schimbat ceva: ecranele recitesc, iar sincronizarea și notificările se reiau. */
export function changed() {
  refresh();
  writers.forEach((f) => f());
}
export function onUserChange(listener: () => void) {
  writers.add(listener);
  return () => void writers.delete(listener);
}
/** La orice schimbare a datelor, inclusiv după ce sosesc de pe server. */
export function onRefresh(listener: () => void) {
  screens.add(listener);
  return () => void screens.delete(listener);
}

/**
 * Citește din baza locală și recitește la fiecare schimbare.
 * `key` trebuie să conțină tot ce influențează interogarea. `undefined` înseamnă că încă se citește.
 */
export function useLive<T>(key: string, load: () => Promise<T>): T | undefined {
  const current = useSyncExternalStore(onRefresh, () => version, () => 0);
  const [state, setState] = useState<{ key: string; value: T }>();
  const read = useEffectEvent(load);
  useEffect(() => {
    let active = true;
    read().then(
      (value) => active && setState({ key, value }),
      (error) => console.error(`Citirea „${key}” a eșuat`, error),
    );
    return () => {
      active = false;
    };
  }, [key, current]);
  return state?.key === key ? state.value : undefined;
}

// ───────────── Setări păstrate pe telefon ─────────────

export async function getMeta<T>(key: string): Promise<T | null> {
  const row = await first<{ value: string }>('select value from meta where key = ?', key);
  return row ? (JSON.parse(row.value) as T) : null;
}
export async function setMeta(key: string, value: unknown) {
  await run('insert into meta (key, value) values (?, ?) on conflict (key) do update set value = excluded.value', key, JSON.stringify(value));
}

export async function dirtyCount(): Promise<number> {
  const parts = SYNCED_TABLES.map((t) => `select count(*) n from ${t} where dirty = 1`).join(' union all ');
  return (await first<{ n: number }>(`select sum(n) n from (${parts})`))?.n ?? 0;
}

/** Șterge tot de pe telefon. Datele sincronizate rămân în cont. */
export async function wipe() {
  await transaction(async () => {
    for (const table of [...SYNCED_TABLES, 'foods', 'meta']) await run(`delete from ${table}`);
  });
  refresh();
}
