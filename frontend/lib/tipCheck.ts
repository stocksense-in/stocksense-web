// "Check a tip" (/tip-check?s=INFY): what a message says about itself, what our data says about the share, and what
// a target price asks for. Pure functions with only type imports, tested in lib/tipCheck.test.ts.
// Nothing here says to buy or not, and nothing says a named company is part of a scam: it says what the figures
// show and what they can't. The rules quoted (registration, inside information, 1930 and SEBI's addresses) and
// where each was read are in docs/course-sources.md under "Check a tip".
import type { CalendarEvent, CompanyEvents, Financials, SharesAlike, SmeShare, StockOut, Trading } from './api';
import type { Check } from './checklist';
import type { Gain, Reading } from './tipMessage';

// ── the tip ─────────────────────────────────────────────────────────────────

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

// ── what the message says about itself ──────────────────────────────────────

export type PlaceId = 'registered' | 'check' | 'apps' | 'cyber' | 'chakshu' | 'scores' | 'mi';
/** The government's own addresses, each opened on PLACES_CHECKED and recorded in docs/course-sources.md. */
export const PLACES_CHECKED = '2026-12-25';
export const PLACES: Record<PlaceId, { label: string; what: string; href: string }> = {
  registered: { label: 'SEBI’s list of registered firms', what: 'Look the adviser or research analyst up by name or registration number, and call the number shown there, not the one in the message.', href: 'https://www.sebi.gov.in/sebiweb/other/OtherAction.do?doRecognised=yes' },
  check: { label: 'SEBI Check', what: 'See whether a UPI ID or bank account belongs to a registered firm.', href: 'https://siportal.sebi.gov.in/intermediary/sebi-check' },
  apps: { label: 'Real trading apps of registered brokers', what: 'SEBI’s investor site lists them.', href: 'https://investor.sebi.gov.in/Investor-support.html' },
  cyber: { label: 'Report online fraud', what: 'Call 1930, or use the government’s cybercrime site. The sooner the better if money has gone.', href: 'https://cybercrime.gov.in/' },
  chakshu: { label: 'Report the message or the number', what: 'The telecom department’s Chakshu page takes WhatsApp messages, SMS and calls that look like fraud, within 30 days of getting them. It doesn’t get money back: for that, call 1930.', href: 'https://sancharsaathi.gov.in/sfc/' },
  scores: { label: 'SCORES', what: 'Complain about a registered firm or a listed company that hasn’t put something right.', href: 'https://scores.sebi.gov.in/' },
  mi: { label: 'Tell SEBI about a suspicious tip', what: 'SEBI’s market intelligence site takes information about broken market rules. It promises no reply.', href: 'https://mi.sebi.gov.in/' },
};

export interface Sign { id: Ask | Claim | Source; title: string; text: string; places?: PlaceId[] }

const ASK_SIGNS: Record<Ask, Sign> = {
  money: { id: 'money', title: 'Don’t send the money', places: ['check', 'cyber', 'chakshu'],
    text: 'You buy shares through your own broker, with money from your own bank account. Money sent to a person’s or a group’s account doesn’t buy you anything you can hold them to. If you have already sent some, call 1930 now.' },
  login: { id: 'login', title: 'Keep your password and OTP to yourself', places: ['cyber', 'chakshu'],
    text: 'Nobody needs them to give advice, and a real broker won’t ask. Whoever has them can trade in your name. If you have shared them, change the password, tell your broker and call 1930.' },
  app: { id: 'app', title: 'Don’t install it from the message', places: ['apps', 'cyber', 'chakshu'],
    text: 'SEBI has warned about fake trading apps that show profits nobody made, until you ask for your money back. Use only your own broker’s app, from its own website or your phone’s app store.' },
  fee: { id: 'fee', title: 'Check who you’d be paying first', places: ['registered', 'check', 'scores'],
    text: 'Anyone who is paid for advice on shares must be registered with SEBI. Look them up yourself, because certificates and logos are easy to copy. Being registered means there are rules and somewhere to complain. It doesn’t make the advice right.' },
  join: { id: 'join', title: 'You don’t have to join', places: ['chakshu', 'mi'],
    text: 'SEBI has warned about groups where some members post false profits and praise the “expert” so that others follow. It advises against joining groups that unknown people invite you to.' },
};
const CLAIM_SIGNS: Partial<Record<Claim, Sign>> = {
  sure: { id: 'sure', title: 'Nobody can promise a return on shares', places: ['registered', 'mi'],
    text: 'Registered advisers and brokers aren’t allowed to. So the promise tells you about the person making it, whatever the share is.' },
  inside: { id: 'inside', title: 'If it’s true, trading on it is against the rules', places: ['mi'],
    text: 'SEBI’s rules bar anyone who holds secret news about a company from trading on it, however they came by it. That can include you. If it isn’t true, you would be buying a story.' },
  operator: { id: 'operator', title: '“Operators are buying” is a reason for care', places: ['mi'],
    text: 'It means a few people are said to be pushing the price up. Doing that on purpose is against the law, and they need other buyers to sell to at the end. We can’t see from prices whether it is so.' },
  gain: { id: 'gain', title: 'A big number costs the sender nothing',
    text: 'Nobody knows how much a price will rise, or by when. If it doesn’t happen, you lose money, and the sender doesn’t.' },
  sebi: { id: 'sebi', title: 'Look the registration up yourself', places: ['registered', 'scores'],
    text: 'Anyone can type a number, and SEBI says fraudsters pose as registered firms. On SEBI’s list, choose Research Analyst or Investment Adviser and search by the registration number. See whether the name, phone and email there belong to whoever is writing to you. We can’t tell you whether a number is real, and a real one doesn’t make the tip right.' },
  option: { id: 'option', title: 'This is a bet with an end date, not a share',
    text: 'An option can lose all its value by a fixed day, even if the company does well. SEBI counted that about 88 in 100 people who traded options and futures lost money in the year to March 2026. The figures on this page are about shares and don’t cover it.' },
  hurry: { id: 'hurry', title: 'The hurry is there to stop you checking',
    text: 'If the business is good, it will still be good next week. If the chance is gone in a day, it was a bet on the price and not on the company.' },
};
const SOURCE_SIGNS: Record<Source, Sign> = {
  group: { id: 'group', title: 'Praise in a group can be planted',
    text: 'In October 2026 SEBI warned about groups where some members post false profits and praise the “expert” so that the others follow. You can’t tell that from inside the group.' },
  stranger: { id: 'stranger', title: 'Ask why a stranger would tell you', places: ['registered'],
    text: 'Someone who knew a price was about to rise would gain by buying quietly. SEBI’s advice is not to act on tips from groups run by people you don’t know, and fraudsters do use known firms’ names.' },
  video: { id: 'video', title: 'You can’t see what the person gains',
    text: 'Whoever made it may own the share already, or be paid to talk about it. Thousands of people watch the same video, and those who bought before it was posted gain from those who buy after.' },
  paid: { id: 'paid', title: 'Look up the registration', places: ['registered', 'scores'],
    text: 'Anyone who is paid for advice on shares must be registered with SEBI. Check the name yourself. Registration doesn’t make the advice right.' },
  friend: { id: 'friend', title: 'A friend means well, and may not know either',
    text: 'Most tips from friends began with someone else. Ask where it came from, why they bought, and what would make them sell. If they can’t say, you are both going on trust.' },
  news: { id: 'news', title: 'Everyone else has read it too',
    text: 'News that is public can already be in the price. What matters is whether it changes what the company will earn, and by how much.' },
};

