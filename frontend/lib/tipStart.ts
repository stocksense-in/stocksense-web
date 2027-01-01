// What "Check a tip" shows before there is anything to check: its questions and its address. What reads a message (lib/tipMessage.ts,
// lib/findShare.ts) and what judges a share (lib/tipCheck.ts) is many times as much, and comes with the first touch.
import type { Gain } from './tipMessage';

export type Source = 'group' | 'video' | 'friend' | 'stranger' | 'paid' | 'news';
export type Claim = 'sure' | 'gain' | 'hurry' | 'operator' | 'inside' | 'news' | 'results' | 'target' | 'sebi' | 'option';
export type Ask = 'money' | 'login' | 'app' | 'fee' | 'join';
export type Period = '1w' | '1m' | '3m' | '6m' | '1y' | '2y' | '3y';
export interface Tip { source: Source | null; claims: Claim[]; asks: Ask[]; target: number | null; period: Period; /** Not found on NSE. */ unlisted: boolean; /** What a pasted message promises; the form has no question for it. */ gain?: Gain | null; /** It named a time longer than three years. */ longer?: boolean }
export const NO_TIP: Tip = { source: null, claims: [], asks: [], target: null, period: '1y', unlisted: false };

export const SOURCES: { id: Source; label: string }[] = [
  { id: 'group', label: 'A WhatsApp or Telegram group' }, { id: 'video', label: 'A video or post' }, { id: 'friend', label: 'A friend or relative' },
  { id: 'stranger', label: 'A call or message from someone I don’t know' }, { id: 'paid', label: 'Someone who sells advice' }, { id: 'news', label: 'The news or my broker’s app' },
];
export const CLAIMS: { id: Claim; label: string }[] = [
  { id: 'sure', label: 'A sure or guaranteed return' }, { id: 'gain', label: 'A big gain, such as double your money' }, { id: 'hurry', label: 'Buy now, before it’s too late' }, { id: 'target', label: 'A target price' },
  { id: 'operator', label: 'Operators or big players are buying' }, { id: 'inside', label: 'News that isn’t public yet' },
  { id: 'news', label: 'A big order, deal or bonus' }, { id: 'results', label: 'Great results' }, { id: 'sebi', label: 'That the sender is SEBI registered' }, { id: 'option', label: 'An option or a future (CE, PE, F&O)' },
];
export const ASKS: { id: Ask; label: string }[] = [
  { id: 'fee', label: 'Pay to join or get more tips' }, { id: 'money', label: 'Send money to an account or UPI ID' },
  { id: 'login', label: 'Share a password or OTP, or let them trade for me' }, { id: 'app', label: 'Install an app or open a link' }, { id: 'join', label: 'Join a group or channel' },
];
export const PERIODS: { id: Period; label: string; words: string; years: number }[] = [
  { id: '1w', label: 'A week', words: 'a week', years: 7 / 365 }, { id: '1m', label: 'A month', words: 'a month', years: 1 / 12 }, { id: '3m', label: '3 months', words: 'three months', years: 0.25 },
  { id: '6m', label: '6 months', words: 'six months', years: 0.5 }, { id: '1y', label: 'A year', words: 'a year', years: 1 }, { id: '2y', label: '2 years', words: 'two years', years: 2 }, { id: '3y', label: '3 years', words: 'three years', years: 3 },
];

const SYMBOL_RE = /^[A-Za-z0-9&_-]{1,20}$/; // as in lib/company.ts
/** The link holds the share and nothing about the tip or the person. */
export const tipHref = (symbol?: string): string => (symbol ? `/tip-check?s=${encodeURIComponent(symbol.toUpperCase())}` : '/tip-check');
export function tipSymbol(params: { get(name: string): string | null } | null): string | null {
  const s = params?.get('s') ?? '';
  return SYMBOL_RE.test(s) ? s.toUpperCase() : null;
}

/** How the rules did on made-up messages they had never seen, before being worked on with them (lib/fixtures/tipSamples.ts and tipSamplesHindi.ts). */
export const FIRST_COUNT = { messages: 225, signs: 250, found: 112 };
/** Of a pasted message, this much is read. */
export const MOST = 20_000; // characters read: about ten pages
