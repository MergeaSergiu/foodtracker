import { useState } from 'react';
import { type LayoutChangeEvent, View } from 'react-native';
import Svg, { Circle, Line, Path } from 'react-native-svg';

import { useLive } from '@/db/db';
import { listWeights, setWeight, type Weight } from '@/db/diary';
import { useToday } from '@/hooks/use-today';
import { type Day, MONTHS, parseDay } from '@/lib/dates';
import { dec, parseNumber } from '@/lib/format';
import { Button, Field, H2, Header, IconButton, Note, Screen, T } from '@/ui/kit';
import { C } from '@/ui/theme';
import { showToast } from '@/ui/toast';

const label = (day: Day) => `${parseDay(day).getDate()} ${MONTHS[parseDay(day).getMonth()].slice(0, 3)}`;

export default function WeightScreen() {
  const today = useToday();
  const weights = useLive('weights', listWeights);
  const [text, setText] = useState('');
  const kg = parseNumber(text);
  const valid = kg !== null && kg >= 20 && kg <= 500;
  const save = async () => {
    if (!valid) return;
    await setWeight(today, Math.round(kg * 10) / 10);
    setText('');
  };
  const remove = async (w: Weight) => {
    await setWeight(w.day, null);
    showToast('Măsurarea a fost ștearsă', { label: 'Anulează', onPress: () => void setWeight(w.day, w.kg) });
  };
  const recent = (weights ?? []).slice(-90);
  return (
    <Screen
      top={
        <>
          <Header title="Greutate" />
          <View style={{ flexDirection: 'row', gap: 8, alignItems: 'center' }}>
            <Field style={{ flex: 1, backgroundColor: C.white, borderColor: C.white }} label="Azi" unit="kg" keyboardType="decimal-pad" value={text} onChangeText={setText} onSubmitEditing={save} />
            <Button label="Salvează" disabled={!valid} onPress={save} />
          </View>
        </>
      }>
      {weights?.length === 0 && <Note>Notează prima măsurare. Graficul apare de la a doua.</Note>}
      {recent.length > 1 && <Chart data={recent} />}
      {recent.length > 0 && <H2>Măsurări</H2>}
      {recent.toReversed().map((w) => (
        <View key={w.day} style={{ flexDirection: 'row', alignItems: 'center', minHeight: 48 }}>
          <T style={{ flex: 1 }}>{label(w.day)} {parseDay(w.day).getFullYear()}</T>
          <T size={16} w={500}>{dec(w.kg)} kg</T>
          <IconButton name="trash" label={`Șterge măsurarea din ${label(w.day)}`} color={C.ink} onPress={() => remove(w)} />
        </View>
      ))}
    </Screen>
  );
}

const HEIGHT = 160;

function Chart({ data }: { data: Weight[] }) {
  const [width, setWidth] = useState(0);
  const times = data.map((w) => parseDay(w.day).getTime());
  const values = data.map((w) => w.kg);
  const [first, last] = [data[0], data[data.length - 1]];
  // Cel puțin 2 kg pe înălțime, ca o variație de 200 g să nu pară dramatică.
  const middle = (Math.min(...values) + Math.max(...values)) / 2;
  const half = Math.max(1, (Math.max(...values) - Math.min(...values)) / 2);
  const x = (i: number) => 8 + ((times[i] - times[0]) / (times[times.length - 1] - times[0])) * (width - 16);
  const y = (kg: number) => HEIGHT / 2 - ((kg - middle) / half) * (HEIGHT / 2 - 14);
  const change = last.kg - first.kg;
  return (
    <View accessible accessibilityRole="image" accessibilityLabel={`Greutatea de la ${dec(first.kg)} la ${dec(last.kg)} kg`} onLayout={(e: LayoutChangeEvent) => setWidth(e.nativeEvent.layout.width)}>
      <T size={16} w={500}>{Math.abs(change) < 0.05 ? 'La fel ca la început' : `${change > 0 ? '+' : '−'}${dec(Math.abs(change))} kg din ${label(first.day)}`}</T>
      {width > 0 && (
        <Svg width={width} height={HEIGHT}>
          {[middle + half, middle - half].map((kg) => <Line key={kg} x1={0} x2={width} y1={y(kg)} y2={y(kg)} stroke={C.pale} strokeWidth={1} />)}
          <Path d={data.map((w, i) => `${i ? 'L' : 'M'}${x(i).toFixed(1)} ${y(w.kg).toFixed(1)}`).join('')} stroke={C.blue} strokeWidth={2} strokeLinejoin="round" strokeLinecap="round" fill="none" />
          <Circle cx={x(data.length - 1)} cy={y(last.kg)} r={5} fill={C.blue} stroke={C.white} strokeWidth={2} />
        </Svg>
      )}
      <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
        <T size={14} color={C.ink}>{label(first.day)}, {dec(first.kg)} kg</T>
        <T size={14} color={C.ink}>{label(last.day)}, {dec(last.kg)} kg</T>
      </View>
    </View>
  );
}