/** What the tip shows by itself, most serious first: what it asks for, what it promises, where it came from. */
export function signs(tip: Pick<Tip, 'source' | 'claims' | 'asks'>): Sign[] {
  const asks = (['money', 'login', 'app', 'fee', 'join'] as const).filter(a => tip.asks.includes(a)).map(a => ASK_SIGNS[a]);
  const claims = (['sure', 'inside', 'operator', 'gain', 'hurry', 'sebi', 'option'] as const).filter(c => tip.claims.includes(c)).map(c => CLAIM_SIGNS[c]!);
  // Paying for advice and being asked for a fee are the same answer, and so are a group and being asked to join one.
  const source = tip.source && !(tip.source === 'paid' && tip.asks.includes('fee')) && !(tip.source === 'group' && tip.asks.includes('join')) ? [SOURCE_SIGNS[tip.source]] : [];
  return [...asks, ...claims, ...source];
}

/** Money, a login, an app or a promise: enough to stop, whatever the share turns out to be. */
export const stops = (tip: Pick<Tip, 'claims' | 'asks'>): boolean => tip.asks.some(a => a !== 'fee' && a !== 'join') || tip.claims.includes('sure');

/** SEBI's places for these signs, once each, in the order they come up. */
export const placesFor = (list: Sign[]): PlaceId[] => [...new Set(list.flatMap(s => s.places ?? []))];

/** Claims that aren't warnings: what a pasted message says besides, and what this page does with it. */
export const ALSO: Partial<Record<Claim, { title: string; text: string }>> = {
  target: { title: 'A target price', text: 'It is one person’s guess. Once the share is chosen, you can see below what it asks for.' },
  news: { title: 'News about the company', text: 'A listed company has to tell the exchange about important orders, deals and bonuses. Once the share is chosen, we look for them in its filings.' },
  results: { title: 'Its results', text: 'Companies publish these every quarter. Once the share is chosen, you can see the latest ones we have.' },
};

/** The form's answers as the message gives them. `price` is the target that goes with the chosen share. */
export function fromMessage(r: Reading, price: number | null): Tip {
  return {
    ...NO_TIP, claims: CLAIMS.map(c => c.id).filter(c => r.found[c]), asks: ASKS.map(a => a.id).filter(a => r.found[a]),
    target: price, period: r.period ?? NO_TIP.period, gain: r.gain, longer: r.longer,
  };
}

/** How the rules did on made-up messages they had never seen, before being worked on with them (lib/fixtures/tipSamples.ts and tipSamplesHindi.ts). */
export const FIRST_COUNT = { messages: 225, signs: 250, found: 112 };

// ── wording ─────────────────────────────────────────────────────────────────

const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
export function day(iso: string): string {
  const [y, m, d] = iso.slice(0, 10).split('-').map(Number);
  return `${d} ${MONTHS[m - 1]} ${y}`;
}
const num = (v: number, digits = 0) => v.toLocaleString('en-IN', { maximumFractionDigits: digits });
/** Rupees in words people use: "₹1,305 crore", "₹7.4 lakh", "₹10,657". */
export function rupees(v: number): string {
  const a = Math.abs(v);
  if (a >= 1e7 - 5e4) return `₹${num(v / 1e7, a >= 1e8 ? 0 : 1)} crore`;
  if (a >= 1e5 - 50) return `₹${num(v / 1e5, a >= 1e6 ? 0 : 1)} lakh`;
  return `₹${num(v)}`;
}
const pct = (v: number) => `${num(Math.abs(v), Math.abs(v) < 10 ? 1 : 0)}%`;
const upDown = (v: number) => (Math.abs(v) < 0.05 ? 'didn’t move' : `${v > 0 ? 'rose' : 'fell'} ${pct(v)}`);
/** A share of cases as people count: "23 in 100", "3 in 1,000". */
export function inHundred(p: number): string {
  if (p >= 0.95) return `${Math.round(p)} in 100`;
  if (p >= 0.05) return `${Math.max(1, Math.round(p * 10))} in 1,000`;
  return p > 0 ? 'fewer than 1 in 1,000' : 'none';
}

