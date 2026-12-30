import { Link } from 'react-router-dom';
import { count, groupOf, LOUD, whenBuzzing } from '../data/shelf';
import type { Topic } from '../data/types';

/** Up, down, the same or new, since the day before. */
export function Move({ topic: { rank, before } }: { topic: Topic }) {
  if (!before) return <span className="move is-new">New</span>;
  const by = before - rank;
  if (!by) return <span className="sr-only">Same place as the day before</span>;
  return <span className={`move ${by > 0 ? 'is-up' : 'is-down'}`}><span aria-hidden="true">{by > 0 ? '▲' : '▼'} {Math.abs(by)}</span><span className="sr-only">{by > 0 ? 'Up' : 'Down'} {Math.abs(by)} since the day before</span></span>;
}

export function Spark({ values }: { values: number[] }) {
  if (values.length < 3) return null;
  const top = Math.max(...values, 20), w = 100 / (values.length - 1);
  const points = values.map((v, i) => `${(i * w).toFixed(1)},${(29 - (v / top) * 27).toFixed(1)}`);
  return (
    <svg className="spark" viewBox="0 0 100 30" preserveAspectRatio="none" aria-hidden="true">
      <polygon points={`0,30 ${points.join(' ')} 100,30`} /><polyline points={points.join(' ')} vectorEffect="non-scaling-stroke" />
    </svg>
  );
}

/** How much of a card is shown: the top few are large, the long tail is small. */
export type Size = 'lead' | 'large' | 'medium' | 'small';

export default function TopicCard({ topic: t, size, headline, climb }: { topic: Topic; size: Size; headline: boolean; climb?: boolean }) {
  const group = groupOf(t), gain = t.score - t.weekAgo;
  return (
    <li className={`topic-card is-${size} f-${group.facet}`}>
      <Link to={`/t/${t.id}`} className="group">
        <span className="tc-top"><span className="tc-rank"><span className="sr-only">Number </span>{t.rank}</span>{climb ? <span className="move is-up"><span aria-hidden="true">+{gain}</span><span className="sr-only">Up {gain} points in a week</span></span> : <Move topic={t} />}{size !== 'small' && <Spark values={t.spark} />}</span>
        <h3><span className="title-link">{t.name}</span></h3>
        <span className="tc-blurb">{t.blurb}</span>
        {headline && t.top && size !== 'small' && <span className="tc-news">{t.top.title}</span>}
        <span className="tc-foot"><span className="tc-group">{group.label}</span><span>{t.stories ? `${count(t.stories, 'story', 'stories')} this week` : 'Quiet this week'}</span></span>
      </Link>
    </li>
  );
}

/** Two years, a bar for each month. Strong bars are the months it was in buzz. Two shapes, not 24: the page has a thousand of these. */
export function Months({ levels }: { levels: string }) {
  const bars = (loud: boolean) => [...levels].map((l, i) => (Number(l) >= LOUD) === loud ? `M${i * 4} 27v-${Math.max(1, Number(l) * 3)}h3v${Math.max(1, Number(l) * 3)}z` : '').join('');
  return <svg className="months" viewBox={`0 0 ${levels.length * 4 - 1} 27`} preserveAspectRatio="none" aria-hidden="true"><path d={bars(false)} /><path className="is-loud" d={bars(true)} /></svg>;
}

/** A card on the whole shelf: its place in AI, and when it was in buzz. */
export function PlaceCard({ topic: t, size }: { topic: Topic; size: Size }) {
  const group = groupOf(t), when = whenBuzzing(t.months);
  return (
    <li className={`topic-card is-${size} f-${group.facet}`}>
      <Link to={`/t/${t.id}`} className="group">
        <span className="tc-top"><span className="tc-rank"><span className="sr-only">Number </span>{t.place}</span>{t.rank > 0 && t.rank <= 50 && <span className="move is-hot">{t.rank} today</span>}<Months levels={t.months} /></span>
        <h3><span className="title-link">{t.name}</span></h3>
        <span className="tc-blurb">{t.blurb}</span>
        {t.line && size !== 'small' && <span className="tc-line">{t.line}</span>}
        <span className="tc-when">{when.now && <span className="dot" aria-hidden="true" />}{when.text}</span>
        <span className="tc-foot"><span className="tc-group">{group.label}</span><span>{count(t.total, 'story', 'stories')}{t.made > 2 && size !== 'small' ? `, ${count(t.made, 'project')}` : ''}</span></span>
      </Link>
    </li>
  );
}
