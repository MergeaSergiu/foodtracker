import { router } from 'expo-router';
import { useState } from 'react';
import { Linking, StyleSheet, Switch, TextInput, View } from 'react-native';

import { changed, setMeta, useLive } from '@/db/db';
import { askPermission, reminderSettings } from '@/hooks/use-reminders';
import { count, parseTime } from '@/lib/format';
import type { ReminderId, ReminderSettings } from '@/lib/reminders';
import { Button, H2, Header, Note, Screen, T } from '@/ui/kit';
import { C, FONT } from '@/ui/theme';
import { showToast } from '@/ui/toast';

let saving = Promise.resolve();
/** Pe rând și din valorile salvate, ca ora și comutatorul schimbate repede să nu se anuleze unul pe altul. */
function save(id: ReminderId, part: Partial<ReminderSettings[ReminderId]>) {
  saving = saving
    .then(async () => {
      const now = await reminderSettings();
      await setMeta('reminders', { ...now, [id]: { ...now[id], ...part } });
      changed();
    })
    .catch(() => showToast('Nu am putut salva notificarea. Încearcă din nou.'));
  return saving;
}

export default function RemindersScreen() {
  const settings = useLive('reminders', reminderSettings);
  if (!settings) return <Screen top={<Header title="Notificări" />} />;

  const toggle = async (id: ReminderId, on: boolean) => {
    if (on && !(await askPermission())) {
      return showToast('Notificările sunt blocate pentru aplicație.', { label: 'Setări', onPress: () => void Linking.openSettings() });
    }
    await save(id, { on });
  };
  const row = (id: ReminderId, name: string, detail?: string) => (
    <ReminderRow key={`${id}:${settings[id].time}`} name={name} detail={detail} {...settings[id]} onToggle={(on) => toggle(id, on)} onTime={(time) => save(id, { time })} />
  );
  const on = Object.values(settings).filter((r) => r.on).length;
  return (
    <Screen
      gap={8}
      top={<><Header title="Notificări" /><T style={{ lineHeight: 20 }}>Toate sunt oprite la început. Pornești doar ce te ajută și alegi ora.</T></>}
      footer={<Button label="Vezi cum arată" onPress={() => router.push('/exemple')} />}>
      <H2>Când uiți o masă</H2>
      {row('mic_dejun', 'Mic dejun')}
      {row('pranz', 'Prânz')}
      {row('cina', 'Cină')}
      <T size={12} color={C.ink}>Nu primești nimic dacă masa e deja în jurnal.</T>
      <H2 style={{ marginTop: 16 }}>Despre zi</H2>
      {row('rezumat', 'Rezumatul de seară', 'Te invită să vezi totalul')}
      {row('ieri', 'Ieri a rămas incomplet', 'A doua zi, dacă lipsește o masă')}
      <View style={{ marginTop: 8 }}>
        <Note>{on === 0 ? 'Când pornești prima notificare, telefonul îți cere permisiunea.' : `${count(on, 'notificare pornită', 'notificări pornite')}. Merg și fără internet, dar ora poate varia cu câteva minute.`}</Note>
      </View>
    </Screen>
  );
}

function ReminderRow({ name, detail, on, time, onToggle, onTime }: { name: string; detail?: string; on: boolean; time: string; onToggle: (on: boolean) => void; onTime: (time: string) => void }) {
  const [text, setText] = useState(time);
  const commit = () => {
    const parsed = parseTime(text);
    if (!parsed) {
      setText(time);
      showToast('Scrie ora ca 13:30');
    } else if (parsed !== time) onTime(parsed);
  };
  return (
    <View style={s.row}>
      <View style={{ flex: 1 }}>
        <T size={14} w={500}>{name}</T>
        {detail && <T size={12} color={C.ink}>{detail}</T>}
      </View>
      <TextInput
        accessibilityLabel={`Ora pentru ${name}`} value={text} onChangeText={setText} onBlur={commit} keyboardType="numbers-and-punctuation"
        maxLength={5} selectTextOnFocus maxFontSizeMultiplier={1.2} style={[s.time, { color: on ? C.navy : C.ink }]}
      />
      <Switch accessibilityLabel={name} value={on} onValueChange={onToggle} trackColor={{ true: C.blue, false: C.off }} thumbColor={C.white} />
    </View>
  );
}

const s = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 52 },
  time: { width: 62, height: 36, borderRadius: 10, backgroundColor: C.pale, textAlign: 'center', fontFamily: FONT[500], fontSize: 14, padding: 0 },
});
