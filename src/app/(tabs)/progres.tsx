import { router } from 'expo-router';
import { useState } from 'react';
import { View } from 'react-native';

import { useLive } from '@/db/db';
import { listWeights, topFoods } from '@/db/diary';
import { useToday } from '@/hooks/use-today';
import { count, dec, int } from '@/lib/format';
import { Row, Screen, Segmented, T } from '@/ui/kit';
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
          <T size={26} w={600} accessibilityRole="header">Ce mănânci cel mai des</T>
          <T>Ultimele 30 de zile</T>
        </>
      }>
      <Segmented value={by} onChange={setBy} options={[{ value: 'times', label: 'De câte ori' }, { value: 'kcal', label: 'Calorii' }]} />
      {rows?.length === 0 && <T color={C.ink} style={{ paddingVertical: 12, lineHeight: 24 }}>Aici apar alimentele pe care le adaugi în jurnal.</T>}
      {rows?.map((r) => (
        <View key={r.food_key} style={{ gap: 8, paddingVertical: 8 }}>
          <View style={{ flexDirection: 'row', alignItems: 'baseline', gap: 8 }}>
            <T size={16} w={500} style={{ flex: 1 }} numberOfLines={1}>{r.name}</T>
            <T size={14} color={C.ink}>{by === 'times' ? `${int(r.kcal)} kcal` : times(r.times)}</T>
            <T size={16} w={600} style={{ minWidth: 84, textAlign: 'right' }}>{by === 'times' ? times(r.times) : `${int(r.kcal)} kcal`}</T>
          </View>
          <View style={{ height: 8, borderRadius: 4, backgroundColor: C.pale }}>
            <View style={{ height: 8, borderRadius: 4, backgroundColor: C.blue, width: `${(r[by] / max) * 100}%` }} />
          </View>
        </View>
      ))}
      <View style={{ marginTop: 'auto' }}>
        <Row label="Greutate" detail={last ? `Ultima: ${dec(last.kg)} kg` : 'Notează prima măsurare'} onPress={() => router.push('/greutate')} />
      </View>
    </Screen>
  );
}
