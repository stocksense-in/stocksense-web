// "Find by work": which companies' own filings say they do something, and how much of the company that is. It searches a list the
// browser already has (GET /stocks/work), so what someone looks for goes nowhere. The words are in lib/workWords.ts.
// Pure functions with only type imports, tested in lib/work.test.ts and measured by scripts/work-quality.mjs (docs/find-by-work.md).
import type { Work, WorkCompany, WorkLine } from './api';
import type { Unsure, Word } from './workWords';

// ── words ───────────────────────────────────────────────────────────────────

const SAME: Record<string, string> = {
  gases: 'gas', lenses: 'lens', lens: 'lens', buses: 'bus', busses: 'bus', movies: 'movie', cookies: 'cookie', tire: 'tyre', tires: 'tyre', fiber: 'fibre', fibers: 'fibre', aluminum: 'aluminium',
  jewelry: 'jewellery', jewelery: 'jewellery', jewellary: 'jewellery', jewelleries: 'jewellery', color: 'colour', colors: 'colour', defense: 'defence', specialty: 'speciality', specialities: 'speciality', center: 'centre', centers: 'centre',
  molded: 'moulded', shoes: 'shoe', glasses: 'glasses', news: 'news', series: 'series', species: 'species', knives: 'knife', shelves: 'shelf', leaves: 'leaf', contruction: 'construction',
};
/** One form for "pump" and "pumps", "fertilizer" and "fertiliser". Only endings: it never guesses at meaning. */
export function stem(word: string): string {
  const w = word.replace(/iz(e|er|ers|ed|ing|ation)$/, 'is$1');
  if (Object.hasOwn(SAME, w)) return SAME[w];
  if (w.length < 4 || !/^[a-z]+$/.test(w)) return w;
  if (/ies$/.test(w)) return w.slice(0, -3) + 'y';
  if (/(?:ss|sh|ch|x|zz)es$/.test(w)) return w.slice(0, -2);
  return /[^sui]s$/.test(w) ? w.slice(0, -1) : w;
}
export const tokens = (text: string): string[] => (text.toLowerCase().normalize('NFC').replace(/&/g, ' and ').match(/[\p{L}\p{M}\p{N}]+/gu) ?? []).map(stem);

/** A phrase to look for: its words in a row. One that ends in "*" takes any ending. */
type Phrase = { word: string; open: boolean }[];
const phrase = (text: string): Phrase => text.trim().split(/\s+/).flatMap(w => tokens(w).map(word => ({ word: w.endsWith('*') ? w.slice(0, -1).toLowerCase() : word, open: w.endsWith('*') })));
const phrases = (list: string | undefined): Phrase[] => (list ?? '').split('|').filter(x => x.trim()).map(phrase);
const fits = (p: Phrase, at: number, words: string[]): boolean => at + p.length <= words.length && p.every((x, i) => (x.open ? words[at + i].startsWith(x.word) : words[at + i] === x.word));

/** One thing looked for: everything that counts as saying it. */
interface Term { label: string; /** In the word list, not just a word someone typed. */ known: boolean; find: Phrase[]; /** Those of `find` that say more than was asked. */ wide: Phrase[]; not: Phrase[]; with: Phrase[]; out: ReadonlySet<string>; /** Labels to offer when nothing says it. */ near: string[] }

/** Which of these words belong to the phrases. One that touches a `not` phrase doesn't count. */
function marked(words: string[], find: Phrase[], not: Phrase[]): boolean[] {
  const got = words.map(() => false), out = words.map(() => false);
  const mark = (list: Phrase[], on: boolean[]) => { for (const p of list) for (let i = 0; i < words.length; i++) if (fits(p, i, words)) for (let k = 0; k < p.length; k++) on[i + k] = true; };
  mark(not, out);
  for (const p of find) for (let i = 0; i < words.length; i++) if (fits(p, i, words) && !p.some((_, k) => out[i + k])) for (let k = 0; k < p.length; k++) got[i + k] = true;
  return got;
}

