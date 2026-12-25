'use client';
// What the server already knew about the company, fund or theme an address names, so that its page opens with the real
// name and words and not with a placeholder. Never a price, nor anything worked out from one: this is in the page's HTML,
// which is kept for hours.
import { createContext, useContext } from 'react';

export interface KnownTheme { what: string; why: string; wrong: { title: string; text: string }[]; companies: { symbol: string; name: string | null }[] }
export interface Known { name: string; sub?: string; theme?: KnownTheme }

const Context = createContext<Known | null>(null);
export const KnownProvider = Context.Provider;
export const useKnown = () => useContext(Context);
