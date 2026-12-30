import { beforeEach, describe, expect, it, vi } from 'vitest';
import pkg from '../../package.json';
import { DEFAULTS, cleanSettings } from '../settings';
import { RELEASES } from './releases';

const KEY = 'promptuary-top-shelf:library';
let store: Map<string, string>;
let full = false;
beforeEach(() => {
  store = new Map();
  full = false;
  vi.resetModules();
  vi.stubGlobal('localStorage', {
    getItem: (k: string) => store.get(k) ?? null,
    setItem: (k: string, v: string) => { if (full) throw new Error('full'); store.set(k, v); },
  });
});
const fresh = async () => ({ ...(await import('./library')), toast: await import('./toast') });
const following = () => JSON.parse(store.get(KEY)!).following;
// Exactly what 0.1.0 writes
const OLD = { following: ['b', 'a'], opened: [{ id: 'a', at: 1000 }] };

describe('the library', () => {
  it('opens what was saved, and leaves out only what is broken', async () => {
    store.set(KEY, JSON.stringify({ following: ['b', 7, 'a', 'a'], opened: [...OLD.opened, null, { id: 'c' }] }));
    const { readLibrary } = await fresh();
    expect(readLibrary()).toEqual({ following: ['b', 'a'], opened: [...OLD.opened, { id: 'c', at: 0 }] });
  });
  it('puts an unreadable library aside before saving over it', async () => {
    store.set(KEY, '{half');
    const { toggleFollow } = await fresh();
    toggleFollow('x', 'X');
    expect(store.get(`${KEY}-unreadable`)).toBe('{half');
    expect(following()).toEqual(['x']);
  });
  it('keeps the list on screen when the browser is full', async () => {
    full = true;
    const { toggleFollow, readLibrary } = await fresh();
    toggleFollow('x', 'X');
    expect(readLibrary().following).toEqual(['x']);
  });
  it('undoes a removal in the same place, keeping what was followed since', async () => {
    store.set(KEY, JSON.stringify({ following: ['c', 'b', 'a'], opened: [] }));
    vi.doMock('./toast', () => ({ toast: vi.fn() }));
    const lib = await fresh();
    lib.toggleFollow('b', 'B');
    expect(following()).toEqual(['c', 'a']);
    const undo = vi.mocked(lib.toast.toast).mock.calls[0][1]!.run;
    lib.toggleFollow('new', 'New');
    undo();
    expect(following()).toEqual(['new', 'c', 'b', 'a']);
    vi.doUnmock('./toast');
  });
  it('says when a topic was opened before, and keeps the newest visit first', async () => {
    store.set(KEY, JSON.stringify(OLD));
    const { noteOpened, readLibrary } = await fresh();
    expect(noteOpened('b', 2000)).toBe(0);
    expect(noteOpened('a', 3000)).toBe(1000);
    expect(readLibrary().opened).toEqual([{ id: 'a', at: 3000 }, { id: 'b', at: 2000 }]);
  });
});

describe('backups', () => {
  it('back up, empty browser, restore: the same data', async () => {
    store.set(KEY, JSON.stringify(OLD));
    const settings = { ...DEFAULTS, theme: 'sepia' as const };
    const text = (await fresh()).makeBackup(settings, new Date('2026-12-30T10:00:00Z'));
    store.clear();
    vi.resetModules();
    const { readBackup, mergeLibrary, readLibrary } = await fresh();
    const b = readBackup(text);
    if (typeof b === 'string') throw new Error(b);
    expect(mergeLibrary(readLibrary(), b.library)).toEqual(OLD);
    expect(b.settings).toEqual(settings);
    expect(JSON.parse(text)).toMatchObject({ app: 'promptuary-top-shelf', version: 1, counts: { following: 2, opened: 1 } });
  });
  it('says why a file is refused', async () => {
    const { readBackup } = await fresh();
    for (const bad of ['hello', 'null', '{}']) expect(readBackup(bad)).toMatch(/isn't a Top Shelf backup/);
    expect(readBackup('{"app":"promptuary-notes","library":{}}')).toMatch(/another app/);
    expect(readBackup('{"app":"promptuary-top-shelf","version":2,"library":{}}')).toMatch(/newer version/);
  });
  it('merges without removing anything', async () => {
    const { mergeLibrary } = await fresh();
    expect(mergeLibrary({ following: ['z', 'a'], opened: [{ id: 'a', at: 5 }] }, OLD)).toEqual({ following: ['z', 'a', 'b'], opened: [{ id: 'a', at: 1000 }] });
  });
});

it('keeps every valid setting and replaces the rest with defaults', () => {
  expect(cleanSettings({ theme: 'light', colour: 'nope', show: 300, showHeadlines: false })).toEqual({ ...DEFAULTS, theme: 'light', showHeadlines: false });
  expect(cleanSettings(null)).toEqual(DEFAULTS);
});

it('has release notes in order, four at most, and one version number', () => {
  const n = (v: string) => v.split('.').reduce((a, x) => a * 1000 + Number(x), 0);
  RELEASES.forEach((r, i) => {
    expect(r.notes.length).toBeLessThanOrEqual(4);
    if (i) expect(n(r.version)).toBeLessThan(n(RELEASES[i - 1].version));
  });
  expect(pkg.version).toBe(RELEASES[0].version);
});
