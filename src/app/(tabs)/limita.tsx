import { router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { Alert, Platform } from 'react-native';

import { useLive } from '@/db/db';
import { limitFor, listGoals, setLimit } from '@/db/diary';
import { signOut, useSession } from '@/db/session';
import { sync, useSyncStatus } from '@/db/sync';
import { useToday } from '@/hooks/use-today';
import { count } from '@/lib/format';
import { Button, Row, Screen, T } from '@/ui/kit';
import { LimitStepper, MacroGoals } from '@/ui/limit-form';
import { C } from '@/ui/theme';
import { showToast } from '@/ui/toast';

export default function LimitScreen() {
  const today = useToday();
  const { account } = useSession();
  const status = useSyncStatus();
  const { propus } = useLocalSearchParams<{ propus?: string }>();
  const saved = useLive(`limit:${today}`, async () => limitFor(await listGoals(), today));
  const [draft, setDraft] = useState<number | null>(null);
  // „Calculează din profil” trimite propunerea ca parametru; rămâne editabilă.
  const kcal = draft ?? (Number(propus) || saved);
  if (!kcal) return null;

  const save = async () => {
    await setLimit(today, kcal);
    setDraft(null);
    router.setParams({ propus: undefined });
    showToast('Limita se aplică de azi înainte');
  };
  const edit = (value: number) => {
    setDraft(value);
    if (propus) router.setParams({ propus: undefined });
  };
  const leave = async (force = false) => {
    if (await signOut(force)) return;
    const text = 'Unele modificări nu au ajuns încă în cont. Dacă ieși acum, se pierd.';
    if (Platform.OS === 'web') return showToast(text, { label: 'Ieși', onPress: () => leave(true) });
    Alert.alert('Ieși din cont?', text, [{ text: 'Renunță', style: 'cancel' }, { text: 'Ieși oricum', style: 'destructive', onPress: () => leave(true) }]);
  };

  const syncText =
    status.state === 'running' ? 'Se sincronizează'
    : status.state === 'failed' ? `Nesincronizat, ${count(status.pending, 'modificare', 'modificări')} în așteptare`
    : status.pending ? `${count(status.pending, 'modificare', 'modificări')} în așteptare` : 'Totul e salvat în cont';

  return (
    <Screen
      gap={8}
      top={
        <>
          <T size={26} w={600} accessibilityRole="header">Limita ta de calorii</T>
          <T>O singură limită, valabilă în fiecare zi</T>
          <LimitStepper kcal={kcal} onChange={edit} />
          {kcal !== saved && <Button label="Salvează limita" onPress={save} />}
        </>
      }>
      <MacroGoals kcal={kcal} />
      <Row label="Calculează din profil" detail="Nu știi ce limită să alegi?" onPress={() => router.push('/calcul')} />
      <Row label="Notificări și remindere" onPress={() => router.push('/notificari')} />
      <Row label="Baza mea de produse" onPress={() => router.push('/baza')} />
      <Row label="Surse și licențe" onPress={() => router.push('/surse')} />
      <Row label="Sincronizare" detail={syncText} onPress={() => sync().then((ok) => showToast(ok ? 'Totul e salvat în cont' : 'Nu am putut sincroniza. Verifică internetul.'))} />
      <Row label="Ieși din cont" detail={account?.email} onPress={() => leave()} />
      <T size={13} color={C.ink}>Zilele trecute păstrează limita de atunci</T>
    </Screen>
  );
}
