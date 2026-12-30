import { useEffect, useMemo, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { count, first, fmtDay, groupOf, loadToday, loadTopic, meta, useLoaded } from '../data/shelf';
import type { Kind, Topic as T, TopicFile } from '../data/types';
import Segmented from '../components/Segmented';
import StoryList from '../components/StoryList';
import { Move } from '../components/TopicCard';
import { useSettings } from '../context/ThemeContext';
import { noteOpened, readLibrary, toggleFollow, useLibrary } from '../lib/library';
import { useTitle } from '../lib/title';
import { toast } from '../lib/toast';
import { Bookmark, Link as LinkIcon } from '../icons';
import NotFound from './NotFound';

export default function Topic() {
  const { id = '' } = useParams();
  // Another topic is another page: nothing of the last one stays
  return <TopicPage key={id} id={id} />;
}

function TopicPage({ id }: { id: string }) {
  const quick = first.find((t) => t.id === id);
  const today = useLoaded('today', loadToday), file = useLoaded(id, () => loadTopic(id));
  const topic = today.data?.topics.find((t) => t.id === id) ?? quick;
  useTitle(topic?.name ?? (today.data ? 'Page not found' : undefined));
  if (!topic) return today.data ? <NotFound /> : (
    <div className="shell py-24 text-center text-ink-2" role="status">{today.failed ? "This topic isn't saved on this device, and there's no connection. Try again when you're online." : 'Loading…'}</div>
  );
  return <Page topic={topic} all={today.data?.topics ?? first} file={file.data} failed={file.failed} />;
}

function Page({ topic: t, all, file, failed }: { topic: T; all: T[]; file: TopicFile | null; failed: boolean }) {
  const { settings } = useSettings();
  const following = useLibrary().following.includes(t.id);
  const [since] = useState(() => readLibrary().opened.find((o) => o.id === t.id)?.at ?? 0);
  const [kind, setKind] = useState<Kind | 'all'>('all');
  const [shown, setShown] = useState(40);
  const remember = settings.rememberHistory;
  useEffect(() => { if (remember) noteOpened(t.id); }, [t.id, remember]);

  const group = groupOf(t);
  const kinds = useMemo(() => (['article', 'paper', 'project'] as const).filter((k) => file?.stories.some((s) => s.kind === k)), [file]);
  const stories = file?.stories.filter((s) => kind === 'all' || s.kind === kind) ?? [];
  const fresh = since ? (file?.stories.filter((s) => Date.parse(s.at) > since).length ?? 0) : 0;
  const best = file?.days.filter((d) => d[1]).reduce((a, d) => (d[1] < a[1] ? d : a), ['', Infinity, 0] as [string, number, number]);
  const share = async () => {
    const link = { title: `${t.name} · Top Shelf`, url: location.href };
    if (navigator.share && matchMedia('(pointer: coarse)').matches) return void navigator.share(link).catch(() => {});
    await navigator.clipboard.writeText(link.url).then(() => toast('Link copied.'), () => toast("This browser wouldn't copy the link."));
  };

  return (
    <article className={`f-${group.facet}`}>
      <header className="band topic-head">
        <div className="shell">
          <p className="crumb"><Link to="/">Today</Link><span aria-hidden="true">/</span><Link to={`/?group=${group.id}`}>{group.label}</Link></p>
          <div className="topic-title">
            {t.rank > 0 && <span className="big-rank"><span className="sr-only">Number </span>{t.rank}</span>}
            <div>
              <h1>{t.name}</h1>
              <p className="topic-blurb">{t.blurb}</p>
            </div>
          </div>
          <div className="topic-tools">
            <button type="button" className={`btn ${following ? '' : 'btn-primary'}`} aria-pressed={following} onClick={() => toggleFollow(t.id, t.name)}><Bookmark size={16} />{following ? 'Following' : 'Follow'}</button>
            <button type="button" className="btn" onClick={() => void share()}><LinkIcon size={16} />Share</button>
            <p className="meta">{t.rank ? <>Number {t.rank} today <Move topic={t} /></> : 'Not on the shelf today: nothing new in four weeks.'}{fresh > 0 && <span className="fresh">{fresh} new since you last looked</span>}</p>
          </div>
        </div>
      </header>

      <div className="shell topic-body">
        <section aria-labelledby="stories">
          <div className="stories-head">
            <h2 id="stories">Latest stories</h2>
            {kinds.length > 1 && <Segmented label="Kind of story" value={kind} onChange={(k) => { setKind(k); setShown(40); }} options={[{ value: 'all', label: 'All' }, ...kinds.map((k) => ({ value: k, label: { article: 'Articles', paper: 'Papers', project: 'Projects' }[k] }))]} />}
          </div>
          {file ? stories.length ? <StoryList stories={stories.slice(0, shown)} since={since} /> : <p className="text-ink-2">Nothing in the last three months.</p>
            : <p className="text-ink-2" role="status">{failed ? "The stories couldn't be loaded. Check your connection, then reload." : 'Loading the stories…'}</p>}
          {stories.length > shown && <p className="mt-8"><button type="button" className="btn" onClick={() => setShown(shown + 60)}>Show older stories</button></p>}
        </section>

        <aside aria-label="About this topic">
          {t.rank > 0 && (
            <section>
              <h2 className="side-h">Why it's here</h2>
              <p className="why">{t.stories ? <><b>{count(t.stories, 'story', 'stories')}</b> from <b>{count(t.sites, 'place')}</b> this week.</> : 'No stories this week, and a few before that.'} {t.weekAgo > 0 && t.score - t.weekAgo > 4 ? 'More buzz than a week ago.' : t.score - t.weekAgo < -4 ? 'Less buzz than a week ago.' : t.weekAgo ? 'About the same buzz as a week ago.' : ''}</p>
            </section>
          )}
          {file && file.days.some((d) => d[2]) && (
            <section>
              <h2 className="side-h">Buzz by day</h2>
              <div className="bars" role="img" aria-label={`Buzz from ${fmtDay(file.days[0][0])} to ${fmtDay(meta.day)}, where 100 is the day's number one. ${t.score} today, ${Math.max(...file.days.map((d) => d[2]))} at the highest.`}>
                {file.days.map(([d, r, s]) => <i key={d} data-tip={r ? `${fmtDay(d, { day: 'numeric', month: 'short' })}: number ${r}` : undefined} style={{ height: `${Math.max(2, s)}%` }} />)}
              </div>
              <p className="meta bars-ends"><span>{fmtDay(file.days[0][0], { day: 'numeric', month: 'short' })}</span><span>{fmtDay(meta.day, { day: 'numeric', month: 'short' })}</span></p>
              {best && best[1] < Infinity && <p className="meta">Highest place: number {best[1]}, on <Link to={best[0] === meta.day ? '/' : `/day/${best[0]}`}>{fmtDay(best[0], { day: 'numeric', month: 'long' })}</Link>.</p>}
            </section>
          )}
          {file && file.related.length > 0 && (
            <section>
              <h2 className="side-h">Often in the same stories</h2>
              <ul className="related">{file.related.flatMap((r) => { const o = all.find((x) => x.id === r); return o ? [<li key={r} className={`f-${groupOf(o).facet}`}><Link to={`/t/${r}`}>{o.name}</Link>{o.rank > 0 && <span className="meta">{o.rank}</span>}</li>] : []; })}</ul>
            </section>
          )}
          <p className="meta">Found by the words in a headline, so a story can land in the wrong place. <Link to="/about">How this is counted</Link></p>
        </aside>
      </div>
    </article>
  );
}
