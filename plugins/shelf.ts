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
import type { DayRow, Story, Topic, TopicFile } from '../src/data/types';
// @ts-expect-error plain ESM, shared with the daily run
import { config, listDays, loadStories, readDay, topics as catalogue } from '../scripts/shelf.mjs';
// @ts-expect-error plain ESM
import { addDays, heatOf, kindOf, publisherOf } from '../scripts/core.mjs';
// @ts-expect-error plain ESM
import { GROUPS } from '../scripts/catalogue.mjs';

const SITE = 'https://top.promptuary.in';
const SITE_NAME = 'Promptuary Top Shelf';
const SITE_DESC = 'What AI and the technology around it is talking about today: up to a thousand topics in order of buzz, each with its latest stories.';
const SPARK_DAYS = 14, STORY_DAYS = 90, STORIES_MAX = 150;

interface Raw { title: string; url: string; at: string; from: string; points?: number; comments?: number; talk?: string; source?: string; topics: string[] }
type RawRow = [string, number, number, number, { title: string; url: string; at: string }?];
interface RawDay { day: string; at: string; stories: number; topics: RawRow[] }
interface Entry { id: string; name: string; group: string; blurb: string }

const esc = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
export const longDay = (day: string) => new Date(`${day}T12:00:00Z`).toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' });

