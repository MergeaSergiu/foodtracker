import { router } from 'expo-router';
import { type PropsWithChildren, type ReactNode, useState } from 'react';
import {
  KeyboardAvoidingView, Pressable, type PressableProps, ScrollView, type StyleProp, StyleSheet, Text, TextInput,
  type TextInputProps, type TextProps, View, type ViewStyle,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Icon } from './icon';
import type { IconName } from './icon-paths';
import { C, FONT, SHEET, type Weight } from './theme';

type TProps = TextProps & { size?: number; w?: Weight; color?: string };

export function T({ size = 14, w = 400, color = C.navy, style, ...rest }: TProps) {
  // Cifrele au lățime egală, ca să se alinieze. În Rubik asta lărgește și parantezele, deci textul fără cifre rămâne normal.
  // Lista goală e intenționată: cu undefined, Android închide aplicația când un text cu cifre devine unul fără.
  const plain = typeof rest.children === 'string' && !/\d/.test(rest.children);
  return <Text maxFontSizeMultiplier={1.3} {...rest} style={[{ fontVariant: plain ? [] : ['tabular-nums'], fontFamily: FONT[w], fontSize: size, color }, style]} />;
}

export const H1 = (props: TProps) => <T size={20} w={600} accessibilityRole="header" {...props} />;
export const H2 = (props: TProps) => <T size={15} w={600} accessibilityRole="header" {...props} />;

type ButtonProps = {
  label: string; onPress: () => void; icon?: IconName; kind?: 'primary' | 'outline' | 'danger' | 'dangerOutline' | 'white';
  small?: boolean; disabled?: boolean; style?: StyleProp<ViewStyle>;
};
const KINDS = {
  primary: { bg: C.navy, fg: C.white, border: C.navy },
  outline: { bg: 'transparent', fg: C.navy, border: C.navy },
  danger: { bg: C.red, fg: C.white, border: C.red },
  dangerOutline: { bg: 'transparent', fg: C.redInk, border: C.red },
  white: { bg: C.white, fg: C.navy, border: C.white },
};

export function Button({ label, onPress, icon, kind = 'primary', small, disabled, style }: ButtonProps) {
  const k = KINDS[kind];
  return (
    <Pressable
      accessibilityRole="button" accessibilityState={{ disabled }} disabled={disabled} onPress={onPress} hitSlop={4}
      style={({ pressed }) => [
        s.button, small && s.small, { backgroundColor: k.bg, borderColor: k.border, opacity: disabled ? 0.45 : pressed ? 0.75 : 1 }, style,
      ]}>
      {icon && <Icon name={icon} color={k.fg} />}
      <T w={600} color={k.fg} numberOfLines={1}>{label}</T>
    </Pressable>
  );
}

export function LinkButton({ label, onPress, color = C.blue, style }: { label: string; onPress: () => void; color?: string; style?: StyleProp<ViewStyle> }) {
  return (
    <Pressable accessibilityRole="button" onPress={onPress} style={({ pressed }) => [s.link, { opacity: pressed ? 0.6 : 1 }, style]}>
      <T w={500} color={color}>{label}</T>
    </Pressable>
  );
}

export function IconButton({ name, label, color = C.navy, bg, size = 36, filled, ...rest }: Omit<PressableProps, 'style' | 'children'> & {
  name: IconName; label: string; color?: string; bg?: string; size?: number; filled?: boolean;
}) {
  return (
    <Pressable
      accessibilityRole="button" accessibilityLabel={label} hitSlop={4} {...rest}
      style={({ pressed }) => [s.center, { width: size, height: size, borderRadius: 10, backgroundColor: bg, opacity: rest.disabled ? 0.35 : pressed ? 0.6 : 1 }]}>
      <Icon name={name} color={color} filled={filled} />
    </Pressable>
  );
}

export function goBack() {
  if (router.canGoBack()) router.back();
  else router.replace('/');
}

export function Header({ title, right, color = C.navy }: { title: string; right?: ReactNode; color?: string }) {
  return (
    <View style={s.header}>
      <IconButton name="back" label="Înapoi" color={color} onPress={goBack} />
      <T size={18} w={600} color={color} numberOfLines={2} style={s.flex} accessibilityRole="header">{title}</T>
      {right}
    </View>
  );
}

/** Fundalul albastru sus și foaia albă dedesubt, ca pe toate ecranele. `footer` rămâne fix jos. */
export function Screen({ top, children, footer, gap = 12 }: PropsWithChildren<{ top: ReactNode; footer?: ReactNode; gap?: number }>) {
  const insets = useSafeAreaInsets();
  return (
    <KeyboardAvoidingView behavior="padding" style={[s.flex, { backgroundColor: C.white }]}>
      <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={s.grow} style={{ backgroundColor: C.sky }}>
        <View style={{ paddingTop: insets.top + 12, paddingHorizontal: 20, paddingBottom: 20, gap: 8 }}>{top}</View>
        <View style={[s.sheet, { gap, paddingBottom: footer ? 16 : insets.bottom + 24 }]}>{children}</View>
      </ScrollView>
      {footer && <View style={[s.footer, { paddingBottom: insets.bottom + 16 }]}>{footer}</View>}
    </KeyboardAvoidingView>
  );
}

export function Field({ label, unit, error, style, ...input }: TextInputProps & { label: string; unit?: string; error?: boolean; style?: StyleProp<ViewStyle> }) {
  const [focused, setFocused] = useState(false);
  return (
    <View style={[s.field, { borderColor: error ? C.red : focused ? C.blue : C.pale }, style]}>
      <T size={12} color={C.ink}>{label}</T>
      <View style={s.row}>
        <TextInput
          accessibilityLabel={label} maxFontSizeMultiplier={1.3} placeholderTextColor={C.off} selectionColor={C.blue} {...input}
          onFocus={(e) => { setFocused(true); input.onFocus?.(e); }}
          onBlur={(e) => { setFocused(false); input.onBlur?.(e); }}
          style={s.input}
        />
        {unit && <T size={12} color={C.ink}>{unit}</T>}
      </View>
    </View>
  );
}

