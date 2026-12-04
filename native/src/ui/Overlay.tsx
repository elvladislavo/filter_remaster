/* Everything drawn over the picture on the main screen. */
import { useEffect, useRef, useState } from 'react';
import { Animated, Modal, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import type { ScrollViewInstance } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Slider from '@react-native-community/slider';
import * as ImagePicker from 'expo-image-picker';
import { FILTERS } from '../engine/params';
import { deviceLang, LANG_NAMES, LANGS, tr } from '../i18n';
import {
  chooseLang, cycleZoom, dismissCoach, doBurst, doClear, doFreeze, doShot, flipCamera, hideToast,
  openGate, setSheet, stripTap, useCamera, useFile,
} from '../state/actions';
import { store, useApp } from '../state/store';
import { Btn, C, MONO, Rich, T, useT } from './kit';
import { IconBurst, IconCamera, IconClear, IconFreeze, IconGallery, IconLamp, IconOptions } from './icons';

export async function pickVideo() {
  try {
    const r = await ImagePicker.launchImageLibraryAsync({ mediaTypes: ['videos'], allowsEditing: false, quality: 1 });
    if (r.canceled || !r.assets?.length) return;
    const a = r.assets[0];
    useFile(a.uri, a.fileName || a.uri.split('/').pop() || 'video');
  } catch (e: any) {
    store.set({ toast: { msg: String(e?.message || e) } });
  }
}

function clock(t: number) {
  if (!isFinite(t)) t = 0;
  const m = Math.floor(t / 60), s = Math.floor(t % 60);
  return m + ':' + (s < 10 ? '0' : '') + s;
}

/* ---------------- top: status on the left, the way into everything else on the right ---------------- */
function Hud() {
  const t = useT();
  const ins = useSafeAreaInsets();
  const frozen = useApp((s) => s.frozen);
  const mode = useApp((s) => s.mode);
  const facing = useApp((s) => s.facing);
  const fileName = useApp((s) => s.fileName);
  const fps = useApp((s) => s.fps);
  const hasTorch = useApp((s) => s.hasTorch);
  const torch = useApp((s) => s.torch);
  const sheet = useApp((s) => s.sheet);
  const name = mode === 'file' ? fileName : t(mode === 'cam' ? (facing === 'front' ? 'front camera' : 'rear camera') : 'no camera');
  const stat = frozen ? t('frozen') : fps && fps < 20 ? fps + ' fps' : '';
  return (
    <View style={[o.hud, { paddingTop: 8 + ins.top, paddingLeft: 8 + ins.left, paddingRight: 8 + ins.right }]} pointerEvents="box-none">
      <View style={o.sig}>
        <View style={[o.dot, frozen && { backgroundColor: C.red }]} />
        <Text style={o.sigName} numberOfLines={1}>{name}</Text>
        <Text style={o.sigStat}>{stat}</Text>
      </View>
      {mode === 'cam' && hasTorch ? (
        <Btn on={torch} style={o.lamp} onPress={() => store.set({ torch: !torch })}
          accessibilityLabel={t(torch ? 'Turn flashlight off' : 'Turn flashlight on')}>
          <IconLamp color={torch ? C.lime : C.bone} />
        </Btn>
      ) : null}
      <Btn on={sheet} style={o.options} onPress={() => setSheet(!sheet)}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 7 }}>
          <IconOptions />
          <T k="Options" />
        </View>
      </Btn>
    </View>
  );
}

/* ---------------- the three controls the app is actually about ---------------- */
function Rail() {
  const frozen = useApp((s) => s.frozen);
  const ins = useSafeAreaInsets();
  return (
    <View style={[o.rail, { right: 8 + ins.right }]} pointerEvents="box-none">
      <Btn on={frozen} tone="red" style={o.rbtn} onPress={doFreeze}>
        <IconFreeze /><T k={frozen ? 'Unfreeze' : 'Freeze'} style={[o.rlabel, frozen && { color: C.bone }]} />
      </Btn>
      <Btn style={o.rbtn} onPress={doBurst}><IconBurst /><T k="Burst" style={o.rlabel} /></Btn>
      <Btn style={o.rbtn} onPress={doClear}><IconClear /><T k="Clear" style={o.rlabel} /></Btn>
    </View>
  );
}

