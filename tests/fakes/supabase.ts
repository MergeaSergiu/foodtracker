type Row = Record<string, unknown>;
const KEYS: Record<string, string> = { goals: 'valid_from', day_status: 'day', weights: 'day', favorites: 'food_key' };

/** Un server Supabase în memorie: ține rândurile, dă `synced_at` și refuză ce i se cere. */
export const server = {
  tables: {} as Record<string, Row[]>,
  signedIn: true,
  /** Cu `true`, orice cerere eșuează ca fără internet. */
  offline: false,
  /** Rândurile pe care Postgres le-ar refuza. */
  rejects: (_table: string, _row: Row) => false,
  /** Rulează înaintea fiecărui răspuns la citire, ca un test să poată interveni la mijlocul sincronizării. */
  onRead: async (_table: string) => {},
  clock: 0,
  /** Fotografiile din „etichete”. */
  photos: new Set<string>(),
  /** Cu `true`, doar ștergerea fotografiilor eșuează. */
  keepsPhotos: false,
};
export function resetServer() {
  Object.assign(server, { tables: {}, signedIn: true, offline: false, rejects: () => false, onRead: async () => {}, clock: 0, photos: new Set(), keepsPhotos: false });
}
export function put(table: string, row: Row) {
  const rows = (server.tables[table] ??= []);
  const key = KEYS[table] ?? 'id';
  const stamped = { deleted: false, ...row, synced_at: new Date(Date.UTC(2026, 0, 1) + ++server.clock).toISOString() };
  const at = rows.findIndex((r) => r[key] === row[key]);
  if (at < 0) rows.push(stamped);
  else rows[at] = stamped;
}

const OFFLINE = { data: null, error: { message: 'Network request failed' } };

function select(table: string, columns: string) {
  let rows = [...(server.tables[table] ?? [])];
  const pick = (r: Row) => Object.fromEntries(columns.split(', ').map((c) => [c, r[c] ?? null]));
  const query = {
    gte: (column: string, value: string) => ((rows = rows.filter((r) => String(r[column]) >= value)), query),
    eq: (column: string, value: unknown) => ((rows = rows.filter((r) => r[column] === value)), query),
    order: (column: string) => ((rows = rows.toSorted((a, b) => (String(a[column]) < String(b[column]) ? -1 : 1))), query),
    abortSignal: () => query,
    range: async (from: number, to: number) => {
      await server.onRead(table);
      return server.offline ? OFFLINE : { data: rows.slice(from, to + 1).map(pick), error: null };
    },
    maybeSingle: async () => (server.offline ? OFFLINE : { data: rows[0] ? pick(rows[0]) : null, error: null }),
  };
  // Aplicația ordonează întâi după synced_at, apoi după cheie; aici synced_at e unic.
  return { ...query, gte: (column: string, value: string) => { query.gte(column, value); return { order: (c: string) => { query.order(c); return { order: () => query }; } }; } };
}

export const isConfigured = true;
export const supabase = {
  auth: {
    getSession: async () => ({ data: { session: server.signedIn ? { user: { id: 'u1' } } : null } }),
    signOut: async () => { server.signedIn = false; },
  },
  storage: {
    from: () => ({
      upload: async (path: string) => {
        if (server.offline) return OFFLINE;
        server.photos.add(path);
        return { error: null };
      },
      remove: async (paths: string[]) => {
        if (server.offline || server.keepsPhotos) return OFFLINE;
        paths.forEach((p) => server.photos.delete(p));
        return { error: null };
      },
    }),
  },
  from: (table: string) => ({
    select: (columns: string) => select(table, columns),
    upsert: async (rows: Row[]) => {
      if (server.offline) return OFFLINE;
      if (rows.some((r) => server.rejects(table, r))) return { error: { code: '23514', message: 'regulă încălcată' } };
      // Ca `sync_stamp` din Postgres: o versiune mai veche nu o înlocuiește pe cea nouă.
      const stale = (r: Row) => (server.tables[table] ?? []).some((old) => old[KEYS[table] ?? 'id'] === r[KEYS[table] ?? 'id'] && Number(old.updated_at) > Number(r.updated_at));
      rows.filter((r) => !stale(r)).forEach((r) => put(table, structuredClone(r)));
      return { error: null };
    },
  }),
};