// ── what our data says about the share ──────────────────────────────────────

/** look: worth a closer look; plain: a fact without a warning in it; unknown: we have nothing on it. */
export type Tone = 'look' | 'plain' | 'unknown';
export type FactId = 'size' | 'selling' | 'busy' | 'moved' | 'fall' | 'profit' | 'price' | 'owners' | 'trades' | 'asked' | 'flags' | 'claim' | 'results' | 'dates' | 'lot' | 'case' | 'unread' | 'gap' | 'cost';
export type Topic = 'trading' | 'price' | 'business' | 'filings';
export const TOPICS: { id: Topic; title: string }[] = [
  { id: 'trading', title: 'Can you get in and out?' }, { id: 'price', title: 'What has the price already done?' },
  { id: 'business', title: 'Is there a business behind it?' }, { id: 'filings', title: 'What has the company told the exchange?' },
];
export interface Fact { id: FactId; topic: Topic; title: string; text: string; tone: Tone; /** For the list at the end. */ short: string; links?: { label: string; href: string; date: string }[] }

export interface Known {
  stock: Pick<StockOut, 'symbol' | 'market_cap' | 'price' | 'one_off_gain'>;
  checks: Check[];
  /** Null when we have none, undefined when it didn't load. */
  trading: Trading | null | undefined;
  fin: Financials | null | undefined;
  events: CompanyEvents | null | undefined;
  dates: CalendarEvent[] | null | undefined;
  claims: Claim[];
  today: string;
}

/** A small holding, to say what selling it would take. */
export const HOLDING = 25_000;
const PART_OF_A_DAY = 0.1;      // selling more than a tenth of a day's trading tends to move the price: our rule of thumb
const QUIET = 1e7;              // under ₹1 crore a day: little traded
const BUSY = 3;                 // times a typical day
const BUSY_FROM = 1e6;          // ₹ a day: below this a few people make the difference
const RAN = { '1m': 20, '3m': 40, '1y': 100 } as const; // % rises that count as a run
const AHEAD = 15;               // points ahead of the market before it is the share's own run
const MOVE_WORDS = { '1m': 'the last month', '3m': 'three months', '1y': 'a year' } as const;
type MoveId = keyof typeof MOVE_WORDS;
const MOVE_IDS: MoveId[] = ['1m', '3m', '1y'];

const cannot = (id: FactId, topic: Topic, title: string, what: string, failed: boolean): Fact => ({
  id, topic, title, tone: 'unknown', text: failed ? `${what} didn’t load. Try again before you rely on this page.` : `We have no ${what[0].toLowerCase()}${what.slice(1)} for it.`,
  short: failed ? `${what} didn’t load` : `We have no ${what[0].toLowerCase()}${what.slice(1)} for it`,
});

const TOO_NEW = 20; // sessions

/** What makes a share harder to sell than its typical day says: days without a trade, days at one price, its series. */
function snags(t: Trading): { gaps: string; stuck: string; group: string } {
  const idle = t.sessions - t.days_traded;
  const group = t.series === 'ST' || t.series === 'SZ' ? ` NSE has it in series ${t.series}, where every trade is settled by itself, so you can’t sell it on the day you buy it.` : t.series === 'BZ' ? ' NSE keeps it in series BZ, for companies that haven’t followed some listing rules.' : t.series === 'BE' ? ' NSE has it in series BE, where every trade is settled by itself. A share can be there for several reasons.' : '';
  return { group, gaps: idle > 0 ? ` On ${idle} of the last ${t.sessions} trading days nobody traded it.` : '',
    stuck: t.one_price_days >= 3 ? ` On ${t.one_price_days} ${idle > 0 ? 'others' : `of the last ${t.sessions} trading days`} every trade was at one price, which can mean that only buyers or only sellers were there.` : '' };
}

function selling(t: Trading): Fact {
  const base = { id: 'selling' as const, topic: 'trading' as const, title: 'How easily could you sell it?' };
  const { gaps, stuck, group } = snags(t);
  if (t.typical <= 0) {
    return { ...base, tone: 'look', short: 'On most days nobody trades it', text: `On most days nobody trades it: it changed hands on ${t.days_traded} of the last ${t.sessions} trading days. You may not find a buyer when you want one.${group}` };
  }
  const typical = `On a typical day ${rupees(t.typical)} of it is traded.`;
  const days = Math.ceil(HOLDING / (t.typical * PART_OF_A_DAY));
  if (days > 1) {
    return { ...base, tone: 'look', short: `Only ${rupees(t.typical)} of it is traded on a typical day`,
      text: `${typical} Keeping to a tenth of that, selling ${rupees(HOLDING)} of it would take ${days > 250 ? 'more than a year' : `about ${num(days)} trading days`}, and the price can drop as you sell.${gaps}${stuck}${group}` };
  }
  if (t.typical < QUIET) {
    return { ...base, tone: 'look', short: `Only ${rupees(t.typical)} of it is traded on a typical day`,
      text: `${typical} A small holding can be sold in a day, but it takes only a few large orders to move the price.${gaps}${stuck}${group}` };
  }
  const odd = t.series === 'BZ' ? 'NSE has it in a series for companies that haven’t followed some listing rules'
    : t.series === 'BE' ? 'NSE has it in a separate series, where every trade is settled by itself' : stuck ? 'On some days every trade in it was at one price' : null;
  return { ...base, tone: odd ? 'look' : 'plain', short: odd ?? `${rupees(t.typical)} of it is traded on a typical day`, text: `${typical} Selling ${rupees(HOLDING)} of it wouldn’t be noticed.${gaps}${stuck}${group}` };
}

