// What the site says about a share on one of NSE's extra-watch lists. The one place for these words: the notice on the
// company's page, the tag on lists, the warning before a practice order and the note on lists that leave such shares out.
// What each stage means follows NSE's own FAQs (docs/extra-watch-2026-12.md). Being on a list says what the exchange
// does, not that the company did something wrong, and no word here may suggest otherwise.
export type ListId = 'gsm' | 'asm_long' | 'asm_short' | 'esm' | 'ibc' | 'ica';
export interface WatchList { list: ListId; stage: number; since: string; at_least: boolean }
export interface WatchNotice { kind: 'suspension' | 'z'; effective: string; comply_by: string | null; link: string }

/** From the API. Null there means we don't know, which is not the same as `level: 'none'`. */
export interface Watch {
  /** The day of NSE's file. It holds from the next trading day on. */
  as_of: string;
  /** none: on no list; caution: on a list, delivery only or with a notice; stop: suspended, or trades once a week. */
  level: 'none' | 'caution' | 'stop';
  notices_read: boolean;
  lists: WatchList[];
  series: string | null; delivery_only: boolean; band: number | null;
  trading: 'weekly' | 'suspended' | null;
  notice: WatchNotice | null;
}

export interface WatchWords {
  tag: string; head: string;
  /** Why shares are put there. */
  why: string[];
  /** What changes for someone buying or selling, the heaviest first. */
  means: string[];
  /** NSE's names for it, with today's stage and since when the share is on that list (at any stage). */
  names: string[];
  /** The most important line of `means`, for a sheet. */
  short: string;
}

const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
export function watchDay(iso: string): string {
  const [y, m, d] = iso.slice(0, 10).split('-').map(Number);
  return `${d} ${MONTHS[m - 1]} ${y}`;
}

/** What NSE does at a stage, as its FAQs publish it. `margin`: the part of the price that must be there up front, %.
 *  `deposit`: what a buyer puts down on top, % of the price. */
interface Rule { margin?: 50 | 100; delivery?: true; band?: number; deposit?: 50 | 100; weekly?: true; auction?: true; noRise?: true }

const GSM: Rule[] = [
  {},
  { margin: 100, band: 5 },
  { delivery: true, band: 5, deposit: 50 },
  { delivery: true, band: 5, deposit: 100, weekly: true },
  { delivery: true, band: 5, deposit: 100, weekly: true, noRise: true },
];
const RULES: Record<ListId, { name: string; why: string; stages: Record<number, Rule> }> = {
  gsm: {
    name: 'Graded Surveillance Measure (GSM)', stages: { ...GSM, 5: GSM[4], 6: GSM[4] },
    why: 'NSE lists companies whose price looks high beside their finances, such as a very small one that makes a loss.',
  },
  asm_long: {
    name: 'Long-term Additional Surveillance Measure (ASM)', stages: { 1: { margin: 100 }, 2: { margin: 100 }, 3: { margin: 100 }, 4: { margin: 100, delivery: true, band: 5 } },
    why: 'NSE lists shares whose price or trading has changed a lot over months, usually with a few traders behind much of it.',
  },
  asm_short: {
    name: 'Short-term Additional Surveillance Measure (ASM)', stages: { 1: { margin: 50 }, 2: { margin: 100 } },
    why: 'NSE lists shares whose price has moved a lot within days or weeks.',
  },
  esm: {
    name: 'Enhanced Surveillance Measure (ESM)', stages: { 1: { margin: 100, delivery: true, band: 5 }, 2: { margin: 100, delivery: true, band: 2, auction: true } },
    why: 'NSE lists companies worth under ₹1,000 crore whose price has moved a lot over months.',
  },
  ibc: {
    name: 'Additional Surveillance Measure for companies in insolvency (ASM-IBC)',
    stages: { 0: { margin: 100, delivery: true, band: 5 }, 1: { margin: 100, delivery: true, band: 2, deposit: 100 }, 2: { margin: 100, delivery: true, band: 2, deposit: 100, weekly: true } },
    why: 'NSE lists companies that told it about an insolvency case, and ones that trade again after one.',
  },
  ica: {
    name: 'Additional Surveillance Measure for companies with an agreement between lenders (ICA)', stages: { 1: { margin: 100, band: 5 }, 2: { margin: 100, delivery: true, band: 5 } },
    why: 'NSE lists companies whose lenders have agreed to sort out its debts together, once the price moves a lot.',
  },
};

const BE = 'NSE has it in series BE, its group for delivery only. The file doesn’t say why: some shares are moved there after big price moves, and some new listings start there.';
const BZ = 'NSE has it in series BZ, its Z category, for companies that haven’t met some listing rules, such as sending in a report on time.';
const ST = 'NSE has it in its trade-for-trade group for SME shares, where every trade is settled by itself.';

