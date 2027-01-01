import Svg, { Path } from 'react-native-svg';

import { type IconName, PATHS } from './icon-paths';

export function Icon({ name, color, size = 16, filled }: { name: IconName; color: string; size?: number; filled?: boolean }) {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24" fill={filled ? color : 'none'} stroke={color} strokeWidth={2} strokeLinecap="round" strokeLinejoin="round">
      <Path d={PATHS[name]} />
    </Svg>
  );
}