/* ---------------- video file transport ---------------- */
function Transport() {
  const t = useT();
  const paused = useApp((s) => s.filePaused);
  const time = useApp((s) => s.fileTime);
  const dur = useApp((s) => s.fileDuration);
  const [scrub, setScrub] = useState<number | null>(null);
  return (
    <View style={o.transport}>
      <Btn onPress={() => store.set({ filePaused: !paused })}><Text style={o.txt}>{t(paused ? 'Play' : 'Pause')}</Text></Btn>
      <Slider
        style={{ flex: 1, height: 34 }} minimumValue={0} maximumValue={1}
        value={scrub ?? (dur ? Math.min(1, time / dur) : 0)}
        onValueChange={setScrub}
        onSlidingComplete={(v) => { setScrub(null); if (dur) store.set({ seekTo: v * dur }); }}
        minimumTrackTintColor={C.lime} maximumTrackTintColor={C.hair} thumbTintColor={C.bone}
        accessibilityLabel={t('Position')}
      />
      <Text style={o.tcode}>{clock(time)} / {clock(dur)}</Text>
    </View>
  );
}

/* ---------------- the filter row above the shutter ---------------- */
function Strip() {
  const t = useT();
  const stack = useApp((s) => s.stack);
  const activePreset = useApp((s) => s.activePreset);
  const stackMode = useApp((s) => s.stackMode);
  const on = stack.length ? stack : activePreset === 'Off' ? ['Off'] : [];
  const ref = useRef<ScrollViewInstance>(null);
  const xs = useRef<Record<string, number>>({});
  const [w, setW] = useState(0);
  /* keep the selected chip in sight when the choice came from the panel */
  useEffect(() => {
    const last = on[on.length - 1];
    if (last && xs.current[last] != null) ref.current?.scrollTo({ x: Math.max(0, xs.current[last] - w / 2 + 50), animated: true });
  }, [on.join('|'), w]);
  return (
    <ScrollView ref={ref} horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={o.strip}
      onLayout={(e) => setW(e.nativeEvent.layout.width)}>
      <Pressable onPress={() => store.set({ stackMode: !stackMode })}
        accessibilityLabel={t('Stack filters: tap several to layer them')} accessibilityState={{ selected: stackMode }}
        style={[o.chip, { borderStyle: stackMode ? 'solid' : 'dashed' }, stackMode && o.chipOn]}>
        <Text style={o.chipTxt}><Text style={{ color: C.lime, fontWeight: '700' }}>+ </Text>{t('Stack')}</Text>
      </Pressable>
      {FILTERS.map((f) => {
        const lit = on.includes(f.t);
        return (
          <Pressable key={f.t} onPress={() => stripTap(f.t)}
            onLayout={(e) => { xs.current[f.t] = e.nativeEvent.layout.x; }}
            accessibilityLabel={tr('{n} {name}', { n: f.n, name: { t: f.t } })} accessibilityState={{ selected: lit }}
            style={[o.chip, lit && o.chipOn]}>
            <Text style={[o.chipTxt, lit && { color: C.bone }]}>
              <Text style={{ fontWeight: '700', color: lit ? C.lime : C.muted }}>{f.n}  </Text>{t(f.t)}
            </Text>
          </Pressable>
        );
      })}
    </ScrollView>
  );
}