/** The words for one share, or null when it is on nothing, or we don't know. */
export function watchWords(w: Watch | null | undefined): WatchWords | null {
  if (!w || w.level === 'none') return null;
  const rules = w.lists.map(l => RULES[l.list]?.stages[l.stage] ?? {});
  const some = (k: keyof Rule) => rules.some(r => r[k]);
  const most = (k: 'margin' | 'deposit') => Math.max(0, ...rules.map(r => r[k] ?? 0));
  const stopped = w.trading === 'suspended', weekly = w.trading === 'weekly' || (!stopped && some('weekly'));
  const delivery = w.delivery_only || some('delivery');
  const bands = rules.flatMap(r => (r.band ? [r.band] : []));
  const band = w.band ?? (bands.length ? Math.min(...bands) : null);
  const n = w.notice;

  const means: string[] = [];
  if (stopped) means.push('NSE has stopped trading in it. You can’t buy it or sell it there now, and nobody can say when trading will start again.');
  if (n?.kind === 'suspension') means.push(`NSE has said it will stop trading in it from ${watchDay(n.effective)}${n.comply_by ? `, unless the company puts things right by ${watchDay(n.comply_by)}` : ''}. After that you may not be able to sell.`);
  if (weekly) means.push('It trades on only one day a week, the first trading day. On the others you can’t buy or sell, whatever has happened.');
  if (!stopped) {
    if (some('noRise')) means.push('NSE doesn’t let its price rise. It can only stay where it is or fall.');
    if (delivery) means.push('You can’t sell it on the day you buy it. The shares have to reach your demat account first.');
    if (band !== null && band <= 5) means.push(`Its price can move by at most ${band}% in a day. At the lower limit there may be no buyers, and you wait, sometimes for days.`);
    if (some('auction')) means.push('It trades in short auctions through the day, so an order waits for the next one.');
    if (most('deposit')) means.push(`On top of the price, a buyer puts down ${most('deposit') === 100 ? 'the same amount again' : 'half of it again'} as a deposit, which NSE keeps for about two months.`);
    if (most('margin') === 100) means.push('The whole price has to be in your account before you order. You can’t trade it with borrowed money.');
    else if (most('margin') === 50) means.push('At least half the price has to be in your account before you order. That changes little if you pay in full and keep the shares.');
    if (n?.kind === 'z') means.push(`${w.delivery_only ? 'NSE will keep it delivery only' : 'NSE will make it delivery only'}${w.delivery_only ? '' : `, in its Z category, from ${watchDay(n.effective)}`}${n.comply_by ? `, unless the company sends in what is missing by ${watchDay(n.comply_by)}` : ''}.${delivery ? '' : ' You then can’t sell it on the day you buy it.'}`);
    if (!means.length) means.push('NSE hasn’t added limits on trading it at this stage. It can add them later, at short notice.');
  }

  const why = w.lists.map(l => RULES[l.list]?.why).filter(Boolean);
  if (w.series === 'BZ') why.push(BZ);
  else if (w.series === 'BE' && !w.lists.length) why.push(BE);
  else if ((w.series === 'ST' || w.series === 'SZ') && !w.lists.length) why.push(ST);
  const names = w.lists.map(l => `${RULES[l.list]?.name ?? l.list}, now at stage ${l.stage}, on the list since ${watchDay(l.since)}${l.at_least ? ' or earlier' : ''}`);

  const [tag, head] = stopped ? ['Suspended', 'Trading in this share is suspended']
    : n?.kind === 'suspension' ? ['To be suspended', 'NSE plans to stop trading in this share']
    : weekly ? ['Trades weekly', 'This share trades only once a week']
    : w.lists.length ? ['Extra watch', 'NSE has this share under extra watch']
    : w.delivery_only ? ['Delivery only', 'This share is delivery only']
    : ['Notice from NSE', 'NSE plans to make this share delivery only'];
  return { tag, head, why, means, names, short: means[0] };
}

/** Whether lists, orders and suggestions should mark or leave out the share. */
export const watched = (w: Watch | null | undefined): w is Watch => !!w && w.level !== 'none';

/** What a check of the share can say about the lists: on one, on none, or that we can't tell. */
export function watchLine(w: Watch | null | undefined): { kind: 'on' | 'none' | 'unknown'; text: string } {
  if (!w) return { kind: 'unknown', text: 'Whether NSE has it under extra watch or suspended. We couldn’t load a recent list; NSE’s website has them' };
  const words = watchWords(w);
  return words ? { kind: 'on', text: words.head } : { kind: 'none', text: `On none of NSE’s extra-watch lists, by its file of ${watchDay(w.as_of)}${w.notices_read ? '' : '. Its notices of coming suspensions didn’t load'}` };
}

/** The note on a page that suggests companies. `asOf` is null when no recent list could be used. */
export function leftOutLine(asOf: string | null | undefined, count: number): string {
  if (!asOf) return 'We couldn’t load NSE’s recent extra-watch lists, so a company here may be on one. Its own page will say so once they load.';
  const by = `by its file of ${watchDay(asOf)}`;
  if (!count) return `None of the companies that pass is under extra watch at NSE, ${by}.`;
  return `${count} more ${count === 1 ? 'company passes' : 'companies pass'} but ${count === 1 ? 'is' : 'are'} left out: NSE has ${count === 1 ? 'it' : 'them'} under extra watch, ${by}.`;
}

/** NSE's own page for what the share is on. */
export function listHref(w: Watch): string {
  const base = 'https://www.nseindia.com/regulations/';
  const l = w.lists[0]?.list;
  return l === 'gsm' ? `${base}graded-surveillance-measure` : l === 'esm' ? `${base}enhanced-surveillance-measure-esm`
    : l ? `${base}additional-surveillance-measure` : 'https://www.nseindia.com/market-data/legend-of-series';
}
