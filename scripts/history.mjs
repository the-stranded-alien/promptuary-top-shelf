/**
 * Fills in the past, once: node scripts/history.mjs 2024-12-01 2026-11-01
 * Hacker News stories with at least ten points, the papers Hugging Face readers voted for, DEV's best posts and the
 * most liked models. Feeds only have their newest posts, so labs and blogs come in through Hacker News here.
 */
import { json, LURES, squash } from './sources.mjs';
import { cleanUrl } from './core.mjs';
import { config, store } from './shelf.mjs';

const DAY = 864e5, [from, to] = process.argv.slice(2).map((d) => Date.parse(`${d}T00:00:00Z`));
const days = Array.from({ length: Math.round((to - from) / DAY) }, (_, i) => from + i * DAY), found = [];
const each = async (n, list, fn) => { const queue = [...list]; await Promise.all(Array.from({ length: n }, async () => { for (let x; (x = queue.shift()) !== undefined;) await fn(x); })); };
const say = (what) => console.log(`${what}: ${found.length} so far`);

async function hackerNews() {
  await each(4, days, async (t) => {
    const filter = encodeURIComponent(`created_at_i>=${t / 1000},created_at_i<${(t + DAY) / 1000},points>=10`);
    const { hits } = await json(`https://hn.algolia.com/api/v1/search_by_date?tags=story&hitsPerPage=1000&attributesToHighlight=none&attributesToRetrieve=title,url,created_at,points,num_comments&numericFilters=${filter}`);
    for (const h of hits) { const talk = `https://news.ycombinator.com/item?id=${h.objectID}`; found.push({ title: squash(h.title ?? ''), url: h.url || talk, at: new Date(h.created_at).toISOString(), from: 'hn', points: h.points, comments: h.num_comments ?? 0, talk }); }
  });
  say('Hacker News');
}
async function papers() {
  await each(3, days, async (t) => {
    const rows = await json(`https://huggingface.co/api/daily_papers?date=${new Date(t).toISOString().slice(0, 10)}&limit=100`).catch((e) => { if (/HTTP 4/.test(e.message)) return []; throw e; });
    for (const { paper: p, publishedAt } of rows) if (p.upvotes >= 5) found.push({ title: squash(p.title), url: `https://arxiv.org/abs/${p.id}`, at: new Date(p.submittedOnDailyAt ?? publishedAt).toISOString(), from: 'hf', points: p.upvotes, talk: `https://huggingface.co/papers/${p.id}` });
  });
  say('Papers');
}
async function dev() {
  for (const tag of ['', 'ai', 'webdev', 'programming', 'opensource', 'security', 'devops', 'llm', 'agents']) for (let page = 1; page <= 2; page++) {
    const rows = await json(`https://dev.to/api/articles?top=${Math.ceil((Date.now() - from) / DAY)}&per_page=1000&page=${page}${tag && `&tag=${tag}`}`);
    for (const a of rows) if (a.public_reactions_count >= 40) found.push({ title: squash(a.title), url: a.url, at: a.published_timestamp, from: 'dev', points: a.public_reactions_count, comments: a.comments_count });
    if (rows.length < 1000) break;
  }
  say('DEV');
}
async function models() {
  const rows = await json('https://huggingface.co/api/models?sort=likes&limit=1000&expand[]=createdAt&expand[]=likes&expand[]=pipeline_tag');
  for (const m of rows) found.push({ title: `${m.id}${m.pipeline_tag ? ` (${m.pipeline_tag.replace(/-/g, ' ')})` : ''}`, url: `https://huggingface.co/${m.id}`, at: m.createdAt, from: 'model', points: m.likes });
  say('Models');
}
const failed = (await Promise.allSettled([hackerNews(), papers(), dev(), models()])).filter((r) => r.status === 'rejected');
for (const f of failed) console.error(f.reason.message);
const blocked = (url) => { const h = new URL(url).hostname; return config.blockedSites.some((b) => h === b || h.endsWith(`.${b}`)); };
const stories = found.filter((s) => s.title && !LURES.test(s.title) && Date.parse(s.at) >= from && Date.parse(s.at) < to).flatMap((s) => { try { return blocked(s.url) ? (s.talk ? [{ ...s, url: s.talk }] : []) : [{ ...s, title: s.title.slice(0, 220), url: cleanUrl(s.url) }]; } catch { return []; } });
console.log(`${stories.length} stories, ${store(stories)} are new`);
process.exitCode = failed.length ? 1 : 0;
