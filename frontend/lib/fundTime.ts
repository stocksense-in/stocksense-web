// How long money in a fund should be able to wait, and the day some funds end: from SEBI's category and the fund's name.
// Two funds of one broad kind can need very different times: an aggressive hybrid fund and an arbitrage fund are both "hybrid",
// and a gilt fund swings ten times as much as a liquid one. The goal planner's own line is the same: shares need five years.
// Pure, tested in lib/fundTime.test.ts.

export interface Named { name: string; group: string; category: string; tracks?: string | null }
export interface End { year: number; month: string | null }

const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
const SHARES = /\b(equity|midcap|smallcap|largemidcap|momentum|nifty ?(50|100|200|500))|\bnifty\d/i;

/** Whether an index fund named a mix of two lists holds bonds only: "Gilt Plus SDL" does, "LargeMidcap250 Plus G-Sec" doesn't. */
export const bondsOnly = (f: Named): boolean => f.category === 'Index Fund (Debt)' || /bharat bond/i.test(f.name)
  || (f.category === 'Index Fund (Hybrid)' && !SHARES.test(f.name) && /\b(gilt|sdl|g-?sec|bond)\b/i.test(f.name));

/** When a fund ends, from its name: index funds whose bonds all fall due together, and life-cycle funds. Null for the rest. */
export function endsOn(f: Named): End | null {
  if (/^Life Cycle\b/.test(f.category)) {
    const year = /\b(20[2-9]\d)\b/.exec(f.name);
    return year ? { year: Number(year[1]), month: null } : null;
  }
  const year = bondsOnly(f) ? /\b(20[2-6]\d)\b/.exec(f.name) : null;
  if (!year) return null;
  const month = /\b(jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)[a-z]*[\s-]*(?=20\d\d)/i.exec(f.name);
  return { year: Number(year[1]), month: month ? MONTHS.find(m => m.toLowerCase().startsWith(month[1].toLowerCase()))! : null };
}

export const endWords = (e: End): string => (e.month ? `${e.month} ${e.year}` : String(e.year));

/** What the end means for the person, on the day `today` ("2027-01-02"). */
export function endNote(f: Named, today: string): string | null {
  const e = endsOn(f);
  if (!e) return null;
  const last = `${e.year}-${String(e.month ? MONTHS.indexOf(e.month) + 1 : 12).padStart(2, '0')}`;
  if (/^Life Cycle\b/.test(f.category)) return `It is built to end in ${e.year}, moving from shares to bonds as that year comes closer. It suits money needed around then, not before.`;
  if (last < today.slice(0, 7)) return `Its bonds were due in ${endWords(e)}, so it may have closed already. Check with the fund house.`;
  return `Its bonds all fall due around ${endWords(e)}. Then it closes, and pays out what they are worth. Held until then, the ups and downs on the way matter less; sold earlier, it can be worth less than you put in.`;
}

/** `years`: the least that money should be able to wait, where the kind itself says so. */
export interface Wait { years: number | null; text: string }

/** Words by which a fund of funds, or a retirement fund's plan, says it holds shares. */
const NAMED_SHARES = /\bequity\b|\bnifty|\bbse\b|factor|sector|bharat 22|s&p|nyse|hang seng/i;

const FIVE = 'This kind is for money you won’t need for five years or more.';
const SAFE = 'It isn’t a deposit: the value can dip, and nobody guarantees it.';
const WAITS: Record<string, Wait> = {
  'Aggressive Hybrid': { years: 5, text: `Two thirds or more of it is in shares. The typical one fell by a quarter in early 2020. ${FIVE}` },
  'Balanced Advantage': { years: 5, text: `How much is in shares changes, and it falls when markets do: the typical one lost nearly a fifth in early 2020. ${FIVE}` },
  'Multi Asset Allocation': { years: 5, text: `Shares and gold in it can fall at once: the typical one lost almost a quarter in early 2020. ${FIVE}` },
  'Balanced Hybrid': { years: 5, text: `About half of it is in shares, so it can take years to come back from a fall. ${FIVE}` },
  'Equity Savings': { years: 3, text: 'Part of it is in shares, and the typical one fell by about 15% in early 2020. Leave the money for three years or more.' },
  'Conservative Hybrid': { years: 3, text: 'A small part is in shares, and the typical one fell by almost a tenth in early 2020. Leave the money for three years or more.' },
  'Arbitrage': { years: null, text: `It can earn next to nothing for some weeks, so it suits money you can leave for some months. ${SAFE}` },
  'Overnight': { years: null, text: `It lends for a day at a time, so it suits money you may need any day. ${SAFE}` },
  'Liquid': { years: null, text: `It lends for about three months at most, so it suits money you may need any day. ${SAFE}` },
  'Money Market': { years: null, text: `It lends for up to a year, so it suits money you can leave for some months. ${SAFE}` },
  'Ultra Short Term': { years: null, text: `It lends for a few months, so it suits money you can leave for some months. ${SAFE}` },
  'Ultra Short to Short Term': { years: null, text: `It lends for under a year, so it suits money you can leave for about a year. ${SAFE}` },
  'Credit Risk': { years: 3, text: 'A borrower can fail, and the value then drops in a day and can take years to come back, or never does. One of these funds lost almost three quarters. It isn’t for money you need by a date.' },
};
const SWINGS: Wait = { years: 3, text: `Its bonds are long, so its value falls when interest rates rise, and it can stay down for a year or more. It suits money that can wait three years or more. ${SAFE}` };
for (const c of ['Gilt', '10-year Constant Maturity Gilt', 'Long Term', 'Medium to Long Term', 'Dynamic Term']) WAITS[c] = SWINGS;

export function waitFor(f: Named): Wait {
  const known = WAITS[f.category];
  if (known) return known;
  if (endsOn(f)) return { years: null, text: '' }; // endNote says it
  if (f.tracks === 'Gold' || f.tracks === 'Silver') return { years: 5, text: `${f.tracks} earns nothing by itself and can stay down for years. Keep it to a small part of money that can wait.` };
  if (bondsOnly(f) || f.group === 'Debt') return { years: 1, text: `It can dip for some months when interest rates rise, so it suits money that can wait a year or more. ${SAFE}` };
  if (NAMED_SHARES.test(f.name) && !/hybrid|debt/i.test(f.name) && !/plus arbitrage/i.test(f.name)) return { years: 5, text: `Shares can stay down for years. ${FIVE}` };
  if (f.group === 'Equity' || f.category === 'Index Fund (Equity)' || f.category === 'Index Fund (Hybrid)' || f.category === 'FoF Overseas') {
    return { years: 5, text: `Shares can stay down for years. ${FIVE}` };
  }
  return { years: null, text: 'How long depends on what it holds, so look that up first. Gold, overseas and share-based funds can stay down for years.' };
}
