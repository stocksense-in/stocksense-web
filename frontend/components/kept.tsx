'use client';
// State that outlives a page. A list and the thing opened from it have an address each, so moving between them draws a new
// page; what was loaded, ticked and scrolled to stays in a layout around both (app/funds/layout.tsx) and goes when you leave it.
import { createContext, useContext, useEffect, useState, type MutableRefObject, type ReactNode } from 'react';

const Box = createContext<Map<string, unknown> | null>(null);

export function KeepState({ children }: { children: ReactNode }) {
  const [box] = useState(() => new Map<string, unknown>());
  return <Box.Provider value={box}>{children}</Box.Provider>;
}

/** useState, kept. Outside a KeepState it is plain useState. */
export function useKept<T>(name: string, first: T) {
  const box = useContext(Box);
  const [value, set] = useState<T>(() => (box?.has(name) ? box.get(name) as T : first));
  useEffect(() => { box?.set(name, value); }, [box, name, value]);
  return [value, set] as const;
}

/** useRef, kept: the same object on every page. */
export function useKeptRef<T>(name: string, first: T): MutableRefObject<T> {
  const box = useContext(Box);
  const [ref] = useState(() => (box?.get(name) as MutableRefObject<T> | undefined) ?? { current: first });
  useEffect(() => { box?.set(name, ref); }, [box, name, ref]);
  return ref;
}
