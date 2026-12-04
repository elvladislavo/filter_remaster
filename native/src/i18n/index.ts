/* Translations, unchanged from the web app: the key is the English text
   (with <b> kept inline), and anything missing falls back to English. */
import { getLocales } from 'expo-localization';
import STRINGS from './strings.json';

const I18N = STRINGS as Record<string, Record<string, string>>;

export const LANGS: [string, string][] = [
  ['en', 'English'], ['pl', 'Polski'], ['uk', 'Українська'],
  ['be', 'Беларуская'], ['ru', 'Русский'],
  ['de', 'Deutsch'], ['fr', 'Français'], ['es', 'Español'], ['it', 'Italiano'], ['pt', 'Português'],
  ['zh', '中文'], ['ja', '日本語'],
];
export const LANG_NAMES: Record<string, string> = {};
LANGS.forEach((l) => { LANG_NAMES[l[0]] = l[1]; });

/* a value that is itself translatable is written {t:'English'} */
export type TVal = string | number | { t: string } | TVal[];
export type Vars = Record<string, TVal>;

let LANG = 'en';
export function setLang(code: string) { LANG = LANG_NAMES[code] ? code : 'en'; }
export function getLang() { return LANG; }

export function deviceLang(): string {
  try {
    for (const l of getLocales()) {
      let p = String(l.languageCode || '').toLowerCase();
      if (p === 'ua') p = 'uk';
      if (p === 'by') p = 'be';
      if (LANG_NAMES[p]) return p;
    }
  } catch {}
  return 'en';
}

function tv(v: TVal): string {
  if (Array.isArray(v)) return v.map(tv).join(' + ');
  if (v && typeof v === 'object' && 't' in v) return tr(v.t);
  return String(v);
}

export function tr(key: string, vars?: Vars): string {
  let s = key;
  /* a pure template such as '{n} {name}' has no words of its own to translate */
  if (LANG !== 'en' && /[A-Za-z]/.test(key.replace(/\{\w+\}/g, ''))) {
    const d = I18N[LANG];
    if (d && Object.prototype.hasOwnProperty.call(d, key)) s = d[key];
  }
  if (vars) {
    s = s.replace(/\{(\w+)\}/g, (m, k) => {
      const v = vars[k];
      if (v === undefined || v === null) return m;
      return tv(v);
    });
  }
  return s;
}
