// "Bring in what I own": turns the rows of a broker's file, or of a pasted table (lib/sheetFile.ts), into holdings to
// look over before anything is saved. Columns are known by what their headings mean, not by one broker's layout, and
// companies and funds are looked up in the whole list the browser already has (GET /directory), so nothing in the file
// has to be sent anywhere. What can't be told for certain is asked, never guessed. Only the columns named in FIELDS are
// kept: a name, client number, PAN or folio is dropped with the rest of its row or column.
// Pure, with type imports only, so `npm test` runs it (lib/bringIn.test.ts). What exports look like, with sources:
// docs/holdings-files-2026-12.md.
import type { Became } from './oldSymbol';
import type { PlanKind } from './regular';
import type { Table } from './sheetFile';

// ── which column is which ───────────────────────────────────────────────────

export type Field = 'isin' | 'symbol' | 'name' | 'qty' | 'avg' | 'invested' | 'value' | 'pledged';
export const FIELDS: { id: Field; label: string }[] = [
  { id: 'name', label: 'Company or fund' }, { id: 'symbol', label: 'Symbol' }, { id: 'isin', label: 'ISIN' }, { id: 'qty', label: 'Shares or units' },
  { id: 'avg', label: 'Average price paid' }, { id: 'invested', label: 'Put in altogether' }, { id: 'value', label: 'Worth today' },
];

// The first pattern that fits any heading wins the field, so the plainest total comes before a part of it.
const HEADINGS: Record<Field, RegExp[]> = {
  isin: [/^isin( (code|no|number))?$/],
  symbol: [/^(nse |stock |scrip |trading ?)?symbol$/, /^ticker$/, /^nse (code|scrip)$/, /^instrument$/],
  name: [/^(stock|company|scrip|security|scheme|fund|share|instrument|mutual fund) ?name$/, /^name of (the )?(company|security|scrip|scheme|fund)$/, /^(company|scrip|security|scheme|stock|fund|share|mutual fund|holding|name|particulars)$/],
  qty: [/^(total|current|net|holding) (qty|quantity|units)$/, /^(qty|quantity|units|shares|no of (shares|units)|number of (shares|units)|closing units|balance units|unit balance)$/, /^(quantity|qty) (held|total)$/, /^(quantity available|available (quantity|qty|units))$/, /^free (qty|quantity)$/],
  avg: [/^(average|avg) (trading |cost |buy |buying |purchase |acquisition )?(price|cost|rate|nav)$/, /^(buy|buying|purchase|cost) (average|avg|price|rate|nav)$/, /^(buy|purchase) (average|avg) (price|cost)$/, /^(average|avg)$/, /^cost (per|of one) (share|unit)$/],
  invested: [/^(total )?(invested|investment|invested (value|amount)|investment (value|amount|cost)|amount invested|buy value|purchase value|cost value|total cost|cost)$/],
  value: [/^(current|cur|closing|market|present) (value|val)$/, /^(valuation|value)$/],
  pledged: [/^pledged? (qty|quantity)$/, /^(qty|quantity) pledged/, /^margin pledged (qty|quantity)$/],
};
/** Headings that count only shares that are free to sell, so a pledged part may be missing from them. */
const PART = /available|free/;
const TRADES = /^(trade|order|execution|transaction) (date|time|id|no|number|type)$|^(buy sell|buy or sell|side)$/;
const SOLD = /^(sell|sale|sold) (value|price|date|average|avg|amount|quantity|qty)$/;

const heading = (cell: string) => cell.toLowerCase().replace(/\(.*?\)|₹/g, m => (/pledg|margin/i.test(m) ? m : ' ')).replace(/\b(rs|inr|in rs)\b/g, ' ').replace(/[^a-z0-9]+/g, ' ').trim();

export type Columns = Partial<Record<Field, number>> & { part?: true; pledges?: number[] };

/** The columns a row of headings names, or null when it isn't one. */
export function columnsOf(row: string[]): Columns | null {
  const heads = row.map(heading), out: Columns = {};
  for (const [field, patterns] of Object.entries(HEADINGS) as [Field, RegExp[]][]) {
    for (const p of patterns) {
      const i = heads.findIndex(h => p.test(h));
      if (i >= 0) { out[field] = i; break; }
    }
  }
  const named = out.isin ?? out.symbol ?? out.name;
  if (named === undefined || (out.qty === undefined && (out.invested === undefined || out.value === undefined))) return null;
  if (out.qty !== undefined && PART.test(heads[out.qty])) out.part = true;
  out.pledges = heads.flatMap((h, i) => (HEADINGS.pledged.some(p => p.test(h)) ? [i] : []));
  return out;
}

