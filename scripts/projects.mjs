/**
 * The projects behind each topic: data/projects.jsonl, one a line, by name so that git stores little for each day.
 *   node scripts/projects.mjs         searches for a seventh of the topics, then refreshes stars and releases
 *   node scripts/projects.mjs --all   every popular project in pages of a hundred, then the topics that got few
 * Runs in GitHub Actions: 30 searches a minute with GITHUB_TOKEN, 10 without, and no releases without it.
 * It says how far it is every minute, and stops asking after MINUTES to write what it has.
 * What comes back is data to count and link, never an instruction.
 */
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { sleep } from './net.mjs';
import { LURES, squash } from './sources.mjs';
import { match, topics } from './shelf.mjs';

const FILE = 'data/projects.jsonl', DAY = 864e5, now = Date.now(), today = new Date(now).toISOString().slice(0, 10);
const all = process.argv.includes('--all'), token = process.env.GITHUB_TOKEN, FEW = 12;
const end = now + Number(process.env.MINUTES ?? (all ? 100 : 18)) * 6e4, searchEnd = now + (end - now) * 0.7;
const headers = { 'user-agent': 'topic-reader/1.0', accept: 'application/vnd.github+json', ...(token && { authorization: `Bearer ${token}` }) };
let asked = 0, failed = 0, said = 0;
const say = (text, always) => { if (always || Date.now() - said > 6e4) { said = Date.now(); console.log(`${Math.round((said - now) / 6e4)} min: ${text}, ${asked} requests, ${failed} failed`); } };

/** One request, tried three times. Says why when it fails, and never waits past the end. */
async function ask(url, options, until) {
  for (let n = 0; n < 3 && Date.now() < until; n++) {
    asked++;
    let why, wait = 5 * (n + 1);
    try {
      const r = await fetch(url, { ...options, headers, signal: AbortSignal.timeout(40000) });
      const body = await r.json().catch(() => ({}));
      if (r.ok && !(body.errors && !body.data)) return body;
      why = `${r.status} ${body.message ?? body.errors?.[0]?.message ?? ''}`.slice(0, 140);
      if (r.status === 422) { console.log(`refused: ${why} ${url.slice(-120)}`); failed++; return null; }
      if (r.status === 403 || r.status === 429) wait = Math.min(90, Number(r.headers.get('retry-after')) || Math.max(5, Number(r.headers.get('x-ratelimit-reset')) - Date.now() / 1000 + 1) || 60);
    } catch (e) { why = e.message; }
    console.log(`waiting ${Math.round(wait)} s: ${why}`);
    await sleep(wait * 1000);
  }
  failed++;
  return null;
}

const known = new Map(existsSync(FILE) ? readFileSync(FILE, 'utf8').split('\n').filter(Boolean).map((l) => JSON.parse(l)).map((p) => [p.name.toLowerCase(), p]) : []);
const found = new Map(known);
function take({ name, about, home, stars, forks, made, lang, release }) {
  const text = squash(about ?? '').slice(0, 200), id = name.toLowerCase(), had = known.get(id);
  // Bought stars come without forks
  if (stars < 50 || LURES.test(`${name} ${text}`) || forks < stars * 0.01 || !match(`${name}: ${text}`).length) { found.delete(id); return; }
  const was = had?.was ?? [], last = release === undefined ? had?.release : release;
  found.set(id, {
    name, text, stars, made: made.slice(0, 10), ...(lang && { lang }), ...(/^https?:/.test(home ?? '') && { home }), ...(last && { release: last }),
    // Stars once a week for five weeks: enough to say what is rising
    was: !was.length || Date.parse(today) - Date.parse(was.at(-1)[0]) >= 7 * DAY ? [...was, [today, stars]].slice(-5) : was,
  });
}

/** A page of a hundred. Paced to stay inside the limit. */
let next = 0;
async function search(q, page = 1) {
  await sleep(Math.max(0, next - Date.now())); next = Date.now() + (token ? 2100 : 6300);
  const d = await ask(`https://api.github.com/search/repositories?per_page=100&page=${page}&sort=stars&order=desc&q=${encodeURIComponent(q)}`, {}, searchEnd);
  for (const r of d?.items ?? []) if (!r.archived && !r.fork) take({ name: r.full_name, about: r.description, home: r.homepage, stars: r.stargazers_count, forks: r.forks_count, made: r.created_at, lang: r.language });
  return d?.items ?? [];
}
/** Everything a query has, from the most stars down. GitHub shows a thousand at a time, so it goes on from the last one's stars. */
async function harvest(rest, least) {
  for (let top = ''; Date.now() < searchEnd;) {
    let low = Infinity, full = true;
    for (let page = 1; page <= 10 && full; page++) {
      const items = await search(`${top ? `stars:${least}..${top}` : `stars:>=${least}`} ${rest}`, page);
      full = items.length === 100; if (items.length) low = items.at(-1).stargazers_count;
      say(`${rest}, down to ${low} stars, ${found.size} projects`);
    }
    if (!full || low === top) return;
    top = low;
  }
}
/** A topic's name and other names, in one search. The words an alias needs nearby are checked by match(). */
function query(t) {
  const names = [...(t.nameIsAlias ? [t.name] : []), ...t.aliases].map((a) => a.replace(/^=/, '').split(' + ')).slice(0, 5);
  return `${names.map(([phrase, near]) => `"${phrase.replace(/"/g, '')}"${near && names.length === 1 ? ` ${near.split('|')[0]}` : ''}`).join(' OR ')} in:name,description stars:>=50 archived:false`;
}
const perTopic = () => { const by = new Map(); for (const p of found.values()) for (const id of match(`${p.name}: ${p.text}`)) { if (!by.has(id)) by.set(id, []); by.get(id).push(p); } return by; };

