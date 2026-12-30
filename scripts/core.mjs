/**
 * The rules of the ranking, with no network, disk or clock, so they can be tested.
 * Matching: which topics a headline is about. Ranking: how much buzz each topic has at a moment.
 */
const DAY = 86_400_000;

/* ── Words ─────────────────────────────────────────────────── */
/** "GPT-5.5's C++ port" → GPT, 5.5, s, C++, port. Dots stay inside words, + and # at the end of one. */
export const tokens = (text) => text.normalize('NFKC').match(/[\p{L}\p{N}]+(?:\.[\p{L}\p{N}]+)*[+#]*/gu) ?? [];

/** The same word, or its plural when it's long enough to have one. */
const variants = (w) => (/^[a-z]{3,}$/.test(w) ? (/(s|x|ch|sh)$/.test(w) ? [w, `${w}es`] : /[^aeiou]y$/.test(w) ? [w, `${w}s`, `${w.slice(0, -1)}ies`] : [w, `${w}s`]) : [w]);

/**
 * Compiles the catalogue. An alias is a phrase; "=RAG" only matches with those capitals;
 * "Cursor + editor|ide|agent" only matches when one of the other words is in the text too.
 */
export function makeMatcher(topics) {
  const first = new Map();
  for (const t of topics) for (const raw of [...(t.nameIsAlias === false ? [] : [t.name]), ...t.aliases]) {
    const [phrase, context] = raw.split(' + ');
    const exact = phrase.startsWith('=');
    const words = tokens(phrase.replace(/^=/, ''));
    if (!words.length) throw new Error(`${t.id}: the alias “${raw}” has no words`);
    const low = words.map((w) => w.toLowerCase());
    const needs = context ? context.split('|').map((c) => tokens(c.toLowerCase()).join(' ')) : null;
    const entry = { id: t.id, words: exact ? words : low, last: exact ? [words.at(-1), `${words.at(-1)}s`] : variants(low.at(-1)), exact, needs };
    for (const start of low.length === 1 ? new Set(entry.last.map((w) => w.toLowerCase())) : [low[0]]) {
      if (!first.has(start)) first.set(start, []);
      first.get(start).push(entry);
    }
  }
  return (text) => {
    const words = tokens(text), low = words.map((w) => w.toLowerCase()), whole = ` ${low.join(' ')} `;
    const found = new Set();
    for (let i = 0; i < words.length; i++) for (const e of first.get(low[i]) ?? []) {
      if (found.has(e.id)) continue;
      const n = e.words.length, from = e.exact ? words : low;
      if (i + n > words.length || !e.last.includes(from[i + n - 1])) continue;
      let same = true;
      for (let k = 0; k < n - 1 && same; k++) same = from[i + k] === e.words[k];
      if (same && (!e.needs || e.needs.some((w) => whole.includes(` ${w} `) || whole.includes(` ${w}s `)))) found.add(e.id);
    }
    return [...found];
  };
}

/* ── Stories ───────────────────────────────────────────────── */
/** One address per page: no tracking, no www, no trailing slash. */
export function cleanUrl(url) {
  const u = new URL(url);
  u.hash = '';
  for (const k of [...u.searchParams.keys()]) if (/^(utm_|ref$|source$|fbclid|gclid|mc_)/i.test(k)) u.searchParams.delete(k);
  return u.href.replace(/\/$/, '');
}
export const keyOf = (url) => cleanUrl(url).replace(/^https?:\/\/(www\.)?/, '').toLowerCase();

const SHARED = /(^|\.)(github\.com|gitlab\.com|dev\.to|huggingface\.co|medium\.com|x\.com|twitter\.com|youtube\.com)$/;
/** Who published it. On a site many people share, that's the account and not the site. */
export function publisherOf(url) {
  const u = new URL(url), host = u.hostname.replace(/^(www|m)\./, '');
  if (/arxiv\.org$/.test(host)) return keyOf(url); // every paper has its own authors
  return SHARED.test(host) ? `${host}/${u.pathname.split('/')[1]?.toLowerCase()}` : host;
}

/** A story the ranking takes: what kind of thing it is, where it was found and what people did with it. */
const VOTES = { hn: [0.5, 1.2], hf: [1, 1], model: [0.5, 0.9], repo: [-1, 0.75], dev: [0, 0.6] };
export function heatOf({ from, points = 0, comments = 0 }) {
  if (from === 'own') return 0; // our own sites are shown, and never counted
  if (from === 'lab') return 5;
  if (from === 'blog' || from === 'news') return 4;
  const [base, k] = VOTES[from];
  return Math.max(0.3, base + k * Math.log1p(points + comments / 2));
}

/** The same page found twice is one story, with the most votes it got anywhere. */
export function mergeStories(list) {
  const by = new Map();
  for (const s of list) {
    const k = keyOf(s.url), had = by.get(k);
    if (!had) { by.set(k, { ...s }); continue; }
    const [a, b] = heatOf(had) >= heatOf(s) ? [had, s] : [s, had];
    by.set(k, { ...a, at: had.at < s.at ? had.at : s.at, points: Math.max(a.points ?? 0, b.points ?? 0) || undefined, comments: Math.max(a.comments ?? 0, b.comments ?? 0) || undefined, talk: a.talk ?? b.talk });
  }
  return [...by.values()];
}

/* ── Buzz ──────────────────────────────────────────────────── */
export const RULES = { halfLife: 2.5, window: 28, recentDays: 7, usualFrom: 6, minLift: 0.6, maxLift: 2.6, cushion: 14 };

/**
 * How much buzz each topic has at `now`.
 * recent: every story's heat, halved every 2.5 days. The second story from one publisher counts half, the third a third.
 * lift:   recent, against what this topic usually gets. A cushion stops one story from looking like a boom.
 * spread: how many different publishers wrote about it this week.
 * weight: subjects that are AI count in full, the technology around it a little less.
 */
export function rank(stories, now, weightOf = () => 1, R = RULES) {
  const by = new Map();
  for (const s of stories) {
    const age = (now - Date.parse(s.at)) / DAY;
    if (age < 0 || age > R.window) continue;
    for (const id of s.topics) { if (!by.has(id)) by.set(id, []); by.get(id).push({ s, age, heat: heatOf(s) }); }
  }
  const out = [];
  for (const [id, list] of by) {
    const seen = new Map();
    let recent = 0, before = 0, week = 0;
    const sites = new Set();
    for (const x of list.sort((a, b) => b.heat * 0.5 ** (b.age / R.halfLife) - a.heat * 0.5 ** (a.age / R.halfLife))) {
      if (!x.heat) continue;
      const who = publisherOf(x.s.url), n = (seen.get(who) ?? 0) + 1;
      seen.set(who, n);
      recent += (x.heat / n) * 0.5 ** (x.age / R.halfLife);
      if (x.age >= R.usualFrom) before += x.heat / n;
      if (x.age < R.recentDays) { week++; sites.add(who); }
    }
    if (!recent) continue;
    const usual = (before / (R.window - R.usualFrom)) * (R.halfLife / Math.LN2);
    const lift = Math.min(R.maxLift, Math.max(R.minLift, (recent + R.cushion) / (usual + R.cushion)));
    const spread = 1 + 0.25 * Math.log1p(sites.size);
    out.push({ id, buzz: recent ** 0.8 * lift * spread * weightOf(id), lift, stories: week, sites: sites.size });
  }
  out.sort((a, b) => b.buzz - a.buzz || a.id.localeCompare(b.id));
  const top = out[0]?.buzz ?? 1;
  return out.map((t, i) => ({ ...t, rank: i + 1, score: Math.max(1, Math.round(100 * Math.sqrt(t.buzz / top))) }));
}

/** The story that says most about why a topic is where it is: strong, recent and not our own. */
export const topStory = (stories, now, R = RULES) => stories.reduce((best, s) => {
  const age = (now - Date.parse(s.at)) / DAY, value = age < 0 || age > 14 ? 0 : heatOf(s) * 0.5 ** (age / R.halfLife);
  return value > (best?.value ?? 0) ? { s, value } : best;
}, null)?.s;

/** What kind of thing a story links to. */
export const kindOf = ({ url, from }) => (/^https:\/\/(www\.)?arxiv\.org\//.test(url) || from === 'hf' ? 'paper' : from === 'repo' || from === 'model' || /^https:\/\/(github\.com|gitlab\.com|codeberg\.org)\/[^/]+\/[^/]+$/.test(url) ? 'project' : 'article');

/* ── Days ──────────────────────────────────────────────────── */
/** The day somewhere, as YYYY-MM-DD. */
export const dayIn = (time, timeZone) => new Intl.DateTimeFormat('en-CA', { timeZone, year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date(time));
export const addDays = (day, n) => new Date(Date.parse(`${day}T12:00:00Z`) + n * DAY).toISOString().slice(0, 10);
/** Six in the morning in India on that day: when the daily run starts. */
export const runTime = (day) => Date.parse(`${day}T06:00:00+05:30`);

/** Whether robots.txt lets a visitor with this name open a path. */
export function robotsAllow(robots, path, agent = 'claude-user') {
  const groups = [];
  let open = false;
  for (const line of robots.split(/\r?\n/)) {
    const m = /^\s*(user-agent|allow|disallow)\s*:\s*([^#]*)/i.exec(line);
    if (!m) continue;
    const key = m[1].toLowerCase(), value = m[2].trim();
    if (key === 'user-agent') {
      if (!open) groups.push({ agents: [], rules: [] });
      open = true;
      groups.at(-1).agents.push(value.toLowerCase());
    } else { open = false; if (value) groups.at(-1)?.rules.push({ allow: key === 'allow', path: value }); }
  }
  const own = groups.filter((g) => g.agents.includes(agent));
  const rules = (own.length ? own : groups.filter((g) => g.agents.includes('*'))).flatMap((g) => g.rules);
  const hit = rules
    .filter((r) => new RegExp(`^${r.path.replace(/[.+?^{}()|[\]\\]/g, '\\$&').replace(/\*/g, '.*').replace(/\$(?!$)/g, '\\$')}`).test(path))
    .sort((a, b) => b.path.length - a.path.length || Number(b.allow) - Number(a.allow))[0];
  return hit?.allow ?? true;
}

/* ── New subjects ──────────────────────────────────────────── */
const DULL = new Set('the a an and or of for to in on with your you my our we is are was be it this that how why what when who from by at as vs via new using use into not no i do does can will has have just all more than now one first built build building show ask hn'.split(' '));
/** Names in headlines that no topic covers yet, by how many publishers use them. For whoever looks after the catalogue. */
export function candidates(stories, match, min = 4) {
  const seen = new Map();
  for (const s of stories) {
    const words = tokens(s.title.replace(/^(Show|Ask|Launch) HN:?/, ''));
    for (let n = 1; n <= 3; n++) for (let i = 0; i + n <= words.length; i++) {
      const part = words.slice(i, i + n);
      if (DULL.has(part[0].toLowerCase()) || DULL.has(part.at(-1).toLowerCase()) || part.some((w) => /^\d+$/.test(w))) continue;
      if (n === 1 && !/^(\p{Lu}.*[\p{Lu}\d.]|\p{Lu}\p{Ll}{3,})/u.test(part[0])) continue;
      const phrase = part.join(' '), k = phrase.toLowerCase();
      if (!seen.has(k)) seen.set(k, { phrase, who: new Set(), titles: [] });
      const e = seen.get(k);
      e.who.add(publisherOf(s.url));
      if (e.titles.length < 3) e.titles.push(s.title);
    }
  }
  return [...seen.values()].filter((e) => e.who.size >= min && !match(e.phrase).length)
    .map(({ phrase, who, titles }) => ({ phrase, publishers: who.size, titles })).sort((a, b) => b.publishers - a.publishers);
}
