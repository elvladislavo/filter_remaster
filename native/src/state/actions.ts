/* Everything a control can do, in one place, as in the web app: one writer
   for every parameter, so presets and the panel cannot drift apart. */
import AsyncStorage from '@react-native-async-storage/async-storage';
import * as Clipboard from 'expo-clipboard';
import * as Haptics from 'expo-haptics';
import { Linking } from 'react-native';
import type { Engine } from '../engine/Engine';
import { BYNAME, DEFAULTS, MAX_STAGES, Params, ROWS, stackConfig } from '../engine/params';
import { deviceLang, LANG_NAMES, setLang, tr } from '../i18n';
import { store, Label, Tab } from './store';

/* the engine lives in the GL view; actions reach it through here */
let engine: Engine | null = null;
export function attachEngine(e: Engine | null) { engine = e; }
export function getEngine() { return engine; }

/* ---------------- parameters ---------------- */
export function setParam(k: string, v: any, custom = true) {
  const row = ROWS[k];
  if (!row) return;
  let val: any;
  if (row.type === 'toggle') val = !!v;
  else if (row.type === 'select') val = String(v);
  else { val = parseFloat(v); if (isNaN(val)) return; }
  store.set((s) => ({ P: { ...s.P, [k]: val } }));
  if (custom) markCustom();
}
function applyConfig(cfg: Params, base?: Params) {
  const P = { ...(base || store.get().P) };
  for (const k in cfg) if (ROWS[k]) P[k] = cfg[k];
  return P;
}
export function markCustom() {
  const s = store.get();
  if (s.activePreset === null && s.plabel.key === 'custom') return;
  store.set({ activePreset: null, plabel: { key: 'custom' } });
}

/* ---------------- filters and stacking ---------------- */
export function useStack(names: string[]) {
  const stack = names.filter((n) => n !== 'Off' && BYNAME[n]);
  const P = applyConfig(stack.length ? stackConfig(stack) : BYNAME.Off.cfg, { ...DEFAULTS });
  const label: Label = { key: '{a}', vars: { a: (stack.length ? stack : ['Off']).map((n) => ({ t: n })) } };
  store.set({ stack, P, activePreset: stack.length ? null : 'Off', plabel: label });
  engine?.clearBuffers();
}
/* tap adds a filter to what is on, tap again takes it off; 0 clears the lot */
export function toggleFilter(name: string) {
  if (name === 'Off') return useStack([]);
  const stack = store.get().stack;
  const i = stack.indexOf(name);
  const next = stack.slice();
  if (i >= 0) next.splice(i, 1);
  else {
    /* up to three motion filters chain; a fourth pushes out the oldest. Layers always stay */
    if (!BYNAME[name].overlay) {
      const movers = next.filter((n) => !BYNAME[n].overlay);
      if (movers.length >= MAX_STAGES) next.splice(next.indexOf(movers[0]), 1);
    }
    next.push(name);
  }
  useStack(next);
}
export function stripTap(name: string) {
  Haptics.selectionAsync().catch(() => {});
  if (store.get().stackMode) toggleFilter(name); else useStack([name]);
}
/* a saved preset or a link: one whole configuration, not part of a stack */
export function usePreset(name: string, cfg: Params) {
  if (cfg.__stack && cfg.__stack.length) {
    useStack(cfg.__stack);
    store.set({ P: applyConfig(cfg), activePreset: name, plabel: { key: '{a}', vars: { a: name } } });
    return;
  }
  store.set({ P: applyConfig(cfg, { ...DEFAULTS }), activePreset: name, stack: [], plabel: { key: '{a}', vars: { a: name } } });
  engine?.clearBuffers();
}
export function resetAll() {
  store.set({ P: { ...DEFAULTS }, activePreset: null, stack: [], plabel: { key: 'defaults' } });
  engine?.clearBuffers();
}

/* ---------------- freeze / burst / clear / photo ---------------- */
export function doFreeze() { Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium).catch(() => {}); engine?.toggleFreeze(); }
export function doBurst() { Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Heavy).catch(() => {}); engine?.doBurst(store.get().P); }
export function doClear() { Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => {}); engine?.doClear(); }

/* the GL view takes the picture on the next frame and calls back */
let shotWanted = false;
export function doShot() { shotWanted = true; store.set((s) => ({ flash: s.flash + 1 })); Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => {}); }
export function takeShotRequest() { const w = shotWanted; shotWanted = false; return w; }

/* ---------------- zoom ---------------- */
export const ZOOM_MAX = 5;
export function setZoom(z: number) {
  store.set({ zoom: Math.min(ZOOM_MAX, Math.max(1, Math.round(z * 10) / 10)) });
}
export function cycleZoom() { const z = store.get().zoom; setZoom(z < 2 ? 2 : z < 3 ? 3 : 1); }

