import { StyleSheet, View } from 'react-native';

import { int } from '@/lib/format';
import { MACROS, macroGoals } from '@/lib/nutrition';

import { H2, IconButton, T } from './kit';
import { C } from './theme';

const clamp = (n: number) => Math.max(1000, Math.min(6000, n));

export function LimitStepper({ kcal, onChange }: { kcal: number; onChange: (kcal: number) => void }) {
  return (
    <View style={s.row}>
      <IconButton name="minus" label="Scade 50 kcal" size={56} bg={C.white} onPress={() => onChange(clamp(kcal - 50))} />
      <View style={{ alignItems: 'center' }} accessibilityLiveRegion="polite">
        <T size={64} w={600} maxFontSizeMultiplier={1} style={{ lineHeight: 72 }}>{int(kcal)}</T>
        <T>kcal pe zi</T>
      </View>
      <IconButton name="plus" label="Adaugă 50 kcal" size={56} bg={C.white} onPress={() => onChange(clamp(kcal + 50))} />
    </View>
  );
}

export function MacroGoals({ kcal }: { kcal: number }) {
  const goals = macroGoals(kcal);
  return (
    <>
      <H2>Macronutrienți, calculați din limită</H2>
      <View>
        {MACROS.map((m) => (
          <View key={m.id} style={s.macro}>
            <View style={[s.dot, { backgroundColor: m.color }]} />
            <T style={{ flex: 1 }}>{m.name}</T>
            <T w={600}>{goals[m.id]} g</T>
          </View>
        ))}
      </View>
    </>
  );
}

const s = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingVertical: 8 },
  macro: { flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 48, borderBottomWidth: 1, borderColor: C.line },
  dot: { width: 12, height: 12, borderRadius: 6 },
});
