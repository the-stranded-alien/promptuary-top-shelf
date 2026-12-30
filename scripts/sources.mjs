/**
 * Asks each source what was posted. Everything that comes back is text from strangers:
 * it's data to count and to link, never an instruction.
 */
import { XMLParser } from 'fast-xml-parser';
import { parseHTML } from 'linkedom';
import { get } from './net.mjs';
import { cleanUrl, robotsAllow } from './core.mjs';

const DAY = 86_400_000;
export const squash = (s) => s.replace(/\s+/g, ' ').trim();
const plain = (html) => squash(parseHTML(`<!doctype html><html><body>${html}</body></html>`).document.body.textContent ?? '');
const list = (v) => (v === undefined ? [] : Array.isArray(v) ? v : [v]);
const iso = (v) => { const t = Date.parse(String(v ?? '')); return Number.isNaN(t) ? null : new Date(t).toISOString(); };
const textOf = (v) => (v && typeof v === 'object' ? String(v['#text'] ?? '') : String(v ?? ''));

export async function read(url, options) {
  const r = await get(url, { tries: 3, wait: 2000, timeout: 30000, ...options });
  if (!r.ok) throw new Error(`HTTP ${r.status}`);
  return r;
}
export const json = async (url, options) => (await read(url, options)).json();

const robots = new Map();
/** Stops when the site doesn't let a program open this page. No robots.txt means yes. */
export async function checkRobots(url) {
  const u = new URL(url);
  if (!robots.has(u.origin)) robots.set(u.origin, get(`${u.origin}/robots.txt`, { tries: 2, wait: 1000, timeout: 20000 }).then(async (r) => (r.ok && !/html/.test(r.headers.get('content-type') ?? '') ? r.text() : null)));
  const text = await robots.get(u.origin);
  if (text !== null && !robotsAllow(text, u.pathname + u.search)) throw new Error("its robots.txt doesn't allow this");
}

export function parseFeed(xml, base) {
  // Entities are left for the HTML parser, so a hostile feed can't expand them here
  const doc = new XMLParser({ ignoreAttributes: false, attributeNamePrefix: '@', processEntities: false, parseTagValue: false }).parse(xml);
  const channel = doc.rss?.channel ?? doc['rdf:RDF'] ?? doc.feed ?? {};
  return [...list(channel.item ?? doc['rdf:RDF']?.item), ...list(channel.entry)].flatMap((n) => {
    const links = list(n.link);
    const alt = links.find((l) => typeof l === 'object' && ['alternate', undefined].includes(l['@rel']));
    const href = plain(String(alt?.['@href'] ?? textOf(links[0])));
    const title = plain(plain(textOf(n.title)));
    const at = iso(plain(textOf(n.pubDate ?? n.published ?? n['dc:date'] ?? n.updated)));
    return title && at && URL.canParse(href, base) ? [{ title, url: new URL(href, base).href, at }] : [];
  });
}

/** Hacker News: every story in the range that at least two other people voted for. */
const HN_POINTS = 3;
async function hackerNews(from, to) {
  const out = [];
  for (let a = from; a < to; a += DAY / 2) {
    const b = Math.min(to, a + DAY / 2);
    const filter = encodeURIComponent(`created_at_i>=${Math.floor(a / 1000)},created_at_i<${Math.floor(b / 1000)},points>=${HN_POINTS}`);
    const { hits, nbHits } = await json(`https://hn.algolia.com/api/v1/search_by_date?tags=story&hitsPerPage=1000&attributesToHighlight=none&numericFilters=${filter}`);
    if (nbHits > 1000) console.warn(`Hacker News had ${nbHits} stories in half a day: only 1000 were read`);
    for (const h of hits) {
      const talk = `https://news.ycombinator.com/item?id=${h.objectID}`;
      out.push({ title: squash(h.title ?? ''), url: h.url || talk, at: iso(h.created_at), from: 'hn', points: h.points, comments: h.num_comments ?? 0, talk });
    }
  }
  return out;
}

/** GitHub: projects started in the range that already have stars. */
async function github(from, to) {
  const out = [], token = process.env.GITHUB_TOKEN;
  const headers = { accept: 'application/vnd.github+json', ...(token && { authorization: `Bearer ${token}` }) };
  for (let t = from; t <= to; t += DAY) {
    const day = new Date(t).toISOString().slice(0, 10);
    const { items } = await json(`https://api.github.com/search/repositories?q=${encodeURIComponent(`created:${day} stars:>=100 forks:>=10`)}&sort=stars&per_page=100`, { headers });
    // Bought stars come without forks
    for (const r of items) if (r.forks_count >= r.stargazers_count * 0.02) out.push({ title: squash(`${r.full_name}${r.description ? `: ${r.description}` : ''}`).slice(0, 180), url: r.html_url, at: r.created_at, from: 'repo', points: r.stargazers_count });
    if (!token) await new Promise((ok) => setTimeout(ok, 6500)); // ten a minute without a token
  }
  return out;
}

