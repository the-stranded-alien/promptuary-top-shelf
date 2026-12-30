import { useEffect, useRef, useState } from 'react';
import { first, meta } from 'virtual:shelf';
import { fold, wordsOf } from '../lib/platform';
import type { Day, Group, Today, Topic, TopicFile } from './types';

export { first, meta };
export const GROUPS = meta.groups;
const byId = new Map(GROUPS.map((g) => [g.id, g]));
export const groupOf = (t: { group: string }): Group => byId.get(t.group)!;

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
  const starts = (t: Topic) => Number(fold(t.name).startsWith(words[0])) * 2 + Number(words.every((w) => fold(t.name).includes(w)));
  return topics.filter((t) => { const all = fold(`${t.name} ${groupOf(t).label} ${t.blurb}`); return words.every((w) => all.includes(w)); })
    .map((t, i) => ({ t, i, s: starts(t) })).sort((a, b) => b.s - a.s || a.i - b.i).map((x) => x.t);
}

const DATE = { timeZone: 'UTC' } as const;
const noon = (day: string) => new Date(`${day}T12:00:00Z`);
export const fmtDay = (day: string, o: Intl.DateTimeFormatOptions = { day: 'numeric', month: 'long', year: 'numeric' }) => noon(day).toLocaleDateString('en-GB', { ...o, ...DATE });
export const count = (n: number, one: string, many = `${one}s`) => `${n.toLocaleString('en-GB')} ${n === 1 ? one : many}`;
