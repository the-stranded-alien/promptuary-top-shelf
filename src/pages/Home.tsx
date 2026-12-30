import { useDeferredValue, useMemo } from 'react';
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { count, first, fmtDay, GROUPS, loadDay, loadToday, meta, searchTopics, topicsOn, useLoaded } from '../data/shelf';
import type { Topic } from '../data/types';
import Segmented from '../components/Segmented';
import Spines from '../components/Spines';
import TopicCard, { type Size } from '../components/TopicCard';
import { useSettings } from '../context/ThemeContext';
import { useTitle } from '../lib/title';
import { ArrowLeft, ArrowRight, Search, X } from '../icons';

const SIZES = [100, 200, 500, 1000] as const;
/** Boards of the shelf: the further down, the smaller the cards. */
const BOARDS: { to: number; size: Size }[] = [{ to: 10, size: 'large' }, { to: 50, size: 'medium' }, { to: 100, size: 'medium' }, { to: 200, size: 'small' }, { to: 500, size: 'small' }, { to: 1000, size: 'small' }];

export default function Home() {
  const { day: asked } = useParams();
  const day = asked ?? meta.day, isToday = day === meta.day, known = meta.days.includes(day);
  const { settings } = useSettings();
  const [params, setParams] = useSearchParams();
  const navigate = useNavigate();
  const query = params.get('q') ?? '', group = GROUPS.find((g) => g.id === params.get('group'))?.id ?? '';
  const climbing = isToday && params.get('sort') === 'climbing';
  const wanted = Number(params.get('show')), show = SIZES.find((n) => n === wanted) ?? settings.show;
  const words = useDeferredValue(query);
  useTitle(asked ? (known ? fmtDay(day) : 'No shelf for this day') : climbing ? 'Climbing' : undefined);

  // The first hundred are already here. Everything else waits until it's needed.
  const more = !isToday || climbing || show > 100 || !!group || !!words;
  const today = useLoaded(known && more ? 'today' : null, loadToday);
  const past = useLoaded(known && !isToday ? day : null, () => loadDay(day));
  const failed = today.failed || past.failed;

  const all = useMemo<Topic[] | null>(() => {
    if (!known) return [];
    if (!isToday) return today.data && past.data ? topicsOn(past.data, today.data.topics) : null;
    return today.data?.topics.filter((t) => t.rank) ?? (more ? null : first);
  }, [known, isToday, today.data, past.data, more]);

  const { list, total } = useMemo(() => {
    let l = (all ?? first).filter((t) => !group || t.group === group);
    if (climbing) l = l.filter((t) => t.rank <= 500 && t.score - t.weekAgo > 0).sort((a, b) => b.score - b.weekAgo - (a.score - a.weekAgo));
    l = searchTopics(l, words);
    return { list: l.slice(0, show), total: l.length };
  }, [all, group, climbing, words, show]);

  const set = (key: string, value: string) => setParams((p) => { const n = new URLSearchParams(p); if (value) n.set(key, value); else n.delete(key); return n; }, { replace: true, preventScrollReset: true });
  const at = meta.days.indexOf(day), go = (d: string) => navigate(d === meta.day ? '/' : `/day/${d}`, { preventScrollReset: true });
  const next = SIZES[SIZES.indexOf(show) + 1];
  const plain = !group && !words && !climbing;

  if (!known) return (
    <div className="band"><div className="shell py-24 text-center space-y-4">
      <h1 className="text-[34px] font-extrabold tracking-[-0.03em]">There's no shelf for this day</h1>
      <p className="text-ink-2">They start on {fmtDay(meta.days[0])}.</p>
      <Link to="/" className="btn btn-primary">See today's</Link>
    </div></div>
  );

  const leaders = isToday ? first.slice(0, 15) : (all ?? []).slice(0, 15);
  const cards = (items: Topic[], size: Size, lead = false) => (
    <ol className={`cards is-${size}`}>{items.map((t, i) => <TopicCard key={t.id} topic={t} size={lead && !i ? 'lead' : size} headline={settings.showHeadlines} climb={climbing} />)}</ol>
  );

  return (
    <>
      <div className="masthead">
        <div className="shell">
          <div className="mast-head">
            <h1>{isToday ? 'What AI is talking about today' : `What AI was talking about on ${fmtDay(day, { day: 'numeric', month: 'long' })}`}</h1>
            <div className="days" role="group" aria-label="Day">
              <button type="button" className="icon-btn" aria-label="The day before" disabled={at <= 0} onClick={() => go(meta.days[at - 1])}><ArrowLeft size={18} /></button>
              <input type="date" aria-label="Choose a day" value={day} min={meta.days[0]} max={meta.day} onChange={(e) => { if (e.target.value) go(e.target.value); }} />
              <button type="button" className="icon-btn" aria-label="The day after" disabled={at >= meta.days.length - 1} onClick={() => go(meta.days[at + 1])}><ArrowRight size={18} /></button>
            </div>
          </div>
          {leaders.length ? <Spines topics={leaders} /> : <div className="shelf is-empty" aria-busy={!failed} />}
        </div>
      </div>

      <div className="controls">
        <div className="shell">
          <div className="controls-row">
            <label className="search-box"><Search size={16} /><input type="search" value={query} onChange={(e) => set('q', e.target.value)} placeholder="Find a topic" aria-label="Find a topic" /></label>
            <Segmented label="How many" value={show} onChange={(n) => set('show', n === settings.show ? '' : `${n}`)} options={SIZES.map((n) => ({ value: n, label: `Top ${n}` }))} />
            {isToday && <Segmented label="Order" value={climbing ? 'climbing' : 'buzz'} onChange={(v) => set('sort', v === 'buzz' ? '' : v)} options={[{ value: 'buzz', label: 'Buzz' }, { value: 'climbing', label: 'Climbing' }]} />}
          </div>
          <div className="groups scroll-x" role="group" aria-label="Kind of topic">
            <button type="button" className="group-chip" aria-pressed={!group} onClick={() => set('group', '')}>Everything</button>
            {GROUPS.map((g) => <button key={g.id} type="button" className={`group-chip f-${g.facet}`} aria-pressed={group === g.id} onClick={() => set('group', group === g.id ? '' : g.id)}>{g.label}</button>)}
          </div>
        </div>
      </div>

      <div className="shell boards">
        <p className="meta" role="status">
          {failed ? "The rest of the shelf couldn't be loaded. Check your connection, then reload."
            : !all ? 'Loading the shelf…'
              : climbing ? `${count(list.length, 'topic')} with more buzz than a week ago, by how far they climbed.`
                : plain ? `${count(list.length, 'topic')} of ${(isToday ? meta.ranked : total).toLocaleString('en-GB')}, by buzz.`
                  : `${count(list.length, 'topic')}${words ? ` for “${words}”` : ''}, by buzz.`}
        </p>
        {all && !list.length && (
          <div className="empty"><h2>Nothing on the shelf matches</h2><p>Try one word, or look through everything.</p><button type="button" className="btn" onClick={() => setParams({}, { replace: true, preventScrollReset: true })}><X size={14} />Clear the search</button></div>
        )}
        {list.length > 0 && (plain
          ? BOARDS.map(({ to, size }, i) => {
              const from = i ? BOARDS[i - 1].to : 0, part = list.slice(from, to);
              return part.length > 0 && (
                <section key={to} aria-labelledby={`board-${to}`}>
                  <h2 id={`board-${to}`} className="board">{from + 1} to {from + part.length}</h2>
                  {cards(part, size, !i)}
                </section>
              );
            })
          : <section aria-labelledby="found"><h2 id="found" className="sr-only">Topics</h2>{cards(list.slice(0, 60), 'medium')}{list.length > 60 && cards(list.slice(60), 'small')}</section>)}
        {all && next && !climbing && (all === first || total > show) && (
          <p className="text-center"><button type="button" className="btn" onClick={() => set('show', `${next}`)}>Show the top {next}</button></p>
        )}
      </div>
    </>
  );
}
