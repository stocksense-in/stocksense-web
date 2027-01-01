// "Before you buy": seven plain checks on one company, each pass / watch / fail with the number
// behind it. Pure functions with only type imports, so `npm test` runs them (lib/checklist.test.ts).
// They describe the company; they never say whether to buy it.
import type { CompanyEvents, Financials, Holders, ScoreDetail, StockOut } from './api';
import { inARow, newestFullYear, oneQuarter } from './results.ts';

export { MAX_PRACTICE_QTY, practiceFund, practiceFundHref, practiceHref, practiceParams, sharesFor } from './links.ts';

export type Status = 'pass' | 'watch' | 'fail' | 'na';

export interface Check {
  id: 'profit' | 'debt' | 'promoters' | 'filings' | 'price' | 'size' | 'score';
  question: string;
  status: Status;
  /** One plain sentence on what the number means. */
  reason: string;
  /** The number(s) behind it. */
  figure: string;
}

export interface ChecklistInput {
  stock: Pick<StockOut, 'symbol' | 'market_cap' | 'pe' | 'pe_from' | 'de' | 'promoter'> & Partial<Pick<StockOut, 'used_up'>>;
  score: ScoreDetail;
  fin: Financials | null;
  holders: Holders | null;
  events: CompanyEvents | null;
  /** Banks and other lenders: debt to equity doesn't apply (LENDERS in lib/profile.ts). */
  lender: boolean;
}

const RANK: Record<Status, number> = { fail: 3, watch: 2, pass: 1, na: 0 };

export function crore(v: number): string {
  const sign = v < 0 ? '-' : '';
  const a = Math.abs(v);
  if (a >= 100_000) return `${sign}₹${(a / 100_000).toFixed(2)} L Cr`;
  return `${sign}₹${Math.round(a).toLocaleString('en-IN')} Cr`;
}

const fy = (y: number) => `FY${String(y).slice(-2)}`;
const num = (v: number, digits = 1) => v.toLocaleString('en-IN', { maximumFractionDigits: digits });
const month = (iso: string) => new Date(iso.slice(0, 10) + 'T00:00:00').toLocaleDateString('en-IN', { month: 'short', year: 'numeric' });
const list = (xs: string[]) => (xs.length < 2 ? xs.join('') : `${xs.slice(0, -1).join(', ')} and ${xs[xs.length - 1]}`);
/** "Return on equity" → "return on equity", but "P/E ratio" and "(3-yr CAGR)" stay as they are. */
const lowerFirst = (s: string) => (/^[A-Z][a-z]/.test(s) ? s[0].toLowerCase() + s.slice(1) : s);
const part = (score: ScoreDetail, metric: string) => score.breakdown.find(p => p.metric === metric) ?? null;

