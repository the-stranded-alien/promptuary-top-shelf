import { useEffect } from 'react';

/** The tab: "Page · Top Shelf", or just "Top Shelf" on the home page. */
export function useTitle(page?: string) {
  useEffect(() => { document.title = page ? `${page} · Top Shelf` : 'Top Shelf'; }, [page]);
}
