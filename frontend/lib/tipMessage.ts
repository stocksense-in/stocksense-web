// Takes a pasted tip apart (/tip-check): what it claims, how it presses, and in which words. Plain rules, no language model, and
// nothing here can send, save or log anything: it gets a string and gives back an object. lib/tipMessage.test.ts holds it to that.
// Pure functions with only type imports. Which company a message means is found by lib/findShare.ts.
import { MOST, type Ask, type Claim, type Period } from './tipStart.ts';

export type Found = Claim | Ask;
/** `from` is where the words begin in the message as it was pasted. */
/** `parts`: the same text as what comes before the telling words, those words, and what comes after. */
export interface Quote { text: string; from: number; parts: [string, string, string] }
export interface Gain {
  /** %, the smallest it names. Null when it gives none, as in "multibagger". */ pct: number | null;
  /** Promised again and again, as in "5% daily". */ every: 'day' | 'week' | 'month' | 'year' | null;
}
export interface Reading {
  found: Partial<Record<Found, Quote[]>>;
  /** Target prices for a share, in the order they come. Empty for an option, whose price is something else. */
  targets: { price: number; from: number }[];
  /** What it says a share costs now, or to buy it at. */ now: { price: number; from: number }[];
  gain: Gain | null;
  /** The shortest time we count that isn't shorter than the message's. Null when it names none. */ period: Period | null;
  /** It names a time longer than the longest we count, three years. */ longer: boolean;
  /** A registration number as written. We never say whether it is real. */ number: string | null;
  /** It speaks of a new issue: an IPO, its GMP or a gain on the first day. */ ipo: boolean;
  /** The message was longer than we read. */ cut: boolean;
}

// ── one plain spelling, with the way back ───────────────────────────────────

/** Lower case, without accents, bold letters, emoji or invisible characters. `at[i]` is where character i was in `original`. */
export interface Plain { text: string; at: number[]; original: string; cut: boolean }

/** All that plain() leaves besides letters, their marks and numbers. */
const SIGNS = '₹%.,:;!?@#$&+=/()\'"|<>\\-';
const KEPT = new RegExp(`^[\\p{L}\\p{M}\\p{N}${SIGNS}]+$`, 'u');

export function plain(message: string): Plain {
  const cut = message.length > MOST;
  const original = cut ? message.slice(0, MOST) : message;
  let text = '';
  const at: number[] = [];
  const put = (s: string, i: number) => { text += s; for (let k = 0; k < s.length; k++) at.push(i); };
  let i = 0;
  for (const c of original) {
    const code = c.codePointAt(0)!;
    if (code === 0x200b || code === 0x200c || code === 0x200d || code === 0xfeff || code === 0x2060 || code === 0xad) { /* invisible */ }
    else if (c === '\n' || c === '\r' || code === 0x2028 || code === 0x2029) put('\n', i);
    else if (code >= 0x966 && code <= 0x96f) put(String(code - 0x966), i); // Hindi digits
    else if (c === '’' || c === '‘' || c === '`' || c === '´') put('\'', i);
    else if (c === '–' || c === '—' || c === '−') put('-', i);
    else if (c === '।') put('.', i);
    else if (c === '→' || c === '➡' || c === '⇒' || c === '➔') put('>', i);
    else if (c === '🎯') put(' target ', i);
    else {
      // NFKD turns bold and full-width letters into plain ones and takes accents and the Hindi dot off their letters.
      const flat = c.normalize('NFKD').replace(/[\u0300-\u036f\u093c\ufe0e\ufe0f]/g, '').toLowerCase();
      put(KEPT.test(flat) ? flat : flat ? ' ' : '', i);
    }
    i += c.length;
  }
  // "B U Y" is one word.
  const spaced = /(^|[^a-z])((?:[a-z] ){2,}[a-z])(?![a-z&])/g;
  const drop = new Set<number>();
  for (let k = 1; k < text.length; k++) if (text[k] === ' ' && text[k - 1] === ' ') drop.add(k); // and two spaces are one
  for (let m = spaced.exec(text); m; m = spaced.exec(text)) for (let k = m.index + m[1].length + 1; k < m.index + m[0].length; k += 2) drop.add(k);
  if (drop.size) { const keep = [...at.keys()].filter(k => !drop.has(k)); text = keep.map(k => text[k]).join(''); return { text, at: keep.map(k => at[k]), original, cut }; }
  return { text, at, original, cut };
}

/** What can stand around a word in a text from plain(). Naming these few instead of every letter there is (\p{L}) makes a hundred patterns many times
 *  quicker: with the letters a cheap phone stood still for a second when they loaded, and again for each message. */
const GAP = `\\n ${SIGNS}`;
/** Whole words in any script, in a text from plain(). \b knows only a to z, and older phones can't look behind, so the character before is matched too. */
const words = (body: string, flags: 'gu' | 'u' = 'gu') => new RegExp(`(^|[${GAP}])(${body})(?![^${GAP}])`, flags);

const MOST_QUOTED = 140;
/** The message's own words around a match: the whole line or sentence when it is short, otherwise a few words either side. */
function quote(p: Plain, from: number, to: number): Quote {
  const start = (n: number) => p.at[n] ?? p.original.length;
  const [lo, hi] = sentence(p.text, from, to);
  let a = lo, b = hi;
  if (start(hi) - start(lo) > MOST_QUOTED) {
    const room = Math.max(0, MOST_QUOTED - (to - from)) / 2;
    a = Math.max(lo, Math.floor(from - room)); b = Math.min(hi, Math.ceil(to + room));
    while (a > lo && /\S/.test(p.text[a - 1])) a--;
    while (b < hi && /\S/.test(p.text[b])) b++;
    if (b - a > 2 * MOST_QUOTED) { a = from; b = Math.min(to, from + MOST_QUOTED); } // one endless word
  }
  const said = (i: number, j: number) => p.original.slice(start(i), start(j)).replace(/\s+/g, ' ');
  const x = Math.max(a, Math.min(from, b)), y = Math.max(x, Math.min(to, b));
  const parts: Quote['parts'] = [`${a > lo ? '… ' : ''}${said(a, x).trimStart()}`, said(x, y), `${said(y, b).trimEnd()}${b < hi ? ' …' : ''}`];
  return { text: parts.join('').trim(), from: start(from), parts };
}

/** Whether a sentence or a line ends at character i. "Rs. 500" and "No. 5" don't end one, and nor does "1.5". */
const endsAt = (t: string, i: number) => '\n!?;|'.includes(t[i]) || (t[i] === '.' && (i + 1 === t.length || /\s/.test(t[i + 1])) && !/(?:^|[^a-z])(?:rs|no|dr|mr|ltd|regn?)$/.test(t.slice(Math.max(0, i - 5), i)));
let ended: { t: string; at: number[] } = { t: '', at: [] };
/** Every such place, kept for the text being read: looking again for each match took seconds in a long message without a full stop. */
function endsOf(t: string): number[] {
  if (ended.t !== t) { const at: number[] = []; for (let i = 0; i < t.length; i++) if (endsAt(t, i)) at.push(i); ended = { t, at }; }
  return ended.at;
}
/** Where the sentence or line around a match begins and ends. */
function sentence(t: string, from: number, to: number): [number, number] {
  const ends = endsOf(t);
  let i = 0;
  for (let n = ends.length; i < n;) { const mid = (i + n) >> 1; if (ends[mid] < from) i = mid + 1; else n = mid; }
  let a = i ? ends[i - 1] + 1 : 0;
  while (i < ends.length && ends[i] < to) i++;
  const b = ends[i] ?? Math.max(to, t.length);
  while (a < from && /\s/.test(t[a])) a++;
  return [a, b];
}

// ── said, or warned against? ────────────────────────────────────────────────

