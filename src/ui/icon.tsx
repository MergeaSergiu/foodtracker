import Svg, { Path } from 'react-native-svg';

const PATHS = {
  back: 'M15 5l-7 7 7 7',
  next: 'M9 5l7 7-7 7',
  plus: 'M12 5v14M5 12h14',
  minus: 'M5 12h14',
  close: 'M6 6l12 12M18 6L6 18',
  search: 'M11 5a6 6 0 1 0 0 12a6 6 0 1 0 0-12M16 16l4 4',
  scan: 'M4 8V5a1 1 0 0 1 1-1h3M16 4h3a1 1 0 0 1 1 1v3M20 16v3a1 1 0 0 1-1 1h-3M8 20H5a1 1 0 0 1-1-1v-3M8 9v6M12 9v6M16 9v6',
  camera: 'M4 8h3l2-3h6l2 3h3v11H4zM12 9.5a3.5 3.5 0 1 0 0 7a3.5 3.5 0 1 0 0-7',
  check: 'M6 12.5l4 4 8-9',
  star: 'M12 4l2.5 5.2 5.7.8-4.1 4 1 5.7L12 17l-5.1 2.7 1-5.7-4.1-4 5.7-.8z',
  trash: 'M5 7h14M10 7V4h4v3M7 7l1 13h8l1-13',
  down: 'M6 9l6 6 6-6',
  // Mesele: cană, castron cu abur, furculiță și cuțit, măr.
  mic_dejun: 'M5 5h12v8a4 4 0 0 1-4 4H9a4 4 0 0 1-4-4zM17 7h1.5a2.5 2.5 0 0 1 0 5H17M5 20.5h12',
  pranz: 'M4 11h16a8 8 0 0 1-5 7.4V20H9v-1.6A8 8 0 0 1 4 11M9 4v3M12.5 3v4M16 4v3',
  cina: 'M7 4v16M4.5 4v4a2.5 2.5 0 0 0 5 0V4M17 20V4c-2 1-3 4-3 8h3',
  gustare: 'M12 8c-2-1.6-7-1.4-7 4.2C5 16 7.5 20 9.8 20c1 0 1.4-.5 2.2-.5s1.2.5 2.2.5C16.5 20 19 16 19 12.2 19 6.6 14 6.4 12 8zM12 8c0-2 1-3.5 3-4',
};
export type IconName = keyof typeof PATHS;

export function Icon({ name, color, size = 16, filled }: { name: IconName; color: string; size?: number; filled?: boolean }) {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24" fill={filled ? color : 'none'} stroke={color} strokeWidth={2} strokeLinecap="round" strokeLinejoin="round">
      <Path d={PATHS[name]} />
    </Svg>
  );
}
