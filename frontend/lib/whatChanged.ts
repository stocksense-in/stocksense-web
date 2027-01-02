// "What changed": what happened to the companies and funds someone owns, practises with or watches since they
// last looked, in plain words. Pure (type imports only) and tested in lib/whatChanged.test.ts.
//
// Three rules hold everywhere: an event is stated only as firmly as its source states it (announced, filed, due);
// no price move is given a cause; nothing here suggests buying or selling.
import type { Alert, Announcement, CalendarEvent, Dividends, Financials, HolderQuarter } from './api';
import type { HoldingsState } from './checkup';
import type { Check, Status } from './checklist';
import type { Portfolio } from './paper';

// ── days, all in India ──────────────────────────────────────────────────────

const DAY_MS = 86_400_000;
export const FIRST_DAYS = 30;    // a first visit looks back this far
export const MAX_DAYS = 120;     // and no visit looks back further than this
export const AHEAD_DAYS = 45;    // dates further off can wait
/** Files arrive late: a filing of the 18th may reach us on the 21st. Look back this much more, and leave out what was shown. */
const LATE_DAYS = 3;

const isDay = (s: unknown): s is string => typeof s === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(s) && !Number.isNaN(Date.parse(`${s}T00:00:00Z`));
/** The day in India at a moment. */
export const dayIST = (at: Date | string): string => new Date(new Date(at).getTime() + 5.5 * 3_600_000).toISOString().slice(0, 10);
export const addDays = (day: string, n: number): string => new Date(Date.parse(`${day}T00:00:00Z`) + n * DAY_MS).toISOString().slice(0, 10);
const daysBetween = (a: string, b: string): number => Math.round((Date.parse(`${b}T00:00:00Z`) - Date.parse(`${a}T00:00:00Z`)) / DAY_MS);
const min = (...days: string[]): string => days.reduce((a, b) => (b < a ? b : a));

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
/** "18 Dec", with the year when it isn't this one. */
export function shortDay(day: string, today: string): string {
  const [y, m, d] = day.split('-').map(Number);
  return `${d} ${MONTHS[m - 1]}${day.slice(0, 4) === today.slice(0, 4) ? '' : ` ${y}`}`;
}
const quarterName = (end: string): string => `${MONTHS[Number(end.slice(5, 7)) - 1]} ${end.slice(0, 4)}`;
/** Companies also file who owns them on other days, after issuing shares for one: those keep their own date. */
const ownersAt = (end: string, today: string): string => (/(03-31|06-30|09-30|12-31)$/.test(end) ? `the quarter to ${quarterName(end)}` : shortDay(end, today));

/** The last quarter that had ended by a day: results filed on 23 October are for the quarter to 30 September. */
export function quarterBefore(day: string): string {
  const y = Number(day.slice(0, 4));
  const ends = [`${y - 1}-12-31`, `${y}-03-31`, `${y}-06-30`, `${y}-09-30`, `${y}-12-31`];
  return ends.filter(e => e < day).pop() as string;
}

/** The quarter end a filing's title names, as "September 30, 2026" or "30th Sep 2026". Null when it names none. */
export function quarterIn(title: string): string | null {
  const names = MONTHS.join('|');
  const m = new RegExp(`\\b(${names})[a-z]*\\.? (\\d{1,2})(?:st|nd|rd|th)?,? ?(\\d{4})`, 'i').exec(title);
  const n = m ? null : new RegExp(`\\b(\\d{1,2})(?:st|nd|rd|th)?[ -](${names})[a-z]*,?[ -](\\d{4})`, 'i').exec(title);
  const [month, day, year] = m ? [m[1], m[2], m[3]] : n ? [n[2], n[1], n[3]] : ['', '', ''];
  const i = MONTHS.findIndex(x => x.toLowerCase() === month.toLowerCase());
  return i % 3 === 2 && Number(day) >= 30 ? `${year}-${String(i + 1).padStart(2, '0')}-${day}` : null;
}

/** Trading days from the day after `from` to `to`: how many the data may be behind. `shut` says which weekdays are holidays (lib/market.ts). */
export function weekdaysBehind(from: string, to: string, shut: (d: Date) => unknown = () => false): number {
  let n = 0;
  for (let d = addDays(from, 1); d <= to; d = addDays(d, 1)) {
    const at = new Date(`${d}T00:00:00Z`);
    if (![0, 6].includes(at.getUTCDay()) && !shut(at)) n++;
  }
  return n;
}
/** Yesterday's file is normal, and one day missed is too. */
export const isBehind = (through: string | null, today: string, shut?: (d: Date) => unknown): boolean =>
  through !== null && weekdaysBehind(through, today, shut) > 2;

// ── what someone holds ──────────────────────────────────────────────────────

export type Who = 'own' | 'practice' | 'watch';
export const WHO_LABEL: Record<Who, string> = { own: 'You own', practice: 'Practice', watch: 'Watching' };
const WHO_ORDER: Who[] = ['own', 'practice', 'watch'];

export interface Held { symbol: string; name: string | null; who: Who[] }
export interface HeldFund { code: number; name: string; who: Who[] }
export interface Mine { companies: Held[]; funds: HeldFund[] }

