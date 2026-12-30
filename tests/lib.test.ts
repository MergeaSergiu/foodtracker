import { describe, expect, it } from 'vitest';

import { REQUIRED_COLUMNS, offRow, toCopyLine } from '../scripts/off-row';
import { addDays, dayTitle, isDay, monthGrid, weekOf } from '@/lib/dates';
import { count, dec, int, parseNumber, parseTime } from '@/lib/format';
import { energyFits, level, macroGoals, missingMeals, suggestLimit, totals } from '@/lib/nutrition';
import { energy, grams, isValidBarcode, normalizeBarcode, unitFromQuantity } from '@/lib/off';
import { plate, ticks } from '@/lib/plate';

describe('coduri de bare', () => {
  it('acceptă EAN-13, EAN-8 și UPC-A și respinge cifra de control greșită', () => {
    expect(isValidBarcode('5449000000996')).toBe(true);
    expect(isValidBarcode('5449000000997')).toBe(false);
    expect(isValidBarcode('96385074')).toBe(true);
    expect(isValidBarcode('036000291452')).toBe(true);
    expect(isValidBarcode('')).toBe(false);
  });
  it('aduce UPC-A și EAN-13 la aceeași formă', () => {
    expect(normalizeBarcode('036000291452')).toBe('0036000291452');
    expect(normalizeBarcode('0036000291452')).toBe('0036000291452');
  });
});

describe('date Open Food Facts', () => {
  it('nu transformă valorile lipsă sau imposibile în zero', () => {
    expect(grams('')).toBeNull();
    expect(grams('0')).toBe(0);
    expect(grams('120')).toBeNull();
    expect(energy('', '')).toBeNull();
    expect(energy('', '418.4')).toBe(100);
    expect(energy('2100', '1500')).toBeCloseTo(358.51);
  });
  it('recunoaște băuturile după cantitate', () => {
    expect(unitFromQuantity('1,5 L')).toBe('ml');
    expect(unitFromQuantity('330ml')).toBe('ml');
    expect(unitFromQuantity('500 g')).toBe('g');
    expect(unitFromQuantity(null)).toBe('g');
  });
  const index = Object.fromEntries(REQUIRED_COLUMNS.map((c, i) => [c, i]));
  const row = (cells: Partial<Record<(typeof REQUIRED_COLUMNS)[number], string>>) => offRow(REQUIRED_COLUMNS.map((c) => cells[c] ?? ''), index);
  it('păstrează produsele din România și fără valori, pe celelalte doar complete și scanate', () => {
    const base = { code: '5449000000996', product_name: 'Test' };
    expect(row({ ...base, countries_tags: 'en:france,en:romania' })?.kcal).toBeNull();
    expect(row({ ...base, countries_tags: 'en:france', unique_scans_n: '90' })).toBeNull();
    const full = { 'energy-kcal_100g': '42', proteins_100g: '0', carbohydrates_100g: '10.6', fat_100g: '0' };
    expect(row({ ...base, ...full, countries_tags: 'en:france', unique_scans_n: '5' })?.carbs).toBe(10.6);
    expect(row({ ...base, ...full, countries_tags: 'en:france', unique_scans_n: '4' })).toBeNull();
  });
  it('scrie rânduri COPY sigure', () => {
    const r = row({ code: '5449000000996', product_name: 'a\\b', countries_tags: 'en:romania' })!;
    expect(toCopyLine(r).split('\t').slice(0, 3)).toEqual(['5449000000996', 'a\\\\b', '\\N']);
  });
});

