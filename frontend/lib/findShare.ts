// Which companies a pasted tip names (/tip-check). It searches a list the browser already has, so the message goes nowhere.
// It never settles a doubt by itself: an exact symbol or name is "sure", anything else is a question with choices.
// Pure functions with only type imports, tested in lib/findShare.test.ts. The message comes in as lib/tipMessage.ts's plain().
import type { ShareNames } from './api';
import type { Plain } from './tipMessage';

export interface Listed { symbol: string; name: string; /** On NSE's board for small firms: we have a few figures and no page. */ sme?: true; /** An exchange-traded fund, not a company. */ etf?: true }
/** `words` are the message's own, `from` is where they begin in it. */
export interface Named { share: Listed; words: string; from: number; /** The symbol it had before, when that is what was written. */ was: string | null; /** It was another company, which merged into this one. */ merged?: true }
export interface Unclear { words: string; from: number; choices: Listed[]; /** More fit than are shown. */ more: boolean; /** One company that split into these. */ split?: true }
export interface Shares {
  sure: Named[]; ask: Unclear[];
  /** On NSE's board for small firms, named as surely as those in `sure`. */ sme: { share: Listed; words: string; from: number }[];
  etfs: { share: Listed; words: string; from: number }[]; /** It says "ETF" and not which one. */ etf: boolean;
  /** Written like a company's name, but on none of our lists. */ missing: string[];
  /** The number BSE gives a share, when the message has one. We have no data from BSE, so it is only shown back. */ bse: string | null;
}

// ── words that are also names ───────────────────────────────────────────────

/** Ordinary English and Hindi words, first names and market words that are also a symbol or how a company's name begins.
 *  They count as a company only where a company has to be: "buy TITAN", "OIL target 500". */
const COMMON = new Set(`
premium member members career one krishna sun sigma arrow om central the gandhi global bank oracle indian sharda swan eco radhika advit tips multi expert glass housing pace travel euro steel deepa modi hind genus india union
bright garden latent orbit summit swaraj force quality wealth asian hero jyoti life long care coal dynamic prudent bharat robust premier venus aastha action ashoka crown fusion ganesh gayatri just shah sai thomas
master power advance black lincoln silver solar shankar asset can dollar flair jai man lords galaxy deep mangal network orient supreme time triveni vision home every evergreen clean modern info pioneer plaza pyramid happy
new general gateway page par prakash pearl star regal royal united natural crystal diamond fine century beta credo sky city globe laser campus data capital park share spr va universal updater tiger win now next only focus
total take best music country valor foods value media trident state scan control medico magnum popular legacy link zodiac hotel air future heads emerald maan smart lotus speed fast last trust target safe money health
golden gold grand essential energy generic quick fresh green white blue red orange real deal rich fortune wonder ion eye wheel wheels apex alpha alpa omega delta nova prime metro pacific eastern western north south east west
national international classic standard perfect excel ideal unity oriental ace aki avg bang bi bil crest cub cupid den emil gna growth ice iris lal linc max mic mol nh oil omni paras pnc primo priti race rain rana rsl sab
sakar sail sci sis sil smt sona sonal sumit til usk uno veto vital wel gopal ganga annapurna reliable retail priority signature mittal dolphin empower monarch elevate hexagon lovable marathon harsha safari spectrum
stallion rainbow corona fractal prestige signpost accuracy celebrity bse nse mcx cdsl nsdl cams sebi ina inh groww idea yes no not and for with this that you your our we us are was will all any amal anand anant andhra anjani
anup arvind birla kapoor patel rama raj ravi rajesh dilip vijay vijaya sanjay sunil suraj surya sri shri shree lakshmi laxmi mahesh mukesh nandan navin nila priya rishabh shanti shiva sudarshan sunita uma usha varun vikas vikram vishal vishnu
bombay madras mysore gujarat punjab delhi mumbai kolkata chennai goa kerala assam bengal cochin insurance corporation company limited finance financial trading services service industries products technologies infra
free team tech plastic paper sugar cement foundation family friends group member members view views note today tomorrow morning evening good great love super ultra mega mini big small high low top up down on off in out
dam dish easy even first five food fund funds gem get give go going got green has have help here hold how if into is it its join keep know let level like list live look lot make many market may me mean media month more most
much must my name near need news number of off ok old open or order other over own paid pay plan please point price profit put read results return right risk run sale same save say sell send set shop show since site so some
soon source start still stock stop such sure than thank them then there these they thing think till title together touch trade try turn two under use very wait want watch way week well went what when where which who why wish
work world year aap aaj abhi acha agar aur bahut bhai bhi bolo dil din do ek gaya ghar hai hain ho hoga hum isme jo kaam kab kal kar karo ke khud ki kiya ko koi kya le lekin lelo liya lo log mat me mein mera mil mujhe na
nahi ne ok pakka pakki worth hi te pe phir raha rakho sab sahi se sir tak toh tum wala wale wo yaar yeh zyada subah shaam jaldi paisa rupee rupees bata
`.trim().split(/\s+/));