/** Everything held or watched, each once, what is owned first. Holdings brought in from practice stay practice. */
export function collect(paper: Portfolio | null, holdings: HoldingsState | null, watched: string[]): Mine {
  const companies = new Map<string, Held>(), funds = new Map<number, HeldFund>();
  const company = (raw: string, name: string | null, who: Who) => {
    const symbol = raw.trim().toUpperCase();
    if (!symbol) return;
    const had = companies.get(symbol) ?? { symbol, name: null, who: [] };
    companies.set(symbol, { symbol, name: had.name ?? name, who: had.who.includes(who) ? had.who : [...had.who, who] });
  };
  const fund = (code: number, name: string, who: Who) => {
    const had = funds.get(code) ?? { code, name, who: [] };
    funds.set(code, { ...had, who: had.who.includes(who) ? had.who : [...had.who, who] });
  };
  for (const h of holdings?.holdings ?? []) {
    if (h.kind === 'fund') fund(h.code, h.name, 'own');
    // An ETF has no results, owners or checks to have changed.
    else if (h.kind === 'stock') company(h.symbol, null, h.from === 'paper' ? 'practice' : 'own');
  }
  for (const p of paper?.positions ?? []) if (!p.etf) company(p.symbol, p.name, 'practice');
  for (const f of paper?.funds ?? []) fund(f.code, f.name, 'practice');
  for (const s of watched) company(s, null, 'watch');
  const first = (h: { who: Who[] }) => Math.min(...h.who.map(w => WHO_ORDER.indexOf(w)));
  const byWho = <T extends { who: Who[] }>(xs: Iterable<T>) => [...xs].map(x => ({ ...x, who: WHO_ORDER.filter(w => x.who.includes(w)) })).sort((a, b) => first(a) - first(b));
  return { companies: byWho(companies.values()), funds: byWho(funds.values()) };
}

// ── what was seen last time ─────────────────────────────────────────────────

/** One company or fund as it was: which checks passed, and the newest shareholding quarter seen. */
export interface Snap { at: string; quarter: string | null; checks: Record<string, Status> }
export interface Look {
  at: string;              // ISO moment the page was shown
  through: string | null;  // the last trading day its data covered
  ids: string[];           // what was listed
  snaps: Record<string, Snap>;
}
/** `now` is the latest look; `before` the one on an earlier day, which today's page is measured from. */
export interface Saved { version: 1; now: Look; before: Look | null }

export const fundKey = (code: number): string => `fund:${code}`;
const MAX_IDS = 400;
const STATUSES: Status[] = ['pass', 'watch', 'fail', 'na'];
const isObject = (x: unknown): x is Record<string, unknown> => typeof x === 'object' && x !== null && !Array.isArray(x);
const isMoment = (x: unknown, latest: number): x is string => typeof x === 'string' && !Number.isNaN(Date.parse(x)) && Date.parse(x) <= latest;

function parseLook(x: unknown, latest: number): Look | null {
  if (!isObject(x) || !isMoment(x.at, latest)) return null;
  const snaps: Record<string, Snap> = {};
  for (const [key, s] of Object.entries(isObject(x.snaps) ? x.snaps : {})) {
    if (!isObject(s) || !isMoment(s.at, latest) || !isObject(s.checks)) continue;
    const checks = Object.fromEntries(Object.entries(s.checks).filter((e): e is [string, Status] => STATUSES.includes(e[1] as Status)));
    snaps[key] = { at: s.at, quarter: isDay(s.quarter) ? s.quarter : null, checks };
  }
  return {
    at: x.at, through: isDay(x.through) ? x.through : null, snaps,
    ids: Array.isArray(x.ids) ? x.ids.filter((i): i is string => typeof i === 'string').slice(0, MAX_IDS) : [],
  };
}

/** Saved looks, or null for a first visit. Anything unreadable, or dated in the future, is left out. */
export function parseSaved(raw: string | null, now: Date): Saved | null {
  let x: unknown;
  try { x = JSON.parse(raw ?? 'null'); } catch { return null; }
  if (!isObject(x) || x.version !== 1) return null;
  const latest = now.getTime() + DAY_MS;
  const look = parseLook(x.now, latest);
  return look && { version: 1, now: look, before: parseLook(x.before, latest) };
}

/** The look to measure from. Opening the page twice in a day doesn't empty it: both are measured from the day before. */
export function baseOf(saved: Saved | null, now: Date): Look | null {
  if (!saved) return null;
  return dayIST(saved.now.at) >= dayIST(now) ? saved.before : saved.now;
}

/** What to save once the page has been shown. A company that didn't load keeps what was known of it. */
export function remember(saved: Saved | null, shown: { through: string | null; ids: string[]; snaps: Record<string, Snap>; keys: string[] }, now: Date): Saved {
  const base = baseOf(saved, now);
  const today = saved && base !== saved.now ? saved.now : null; // an earlier look today
  const known: Record<string, Snap> = { ...base?.snaps, ...today?.snaps, ...shown.snaps };
  const keep = new Set(shown.keys);
  return {
    version: 1, before: base,
    now: {
      at: now.toISOString(), through: shown.through ?? today?.through ?? null,
      ids: [...new Set([...shown.ids, ...(today?.ids ?? [])])].slice(0, MAX_IDS),
      snaps: Object.fromEntries(Object.entries(known).filter(([k]) => keep.has(k))),
    },
  };
}

/** The days a page covers. `first`: nothing saved yet. `capped`: they were away longer than we look back. */
export interface Span { since: string; first: boolean; capped: boolean }
export function spanOf(base: Look | null, now: Date): Span {
  const today = dayIST(now);
  if (!base) return { since: addDays(today, -FIRST_DAYS), first: true, capped: false };
  const oldest = addDays(today, -MAX_DAYS), since = min(dayIST(base.at), today);
  return since < oldest ? { since: oldest, first: false, capped: true } : { since, first: false, capped: false };
}

