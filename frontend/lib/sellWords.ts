// How big a company is, and how easily a small holding of its shares could be sold, in words. Used wherever little-known companies are listed.

/** Size, as the rest of the site groups it (lib/checklist.ts). `cap` is in ₹ crore. */
export function sizeWords(cap: number | null | undefined): string {
  return cap == null ? 'Size not known' : cap >= 100_000 ? 'Large' : cap >= 30_000 ? 'Mid-sized' : cap >= 5_000 ? 'Small' : 'Very small';
}

/** Lines drawn in lib/tipCheck.ts: a ₹25,000 holding should be at most a tenth of a day's trading, and under ₹1 crore a day is little. */
export const EASY = 1e7, HARD = 250_000;
/** How easily ₹25,000 of it could be sold. */
export function sellWords(typical: number | null | undefined): { text: string; care: boolean } {
  if (typical == null) return { text: 'How much is traded isn’t known', care: false };
  if (typical <= 0) return { text: 'Hard to sell: on most days nobody trades it', care: true };
  if (typical < HARD) return { text: 'Hard to sell: very little is traded', care: true };
  return typical < EASY ? { text: 'Little traded: a few large orders move the price', care: true } : { text: 'Traded enough to sell a small holding in a day', care: false };
}

const rs = (v: number): string => `₹${v.toLocaleString('en-IN', { maximumFractionDigits: v < 100 ? 2 : 0 })}`;
/** What one share costs beside the money someone has. Null without a price. A fifth of it or more is said to be a lot, because shares are bought whole. */
export function oneShare(price: number | null | undefined, amount: number | null): { text: string; care: boolean } | null {
  if (price == null || !(price > 0)) return null;
  const cost = `One share costs ${rs(price)}`;
  if (!amount || amount <= 0) return { text: cost, care: false };
  if (price > amount) return { text: `${cost}, more than your ${rs(amount)}`, care: true };
  const part = (100 * price) / amount;
  return { text: `${cost}, ${part < 1 ? 'under 1%' : `${Math.round(part)}%`} of your ${rs(amount)}`, care: part >= 20 };
}
