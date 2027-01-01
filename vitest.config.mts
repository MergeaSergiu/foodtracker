import { fileURLToPath } from 'node:url';
import { defineConfig } from 'vitest/config';

const at = (path: string) => fileURLToPath(new URL(path, import.meta.url));
const native = at('./tests/fakes/native.ts');

// Codul aplicației rulează în Node; doar modulele telefonului și serverul sunt înlocuite, cu cele din tests/fakes.
export default defineConfig({
  oxc: { jsx: { runtime: 'automatic' } },
  resolve: {
    alias: [
      { find: 'expo-sqlite', replacement: at('./tests/fakes/sqlite.ts') },
      { find: 'expo-notifications', replacement: at('./tests/fakes/notifications.ts') },
      { find: '@/lib/supabase', replacement: at('./tests/fakes/supabase.ts') },
      ...['react-native', 'expo-crypto', 'expo-file-system', 'expo-router'].map((name) => ({ find: new RegExp(`^${name}$`), replacement: native })),
      { find: /^@\//, replacement: at('./src/') },
    ],
  },
  test: { include: ['tests/**/*.test.ts'], env: { TZ: 'Europe/Bucharest' } },
});