function busy(t: Trading): Fact | null {
  if (t.sessions < TOO_NEW || t.typical <= 0 || t.recent < BUSY * t.typical || t.recent < BUSY_FROM) return null;
  const times = t.recent / t.typical;
  return { id: 'busy', topic: 'trading', title: 'Is it busier than usual?', tone: 'look', short: `It is being traded about ${num(times)} times as much as usual`,
    text: `Yes. In the last five sessions about ${rupees(t.recent)} a day was traded, ${num(times)} times a typical day. Real news does that, and so does a tip sent to many people.` };
}

function moved(t: Trading): Fact {
  const base = { id: 'moved' as const, topic: 'price' as const, title: 'How far has it moved already?' };
  const got = MOVE_IDS.flatMap(k => { const m = t.moves[k]; return m ? [{ k, ...m }] : []; });
  if (!got.length) {
    const since = t.first_day ? `It first traded on NSE on ${day(t.first_day)}, so` : 'It hasn’t traded steadily, so';
    return { ...base, tone: 'look', short: t.first_day ? `It has been on NSE only since ${day(t.first_day)}` : 'It has no steady price history', text: `${since} there is too little price history to learn from. ${t.first_day ? 'New shares often swing widely while buyers and sellers work out a price.' : ''}`.trim() };
  }
  const list = got.map(m => `${m.k === '1m' ? 'In ' : 'in '}${MOVE_WORDS[m.k]} it ${upDown(m.pct)}${m.market_pct === null ? '' : ` (the market ${upDown(m.market_pct)})`}`);
  const said = `${list[0][0].toUpperCase()}${list[0].slice(1)}${list.length > 1 ? `, ${list.slice(1).join(', ')}` : ''}.`;
  const ran = got.filter(m => m.pct >= RAN[m.k] && m.pct - (m.market_pct ?? 0) >= AHEAD);
  if (ran.length) {
    const m = ran[ran.length - 1];
    return { ...base, tone: 'look', short: `It has already risen ${pct(m.pct)} in ${MOVE_WORDS[m.k]}`,
      text: `${said} People who bought before the tip reached you already have that gain, and can sell to whoever buys now. A rise doesn’t say that it will go on, or that it will end.` };
  }
  const year = got.find(m => m.k === '1y');
  if (year && year.pct <= -30) {
    return { ...base, tone: 'look', short: `It has fallen ${pct(year.pct)} in a year`, text: `${said} A price that has fallen a lot isn’t cheap by itself. Find out why it fell before you think about it coming back.` };
  }
  const last = got[got.length - 1];
  return { ...base, tone: 'plain', short: `It ${upDown(last.pct)} in ${MOVE_WORDS[last.k]}`, text: said };
}

function fall(t: Trading): Fact | null {
  const f = t.fall;
  if (!f || t.sessions < TOO_NEW) return null;
  const left = HOLDING * (1 + f.pct / 100);
  const again = f.back_date ? `It was back at that price on ${day(f.back_date)}.` : 'It hasn’t been back at that price since.';
  return { id: 'fall', topic: 'price', title: 'What was its worst fall?', tone: f.pct <= -60 ? 'look' : 'plain', short: `It once fell ${pct(f.pct)} from a high`,
    text: `${pct(f.pct)} in the last five years, from ${day(f.high_date)} to ${day(f.low_date)}. ${rupees(HOLDING)} would have become ${rupees(left)}. ${again}` };
}

const TONE: Record<Check['status'], Tone> = { pass: 'plain', watch: 'look', fail: 'look', na: 'plain' };
const SAID: Partial<Record<Check['id'], { id: FactId; topic: Topic; title: string; look: string; fine: string; none: string }>> = {
  size: { id: 'size', topic: 'trading', title: 'How big is the company?', look: 'It is a small company', fine: 'It is a large or mid-sized company', none: 'We have no market value for it' },
  profit: { id: 'profit', topic: 'business', title: 'Do its profits back the story?', look: 'Its profits are weak or uneven', fine: 'It has been making a profit', none: 'We have no yearly results for it' },
  price: { id: 'price', topic: 'business', title: 'What do you pay for those profits?', look: 'Its price is unusual for its profits', fine: 'It is priced much like its sector, or lower', none: 'We can’t compare its price with its profits' },
  promoters: { id: 'owners', topic: 'business', title: 'Do its owners hold on to it?', look: 'Its owners’ holding is small, shrinking or pledged', fine: 'Its owners hold a large part of it', none: 'We have no shareholding for it' },
  filings: { id: 'flags', topic: 'filings', title: 'Any red flags in its filings?', look: 'It filed something serious in the past year', fine: 'No red flags in its filings of the past year', none: 'We have no exchange filings for it' },
};

/** The site's own checks, so this page never disagrees with the company's Before you buy tab. */
function checked(c: Check): Fact | null {
  const s = SAID[c.id];
  if (!s) return null;
  const nothing = c.status === 'na' && c.figure === '—';
  return { id: s.id, topic: s.topic, title: s.title, text: c.reason, tone: nothing ? 'unknown' : TONE[c.status], short: nothing ? s.none : c.status === 'na' ? c.reason.split(/[.:]/)[0] : TONE[c.status] === 'look' ? s.look : s.fine };
}

