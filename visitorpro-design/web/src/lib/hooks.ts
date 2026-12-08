'use client';

import { useEffect, useState } from 'react';

export function useDebounced<T>(value: T, ms: number): T {
  const [v, setV] = useState(value);
  useEffect(() => {
    const id = setTimeout(() => setV(value), ms);
    return () => clearTimeout(id);
  }, [value, ms]);
  return v;
}

/**
 * Cursor paging for a table: the cursors of the pages read so far for one set of filters (`key`);
 * the last is the current page's (undefined: the first page). Other filters start at the first page.
 */
export function useCursorPaging(key: string) {
  const [paging, setPaging] = useState<{ key: string; cursors: (string | undefined)[] }>({ key: '', cursors: [undefined] });
  const cursors = paging.key === key ? paging.cursors : [undefined];
  return {
    cursor: cursors[cursors.length - 1],
    page: cursors.length,
    next: (cursor: string) => setPaging({ key, cursors: [...cursors, cursor] }),
    prev: () => setPaging({ key, cursors: cursors.slice(0, -1) }),
  };
}