/** Everything the site shows, worked out once. */
function make() {
  const names: string[] = listDays();
  const days: RawDay[] = names.map((d) => readDay(d));
  const today = days.at(-1)!;
  const ranks = days.map((d) => new Map(d.topics.map((r, i) => [r[0], { rank: i + 1, score: r[1] }])));
  const stories: Raw[] = loadStories(addDays(today.day, -STORY_DAYS));
  const by = new Map<string, Raw[]>();
  for (const s of stories) for (const id of s.topics) { if (!by.has(id)) by.set(id, []); by.get(id)!.push(s); }

  const last = ranks.length - 1;
  const row = new Map(today.topics.map((r) => [r[0], r]));
  const topics: Topic[] = (catalogue as Entry[]).map((t) => {
    const r = row.get(t.id), now = ranks[last].get(t.id);
    return {
      id: t.id, name: t.name, group: t.group, blurb: t.blurb,
      rank: now?.rank ?? 0, before: ranks[last - 1]?.get(t.id)?.rank ?? 0, weekAgo: ranks[last - 7]?.get(t.id)?.score ?? 0,
      score: now?.score ?? 0, stories: r?.[2] ?? 0, sites: r?.[3] ?? 0,
      spark: ranks.slice(-SPARK_DAYS).map((d) => d.get(t.id)?.score ?? 0),
      ...(r?.[4] && { top: r[4] }),
    };
  }).sort((a, b) => (a.rank || 1e9) - (b.rank || 1e9) || a.name.localeCompare(b.name));

  const total = new Map([...by].map(([id, list]) => [id, list.length]));
  const files = topics.map(({ id }): TopicFile => {
    const list = by.get(id) ?? [], with_ = new Map<string, number>();
    for (const s of list) for (const other of s.topics) if (other !== id) with_.set(other, (with_.get(other) ?? 0) + 1);
    // Topics that share more stories with this one than their size explains
    const related = [...with_].filter(([, n]) => n >= 2).map(([o, n]) => [o, n / Math.sqrt(total.get(o)!)] as const).sort((a, b) => b[1] - a[1]).slice(0, 6).map(([o]) => o);
    const newest = [...list].sort((a, b) => (a.at < b.at ? 1 : -1));
    const shown = newest.length > STORIES_MAX ? [...newest].sort((a, b) => heatOf(b) - heatOf(a)).filter((s, i) => i < STORIES_MAX / 2 || newest.indexOf(s) < STORIES_MAX / 2).sort((a, b) => (a.at < b.at ? 1 : -1)).slice(0, STORIES_MAX) : newest;
    return {
      id, related, total: list.length,
      days: names.map((d, i) => [d, ranks[i].get(id)?.rank ?? 0, ranks[i].get(id)?.score ?? 0] as [string, number, number]).slice(-60),
      stories: shown.map((s): Story => {
        const own = s.url === s.talk;
        return {
          title: s.title, url: s.url, at: s.at, kind: kindOf(s), site: s.source ?? (/arxiv\.org/.test(s.url) ? 'arXiv' : publisherOf(s.url).replace(/^(youtube\.com|reddit\.com)\/.*/, '$1')),
          ...(s.points && { points: s.points }), ...(s.comments && { comments: s.comments }), ...(s.talk && !own && { talk: s.talk }), from: s.from as Story['from'],
        };
      }),
    };
  });
  const past = days.map((d, i) => ({ day: d.day, at: d.at, topics: d.topics.map((r): DayRow => [r[0], r[1], r[2], r[3], ranks[i - 1]?.get(r[0])?.rank ?? 0, ...(r[4] ? [r[4]] : [])] as DayRow) }));
  const report = JSON.parse(readFileSync(resolve('data/report.json'), 'utf8'));
  const meta = {
    day: today.day, at: today.at, days: names, ranked: today.topics.length, catalogue: topics.length, stories: today.stories,
    sources: config.feeds.length + 5, asked: report.sources, failed: report.failed.map((f: { name: string }) => f.name),
    groups: GROUPS.map(({ id, label, facet }: { id: string; label: string; facet: string }) => ({ id, label, facet })),
  };
  return { meta, topics, files, past, days };
}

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
      const ranked = topics.filter((t) => t.rank);

      page('/', {
        title: 'Top Shelf', share: `${SITE_NAME}: what AI is talking about today`, desc: SITE_DESC,
        plain: `<h1>What AI is talking about today</h1><p>${longDay(meta.day)}</p><ol>${ranked.map((t) => `<li>${link(t.id)}: ${esc(t.blurb)}</li>`).join('')}</ol>`,
        ld: { '@context': 'https://schema.org', '@type': 'ItemList', name: `AI topics by buzz, ${longDay(meta.day)}`, itemListElement: ranked.slice(0, 50).map((t) => ({ '@type': 'ListItem', position: t.rank, name: t.name, url: `${SITE}/t/${t.id}` })) },
      });
      page('/about', { title: 'About · Top Shelf', desc: 'How the ranking is counted, where the stories come from, and what it can get wrong.' });
      page('/following', { title: 'Following · Top Shelf', desc: 'The topics you follow, kept in your browser.', hide: true });
      for (const d of days) page(`/day/${d.day}`, {
        title: `${longDay(d.day)} · Top Shelf`, desc: `On ${longDay(d.day)}, AI was talking about ${d.topics.slice(0, 5).map((r) => name.get(r[0])).join(', ')}.`,
        plain: `<h1>${longDay(d.day)}</h1><ol>${d.topics.slice(0, 100).map((r) => `<li>${link(r[0])}</li>`).join('')}</ol>`,
      });
      files.forEach((f, i) => {
        const t = topics[i];
        page(`/t/${t.id}`, {
          title: `${t.name} · Top Shelf`, share: t.rank ? `${t.name}: number ${t.rank} on the shelf` : t.name, desc: `${t.blurb} The latest stories, sorted by date.`,
          plain: `<h1>${esc(t.name)}</h1><p>${esc(t.blurb)}</p><ul>${f.stories.slice(0, 20).map((s) => `<li><a href="${esc(s.url)}">${esc(s.title)}</a>, ${s.at.slice(0, 10)}</li>`).join('')}</ul>`,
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
      const urls: [string, string][] = [['/', meta.day], ['/about', meta.day], ...days.map((d): [string, string] => [`/day/${d.day}`, d.day]), ...files.filter((f) => f.stories.length).map((f): [string, string] => [`/t/${f.id}`, f.stories[0].at.slice(0, 10)])];
      put('sitemap.xml', `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
${urls.map(([u, d]) => `  <url><loc>${SITE}${u}</loc><lastmod>${d}</lastmod></url>`).join('\n')}
</urlset>
`);
      put('robots.txt', `User-agent: *\nAllow: /\nSitemap: ${SITE}/sitemap.xml\n`);
    },
  };
}
