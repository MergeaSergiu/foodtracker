import { describe, expect, it, vi } from 'vitest';

import {
  addEntry, copyMeal, getEntry, getLimit, listDay, listMeal, listWeights, loadDay, moveEntries, setEntriesDeleted, setLimit, setSkipped, setStatus, setWeight,
  statuses, summaries, topFoods, updateEntry,
} from '@/db/diary';
import type { Meal } from '@/lib/nutrition';

import { raw } from './fakes/sqlite';
import { food, freshPhone, markSent, row, TODAY, YESTERDAY } from './support';

freshPhone();
const meals = async (day = TODAY) => (await listDay(day)).map((e) => [e.name, e.meal]);

describe('alimentele din jurnal', () => {
  it('copiază valorile produsului la adăugare', async () => {
    const id = await addEntry(TODAY, 'pranz', food('off:1', { name: 'Orez' }), 150);
    expect(await getEntry(id)).toMatchObject({ day: TODAY, meal: 'pranz', name: 'Orez', qty: 150, kcal: 200, protein: 10 });
  });
  it('refuză un produs fără calorii', async () => {
    await expect(addEntry(TODAY, 'pranz', food('off:1', { kcal: null }), 100)).rejects.toThrow();
    expect(await listDay(TODAY)).toEqual([]);
  });
  it('refuză o cantitate imposibilă, la adăugare și la editare', async () => {
    const id = await addEntry(TODAY, 'pranz', food('off:1'), 5000);
    for (const qty of [0, -30, 5001, 1e9, NaN, Infinity]) {
      await expect(addEntry(TODAY, 'pranz', food('off:1'), qty)).rejects.toThrow();
      await expect(updateEntry(id, 'pranz', qty)).rejects.toThrow();
    }
    expect((await listDay(TODAY)).map((e) => e.qty)).toEqual([5000]);
  });
  it('la copierea unei mese, sare peste o cantitate imposibilă rămasă dintr-o versiune veche', async () => {
    const bad = await addEntry(YESTERDAY, 'cina', food('off:1'), 10);
    await addEntry(YESTERDAY, 'cina', food('off:2'), 20);
    raw.exec(`update diary_entries set qty = 1e9 where id = '${bad}'`);
    await copyMeal(YESTERDAY, 'cina', TODAY);
    expect((await listDay(TODAY)).map((e) => e.qty)).toEqual([20]);
  });
  it('schimbă cantitatea și masa', async () => {
    const id = await addEntry(TODAY, 'pranz', food('off:1'), 100);
    await updateEntry(id, 'cina', 60);
    expect(await getEntry(id)).toMatchObject({ meal: 'cina', qty: 60 });
  });
  it('mută mai multe odată și le pune înapoi la mesele lor', async () => {
    const a = await addEntry(TODAY, 'pranz', food('off:1', { name: 'A' }), 100);
    const b = await addEntry(TODAY, 'cina', food('off:2', { name: 'B' }), 100);
    const c = await addEntry(TODAY, 'cina', food('off:3', { name: 'C' }), 100);
    await moveEntries([{ id: a, meal: 'gustare' }, { id: b, meal: 'gustare' }]);
    expect(await meals()).toEqual(expect.arrayContaining([['A', 'gustare'], ['B', 'gustare'], ['C', 'cina']]));
    await moveEntries([{ id: a, meal: 'pranz' }, { id: b, meal: 'cina' }]);
    expect(await meals()).toEqual(expect.arrayContaining([['A', 'pranz'], ['B', 'cina'], ['C', 'cina']]));
    expect(c).toBeTruthy();
  });
  it('șterge și readuce, fără să piardă rândul', async () => {
    const id = await addEntry(TODAY, 'pranz', food('off:1'), 100);
    await setEntriesDeleted([id], true);
    expect(await listDay(TODAY)).toEqual([]);
    expect(row('diary_entries', 'id', id)).toMatchObject({ deleted: 1 });
    await setEntriesDeleted([id], false);
    expect(await listDay(TODAY)).toHaveLength(1);
  });
  it('copiază o masă întreagă de ieri, în aceeași ordine', async () => {
    for (const name of ['A', 'B', 'C']) {
      vi.advanceTimersByTime(1000);
      await addEntry(YESTERDAY, 'cina', food(`off:${name}`, { name }), 50);
    }
    expect(await copyMeal(YESTERDAY, 'cina', TODAY)).toHaveLength(3);
    expect((await listMeal(TODAY, 'cina')).map((e) => e.name)).toEqual(['A', 'B', 'C']);
    expect(await listMeal(YESTERDAY, 'cina')).toHaveLength(3);
  });
  it('marchează fiecare modificare pentru trimitere, cu updated_at mereu mai mare', async () => {
    const id = await addEntry(TODAY, 'pranz', food('off:1'), 100);
    const steps = [() => updateEntry(id, 'pranz', 90), () => moveEntries([{ id, meal: 'cina' as Meal }]), () => setEntriesDeleted([id], true)];
    for (const step of steps) {
      markSent();
      const before = row('diary_entries', 'id', id)!.updated_at as number;
      // Ceasul telefonului a fost dat înapoi: modificarea trebuie totuși să pară mai nouă.
      vi.setSystemTime(Date.now() - 3_600_000);
      await step();
      const after = row('diary_entries', 'id', id)!;
      expect(after.dirty).toBe(1);
      expect(after.updated_at).toBeGreaterThan(before);
    }
  });
});

