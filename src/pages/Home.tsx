import { useDeferredValue, useMemo } from 'react';
import { Link, Navigate, useSearchParams } from 'react-router-dom';
import { count, find, first, fmtDay, GROUPS, groupOf, loadSearch, loadToday, LOUD, meta, monthLong, searchTopics, useLoaded } from '../data/shelf';
import type { Topic } from '../data/types';
import Spines from '../components/Spines';
import ViewSwitch from '../components/ViewSwitch';
import { PlaceCard, type Size } from '../components/TopicCard';
import { useTitle } from '../lib/title';
import { Search, X } from '../icons';

/** Boards of the shelf: the further down, the smaller the cards. */
const BOARDS: { to: number; size: Size }[] = [{ to: 10, size: 'large' }, { to: 50, size: 'medium' }, { to: 100, size: 'medium' }, { to: 250, size: 'small' }, { to: 500, size: 'small' }, { to: 1000, size: 'small' }, { to: Infinity, size: 'small' }];

/** Everything there is, whatever the day: by how much it matters in AI. One search for topics, products, projects and stories. */
export default function Home() {
  const [params, setParams] = useSearchParams();
  const query = params.get('q') ?? '', group = GROUPS.find((g) => g.id === params.get('group'))?.id ?? '';
  const month = meta.months.includes(params.get('month') ?? '') ? params.get('month')! : '';
  const words = useDeferredValue(query.trim());
  useTitle();
  // The first hundred are in the page. The others follow at once, without anyone asking
  const today = useLoaded('today', loadToday), search = useLoaded(words ? 'search' : null, loadSearch);
  const all = today.data?.topics ?? first;

  const list = useMemo(() => {
    const at = meta.months.indexOf(month);
    return searchTopics(all.filter((t) => (!group || t.group === group) && (!month || Number(t.months[at]) >= LOUD)), words);
  }, [all, group, month, words]);
  const names = useMemo(() => new Map(all.map((t) => [t.id, t])), [all]);
  const others = useMemo(() => {
    const s = search.data; if (!s || !words) return null;
    return { products: find(s.products, words, (p) => p[0], (p) => p[2], 24), projects: find(s.projects, words, (p) => p[0], (p) => p[1], 24), stories: find(s.stories, words, (p) => p[0], () => '', 60) };
  }, [search.data, words]);

  if (params.get('sort') === 'climbing') return <Navigate to="/today?sort=climbing" replace />;
  const set = (key: string, value: string) => setParams((p) => { const n = new URLSearchParams(p); if (value) n.set(key, value); else n.delete(key); return n; }, { replace: true, preventScrollReset: true });
  const plain = !group && !words && !month, nothing = !list.length && (!words || (others && !others.products.total && !others.projects.total && !others.stories.total));
  const cards = (items: Topic[], size: Size, lead = false) => <ol className={`cards is-${size}`}>{items.map((t, i) => <PlaceCard key={t.id} topic={t} size={lead && !i ? 'lead' : size} />)}</ol>;
  const inTopic = (id: string) => { const t = names.get(id); return t && <Link to={`/t/${id}`} className={`in-topic f-${groupOf(t).facet}`}>{t.name}</Link>; };

  return (
    <>
      <div className="masthead">
        <div className="shell">
          <div className="mast-head"><h1>Everything buzzing in AI</h1><ViewSwitch /></div>
          <Spines topics={first.slice(0, 15)} overall />
        </div>
      </div>

      <div className="controls">
        <div className="shell">
          <div className="controls-row">
            <label className="search-box is-wide"><Search size={18} /><input type="search" value={query} onChange={(e) => set('q', e.target.value)} placeholder="Search every topic, product, project and story" aria-label="Search everything" /></label>
            <label className="pick"><span>In buzz</span><select value={month} onChange={(e) => set('month', e.target.value)}><option value="">any time</option>{[...meta.months].reverse().map((m) => <option key={m} value={m}>{monthLong(m)}</option>)}</select></label>
          </div>
          <div className="groups scroll-x" role="group" aria-label="Kind of topic">
            <button type="button" className="group-chip" aria-pressed={!group} onClick={() => set('group', '')}>Everything</button>
            {GROUPS.map((g) => <button key={g.id} type="button" className={`group-chip f-${g.facet}`} aria-pressed={group === g.id} onClick={() => set('group', group === g.id ? '' : g.id)}>{g.label}</button>)}
          </div>
        </div>
      </div>

      <div className="shell boards">
        <p className="meta" role="status">
          {today.failed ? "Only the first hundred are here. The rest couldn't be loaded: check your connection, then reload."
            : plain ? `${meta.catalogue.toLocaleString('en-GB')} topics, by how much they matter in AI. The bars are ${meta.months.length} months, and the strong ones are when a topic was in buzz.`
              : `${count(list.length, 'topic')}${words ? ` for “${words}”` : ''}${month ? `, in buzz in ${monthLong(month)}` : ''}${others ? `, ${count(others.products.total, 'product')}, ${count(others.projects.total, 'project')}, ${count(others.stories.total, 'story', 'stories')}` : words && !search.failed ? ', and still looking…' : ''}.`}
        </p>
        {nothing && <div className="empty"><h2>Nothing here matches</h2><p>Try one word, or look through everything.</p><button type="button" className="btn" onClick={() => setParams({}, { replace: true, preventScrollReset: true })}><X size={14} />Clear the search</button></div>}

        {plain ? BOARDS.map(({ to, size }, i) => {
          const from = i ? BOARDS[i - 1].to : 0, part = list.slice(from, to);
          return part.length > 0 && <section key={to} aria-labelledby={`board-${from}`}><h2 id={`board-${from}`} className="board">{from + 1} to {from + part.length}</h2>{cards(part, size, !i)}</section>;
        }) : list.length > 0 && <section aria-labelledby="found"><h2 id="found" className={words ? 'board' : 'sr-only'}>Topics</h2>{cards(list.slice(0, 60), 'medium')}{list.length > 60 && cards(list.slice(60), 'small')}</section>}

        {others && others.products.total > 0 && <section aria-labelledby="f-products"><h2 id="f-products" className="board">Products</h2><ul className="rows">{others.products.found.map(([name, url, what, topic]) => <li key={url}><a href={url} target="_blank" rel="noopener"><b>{name}</b><span className="sr-only"> (opens in a new tab)</span></a><p>{what}</p>{inTopic(topic)}</li>)}</ul></section>}
        {others && others.projects.total > 0 && <section aria-labelledby="f-projects"><h2 id="f-projects" className="board">Projects on GitHub</h2><ul className="rows">{others.projects.found.map(([name, text, stars, topic]) => <li key={name}><a href={`https://github.com/${name}`} target="_blank" rel="noopener"><b>{name}</b><span className="sr-only"> (opens in a new tab)</span></a><p>{text}</p><span className="meta">{count(stars, 'star')}</span>{inTopic(topic)}</li>)}</ul></section>}
        {others && others.stories.total > 0 && <section aria-labelledby="f-stories"><h2 id="f-stories" className="board">Stories</h2><ul className="rows is-stories">{others.stories.found.map(([title, url, day, topic]) => <li key={url}><a href={url} target="_blank" rel="noopener"><b>{title}</b><span className="sr-only"> (opens in a new tab)</span></a><span className="meta">{fmtDay(day, { day: 'numeric', month: 'short', year: 'numeric' })}</span>{inTopic(topic)}</li>)}</ul></section>}
      </div>
    </>
  );
}
