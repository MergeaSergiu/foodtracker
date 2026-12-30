import { useEffect, useSyncExternalStore } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { emitter } from '@/lib/emitter';

import { T } from './kit';
import { C } from './theme';

type Toast = { text: string; action?: { label: string; onPress: () => void } };
let current: Toast | null = null;
const changes = emitter();
const set = (next: Toast | null) => {
  current = next;
  changes.emit();
};
export const showToast = (text: string, action?: Toast['action']) => set({ text, action });
export const showUndo = (text: string, undo: () => unknown) => showToast(text, { label: 'Anulează', onPress: () => void undo() });

export function ToastHost() {
  const toast = useSyncExternalStore(changes.subscribe, () => current, () => null);
  const insets = useSafeAreaInsets();
  useEffect(() => {
    if (!toast) return;
    const timer = setTimeout(() => set(null), toast.action ? 6000 : 3500);
    return () => clearTimeout(timer);
  }, [toast]);
  if (!toast) return null;
  return (
    <View style={[s.wrap, { bottom: insets.bottom + 132 }]}>
      <View accessibilityLiveRegion="polite" style={s.toast}>
        <T size={12} color={C.white} numberOfLines={2} style={{ flex: 1 }}>{toast.text}</T>
        {toast.action && (
          <Pressable accessibilityRole="button" onPress={() => { set(null); toast.action?.onPress(); }} style={s.action}>
            <T w={500} color={C.yellow}>{toast.action.label}</T>
          </Pressable>
        )}
      </View>
    </View>
  );
}

const s = StyleSheet.create({
  wrap: { position: 'absolute', left: 24, right: 24, pointerEvents: 'box-none' },
  toast: { minHeight: 50, borderRadius: 12, backgroundColor: C.night, borderWidth: 1, borderColor: C.track, paddingLeft: 20, paddingRight: 8, flexDirection: 'row', alignItems: 'center', gap: 8 },
  action: { minHeight: 46, paddingHorizontal: 12, justifyContent: 'center' },
});
