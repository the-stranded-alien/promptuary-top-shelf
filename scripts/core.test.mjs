import { describe, expect, it } from 'vitest';
import { candidates, cleanUrl, dayIn, heatOf, kindOf, makeMatcher, mergeStories, monthsBetween, overall, publisherOf, rank, robotsAllow, runTime, topStory, worth, rising } from './core.mjs';
import { loadCuration, loadGuides, loadHidden, loadRetired, loadSkills, loadTools, loadTopics, parseTopics, slug } from './catalogue.mjs';
import { LURES, parseFeed } from './sources.mjs';

const topic = (id, aliases, nameIsAlias = false) => ({ id, name: id, aliases, nameIsAlias });
describe('matching', () => {
  const m = makeMatcher([topic('rag', ['=RAG', 'retrieval augmented']), topic('cursor', ['=Cursor + editor|agent']), topic('swarm', ['agent swarm']), topic('cpp', ['=C++']), topic('gpt', ['gpt 6.3'])]);
  it('finds phrases, plurals and hyphens', () => {
    expect(m('Agent-swarms are here')).toEqual(['swarm']);
    expect(m('Retrieval-Augmented Generation')).toEqual(['rag']);
    expect(m('GPT-6.3 Astra is out')).toEqual(['gpt']);
  });
  it('keeps capitals and context where they matter', () => {
    expect(m('A rag for the kitchen')).toEqual([]);
    expect(m('Why RAG fails')).toEqual(['rag']);
    expect(m('Cursor blinking bug')).toEqual([]);
    expect(m('Cursor, the editor, grows')).toEqual(['cursor']);
    expect(m('C++ and C')).toEqual(['cpp']);
  });
  it('knows real headlines from the catalogue', () => {
    const all = makeMatcher(loadTopics());
    expect(all('Show HN: a browser for agents that stays out of your way')).toContain('agent-browsers');
    expect(all('OpenSSH Post-Quantum Cryptography')).toEqual(expect.arrayContaining(['post-quantum-cryptography', 'openssh']));
    expect(all('NHS patients to get blood tests')).not.toContain('blood');
    expect(all('Scientists detect signals at the smallest scale')).not.toContain('signal');
    expect(all('How things go wrong')).not.toContain('go');
  });
});

describe('the catalogue', () => {
  it('reads a line with and without other names', () => {
    expect(parseTopics('MCP | =MCP; context protocol | A way in.\n!Go | golang | A language.\nWebMCP | | Sites.', 'x')).toMatchObject([
      { id: 'mcp', aliases: ['=MCP', 'context protocol'], nameIsAlias: true }, { id: 'go', nameIsAlias: false }, { id: 'webmcp', aliases: [], blurb: 'Sites.' }]);
    expect(() => parseTopics('Broken line', 'x')).toThrow(/line 1/);
  });
  it('makes one plain address for each name', () => { expect([slug('C++'), slug('C# and .NET'), slug('Alpöge and Claude\'s proofs'), slug('Alexa+')]).toEqual(['cpp', 'csharp-and-net', 'alpoge-and-claudes-proofs', 'alexa-plus']); });
});

const NOW = Date.parse('2026-12-30T00:30:00Z');
const story = (id, daysAgo, more = {}) => ({ title: id, url: `https://${more.site ?? `s${Math.random()}`}.com/${Math.random()}`, at: new Date(NOW - daysAgo * 864e5).toISOString(), from: 'news', topics: [id], ...more });
describe('ranking', () => {
  it('puts more, newer and wider coverage first', () => {
    const r = rank([...[1, 2, 3, 4].map(() => story('many', 1)), story('one', 1), ...[1, 2, 3, 4].map(() => story('old', 12))], NOW);
    expect(r.map((t) => t.id)).toEqual(['many', 'one', 'old']);
    expect(r[0]).toMatchObject({ rank: 1, score: 100, stories: 4, sites: 4 });
  });
  it("doesn't let one publisher push a topic up", () => {
    const r = rank([...[1, 2, 3, 4, 5, 6].map(() => story('spam', 1, { site: 'same' })), ...[1, 2, 3, 4].map(() => story('real', 1))], NOW);
    expect(r[0].id).toBe('real');
  });
  it('lifts what is louder than usual', () => {
    const usual = Array.from({ length: 22 }, (_, i) => story('steady', 6 + i, {}));
    const r = rank([...usual, ...usual.map((s) => ({ ...s, url: `${s.url}b`.replace('//', '//x') })), story('steady', 1), story('steady', 1), story('sudden', 1), story('sudden', 1)], NOW);
    expect(r[0].id).toBe('sudden');
  });
  it('ignores the future, and never counts our own sites', () => {
    expect(rank([story('later', -1), story('ours', 1, { from: 'own' })], NOW)).toEqual([]);
    expect(topStory([story('ours', 1, { from: 'own' })], NOW)).toBeUndefined();
  });
  it('counts a topic by its weight', () => { expect(rank([story('a', 1), story('b', 1)], NOW, (id) => (id === 'b' ? 1 : 0.7))[0].id).toBe('b'); });
});

