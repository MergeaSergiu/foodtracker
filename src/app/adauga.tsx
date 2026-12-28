import { router, useLocalSearchParams } from 'expo-router';
import { useEffect, useState } from 'react';
import { ActivityIndicator, Pressable, View } from 'react-native';

import { searchCatalog } from '@/db/catalog';
import { useLive } from '@/db/db';
import { type Entry, limitFor, listDay, listGoals, listMeal } from '@/db/diary';
import { type Food, frequentFoods, listFavorites, recentFoods, searchLocal, type Suggestion } from '@/db/foods';
import { openFood, quickAdd, quickCopy } from '@/hooks/use-add-food';
import { addDays, isDay, today } from '@/lib/dates';
import { count, dec, int } from '@/lib/format';
import { isMeal, type Meal, mealOf, portion, totals } from '@/lib/nutrition';
import { Button, H2, Header, IconButton, Note, Screen, Search, T } from '@/ui/kit';
import { C } from '@/ui/theme';

export default function AddScreen() {
  const params = useLocalSearchParams<{ zi?: string; masa?: string }>();
  const day = isDay(params.zi) ? params.zi : today();
  const meal: Meal = isMeal(params.masa) ? params.masa : 'gustare';
  const [query, setQuery] = useState('');
  const left = useLive(`left:${day}`, async () => (limitFor(await listGoals(), day) ?? 2000) - totals(await listDay(day)).kcal);
  const searching = query.trim().length >= 2;

  return (
    <Screen
      top={
        <>
          <Header title={mealOf(meal).add} right={left !== undefined && <T size={14} w={500}>{int(Math.abs(left))} {left >= 0 ? 'libere' : 'peste'}</T>} />
          <Search value={query} onChange={setQuery} placeholder="Caută un aliment" />
          <Button label="Scanează codul de bare" icon="scan" onPress={() => router.push({ pathname: '/scaneaza', params: { zi: day, masa: meal } })} style={{ marginTop: 8 }} />
        </>
      }>
      {searching ? <Results query={query.trim()} day={day} meal={meal} /> : <Suggestions day={day} meal={meal} />}
      <Button
        kind="outline" label="Nu găsești? Adaugă un produs" style={{ marginTop: 'auto' }}
        onPress={() => router.push({ pathname: '/produs', params: { zi: day, masa: meal, nume: searching ? query.trim() : undefined } })}
      />
    </Screen>
  );
}

