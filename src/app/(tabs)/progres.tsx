import { router } from 'expo-router';
import { useState } from 'react';
import { View } from 'react-native';

import { useLive } from '@/db/db';
import { listWeights, topFoods } from '@/db/diary';
import { useToday } from '@/hooks/use-today';
import { count, dec, int } from '@/lib/format';
import { Bar, H1, Row, Screen, Segmented, T } from '@/ui/kit';
import { C } from '@/ui/theme';

export default function ProgressScreen() {
  const today = useToday();
  const [by, setBy] = useState<'times' | 'kcal'>('times');
  const rows = useLive(`top:${by}:${today}`, () => topFoods(today, by, 10));
  const weights = useLive('weights', listWeights);
  const last = weights?.at(-1);
  const max = rows?.[0]?.[by] || 1;
  const times = (n: number) => count(n, 'dată', 'ori');

  return (
    <Screen
      top={
        <>
          <H1>Ce mănânci cel mai des</H1>
          <T>Ultimele 30 de zile</T>
        </>
      }>
      <Segmented value={by} onChange={setBy} options={[{ value: 'times', label: 'De câte ori' }, { value: 'kcal', label: 'Calorii' }]} />
      {rows?.length === 0 && <T color={C.ink} style={{ paddingVertical: 12, lineHeight: 20 }}>Aici apar alimentele pe care le adaugi în jurnal.</T>}
      {rows?.map((r) => (
        <View key={r.food_key} style={{ gap: 8, paddingVertical: 8 }}>
          <View style={{ flexDirection: 'row', alignItems: 'baseline', gap: 8 }}>
            <T w={500} style={{ flex: 1 }} numberOfLines={1}>{r.name}</T>
            <T size={12} color={C.ink}>{by === 'times' ? `${int(r.kcal)} kcal` : times(r.times)}</T>
            <T w={600} style={{ minWidth: 84, textAlign: 'right' }}>{by === 'times' ? times(r.times) : `${int(r.kcal)} kcal`}</T>
          </View>
          <Bar value={r[by] / max} color={C.blue} />
        </View>
      ))}
      <View style={{ marginTop: 'auto' }}>
        <Row label="Greutate" detail={last ? `Ultima: ${dec(last.kg)} kg` : 'Notează prima măsurare'} onPress={() => router.push('/greutate')} />
      </View>
    </Screen>
  );
}
