import { Link } from 'react-router-dom';
import { count, groupOf, loadToday, loadTopic, useLoaded } from '../data/shelf';
import type { Topic } from '../data/types';
import { Move } from '../components/TopicCard';
import { toggleFollow, useLibrary } from '../lib/library';
import { useTitle } from '../lib/title';
import { X } from '../icons';

export default function Following() {
  useTitle('Following');
  const { following, opened } = useLibrary();
  const today = useLoaded('today', loadToday);
  const known = new Map(today.data?.topics.map((t) => [t.id, t]));
  const recent = opened.filter((o) => !following.includes(o.id)).slice(0, 12).flatMap((o) => known.get(o.id) ?? []);
  return (
    <>
      <header className="band"><div className="shell pt-11 pb-9">
        <h1 className="page-h">Following</h1>
        <p className="text-[17px] text-ink-2 max-w-[60ch] mt-2">The topics you follow, with what's new since you last opened each. The list stays in this browser.</p>
      </div></header>
      <div className="shell py-10 grid gap-12">
        {!following.length && <div className="empty"><h2>You don't follow anything yet</h2><p>Open a topic and press Follow. It appears here with its newest stories.</p><Link to="/" className="btn btn-primary">See today's shelf</Link></div>}
        {today.failed && following.length > 0 && <p className="text-ink-2" role="status">Your topics couldn't be loaded. They're safe: reload when you're online.</p>}
        {following.length > 0 && today.data && (
          <ul className="follow-list">{following.flatMap((id) => { const t = known.get(id); return t ? [<Followed key={id} topic={t} since={opened.find((o) => o.id === id)?.at ?? 0} />] : []; })}</ul>
        )}
        {recent.length > 0 && (
          <section aria-labelledby="recent">
            <h2 id="recent" className="board">Opened recently</h2>
            <ul className="related is-row">{recent.map((t) => <li key={t.id} className={`f-${groupOf(t).facet}`}><Link to={`/t/${t.id}`}>{t.name}</Link></li>)}</ul>
          </section>
        )}
      </div>
    </>
  );
}

function Followed({ topic: t, since }: { topic: Topic; since: number }) {
  const file = useLoaded(t.id, () => loadTopic(t.id));
  const fresh = since ? (file.data?.stories.filter((s) => Date.parse(s.at) > since).length ?? 0) : 0;
  return (
    <li className={`follow f-${groupOf(t).facet}`}>
      <div className="follow-head">
        <span className="tc-rank">{t.rank || '·'}</span>
        <h2><Link to={`/t/${t.id}`}>{t.name}</Link></h2>
        {t.rank > 0 && <Move topic={t} />}
        {fresh > 0 && <span className="fresh">{count(fresh, 'new story', 'new stories')}</span>}
        <button type="button" className="icon-btn tip tip-end" aria-label={`Stop following ${t.name}`} data-tooltip="Stop following" onClick={() => toggleFollow(t.id, t.name)}><X size={16} /></button>
      </div>
      <ul>{file.data?.stories.slice(0, 3).map((s) => <li key={s.url}><a href={s.url} target="_blank" rel="noopener">{s.title}<span className="sr-only"> (opens in a new tab)</span></a> <span className="meta">{s.site}</span></li>)}</ul>
      {file.failed && <p className="meta">Its stories couldn't be loaded.</p>}
    </li>
  );
}
