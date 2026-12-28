import { randomUUID } from 'expo-crypto';
import { Directory, File, Paths } from 'expo-file-system';
import * as ImagePicker from 'expo-image-picker';
import { router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { Image, Platform, Pressable, StyleSheet, View } from 'react-native';

import { useLive } from '@/db/db';
import { getFood, getProduct, type Product, productByBarcode, saveProduct } from '@/db/foods';
import { dec, int, parseNumber } from '@/lib/format';
import { energyFits, isMeal, kcalFromMacros, type Unit } from '@/lib/nutrition';
import { isValidBarcode, normalizeBarcode } from '@/lib/off';
import { Button, Field, goBack, H2, Header, LinkButton, Note, Screen, Segmented, T } from '@/ui/kit';
import { Icon } from '@/ui/icon';
import { C } from '@/ui/theme';
import { showToast } from '@/ui/toast';

type Draft = { name: string; brand: string; barcode: string; unit: Unit; kcal: string; protein: string; carbs: string; fat: string; photo: string | null };
type Params = { id?: string; din?: string; cod?: string; nume?: string; zi?: string; masa?: string };

/** Produs nou, completarea unuia fără valori (`din`) sau editarea unuia propriu (`id`). */
export default function ProductScreen() {
  const p = useLocalSearchParams<Params>();
  const start = useLive(`product:${p.id ?? ''}:${p.din ?? ''}:${p.cod ?? ''}`, async () => {
    const own = p.id ? await getProduct(p.id) : null;
    const base = own ?? (p.din ? await getFood(p.din) : null);
    const text = (n: number | null | undefined) => (n === null || n === undefined ? '' : dec(n, 2));
    const draft: Draft = {
      name: base?.name ?? p.nume ?? '', brand: base?.brand ?? '', barcode: base?.barcode ?? p.cod ?? '', unit: base?.unit ?? 'g',
      kcal: text(base?.kcal), protein: text(base?.protein), carbs: text(base?.carbs), fat: text(base?.fat), photo: own?.photo_local ?? null,
    };
    return { own, draft, incomplete: !own && base !== null && base.kcal === null };
  });
  return start ? <ProductForm {...start} params={p} /> : <Screen top={<Header title="" />} />;
}

async function takePhoto(): Promise<string | null> {
  if (Platform.OS !== 'web') {
    const { granted } = await ImagePicker.requestCameraPermissionsAsync();
    if (!granted) {
      showToast('Fără acces la cameră nu pot face fotografia.');
      return null;
    }
  }
  const shot = await ImagePicker.launchCameraAsync({ mediaTypes: ['images'], quality: 0.4 });
  if (shot.canceled) return null;
  if (Platform.OS === 'web') return shot.assets[0].uri;
  // Fotografia iese din cache, ca să existe și dacă ajunge pe server abia peste câteva zile.
  const folder = new Directory(Paths.document, 'etichete');
  if (!folder.exists) folder.create();
  const target = new File(folder, `${randomUUID()}.jpg`);
  await new File(shot.assets[0].uri).copy(target);
  return target.uri;
}

function ProductForm({ own, draft: initial, incomplete, params }: { own: Product | null; draft: Draft; incomplete: boolean; params: Params }) {
  const [d, setDraft] = useState(initial);
  const [error, setError] = useState('');
  const set = (part: Partial<Draft>) => {
    setDraft((old) => ({ ...old, ...part }));
    setError('');
  };
  const kcal = parseNumber(d.kcal);
  const protein = parseNumber(d.protein);
  const carbs = parseNumber(d.carbs);
  const fat = parseNumber(d.fat);
  const values = kcal !== null && protein !== null && carbs !== null && fat !== null ? { kcal, protein, carbs, fat } : null;
  const fits = values && energyFits(values.kcal, values);

  const save = async () => {
    if (!d.name.trim()) return setError('Scrie numele produsului.');
    if (!values) return setError('Completează energia și cei trei macronutrienți. Pune 0 dacă eticheta arată 0.');
    if (values.kcal > 950) return setError('Energia nu poate trece de 950 kcal la 100 g. Verifică să nu fi copiat valoarea în kJ.');
    if (values.protein + values.carbs + values.fat > 105) return setError('Macronutrienții depășesc 100 g la 100 g de produs. Verifică cifrele.');
    if (d.barcode.trim() && !isValidBarcode(d.barcode)) return setError('Codul de bare nu este valid. Verifică cifrele sau lasă-l gol.');
    const barcode = d.barcode.trim() ? normalizeBarcode(d.barcode) : null;
    const twin = barcode ? await productByBarcode(barcode) : null;
    if (twin && twin.id !== own?.id) return setError(`Codul de bare este deja la „${twin.name}”, în baza ta.`);

    const id = own?.id ?? randomUUID();
    await saveProduct({
      id, barcode, name: d.name.trim().slice(0, 160), brand: d.brand.trim().slice(0, 80) || null, unit: d.unit, ...values,
      status: own?.status ?? 'de_verificat', photo_local: d.photo,
    });
    if (!isMeal(params.masa)) {
      showToast('Produsul e salvat în baza ta');
      return goBack();
    }
    router.replace({ pathname: '/portie', params: { key: `own:${id}`, zi: params.zi, masa: params.masa } });
  };

  const title = own ? 'Editează produsul' : incomplete ? `${initial.name}: lipsesc valorile` : params.din ? 'Corectează valorile' : 'Adaugă un produs nou';
  const intro = own
    ? 'Jurnalul păstrează valorile vechi; cele noi se folosesc de acum înainte.'
    : incomplete ? 'Open Food Facts are produsul, dar fără tabel nutrițional. Copiază valorile la 100 g de pe ambalaj.'
    : params.din ? 'Valorile corectate se salvează în baza ta și le înlocuiesc pe cele din catalog.'
    : params.cod ? 'Codul scanat nu e în catalog. Completează-l o dată și îl găsești la următoarea scanare.'
    : 'Completează-l o dată și îl găsești apoi la căutare.';
  return (
    <Screen
      gap={8}
      top={<><Header title={title} /><T style={{ lineHeight: 24 }}>{intro}</T></>}
      footer={
        <>
          {error !== '' && <Note tone="warn">{error}</Note>}
          <Button label={isMeal(params.masa) ? 'Salvează și alege porția' : 'Salvează'} onPress={save} />
        </>
      }>
      <Field label="Nume" value={d.name} onChangeText={(name) => set({ name })} />
      <Field label="Marcă (opțional)" value={d.brand} onChangeText={(brand) => set({ brand })} />
      <Field label="Cod de bare (opțional)" value={d.barcode} onChangeText={(barcode) => set({ barcode })} keyboardType="number-pad" maxLength={14} />
      <H2 style={{ marginTop: 8 }}>Valori de pe etichetă, la 100 {d.unit}</H2>
      <Segmented value={d.unit} onChange={(unit) => set({ unit })} options={[{ value: 'g', label: 'La 100 g' }, { value: 'ml', label: 'La 100 ml' }]} />
      <View style={s.grid}>
        <Field style={s.half} label="Energie" unit="kcal" keyboardType="decimal-pad" value={d.kcal} onChangeText={(v) => set({ kcal: v })} />
        <Field style={s.half} label="Proteine" unit="g" keyboardType="decimal-pad" value={d.protein} onChangeText={(v) => set({ protein: v })} />
        <Field style={s.half} label="Carbohidrați" unit="g" keyboardType="decimal-pad" value={d.carbs} onChangeText={(v) => set({ carbs: v })} />
        <Field style={s.half} label="Grăsimi" unit="g" keyboardType="decimal-pad" value={d.fat} onChangeText={(v) => set({ fat: v })} />
      </View>
      {values && (
        <View accessibilityLiveRegion="polite">
          <T size={16} w={500} color={fits ? C.blue : C.redInk}>{fits ? 'Valorile se potrivesc' : 'Verifică cifrele de pe etichetă'}</T>
          <T size={14} color={C.ink}>Din macronutrienți rezultă {int(kcalFromMacros(values))} kcal.{fits ? '' : ' La alcool și la fibre multe, diferența e normală.'}</T>
        </View>
      )}
      {d.photo ? (
        <View style={s.photo}>
          <Image source={{ uri: d.photo }} style={{ width: 84, height: 84, borderRadius: 12 }} accessibilityLabel="Fotografia etichetei" />
          <LinkButton label="Fă alta" onPress={async () => { const photo = await takePhoto(); if (photo) set({ photo }); }} />
          <LinkButton label="Renunță la ea" color={C.redInk} onPress={() => set({ photo: null })} />
        </View>
      ) : (
        <Pressable accessibilityRole="button" onPress={async () => { const photo = await takePhoto(); if (photo) set({ photo }); }} style={s.camera}>
          <Icon name="camera" color={C.navy} size={28} />
          <T size={16} w={500}>{own?.photo_path ? 'Înlocuiește fotografia etichetei' : 'Fotografiază eticheta'}</T>
        </Pressable>
      )}
      {!own && <T size={14} color={C.ink} style={{ lineHeight: 20 }}>Se salvează în baza ta de produse, marcat „de verificat”. Fotografia e opțională și îți rămâne ca dovadă.</T>}
    </Screen>
  );
}

const s = StyleSheet.create({
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  half: { flexBasis: '45%', flexGrow: 1 },
  photo: { flexDirection: 'row', alignItems: 'center', gap: 16 },
  camera: { minHeight: 72, borderRadius: 12, borderWidth: 1.5, borderStyle: 'dashed', borderColor: C.ink, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 12 },
});