/* ---------------- sources ---------------- */
export function useDemo() {
  engine?.newSource();
  store.set({ mode: 'demo', fileUri: null, torch: false,
    srcNote: { key: 'No camera keeps the screen dark until you start the camera or open a file.' } });
  engine?.clearBuffers();
}
export function useCamera(facing?: 'back' | 'front') {
  const f = facing || store.get().facing;
  engine?.newSource();
  store.set({ mode: 'cam', facing: f, fileUri: null, torch: false, mirror: f === 'front' ? 1 : 0, toast: null });
}
export function flipCamera() {
  const f = store.get().facing === 'front' ? 'back' : 'front';
  if (store.get().mode === 'cam') useCamera(f);
  else store.set({ facing: f, srcNote: { key: f === 'front' ? 'The next camera start will use the front lens.' : 'The next camera start will use the rear lens.' } });
}
export function useFile(uri: string, name: string) {
  engine?.newSource();
  store.set({ mode: 'file', fileUri: uri, fileName: name.length > 22 ? name.slice(0, 20) + '…' : name,
    filePaused: false, fileTime: 0, fileDuration: 0, torch: false, mirror: 0,
    srcNote: { key: 'Scrub and speed sit under Video file playback. Nothing is uploaded anywhere.' } });
}
export function cameraFailed(why: string) {
  showToast(why, tr('Try again'), () => useCamera());
  if (store.get().mode === 'cam') useDemo();
}

/* ---------------- sheet, toast, intro ---------------- */
export function setSheet(open: boolean, tab?: Tab) { store.set(tab ? { sheet: open, tab } : { sheet: open }); }
export function showToast(msg: string, actionLabel?: string, run?: () => void) {
  store.set({ toast: { msg, action: actionLabel && run ? { label: actionLabel, run } : undefined } });
}
export function hideToast() { store.set({ toast: null }); }

const SEEN = 'eltrace.seen.v1';
export async function openGate(withCamera: boolean) {
  let seen = false;
  try { seen = (await AsyncStorage.getItem(SEEN)) === '1'; } catch {}
  store.set({ gate: false, coach: !seen });
  if (withCamera) useCamera(); else useDemo();
}
export function dismissCoach(openGuide = false) {
  store.set({ coach: false });
  AsyncStorage.setItem(SEEN, '1').catch(() => {});
  if (openGuide) setSheet(true, 'help');
}

/* ---------------- language ---------------- */
const LANG_KEY = 'eltrace.lang.v1';
export function chooseLang(choice: string) {
  const lang = choice !== 'auto' && LANG_NAMES[choice] ? choice : deviceLang();
  setLang(lang);
  store.set({ langChoice: choice, lang });
  AsyncStorage.setItem(LANG_KEY, choice).catch(() => {});
}

/* ---------------- your own filters ---------------- */
const STORE_KEY = 'eltrace.presets.v1';
export type Presets = Record<string, Params>;
let presets: Presets = {};
const presetListeners = new Set<() => void>();
export function getPresets() { return presets; }
export function subscribePresets(l: () => void) { presetListeners.add(l); return () => { presetListeners.delete(l); }; }
function writePresets(next: Presets) {
  presets = next;
  presetListeners.forEach((l) => l());
  AsyncStorage.setItem(STORE_KEY, JSON.stringify(presets)).catch(() => {});
}
export function savePreset(rawName: string): string {
  const s = store.get();
  const name = rawName.trim() || tr('Filter {n}', { n: Object.keys(presets).length + 1 });
  const snap: Params = { ...s.P };
  if (s.stack.length > 1) snap.__stack = s.stack.slice();
  writePresets({ ...presets, [name]: snap });
  store.set({ activePreset: name, stack: [], plabel: { key: '{a}', vars: { a: name } } });
  return name;
}
export function deletePreset(name: string) { const o = { ...presets }; delete o[name]; writePresets(o); }

/* a link carries every setting, in the web app's own #c= format, so a link
   copied here also opens in the browser version and the other way round */
export function settingsLink(): string {
  const s = store.get();
  const snap: Params = { ...s.P };
  if (s.stack.length > 1) snap.__stack = s.stack.slice();
  return 'eltrace://open#c=' + encodeURIComponent(JSON.stringify(snap));
}
export async function copyLink() { await Clipboard.setStringAsync(settingsLink()); }
export function openLink(url: string | null | undefined) {
  if (!url) return;
  const m = /[#&?]c=([^&]+)/.exec(url);
  if (!m) return;
  try {
    const cfg = JSON.parse(decodeURIComponent(m[1]));
    if (cfg.__stack && cfg.__stack.length) useStack(cfg.__stack);
    store.set({ P: applyConfig(cfg), activePreset: null, plabel: { key: 'from link' } });
    if (!(cfg.__stack && cfg.__stack.length)) store.set({ stack: [] });
  } catch {}
}

/* ---------------- boot ---------------- */
export async function boot() {
  try {
    const choice = (await AsyncStorage.getItem(LANG_KEY)) || 'auto';
    chooseLang(choice);
  } catch { chooseLang('auto'); }
  try {
    const raw = await AsyncStorage.getItem(STORE_KEY);
    presets = raw ? JSON.parse(raw) || {} : {};
    presetListeners.forEach((l) => l());
  } catch {}
  /* open on Trace, the filter the app is named for */
  useStack(['Trace']);
  try { openLink(await Linking.getInitialURL()); } catch {}
  Linking.addEventListener('url', (e) => openLink(e.url));
}
