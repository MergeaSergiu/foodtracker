import 'expo-sqlite/localStorage/install';

import { createClient } from '@supabase/supabase-js';
import { getRandomValues } from 'expo-crypto';

// Hermes nu are crypto; fără el, codul pentru resetarea parolei ar fi generat cu Math.random.
if (!globalThis.crypto?.getRandomValues) {
  Object.assign(globalThis, { crypto: { ...globalThis.crypto, getRandomValues } });
}

const url = process.env.EXPO_PUBLIC_SUPABASE_URL;
const key = process.env.EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY;

export const isConfigured = Boolean(url && key);

export const supabase = createClient(url || 'http://neconfigurat.invalid', key || 'neconfigurat', {
  auth: { storage: localStorage, persistSession: true, autoRefreshToken: isConfigured, detectSessionInUrl: false, flowType: 'pkce' },
});
