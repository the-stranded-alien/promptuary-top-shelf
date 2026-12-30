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

export function loadTopics(dir = 'config/topics') {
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
  const known = new Set(topics.map((t) => t.id)), out = new Map(), wrong = [];
  for (const f of readdirSync(dir).filter((x) => x.endsWith('.txt'))) for (const line of readFileSync(`${dir}/${f}`, 'utf8').split('\n')) {
    if (!line.trim() || line.startsWith('#')) continue;
    const [id, text, list = ''] = line.split(' | ').map((p) => p.trim());
    if (!known.has(id)) { wrong.push(`${f}: there is no topic “${id}”`); continue; }
    if (out.has(id)) wrong.push(`${f}: “${id}” is there twice`);
    const products = list.split(';').map((p) => p.trim()).filter(Boolean).flatMap((p) => {
      if (!p.includes(' = ')) { if (!known.has(p)) { wrong.push(`${f}, ${id}: there is no topic “${p}”`); return []; } return [{ id: p }]; }
      const [name, url, what] = p.split(' = ');
      if (!what || !/^https:\/\//.test(url)) { wrong.push(`${f}, ${id}: “${p}” should read "Name = https://address = What it is"`); return []; }
      return [{ name, url, what }];
    });
    out.set(id, { text, products });
  }
  if (wrong.length) throw new Error(wrong.join('\n'));
  return out;
}
