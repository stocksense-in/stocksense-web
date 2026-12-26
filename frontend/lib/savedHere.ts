// Everything the site keeps in a browser starts with this name; the list is STORED in lib/legal.ts. Pure, tested in lib/savedHere.test.ts.
const OURS = 'stocksense.';

/** Deletes all of it, including what an older version of the site left behind. Pages still open hold a copy in memory, so leave them afterwards. */
export function deleteSaved(storage: Pick<Storage, 'length' | 'key' | 'removeItem'>): void {
  const names = Array.from({ length: storage.length }, (_, i) => storage.key(i));
  for (const n of names) if (n?.startsWith(OURS)) storage.removeItem(n);
}
