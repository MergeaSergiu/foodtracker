export const C = {
  navy: '#14233F', ink: '#41506B', blue: '#1F4FC4', sky: '#D3E2F4', pale: '#E6EEF8', track: '#B4C8E2', well: '#EDF3FA',
  white: '#FFFFFF', night: '#22345A', nightText: '#DCE6F5', yellow: '#F6BE3B', amber: '#FFE3A1',
  green: '#BCE5C3', rim: '#7CCB8B', orange: '#FFB55E', red: '#C2331A', redInk: '#A32914', off: '#76859E', empty: '#F1F5FA', line: '#E1E7F0', tint: '#BCD1EC',
};

export type Weight = 400 | 500 | 600;
/** Pe Android, fiecare grosime e un font separat. */
export const FONT: Record<Weight, string> = {
  400: 'Rubik_400Regular',
  500: 'Rubik_500Medium',
  600: 'Rubik_600SemiBold',
};

/** Foaia albă cu colțuri rotunjite de pe toate ecranele. */
export const SHEET = { backgroundColor: C.white, borderTopLeftRadius: 20, borderTopRightRadius: 20, paddingHorizontal: 20 };

/** Culorile unei zile după calorii: în limită, puțin peste, mult peste. */
export const DAY_PAINT = { ok: [C.green, C.navy], warn: [C.orange, C.navy], bad: [C.red, C.white] };
