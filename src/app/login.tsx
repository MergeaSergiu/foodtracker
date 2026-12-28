import * as Linking from 'expo-linking';
import { useState } from 'react';
import { KeyboardAvoidingView, ScrollView, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { supabase } from '@/lib/supabase';
import { Button, Field, LinkButton, T } from '@/ui/kit';
import { LOGO, Plate } from '@/ui/plate';
import { C } from '@/ui/theme';

function explain(error: { message: string; code?: string; status?: number }): string {
  if (error.code === 'invalid_credentials') return 'Emailul sau parola nu se potrivesc.';
  if (error.code === 'email_not_confirmed') return 'Confirmă întâi adresa de email.';
  if (error.status === 429) return 'Prea multe încercări. Mai așteaptă puțin.';
  if (!error.status) return 'Nu am putut ajunge la server. Verifică internetul.';
  return `Conectarea nu a reușit: ${error.message}`;
}

export default function LoginScreen() {
  const insets = useSafeAreaInsets();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<{ text: string; bad: boolean } | null>(null);

  const login = async () => {
    if (!email.trim() || !password) return setMessage({ text: 'Completează emailul și parola.', bad: true });
    setBusy(true);
    setMessage(null);
    const { error } = await supabase.auth.signInWithPassword({ email: email.trim(), password });
    setBusy(false);
    if (error) setMessage({ text: explain(error), bad: true });
  };
  const forgot = async () => {
    if (!email.trim()) return setMessage({ text: 'Scrie întâi adresa de email.', bad: true });
    setBusy(true);
    const { error } = await supabase.auth.resetPasswordForEmail(email.trim(), { redirectTo: Linking.createURL('/parola-noua') });
    setBusy(false);
    setMessage(error ? { text: explain(error), bad: true } : { text: 'Dacă adresa are un cont, vei primi un email. Deschide linkul pe acest telefon.', bad: false });
  };

  return (
    <KeyboardAvoidingView behavior="padding" style={{ flex: 1, backgroundColor: C.white }}>
      <ScrollView keyboardShouldPersistTaps="handled" style={{ backgroundColor: C.sky }} contentContainerStyle={{ flexGrow: 1 }}>
        <View style={{ alignItems: 'center', paddingTop: insets.top + 32, paddingBottom: 28, gap: 24 }}>
          <Plate size={200} slices={LOGO} limit={2100} alt="Farfurie colorată, împărțită pe mese" />
          <T size={40} w={600} accessibilityRole="header">Food Tracker</T>
        </View>
        <View style={{ flexGrow: 1, backgroundColor: C.white, borderTopLeftRadius: 20, borderTopRightRadius: 20, padding: 24, paddingBottom: insets.bottom + 24, gap: 12 }}>
          <Field label="Email" value={email} onChangeText={setEmail} placeholder="nume@exemplu.ro" autoCapitalize="none" autoCorrect={false} autoComplete="email" keyboardType="email-address" />
          <Field label="Parolă" value={password} onChangeText={setPassword} secureTextEntry autoCapitalize="none" autoComplete="current-password" onSubmitEditing={login} />
          <LinkButton label="Ai uitat parola?" onPress={forgot} style={{ alignSelf: 'flex-start' }} />
          {message && <T accessibilityLiveRegion="polite" w={500} color={message.bad ? C.redInk : C.navy} style={{ lineHeight: 24 }}>{message.text}</T>}
          <Button label={busy ? 'Se verifică' : 'Intră în cont'} disabled={busy} onPress={login} style={{ marginTop: 'auto' }} />
        </View>
      </ScrollView>
    </KeyboardAvoidingView>
  );
}
