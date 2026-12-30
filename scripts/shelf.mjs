/** The shelf on disk: data/items/<day>.jsonl has the stories, data/days/<day>.json the ranking of that morning. */
import { existsSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { addDays, dayIn, heatOf, JUNK, makeMatcher, mergeStories, rank, readable, LEAST, runTime, topStory, worth } from './core.mjs';
import { GROUPS, loadHidden, loadPlaced, loadTopics } from './catalogue.mjs';

export const config = JSON.parse(readFileSync('config/sources.json', 'utf8'));
const ITEMS = 'data/items', DAYS = 'data/days';
export const dayOf = (time) => dayIn(time, config.timezone);
export const topics = loadTopics();
export const match = makeMatcher(topics);
const hidden = loadHidden(), placed = loadPlaced(topics);
const onShelf = new Set(topics.map((t) => t.id));
const weights = new Map(topics.map((t) => [t.id, GROUPS.find((g) => g.id === t.group).weight]));
export const weightOf = (id) => weights.get(id);

const names = (dir, end) => (existsSync(dir) ? readdirSync(dir).filter((f) => f.endsWith(end)).map((f) => f.slice(0, -end.length)).sort() : []);
export const listDays = () => names(DAYS, '.json');
export const listItemDays = () => names(ITEMS, '.jsonl');
export const readDay = (day) => JSON.parse(readFileSync(`${DAYS}/${day}.json`, 'utf8'));
/** A stored day as it's shown: without topics that left the shelf since, and without a hidden headline. */
export const showDay = (day) => { const d = readDay(day); return { ...d, topics: d.topics.filter((r) => onShelf.has(r[0])).map((r) => (r[4] && hidden.everywhere(r[4].url) ? r.slice(0, 4) : r)) }; };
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

/** Stories since a day that pass the bar, each with the topics it's about. `all` also gives those that don't. */
export function loadStories(since = '0000', all = false) {
  return mergeStories(listItemDays().filter((d) => d >= since).flatMap(readItems)).filter((s) => all || (worth(s) && !hidden.everywhere(s.url))).map((s) => ({ ...s, topics: [...new Set([...match(s.title), ...(placed.get(s.url.replace(/\/$/, '')) ?? [])])].filter((id) => !hidden.on(id, s.url)) }));
}

/** Ranks one day as it was at `now`. The hundred at the top keep the headline that explains them. */
export function countDay(day, now, stories) {
  const at = new Date(now).toISOString(), since = new Date(now - 29 * 864e5).toISOString(), known = stories.filter((s) => s.at <= at && s.at >= since);
  const by = new Map();
  for (const s of known) for (const id of s.topics) { if (!by.has(id)) by.set(id, []); by.get(id).push(s); }
  const told = new Set();
  const topics = rank(known, now, weightOf).map((t) => {
    // A story that already stands on a card above gives way to the topic's next best, if it has one
    const own = t.rank <= 100 ? by.get(t.id) : [];
    const s = topStory(own.filter((x) => !told.has(x.url)), now) ?? topStory(own, now);
    if (s) told.add(s.url);
    return [t.id, t.score, t.stories, t.sites, ...(s ? [{ title: s.title, url: s.url, at: s.at }] : [])];
  });
  return { day, at, stories: known.length, topics };
}
/** Ranks a day and writes it down: from then on it stays as it was counted. */
export function rankDay(day, now, stories) {
  const { at, stories: n, topics: rows } = countDay(day, now, stories);
  mkdirSync(DAYS, { recursive: true });
  // One topic a line, so a change of rank reads well in git
  writeFileSync(`${DAYS}/${day}.json`, `{"day":"${day}","at":"${at}","stories":${n},"topics":[\n${rows.map((r) => JSON.stringify(r)).join(',\n')}\n]}\n`);
  return rows;
}
/** The days before the site opened aren't written down: the build counts them from the stories. */
export function countPast(from, to, stories) {
  const sorted = [...stories].sort((a, b) => (a.at < b.at ? -1 : 1)), out = [];
  let a = 0, b = 0;
  for (let d = from; d < to; d = addDays(d, 1)) {
    const now = runTime(d), at = new Date(now).toISOString(), since = new Date(now - 29 * 864e5).toISOString();
    while (b < sorted.length && sorted[b].at <= at) b++;
    while (a < b && sorted[a].at < since) a++;
    out.push(countDay(d, now, sorted.slice(a, b)));
  }
  return out;
}
export const FIRST_DAY = '2025-01-01';
const lines = (f) => (existsSync(f) ? readFileSync(f, 'utf8').split('\n').filter(Boolean).map((l) => JSON.parse(l)) : []);
/** GitHub projects that pass the bar, each with the topics it is about: one that names many tools is about none of them, unless its name says so. */
export const loadProjects = () => lines('data/projects.jsonl').flatMap((p) => {
  if (p.stars < LEAST.project || p.text.length < 12 || !readable(p.text) || JUNK.test(`${p.name} ${p.text}`) || hidden.everywhere(p.name)) return [];
  const all = match(`${p.name}: ${p.text}`), named = match(p.name.split('/')[1].replace(/[-_.]/g, ' '));
  const about = (all.length <= 3 ? all : named).filter((id) => !hidden.on(id, p.name));
  return about.length ? [{ ...p, topics: about }] : [];
});
/** Stars and version of every project we count, also those on no topic: owner/project in small letters → project. */
export const loadRepos = () => new Map(lines('data/projects.jsonl').map((p) => [p.name.toLowerCase(), p]));
export const loadWikipedia = () => (existsSync('data/wikipedia.json') ? JSON.parse(readFileSync('data/wikipedia.json', 'utf8')) : {});
export { addDays };
