import { useMemo } from 'react';
import { Link } from 'react-router-dom';
import { count, first, fmtDay, groupOf, LEVELS, loadSkills, loadToday, useLoaded, whenBuzzing } from '../data/shelf';
import type { Level, Topic } from '../data/types';
import Segmented from '../components/Segmented';
import ViewSwitch from '../components/ViewSwitch';
import { Months } from '../components/TopicCard';
import { useChoices } from '../lib/params';
import { useTitle } from '../lib/title';

const NAMES = Object.keys(LEVELS) as Level[];
/** Kinds of topics that are technology, and not news about it. */
const TECH = ['agents', 'models', 'techniques', 'infra', 'chips'];
const SHOWN = 6;

/** For people who build with AI: what is moving this week, then what is worth learning, area by area, each with a first page to read. */
export default function Skills() {
  const { params, set } = useChoices();
  const level = NAMES.find((l) => l === params.get('level'));
  useTitle('Skills');
  const file = useLoaded('skills', loadSkills), today = useLoaded('today', loadToday);
  const all = today.data?.topics ?? first;
  const names = useMemo(() => new Map(all.map((t) => [t.id, t])), [all]);
  const climbing = useMemo(() => {
    const up = all.filter((t) => t.rank && t.rank <= 500 && t.score > t.weekAgo).sort((a, b) => b.score - b.weekAgo - (a.score - a.weekAgo));
    return { skills: up.filter((t) => t.skill).slice(0, SHOWN), tech: up.filter((t) => !t.skill && TECH.includes(t.group) && t.place <= 200).slice(0, SHOWN) };
  }, [all]);
  const newest = useMemo(() => (file.data?.tools ?? []).filter((x) => x.at).sort((a, b) => (a.at! < b.at! ? 1 : -1)).slice(0, SHOWN), [file.data]);
  const colour = (id: string) => { const t = names.get(id); return t && `f-${groupOf(t).facet}`; };
  const failed = file.failed || today.failed;
  const up = (list: Topic[]) => <ol>{list.map((t) => <li key={t.id} className={`f-${groupOf(t).facet}`}><Link to={`/t/${t.id}`}>{t.name}</Link><span className="move is-up"><span aria-hidden="true">+{t.score - t.weekAgo}</span><span className="sr-only">up {t.score - t.weekAgo} points</span></span><p>{t.line ?? t.blurb}</p></li>)}</ol>;

  return (
    <>
      <div className="masthead">
        <div className="shell pb-5">
          <div className="mast-head"><h1>What to know to build with AI</h1><ViewSwitch at="/skills" /></div>
          <p className="mast-note">What is moving this week, what is worth learning, and one or two good pages to start with. Chosen by AI, and looked at again every day.</p>
        </div>
      </div>

      <div className="shell boards">
        {failed ? <p className="meta" role="status">The skills couldn't be loaded. Check your connection, then reload.</p> : !file.data || !today.data ? <p className="meta" role="status">Loading…</p> : (
          <>
            <section aria-labelledby="week">
              <h2 id="week" className="board">This week</h2>
              <div className="movers">
                <div><h3>Skills on the rise</h3>{climbing.skills.length ? up(climbing.skills) : <p className="meta">No skill gained on last week.</p>}</div>
                <div><h3>Technology on the rise</h3>{climbing.tech.length ? up(climbing.tech) : <p className="meta">Nothing gained on last week.</p>}</div>
                <div><h3>New versions of tools</h3><ol>{newest.map((x) => <li key={x.repo} className={colour(x.topic)}><a href={x.url} target="_blank" rel="noopener">{x.name} {x.version}<span className="sr-only"> (opens in a new tab)</span></a><span className="meta">{fmtDay(x.at!.slice(0, 10), { day: 'numeric', month: 'short' })}</span><p>{x.what}</p></li>)}</ol></div>
              </div>
              <p className="meta">The green numbers are points gained in seven days. <Link to="/today?sort=climbing">Everything that is climbing</Link></p>
            </section>

            <div className="skill-tools">
              <Segmented label="Level" value={level ?? 'all'} onChange={(l) => set('level', l === 'all' ? '' : l)} options={[{ value: 'all', label: 'All' }, ...NAMES.map((l) => ({ value: l, label: LEVELS[l].label }))]} />
              <p className="meta" role="status">{count(file.data.areas.reduce((n, a) => n + a.skills.filter((s) => !level || s.level === level).length, 0), 'skill')}{level && `. ${LEVELS[level].note}.`}</p>
            </div>

            {file.data.areas.map((a) => {
              const list = a.skills.flatMap((s) => { const t = names.get(s.id); return t && (!level || s.level === level) ? [{ s, t }] : []; });
              return list.length > 0 && (
                <section key={a.name} aria-label={a.name}>
                  <h2 className="board">{a.name}</h2>
                  <ul className="skills">{list.map(({ s, t }) => { const when = whenBuzzing(t.months); return (
                    <li key={s.id} className={`f-${groupOf(t).facet}`}>
                      <div className="skill-top"><span className={`level is-${s.level}`}>{LEVELS[s.level].label}</span><span className="skill-buzz">{when.text}<Months levels={t.months} /></span></div>
                      <h3><Link to={`/t/${s.id}`}>{t.name}</Link></h3>
                      <p>{s.why}</p>
                      <p className="starts"><span className="sr-only">Start with: </span>{s.start.map((x) => <a key={x.url} href={x.url} target="_blank" rel="noopener">{x.name}<span className="sr-only"> (opens in a new tab)</span></a>)}</p>
                    </li>
                  ); })}</ul>
                </section>
              );
            })}
            {!level && (
              <section aria-labelledby="tools">
                <h2 id="tools" className="board">Tools to know</h2>
                <ul className="tools">{[...file.data.tools].sort((a, b) => b.stars - a.stars).map((x) => (
                  <li key={x.repo} className={colour(x.topic)}>
                    <a href={`https://github.com/${x.repo}`} target="_blank" rel="noopener">{x.name}<span className="sr-only"> on GitHub (opens in a new tab)</span></a>
                    <p>{x.what}</p>
                    <span className="meta">{x.stars > 0 && <span>{count(x.stars, 'star')}</span>}<Link to={`/t/${x.topic}`}>{names.get(x.topic)?.name}</Link></span>
                  </li>
                ))}</ul>
              </section>
            )}
          </>
        )}
      </div>
    </>
  );
}
