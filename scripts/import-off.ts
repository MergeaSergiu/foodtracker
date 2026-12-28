/**
 * Importul săptămânal Open Food Facts.
 *
 *   SUPABASE_DB_URL=postgresql://... npm run import:off
 *
 * Citește exportul complet (≈1,6 GB comprimat) direct din rețea, păstrează produsele utile și
 * înlocuiește catalogul într-o singură tranzacție. Dacă ceva eșuează, rămâne catalogul vechi.
 */
import { createReadStream } from 'node:fs';
import { Readable } from 'node:stream';
import { pipeline } from 'node:stream/promises';
import { createGunzip } from 'node:zlib';
import pg from 'pg';
import { from as copyFrom } from 'pg-copy-streams';

import { offRow, REQUIRED_COLUMNS, toCopyLine } from './off-row';

const SOURCE =
  process.env.OFF_CSV ??
  'https://openfoodfacts-ds.s3.eu-west-3.amazonaws.com/en.openfoodfacts.org.products.csv.gz';
/** Sub acest număr de produse sigur nu am primit fișierul întreg. */
const MIN_PRODUCTS = Number(process.env.OFF_MIN_PRODUCTS ?? 50_000);
const COLUMNS =
  'code, name, brand, unit, kcal, protein, carbs, fat, fiber, sugars, salt, serving_g, serving_label, in_ro, scans, modified_at';

async function openSource(): Promise<Readable> {
  if (!/^https?:/.test(SOURCE)) return createReadStream(SOURCE);
  const res = await fetch(SOURCE);
  if (!res.ok || !res.body) throw new Error(`Exportul OFF a răspuns cu ${res.status}`);
  return Readable.fromWeb(res.body as Parameters<typeof Readable.fromWeb>[0]);
}

const stats = { read: 0, kept: 0, ro: 0, roComplete: 0 };

/** Transformă bucățile de text în linii COPY, doar pentru produsele păstrate. */
async function* toCopy(chunks: AsyncIterable<Buffer>) {
  const decoder = new TextDecoder();
  const seen = new Set<number>();
  let rest = '';
  let index: Record<string, number> | undefined;
  for await (const chunk of chunks) {
    const lines = (rest + decoder.decode(chunk, { stream: true })).split('\n');
    rest = lines.pop() ?? '';
    let out = '';
    for (const line of lines) {
      if (!index) {
        const names = line.split('\t');
        index = Object.fromEntries(names.map((name, i) => [name, i]));
        const missing = REQUIRED_COLUMNS.filter((c) => !(c in index!));
        if (missing.length) throw new Error(`Lipsesc coloane din export: ${missing.join(', ')}`);
        continue;
      }
      stats.read++;
      const row = offRow(line.split('\t'), index);
      if (!row || seen.has(Number(row.code))) continue;
      // Un fragment de text ține în memorie toată bucata din care a fost tăiat (V8), iar aici sunt sute de mii.
      // Numărul nu mai are legătură cu bucata, deci aceasta poate fi eliberată.
      seen.add(Number(row.code));
      stats.kept++;
      if (row.in_ro) {
        stats.ro++;
        if (row.kcal != null && row.protein != null && row.carbs != null && row.fat != null) stats.roComplete++;
      }
      out += toCopyLine(row);
    }
    if (out) yield out;
  }
}

async function main() {
  const url = process.env.SUPABASE_DB_URL;
  if (!url) throw new Error('Lipsește SUPABASE_DB_URL');
  const local = /@(localhost|127\.0\.0\.1)[:/]/.test(url);
  // Conexiunea e mereu criptată. Cu certificatul din Supabase (Database > SSL) în SUPABASE_DB_CA se verifică și serverul.
  const ca = process.env.SUPABASE_DB_CA;
  const connect = async () => {
    const client = new pg.Client({ connectionString: url, ssl: local ? undefined : { ca, rejectUnauthorized: !!ca } });
    await client.connect();
    return client;
  };

  let db = await connect();
  // O rulare oprită forțat nu își mai poate scrie singură rezultatul.
  await db.query("update public.import_runs set status = 'failed', finished_at = now(), error = 'Întreruptă' where status = 'running'");
  const run = (await db.query('insert into public.import_runs default values returning id')).rows[0].id;
  try {
    await db.query(`create temp table off_new as select ${COLUMNS} from public.off_products with no data`);
    await pipeline(
      await openSource(),
      createGunzip(),
      toCopy,
      db.query(copyFrom(`copy off_new (${COLUMNS}) from stdin`)),
    );
    if (stats.kept < MIN_PRODUCTS) throw new Error(`Doar ${stats.kept} produse, export incomplet`);

    await db.query('begin');
    await db.query('create unique index on off_new (code)');
    const set = COLUMNS.split(', ').filter((c) => c !== 'code');
    const written = await db.query(
      `insert into public.off_products as o (${COLUMNS}) select ${COLUMNS} from off_new
       on conflict (code) do update set ${set.map((c) => `${c} = excluded.${c}`).join(', ')}
       where (${set.map((c) => `o.${c}`).join(', ')}) is distinct from (${set.map((c) => `excluded.${c}`).join(', ')})`,
    );
    const removed = await db.query(
      'delete from public.off_products o where not exists (select 1 from off_new n where n.code = o.code)',
    );
    await db.query(`update public.import_runs set status = 'ok', finished_at = now(), products = $2 where id = $1`, [run, stats.kept]);
    await db.query('commit');
    console.log({ ...stats, written: written.rowCount, removed: removed.rowCount });
  } catch (error) {
    await db.end().catch(() => {});
    db = await connect();
    await db.query(`update public.import_runs set status = 'failed', finished_at = now(), error = $2 where id = $1`, [run, String(error).slice(0, 500)]);
    throw error;
  } finally {
    await db.end();
  }
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
