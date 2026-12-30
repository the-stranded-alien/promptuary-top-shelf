import { Link } from 'react-router-dom';

const VIEWS = [['/', 'Everything'], ['/today', 'By day'], ['/skills', 'Skills']] as const;

/** The ways to see the shelf: everything, one day, or what's worth learning. */
export default function ViewSwitch({ at = '/' }: { at?: (typeof VIEWS)[number][0] }) {
  return <nav className="views" aria-label="View">{VIEWS.map(([to, label]) => <Link key={to} to={to} aria-current={to === at ? 'page' : undefined}>{label}</Link>)}</nav>;
}
