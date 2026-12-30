import { Link } from 'react-router-dom';

/** The Promptuary lock-up: cube + "Promptuary Top Shelf". */
export function Logo() {
  return (
    <Link to="/" className="flex items-center gap-[9px] shrink-0 no-underline" aria-label="Promptuary Top Shelf, home">
      <img src="/favicon.svg" width={28} height={28} alt="" className="shrink-0" />
      <span className="text-[16px] leading-none tracking-[-0.03em] text-ink-1">
        <span className="font-bold hidden min-[480px]:inline">Promptuary{' '}</span>
        <span className="font-medium text-[var(--accent-ink)]">Top Shelf</span>
      </span>
    </Link>
  );
}
