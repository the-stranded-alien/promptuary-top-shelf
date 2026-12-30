/**
 * Turns data/ and config/ into the site.
 *
 * - `virtual:shelf`: today's first hundred, the days there are and a few totals, inside the app,
 *   so the first page needs no second request.
 * - /data/today.json: every topic. /data/days/<day>.json: a past day. /data/topics/<id>.json: a topic's
 *   stories and its days. The pages ask for these when they need them.
 * - On build also a page of HTML per address (title, description, links without JavaScript), rss.xml,
 *   sitemap.xml and robots.txt.
 */
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import type { Plugin } from 'vite';
import type { DayRow, Product, Project, SearchFile, SkillsFile, Story, Topic, TopicFile } from '../src/data/types';
// @ts-expect-error plain ESM, shared with the daily run
import { config, countPast, FIRST_DAY, listDays, loadProjects, loadRepos, loadStories, loadWikipedia, showDay, topics as catalogue } from '../scripts/shelf.mjs';
// @ts-expect-error plain ESM
import { heatOf, kindOf, monthsBetween, overall, publisherOf } from '../scripts/core.mjs';
// @ts-expect-error plain ESM
import { GROUPS, loadCuration, loadGuides, loadRetired, loadSkills, loadTools } from '../scripts/catalogue.mjs';

const SITE = 'https://top.promptuary.in';
const SITE_NAME = 'Promptuary Top Shelf';
const SITE_DESC = 'Everything buzzing in AI: over a thousand topics ranked by how much they matter, each with its products, projects, releases and latest stories.';
const NOW_DAYS = 45, SPARK_DAYS = 14, STORIES_MAX = 300, SEARCH_STORIES = 15000;

interface Raw { title: string; url: string; at: string; from: string; points?: number; comments?: number; talk?: string; source?: string; topics: string[] }
type RawRow = [string, number, number, number, { title: string; url: string; at: string }?];
interface RawDay { day: string; at: string; stories: number; topics: RawRow[] }
interface RawProject { name: string; text: string; stars: number; made: string; pushed?: string; lang?: string; home?: string; release?: { tag: string; name?: string; url: string; at: string }; was: [string, number][]; topics: string[] }
interface Curated { updated: string; line?: string; now?: { text: string; url: string }[]; picks?: { title: string; url: string; why: string; at: string }[] }
interface Lasting { id: string; place: number; weight: number; close: number; months: number[] }
interface Entry { id: string; name: string; group: string; blurb: string }

const esc = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
export const longDay = (day: string) => new Date(`${day}T12:00:00Z`).toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' });

