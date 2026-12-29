import { StatusBar } from 'expo-status-bar';
import { View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { useLive } from '@/db/db';
import { reminderSettings } from '@/hooks/use-reminders';
import { Header, T } from '@/ui/kit';
import { LOGO, Plate } from '@/ui/plate';
import { C } from '@/ui/theme';

export default function ExamplesScreen() {
  const insets = useSafeAreaInsets();
  const r = useLive('reminders', reminderSettings);
  if (!r) return null;
  const items = [
    [`Prânz, ${r.pranz.time}`, 'Nu ai adăugat prânzul', 'Treci acum în jurnal ce ai mâncat?'],
    [`Seara, ${r.rezumat.time}`, 'Rezumatul zilei e gata', 'Vezi câte calorii ai adunat azi.'],
    [`A doua zi, ${r.ieri.time}`, 'Ieri nu ai adăugat cina', 'Completezi acum?'],
  ];
  return (
    <View style={{ flex: 1, backgroundColor: C.night, paddingTop: insets.top + 12, paddingBottom: insets.bottom + 24, paddingHorizontal: 20, gap: 24 }}>
      <StatusBar style="light" />
      <Header title="Ce primești pe telefon" color={C.white} />
      {items.map(([when, title, body]) => (
        <View key={title} style={{ gap: 8 }}>
          <T size={12} w={500} color={C.nightText}>{when}</T>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 16, borderRadius: 12, backgroundColor: C.white, padding: 16 }}>
            <Plate size={46} slices={LOGO} limit={2100} alt="Food Tracker" />
            <View style={{ flex: 1 }}>
              <T size={14} w={500}>{title}</T>
              <T size={12} color={C.ink}>{body}</T>
            </View>
          </View>
        </View>
      ))}
      <T color={C.nightText} style={{ marginTop: 'auto', lineHeight: 20 }}>După trei zile în care nu deschizi aplicația, mesajele despre zile incomplete se opresc</T>
    </View>
  );
}