/** Words that turn the rest of the sentence into a warning: "beware of guaranteed returns". */
const WARNS = words('beware|cautio\\w*|warn\\w*|(?:do not|don\'?t|never|not to) (?:trust|believe|share|join|send|pay|give|buy|invest|act|fall|download|install|click)|stay away|fraudsters?|scam\\w*|illegal|savdhan|सावधान|धोखा\\S*|ठग\\S*', 'u');
const NOT_BEFORE = /(?:^|[^\p{L}\p{M}])(?:no|not|never|without|nobody|none|cannot|can'?t|won'?t|don'?t|do not|does not|doesn'?t|isn'?t|nahi|nahin|koi nahi|नहीं|कोई)(?: [^ ,.]+){0,4} ?$/u;
const NOT_AFTER = /^ ?(?:[^ ,.\n]+ ){0,2}(?:nahi|nahin|nhi|nai|mat|नहीं|नही|मत)(?![\p{L}\p{M}])/u;
/** "Dugna nahi hua to paisa wapas": what happens if it doesn't come true is a promise too. */
const IF_NOT = /^ ?(?:[^ ,.\n]+ ){0,2}(?:nahi|nahin|nhi|नहीं|नही) (?:hua|hue|hui|mila|mile|aaya|aya|gaya|हुआ|मिला|आया|गया) (?:to|toh|तो)(?![\p{L}\p{M}])/u;
const IF_NOT_BEFORE = /(?:nahi|nahin|nhi|नहीं|नही) (?:hua|hue|hui|mila|mile|aaya|aya|gaya|हुआ|मिला|आया|गया) (?:to|toh|तो)(?![\p{L}\p{M}])/gu;
/** "No risk" is a promise and not a "no". */
const NO_THAT_PROMISES = /(?:no|zero|without|bina)(?: any)? (?:risk|loss|tension|doubt)/g;

/** Where the first warning of a sentence is, kept for the next match in it. */
let warned = { t: '', lo: 0, hi: -1, at: Infinity };
/** A "no" counts only a few words back, so no more than this many characters are looked at. */
const NO_WITHIN = 300;

function denied(t: string, from: number, to: number): boolean {
  const [lo, hi] = sentence(t, from, to);
  if (warned.t !== t || warned.lo !== lo || warned.hi < hi) { const at = t.slice(lo, hi).search(WARNS); warned = { t, lo, hi, at: at < 0 ? Infinity : lo + at }; }
  if (warned.at < from && WARNS.test(t.slice(lo, from))) return true;
  let before = t.slice(Math.max(lo, from - NO_WITHIN), from);
  if (from - lo > NO_WITHIN) before = before.slice(before.indexOf(' ') + 1);
  const near = before.slice(before.lastIndexOf(',') + 1).replace(NO_THAT_PROMISES, ' ').replace(IF_NOT_BEFORE, ' ');
  const after = t.slice(to, hi);
  return NOT_BEFORE.test(near) || (NOT_AFTER.test(after) && !IF_NOT.test(after));
}

// ── what to look for ────────────────────────────────────────────────────────

const N = '\\d[\\d,]{0,19}(?:\\.\\d{1,9})?'; // no figure is longer, and without an end a page of 9,9,9 takes seconds
/** Not a share of something, and not a company's crores. */
const SUM = '(?!\\d|[.,]\\d| ?(?:%|percent|crore|cr))';
const RS = '(?:rs\\.? ?|inr ?|₹ ?)';
const TARGET = '(?:targets?|tgts?|tgt|tp|टारगेट|टार्गेट|लक्ष्य)';
const IN_SENTENCE = '[^.\\n!?]';

/** Words that make a message about shares or money to be made. Joining, paying, hurrying and being sure are part of ordinary life:
 *  "send me money for the bill" counts only beside one of these, a company, or a claim that is about shares by itself. */
const ABOUT = words(`shares?|stocks?|invest\\w*|profits?|returns?|trad(?:e|es|er|ers|ing)|market|demat|ipo|nifty|banknifty|sensex|${TARGET}|calls?|tips?|crypto|forex|portfolio|equity|munafa|multibagger|premium|vip|sebi|kyc|operators?|cmp|sl|buy|sell|prices?|orders?|crores?|dividend|bonus|merger|split|nse|bse|broker|allotment|rupees|savings|railway stocks|long ?term|financial\\w*|शेयर|शेयरों|शेयर्स|स्टॉक|स्टॉक्स|निवेश|मुनाफा|मुनाफे|ट्रेड|ट्रेडिंग|डीमैट|मल्टीबैगर|सेबी|डिविडेंड|बाजार|मार्केट|कमाए\\S*|कमाओ|खरीद\\S*|paisa double|${N} ?%`, 'u');

/** Hindi in English letters is spelt as it sounds, so each word has several forms. */
const ME = '(?:me|mein|main|mai|में|मे)', PE = '(?:pe|par|pr|पर|पे)';
const GOES = '(?:jayega|jaayega|jaega|jaaega|jayga|jyga|jayegi|jaegi|jayenge|jaenge|jaane wala|jane wala|जाएगा|जायेगा|जाएगी|जायेगी|जाने वाला)';
const DO = '(?:karo|karoge|kare|karein|karen|kijiye|kariye|kar ?lo|kar ?do|krlo|krdo|kro|करो|करें|करे|कीजिए|कर लो|कर दो)';
const TAKE = '(?:le ?lo|le ?lena|le ?le|lelo|le ?lijiye|utha ?lo|kharid\\w*|khareed\\w*|buy|entry|ले लो|ले लेना|ले लें|लीजिए|उठा लो|खरीद\\S*)';
/** Whose news it is, for "mere chacha company me manager hain". */
const KIN = '(?:dost|bhai|bhaiya|didi|chacha|mama|jija|jiju|padosi|jaankar|jankar|दोस्त|भाई|भैया|चाचा|मामा|जीजा|पडोसी|जानकार)';
/** Talk of buying, without which "7 baje tak" is when dinner comes. */
const DEAL = words(`${TAKE}|buy|entry|enter|invest\\w*|join|offer|calls?|lagao|laga do|bhej\\w*|transfer|deposit|pay|trade|ऑफर|लगा\\S*|भेज\\S*|जुड\\S*`, 'u');
/** A machine, a bus or a phone line has an operator too. */
const OTHER_OPERATOR = /(?:telecom|mobile|tour|port|network|bus|cable|toll|train|lift|crane|machine|jcb|computer) operator/;

/** Each line of `say` is a list of whole words or phrases. `unless`: when the match, its sentence or the match as it was typed shows that it means something else. */
const RULES: { id: Exclude<Found, 'target' | 'gain'>; say: string[]; weak?: true; unless?: (match: string, sentence: string, typed: string) => boolean }[] = [
  { id: 'money', weak: true, say: [
    `(?:send|transfer|deposit|remit|bhej\\w*|jama|डिपॉजिट|भेज\\S*)(?: ${IN_SENTENCE}{0,40}?)? ?(?:payments?|funds?|amount|money|paise|paisa|${RS}${N}${SUM}|${N}${SUM}(?: rupees| rs)?|पैसे|पैसा|रुपये)`,
    `(?:top ?up|put(?: in)?|add) ${RS}?(?:${N} ?(?:k|lakhs?|l|thousand|hazaa?r)|${N}${SUM})(?: (?:with|in|to) (?:me|us|our|the|your))?`, `(?:minimum|min|starting) (?:${RS}?${N} ?(?:k|lakhs?|thousand)|${RS}${N})|(?:transfer|deposit|send|pay) (?:it )?(?:now|today|immediately|fast)|(?:activation|security|refundable) (?:deposit|amount|money)`, `(?:pay|send|transfer|deposit) ${IN_SENTENCE}{0,50}?(?:to|in|into) (?:the |our |my |this |below |given )*(?:bank )?account`, `(?:${N}|paise|paisa|payment|amount|पैसे|पैसा)(?: rupa?y\\w*| rupees?| rs| ka| रुपये)? (?:bhej\\w*|send|transfer|daal\\w*|jama|भेज\\S*)`, 'add funds?|fund add|(?:tax|fees?|charges?|penalty) first|(?:processing|release|withdrawal|clearance) (?:fee|charge|tax)s?|(?:usdt|crypto) (?:address|wallet)', 'scan (?:the |this |our )?(?:qr|code)', '(?:qr|क्यूआर) (?:bhej\\w*|scan|भेज\\S*|स्कैन)|scan (?:karke|kar ke|karo|करके)(?: paisa| paise)? (?:daal\\w*|dal\\w*|bhej\\w*)', 'g ?pay|google pay|phone ?pe|qr code|upi(?: id)?', '[a-z0-9._-]+@(?:ok[a-z]+|ybl|paytm|upi|axl|ibl|apl)', '(?:to|in|into) (?:our|my|the given|company|the company)(?: [a-z]+)? account',
    `(?:paytm|g ?pay|google pay|phone ?pe|upi|पेटीएम|गूगल पे|फोन पे) ${DO}`, `(?:kam se kam|कम से कम|न्यूनतम) ${RS}?${N}${SUM}`, `${N} ?(?:rs|rupa?y\\w*|rupees|रुपये|रुपए)? ?(?:se|से) (?:shuru|start|शुरू|शुरुआत)`,
    `(?:paise|paisa|payment|पैसे|पैसा) (?:[^ .,\\n]+ ){1,3}${PE} (?:bhej\\w*|daal\\w*|send|transfer|भेज\\S*|डाल\\S*)`,
    `(?:account|khate|खाते|अकाउंट) ${ME} (?:paisa|paise|पैसा|पैसे|${RS}?${N}) (?:daal\\w*|dal\\w*|bhej\\w*|jama|डाल\\S*|भेज\\S*|जमा)`,
  ], unless: (m, s) => (/phone ?pe$/.test(m) && /(?:aapke|apke|mere|tere|tumhare|uske|iske|apne|your|my) phone ?pe/.test(s)) || /(?:upi|phone ?pe|paytm) ?pin/.test(s) || (/kam se kam|minimum|कम से कम|न्यूनतम|(?:se|से) (?:shuru|start|शुरू|शुरुआत)/.test(m) && /(?:^|[^a-z])(?:sip|index|mutual|fd|एसआईपी|म्यूचुअल)(?![a-z])/.test(s)) },
  { id: 'login', say: [
    `(?:share|send|give|tell|provide|forward|bata\\w*|de do|बता\\S*|भेज\\S*)(?: ${IN_SENTENCE}{0,40}?)? (?:otp|password|passcode|m?pin|tpin|cvv|log ?in(?: id)?|(?:user|client) ?id|credentials|ओटीपी|पासवर्ड)`,
    '(?:otp|password|ओटीपी|पासवर्ड) (?:[^ ]+ )?(?:bhej\\w*|share|send|bata\\w*|बता\\S*|भेज\\S*)',
    '(?:handle|manage|operate)s? (?:your|ur|client\'?s?) (?:demat|trading|account|portfolio)(?: account)?', '(?:fill|share|send|give|submit|upload|enter|provide|update)(?: [^.\\n!?]{0,40}?)? (?:pan|aadhaa?r|bank details|account details|card (?:details|number)|net ?banking)', '(?:trading|trade) (?:hum|ham|main) (?:karenge|karunga|kar denge)|(?:hum|ham|main) (?:trading|trade) (?:karenge|karunga|kar denge)|we (?:will )?trade (?:for|in|on) (?:you|your)',
    '(?:tell|give|send|share|read|confirm|bata\\w*)(?: [^.\\n!?]{0,20}?)? (?:the |your )?(?:\\d ?-?digits? )?(?:code|otp) (?:you|that|sent|received|which|jo)|\\d ?-?digits? (?:code|otp)', '(?:verify|update|confirm) (?:your |ur )?(?:kyc|account|demat|bank)',
    'account handling|demat handling', '(?:need|want|give|share|send)(?: [^.\\n!?]{0,40}?)? (?:client id|m?pin)', 'anydesk|any desk|teamviewer|screen ?share|remote access', '(?:trade|trading) (?:for you|on your behalf|in your account)',
    `(?:otp|ओटीपी|code) (?:aaya|aya|aayega|ayega|gaya|आया|आएगा|गया)[^.\\n!?]{0,40}? (?:bata\\w*|bhej\\w*|share|forward|बता\\S*|भेज\\S*)`, '(?:password|pin|आईडी|पासवर्ड|ओटीपी|पिन) (?:de do|de dijiye|dedo|de de|दे दो|दे दें|दे दीजिए|दीजिए)',
    `(?:aapki|apki|आपकी) (?:demat |login |trading )?(?:id|आईडी) (?:hum|ham|हम)(?: [^ .\\n]+)? (?:chala\\w*|handle|manage|चला\\S*)`, `(?:aapke|apke|aap ke|आपके) (?:behalf|account|demat|khate|अकाउंट|डीमैट|खाते) (?:${PE}|${ME}|से|se) (?:[^ .\\n]+ )?(?:trade|trading|ट्रेड|ट्रेडिंग)`, '(?:हम|टीम|hum|ham|team) (?:[^ .\\n]+ ){0,2}(?:trade|trading|ट्रेड|ट्रेडिंग) (?:karenge|karegi|karega|kar degi|kar denge|करेंगे|करेगी|करेगा|कर देंगे)',
  ], unless: (m, s) => / (?:mat|nahi|nahin|nhi|na|never|मत|नहीं|न|ना) /.test(m) || /wi-? ?fi|netflix|hotstar|instagram|facebook|वाई ?-?फाई|मोबाइल/.test(s) },
  { id: 'login', weak: true, say: ['(?:upi |atm )?m?pin (?:daal\\w*|dal\\w*|dalo|enter|bata\\w*|डाल\\S*|बता\\S*)'], unless: m => /(?:mat|nahi)/.test(m) },
  { id: 'app', weak: true, say: [
    `(?:install(?:ing)?|download(?:ing)?|डाउनलोड|इंस्टॉल)(?: ${IN_SENTENCE}{0,50}?)? ?(?:app|apk|application|software|platform|terminal|anydesk|teamviewer|from (?:the |this |our )?link|ऐप|एप)`, `(?:app|ऐप|एप) ${IN_SENTENCE}{0,20}?(?:install|download|डाउनलोड|इंस्टॉल)`, '[^ \\n]+\\.apk',
    '(?:register|sign ?up|log ?in|open (?:an |your )?account)(?: [a-z]+)? (?:on|with|in|at|through) (?:our|the|this|my) (?:[a-z]+ )?(?:platform|website|site|app|portal|link)', '(?:with|through|using|from|via) (?:my|our|this) link', '(?:invite|invitation|referral) code',
    '(?:click|tap|open)(?: on)?(?: the| this)? (?:link|below)',
  ], unless: (m, s) => /link|below/.test(m) && /group|channel|whatsapp|telegram/.test(s) },
  { id: 'fee', say: [
    '(?:membership|subscription|joining|registration|advisory|service) (?:fees?|charges?|plans?|cost)', '(?:premium|paid|vip) (?:membership|members?|plans?|subscription|calls?|services?|group|channel)',
    `(?:lifetime|life time|monthly|yearly|annual|weekly) (?:premium|access|plan|membership|subscription|pack)|(?:plan|pack|package|course|access)(?: ${IN_SENTENCE}{0,20}?)? (?:(?:sirf|only|just|@) ?${RS}?|(?:at|for) ${RS})${N}|${RS}${N}(?:/-)? only|members? (?:who|that|only)|(?:enrol|enroll|subscribe) (?:now|today|karo|kare)|to (?:enrol|enroll|subscribe)|paid (?:users?|clients?)`,
    'subscribe to (?:our|my)(?: [a-z]+){0,3}', '(?:my|our) (?:paid )?(?:course|webinar|class|workshop|masterclass|bootcamp)', 'profit[ -]?sharing', `(?:pay|give) (?:us|me) ${N} ?%`, 'share of (?:the |your )?profits?|commission (?:only|basis|on profits?|of)|(?:our|my|the|nominal|small) fees?|fees? (?:is|only|of|just)', `${N} ?% of (?:the |your |our )?profits?`, `(?:for|at) (?:just|only) ${RS}${N}`, `pay (?:only |just )?${RS}${N}${SUM}`, `${RS}${N}(?:/-)? ?(?:only )?(?:per|/|a) ?(?:month|year|mahina|week)`,
  ], unless: m => /^(?:premium|vip) (?:group|channel)$/.test(m) },
  { id: 'fee', weak: true, say: [
    '\\d+ ?% (?:discount|off)(?! to)', '(?:fees?|फीस|शुल्क) (?:bhar\\w*|jama|de do|dekar|do|भर\\S*|जमा|दो|दें|देकर)', `(?:sirf|keval|kewal|matra|bas|सिर्फ|केवल|मात्र) ${RS}?${N}(?: ?(?:rs|rupa?y\\w*|रुपये|रुपए))? ${ME}`, `${N} ${ME} (?:lifetime|life time|monthly|yearly|saal bhar|लाइफटाइम)`,
    '(?:पेड|प्रीमियम|वीआईपी) (?:ग्रुप|चैनल|मेंबर\\S*|प्लान|कॉल)|(?:मेंबरशिप|सदस्यता) (?:फीस|शुल्क|ले\\S*)', '(?:member|मेंबर|सदस्य) (?:ban\\w*|बन\\S*)|(?:course|webinar|कोर्स) (?:join|le ?lo|kharid\\w*|khareed\\w*|जॉइन|ले लो)|(?:mahine|month|महीने) (?:ka|का) (?:only |sirf |सिर्फ )?\\d[\\d,]{1,8} (?:lagega|lagta|hai|charge|लगेगा)', '(?:profit|munafa|मुनाफा|फायदा)(?: [^ .\\n]+)? (?:50[ -]?50|aadha[ -]aadha|adha[ -]adha|half[ -]half|आधा[ -]आधा)',
  ], unless: (m, s) => /%/.test(m) && !/courses?|group|channel|plans?|member|premium|join|subscri|calls?|webinar|advis|कोर्स|ग्रुप/.test(s) },
  { id: 'join', weak: true, say: [
    `(?:aaj|abhi|आज|अभी)(?: hi| ही)? (?:join|जॉइन|ज्वाइन) ${DO}`, `(?:premium|vip|paid|प्रीमियम|वीआईपी)(?: group| channel| ग्रुप| चैनल)? ${ME} (?:aa ?ja\\w*|aao|aaiye|aana|आ जा\\S*|आओ|आइए|आना)`,
    `(?:join|joining|jud\\w*|जुड\\S*|जॉइन|ज्वाइन|ज्वॉइन)(?: ${IN_SENTENCE}{0,40}?)? (?:group|channel|community|telegram|whatsapp|ग्रुप|चैनल)`, `(?:group|channel|ग्रुप|चैनल) ${IN_SENTENCE}{0,20}?(?:join|jud\\w*|जुड\\S*|जॉइन|ज्वाइन)`,
    '(?:free )?entry (?:in|to)(?: our| the| my)?(?: [a-z]+)? (?:group|channel)', 'access to (?:our|the|my)(?: [a-z]+){0,2} (?:group|channel)', 'join (?:fast|now|us|karo|kare|kijiye)|(?:expert|trading|jackpot|calls?|tips?) (?:group|channel)|(?:vip|premium|private|exclusive|inner|closed) (?:[a-z]+ )?(?:room|circle|club|community)', '(?:private|our|my|free|paid|official) (?:telegram|whatsapp)', '(?:telegram|whatsapp|ग्रुप|टेलीग्राम) (?:pe|par|me|mein|पर|में)|group me|follow (?:our|my|the) (?:channel|page)', '(?:to be|will be|get) added|add(?:ing)? you (?:to|in)', 'wa\\.me/[^ \\n]+|t\\.me/[^ \\n]+|telegram\\.me/[^ \\n]+|chat\\.whatsapp\\.com[^ \\n]*',
  ] },
  { id: 'sure', weak: true, say: [
    'sure ?-?shots?', '100 ?% (?:sure|safe|confirm\\w*|accura\\w*|genuine|profit|pakka)', 'g[ua]+r+[ae]n?t\\w*', 'assured|assured? returns?', 'risk ?-?free', '(?:no|zero)[ -]?(?:risk|loss|tension)', '(?:without|bina)(?: any)? (?:risk|loss)',
    '(?:fixed|confirm(?:ed)?|definite) (?:profits?|returns?|income|munafa)', 'pakk[aie]|pkk?a|pukka|pucca', '(?:can\'?t|cannot|never|not) (?:lose|fail|go wrong)|never (?:loses|fails)|always (?:wins?|profit\\w*)|all (?:were |are )?winners', '(?:gains?|profits?|returns?) (?:confirm|fix|pakka)', '(?:sure|fix|fixed|pakka|confirm) listing', 'sure (?:profits?|wins?|gains?|calls?|money|income|returns?|hai)|(?:fix|confirm|sure) (?:hai|milega|return|profit)', `(?:fixed|fix|flat) ${N} ?%|${N} ?% (?:fixed|fix)`,
    '(?:koi )?risk (?:nahi|nahin|nhi)|loss ka (?:koi )?chance (?:nahi|nahin|nhi)|likh ?(?:ke|kar) (?:le lo|dunga|deta)|stamp paper|blindly|aankh band',  'loss nahi hoga', `${N} ?(?:%|percent|प्रतिशत) (?:sahi|sach|सही|सटीक|एक्यूरेसी)`, 'paisa (?:wapas|vapas|waapas|return)|पैसे? वापस', '(?:paisa |paise |पैसा |पैसे )?(?:doob\\w*|dub\\w*|डूब\\S*) (?:ka |का )?(?:koi |कोई )?(?:chance |sawal |darr? |चांस |सवाल |डर )?(?:hi |ही )?(?:nahi|nahin|nhi|नहीं|नही)',
    '(?:aankh|ankh|aankhe|आंख|आँख|आंखें)(?: [^ .\\n]+)? (?:band|बंद)', 'loss (?:ka |ko )?(?:recover\\w*|cover|wapas)|(?:नुकसान|घाटा) (?:की भरपाई|वापस|रिकवर)', '(?:paisa|पैसा|रकम) (?:surakshit|सुरक्षित)', '(?:mera|apna) naam badal\\w*|मेरा नाम बदल\\S*', '[6-9]\\d ?%\\+? (?:accura\\w*|success\\w*|win ?rate|strike rate)',
    '(?:principal|capital|money|paisa)(?: is| amount is| amount)?(?: \\d+ ?%)? (?:safe|protected|secure)|capital protection|money ?-?back|definitely|surely|for sure|no chance of loss|never fails?', 'loss (?:hua|hoga|ho|hone par|to) (?:[^ .\\n]+ ){0,4}(?:dunga|denge|dega|mera|hamara)', '(?:bear|cover|refund|return|recover) (?:the |your |all |any |ur )*loss(?:es)?',
    '(?:fully|completely|totally|always) (?:safe|secure|protected)', '(?:नुकसान|घाटे|रिस्क|जोखिम) का (?:कोई )?(?:सवाल|डर|चांस)[^.\\n]{0,8}(?:नहीं|नही)|(?:loss|risk|nuksan) ka (?:koi )?(?:sawaal|sawal|darr?)[^.\\n]{0,8}(?:nahi|nahin|nhi)',
    'गारंटी\\S*|गारन्टी|नुकसान नहीं|(?:कोई )?(?:रिस्क|जोखिम) नहीं|फिक्स|शत प्रतिशत|100 प्रतिशत|पक्का|पक्की|पक्के|बिना (?:किसी )?(?:रिस्क|जोखिम)|निश्चित (?:मुनाफा|लाभ|रिटर्न)',
  ] },
  { id: 'inside', say: [
    'insider? (?:news|info\\w*|tips?|sources?|reports?)', '(?:source|someone|friend|contact|person)s? (?:inside|in|from inside) (?:the )?company', 'not (?:yet )?(?:public|announced)(?: yet)?', '(?:public|announce) nahi(?: hua| hui| kiya)?', 'before (?:it is|it\'s|its|the) (?:announced|announcement|public)',
    '(?:upar|andar|management|company) se (?:khabar|news|pata|confirm)|ऊपर से (?:खबर|पता)|before (?:the )?(?:public|others?|everyone|market) (?:finds?|knows?|gets?|comes?)',
    'andar ki (?:khabar|news|baat)|andar se (?:khabar|news|pata)|andar ka (?:aadmi|banda|admi)|अंदर से (?:खबर|पता|न्यूज)|अंदर का (?:आदमी|बंदा)|chup raho', 'confidential|keep (?:it|this) (?:a )?secret|secret (?:news|info\\w*|tip)|unpublished|leaked',
    '(?:my|our|a|his|her) source|source (?:in|from) (?:the )?(?:management|board|company)|source (?:is )?(?:reliable|confirmed?|pakka)|reliable source|(?:something|kuch) (?:very )?(?:big|bada)|(?:big )?news (?:is )?coming|(?:knows|jaanta hai|janta hai) (?:the )?promoters?|promoters? (?:ko|se) (?:jaanta|janta|pata)', '(?:nobody|no ?one)(?: else)? knows?(?: yet| about| this| it)?(?= ?(?:[.,!\\n]|$|yet|about))', 'do ?n[o\']?t tell (?:any\\w*|others|people)|tell no ?one|buy quietly',
    'अंदर की (?:खबर|बात|न्यूज)|अंदरूनी (?:खबर|जानकारी)|गुप्त',
  ], unless: (_, s) => /otp|password|m?pin(?![a-z])|cvv|ओटीपी|पासवर्ड/.test(s) },
  // Ordinary words, unless a share is spoken of.
  { id: 'inside', weak: true, say: [
    '(?:friend|brother|sister|cousin|uncle|aunt|husband|wife|relative|neighbou?r|someone i know|son|daughter)s? (?:who )?(?:works?|is working|worked) (?:there|inside|in (?:it|(?:the|that|this|their) (?:company|office|accounts|management|finance)))',
    '(?:dost|bhai|bhaiya|didi|chacha|mama|jaankar) (?:wahan|vahan|waha|udhar|usi company|company) (?:me |mein |main |pe |par )?(?:kaam|job|naukri)|दोस्त (?:वहां|वहाँ|कंपनी में) (?:काम|नौकरी)',
    `${KIN} (?:ji |जी )?(?:(?:usi|isi|us|is|उसी|इसी) )?(?:company|office|management|कंपनी|ऑफिस|मैनेजमेंट) ${ME} (?:manager|director|accountant|officer|kaam|job|naukri|bade|hai|hain|h|मैनेजर|डायरेक्टर|अकाउंटेंट|काम|नौकरी|है|हैं)`,
    '(?:kisi ko|किसी को)(?: bhi| भी)? (?:(?:mat|na|nahi|मत|न|ना|नहीं) (?:bata\\w*|bol\\w*|बता\\S*|बोल\\S*)|(?:bata\\w*|bol\\w*|बता\\S*|बोल\\S*) (?:mat|nahi|मत|नहीं))', `(?:chupchap|chup ?chaap|चुपचाप) ${TAKE}|${TAKE} (?:chupchap|chup ?chaap|चुपचाप)`,
    '(?:news|khabar|खबर|न्यूज)(?: [^ .,\\n]+){0,3}? (?:(?:nahi|nahin|nhi|नहीं) (?:aayi|aai|ayi|aaya|nikli|आई|आयी|निकली)|(?:aayi|aai|ayi|nikli|आई|आयी|निकली) (?:nahi|nahin|nhi|नहीं))', `(?:kal|कल) (?:[^ .\\n]+ ){0,2}(?:akhbaa?r|newspaper|news|tv|अखबार|न्यूज|टीवी) ${ME} (?:aa\\w*|आ\\S*)`,
  ] },
  { id: 'operator', say: [
    'operators?(?: based| driven| entry)?', 'big (?:players?|hands?|boys|bulls?)|smart money|punters?|whales?', `(?:fiis?|diis?|institutions?|funds?|fund house|promoters?) ${IN_SENTENCE}{0,30}?(?:loading|accumulating|quietly|silently|in bulk|secretly)`, '(?:price|stock|share) (?:will be |is being )?(?:pushed|pumped)', 'ऑपरेटर\\S*|बडे खिलाडी',
  ], unless: (m, s) => OTHER_OPERATOR.test(s) || (/operator|ऑपरेटर/.test(m) && /(?:^|[^a-z])(?:bus|train|gas|lift|machine|crane|cable|phone|ticket)(?![a-z])|बस |मशीन|लिफ्ट/.test(s) && !/shares?|stocks?|entry|target|circuit|शेयर/.test(s)) },
  { id: 'operator', weak: true, say: ['(?:bade|बडे) (?:fund|fund house|institution|फंड)(?: wale| वाले)?|bad[aei] (?:players?|khiladi|investors?|haath)|बड[ाेी] (?:खिलाडी|प्लेयर|निवेशक|हाथ)'] },
  { id: 'hurry', weak: true, say: [
    'buy now|act (?:now|fast)|hurry(?: up)?|jaldi|urgent(?:ly)?|immediately|join (?:now|fast)|fast entry', 'last (?:chance|day|date|few|\\d+)(?: seats?| slots?| days?| hours?)?(?: left)?', 'limited (?:seats?|time|period|offer|slots?|entry)', `only (?:today|for today|${N} (?:seats?|slots?|days?|hours?|hrs?))(?: left)?|today only`,
    `${N} (?:seats?|slots?|days?|hours?|hrs?) (?:left|remaining|only)`, '(?:buy|take|enter|entry|invest|book)(?: it| in)? (?:today|before|immediately)', '(?:buy|take|enter|invest|book|pay) (?:[^ .\\n]+ ){1,4}(?:today|immediately|right now)', 'before (?:the )?(?:budget|listing|rally|everyone|others)', '(?:transfer|deposit|send|pay) (?:it )?(?:now|today|immediately|fast)|today itself|(?:by|before|till) \\d{1,2}(?:[:.]\\d\\d)? ?(?:am|pm|baje|o\'?clock)', '(?:within|in)(?: the)?(?: next)? \\d+ (?:min(?:ute)?s?|hours?|hrs?)', 'load up|ends? soon|while it lasts|don\'?t sleep|few hours|get in now|almost (?:full|over|gone)|\\d{1,2} baje (?:tak|se pehle)', 'today or', 'fata ?fat|turant|foran|der (?:mat|na)|late mat', `invest ${IN_SENTENCE}{0,25}?today`, 'before (?:it\'?s|it is) too late|before (?:the )?market opens?',
    '(?:will be|gets?|be) (?:frozen|blocked|suspended|closed|deactivated)', '(?:offer|entry|window|registration|link|price|discount)s? (?:ends?|closes?|closing|expires?)', '(?:expir(?:es?|ing)|ends?|closing) (?:today|tonight|tomorrow)', 'don\'?t (?:miss|wait|delay)|do not (?:miss|wait|delay)|miss mat|closing soon|filling fast|grab (?:it |this )?(?:now|fast)|(?:book|enrol|enroll|pay|register|call) now|mat (?:miss|chod\\w*|chuk\\w*)', 'aaj hi|abhi (?:le|lo|buy|kharid\\w*|join|download)|kal subah|khul ?te hi',
    'जल्दी|फटाफट|देर (?:मत|न|ना)|तुरंत|आज ही|अभी (?:[^ ]+ )?(?:खरीद\\S*|ले|लो|जुड\\S*|डाउनलोड|लगा\\S*|निवेश)|आखिरी मौका|मौका (?:न|मत)|सिर्फ आज',
    '(?:mauka|मौका) (?:haath|hath|हाथ) (?:se|से)(?: [^ .\\n]+ (?:mat|na|मत|न|ना))?|(?:chook\\w*|chuk\\w*|चूक\\S*) (?:mat|na|मत|ना)|(?:miss|मिस) (?:mat|मत)', `(?:aaj|abhi|आज|अभी) (?:join|जॉइन|${TAKE})`, `(?:se|से) (?:pehle|pahle|पहले)(?: [^ .,\\n]+){0,2}? ${TAKE}`, '(?:तक|tak) (?:ही|hi)(?: [^ .\\n]+)? (?:ऑफर|मौका|offer|mauka)', '(?:offer|entry|group|admission|ऑफर|एंट्री|ग्रुप) (?:band|khatam|close|बंद|खत्म) (?:ho\\w*|हो\\S*)',
    'seats? (?:bach\\w*|baa?ki|khali)|सीटें? (?:बच\\S*|बाकी|खाली)', '(?:khul\\w*|खुल\\S*) (?:hi|ही)', '(?:dobara|phir|fir|wapas|दोबारा|फिर) (?:nahi|nahin|nhi|नहीं) (?:milega|milegi|aayega|मिलेगा|मिलेगी|आएगा)', '(?:usse|us se|isse|उससे|इससे) (?:pehle|pahle|पहले)(?: hi| ही)? (?:ghus\\w*|le\\w*|kharid\\w*|khareed\\w*|ले\\S*|खरीद\\S*|घुस\\S*)', 'pachta\\w*|पछता\\S*',
  ], unless: (m, s) => (/baje/.test(m) && !DEAL.test(s)) || (/^(?:call|order|phone|कॉल)/.test(s) && /jaldi|जल्दी/.test(m)) },
  { id: 'news', say: [
    '(?:big|huge|bada|mega|large|new) (?:orders?|deals?|contracts?)', `(?:orders?|contracts?|deals?) (?:worth|wins?|milne|mila|mili|received|of ${RS})`, '(?:wins?|won|bags?|bagged|gets?|got|received|secured|secures) (?:an? |the )?(?:[a-z]+ )?(?:orders?|contracts?|deal)', `${RS}?${N} ?(?:cr|crores?|lakhs?|करोड|लाख)(?: rupees| rs)?(?: ka| ki| का| की)? (?:orders?|contracts?|ऑर्डर|कॉन्ट्रैक्ट)`,
    'bonus (?:\\d ?: ?\\d|issue|shares?)|(?:declared?|announced?|declares|announces)(?: an?| the)?(?: interim| final| special)? (?:bonus|dividend|split|buy ?back)', 'dividends?|record date|ex-date|stock split|(?:before|after) (?:the )?(?:split|bonus)', 'merger|demerger|take ?over|taken over|acquisition|acquir(?:es?|ed|ing)|buy ?back|joint venture|tie-?up',
    'बोनस|डिविडेंड|लाभांश',
  ] },
  { id: 'news', weak: true, say: ['ऑर्डर|(?:बडी|नई) डील|बडा (?:प्रोजेक्ट|ठेका|कॉन्ट्रैक्ट)', '(?:bad[ai]|sarkari|govt|government) (?:orders?|deal|project|contract|theka|tender)|(?:order|project|contract|tender) (?:mil\\w*|aa raha|aane wala)'] },
  { id: 'results', say: ['results|q[1-4]|(?:ka|ki|q[1-4]|quarter(?:ly)?) results?|result (?:aa\\w*|ane|today|tomorrow)|net profit|quarterly (?:profit|numbers|results?)|earnings', 'नतीजा|नतीजे|नतीजों|रिजल्ट'], unless: (m, x) => (m === 'earnings' && /(?:times|x|to|multiple of)(?: its)? earnings/.test(x)) || /(?:group|channel|calls?|team|ग्रुप|कॉल) (?:ka|ki|ke|का|के) (?:results?|रिजल्ट)|(?:^|[^a-z])(?:exams?|boards|school|college|class|neet|jee|upsc|ssc|semester|blood|x-?ray|election|match)(?![a-z])|board ka|परीक्षा|एग्जाम|बोर्ड|स्कूल|चुनाव|मैच/.test(x) },
  { id: 'sebi', say: ['sebi[ -]*(?:regd?\\.?|registered|registration|register|approved|certified|recogni[sz]ed|ra|ria)', 'sebi (?:licen[cs]ed?|reg(?:n|istration)? ?(?:no|number)|authori[sz]ed|verified|permission)|(?:registered|licen[cs]ed|approved|authori[sz]ed|regulated) (?:with|by|under) sebi', '(?:registered|regd\\.?) (?:research analyst|investment advis[eo]r)', 'in[ahzp]\\d{6,12}', '(?:सेबी|sebi) (?:(?:se|ka|ke|से|का|के) )?(?:regist\\w*|approved|certified|रजिस्टर्ड|पंजीकृत|रजिस्ट्रेशन|मान्यता|अप्रूव्ड)'] },
  { id: 'option', say: ['\\d{2,6}(?:\\.\\d+)? ?(?:ce|pe|call|put)', '(?:call|put) options?|options? (?:call|trading|buying|selling)', '(?:nifty|bank ?nifty|finnifty|sensex) (?:fut|futures?)|futures|f&o|f and o|lot size'],
    // "48 pe hai" is "at 48" in Hinglish, and a put option is written 48 PE.
    unless: (m, s, typed) => /pe$/.test(m) && !/PE$/.test(typed) && !/nifty|sensex|option|premium|expiry|strike|(?:^|[^a-z])(?:ce|put)(?![a-z])/.test(s) },
];

const COMPILED = RULES.map(r => ({ ...r, res: r.say.map(s => words(s)) }));

/** Every match of a pattern that isn't denied, as [from, to] in the plain text. */
function hits(p: Plain, re: RegExp, unless?: (match: string, sentence: string, typed: string) => boolean): [number, number][] {
  const t = p.text;
  const out: [number, number][] = [];
  re.lastIndex = 0;
  for (let m = re.exec(t); m && out.length < 40; m = re.exec(t)) {
    const from = m.index + m[1].length, to = from + m[2].length;
    if (!denied(t, from, to) && !unless?.(m[2], t.slice(...sentence(t, from, to)), p.original.slice(p.at[from], p.at[to] ?? p.original.length).trim())) out.push([from, to]);
  }
  return out;
}

const number = (s: string) => Number(s.replace(/,/g, ''));

// ── targets ─────────────────────────────────────────────────────────────────

const LINK = `(?: price)?(?: is| of|:|-|=| ?@+| around| near| upto| up to| at| to)*[ :\\-=@]*${RS}?`;
const TARGETS = [
  words(`${TARGET}${LINK}(${N})`), words(`(${N}) (?:ka |का |की )?${TARGET}(?! ?[:\\-=@]? ?\\d| (?:hit|hue|hua|pure|poore|achieved?|complete))`),
  words(`(?:will|can|may|could|going to|should) (?:touch|reach|hit|cross|go to|see|become|be at)(?: up ?to)? ?${RS}?(${N})`), words(`(${N}) (?:tak |tk |ke paar |के पार |तक )?(?:${GOES}|paar|cross karega|touch karega)`),
  words(`(?:fair (?:value|price)|price objective|intrinsic value)(?: of| is|:)? ?${RS}?(${N})`), words(`${N} ?-?>+ ?${RS}?(${N})`),
  words(`(?:expected (?:at|price|to reach)|experts? says?|analysts? says?) ?${RS}?(${N})`),
];
/** The same in looser words, which are prices only where a share is spoken of: "30 ho jayega" may be somebody's age. */
const LOOSE_TARGETS = [
  words(`(${N}) (?:tak |tk |तक )?(?:paar |par |पार )?(?:karega|karegi|kar jayega|ho jayega|ho jaega|ho jayegi|dekhega|dikhega|dikhayega|chhuega|chuega|touch hoga|pahunchega|pahuchega|pakka|pakki|pkka|करेगा|हो जाएगा|हो जायेगा|देखेगा|दिखाएगा|छुएगा|पहुंचेगा|पहुँचेगा|पक्का)`),
  words(`${GOES} ${RS}?(${N})(?= ?(?:tak|तक|ke paar|के पार|[.,!\\n]|$))`),
  words(`(${N}) (?:tak|तक|tk) (?:ruk\\w*|hold|wait|rakh\\w*|le ja\\w*|रुक\\S*|रख\\S*|होल्ड)`), words(`(?:seedha|sidha|सीधा) ${RS}?(${N})`), words(`(${N}) (?:tak |तक )?(?:pahunch\\w*|pahuch\\w*|पहुंच\\S*) (?:jayega|jaega|sakta|जाएगा|सकता)`),
  words(`\\d[\\d,.]{0,12} (?:se|से) (?:seedha |sidha |सीधा )?(${N})(?= ?(?:[.,!\\n]|$))`),
];
/** "6 mahine me 200". */
const BY_THEN = words(`\\d{1,2} (?:din|hafte|mahine|mahino|saal|sal|दिन|हफ्ते|महीने|महीनों|साल) ${ME} ${RS}?(\\d{2,6})(?= ?(?:[.,!\\n]|$))`);
/** "Share price target 2027" is how websites title a page. */
const A_YEAR = /price targets? 20[2-4]\d$/;
/** What an unlisted share is said to list at is a promised gain. */
const LISTING = /listing $/;

const MOST_TARGETS = 20;
function targetsIn(t: string, about: boolean, named: boolean): { price: number; from: number; to: number }[] {
  const out: { price: number; from: number; to: number }[] = [];
  for (const re of named ? [...TARGETS, ...LOOSE_TARGETS, BY_THEN] : about ? [...TARGETS, ...LOOSE_TARGETS] : TARGETS) {
    re.lastIndex = 0;
    let n = 0;
    for (let m = re.exec(t); m && n < MOST_TARGETS; m = re.exec(t)) {
      const from = m.index + m[1].length, to = from + m[2].length, price = number(m[3]);
      if (/^ ?(?:%|x|percent|days?|months?|years?|weeks?|din|mahine|baje|log|seats?)/.test(t.slice(to)) || Number.parseFloat(m[2].replace(/,/g, '')) > price && /(?:se|से) /.test(m[2]) || !(price > 0) || A_YEAR.test(t.slice(Math.max(0, from - 12), to)) || LISTING.test(t.slice(Math.max(0, from - 8), from)) || denied(t, from, to)) continue;
      if (!out.some(o => o.from < to && from < o.to)) { out.push({ price, from, to }); n++; }
    }
  }
  return out.sort((a, b) => a.from - b.from).slice(0, MOST_TARGETS);
}

const IPO = /(?:^|[^a-z])(?:ipos?|gmp|gr[ae]y market|listing (?:gain|profit)s?)(?![a-z])|आईपीओ|जीएमपी/;
/** "Kal subah 9.15 pe buy karna": a time of day written with a dot, after a word for when. */
const CLOCK = /^(?:9|1[0-2]|[1-3])\.[0-5]\d$/, WHEN = /(?:^|[^a-z])(?:kal|aaj|subah|morning|tomorrow|today|monday|tuesday|wednesday|thursday|friday|market|open(?:s|ing)?|sharp|कल|आज|सुबह)(?: (?:ko|at|ke|sharp|exactly|theek|ठीक|को))? $/;

/** "Now at 480", "CMP 480", "buy at 480": a figure to hold against the last price. */
const NOW = [
  words(`(?:cmp|ltp|current (?:market )?(?:price|rate)|market price)${LINK}(${N})`),
  words(`(?:now|currently|today|abhi|still|trading|available|quoting)(?: only| just| trading| available)? ?(?:at|@+|around|near)(?: only| just| about| around)? ?${RS}?(${N})`),
  words(`(?:buy|entry|enter|accumulate)(?: (?!clos|open|join|call|start)[^ .,\\n\\d@]+){0,4}? ?(?:at|@+|around|near|:)(?: cmp| only| just)? ?${RS}?(${N})`),
  words(`(?:abhi|filhaa?l|अभी|फिलहाल)(?: bhi| to| sirf| भी| तो| सिर्फ)? ${RS}?(${N}) (?:${PE}|${ME}|ka|ke|का|के|rs|rupa?y\\w*|रुपये)`), words(`(${N}) (?:${PE}|${ME}|ka|ke|का|के)(?: (?:hai|aas paas|neeche|niche|आसपास|नीचे))? (?:abhi|lo|mil rah?a|mil rha|${TAKE}|अभी|मिल रहा)`),
];
function pricesIn(t: string): { price: number; from: number }[] {
  const out: { price: number; from: number }[] = [];
  for (const re of NOW) {
    re.lastIndex = 0;
    for (let m = re.exec(t), n = 0; m && n < 40; m = re.exec(t), n++) {
      const from = m.index + m[1].length, to = from + m[2].length, price = number(m[3]);
      if (/^ ?(?:%|x|percent|am|pm|baje|o'?clock|:\d|k|lakhs?|crores?|cr|days?|weeks?|months?|years?|din|mahine|discount|off)(?![a-z])/.test(t.slice(to)) || /^[:%]/.test(t.slice(to)) || (CLOCK.test(m[3]) && WHEN.test(t.slice(Math.max(0, from - 24), from + m[2].lastIndexOf(m[3])))) || !(price > 0) || denied(t, from, to)) continue;
      if (!out.some(o => o.from === from)) out.push({ price, from });
    }
  }
  return out.sort((a, b) => a.from - b.from).slice(0, 20);
}

// ── promised gains ──────────────────────────────────────────────────────────

const PER = '(?:daily|per day|a day|every day|each day|roz|rozana|weekly|per week|a week|every week|monthly|per month|a month|every month|har mahine|हर महीने|mahine ka|mahine ke|महीने का|महीने के|har hafte|हर हफ्ते|रोज|महीना|yearly|annually|per year|a year|every year|per annum|saalana|सालाना)';
const EARN = '(?:profits?|returns?|gains?|income|upside|munafa|kamai|fayda|मुनाफा|रिटर्न|फायदा|लाभ)';
/** After "profit" and before a percentage, these make it the company's own profit: "net profit rises 6%". */
const REPORTED = /(?:net|operating|gross|company'?s?) (?:profit|return)|(?:ris|rose|up|down|drop|crash|tariff|stake|fell|fall|grew|grow|jump|declin|increas|decreas|margin)/;
const PCT = words(`(${N})(?: ?(?:-|to|se) ?${N})? ?(?:%|percent|per cent|प्रतिशत)\\+? ?(?:[a-z]+ ){0,2}?(?:${EARN}|${PER}|upar|ऊपर|pakka|पक्का|kama\\w*|milega|milenge|fix|fixed|मिलेगा|(?:in|within)(?= (?:\\d|a |one|two|three|just|only|less)))`);
const PCT_AFTER = words(`(?:${EARN}|earn|give|kamao|kama\\w*)(${IN_SENTENCE}{0,20}?)(${N})(?: ?(?:-|to|se) ?${N})? ?(?:%|percent|per cent|प्रतिशत)`);
const TIMES = words(`(${N}) ?(?:x|times|guna|गुना)(?= (?:returns?|profits?|gains?|in|money|your|me|mein|ho|हो|में)|[ !.]*$|[ !.]*\\n)`), GUNA = words(`(${N}) ?(?:x|guna|गुना)(?! ?(?:fy|p/?e|book|earnings|sales|ebitda|eps|revenue|its|the|more|of))`);
const DOUBLE = words('(?:double|triple|dugna|duguna|doguna|teen guna|दोगुना|दुगुना|दुगना|डबल|तिगुना)');
const DOUBLED = words('(?:money|paisa|paise|amount|capital|investment|price|stock|share|पैसा|पैसे|(?:will|can|may|to|ho|in|your|my|the|hoga|jayega|karo|kare|हो))', 'u');
const INTO = words(`(?:invest|put|give|deposit|lagao|send)(?:ing)? ${RS}?(${N}) ?(k|lakh|l|thousand)?${IN_SENTENCE}{0,30}?(?:get|receive|becomes?|take|earn|make|milega) ${RS}?(${N}) ?(k|lakh|l|thousand)?`);
const LAKH = '(?:k|lakh|lac|l|thousand|hazaa?r|hajaa?r|crore|हजार|लाख|करोड)';
/** "1 lakh lagao 2 lakh le jao", "50 हजार के 80 हजार बने". */
const INTO_HINDI = [
  words(`${RS}?(${N}) ?(${LAKH})?(?: rs| rupa?y\\w*| रुपये| रुपए)? (?:lagao|lagaiye|laga do|lagaye|dalo|daalo|do|लगाओ|लगाइए|लगाएं|डालो|दो)${IN_SENTENCE}{0,20}? ${RS}?(${N}) ?(${LAKH})?(?: rs| rupa?y\\w*| रुपये| रुपए)? (?:le jao|pao|paao|paiye|kamao|lo|milega|milenge|ho jayega|ho jayenge|banao|wapas|ले जाओ|पाओ|पाइए|कमाओ|लो|मिलेगा|मिलेंगे|हो जाएंगे|वापस)`),
  words(`${RS}?(${N}) ?(${LAKH})? (?:ke|ka|se|के|का|से) ${RS}?(${N}) ?(${LAKH})? (?:bane|banaye|banao|bana (?:chuka|chuke|diye|liye|sakte)|ban gaye|ban jayenge|बने|बनाए|बनाओ|बन गए|बन जाएंगे)`),
];
const GROW = words(`(?:grow|turn|make|convert|change)(?: [^ .\\n]+){0,2} ${RS}?(${N}) ?(k|lakh|l|thousand|crore)? (?:in)?to ${RS}?(${N}) ?(k|lakh|l|thousand|crore)?`);
const BACK = words(`(?:invest|put|give|deposit|lagao)(?:ing)? ${RS}?(${N}) ?(k|lakh|l|thousand)?${IN_SENTENCE}{0,30}?(?:return|give back|pay back|pay you|give you|wapas) ${RS}?(${N}) ?(k|lakh|l|thousand)?`);
/** "I made 6%" tells what happened to somebody, and promises nothing. */
const MINE = /(?:^|[.!?\n] ?|i (?:have |only )?)(?:made|earned|got|lost)(?: about| around| only| nearly)? $/;
const EXIT = words(`(?:exit|sell|book)(?: ${IN_SENTENCE}{0,12}?)? (?:after|at|on|with) (${N}) ?(?:%|percent)`);
const VAGUE = [
  words('gap ?up (?:khul\\w*|open\\w*|hoga|dega)|multi ?-?baggers?|मल्टीबैगर|upper circuits?|(?:circuit|सर्किट) (?:lagega|lagegi|लगेगा|लगने|लगेगी)|(?:uc|circuit) (?:lagega|lagne|lagegi|pakka)|circuit to circuit|skyrocket\\w*|rocket (?:stock|share)|huge profits?|listing (?:gains?|expected)(?: at)?|crorepati|karodpati|करोडपति|लखपति|jackpot (?:stock|share)'),
  words(`(?:earn|kamao|kama\\w*|कमाए\\S*|कमाओ|कमाइए) ${IN_SENTENCE}{0,15}?(?:daily|${RS}?${N}|roz|रोज)`), words(`(?:get|receive|earn|pay you|milega|milenge) ${RS}?${N} (?:every|per|a|each) (?:day|week|month)`), words(`(?:daily|weekly|monthly|रोज) (?:income|profits?|earnings?|kamai|कमाई)`), words(`(?:रोज|हर महीने|roz|daily) ${IN_SENTENCE}{0,20}?(?:कमाए\\S*|कमाओ|kamao|kama\\w*)`),
];
const SIZE: Record<string, number> = { k: 1e3, thousand: 1e3, l: 1e5, lakh: 1e5, crore: 1e7, lac: 1e5, hazar: 1e3, hazaar: 1e3, hajar: 1e3, hajaar: 1e3, 'हजार': 1e3, 'लाख': 1e5, 'करोड': 1e7 };

function gainsIn(t: string): { pct: number | null; every: Gain['every']; from: number; to: number }[] {
  const out: { pct: number | null; every: Gain['every']; from: number; to: number }[] = [];
  const add = (pct: number | null, from: number, to: number) => {
    if (denied(t, from, to) || out.some(o => o.from < to && from < o.to && o.pct !== null)) return;
    const near = t.slice(Math.max(sentence(t, from, to)[0], from - 12), Math.min(sentence(t, from, to)[1], to + 14));
    const every = pct === null ? null : /daily|(?:per|a|every|each) day|roz|रोज/.test(near) ? 'day' : /weekly|(?:per|every) week|(?:har|हर) (?:haft|हफ्त)/.test(near) ? 'week' : /yearly|annually|(?:per|a|every) year|annum|saalana|सालाना/.test(near) ? 'year' : /monthly|(?:per|every) month|har mahine|mahine k[ae]|हर महीने|महीने क[ाे]/.test(near) ? 'month' : null;
    out.push({ pct, every, from, to });
  };
  const each = (re: RegExp, f: (m: RegExpExecArray, from: number, to: number) => void) => { re.lastIndex = 0; for (let m = re.exec(t), n = 0; m && n < 40; m = re.exec(t), n++) f(m, m.index + m[1].length, m.index + m[0].length); };
  each(EXIT, (m, from, to) => add(number(m[3]), from, to));
  for (const re of [INTO, GROW, BACK, ...INTO_HINDI]) each(re, (m, from, to) => { const a = number(m[3]) * (SIZE[m[4]] ?? 1), b = number(m[5]) * (SIZE[m[6]] ?? SIZE[m[4]] ?? 1); if (a > 0 && b > a) add((b / a - 1) * 100, from, to); });
  each(PCT, (m, from, to) => { if (!MINE.test(t.slice(Math.max(0, from - 26), from)) && !/ of (?:the |your )?profit/.test(m[2]) && !REPORTED.test(t.slice(Math.max(0, from - 20), from)) && !/drop|fall|crash|tariff|stake|growth/.test(m[2])) add(number(m[3]), from, to); });
  each(PCT_AFTER, (m, from, to) => { if (!REPORTED.test(t.slice(Math.max(0, from - 10), to)) && !/(?:pay|give) (?:us|me)/.test(m[3])) add(number(m[4]), from, to); });
  for (const re of [TIMES, GUNA]) each(re, (m, from, to) => { const x = number(m[3]); if (x > 1 && x <= 1000 && !/ at $/.test(t.slice(Math.max(0, from - 4), from))) add((x - 1) * 100, from, to); });
  each(DOUBLE, (m, from, to) => {
    const [lo, hi] = sentence(t, from, to), around = `${t.slice(Math.max(lo, from - 25), from)}  ${t.slice(to, Math.min(hi, to + 25))}`;
    if (/^ ?-?(?:digit|check|bed|decker|top|bottom)/.test(t.slice(to)) || (!DOUBLED.test(around) && !/(?:saal|sal|mahine|din|साल|महीने|दिन) (?:me|mein|में) $/.test(t.slice(Math.max(lo, from - 16), from))) || /message|msg|wale|scheme|मैसेज|वाले/.test(t.slice(to, Math.min(hi, to + 30)))) return;
    add(/tri|teen|ति/.test(m[2]) ? 200 : 100, from, to);
  });
  for (const re of VAGUE) each(re, (_, from, to) => add(null, from, to));
  return out.sort((a, b) => a.from - b.from);
}

// ── by when ─────────────────────────────────────────────────────────────────

const COUNT: Record<string, number> = { a: 1, an: 1, one: 1, ek: 1, 'एक': 1, two: 2, do: 2, 'दो': 2, three: 3, teen: 3, 'तीन': 3, four: 4, char: 4, 'चार': 4, five: 5, paanch: 5, panch: 5, 'पांच': 5, six: 6, chhe: 6, 'छह': 6, next: 1, last: 1, 'अगले': 1, agle: 1 };
const DAYS: [RegExp, number][] = [[/^(?:day|din|दिन)/, 1], [/^(?:week|haft|हफ्त|सप्ताह)/, 7], [/^(?:month|mahin|mnth|महीन|माह)/, 365 / 12], [/^(?:year|saal|sal|yr|साल|वर्ष)/, 365]];
const SPAN = words(`(${N}|${Object.keys(COUNT).join('|')})(?: ?(?:-|to|se) ?(${N}))?[ -]?((?:days?|din|दिन|weeks?|hafte|hafta|हफ्ते|हफ्ता|सप्ताह|months?|mahine|mahina|mahino|महीने|महीना|महीनों|माह|years?|saal|sal|yrs?|साल|वर्ष))`);
const SOON = words('intraday|btst|tomorrow|by tomorrow|this week|(?:this|is|iss|isi) (?:month|mahine)|(?:is|isi|इस|इसी) (?:hafte|हफ्ते)|(?:इस|इसी) महीने');
/** Before a span these make it something else: the price of a plan, or time gone by. */
const OTHER_SPAN = /(?:per|every|each|record date|\/|(?:free|calls|membership|access|valid|pay)(?: [^ .]+){0,2} for) ?$/;
export const LENGTHS: [Period, number][] = [['1w', 7], ['1m', 31], ['3m', 92], ['6m', 183], ['1y', 366], ['2y', 731], ['3y', 1096]];

function spansIn(t: string): { days: number; from: number }[] {
  const out: { days: number; from: number }[] = [];
  SPAN.lastIndex = 0;
  for (let m = SPAN.exec(t); m; m = SPAN.exec(t)) {
    const from = m.index + m[1].length, before = t.slice(Math.max(0, from - 30), from);
    if (/^a (?:day|week|month|year)/.test(m[2]) && !/(?:in|within) $/.test(before)) continue;
    if (OTHER_SPAN.test(before)) continue;
    const n = m[4] ? number(m[4]) : COUNT[m[3]] ?? number(m[3]);
    const unit = DAYS.find(([re]) => re.test(m[5]))![1];
    if (n > 0) out.push({ days: n * unit, from });
  }
  SOON.lastIndex = 0;
  for (let m = SOON.exec(t); m; m = SOON.exec(t)) out.push({ days: /month|mah|मह/.test(m[2]) ? 30 : /week|haft|हफ्त/.test(m[2]) ? 7 : 1, from: m.index + m[1].length });
  return out;
}

/** The time that goes with a claim: in its sentence, otherwise the nearest one anywhere near it. */
function spanFor(t: string, claims: { from: number; to: number }[]): number | null {
  const spans = spansIn(t);
  if (!spans.length || !claims.length) return null;
  const c = claims[0], [lo, hi] = sentence(t, c.from, c.to), far = (s: { from: number }) => Math.abs(s.from - c.from);
  const near = spans.filter(s => s.from >= lo && s.from < hi), rest = spans.filter(s => far(s) <= 200 && s.days > 1);
  const best = (near.length ? near : rest).sort((a, b) => far(a) - far(b))[0];
  return best ? best.days : null;
}

// ── the reading ─────────────────────────────────────────────────────────────

const MOST_QUOTES = 2;

/** `named`: whether a company was found in it, which makes it about shares. */
export function readMessage(message: string | Plain, named = false): Reading {
  const p = typeof message === 'string' ? plain(message) : message, t = p.text;
  const out: Reading = { found: {}, targets: [], now: [], gain: null, period: null, longer: false, number: null, ipo: IPO.test(t), cut: p.cut };
  const note = (id: Found, list: [number, number][]) => {
    const quotes: Quote[] = [...(out.found[id] ?? [])];
    for (const [from, to] of list.sort((a, b) => a[0] - b[0])) {
      const q = quote(p, from, to);
      if (quotes.length < MOST_QUOTES && !quotes.some(x => x.text === q.text)) quotes.push(q);
    }
    if (quotes.length) out.found[id] = quotes;
  };
  const gains = gainsIn(t), about = named || ABOUT.test(t), targets = targetsIn(t, about || gains.length > 0, named);
  const add = (weak: boolean) => { for (const r of COMPILED) if (!!r.weak === weak) note(r.id, r.res.flatMap(re => hits(p, re, r.unless))); };
  add(false);
  note('target', targets.map(x => [x.from, x.to]));
  note('gain', gains.map(x => [x.from, x.to]));
  if (about || Object.keys(out.found).length) add(true);
  if (!out.found.option) {
    out.targets = targets.map(x => ({ price: x.price, from: p.at[x.from] }));
    out.now = pricesIn(t).map(x => ({ price: x.price, from: p.at[x.from] }));
  }
  const sized = gains.find(g => g.pct !== null);
  if (gains.length) out.gain = sized ? { pct: Math.round(sized.pct! * 10) / 10, every: sized.every } : { pct: null, every: null };
  const every = sized?.every;
  const days = every ? { day: 1, week: 7, month: 30, year: 365 }[every] : spanFor(t, sized ? [sized, ...targets] : targets.length ? targets : gains);
  if (days !== null) {
    const fits = LENGTHS.find(([, d]) => days <= d);
    out.period = fits ? fits[0] : '3y';
    out.longer = !fits;
  }
  const no = /(?:^|[^a-z0-9])(in[ahzp] ?\d{6,12})(?![a-z0-9])/.exec(t);
  if (no) { const from = t.indexOf(no[1], no.index); out.number = p.original.slice(p.at[from], (p.at[from + no[1].length - 1] ?? 0) + 1); }
  return out;
}

/** The target (or, with `list`, another price) that goes with a company named at `from`, when the message names several: the first
 *  one before the next name. */
export function targetFor(r: Reading, from: number, others: number[], list = r.targets): number | null {
  if (!others.length) return list[0]?.price ?? null;
  const next = Math.min(...others.filter(o => o > from), Infinity);
  return list.find(x => x.from > from && x.from < next)?.price ?? null;
}
