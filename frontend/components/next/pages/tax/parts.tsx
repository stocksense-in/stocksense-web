import { fmtRupees } from '@/lib/api';
import { CHECKED, rulesOfYear, rulesOn } from '@/lib/rules';
import { changes, changeText } from '@/lib/rulesChanges';
import { monthYear, pct } from '@/lib/rulesWords';
import { slabsOn, yearOf, type Part, type Term } from '@/lib/tax';
import { fmtDate } from '@/lib/dates';
import { Select } from '../../ui/Field';
import { Table } from '../../ui/Table';
import { Gain } from '../practice/money';

export const rs = (v: number) => fmtRupees(v, 0);
const amount = (n: number) => n.toLocaleString('en-IN', { maximumFractionDigits: 3 });
export const TERMS: Record<Term, string> = { short: 'Short-term', long: 'Long-term' };

/** Asked only when something is taxed at it. */
export function SlabSelect({ value, onChange, day }: { value: number; onChange: (v: number) => void; day: string }) {
  const slabs = slabsOn(day);
  return <Select label="Your highest income tax rate" value={String(value)} onChange={v => onChange(Number(v))}
    hint={`Some gains here are added to your income and taxed at this rate. Not sure? ${Math.max(...slabs)}% is the highest.`}
    options={slabs.map(s => ({ id: String(s), label: s ? `${s}%` : 'I pay no income tax' }))} />;
}

/** A first year's pay can be under the amount nobody pays tax on. What is left of that amount covers gains like these, which the sums here leave
 *  out. The rebate, which brings the tax on a larger salary to nothing, doesn't cover them, and the two are easily taken for one another. Only for
 *  gains with a rate of their own: what is taxed as income asks for the person's rate instead. */
export function LowIncome() {
  return <p className="nx-note"><strong>Earning little this year?</strong> The first part of everyone’s yearly income is in the 0% tax slab. If you live in India and your pay doesn’t fill that slab, the gain goes into what is left of it, and this tax can be less, or nothing. If you pay no tax only because of the rebate, you’d still owe it. We don’t know your income, so this isn’t counted.</p>;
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

/** The rates behind the figures shown, only for the kinds of things in them. `day` is the day of the sale, or today. */
export function Rates({ parts, slab, day, load }: { parts: Part[]; slab: number; day: string; /** Exit loads are counted here, when they are known. */ load?: boolean }) {
  const has = (k: Part['kind']) => parts.some(p => p.kind === k), RULES = rulesOn(day), year = rulesOfYear(day);
  const begun = changes(yearOf(day).start, day).map(changeText); // rules that began during this year: older sales keep the ones before
  return (
    <>
      {has('equity') ? <p><strong>Shares and share funds.</strong> Sold within {RULES.months.equity} months, the gain is taxed at {pct(RULES.short)}. After that, {pct(RULES.long)}, and the first {rs(year.exempt)} of such gains each financial year is free.</p> : null}
      {has('other') ? <p><strong>Gold, overseas and evenly mixed funds.</strong> Sold within {RULES.months.other} months, the gain is taxed like your income ({slab}% here). After that, {pct(RULES.longOther)}, with no free part.</p> : null}
      {has('listed') ? <p><strong>Gold, silver and foreign ETFs.</strong> Sold within {RULES.monthsListed} months, the gain is taxed like your income ({slab}% here). After that, {pct(RULES.longOther)}, with no free part.</p> : null}
      {has('debt') ? <p><strong>Bond funds.</strong> Units bought since {monthYear(RULES.debtFrom)} are taxed like your income ({slab}% here), however long you keep them.</p> : null}
      {has('listedDebt') ? <p><strong>Bond ETFs.</strong> Units bought since {monthYear(RULES.debtFrom)} are taxed like your income ({slab}% here), however long you keep them. Older ones pay {pct(RULES.longOther)} once held over {RULES.monthsListed} months, with no free part.</p> : null}
      <p><strong>Also counted.</strong> The oldest shares or units are sold first. Charges lower the gain, except STT. Cess of {pct(year.cess)} is added to the tax. Losses are set against gains where the law allows it.</p>
      <p><strong>Not counted.</strong> Losses from earlier years, any unused part of your tax-free income{load ? ' and' : ','} the surcharge on very high incomes{load ? '' : ', and exit loads on funds'}. We checked the rules on {fmtDate(CHECKED.on)}; a Budget can change them.</p>
      {begun.map(t => <p key={t}><strong>Changed during this year.</strong> {t} A sale goes by the rules of its own day.</p>)}
    </>
  );
}
