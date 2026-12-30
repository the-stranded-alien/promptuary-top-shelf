/** Reads config/topics/*.txt: one topic a line, "Name | alias; alias | What it is." A "!" means the name alone is not a match. */
import { readdirSync, readFileSync } from 'node:fs';
import { tokens } from './core.mjs';

/** `weight`: this is a shelf for AI first, so the technology around it counts a little less. */
export const GROUPS = [
  { id: 'agents', label: 'Agents', facet: 'coral', weight: 1 },
  { id: 'models', label: 'Models', facet: 'violet', weight: 1 },
  { id: 'techniques', label: 'How AI is built', facet: 'magenta', weight: 1 },
  { id: 'coding', label: 'Coding and tools', facet: 'teal', weight: 0.85 },
  { id: 'languages', label: 'Languages and web', facet: 'amber', weight: 0.7 },
  { id: 'infra', label: 'Data and cloud', facet: 'teal', weight: 0.7 },
  { id: 'chips', label: 'Chips and devices', facet: 'ink', weight: 0.75 },
  { id: 'security', label: 'Security and privacy', facet: 'coral', weight: 0.75 },
  { id: 'making', label: 'Images, video and sound', facet: 'magenta', weight: 1 },
  { id: 'science', label: 'Robots and science', facet: 'amber', weight: 0.7 },
  { id: 'world', label: 'Companies and society', facet: 'violet', weight: 0.8 },
];