function Dock() {
  const t = useT();
  const ins = useSafeAreaInsets();
  const mode = useApp((s) => s.mode);
  const zoom = useApp((s) => s.zoom);
  const z = (zoom % 1 ? zoom.toFixed(1) : String(zoom));
  const next = zoom < 2 ? 2 : zoom < 3 ? 3 : 1;
  return (
    <View style={[o.dock, { paddingBottom: ins.bottom }]} pointerEvents="box-none">
      {mode === 'file' ? <Transport /> : null}
      <View style={o.zoomRow} pointerEvents="box-none">
        <Btn on={zoom > 1} style={o.zoom} onPress={cycleZoom}
          accessibilityLabel={t('Zoom {z} times, tap for {next} times', { z, next })}>
          <Text style={[o.txt, { fontWeight: '700', fontSize: 12, color: zoom > 1 ? C.lime : C.bone }]}>{z}×</Text>
        </Btn>
      </View>
      <Strip />
      <View style={[o.bar, { paddingLeft: 22 + ins.left, paddingRight: 22 + ins.right }]}>
        <Pressable style={o.side} onPress={pickVideo} accessibilityLabel={t('Open a video file')}>
          <IconGallery /><T k="Video file" style={o.sideTxt} />
        </Pressable>
        <Pressable onPress={doShot} accessibilityLabel={t('Save a frame')}
          style={({ pressed }) => [o.shutter, pressed && { backgroundColor: 'rgba(239,234,225,0.10)' }]}>
          <View style={o.shutterIn} />
        </Pressable>
        <Pressable style={o.side} accessibilityLabel={t('Start or flip the camera')}
          onPress={() => (mode === 'cam' ? flipCamera() : useCamera())}>
          <IconCamera /><T k="Camera" style={o.sideTxt} />
        </Pressable>
      </View>
    </View>
  );
}

/* ---------------- shown while there is no picture ---------------- */
function NoCam() {
  const show = useApp((s) => s.mode === 'demo' && !s.gate && !s.coach);
  if (!show) return null;
  return (
    <View style={o.nocam} pointerEvents="box-none">
      <T k="The camera is off. Start it, or open a video file to put the filters on." style={o.nocamTxt} />
      <View style={{ flexDirection: 'row', gap: 8 }}>
        <Btn onPress={() => useCamera()}><T k="Start camera" /></Btn>
        <Btn onPress={pickVideo}><T k="Video file" /></Btn>
      </View>
    </View>
  );
}

function ToastBar() {
  const toast = useApp((s) => s.toast);
  const ins = useSafeAreaInsets();
  if (!toast) return null;
  return (
    <View style={[o.toast, { top: 58 + ins.top }]}>
      <Text style={[o.txt, { fontSize: 12 }]}>{toast.msg}</Text>
      <View style={{ flexDirection: 'row', gap: 8, justifyContent: 'flex-end' }}>
        {toast.action ? (
          <Btn on onPress={() => { const a = toast.action!; hideToast(); a.run(); }}><Text style={o.txt}>{toast.action.label}</Text></Btn>
        ) : null}
        <Btn onPress={hideToast}><T k="Close" /></Btn>
      </View>
    </View>
  );
}

/* a photo needs to feel like a photo was taken */
function Flash() {
  const n = useApp((s) => s.flash);
  const a = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    if (!n) return;
    a.setValue(0.8);
    Animated.timing(a, { toValue: 0, duration: 250, useNativeDriver: true }).start();
  }, [n, a]);
  return <Animated.View pointerEvents="none" style={[StyleSheet.absoluteFill, { backgroundColor: C.bone, opacity: a }]} />;
}

/* ---------------- first run: three things, shown once ---------------- */
function Coach() {
  const show = useApp((s) => s.coach && !s.gate);
  if (!show) return null;
  return (
    <View style={o.coachWrap}>
      <View style={o.coach}>
        <T k="Three things, then you're shooting" style={o.coachH} />
        <Rich k="<b>Pick a filter</b> from the row above the shutter. <b>0 Off</b> is the plain picture." style={o.li} />
        <Rich k="<b>Freeze</b>, on the right, stops the picture refreshing while motion keeps dragging it. That is the effect the whole app is built on." style={o.li} />
        <Rich k="The big button <b>saves a still</b> of the filtered picture to your photos." style={o.li} />
        <T k="Point it at something moving. A still scene has nothing to trace." style={[o.li, { color: C.muted }]} />
        <View style={{ flexDirection: 'row', gap: 8, marginTop: 6 }}>
          <Btn on onPress={() => dismissCoach()}><T k="Start shooting" /></Btn>
          <Btn tone="ghost" onPress={() => dismissCoach(true)}><T k="Open the guide" /></Btn>
        </View>
      </View>
    </View>
  );
}

