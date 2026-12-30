/**
 * Reader settings. Everything is stored in this browser only (localStorage).
 * The pre-paint script in index.html applies the same classes before React
 * loads, so keep the key names and the class names in sync with it.
 */
import { SETTINGS_KEY } from './lib/keys';

export type ThemeId = 'light' | 'dark' | 'sepia';
/** `system` is Light or Dark, whichever the device uses. */
export type ThemeChoice = ThemeId | 'system';
export type Tri = 'system' | 'on' | 'off';

export interface Settings {
  theme: ThemeChoice;
  highContrast: Tri;
  reduceMotion: Tri;
  reduceTransparency: Tri;
  /** How many topics the shelf shows at first. */
  show: 100 | 200 | 500 | 1000;
  showHeadlines: boolean;
  rememberHistory: boolean;
}

export const DEFAULTS: Settings = {
  theme: 'system',
  highContrast: 'system',
  reduceMotion: 'system',
  reduceTransparency: 'system',
  show: 100,
  showHeadlines: true,
  rememberHistory: true,
};

export interface ThemeDef { id: ThemeId; label: string; dark: boolean; swatch: [string, string, string] }
/** Swatches are previews only; the real values live in index.css. */
export const THEMES: ThemeDef[] = [
  { id: 'light', label: 'Light', dark: false, swatch: ['#F4F3FA', '#FFFFFF', '#FEAA02'] },
  { id: 'dark', label: 'Dark', dark: true, swatch: ['#0E0C1A', '#16142A', '#9D7BFF'] },
  { id: 'sepia', label: 'Sepia', dark: false, swatch: ['#F3ECDC', '#FBF7EE', '#8A5300'] },
];
export const themeById = (id: string) => THEMES.find((t) => t.id === id) ?? THEMES[0];

const oneOf = <T,>(v: unknown, list: readonly T[], otherwise: T) => (list.includes(v as T) ? (v as T) : otherwise);
const bool = (v: unknown, otherwise: boolean) => (typeof v === 'boolean' ? v : otherwise);
const TRI = ['system', 'on', 'off'] as const;

/** Any object to complete, valid settings. Whatever is missing or unknown gets its default. */
export function cleanSettings(raw: unknown): Settings {
  const s = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>;
  const d = DEFAULTS;
  return {
    theme: oneOf(s.theme, ['system' as const, ...THEMES.map((t) => t.id)], d.theme),
    highContrast: oneOf(s.highContrast, TRI, d.highContrast),
    reduceMotion: oneOf(s.reduceMotion, TRI, d.reduceMotion),
    reduceTransparency: oneOf(s.reduceTransparency, TRI, d.reduceTransparency),
    show: oneOf(s.show, [100, 200, 500, 1000] as const, d.show),
    showHeadlines: bool(s.showHeadlines, d.showHeadlines),
    rememberHistory: bool(s.rememberHistory, d.rememberHistory),
  };
}

export function loadSettings(): Settings {
  try {
    const raw = localStorage.getItem(SETTINGS_KEY);
    if (raw) return cleanSettings(JSON.parse(raw));
  } catch { /* private mode or bad JSON: defaults */ }
  return DEFAULTS;
}

export function saveSettings(s: Settings) {
  try { localStorage.setItem(SETTINGS_KEY, JSON.stringify(s)); } catch { /* private mode: this visit only */ }
}

const mq = (q: string) => typeof matchMedia === 'function' && matchMedia(q).matches;
export const resolveTri = (v: Tri, query: string) => (v === 'system' ? mq(query) : v === 'on');

/** The theme on screen now. */
export const activeTheme = (s: Pick<Settings, 'theme'>) => themeById(s.theme === 'system' ? (mq('(prefers-color-scheme: dark)') ? 'dark' : 'light') : s.theme);

/** Put the theme and accessibility classes on <html>. */
export function applySettings(s: Settings) {
  const root = document.documentElement;
  const theme = activeTheme(s);
  root.dataset.theme = theme.id;
  root.classList.toggle('dark', theme.dark);
  root.classList.toggle('high-contrast', resolveTri(s.highContrast, '(prefers-contrast: more)'));
  root.classList.toggle('reduce-motion', resolveTri(s.reduceMotion, '(prefers-reduced-motion: reduce)'));
  root.classList.toggle('reduce-transparency', resolveTri(s.reduceTransparency, '(prefers-reduced-transparency: reduce)'));
  root.style.colorScheme = theme.dark ? 'dark' : 'light';
  requestAnimationFrame(() => {
    const meta = document.querySelector('meta[name="theme-color"]');
    if (meta) meta.setAttribute('content', getComputedStyle(document.body).backgroundColor);
  });
}
