import { fmtRupees } from '@/lib/api';
import { RULES, SLABS, type Part, type Term } from '@/lib/tax';
import { fmtDate } from '@/lib/dates';
import { Select } from '../../ui/Field';
import { Table } from '../../ui/Table';
import { Gain } from '../practice/money';

export const rs = (v: number) => fmtRupees(v, 0);
const amount = (n: number) => n.toLocaleString('en-IN', { maximumFractionDigits: 3 });
export const TERMS: Record<Term, string> = { short: 'Short-term', long: 'Long-term' };

/** Asked only when something is taxed at it. */
export function SlabSelect({ value, onChange }: { value: number; onChange: (v: number) => void }) {
  return <Select label="Your highest income tax rate" value={String(value)} onChange={v => onChange(Number(v))}
    hint="Some gains here are added to your income and taxed at this rate. Not sure? 30% is the highest."
    options={SLABS.map(s => ({ id: String(s), label: s ? `${s}%` : 'I pay no income tax' }))} />;
}

/** One row for each purchase. Names are for a list of several holdings. */
export function LotTable({ rows, caption }: { rows: (Part & { name?: string; key: string; sold?: true; whole?: boolean })[]; caption: string }) {
  const named = rows.some(r => r.name);
  return (
    <Table caption={caption} rows={rows} rowKey={r => r.key} tall={rows.length > 10}
      columns={[
        ...(named ? [{ key: 'name', label: 'What', cell: (r: Part & { name?: string }) => r.name }] : []),
        { key: 'bought', label: 'Bought', cell: r => <>{fmtDate(r.bought)}{r.free ? <small className="nx-note"> (bonus, cost ₹0)</small> : null}</> },
        { key: 'qty', label: 'How many', num: true, cell: r => (r.whole ? 'All' : amount(r.qty)) },
        { key: 'gain', label: 'Gain or loss', num: true, cell: r => <Gain value={r.gain} /> },
        { key: 'term', label: 'Counts as', cell: r => TERMS[r.term] },
        { key: 'from', label: 'Long-term from', cell: r => (r.sold ? 'Sold' : r.term === 'long' ? 'Now' : r.longFrom ? fmtDate(r.longFrom) : 'Never') },
      ]} />
  );
}

/** The rates behind the figures shown, only for the kinds of things in them. */
export function Rates({ parts, slab, load }: { parts: Part[]; slab: number; /** Exit loads are counted here, when they are known. */ load?: boolean }) {
  const has = (k: Part['kind']) => parts.some(p => p.kind === k);
  return (
    <>
      {has('equity') ? <p><strong>Shares and share funds.</strong> Sold within 12 months, the gain is taxed at {RULES.short * 100}%. After that, {RULES.long * 100}%, and the first {rs(RULES.exempt)} of such gains each financial year is free.</p> : null}
      {has('other') ? <p><strong>Gold, overseas and evenly mixed funds.</strong> Sold within 24 months, the gain is taxed like your income ({slab}% here). After that, {RULES.long * 100}%, with no free part.</p> : null}
      {has('listed') ? <p><strong>Gold, silver and foreign ETFs.</strong> Sold within 12 months, the gain is taxed like your income ({slab}% here). After that, {RULES.long * 100}%, with no free part.</p> : null}
      {has('debt') ? <p><strong>Bond funds and ETFs.</strong> Units bought since April 2023 are taxed like your income ({slab}% here), however long you keep them.</p> : null}
      <p><strong>Also counted.</strong> The oldest shares or units are sold first. Charges lower the gain, except STT. Cess of {RULES.cess * 100}% is added to the tax. Losses are set against gains where the law allows it.</p>
      <p><strong>Not counted.</strong> Losses from earlier years, any unused part of your tax-free income{load ? ' and' : ','} the surcharge on very high incomes{load ? '' : ', and exit loads on funds'}. We checked the rules on {fmtDate(RULES.checked)}; a Budget can change them.</p>
    </>
  );
}