describe('stories', () => {
  it('makes one of the same page, with the most votes', () => {
    const [s, ...rest] = mergeStories([{ title: 'A', url: 'https://www.x.com/a/?utm_source=1', at: '2026-12-02', from: 'news' }, { title: 'B', url: 'https://x.com/a', at: '2026-12-01', from: 'hn', points: 500, talk: 't' }]);
    expect(rest).toEqual([]); expect(s).toMatchObject({ title: 'B', at: '2026-12-01', points: 500, talk: 't' });
  });
  it('cleans addresses and tells publishers apart', () => {
    expect(cleanUrl('https://a.com/x/?utm_source=b&id=3#top')).toBe('https://a.com/x/?id=3');
    expect(publisherOf('https://github.com/One/repo')).toBe('github.com/one');
    expect(publisherOf('https://www.example.com/x')).toBe('example.com');
  });
  it('knows a paper and a project', () => {
    expect([kindOf({ url: 'https://arxiv.org/abs/1', from: 'hn' }), kindOf({ url: 'https://github.com/a/b', from: 'hn' }), kindOf({ url: 'https://a.com', from: 'hn' })]).toEqual(['paper', 'project', 'article']);
  });
  it('leaves lures out, and only those', () => {
    for (const t of ['Free USDT VCC store', 'Roblox executor 2026', 'Valorant aimbot']) expect(LURES.test(t)).toBe(true);
    for (const t of ['Executors in C++26', 'Essex data center', 'Cracking a 1024-bit DKIM key']) expect(LURES.test(t)).toBe(false);
  });
  it('reads RSS and Atom, and no entity from the feed', () => {
    const rss = parseFeed('<!DOCTYPE x [<!ENTITY a "boom">]><rss><channel><item><title>A &amp;amp; B &a;</title><link>https://a.com/1</link><pubDate>Wed, 30 Dec 2026 01:00:00 GMT</pubDate></item></channel></rss>', 'https://a.com');
    expect(rss[0]).toMatchObject({ url: 'https://a.com/1', at: '2026-12-30T01:00:00.000Z' }); expect(rss[0].title).not.toContain('boom');
    expect(parseFeed('<feed><entry><title>T</title><link rel="alternate" href="/2"/><updated>2026-12-30T01:00:00Z</updated></entry></feed>', 'https://a.com')[0].url).toBe('https://a.com/2');
  });
  it('weighs votes', () => { expect(heatOf({ from: 'hn', points: 500 })).toBeGreaterThan(heatOf({ from: 'hn', points: 5 })); });
});

it('starts a day at eight in India', () => { expect(dayIn(runTime('2026-12-30'), 'Asia/Kolkata')).toBe('2026-12-30'); expect(new Date(runTime('2026-12-30')).toISOString()).toBe('2026-12-30T02:30:00.000Z'); });
it('obeys robots.txt', () => {
  const r = 'User-agent: *\nDisallow: /private\nAllow: /private/feed$\n';
  expect([robotsAllow(r, '/private/x'), robotsAllow(r, '/private/feed'), robotsAllow(r, '/a')]).toEqual([false, true, true]);
});
it('suggests names no topic covers', () => {
  const s = ['a', 'b', 'c', 'd'].map((x) => ({ title: `Trying Zorblat with ${x}`, url: `https://${x}.com` }));
  expect(candidates(s, () => [], 4).map((c) => c.phrase)).toContain('Zorblat');
});

