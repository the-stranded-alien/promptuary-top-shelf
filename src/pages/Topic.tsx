import { useEffect, useMemo, useState, type ReactNode } from 'react';
import { Link, useParams } from 'react-router-dom';
import { count, first, fmtDay, groupOf, LEVELS, loadToday, loadTopic, meta, monthLong, useLoaded, whenBuzzing } from '../data/shelf';
import type { Kind, Project, Story, Topic as T, TopicFile } from '../data/types';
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

const Out = ({ href, children }: { href: string; children: ReactNode }) => <a href={href} target="_blank" rel="noopener">{children}<span className="sr-only"> (opens in a new tab)</span></a>;
const shortDay = (at: string) => fmtDay(at.slice(0, 10), { day: 'numeric', month: 'short', year: 'numeric' });

function Page({ topic: t, all, file, failed }: { topic: T; all: T[]; file: TopicFile | null; failed: boolean }) {
  const { settings } = useSettings();
  const following = useLibrary().following.includes(t.id);
  const [since] = useState(() => readLibrary().opened.find((o) => o.id === t.id)?.at ?? 0);
  const remember = settings.rememberHistory;
  useEffect(() => { if (remember) noteOpened(t.id); }, [t.id, remember]);

  const group = groupOf(t), when = whenBuzzing(t.months);
  const fresh = since ? (file?.stories.filter((s) => Date.parse(s.at) > since).length ?? 0) : 0;
  const share = async () => {
    const link = { title: `${t.name} · Top Shelf`, url: location.href };
    if (navigator.share && matchMedia('(pointer: coarse)').matches) return void navigator.share(link).catch(() => {});
    await navigator.clipboard.writeText(link.url).then(() => toast('Link copied.'), () => toast("This browser wouldn't copy the link."));
  };
  const parts: [id: string, label: string, n: number][] = file ? ([['picks', 'Worth your time', file.picks?.length ?? 0], ['products', 'Products', file.products.length], ['stories', 'Latest stories', file.stories.length], ['projects', 'Projects', file.projectCount], ['releases', 'Releases', file.releases.length], ['models', 'Models', file.models.length], ['papers', 'Papers', file.papers.length], ['moments', 'Key moments', file.moments.length]] as [string, string, number][]).filter((p) => p[2]) : [];

  return (
    <article className={`f-${group.facet}`}>
      <header className="band topic-head">
        <div className="shell">
          <p className="crumb"><Link to="/">Everything</Link><span aria-hidden="true">/</span><Link to={`/?group=${group.id}`}>{group.label}</Link></p>
          <div className="topic-title">
            <span className="big-rank"><span className="sr-only">Number </span>{t.place}</span>
            <div>
              <h1>{t.name}</h1>
              <p className="topic-blurb">{t.blurb}</p>
            </div>
          </div>
          <div className="topic-tools">
            <button type="button" className={`btn ${following ? '' : 'btn-primary'}`} aria-pressed={following} onClick={() => toggleFollow(t.id, t.name)}><Bookmark size={16} />{following ? 'Following' : 'Follow'}</button>
            <button type="button" className="btn" onClick={() => void share()}><LinkIcon size={16} />Share</button>
            <p className="meta"><span>{t.rank ? <>Number {t.rank} today <Move topic={t} /></> : 'Quiet today'}</span><span>{when.text}</span>{fresh > 0 && <span className="fresh">{fresh} new since you last looked</span>}</p>
          </div>
        </div>
      </header>

      <div className="shell topic-body">
        <div className="topic-main">
          {parts.length > 1 && <nav className="parts scroll-x" aria-label="On this page">{parts.map(([id, label, n]) => <a key={id} href={`#${id}`} onClick={(e) => { e.preventDefault(); const el = document.getElementById(id); el?.scrollIntoView({ block: 'start' }); el?.focus({ preventScroll: true }); }}>{label} <span>{n.toLocaleString('en-GB')}</span></a>)}</nav>}
          {file?.about && (
            <section aria-label={`What ${t.name} is`}>
              <p className="topic-about">{file.about.text}</p>
              {file.about.from && <p className="meta">From <Out href={file.about.from}>Wikipedia</Out>, <Out href="https://creativecommons.org/licenses/by-sa/4.0/">CC BY-SA 4.0</Out>, shortened.</p>}
            </section>
          )}
          {!file && <p className="text-ink-2" role="status">{failed ? "The stories couldn't be loaded. Check your connection, then reload." : 'Loading everything on this…'}</p>}
          {file?.now && (
            <section className="now" aria-labelledby="h-now">
              <div className="now-head"><h2 id="h-now">What matters now</h2><span>{shortDay(file.updated!)}</span></div>
              <ul>{file.now.map((n) => <li key={n.text}>{n.text} <Out href={n.url}>{n.site}</Out></li>)}</ul>
            </section>
          )}
          {file?.skill && (
            <section className="learn" aria-labelledby="h-learn">
              <div className="now-head"><h2 id="h-learn">Why learn it</h2><span className={`level is-${file.skill.level}`}>{LEVELS[file.skill.level].label}</span></div>
              <p>{file.skill.why}</p>
              <p className="starts">Start with {file.skill.start.map((s, i) => <span key={s.url}>{i > 0 && ' or '}<Out href={s.url}>{s.name}</Out></span>)}</p>
              <p className="meta">Part of <Link to="/skills">Skills</Link>, under {file.skill.area}.</p>
            </section>
          )}
          {file?.picks && (
            <Part id="picks" title="Worth your time" note="Read and chosen by AI, each for a reason.">
              <ol className="picks">{file.picks.map((p) => <li key={p.url}><Out href={p.url}>{p.title}</Out><p>{p.why}</p><span className="meta">{p.site}, {shortDay(p.at)}</span></li>)}</ol>
            </Part>
          )}
          {file && file.products.length > 0 && (
            <Part id="products" title="Products and names to know" note="Most talked about in the last three months first.">
              <ul className="products">{file.products.map((p) => {
                const inside = <><b>{p.name}</b><span>{p.what}</span>{p.lately > 0 && <em>{count(p.lately, 'recent story', 'recent stories')}</em>}</>;
                return <li key={p.id ?? p.url}>{p.id ? <Link to={`/t/${p.id}`}>{inside}</Link> : <a href={p.url} target="_blank" rel="noopener">{inside}<span className="sr-only"> (opens in a new tab)</span></a>}</li>;
              })}</ul>
            </Part>
          )}
          {file && <Stories stories={file.stories} total={file.total} since={since} />}
          {file && file.projects.length > 0 && <Projects file={file} />}
          {file && file.releases.length > 0 && (
            <Part id="releases" title="New releases" note="From the projects on this topic, newest first.">
              <ul className="rows">{file.releases.map((r) => <li key={r.url}><Out href={r.url}><b>{r.project}</b> {r.tag}</Out>{r.name && !r.name.includes(r.tag) && <p>{r.name}</p>}<span className="meta">{shortDay(r.at)}</span></li>)}</ul>
            </Part>
          )}
          {file && file.models.length > 0 && <Voted id="models" title="Models to download" note="On Hugging Face, by likes." list={file.models} word={['like', 'likes']} />}
          {file && file.papers.length > 0 && <Voted id="papers" title="Papers people voted for" list={file.papers} word={['vote', 'votes']} />}
          {file && file.moments.length > 0 && (
            <Part id="moments" title="Key moments" note="The story that got most attention, in its loudest months.">
              <ol className="moments">{file.moments.map((s) => <li key={s.url}><span>{monthLong(s.at.slice(0, 7))}</span><Out href={s.url}>{s.title}</Out></li>)}</ol>
            </Part>
          )}
        </div>

        <aside aria-label="About this topic">
          <section>
            <h2 className="side-h">When it was in buzz</h2>
            <div className="bars" role="img" aria-label={`Buzz by month since ${monthLong(meta.months[0])}. ${when.text}.`}>
              {meta.months.map((m, i) => <i key={m} className={Number(t.months[i]) >= 6 ? 'is-loud' : ''} data-tip={`${monthLong(m)}${Number(t.months[i]) >= 6 ? ': in buzz' : Number(t.months[i]) ? '' : ': nothing'}`} style={{ height: `${Math.max(2, Number(t.months[i]) * 11.1)}%` }} />)}
            </div>
            <p className="meta bars-ends"><span>{monthLong(meta.months[0])}</span><span>{monthLong(meta.months.at(-1)!)}</span></p>
            <p className="why">{when.text}.{file && file.best[1] > 0 && <> Its best day was <Link to={file.best[0] === meta.day ? '/today' : `/day/${file.best[0]}`}>{fmtDay(file.best[0])}</Link>, at number {file.best[1]}.</>}</p>
          </section>
          <section>
            <h2 className="side-h">Why it's at {t.place}</h2>
            <p className="why"><b>{count(t.total, 'story', 'stories')}</b> since {monthLong(meta.months[0])}{t.stories > 0 && <>, <b>{t.stories}</b> of them this week</>}.{t.made > 0 && <> <b>{count(t.made, 'project')}</b> on GitHub.</>}{file && file.close < 1 && <> About {Math.max(1, Math.round((file.close - 0.06) / 0.94 * 100))}% of its headlines are about AI, so it counts for less here.</>}</p>
          </section>
          {file && file.related.length > 0 && (
            <section>
              <h2 className="side-h">Often in the same stories</h2>
              <ul className="related">{file.related.flatMap((r) => { const o = all.find((x) => x.id === r); return o ? [<li key={r} className={`f-${groupOf(o).facet}`}><Link to={`/t/${r}`}>{o.name}</Link><span className="meta">{o.place}</span></li>] : []; })}</ul>
            </section>
          )}
          <p className="meta">Found by the words in a headline or a project's description, so something can land in the wrong place. <Link to="/about">How this is counted</Link></p>
        </aside>
      </div>
    </article>
  );
}

