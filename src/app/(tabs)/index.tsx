import { router, useLocalSearchParams } from 'expo-router';
import { Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { useLive } from '@/db/db';
import { getStatus, limitFor, listDay, listGoals, setStatus, summaries } from '@/db/diary';
import { useToday } from '@/hooks/use-today';
import { addDays, type Day, dayTitle, isDay, MONTHS, parseDay, WEEKDAYS, weekOf } from '@/lib/dates';
import { count, int } from '@/lib/format';
import { level, MACROS, macroGoals, MAIN_MEALS, type Meal, MEALS, missingMeals, totals } from '@/lib/nutrition';
import { Icon } from '@/ui/icon';
import { Button, H2, IconButton, LinkButton, T } from '@/ui/kit';
import { C, DAY_PAINT } from '@/ui/theme';

const LETTERS = ['L', 'Ma', 'Mi', 'J', 'V', 'S', 'D'];

/** Rezumatul zilei: săptămâna, caloriile, macronutrienții și mesele. Alimentele sunt în jurnal. */
export default function SummaryScreen() {
  const params = useLocalSearchParams<{ zi?: string }>();
  const today = useToday();
  const day = isDay(params.zi) ? params.zi : today;
  const insets = useSafeAreaInsets();
  const week = weekOf(day);
  const days = useLive(`week:${week[0]}`, async () => ({ byDay: await summaries(week[0], week[6]), goals: await listGoals() }));
  const data = useLive(`day:${day}`, async () => ({ entries: await listDay(day), status: await getStatus(day), limit: limitFor(await listGoals(), day) ?? 2000 }));

  const go = (next: Day) => router.setParams({ zi: next === today ? undefined : next });
  const diary = () => router.push({ pathname: '/jurnal', params: { zi: day } });

  return (
    <View style={{ flex: 1, backgroundColor: C.sky }}>
      <ScrollView contentContainerStyle={{ paddingTop: insets.top + 8, paddingHorizontal: 16, paddingBottom: 16, gap: 12 }}>
        <View style={s.header}>
          <Pressable accessibilityRole="button" accessibilityLabel={`${dayTitle(day, today)}. Deschide calendarul`} onPress={() => router.navigate('/calendar')} style={({ pressed }) => [s.title, pressed && { opacity: 0.6 }]}>
            <T size={18} w={600} numberOfLines={1} adjustsFontSizeToFit style={{ flexShrink: 1 }}>{dayTitle(day, today)}</T>
            <Icon name="down" color={C.navy} size={16} />
          </Pressable>
          <IconButton name="back" label="Ziua anterioară" onPress={() => go(addDays(day, -1))} />
          <IconButton name="next" label="Ziua următoare" onPress={() => go(addDays(day, 1))} />
        </View>
        <View style={s.week}>
          {week.map((d, i) => {
            const sum = days?.byDay.get(d);
            const [bg, fg] = sum && days ? DAY_PAINT[level(sum.kcal, limitFor(days.goals, d) ?? 2000)] : ['transparent', C.navy];
            const date = parseDay(d);
            return (
              <Pressable
                key={d} accessibilityRole="button" accessibilityState={{ selected: d === day }} disabled={d > today} onPress={() => go(d)} hitSlop={4}
                accessibilityLabel={`${WEEKDAYS[date.getDay()]}, ${date.getDate()} ${MONTHS[date.getMonth()]}, ${sum ? `${int(sum.kcal)} kcal` : 'fără date'}`}
                style={({ pressed }) => [s.weekday, { opacity: d > today ? 0.4 : pressed ? 0.6 : 1 }]}>
                <View style={[s.now, d === today && { backgroundColor: C.navy }]} />
                <T size={12} w={d === day ? 600 : 400}>{LETTERS[i]}</T>
                <View style={[s.circle, { backgroundColor: bg, borderColor: sum ? bg : C.off }, d === day && s.circleOn]}>
                  <T size={12} w={d === day ? 600 : 400} color={fg} maxFontSizeMultiplier={1}>{date.getDate()}</T>
                </View>
              </Pressable>
            );
          })}
        </View>
        {data && <Body key={day} day={day} today={today} {...data} onDiary={diary} />}
      </ScrollView>
      <View style={s.scan}>
        <Button label="Scanează" icon="scan" onPress={() => router.push({ pathname: '/scaneaza', params: { zi: day } })} />
      </View>
    </View>
  );
}

type BodyProps = { day: Day; today: Day; entries: Awaited<ReturnType<typeof listDay>>; status: Awaited<ReturnType<typeof getStatus>>; limit: number; onDiary: () => void };

function Body({ day, today, entries, status, limit, onDiary }: BodyProps) {
  const total = totals(entries);
  const goals = macroGoals(limit);
  const left = limit - total.kcal;
  const past = day < today;
  const missing = past ? missingMeals(entries.map((e) => e.meal), status) : [];
  const skip = (meal: Meal) => setStatus(day, { ...status, skipped: [...status.skipped, meal] });
  const unskip = (meal: Meal) => setStatus(day, { complete: false, skipped: status.skipped.filter((x) => x !== meal) });

  return (
    <>
      <View style={s.card}>
        <T w={500}>Calorii</T>
        <View style={s.between}>
          <T size={28} w={600} style={s.big}>{int(total.kcal)} <T size={14} color={C.ink}>/ {int(limit)} kcal</T></T>
          <T size={16} w={600} color={left < 0 ? C.redInk : C.navy}>{int(Math.abs(left))} <T size={14} color={left < 0 ? C.redInk : C.ink}>{left < 0 ? 'peste' : 'libere'}</T></T>
        </View>
        <Bar value={total.kcal / limit} color={left < 0 ? C.red : C.rim} height={10} />
      </View>
      <View style={[s.card, s.macros]}>
        {(['carbs', 'fat', 'protein'] as const).map((id) => {
          const m = MACROS.find((x) => x.id === id)!;
          return (
            <View key={id} style={{ flex: 1, gap: 8 }}>
              <T size={12} w={500} numberOfLines={1} adjustsFontSizeToFit>{m.name}</T>
              <T size={16} w={600} numberOfLines={1} adjustsFontSizeToFit>{int(total[id])} g <T size={12} color={C.ink}>/ {goals[id]}</T></T>
              <Bar value={total[id] / goals[id]} color={m.color} height={8} />
            </View>
          );
        })}
      </View>
      <View style={[s.between, { alignItems: 'center', marginTop: 4 }]}>
        <H2 size={18}>Mese</H2>
        <LinkButton label="Vezi jurnalul" onPress={onDiary} />
      </View>
      <View style={{ gap: 8 }}>
        {MEALS.map((m) => {
          const mine = entries.filter((e) => e.meal === m.id);
          const lost = missing.includes(m.id);
          const skipped = past && !mine.length && MAIN_MEALS.includes(m.id) && status.skipped.includes(m.id);
          const detail = mine.length ? `${int(totals(mine).kcal)} kcal, ${count(mine.length, 'aliment', 'alimente')}` : skipped ? 'Masă sărită' : lost ? 'Lipsește' : 'Nimic încă';
          return (
            <View key={m.id} style={[s.meal, lost && { backgroundColor: C.amber }]}>
              <Pressable accessibilityRole="button" accessibilityLabel={`${m.name}, ${detail}`} accessibilityHint="Deschide jurnalul zilei" onPress={onDiary} style={({ pressed }) => [s.mealName, pressed && { opacity: 0.6 }]}>
                <View style={[s.badge, { backgroundColor: m.color }]}><Icon name={m.id} color={m.id === 'mic_dejun' ? C.navy : C.white} size={20} /></View>
                <View style={{ flex: 1, minWidth: 0 }}>
                  <T size={15} w={600} numberOfLines={1}>{m.name}</T>
                  <T size={12} color={C.ink} numberOfLines={1}>{detail}</T>
                </View>
              </Pressable>
              {lost && <LinkButton label="Am sărit-o" color={C.navy} onPress={() => skip(m.id)} />}
              {skipped && <LinkButton label="Anulează" onPress={() => unskip(m.id)} />}
              <Pressable
                accessibilityRole="button" accessibilityLabel={m.add} onPress={() => router.push({ pathname: '/adauga', params: { zi: day, masa: m.id } })} hitSlop={4}
                style={({ pressed }) => [s.log, pressed && { opacity: 0.75 }]}>
                <T w={600} color={C.white}>Adaugă</T>
              </Pressable>
            </View>
          );
        })}
      </View>
    </>
  );
}

const Bar = ({ value, color, height }: { value: number; color: string; height: number }) => (
  <View style={{ height, borderRadius: height / 2, backgroundColor: C.pale, overflow: 'hidden' }}>
    <View style={{ height, borderRadius: height / 2, backgroundColor: color, width: `${Math.min(100, value * 100)}%` }} />
  </View>
);

const s = StyleSheet.create({
  header: { flexDirection: 'row', alignItems: 'center', marginRight: -6 },
  title: { flex: 1, minWidth: 0, minHeight: 44, flexDirection: 'row', alignItems: 'center', gap: 8, paddingLeft: 4 },
  week: { flexDirection: 'row', justifyContent: 'space-between', marginBottom: 4 },
  weekday: { alignItems: 'center', gap: 4, minWidth: 40 },
  now: { width: 4, height: 4, borderRadius: 2 },
  circle: { width: 34, height: 34, borderRadius: 17, borderWidth: 1.5, alignItems: 'center', justifyContent: 'center' },
  circleOn: { borderWidth: 2.5, borderColor: C.navy },
  card: { backgroundColor: C.white, borderRadius: 16, padding: 16, gap: 8 },
  macros: { flexDirection: 'row', gap: 16 },
  between: { flexDirection: 'row', alignItems: 'baseline', justifyContent: 'space-between', gap: 8 },
  big: { lineHeight: 34 },
  meal: { flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 64, backgroundColor: C.white, borderRadius: 14, paddingLeft: 12, paddingRight: 12 },
  mealName: { flex: 1, minWidth: 0, minHeight: 56, flexDirection: 'row', alignItems: 'center', gap: 12 },
  badge: { width: 36, height: 36, borderRadius: 18, alignItems: 'center', justifyContent: 'center' },
  log: { minHeight: 38, borderRadius: 19, paddingHorizontal: 16, justifyContent: 'center', backgroundColor: C.blue },
  scan: { backgroundColor: C.white, paddingHorizontal: 16, paddingTop: 8, paddingBottom: 2 },
});