/** The first day that counts as new for one company: further back when its data was late, or it failed to load last time. */
function startFor(symbol: string, base: Look | null, span: Span, today: string): string {
  if (!base) return span.since;
  const from = min(span.since, base.through ?? span.since, base.snaps[symbol] ? dayIST(base.snaps[symbol].at) : span.since);
  const start = base.snaps[symbol] ? addDays(from, -LATE_DAYS) : span.since; // added since: only what is new for everyone
  const oldest = addDays(today, -MAX_DAYS);
  return start < oldest ? oldest : start;
}

// ── one thing that happened ─────────────────────────────────────────────────

export type Group = 'results' | 'checks' | 'dates' | 'owners' | 'filings';
/** In the order they matter to someone who owns the company. */
export const GROUPS: { id: Group; title: string; sub: string }[] = [
  { id: 'results', title: 'Results', sub: 'How the business did, four times a year. The most useful thing to read about a company you own.' },
  { id: 'checks', title: 'Checks and red flags', sub: 'Checks that came out differently from last time, and filings of a kind worth reading.' },
  { id: 'dates', title: 'Dates', sub: 'Results days, and the days that decide who gets a dividend or free shares.' },
  { id: 'owners', title: 'Who owns it', sub: 'Large changes among promoters and big investors.' },
  { id: 'filings', title: 'Other news from the companies', sub: 'What they told the exchange, in their own words.' },
];

export interface Item {
  id: string;
  group: Group;
  key: string;             // symbol, or fund:code
  name: string;
  who: Who[];
  date: string;            // the day to sort by
  when: string;            // that day in words, saying what it is the day of
  what: string;
  means: string;
  todo: string;
  /** False when `todo` asks for something, however small. */
  nothing: boolean;
  ahead: boolean;          // still to come
  href: string;
  learn?: { label: string; href: string };
  source?: string;         // the filing itself
}

const LESSON = {
  results: { label: 'How to read a result', href: '/course/results' },
  checking: { label: 'Checking on what you own', href: '/course/checking' },
  small: { label: 'Smaller companies', href: '/course/small-companies' },
  funds: { label: 'Choosing a fund', href: '/course/choosing-fund' },
};
const METRIC = {
  pe: { label: 'What P/E means', href: '/learn/pe-ratio' }, de: { label: 'What debt to equity means', href: '/learn/debt-to-equity' },
  promoter: { label: 'What promoter holding means', href: '/learn/promoter-holding' }, margin: { label: 'What net margin means', href: '/learn/net-profit-margin' },
};
const page = (symbol: string, tab = ''): string => `/stocks/${encodeURIComponent(symbol)}${tab ? `?tab=${tab}` : ''}`;
const NOTHING = 'Nothing to do.';

