import { router, useLocalSearchParams } from 'expo-router';
import { useEffect, useState } from 'react';
import { AppState } from 'react-native';

import { type Day, isDay, today } from '@/lib/dates';

/** Ziua curentă, actualizată și dacă aplicația rămâne deschisă peste miezul nopții. */
export function useToday() {
  const [day, setDay] = useState(today);
  useEffect(() => {
    const check = () => setDay(today());
    const timer = setInterval(check, 30_000);
    const app = AppState.addEventListener('change', check);
    return () => {
      clearInterval(timer);
      app.remove();
    };
  }, []);
  return day;
}

/** Ziua arătată de ecran, din parametrul `zi`; fără el, ziua curentă. */
export function useShownDay() {
  const { zi } = useLocalSearchParams<{ zi?: string }>();
  const now = useToday();
  const go = (next: Day) => router.setParams({ zi: next === now ? undefined : next });
  return { day: isDay(zi) ? zi : now, today: now, go };
}
