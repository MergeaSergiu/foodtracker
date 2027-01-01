import * as Linking from 'expo-linking';
import { router } from 'expo-router';
import { useEffect } from 'react';
import { Platform } from 'react-native';

import { updateWidget } from '@/widget/update';

import { followData } from './follow-data';

const follow = followData('Widget', 300, updateWidget);

/** Widgetul de pe ecranul telefonului urmează jurnalul: la fiecare schimbare, la sincronizare și la intrarea în cont sau ieșirea din el. */
export function useWidget(signedIn: boolean) {
  useEffect(() => follow(signedIn), [signedIn]);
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
