import { router, useFocusEffect, useLocalSearchParams } from 'expo-router';
import { type ComponentRef, useCallback, useEffect, useRef, useState } from 'react';
import { BackHandler, Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { useLive } from '@/db/db';
import { type Entry, getStatus, limitFor, listDay, listGoals, moveEntries, setEntriesDeleted, setStatus } from '@/db/diary';
import { useToday } from '@/hooks/use-today';
import { addDays, dayTitle, isDay } from '@/lib/dates';
import { count, dec, int } from '@/lib/format';
import { type DayStatus, type Macro, MACROS, macroGoals, MAIN_MEALS, type Meal, MEALS, mealOf, missingMeals, portion, totals } from '@/lib/nutrition';
import { Icon } from '@/ui/icon';
import { Button, Header, IconButton, LinkButton, Segmented, T } from '@/ui/kit';
import { Plate } from '@/ui/plate';
import { C } from '@/ui/theme';
import { showToast } from '@/ui/toast';

type Mode = 'mese' | 'macro';

/** Jurnalul complet al zilei: farfuria și fiecare aliment. Se deschide din rezumatul zilei. */
export default function DiaryScreen() {
  const params = useLocalSearchParams<{ zi?: string }>();
  const today = useToday();
  const day = isDay(params.zi) ? params.zi : today;
  const insets = useSafeAreaInsets();
  const data = useLive(`day:${day}`, async () => ({ entries: await listDay(day), status: await getStatus(day), limit: limitFor(await listGoals(), day) }));

  const scroll = useRef<ComponentRef<typeof ScrollView>>(null);
  // Alimentele alese pentru mutare sau ștergere. Apăsarea lungă începe alegerea, iar golirea ei o încheie.
  const [picked, setPicked] = useState<string[]>([]);
  const chosen = (data?.entries ?? []).filter((e) => picked.includes(e.id));
  const choosing = chosen.length > 0;
  const pick = (id: string) => setPicked((old) => (old.includes(id) ? old.filter((x) => x !== id) : [...old, id]));
  useFocusEffect(useCallback(() => () => setPicked([]), []));
  useEffect(() => {
    if (!choosing) return;
    const back = BackHandler.addEventListener('hardwareBackPress', () => {
      setPicked([]);
      return true;
    });
    return () => back.remove();
  }, [choosing]);
  const move = async (meal: Meal) => {
    const moving = chosen.filter((e) => e.meal !== meal);
    setPicked([]);
    await moveEntries(moving.map((e) => ({ id: e.id, meal })));
    const to = mealOf(meal).add.slice('Adaugă '.length);
    showToast(moving.length === 1 ? `${moving[0].name}, mutat ${to}` : `${count(moving.length, 'aliment mutat', 'alimente mutate')} ${to}`, {
      label: 'Anulează', onPress: () => void moveEntries(moving.map((e) => ({ id: e.id, meal: e.meal }))),
    });
  };

  const remove = async () => {
    const ids = chosen.map((e) => e.id);
    setPicked([]);
    await setEntriesDeleted(ids, true);
    showToast(ids.length === 1 ? `${chosen[0].name} a fost șters` : count(ids.length, 'aliment șters', 'alimente șterse'), {
      label: 'Anulează', onPress: () => void setEntriesDeleted(ids, false),
    });
  };

  const go = (n: number) => {
    setPicked([]);
    const next = addDays(day, n);
    router.setParams({ zi: next === today ? undefined : next });
  };
  return (
    <View style={{ flex: 1, backgroundColor: C.white }}>
      <ScrollView ref={scroll} contentContainerStyle={{ flexGrow: 1 }} style={{ backgroundColor: C.sky }}>
        <View style={[s.header, { paddingTop: insets.top + 12 }]}>
          <Header
            title={dayTitle(day, today)}
            right={
              <View style={{ flexDirection: 'row', marginRight: -10 }}>
                <IconButton name="back" label="Ziua anterioară" onPress={() => go(-1)} />
                <IconButton name="next" label="Ziua următoare" onPress={() => go(1)} />
              </View>
            }
          />
        </View>
        {data ? <DayBody key={day} day={day} today={today} entries={data.entries} status={data.status} limit={data.limit ?? 2000} picked={choosing ? picked : []} onPick={pick} onDetails={() => scroll.current?.scrollTo({ y: 0 })} /> : <View style={s.sheet} />}
      </ScrollView>
      <View style={[s.scan, { paddingBottom: insets.bottom + 16 }]}>
        {choosing ? (
          <>
            <View style={s.moveHead}>
              <T w={600} style={{ flex: 1 }} accessibilityLiveRegion="polite">Mută {count(chosen.length, 'aliment', 'alimente')} la</T>
              <LinkButton label="Șterge" color={C.redInk} onPress={remove} />
              <LinkButton label="Renunță" onPress={() => setPicked([])} />
            </View>
            <View style={s.moveTo}>
              {MEALS.map((m) => {
                const here = chosen.every((e) => e.meal === m.id);
                return (
                  <Pressable
                    key={m.id} accessibilityRole="button" accessibilityState={{ disabled: here }} accessibilityLabel={`Mută la ${m.name}`} disabled={here} onPress={() => move(m.id)}
                    style={({ pressed }) => [s.target, { opacity: here ? 0.4 : pressed ? 0.6 : 1 }]}>
                    <View style={[s.dot, { backgroundColor: m.color }]} />
                    <T w={500} numberOfLines={1}>{m.name}</T>
                  </Pressable>
                );
              })}
            </View>
          </>
        ) : (
          <Button label="Scanează" icon="scan" onPress={() => router.push({ pathname: '/scaneaza', params: { zi: day } })} />
        )}
      </View>
    </View>
  );
}

function DayBody({ day, today, entries, status, limit, picked, onPick, onDetails }: {
  day: string; today: string; entries: Entry[]; status: DayStatus; limit: number; picked: string[]; onPick: (id: string) => void; onDetails: () => void;
}) {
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
  let info = `${int(total.kcal)} din ${int(limit)} kcal`;
  let info2 = 'Atinge o felie. O liniuță înseamnă 100 kcal';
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
      <View style={{ paddingHorizontal: 20 }}>
        <Segmented
          bg={C.tint} value={mode} onChange={(v) => { setMode(v); setSelected(null); }}
          options={[{ value: 'mese', label: 'Mese' }, { value: 'macro', label: 'Macronutrienți' }]}
        />
      </View>
      <View style={s.plateRow}>
        <Plate
          size={172} slices={slices} limit={limit} selected={selected} big={big} small={small} onSelect={(id) => select(mode, id)}
          alt={`Farfurie: ${int(total.kcal)} din ${int(limit)} kcal`}
        />
        <View style={s.macros}>
          {MACROS.map((m) => (
            <Pressable
              key={m.id} accessibilityRole="button" accessibilityState={{ selected: macro?.id === m.id }} onPress={() => select('macro', m.id)}
              style={[s.macro, macro?.id === m.id && { backgroundColor: C.white }]}>
              <View style={s.between}>
                <T size={12}>{m.short}</T>
                <T size={12} w={500}>{int(total[m.id])} / {goals[m.id]} g</T>
              </View>
              <View style={s.track}><View style={[s.bar, { backgroundColor: m.color, width: `${Math.min(100, (total[m.id] / goals[m.id]) * 100)}%` }]} /></View>
            </Pressable>
          ))}
        </View>
      </View>
      <View style={s.sheet}>
        <View accessibilityLiveRegion="polite" style={s.info}>
          <T w={500}>{info}</T>
          <T size={12} color={C.ink} numberOfLines={2}>{info2}</T>
        </View>
        {byMeal.map((m) => (
          <MealSection
            key={m.id} day={day} meal={m.id} entries={m.entries} macro={macro?.id} kcal={m.total.kcal} grams={macro ? m.total[macro.id] : 0}
            missing={missing.includes(m.id)} picked={picked} onPick={onPick}
            selected={meal?.id === m.id} onSelect={() => { select('mese', m.id); onDetails(); }}
            skipped={past && m.entries.length === 0 && MAIN_MEALS.includes(m.id) ? (status.skipped.includes(m.id) ? 'masa' : status.complete ? 'zi' : undefined) : undefined}
            onSkip={() => setStatus(day, { ...status, skipped: [...status.skipped, m.id] })}
            onUndo={() => setStatus(day, { complete: false, skipped: status.skipped.filter((x) => x !== m.id) })}
          />
        ))}
        {entries.length > 0 && !picked.length && <T size={12} color={C.ink}>Apasă pe un aliment ca să-l modifici sau să-l ștergi. Ține apăsat ca să-l muți</T>}
        {unknown && <T size={12} color={C.ink}>Unele produse nu au toți macronutrienții, deci gramele zilei pot fi mai mari.</T>}
        {missing.length > 0 && <Button kind="outline" label="Marchează ziua completă" onPress={() => setStatus(day, { ...status, complete: true })} />}
      </View>
    </>
  );
}