function Part({ id, title, note, tools, children }: { id: string; title: string; note?: string; tools?: ReactNode; children: ReactNode }) {
  return (
    <section id={id} tabIndex={-1} className="part" aria-labelledby={`h-${id}`}>
      <div className="stories-head"><h2 id={`h-${id}`}>{title}</h2>{tools}</div>
      {note && <p className="meta part-note">{note}</p>}
      {children}
    </section>
  );
}

function Stories({ stories, total, since }: { stories: Story[]; total: number; since: number }) {
  const [kind, setKind] = useState<Kind | 'all'>('all');
  const [shown, setShown] = useState(8);
  const kinds = useMemo(() => (['article', 'paper', 'project'] as const).filter((k) => stories.some((s) => s.kind === k)), [stories]);
  const list = stories.filter((s) => kind === 'all' || s.kind === kind);
  return (
    <Part id="stories" title="Latest stories" note={total > stories.length ? `The newest and strongest ${stories.length} of ${total.toLocaleString('en-GB')}.` : undefined}
      tools={kinds.length > 1 && <Segmented label="Kind of story" value={kind} onChange={(k) => { setKind(k); setShown(8); }} options={[{ value: 'all', label: 'All' }, ...kinds.map((k) => ({ value: k, label: { article: 'Articles', paper: 'Papers', project: 'Projects' }[k] }))]} />}>
      {list.length ? <StoryList stories={list.slice(0, shown)} since={since} /> : <p className="text-ink-2">Nothing since January 2025.</p>}
      {list.length > shown && <p className="mt-6"><button type="button" className="btn" onClick={() => setShown(shown + 50)}>Show older stories</button></p>}
    </Part>
  );
}

