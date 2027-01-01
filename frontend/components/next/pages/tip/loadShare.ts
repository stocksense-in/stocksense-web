// Asks for one share. It brings the checks of a company with it, so it is loaded with the first share (useTip.ts).
import { api } from '@/lib/api';
import { todayIST } from '@/lib/calendar';
import { loadOnce } from '../compare/useCompare';
import type { Got } from './useTip';

export async function loadShare(symbol: string): Promise<Got> {
  const company = await loadOnce(symbol);
  if (company === 'unknown') { const sme = await api.sme(symbol); return sme ? { sme } : 'unknown'; }
  if (typeof company === 'string') return company;
  const has = company.detail.available.trading;
  const [trading, dates] = await Promise.all([has ? api.trading(symbol) : null, api.calendar({ symbols: symbol, from: todayIST(), limit: 10 })]);
  return { company, trading: has && !trading ? undefined : trading, dates: dates?.events ?? null };
}
