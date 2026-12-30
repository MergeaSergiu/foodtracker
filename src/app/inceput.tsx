import { router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';

import { DEFAULT_LIMIT, setLimit } from '@/db/diary';
import { useToday } from '@/hooks/use-today';
import { Button, H1, Row, Screen, T } from '@/ui/kit';
import { LimitStepper, MacroGoals } from '@/ui/limit-form';

/** Prima conectare: alegi limita, apoi ajungi pe ziua curentă. */
export default function StartScreen() {
  const today = useToday();
  const { propus } = useLocalSearchParams<{ propus?: string }>();
  const [draft, setDraft] = useState<number | null>(null);
  const kcal = draft ?? (Number(propus) || DEFAULT_LIMIT);
  return (
    <Screen
      top={
        <>
          <H1>Alege limita ta de calorii</H1>
          <T>O singură limită, valabilă în fiecare zi. O poți schimba oricând.</T>
          <LimitStepper kcal={kcal} onChange={setDraft} />
        </>
      }
      footer={<Button label="Începe" onPress={async () => { await setLimit(today, kcal); router.replace('/'); }} />}>
      <MacroGoals kcal={kcal} />
      <Row
        label="Calculează din profil" detail="Nu știi ce limită să alegi?"
        onPress={() => { setDraft(null); router.push({ pathname: '/calcul', params: { inapoi: 'inceput' } }); }}
      />
    </Screen>
  );
}
