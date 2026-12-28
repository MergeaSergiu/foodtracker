import { router, useLocalSearchParams } from 'expo-router';
import { useEffect, useState } from 'react';

import { supabase } from '@/lib/supabase';
import { Button, Field, Note, Screen, T } from '@/ui/kit';

/** Se deschide din linkul primit pe email: foodtracker://parola-noua?code=… */
export default function NewPasswordScreen() {
  const { code } = useLocalSearchParams<{ code?: string }>();
  const [state, setState] = useState<'checking' | 'ready' | 'invalid' | 'saving'>(code ? 'checking' : 'invalid');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');

  useEffect(() => {
    if (!code) return;
    supabase.auth.exchangeCodeForSession(code).then(({ error }) => setState(error ? 'invalid' : 'ready'));
  }, [code]);

  const save = async () => {
    if (password.length < 8) return setError('Parola are nevoie de cel puțin 8 caractere.');
    setState('saving');
    const { error } = await supabase.auth.updateUser({ password });
    if (!error) return router.replace('/');
    setState('ready');
    setError(error.code === 'same_password' ? 'Alege o parolă diferită de cea veche.' : `Nu am putut salva parola: ${error.message}`);
  };

  return (
    <Screen
      top={<T size={26} w={600} accessibilityRole="header">Alege o parolă nouă</T>}
      footer={
        state === 'invalid'
          ? <Button label="Înapoi" onPress={() => router.replace('/')} />
          : <Button label="Salvează parola" disabled={state !== 'ready'} onPress={save} />
      }>
      {state === 'invalid' ? (
        <Note tone="warn">Linkul nu mai este valabil sau a fost deschis pe alt telefon. Cere altul din ecranul de conectare.</Note>
      ) : (
        <Field label="Parolă nouă" value={password} onChangeText={(v) => { setPassword(v); setError(''); }} secureTextEntry autoCapitalize="none" autoComplete="new-password" error={!!error} />
      )}
      {error !== '' && <Note tone="warn">{error}</Note>}
    </Screen>
  );
}