function Results({ query, day, meal }: { query: string; day: string; meal: Meal }) {
  const local = useLive(`search:${query}`, () => searchLocal(query));
  const [remote, setRemote] = useState<{ query: string; foods: Food[]; failed?: boolean }>();
  useEffect(() => {
    const controller = new AbortController();
    const timer = setTimeout(() => {
      searchCatalog(query, controller.signal).then(
        (foods) => setRemote({ query, foods }),
        () => !controller.signal.aborted && setRemote({ query, foods: [], failed: true }),
      );
    }, 250);
    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [query]);

  const done = remote?.query === query;
  // Baza proprie are prioritate: un produs corectat ascunde varianta din Open Food Facts cu același cod.
  const own = (local ?? []).filter((f) => f.key.startsWith('own:'));
  const codes = new Set(own.map((f) => f.barcode).filter(Boolean));
  const rest = (done && !remote.failed ? remote.foods : (local ?? []).filter((f) => !f.key.startsWith('own:'))).filter((f) => !f.barcode || !codes.has(f.barcode));
  const foods = [...own, ...rest];
  return (
    <View>
      {done && remote.failed && <Note>Fără internet. Vezi doar alimentele folosite pe acest telefon.</Note>}
      {foods.map((f) => <FoodRow key={f.key} food={f} qty={100} detail={`100 ${f.unit}`} onOpen={() => openFood(f, day, meal)} onAdd={() => quickAdd(f, day, meal)} />)}
      {!done && <ActivityIndicator color={C.navy} style={{ margin: 16 }} />}
      {done && !foods.length && <T style={{ paddingVertical: 12 }}>Nu am găsit „{query}”.</T>}
    </View>
  );
}

function Suggestions({ day, meal }: { day: string; meal: Meal }) {
  const m = mealOf(meal);
  const data = useLive(`suggest:${day}:${meal}`, async () => {
    const frequent = await frequentFoods(meal, addDays(day, -30));
    const shown = new Set(frequent.map((s) => s.food.key));
    const favorites = (await listFavorites()).filter((f) => !shown.has(f.key));
    favorites.forEach((f) => shown.add(f.key));
    const recent = (await recentFoods()).filter((s) => !shown.has(s.food.key)).slice(0, 8);
    return { frequent, favorites, recent, yesterday: await listMeal(addDays(day, -1), meal) };
  });
  if (!data) return null;
  const { frequent, favorites, recent, yesterday } = data;
  const rows = (items: Suggestion[]) => items.map(({ food, qty }) => (
    <FoodRow key={food.key} food={food} qty={qty} detail={`${dec(qty)} ${food.unit}`} onOpen={() => openFood(food, day, meal)} onAdd={() => quickAdd(food, day, meal, qty)} />
  ));
  if (!frequent.length && !favorites.length && !recent.length && !yesterday.length) {
    return <T color={C.ink} style={{ lineHeight: 24 }}>Caută un aliment sau scanează un ambalaj. După câteva zile, aici apar alimentele pe care le mănânci des.</T>;
  }
  return (
    <>
      {frequent.length > 0 && <View><H2>Ce mănânci des la {m.name.toLowerCase()}</H2>{rows(frequent)}</View>}
      {yesterday.length > 0 && <View><H2>Mese întregi</H2><YesterdayRow entries={yesterday} name={m.name} onAdd={() => quickCopy(addDays(day, -1), meal, day)} /></View>}
      {favorites.length > 0 && (
        <View><H2>Favorite</H2>
          {favorites.map((f) => <FoodRow key={f.key} food={f} qty={100} detail={`100 ${f.unit}`} onOpen={() => openFood(f, day, meal)} onAdd={() => quickAdd(f, day, meal)} />)}
        </View>
      )}
      {recent.length > 0 && <View><H2>Recente</H2>{rows(recent)}</View>}
    </>
  );
}

function FoodRow({ food, qty, detail, onOpen, onAdd }: { food: Food; qty: number; detail: string; onOpen: () => void; onAdd: () => void }) {
  const info = [food.brand, food.kcal === null ? 'fără valori, se completează' : detail].filter(Boolean).join(', ');
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, minHeight: 62 }}>
      <Pressable accessibilityRole="button" accessibilityHint="Alege porția" onPress={onOpen} style={({ pressed }) => ({ flex: 1, flexDirection: 'row', alignItems: 'center', gap: 8, opacity: pressed ? 0.6 : 1 })}>
        <View style={{ flex: 1 }}>
          <T size={16} w={500} numberOfLines={2}>{food.name}</T>
          <T size={14} color={C.ink} numberOfLines={1}>{info}</T>
        </View>
        <T w={500}>{food.kcal === null ? '?' : int(portion(food.kcal, qty))}</T>
      </Pressable>
      <IconButton name="plus" label={`Adaugă ${food.name}`} bg={C.pale} onPress={onAdd} />
    </View>
  );
}

function YesterdayRow({ entries, name, onAdd }: { entries: Entry[]; name: string; onAdd: () => void }) {
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, minHeight: 62 }}>
      <View style={{ flex: 1 }}>
        <T size={16} w={500}>{name} de ieri</T>
        <T size={14} color={C.ink} numberOfLines={1}>{count(entries.length, 'aliment', 'alimente')}: {entries.map((e) => e.name).join(', ')}</T>
      </View>
      <T w={500}>{int(totals(entries).kcal)}</T>
      <IconButton name="plus" label={`Copiază ${name} de ieri`} bg={C.pale} onPress={onAdd} />
    </View>
  );
}