describe('the whole shelf', () => {
  const months = monthsBetween('2025-01', '2026-12');
  const topics = ['steady', 'flash', 'far', 'old', 'quiet'].map((id) => ({ id }));
  const story = (month, topic, i, title = 'An LLM story') => ({ title, url: `https://site${i}.com/${month}/${topic}`, at: `${month}-10T00:00:00.000Z`, from: 'hn', points: 100, topics: [topic] });
  const stories = [
    ...months.flatMap((m) => [story(m, 'steady', 1), story(m, 'steady', 2), story(m, 'far', 1, 'A quiet garden'), story(m, 'far', 2, 'A quiet garden')]),
    ...Array.from({ length: 12 }, (_, i) => story('2026-10', 'flash', i)), ...Array.from({ length: 12 }, (_, i) => story('2025-02', 'old', i)),
  ];
  const rows = overall(topics, stories, months, () => false), row = (id) => rows.find((r) => r.id === id);
  it('counts months', () => { expect(months.length).toBe(24); expect(months.at(-1)).toBe('2026-12'); });
  it('puts what keeps coming back above one loud month, recent above old, and has a place for everything', () => {
    expect(row('steady').place).toBeLessThan(row('flash').place);
    expect(row('flash').place).toBeLessThan(row('old').place);
    expect(rows.map((r) => r.place).sort((a, b) => a - b)).toEqual([1, 2, 3, 4, 5]);
  });
  it('puts what is close to AI first', () => { expect(row('steady').place).toBeLessThan(row('far').place); expect(row('far').close).toBeLessThan(0.5); });
  it('says when a topic was loud', () => { expect(row('old').months[1]).toBe(9); expect(row('old').months[20]).toBe(0); });
  it('counts the projects built on it', () => { expect(overall(topics, stories, months, () => true, (id) => (id === 'flash' ? 1e6 : 0)).find((r) => r.id === 'flash').value).toBeGreaterThan(overall(topics, stories, months, () => true).find((r) => r.id === 'flash').value); });
});
it('has guides whose products exist', () => { expect(loadGuides(loadTopics()).size).toBeGreaterThan(150); });

describe('what is good enough for the shelf', () => {
  const s = (from, points, title = 'A title in English', url = 'https://example.com/a') => worth({ from, points, title, url });
  it('needs votes, and more of them for announcements, questions and videos', () => {
    expect([s('hn', 9), s('hn', 10), s('hn', 24, 'Show HN: a tool'), s('hn', 25, 'Show HN: a tool'), s('hn', 59, 'Ask HN: why?'), s('hn', 60, 'Ask HN: why?')]).toEqual([false, true, false, true, false, true]);
    expect([s('hf', 9), s('dev', 24), s('repo', 299), s('model', 74)]).toEqual([false, false, false, false]);
    expect([s('lab'), s('blog'), s('news')]).toEqual([true, true, true]);
  });
  it('leaves out copies, tricks and what our readers can\'t read', () => {
    expect(s('model', 900, 'someone/Qwen4-35B-GGUF')).toBe(false);
    expect(s('repo', 9000, 'a/b: jailbreak proxy for every model')).toBe(false);
    expect(s('hn', 500, 'A new jailbreak of GPT-6')).toBe(true); // news about one is news
    expect(s('repo', 9000, '企业知识库与知识图谱支持问答和可视化')).toBe(false);
  });
  it('knows where retired topics went, and that the curator\'s files are in order', () => {
    const topics = loadTopics(), ids = new Set(topics.map((t) => t.id));
    for (const [id, { to }] of loadRetired()) { expect(ids.has(id)).toBe(false); if (to) expect(ids.has(to)).toBe(true); }
    expect(loadCuration(topics).size).toBeGreaterThan(20);
    const hidden = loadHidden();
    expect(hidden.on('rag', 'https://goodrag.design/')).toBe(true);
    expect(hidden.on('design-systems', 'https://goodrag.design/')).toBe(false);
  });
});

describe('names on the rise', () => {
  const on = (day, title, site) => ({ title, url: `https://${site}/${day}`, at: `${day}T08:00:00.000Z` });
  it('finds a name that several places suddenly use, once, and not one that was always there', () => {
    const old = Array.from({ length: 12 }, (_, i) => on('2026-11-10', 'Python in production', `old${i}.com`));
    const fresh = ['Trying Quiet Falcon with Python', 'Quiet Falcon is out', 'Why we use Quiet Falcon', 'A look at Quiet Falcon in Python'].map((t, i) => on('2026-12-28', t, `new${i}.com`));
    const found = rising([...old, ...fresh], Date.parse('2026-12-30T00:00:00Z'));
    expect(found.map((f) => f.name)).toContain('Quiet Falcon');
    expect(found.map((f) => f.name)).not.toContain('Python');
    expect(found.filter((f) => /Falcon/.test(f.name)).length).toBe(1);
  });
  it('needs three different places', () => { expect(rising([on('2026-12-28', 'Quiet Falcon', 'a.com'), on('2026-12-28', 'Quiet Falcon', 'a.com'), on('2026-12-29', 'Quiet Falcon', 'b.com')], Date.parse('2026-12-30T00:00:00Z'))).toEqual([]); });
});
it('has skills and tools on known topics, each with a first page', () => {
  const topics = loadTopics(), skills = loadSkills(topics).flatMap((a) => a.skills);
  expect(skills.length).toBeGreaterThan(30); expect(skills.every((s) => s.start.length && s.start[0].url)).toBe(true);
  expect(loadTools(topics).length).toBeGreaterThan(15);
});
