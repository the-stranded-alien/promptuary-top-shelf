import { useState } from 'react';
import { Search } from '../icons';

/** Shows what is typed while someone is in it, and the address's words otherwise: the address follows a moment late, and must not take letters back. */
export default function SearchBox({ value, onChange, label, placeholder, wide }: { value: string; onChange: (value: string) => void; label: string; placeholder: string; wide?: boolean }) {
  const [typed, setTyped] = useState<string | null>(null);
  return (
    <label className={`search-box ${wide ? 'is-wide' : ''}`}>
      <Search size={wide ? 18 : 16} />
      <input type="search" value={typed ?? value} aria-label={label} placeholder={placeholder} onFocus={() => setTyped(value)} onBlur={() => setTyped(null)} onChange={(e) => { setTyped(e.target.value); onChange(e.target.value); }} />
    </label>
  );
}
