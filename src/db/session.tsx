import { createContext, type PropsWithChildren, use, useEffect, useState } from 'react';
import { AppState } from 'react-native';

import { isConfigured, supabase } from '@/lib/supabase';

import { getMeta, setMeta } from './db';
import { forgetDevice, startSync, sync } from './sync';

export type Account = { id: string; email: string };
type Stored = Account & { active: boolean };
type Session = { ready: boolean; account: Account | null };

const Context = createContext<Session>({ ready: false, account: null });
export const useSession = () => use(Context);

/**
 * Contul activ se ține minte pe telefon. Fără internet, Supabase nu poate reînnoi sesiunea și ar părea
 * că nu ești conectat, dar jurnalul trebuie să se deschidă oricum.
 */
export function SessionProvider({ children }: PropsWithChildren) {
  const [session, setSession] = useState<Session>({ ready: false, account: null });

  useEffect(() => {
    let live = true;
    let steps = Promise.resolve();
    // Pașii se fac pe rând; onAuthStateChange nu are voie să aștepte alte apeluri Supabase.
    const step = (work: () => Promise<void>) => {
      steps = steps.then(work).catch((error) => console.error('Sesiune', error));
    };
    step(async () => {
      const saved = await getMeta<Stored>('account');
      if (live) setSession({ ready: true, account: saved?.active ? { id: saved.id, email: saved.email } : null });
    });
    const { data } = supabase.auth.onAuthStateChange((event, next) => {
      if (event === 'SIGNED_OUT') {
        step(async () => {
          const saved = await getMeta<Stored>('account');
          if (saved) await setMeta('account', { ...saved, active: false });
          if (live) setSession({ ready: true, account: null });
        });
      } else if (next?.user && ['SIGNED_IN', 'INITIAL_SESSION', 'PASSWORD_RECOVERY'].includes(event)) {
        const account = { id: next.user.id, email: next.user.email ?? '' };
        step(async () => {
          const saved = await getMeta<Stored>('account');
          if (saved && saved.id !== account.id) await forgetDevice();
          await setMeta('account', { ...account, active: true });
          if (live) setSession((s) => (s.account?.id === account.id ? s : { ready: true, account }));
        });
      }
    });
    return () => {
      live = false;
      data.subscription.unsubscribe();
    };
  }, []);

  const id = session.account?.id;
  useEffect(() => (id && isConfigured ? startSync() : undefined), [id]);

  useEffect(() => {
    if (!isConfigured) return;
    const app = AppState.addEventListener('change', (state) => {
      if (state === 'active') supabase.auth.startAutoRefresh();
      else supabase.auth.stopAutoRefresh();
    });
    return () => app.remove();
  }, []);

  return <Context value={session}>{children}</Context>;
}

/** Trimite ce a rămas, apoi șterge datele de pe telefon. Cu `force`, se renunță la ce nu a plecat. */
export async function signOut(force = false): Promise<boolean> {
  const sent = await sync();
  if (!sent && !force) return false;
  await supabase.auth.signOut({ scope: 'local' });
  await forgetDevice();
  return true;
}