type Company = Held & { label: string };
/** "Infosys Limited" reads as Infosys in a sentence. */
export const shortName = (name: string): string => name.replace(/\s+(limited|ltd\.?)$/i, '') || name;
const one = (v: number): string => Math.abs(v).toLocaleString('en-IN', { maximumFractionDigits: 1, minimumFractionDigits: 1 });
const crore = (v: number): string => `₹${Math.abs(v).toLocaleString('en-IN', { maximumFractionDigits: Math.abs(v) < 100 ? 1 : 0 })} crore`;
const safeLink = (url: string | null | undefined): string | undefined => (url && /^https:\/\//.test(url) ? url : undefined);

/** "Revenue was 10.7% higher and profit 6.2% higher than in the same quarter a year before", from the filed figures. */
function resultFigures(fin: Financials | null | undefined, quarter: string): { text: string; means: string } | null {
  const now = fin?.quarters.find(q => q.period_end === quarter);
  if (!fin || !now) return null;
  const then = fin.quarters.find(q => q.period_end.slice(0, 7) === `${Number(quarter.slice(0, 4)) - 1}${quarter.slice(4, 7)}`);
  const sales = fin.kind === 'bank' || fin.kind === 'finance' ? 'Income' : 'Revenue';
  const parts: string[] = [];
  const move = (a: number, b: number) => { const p = 100 * (a / b - 1); return Math.abs(p) < 0.05 ? 'about the same' : `${one(p)}% ${p > 0 ? 'higher' : 'lower'}`; };
  if (now.revenue !== null && then?.revenue != null && then.revenue > 0) parts.push(`${sales} was ${move(now.revenue, then.revenue)}`);
  const p = now.net_profit, q = then?.net_profit ?? null;
  let means = 'One quarter is a small piece of the picture. How profit moves over several years says more.';
  if (p !== null) {
    if (p < 0) {
      parts.push(`it made a loss of ${crore(p)}${q === null ? '' : q < 0 ? `, after a loss of ${crore(q)}` : `, after a profit of ${crore(q)}`}`);
      means = 'A loss in one quarter can be a one-off or part of a pattern. The quarters before it show which.';
    } else if (q !== null && q > 0) parts.push(`profit was ${move(p, q)}`);
    else parts.push(`it made a profit of ${crore(p)}${q !== null && q < 0 ? `, after a loss of ${crore(q)}` : ''}`);
  }
  if (!parts.length) return null;
  const text = parts.join(' and ');
  return { text: `${text[0].toUpperCase()}${text.slice(1)}${then ? ', against the same quarter a year before' : ''}.`, means };
}

/** Results from the three places that mention them, one item a quarter, dated to the first of them. */
function resultItems(c: Company, start: string, today: string, alerts: Alert[], fin: Financials | null | undefined, filings: Announcement[]): Item[] {
  // `sure`: a source names the quarter. A bare "Financial Results" could be a late filing for an older one.
  const found = new Map<string, { date: string; source?: string; sure: boolean }>();
  const add = (quarter: string, date: string, source?: string, sure = true) => {
    const had = found.get(quarter);
    found.set(quarter, { date: had ? min(had.date, date) : date, source: had?.source ?? source, sure: sure || !!had?.sure });
  };
  for (const a of filings) {
    if (!isResult(a)) continue;
    const day = a.at.slice(0, 10), named = quarterIn(a.title);
    add(named ?? quarterBefore(day), day, safeLink(a.link), named !== null);
  }
  for (const r of fin?.reactions ?? []) if (r.filed) add(r.period_end, r.filed.slice(0, 10));
  for (const a of alerts) {
    const m = /quarter to ([A-Z][a-z]{2}) (\d{4})/.exec(a.text);
    const month = m ? MONTHS.indexOf(m[1]) : -1;
    if (m && month >= 0) add(new Date(Date.UTC(Number(m[2]), month + 1, 0)).toISOString().slice(0, 10), a.date);
    else add(quarterBefore(a.date), a.date, undefined, false);
  }
  const fresh = [...found].filter(([, f]) => f.date >= start && f.date <= today).sort(([a], [b]) => b.localeCompare(a));
  // Old quarters filed late, often several in a day: the newest one is the news.
  return fresh.slice(0, 1).map(([quarter, f]) => {
    const figures = f.sure ? resultFigures(fin, quarter) : null;
    const late = f.sure && daysBetween(quarter, f.date) > 120;
    return {
      ...base(c, `results:${c.symbol}:${quarter}`, 'results', f.date), when: `Filed ${shortDay(f.date, today)}`,
      what: `${c.label} filed ${f.sure ? `its results for the quarter to ${quarterName(quarter)}` : 'financial results'}${late ? ', later than usual' : ''}. ${figures?.text ?? 'We don’t have the figures yet.'}`,
      means: figures?.means ?? 'Results show whether the business earned more or less than a year ago, which matters more to an owner than a week’s price.',
      todo: figures ? 'Nothing to do. If you have five minutes, read the figures yourself.' : NOTHING, nothing: true,
      href: page(c.symbol, 'financials'), learn: LESSON.results, source: f.source,
    };
  });
}

/** A board meeting's outcome is a result only when its title says so: the same heading covers fund-raising and dividends. */
const isResult = (a: Announcement): boolean => a.group === 'results' && /financial result|results for|integrated filing- ?financial/i.test(`${a.title} ${a.category}`) && !/cancel|revision/i.test(a.category);

function base(c: Company, id: string, group: Group, date: string): Pick<Item, 'id' | 'group' | 'key' | 'name' | 'who' | 'date' | 'ahead'> {
  return { id, group, key: c.symbol, name: c.label, who: c.who, date, ahead: false };
}

const CHECK_LEARN: Record<Check['id'], Item['learn']> = {
  profit: METRIC.margin, debt: METRIC.de, promoters: METRIC.promoter, filings: LESSON.checking, price: METRIC.pe, size: LESSON.small, score: LESSON.checking,
};
const WORSE: Partial<Record<Status, number>> = { pass: 0, watch: 1, fail: 2 };
const NOW_IS: Partial<Record<Status, string>> = { watch: 'is now worth a look', fail: 'now doesn’t pass' };
/** These move with the share price, which a split or bonus cuts before the other figures catch up. */
const PRICED: Check['id'][] = ['price', 'size', 'score'];

function checkItems(c: Company, snap: Snap | undefined, checks: Check[] | undefined, today: string, repriced: boolean): Item[] {
  if (!snap || !checks) return [];
  return checks.flatMap(k => {
    const was = WORSE[snap.checks[k.id]], is = WORSE[k.status];
    if (was === undefined || is === undefined || is === was || (is < was && is > 0) || (repriced && PRICED.includes(k.id))) return [];
    const from = shortDay(dayIST(snap.at), today);
    const worse = is > was;
    return [{
      ...base(c, `check:${c.symbol}:${k.id}:${k.status}:${dayIST(snap.at)}`, 'checks', today), when: `Between ${from} and today`,
      what: worse
        ? `“${k.question}” ${was === 0 ? 'passed' : 'was worth a look'} for ${c.label} on ${from} and ${NOW_IS[k.status]}. ${k.reason}`
        : `“${k.question}” didn’t pass for ${c.label} on ${from} and passes now. ${k.reason}`,
      means: k.id === 'price' ? 'This check compares the price with profit and with similar companies, so it can change while the business hasn’t.'
        : worse ? 'One check is a question to look into, not a verdict on the company.' : 'One thing you may have been keeping an eye on looks better. The other checks still count.',
      todo: worse ? 'Nothing to do today. Read the reason, and look again after its next results.' : NOTHING, nothing: true,
      href: page(c.symbol), learn: CHECK_LEARN[k.id],
    }];
  });
}

/** What a date means, and what an owner might do about it. */
function dateWords(kind: string, who: Who[], past: boolean): { means: string; todo: string; nothing: boolean } {
  const own = who.includes('own'), practice = who.includes('practice');
  const free = practice ? ' Practice adds the new shares for you.' : '';
  switch (kind) {
    case 'dividend': return {
      means: 'The ex-date decides who is paid: people who held the share before it. The price usually starts that day lower by about the dividend, so it isn’t extra money.',
      todo: own ? (past ? 'Nothing to do. If you held it before that day, the company pays into the bank account linked to your demat account.' : 'Nothing to do. If you already hold it, the money comes by itself.')
        : practice ? 'Nothing to do. Practice adds it to your virtual cash if you held the share before that day.' : NOTHING,
      nothing: true,
    };
    case 'bonus': case 'split': return {
      means: 'You end up with more shares, each worth less. The whole holding is worth the same, so a lower price that day is not a loss.',
      todo: own ? `When the new shares reach your demat account, change the number in What I own.${free}` : `${NOTHING}${free}`, nothing: !own,
    };
    case 'rights': return {
      means: 'The company is raising money by offering its owners new shares at a set price. Owners who don’t take part end up with a slightly smaller part of the company.',
      todo: own ? 'If you held it before that day, read the offer the company sends you: it has a last date, and letting it pass is a choice too.' : NOTHING, nothing: !own,
    };
    case 'results': return {
      means: 'The company publishes how the last quarter went. Prices often move more than usual around this day, in either direction.',
      todo: 'Nothing to do. It will be listed here once the results are filed.', nothing: true,
    };
    default: return { means: 'A date the company has told the exchange about.', todo: NOTHING, nothing: true };
  }
}
const PAST_WORDS: Record<string, string> = { dividend: 'a dividend', bonus: 'bonus shares', split: 'a share split', rights: 'a rights issue' };

function dateItems(c: Company, start: string, today: string, calendar: CalendarEvent[], dividends: Dividends | null | undefined): Item[] {
  const found = new Map<string, Item>();
  for (const e of calendar) {
    const ahead = e.date >= today;
    // A results day gone by is not proof that results were filed; the filing itself is listed instead.
    if (e.date > addDays(today, AHEAD_DAYS) || (!ahead && (e.date < start || e.kind === 'results'))) continue;
    const words = dateWords(e.kind, c.who, !ahead);
    const label = e.kind === 'results' ? 'Results day' : 'Ex-date';
    found.set(`${e.kind}:${e.date}`, {
      ...base(c, `date:${c.symbol}:${e.kind}:${e.date}${ahead ? '' : ':past'}`, 'dates', e.date), ...words, ahead,
      when: `${label}${e.confirmed ? '' : ahead ? ', expected' : ', not confirmed'}: ${e.date === today ? 'today' : shortDay(e.date, today)}`,
      what: `${c.label}: ${e.detail}`, href: page(c.symbol, 'dividends'), source: safeLink(e.source_url),
    });
  }
  const past = (kind: string, date: string, text: string) => {
    if (!isDay(date) || date < start || date >= today || found.has(`${kind}:${date}`)) return;
    found.set(`${kind}:${date}`, {
      ...base(c, `date:${c.symbol}:${kind}:${date}:past`, 'dates', date), ...dateWords(kind, c.who, true),
      when: `Ex-date: ${shortDay(date, today)}`, what: text, href: page(c.symbol, 'dividends'),
    });
  };
  const d = dividends?.last_dividend;
  if (d) past('dividend', d.ex_date, `${c.label} reached the ex-date for a dividend of ₹${d.per_share.toLocaleString('en-IN', { maximumFractionDigits: 2 })} a share.`);
  for (const a of dividends?.capital_actions ?? []) {
    if (PAST_WORDS[a.kind] && a.kind !== 'dividend') past(a.kind, a.ex_date, `${c.label} reached the ex-date for ${PAST_WORDS[a.kind]}${a.subject ? ` (“${a.subject}”)` : ''}.`);
  }
  return [...found.values()].map(i => (i.group === 'dates' && i.id.includes(':results:') ? { ...i, href: page(c.symbol, 'financials'), learn: LESSON.results } : i));
}

const WHY_UNKNOWN = 'The figure doesn’t say why.';
const STAKE_MEANS = (fell: boolean) => fell
  ? `Promoters are the people who control the company. Their share falls when they sell, and also when the company issues new shares to others or someone stops being counted as a promoter. ${WHY_UNKNOWN}`
  : `Promoters are the people who control the company, and more of their own money now rides on it. Their share can also rise without a purchase, when the company buys back shares. ${WHY_UNKNOWN}`;

/** Stake, pledge and big-deal alerts, and what a new shareholding quarter shows since the last one seen. */
function ownerItems(c: Company, start: string, today: string, alerts: Alert[], snap: Snap | undefined, quarters: HolderQuarter[], shown: Set<string>): Item[] {
  const out: Item[] = [];
  const read = { todo: 'Nothing to do today. The company’s filings around that date may say more.', nothing: true, href: page(c.symbol, 'holders'), learn: METRIC.promoter };
  let stake = false;
  for (const a of alerts) {
    if (a.date < start || a.date > today) continue;
    const id = `${a.kind}:${c.symbol}:${a.date}`, when = shortDay(a.date, today), up = (a.value ?? 0) > 0;
    if (a.kind === 'promoter_stake') {
      const m = /from ([\d.]+)% to ([\d.]+)%/.exec(a.text);
      if (!m && a.value === null) continue;
      stake = true;
      const what = m ? `went from ${m[1]}% to ${m[2]}%` : `${up ? 'rose' : 'fell'} by ${one(a.value as number)} points`;
      out.push({ ...base(c, id, 'owners', a.date), ...read, when: `Filed ${when}`, what: `The promoters’ share of ${c.label} ${what}, by its latest shareholding filing.`, means: STAKE_MEANS(!up) });
    } else if (a.kind === 'pledge_change' && a.value !== null) {
      const level = /([\d.]+)% of their/.exec(a.text)?.[1];
      out.push({
        ...base(c, id, 'owners', a.date), ...read, when: `Recorded ${when}`,
        what: `Promoters of ${c.label} have ${up ? 'more' : 'less'} of their stake pledged or tied up than before: ${level ? `${level}%, ` : ''}${one(a.value)} points ${up ? 'more' : 'less'}.`,
        means: up ? 'Pledged shares are security for a loan. If the price falls far enough, the lender may sell them, which can push it down further.' : 'Pledged shares are security for a loan. Less of it means less risk that a lender sells them in a falling market.',
      });
    }
  }
  // Some companies see such trades daily, often the same few traders buying and selling: the largest, once.
  const told = [...shown].filter(i => i.startsWith(`big_deal:${c.symbol}:`)).map(i => i.slice(-10)).sort().pop() ?? '';
  const deals = alerts.filter(a => a.kind === 'big_deal' && a.date > told && a.date >= start && a.date <= today).sort((a, b) => Math.abs(b.value ?? 0) - Math.abs(a.value ?? 0));
  if (deals.length) {
    const [top] = deals, days = [...new Set(deals.map(a => a.date))].sort();
    out.push({
      ...base(c, `big_deal:${c.symbol}:${days[days.length - 1]}`, 'owners', top.date), when: `Traded ${shortDay(top.date, today)}`,
      what: `${top.text.replace(` of ${c.symbol} in a `, ` of ${c.label} in a `)}${days.length > 1 ? ` It was the largest: trades of ₹10 crore or more were reported on ${days.length} days, from ${shortDay(days[0], today)} to ${shortDay(days[days.length - 1], today)}.` : ''}`,
      means: 'A large trade between big investors. It says who traded, not why, and every trade has someone on the other side.', todo: NOTHING, nothing: true, href: page(c.symbol, 'events'),
    });
  }
  // Back after months: the newest quarter against the one seen last time.
  const latest = quarters[quarters.length - 1], seen = snap?.quarter ? quarters.find(q => q.quarter_end === snap.quarter) : undefined;
  if (latest && seen && latest.quarter_end > seen.quarter_end) {
    const moves = ([['promoter_pct', 'the promoters’ share', 1], ['fii_pct', 'foreign investors’ share', 2], ['dii_pct', 'Indian funds’ and insurers’ share', 2]] as const).flatMap(([k, label, by]) => {
      const a = seen[k], b = latest[k];
      return a === null || b === null || Math.abs(b - a) < by || (k === 'promoter_pct' && stake) ? [] : [{ k, a, b, text: `${label} went from ${one(a)}% to ${one(b)}%` }];
    });
    if (moves.length) {
      const promoter = moves.find(m => m.k === 'promoter_pct');
      const text = moves.map(m => m.text).join(', ');
      out.push({
        ...base(c, `holders:${c.symbol}:${latest.quarter_end}`, 'owners', latest.quarter_end), ...read, when: `As of ${ownersAt(latest.quarter_end, today)}`,
        what: `${c.label}: ${text}, since ${ownersAt(seen.quarter_end, today)}.`,
        means: promoter ? STAKE_MEANS(promoter.b < promoter.a) : `Big investors change their holdings for many reasons, including money moving in and out of their own funds. ${WHY_UNKNOWN}`,
      });
    }
  }
  return out;
}

const FILED: Record<string, { what: string; means: string }> = {
  orders: { what: 'told the exchange about an order or contract', means: 'An announcement, not money received. Orders turn into revenue over months or years, and their size against yearly revenue is what matters.' },
  deals: { what: 'told the exchange about a deal, such as buying, selling or merging a business', means: 'Deals can take months and may still be called off. What it pays, and how, matters more than the headline.' },
  capital: { what: 'told the exchange about its shares or a payout', means: 'This is about how the company raises money or shares it out. A date that matters to you is listed under Dates once it is set.' },
  rating: { what: 'told the exchange about its credit rating', means: 'A rating agency’s view on whether the company can repay its loans. Read whether it was raised, lowered or simply confirmed.' },
  management: { what: 'told the exchange about a change among its directors or managers', means: 'People retire and move on all the time. Several senior people leaving within a short time is worth noticing.' },
  legal: { what: 'told the exchange about a legal or regulatory matter', means: 'Most are routine for a large company. The amount against its yearly profit shows whether this one matters.' },
};
const PER_COMPANY = 3;

/** Announcements, newest first, at most three a company with the rest counted. Red flags are never folded away. */
function filingItems(c: Company, start: string, today: string, alerts: Alert[], filings: Announcement[], dated: boolean): Item[] {
  const out: Item[] = [], seen = new Set<string>();
  const rest: Item[] = [];
  const sorted = filings.filter(a => isDay(a.at.slice(0, 10)) && a.at.slice(0, 10) >= start && a.at.slice(0, 10) <= today).sort((a, b) => b.at.localeCompare(a.at));
  for (const a of sorted) {
    const day = a.at.slice(0, 10), title = a.title.trim().replace(/\.$/, '');
    const same = `${a.group}:${day}`;
    const words = { ...base(c, `filing:${c.symbol}:${same}`, 'filings' as Group, day), when: `Announced ${shortDay(day, today)}`, href: page(c.symbol, 'events'), source: safeLink(a.link) };
    const quoted = title && title.toLowerCase() !== a.category.toLowerCase() ? `: “${title}”` : '';
    if (a.group === 'warning') {
      const id = `flag:${c.symbol}:${day}:${a.category}`;
      if (seen.has(id)) continue;
      seen.add(id);
      out.push({
        ...words, id, group: 'checks', what: `${c.label} filed something under “${a.category}”${quoted}.`,
        means: 'Filings under this heading are sometimes serious and sometimes routine. Only the document says which.',
        todo: 'Worth reading the filing itself. There is no deadline.', nothing: false, learn: LESSON.checking,
      });
    } else if (FILED[a.group] && !seen.has(same) && !(dated && a.group === 'capital' && /dividend|bonus|split|rights/i.test(`${a.category} ${title}`))) {
      seen.add(same);
      rest.push({ ...words, what: `${c.label} ${FILED[a.group].what}${quoted}.`, means: FILED[a.group].means, todo: NOTHING, nothing: true });
    }
  }
  for (const a of alerts) {
    const same = `orders:${a.date}`;
    if (a.kind !== 'large_order' || a.date < start || a.date > today || seen.has(same)) continue;
    seen.add(same);
    rest.push({ ...base(c, `filing:${c.symbol}:${same}`, 'filings', a.date), when: `Announced ${shortDay(a.date, today)}`, what: `${c.label} ${FILED.orders.what}.`, means: FILED.orders.means, todo: NOTHING, nothing: true, href: page(c.symbol, 'events') });
  }
  rest.sort((a, b) => b.date.localeCompare(a.date));
  const more = rest.length - PER_COMPANY;
  const kept = rest.slice(0, PER_COMPANY);
  if (more > 0) kept[PER_COMPANY - 1] = { ...kept[PER_COMPANY - 1], todo: `${NOTHING} Its page lists ${more} more ${more === 1 ? 'filing' : 'filings'} from these days.` };
  return [...out, ...kept];
}

// ── the whole page ──────────────────────────────────────────────────────────

/** What was loaded for one company. Undefined: not asked for, or it didn't load. `checks` only when every part of them loaded. */
export interface CompanyData {
  name?: string | null; checks?: Check[]; fin?: Financials | null; dividends?: Dividends | null;
  filings?: Announcement[]; quarters?: HolderQuarter[];
}
/** What was loaded for one fund; `rule` is the check-up's verdict, missing when there is nothing like it to judge by. */
export interface FundData { rule?: { passes: boolean; why: string } }

export interface Input {
  mine: Mine; now: Date; base: Look | null;
  alerts: Alert[] | null; calendar: CalendarEvent[] | null;
  companies: Record<string, CompanyData | undefined>; funds: Record<number, FundData | undefined>;
}

export interface Changes {
  span: Span;
  items: Item[];              // in reading order
  happened: number;           // how many of them have happened
  snaps: Record<string, Snap>;
  /** Companies whose price was reset by a split or bonus in these days: a plain price change would mislead. */
  repriced: string[];
}

export function whatChanged({ mine, now, base: look, alerts, calendar, companies, funds }: Input): Changes {
  const today = dayIST(now), span = spanOf(look, now), seen = new Set(look?.ids ?? []);
  const items: Item[] = [], snaps: Record<string, Snap> = {}, repriced: string[] = [];
  const at = now.toISOString();

  for (const held of mine.companies) {
    const s = held.symbol, d = companies[s], snap = look?.snaps[s];
    const c: Company = { ...held, label: shortName(d?.name || held.name || s) };
    const start = startFor(s, look, span, today);
    const mineOnly = (alerts ?? []).filter(a => a.symbol === s);
    const events = (calendar ?? []).filter(e => e.symbol === s);
    const quarters = [...(d?.quarters ?? [])].sort((a, b) => a.quarter_end.localeCompare(b.quarter_end));

    const dates = dateItems(c, start, today, events, d?.dividends);
    const reset = dates.some(i => i.date <= today && /:(split|bonus):/.test(i.id));
    if (reset) repriced.push(s);
    const filings = filingItems(c, start, today, mineOnly, d?.filings ?? [], dates.some(i => !i.id.includes(':results:')));
    // The filing itself is listed, so the check that counts such filings needn't be as well.
    const flagged = filings.some(i => i.group === 'checks');
    items.push(
      ...resultItems(c, start, today, mineOnly.filter(a => a.kind === 'results_filed'), d?.fin, d?.filings ?? []),
      ...checkItems(c, snap, d?.checks, today, reset).filter(i => !(flagged && i.id.startsWith(`check:${s}:filings:`))),
      ...dates, ...ownerItems(c, start, today, mineOnly, snap, quarters, seen), ...filings,
    );
    if (d?.checks) {
      // Not known, or not to be trusted today: keep what was known, so a gap in the data isn't taken for a change.
      const checks = Object.fromEntries(d.checks.map(k => [k.id, k.status === 'na' || (reset && PRICED.includes(k.id)) ? snap?.checks[k.id] ?? k.status : k.status]));
      snaps[s] = { at, quarter: quarters[quarters.length - 1]?.quarter_end ?? snap?.quarter ?? null, checks };
    }
  }

  for (const f of mine.funds) {
    const rule = funds[f.code]?.rule, key = fundKey(f.code), snap = look?.snaps[key];
    if (!rule) continue;
    const was = snap?.checks.rule, is: Status = rule.passes ? 'pass' : 'fail';
    if (snap && (was === 'pass' || was === 'fail') && was !== is) {
      const from = shortDay(dayIST(snap.at), today);
      items.push({
        id: `check:${key}:rule:${is}:${dayIST(snap.at)}`, group: 'checks', key, name: f.name, who: f.who, date: today, ahead: false, when: `Between ${from} and today`,
        what: rule.passes ? `${f.name} didn’t pass the check for its kind of fund on ${from} and passes now. ${rule.why}` : `${f.name} passed the check for its kind of fund on ${from} and doesn’t now. ${rule.why.replace(/^Doesn't pass yet\. /, '')}`,
        means: 'The check asks how often a fund beat similar funds over three years, so it changes slowly. One change can still be close to the line.',
        todo: rule.passes ? NOTHING : 'Nothing to do today. Look again in a few months before drawing a conclusion.', nothing: true,
        href: `/funds/${f.code}`, learn: LESSON.funds,
      });
    }
    snaps[key] = { at, quarter: null, checks: { rule: is } };
  }

  // Dates still ahead stay listed until they pass; everything else is listed once.
  const fresh = items.filter(i => i.ahead || !seen.has(i.id));
  const order = GROUPS.map(g => g.id), first = (i: Item) => WHO_ORDER.indexOf(i.who[0]);
  fresh.sort((a, b) => order.indexOf(a.group) - order.indexOf(b.group)
    || (a.group === 'dates' ? Number(b.ahead) - Number(a.ahead) || (a.ahead ? a.date.localeCompare(b.date) : b.date.localeCompare(a.date)) || first(a) - first(b)
      : first(a) - first(b) || b.date.localeCompare(a.date)) || a.name.localeCompare(b.name));
  return { span, items: fresh, happened: fresh.filter(i => !i.ahead).length, snaps, repriced };
}

// ── ordinary price moves, in one line ───────────────────────────────────────

export interface Close { day: string; value: number }
export interface Move { key: string; name: string; pct: number; from: string; to: string }

/** The change from the last close on or before `since` to the newest one up to `until`. Null when the prices don't reach that far back. */
export function moveSince(points: Close[], since: string, until = '9999'): { pct: number; from: string; to: string } | null {
  const sorted = points.filter(p => p.value > 0 && p.day <= until).sort((a, b) => a.day.localeCompare(b.day));
  const last = sorted[sorted.length - 1], start = sorted.filter(p => p.day <= since).pop();
  if (!last || !start || last.day <= start.day) return null;
  return { pct: 100 * (last.value / start.value - 1), from: start.day, to: last.day };
}

/** Each company's move between the same two closes as NIFTY 50's, so they can be compared. Others are left out. */
export function samePeriod(companies: { key: string; name: string; closes: Close[] }[], index: Close[], since: string): { moves: Move[]; nifty: { pct: number } | null; left: string[] } {
  const newest = (xs: Close[]) => xs.reduce((a, p) => (p.day > a ? p.day : a), '');
  const lasts = companies.map(c => newest(c.closes)).filter(Boolean);
  const end = [newest(index), lasts.reduce((a, b) => (b > a ? b : a), '')].filter(Boolean).sort()[0] ?? '';
  const nifty = moveSince(index, since, end);
  const moves = companies.flatMap(c => { const m = moveSince(c.closes, since, end); return m && m.to === end && (!nifty || m.from === nifty.from) ? [{ key: c.key, name: c.name, ...m }] : []; });
  return { moves, nifty, left: companies.filter(c => !moves.some(m => m.key === c.key)).map(c => c.name) };
}
/** Daily closes from the API, by their day in India. */
export const closesByDay = (points: { t: number; close: number }[]): Close[] => points.map(p => ({ day: dayIST(new Date(p.t * 1000)), value: p.close }));

const signed = (v: number): string => (Math.abs(v) < 0.05 ? 'unchanged' : `${v > 0 ? 'up' : 'down'} ${one(v)}%`);

/** "From 11 Dec to 21 Dec: your 3 companies ranged from down 4.1% (ITC) to up 2.0% (Infosys). NIFTY 50 was down 1.2%." No cause is ever given. */
export function priceLine(moves: Move[], nifty: { pct: number } | null, today: string): string | null {
  if (!moves.length) return null;
  const sorted = [...moves].sort((a, b) => a.pct - b.pct), low = sorted[0], high = sorted[sorted.length - 1];
  const from = shortDay(min(...moves.map(m => m.from)), today), to = shortDay(moves.reduce((a, m) => (m.to > a ? m.to : a), ''), today);
  const mine = moves.length === 1 ? `${low.name} was ${signed(low.pct)}` : `your ${moves.length} companies ranged from ${signed(low.pct)} (${low.name}) to ${signed(high.pct)} (${high.name})`;
  return `From ${from} to ${to}: ${mine}.${nifty ? ` NIFTY 50, the 50 largest companies together, was ${signed(nifty.pct)}.` : ''}`;
}

/** What to make of the line above. A large move is not called ordinary, and is given no reason. */
export const priceNote = (moves: Move[]): string => (moves.some(m => Math.abs(m.pct) >= 15)
  ? 'A large move on its own doesn’t say whether the business changed. Its results and filings are where to look.'
  : 'Moves like these are what shares do from week to week.');

/** "since you last looked on 14 Dec", "in the last 30 days". */
export function spanWords(span: Span, base: Look | null, today: string): string {
  if (span.first || !base) return `in the last ${FIRST_DAYS} days`;
  return span.capped ? `in the last ${MAX_DAYS} days` : `since you last looked on ${shortDay(dayIST(base.at), today)}`;
}