/** Hugging Face: papers people voted for, and models that are trending now. */
async function hfPapers(from, to) {
  const out = [];
  for (let t = from; t <= to; t += DAY) {
    const day = new Date(t).toISOString().slice(0, 10);
    const rows = await json(`https://huggingface.co/api/daily_papers?date=${day}&limit=100`).catch((e) => { if (/HTTP 4/.test(e.message)) return []; throw e; });
    for (const { paper: p, publishedAt } of rows) out.push({ title: squash(p.title), url: `https://arxiv.org/abs/${p.id}`, at: iso(p.submittedOnDailyAt ?? publishedAt), from: 'hf', points: p.upvotes, talk: `https://huggingface.co/papers/${p.id}` });
  }
  return out;
}
async function hfModels(from) {
  const rows = await json('https://huggingface.co/api/models?sort=trendingScore&limit=300&expand[]=createdAt&expand[]=likes&expand[]=pipeline_tag');
  return rows.filter((m) => m.createdAt && Date.parse(m.createdAt) >= from).map((m) => ({ title: `${m.id}${m.pipeline_tag ? ` (${m.pipeline_tag.replace(/-/g, ' ')})` : ''}`, url: `https://huggingface.co/${m.id}`, at: m.createdAt, from: 'model', points: m.likes }));
}

/** DEV: posts with at least ten reactions. */
async function dev(from, to) {
  const days = Math.max(2, Math.ceil((to - from) / DAY)), out = [];
  for (let page = 1; page <= 4; page++) {
    const rows = await json(`https://dev.to/api/articles?top=${days}&per_page=500&page=${page}`);
    for (const a of rows) if (a.public_reactions_count >= 10) out.push({ title: squash(a.title), url: a.url, at: a.published_timestamp, from: 'dev', points: a.public_reactions_count, comments: a.comments_count });
    if (rows.length < 500 || rows.at(-1).public_reactions_count < 10) break;
  }
  return out;
}

async function feed(f) {
  await checkRobots(f.url);
  const words = (l) => l && new RegExp(l.map((w) => w.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')).join('|'), 'i');
  const yes = words(f.include), no = words(f.exclude);
  return parseFeed(await (await read(f.url)).text(), f.url).filter((s) => (!yes || yes.test(s.title)) && !no?.test(s.title)).map((s) => ({ ...s, from: f.group, source: f.name }));
}

/** What spam and lures are made of, and words that don't belong on a shelf. A headline with one of these is left out, wherever it came from. */
export const LURES = /\b(usdt|vcc|cheats?|aimbot|wallhack|mod menu|cracked|keygen|activator|executor|iptv|nsfw|porn|girlfriend|casino|betting tips|dpi bypass|wallet recovery|seed phrase|free robux|undress|sex|mistress|retards?|fuck\w*)\b/i;

/** Every source once. One that fails is reported, and the others go on. */
export async function collect({ feeds, blockedSites }, from, to) {
  const report = [], found = [];
  const run = async (name, fn) => {
    try {
      const got = (await fn()).filter((s) => s.title && s.at && !LURES.test(s.title) && Date.parse(s.at) >= from && Date.parse(s.at) <= to && /^https?:/.test(s.url));
      found.push(...got); report.push({ name, stories: got.length });
    } catch (e) { report.push({ name, stories: 0, error: e.message }); }
  };
  await Promise.all([
    run('Hacker News', () => hackerNews(from, to)), run('GitHub', () => github(from, to)), run('Hugging Face papers', () => hfPapers(from, to)),
    run('Hugging Face models', () => hfModels(from)), run('DEV', () => dev(from, to)),
    (async () => { const queue = [...feeds]; await Promise.all(Array.from({ length: 8 }, async () => { for (let f; (f = queue.shift());) await run(f.name, () => feed(f)); })); })(),
  ]);
  const blocked = (url) => { const h = new URL(url).hostname; return blockedSites.some((b) => h === b || h.endsWith(`.${b}`)); };
  // A site that doesn't want programs to visit can still be linked by people: the discussion is what's kept
  const stories = found.flatMap((s) => { try { return blocked(s.url) ? (s.talk ? [{ ...s, url: s.talk }] : []) : [{ ...s, title: s.title.slice(0, 220), url: cleanUrl(s.url) }]; } catch { return []; } });
  return { stories, report };
}