/** Symbols that are ordinary words, but far more often the company once written in capitals or named with a price. */
const STRONG = new Set(['sail', 'oil', 'titan', 'trent', 'idea', 'hal', 'bel']);

/** "Idea 12 se 30 jayega". */
const PRICED = /^ \d[\d,.]{0,9} (?:se|ka|pe|par|me|tak|jayega|jaega|cross)(?![a-z])/;

/** Short forms people use, and names the list has in another way. More than one symbol is a question. */
const SHORT: Record<string, string[]> = {
  sbi: ['SBIN'], 'state bank': ['SBIN'], ril: ['RELIANCE'], reliance: ['RELIANCE'], hul: ['HINDUNILVR'], bob: ['BANKBARODA'], boi: ['BANKINDIA'], lic: ['LICI'], hpcl: ['HINDPETRO'], iocl: ['IOC'], 'indian oil': ['IOC'], airtel: ['BHARTIARTL'],
  'm and m': ['M&M'], 'l and t': ['LT'], 'l t': ['LT'], 'tata motors': ['TMCV', 'TMPV'], 'tata motor': ['TMCV', 'TMPV'], vedanta: ['VEDL', 'VAML'], jio: ['JIOFIN', 'JPL'], 'jio finance': ['JIOFIN'], hdfc: ['HDFCBANK', 'HDFCLIFE', 'HDFCAMC'],
  icici: ['ICICIBANK', 'ICICIGI', 'ICICIAMC'], axis: ['AXISBANK'], kotak: ['KOTAKBANK'], ltimindtree: ['LTM'], ltimindree: ['LTM'], policybazaar: ['POLICYBZR'], 'policy bazaar': ['POLICYBZR'], 'd mart': ['DMART'], vodafone: ['IDEA'], 'vodafone idea': ['IDEA'], vi: ['IDEA'],
  mahindra: ['M&M', 'TECHM', 'M&MFIN'], 'adani ent': ['ADANIENT'], 'adani port': ['ADANIPORTS'], rec: ['RECLTD'], 'dr reddy': ['DRREDDY'], 'dr reddys': ['DRREDDY'], nykaa: ['NYKAA'], paytm: ['PAYTM'], 'indian railway finance': ['IRFC'], 'rail vikas': ['RVNL'],
  'रिलायंस': ['RELIANCE'], 'टाटा मोटर्स': ['TMCV', 'TMPV'], 'टाटा मोटर': ['TMCV', 'TMPV'], 'टाटा स्टील': ['TATASTEEL'], 'टाटा पावर': ['TATAPOWER'], 'टीसीएस': ['TCS'], 'इन्फोसिस': ['INFY'], 'इंफोसिस': ['INFY'], 'एसबीआई': ['SBIN'], 'स्टेट बैंक': ['SBIN'],
  'एचडीएफसी बैंक': ['HDFCBANK'], 'एचडीएफसी': ['HDFCBANK', 'HDFCLIFE', 'HDFCAMC'], 'आईसीआईसीआई बैंक': ['ICICIBANK'], 'आईसीआईसीआई': ['ICICIBANK', 'ICICIGI', 'ICICIAMC'], 'आईटीसी': ['ITC'], 'सुजलॉन': ['SUZLON'], 'सुजलोन': ['SUZLON'], 'यस बैंक': ['YESBANK'],
  'अडानी पावर': ['ADANIPOWER'], 'अडानी पोर्ट': ['ADANIPORTS'], 'अडानी पोर्ट्स': ['ADANIPORTS'], 'अडानी ग्रीन': ['ADANIGREEN'], 'अडानी': ['ADANIPORTS', 'ADANIPOWER', 'ADANIENT', 'ADANIGREEN', 'ADANIENSOL'], 'विप्रो': ['WIPRO'], 'पीएनबी': ['PNB'], 'एचएएल': ['HAL'], 'बीईएल': ['BEL'],
  'भेल': ['BHEL'], 'आईआरएफसी': ['IRFC'], 'आरवीएनएल': ['RVNL'], 'एनटीपीसी': ['NTPC'], 'ओएनजीसी': ['ONGC'], 'कोल इंडिया': ['COALINDIA'], 'मारुति': ['MARUTI'], 'महिंद्रा': ['M&M', 'TECHM', 'M&MFIN'], 'एयरटेल': ['BHARTIARTL'], 'बजाज फाइनेंस': ['BAJFINANCE'],
  'बजाज': ['BAJFINANCE', 'BAJAJFINSV', 'BAJAJ-AUTO', 'BAJAJHLDNG', 'BAJAJHFL'], 'जियो': ['JIOFIN', 'JPL'], 'वोडाफोन': ['IDEA'], 'जोमैटो': ['ETERNAL'], 'एक्सिस बैंक': ['AXISBANK'], 'कोटक': ['KOTAKBANK'], 'टाइटन': ['TITAN'], 'एलआईसी': ['LICI'], 'वेदांता': ['VEDL', 'VAML'], 'पेटीएम': ['PAYTM'],
  'रिलायंस पावर': ['RPOWER'], 'एनएचपीसी': ['NHPC'], 'एसजेवीएन': ['SJVN'], 'पावर ग्रिड': ['POWERGRID'], 'भारती एयरटेल': ['BHARTIARTL'], 'जियो फाइनेंस': ['JIOFIN'], 'जियो फाइनेंशियल': ['JIOFIN'], 'वोडाफोन आइडिया': ['IDEA'], 'आइडिया': ['IDEA'], 'अशोक लेलैंड': ['ASHOKLEY'], 'टाटा पॉवर': ['TATAPOWER'], 'टाटा केमिकल्स': ['TATACHEM'], 'टाटा कंज्यूमर': ['TATACONSUM'], 'हिंदुस्तान यूनिलीवर': ['HINDUNILVR'], 'एशियन पेंट्स': ['ASIANPAINT'], 'बैंक ऑफ बडौदा': ['BANKBARODA'], 'केनरा बैंक': ['CANBK'], 'कोटक बैंक': ['KOTAKBANK'], 'सन फार्मा': ['SUNPHARMA'], 'डिक्सन': ['DIXON'], 'ट्रेंट': ['TRENT'], 'इंडिगो': ['INDIGO'], 'अदानी पावर': ['ADANIPOWER'], 'अदानी पोर्ट': ['ADANIPORTS'], 'अदानी ग्रीन': ['ADANIGREEN'], 'एनबीसीसी': ['NBCC'], 'आईओसी': ['IOC'], 'इरेडा': ['IREDA'], 'जियो फिन': ['JIOFIN'], 'jio fin': ['JIOFIN'], 'voda idea': ['IDEA'], 'ऐक्सिस बैंक': ['AXISBANK'], 'इन्फी': ['INFY'], 'बीपीसीएल': ['BPCL'], 'एचपीसीएल': ['HINDPETRO'],
  'अदानी': ['ADANIPORTS', 'ADANIPOWER', 'ADANIENT', 'ADANIGREEN', 'ADANIENSOL'], 'अडाणी': ['ADANIPORTS', 'ADANIPOWER', 'ADANIENT', 'ADANIGREEN', 'ADANIENSOL'],
};