describe('zile', () => {
  it('trece corect peste schimbarea orei și peste an', () => {
    expect(addDays('2026-10-24', 1)).toBe('2026-10-25');
    expect(addDays('2026-10-25', 1)).toBe('2026-10-26');
    expect(addDays('2026-12-31', 1)).toBe('2027-01-01');
    expect(addDays('2026-03-29', -1)).toBe('2026-03-28');
  });
  it('respinge date imposibile', () => {
    expect(isDay('2026-02-30')).toBe(false);
    expect(isDay('2028-02-29')).toBe(true);
    expect(isDay(undefined)).toBe(false);
  });
  it('începe săptămâna luni', () => {
    // Săptămâna trece peste an și începe luni, și când ziua e duminică.
    expect(weekOf('2026-12-29')).toEqual(['2026-12-28', '2026-12-29', '2026-12-30', '2026-12-31', '2027-01-01', '2027-01-02', '2027-01-03']);
    expect(weekOf('2026-12-27')[0]).toBe('2026-12-21');
    expect(monthGrid(2026, 11).slice(0, 3)).toEqual([null, '2026-12-01', '2026-12-02']);
    expect(dayTitle('2026-12-27', '2026-12-28')).toBe('Ieri, 27 decembrie');
  });
});

describe('nutriție', () => {
  it('colorează zilele: verde până la limită, portocaliu până la +10%, roșu peste', () => {
    expect([2000, 2001, 2200, 2201].map((k) => level(k, 2000))).toEqual(['ok', 'warn', 'warn', 'bad']);
  });
  it('totalul este suma caloriilor afișate pe produse', () => {
    const e = { kcal: 33, protein: 1, carbs: null, fat: 2, qty: 50 };
    expect(totals([e, e])).toEqual({ kcal: 34, protein: 1, carbs: 0, fat: 2 });
  });
  it('gustarea nu e obligatorie, iar mesele sărite nu lipsesc', () => {
    expect(missingMeals(['mic_dejun'])).toEqual(['pranz', 'cina']);
    expect(missingMeals(['mic_dejun'], { skipped: ['pranz'], complete: false })).toEqual(['cina']);
    expect(missingMeals([], { skipped: [], complete: true })).toEqual([]);
  });
  it('compară energia cu macronutrienții', () => {
    expect(energyFits(402, { protein: 25, carbs: 1.3, fat: 33 })).toBe(true);
    expect(energyFits(40, { protein: 25, carbs: 1.3, fat: 33 })).toBe(false);
  });
  it('propune limita și macronutrienții', () => {
    expect(suggestLimit({ sex: 'm', kg: 80, cm: 180, age: 30, activity: 1.55 })).toBe(2750);
    expect(macroGoals(2000)).toEqual({ protein: 125, carbs: 225, fat: 67 });
  });
});

describe('format românesc', () => {
  it('numere', () => {
    expect([int(1130), int(-1234567), dec(13.55), dec(13)]).toEqual(['1.130', '-1.234.567', '13,6', '13']);
    expect([count(1, 'zi', 'zile'), count(19, 'zi', 'zile'), count(20, 'zi', 'zile'), count(101, 'zi', 'zile')]).toEqual(['1 zi', '19 zile', '20 de zile', '101 zile']);
    expect(['13,5', '13.5', '', '1e3', '-2'].map(parseNumber)).toEqual([13.5, 13.5, null, null, null]);
    expect(['9:05', '13.30', '24:00', '9:5'].map(parseTime)).toEqual(['09:05', '13:30', null, null]);
  });
});

describe('farfuria', () => {
  it('umple cercul exact la limită și nu iese din el peste limită', () => {
    expect(plate([{ id: 'a', value: 2000, color: '' }], 2000).arcs[0].path).toContain('0 1 1 150 268');
    const over = plate([{ id: 'a', value: 1500, color: '' }, { id: 'b', value: 1500, color: '' }], 2000);
    expect(over.arcs).toHaveLength(2);
    expect(over.label.inFree).toBe(false);
    expect(plate([], 2000)).toEqual({ arcs: [], label: { x: 150, y: 150, inFree: true } });
  });
});

describe('marginea gradată', () => {
  it('are o liniuță la fiecare 100 kcal, raportată la cercul întreg', () => {
    expect(ticks([], 2000)).toHaveLength(20);
    expect(ticks([{ id: 'a', value: 2500, color: '' }], 2000)).toHaveLength(25);
  });
});