export function Search({ value, onChange, placeholder, bg = C.white, autoFocus }: { value: string; onChange: (v: string) => void; placeholder: string; bg?: string; autoFocus?: boolean }) {
  return (
    <View style={[s.search, { backgroundColor: bg }]}>
      <Icon name="search" color={C.navy} />
      <TextInput
        value={value} onChangeText={onChange} placeholder={placeholder} accessibilityLabel={placeholder} placeholderTextColor={C.ink}
        autoCorrect={false} autoFocus={autoFocus} returnKeyType="search" selectionColor={C.blue} maxFontSizeMultiplier={1.3} style={[s.input, { fontFamily: FONT[500], fontSize: 14 }]}
      />
      {value !== '' && <IconButton name="close" label="Șterge textul" onPress={() => onChange('')} />}
    </View>
  );
}

export function Segmented<V extends string>({ options, value, onChange, bg = C.pale }: { options: { value: V; label: string }[]; value: V; onChange: (v: V) => void; bg?: string }) {
  return (
    <View style={[s.segments, { backgroundColor: bg }]}>
      {options.map((o) => (
        <Pressable
          key={o.value} accessibilityRole="button" accessibilityState={{ selected: o.value === value }} onPress={() => onChange(o.value)}
          style={[s.segment, { backgroundColor: o.value === value ? C.white : 'transparent' }]}>
          <T w={o.value === value ? 600 : 500} numberOfLines={1}>{o.label}</T>
        </Pressable>
      ))}
    </View>
  );
}

export function Chip({ label, on, onPress, style }: { label: string; on: boolean; onPress: () => void; style?: StyleProp<ViewStyle> }) {
  return (
    <Pressable accessibilityRole="button" accessibilityState={{ selected: on }} onPress={onPress} style={[s.chip, { backgroundColor: on ? C.sky : C.white, borderColor: on ? C.navy : C.line }, style]}>
      <T size={12} w={on ? 600 : 500} numberOfLines={1}>{label}</T>
    </Pressable>
  );
}

export function Row({ label, detail, onPress }: { label: string; detail?: string; onPress: () => void }) {
  return (
    <Pressable accessibilityRole="button" onPress={onPress} style={({ pressed }) => [s.navRow, { opacity: pressed ? 0.6 : 1 }]}>
      <View style={s.flex}>
        <T w={500}>{label}</T>
        {detail && <T size={12} color={C.ink}>{detail}</T>}
      </View>
      <Icon name="next" color={C.navy} />
    </Pressable>
  );
}

/** Bară de progres; `value` este între 0 și 1, iar ce trece de 1 o umple. */
export const Bar = ({ value, color, height = 6, track = C.pale }: { value: number; color: string; height?: number; track?: string }) => (
  <View style={{ height, borderRadius: height / 2, backgroundColor: track, overflow: 'hidden' }}>
    <View style={{ height, borderRadius: height / 2, backgroundColor: color, width: `${Math.min(100, value * 100)}%` }} />
  </View>
);

export const Note = ({ children, tone }: PropsWithChildren<{ tone?: 'warn' }>) => (
  <View accessibilityLiveRegion="polite" style={[s.note, tone && { backgroundColor: C.amber }]}>
    <T size={12} style={{ lineHeight: 20 }}>{children}</T>
  </View>
);

const s = StyleSheet.create({
  flex: { flex: 1, minWidth: 0 },
  grow: { flexGrow: 1 },
  center: { alignItems: 'center', justifyContent: 'center' },
  row: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  button: { minHeight: 46, borderRadius: 12, borderWidth: 1.5, paddingHorizontal: 16, flexDirection: 'row', gap: 8, alignItems: 'center', justifyContent: 'center' },
  small: { minHeight: 38, borderRadius: 10, paddingHorizontal: 12, gap: 8 },
  link: { minHeight: 40, justifyContent: 'center' },
  header: { flexDirection: 'row', alignItems: 'center', gap: 4, marginLeft: -10, minHeight: 40 },
  sheet: { ...SHEET, flexGrow: 1, paddingTop: 24 },
  footer: { backgroundColor: C.white, paddingHorizontal: 20, paddingTop: 8, gap: 8 },
  field: { borderRadius: 12, borderWidth: 1.5, backgroundColor: C.pale, paddingHorizontal: 16, paddingTop: 8, paddingBottom: 4 },
  input: { flex: 1, minWidth: 0, minHeight: 30, padding: 0, color: C.navy, fontFamily: FONT[500], fontSize: 16, outlineWidth: 0 },
  search: { minHeight: 44, borderRadius: 12, paddingLeft: 16, paddingRight: 8, flexDirection: 'row', alignItems: 'center', gap: 8 },
  segments: { flexDirection: 'row', gap: 4, borderRadius: 12, padding: 4 },
  segment: { flex: 1, minHeight: 36, borderRadius: 8, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 8 },
  chip: { minHeight: 38, borderRadius: 10, borderWidth: 1.5, paddingHorizontal: 12, alignItems: 'center', justifyContent: 'center' },
  navRow: { flexDirection: 'row', alignItems: 'center', minHeight: 48, gap: 8, borderBottomWidth: 1, borderColor: C.line },
  note: { borderRadius: 12, backgroundColor: C.pale, paddingHorizontal: 16, paddingVertical: 12 },
});
