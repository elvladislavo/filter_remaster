/* Palette and small building blocks, after the web app's CSS.
   red  = capture and interruption (record, freeze, the brand itself)
   lime = anything that is on (live, selected, pressed, focused) */
import React from 'react';
import { Platform, Pressable, PressableProps, StyleProp, StyleSheet, Text, TextStyle, View, ViewStyle } from 'react-native';
import Slider from '@react-native-community/slider';
import { tr, Vars } from '../i18n';
import { useApp } from '../state/store';

export const C = {
  ink: '#0A0A0B',
  bone: '#EFEAE1',
  muted: '#B4AEA2',
  red: '#FF2E1F',
  lime: '#C8FF3D',
  hair: 'rgba(239,234,225,0.12)',
  hairLit: 'rgba(239,234,225,0.26)',
  chrome: 'rgba(8,8,10,0.72)',
  scrim: 'rgba(8,8,10,0.62)',
  surface: 'rgba(239,234,225,0.06)',
  surfaceLit: 'rgba(239,234,225,0.12)',
  card: '#101011',
  sheet: 'rgba(12,12,14,0.97)',
  redWash: 'rgba(255,46,31,0.15)',
  limeWash: 'rgba(200,255,61,0.13)',
};
export const MONO = Platform.select({ ios: 'Menlo', android: 'monospace', default: 'monospace' });

/* translate, and re-render when the language changes */
export function useT() {
  useApp((s) => s.lang);
  return tr;
}

/* a translated string that may carry <b> */
export function Rich({ k, vars, style }: { k: string; vars?: Vars; style?: StyleProp<TextStyle> }) {
  const t = useT();
  const s = t(k, vars).replace(/&nbsp;/g, ' ').replace(/&amp;/g, '&');
  const parts = s.split(/(<b>.*?<\/b>)/g).filter(Boolean);
  return (
    <Text style={[st.text, style]}>
      {parts.map((p, i) => p.startsWith('<b>')
        ? <Text key={i} style={st.bold}>{p.slice(3, -4)}</Text>
        : <Text key={i}>{p}</Text>)}
    </Text>
  );
}

export function T({ k, vars, style, numberOfLines }: { k: string; vars?: Vars; style?: StyleProp<TextStyle>; numberOfLines?: number }) {
  const t = useT();
  return <Text style={[st.text, style]} numberOfLines={numberOfLines}>{t(k, vars)}</Text>;
}

type Tone = 'plain' | 'lime' | 'red' | 'ghost';
export function Btn({ on, tone = 'plain', style, children, disabled, ...rest }:
  PressableProps & { on?: boolean; tone?: Tone; style?: StyleProp<ViewStyle>; children: React.ReactNode }) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ selected: !!on, disabled: !!disabled }}
      disabled={disabled}
      style={({ pressed }) => [
        st.btn,
        tone === 'ghost' && { backgroundColor: 'transparent' },
        on && (tone === 'red' ? st.onRed : st.onLime),
        pressed && { backgroundColor: C.surfaceLit },
        disabled && { opacity: 0.35 },
        style,
      ]}
      {...rest}
    >
      {children}
    </Pressable>
  );
}

export function H2({ k }: { k: string }) { return <T k={k} style={st.h2} />; }
export function H3({ children }: { children: React.ReactNode }) { return <View style={st.h3}>{children}</View>; }
export function Note({ k, vars, style }: { k: string; vars?: Vars; style?: StyleProp<TextStyle> }) {
  return <Rich k={k} vars={vars} style={[st.note, style]} />;
}
export function Card({ children }: { children: React.ReactNode }) { return <View style={st.card}>{children}</View>; }

/* a switch with a lamp, as the web app's .tally */
export function Tally({ on, label, hint, onPress }: { on: boolean; label: string; hint?: string; onPress: () => void }) {
  return (
    <Btn on={on} onPress={onPress} style={st.tally} accessibilityRole="switch" accessibilityState={{ checked: on }}>
      <View style={[st.lamp, on && st.lampOn]} />
      <T k={label} style={{ flex: 1 }} />
      {hint ? <T k={hint} style={st.hint} /> : null}
    </Btn>
  );
}

export function SliderRow({ label, value, min, max, step, shown, onChange, dim }:
  { label: string; value: number; min: number; max: number; step: number; shown: string; onChange: (v: number) => void; dim?: boolean }) {
  return (
    <View style={[st.row, dim && st.dim]}>
      <T k={label} style={st.label} numberOfLines={2} />
      <Slider
        style={{ flex: 1, height: 34 }}
        minimumValue={min} maximumValue={max} step={step} value={value}
        onValueChange={onChange}
        minimumTrackTintColor={C.lime} maximumTrackTintColor={C.hair} thumbTintColor={C.bone}
        accessibilityLabel={tr(label)}
      />
      <Text style={st.val}>{shown}</Text>
    </View>
  );
}

/* a short list of options as chips; selects in the web app */
export function Chips({ label, value, opts, onChange, dim }:
  { label?: string; value: string; opts: [string, string][]; onChange: (v: string) => void; dim?: boolean }) {
  return (
    <View style={[{ marginBottom: 8 }, dim && st.dim]}>
      {label ? <T k={label} style={[st.label, { marginBottom: 5 }]} /> : null}
      <View style={st.chips}>
        {opts.map(([v, l]) => (
          <Btn key={v} on={v === value} onPress={() => onChange(v)} style={st.chip}>
            <T k={l} style={{ fontSize: 12, color: v === value ? C.bone : C.muted }} />
          </Btn>
        ))}
      </View>
    </View>
  );
}

export const st = StyleSheet.create({
  text: { color: C.bone, fontFamily: MONO, fontSize: 13, lineHeight: 18 },
  bold: { fontWeight: '700', color: C.bone },
  btn: {
    backgroundColor: C.surface, borderColor: C.hair, borderWidth: 1, borderRadius: 2,
    paddingVertical: 7, paddingHorizontal: 10, minHeight: 36, justifyContent: 'center', alignItems: 'center',
  },
  onLime: { borderColor: C.lime, backgroundColor: C.limeWash },
  onRed: { borderColor: C.red, backgroundColor: C.redWash },
  h2: { fontSize: 11, letterSpacing: 1.2, color: C.muted, textTransform: 'uppercase', marginTop: 14, marginBottom: 7,
    borderBottomWidth: 1, borderBottomColor: C.hair, paddingBottom: 5 },
  h3: { flexDirection: 'row', justifyContent: 'space-between', marginBottom: 8 },
  note: { fontSize: 11.5, lineHeight: 16, color: C.muted, marginBottom: 6 },
  card: { backgroundColor: C.card, borderColor: C.hair, borderWidth: 1, borderRadius: 4, padding: 11, marginBottom: 9 },
  tally: { flexDirection: 'row', justifyContent: 'flex-start', gap: 9, marginBottom: 6, width: '100%' },
  lamp: { width: 9, height: 9, borderRadius: 5, backgroundColor: C.hairLit },
  lampOn: { backgroundColor: C.lime, shadowColor: C.lime, shadowOpacity: 0.6, shadowRadius: 5 },
  hint: { fontSize: 10.5, color: C.muted },
  row: { flexDirection: 'row', alignItems: 'center', gap: 8, minHeight: 36 },
  label: { width: 96, fontSize: 12, color: C.muted },
  val: { width: 62, textAlign: 'right', fontSize: 11.5, color: C.bone, fontFamily: MONO },
  dim: { opacity: 0.4 },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 5 },
  chip: { minHeight: 30, paddingVertical: 4, paddingHorizontal: 9 },
});
