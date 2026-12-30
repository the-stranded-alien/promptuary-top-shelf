import { Link } from 'react-router-dom';
import { keys } from '../lib/platform';
import { useTitle } from '../lib/title';

export default function NotFound() {
  useTitle('Page not found');
  return (
    <div className="band border-b border-line">
      <div className="shell py-28 text-center space-y-5">
        <p className="eyebrow">Error 404</p>
        <h1 className="text-[clamp(36px,5vw,60px)] font-extrabold tracking-[-0.045em] text-ink-1">This page isn't here</h1>
        <p className="text-lg text-ink-2">The link may be old, or the topic may have another name. Search with {keys('Mod+K')}, or start from today's shelf.</p>
        <div className="flex justify-center gap-3"><Link to="/" className="btn btn-primary">See today's shelf</Link></div>
      </div>
    </div>
  );
}