function trades(e: CompanyEvents): Fact | null {
  const i = e.insiders, deals = e.deals ?? [];
  if (!i && !deals.length) return null;
  const bought = i?.bought_cr ?? 0, sold = i?.sold_cr ?? 0;
  const own = i ? `In the year to ${e.insiders_until ? day(e.insiders_until) : 'now'}, its promoters and directors bought ${i.buys ? rupees(bought * 1e7) : 'nothing'} and sold ${i.sells ? rupees(sold * 1e7) : 'nothing'} of it on the market.` : '';
  const b = deals.filter(d => d.side === 'buy').length, s = deals.length - b;
  const big = deals.length ? ` ${deals.length === 1 ? 'One very large trade was' : `${deals.length} very large trades were`} reported${e.deals_since ? ` since ${day(e.deals_since)}` : ''}: ${b} on the buying side, ${s} on the selling side. A large buyer also needs someone who sells.` : '';
  const net = sold - bought >= 1 && sold > 2 * bought;
  return { id: 'trades', topic: 'business', title: 'Have insiders or big traders been active?', tone: net ? 'look' : 'plain', short: net ? 'Its insiders sold more than they bought' : 'Its insiders and large trades show nothing unusual',
    text: `${own}${big}${net ? ' People sell for many reasons, but they aren’t adding to it.' : ''}`.trim() };
}

function asked(e: CompanyEvents): Fact | null {
  const n = e.counts.exchange ?? 0;
  if (!n) return null;
  return { id: 'asked', topic: 'filings', title: 'Has the exchange asked it to explain anything?', tone: 'look', short: `The exchange has asked it to explain a price move, a news report or its results: ${n === 1 ? 'once' : `${n} times`} in a year`,
    text: `In the past year ${n === 1 ? 'one filing answers' : `${n} filings answer`} a question from the exchange. It asks about sudden moves in price or trading, reports in the news, and gaps in results. Read what it asked and what the company replied.`, links: linksOf(e, ['exchange']) };
}

const linksOf = (e: CompanyEvents, groups: string[]) => e.announcements.filter(a => groups.includes(a.group) && a.link)
  .sort((a, b) => b.at.localeCompare(a.at)).slice(0, 3).map(a => ({ label: a.title, href: a.link as string, date: day(a.at) }));
const NEWS_GROUPS = ['orders', 'deals', 'capital'];

/** A tip about news, held against what the company has filed. */
function claimed(k: Known): Fact | null {
  if (!k.claims.includes('news') && !k.claims.includes('inside')) return null;
  const base = { id: 'claim' as const, topic: 'filings' as const, title: 'Is the news in its filings?' };
  if (!k.events) return cannot('claim', 'filings', base.title, 'Exchange filings', k.events === undefined);
  const n = NEWS_GROUPS.reduce((s, g) => s + (k.events!.counts[g] ?? 0), 0);
  const must = 'A listed company has to tell the exchange about important orders, deals and bonuses.';
  if (!n) return { ...base, tone: 'look', short: 'We found no filing of an order, a deal or a bonus', text: `We found no filing about an order, a deal or a bonus in the past year. ${must} Until it does, the news is only a claim. We read filings once a day, so today’s can be missing here.` };
  return { ...base, tone: 'plain', short: 'It has filed orders, deals or payouts: check yours is one of them', links: linksOf(k.events, NEWS_GROUPS),
    text: `It made ${n === 1 ? 'one filing' : `${n} filings`} about orders, deals, dividends or bonuses in the past year. See whether what you were told is one of them, and on what date. ${must} If yours isn’t there, it is only a claim.${linksOf(k.events, NEWS_GROUPS).length ? '' : ' We don’t have their text here, but NSE’s website lists every filing.'}` };
}

const daysSince = (iso: string, today: string) => (Date.parse(today) - Date.parse(iso)) / 86_400_000;
/** Results come within 45 days of a quarter's end, or 60 after March, so by now a newer quarter was due. */
const LATE_DAYS = 160;

/** The site's profit check, unless its last year is one that newer results should have replaced. */
function profit(k: Known): Fact | null {
  const c = k.checks.find(x => x.id === 'profit'), f = c ? checked(c) : null;
  const last = Math.max(...(k.fin?.years ?? []).filter(y => y.net_profit !== null).map(y => y.fiscal_year));
  if (!f || !Number.isFinite(last) || k.today < `${last + 1}-07-01`) return f;
  return { ...f, tone: 'look', text: `${f.text} That is old: we have no yearly results after the year to March ${last}.`, short: `We have no yearly results from it after March ${last}` };
}

/** The newest quarter beside the same one a year earlier. */
export function latestQuarter(fin: Financials): { end: string; profit: number; before: number | null; sales: number | null; salesBefore: number | null } | null {
  const qs = fin.quarters.filter(q => q.net_profit !== null).sort((a, b) => a.period_end.localeCompare(b.period_end));
  const q = qs[qs.length - 1];
  if (!q) return null;
  const was = qs.find(x => x.period_end.slice(0, 7) === `${Number(q.period_end.slice(0, 4)) - 1}${q.period_end.slice(4, 7)}`);
  return { end: q.period_end, profit: q.net_profit as number, before: was?.net_profit ?? null, sales: q.revenue, salesBefore: was?.revenue ?? null };
}
const crore = (v: number) => (v < 0 ? `a loss of ${rupees(-v * 1e7)}` : `a profit of ${rupees(v * 1e7)}`);

