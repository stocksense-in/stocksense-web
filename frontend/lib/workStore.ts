// What someone is looking for in "Find by work", kept while the page is open so that Back and the search box find it. In memory
// only: never in the address, which ends up in histories and logs, never in the browser's storage, and never sent.

let asked = '';
const heard = new Set<() => void>();

export const askedFor = (): string => asked;
export function askFor(text: string): void { asked = text.trim().slice(0, 120); heard.forEach(f => f()); }
export function onAsk(f: () => void): () => void { heard.add(f); return () => { heard.delete(f); }; }