// ── the list, ready to search ───────────────────────────────────────────────

const flat = (s: string) => s.normalize('NFKD').replace(/[\u0300-\u036f\u093c]/g, '').toLowerCase().replace(/[’']/g, '');
const TOKEN = /[a-z0-9&\u0900-\u097f]+/g;
const tokens = (s: string) => (flat(s).match(TOKEN) ?? []).filter(w => w !== '&' && w !== 'and');
const ENDINGS = new Set(['limited', 'ltd', 'corporation', 'corp', 'company', 'co', 'india']);

/** `exact`: the whole symbol or name, not only how it begins. `small`: shares on the SME board. */
type Hit = { sure: boolean; symbols: string[]; small?: Listed[]; exact?: boolean; was?: string; merged?: true; split?: true };
export interface Index { by: Map<string, Listed>; rank: Map<string, number>; symbols: Map<string, string>; was: Map<string, string>; /** Symbols and names of companies that split up or merged. */ old: Map<string, { what: string; into: string[] }>; full: Map<string, string[]>; starts: Map<string, string[]>; near: Map<string, string[]>; /** By symbol, by an earlier one, and by name without the words every ETF's has. */ etf: { symbols: Map<string, Listed>; names: Map<string, Listed[]> }; sme: { by: Map<string, Listed>; /** Symbols and whole names, flat. */ exact: Map<string, string[]>; starts: Map<string, string[]> } }

const BIG = 300;      // the largest companies: their names are taken at their word
const NEARBY = 1200;  // how many companies a misspelling is compared with

export function buildIndex(list: ShareNames): Index {
  const x: Index = { by: new Map(), rank: new Map(), symbols: new Map(), was: new Map(), old: new Map(), full: new Map(), starts: new Map(), near: new Map(), etf: { symbols: new Map(), names: new Map() }, sme: { by: new Map(), exact: new Map(), starts: new Map() } };
  const push = (m: Map<string, string[]>, k: string, s: string) => { const had = m.get(k); if (!had) m.set(k, [s]); else if (!had.includes(s)) had.push(s); };
  list.names.forEach(([symbol, name], i) => {
    x.by.set(symbol, { symbol, name });
    x.rank.set(symbol, i);
    const low = flat(symbol), joined = low.replace(/[^a-z0-9&]/g, '');
    x.symbols.set(low.replace(/-/g, ' '), symbol);
    x.symbols.set(joined, symbol);
    const parts = tokens(name);
    if (parts[0] === 'the') parts.shift();
    while (parts.length > 1 && /^(?:limited|ltd)$/.test(parts[parts.length - 1])) parts.pop();
    push(x.full, parts.join(' '), symbol);
    for (let n = 1; n <= Math.min(5, parts.length); n++) push(x.starts, parts.slice(0, n).join(' '), symbol);
    const core = [...parts];
    while (core.length > 1 && ENDINGS.has(core[core.length - 1])) core.pop();
    if (core.length < parts.length) push(x.full, core.join(' '), symbol);
    if (i < NEARBY) for (const w of new Set([joined, parts[0]])) if (w.length >= 5 && /^[a-z]+$/.test(w) && !COMMON.has(w)) push(x.near, w, symbol);
  });
  for (const [old, now] of Object.entries(list.was)) x.was.set(flat(old), now);
  for (const o of list.old ?? []) {
    const into = o.into.map(c => c.symbol).filter(s => x.by.has(s)), end = { what: o.what, into };
    if (!into.length) continue;
    x.old.set(flat(o.symbol), end);
    const name = tokens(o.name ?? '').filter(w => w !== 'limited' && w !== 'ltd').join(' ');
    if (name.includes(' ') && !x.full.has(name)) x.old.set(name, end); // today's company of that name comes first
  }
  for (const now of [false, true]) for (const [symbol, name, was] of list.etfs ?? []) { // today's symbols last, so that they win
    const e: Listed = { symbol, name, etf: true };
    for (const s of now ? [symbol] : was) if (!x.symbols.has(flat(s))) x.etf.symbols.set(flat(s), e);
    const core = tokens(name).filter(w => !IN_EVERY_ETF.has(w)).join('');
    if (now && !/^(?:gold|silver|bank)?$/.test(core)) x.etf.names.set(core, [...(x.etf.names.get(core) ?? []), e]);
  }
  for (const [symbol, name] of list.sme) {
    x.sme.by.set(symbol, { symbol, name: name ?? symbol, sme: true });
    push(x.sme.exact, flat(symbol).replace(/[^a-z0-9&]/g, ''), symbol);
    const parts = tokens(name ?? '').filter(w => w !== 'limited' && w !== 'ltd');
    if (!parts.length) continue;
    push(x.sme.exact, parts.join(' '), symbol);
    push(x.sme.exact, parts.join(' ').replace(/\b([a-z]) (?=[a-z]\b)/g, '$1'), symbol); // plain() writes "C K K" as "ckk"
    for (let n = 1; n < Math.min(6, parts.length); n++) push(x.sme.starts, parts.slice(0, n).join(' '), symbol);
  }
  return x;
}

// ── exchange-traded funds ───────────────────────────────────────────────────

/** In the name of most ETFs, or left out when people write one. */
const IN_EVERY_ETF = new Set('etf etfs fund and exchange traded india mutual prudential bees growth the'.split(' '));
/** Symbols that are ordinary words. They mean the ETF only beside the word itself: "ALPHA" and "IT" alone don't. */
const PLAIN_SYMBOLS = new Set('alpha it silver metal energy defence tech value healthy healthcare infra cons consumer dividend liquid chemical internet midcap smallcap multicap midsmall momentum lowvol quality esg mnc bfsi ev spice psubank pvtbank cemnt'.split(' '));
const BROAD = /^(?:top|mom|mid|msci|n|m)?\d+$/;

/** ETFs a message names, by symbol ("NIFTYBEES", "nifty bees") or by name with "ETF" in or beside it ("HDFC Gold ETF"). Where they stand is
 *  blanked for the search for companies, or "HDFC Gold ETF" would be about HDFC Bank. */
function findEtfs(p: Plain, ws: Word[], x: Index): { found: Shares['etfs']; taken: Set<number>; unnamed: boolean } {
  const found: Shares['etfs'] = [], taken = new Set<number>(), isEtf = (i: number) => /^etfs?$/.test(ws[i]?.w ?? '');
  /** "(60:40)" and "FANG+" are part of a name. */
  const tied = (i: number) => !!ws[i] && /^[ .&():+/,-]{0,4}$/.test(p.text.slice(ws[i - 1].to, ws[i].from));
  const add = (e: Listed, i: number, j: number) => {
    for (let k = i; k < j; k++) taken.add(k);
    if (!found.some(f => f.share.symbol === e.symbol)) found.push({ share: e, words: p.original.slice(p.at[ws[i].from], (p.at[ws[j - 1].to - 1] ?? 0) + 1).replace(/\s+/g, ' '), from: p.at[ws[i].from] });
  };
  for (let i = 0; i < ws.length; i++) {
    // the longest name with "ETF" inside it or right after it
    let best = 0, which: Listed[] | undefined, name = '', says = false;
    for (let j = i; j < Math.min(ws.length, i + 20) && (j === i || tied(j)); j++) {
      if (!IN_EVERY_ETF.has(ws[j].w)) name += ws[j].w;
      says ||= isEtf(j) || ws[j].w === 'bees' || (ws[j].w === 'traded' && ws[j - 1]?.w === 'exchange');
      const e = name && ws[j].w !== 'and' ? x.etf.names.get(name) : undefined, after = tied(j + 1) && isEtf(j + 1);
      if (e && (says || after)) { which = e; best = j + (after && !says ? 2 : 1); }
    }
    if (which) { for (const e of which) add(e, i, best); i = best - 1; continue; }
    const one = x.etf.symbols.get(ws[i].w), two = ws[i + 1]?.tied && ws[i + 1].w === 'bees' ? x.etf.symbols.get(ws[i].w + ws[i + 1].w) : undefined;
    if (two) { add(two, i, i + 2); i++; } else if (one && !PLAIN_SYMBOLS.has(ws[i].w) && !(BROAD.test(ws[i].w) && !ws[i].caps) && !COMMON.has(ws[i].w)) add(one, i, i + 1);
  }
  return { found, taken, unnamed: !found.length && ws.some((w, i) => isEtf(i) || /bees$/.test(w.w)) };
}

/** Whether two words are a slip apart: a letter wrong, missing, extra or swapped with its neighbour. Two slips from eight letters on. */
export function close(a: string, b: string): boolean {
  const most = Math.min(a.length, b.length) >= 8 ? 2 : 1;
  if (a === b) return true;
  if (a[0] !== b[0] || Math.abs(a.length - b.length) > most) return false;
  let before: number[] = [], last = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i++) {
    const row = [i];
    for (let j = 1; j <= b.length; j++) {
      row[j] = Math.min(last[j] + 1, row[j - 1] + 1, last[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
      if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) row[j] = Math.min(row[j], before[j - 2] + 1);
    }
    before = last; last = row;
  }
  return last[b.length] <= most;
}

// ── reading the message ─────────────────────────────────────────────────────

interface Word { w: string; from: number; to: number; /** As typed: all capitals, or a capital first. */ caps: boolean; capital: boolean; /** Joined to the word before by nothing but a space or a hyphen. */ tied: boolean }
const BUY = new Set('buy buying sell selling add accumulate hold entry kharido kharidna kharidlo invest in on share shares stock stocks scrip name symbol nse खरीदें खरीदो शेयर'.split(' '));
const VERB = new Set('buy buying sell accumulate kharido kharidna kharidlo invest name symbol scrip nse bse खरीदें खरीदो'.split(' '));
const TELLS = new Set('share shares target targets tgt tgts sl cmp ltd limited शेयर टारगेट लक्ष्य'.split(' '));
const LINKS = new Set('share shares stock stocks of the some more name is in company our'.split(' '));
const AFTER = new Set('share shares stock stocks target targets tgt tgts tp sl cmp above below at ltd limited results result buy le lelo kharido kharid lena ka ke ko me mein ki order bonus शेयर खरीदें खरीदो लेना लक्ष्य टारगेट का के में'.split(' '));
/** Written after a verb like "buy", these aren't a name. */
const NOT_A_NAME = new Set('it this these them now today tomorrow above below before after near around with from for only more some any all call calls put option options future futures nifty banknifty sensex finnifty gold silver ce pe cmp tgt target sl karo kar lo ipo etf sip mutual fund crypto bitcoin forex signal signals advice advisor analyst research premium vip demat account app telegram whatsapp platform website screenshot trading intraday jackpot sure shot fees plan upi gpay unlisted listed sme penny strong hot breakout multibagger smallcap midcap largecap bonus dividend block bulk equity monday tuesday wednesday thursday friday saturday sunday next first second third final revised price stop loss entry exit positional btst weekly monthly daily'.split(' '));
const ASKED = new Set('your ur the this it my our any otp pin password details with'.split(' '));
/** "Lambi race ka ghoda": after an ordinary word in small letters these say nothing. */
const PARTICLES = new Set('ka ke ko me mein ki का के में'.split(' '));
const MOST_WORDS = 5, MOST_CHOICES = 6, MOST_MISSING = 3;

const TYPED = /[a-z0-9&\u0900-\u097f]+(?:'[a-z]+)?/g;

/** A broker that writes about a share isn't the share. */
const HOUSE = /(?:groww|paytm money|icici|hdfc|kotak|axis|sbi|jm|iifl|motilal(?: oswal)?|angel(?: one)?|nuvama|emkay|geojit|prabhudas(?: lilladher)?|anand rathi|sharekhan|nomura|jefferies) (?:securities|sec|direct|institutional equities|broking|research|sky|neo|type|app|client|login|account|demat|customer|says|maintains|recommends|upgrades|downgrades|initiates|has an?|sees)(?![a-z])/g;

function split(p: Plain, x: Index): Word[] {
  // Addresses, links and UPI IDs aren't names.
  const t = p.text.replace(HOUSE, x => ' '.repeat(x.length)).replace(/https?:\/\/\S+|www\.\S+|(?:t|telegram)\.me\/\S+|[a-z0-9.-]{1,60}\.(?:com|in|org|net|test|example|io)(?:\/\S*)?(?![a-z0-9])|[a-z0-9._-]{1,60}@[a-z]\S*/g, x => ' '.repeat(x.length));
  const out: Word[] = [];
  TYPED.lastIndex = 0;
  let end = 0;
  for (let m = TYPED.exec(t); m; m = TYPED.exec(t)) {
    const from = m.index, to = from + m[0].length, typed = p.original.slice(p.at[from], (p.at[to - 1] ?? 0) + 1).normalize('NFKD');
    if (m[0] === '&' && out.length) { end = to; continue; }
    if (m[0] === 'and' && out.length) { out.push({ w: 'and', from, to, caps: false, capital: false, tied: true }); end = to; continue; }
    // "Divi's" is how the name is written; "Wipro's" is the name and an s.
    const joined = m[0].replace("'", ''), w = m[0].endsWith("'s") && !x.starts.has(joined) ? m[0].slice(0, -2) : joined;
    out.push({ w, from, to, caps: /[A-Z]/.test(typed) && !/[a-z]/.test(typed), capital: /^[A-Z]/.test(typed), tied: out.length > 0 && /^[ .&-]{0,3}$/.test(t.slice(end, from)) });
    end = to;
  }
  return out;
}

export function findShares(p: Plain, x: Index): Shares {
  const all = split(p, x), etfs = findEtfs(p, all, x), ws = all.filter((_, i) => !etfs.taken.has(i)), n = ws.length;
  for (let i = 1; i < n; i++) if (etfs.taken.has(all.indexOf(ws[i]) - 1)) ws[i].tied = false;
  const latin = p.original.normalize('NFKD').match(/[A-Za-z]/g) ?? [];
  const shouting = latin.length > 12 && latin.filter(c => c <= 'Z').length > 0.6 * latin.length;
  const typed = (i: number, j: number) => p.original.slice(p.at[ws[i].from], (p.at[ws[j - 1].to - 1] ?? 0) + 1).replace(/\s+/g, ' ');
  /** Whether a company has to stand here: after "buy" or "shares of", or before "share", "target" or an @ price. */
  const placed = (i: number, j: number, loose = false): boolean => {
    if (/[#$]$/.test(p.text.slice(Math.max(0, ws[i].from - 1), ws[i].from))) return true;
    let k = i - 1;
    while (k > 0 && k > i - 4 && LINKS.has(ws[k].w) && ws[k].tied) k--;
    if (k >= 0 && BUY.has(ws[k].w) && /^[ :\-]*$/.test(p.text.slice(ws[i - 1].to, ws[i].from))) return !(ws[k].w === 'in' || ws[k].w === 'on' || ws[k].w === 'hold') || ws[i].caps || ws[i].capital;
    return (j < n && AFTER.has(ws[j].w) && !(loose && PARTICLES.has(ws[j].w)) && /^[ :(\-]*$/.test(p.text.slice(ws[j - 1].to, ws[j].from))) || /^ ?@+ ?\d/.test(p.text.slice(ws[j - 1].to));
  };
  /** Stricter, for a name we don't know: "buy XYZ", "NSE: XYZ", "XYZ target 450". */
  const named = (i: number): boolean => {
    if (/[#$]$/.test(p.text.slice(Math.max(0, ws[i].from - 1), ws[i].from))) return true;
    let k = i - 1;
    while (k > 0 && k > i - 4 && LINKS.has(ws[k].w) && ws[k].tied) k--;
    if (k >= 0 && VERB.has(ws[k].w) && /^[ :\-]*$/.test(p.text.slice(ws[i - 1].to, ws[i].from))) return true;
    return (i + 1 < n && TELLS.has(ws[i + 1].w) && /^[ :(\-]*$/.test(p.text.slice(ws[i].to, ws[i + 1].from))) || /^ ?@+ ?\d/.test(p.text.slice(ws[i].to)) || (i > 0 && /^(?:stock|share|company|scrip|name)$/.test(ws[i - 1].w) && /^ ?[:-]+ ?$/.test(p.text.slice(ws[i - 1].to, ws[i].from)));
  };
  /** "Pay on Paytm" is a way to pay. */
  const payment = (i: number) => ws[i].w === 'paytm' && i > 0 && /^(?:on|via|by|through|gpay|phonepe|or|se)$/.test(ws[i - 1].w) || ws[i].w === 'paytm' && /^ (?:karo|kar|krdo|kardo|kijiye|kare|karein|se|pe|par|number|no|upi|qr)(?![a-z])/.test(p.text.slice(ws[i].to, ws[i].to + 12));

  const lookup = (i: number, j: number): Hit | null => {
    const phrase = ws.slice(i, j).map(w => w.w).filter(w => w !== 'and').join(' '), many = j - i > 1, common = ws.slice(i, j).every(w => COMMON.has(w.w));
    if (!phrase || payment(i)) return null;
    const ctx = placed(i, j, common && !ws[i].caps && !ws[i].capital) || (STRONG.has(phrase) && ws[i].capital && PRICED.test(p.text.slice(ws[j - 1].to, ws[j - 1].to + 40)));
    const plainWords = common && !(STRONG.has(phrase) && (ctx || (ws[i].caps && !shouting)));
    const short = SHORT[phrase];
    if (short && (many || phrase.length > 3 || ctx || ws[i].caps) && (!plainWords || ctx)) { const has = short.filter(s => x.by.has(s)); if (has.length) return { sure: has.length === 1, symbols: has, exact: true }; }
    const symbol = x.symbols.get(phrase) ?? (many ? x.symbols.get(phrase.replace(/ /g, '')) : undefined);
    if (symbol && (!many || phrase.length > 5 || phrase.includes('&'))) {
      const big = x.rank.get(symbol)! < BIG, brief = phrase.length <= 4;
      if (plainWords ? ctx : ctx || (ws[i].caps && !shouting) || (big && (!brief || ws[i].caps || !/^[a-z]{1,2}$/.test(phrase))) || (!brief && !shouting)) return { sure: true, symbols: [symbol], exact: true };
    }
    const old = x.old.get(phrase);
    if (old && !plainWords && (phrase.length > 4 || ctx || ws[i].caps)) return { sure: old.into.length === 1, symbols: old.into, exact: true, was: typed(i, j), ...(old.what === 'merged' ? { merged: true } : { split: true }) };
    const was = x.was.get(phrase);
    if (was && !plainWords && (phrase.length > 4 || ctx || ws[i].caps) && x.by.has(was)) return { sure: true, symbols: [was], exact: true, was: phrase.toUpperCase() };
    const full = x.full.get(phrase);
    if (full && (!plainWords || ctx || (many && (ws.slice(i, j).every(w => w.capital || w.w === 'of') || full.some(s => x.rank.get(s)! < BIG))))) return { sure: full.length === 1, symbols: full, exact: true };
    const starts = x.starts.get(phrase);
    if (starts?.length === 1 && !plainWords && phrase.length >= 5 && x.rank.get(starts[0])! < BIG) return { sure: true, symbols: starts };
    if (starts && !/ (?:of|the|and)$/.test(phrase) && !plainWords && !/^(?:\d+|..?)$/.test(phrase)) {
      if (many && starts.length === 1) return { sure: true, symbols: starts };
      if (many || ctx || (x.rank.get(starts[0])! < BIG && phrase.length > 3)) return { sure: false, symbols: starts };
    }
    return null;
  };

  /** The same for the SME board, and more careful: its symbols are short and few people know its companies. */
  const small = (i: number, j: number): Hit | null => {
    const list = ws.slice(i, j).map(w => w.w).filter(w => w !== 'and'), phrase = list.join(' '), many = list.length > 1, ctx = placed(i, j);
    if (!phrase || payment(i) || /^\d+$/.test(phrase)) return null;
    const capitals = ws[i].caps && !shouting, plainWords = list.every(w => COMMON.has(w));
    const of = (s: string[], sure: boolean, exact: boolean): Hit => ({ sure: sure && s.length === 1, symbols: [], small: s.map(k => x.sme.by.get(k)!), exact });
    const exact = x.sme.exact.get(phrase);
    if (exact && (plainWords ? ctx && (many || capitals) : many || ctx || capitals)) return of(exact, !plainWords || many, true);
    if (exact && !plainWords && ws[i].capital && phrase.length >= 6) return of(exact, false, true); // "Medistep sureshot 5x": it may be a surname, so it is a question
    const starts = x.sme.starts.get(phrase);
    if (!starts || plainWords || / (?:of|the)$/.test(phrase)) return null;
    return many ? (phrase.length >= 5 ? of(starts, true, false) : null) : ctx && phrase.length >= 3 ? of(starts, false, false) : null;
  };
  /** A name on both boards is a question, unless it is one of the largest companies' own and only begins like the small one's. */
  const either = (i: number, j: number): Hit | null => {
    const a = lookup(i, j), b = small(i, j);
    if (!a || !b) return a ?? b;
    if (a.exact && !b.exact && a.sure && x.rank.get(a.symbols[0])! < BIG) return a;
    return { sure: false, symbols: a.symbols, small: b.small };
  };

  const out: Shares = { sure: [], ask: [], sme: [], etfs: etfs.found, etf: etfs.unnamed, missing: [], bse: /(?:\bbse|\bscrip)(?: ?(?:sme|scrip|code|no|number|id))*[ .:#(-]{0,4}([1-9]\d{5})(?!\d)/.exec(p.text)?.[1] ?? null };
  const taken = new Set<number>();
  const listed = (s: string) => x.by.get(s)!;
  const add = (h: Hit, i: number, j: number) => {
    for (let k = i; k < j; k++) taken.add(k);
    const words = typed(i, j), from = p.at[ws[i].from];
    if (h.small && h.sure) { if (!out.sme.some(s => s.share.symbol === h.small![0].symbol)) out.sme.push({ share: h.small[0], words, from }); return; }
    if (h.small) {
      const few = h.small.slice(0, h.symbols.length ? 3 : MOST_CHOICES), choices = [...h.symbols.slice(0, MOST_CHOICES - few.length).map(listed), ...few];
      if (!out.ask.some(a => a.choices.map(c => c.symbol).join() === choices.map(c => c.symbol).join())) out.ask.push({ words, from, choices, more: h.symbols.length + h.small.length > choices.length });
      return;
    }
    if (h.sure) { if (!out.sure.some(s => s.share.symbol === h.symbols[0])) out.sure.push({ share: listed(h.symbols[0]), words, from, was: h.was ?? null, ...(h.merged && { merged: true }) }); }
    else if (!out.ask.some(a => a.choices.map(c => c.symbol).join() === h.symbols.slice(0, MOST_CHOICES).join())) out.ask.push({ words, from, choices: h.symbols.slice(0, MOST_CHOICES).map(listed), more: h.symbols.length > MOST_CHOICES, ...(h.split && { split: true }) });
  };

  for (let i = 0; i < n; i++) {
    let hit: Hit | null = null, j = Math.min(n, i + MOST_WORDS);
    for (; j > i && !hit; j--) {
      if (ws.slice(i + 1, j).some(w => !w.tied) || ws[i].w === 'and' || ws[j - 1].w === 'and') continue;
      hit = either(i, j);
      if (hit) break;
    }
    if (!hit) continue;
    // "Tata Moters": several begin like this, and the next word is a slip away from one of them.
    const next = ws[j];
    if (!hit.sure && !hit.small && hit.symbols.length > 1 && next?.tied && next.w.length >= 4 && !AFTER.has(next.w)) {
      const done = tokens(ws.slice(i, j).map(w => w.w).join(' ')).length;
      const all = x.starts.get(ws.slice(i, j).map(w => w.w).join(' ')) ?? hit.symbols;
      const fits = all.filter(s => { const w = tokens(listed(s).name)[done]; return !!w && (w.startsWith(next.w) || (next.w.length >= 5 && close(next.w, w))); });
      if (fits.length) { hit = { sure: false, symbols: fits }; j++; }
    }
    add(hit, i, j);
    i = j - 1;
  }

  for (let i = 0; i < n; i++) {
    const { w, caps, capital } = ws[i];
    if (taken.has(i) || /\d/.test(w) || w.length < 3) continue;
    if (i + 1 < n && ws[i + 1].w === 'share' && i + 2 < n && ASKED.has(ws[i + 2].w)) continue; // "Never share your OTP"
    if (!named(i) || COMMON.has(w) || NOT_A_NAME.has(w) || BUY.has(w) || AFTER.has(w)) continue;
    if (w.length >= 5 && /^[a-z]+$/.test(w)) {
      const fits = [...x.near].filter(([k]) => close(w, k)).flatMap(([, s]) => s);
      if (fits.length) { add({ sure: false, symbols: [...new Set(fits)].sort((a, b) => x.rank.get(a)! - x.rank.get(b)!) }, i, i + 1); continue; }
    }
    if ((caps || capital) && /^[a-z&]+$/.test(w) && out.missing.length < MOST_MISSING) {
      // The rest of a name typed with capitals belongs to it.
      let j = i + 1;
      while (j < n && j < i + 4 && ws[j].tied && ws[j].capital && !taken.has(j) && !AFTER.has(ws[j].w) && !NOT_A_NAME.has(ws[j].w) && !shouting) j++;
      const words = typed(i, j);
      if (!out.missing.includes(words)) out.missing.push(words);
      i = j - 1;
    }
  }
  const known = new Set([...out.sure, ...out.sme].map(s => s.share.symbol));
  out.ask = out.ask.filter(a => !a.choices.some(c => known.has(c.symbol)));
  return out;
}