/* ---------------- language picker ---------------- */
export function LangPicker({ compact }: { compact?: boolean }) {
  const t = useT();
  const choice = useApp((s) => s.langChoice);
  const [open, setOpen] = useState(false);
  const opts: [string, string][] = [['auto', t('Automatic ({lang})', { lang: LANG_NAMES[deviceLang()] })], ...LANGS];
  const label = opts.find((x) => x[0] === choice)?.[1] || opts[0][1];
  return (
    <>
      <Btn onPress={() => setOpen(true)} style={compact ? { backgroundColor: C.chrome, borderColor: C.hairLit } : { width: '100%' }}
        accessibilityLabel={t('Language')}>
        <Text style={[o.txt, { fontSize: 12 }]}>{label} ▾</Text>
      </Btn>
      <Modal visible={open} transparent animationType="fade" onRequestClose={() => setOpen(false)}>
        <Pressable style={o.modalScrim} onPress={() => setOpen(false)}>
          <View style={o.modalBox}>
            {opts.map(([v, l]) => (
              <Btn key={v} on={v === choice} style={{ marginBottom: 5, alignItems: 'flex-start' }}
                onPress={() => { chooseLang(v); setOpen(false); }}>
                <Text style={o.txt}>{l}</Text>
              </Btn>
            ))}
          </View>
        </Pressable>
      </Modal>
    </>
  );
}

/* ---------------- start screen ---------------- */
function Gate() {
  const show = useApp((s) => s.gate);
  const ins = useSafeAreaInsets();
  if (!show) return null;
  return (
    <View style={o.gate}>
      <View style={[o.langPick, { top: 12 + ins.top, right: 12 + ins.right }]}><LangPicker compact /></View>
      <View>
        <Text style={[o.h1, o.h1Red]}>eltrace</Text>
        <Text style={[o.h1, o.h1Lime]}>eltrace</Text>
        <Text style={o.h1}>eltrace</Text>
      </View>
      <T k="A camera that traces. It works out how things are moving, then stops refreshing the picture — so the motion keeps dragging pixels that should have been replaced. You get the trace of a corrupted video file, live." style={o.gateP} />
      <Btn tone="red" on style={o.start} onPress={() => openGate(true)}><T k="Start camera" style={{ fontSize: 15 }} /></Btn>
      <Btn tone="ghost" style={{ paddingVertical: 11, paddingHorizontal: 20, borderWidth: 0 }} onPress={() => openGate(false)}>
        <T k="Continue without camera" style={{ color: C.muted }} />
      </Btn>
      <T k="Nothing is uploaded. The picture, the clips and the stills never leave this device." style={[o.gateP, { fontSize: 11 }]} />
    </View>
  );
}

export function Overlay() {
  return (
    <>
      <Flash />
      <Hud />
      <Rail />
      <NoCam />
      <Dock />
      <ToastBar />
      <Coach />
      <Gate />
    </>
  );
}