/** Is the business making money? The last three fiscal years, and the last four quarters. */
export function profitCheck(fin: Financials | null): Check {
  const base = { id: 'profit' as const, question: 'Is the business making money?' };
  const years = (fin?.years ?? []).filter(y => y.net_profit != null).sort((a, b) => a.fiscal_year - b.fiscal_year).slice(-3);
  if (!years.length) return { ...base, status: 'na', reason: 'Yearly results aren\'t available for this company.', figure: '—' };
  const profit = (y: (typeof years)[number]) => y.net_profit as number;
  const figure = years.map(y => `${fy(y.fiscal_year)} ${crore(profit(y))}`).join(' · ');
  const latest = years[years.length - 1];
  const losses = years.filter(y => profit(y) < 0).map(y => fy(y.fiscal_year));
  const quarters = (fin?.quarters ?? []).filter(q => q.net_profit != null).sort((a, b) => a.period_end.localeCompare(b.period_end)).slice(-4);
  const ttm = quarters.length === 4 ? quarters.reduce((s, q) => s + (q.net_profit as number), 0) : null;

  if (profit(latest) < 0) {
    return { ...base, status: 'fail', figure, reason: `Lost ${crore(-profit(latest))} in ${fy(latest.fiscal_year)}. A company that loses money has to borrow or raise more to keep going, so its price rests on hopes rather than profits.` };
  }
  if (losses.length >= 2) {
    return { ...base, status: 'fail', figure, reason: `Made a profit in ${fy(latest.fiscal_year)} but lost money in ${list(losses)}. One good year after losses can be a one-off, such as selling an asset.` };
  }
  if (losses.length === 1) {
    return { ...base, status: 'watch', figure, reason: `Profitable lately, but lost money in ${losses[0]}. Check in Financials whether that was a one-off.` };
  }
  if (ttm != null && ttm < 0) {
    return { ...base, status: 'watch', figure: `${figure} · last 4 quarters ${crore(ttm)}`, reason: `Profitable in each of the last ${years.length} years, but the last four quarters add up to a loss of ${crore(-ttm)}.` };
  }
  const first = years[0], whole = inARow(years), newest = newestFullYear(fin?.quarters ?? []);
  const when = years.length === 1 ? fy(latest.fiscal_year) : whole ? `each of the last ${years.length} years` : list(years.map(y => fy(y.fiscal_year)));
  if (newest !== null && latest.fiscal_year < newest) {
    return { ...base, status: 'watch', figure, reason: `Made a profit in ${years.length === 1 || !whole ? when : list(years.map(y => fy(y.fiscal_year)))}, but we have no full year after ${fy(latest.fiscal_year)}. Look up what it has filed since.` };
  }
  const one = oneQuarter(fin, latest.fiscal_year);
  if (one) {
    return { ...base, status: 'watch', figure, reason: `Made a profit in ${when}, but one quarter, to ${month(one.period_end)}, made ${crore(one.amount)} of the ${crore(profit(latest))} in ${fy(latest.fiscal_year)}. Find out what it was: a single gain can do that, and may not come again.` };
  }
  const grew = years.length > 1 && whole && profit(latest) > profit(first);
  return {
    ...base, status: 'pass', figure,
    reason: `Made a profit in ${when}${grew ? `, and it grew from ${crore(profit(first))} to ${crore(profit(latest))}` : ''}.${whole ? '' : ' The years between are missing from the filings we have.'}`,
  };
}

/** Is debt manageable? Debt to equity, against the sector's median. */
export function debtCheck(i: ChecklistInput): Check {
  const base = { id: 'debt' as const, question: 'Is debt manageable?' };
  if (i.stock.used_up) {
    return { ...base, status: 'fail', figure: `By its balance sheet for ${month(i.stock.used_up)}`, reason: 'Losses have used up the money its owners put in, or nearly all of it, so it owes about as much as it owns, or more. Such a company depends on its lenders, or on someone putting in new money.' };
  }
  if (i.fin?.kind === 'insurance') {
    return { ...base, status: 'na', figure: 'Not used for insurers', reason: 'An insurer mostly owes its customers their future claims, not lenders, so debt to equity says little here. Its results give a solvency ratio instead: the money it holds against what the rules ask for.' };
  }
  if (i.lender) {
    return { ...base, status: 'na', figure: 'Not used for lenders', reason: 'Borrowing in order to lend is the business of a bank or a lender, so debt to equity says little about its risk. If it lends, look at bad loans (NPAs) in its results instead.' };
  }
  const de = i.stock.de;
  if (de == null) return { ...base, status: 'na', figure: '—', reason: 'Debt to equity isn\'t available for this company.' };
  const median = part(i.score, 'de')?.peers?.median ?? null;
  const figure = `D/E ${de.toFixed(2)}${median != null ? ` · sector median ${median.toFixed(2)}` : ''}`;
  const per = `₹${de.toFixed(2)} of debt for every ₹1 of the shareholders' own money`;
  if (de < 0.05) return { ...base, status: 'pass', figure, reason: 'Almost no debt, so a bad year can\'t push it towards its lenders.' };
  if (de <= 0.5) return { ...base, status: 'pass', figure, reason: `Borrows little: ${per}.` };
  if (de <= 1 && (median == null || de <= median)) return { ...base, status: 'pass', figure, reason: `${per[0].toUpperCase()}${per.slice(1)}, no more than is usual in its sector.` };
  if (de <= 2) {
    return { ...base, status: 'watch', figure, reason: `${per[0].toUpperCase()}${per.slice(1)}${median != null && de > median ? ', more than most of its sector' : ''}. Interest has to be paid in bad years too.` };
  }
  return { ...base, status: 'fail', figure, reason: `Debt is ${num(de)} times the shareholders' own money. A bad year can put a company this indebted in trouble with its lenders.` };
}

