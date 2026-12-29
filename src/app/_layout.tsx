import { useFonts } from 'expo-font';
import { Stack } from 'expo-router';
import * as SplashScreen from 'expo-splash-screen';
import { StatusBar } from 'expo-status-bar';
import { useEffect } from 'react';
import { View } from 'react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';

import { SessionProvider, useSession } from '@/db/session';
import { useReminders } from '@/hooks/use-reminders';
import { useWidget, useWidgetLink } from '@/hooks/use-widget';
import { isConfigured } from '@/lib/supabase';
import { T } from '@/ui/kit';
import { C } from '@/ui/theme';
import { ToastHost } from '@/ui/toast';

SplashScreen.preventAutoHideAsync();

function Screens() {
  const { ready, account } = useSession();
  useReminders(account !== null);
  useWidget(account !== null);
  useWidgetLink(account !== null);
  useEffect(() => {
    if (ready) SplashScreen.hideAsync();
  }, [ready]);
  if (!ready) return null;
  return (
    <Stack screenOptions={{ headerShown: false, contentStyle: { backgroundColor: C.sky } }}>
      <Stack.Protected guard={account !== null}>
        <Stack.Screen name="(tabs)" />
        <Stack.Screen name="inceput" />
        <Stack.Screen name="jurnal" />
        <Stack.Screen name="adauga" />
        <Stack.Screen name="scaneaza" />
        <Stack.Screen name="portie" />
        <Stack.Screen name="produs" />
        <Stack.Screen name="baza" />
        <Stack.Screen name="notificari" />
        <Stack.Screen name="exemple" />
        <Stack.Screen name="calcul" />
        <Stack.Screen name="greutate" />
        <Stack.Screen name="surse" />
      </Stack.Protected>
      <Stack.Protected guard={account === null}>
        <Stack.Screen name="login" />
      </Stack.Protected>
      <Stack.Screen name="parola-noua" />
    </Stack>
  );
}

export default function RootLayout() {
  const [loaded, error] = useFonts({
    Rubik_400Regular: require('@/ui/fonts/Rubik_400Regular.ttf'),
    Rubik_500Medium: require('@/ui/fonts/Rubik_500Medium.ttf'),
    Rubik_600SemiBold: require('@/ui/fonts/Rubik_600SemiBold.ttf'),
  });
  useEffect(() => {
    if (!isConfigured) SplashScreen.hideAsync();
  }, []);
  if (!loaded && !error) return null;
  if (!isConfigured) {
    return (
      <View style={{ flex: 1, justifyContent: 'center', padding: 32, gap: 12, backgroundColor: C.sky }}>
        <T size={20} w={600}>Lipsește configurarea</T>
        <T style={{ lineHeight: 20 }}>Completează EXPO_PUBLIC_SUPABASE_URL și EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY, apoi repornește aplicația. Pașii sunt în README.</T>
      </View>
    );
  }
  return (
    <SafeAreaProvider>
      <StatusBar style="dark" />
      <SessionProvider>
        <Screens />
        <ToastHost />
      </SessionProvider>
    </SafeAreaProvider>
  );
}