/** Words that name nothing by themselves, so a line that holds only these beside the thing is about the thing alone. */
const EMPTY = new Set(tokens(`the of in and or a an is are its it for to by with on from as at all into through under over such other others etc ltd limited company group
  business businesses activity activities operation operations division divisions segment segments unit units sector sectors industry industries industrial service services product products item items goods article articles material materials range
  manufacture manufacturing manufacturer manufacturers manufactured production produce producing producer maker making processing process processed trading trade trader dealing dealer sale sales selling sell sold supply supplying distribution distributor marketing export exporter exporting import
  fmcg related allied ancillary ancilliary associated connected incidental thereto thereof therefore various different types type kind kinds diversified customised customized precision modern new general main mainly primary primarily single one own owned based branded integrated commercial
  work works project projects contract contracts development developing developer developers design designing engineering providing provide provider solution solutions equipment equipments equiped component components part parts accessory accessories spare spares system systems finished
  repair maintenance
  india indian domestic international global company's private public including includes inc being namely engaged involved carrying sub class sub-division nec n e c refer note below 2 3 1 i ii iii $ # s t`));
/** The things a line lists. A short name in brackets, "(SPGS)", only says the same again. */
const pieces = (text: string): string[] => text.replace(/\([A-Z&-]{2,6}\)/g, ' ').split(/[,;/&()+:–]|\s-\s|\band\b|\balong with\b/i).filter(x => x.trim());

// ── what was asked ──────────────────────────────────────────────────────────

const FILLER = new Set(tokens(`who what which whom where how is are was do does did the a an of in on at our my your their his her we i you me it its and or for from with by to any some all that this these those there
  company companies firm firms stock stocks share business businesses maker makers make makes making made manufacture manufacturer manufacturers manufacturing manufactures produce produces producer producers build builds building-of sell sells selling seller sellers supply supplies supplier suppliers
  provide provides provider run runs running find show list name names tell please want need looking search related involved works working work deal deals dealing india indian listed nse bse about like thing things stuff use used uses using buy get good best top big small
  liye liya kaun kaunsi kaunsa kon konsi kya hai hain he ka ki ke ko se me mein wala wale wali vala vale vali banane banata banati banate banti bante bechne bechta bechti bechte bechna banana-wale karne karta karti chahiye mera meri mere hamara hamare hamari jo saman samaan dene dena deti dete deta karwane saaf`));
/** Where a thing is used says little about what it is. Dropped when nothing has both. */
const PLACES = new Set(tokens('farm field khet home house ghar office shop school village city town road kitchen room roof garden car vehicle train hospital factory family children kid baby women men old new daily cheap local large little'));
/** These places are things as well when they come last: "eye hospital" is a hospital. */
const THINGS = new Set(tokens('hospital school road train car vehicle'));
/** Last words that only say what kind of outfit it is: a cement plant makes cement, and a loan app lends. The thing is the word before. */
const SOFT = new Set(tokens(`app website site online portal platform shop store showroom mart market outlet plant factory mill workshop brand industry sector product goods item service services solution technology tech unit chain network
  power energy trading trader investment engineering manufacturing industrial digital business work dukaan dukan karkhana`));
/** Too general to be looked for alone: "pregnancy test" must not become every sort of test. Nothing found is better than that. */
const GENERAL = new Set(tokens(`test testing tester lab laboratory hall track machine machinery equipment device instrument system part component material set kit tool centre stand holder cover case board sheet line body model point base block bar frame
  room ground gate station counter seat powder liquid raw special supply accessory meter cutter maker design training package pack packet piece pipe-line park ticket coil division manager management distributor distribution group portal tube patti parts`));
/** "Batteries for cars": what stands before these words is the thing, and what follows is its use. */
const USE = new Set(['for', 'of', 'from', 'in', 'on', 'with', 'without', 'to', 'used']);
const SUPPLIES = /\b(?:(?:sell|sells|selling|sold|suppl(?:y|ies|ier|iers|ying)|suppliers?|vendors?|deliver\w*|works?|working)\s+(?:\w+\s+){0,2}?(?:to|for|with)|(?:orders?|contracts?)\s+(?:from|for)|customers?\s+(?:is|are|of))\b/i;

