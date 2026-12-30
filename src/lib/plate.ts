import { type Meal, mealOf, type Per100, totals } from './nutrition';

/** Geometria farfuriei: un cerc întreg este limita zilei, iar feliile pornesc de sus, în sensul acelor de ceas. */
export type Slice = { id: string; value: number; color: string };
export type Arc = { id: string; color: string; path: string };

/** Mesele ca felii. Gustarea stă între prânz și cină, ca în schițe. */
export const mealSlices = (entries: (Per100 & { meal: Meal; qty: number })[]): Slice[] =>
  (['mic_dejun', 'pranz', 'gustare', 'cina'] as const).map((id) => ({ id, color: mealOf(id).color, value: totals(entries.filter((e) => e.meal === id)).kcal }));

const R = 118;
const point = (turn: number, r = R) => {
  const a = turn * 2 * Math.PI;
  return `${(150 + r * Math.sin(a)).toFixed(1)} ${(150 - r * Math.cos(a)).toFixed(1)}`;
};

export function plate(slices: Slice[], limit: number): { arcs: Arc[]; label: { x: number; y: number; inFree: boolean } } {
  const eaten = slices.reduce((sum, s) => sum + s.value, 0);
  const full = Math.max(limit, eaten, 1);
  const arcs: Arc[] = [];
  let from = 0;
  for (const s of slices) {
    if (s.value <= 0) continue;
    const to = from + s.value / full;
    // Un arc complet începe și se termină în același punct, deci are nevoie de două jumătăți.
    const path =
      to - from > 0.9999
        ? `M150 ${150 - R}A${R} ${R} 0 1 1 150 ${150 + R}A${R} ${R} 0 1 1 150 ${150 - R}Z`
        : `M150 150L${point(from)}A${R} ${R} 0 ${to - from > 0.5 ? 1 : 0} 1 ${point(to)}Z`;
    arcs.push({ id: s.id, color: s.color, path });
    from = to;
  }
  // Numărul stă în partea goală cât timp încape; altfel, pe un disc alb în mijloc.
  const free = 1 - from;
  if (free < 0.36) return { arcs, label: { x: 150, y: 150, inFree: false } };
  const [x, y] = free > 0.999 ? [150, 150] : point((from + 1) / 2, free > 0.75 ? 45 : free > 0.55 ? 52 : 66).split(' ').map(Number);
  return { arcs, label: { x, y, inFree: true } };
}

/** Marginea farfuriei e gradată: o liniuță la fiecare 100 kcal, mai lungă la 500. */
export function ticks(slices: Slice[], limit: number): string[] {
  const full = Math.max(limit, slices.reduce((sum, s) => sum + Math.max(0, s.value), 0), 1);
  // La 2.050 kcal, liniuța de la 2.000 s-ar lipi de cea de sus.
  return Array.from({ length: Math.max(1, Math.ceil(full / 100 - 0.5)) }, (_, i) => `M${point((i * 100) / full, 137)}L${point((i * 100) / full, i % 5 ? 130 : 125)}`);
}