// The thresholds backend/stocksense/holders.py uses for its own notes.
const PLEDGE_WARN = 10; // % of the promoters' stake pledged: worth knowing
const PLEDGE_HIGH = 25; // a real risk in a falling market
const PLEDGE_MOVE = 5; // points of the promoters' stake tied up over a year that count as a change
const STAKE_MOVE = 2; // points of promoter holding over a year that count as a change

/** The latest quarter at least a year before `end` (quarters sorted oldest first). */
function yearBefore<T extends { quarter_end: string }>(qs: T[], end: string): T | undefined {
  const cutoff = `${Number(end.slice(0, 4)) - 1}${end.slice(4)}`;
  const old = qs.filter(q => q.quarter_end <= cutoff);
  return old[old.length - 1];
}

/** Are the promoters committed? Their stake, how it moved over a year, and any pledges. */
export function promoterCheck(holders: Holders | null, fallback: number | null): Check {
  const base = { id: 'promoters' as const, question: 'Are the promoters committed?' };
  const qs = (holders?.quarters ?? []).filter(q => q.promoter_pct != null).sort((a, b) => a.quarter_end.localeCompare(b.quarter_end));
  const latest = qs[qs.length - 1];
  const level = latest?.promoter_pct ?? fallback;
  if (level == null) return { ...base, status: 'na', figure: '—', reason: 'Shareholding isn\'t available for this company.' };
  if (level < 1) {
    return { ...base, status: 'na', figure: `Promoters ${num(level, 2)}%`, reason: 'No promoter family or group: it is run by professional managers and owned by many investors. See which funds hold it under Holders.' };
  }
  const yearAgo = latest ? yearBefore(qs, latest.quarter_end)?.promoter_pct ?? null : null;
  const change = yearAgo != null ? level - yearAgo : null;
  const pledged = holders?.pledge?.pledged_pct_of_promoter ?? latest?.promoter_pledged_pct ?? null;
  // Pledged plus otherwise tied up (non-disposal undertakings…), as % of the promoters' stake, a year apart.
  const enc = qs.filter(q => q.promoter_encumbered_pct != null);
  const encNow = enc[enc.length - 1];
  const encThen = encNow ? yearBefore(enc, encNow.quarter_end) : undefined;

  const issues: { status: Status; reason: string }[] = [];
  // The pledge disclosure can say none while the newer pattern says all of it is tied up in other ways (Vedanta), so "none" needs both
  const tied = (encNow?.promoter_encumbered_pct ?? 0) - (pledged ?? 0) >= 1 ? encNow.promoter_encumbered_pct as number : null;
  const pledgeText = `Promoters have pledged ${num(pledged ?? 0)}% of their shares to lenders. If the price falls, lenders can dump them on the market, which pushes it down further.`;
  if (pledged != null && pledged >= PLEDGE_HIGH) issues.push({ status: 'fail', reason: pledgeText });
  if (change != null && change <= -10) issues.push({ status: 'fail', reason: `Promoters' stake fell from ${num(yearAgo as number)}% to ${num(level)}% in a year. Find out why in Filings before anything else.` });
  if (pledged != null && pledged >= PLEDGE_WARN && pledged < PLEDGE_HIGH) issues.push({ status: 'watch', reason: pledgeText });
  if (change != null && change <= -STAKE_MOVE && change > -10) issues.push({ status: 'watch', reason: `Promoters' stake fell from ${num(yearAgo as number)}% to ${num(level)}% over the past year. When the people who run a company own less of it, it is worth knowing why.` });
  if (encNow && encThen && (encNow.promoter_encumbered_pct as number) - (encThen.promoter_encumbered_pct as number) >= PLEDGE_MOVE) {
    issues.push({ status: 'watch', reason: `Promoters tied up more of their stake with lenders over the past year (${num(encThen.promoter_encumbered_pct as number)}% → ${num(encNow.promoter_encumbered_pct as number)}%), which usually means they are borrowing against their shares.` });
  }
  if (tied !== null && tied >= PLEDGE_WARN) {
    issues.push({ status: 'watch', reason: `${num(tied)}% of the promoters' shares are pledged or tied up in another way, such as a promise to a lender not to sell them. If they can't pay that lender, the shares can change hands. Holders has how this moved.` });
  }
  if (level < 25) issues.push({ status: 'watch', reason: `Promoters own ${num(level)}%, less than a quarter, so they have less of their own money in it than most promoters do.` });

  const figure = [
    `Promoters ${num(level)}%`,
    yearAgo != null ? `a year ago ${num(yearAgo)}%` : null,
    tied !== null ? `${num(tied)}% of their stake pledged or tied up` : pledged != null ? `pledged ${num(pledged)}% of their stake` : null,
  ].filter(Boolean).join(' · ');
  if (issues.length) {
    const worst = issues.reduce((a, b) => (RANK[b.status] > RANK[a.status] ? b : a));
    return { ...base, status: worst.status, figure, reason: worst.reason };
  }
  const trend = change != null && change >= 1 ? `, up from ${num(yearAgo as number)}% a year ago` : '';
  return { ...base, status: 'pass', figure, reason: `Promoters own ${num(level)}%${trend}${tied !== null ? `, with ${num(tied)}% of it pledged or tied up` : pledged === 0 ? ' and have pledged none of it' : pledged != null ? `, with only ${num(pledged)}% of it pledged` : ''}: their money rises and falls with the other shareholders'.` };
}