function results(k: Known): Fact | null {
  const title = 'What did its latest results say?';
  if (!k.fin) return k.fin === undefined || k.claims.includes('results') ? cannot('results', 'business', title, 'Results', k.fin === undefined) : null;
  const q = latestQuarter(k.fin);
  if (!q) return cannot('results', 'business', title, 'Quarterly results', false);
  const quarter = `${MONTHS[Number(q.end.slice(5, 7)) - 1]} ${q.end.slice(0, 4)}`;
  const late = daysSince(q.end, k.today) > LATE_DAYS;
  const old = late ? ` That is old. Companies report every quarter, within 45 to 60 days of its end, so find out whether it stopped reporting or we missed it.` : '';
  const down = q.before !== null && q.profit < q.before;
  const sales = q.sales !== null && q.salesBefore ? ` Its sales ${upDown((q.sales / q.salesBefore - 1) * 100)}.` : '';
  const gain = k.stock.one_off_gain;
  const next = k.claims.includes('results') ? ` If the tip is about results that aren’t out yet, nobody outside the company should know them.` : '';
  return { id: 'results', topic: 'business', title, tone: late || q.profit < 0 || down || gain ? 'look' : 'plain',
    short: late ? `We have no quarterly results from it after ${quarter}` : q.profit < 0 ? 'It lost money in its latest quarter' : down ? 'Its latest quarter’s profit was lower than a year before' : gain ? 'A one-off gain may be behind its profit of the past year' : q.before === null ? `It made ${crore(q.profit)} in its latest quarter` : 'Its latest quarter’s profit was no lower than a year before',
    text: `In the quarter to ${quarter} it made ${crore(q.profit)}${q.before === null ? '' : `, against ${crore(q.before)} a year earlier`}.${sales}${gain ? ` ${gain.text}` : ''}${old}${next}` };
}

function coming(k: Known): Fact | null {
  if (!k.dates?.length) return null;
  const next = [...k.dates].sort((a, b) => a.date.localeCompare(b.date)).slice(0, 3);
  const has = next.some(e => e.kind === 'results');
  return { id: 'dates', topic: 'filings', title: 'What is coming up?', tone: 'plain', short: has ? `Its next results are due on ${day(next.find(e => e.kind === 'results')!.date)}` : `Its next date is ${day(next[0].date)}`,
    text: `${next.map(e => `${day(e.date)}: ${e.detail.replace(/\.$/, '')}${e.confirmed ? '' : ' (expected)'}`).join('. ')}.${has ? ' Waiting for the results costs nothing, and they answer more than a tip can.' : ''}` };
}

/** Everything we can say about the share, by topic. */
export function facts(k: Known): Fact[] {
  const t = k.trading;
  const by = (id: Check['id']) => { const c = k.checks.find(x => x.id === id); return c ? checked(c) : null; };
  return [
    by('size'),
    t ? selling(t) : cannot('selling', 'trading', 'How easily could you sell it?', 'Trading figures', t === undefined), t ? busy(t) : null,
    t ? moved(t) : cannot('moved', 'price', 'How far has it moved already?', 'Price history', t === undefined), t ? fall(t) : null,
    k.fin === undefined ? null : profit(k), results(k), by('price'), by('promoters'), k.events ? trades(k.events) : null,
    claimed(k), k.events === undefined ? cannot('flags', 'filings', 'Any red flags in its filings?', 'Exchange filings', true) : by('filings'), k.events ? asked(k.events) : null, coming(k),
  ].filter((f): f is Fact => f !== null);
}

// ── a share on NSE's board for small companies ──────────────────────────────

/** Where the rules said here were read: docs/course-sources.md, "SME shares". */
export const SME_WORDS = {
  what: 'It trades on NSE’s SME board, for small and medium companies, and not on the main board. Shares there are bought and sold in fixed lots, there can be few buyers when you want to sell, and the companies have to publish results twice a year instead of four times.',
  next: 'SEBI decided on 22 December 2026 to let people trade a single share there, and to stop requiring a firm that always quotes a price. Each starts on a day it still has to name.',
};
/** What SME shares are, for someone who only wants to know which board a name is on. */
export const onSme = (s: Pick<SmeShare, 'symbol' | 'name'>): string => `${s.name ?? s.symbol} is an SME share`;

function lotOf(s: SmeShare): Fact | null {
  if (!s.lot) return null;
  const one = s.price ? Math.round(s.lot * s.price / 100) * 100 || s.lot * s.price : null, base = { id: 'lot' as const, topic: 'trading' as const, title: 'What is the least you can buy?' };
  if (!one || !s.trading) return { ...base, tone: 'plain', text: `One lot, which is ${num(s.lot)} shares.`, short: `The least you can buy is one lot of ${num(s.lot)} shares` };
  return { ...base, tone: one > HOLDING ? 'look' : 'plain', short: `The least you can buy is one lot, about ${rupees(one)}`,
    text: `One lot, which is ${num(s.lot)} shares. At its closing price of ${day(s.trading.last_day)}, ₹${num(s.price!, 2)}, that is about ${rupees(one)}, all in one small company.` };
}

function smeSelling(s: SmeShare): Fact {
  const t = s.trading, title = 'How easily could you sell it?', one = s.lot && s.price ? s.lot * s.price : null;
  if (!t) return cannot('selling', 'trading', title, 'Trading figures', false);
  if (t.typical <= 0 || !one) return selling(t);
  const { gaps, stuck, group } = snags(t), lots = t.typical / one, slow = one > t.typical * PART_OF_A_DAY, quiet = t.typical < QUIET;
  const count = lots < 0.95 ? 'less than one lot' : lots < 1.5 ? 'about one lot' : `about ${num(lots)} lots`;
  return { id: 'selling', topic: 'trading', title, tone: slow || quiet || stuck || group ? 'look' : 'plain', short: `On a typical day ${rupees(t.typical)} of it is traded, ${count}`,
    text: `On a typical day ${rupees(t.typical)} of it is traded, ${count}. ${slow ? 'Even one lot is more than a tenth of that, so the price can drop as you sell.' : quiet ? 'One lot can be sold in a day, but it takes only a few large orders to move the price.' : 'Selling one lot wouldn’t be noticed.'}${gaps}${stuck}${group}` };
}

