import { router } from 'expo-router';
import { useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import { useLive } from '@/db/db';
import { limitFor, listGoals, summaries } from '@/db/diary';
import { useToday } from '@/hooks/use-today';
import { type Day, MONTHS, monthGrid, parseDay, WEEKDAYS } from '@/lib/dates';
import { count, int } from '@/lib/format';
import { level, mealOf } from '@/lib/nutrition';
import { Button, IconButton, Screen, T } from '@/ui/kit';
import { C } from '@/ui/theme';

const PAINT = { ok: [C.green, C.navy], warn: [C.orange, C.navy], bad: [C.red, C.white] };

export default function CalendarScreen() {
  const today = useToday();
  const [offset, setOffset] = useState(0);
  const [picked, setPicked] = useState<Day | null>(null);
  const now = parseDay(today);
  const shown = new Date(now.getFullYear(), now.getMonth() + offset, 1);
  const cells = monthGrid(shown.getFullYear(), shown.getMonth());
  const days = cells.filter((d) => d !== null);
  const [from, to] = [days[0], days[days.length - 1]];
  const data = useLive(`month:${from}`, async () => ({ days: await summaries(from, to), goals: await listGoals() }));

  const info = (day: Day) => {
    const summary = data?.days.get(day);
    if (!summary || !data) return null;
    const limit = limitFor(data.goals, day) ?? 2000;
    return { ...summary, limit, level: level(summary.kcal, limit), missing: day < today ? summary.missing : [] };
  };
  // Ziua curentă nu intră în numărătoare până nu se termină.
  const done = days.filter((d) => d < today).map(info).filter((d) => d !== null);
  const times = (test: (d: (typeof done)[number]) => boolean) => count(done.filter(test).length, 'zi', 'zile');

  const selected = picked && picked >= from && picked <= to ? picked : days.includes(today) ? today : null;
  const detail = selected ? info(selected) : null;
  const diff = detail ? detail.kcal - detail.limit : 0;
  const names = detail?.missing.map((m) => mealOf(m).missing) ?? [];

  // Ziua deschisă rămâne marcată, ca la întoarcere să se vadă de unde ai plecat.
  const open = (day: Day) => {
    setPicked(day);
    router.navigate({ pathname: '/', params: { zi: day } });
  };

  return (
    <Screen
      top={
        <View style={s.head}>
          <IconButton name="back" label="Luna anterioară" onPress={() => setOffset(offset - 1)} />
          <T size={18} w={600} accessibilityRole="header" style={{ textTransform: 'capitalize' }}>{MONTHS[shown.getMonth()]} {shown.getFullYear()}</T>
          <IconButton name="next" label="Luna următoare" disabled={offset >= 0} onPress={() => setOffset(offset + 1)} />
        </View>
      }>
      <View style={s.grid}>
        {['L', 'Ma', 'Mi', 'J', 'V', 'S', 'D'].map((d) => <View key={d} style={s.cell}><T size={12} w={500} color={C.ink} style={{ textAlign: 'center' }}>{d}</T></View>)}
        {cells.map((day, i) => {
          if (!day) return <View key={`gol-${i}`} style={s.cell} />;
          const d = info(day);
          const [bg, fg] = d ? PAINT[d.level] : [C.empty, C.ink];
          const n = Number(day.slice(8));
          return (
            <View key={day} style={s.cell}>
              <Pressable
                accessibilityRole="button" accessibilityState={{ selected: day === selected }} disabled={day > today} onPress={() => open(day)} accessibilityHint="Deschide jurnalul zilei"
                accessibilityLabel={`${n} ${MONTHS[shown.getMonth()]}, ${d ? `${int(d.kcal)} kcal` : 'fără date'}${d?.missing.length ? ', masă lipsă' : ''}`}
                style={({ pressed }) => [s.day, { backgroundColor: bg }, day === today && s.today, day === selected && s.selected, pressed && { opacity: 0.6 }]}>
                <T size={14} w={600} color={fg} maxFontSizeMultiplier={1}>{n}</T>
                <T size={11} color={fg} maxFontSizeMultiplier={1} numberOfLines={1}>{d ? int(d.kcal) : day < today ? 'gol' : ''}</T>
              </Pressable>
              {!!d?.missing.length && <View style={s.mark}><T size={10} w={600} color={C.white} maxFontSizeMultiplier={1}>!</T></View>}
            </View>
          );
        })}
      </View>
      <View style={{ gap: 8, paddingTop: 8 }}>
        <Legend color={C.green} label="Sub limită" value={times((d) => d.level === 'ok')} />
        <Legend color={C.orange} label="Peste limită, cel mult 10%" value={times((d) => d.level === 'warn')} />
        <Legend color={C.red} label="Peste limită cu mai mult de 10%" value={times((d) => d.level === 'bad')} />
        <Legend color={C.navy} mark label="Lipsește o masă principală" value={times((d) => d.missing.length > 0)} />
      </View>
      {selected && (
        <View style={s.detail}>
          <View style={{ flex: 1 }}>
            <T size={12}>{WEEKDAYS[parseDay(selected).getDay()]}, {Number(selected.slice(8))} {MONTHS[shown.getMonth()]}</T>
            <T size={18} w={600}>{detail ? `${int(detail.kcal)} kcal` : 'Nimic adăugat'}</T>
            {detail && (
              <T size={12}>
                {names.length ? `Lipsește ${names.join(' și ')}` : diff > 0 ? `+${int(diff)} kcal (${int((diff / detail.limit) * 100)}%) peste limită` : diff === 0 ? 'Exact la limită' : `${int(-diff)} kcal sub limită`}
              </T>
            )}
          </View>
          <Button small label={names.length || !detail ? 'Completează' : 'Vezi ziua'} onPress={() => open(selected)} />
        </View>
      )}
    </Screen>
  );
}

function Legend({ color, label, value, mark }: { color: string; label: string; value: string; mark?: boolean }) {
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
      <View style={[s.swatch, { backgroundColor: color, borderRadius: mark ? 11 : 7 }]}>{mark && <T size={12} w={600} color={C.white}>!</T>}</View>
      <T size={12} style={{ flex: 1 }}>{label}</T>
      <T size={12} w={500}>{value}</T>
    </View>
  );
}

const s = StyleSheet.create({
  head: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginHorizontal: -12 },
  grid: { flexDirection: 'row', flexWrap: 'wrap', marginHorizontal: -8 },
  cell: { width: `${100 / 7}%`, padding: 2 },
  day: { height: 48, borderRadius: 8, alignItems: 'center', justifyContent: 'center', borderWidth: 3, borderColor: 'transparent' },
  today: { borderColor: C.blue, borderWidth: 2 },
  selected: { borderColor: C.navy, borderWidth: 3 },
  mark: { position: 'absolute', top: -1, right: -1, width: 15, height: 15, borderRadius: 8, backgroundColor: C.navy, alignItems: 'center', justifyContent: 'center', pointerEvents: 'none' },
  swatch: { width: 18, height: 18, alignItems: 'center', justifyContent: 'center' },
  detail: { marginTop: 'auto', borderRadius: 12, backgroundColor: C.pale, paddingHorizontal: 16, paddingVertical: 12, flexDirection: 'row', alignItems: 'center', gap: 12 },
});
