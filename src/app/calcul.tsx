import { router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { Pressable, View } from 'react-native';

import { getMeta, setMeta, useLive } from '@/db/db';
import { int, parseNumber } from '@/lib/format';
import { ACTIVITY, suggestLimit } from '@/lib/nutrition';
import { Button, Field, H2, Header, Note, Screen, Segmented, T } from '@/ui/kit';
import { C } from '@/ui/theme';

type Form = { sex: 'f' | 'm'; kg: string; cm: string; age: string; activity: number };
const EMPTY: Form = { sex: 'm', kg: '', cm: '', age: '', activity: 1.375 };
const within = (text: string, min: number, max: number) => {
  const n = parseNumber(text);
  return n !== null && n >= min && n <= max ? n : null;
};

export default function ProfileScreen() {
  const saved = useLive('profile', async () => (await getMeta<Form>('profile')) ?? EMPTY);
  return saved ? <ProfileForm initial={saved} /> : null;
}

function ProfileForm({ initial }: { initial: Form }) {
  const { inapoi } = useLocalSearchParams<{ inapoi?: string }>();
  const [form, setForm] = useState(initial);
  const set = (part: Partial<Form>) => setForm((f) => ({ ...f, ...part }));
  const kg = within(form.kg, 30, 300);
  const cm = within(form.cm, 120, 230);
  const age = within(form.age, 18, 100);
  const result = kg && cm && age ? suggestLimit({ sex: form.sex, kg, cm, age, activity: form.activity }) : null;

  const use = async () => {
    await setMeta('profile', form);
    router.dismissTo({ pathname: inapoi === 'inceput' ? '/inceput' : '/limita', params: { propus: String(result) } });
  };
  return (
    <Screen
      top={<><Header title="Calculează din profil" /><T style={{ lineHeight: 24 }}>Datele rămân pe telefon. Rezultatul e o estimare pentru menținerea greutății și îl poți schimba.</T></>}
      footer={<Button label={result ? `Folosește ${int(result)} kcal` : 'Completează datele'} disabled={!result} onPress={use} />}>
      <Segmented value={form.sex} onChange={(sex) => set({ sex })} options={[{ value: 'm', label: 'Bărbat' }, { value: 'f', label: 'Femeie' }]} />
      <View style={{ flexDirection: 'row', gap: 8 }}>
        <Field style={{ flex: 1 }} label="Greutate" unit="kg" keyboardType="decimal-pad" value={form.kg} onChangeText={(v) => set({ kg: v })} error={!!form.kg && kg === null} />
        <Field style={{ flex: 1 }} label="Înălțime" unit="cm" keyboardType="number-pad" value={form.cm} onChangeText={(v) => set({ cm: v })} error={!!form.cm && cm === null} />
        <Field style={{ flex: 1 }} label="Vârstă" unit="ani" keyboardType="number-pad" value={form.age} onChangeText={(v) => set({ age: v })} error={!!form.age && age === null} />
      </View>
      <H2 style={{ marginTop: 8 }}>Cât te miști</H2>
      {ACTIVITY.map((a) => {
        const on = a.factor === form.activity;
        return (
          <Pressable
            key={a.factor} accessibilityRole="radio" accessibilityState={{ checked: on }} onPress={() => set({ activity: a.factor })}
            style={{ borderRadius: 12, borderWidth: 1.5, borderColor: on ? C.navy : C.line, paddingHorizontal: 16, paddingVertical: 8, backgroundColor: on ? C.sky : C.white }}>
            <T size={16} w={on ? 600 : 500}>{a.name}</T>
            <T size={14} color={C.ink}>{a.hint}</T>
          </Pressable>
        );
      })}
      <Note>Formula Mifflin-St Jeor este pentru adulți și nu ține cont de sarcină, alăptare sau boli. În aceste cazuri, întreabă medicul.</Note>
    </Screen>
  );
}
