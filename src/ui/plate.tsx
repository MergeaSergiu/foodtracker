import { View } from 'react-native';
import Svg, { Circle, Path } from 'react-native-svg';

import { plate, type Slice, ticks } from '@/lib/plate';

import { T } from './kit';
import { C } from './theme';

type Props = {
  size: number; slices: Slice[]; limit: number; alt: string;
  big?: string; small?: string; selected?: string | null; onSelect?: (id: string) => void;
};

export function Plate({ size, slices, limit, alt, big, small, selected, onSelect }: Props) {
  const { arcs, label } = plate(slices, limit);
  // Marginea: verde în limită, roșie peste, albă cât ziua e goală și la siglă (fără număr).
  // Jumătatea de kcal acoperă rotunjirile din modul macronutrienți.
  const eaten = slices.reduce((sum, x) => sum + x.value, 0);
  const over = eaten > limit + 0.5;
  const rim = over ? C.red : big && eaten > 0 ? C.rim : C.white;
  const line = over ? C.redInk : C.navy;
  const k = size / 300;
  const box = 164 * k;
  const marks = size >= 160 ? ticks(slices, limit) : [];
  return (
    <View style={{ width: size, height: size }} accessible={!onSelect} accessibilityRole="image" accessibilityLabel={alt}>
      <Svg width={size} height={size} viewBox="0 0 300 300">
        <Circle cx={150} cy={150} r={144} fill={rim} stroke={line} strokeWidth={0.55 / k + 1} />
        {marks.map((d, i) => <Path key={i} d={d} stroke={over ? C.white : C.navy} strokeWidth={i % 5 ? 1.5 : 3} strokeLinecap="round" />)}
        <Circle cx={150} cy={150} r={118} fill={C.well} />
        {arcs.map((a) => (
          <Path
            key={a.id} d={a.path} fill={a.color} fillOpacity={selected && selected !== a.id ? 0.22 : 1}
            stroke={C.white} strokeWidth={3} strokeLinejoin="round" onPress={onSelect && (() => onSelect(a.id))}
          />
        ))}
        <Circle cx={150} cy={150} r={118} fill="none" stroke={line} strokeWidth={0.55 / k + 1} />
        {big && !label.inFree && <Circle cx={150} cy={150} r={62} fill={C.white} stroke={line} strokeWidth={0.55 / k + 1} />}
      </Svg>
      {big && (
        <View style={{ position: 'absolute', pointerEvents: 'none', width: box, left: label.x * k - box / 2, top: label.y * k - 50, height: 100, alignItems: 'center', justifyContent: 'center' }}>
          <T size={size > 200 ? 32 : 24} w={600} maxFontSizeMultiplier={1} numberOfLines={1} adjustsFontSizeToFit style={{ lineHeight: size > 200 ? 36 : 27 }}>{big}</T>
          <T size={12} maxFontSizeMultiplier={1} numberOfLines={1}>{small}</T>
        </View>
      )}
    </View>
  );
}

export const LOGO: Slice[] = [
  { id: 'a', value: 560, color: '#F6BE3B' },
  { id: 'b', value: 620, color: '#E4593A' },
  { id: 'c', value: 280, color: '#1F4FC4' },
];