export interface Asked {
  /** What was typed. */ text: string;
  terms: Term[];
  /** Fewer things to look for when nothing says all of them, in the order to try. Each holds the thing itself, never only its use. */ instead: Term[][];
  /** "Who sells to hospitals": who buys matters more than what is made. */ buyers: boolean;
  /** Spelt another way in the lists: [as typed, as read]. */ read: [string, string][];
  unsure: Unsure | null;
  notes: string[];
}

/** Steps between two spellings, a swap of neighbours counting as one. Gives up past `most`. */
export function apart(a: string, b: string, most: number): number {
  if (Math.abs(a.length - b.length) > most) return most + 1;
  let before: number[] = [], last = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i++) {
    const row = [i];
    for (let j = 1; j <= b.length; j++) {
      row[j] = Math.min(last[j] + 1, row[j - 1] + 1, last[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
      if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) row[j] = Math.min(row[j], before[j - 2] + 1);
    }
    if (Math.min(...row) > most) return most + 1;
    [before, last] = [last, row];
  }
  return last[b.length];
}
/** A likely slip: one step in a word of five letters, two in a long one. The first letter is rarely wrong. */
function nearest(word: string, known: Iterable<string>): string | null {
  const most = word.length >= 8 ? 2 : word.length >= 5 ? 1 : 0;
  if (!most || !/^[a-z]+$/.test(word)) return null;
  let best: string | null = null, steps = most + 1;
  for (const k of known) {
    if (k[0] !== word[0] || k.length < 4) continue;
    const n = apart(word, k, steps - 1);
    if (n < steps) { best = k; steps = n; }
  }
  return best;
}

/** The lists, prepared once. */
export class Lists {
  readonly words: Word[];
  readonly unsure: Unsure[];
  private terms = new Map<string, Term>();
  /** Everyday phrase → where it leads. */
  private say = new Map<string, Word>();
  private doubt = new Map<string, Unsure>();
  private longest = 1;
  readonly vocabulary = new Set<string>();
  /** "datacenter" and "footwear" the way they are written apart, by the letters alone. */
  private run = new Map<string, string[]>();
  /** Words of longer everyday phrases, which are no slips either. */
  private inside = new Set<string>();
  constructor(words: Word[], unsure: Unsure[]) {
    this.words = words; this.unsure = unsure;
    for (const w of words) {
      const list = w.find.split('|'), wide = phrases(list.filter(x => x.startsWith('~')).map(x => x.slice(1)).join('|'));
      this.terms.set(w.label, { label: w.label, known: true, find: [...phrases(list.filter(x => !x.startsWith('~')).join('|')), ...wide], wide, not: phrases(w.not), with: phrases(w.with), out: new Set(w.out?.split(' ')), near: w.near?.split('|') ?? [] });
      this.learn(w.label, this.say, w); // before all other words, so that a button with this label finds it
    }
    for (const w of words) for (const said of w.words.split('|')) this.learn(said, this.say, w);
    for (const u of unsure) for (const said of u.words.split('|')) this.learn(said, this.doubt, u);
  }
  private learn<T>(said: string, to: Map<string, T>, what: T) {
    const t = tokens(said), key = t.join(' ');
    if (!to.has(key)) to.set(key, what);
    this.longest = Math.max(this.longest, t.length);
    if (t.length === 1) this.vocabulary.add(t[0]);
    else { t.forEach(w => this.inside.add(w)); if (!this.run.has(t.join(''))) this.run.set(t.join(''), t); }
  }
  term(label: string): Term { const t = this.terms.get(label); if (!t) throw new Error(`No word “${label}”`); return t; }