const RECENT = 90;
/** Everything the site shows, worked out once. */
function make() {
  const all: Raw[] = loadStories(), kept: string[] = listDays();
  const days: RawDay[] = [...countPast(FIRST_DAY, kept[0], all), ...kept.map((d) => showDay(d))];
  const names = days.map((d) => d.day), today = days.at(-1)!, last = days.length - 1;
  const ranks = days.map((d) => new Map(d.topics.map((r, i) => [r[0], { rank: i + 1, score: r[1] }])));
  const by = new Map<string, Raw[]>();
  for (const s of all) if (s.at >= FIRST_DAY) for (const id of s.topics) { if (!by.has(id)) by.set(id, []); by.get(id)!.push(s); }
  for (const list of by.values()) list.sort((a, b) => (a.at < b.at ? 1 : -1));

  const projects: RawProject[] = loadProjects(), built = new Map<string, RawProject[]>();
  for (const p of projects) for (const id of p.topics) { if (!built.has(id)) built.set(id, []); built.get(id)!.push(p); }
  // One that names eight tools is about none of them: the stars are shared between its topics
  for (const list of built.values()) list.sort((a, b) => b.stars / b.topics.length - a.stars / a.topics.length);

  const months: string[] = monthsBetween(FIRST_DAY.slice(0, 7), today.day.slice(0, 7));
  const AI_GROUPS = ['agents', 'models', 'techniques'];
  const lasting = new Map((overall(catalogue, all, months, (t: Entry) => AI_GROUPS.includes(t.group), (id: string) => (built.get(id) ?? []).slice(0, 10).reduce((n, p) => n + p.stars, 0)) as Lasting[]).map((r) => [r.id, r]));

  const curation: Map<string, Curated> = loadCuration(catalogue), stale = new Date(Date.parse(today.at) - NOW_DAYS * 864e5).toISOString().slice(0, 10);
  const areas: SkillsFile['areas'] = loadSkills(catalogue), skill = new Map(areas.flatMap((a) => a.skills.map((s) => [s.id, { ...s, area: a.name }] as const)));
  const row = new Map(today.topics.map((r) => [r[0], r]));
  const topics: Topic[] = (catalogue as Entry[]).map((t) => {
    const r = row.get(t.id), now = ranks[last].get(t.id), all_ = lasting.get(t.id)!;
    return {
      id: t.id, name: t.name, group: t.group, blurb: t.blurb,
      place: all_.place, weight: all_.weight, months: all_.months.join(''), total: by.get(t.id)?.length ?? 0, made: built.get(t.id)?.length ?? 0,
      rank: now?.rank ?? 0, before: ranks[last - 1]?.get(t.id)?.rank ?? 0, weekAgo: ranks[last - 7]?.get(t.id)?.score ?? 0,
      score: now?.score ?? 0, stories: r?.[2] ?? 0, sites: r?.[3] ?? 0,
      spark: ranks.slice(-SPARK_DAYS).map((d) => d.get(t.id)?.score ?? 0),
      ...(r?.[4] && { top: r[4] }), ...(curation.get(t.id)?.line && curation.get(t.id)!.updated >= stale && { line: curation.get(t.id)!.line }), ...(skill.has(t.id) && { skill: skill.get(t.id)!.level }),
    };
  }).sort((a, b) => a.place - b.place);

  const guides: Map<string, { text: string; products: { id?: string; name?: string; url?: string; what?: string }[] }> = loadGuides(catalogue), wikipedia: Record<string, { title: string; text: string }> = loadWikipedia();
  const topicOf = new Map(topics.map((t) => [t.id, t])), recent = new Date(Date.parse(today.at) - RECENT * 864e5).toISOString(), lately = all.filter((s) => s.at >= recent);
  const mentions = (name: string) => { const re = new RegExp(`(^|[^\\p{L}\\p{N}])${name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}($|[^\\p{L}\\p{N}])`, 'u'); return lately.filter((s) => re.test(s.title)).length; };
  const productsOf = (id: string): Product[] => (guides.get(id)?.products ?? []).map((p): Product => {
    if (p.id) { const t = topicOf.get(p.id)!; return { id: p.id, name: t.name, what: t.blurb, lately: (by.get(p.id) ?? []).filter((s) => s.at >= recent).length }; }
    return { name: p.name!, url: p.url!, what: `${p.what}.`, lately: mentions(p.name!) };
  }).sort((a, b) => b.lately - a.lately);
  const project = (p: RawProject): Project => ({ name: p.name, text: p.text, stars: p.stars, made: p.made, ...(p.lang && { lang: p.lang }), ...(p.home && { home: p.home }), up: gained(p) });
  const story = (s: Raw): Story => ({
    title: s.title, url: s.url, at: s.at, kind: kindOf(s), site: s.source ?? (/arxiv\.org/.test(s.url) ? 'arXiv' : publisherOf(s.url).replace(/^(youtube\.com|reddit\.com)\/.*/, '$1')),
    ...(s.points && { points: s.points }), ...(s.comments && { comments: s.comments }), ...(s.talk && s.url !== s.talk && { talk: s.talk }), from: s.from as Story['from'],
  });

  const total = new Map([...by].map(([id, list]) => [id, list.length]));
  const files = topics.map(({ id }): TopicFile => {
    const list = by.get(id) ?? [], beside = new Map<string, number>();
    for (const s of list) for (const other of s.topics) if (other !== id) beside.set(other, (beside.get(other) ?? 0) + 1);
    // Topics that share more stories with this one than their size explains
    const related = [...beside].filter(([, n]) => n >= 2).map(([o, n]) => [o, n / Math.sqrt(total.get(o)!)] as const).sort((a, b) => b[1] - a[1]).slice(0, 10).map(([o]) => o);
    const strong = [...list].sort((a, b) => heatOf(b) - heatOf(a)), keep = new Set([...list.slice(0, STORIES_MAX / 2), ...strong.slice(0, STORIES_MAX / 2)]);
    const seen = new Set<string>(), moments = strong.filter((s) => { const m = s.at.slice(0, 7); return s.from !== 'model' && s.from !== 'repo' && !seen.has(m) && heatOf(s) >= 3 && seen.add(m); }).slice(0, 10).sort((a, b) => (a.at < b.at ? 1 : -1));
    const mine = built.get(id) ?? [], half = new Date(Date.parse(today.at) - 200 * 864e5).toISOString().slice(0, 10), top = mine.slice(0, 8);
    const rising = mine.filter((p) => p.stars >= 1000 && p.made >= half && !top.slice(0, 6).includes(p)).sort((a, b) => pace(b, today.at) - pace(a, today.at)).slice(0, 8);
    const note = curation.get(id), guide = guides.get(id), wiki = wikipedia[id];
    const weeks: [string, number, number][] = [];
    for (let i = days.length - 1; i >= 0; i -= 7) { const part = ranks.slice(Math.max(0, i - 6), i + 1).map((d) => d.get(id)); weeks.unshift([names[i], Math.min(...part.map((x) => x?.rank ?? 9999)) % 9999, Math.max(...part.map((x) => x?.score ?? 0))]); }
    let best: [string, number] = ['', 0];
    ranks.forEach((d, i) => { const r = d.get(id)?.rank; if (r && (!best[1] || r <= best[1])) best = [names[i], r]; });
    return {
      id, related, total: list.length, first: list.at(-1)?.at.slice(0, 10) ?? '', weeks, best, close: lasting.get(id)!.close,
      about: guide ? { text: guide.text } : wiki ? { text: wiki.text, from: `https://en.wikipedia.org/wiki/${encodeURIComponent(wiki.title.replace(/ /g, '_'))}` } : null,
      ...(note && { updated: note.updated, ...(note.updated >= stale && note.now && { now: note.now.map((n) => ({ ...n, site: publisherOf(n.url).replace(/^(youtube\.com|reddit\.com)\/.*/, '$1') })) }), ...(note.picks && { picks: note.picks.map((p) => ({ ...p, site: publisherOf(p.url).replace(/^(youtube\.com|reddit\.com)\/.*/, '$1') })) }) }),
      ...(skill.has(id) && { skill: skill.get(id)! }),
      products: productsOf(id),
      projects: top.map(project), rising: rising.map(project), projectCount: mine.length,
      releases: mine.slice(0, 25).filter((p) => p.stars >= 2000 && p.release && p.release.at <= today.at && !/nightly|alpha|beta|canary|snapshot|preview|hotfix|[-.]rc|[-.]dev|\d{8}/i.test(p.release.tag)).sort((a, b) => (a.release!.at < b.release!.at ? 1 : -1)).slice(0, 8).map((p) => ({ project: p.name, ...p.release! })),
      models: list.filter((s) => s.from === 'model').sort((a, b) => (b.points ?? 0) - (a.points ?? 0)).slice(0, 8).map(story),
      papers: list.filter((s) => kindOf(s) === 'paper').sort((a, b) => heatOf(b) - heatOf(a)).slice(0, 8).map(story),
      moments: moments.length > 2 ? moments.map(story) : [],
      stories: list.filter((s) => keep.has(s)).map(story),
    };
  });
  const past = days.map((d, i) => ({ day: d.day, at: d.at, topics: d.topics.map((r): DayRow => [r[0], r[1], r[2], r[3], ranks[i - 1]?.get(r[0])?.rank ?? 0, ...(r[4] ? [r[4]] : [])] as DayRow) }));
  const report = JSON.parse(readFileSync(resolve('data/report.json'), 'utf8'));

  // One search for everything: products, projects and the strongest stories, each with a topic to go to
  const products = new Map<string, SearchFile['products'][number]>();
  for (const f of files) for (const p of f.products) if (p.url && !products.has(p.url)) products.set(p.url, [p.name, p.url, p.what, f.id]);
  const leading = (ids: string[]) => ids.reduce((a, b) => (topicOf.get(a)!.total <= topicOf.get(b)!.total ? a : b)); // the narrower topic says more
  const search: SearchFile = {
    products: [...products.values()], projects: projects.filter((p) => p.topics.length).sort((a, b) => b.stars - a.stars).map((p) => [p.name, p.text.length > 90 ? `${p.text.slice(0, 88).trimEnd()}…` : p.text, p.stars, leading(p.topics)]),
    stories: all.filter((s) => s.topics.length && s.at >= FIRST_DAY && s.from !== 'repo').sort((a, b) => heatOf(b) - heatOf(a)).slice(0, SEARCH_STORIES).map((s) => [s.title, s.url, s.at.slice(0, 10), leading(s.topics)]),
  };
  // Tools to know: chosen by the curator, with stars and a version from GitHub
  const repo: Map<string, RawProject> = loadRepos();
  const tools = (loadTools(catalogue) as Omit<SkillsFile['tools'][number], 'stars'>[]).map((t) => {
    const p = repo.get(t.repo.toLowerCase()), r = p?.release, version = r && r.at <= today.at && !/@|==/.test(r.tag) && /\d+(\.\d+)+/.exec(r.tag)?.[0];
    return { ...t, stars: p?.stars ?? 0, ...(version && { version, url: r.url, at: r.at }) };
  });
  const skills: SkillsFile = { areas, tools };
  const meta = {
    day: today.day, at: today.at, from: names[0], months, ranked: today.topics.length, catalogue: topics.length, stories: all.filter((s) => s.at >= FIRST_DAY).length, projects: projects.length,
    sources: config.feeds.length + 5, asked: report.sources, failed: report.failed.map((f: { name: string }) => f.name),
    curated: curation.size, skills: skill.size,
    groups: GROUPS.map(({ id, label, facet }: { id: string; label: string; facet: string }) => ({ id, label, facet })),
  };
  return { meta, topics, files, past, days, search, skills };
}
/** Stars won in the last weeks, when they were counted before. */
const gained = (p: RawProject) => (p.was.length > 1 ? Math.max(0, p.stars - p.was[Math.max(0, p.was.length - 3)][1]) : 0);
/** Stars a day since it started: what makes a young project rising. */
const pace = (p: RawProject, now: string) => p.stars / Math.max(14, (Date.parse(now) - Date.parse(p.made)) / 864e5);

