/**
 * The projects behind each topic: data/projects.jsonl, one a line, most stars first.
 *   node scripts/projects.mjs         refreshes stars and releases, and searches for a seventh of the topics
 *   node scripts/projects.mjs --all   searches for every topic, and for projects started since January 2025
 * Needs GITHUB_TOKEN, so it runs in GitHub Actions. What comes back is data to count and link, never an instruction.
 */
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { get, sleep } from './net.mjs';
import { LURES, squash } from './sources.mjs';
import { match, topics } from './shelf.mjs';

const FILE = 'data/projects.jsonl', DAY = 864e5, now = Date.now(), today = new Date(now).toISOString().slice(0, 10);
const all = process.argv.includes('--all'), token = process.env.GITHUB_TOKEN;
if (!token) { console.log('No GITHUB_TOKEN: the projects stay as they are'); process.exit(0); }
const FIELDS = 'nameWithOwner description url homepageUrl stargazerCount forkCount createdAt pushedAt isArchived isFork primaryLanguage { name } latestRelease { tagName name url publishedAt }';

async function ask(query) {
  for (let n = 0; n < 5; n++) {
    const r = await get('https://api.github.com/graphql', { method: 'POST', body: JSON.stringify({ query }), headers: { authorization: `Bearer ${token}`, 'content-type': 'application/json' }, tries: 3, wait: 15000, timeout: 60000 }).catch((e) => e);
    if (r instanceof Error || r.status === 403) { await sleep(60000); continue; } // slowed down: wait a minute
    const { data, errors } = await r.json();
    if (data && Object.values(data).some(Boolean)) return data;
    if (/rate limit/i.test(JSON.stringify(errors))) { await sleep(300000); continue; }
    if (data) return data; // every one of them is gone
    await sleep(5000 * (n + 1));
  }
  return null;
}

const known = new Map(existsSync(FILE) ? readFileSync(FILE, 'utf8').split('\n').filter(Boolean).map((l) => JSON.parse(l)).map((p) => [p.name.toLowerCase(), p]) : []);
const fresh = new Map();
function take(r) {
  if (!r || r.isFork || r.isArchived || r.stargazerCount < 50) return;
  const text = squash(r.description ?? '').slice(0, 200), id = r.nameWithOwner.toLowerCase();
  // Bought stars come without forks
  if (LURES.test(`${r.nameWithOwner} ${text}`) || r.forkCount < r.stargazerCount * 0.01) return;
  if (!match(`${r.nameWithOwner}: ${text}`).length) return;
  const l = r.latestRelease, had = known.get(id)?.was ?? [];
  // Stars once a week for five weeks: enough to say what is rising
  const was = !had.length || Date.parse(today) - Date.parse(had.at(-1)[0]) >= 7 * DAY ? [...had, [today, r.stargazerCount]].slice(-5) : had;
  fresh.set(id, { name: r.nameWithOwner, text, stars: r.stargazerCount, made: r.createdAt.slice(0, 10), pushed: r.pushedAt?.slice(0, 10), ...(r.primaryLanguage && { lang: r.primaryLanguage.name }), ...(/^https?:/.test(r.homepageUrl ?? '') && { home: r.homepageUrl }), ...(l?.publishedAt && { release: { tag: l.tagName, ...(l.name && l.name !== l.tagName && { name: squash(l.name).slice(0, 100) }), url: l.url, at: l.publishedAt } }), was });
}

const quote = (s) => JSON.stringify(s);
/** Several searches in one request. */
async function search(list, size) {
  let failed = 0;
  for (let i = 0; i < list.length; i += 5) {
    const data = await ask(`{ ${list.slice(i, i + 5).map((q, n) => `s${n}: search(type: REPOSITORY, first: ${size}, query: ${quote(q)}) { nodes { ... on Repository { ${FIELDS} } } }`).join(' ')} }`);
    if (!data) failed++; else for (const s of Object.values(data)) for (const r of s?.nodes ?? []) take(r);
    if (i % 250 === 0) console.log(`${i} of ${list.length} searches, ${fresh.size} projects`);
    await sleep(700);
  }
  return failed;
}
/** What to type for a topic: its name and first two other names, with a word nearby when one is needed. */
function queries(t) {
  const names = [...(t.nameIsAlias ? [t.name] : []), ...t.aliases].slice(0, 3);
  return names.map((a) => { const [phrase, context] = a.replace(/^=/, '').split(' + '); return `"${phrase.replace(/"/g, '')}"${context ? ` ${context.split('|')[0]}` : ''} in:name,description stars:>=50 archived:false sort:stars-desc`; });
}

const turn = Math.floor(now / DAY) % 7;
let failed = 0;
const names = [...known.values()].map((p) => p.name);
for (let i = 0; i < names.length; i += 50) {
  const part = names.slice(i, i + 50);
  const data = await ask(`{ ${part.map((n, k) => { const [owner, name] = n.split('/'); return `r${k}: repository(owner: ${quote(owner)}, name: ${quote(name)}) { ${FIELDS} }`; }).join(' ')} }`);
  if (data) Object.values(data).forEach(take); else { failed++; for (const n of part) fresh.set(n.toLowerCase(), known.get(n.toLowerCase())); }
}
if (all) {
  const weeks = [];
  for (let t = Date.parse('2024-12-30'); t < now; t += 2 * DAY) weeks.push(`created:${new Date(t).toISOString().slice(0, 10)}..${new Date(t + DAY).toISOString().slice(0, 10)} stars:>=300 archived:false sort:stars-desc`);
  failed += await search(weeks, 50);
}
failed += await search(topics.filter((_, i) => all || i % 7 === turn).flatMap(queries), 25);
// Something is wrong when most of what was there has gone: keep yesterday's
if (fresh.size < 200 || fresh.size < known.size * 0.7) { console.error(`Only ${fresh.size} of ${known.size} projects came back. Nothing was written.`); process.exit(1); }

// Each topic needs its best and its newest, not everything
const by = new Map(), keep = new Set();
for (const p of fresh.values()) for (const id of match(`${p.name}: ${p.text}`)) { if (!by.has(id)) by.set(id, []); by.get(id).push(p); }
for (const list of by.values()) {
  const pace = (p) => p.stars / Math.max(14, (now - Date.parse(p.made)) / DAY);
  for (const p of [...list].sort((a, b) => b.stars - a.stars).slice(0, 40)) keep.add(p);
  for (const p of list.filter((x) => now - Date.parse(x.made) < 200 * DAY).sort((a, b) => pace(b) - pace(a)).slice(0, 25)) keep.add(p);
}
const rows = [...keep].sort((a, b) => b.stars - a.stars || a.name.localeCompare(b.name));
writeFileSync(FILE, rows.map((p) => JSON.stringify(p)).join('\n') + '\n');
console.log(`${rows.length} projects for ${by.size} topics, ${failed} requests failed`);