  /** One word written as two ("semi conductor"), or two as one ("datacenter"), the way the lists have it. */
  private mend(words: string[]): string[] {
    const out: string[] = [];
    for (let i = 0; i < words.length; i++) {
      const [a, b] = [words[i], words[i + 1]];
      if (b && !this.say.has(`${a} ${b}`) && !(this.vocabulary.has(a) && this.vocabulary.has(b)) && this.vocabulary.has(stem(a + b)) && a.length > 2 && b.length > 2) { out.push(stem(a + b)); i++; continue; }
      const apart = a.length >= 7 && !this.vocabulary.has(a) && !this.inside.has(a) ? this.run.get(a.replace(/center$/, 'centre')) : undefined;
      out.push(...(apart ?? [a]));
    }
    return out;
  }

  /** What someone typed, as things to look for. `filed`: every word the filings use, so a real word isn't taken for a slip. */
  ask(text: string, filed: ReadonlySet<string> = new Set()): Asked {
    const buyers = SUPPLIES.test(text), all = this.mend(tokens(text));
    const whole = this.say.get(all.join(' ')); // "make up" is a thing, though "make" alone is filler
    const asked: Asked = { text: text.trim(), terms: [], instead: [], buyers: false, read: [], unsure: null, notes: [] };
    const add = (w: Word) => { const t = this.term(w.label); if (!asked.terms.includes(t)) { asked.terms.push(t); if (w.note) asked.notes.push(w.note); } };
    if (whole) { add(whole); return asked; }
    asked.buyers = buyers;
    const known = (w: string) => this.vocabulary.has(w) || this.inside.has(w) || filed.has(w) || this.doubt.has(w);
    const kept = all.map((_, i) => i).filter(i => !FILLER.has(all[i]) || this.say.has(`${all[i]} ${all[i + 1]}`)), words = kept.map(i => all[i]).map(w => {
      if (known(w) || PLACES.has(w) || GENERAL.has(w) || SOFT.has(w)) return w;
      const meant = nearest(w, this.vocabulary) ?? (w.length > 5 ? nearest(w, this.inside) : null); // "pannel" is only in "solar panel"
      if (meant) asked.read.push([w, meant]);
      return meant ?? w;
    });
    // Where the use begins, when one is named: "batteries | for cars". The same words the other way round may be in the list: "car battery".
    const use = all.findIndex((w, i) => USE.has(w) && kept[0] < i), from = use < 0 || buyers ? words.length : kept.filter(i => i < use).length;
    const turned = from < words.length && this.say.get([...words.slice(from), ...words.slice(0, from)].join(' '));
    if (turned) { add(turned); return asked; }
    const parts: { term: Term; said: string; use: boolean }[] = [];
    for (let i = 0; i < words.length;) {
      let n = Math.min(this.longest, words.length - i), hit: Word | undefined;
      for (; n > 0 && !(hit = this.say.get(words.slice(i, i + n).join(' '))); n--);
      if (hit) { add(hit); parts.push({ term: this.term(hit.label), said: words.slice(i, i + n).join(' '), use: i >= from }); i += n; continue; }
      const w = words[i++], u = this.doubt.get(w);
      if (u && words.length === 1) {
        asked.unsure = u;
        if (u.take) asked.terms.push(this.term(u.take));
      } else {
        const term: Term = { label: w, known: false, find: [[{ word: w, open: false }]], wide: [], not: [], with: [], out: new Set(), near: [] };
        asked.terms.push(term); parts.push({ term, said: w, use: i > from });
      }
    }
    asked.instead = fewer(parts, asked.terms.length);
    return asked;
  }
}

/** What to look for when nothing says all of it. The thing is the last word, or the last before "for" and "of"; the rest says more about it. */
function fewer(parts: { term: Term; said: string; use: boolean }[], all: number): Term[][] {
  const soft = (p: { said: string }) => SOFT.has(p.said) || PLACES.has(p.said) && !THINGS.has(p.said);
  const things = parts.some(p => !p.use && !soft(p)) ? parts.filter(p => !p.use) : parts, thing = things.findLast(p => !soft(p));
  if (all < 2 || !thing || GENERAL.has(thing.said)) return [];
  const sets = [parts.filter(p => !soft(p)), things.filter(p => !soft(p)), [thing]].map(list => [...new Set(list.map(p => p.term))]);
  return sets.filter((s, i) => s.length < all && !sets.slice(0, i).some(o => o.length === s.length));
}

