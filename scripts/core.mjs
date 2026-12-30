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

// Ways around a price, a limit or a lock: popular, and no use to our readers
export const JUNK = /jailbreak|bypass|crack(ed|er)?\b|nulled|unlimited|free[- ](claude|gpt|codex|api)|zero[- ]token|account (pool|switch|manag)|multi-account|\brelay\b|leaked|system prompts of|cheat|undetected|reset (the )?trial|\bvpn\b|airdrop/i;
/** The least it takes to be on the shelf. Labs, blogs and news sites were chosen one by one, so what they write passes. */
export const LEAST = { hn: 10, hf: 10, dev: 25, repo: 300, model: 75, project: 500 };
const COPY = /\b(gguf|awq|gptq|mlx|nvfp4|fp8|int[48]|w\d+a\d+|\d-?bit|comfyui|abliterated|uncensored|heretic|onnx|lora|repack\w*)\b/i;
/** Most of the letters are ones an English reader can read. */
export const readable = (text) => { const letters = text.match(/\p{L}/gu) ?? []; return letters.filter((c) => /\p{Script=Latin}/u.test(c)).length >= letters.length * 0.7; };
export function worth({ from, points = 0, title, url = '' }) {
  if (!readable(title)) return false;
  if ((from === 'repo' || from === 'model') && JUNK.test(title)) return false;
  if (from === 'model' && COPY.test(title)) return false; // somebody else's model, packed again
  if (from === 'hn' && points < (/^ask hn|\[video\]$|youtube\.com|youtu\.be/i.test(`${title}`) || /youtu\.?be/.test(url) ? 60 : /^show hn/i.test(title) ? 25 : LEAST.hn)) return false;
  return points >= (LEAST[from] ?? 0) || !(from in LEAST);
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

/* ── Overall ───────────────────────────────────────────────── */
/** Words that make a headline one about AI, whatever its topic is. */
export const AI_WORDS = /\b(A\.?I\.?|AGI|LLMs?|GPT\S*|ChatGPT|OpenAI|Anthropic|Claude|Gemini|DeepSeek|Qwen\S*|Mistral|Llama|Grok|Copilot|Codex|DeepMind|xAI|Hugging ?Face|agents?|agentic|chatbots?|neural|transformers?|diffusion|language models?|machine learning|deep learning|inference|vibe[- ]cod\w*|MCP|RAG|GenAI|foundation models?|world models?|reinforcement learning|robots?|humanoids?|embeddings?|open weights?)\b/i;
/** What every month was collected with the same care: older months only have what many people voted for. */
export const comparable = (s) => (s.from === 'hn' && s.points >= 10) || (s.from === 'hf' && s.points >= 5) || (s.from === 'dev' && s.points >= 40) || (s.from === 'model' && s.points >= 500);
export const monthOf = (at) => at.slice(0, 7);
export function monthsBetween(from, to) {
  const out = [];
  for (let [y, m] = from.split('-').map(Number); ; m === 12 ? (y++, m = 1) : m++) { const k = `${y}-${String(m).padStart(2, '0')}`; out.push(k); if (k >= to) return out; }
}
export const OVERALL = { halfLife: 9, damp: 0.75, floor: 0.06, cushion: 6, paper: 0.5 };
/**
 * Every topic, whatever the day: how much it matters in AI.
 * attention: each month's heat, damped so one loud month can't beat a steady topic, halved every nine months.
 * closeness: 1 for a topic that is AI itself (`isAi`). For any other, the share of its headlines that are about AI.
 * projects: a topic people build on counts for more: up to about half as much again for the busiest.
 * Also says how loud each month was, from 0 to 9, against the topic's own loudest.
 */
export function overall(topics, stories, months, isAi, starsOf = () => 0, R = OVERALL) {
  const at = new Map(months.map((m, i) => [m, i])), by = new Map(topics.map((t) => [t.id, { heat: months.map(() => 0), seen: new Map(), n: 0, ai: 0, first: '' }]));
  for (const s of [...stories].sort((a, b) => heatOf(b) - heatOf(a))) {
    if (!comparable(s)) continue;
    const i = at.get(monthOf(s.at)), heat = heatOf(s) * (s.from === 'hf' ? R.paper : 1), who = publisherOf(s.url), ai = AI_WORDS.test(s.title);
    if (i === undefined) continue;
    for (const id of s.topics) {
      const t = by.get(id); if (!t) continue;
      const k = `${i} ${who}`, n = (t.seen.get(k) ?? 0) + 1; t.seen.set(k, n);
      t.heat[i] += heat / n; t.n++; if (ai) t.ai++;
    }
  }
  const last = months.length - 1;
  const rows = topics.map((t) => {
    const { heat, n, ai } = by.get(t.id), top = Math.max(...heat);
    const close = isAi(t) || AI_WORDS.test(t.name) ? 1 : R.floor + (1 - R.floor) * (ai / (n + R.cushion));
    const value = heat.reduce((sum, h, i) => sum + h ** R.damp * 0.5 ** ((last - i) / R.halfLife), 0) * close * (1 + 0.2 * Math.log10(1 + starsOf(t.id) / 1000));
    return { id: t.id, value, close, n, months: heat.map((h) => (top ? (h ? Math.max(1, Math.round((h / top) * 9)) : 0) : 0)) };
  }).sort((a, b) => b.value - a.value || a.id.localeCompare(b.id));
  return rows.map((r, i) => ({ ...r, place: i + 1, weight: rows[0].value ? Math.max(1, Math.round(100 * Math.sqrt(r.value / rows[0].value))) : 1 }));
}
/** The months a topic was in buzz: its loudest, joined with the loud ones beside it. */
export function buzzed(levels) {
  const top = levels.indexOf(Math.max(...levels));
  if (!levels[top]) return null;
  let a = top, b = top;
  while (a > 0 && levels[a - 1] >= 6) a--;
  while (b < levels.length - 1 && levels[b + 1] >= 6) b++;
  return [a, b];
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
/** Eight in the morning in India on that day: when the daily run starts. */
export const runTime = (day) => Date.parse(`${day}T08:00:00+05:30`);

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

/**
 * Names that several places suddenly use: words with a capital, one to three in a row, in the titles of the last `days`,
 * from at least three places, and at most a fifth as often in the 60 days before. For the curator, who decides if one is a topic.
 */
export function rising(stories, now, days = 7) {
  const from = new Date(now - days * 864e5).toISOString(), before = new Date(now - (days + 60) * 864e5).toISOString();
  const fresh = new Map(), old = [];
  for (const s of stories) {
    if (s.at < before || s.at > new Date(now).toISOString()) continue;
    if (s.at < from) { old.push(s.title.toLowerCase()); continue; }
    const words = s.title.replace(/[^\p{L}\p{N}\-.+# ]/gu, ' , ').split(/\s+/).map((w) => w.replace(/^[.-]+|[.-]+$/g, '') || ',');
    let place; try { const u = new URL(s.url); place = /github|arxiv|huggingface|dev\.to|youtube/.test(u.hostname) ? u.hostname + u.pathname.split('/').slice(0, 2).join('/') : u.hostname; } catch { continue; }
    for (let i = 0; i < words.length; i++) for (const n of [1, 2, 3]) {
      const part = words.slice(i, i + n);
      if (part.length < n || part.some((w) => w === ',' || !/^[\p{Lu}\p{N}]/u.test(w)) || !/^\p{Lu}/u.test(part[0]) || (n === 1 && (part[0].length < 4 || i === 0))) continue;
      const name = part.join(' ');
      if (!fresh.has(name)) fresh.set(name, { places: new Set(), titles: new Set() });
      fresh.get(name).places.add(place); fresh.get(name).titles.add(s.title);
    }
  }
  const past = old.join('\n'), often = (name) => past.split(name.toLowerCase()).length - 1;
  const good = [...fresh].filter(([, f]) => f.places.size >= 3).map(([name, f]) => ({ name, places: f.places.size, titles: [...f.titles] }))
    .filter((f) => often(f.name) <= f.places / 5 * 60 / days).sort((a, b) => b.places - a.places || b.name.length - a.name.length);
  // Of "Falcon" and "Quiet Falcon" in the same titles, only the longer
  return good.filter((f) => !good.some((g) => g !== f && g.name.length > f.name.length && ` ${g.name} `.includes(` ${f.name} `) && g.places >= f.places * 0.7));
}
