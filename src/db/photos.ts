import { randomUUID } from 'expo-crypto';
import { Directory, File, Paths } from 'expo-file-system';
import { Platform } from 'react-native';

import { supabase } from '@/lib/supabase';

import { all, changed, run } from './db';

/** Pe web nu există fișiere: fotografia rămâne la adresa dată de browser. */
const onPhone = Platform.OS !== 'web';
const folder = () => new Directory(Paths.document, 'etichete');
/** Aici lasă camera fotografia originală și varianta micșorată. */
const cameraCache = () => new Directory(Paths.cache, 'ImagePicker');
const MINUTE = 60_000;
const DAY = 24 * 60 * MINUTE;

/** Fotografia se mută din cache, ca să existe și dacă ajunge pe server abia peste câteva zile. */
export async function keepPhoto(uri: string): Promise<string> {
  if (!onPhone) return uri;
  folder().create({ idempotent: true });
  const target = new File(folder(), `${randomUUID()}.jpg`);
  await new File(uri).copy(target);
  remove(cameraCache());
  return target.uri;
}

/** O fotografie care nu se poate șterge acum nu oprește sincronizarea sau ieșirea din cont. */
function remove(item: File | Directory) {
  try {
    if (item.exists) item.delete();
  } catch (error) {
    console.warn('Fotografia nu s-a șters', error);
  }
}

/**
 * Șterge fotografiile de care nu mai are nevoie niciun produs: trimise de versiuni mai vechi, înlocuite sau făcute fără să salvezi.
 * Cele din ultima zi rămân, pentru că pot fi într-un formular deschis sau la un produs a cărui ștergere o anulezi.
 */
async function removeUnused() {
  if (!onPhone) return;
  const since = Date.now() - DAY;
  const rows = await all<{ photo_local: string }>(
    'select photo_local from community_products where photo_local is not null and (deleted = 0 or updated_at > ?)', since);
  const needed = rows.map((r) => r.photo_local);
  for (const item of [folder(), cameraCache()].flatMap((d) => (d.exists ? d.list() : []))) {
    // Numele e unic. Adresa întreagă poate fi scrisă în mai multe feluri, iar o potrivire ratată ar pierde o fotografie netrimisă.
    if (item instanceof File && !needed.some((uri) => uri.endsWith(item.name)) && (item.lastModified ?? since) < since) remove(item);
  }
}

/** Trimite fotografiile noi, apoi le șterge de pe telefon. */
export async function uploadPhotos(userId: string) {
  const rows = await all<{ id: string; photo_local: string }>(
    'select id, photo_local from community_products where photo_local is not null and deleted = 0');
  for (const { id, photo_local } of rows) {
    const path = `${userId}/${id}.jpg`;
    if (onPhone && !new File(photo_local).exists) {
      await run('update community_products set photo_local = null where id = ?', id);
      continue;
    }
    const body = onPhone ? await new File(photo_local).arrayBuffer() : await (await fetch(photo_local)).arrayBuffer();
    const { error } = await supabase.storage.from('etichete').upload(path, body, { contentType: 'image/jpeg', upsert: true });
    if (error) throw error;
    // photo_local se golește doar dacă utilizatorul nu a făcut între timp altă fotografie.
    await run(
      'update community_products set photo_path = ?, photo_local = null, dirty = 1, updated_at = max(?, updated_at + 1) where id = ? and photo_local = ?',
      path, Date.now(), id, photo_local);
    if (onPhone) remove(new File(photo_local));
  }
  await removeUnused();
}

const undoable = new Map<string, ReturnType<typeof setTimeout>>();

/**
 * Cât se poate anula ștergerea, fotografia rămâne. Un cronometru, nu doar ora: cu aplicația în fundal stau pe loc
 * și el, și mesajul cu „Anulează”.
 */
export function holdPhoto(id: string, deleted: boolean) {
  clearTimeout(undoable.get(id));
  undoable.delete(id);
  if (!deleted) return;
  undoable.set(id, setTimeout(() => {
    undoable.delete(id);
    changed(); // pornește o sincronizare, care o șterge
  }, MINUTE));
}

/**
 * Șterge de pe server fotografiile produselor șterse. Se cheamă după ce datele au fost și trimise, și primite, ca să nu
 * piardă fotografia unui produs readus de pe alt dispozitiv. Întoarce `true` dacă a rămas ceva de trimis.
 */
export async function removeDeletedPhotos(userId: string): Promise<boolean> {
  // Cu photo_local, e posibil să fi ajuns pe server fără să aflăm: calea e mereu aceeași, iar una lipsă nu e o eroare.
  const rows = (await all<{ id: string; photo_path: string | null; photo_local: string | null; updated_at: number }>(
    `select id, photo_path, photo_local, updated_at from community_products
     where deleted = 1 and (photo_path is not null or photo_local is not null) and updated_at <= ?`,
    Date.now() - MINUTE)).filter((r) => !undoable.has(r.id));
  if (!rows.length) return false;
  const { error } = await supabase.storage.from('etichete').remove(rows.map((r) => r.photo_path ?? `${userId}/${r.id}.jpg`));
  if (error) throw error;
  await run(
    `update community_products set photo_path = null, photo_local = null, dirty = 1, updated_at = max(?, updated_at + 1)
     where deleted = 1 and id in (select value from json_each(?))`,
    Date.now(), JSON.stringify(rows.map((r) => r.id)));
  if (onPhone) for (const r of rows) if (r.photo_local) remove(new File(r.photo_local));
  return true;
}

/** La ieșirea din cont. */
export function removeAllPhotos() {
  if (!onPhone) return;
  remove(folder());
  remove(cameraCache());
}
