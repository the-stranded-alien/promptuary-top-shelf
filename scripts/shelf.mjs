/** The shelf on disk: data/items/<day>.jsonl has the stories, data/days/<day>.json the ranking of that morning. */
import { existsSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { addDays, dayIn, heatOf, makeMatcher, mergeStories, rank, topStory } from './core.mjs';
import { GROUPS, loadTopics } from './catalogue.mjs';

export const config = JSON.parse(readFileSync('config/sources.json', 'utf8'));
const ITEMS = 'data/items', DAYS = 'data/days';
export const dayOf = (time) => dayIn(time, config.timezone);
export const topics = loadTopics();
export const match = makeMatcher(topics);
const weights = new Map(topics.map((t) => [t.id, GROUPS.find((g) => g.id === t.group).weight]));
export const weightOf = (id) => weights.get(id);

const names = (dir, end) => (existsSync(dir) ? readdirSync(dir).filter((f) => f.endsWith(end)).map((f) => f.slice(0, -end.length)).sort() : []);
export const listDays = () => names(DAYS, '.json');
export const listItemDays = () => names(ITEMS, '.jsonl');
export const readDay = (day) => JSON.parse(readFileSync(`${DAYS}/${day}.json`, 'utf8'));
const readItems = (day) => { const f = `${ITEMS}/${day}.jsonl`; return existsSync(f) ? readFileSync(f, 'utf8').split('\n').filter(Boolean).map((l) => JSON.parse(l)) : []; };

/** Adds stories to their days. One that's there already gets its newest votes. Returns how many are new. */
export function store(stories) {
  const by = new Map();
  // What no topic covers is only kept when it was big, for topics that are added later
  for (const s of stories) if (heatOf(s) >= 5 || match(s.title).length) { const d = dayOf(s.at); if (!by.has(d)) by.set(d, []); by.get(d).push(s); }
  mkdirSync(ITEMS, { recursive: true });
  let added = 0;
  for (const [day, list] of by) {
    const had = readItems(day), all = mergeStories([...had, ...list]).sort((a, b) => (a.at < b.at ? 1 : a.at > b.at ? -1 : a.url < b.url ? -1 : 1));
    added += all.length - had.length;
    writeFileSync(`${ITEMS}/${day}.jsonl`, all.map((s) => JSON.stringify(s)).join('\n') + '\n');
  }
  return added;
}

/** Stories since a day, each with the topics it's about. */
export function loadStories(since = '0000') {
  return mergeStories(listItemDays().filter((d) => d >= since).flatMap(readItems)).map((s) => ({ ...s, topics: match(s.title) }));
}

/** Ranks one day as it was at `now`, and writes it down. The hundred at the top keep the headline that explains them. */
export function rankDay(day, now, stories) {
  const at = new Date(now).toISOString(), known = stories.filter((s) => s.at <= at && s.at >= new Date(now - 29 * 864e5).toISOString());
  const by = new Map();
  for (const s of known) for (const id of s.topics) { if (!by.has(id)) by.set(id, []); by.get(id).push(s); }
  const told = new Set();
  const rows = rank(known, now, weightOf).map((t) => {
    // A story that already stands on a card above gives way to the topic's next best, if it has one
    const own = t.rank <= 100 ? by.get(t.id) : [];
    const s = topStory(own.filter((x) => !told.has(x.url)), now) ?? topStory(own, now);
    if (s) told.add(s.url);
    return [t.id, t.score, t.stories, t.sites, ...(s ? [{ title: s.title, url: s.url, at: s.at }] : [])];
  });
  mkdirSync(DAYS, { recursive: true });
  // One topic a line, so a change of rank reads well in git
  writeFileSync(`${DAYS}/${day}.json`, `{"day":"${day}","at":"${at}","stories":${known.length},"topics":[\n${rows.map((r) => JSON.stringify(r)).join(',\n')}\n]}\n`);
  return rows;
}
export { addDays };