const NEWS_RULE = 'A listed company has to tell the exchange about important orders, deals and bonuses.';
/** Everything our data can say about an SME share. It has no score, and none of the checks that need results or filings. */
export function smeFacts(s: SmeShare, claims: Claim[]): Fact[] {
  const t = s.trading, w = s.watch, ill = w?.lists.some(l => l.list === 'ibc');
  const case_ = { id: 'case' as const, topic: 'filings' as const, title: 'Is it in insolvency?' };
  const news = claims.includes('news') || claims.includes('inside') ? ` ${NEWS_RULE} If your news isn’t there, it is only a claim.` : '';
  return [
    lotOf(s), smeSelling(s), t ? busy(t) : null, t ? moved(t) : cannot('moved', 'price', 'How far has it moved already?', 'Price history', false), t ? fall(t) : null,
    !w ? { ...case_, tone: 'unknown' as const, short: 'Whether it is in insolvency', text: 'We can’t say. We have no recent copy of NSE’s watch lists for it, and we don’t read the filings of SME companies.' }
      : ill ? { ...case_, tone: 'look' as const, short: 'NSE has it on its list for companies with an insolvency case', text: `NSE has it on its watch list for companies with an insolvency case, by its file of ${day(w.as_of)}. Companies that trade again after one are on it too. In insolvency, lenders are paid before shareholders, who often get little or nothing.` }
      : { ...case_, tone: 'plain' as const, short: 'It isn’t on NSE’s list for companies with an insolvency case', text: `It isn’t on NSE’s watch list for companies with an insolvency case, by its file of ${day(w.as_of)}. That is all we can check, because we don’t read the filings of SME companies.` },
    { id: 'unread', topic: 'filings', tone: 'unknown', title: 'What do its results, owners and filings say?', short: 'What its results, owners and filings say. We don’t have them for SME shares',
      text: `We don’t have them for SME shares. On NSE’s own website, search for ${s.symbol} and read its last two results, who owns it and what it has announced.${news}` },
  ].filter((f): f is Fact => f !== null);
}

/** BSE's own pages, each opened on `checked`. We hold no data from BSE. */
export const BSE = { checked: '2026-12-26', list: 'https://www.bseindia.com/corporates/List_Scrips.html', filings: 'https://www.bseindia.com/corporates/ann.html' };
/** What to look at on a company's page on BSE's site, by the names it uses there. */
export const ON_BSE: { look: string; why: string }[] = [
  { look: 'Is it there, and is it active?', why: 'BSE’s list of securities says Active, Suspended or Delisted. Compare the full name: a tip can use one that is close to a known company’s.' },
  { look: 'Turnover and “2W Avg Qty”', why: 'How much is traded in a day, and on average over two weeks. If it is little beside what you would buy, selling can be hard.' },
  { look: '52-week high and low, and the price band', why: 'See how far the price has come already, and how far it may move in a day. A narrow band can leave you waiting for a buyer.' },
  { look: 'Announcements and financials', why: `${NEWS_RULE} See whether yours is there, and whether the company earns anything.` },
];

// ── the target price ────────────────────────────────────────────────────────

export interface Odds { gain: number; closed: number; touched: number; lower: number; halved: number; stopped: number; cases: number; since: string; group: string }
export interface Target {
  /** % from today's price. */ rise: number;
  /** % a year at that pace; null when it is too large to mean anything. */ yearly: number | null;
  words: string;
  odds: Odds | null;
}

const nth = (n: number) => num(n);
export function groupWords(a: Pick<SharesAlike, 'from' | 'to'>): string {
  if (a.from === 1) return `the ${nth(a.to ?? 0)} most traded shares`;
  return a.to === null ? `the shares outside the ${nth(a.from - 1)} most traded` : `the shares ranked ${nth(a.from)} to ${nth(a.to)} by how much is traded`;
}

/** What a target asks for, and how often shares traded about as much as this one did it. `day` ("23 Nov"): the price is that day's. */
export function target(price: number | null, goal: number | null, period: Period, alike: SharesAlike | null | undefined, day: string | null = null): Target | null {
  if (!price || price <= 0 || !goal || goal <= 0) return null;
  const { years, words: time } = PERIODS.find(p => p.id === period)!;
  const rise = (goal / price - 1) * 100;
  if (rise <= 0 && day) return { rise, yearly: null, odds: null, words: `That is ${rise > -0.5 ? 'the price' : 'below the price'} of ${day}, the newest one shown here. The price now may be quite different.` };
  if (rise <= 0) return { rise, yearly: null, odds: null, words: rise > -0.5 ? 'That is today’s price, so the tip promises nothing more.' : 'That is below today’s price. The tip may be old, or the share may have split since.' };
  const pace = ((goal / price) ** (1 / years) - 1) * 100;
  const yearly = pace <= 1000 ? pace : null;
  const asked = years === 1 ? `It would have to rise ${pct(rise)} in ${time}.`
    : years > 1 ? `It would have to rise ${pct(rise)} in ${time}, which is ${pct(pace)} a year.`
    : `It would have to rise ${pct(rise)} in ${time}. ${yearly === null ? 'Kept up for a year, that would be more than ten times your money.' : `Kept up for a year, that would be ${pct(pace)}.`}`;
  const words = day ? `From the price of ${day}: ${asked[0].toLowerCase()}${asked.slice(1)}` : asked;
  const seen = alike?.periods[period];
  // The largest rise we counted that isn't above the target: the true figure for the target is this or lower.
  const at = alike && alike.since && seen ? alike.gains.reduce((best, g, i) => (g <= rise + 1e-9 ? i : best), -1) : -1;
  return { rise, yearly, words, odds: at < 0 ? null : {
    gain: alike!.gains[at], closed: seen!.closed[at], touched: seen!.touched[at], lower: seen!.lower, halved: seen!.halved, stopped: seen!.stopped,
    cases: seen!.cases, since: alike!.since!, group: groupWords(alike!) } };
}

