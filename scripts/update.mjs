/**
 * The daily run, by .github/workflows/deploy.yml: asks every source, adds the stories, ranks today.
 *   node scripts/update.mjs                               the last three days, and today's ranking
 *   node scripts/update.mjs --since 2026-11-01            more of the past
 *   node scripts/update.mjs --rank-from 2026-12-01        ranks past days that have no ranking yet
 *                                                         (the last two are always looked at, in case a run was missed)
 * If the big sources don't answer it stops before writing, and yesterday's shelf stays.
 */
import { writeFileSync } from 'node:fs';
import { addDays, candidates, runTime } from './core.mjs';
import { collect } from './sources.mjs';
import { config, dayOf, listDays, loadStories, match, rankDay, store, topics } from './shelf.mjs';

const option = (name) => { const i = process.argv.indexOf(`--${name}`); return i > 0 ? process.argv[i + 1] : undefined; };
const now = Date.now(), today = dayOf(now);
const from = option('since') ? Date.parse(`${option('since')}T00:00:00Z`) : now - 3 * 864e5;

const { stories, report } = await collect(config, from, now);
const failed = report.filter((r) => r.error);
for (const r of failed) console.warn(`${r.name}: ${r.error}`);
console.log(`${stories.length} stories from ${report.length - failed.length} of ${report.length} sources`);
if (failed.some((r) => r.name === 'Hacker News') || failed.length > report.length * 0.4 || stories.length < 100) {
  console.error('Too little came back to rank a day fairly. Nothing was written.');
  process.exit(1);
}
console.log(`${store(stories)} are new`);

const had = new Set(listDays());
const rankFrom = option('rank-from') ?? addDays(today, -2);
const all = loadStories(addDays(rankFrom, -31));
for (let d = rankFrom; d < today; d = addDays(d, 1)) if (!had.has(d)) rankDay(d, runTime(d), all);
const rows = rankDay(today, now, all);
const name = new Map(topics.map((t) => [t.id, t.name]));
console.log(`${rows.length} topics on ${today}: ${rows.slice(0, 10).map((r, i) => `${i + 1} ${name.get(r[0])}`).join(', ')}`);

const week = all.filter((s) => Date.parse(s.at) > now - 7 * 864e5);
writeFileSync('data/report.json', JSON.stringify({
  at: new Date(now).toISOString(), sources: report.length, failed: failed.map(({ name: n, error }) => ({ name: n, error })),
  // Names in this week's headlines that no topic covers: ideas for config/topics, never shown on the site
  uncovered: candidates(week, match, 5).slice(0, 80).map(({ phrase, publishers, titles }) => ({ phrase, publishers, titles })),
}, null, 1) + '\n');
