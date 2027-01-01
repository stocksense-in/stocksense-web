// Rupee amounts as people type and read them in India: 1,50,000 · 1.5 lakh · 2 cr.
// Pure, tested in lib/inr.test.ts. Display formatting stays in lib/api.ts (fmtRupees, fmtCrore).

const UNIT: Record<string, number> = { k: 1e3, thousand: 1e3, l: 1e5, lac: 1e5, lakh: 1e5, lakhs: 1e5, cr: 1e7, crore: 1e7, crores: 1e7 };

/** Reads "₹1,50,000", "1.5 lakh" or "2cr"; null when it isn't an amount. */
export function parseAmount(text: string): number | null {
  const m = /^\s*(?:₹|rs\.?|inr)?\s*(\d[\d,]*(?:\.\d*)?|\.\d+)\s*([a-z]+)?\s*$/i.exec(text);
  if (!m) return null;
  const n = Number(m[1].replace(/,/g, ''));
  const unit = m[2] ? UNIT[m[2].toLowerCase()] : 1;
  return Number.isFinite(n) && unit ? Math.round(n * unit * 100) / 100 : null;
}

/** 150000 → "1,50,000", the way it is written on a cheque. */
export const groupIndian = (n: number, digits = 2): string => n.toLocaleString('en-IN', { maximumFractionDigits: digits });

/** 150000 → "1.5 lakh"; under a thousand there is nothing to shorten. */
export function inWords(n: number): string {
  const say = (v: number, unit: string) => `${v.toLocaleString('en-IN', { maximumFractionDigits: 2 })} ${unit}`;
  if (n >= 1e7) return say(n / 1e7, 'crore');
  if (n >= 1e5) return say(n / 1e5, 'lakh');
  if (n >= 1e3) return say(n / 1e3, 'thousand');
  return '';
}

/** Rupees in words people use: "₹1,305 crore", "₹7.4 lakh", "₹10,657". lib/tipCheck.ts has its own, the same: it runs nothing from elsewhere. */
export function rupees(v: number): string {
  const num = (x: number, digits = 0) => x.toLocaleString('en-IN', { maximumFractionDigits: digits });
  const a = Math.abs(v);
  if (a >= 1e7 - 5e4) return `₹${num(v / 1e7, a >= 1e8 ? 0 : 1)} crore`;
  if (a >= 1e5 - 50) return `₹${num(v / 1e5, a >= 1e6 ? 0 : 1)} lakh`;
  return `₹${num(v)}`;
}

/** 1st, 2nd, 3rd, 4th. */
export function ordinal(n: number): string {
  const t = n % 100;
  const s = t >= 11 && t <= 13 ? 'th' : n % 10 === 1 ? 'st' : n % 10 === 2 ? 'nd' : n % 10 === 3 ? 'rd' : 'th';
  return `${n}${s}`;
}

/** An amount that is in ₹ crore already, as the questions before buying and the work finder show it. */
export function crore(v: number): string {
  const sign = v < 0 ? '-' : '';
  const a = Math.abs(v);
  if (a >= 100_000) return `${sign}₹${(a / 100_000).toFixed(2)} L Cr`;
  return `${sign}₹${Math.round(a).toLocaleString('en-IN')} Cr`;
}
