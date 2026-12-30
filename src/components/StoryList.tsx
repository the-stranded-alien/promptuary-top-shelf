import { count, fmtDay, meta } from '../data/shelf';
import type { Story } from '../data/types';
import { localDay } from '../lib/platform';

const KIND = { article: '', paper: 'Paper', project: 'Project' } as const;
const VOTES: Partial<Record<Story['from'], [string, string]>> = { hn: ['point', 'points'], repo: ['star', 'stars'], hf: ['vote', 'votes'], model: ['like', 'likes'], dev: ['reaction', 'reactions'] };
const TALK = { hn: 'on Hacker News', hf: 'on Hugging Face' } as Partial<Record<Story['from'], string>>;

/** Stories under the day they came out, newest first. `since`: when the reader last looked, or 0. */
export default function StoryList({ stories, since }: { stories: Story[]; since: number }) {
  const days = new Map<string, Story[]>();
  for (const s of stories) { const d = localDay(Date.parse(s.at)); days.set(d, [...(days.get(d) ?? []), s]); }
  const today = localDay(Date.now()), yesterday = localDay(Date.now() - 864e5);
  return [...days].map(([day, list]) => (
    <section key={day} className="story-day" aria-labelledby={`d-${day}`}>
      <h3 id={`d-${day}`}>{day === today ? 'Today' : day === yesterday ? 'Yesterday' : fmtDay(day, { day: 'numeric', month: 'long', ...(day.slice(0, 4) !== meta.day.slice(0, 4) && { year: 'numeric' }) })}</h3>
      <ul>
        {list.map((s) => {
          const votes = VOTES[s.from];
          return (
            <li key={s.url} className="story">
              <a href={s.url} target="_blank" rel="noopener" className="group"><span className="title-link">{s.title}</span><span className="sr-only"> (opens in a new tab)</span></a>
              <p className="meta">
                {since > 0 && Date.parse(s.at) > since && <span className="fresh">New</span>}
                <span>{s.site}</span>
                {KIND[s.kind] && <span>{KIND[s.kind]}</span>}
                {votes && s.points && <span>{count(s.points, ...votes)}{!s.talk && TALK[s.from] ? ` ${TALK[s.from]}` : ''}</span>}
                {s.talk && <a href={s.talk} target="_blank" rel="noopener">{s.comments ? count(s.comments, 'comment') : 'Discussion'} {TALK[s.from]}<span className="sr-only"> about {s.title} (opens in a new tab)</span></a>}
                {s.from === 'own' && <span>From Promptuary</span>}
              </p>
            </li>
          );
        })}
      </ul>
    </section>
  ));
}
