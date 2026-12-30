import { Link } from 'react-router-dom';
import { Lock } from '../icons';

const LINKS = [
  { href: '/rss.xml', label: 'RSS feed' },
  { href: 'https://news.promptuary.in', label: 'Newsletter' },
  { href: 'https://blogs.promptuary.in', label: 'Blog' },
  { href: 'https://research.promptuary.in', label: 'Research' },
  { href: 'https://promptuary.in', label: 'More Promptuary apps' },
];

export default function Footer() {
  return (
    <footer className="mt-20 border-t border-line bg-surface">
      <div className="shell py-7 space-y-5">
        <nav className="flex flex-wrap items-center gap-x-6 gap-y-2" aria-label="More">
          <Link to="/about" className="foot-link">How this is counted</Link>
          {LINKS.map(({ href, label }) => (
            <a key={href} href={href} className="foot-link" {...(href.startsWith('http') && { target: '_blank', rel: 'noopener' })}>{label}{href.startsWith('http') && <span className="sr-only"> (opens in a new tab)</span>}</a>
          ))}
        </nav>
        <div className="pt-5 border-t border-line flex flex-col sm:flex-row items-center justify-between gap-3 meta">
          <p>Made by <a className="underline underline-offset-2 text-ink-1" href="https://guptasahil.in" rel="author">Sahil Gupta</a>. The stories belong to the people who wrote them.</p>
          <p className="flex items-center gap-1.5"><Lock size={14} /> Your list and settings stay in this browser. Nothing is uploaded.</p>
        </div>
      </div>
    </footer>
  );
}