const amount = (e: Entry, macro: Macro) => portion(e[macro] ?? 0, e.qty);

function MealSection({ day, meal, entries, macro, kcal, grams, missing, skipped, picked, selected, onPick, onSelect, onSkip, onUndo }: {
  day: string; meal: Meal; entries: Entry[]; macro?: Macro; kcal: number; grams: number;
  missing: boolean; skipped?: 'masa' | 'zi'; picked: string[]; selected: boolean; onPick: (id: string) => void; onSelect: () => void; onSkip: () => void; onUndo: () => void;
}) {
  const m = mealOf(meal);
  const add = () => router.push({ pathname: '/adauga', params: { zi: day, masa: meal } });
  return (
    <View style={[s.meal, missing && s.missing]}>
      <View style={s.mealHead}>
        <Pressable
          accessibilityRole="button" accessibilityState={{ selected }} accessibilityHint="Arată caloriile și macronutrienții mesei" disabled={picked.length > 0} onPress={onSelect}
          style={({ pressed }) => [s.mealName, pressed && { opacity: 0.6 }]}>
          <View style={[s.dot, { backgroundColor: entries.length ? m.color : C.white }]} />
          <T size={15} w={600} color={selected ? C.blue : C.navy} style={{ flex: 1 }}>{m.name}</T>
          {entries.length > 0 || missing
            ? <T size={15} w={600}>{macro ? `${dec(grams)} g` : int(kcal)}</T>
            : !skipped && <T size={12} color={C.ink}>Nimic încă</T>}
        </Pressable>
        <IconButton name="plus" label={m.add} bg={C.pale} onPress={add} />
      </View>
      {entries.map((e) => {
        const on = picked.includes(e.id);
        const choosing = picked.length > 0;
        return (
          <Pressable
            key={e.id} accessibilityRole={choosing ? 'checkbox' : 'button'} accessibilityState={choosing ? { checked: on } : undefined}
            accessibilityHint={choosing ? undefined : 'Schimbă porția sau șterge. Ține apăsat ca să-l muți la altă masă'}
            onPress={() => (choosing ? onPick(e.id) : router.push({ pathname: '/portie', params: { id: e.id } }))}
            onLongPress={() => onPick(e.id)} delayLongPress={350} style={({ pressed }) => [s.entry, on && s.picked, pressed && { opacity: 0.6 }]}>
            {choosing && <View style={[s.check, on && { backgroundColor: C.navy }]}>{on && <Icon name="check" color={C.white} size={12} />}</View>}
            <T style={{ flex: 1 }} numberOfLines={2}>{e.name} <T size={12} color={C.ink}>{dec(e.qty)} {e.unit}</T></T>
            <T w={500}>{macro ? (e[macro] === null ? '?' : `${dec(amount(e, macro))} g`) : int(portion(e.kcal, e.qty))}</T>
          </Pressable>
        );
      })}
      {skipped && (
        <View style={[s.entry, { minHeight: 32 }]}>
          <T color={C.ink} style={{ flex: 1 }}>{skipped === 'masa' ? 'Masă sărită' : 'Nimic, zi completă'}</T>
          <LinkButton label="Anulează" onPress={onUndo} />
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
  header: { paddingHorizontal: 20, paddingBottom: 8 },
  plateRow: { flexDirection: 'row', alignItems: 'center', gap: 8, paddingLeft: 20, paddingRight: 16, paddingVertical: 16 },
  macros: { flex: 1, minWidth: 0, gap: 4 },
  macro: { borderRadius: 10, paddingHorizontal: 8, paddingVertical: 8, minHeight: 44, justifyContent: 'center', gap: 8 },
  between: { flexDirection: 'row', justifyContent: 'space-between', flexWrap: 'wrap' },
  track: { height: 6, borderRadius: 3, backgroundColor: C.track, overflow: 'hidden' },
  bar: { height: 6, borderRadius: 3 },
  sheet: { flexGrow: 1, backgroundColor: C.white, borderTopLeftRadius: 20, borderTopRightRadius: 20, paddingHorizontal: 20, paddingTop: 16, paddingBottom: 16, gap: 8 },
  info: { minHeight: 44, paddingBottom: 10, borderBottomWidth: 1, borderColor: C.line, justifyContent: 'center' },
  meal: { paddingBottom: 4 },
  missing: { backgroundColor: C.amber, borderRadius: 16, marginHorizontal: -12, paddingHorizontal: 12, paddingTop: 4, paddingBottom: 12 },
  mealHead: { flexDirection: 'row', alignItems: 'center', gap: 10, minHeight: 44 },
  mealName: { flex: 1, minHeight: 44, flexDirection: 'row', alignItems: 'center', gap: 10 },
  dot: { width: 12, height: 12, borderRadius: 6, borderWidth: 1.5, borderColor: C.navy },
  entry: { flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 36, paddingLeft: 22, paddingRight: 46 },
  picked: { backgroundColor: C.pale, borderRadius: 8 },
  check: { position: 'absolute', left: -3, width: 18, height: 18, borderRadius: 5, borderWidth: 1.5, borderColor: C.navy, alignItems: 'center', justifyContent: 'center' },
  moveHead: { flexDirection: 'row', alignItems: 'center', gap: 24, minHeight: 40 },
  moveTo: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, paddingBottom: 4 },
  target: { flexGrow: 1, flexBasis: '45%', minHeight: 44, flexDirection: 'row', alignItems: 'center', gap: 8, borderRadius: 10, borderWidth: 1.5, borderColor: C.line, paddingHorizontal: 12 },
  scan: { backgroundColor: C.white, paddingHorizontal: 20, paddingTop: 8 },
});