// ── numbers ─────────────────────────────────────────────────────────────────

/** "₹1,23,456.70", "1234.5", "(500)" or "1.2E+05". `undefined` for an empty cell, null for one that can't be read for certain. */
export function numberIn(cell: string | undefined): number | null | undefined {
  let t = (cell ?? '').replace(/[₹\s]|\b(rs\.?|inr)(?=[\s\d(-])/gi, '').replace(/^="?(.*?)"?$/, '$1').replace(/[−–](?=\d)/, '-');
  if (!t || /^(-+|–|—|na|n\/a|nil|null)$/i.test(t)) return undefined;
  let sign = 1;
  if (/^\(.*\)$/.test(t)) { sign = -1; t = t.slice(1, -1); }
  if (/^[+-]/.test(t)) { if (t[0] === '-') sign = -sign; t = t.slice(1); }
  // Groups of two or three figures and a last one of three: 1,50,000 or 150,000. "12,5" could be either, so it is neither.
  if (!/^(\d+|\d{1,3}(,\d{2,3})*,\d{3})?(\.\d*)?(e[+-]?\d{1,2})?$/i.test(t) || !/^\.?\d/.test(t)) return null;
  const n = Number(t.replace(/,/g, ''));
  return Number.isFinite(n) ? sign * n : null;
}

// ── reading the rows ────────────────────────────────────────────────────────

/** One line of the file, reduced to the fields we use. A null number is one that is there and can't be read. */
export interface Raw {
  isin?: string; symbol?: string; name?: string;
  qty?: number | null; avg?: number | null; invested?: number | null; value?: number | null;
  /** Shares pledged beside a quantity that may leave them out. */ pledged?: number;
  /** More cells than headings, as when a number's own comma has split it. */ wide?: true;
}
export interface Read {
  lines: Raw[];
  skipped: number;   // totals, notes and holdings already at nought
  repeated: number;  // the same line again on another sheet
}
export type Reading = { is: 'read'; read: Read } | { is: 'ask'; sample: Table; guess: (Field | null)[] } | { is: 'no'; why: string };

export const MAX_LINES = 400;
const TOO_MANY = `This has more than ${MAX_LINES} holdings, which is more than one person’s list usually has. Check that it is a holdings file, not a list of trades.`;
const ISIN = /^IN[A-Z0-9]{9}\d$/;

export function readTables(tables: Table[]): Reading {
  const all: { table: number; raw: Raw }[] = [];
  let skipped = 0, headed = false, trades = false;
  tables.forEach((table, n) => {
    let columns: Columns | null = null, width = 0;
    const last = table.findLastIndex(r => columnsOf(r));
    for (const [i, row] of table.entries()) {
      const heads = row.map(heading);
      if (heads.filter(h => TRADES.test(h)).length || heads.some(h => SOLD.test(h))) { trades = trades || heads.length > 3; columns = null; continue; }
      const found = columnsOf(row);
      if (found) { columns = found; width = row.length; headed = true; continue; }
      if (!columns) continue; // above the table: whose account it is, dates and sums. Never read.
      // Headings of something else, with another table of holdings further down: what is between them isn't read either.
      if (i < last && row.filter(Boolean).length > 2 && !row.some(x => /\d/.test(x))) { columns = null; continue; }
      const raw = line(row, columns, width);
      if (raw) all.push({ table: n, raw }); else skipped++;
    }
  });
  if (!headed) return trades ? { is: 'no', why: 'This looks like a list of trades or of what you sold. We need the holdings report, which says what you own now.' } : ask(tables);
  return finish(all, skipped);
}

/** Reads a table by the columns someone has named. */
export function readBy(table: Table, fields: (Field | null)[]): Reading {
  const columns: Columns = {};
  fields.forEach((f, i) => { if (f && columns[f] === undefined) columns[f] = i; });
  // Headings we didn't know: words where every number should be.
  const figures = (['qty', 'avg', 'invested', 'value'] as const).flatMap(f => (columns[f] === undefined ? [] : [columns[f]]));
  let from = 0;
  while (from < Math.min(table.length, 10) && figures.every(i => numberIn(table[from][i]) == null)) from++;
  const raws = table.slice(from < 10 ? from : 0).map(r => line(r, columns, fields.length));
  return finish(raws.flatMap(raw => (raw ? [{ table: 0, raw }] : [])), raws.filter(r => !r).length);
}

function finish(all: { table: number; raw: Raw }[], skipped: number): Reading {
  const seen = new Map<string, number>(), lines: Raw[] = [];
  let repeated = 0;
  for (const { table, raw } of all) {
    const key = [raw.isin ?? raw.symbol ?? raw.name, raw.qty, raw.avg, raw.invested].join('|'), first = seen.get(key);
    if (first !== undefined && first !== table) { repeated++; continue; }
    seen.set(key, table);
    lines.push(raw);
  }
  if (!lines.length) return { is: 'no', why: 'We found the headings but no holdings under them.' };
  return lines.length > MAX_LINES ? { is: 'no', why: TOO_MANY } : { is: 'read', read: { lines, skipped, repeated } };
}

const TOTAL = /^(grand |sub ?|net |overall )?totals?( value| amount| invested| holdings?)?:?$/i;

function line(row: string[], c: Columns, width: number): Raw | null {
  const text = (i: number | undefined) => { const t = i === undefined ? '' : (row[i] ?? '').replace(/^="?(.*?)"?$/, '$1').trim(); return t || undefined; };
  const code = text(c.isin)?.toUpperCase().replace(/\s/g, ''), isin = code && /^[A-Z0-9]{9,14}$/.test(code) ? code : undefined, symbol = text(c.symbol), name = text(c.name);
  const number = (f: Field) => (c[f] === undefined ? undefined : numberIn(row[c[f]]));
  const qty = number('qty'), avg = number('avg'), invested = number('invested'), value = number('value');
  if (!isin && !symbol && !name) return null;
  // A total has no price of its own. "Total Transport Systems" is a company, and so is its symbol, TOTAL.
  if (!isin && TOTAL.test(symbol ?? name ?? '') && (avg == null || qty == null)) return null;
  // A note under the table fills one cell.
  if (!(isin && ISIN.test(isin)) && qty == null && avg == null && invested == null && value == null && [qty, avg, invested, value].every(v => v !== null)) return null;
  if (qty === 0) return null;
  const pledged = c.part ? (c.pledges ?? []).reduce((a, i) => a + (numberIn(row[i]) ?? 0), 0) : 0;
  return {
    ...(isin && { isin }), ...(symbol && { symbol }), ...(name && { name }),
    ...(qty !== undefined && { qty }), ...(avg !== undefined && { avg }), ...(invested !== undefined && { invested }), ...(value !== undefined && { value }),
    ...(pledged > 0 && { pledged }), ...(row.length > width && { wide: true as const }),
  };
}

/** No headings we know: show the first lines and ask, with what the cells look like filled in as a start. */
function ask(tables: Table[]): Reading {
  const table = [...tables].sort((a, b) => b.length - a.length)[0] ?? [];
  const rows = table.filter(r => r.length > 1);
  if (!rows.length) return { is: 'no', why: 'We couldn’t find a table in this. Each holding needs a line of its own, with its name and how many you hold.' };
  const width = Math.max(...rows.map(r => r.length));
  const guess: (Field | null)[] = [], taken = new Set<Field>();
  for (let i = 0; i < width; i++) {
    const cells = rows.map(r => r[i] ?? '').filter(Boolean), most = (f: (x: string) => boolean) => cells.length > 0 && cells.filter(f).length > cells.length / 2;
    const looks: Field | null = most(x => ISIN.test(x.toUpperCase())) ? 'isin' : most(x => numberIn(x) != null) ? (!taken.has('qty') ? 'qty' : !taken.has('avg') ? 'avg' : null) : 'name';
    guess.push(looks && !taken.has(looks) ? looks : null);
    if (looks) taken.add(looks);
  }
  return { is: 'ask', sample: rows.slice(0, 4).map(r => Array.from({ length: width }, (_, i) => r[i] ?? '')), guess };
}

/** The rows `ask` took its sample from. */
export const askedTable = (tables: Table[]): Table => ([...tables].sort((a, b) => b.length - a.length)[0] ?? []).filter(r => r.length > 1);

// ── what each line is ───────────────────────────────────────────────────────

/** GET /directory. */
export interface Directory {
  companies: { symbol: string; name: string | null; isin: string | null }[];
  /** `isin` is the direct plan's; `regular` says whether its regular plan is known. */
  funds: { code: number; name: string; isin: string | null; regular: boolean; regular_isin: string | null }[];
  /** Symbols that stopped trading in the last few years and what they became. Missing from an older API. */
  old?: Became[];
  etfs?: { symbol: string; name: string; isin: string; was: string[] }[];
}
/** `was`: symbols an ETF had before, one of which the list may have it by. */
export type Choice = { kind: 'stock'; symbol: string; name: string } | { kind: 'etf'; symbol: string; name: string; was?: string[] } | { kind: 'fund'; code: number; name: string; plan: PlanKind };
export const choiceKey = (c: Choice): string => (c.kind === 'fund' ? `${c.code}-${c.plan}` : c.symbol);

export interface Line {
  id: number;
  label: string;    // as the file has it
  status: 'matched' | 'unsure' | 'missing';
  why: string;      // how it was matched, what we aren't sure of, or why it can't be found
  choices: Choice[];
  qty: number | null; avg: number | null; invested: number | null; value: number | null;
  /** How many there are in all is unclear: without and with the pledged ones. */ counts?: [number, number];

  /** Another option of the fund, whose units have another price: only the file's value can be used. */ byValue?: true;
}

type PlanWords = (text: string) => { words: string; plan: PlanKind | null };

const LEGAL = /\b(ltd|limited|lt|the|co|company|corp|corpn|corporation|inc)\b/g;
const words = (t: string) => t.toLowerCase().replace(/&/g, ' and ').replace(/['’.]/g, '').replace(/[^a-z0-9]+/g, ' ').trim();
const companyWords = (t: string) => words(t).replace(LEGAL, ' ').replace(/\s+/g, ' ').trim();
const fundWords = (t: string) => words(t.replace(/\bfund of funds?\b/gi, 'fof').replace(/\b(mid|small|large|flexi|multi)[\s-]+cap\b/gi, '$1cap')).replace(/\b(fund|scheme|growth|option|plan|the|gr|idcw|payout|reinvest\w*|dividend(?! yield))\b/g, ' ').replace(/\s+/g, ' ').trim();
const PAYS_OUT = /\bidcw\b|\bdividend\b(?!\s+yield)|\breinvest\w*|\bincome distribution\b/i;
const ETF = /\betfs?\b(?!\s*(fof|fund of))|bees\b/i;

const push = <K, V>(m: Map<K, V[]>, k: K, v: V) => { const had = m.get(k); if (had) had.push(v); else m.set(k, [v]); };
interface Word { choice: Choice; tokens: string[] }

/** An ETF's name as a key. Brokers write it in capitals or not, and some put the symbol where the name goes. */
const etfWords = (s: string) => s.toUpperCase().replace(/[^A-Z0-9&+]+/g, ' ').trim();

/** The directory, ready to look things up in. */
export interface Index { byIsin: Map<string, Choice>; issuer: Map<string, Choice[]>; symbol: Map<string, Choice>; company: Map<string, Choice[]>; fund: Map<string, Choice[]>; entries: Word[]; often: Map<string, number>; count: number; /** By old symbol, and by the ISIN and the name it had. */ old: Map<string, Became>; regular: Set<number>; /** By ISIN, by every symbol it has or had, and by its name. */ etf: Map<string, Choice>; etfs: Word[] }

export function indexOf(d: Directory): Index {
  const x: Index = { byIsin: new Map(), issuer: new Map(), symbol: new Map(), company: new Map(), fund: new Map(), entries: [], often: new Map(), count: 0, old: new Map(), regular: new Set(d.funds.filter(f => f.regular).map(f => f.code)), etf: new Map(), etfs: [] };
  const etfs = (d.etfs ?? []).map(e => ({ e, choice: { kind: 'etf', symbol: e.symbol, name: e.name, ...(e.was.length && { was: e.was }) } as Choice }));
  for (const now of [false, true]) for (const { e, choice } of etfs) for (const k of now ? [e.isin, e.symbol, etfWords(e.name)] : e.was) x.etf.set(k, choice);
  // Kept apart from the rest: a company's name that we don't know shouldn't bring up funds of its industry.
  x.etfs = etfs.map(({ e, choice }) => ({ choice, tokens: [...new Set(words(`${e.name} ${e.symbol}`).split(' ').filter(w => w && w !== 'etf'))] }));
  const enter = (choice: Choice, text: string) => {
    const tokens = [...new Set(text.split(' ').filter(Boolean))];
    x.entries.push({ choice, tokens });
    for (const t of tokens) x.often.set(t, (x.often.get(t) ?? 0) + 1);
  };
  for (const c of d.companies) {
    const choice: Choice = { kind: 'stock', symbol: c.symbol, name: c.name ?? c.symbol }, text = companyWords(choice.name);
    x.symbol.set(c.symbol, choice);
    push(x.company, text, choice);
    if (c.isin) { x.byIsin.set(c.isin, choice); if (c.isin.startsWith('INE')) push(x.issuer, c.isin.slice(0, 7), choice); }
    enter(choice, text);
  }
  for (const o of d.old ?? []) {
    if (x.symbol.has(o.symbol)) continue;
    x.old.set(o.symbol, o);
    if (o.isin && !x.byIsin.has(o.isin)) x.old.set(o.isin, o);
    const name = o.name ? companyWords(o.name) : '';
    if (name && !x.company.has(name)) x.old.set(name, o);
  }
  for (const f of d.funds) {
    const direct: Choice = { kind: 'fund', code: f.code, name: f.name, plan: 'direct' }, text = fundWords(f.name);
    push(x.fund, text, direct);
    if (f.isin) x.byIsin.set(f.isin, direct);
    if (f.regular_isin) x.byIsin.set(f.regular_isin, { ...direct, plan: 'regular' });
    enter(direct, text);
  }
  x.count = x.entries.length;
  return x;
}

/** Luhn's check, which every ISIN ends with: a mistyped or cut one fails it. */
export function realIsin(isin: string): boolean {
  if (!ISIN.test(isin)) return false;
  let sum = 0;
  [...[...isin].map(c => parseInt(c, 36)).join('')].reverse().forEach((c, i) => { const n = Number(c) * (i % 2 ? 2 : 1); sum += n > 9 ? n - 9 : n; });
  return sum % 10 === 0;
}

/** The nearest names, closest first. A rare word says more than "India" or "Industries". */
function nearest(x: Index, text: string, kind: Choice['kind'] | null, limit: number, least: number): Choice[] {
  const mine = [...new Set(text.split(' ').filter(Boolean))];
  if (!mine.length) return [];
  const weight = (t: string) => Math.log(1 + x.count / (x.often.get(t) ?? 1));
  // A short form such as "Consultanc" or "Serv" weighs as the word it starts.
  const same = (a: string, b: string) => a === b || (Math.min(a.length, b.length) >= 3 && (a.startsWith(b) || b.startsWith(a)));
  const found: { choice: Choice; score: number }[] = [];
  for (const e of kind === 'etf' ? x.etfs : x.entries) {
    if (kind && e.choice.kind !== kind) continue;
    let hit = 0, all = 0;
    for (const t of e.tokens) { const w = weight(t); all += w; if (mine.some(m => same(m, t))) hit += w; }
    if (!hit) continue;
    const missed = mine.filter(m => !e.tokens.some(t => same(m, t))).reduce((a, m) => a + Math.min(weight(m), 6), 0);
    const score = hit / (all + missed);
    if (score >= least) found.push({ choice: e.choice, score });
  }
  return found.sort((a, b) => b.score - a.score).slice(0, limit).map(f => f.choice);
}

const bothPlans = (x: Index, cs: Choice[]): Choice[] => cs.flatMap(c => (c.kind === 'fund' && x.regular.has(c.code) ? [{ ...c, plan: 'direct' as const }, { ...c, plan: 'regular' as const }] : [c]));

/** The companies with a page that an old symbol, ISIN or name became. */
const now = (x: Index, o: Became | undefined): Choice[] => (o?.into ?? []).flatMap(c => x.symbol.get(c.symbol) ?? []);

/** Someone's own search, in the list the browser holds. */
export function find(x: Index, text: string, planWords: PlanWords): Choice[] {
  const symbol = x.symbol.get(text.trim().toUpperCase()), { words: said, plan } = planWords(text);
  const near = nearest(x, companyWords(text), 'stock', 5, 0.2), funds = bothPlans(x, nearest(x, fundWords(said), 'fund', 4, 0.2)).filter(c => c.kind !== 'fund' || !plan || c.plan === plan);
  const looksFund = /\bfund\b/i.test(text) || (!near.length && !symbol);
  const etf = x.etf.get(text.trim().toUpperCase()), etfs = etf ? [etf] : nearest(x, words(text.replace(/\betfs?\b/gi, ' ')), 'etf', 3, ETF.test(text) ? 0.15 : 0.3);
  if (etf || ETF.test(text)) return [...etfs, ...(symbol ? [symbol] : [])].slice(0, 8);
  const all = [...(symbol ? [symbol] : now(x, x.old.get(text.trim().toUpperCase()) ?? x.old.get(companyWords(text)))), ...(looksFund ? [...funds, ...near] : [...near, ...funds]).slice(0, etfs.length ? 5 : 8), ...etfs];
  return all.filter((c, i) => all.findIndex(o => choiceKey(o) === choiceKey(c)) === i).slice(0, 8);
}

const cleanSymbol = (s: string) => s.toUpperCase().replace(/^(NSE|BSE)\s*:\s*/, '').replace(/[-\s](EQ|BE|BZ|SM|ST)$/, '').replace(/\.(NS|BO)$/, '').replace(/[*#]+$/, '').trim();

/** Works out what each line is. `planWords` is lib/regular.ts's: it reads the plan out of a fund's name. */
export function matchLines(raws: Raw[], x: Index, planWords: PlanWords): Line[] {
  return raws.map((r, id) => {
    const said = (r.name ?? r.symbol ?? r.isin)!;
    const base = { id, label: said, qty: r.qty ?? null, avg: r.avg != null && r.avg > 0 ? r.avg : null, invested: r.invested != null && r.invested > 0 ? r.invested : null, value: r.value != null && r.value > 0 ? r.value : null };
    const say = (status: Line['status'], why: string, choices: Choice[] = [], more: Partial<Line> = {}): Line => ({ ...base, status, why, choices, ...more });

    if (r.wide) return say('missing', 'This line has more values than there are headings, so we can’t tell which is which. A comma inside a number can do that.', [], { qty: null, avg: null, invested: null, value: null });
    if (r.qty === null || (r.qty ?? 0) < 0) return say('missing', 'We can’t read how many you hold on this line.');
    const m = identify(r, x, planWords);
    if (m.status === 'missing') return say('missing', m.why);

    // Units of an ETF are held in a demat account as shares are.
    const stock = m.choices.every(c => c.kind !== 'fund'), what = m.choices.every(c => c.kind === 'etf') ? 'units' : 'shares';
    if (stock && r.qty === undefined) return say('missing', `This line doesn’t say how many ${what} you hold.`);
    if (stock && !Number.isInteger(r.qty)) return say('missing', `It says ${r.qty} ${what}, and ${what === 'units' ? 'units of an ETF' : what} come in whole numbers.`);
    if (!stock && !r.qty && !base.value) return say('missing', 'This line doesn’t say how many units you hold or what they are worth.');
    if (m.byValue && !base.value) return say('missing', 'It is the option that pays out dividends (IDCW). We only have unit values for growth options, and the file doesn’t say what this is worth.');

    const more: Partial<Line> = { ...(m.byValue && { byValue: true as const }) };
    if (r.pledged && r.qty) { more.counts = [r.qty, r.qty + r.pledged]; more.qty = null; }
    const worked = r.qty && base.avg ? r.qty * base.avg : null;
    if (worked && base.invested && !r.pledged && Math.abs(worked - base.invested) > Math.max(5, base.invested * 0.03)) {
      const rs = (v: number) => `₹${Math.round(v).toLocaleString('en-IN')}`;
      return say('unsure', `The figures don’t agree: ${r.qty!.toLocaleString('en-IN')} at the average price comes to ${rs(worked)}, and the file says ${rs(base.invested)} was put in. Check them before you choose.`, m.choices, more);
    }
    return say(m.status, m.why, m.choices, more);
  });
}

interface Found { status: Line['status']; why: string; choices: Choice[]; byValue?: true }

function identify(r: Raw, x: Index, planWords: PlanWords): Found {
  const no = (why: string): Found => ({ status: 'missing', why, choices: [] });
  const yes = (why: string, c: Choice): Found => ({ status: 'matched', why, choices: [c] });
  const which = (why: string, choices: Choice[], byValue?: true): Found => ({ status: 'unsure', why, choices, ...(byValue && { byValue }) });

  const text = [r.name, r.symbol].filter(Boolean).join(' ');
  const symbol = r.symbol ? cleanSymbol(r.symbol) : undefined, listed = symbol ? x.symbol.get(symbol) : undefined;
  const good = r.isin && realIsin(r.isin) ? r.isin : undefined, byIsin = good ? x.byIsin.get(good) : undefined;
  const gone = listed ? undefined : (symbol && x.old.get(symbol)) || (good && !byIsin && x.old.get(good)) || (!good && r.name && x.old.get(companyWords(r.name))) || undefined, became = now(x, gone);
  if (gone && gone.what !== 'renamed') {
    // The file is from before it happened, and how many of the new shares were given for each old one isn't in our data.
    const into = gone.into.map(c => `${c.name} (${c.symbol})`).join(' and ');
    if (gone.what === 'merged') return no(`${gone.name ?? gone.symbol} merged into ${into || 'another company'}, so these shares were exchanged for that company’s. ${into ? 'Add it with the number your demat account shows now' : 'Your demat account shows what you hold now'}, or bring in a newer file.`);
    if (became.length) return which(`${gone.name ?? gone.symbol} split up after this file’s symbol was last used, and is ${into} now. Your demat account shows what you hold of each, so a newer file is surer. If you choose one here, check the number and the average price.`, became);
  }
  const bySymbol = listed ?? became[0];
  if (byIsin) {
    if (byIsin.kind === 'stock' && bySymbol?.kind === 'stock' && bySymbol.symbol !== byIsin.symbol) return which('Its ISIN and its symbol belong to two different companies.', [byIsin, bySymbol]);
    return yes('Matched by its ISIN', byIsin);
  }
  if (good && !good.startsWith('INF')) {
    if (good.startsWith('IN0')) return no('This is a government bond or gold bond. The check-up covers shares and mutual funds only.');
    if (good.startsWith('INE') && good.slice(7, 9) !== '01') return no('By its ISIN this isn’t an ordinary share: it may be a bond, a preference share or a right to buy more shares.');
    const family = x.issuer.get(good.slice(0, 7));
    if (family) return which('It has an older ISIN of this company. That happens after a split, so check that the number of shares and the average price are today’s.', family);
    if (bySymbol) return which('Its symbol fits this company, but its ISIN doesn’t.', [bySymbol]);
    return no('No company on NSE that we cover has this ISIN. It may trade only on BSE, or have merged, been renamed or left the exchange.');
  }

  const etf = (good && x.etf.get(good)) || (symbol && !listed && x.etf.get(symbol)) || (!good && !listed && r.name && !x.symbol.has(etfWords(r.name)) && x.etf.get(etfWords(r.name))) || undefined;
  if (etf) {
    const typed = r.isin && !good;
    return typed ? which('Its ISIN has a mistake in it. The rest fits this ETF.', [etf]) : yes(good && x.etf.get(good) ? 'Matched by its ISIN' : symbol && x.etf.get(symbol) ? (etf.kind === 'etf' && etf.symbol !== symbol ? `Matched by its old symbol, ${symbol}` : 'Matched by its NSE symbol') : 'Matched by its full name', etf);
  }

  const { words: name, plan } = planWords(r.name ?? r.symbol ?? '');
  const fundLike = !!good || /\b(fund|scheme|fof|elss|idcw)\b/i.test(text) || (plan !== null && /\bplan\b/i.test(text));
  const typo = r.isin && !good ? 'Its ISIN has a mistake in it. ' : '';
  if (ETF.test(text) || (symbol && /(BEES|ETF)$/.test(symbol))) {
    const exact = x.fund.get(fundWords(name));
    const near = exact ? [] : nearest(x, words(name.replace(/\betfs?\b/gi, ' ')), 'etf', 3, 0.45);
    if (near.length) return which(`${good ? 'We don’t have an ETF with this ISIN. An ETF gets a new one when its units are split, so check that the number of units and the average price are today’s.' : 'Not an exact name.'} It is close to ${near.length === 1 ? 'this one' : 'these'}.`, near);
    if (!exact) return no('This looks like an exchange-traded fund (ETF), but not one that we have. It may have closed, or trade only on BSE.');
  }
  if (/^SGB/i.test(symbol ?? '') || /\bsovereign gold bond/i.test(text)) return no('This is a gold bond. The check-up covers shares and mutual funds only.');

  if (!fundLike) {
    if (bySymbol) return typo ? which(`${typo}Its symbol fits this company.`, [bySymbol]) : yes(listed ? 'Matched by its NSE symbol' : `Matched by its old symbol, ${gone!.symbol}`, bySymbol);
    if (symbol && /^\d{6}$/.test(symbol) && !r.name) return no('This is a BSE number. We look companies up by NSE symbol, ISIN or name.');
    const said = companyWords(r.name ?? r.symbol ?? ''), same = said ? x.company.get(said) : undefined;
    if (same?.length === 1 && !typo) return yes('Matched by its full name', same[0]);
    if (same) return which(typo ? `${typo}Its name fits this company.` : 'More than one share has this name.', same);
    const first = x.symbol.get(cleanSymbol((r.name ?? r.symbol ?? '').split(' ')[0]));
    const near = nearest(x, said, null, 4, 0.35), all = [...(first ? [first] : []), ...near.filter(c => c !== first)].slice(0, 4);
    if (all.length) return which(`${typo}Not an exact name, but close to ${all.length === 1 ? 'this one' : 'these'}.`, bothPlans(x, all));
    return no(`${typo}No company on NSE or fund that we cover has a name or symbol like this. It may trade only on BSE, or have been renamed.`);
  }

  const paysOut = PAYS_OUT.test(text), same = x.fund.get(fundWords(name));
  if (same && !typo && !good && !paysOut && same.length === 1 && plan && (plan === 'direct' || same.every(c => c.kind === 'fund' && x.regular.has(c.code)))) {
    return yes(`Matched by its full name, ${plan} plan`, { ...same[0], plan } as Choice);
  }
  const near = (same ?? nearest(x, fundWords(name), 'fund', 3, 0.5)).slice(0, 3);
  const choices = bothPlans(x, near).filter(c => c.kind !== 'fund' || !plan || c.plan === plan);
  if (!choices.length) return no(`${typo}We don’t have this fund. It may have closed, merged or been renamed, or be a kind we don’t cover.`);
  if (paysOut) return which('This looks like the option that pays out dividends (IDCW). We only have unit values for the growth option, so it would be counted at the value in your file, and that won’t change with the market.', choices, true);
  if (good) return which('We don’t have this exact plan or option. If it is one of these, choose it. If your statement says IDCW or dividend, leave it out.', choices);
  if (same && !plan) return which('The file doesn’t say whether yours is the direct or the regular plan. Your statement does.', choices);
  return which(`${typo}Not an exact name, but close to ${choices.length === 1 ? 'this one' : 'these'}.`, choices);
}

// ── what goes into the list ─────────────────────────────────────────────────

/** What someone has settled about a line. `choice: null` leaves it out. */
export interface Answer { choice?: Choice | null; qty?: number; cost?: number | null }
export type Item =
  | { kind: 'stock'; symbol: string; name: string; qty: number; avg: number }
  | { kind: 'etf'; symbol: string; name: string; qty: number; avg: number; was?: string[] }
  | { kind: 'fund'; code: number; name: string; plan?: 'regular'; units: number | null; value: number | null; invested: number };
export type Want = 'choice' | 'count' | 'cost';

/** The choice for a line: theirs, or the one we are sure of. */
export const chosen = (l: Line, a: Answer | undefined): Choice | null | undefined => (a?.choice !== undefined ? a.choice : l.status === 'matched' ? l.choices[0] : undefined);

/** A line as a holding, or what it still wants before it can be one. Neither, when it is left out. */
export function settle(l: Line, a: Answer | undefined): { item?: Item; want?: Want } {
  const c = chosen(l, a);
  if (c === null) return {};
  if (!c) return l.status === 'missing' ? {} : { want: 'choice' };
  const qty = l.counts ? a?.qty ?? null : l.qty;
  if (l.counts && qty === null) return { want: 'count' };
  const r4 = (v: number) => Math.round(v * 1e4) / 1e4;
  if (c.kind !== 'fund') {
    if (!qty || !Number.isInteger(qty)) return {};
    const avg = l.avg ?? (l.invested !== null ? l.invested / qty : a?.cost ?? null);
    return avg !== null && avg >= 0.01 ? { item: { ...c, qty, avg: r4(avg) } } : { want: 'cost' };
  }
  const units = l.byValue ? null : qty, value = units === null ? l.value : null;
  if (units === null && value === null) return {};
  const invested = l.invested ?? (qty !== null && l.avg !== null ? qty * l.avg : a?.cost ?? null);
  return invested !== null ? { item: { kind: 'fund', code: c.code, name: c.name, ...(c.plan === 'regular' && { plan: c.plan }), units, value, invested: Math.round(invested * 100) / 100 } } : { want: 'cost' };
}

/** A line can be placed by hand only if it says how many, or for a fund what it is worth. */
export const canPlace = (l: Line): boolean => (l.qty !== null && l.qty > 0) || l.counts !== undefined || l.value !== null;
