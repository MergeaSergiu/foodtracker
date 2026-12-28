export const C = {
  navy: '#14233F', ink: '#41506B', blue: '#1F4FC4', sky: '#D3E2F4', pale: '#E6EEF8', track: '#B4C8E2', well: '#EDF3FA',
  white: '#FFFFFF', night: '#22345A', nightText: '#DCE6F5', yellow: '#F6BE3B', amber: '#FFE3A1',
  green: '#BCE5C3', orange: '#FFB55E', red: '#C2331A', redInk: '#A32914', off: '#76859E', empty: '#F1F5FA', line: '#E1E7F0', tint: '#BCD1EC',
};

export type Weight = 400 | 500 | 600;
/** Pe Android, fiecare grosime e un font separat. */
export const FONT: Record<Weight, string> = {
  400: 'BricolageGrotesque_400Regular',
  500: 'BricolageGrotesque_500Medium',
  600: 'BricolageGrotesque_600SemiBold',
};