/** Of two things asked for together, each by itself. "Electric cable" and "sugar and ethanol" find few who say both, and the makers of one are easily missed. */
export const apartFrom = (asked: Asked): string[] => (asked.terms.length > 1 ? asked.terms.filter(t => t.known).map(t => t.label) : []);

// ── what was found ──────────────────────────────────────────────────────────

/** How much of the company it is, the most first. `named`: it says so, without a figure for this alone. `kind`: its filings don't say
 *  it in words, and it is the kind of business we hold for it. */
export type Much = 'main' | 'part' | 'named' | 'kind' | 'small' | 'deal';
export interface Line { kind: WorkLine[0]; text: string; share: number | null; source: string; link: string | null; /** Other things are in the same line, so the share isn't of this alone. */ mixed: boolean; /** The filing's word is wider than what was asked. */ wide: boolean; /** Words of `text` that matched, as [from, to]. */ hits: [number, number][] }
export interface Result { company: WorkCompany; much: Much; /** % of sales, when it is this alone. */ share: number | null; lines: Line[] }
export interface Answer {
  results: Result[];
  /** When nothing said all of it, what the results do say, and what was left out. */ relaxed: { kept: string; left: string } | null;
  /** Companies with the word in their name, where the filings we hold don't say it. */ silent: WorkCompany[];
}

const MAIN = 50, PART = 10;
const STRONG: WorkLine[0][] = ['part', 'only', 'listed', 'about', 'named'];

/** In a company's own sentence, what follows says who uses the thing: "fired heaters for the fertiliser industry". */
const USED_BY = /\b(?:used (?:in|by|for)|for use\b|cater\w*|serving\b|serves\b|customers\b|applications? (?:in|for|across)|ingredients? (?:in|for)|(?:for|to) (?:the |various |a range of )?(?:[\w-]+,? ){0,6}(?:and [\w-]+ )?(?:industr(?:y|ies)|sectors?)\b)/i;

interface Prepared { words: string[]; spans: [number, number][]; /** The word from which a sentence speaks of who uses it. */ until: number }
function prepare(text: string): Prepared {
  const words: string[] = [], spans: [number, number][] = [];
  for (const m of text.matchAll(/[\p{L}\p{M}\p{N}]+|&/gu)) { words.push(m[0] === '&' ? 'and' : stem(m[0].toLowerCase())); spans.push([m.index, m.index + m[0].length]); }
  const at = USED_BY.exec(text)?.index ?? Infinity;
  return { words, spans, until: spans.filter(([from]) => from < at).length };
}

/** Whether the line names something else as well. */
function alsoNames(text: string, terms: Term[]): boolean {
  const all = prepare(text).words;
  const ours = terms.map(t => marked(all, t.find, t.not));
  let at = 0;
  return pieces(text).some(piece => {
    const words = prepare(piece).words;
    while (at < all.length && all[at] !== words[0]) at++; // where the piece begins in the whole line
    const here = at;
    at += words.length;
    if (words.some((_, i) => ours.some(o => o[here + i]))) return false;
    const besides = terms.map(t => marked(words, t.with, []));
    return words.some((w, i) => !EMPTY.has(w) && !besides.some(b => b[i]) && !/^\d+$/.test(w));
  });
}

/** The list from the API, with every line cut into words once. */
export class Found {
  readonly work: Work;
  readonly filed = new Set<string>();
  private lines: Prepared[][];
  constructor(work: Work) {
    this.work = work;
    this.lines = work.companies.map(c => (c.says ?? []).map(l => { const p = prepare(l[1]); p.words.forEach(w => this.filed.add(w)); return p; }));
  }
  /** Companies with no words of their own in the filings we hold. */
  get empty(): number { return this.work.companies.filter(c => !c.says?.some(l => l[0] !== 'kind')).length; }

