import { describe, expect, it } from 'vitest';
import { candidates, cleanUrl, dayIn, heatOf, kindOf, makeMatcher, mergeStories, publisherOf, rank, robotsAllow, runTime, topStory } from './core.mjs';
import { loadTopics, parseTopics, slug } from './catalogue.mjs';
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

it('starts a day at six in India', () => { expect(dayIn(runTime('2026-12-30'), 'Asia/Kolkata')).toBe('2026-12-30'); expect(new Date(runTime('2026-12-30')).toISOString()).toBe('2026-12-30T00:30:00.000Z'); });
it('obeys robots.txt', () => {
  const r = 'User-agent: *\nDisallow: /private\nAllow: /private/feed$\n';
  expect([robotsAllow(r, '/private/x'), robotsAllow(r, '/private/feed'), robotsAllow(r, '/a')]).toEqual([false, true, true]);
});
it('suggests names no topic covers', () => {
  const s = ['a', 'b', 'c', 'd'].map((x) => ({ title: `Trying Zorblat with ${x}`, url: `https://${x}.com` }));
  expect(candidates(s, () => [], 4).map((c) => c.phrase)).toContain('Zorblat');
});
