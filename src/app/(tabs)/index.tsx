import { router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { useLive } from '@/db/db';
import { type Entry, getStatus, limitFor, listDay, listGoals, setStatus } from '@/db/diary';
import { useToday } from '@/hooks/use-today';
import { addDays, dayTitle, isDay } from '@/lib/dates';
import { dec, int } from '@/lib/format';
import { type DayStatus, type Macro, MACROS, macroGoals, MAIN_MEALS, type Meal, MEALS, mealOf, missingMeals, portion, totals } from '@/lib/nutrition';
import { Button, IconButton, LinkButton, Segmented, T } from '@/ui/kit';
import { Plate } from '@/ui/plate';
import { C } from '@/ui/theme';

type Mode = 'mese' | 'macro';

export default function DayScreen() {
  const params = useLocalSearchParams<{ zi?: string }>();
  const today = useToday();
  const day = isDay(params.zi) ? params.zi : today;
  const insets = useSafeAreaInsets();
  const data = useLive(`day:${day}`, async () => ({ entries: await listDay(day), status: await getStatus(day), limit: limitFor(await listGoals(), day) }));

  const go = (n: number) => {
    const next = addDays(day, n);
    router.setParams({ zi: next === today ? undefined : next });
  };
  return (
    <View style={{ flex: 1, backgroundColor: C.white }}>
      <ScrollView contentContainerStyle={{ flexGrow: 1 }} style={{ backgroundColor: C.sky }}>
        <View style={[s.header, { paddingTop: insets.top + 8 }]}>
          <IconButton name="back" label="Ziua anterioară" onPress={() => go(-1)} />
          <T size={22} w={600} accessibilityRole="header" numberOfLines={1} adjustsFontSizeToFit style={s.title}>{dayTitle(day, today)}</T>
          <IconButton name="next" label="Ziua următoare" onPress={() => go(1)} />
        </View>
        {data ? <DayBody key={day} day={day} today={today} entries={data.entries} status={data.status} limit={data.limit ?? 2000} /> : <View style={s.sheet} />}
      </ScrollView>
      <View style={s.scan}>
        <Button label="Scanează" icon="scan" onPress={() => router.push({ pathname: '/scaneaza', params: { zi: day } })} />
      </View>
    </View>
  );
}

function DayBody({ day, today, entries, status, limit }: { day: string; today: string; entries: Entry[]; status: DayStatus; limit: number }) {
  const [mode, setMode] = useState<Mode>('mese');
  const [selected, setSelected] = useState<string | null>(null);
  const select = (next: Mode, id: string) => {
    setSelected(mode === next && selected === id ? null : id);
    setMode(next);
  };

  const total = totals(entries);
  const goals = macroGoals(limit);
  const byMeal = MEALS.map((m) => ({ ...m, entries: entries.filter((e) => e.meal === m.id) })).map((m) => ({ ...m, total: totals(m.entries) }));
  const macroKcal = MACROS.map((m) => ({ ...m, value: total[m.id] * m.kcal }));
  const macroSum = macroKcal.reduce((sum, m) => sum + m.value, 0) || 1;
  const macro = mode === 'macro' ? MACROS.find((m) => m.id === selected) : undefined;
  const meal = mode === 'mese' ? byMeal.find((m) => m.id === selected) : undefined;

  // Pe farfurie, gustarea stă între prânz și cină, ca în schițe.
  const slices =
    mode === 'mese'
      ? (['mic_dejun', 'pranz', 'gustare', 'cina'] as Meal[]).map((id) => ({ id, value: byMeal.find((m) => m.id === id)!.total.kcal, color: mealOf(id).color }))
      : macroKcal.map((m) => ({ id: m.id, value: (m.value / macroSum) * total.kcal, color: m.color }));

  const left = limit - total.kcal;
  let big = int(Math.abs(left));
  let small = left >= 0 ? 'libere' : 'peste';
  let info = 'Atinge o felie sau un macronutrient';
  let info2 = 'O liniuță de pe margine înseamnă 100 kcal';
  if (macro) {
    big = int(total[macro.id]);
    small = `g ${macro.short.toLowerCase()}`;
    info = `${macro.name}: ${int(total[macro.id])} g, ${int(total[macro.id] * macro.kcal)} kcal`;
    const top = entries.reduce<Entry | null>((a, e) => (amount(e, macro.id) > (a ? amount(a, macro.id) : 0) ? e : a), null);
    info2 = top ? `Cel mai mult din ${top.name}, ${dec(amount(top, macro.id))} g` : 'Nimic încă';
  } else if (meal) {
    big = int(meal.total.kcal);
    small = 'kcal';
    info = `${meal.name}: ${int(meal.total.kcal)} kcal`;
    info2 = MACROS.map((m) => `${m.name} ${int(meal.total[m.id])} g`).join(', ');
  } else if (!entries.length) {
    info = 'Farfuria e goală';
    info2 = 'Scanează un produs sau apasă + la o masă';
  } else if (mode === 'macro') {
    info = 'Din ce vin caloriile zilei';
    info2 = macroKcal.map((m) => `${m.name} ${int((m.value / macroSum) * 100)}%`).join(', ');
  }

  const past = day < today;
  const missing = past ? missingMeals(entries.map((e) => e.meal), status) : [];
  const unknown = entries.some((e) => MACROS.some((m) => e[m.id] === null));

  return (
    <>
      <View style={{ paddingHorizontal: 24 }}>
        <Segmented
          bg={C.tint} value={mode} onChange={(v) => { setMode(v); setSelected(null); }}
          options={[{ value: 'mese', label: 'Mese' }, { value: 'macro', label: 'Macronutrienți' }]}
        />
      </View>
      <View style={s.plateRow}>
        <Plate
          size={184} slices={slices} limit={limit} selected={selected} big={big} small={small} onSelect={(id) => select(mode, id)}
          alt={`Farfurie: ${int(total.kcal)} din ${int(limit)} kcal`}
        />
        <View style={s.macros}>
          {MACROS.map((m) => (
            <Pressable
              key={m.id} accessibilityRole="button" accessibilityState={{ selected: macro?.id === m.id }} onPress={() => select('macro', m.id)}
              style={[s.macro, macro?.id === m.id && { backgroundColor: C.white }]}>
              <View style={s.between}>
                <T size={14}>{m.short}</T>
                <T size={14} w={500}>{int(total[m.id])} / {goals[m.id]} g</T>
              </View>
              <View style={s.track}><View style={[s.bar, { backgroundColor: m.color, width: `${Math.min(100, (total[m.id] / goals[m.id]) * 100)}%` }]} /></View>
            </Pressable>
          ))}
        </View>
      </View>
      <View style={s.sheet}>
        <View accessibilityLiveRegion="polite" style={s.info}>
          <T w={500}>{info}</T>
          <T size={14} color={C.ink} numberOfLines={2}>{info2}</T>
        </View>
        {byMeal.map((m) => (
          <MealSection
            key={m.id} day={day} meal={m.id} entries={m.entries} macro={macro?.id} kcal={m.total.kcal} grams={macro ? m.total[macro.id] : 0}
            missing={missing.includes(m.id)}
            skipped={past && m.entries.length === 0 && MAIN_MEALS.includes(m.id) ? (status.skipped.includes(m.id) ? 'masa' : status.complete ? 'zi' : undefined) : undefined}
            onSkip={() => setStatus(day, { ...status, skipped: [...status.skipped, m.id] })}
            onUndo={() => setStatus(day, { complete: false, skipped: status.skipped.filter((x) => x !== m.id) })}
          />
        ))}
        {unknown && <T size={14} color={C.ink}>Unele produse nu au toți macronutrienții, deci gramele zilei pot fi mai mari.</T>}
        {missing.length > 0 && <Button kind="outline" label="Marchează ziua completă" onPress={() => setStatus(day, { ...status, complete: true })} />}
      </View>
    </>
  );
}

const amount = (e: Entry, macro: Macro) => portion(e[macro] ?? 0, e.qty);

function MealSection({ day, meal, entries, macro, kcal, grams, missing, skipped, onSkip, onUndo }: {
  day: string; meal: Meal; entries: Entry[]; macro?: Macro; kcal: number; grams: number;
  missing: boolean; skipped?: 'masa' | 'zi'; onSkip: () => void; onUndo: () => void;
}) {
  const m = mealOf(meal);
  const add = () => router.push({ pathname: '/adauga', params: { zi: day, masa: meal } });
  return (
    <View style={[s.meal, missing && s.missing]}>
      <View style={s.mealHead}>
        <View style={[s.dot, { backgroundColor: entries.length ? m.color : C.white }]} />
        <T size={18} w={600} style={{ flex: 1 }} accessibilityRole="header">{m.name}</T>
        <T size={18} w={600}>{macro ? `${dec(grams)} g` : int(kcal)}</T>
        <IconButton name="plus" label={m.add} bg={C.pale} onPress={add} />
      </View>
      {entries.map((e) => (
        <Pressable
          key={e.id} accessibilityRole="button" accessibilityHint="Schimbă porția sau șterge"
          onPress={() => router.push({ pathname: '/portie', params: { id: e.id } })} style={({ pressed }) => [s.entry, pressed && { opacity: 0.6 }]}>
          <T style={{ flex: 1 }} numberOfLines={2}>{e.name} <T size={14} color={C.ink}>{dec(e.qty)} {e.unit}</T></T>
          <T w={500}>{macro ? (e[macro] === null ? '?' : `${dec(amount(e, macro))} g`) : int(portion(e.kcal, e.qty))}</T>
        </Pressable>
      ))}
      {!entries.length && !missing && (
        <View style={[s.entry, { minHeight: 32 }]}>
          <T color={C.ink} style={{ flex: 1 }}>{skipped === 'masa' ? 'Masă sărită' : skipped === 'zi' ? 'Nimic, zi completă' : 'Nimic încă'}</T>
          {skipped && <LinkButton label="Anulează" onPress={onUndo} />}
        </View>
      )}
      {missing && (
        <View style={{ flexDirection: 'row', gap: 8, marginTop: 8 }}>
          <Button small style={{ flex: 1 }} label={`Adaugă ${m.missing}`} onPress={add} />
          <Button small style={{ flex: 1 }} kind="outline" label="Am sărit masa" onPress={onSkip} />
        </View>
      )}
    </View>
  );
}

const s = StyleSheet.create({
  header: { flexDirection: 'row', alignItems: 'center', paddingHorizontal: 12, paddingBottom: 8 },
  title: { flex: 1, textAlign: 'center' },
  plateRow: { flexDirection: 'row', alignItems: 'center', gap: 8, paddingLeft: 20, paddingRight: 16, paddingVertical: 16 },
  macros: { flex: 1, minWidth: 0, gap: 4 },
  macro: { borderRadius: 10, paddingHorizontal: 8, paddingVertical: 8, minHeight: 50, justifyContent: 'center', gap: 8 },
  between: { flexDirection: 'row', justifyContent: 'space-between', flexWrap: 'wrap' },
  track: { height: 8, borderRadius: 4, backgroundColor: C.track, overflow: 'hidden' },
  bar: { height: 8, borderRadius: 4 },
  sheet: { flexGrow: 1, backgroundColor: C.white, borderTopLeftRadius: 20, borderTopRightRadius: 20, paddingHorizontal: 24, paddingTop: 16, paddingBottom: 16, gap: 8 },
  info: { minHeight: 56, paddingBottom: 12, borderBottomWidth: 1, borderColor: C.line, justifyContent: 'center' },
  meal: { paddingBottom: 4 },
  missing: { backgroundColor: C.amber, borderRadius: 16, marginHorizontal: -12, paddingHorizontal: 12, paddingTop: 4, paddingBottom: 12 },
  mealHead: { flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 46 },
  dot: { width: 16, height: 16, borderRadius: 8, borderWidth: 1.5, borderColor: C.navy },
  entry: { flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 44, paddingLeft: 28, paddingRight: 56 },
  scan: { backgroundColor: C.white, paddingHorizontal: 24, paddingTop: 8, paddingBottom: 2 },
});
