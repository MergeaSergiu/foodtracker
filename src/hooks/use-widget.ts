import * as Linking from 'expo-linking';
import { router } from 'expo-router';
import { useEffect } from 'react';
import { AppState, Platform } from 'react-native';

import { onRefresh } from '@/db/db';
import { updateWidget } from '@/widget/update';

let queue = Promise.resolve();
let timer: ReturnType<typeof setTimeout> | undefined;
function refreshWidget() {
  clearTimeout(timer);
  timer = setTimeout(() => {
    queue = queue.then(updateWidget).catch((error) => console.warn('Widget', error));
  }, 300);
}

/** Widgetul de pe ecranul telefonului urmează jurnalul: la fiecare schimbare, la sincronizare și la intrarea în cont sau ieșirea din el. */
export function useWidget(signedIn: boolean) {
  useEffect(() => {
    refreshWidget();
    const offData = onRefresh(refreshWidget);
    const app = AppState.addEventListener('change', (state) => {
      if (state === 'active') refreshWidget();
    });
    return () => {
      offData();
      app.remove();
    };
  }, [signedIn]);
}

/**
 * „Scanează” din widget, când Android oprise aplicația în fundal: linkul sosește înainte ca ecranele să fie gata
 * și s-ar pierde, deci îl deschidem noi. Dacă aplicația rulează deja, se ocupă Expo Router.
 */
export function useWidgetLink(signedIn: boolean) {
  useEffect(() => {
    if (!signedIn || Platform.OS === 'web') return;
    const url = Linking.getLinkingURL();
    if (!url || Linking.parse(url).hostname !== 'scaneaza') return;
    Linking.clearInitialURL();
    // Navigatorul se montează odată cu acest ecran, deci așteptăm un cadru.
    const wait = setTimeout(() => router.navigate('/scaneaza'), 0);
    return () => clearTimeout(wait);
  }, [signedIn]);
}