  private match(terms: Term[], buyers: boolean): Result[] {
    return this.work.companies.flatMap((company, n) => {
      if (terms.some(t => t.out.has(company.symbol))) return [];
      const lines: Line[] = (company.says ?? []).flatMap(([said, text, share, source, link], i) => {
        if (said === 'kind' && buyers) return [];
        const { words, spans, until } = this.lines[n][i];
        const on = terms.map(t => marked(words, t.find, t.not));
        if (on.some(o => !o.some(Boolean))) return [];
        // A sentence that only names it as somebody's use says who buys, not what is made.
        const kind = (said === 'about' || said === 'named') && on.some(o => !o.slice(0, until).some(Boolean)) ? 'buyers' : said;
        const row = STRONG.includes(kind) && kind !== 'about';
        const wide = row && terms.some(t => t.wide.length > 0 && !marked(words, t.find.filter(p => !t.wide.includes(p)), t.not).some(Boolean));
        return [{ kind, text, share, source: this.work.sources[source], link: link ?? null, mixed: row && (wide || alsoNames(text, terms)), wide, hits: joined(spans.filter((_, k) => on.some(o => o[k])), text) }];
      });
      const r = weigh(company, lines, buyers);
      return r ? [r] : [];
    }).sort((a, b) => ORDER[a.much] - ORDER[b.much] || risky(a) - risky(b) || wider(a) - wider(b) || (b.company.typical ?? -1) - (a.company.typical ?? -1) || a.company.name.localeCompare(b.company.name, 'en'));
  }

  search(asked: Asked): Answer {
    let results = asked.terms.length ? this.match(asked.terms, asked.buyers) : [], relaxed: Answer['relaxed'] = null, terms = asked.terms;
    // Someone's customer or order isn't an answer to "private hospital" when a company's own work is, without the word "private".
    const does = (list: Result[]) => list.some(r => asked.buyers || r.much !== 'deal');
    for (const t of does(results) ? [] : asked.instead) {
      const less = this.match(t, asked.buyers);
      if (!less.length || results.length && !does(less)) continue;
      results = less;
      relaxed = { kept: t.map(x => x.label).join(' and '), left: terms.filter(x => !t.includes(x)).map(x => x.label).join(' and ') };
      terms = t;
      break;
    }
    const came = new Set(results.map(x => x.company.symbol));
    const silent = terms.length ? this.work.companies.filter(c => !came.has(c.symbol) && !terms.some(t => t.out.has(c.symbol)) && terms.every(t => marked(prepare(c.name).words, t.find, t.not).some(Boolean))) : [];
    return { results, relaxed, silent };
  }
}

const ORDER: Record<Much, number> = { main: 0, part: 1, named: 2, kind: 3, small: 4, deal: 5 };
// Inside a group: the shares traded most come first, because those a beginner could hardly sell again would otherwise open the list.
// Neither size nor score plays a part, and a share NSE warns about, or one in insolvency, comes after the others.
const risky = (r: Result): number => (r.company.watch || r.company.insolvency ? 1 : 0);
const wider = (r: Result): number => (r.lines[0].wide ? 1 : 0);

/** Touching words as one stretch, so "railway wagons" is marked once. */
function joined(spans: [number, number][], text: string): [number, number][] {
  const out: [number, number][] = [];
  for (const [a, b] of spans) { const last = out.at(-1); if (last && /^\s*$/.test(text.slice(last[1], a))) last[1] = b; else out.push([a, b]); }
  return out;
}