const FAR = 15; // %: more than a share usually moves between a message being written and being read
/** What to say when the price in the message isn't the share's. `day` as in target(). */
export function statedPrice(said: number | null, price: number | null, day: string | null = null): string | null {
  if (!said || !price || price <= 0) return null;
  const off = (said / price - 1) * 100;
  if (Math.abs(off) < FAR) return null;
  return `The message puts the price at ₹${num(said, 2)}, but ${day ? `on ${day} it was` : 'the last price is'} ₹${num(price, 2)}. It may be old, mean another share, or be wrong`;
}

/** Trading days or weeks in a month, to work out what "5% daily" comes to. */
const TIMES = { day: 21, week: 52 / 12, month: 1, year: 1 } as const;

export interface Promised { /** What it comes to over `period`, %. */ pct: number; period: Period; words: string }
/** A promise without a target price: "double in a month", "5% daily". Null when it names no figure. */
export function promised(tip: Pick<Tip, 'gain' | 'period'>): Promised | null {
  const g = tip.gain;
  if (!g || g.pct === null || g.pct <= 0) return null;
  if (!g.every || g.every === 'year') return { pct: g.pct, period: g.every ? '1y' : tip.period, words: '' };
  const total = ((1 + g.pct / 100) ** TIMES[g.every] - 1) * 100;
  const grown = 10_000 * (1 + total / 100), year = 10_000 * (1 + g.pct / 100) ** ({ day: 250, week: 52, month: 12 }[g.every]);
  const inAYear = year > 1e7 ? 'more than ₹1 crore' : `about ${rupees(year)}`;
  return { pct: total, period: '1m', words: g.every === 'month' ? `${pct(g.pct)} every month would turn ₹10,000 into ${inAYear} in a year. Whoever could do that wouldn’t need your money.`
    : `${pct(g.pct)} every ${g.every === 'day' ? 'trading day' : 'week'} would turn ₹10,000 into about ${rupees(grown)} in a month, and ${inAYear} in a year. Whoever could do that wouldn’t need your money.` };
}

/** The promise as a target for the chosen share, unless the message's own target price asks for much the same. `day` as in target(). */
export function promiseTarget(price: number | null, tip: Pick<Tip, 'gain' | 'period'>, alike: SharesAlike | null | undefined, stated: Target | null, day: string | null = null): Target | null {
  const p = promised(tip);
  if (!p || !price) return null;
  const t = target(price, price * (1 + p.pct / 100), p.period, alike, day);
  return t && stated && p.period === tip.period && Math.abs(stated.rise - t.rise) <= 5 ? null : t;
}

// ── what is known now, and what isn't ───────────────────────────────────────

export interface Ending { known: { text: string; look: boolean }[]; open: string[] }
const MOST_KNOWN = 8;

/** `first` is what comes before everything else, such as an insolvency case. `watch` is what we know of NSE's extra-watch
 *  lists (lib/extraWatch's watchLine). */
export function ending(tip: Tip, list: Fact[], t: Target | null, first: string[] = [], watch?: { kind: 'on' | 'none' | 'unknown'; text: string }): Ending {
  const said = signs(tip);
  const look = [
    ...first,
    ...(watch?.kind === 'on' ? [watch.text] : []),
    ...(stops(tip) ? ['The message itself has a warning in it that no share can make up for'] : said.length && tip.asks.length + tip.claims.length ? ['The message has signs that call for care'] : []),
    ...list.filter(f => f.tone === 'look').map(f => f.short),
  ];
  const plain = [
    ...(watch?.kind === 'none' ? [watch.text] : []),
    ...(t && t.odds ? [`Of shares traded about as much, ${inHundred(t.odds.closed)} rose ${t.odds.gain}% or more in that time`] : []),
    ...list.filter(f => f.tone === 'plain').map(f => f.short),
  ];
  // Everything worth a closer look, then enough of the rest to keep the list short.
  const known = [...look.map(text => ({ text, look: true })), ...plain.slice(0, Math.max(t?.odds ? 2 : 1, MOST_KNOWN - look.length)).map(text => ({ text, look: false }))];
  const open = [
    ...(tip.unlisted ? ['Whether it is listed at all, and what anyone but the seller says it is worth'] : []),
    tip.source === 'news' ? 'Whether the news changes what the company will earn' : 'Who started this tip, whether they already own the share, and what they gain if you buy',
    ...(tip.claims.includes('news') || tip.claims.includes('inside') ? ['Whether the news you were told is true'] : []),
    ...(tip.claims.includes('operator') ? ['Whether anyone is pushing the price. Prices alone can’t show it'] : []),
    ...new Set(list.filter(f => f.tone === 'unknown').map(f => f.short)),
    'What the price will do next. Nobody knows, and that includes whoever sent the tip',
    ...(!tip.unlisted && watch?.kind === 'unknown' ? [watch.text] : []),
    'What would make you sell it, and how much of your money you could stand to lose',
  ];
  return { known, open };
}
