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
  const k = size / 300;
  const box = 164 * k;
  const marks = size >= 180 ? ticks(slices, limit) : [];
  return (
    <View style={{ width: size, height: size }} accessible={!onSelect} accessibilityRole="image" accessibilityLabel={alt}>
      <Svg width={size} height={size} viewBox="0 0 300 300">
        <Circle cx={150} cy={150} r={144} fill={C.white} stroke={C.navy} strokeWidth={0.55 / k + 1} />
        {marks.map((d, i) => <Path key={i} d={d} stroke={C.navy} strokeWidth={i % 5 ? 1.5 : 3} strokeLinecap="round" />)}
        <Circle cx={150} cy={150} r={118} fill={C.well} />
        {arcs.map((a) => (
          <Path
            key={a.id} d={a.path} fill={a.color} fillOpacity={selected && selected !== a.id ? 0.22 : 1}
            stroke={C.white} strokeWidth={3} strokeLinejoin="round" onPress={onSelect && (() => onSelect(a.id))}
          />
        ))}
        <Circle cx={150} cy={150} r={118} fill="none" stroke={C.navy} strokeWidth={0.55 / k + 1} />
        {big && !label.inFree && <Circle cx={150} cy={150} r={62} fill={C.white} stroke={C.navy} strokeWidth={0.55 / k + 1} />}
      </Svg>
      {big && (
        <View style={{ position: 'absolute', pointerEvents: 'none', width: box, left: label.x * k - box / 2, top: label.y * k - 50, height: 100, alignItems: 'center', justifyContent: 'center' }}>
          <T size={size > 240 ? 38 : 28} w={600} maxFontSizeMultiplier={1} numberOfLines={1} adjustsFontSizeToFit style={{ lineHeight: size > 240 ? 42 : 31 }}>{big}</T>
          <T size={size > 240 ? 14 : 13} maxFontSizeMultiplier={1} numberOfLines={1}>{small}</T>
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
