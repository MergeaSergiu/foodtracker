import { useEffect, useState } from 'react';
import { AppState } from 'react-native';

import { today } from '@/lib/dates';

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
