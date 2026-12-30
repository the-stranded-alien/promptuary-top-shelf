import type { CSSProperties } from 'react';
import { Link } from 'react-router-dom';
import { groupOf } from '../data/shelf';
import type { Topic } from '../data/types';

/** The leaders as books on a shelf. The taller the book, the more buzz. */
export default function Spines({ topics, overall }: { topics: Topic[]; overall?: boolean }) {
  return (
    <div className="shelf scroll-x" role="region" aria-label="The top of the shelf" tabIndex={0}>
      <ol>
        {topics.map((t, i) => {
          const height = Math.round(138 + (overall ? t.weight : t.score) * 1.32), wide = t.name.length * 9.2 > height - 58;
          return (
            <li key={t.id} className={`f-${groupOf(t).facet}`}>
              <Link to={`/t/${t.id}`} className={`spine ${wide ? 'is-wide' : ''}`} style={{ '--h': `${height}px`, '--i': i } as CSSProperties}>
                <span className="spine-name">{t.name}</span><span className="spine-rank" aria-hidden="true">{overall ? t.place : t.rank}</span>
              </Link>
            </li>
          );
        })}
      </ol>
    </div>
  );
}
