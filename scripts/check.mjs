/** Stops a build whose data would show something broken. */
import { existsSync, readFileSync } from 'node:fs';
import { addDays } from './core.mjs';
import { listDays, readDay, topics } from './shelf.mjs';
import { loadAll, loadCuration, loadGuides } from './catalogue.mjs';

const problems = [], known = new Set(loadAll().map((t) => t.id)), days = listDays();
for (const t of topics) {
  if (t.blurb.length > 110) problems.push(`${t.name}: the description is over 110 characters`);
  if (t.name.length > 44) problems.push(`${t.name}: the name is over 44 characters`);
  if (/[—–]/.test(t.blurb)) problems.push(`${t.name}: no dashes in the description`);
}
const guides = loadGuides(topics); // stops by itself when one is wrong
for (const [id, g] of guides) if (/[—–]/.test(g.text) || g.text.length > 600) problems.push(`The guide to ${id} has a dash or is over 600 characters`);
const curated = loadCuration(topics); // and so does this
if (!days.length) problems.push('data/days is empty. Run npm run update');
days.forEach((d, i) => {
  const { day, topics: rows } = readDay(d);
  if (day !== d) problems.push(`${d}.json says it's ${day}`);
  if (rows.length < 100) problems.push(`${d} has only ${rows.length} topics`);
  // An address on the site is a topic's id: a topic that was ranked once can't be renamed or removed
  for (const [id] of rows) if (!known.has(id)) problems.push(`${d} has the topic “${id}”, which isn't in config/topics any more. To take a topic off, add it to config/retired.txt`);
  rows.forEach((r, n) => { if (n && r[1] > rows[n - 1][1]) problems.push(`${d}: ${r[0]} is out of order`); });
  if (i && addDays(days[i - 1], 1) !== d) console.warn(`No ranking between ${days[i - 1]} and ${d}`);
});
if (existsSync('data/report.json')) JSON.parse(readFileSync('data/report.json', 'utf8'));
if (problems.length) { console.error([...new Set(problems)].slice(0, 40).join('\n')); process.exit(1); }
console.log(`${topics.length} topics, ${curated.size} of them curated, and ${days.length} days are in order`);
