import { useEffect, useRef, useState } from 'react';
import { first, meta } from 'virtual:shelf';
import { fold, wordsOf } from '../lib/platform';
import type { Day, Group, Level, SearchFile, SkillsFile, Today, Topic, TopicFile } from './types';

export { first, meta };
export const GROUPS = meta.groups;
const byId = new Map(GROUPS.map((g) => [g.id, g]));
export const groupOf = (t: { group: string }): Group => byId.get(t.group)!;

/** What the chips above the cards choose from: skills first, then the kinds of topics. */
export const KINDS: Group[] = [{ id: 'skills', label: 'Skills to know', facet: 'amber' }, ...GROUPS];
export const isKind = (t: Topic, kind: string) => (kind === 'skills' ? !!t.skill : t.group === kind);
export const LEVELS: Record<Level, { label: string; note: string }> = { base: { label: 'Basics', note: 'Everything else builds on it' }, now: { label: 'Use now', note: 'In daily use where people build with AI' }, new: { label: 'New', note: 'Young, and worth an hour' } };

const kept = new Map<string, Promise<unknown>>();
/** Asks once per visit. One that failed is asked again next time. */
function load<T>(path: string): Promise<T> {
  if (!kept.has(path)) {
    const answer = fetch(path).then((r) => { if (!r.ok) throw new Error(`${r.status} ${path}`); return r.json(); });
    answer.catch(() => kept.delete(path));
    kept.set(path, answer);
  }
  return kept.get(path) as Promise<T>;
}
export const loadToday = () => load<Today>('/data/today.json');
export const loadDay = (day: string) => load<Day>(`/data/days/${day}.json`);
export const loadTopic = (id: string) => load<TopicFile>(`/data/topics/${encodeURIComponent(id)}.json`);
export const loadSkills = () => load<SkillsFile>('/data/skills.json');
export const loadSearch = () => load<SearchFile>('/data/search.json');
export interface Loaded<T> { data: T | null; failed: boolean }
/** What a promise gives, or that it failed. `key` says when it's another question; null asks for nothing yet. */
export function useLoaded<T>(key: string | null, ask: () => Promise<T>): Loaded<T> {
  const [state, setState] = useState<Loaded<T> & { key: string | null }>({ key: null, data: null, failed: false });
  const latest = useRef(ask);
  useEffect(() => { latest.current = ask; });
  useEffect(() => {
    if (key === null) return;
    let here = true;
    latest.current().then((data) => { if (here) setState({ key, data, failed: false }); }, () => { if (here) setState({ key, data: null, failed: true }); });
    return () => { here = false; };
  }, [key]);
  return state.key === key ? state : { data: null, failed: false };
}

/** A past day in the same shape as today, so the same cards show it. */
export function topicsOn(day: Day, today: Topic[]): Topic[] {
  const known = new Map(today.map((t) => [t.id, t]));
  return day.topics.flatMap(([id, score, stories, sites, before, top], i) => {
    const t = known.get(id);
    return t ? [{ ...t, rank: i + 1, score, stories, sites, before, top, spark: [], weekAgo: 0 }] : [];
  });
}

export function searchTopics(topics: Topic[], query: string) {
  const words = wordsOf(query);
  if (!words.length) return topics;
  // The very name first, then names with every word in them, then the rest: each in the order they stand in
  const starts = (t: Topic) => { const n = fold(t.name); return Number(n === words.join(' ')) * 2 + Number(words.every((w) => n.includes(w))); };
  return topics.filter((t) => { const all = fold(`${t.name} ${groupOf(t).label} ${t.blurb}`); return words.every((w) => all.includes(w)); })
    .map((t, i) => ({ t, i, s: starts(t) })).sort((a, b) => b.s - a.s || a.i - b.i).map((x) => x.t);
}

/** What a search box finds in names and texts: every word has to be there. Those with every word in their name come first, then in the order they stand in. */
export function find<T>(list: T[], query: string, name: (x: T) => string, more: (x: T) => string, max: number): { found: T[]; total: number } {
  const words = wordsOf(query);
  if (!words.length) return { found: [], total: 0 };
  const hits = list.flatMap((x) => { const n = fold(name(x)); return words.every((w) => n.includes(w) || fold(more(x)).includes(w)) ? [{ x, s: Number(words.every((w) => n.includes(w))) }] : []; });
  return { found: hits.sort((a, b) => b.s - a.s).slice(0, max).map((h) => h.x), total: hits.length };
}

/* ── When a topic was in buzz ─────────────────────────────── */
const monthName = (m: string, year = true) => new Date(`${m}-15T12:00:00Z`).toLocaleDateString('en-GB', { month: 'short', ...(year && { year: 'numeric' }), timeZone: 'UTC' });
export const LOUD = 6;
/** "In buzz now", "Most buzz Feb to Apr 2025" or "In buzz all along". */
export function whenBuzzing(levels: string): { text: string; now: boolean } {
  const l = [...levels].map(Number), last = l.length - 1, top = Math.max(...l);
  if (!top) return { text: 'Not much yet', now: false };
  const now = Math.max(l[last], l[last - 1]) >= LOUD, loud = l.filter((x) => x >= 5).length;
  if (loud >= l.length * 0.6) return { text: 'In buzz all along', now };
  const peak = l.lastIndexOf(top);
  let a = peak, b = peak;
  while (a > 0 && l[a - 1] >= LOUD) a--;
  while (b < last && l[b + 1] >= LOUD) b++;
  if (b >= last - 1) return { text: a < last - 1 ? `In buzz since ${monthName(meta.months[a])}` : 'In buzz now', now: true };
  const [from, to] = [meta.months[a], meta.months[b]];
  return { text: `${now ? 'In buzz now, and most' : 'Most buzz'} ${from === to ? `in ${monthName(from)}` : `${monthName(from, from.slice(0, 4) !== to.slice(0, 4))} to ${monthName(to)}`}`, now };
}
export const monthLong = (m: string) => new Date(`${m}-15T12:00:00Z`).toLocaleDateString('en-GB', { month: 'long', year: 'numeric', timeZone: 'UTC' });

const DATE = { timeZone: 'UTC' } as const;
const noon = (day: string) => new Date(`${day}T12:00:00Z`);
export const fmtDay = (day: string, o: Intl.DateTimeFormatOptions = { day: 'numeric', month: 'long', year: 'numeric' }) => noon(day).toLocaleDateString('en-GB', { ...o, ...DATE });
export const count = (n: number, one: string, many = `${one}s`) => `${n.toLocaleString('en-GB')} ${n === 1 ? one : many}`;