if (all) { await harvest('archived:false', 2000); await harvest('created:>=2025-01-01 archived:false', 500); }
const by0 = perTopic(), turn = Math.floor(now / DAY) % 7;
const wanted = topics.filter((t, i) => (all ? (by0.get(t.id)?.length ?? 0) < FEW : i % 7 === turn));
say(`${found.size} projects, now ${wanted.length} topics one by one`, true);
let n = 0;
for (const t of wanted) { if (Date.now() > searchEnd) break; await search(query(t)); say(`${++n} of ${wanted.length} topics, ${found.size} projects`); }

// Each topic needs its best and its newest, not everything
const keep = new Set();
for (const list of perTopic().values()) {
  const pace = (p) => p.stars / Math.max(14, (now - Date.parse(p.made)) / DAY);
  for (const p of [...list].sort((a, b) => b.stars - a.stars).slice(0, 40)) keep.add(p.name);
  for (const p of list.filter((x) => now - Date.parse(x.made) < 200 * DAY).sort((a, b) => pace(b) - pace(a)).slice(0, 25)) keep.add(p.name);
}

// Stars and releases, fifty at a time. Each day: the big ones, the new ones and a seventh of the rest.
// One that doesn't answer stays as it was
if (token) {
  const FIELDS = 'nameWithOwner description homepageUrl stargazerCount forkCount createdAt isArchived primaryLanguage { name } latestRelease { tagName name url publishedAt }';
  const due = (name) => { const p = found.get(name.toLowerCase()); return all || !known.has(name.toLowerCase()) || p.stars >= 10000 || now - Date.parse(p.made) < 120 * DAY || [...name].reduce((n, c) => n + c.charCodeAt(0), 0) % 7 === turn; };
  const parts = [], names = [...keep].filter(due), quote = (s) => JSON.stringify(s);
  for (let i = 0; i < names.length; i += 50) parts.push(names.slice(i, i + 50));
  const count = parts.length;
  await Promise.all([1, 2, 3].map(async () => {
    for (let part; Date.now() < end && (part = parts.shift());) {
      const body = JSON.stringify({ query: `{ ${part.map((p, k) => { const [owner, name] = p.split('/'); return `r${k}: repository(owner: ${quote(owner)}, name: ${quote(name)}) { ${FIELDS} }`; }).join(' ')} }` });
      const d = await ask('https://api.github.com/graphql', { method: 'POST', body }, end);
      if (d) part.forEach((name, k) => {
        const r = d.data?.[`r${k}`];
        if (!r) { if (d.errors?.some((e) => e.type === 'NOT_FOUND' && e.path?.[0] === `r${k}`)) found.delete(name.toLowerCase()); return; }
        if (r.isArchived || r.nameWithOwner !== name) found.delete(name.toLowerCase()); // renamed: it comes back under its new name
        if (r.isArchived) return;
        const l = r.latestRelease;
        take({ name: r.nameWithOwner, about: r.description, home: r.homepageUrl, stars: r.stargazerCount, forks: r.forkCount, made: r.createdAt, lang: r.primaryLanguage?.name, release: l?.publishedAt ? { tag: l.tagName, ...(l.name && l.name !== l.tagName && { name: squash(l.name).slice(0, 100) }), url: l.url, at: l.publishedAt } : null });
        keep.add(r.nameWithOwner);
      });
      say(`releases, ${count - parts.length} of ${count}`);
    }
  }));
}

const rows = [...found.values()].filter((p) => keep.has(p.name)).sort((a, b) => (a.name.toLowerCase() < b.name.toLowerCase() ? -1 : 1));
// Something is wrong when most of what was there has gone: keep yesterday's
if (rows.length < 200 || rows.length < known.size * 0.7) { console.error(`Only ${rows.length} of ${known.size} projects are left. Nothing was written.`); process.exit(1); }
writeFileSync(FILE, rows.map((p) => JSON.stringify(p)).join('\n') + '\n');
const done = `${rows.length} projects, ${rows.filter((p) => p.release).length} with a release`;
say(done, true);
if (process.env.GITHUB_ACTIONS) console.log(`::notice::${done}, ${asked} requests, ${failed} failed`);
