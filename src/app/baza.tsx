import { router } from 'expo-router';
import { useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import { useLive } from '@/db/db';
import { listProducts, type Product, setProductDeleted, setProductStatus } from '@/db/foods';
import { MONTHS } from '@/lib/dates';
import { dec, plain } from '@/lib/format';
import { energyFits, kcalFromMacros } from '@/lib/nutrition';
import { supabase } from '@/lib/supabase';
import { Button, Chip, Header, LinkButton, Screen, Search, T } from '@/ui/kit';
import { LabelPhoto } from '@/ui/label-photo';
import { C } from '@/ui/theme';
import { showToast } from '@/ui/toast';

type Filter = 'toate' | Product['status'];

async function lastImport(): Promise<string | null> {
  const { data } = await supabase.from('import_runs').select('finished_at').eq('status', 'ok').order('id', { ascending: false }).limit(1).maybeSingle();
  if (!data) return null;
  const date = new Date(data.finished_at);
  return `${date.getDate()} ${MONTHS[date.getMonth()]}`;
}

export default function ProductsScreen() {
  const products = useLive('products', listProducts);
  const imported = useLive('last-import', lastImport);
  const [query, setQuery] = useState('');
  const [filter, setFilter] = useState<Filter>('toate');
  const [asking, setAsking] = useState<string | null>(null);

  const all = products ?? [];
  const text = plain(query.trim());
  const shown = all.filter((p) => (filter === 'toate' || p.status === filter) && plain(`${p.name} ${p.brand ?? ''} ${p.barcode ?? ''}`).includes(text));
  const count = (f: Filter) => all.filter((p) => f === 'toate' || p.status === f).length;

  const remove = async (p: Product) => {
    setAsking(null);
    await setProductDeleted(p.id, true);
    showToast(`${p.name} a fost șters`, {
      label: 'Anulează',
      onPress: async () => {
        if (!(await setProductDeleted(p.id, false))) showToast('Alt produs folosește acum același cod de bare.');
      },
    });
  };

  return (
    <Screen
      top={
        <>
          <Header title="Baza mea" right={<Button small icon="plus" label="Adaugă" onPress={() => router.push('/produs')} />} />
          <Search value={query} onChange={setQuery} placeholder="Caută nume, marcă sau cod" />
        </>
      }>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
        {([['toate', 'Toate'], ['de_verificat', 'De verificat'], ['verificat', 'Verificate']] as const).map(([id, label]) => (
          <Chip key={id} label={`${label} ${count(id)}`} on={filter === id} onPress={() => setFilter(id)} />
        ))}
      </View>
      {products && !all.length && <T style={{ lineHeight: 24, paddingVertical: 8 }}>Încă nu ai produse proprii. Apar aici când completezi un produs lipsă sau îl corectezi pe unul din catalog.</T>}
      {all.length > 0 && !shown.length && <T style={{ paddingVertical: 8 }}>Niciun produs nu se potrivește.</T>}
      {shown.map((p) => {
        const ok = p.status === 'verificat';
        return (
          <View key={p.id} style={s.card}>
            <Pressable accessibilityRole="button" accessibilityHint="Editează" onPress={() => router.push({ pathname: '/produs', params: { id: p.id } })} style={{ flexDirection: 'row', gap: 8 }}>
              <View style={{ flex: 1, gap: 2 }}>
                <T size={16} w={500}>{p.name}</T>
                <T size={14} color={C.ink}>{[p.brand, p.barcode ?? 'fără cod de bare'].filter(Boolean).join(', ')}</T>
                <T size={14}>{dec(p.kcal)} kcal la 100 {p.unit}</T>
              </View>
              <View style={[s.badge, { backgroundColor: ok ? C.green : C.amber }]}><T size={14} w={500}>{ok ? 'Verificat' : 'De verificat'}</T></View>
            </Pressable>
            {!ok && !energyFits(p.kcal, p) && <T size={14} w={500} color={C.redInk}>Energia nu se potrivește, din macronutrienți rezultă {kcalFromMacros(p)} kcal</T>}
            {p.photo_path && <LabelPhoto path={p.photo_path} />}
            {asking === p.id ? (
              <>
                <T size={14}>Dispare din căutare și din scanare. Jurnalul rămâne neschimbat.</T>
                <View style={s.actions}>
                  <Button small kind="danger" style={{ flex: 1 }} label="Da, șterge" onPress={() => remove(p)} />
                  <Button small kind="outline" style={{ flex: 1 }} label="Renunță" onPress={() => setAsking(null)} />
                </View>
              </>
            ) : (
              <View style={s.actions}>
                {ok
                  ? <LinkButton style={{ flex: 1 }} label="Retrage verificarea" onPress={() => setProductStatus(p.id, 'de_verificat')} />
                  : <Button small style={{ flex: 1 }} label="Marchează verificat" onPress={() => setProductStatus(p.id, 'verificat')} />}
                <Button small kind="dangerOutline" label="Șterge" onPress={() => setAsking(p.id)} />
              </View>
            )}
          </View>
        );
      })}
      {imported && <T size={14} color={C.ink} style={{ marginTop: 'auto' }}>Open Food Facts, actualizat pe {imported}</T>}
    </Screen>
  );
}

const s = StyleSheet.create({
  card: { borderRadius: 16, backgroundColor: C.pale, paddingHorizontal: 16, paddingVertical: 16, gap: 8 },
  badge: { alignSelf: 'flex-start', borderRadius: 6, paddingHorizontal: 12, paddingVertical: 4 },
  actions: { flexDirection: 'row', gap: 8, alignItems: 'center' },
});
