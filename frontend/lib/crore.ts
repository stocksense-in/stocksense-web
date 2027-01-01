/** Crores the way the checks write them: ₹38,821 Cr, ₹4.58 L Cr. Apart from lib/checklist.ts, which passes it on, so that a page wanting only this loads only this. */
export function crore(v: number): string {
  const sign = v < 0 ? '-' : '';
  const a = Math.abs(v);
  if (a >= 100_000) return `${sign}₹${(a / 100_000).toFixed(2)} L Cr`;
  return `${sign}₹${Math.round(a).toLocaleString('en-IN')} Cr`;
}
