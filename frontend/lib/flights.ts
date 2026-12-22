// One request for each address at a time. Parts of a page that ask for the same thing at the same moment share the
// answer, and a request is only cancelled when everyone who asked has gone. Tested in lib/flights.test.ts.

interface Flight { ctl: AbortController; waiting: number; body: Promise<unknown> }
type Load = (path: string, signal: AbortSignal) => Promise<unknown>;

/** `load` must not reject: lib/api.ts answers null when something goes wrong, and so does a caller that gave up. */
export function sharing(load: Load) {
  const flights = new Map<string, Flight>();
  const land = (path: string, f: Flight) => { if (flights.get(path) === f) flights.delete(path); };
  return <T>(path: string, signal?: AbortSignal): Promise<T | null> => {
    if (signal?.aborted) return Promise.resolve(null);
    let f = flights.get(path);
    if (!f) {
      const ctl = new AbortController();
      const made: Flight = { ctl, waiting: 0, body: load(path, ctl.signal) };
      made.body.then(() => land(path, made));
      flights.set(path, f = made);
    }
    const mine = f;
    mine.waiting++;
    return new Promise(resolve => {
      const leave = () => {
        resolve(null);
        if (--mine.waiting === 0) { land(path, mine); mine.ctl.abort(); }
      };
      signal?.addEventListener('abort', leave, { once: true });
      mine.body.then(v => { signal?.removeEventListener('abort', leave); resolve(v as T | null); });
    });
  };
}
