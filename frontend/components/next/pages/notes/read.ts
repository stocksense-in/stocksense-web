// Asks for the figures behind one company's note and reads them. It brings the checks of a company with it, so it is loaded with the first note
// (useReadings.ts).
import { api } from '@/lib/api';
import { debtCheck, priceCheck, promoterCheck } from '@/lib/checklist';
import { growthOf } from '@/lib/compare';
import { reading, type Reading } from '@/lib/notes';
import { LENDERS } from '@/lib/profileBook';

let active = 0;
const waiting: (() => void)[] = [];
async function turn() {
  if (active >= 3) await new Promise<void>(go => waiting.push(go));
  active++;
}

export async function fetchReading(symbol: string): Promise<{ reading: Reading | null; whole: boolean }> {
  await turn();
  try {
    const d = await api.stock(symbol);
    if (!d) return { reading: null, whole: false };
    const [fin, holders, dividends] = await Promise.all([
      d.available.financials ? api.financials(symbol) : null, d.available.holders ? api.holders(symbol) : null, d.available.dividends ? api.dividends(symbol) : null,
    ]);
    const lender = !!d.stock.sector && LENDERS.has(d.stock.sector);
    const i = { stock: d.stock, score: d.score, fin, holders, events: null, lender };
    return {
      reading: reading({ stock: d.stock, score: d.score, fin, holders, dividends, lender, growth: growthOf(fin, d.stock.cagr),
        checks: { debt: debtCheck(i), price: priceCheck(i), promoters: promoterCheck(holders, d.stock.promoter) } }, new Date()),
      whole: (!d.available.financials || !!fin) && (!d.available.holders || !!holders) && (!d.available.dividends || !!dividends),
    };
  } finally {
    active--;
    waiting.shift()?.();
  }
}
