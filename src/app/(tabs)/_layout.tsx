import { Redirect, router, Tabs } from 'expo-router';
import { ActivityIndicator, Pressable, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { useLive } from '@/db/db';
import { listGoals } from '@/db/diary';
import { useSyncStatus } from '@/db/sync';
import { T } from '@/ui/kit';
import { C } from '@/ui/theme';

const NAMES: Record<string, string> = { index: 'Azi', calendar: 'Calendar', progres: 'Progres', limita: 'Limita' };

/** La prima conectare așteptăm jurnalul din cont; limita se cere doar dacă nu există una. */
function Waiting({ loaded }: { loaded: boolean }) {
  const sync = useSyncStatus();
  if (loaded && (sync.last !== null || sync.state === 'failed')) return <Redirect href="/inceput" />;
  return (
    <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center', gap: 16, backgroundColor: C.sky }}>
      <ActivityIndicator color={C.navy} size="large" />
      <T>Se încarcă jurnalul</T>
    </View>
  );
}

export default function TabsLayout() {
  const goals = useLive('goals', listGoals);
  const insets = useSafeAreaInsets();

  if (!goals?.length) return <Waiting loaded={goals !== undefined} />;
  return (
    <Tabs
      screenOptions={{ headerShown: false }}
      // Înapoi, dintr-o zi deschisă din calendar, duce la calendar.
      backBehavior="history"
      tabBar={({ state, navigateToTab }) => (
        <View style={{ flexDirection: 'row', backgroundColor: C.white, paddingHorizontal: 12, paddingBottom: insets.bottom + 6, paddingTop: 2 }}>
          {state.routes.map((route, i) => {
            const on = state.index === i;
            return (
              <Pressable
                key={route.key} accessibilityRole="tab" accessibilityState={{ selected: on }}
                // „Azi” duce mereu la ziua curentă, chiar dacă era deschisă altă zi.
                onPress={() => (route.name === 'index' ? router.navigate({ pathname: '/', params: { zi: undefined } }) : navigateToTab(route.key))}
                style={{ flex: 1, minHeight: 46, alignItems: 'center', justifyContent: 'center', gap: 5 }}>
                {/* Aceeași liniuță ca pe marginea farfuriei. */}
                <View style={{ width: 14, height: 2.5, borderRadius: 2, backgroundColor: on ? C.blue : 'transparent' }} />
                <T size={12} w={on ? 600 : 400} color={on ? C.blue : C.navy} numberOfLines={1}>{NAMES[route.name]}</T>
              </Pressable>
            );
          })}
        </View>
      )}>
      <Tabs.Screen name="index" />
      <Tabs.Screen name="calendar" />
      <Tabs.Screen name="progres" />
      <Tabs.Screen name="limita" />
    </Tabs>
  );
}
