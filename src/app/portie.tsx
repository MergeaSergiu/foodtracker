import { router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { StyleSheet, TextInput, View } from 'react-native';

import { useLive } from '@/db/db';
import { addEntry, type Entry, getEntry, limitFor, listDay, listGoals, setEntriesDeleted, updateEntry } from '@/db/diary';
import { type Food, getFood, isFavorite, lastQty, setFavorite } from '@/db/foods';
import { isDay, today } from '@/lib/dates';
import { dec, int, parseNumber } from '@/lib/format';
import { isMeal, MACROS, type Meal, MEALS, mealOf, portion, totals } from '@/lib/nutrition';
import { Button, Chip, goBack, Header, IconButton, LinkButton, Screen, T } from '@/ui/kit';
import { Plate } from '@/ui/plate';
import { C, FONT } from '@/ui/theme';
import { showToast } from '@/ui/toast';

/** Porția unui aliment nou (`key`, `zi`, `masa`) sau a unuia deja în jurnal (`id`). */
export default function PortionScreen() {
  const p = useLocalSearchParams<{ id?: string; key?: string; zi?: string; masa?: string }>();
  const data = useLive(`portion:${p.id ?? p.key}`, async () => {
    const entry = p.id ? await getEntry(p.id) : null;
    const key = entry?.food_key ?? p.key ?? '';
    const known = await getFood(key);
    // În jurnal contează valorile copiate la adăugare, nu cele de acum ale produsului.
    const food: Food | null = entry
      ? { key, barcode: known?.barcode ?? null, name: entry.name, brand: entry.brand, unit: entry.unit, kcal: entry.kcal, protein: entry.protein, carbs: entry.carbs, fat: entry.fat, serving_g: known?.serving_g ?? null, serving_label: known?.serving_label ?? null, status: known?.status }
      : known;
    const day = entry?.day ?? (isDay(p.zi) ? p.zi : today());
    const others = (await listDay(day)).filter((e) => e.id !== entry?.id);
    return { entry, food, day, others, limit: limitFor(await listGoals(), day) ?? 2000, last: await lastQty(key), favorite: await isFavorite(key), exists: known !== null };
  });
  if (!data) return <Screen top={<Header title="" />} />;
  const { food, entry } = data;
  if (!food || food.kcal === null) {
    return <Screen top={<Header title="Produsul nu mai există" />}><T>A fost șters între timp. Caută alt aliment.</T></Screen>;
  }
  const meal: Meal = entry?.meal ?? (isMeal(p.masa) ? p.masa : 'gustare');
  return <PortionForm {...data} food={food} kcal={food.kcal} entry={entry} startMeal={meal} startQty={entry?.qty ?? data.last ?? food.serving_g ?? 100} />;
}

type FormProps = {
  entry: Entry | null; food: Food; kcal: number; day: string; others: Entry[]; limit: number; last: number | null; favorite: boolean; exists: boolean;
  startMeal: Meal; startQty: number;
};

function PortionForm({ entry, food, kcal, day, others, limit, last, favorite, exists, startMeal, startQty }: FormProps) {
  const [meal, setMeal] = useState(startMeal);
  const [text, setText] = useState(dec(startQty));
  const parsed = parseNumber(text);
  const qty = parsed !== null && parsed > 0 && parsed <= 5000 ? parsed : null;
  const shown = qty ?? 0;
  const mine = Math.round(portion(kcal, shown));
  const eaten = totals(others).kcal;
  const left = limit - eaten - mine;

  const step = (direction: 1 | -1) => {
    const size = shown < 30 || (shown === 30 && direction < 0) ? 5 : 10;
    const next = direction > 0 ? Math.floor(shown / size) * size + size : Math.ceil(shown / size) * size - size;
    setText(String(Math.max(1, Math.min(5000, next))));
  };
  const serving = food.serving_g;
  const chips = [
    ...(serving ? [{ label: food.serving_label && food.serving_label.length <= 14 ? food.serving_label : 'O porție', qty: serving }] : []),
    { label: `100 ${food.unit}`, qty: 100 },
    ...(last ? [{ label: `Ultima, ${dec(last)}`, qty: last }] : []),
    ...(serving ? [{ label: '2 porții', qty: serving * 2 }] : []),
    { label: `50 ${food.unit}`, qty: 50 },
  ].filter((c, i, list) => list.findIndex((x) => x.qty === c.qty) === i).slice(0, 3);

  const save = async () => {
    if (qty === null) return;
    if (entry) await updateEntry(entry.id, meal, qty);
    else await addEntry(day, meal, food, qty);
    if (entry) goBack();
    else router.dismissTo({ pathname: '/', params: { zi: day === today() ? undefined : day } });
  };
  const remove = async () => {
    if (!entry) return;
    await setEntriesDeleted([entry.id], true);
    showToast(`${entry.name} a fost șters`, { label: 'Anulează', onPress: () => void setEntriesDeleted([entry.id], false) });
    goBack();
  };
  const fix = () => {
    const params = { zi: day, masa: meal };
    if (food.key.startsWith('own:')) router.push({ pathname: '/produs', params: { id: food.key.slice(4), ...params } });
    else router.push({ pathname: '/produs', params: { din: food.key, ...params } });
  };

  const slices = [
    ...(['mic_dejun', 'pranz', 'gustare', 'cina'] as Meal[]).map((id) => ({ id: id as string, color: mealOf(id).color, value: totals(others.filter((e) => e.meal === id)).kcal })),
    { id: 'nou', color: C.green, value: mine },
  ];

  return (
    <Screen
      gap={16}
      top={
        <>
          <Header
            title={food.name}
            right={
              <>
                {food.status === 'de_verificat' && <View style={s.badge}><T size={13} w={500}>De verificat</T></View>}
                {exists && <IconButton name="star" label={favorite ? 'Scoate de la favorite' : 'Adaugă la favorite'} onPress={() => setFavorite(food, !favorite)} filled={favorite} />}
              </>
            }
          />
          <T size={14}>{[food.brand, entry ? null : mealOf(meal).add].filter(Boolean).join(', ')}</T>
          <View style={{ alignItems: 'center' }}>
            <Plate size={250} slices={slices} limit={limit} big={int(Math.abs(left))} small={left >= 0 ? 'kcal libere' : 'kcal peste'} alt={`După porție: ${int(Math.abs(left))} kcal ${left >= 0 ? 'libere' : 'peste limită'}`} />
          </View>
        </>
      }
      footer={
        <>
          <Button label={entry ? 'Salvează' : 'Pune în farfurie'} disabled={qty === null} onPress={save} />
          {entry && <Button kind="dangerOutline" icon="trash" label="Șterge din jurnal" onPress={remove} />}
        </>
      }>
      <View style={s.stepper}>
        <IconButton name="minus" label="Mai puțin" size={56} bg={C.pale} onPress={() => step(-1)} />
        <View style={s.qty}>
          <TextInput
            value={text} onChangeText={setText} keyboardType="decimal-pad" selectTextOnFocus maxLength={6} accessibilityLabel={`Cantitate în ${food.unit}`}
            maxFontSizeMultiplier={1} selectionColor={C.blue} style={[s.input, { width: 24 + 28 * Math.max(1, text.length), color: qty === null ? C.redInk : C.navy }]}
          />
          <T size={22} w={600} maxFontSizeMultiplier={1}>{food.unit}</T>
        </View>
        <IconButton name="plus" label="Mai mult" size={56} bg={C.pale} onPress={() => step(1)} />
      </View>
      <View style={{ flexDirection: 'row', gap: 8 }}>
        {chips.map((c) => <Chip key={c.qty} label={c.label} on={c.qty === qty} onPress={() => setText(dec(c.qty))} style={{ flex: 1, paddingHorizontal: 8 }} />)}
      </View>
      <View style={{ flexDirection: 'row', justifyContent: 'space-between', paddingVertical: 8 }}>
        <Value value={int(mine)} label="kcal" />
        {MACROS.map((m) => { const v = food[m.id]; return <Value key={m.id} value={v === null ? '?' : dec(portion(v, shown))} label={`g ${m.short.toLowerCase()}`} />; })}
      </View>
      {entry && (
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
          {MEALS.map((m) => <Chip key={m.id} label={m.name} on={m.id === meal} onPress={() => setMeal(m.id)} style={{ flexGrow: 1, flexBasis: '45%' }} />)}
        </View>
      )}
      <View>
        <T size={14} color={C.ink}>{source(food.key)}</T>
        {!entry && <LinkButton label={food.key.startsWith('own:') ? 'Editează produsul' : 'Valorile nu sunt bune? Corectează-le'} onPress={fix} />}
      </View>
    </Screen>
  );
}

const source = (key: string) =>
  key.startsWith('off:') ? 'Date din Open Food Facts, licență ODbL.' : key.startsWith('usda:') ? 'Date din USDA FoodData Central.' : 'Din baza ta de produse.';

const Value = ({ value, label }: { value: string; label: string }) => (
  <View>
    <T size={22} w={600}>{value}</T>
    <T size={14} color={C.ink}>{label}</T>
  </View>
);

const s = StyleSheet.create({
  badge: { borderRadius: 12, backgroundColor: C.yellow, paddingHorizontal: 8, paddingVertical: 4 },
  stepper: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  qty: { flexDirection: 'row', alignItems: 'baseline', gap: 8, justifyContent: 'center', flex: 1 },
  input: { fontFamily: FONT[600], fontSize: 48, padding: 0, textAlign: 'right', outlineWidth: 0 },
});
