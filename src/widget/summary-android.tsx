// Biblioteca apelează componentele direct, fără React, deci React Compiler nu are voie să le modifice.
'use no memo';

import { FlexWidget, SvgWidget, TextWidget } from 'react-native-android-widget';

import type { DayWidget } from '@/lib/widget';
import { MACROS } from '@/lib/nutrition';
import { C, FONT, type Weight } from '@/ui/theme';

type Hex = `#${string}`;
const hex = (color: string) => color as Hex;

const SCAN = `<svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="#FFFFFF" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M4 8V5a1 1 0 0 1 1-1h3M16 4h3a1 1 0 0 1 1 1v3M20 16v3a1 1 0 0 1-1 1h-3M8 20H5a1 1 0 0 1-1-1v-3M8 9v6M12 9v6M16 9v6"/></svg>`;

// Widgetul are o înălțime fixă, deci textul nu crește odată cu setarea telefonului.
const T = ({ text, size, w = 400, color = C.navy, bottom = 0 }: { text: string; size: number; w?: Weight; color?: string; bottom?: number }) => (
  <TextWidget text={text} maxLines={1} truncate="END" allowFontScaling={false} style={{ fontSize: size, fontFamily: FONT[w], color: hex(color), marginBottom: bottom }} />
);

function Bar({ value, width, height, color }: { value: number; width: number; height: number; color: string }) {
  // Sub o grosime de bară, capetele rotunjite s-ar deforma.
  const fill = value > 0 ? Math.max(height, Math.round(width * value)) : 0;
  return (
    <FlexWidget style={{ width, height, borderRadius: height / 2, backgroundColor: hex(C.pale), flexDirection: 'row' }}>
      {fill > 0 && <FlexWidget style={{ width: fill, height, borderRadius: height / 2, backgroundColor: hex(color) }} />}
    </FlexWidget>
  );
}

const PAD = 16;
const card = {
  width: 'match_parent', height: 'match_parent', padding: PAD, borderRadius: 28, backgroundColor: hex(C.white),
  flexDirection: 'column', justifyContent: 'space-between',
} as const;

type Props = { data: DayWidget; width: number; height: number };

export function SummaryWidget({ data, width, height }: Props) {
  const inner = Math.max(80, Math.floor(width) - 2 * PAD);
  const ink = data.over ? C.redInk : C.ink;
  const bar = data.over ? C.red : C.rim;

  if (!data.signedIn) {
    return (
      <FlexWidget clickAction="OPEN_APP" accessibilityLabel="Food Tracker. Intră în cont" style={card}>
        <T text="Food Tracker" size={18} w={600} />
        <T text="Intră în cont" size={14} w={500} color={C.blue} />
      </FlexWidget>
    );
  }

  const spoken = `${data.kcal} din ${data.limit} kcal azi, ${data.left} ${data.leftLabel}`;

  if (width < 250) {
    return (
      <FlexWidget clickAction="OPEN_APP" accessibilityLabel={spoken} style={card}>
        {height >= 150 && <T text="Calorii azi" size={13} w={500} />}
        <FlexWidget style={{ flexDirection: 'column' }}>
          <T text={data.left} size={height >= 150 ? 34 : 26} w={600} color={data.over ? C.redInk : C.navy} />
          <T text={data.leftLabel} size={14} color={ink} />
        </FlexWidget>
        <Bar value={data.progress} width={inner} height={10} color={bar} />
        {height >= 130 && <T text={`${data.kcal} / ${data.limit} kcal`} size={12} color={C.ink} />}
      </FlexWidget>
    );
  }

  const gap = 14;
  const column = Math.floor((inner - 2 * gap) / 3);
  return (
    <FlexWidget clickAction="OPEN_APP" accessibilityLabel={spoken} style={card}>
      <FlexWidget style={{ width: 'match_parent', flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
        <FlexWidget style={{ flexDirection: 'column' }}>
          <FlexWidget style={{ flexDirection: 'row', alignItems: 'flex-end' }}>
            <T text={data.kcal} size={28} w={600} />
            <T text={` / ${data.limit} kcal azi`} size={14} color={C.ink} bottom={4} />
          </FlexWidget>
          <FlexWidget style={{ flexDirection: 'row' }}>
            <T text={data.left} size={14} w={600} color={ink} />
            <T text={` ${data.leftLabel}`} size={14} color={ink} />
          </FlexWidget>
        </FlexWidget>
        <FlexWidget
          clickAction="OPEN_URI" clickActionData={{ uri: 'foodtracker://scaneaza' }} accessibilityLabel="Scanează un produs"
          style={{ width: 48, height: 48, borderRadius: 24, backgroundColor: hex(C.navy), alignItems: 'center', justifyContent: 'center' }}>
          <SvgWidget svg={SCAN} style={{ width: 24, height: 24 }} />
        </FlexWidget>
      </FlexWidget>
      <Bar value={data.progress} width={inner} height={10} color={bar} />
      {height >= 140 && (
        <FlexWidget style={{ width: 'match_parent', flexDirection: 'row', flexGap: gap }}>
          {data.macros.map((m) => (
            <FlexWidget key={m.id} style={{ width: column, flexDirection: 'column', flexGap: 3 }}>
              <T text={m.name} size={12} w={500} />
              <FlexWidget style={{ flexDirection: 'row', alignItems: 'flex-end' }}>
                <T text={`${m.grams} g`} size={14} w={600} />
                <T text={` / ${m.goal}`} size={12} color={C.ink} bottom={1} />
              </FlexWidget>
              <Bar value={m.progress} width={column} height={6} color={MACROS.find((x) => x.id === m.id)!.color} />
            </FlexWidget>
          ))}
        </FlexWidget>
      )}
    </FlexWidget>
  );
}
