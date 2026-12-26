// A list the server needs before it answers: kept in memory, and asked for again now and then. Pure, tested in lib/listed.test.ts.

interface How { fresh: number; again: number; clock?: () => number }

/** `load` is asked at most once in `again` ms, and however many wait for it, once at a time. A list older than `fresh` ms is still used while
 *  a newer one is fetched, and one that can't be renewed stays. */
export function keeping<T>(load: () => Promise<T>, { fresh, again, clock = Date.now }: How) {
  let value: T | null = null, at = -Infinity, tried = -Infinity, going: Promise<void> | null = null;
  const ask = (): Promise<void> => {
    if (going) return going;
    if (clock() - tried < again) return Promise.resolve();
    tried = clock();
    return going = load().then(v => { value = v; at = clock(); }, () => {}).finally(() => { going = null; });
  };
  return {
    /** The list, or null while there has never been one. `later` gets the fetching of a newer one, which nobody waits for. */
    async get(later: (p: Promise<void>) => void): Promise<T | null> {
      if (value === null) await ask();
      else if (clock() - at >= fresh) later(ask());
      return value;
    },
    /** The same, as new as `again` allows: for something that isn't in it and may have been added since. */
    async newer(): Promise<T | null> {
      if (clock() - at >= again) await ask();
      return value;
    },
  };
}