function shell(html: string, o: { title: string; share?: string; desc: string; path: string; plain?: string; hide?: boolean; ld?: object }) {
  const url = SITE + o.path;
  const tags = [
    `<title>${esc(o.title)}</title>`,
    `<meta name="description" content="${esc(o.desc)}" />`,
    `<link rel="canonical" href="${url}" />`,
    o.hide ? '<meta name="robots" content="noindex" />' : '',
    `<meta property="og:site_name" content="${SITE_NAME}" />`,
    '<meta property="og:type" content="website" />',
    `<meta property="og:title" content="${esc(o.share ?? o.title)}" />`,
    `<meta property="og:description" content="${esc(o.desc)}" />`,
    `<meta property="og:url" content="${url}" />`,
    `<meta property="og:image" content="${SITE}/share.png" />`,
    '<meta property="og:image:width" content="1200" />',
    '<meta property="og:image:height" content="630" />',
    `<meta property="og:image:alt" content="${SITE_NAME}: logo and address" />`,
    '<meta name="twitter:card" content="summary_large_image" />',
    o.ld ? `<script type="application/ld+json">${JSON.stringify(o.ld).replace(/</g, '\\u003c')}</script>` : '',
  ].filter(Boolean).join('\n    ');
  return html
    .replace(/<title>[\s\S]*?<\/title>/, '').replace(/<meta name="description"[^>]*>/, '')
    .replace('<!--head-meta-->', () => tags)
    .replace('<!--plain-->', () => (o.plain ? `<noscript>${o.plain}</noscript>` : ''));
}