describe('limita', () => {
  it('este 2000 până alegi una, iar una nouă nu schimbă zilele trecute', async () => {
    expect(await getLimit(TODAY)).toBe(2000);
    await setLimit('2026-12-20', 1800);
    await setLimit(TODAY, 2200);
    expect(await Promise.all(['2026-12-01', YESTERDAY, TODAY, '2027-01-05'].map(getLimit))).toEqual([1800, 1800, 2200, 2200]);
  });
  it('salvată de două ori în aceeași zi, rămâne ultima', async () => {
    await setLimit(TODAY, 1800);
    await setLimit(TODAY, 1900);
    expect(await getLimit(TODAY)).toBe(1900);
  });
});

it('o limită schimbată cu ceasul dat înapoi pare tot mai nouă', async () => {
  await setLimit(TODAY, 1800);
  markSent();
  const before = row('goals', 'valid_from', TODAY)!.updated_at as number;
  vi.setSystemTime(Date.now() - 3_600_000);
  await setLimit(TODAY, 1900);
  expect(row('goals', 'valid_from', TODAY)).toMatchObject({ dirty: 1, updated_at: before + 1 });
});

describe('zile și mese sărite', () => {
  it('ține minte masa sărită și o readuce', async () => {
    await setSkipped(YESTERDAY, (await loadDay(YESTERDAY)).status, 'pranz', true);
    await setSkipped(YESTERDAY, (await loadDay(YESTERDAY)).status, 'cina', true);
    expect((await loadDay(YESTERDAY)).status).toEqual({ skipped: ['pranz', 'cina'], complete: false });
    await setSkipped(YESTERDAY, (await loadDay(YESTERDAY)).status, 'pranz', false);
    expect((await loadDay(YESTERDAY)).status.skipped).toEqual(['cina']);
  });
  it('anularea redeschide o zi marcată completă', async () => {
    await setStatus(YESTERDAY, { skipped: [], complete: true });
    await setSkipped(YESTERDAY, (await loadDay(YESTERDAY)).status, 'cina', false);
    expect((await loadDay(YESTERDAY)).status.complete).toBe(false);
  });
  it('citește doar zilele cerute', async () => {
    await setStatus('2026-12-01', { skipped: [], complete: true });
    await setStatus(YESTERDAY, { skipped: [], complete: true });
    expect([...(await statuses('2026-12-20', TODAY)).keys()]).toEqual([YESTERDAY]);
  });
  it('încarcă tot ce arată ecranul unei zile', async () => {
    await setLimit(TODAY, 1700);
    await addEntry(TODAY, 'pranz', food('off:1'), 100);
    const day = await loadDay(TODAY);
    expect(day).toMatchObject({ limit: 1700, status: { skipped: [], complete: false } });
    expect(day.entries).toHaveLength(1);
  });
});

describe('calendar și progres', () => {
  it('dă pentru fiecare zi caloriile, culoarea și mesele lipsă, fără zilele goale', async () => {
    await setLimit('2026-12-01', 1000);
    await addEntry('2026-12-26', 'pranz', food('off:1'), 500);
    await addEntry('2026-12-27', 'cina', food('off:1'), 550);
    await addEntry(YESTERDAY, 'cina', food('off:1'), 551);
    await setStatus(YESTERDAY, { skipped: ['pranz'], complete: false });
    const days = await summaries('2026-12-01', '2026-12-31');
    expect([...days].map(([d, s]) => [d, s.kcal, s.level])).toEqual([['2026-12-26', 1000, 'ok'], ['2026-12-27', 1100, 'warn'], [YESTERDAY, 1102, 'bad']]);
    expect(days.get('2026-12-26')!.missing).toEqual(['mic_dejun', 'cina']);
    expect(days.get(YESTERDAY)!.missing).toEqual(['mic_dejun']);
  });
  it('folosește limita valabilă în fiecare zi', async () => {
    await setLimit('2026-12-01', 1000);
    await setLimit(TODAY, 3000);
    for (const day of [YESTERDAY, TODAY]) await addEntry(day, 'pranz', food('off:1'), 1000);
    const days = await summaries(YESTERDAY, TODAY);
    expect([days.get(YESTERDAY)!.level, days.get(TODAY)!.level]).toEqual(['bad', 'ok']);
  });
  it('ordonează alimentele din ultimele 30 de zile după număr sau calorii', async () => {
    await addEntry(TODAY, 'pranz', food('off:1', { name: 'Des' }), 10);
    await addEntry(YESTERDAY, 'cina', food('off:1', { name: 'Des' }), 10);
    await addEntry('2026-11-30', 'cina', food('off:2', { name: 'Mult' }), 900);
    await addEntry('2026-11-29', 'cina', food('off:3', { name: 'Vechi' }), 900);
    expect((await topFoods(TODAY, 'times')).map((f) => [f.name, f.times, f.kcal])).toEqual([['Des', 2, 40], ['Mult', 1, 1800]]);
    expect((await topFoods(TODAY, 'kcal')).map((f) => f.name)).toEqual(['Mult', 'Des']);
  });
  it('păstrează o singură greutate pe zi și poate anula ștergerea', async () => {
    await setWeight(TODAY, 80);
    await setWeight(TODAY, 79.5);
    expect(await listWeights()).toEqual([{ day: TODAY, kg: 79.5 }]);
    await setWeight(TODAY, null);
    expect(await listWeights()).toEqual([]);
    await setWeight(TODAY, 79.5);
    expect(await listWeights()).toEqual([{ day: TODAY, kg: 79.5 }]);
  });
});