const o = StyleSheet.create({
  txt: { color: C.bone, fontFamily: MONO, fontSize: 13 },
  hud: { position: 'absolute', top: 0, left: 0, right: 0, flexDirection: 'row', alignItems: 'flex-start', gap: 8, paddingBottom: 8 },
  sig: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: 7, paddingTop: 9, minWidth: 0 },
  dot: { width: 7, height: 7, borderRadius: 4, backgroundColor: C.lime },
  sigName: { color: C.bone, fontFamily: MONO, fontSize: 11, fontWeight: '600', flexShrink: 1 },
  sigStat: { color: C.muted, fontFamily: MONO, fontSize: 11 },
  lamp: { width: 38, minHeight: 36, padding: 0, backgroundColor: C.chrome, borderColor: C.hairLit },
  options: { backgroundColor: C.chrome, borderColor: C.hairLit, paddingHorizontal: 12 },
  rail: { position: 'absolute', top: '38%', gap: 6 },
  rbtn: { width: 66, minHeight: 54, paddingVertical: 7, paddingHorizontal: 2, gap: 3, backgroundColor: C.chrome, borderColor: C.hairLit, borderRadius: 3 },
  rlabel: { fontSize: 9.5, color: C.muted, textAlign: 'center', lineHeight: 11 },
  dock: { position: 'absolute', left: 0, right: 0, bottom: 0, backgroundColor: 'rgba(10,10,11,0.55)' },
  transport: { flexDirection: 'row', alignItems: 'center', gap: 8, paddingHorizontal: 12, paddingTop: 6 },
  tcode: { color: C.muted, fontFamily: MONO, fontSize: 11, minWidth: 82 },
  zoomRow: { alignItems: 'center', paddingTop: 4 },
  zoom: { minWidth: 44, minHeight: 44, borderRadius: 22, backgroundColor: C.chrome, borderColor: C.hairLit },
  strip: { gap: 6, paddingVertical: 7, paddingHorizontal: 12 },
  chip: { paddingVertical: 6, paddingHorizontal: 13, minHeight: 32, borderRadius: 999, backgroundColor: C.chrome,
    borderWidth: 1, borderColor: C.hairLit, justifyContent: 'center' },
  chipOn: { borderColor: C.lime, backgroundColor: C.limeWash },
  chipTxt: { color: C.muted, fontFamily: MONO, fontSize: 13 },
  bar: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingTop: 4, paddingBottom: 14 },
  side: { minWidth: 62, alignItems: 'center', gap: 3, padding: 4 },
  sideTxt: { fontSize: 10, color: C.muted },
  shutter: { width: 74, height: 74, borderRadius: 37, borderWidth: 3, borderColor: 'rgba(239,234,225,0.9)', alignItems: 'center', justifyContent: 'center' },
  shutterIn: { width: 54, height: 54, borderRadius: 27, backgroundColor: C.bone },
  nocam: { position: 'absolute', left: 24, right: 90, top: '34%', gap: 12 },
  nocamTxt: { color: C.muted, fontSize: 13 },
  toast: { position: 'absolute', left: 10, right: 10, gap: 8, padding: 12, borderWidth: 1, borderColor: C.hairLit, borderRadius: 4, backgroundColor: C.sheet },
  coachWrap: { position: 'absolute', top: 0, left: 0, right: 0, bottom: 0, backgroundColor: C.scrim, justifyContent: 'center', padding: 18 },
  coach: { backgroundColor: C.sheet, borderColor: C.hairLit, borderWidth: 1, borderRadius: 6, padding: 16, gap: 9 },
  coachH: { fontSize: 15, fontWeight: '600', marginBottom: 4 },
  li: { fontSize: 13, lineHeight: 18 },
  modalScrim: { flex: 1, backgroundColor: C.scrim, justifyContent: 'center', padding: 30 },
  modalBox: { backgroundColor: C.sheet, borderColor: C.hairLit, borderWidth: 1, borderRadius: 6, padding: 10 },
  gate: { position: 'absolute', top: 0, left: 0, right: 0, bottom: 0, backgroundColor: '#1a0605', alignItems: 'center', justifyContent: 'center', gap: 18, padding: 24 },
  langPick: { position: 'absolute' },
  h1: { color: C.bone, fontFamily: MONO, fontSize: 56, fontWeight: '600', letterSpacing: -2.5, lineHeight: 60 },
  h1Red: { position: 'absolute', color: C.red, opacity: 0.85, transform: [{ translateX: -3 }, { translateY: 1 }] },
  h1Lime: { position: 'absolute', color: C.lime, opacity: 0.85, transform: [{ translateX: 3 }, { translateY: -1 }] },
  gateP: { color: C.muted, fontSize: 13, textAlign: 'center', maxWidth: 320 },
  start: { paddingVertical: 15, paddingHorizontal: 30 },
});
