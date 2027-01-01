// What of someone's own money is for companies they pick themselves: the same part a plan on Money to invest sets aside for them,
// so that Fits my profile, a company's page and Compare don't size a share by all of it. Without that part, `why` says what the
// plan says. The rules come in as an argument, so this file has no value imports. Pure, tested in lib/shareMoney.test.ts.
import type { Horizon, Profile, Risk } from './profile';

export interface ShareRules {
  inCompanies: typeof import('./goals').inCompanies;
  yearsFor: typeof import('./invest').yearsFor;
  stockRhythm: typeof import('./invest').stockRhythm;
  sizing: typeof import('./profile').sizing;
}
export type WhyNone = NonNullable<ReturnType<typeof import('./goals').inCompanies>['why']>;

export interface ShareMoney {
  /** All they are investing: at once, or a month. */
  of: number; monthly: boolean;
  /** The part for companies they pick, and why when that is nothing. */
  rupees: number; why: WhyNone | null;
  /** That part over so many companies. A month at a time it buys one company every `every` months. */
  holdings: number; perStock: number; every: number;
  /** When it is only too little: the amount from which a plan holds companies. */
  from: number | null;
}

/** Null while they have given no amount at all. What they have now goes before what they can add each month. */
export function shareMoney(p: Pick<Profile, 'horizon' | 'risk' | 'sectors' | 'version'>, capital: number | null, budget: number | null, r: ShareRules): ShareMoney | null {
  const monthly = capital === null, of = capital ?? budget;
  if (of === null || !(of > 0)) return null;
  const years = r.yearsFor(p.horizon), { rupees, why } = r.inCompanies(of, years, p.risk, monthly);
  const none = { of, monthly, rupees: 0, holdings: 0, perStock: 0, every: 1 };
  if (rupees <= 0) return { ...none, why: why ?? 'size', from: why === 'size' || why === null ? holdsFrom(years, p.risk, monthly, r) : null };
  const size = (capital: number) => r.sizing({ version: p.version, horizon: p.horizon, risk: p.risk, sectors: p.sectors, capital });
  if (!monthly) return { ...none, rupees, why: null, ...size(rupees), from: null };
  const { every, perBuy } = r.stockRhythm(rupees);
  return { ...none, rupees, why: null, holdings: size(1e9).holdings, perStock: perBuy, every, from: null };
}

/** The first amount, to the nearest ₹1,000, for which a plan holds any company. */
export function holdsFrom(years: number, risk: Risk, monthly: boolean, r: Pick<ShareRules, 'inCompanies'>): number | null {
  for (let a = 1_000; a <= 1_000_000; a += 1_000) if (r.inCompanies(a, years, risk, monthly).rupees > 0) return a;
  return null;
}

const rs = (v: number) => `₹${Math.round(v).toLocaleString('en-IN')}`;
const SOON: Record<Horizon, string> = { '3m': 'within three months', '1y': 'within a year', '3y': 'within three years', '5y': '' };

/** The same for every page: how much is for companies they pick, or why none of it is. */
export function shareWords(m: ShareMoney, horizon: Horizon): string {
  const all = `${rs(m.of)}${m.monthly ? ' a month' : ''}`;
  if (m.why === null) {
    return m.monthly ? `Of ${all}, a plan sets about ${rs(m.rupees)} aside for companies you pick: one company ${m.every === 1 ? 'a month' : `every ${m.every} months`}, about ${rs(m.perStock)} each time. The rest goes into funds.`
      : `Of ${all}, a plan puts about ${rs(m.rupees)} in companies you pick: ${m.holdings === 1 ? 'one company' : `${m.holdings} companies, about ${rs(m.perStock)} in each`}. The rest goes into funds.`;
  }
  return {
    soon: `You may need your money ${SOON[horizon]}, so a plan keeps it out of shares: they can fall by a third and take years to recover.`,
    time: `With under five years, a plan for ${all} uses funds only: one bad company may not have time to recover.`,
    risk: `You’d sell in a fall, and one company can fall much further than a fund. So a plan for ${all} uses funds only.`,
    size: `${all} is too little to spread over several companies, so a plan keeps it in funds.${m.from === null ? '' : ` Companies you pick come in from about ${rs(m.from)}${m.monthly ? ' a month' : ''}.`}`,
  }[m.why];
}