function Projects({ file }: { file: TopicFile }) {
  const [view, setView] = useState<'top' | 'new'>('top');
  const list = view === 'new' ? file.rising : file.projects;
  return (
    <Part id="projects" title="Projects on GitHub" note={view === 'new' ? 'Started in the last six months, fastest growing first.' : `${file.projectCount > list.length ? `The top ${list.length} of ${file.projectCount.toLocaleString('en-GB')}, by` : 'By'} stars, and by how much each is about this.`}
      tools={file.rising.length > 0 && <Segmented label="Which projects" value={view} onChange={setView} options={[{ value: 'top', label: 'Best known' }, { value: 'new', label: 'New and rising' }]} />}>
      <ul className="projects">{list.map((p) => <ProjectCard key={p.name} p={p} />)}</ul>
    </Part>
  );
}
function ProjectCard({ p }: { p: Project }) {
  const [owner, name] = p.name.split('/');
  return (
    <li>
      <Out href={`https://github.com/${p.name}`}><span className="meta">{owner}/</span><b>{name}</b></Out>
      <p>{p.text}</p>
      <span className="meta"><span>{count(p.stars, 'star')}</span>{p.up > 0 && <span className="move is-up">+{p.up.toLocaleString('en-GB')} lately</span>}{p.lang && <span>{p.lang}</span>}<span>Since {monthLong(p.made.slice(0, 7))}</span></span>
    </li>
  );
}
function Voted({ id, title, note, list, word }: { id: string; title: string; note?: string; list: Story[]; word: [string, string] }) {
  return (
    <Part id={id} title={title} note={note}>
      <ul className="rows">{list.map((s) => <li key={s.url}><Out href={s.url}><b>{s.title}</b></Out><span className="meta">{s.points ? count(s.points, ...word) : s.site}</span><span className="meta">{shortDay(s.at)}</span></li>)}</ul>
    </Part>
  );
}