export const slug = (name) => name.normalize('NFKD').replace(/\p{Diacritic}/gu, '').toLowerCase().replace(/c\+\+/g, 'cpp').replace(/c#/g, 'csharp').replace(/\+/g, ' plus ').replace(/['’]/g, '').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');

export function parseTopics(text, group) {
  return text.split('\n').flatMap((line, i) => {
    if (!line.trim() || line.startsWith('#')) return [];
    const parts = line.split(' | ').map((p) => p.trim());
    // An empty alias list leaves "Name | | What it is."
    const [head, middle, blurb] = parts.length === 3 ? parts : [parts[0].replace(/ \|$/, ''), '', parts.at(-1).replace(/^\| /, '')];
    const nameIsAlias = !head.startsWith('!'), name = head.replace(/^!/, '');
    const aliases = middle.split(';').map((a) => a.trim()).filter(Boolean);
    if (!name || !blurb || !/[.?]$/.test(blurb) || parts.length > 3) throw new Error(`${group}.txt line ${i + 1} should read "Name | alias; alias | What it is."`);
    return [{ id: slug(name), name, group, blurb, aliases, nameIsAlias }];
  });
}

/** Topics that left the shelf: id → { to, why }. Their lines stay in config/topics, so the address is still known. */
export function loadRetired(file = 'config/retired.txt') {
  return new Map(readFileSync(file, 'utf8').split('\n').filter((l) => l.trim() && !l.startsWith('#')).map((l) => { const [id, to, why] = l.split(' | ').map((p) => p.trim()); if (!why) throw new Error(`config/retired.txt: “${l}” should read "id | where to | why"`); return [id, { to: to === '-' ? '' : to, why }]; }));
}
export function loadTopics(dir = 'config/topics') {
  const gone = loadRetired(), all = loadAll(dir), ids = new Set(all.map((t) => t.id));
  for (const [id, { to }] of gone) { if (!ids.has(id)) throw new Error(`config/retired.txt: there is no topic “${id}”`); if (to && (!ids.has(to) || gone.has(to))) throw new Error(`config/retired.txt: ${id} points to “${to}”, which isn't on the shelf`); }
  return all.filter((t) => !gone.has(t.id));
}
export function loadAll(dir = 'config/topics') {
  const topics = GROUPS.flatMap((g) => parseTopics(readFileSync(`${dir}/${g.id}.txt`, 'utf8'), g.id));
  const seen = new Set();
  for (const t of topics) {
    if (!t.id || seen.has(t.id)) throw new Error(`There are two topics called “${t.name}” (${t.id})`);
    seen.add(t.id);
    // Names made of everyday words only count through their aliases
    if (tokens(t.name).length > 1 && / and /.test(t.name)) t.nameIsAlias = false;
  }
  return topics;
}

/**
 * What is known about a topic beside its stories: config/guides/*.txt, "id | A few sentences. | product; product".
 * A product is the id of another topic, or "Name = https://address = What it is".
 */
export function loadGuides(topics, dir = 'config/guides') {
  const known = new Set(topics.map((t) => t.id)), gone = loadRetired(), out = new Map(), wrong = [];
  for (const f of readdirSync(dir).filter((x) => x.endsWith('.txt'))) for (const line of readFileSync(`${dir}/${f}`, 'utf8').split('\n')) {
    if (!line.trim() || line.startsWith('#')) continue;
    const [id, text, list = ''] = line.split(' | ').map((p) => p.trim());
    if (gone.has(id)) continue;
    if (!known.has(id)) { wrong.push(`${f}: there is no topic “${id}”`); continue; }
    if (out.has(id)) wrong.push(`${f}: “${id}” is there twice`);
    const products = list.split(';').map((p) => p.trim()).filter(Boolean).flatMap((p) => {
      if (!p.includes(' = ')) { if (gone.has(p)) return []; if (!known.has(p)) { wrong.push(`${f}, ${id}: there is no topic “${p}”`); return []; } return [{ id: p }]; }
      const [name, url, what] = p.split(' = ');
      if (!what || !/^https:\/\//.test(url)) { wrong.push(`${f}, ${id}: “${p}” should read "Name = https://address = What it is"`); return []; }
      return [{ name, url, what }];
    });
    out.set(id, { text, products });
  }
  if (wrong.length) throw new Error(wrong.join('\n'));
  return out;
}

export const LEVELS = ['base', 'now', 'new'];
/** What someone who builds with AI should know: config/skills.txt. Areas in order, each with its skills. */
export function loadSkills(topics, file = 'config/skills.txt') {
  const known = new Set(topics.map((t) => t.id)), gone = loadRetired(), seen = new Set(), areas = [], wrong = [];
  for (const line of readFileSync(file, 'utf8').split('\n')) {
    if (line.startsWith('## ')) { areas.push({ name: line.slice(3).trim(), skills: [] }); continue; }
    if (!line.trim() || line.startsWith('#')) continue;
    const [id, level, why, list] = line.split(' | ').map((p) => p.trim());
    if (gone.has(id)) continue;
    const start = (list ?? '').split(/; (?=[^;]* = https:)/).map((p) => { const [name, url] = p.split(' = '); return { name, url }; });
    if (!known.has(id)) wrong.push(`there is no topic “${id}”`);
    if (seen.has(id)) wrong.push(`“${id}” is there twice`);
    if (!areas.length) wrong.push(`“${id}” stands before the first area`);
    if (!LEVELS.includes(level)) wrong.push(`${id}: the level is base, now or new`);
    if (!why || why.length > 200 || !/[.?]$/.test(why) || /[—–]/.test(why)) wrong.push(`${id}: the reason is one or two sentences, at most 200 characters, without a long dash`);
    if (start.length > 2 || start.some((s) => !s.name || !/^https:\/\/\S+$/.test(s.url ?? ''))) wrong.push(`${id}: give one or two first pages, "Name = https://…"`);
    seen.add(id); areas.at(-1)?.skills.push({ id, level, why, start });
  }
  for (const a of areas) if (!a.skills.length) wrong.push(`the area “${a.name}” is empty`);
  if (wrong.length) throw new Error(`config/skills.txt:\n${wrong.join('\n')}`);
  return areas;
}

/** Tools worth knowing, from config/tools.txt: "Name | owner/project | topic-id | What you'd use it for." */
export function loadTools(topics, file = 'config/tools.txt') {
  const known = new Set(topics.map((t) => t.id)), seen = new Set();
  return readFileSync(file, 'utf8').split('\n').filter((l) => l.trim() && !l.startsWith('#')).map((l) => {
    const [name, repo, topic, what] = l.split(' | ').map((p) => p.trim());
    if (!what || what.length > 110 || !/[.?]$/.test(what) || /[—–]/.test(what) || !/^[\w.-]+\/[\w.-]+$/.test(repo)) throw new Error(`config/tools.txt: “${l}” should read "Name | owner/project | topic-id | What you'd use it for."`);
    if (!known.has(topic)) throw new Error(`config/tools.txt: there is no topic “${topic}”`);
    if (seen.has(repo.toLowerCase())) throw new Error(`config/tools.txt: ${repo} is there twice`);
    seen.add(repo.toLowerCase());
    return { name, repo, topic, what };
  });
}

/** What the curator took off, from config/curation/hidden.txt. */
export function loadHidden(file = 'config/curation/hidden.txt') {
  const all = new Set(), one = new Set(), sites = new Set(), owners = new Set();
  const key = (t) => t.toLowerCase().replace(/\/$/, '');
  for (const line of readFileSync(file, 'utf8').split('\n')) {
    if (!line.trim() || line.startsWith('#')) continue;
    const [target, why] = line.split(' | ').map((p) => p.trim());
    if (!why) throw new Error(`hidden.txt: “${line}” needs a reason after " | "`);
    const m = /^(site|owner):(\S+)$/.exec(target), t = /^([a-z0-9-]+): (\S+)$/.exec(target);
    if (m) (m[1] === 'site' ? sites : owners).add(m[2].toLowerCase());
    else if (t) one.add(`${t[1]} ${key(t[2])}`);
    else if (/^https?:\/\/\S+$|^[\w.-]+\/[\w.-]+$/.test(target)) all.add(key(target));
    else throw new Error(`hidden.txt: “${target}” isn't an address, a project, "topic: address", "site:…" or "owner:…"`);
  }
  const forms = (url) => { const g = /^https?:\/\/github\.com\/([\w.-]+\/[\w.-]+)/i.exec(url); return g ? [key(url), key(g[1])] : [key(url)]; };
  return {
    everywhere: (url) => forms(url).some((f) => all.has(f) || owners.has(f.split('/')[0])) || (/^https?:/.test(url) && sites.has(new URL(url).hostname.replace(/^www\./, ''))),
    on: (id, url) => forms(url).some((f) => one.has(`${id} ${f}`)),
  };
}

/** Stories whose title doesn't name their topic, from config/curation/placed.txt: "topic-id: https://… | why". url → ids */
export function loadPlaced(topics, file = 'config/curation/placed.txt') {
  const known = new Set(topics.map((t) => t.id)), out = new Map();
  for (const line of readFileSync(file, 'utf8').split('\n')) {
    if (!line.trim() || line.startsWith('#')) continue;
    const m = /^([a-z0-9-]+): (https?:\/\/\S+) \| (.+)$/.exec(line.trim());
    if (!m || !known.has(m[1])) throw new Error(`placed.txt: “${line}” should read "topic-id: https://… | why", with a topic that is on the shelf`);
    out.set(m[2].replace(/\/$/, ''), [...(out.get(m[2].replace(/\/$/, '')) ?? []), m[1]]);
  }
  return out;
}

/**
 * What the curator wrote about a topic: config/curation/topics/<id>.json
 *   { updated, line?, now?: [{ text, url }], picks?: [{ title, url, why, at }] }
 */
export function loadCuration(topics, dir = 'config/curation/topics') {
  const known = new Set(topics.map((t) => t.id)), out = new Map(), wrong = [], day = /^\d{4}-\d\d-\d\d$/;
  for (const f of readdirSync(dir).filter((x) => x.endsWith('.json'))) {
    const id = f.slice(0, -5), say = (m) => wrong.push(`curation/topics/${f}: ${m}`);
    let c; try { c = JSON.parse(readFileSync(`${dir}/${f}`, 'utf8')); } catch (e) { say(e.message); continue; }
    if (!known.has(id)) { say("there's no such topic on the shelf"); continue; }
    const link = (u) => /^https:\/\/\S+$/.test(u ?? ''), clean = (t, max, what) => { if (!t || t.length > max) say(`${what} is empty or over ${max} characters: ${t?.slice(0, 50)}`); else if (/[—–]/.test(t) && what !== 'a title') say(`${what} has a long dash: ${t.slice(0, 50)}`); };
    if (!day.test(c.updated ?? '')) say('updated should be a day, YYYY-MM-DD');
    if (c.line) { clean(c.line, 120, 'line'); if (!/[.?]$/.test(c.line)) say('line should be a sentence'); }
    if (c.now) { if (c.now.length < 2 || c.now.length > 4) say('now needs 2 to 4 sentences'); for (const n of c.now) { clean(n.text, 260, 'a sentence in now'); if (!link(n.url)) say('every sentence in now needs its source'); } }
    if (c.line && !c.now) say('line needs now, which says where it comes from');
    if (c.picks) { if (c.picks.length < 2 || c.picks.length > 6) say('picks needs 2 to 6 entries'); for (const p of c.picks) { clean(p.title, 160, 'a title'); clean(p.why, 180, 'a why'); if (!link(p.url) || !day.test(p.at ?? '')) say(`the pick “${p.title}” needs an address and a day`); } if (new Set(c.picks.map((p) => p.url)).size < c.picks.length) say('a pick is there twice'); }
    if (!c.now && !c.picks) say('there is neither now nor picks');
    out.set(id, c);
  }
  if (wrong.length) throw new Error(wrong.join('\n'));
  return out;
}
