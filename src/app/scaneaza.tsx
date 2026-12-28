import { CameraView, useCameraPermissions } from 'expo-camera';
import { router, useFocusEffect, useLocalSearchParams } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { useCallback, useRef, useState } from 'react';
import { ActivityIndicator, KeyboardAvoidingView, Linking, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { lookupBarcode } from '@/db/catalog';
import { openFood } from '@/hooks/use-add-food';
import { isDay, today } from '@/lib/dates';
import { isMeal, type Meal, mealForHour, MEALS } from '@/lib/nutrition';
import { isValidBarcode, normalizeBarcode } from '@/lib/off';
import { Button, Chip, Field, H2, Header, LinkButton, T } from '@/ui/kit';
import { C } from '@/ui/theme';

export default function ScanScreen() {
  const params = useLocalSearchParams<{ zi?: string; masa?: string }>();
  const day = isDay(params.zi) ? params.zi : today();
  const insets = useSafeAreaInsets();
  const [meal, setMeal] = useState<Meal>(() => (isMeal(params.masa) ? params.masa : mealForHour(new Date().getHours())));
  const [permission, request] = useCameraPermissions();
  const [torch, setTorch] = useState(false);
  const [focused, setFocused] = useState(true);
  const [typing, setTyping] = useState(false);
  const [code, setCode] = useState('');
  const [state, setState] = useState<{ kind: 'scan' | 'busy' } | { kind: 'offline'; code: string }>({ kind: 'scan' });
  // Camera trimite același cod de mai multe ori pe secundă, mai repede decât se redesenează ecranul.
  const busy = useRef(false);

  useFocusEffect(useCallback(() => {
    busy.current = false;
    setFocused(true);
    setState({ kind: 'scan' });
    return () => setFocused(false);
  }, []));

  const lookup = async (raw: string) => {
    if (busy.current || !isValidBarcode(raw)) return;
    busy.current = true;
    const barcode = normalizeBarcode(raw);
    setState({ kind: 'busy' });
    try {
      const result = await lookupBarcode(barcode);
      if (result.found) return await openFood(result.found, day, meal);
      if (!result.offline) return router.push({ pathname: '/produs', params: { cod: barcode, zi: day, masa: meal } });
      setState({ kind: 'offline', code: barcode });
    } catch (error) {
      console.warn('Scanare', error);
      setState({ kind: 'offline', code: barcode });
    }
  };
  const retry = () => {
    busy.current = false;
    setState({ kind: 'scan' });
  };

  return (
    <KeyboardAvoidingView behavior="padding" style={{ flex: 1, backgroundColor: C.night }}>
      <StatusBar style="light" />
      <View style={{ flex: 1 }}>
        {permission?.granted && focused && (
          <CameraView
            style={StyleSheet.absoluteFill} enableTorch={torch} barcodeScannerSettings={{ barcodeTypes: ['ean13', 'ean8', 'upc_a'] }}
            onBarcodeScanned={state.kind === 'scan' && !typing ? ({ data }) => lookup(data) : undefined}
          />
        )}
        <View style={{ paddingTop: insets.top + 12, paddingHorizontal: 24, backgroundColor: 'rgba(20,35,63,0.55)', paddingBottom: 8 }}>
          <Header title="Scanează" color={C.white} right={permission?.granted && <Chip label={torch ? 'Stinge' : 'Lanternă'} on onPress={() => setTorch(!torch)} />} />
        </View>
        <View style={s.stage}>
          {permission && !permission.granted ? (
            <View style={{ gap: 16 }}>
              <T size={16} w={500} color={C.white} style={{ textAlign: 'center' }}>Camera citește codul de bare de pe ambalaj</T>
              <Button kind="white" label={permission.canAskAgain ? 'Permite camera' : 'Deschide setările'} onPress={() => (permission.canAskAgain ? request() : Linking.openSettings())} />
            </View>
          ) : (
            <>
              <View style={s.frame}>{state.kind === 'busy' && <ActivityIndicator size="large" color={C.yellow} />}</View>
              <T color={C.white} style={s.hint} accessibilityLiveRegion="polite">{state.kind === 'busy' ? 'Caut produsul' : 'Ține codul în cadru, se citește singur'}</T>
            </>
          )}
        </View>
      </View>
      <View style={[s.sheet, { paddingBottom: insets.bottom + 16 }]}>
        {state.kind === 'offline' && (
          <View style={{ gap: 8, borderRadius: 12, backgroundColor: C.amber, padding: 16 }}>
            <T w={500}>Nu am putut căuta produsul</T>
            <T size={14}>Verifică internetul și încearcă din nou sau completează valorile de pe etichetă.</T>
            <View style={{ flexDirection: 'row', gap: 8 }}>
              <Button small style={{ flex: 1 }} label="Reîncearcă" onPress={() => { const c = state.code; retry(); lookup(c); }} />
              <Button small style={{ flex: 1 }} kind="outline" label="Completează" onPress={() => router.push({ pathname: '/produs', params: { cod: state.code, zi: day, masa: meal } })} />
            </View>
          </View>
        )}
        <H2>Adaugă la</H2>
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
          {MEALS.map((m) => <Chip key={m.id} label={m.name} on={m.id === meal} onPress={() => setMeal(m.id)} style={{ flexGrow: 1, flexBasis: '45%' }} />)}
        </View>
        {typing ? (
          <View style={{ flexDirection: 'row', gap: 8, alignItems: 'center' }}>
            <Field style={{ flex: 1 }} label="Cod de bare" value={code} onChangeText={setCode} keyboardType="number-pad" maxLength={14} autoFocus error={code.length >= 13 && !isValidBarcode(code)} onSubmitEditing={() => lookup(code)} />
            <Button small label="Caută" disabled={!isValidBarcode(code)} onPress={() => lookup(code)} />
          </View>
        ) : (
          <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
            <LinkButton label="Introdu codul" onPress={() => setTyping(true)} />
            <LinkButton label="Adaugă produs nou" onPress={() => router.push({ pathname: '/produs', params: { zi: day, masa: meal } })} />
          </View>
        )}
      </View>
    </KeyboardAvoidingView>
  );
}

const s = StyleSheet.create({
  stage: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: 24, gap: 16 },
  frame: { width: '86%', maxWidth: 320, aspectRatio: 1.7, borderRadius: 12, borderWidth: 5, borderColor: C.yellow, alignItems: 'center', justifyContent: 'center' },
  hint: { backgroundColor: 'rgba(20,35,63,0.75)', borderRadius: 12, paddingHorizontal: 16, paddingVertical: 8, textAlign: 'center' },
  sheet: { backgroundColor: C.white, borderTopLeftRadius: 20, borderTopRightRadius: 20, paddingHorizontal: 24, paddingTop: 20, gap: 12 },
});
