import { useEffect, useRef } from 'react';
import { useSearchParams } from 'react-router-dom';

/** The choices in the address. The router writes it a moment late, so two quick changes start from what was asked last, not from what it shows. */
export function useChoices() {
  const [params, setParams] = useSearchParams();
  const latest = useRef(params);
  useEffect(() => { latest.current = params; }, [params]);
  const write = (next: URLSearchParams) => { latest.current = next; setParams(next, { replace: true, preventScrollReset: true }); };
  const set = (key: string, value: string) => { const n = new URLSearchParams(latest.current); if (value) n.set(key, value); else n.delete(key); write(n); };
  return { params, set, clear: () => write(new URLSearchParams()) };
}
