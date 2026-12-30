/**
 * The reader's own list: topics they follow, and when they last opened each topic.
 * Stored only in this browser (localStorage). Nothing is sent anywhere.
 */
import { useSyncExternalStore } from 'react';
import { cleanSettings, type Settings } from '../settings';
import { LIBRARY_KEY as KEY, SETTINGS_KEY } from './keys';
import { APP_VERSION } from './releases';
import { toast } from './toast';

export interface Opened { id: string; at: number }
export interface Library { following: string[]; opened: Opened[] }

const EMPTY: Library = { following: [], opened: [] };
const OPENED_MAX = 200;
let cache: Library | null = null;
const listeners = new Set<() => void>();

/** Keeps what is usable. One bad item doesn't hide the others. */
export function cleanLibrary(v: unknown): Library {
  const { following, opened } = (v && typeof v === 'object' ? v : {}) as Record<string, unknown>;
  return {
    following: Array.isArray(following) ? [...new Set(following.filter((s): s is string => typeof s === 'string'))] : [],
    opened: (Array.isArray(opened) ? opened : [])
      .filter((h) => h && typeof h === 'object' && typeof h.id === 'string')
      .map((h) => ({ id: h.id, at: typeof h.at === 'number' && Number.isFinite(h.at) ? h.at : 0 })),
  };
}

export function readLibrary(): Library {
  if (cache) return cache;
  let raw: string | null = null;
  try { raw = localStorage.getItem(KEY); } catch { /* no storage: this visit only */ }
  try {
    cache = raw ? cleanLibrary(JSON.parse(raw)) : EMPTY;
  } catch {
    // Can't be read: put it aside before anything is saved over it
    try { localStorage.setItem(`${KEY}-unreadable`, raw!); } catch { /* full */ }
    cache = EMPTY;
  }
  return cache;
}

let warned = false;
export function writeLibrary(next: Library) {
  cache = next;
  try { localStorage.setItem(KEY, JSON.stringify(next)); warned = false; } catch {
    if (!warned) toast("This browser wouldn't save that, so your list will only last until you close the page.");
    warned = true;
  }
  listeners.forEach((l) => l());
}

if (typeof window !== 'undefined') {
  window.addEventListener('storage', (e) => {
    if (e.key === KEY || e.key === null) { cache = null; listeners.forEach((l) => l()); }
  });
}

const subscribe = (l: () => void) => { listeners.add(l); return () => { listeners.delete(l); }; };

export function useLibrary(): Library {
  return useSyncExternalStore(subscribe, readLibrary, () => EMPTY);
}

/** Back to how it was, in the same order, with anything added since on top. */
const putBack = (key: keyof Library, old: Library) => () => {
  const now = readLibrary();
  if (key === 'following') writeLibrary({ ...now, following: [...now.following.filter((s) => !old.following.includes(s)), ...old.following] });
  else writeLibrary({ ...now, opened: [...now.opened, ...old.opened.filter((h) => !now.opened.some((n) => n.id === h.id))].slice(0, OPENED_MAX) });
};

export function toggleFollow(id: string, name: string) {
  const lib = readLibrary();
  const had = lib.following.includes(id);
  writeLibrary({ ...lib, following: had ? lib.following.filter((s) => s !== id) : [id, ...lib.following] });
  if (had) toast(`You stopped following ${name}.`, { label: 'Undo', run: putBack('following', lib) });
}

/** Notes that a topic was opened. Returns when it was opened before, or 0. */
export function noteOpened(id: string, now = Date.now()) {
  const lib = readLibrary();
  const before = lib.opened.find((h) => h.id === id)?.at ?? 0;
  writeLibrary({ ...lib, opened: [{ id, at: now }, ...lib.opened.filter((h) => h.id !== id)].slice(0, OPENED_MAX) });
  return before;
}

export function deleteAll(key: keyof Library) {
  const lib = readLibrary();
  if (!lib[key].length) return;
  writeLibrary({ ...lib, [key]: [] });
  toast(key === 'following' ? 'You follow no topics now.' : 'The topics you opened were forgotten.', { label: 'Undo', run: putBack(key, lib) });
}

/* ── Backup ─────────────────────────────────────────────────── */
export const makeBackup = (settings: Settings, now = new Date()) => {
  const library = readLibrary();
  return JSON.stringify({
    app: 'promptuary-top-shelf', version: 1, appVersion: APP_VERSION, createdAt: now.toISOString(),
    counts: { following: library.following.length, opened: library.opened.length },
    settings, library,
  }, null, 2);
};

export interface Backup { library: Library; settings: Settings | null; date: string | null }

const NOT_ONE = "This file isn't a Top Shelf backup. Choose one named promptuary-top-shelf-backup.";
/** Reads a backup, or says in words why the file isn't one. */
export function readBackup(text: string): Backup | string {
  let v: Record<string, unknown>;
  try { v = JSON.parse(text); } catch { return NOT_ONE; }
  if (!v || typeof v !== 'object') return NOT_ONE;
  if (v.app !== undefined && v.app !== 'promptuary-top-shelf') return 'This backup is from another app. Choose one from Top Shelf.';
  if (!v.library || typeof v.library !== 'object') return NOT_ONE;
  if (typeof v.version === 'number' && v.version > 1) return 'This backup was made by a newer version of Top Shelf. Reload the page, then try again.';
  const date = v.createdAt;
  return {
    library: cleanLibrary(v.library),
    settings: v.settings && typeof v.settings === 'object' ? cleanSettings(v.settings) : null,
    date: typeof date === 'string' && !Number.isNaN(Date.parse(date)) ? date : null,
  };
}

/** Adds a backup to what is here. Nothing is removed, and the newest visit is kept. */
export function mergeLibrary(here: Library, other: Library): Library {
  const opened = new Map(here.opened.map((h) => [h.id, h.at]));
  for (const h of other.opened) opened.set(h.id, Math.max(h.at, opened.get(h.id) ?? 0));
  return {
    following: [...here.following, ...other.following.filter((s) => !here.following.includes(s))],
    opened: [...opened].map(([id, at]) => ({ id, at })).sort((a, b) => b.at - a.at).slice(0, OPENED_MAX),
  };
}

/** What the reader's own data takes up here, in characters. */
export function spaceUsed() {
  try {
    return [KEY, `${KEY}-unreadable`, SETTINGS_KEY].reduce((n, k) => n + (localStorage.getItem(k)?.length ?? 0), 0);
  } catch { return 0; }
}
