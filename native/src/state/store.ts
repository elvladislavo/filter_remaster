/* One small store for the whole app. React reads it through useApp(); the
   render loop reads it directly each frame, so a slider never waits on a render. */
import { useSyncExternalStore } from 'react';
import { DEFAULTS, Params } from '../engine/params';
import type { SourceMode } from '../engine/Engine';
import type { Vars } from '../i18n';

export type Label = { key: string; vars?: Vars };
export type Toast = { msg: string; action?: { label: string; run: () => void } } | null;
export type Tab = 'help' | 'pre' | 'mosh' | 'fx' | 'src';

export type AppState = {
  P: Params;
  stack: string[];
  activePreset: string | null;
  plabel: Label;
  stackMode: boolean;

  frozen: boolean;
  mode: SourceMode;
  facing: 'back' | 'front';
  torch: boolean;
  hasTorch: boolean;
  zoom: number;
  zoomHw: { min: number; max: number } | null;

  fileUri: string | null;
  fileName: string;
  filePaused: boolean;
  fileTime: number;
  fileDuration: number;
  seekTo: number | null;
  rate: number;
  mirror: number;

  maxDim: number;
  fastMotion: boolean;

  gate: boolean;
  coach: boolean;
  sheet: boolean;
  tab: Tab;
  toast: Toast;
  flash: number;

  srcNote: Label;
  perf: string;
  fps: number;

  langChoice: string; // 'auto' or a code
  lang: string;       // what is in use
};

export const initialState: AppState = {
  P: { ...DEFAULTS },
  stack: [],
  activePreset: null,
  plabel: { key: 'custom' },
  stackMode: false,

  frozen: false,
  mode: 'demo',
  facing: 'back',
  torch: false,
  hasTorch: false,
  zoom: 1,
  zoomHw: null,

  fileUri: null,
  fileName: '',
  filePaused: false,
  fileTime: 0,
  fileDuration: 0,
  seekTo: null,
  rate: 1,
  mirror: 0,

  maxDim: 720,
  fastMotion: true,

  gate: true,
  coach: false,
  sheet: false,
  tab: 'help',
  toast: null,
  flash: 0,

  srcNote: { key: 'No camera keeps the screen dark until you start the camera or open a file.' },
  perf: '—',
  fps: 0,

  langChoice: 'auto',
  lang: 'en',
};

type Listener = () => void;
let state: AppState = initialState;
const listeners = new Set<Listener>();

export const store = {
  get: () => state,
  set(patch: Partial<AppState> | ((s: AppState) => Partial<AppState>)) {
    const p = typeof patch === 'function' ? patch(state) : patch;
    state = { ...state, ...p };
    listeners.forEach((l) => l());
  },
  subscribe(l: Listener) { listeners.add(l); return () => { listeners.delete(l); }; },
};

export function useApp<T>(sel: (s: AppState) => T): T {
  return useSyncExternalStore(store.subscribe, () => sel(state));
}
