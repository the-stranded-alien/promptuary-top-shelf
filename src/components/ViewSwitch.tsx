import { Link } from 'react-router-dom';

/** The two ways to see the shelf: everything, or one day. */
export default function ViewSwitch({ day }: { day?: boolean }) {
  return (
    <nav className="views" aria-label="View">
      <Link to="/" aria-current={day ? undefined : 'page'}>Everything</Link>
      <Link to="/today" aria-current={day ? 'page' : undefined}>By day</Link>
    </nav>
  );
}
