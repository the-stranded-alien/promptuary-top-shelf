/**
 * An introduction from Wikipedia for topics without a guide of ours: data/wikipedia.json. Run by hand after adding topics:
 *   node scripts/wikipedia.mjs     then read what's new: a name can mean something else there. config/wikipedia.txt has
 *   "id | Article" to say which article is meant, and "id | -" for none.
 */
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { json } from './sources.mjs';
import { loadGuides, loadTopics } from './catalogue.mjs';

const topics = loadTopics(), guides = loadGuides(topics), said = new Map((existsSync('config/wikipedia.txt') ? readFileSync('config/wikipedia.txt', 'utf8') : '').split('\n').filter((l) => l.includes(' | ')).map((l) => l.split(' | ')));
for (const id of said.keys()) if (!topics.some((t) => t.id === id)) console.warn(`config/wikipedia.txt: there is no topic “${id}”`);
const ask = topics.filter((t) => !guides.has(t.id) && said.get(t.id) !== '-').map((t) => ({ t, title: said.get(t.id) ?? t.name }));
// A page about something else with the same name doesn't talk like this in its first sentences
const TECH = /\b(comput|software|program|artificial|algorithm|data|internet|web|online|digital|electronic|technolog|compan|cryptograph|robot|machine|network|model|engineer|video game|mathemat|spacecraft|space|vehicle|semiconductor|quantum|operating system|language|platform|protocol)/i;
const out = {};
for (let i = 0; i < ask.length; i += 20) {
  const part = ask.slice(i, i + 20);
  const { query } = await json(`https://en.wikipedia.org/w/api.php?action=query&format=json&formatversion=2&prop=extracts|pageprops&ppprop=disambiguation&exintro=1&explaintext=1&exlimit=20&redirects=1&titles=${encodeURIComponent(part.map((p) => p.title).join('|'))}`);
  const go = new Map([...(query.normalized ?? []), ...(query.redirects ?? [])].map((r) => [r.from, r.to])), pages = new Map(query.pages.map((p) => [p.title, p]));
  for (const { t, title } of part) {
    let to = title; for (let n = 0; n < 3 && go.has(to); n++) to = go.get(to);
    const p = pages.get(to), text = p?.extract?.replace(/\s+/g, ' ').replace(/ ?\([^()]*(\([^()]*\)[^()]*)*\)/g, (m) => (m.length > 40 || /[^\x20-\x7e–—’]|listen|^ ?\(\s*[;,)\s]|[A-Z]{2,}-|-[A-Z]{2,}/.test(m) ? '' : m)).replace(/ ([,.])/g, '$1').trim();
    if (!text && said.has(t.id)) console.warn(`${t.id}: no article called “${title}”`);
    if (!text || p.pageprops?.disambiguation !== undefined || (!said.has(t.id) && !TECH.test(text.slice(0, 400)))) continue;
    // Whole sentences, up to about 420 characters
    let short = ''; for (const s of text.split(/(?<=[a-z0-9)"”]\.)\s+(?=[A-Z])/)) { if (short && short.length + s.length > 420) break; short += `${short && ' '}${s}`; }
    if (short.length < 60) continue;
    out[t.id] = { title: to, text: short.slice(0, 700) };
  }
  await new Promise((r) => setTimeout(r, 300));
}
writeFileSync('data/wikipedia.json', `{\n${Object.entries(out).map(([k, v]) => `${JSON.stringify(k)}:${JSON.stringify(v)}`).join(',\n')}\n}\n`);
console.log(`${Object.keys(out).length} of ${ask.length} have an article`);