/** What a company's matching lines add up to. The split filed with its results counts first: it covers the whole group. */
function weigh(company: WorkCompany, all: Line[], buyers: boolean): Result | null {
  const ours = all.filter(l => l.kind === 'kind'), lines = all.filter(l => l.kind !== 'kind');
  if (ours.length && !lines.some(l => STRONG.includes(l.kind))) return { company, much: 'kind', share: null, lines: [ours[0], ...lines].slice(0, 2) };
  if (!lines.length) return null;
  const strong = lines.filter(l => STRONG.includes(l.kind)), weak = lines.filter(l => !STRONG.includes(l.kind));
  if (buyers && weak.length) return { company, much: 'deal', share: null, lines: weak.slice(0, 3) };
  if (!strong.length) return { company, much: 'deal', share: null, lines: weak.slice(0, 2) };
  const sum = (kind: Line['kind']) => { const pure = strong.filter(l => l.kind === kind && !l.mixed && l.share !== null); return { pure, share: Math.min(100, Math.round(10 * pure.reduce((n, l) => n + l.share!, 0)) / 10) }; };
  const part = sum('part'), listed = sum('listed'), only = strong.find(l => l.kind === 'only' && !l.mixed);
  const best = part.pure.length ? part : listed.pure.length ? listed : null;
  const about = strong.filter(l => l.kind === 'about');
  if (only && !(best && best.share < MAIN)) return { company, much: 'main', share: 100, lines: [only, ...listed.pure, ...about].slice(0, 3) };
  if (best) return { company, much: best.share >= MAIN ? 'main' : best.share >= PART ? 'part' : 'small', share: best.share, lines: [...best.pure, ...about].slice(0, 4) };
  const mixed = strong.filter(l => l.kind !== 'about');
  const low = mixed.length > 0 && !about.length && mixed.every(l => l.share !== null && l.share < PART);
  return { company, much: low ? 'small' : 'named', share: null, lines: [...mixed, ...about].slice(0, 3) };
}

// ── words for what was found ────────────────────────────────────────────────

const pct = (n: number): string => (n < 1 ? 'under 1%' : `${Math.round(n)}%`);

/** How much of the company it is, in a few words. */
export function muchWords(r: Result): { main: string; sub: string | null } {
  const l = r.lines[0];
  if (r.much === 'kind') return { main: 'Our class for it, not its words', sub: 'No share of sales given' };
  if (r.much === 'deal') return { main: l.kind === 'buyers' ? 'Names it as a customer' : 'Told NSE about it', sub: 'No share of sales given' };
  if (l.kind === 'only' && !l.mixed) return { main: 'The one business it reports', sub: null };
  if (r.share !== null) return { main: `${pct(r.share)} of its sales`, sub: l.kind === 'listed' ? 'Of the company itself, without those it controls' : null };
  const wide = 'Its filing uses a wider word, and gives no share for this alone';
  if (l.kind === 'only') return { main: 'Part of its one business', sub: l.wide ? wide : 'It gives no share for this alone' };
  if (l.share !== null) return { main: `At most ${pct(Math.max(...r.lines.map(x => x.share ?? 0)))} of its sales`, sub: l.wide ? wide : 'Other things are in the same line' };
  return { main: 'Share not given', sub: l.kind === 'named' ? 'Its results name it, but we hold no full year’s figure' : 'Its sentence names it, without a figure' };
}

export const GROUPS: Record<Much, { title: string; sub: string }> = {
  main: { title: 'Most or all of what it does', sub: 'Half of its sales or more, or the only business it reports.' },
  part: { title: 'A real part of it', sub: 'Between 10% and 50% of its sales. The rest of the company can matter more to its share price.' },
  named: { title: 'It does this, but doesn’t say how much', sub: 'The filing names it beside other things, or gives no figure for it. Those that use a wider word than yours stand lower.' },
  kind: { title: 'We class it so, but its filings don’t say it', sub: 'These filings name customers or places, or we could read no words in them. So this is the kind of business we hold for the company, and not a quote.' },
  small: { title: 'A small part of it', sub: 'Under 10% of its sales. Buying the share would mostly be buying something else.' },
  deal: { title: 'It sells to them, or told NSE about an order', sub: 'This says who buys or what was ordered. It doesn’t say how much of the company hangs on it.' },
};

export { EASY, HARD, oneShare, sellWords, sizeWords } from './sellWords.ts';