const VIRTUAL = 'virtual:shelf', RESOLVED = `\0${VIRTUAL}`;

export default function shelfPlugin(): Plugin {
  let outDir = 'dist', isBuild = false, made: ReturnType<typeof make> | null = null;
  const get = () => (made ??= make());
  const filesOf = (m: ReturnType<typeof make>) => new Map<string, () => unknown>([
    ['/data/today.json', () => ({ meta: m.meta, topics: m.topics })],
    ['/data/search.json', () => m.search],
    ['/data/skills.json', () => m.skills],
    ...m.past.map((d) => [`/data/days/${d.day}.json`, () => d] as const),
    ...m.files.map((f) => [`/data/topics/${f.id}.json`, () => f] as const),
  ]);

  return {
    name: 'promptuary-shelf',
    configResolved(c) { outDir = resolve(c.root, c.build.outDir); isBuild = c.command === 'build'; },
    resolveId: (id) => (id === VIRTUAL ? RESOLVED : undefined),
    load(id) {
      if (id !== RESOLVED) return;
      const { meta, topics } = get();
      return `export const meta = ${JSON.stringify(meta)};\nexport const first = ${JSON.stringify(topics.slice(0, 100))};`;
    },
    configureServer(server) {
      const files = filesOf(get());
      server.middlewares.use((req, res, next) => {
        const file = files.get(decodeURIComponent((req.url ?? '').split('?')[0]));
        if (!file) return next();
        res.setHeader('content-type', 'application/json');
        res.end(JSON.stringify(file()));
      });
    },
    closeBundle() {
      if (!isBuild) return;
      const m = get(), { meta, topics, files, days } = m;
      const put = (path: string, text: string) => { const f = join(outDir, path); mkdirSync(dirname(f), { recursive: true }); writeFileSync(f, text); };
      for (const [path, value] of filesOf(m)) put(path, JSON.stringify(value()));

      const index = readFileSync(join(outDir, 'index.html'), 'utf8');
      const page = (path: string, o: Omit<Parameters<typeof shell>[1], 'path'>) => put(path === '/' ? 'index.html' : `${path}/index.html`, shell(index, { ...o, path }));
      const name = new Map(topics.map((t) => [t.id, t.name]));
      const link = (id: string) => `<a href="/t/${id}">${esc(name.get(id)!)}</a>`;
      const ranked = topics.filter((t) => t.rank).sort((a, b) => a.rank - b.rank);

      page('/', {
        title: 'Top Shelf', share: `${SITE_NAME}: everything buzzing in AI`, desc: SITE_DESC,
        plain: `<h1>Everything buzzing in AI</h1><ol>${topics.map((t) => `<li>${link(t.id)}: ${esc(t.blurb)}</li>`).join('')}</ol>`,
        ld: { '@context': 'https://schema.org', '@type': 'ItemList', name: 'Topics that matter in AI', itemListElement: topics.slice(0, 50).map((t) => ({ '@type': 'ListItem', position: t.place, name: t.name, url: `${SITE}/t/${t.id}` })) },
      });
      page('/today', { title: 'Today · Top Shelf', share: 'What AI is talking about today', desc: `On ${longDay(meta.day)}, AI is talking about ${ranked.slice(0, 5).map((t) => t.name).join(', ')}.`, plain: `<h1>What AI is talking about today</h1><ol>${ranked.slice(0, 100).map((t) => `<li>${link(t.id)}: ${esc(t.blurb)}</li>`).join('')}</ol>` });
      page('/skills', {
        title: 'Skills · Top Shelf', share: 'What to know to build with AI', desc: `${meta.skills} skills for people who build with AI, from tool calling to fine-tuning: why each is worth learning, and where to start.`,
        plain: `<h1>What to know to build with AI</h1>${m.skills.areas.map((a) => `<h2>${esc(a.name)}</h2><ul>${a.skills.map((s) => `<li>${link(s.id)}: ${esc(s.why)} ${s.start.map((x) => `<a href="${esc(x.url)}">${esc(x.name)}</a>`).join(', ')}</li>`).join('')}</ul>`).join('')}`,
      });
      page('/about', { title: 'About · Top Shelf', desc: 'How the ranking is counted, where the stories come from, and what it can get wrong.' });
      page('/following', { title: 'Following · Top Shelf', desc: 'The topics you follow, kept in your browser.', hide: true });
      // An address that was once a topic sends people on
      for (const [id, { to }] of loadRetired() as Map<string, { to: string }>) {
        const target = to ? `/t/${to}/` : '/';
        put(`t/${id}/index.html`, `<!doctype html><html lang="en"><meta charset="utf-8"><title>Top Shelf</title><meta name="robots" content="noindex"><link rel="canonical" href="${SITE}${target}"><meta http-equiv="refresh" content="0; url=${target}"><p>This topic left the shelf. <a href="${target}">Go on</a>.</p></html>`);
      }
      for (const d of days) page(`/day/${d.day}`, {
        title: `${longDay(d.day)} · Top Shelf`, desc: `On ${longDay(d.day)}, AI was talking about ${d.topics.slice(0, 5).map((r) => name.get(r[0])).join(', ')}.`,
        plain: `<h1>${longDay(d.day)}</h1><ol>${d.topics.slice(0, 100).map((r) => `<li>${link(r[0])}</li>`).join('')}</ol>`,
      });
      files.forEach((f, i) => {
        const t = topics[i];
        page(`/t/${t.id}`, {
          title: `${t.name} · Top Shelf`, share: `${t.name}: number ${t.place} in AI`, desc: `${t.blurb} Products, projects, releases and the latest stories.`,
          plain: `<h1>${esc(t.name)}</h1><p>${esc(f.about?.text ?? t.blurb)}</p>${f.products.length ? `<ul>${f.products.map((p) => `<li><a href="${esc(p.url ?? `/t/${p.id}`)}">${esc(p.name)}</a>: ${esc(p.what)}</li>`).join('')}</ul>` : ''}<ul>${f.stories.slice(0, 20).map((s) => `<li><a href="${esc(s.url)}">${esc(s.title)}</a>, ${s.at.slice(0, 10)}</li>`).join('')}</ul>`,
          hide: !f.stories.length,
        });
      });

      const items = [...days].reverse().slice(0, 30).map((d) => `    <item>
      <title>${longDay(d.day)}: ${esc(d.topics.slice(0, 3).map((r) => name.get(r[0])).join(', '))}</title>
      <link>${SITE}/day/${d.day}</link>
      <guid isPermaLink="true">${SITE}/day/${d.day}</guid>
      <pubDate>${new Date(d.at).toUTCString()}</pubDate>
      <description>${esc(`<ol>${d.topics.slice(0, 20).map((r) => `<li><a href="${SITE}/t/${r[0]}">${esc(name.get(r[0])!)}</a>${r[4] ? `: ${esc(r[4].title)}` : ''}</li>`).join('')}</ol>`)}</description>
    </item>`).join('\n');
      put('rss.xml', `<?xml version="1.0" encoding="UTF-8"?>
<rss version="2.0" xmlns:atom="http://www.w3.org/2005/Atom">
  <channel>
    <title>${SITE_NAME}</title>
    <link>${SITE}</link>
    <description>${esc(SITE_DESC)}</description>
    <language>en</language>
    <atom:link href="${SITE}/rss.xml" rel="self" type="application/rss+xml" />
${items}
  </channel>
</rss>
`);
      const urls: [string, string][] = [['/', meta.day], ['/today', meta.day], ['/skills', meta.day], ['/about', meta.day], ...days.map((d): [string, string] => [`/day/${d.day}`, d.day]), ...files.filter((f) => f.stories.length).map((f): [string, string] => [`/t/${f.id}`, f.stories[0].at.slice(0, 10)])];
      put('sitemap.xml', `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
${urls.map(([u, d]) => `  <url><loc>${SITE}${u}</loc><lastmod>${d}</lastmod></url>`).join('\n')}
</urlset>
`);
      put('robots.txt', `User-agent: *\nAllow: /\nSitemap: ${SITE}/sitemap.xml\n`);
    },
  };
}
