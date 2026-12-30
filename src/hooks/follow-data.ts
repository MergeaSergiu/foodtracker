import { AppState } from 'react-native';

import { onRefresh } from '@/db/db';

/**
 * Pregătește o lucrare din fundal care ține pasul cu datele: pornește acum, la fiecare schimbare și la revenirea în aplicație.
 * Așteaptă `delay` ms după ultima schimbare, iar rulările se fac pe rând, ca două să nu se amestece.
 */
export function followData(name: string, delay: number, work: (active: boolean) => Promise<void>) {
  let queue = Promise.resolve();
  let timer: ReturnType<typeof setTimeout> | undefined;
  let latest = false;
  const run = () => {
    clearTimeout(timer);
    timer = setTimeout(() => {
      queue = queue.then(() => work(latest)).catch((error) => console.warn(name, error));
    }, delay);
  };
  return (active: boolean) => {
    latest = active;
    run();
    const offData = onRefresh(run);
    const app = AppState.addEventListener('change', (state) => {
      if (state === 'active') run();
    });
    return () => {
      offData();
      app.remove();
    };
  };
}
