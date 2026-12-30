/**
 * Prepares the curator's day: what's new, what looks wrong, and what needs writing.
 *   npm run review              the whole list
 *   npm run review -- <topic>   everything known about one topic, to write its page
 */
import { existsSync, readFileSync } from 'node:fs';
import { heatOf, rising, runTime } from './core.mjs';
import { loadCuration, loadGuides, loadSkills, loadTools } from './catalogue.mjs';
import { countDay, dayOf, listDays, loadProjects, match, loadStories, readDay, topics } from './shelf.mjs';

const only = process.argv[2], today = dayOf(new Date().toISOString()), last = listDays().at(-1);
const ago = (n) => new Date(Date.now() - n * 864e5).toISOString();
const stories = loadStories(ago(only ? 400 : 45).slice(0, 10)), projects = loadProjects(), guides = loadGuides(topics), curation = loadCuration(topics);
const of = (id) => stories.filter((s) => s.topics.includes(id));
const show = (s) => `  ${s.at.slice(0, 10)} ${s.from}${s.points ? ` ${s.points}` : ''} | ${s.title.slice(0, 150)} | ${s.url}`;

if (only) {
  const t = topics.find((x) => x.id === only);
  if (!t) { console.error(`There is no topic “${only}”`); process.exit(1); }
  const g = guides.get(only), c = curation.get(only), mine = projects.filter((p) => p.topics.includes(only)).sort((a, b) => b.stars / b.topics.length - a.stars / a.topics.length);
  console.log(`# ${t.name} (${t.id})\nMatches: ${[t.nameIsAlias ? t.name : '', ...t.aliases].filter(Boolean).join('; ')}\nBlurb: ${t.blurb}\nGuide: ${g?.text || 'none'}\nProducts: ${g?.products.map((p) => p.id ?? `${p.name} ${p.url}`).join(', ') || 'none'}\nCuration: ${c ? JSON.stringify(c, null, 1) : 'none'}`);
  console.log(`\n## Newest\n${of(only).sort((a, b) => (a.at < b.at ? 1 : -1)).slice(0, 25).map(show).join('\n')}`);
  console.log(`\n## Strongest in 90 days\n${of(only).filter((s) => s.at >= ago(90)).sort((a, b) => heatOf(b) - heatOf(a)).slice(0, 20).map(show).join('\n')}`);
  console.log(`\n## Projects\n${mine.slice(0, 16).map((p) => `  ${p.name} ${p.stars} | ${p.text.slice(0, 120)}`).join('\n')}`);
  process.exit(0);
}

console.log(`# Review for ${today}`);
console.log(last === today ? `The shelf of ${today} is there.` : `NOT READY: the newest shelf is ${last}. The morning script hasn't finished.`);
const now = Math.max(Date.parse(readDay(last).at), runTime(last)), rows = countDay(last, now, stories).topics;
const names = new Map(topics.map((t) => [t.id, t.name])), rank = rows.map((r) => r[0]);

console.log('\n## 1. New stories on the top 60 topics (are they about the topic? are they any good?)');
const seen = new Set();
for (const id of rank.slice(0, 60)) {
  const fresh = of(id).filter((s) => s.at >= ago(2) && !seen.has(s.url)).sort((a, b) => heatOf(b) - heatOf(a)).slice(0, 6);
  if (fresh.length) console.log(`${names.get(id)} (${id})\n${fresh.map((s) => { seen.add(s.url); return show(s); }).join('\n')}`);
}
console.log('\n## 2. New projects of the last 14 days (is each one real, and about its topics?)');
console.log(projects.filter((p) => p.made >= ago(14)).sort((a, b) => b.stars - a.stars).slice(0, 40).map((p) => `  ${p.name} ${p.stars} [${p.topics.join(', ')}] | ${p.text.slice(0, 110)}`).join('\n') || '  none');
console.log('\n## 3. Names that no topic covers');
if (existsSync('data/report.json')) console.log(`  ${(JSON.parse(readFileSync('data/report.json', 'utf8')).uncovered ?? []).map((u) => (Array.isArray(u) ? u.join(' ') : typeof u === 'object' ? Object.values(u).slice(0, 2).join(' ') : u)).slice(0, 80).join(', ')}`);
console.log('  Big stories on no topic:');
console.log(stories.filter((s) => !s.topics.length && s.at >= ago(3)).sort((a, b) => heatOf(b) - heatOf(a)).slice(0, 30).map(show).join('\n'));
console.log('  Names that several places suddenly use (a name, how many places, whether a topic already has it):');
const known = (name) => topics.find((t) => match(name).includes(t.id))?.id;
console.log(rising(stories, Date.now()).slice(0, 45).map((r) => `  ${r.name} (${r.places})${known(r.name) ? ` = ${known(r.name)}` : ''} | ${r.titles[0].slice(0, 110)}`).join('\n') || '  none');
console.log(`  Waiting in candidates.txt:\n${readFileSync('config/curation/candidates.txt', 'utf8').split('\n').filter((l) => l.trim() && !l.startsWith('#')).map((l) => `  ${l}`).join('\n') || '  none'}`);
const skills = loadSkills(topics).flatMap((a) => a.skills), score = new Map(rows.map((r) => [r[0], r[1]])), week = new Map((listDays().length > 7 ? readDay(listDays().at(-8)).topics : []).map((r) => [r[0], r[1]]));
console.log(`\n## 3b. Skills and tools: does something belong here, or not any more?`);
console.log(`  Skills: ${skills.map((s) => `${s.id} (${s.level})`).join(', ')}\n  Tools: ${loadTools(topics).map((t) => t.name).join(', ')}`);
console.log(`  Technology that gained this week and isn't a skill: ${rows.map((r) => r[0]).filter((id) => ['agents', 'techniques', 'infra', 'coding'].includes(topics.find((t) => t.id === id)?.group) && !skills.some((s) => s.id === id)).sort((a, b) => score.get(b) - (week.get(b) ?? 0) - score.get(a) + (week.get(a) ?? 0)).slice(0, 20).join(', ')}`);
console.log('  Skills without a written page, highest first:');
console.log(`  ${skills.filter((s) => !curation.has(s.id)).map((s) => s.id).sort((a, b) => (rank.indexOf(a) + 1 || 9999) - (rank.indexOf(b) + 1 || 9999)).join(', ') || 'none'}`);
console.log('\n## 4. Topics to write or renew, highest first (rank, id, last written)');
const need = rank.slice(0, 150).map((id, i) => ({ id, i, c: curation.get(id) })).filter(({ c, i }) => !c || c.updated < ago(i < 30 ? 7 : 21).slice(0, 10));
console.log(need.slice(0, 40).map(({ id, i, c }) => `  ${i + 1} ${id} ${c?.updated ?? 'never'}${guides.has(id) ? '' : ', no guide'}`).join('\n'));
console.log('\n## 5. Topics with little to show in 45 days: worth keeping?');
console.log(`  ${topics.filter((t) => { const list = of(t.id); return list.length < 2; }).map((t) => t.id).slice(0, 80).join(', ')}`);