/** Any red-flag filings (defaults, fraud, insolvency, an auditor resigning…) in the past year? */
export function filingsCheck(events: CompanyEvents | null): Check {
  const base = { id: 'filings' as const, question: 'Any red-flag filings in the past year?' };
  if (!events) return { ...base, status: 'na', figure: '—', reason: 'Exchange filings aren\'t available for this company.' };
  const flags = events.counts.warning ?? 0;
  const legal = events.counts.legal ?? 0;
  const since = events.since ? ` since ${month(events.since)}` : ' in the past year';
  const figure = `Red flags ${flags} · legal ${legal}${events.since ? ` · since ${month(events.since)}` : ''}`;
  if (flags > 0) {
    return { ...base, status: 'fail', figure, reason: `${flags} red-flag filing${flags === 1 ? '' : 's'}${since}: things like a default, fraud, insolvency or an auditor resigning. Read ${flags === 1 ? 'it' : 'them'} under Filings first.` };
  }
  const extra = legal ? ` ${legal} legal or regulatory filing${legal === 1 ? ' is' : 's are'} worth a skim under Filings.` : '';
  return { ...base, status: 'pass', figure, reason: `No red-flag filings (defaults, fraud, an auditor resigning)${since}.${extra}` };
}

/** Is the price stretched? P/E against the median of its sector peers. */
export function priceCheck(i: ChecklistInput): Check {
  const base = { id: 'price' as const, question: 'Is the price stretched?' };
  const pe = i.stock.pe;
  const p = part(i.score, 'pe');
  if (i.stock.pe_from === 'unclear') {
    return { ...base, status: 'na', figure: 'No P/E', reason: 'The figures we have for this company don\'t agree well enough to work one out, so none is shown.' };
  }
  if (pe == null && i.stock.pe_from === null && !(i.score.breakdown.some(x => x.metric === 'margin' && (x.value ?? 0) < 0))) {
    return { ...base, status: 'na', figure: 'No P/E', reason: 'We don\'t have its market value or its last four quarters, so there is no P/E to compare.' };
  }
  if (pe == null || pe <= 0) {
    return { ...base, status: 'na', figure: 'No P/E', reason: 'No meaningful P/E: without a profit, the price can\'t be compared with earnings.' };
  }
  const median = p?.peers?.median ?? null;
  if (median == null || median <= 0) return { ...base, status: 'na', figure: `P/E ${num(pe)}`, reason: 'Too few sector peers to compare its P/E with.' };
  const figure = `P/E ${num(pe)} · sector median ${num(median)}${p?.peers?.peers ? ` (${p.peers.peers} companies)` : ''}`;
  // With a one-off gain in the profit, the price is set against what is left without it, at the least.
  const least = p?.one_off && p.verdict !== 'unclear' ? p.without_one_off?.[0] ?? null : null;
  if (least === 0) return { ...base, status: 'watch', figure, reason: p!.one_off! };
  const own = least ?? pe, r = own / median;
  const pay = least === null ? `You pay ${num(own)} times a year's profit` : `Without a one-off gain, you pay ${num(own)} times a year's profit`;
  if (p?.verdict === 'unclear' || (r < 0.4 && least === null)) {
    return { ...base, status: 'watch', figure, reason: p?.note ?? `A P/E far below its sector's often means a one-off gain inflated profits, or the market expects trouble.` };
  }
  if (r <= 1.25) {
    return { ...base, status: 'pass', figure, reason: `${pay}, ${r < 0.9 ? 'less than' : 'about'} the ${num(median)} typical in its sector.` };
  }
  if (r <= 2) {
    return { ...base, status: 'watch', figure, reason: `${pay} against ${num(median)} for its sector. Investors expect faster growth; if it doesn't come, the price can fall.` };
  }
  return { ...base, status: 'fail', figure, reason: `A P/E of ${num(own)}${least === null ? '' : ', which is what it is without a one-off gain,'} is ${r.toFixed(1)} times its sector's median: a lot of future growth is already in the price.` };
}

/** Is it big and liquid enough for a beginner? The market-cap band. */
export function sizeCheck(marketCap: number | null): Check {
  const base = { id: 'size' as const, question: 'Is it big and liquid enough for a beginner?' };
  if (marketCap == null) return { ...base, status: 'na', figure: '—', reason: 'Market value isn\'t available.' };
  const band = marketCap >= 100_000 ? 'large' : marketCap >= 30_000 ? 'mid-sized' : marketCap >= 5_000 ? 'small' : 'very small';
  const figure = `Market cap ${crore(marketCap)} · ${band}`;
  if (marketCap >= 100_000) return { ...base, status: 'pass', figure, reason: 'One of India\'s largest companies: its shares trade easily and the price usually swings less.' };
  if (marketCap >= 30_000) return { ...base, status: 'pass', figure, reason: 'A mid-sized company: shares trade easily, though the price swings more than the largest.' };
  if (marketCap >= 5_000) return { ...base, status: 'watch', figure, reason: 'A small company: the price can swing 30–50% in a year. The tip check shows how much of it is traded in a day.' };
  return { ...base, status: 'fail', figure, reason: 'A very small company: shares can be hard to turn back into cash at a fair price, and its price is easier to push around.' };
}

/** What the StockSense score says, and its weakest metrics. */
export function scoreCheck(score: ScoreDetail): Check {
  const base = { id: 'score' as const, question: 'What the score says' };
  const v = score.value;
  if (v == null) return { ...base, status: 'na', figure: `${score.coverage} metrics`, reason: score.coverage_note ?? 'Not enough data to score this company.' };
  const weak = score.breakdown.filter(p => p.value != null && p.verdict?.toLowerCase() === 'weak').map(p => lowerFirst(p.label));
  const figure = `${v}/100${score.verdict ? ` (${score.verdict})` : ''} · ${score.coverage} metrics against sector peers`;
  const weakText = weak.length ? ` Weakest: ${list(weak)}.` : '';
  if (v >= 65) return { ...base, status: 'pass', figure, reason: `Strong fundamentals against its sector peers.${weakText}` };
  if (v >= 45) return { ...base, status: 'watch', figure, reason: `Fair: some measures are good, some lag its sector.${weakText}` };
  return { ...base, status: 'fail', figure, reason: `Weak fundamentals against its sector peers.${weakText}` };
}

/** All seven checks, in the order a beginner should ask them. */
export function checklist(i: ChecklistInput): Check[] {
  return [
    profitCheck(i.fin),
    debtCheck(i),
    promoterCheck(i.holders, i.stock.promoter),
    filingsCheck(i.events),
    priceCheck(i),
    sizeCheck(i.stock.market_cap),
    scoreCheck(i.score),
  ];
}

/** A check without an answer: because nobody has the figure, which isn't the same as a question that doesn't apply (a bank's debt). */
export function notKnown(c: Check, stock: Pick<StockOut, 'pe_from'>): boolean {
  return c.status === 'na' && (c.figure === '—' || c.id === 'score' || (c.id === 'price' && (c.figure !== 'No P/E' || stock.pe_from !== 'loss')));
}

export function tally(checks: Check[]): Record<Status, number> {
  const t: Record<Status, number> = { pass: 0, watch: 0, fail: 0, na: 0 };
  for (const c of checks) t[c.status]++;
  return t;
}
