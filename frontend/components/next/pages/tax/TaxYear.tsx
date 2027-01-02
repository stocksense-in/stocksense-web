import { useMemo, useState, type ReactNode } from 'react';
import { setBought, type HoldingsState } from '@/lib/holdings';
import { fmtDate } from '@/lib/dates';
import { type EtfQuote, etfTaxKind } from '@/lib/etfHeld';
import type { Portfolio } from '@/lib/paper';
import { useLate } from '@/lib/pricesAsOfStore';
import { dayInIndia, fundKey, fundKind, heldNow, practiceHistory, soldIn, yearOf, yearTax, type History, type Holding } from '@/lib/tax';
import { rulesOfYear, rulesOn } from '@/lib/rules';
import { count, monthYear } from '@/lib/rulesWords';
import { useSlab } from '@/lib/taxStore';
import { Button } from '../../ui/Button';
import { Card, SectionHeader } from '../../ui/Card';
import { Dialog } from '../../ui/Dialog';
import { Disclosure } from '../../ui/Disclosure';
import { Input } from '../../ui/Field';
import { ProgressBar } from '../../ui/Meter';
import { Stat, StatGrid } from '../../ui/Stat';
import { Skeleton } from '../../ui/State';
import { Gain } from '../practice/money';
import { LotTable, LowIncome, Rates, rs, SlabSelect } from './parts';
import '../tax.css';

type Sold = ReturnType<typeof soldIn>;
/** `whole`: only its value is known, not how many units. */
type Now = Omit<ReturnType<typeof heldNow>, 'holdings'> & { holdings: (Holding & { whole?: boolean })[] };
const names = (list: string[]) => list.length > 3 ? `${list.slice(0, 3).join(', ')} and ${list.length - 3} more` : list.join(', ');

/** A financial year's gains and tax in one card: a sketch to learn from, never something to file. */
function Sketch({ title, sold, now, waiting, children }: { title: string; sold?: Sold; now: Now; waiting?: boolean; children?: ReactNode }) {
  const [slab, setSlab] = useSlab();
  const late = useLate();
  const today = dayInIndia(new Date()), year = yearOf(today), rules = rulesOfYear(today);
  const done = (sold?.sales ?? []).flatMap(s => s.parts), held = now.holdings.flatMap(h => h.parts);
  const soFar = yearTax(done, slab, today), all = yearTax([...done, ...held], slab, today);
  const free = sold ? soFar : all; // real sales aren't known here, only what selling now would use
  const unrealised = yearTax(held, slab, today), shown = [...done, ...held];
  const why = (w: string) => now.unknown.filter(u => u.why === w).map(u => u.name);
  const kind = why('kind'), history = [...new Set([...why('history'), ...(sold?.unknown ?? [])])].filter(n => !kind.includes(n)), price = why('price');
  const rows = [
    ...(sold?.sales ?? []).flatMap(s => s.parts.map((x, i) => ({ ...x, key: `s${s.id}-${i}`, name: `${s.name}, sold ${fmtDate(s.day)}`, sold: true as const }))),
    ...now.holdings.flatMap(h => h.parts.map((x, i) => ({ ...x, key: `${h.key}-${i}`, name: h.name, whole: h.whole }))),
  ];
  return (
    <Card className="tx-year nx-stack">
      <SectionHeader title={title} sub={`April ${year.start.slice(0, 4)} to March ${year.end.slice(0, 4)}. A sketch to learn from, not a tax return or tax advice.`} />
      {waiting ? <Skeleton h={90} /> : !shown.length ? null : (
        <>
          <StatGrid>
            {sold ? <Stat label="Tax on sales so far" value={rs(soFar.tax)} note={done.length ? <>Short-term <Gain value={soFar.short} />, long-term <Gain value={soFar.long} /></> : 'Nothing sold this year'} /> : null}
            <Stat label={`Tax if you ${sold ? 'also ' : ''}sold everything ${late ? 'at these prices' : 'today'}`} value={rs(all.tax)} note={held.length ? <>Short-term <Gain value={unrealised.short} />, long-term <Gain value={unrealised.long} />, on paper</> : 'Nothing held'} />
          </StatGrid>
          <div className="tx-free">
            {sold ? <p>Free long-term gains this year: <strong className="nx-num">{rs(soFar.exemptUsed)}</strong> used, <strong className="nx-num">{rs(soFar.exemptLeft)}</strong> left.</p>
              : <p>Selling it all would use <strong className="nx-num">{rs(free.exemptUsed)}</strong> of this year’s {rs(rules.exempt)} of free long-term gains, if you’ve sold nothing else.</p>}
            <ProgressBar value={free.exemptUsed} max={rules.exempt} label="Free long-term gains used this year" />
            <p className="nx-note">Only for listed shares and share funds. What isn’t used by 31 March doesn’t carry over.</p>
          </div>
          {soFar.carry.short + soFar.carry.long >= 1 ? <p>Losses not yet set against a gain: {rs(soFar.carry.short + soFar.carry.long)}. With a return filed on time, they can be used in the next {count(rules.carryYears)} years.</p> : null}
          {(all.tax >= 1 || soFar.tax >= 1) && shown.some(x => x.kind === 'equity') ? <LowIncome /> : null}
          {shown.some(x => x.kind !== 'equity') ? <div className="tx-free"><SlabSelect value={slab} onChange={setSlab} day={today} /></div> : null}
        </>
      )}
      {kind.length ? <p className="nx-note">Left out: {names(kind)}. Funds and ETFs of this kind can be taxed in different ways, and what we know of them doesn’t tell which.</p> : null}
      {history.length ? <p className="nx-note">Left out: {names(history)}. Some of the trades or share changes behind it aren’t saved here, so it can’t be worked out.</p> : null}
      {price.length && !waiting ? <p className="nx-note">Left out: {names(price)}, with no price right now.</p> : null}
      {sold?.cut ? <p className="nx-note">The oldest trades of this year are no longer kept, so sales made then aren’t counted.</p> : null}
      {children}
      {!waiting && shown.length ? (
        <Disclosure summary="How this is worked out">
          <LotTable caption="Gains by purchase" rows={rows} />
          <div className="nx-stack nx-prose tx-rules">
            <Rates parts={shown} slab={slab} day={today} />
            <p>What’s on paper leaves out the charges of selling. {sold ? 'Practice never takes tax from your cash: in real life you’d set it aside and pay it yourself.' : ''}</p>
          </div>
        </Disclosure>
      ) : null}
    </Card>
  );
}

export function PracticeTaxYear({ p, prices, waiting }: { p: Portfolio; prices: Record<string, number | null>; waiting: boolean }) {
  const today = dayInIndia(new Date());
  const { sold, now } = useMemo(() => {
    const h = practiceHistory(p), navs = new Map((p.funds ?? []).map(f => [fundKey(f.code), f.nav]));
    return { sold: soldIn(p, h, yearOf(today)), now: heldNow(h, k => navs.get(k) ?? prices[k] ?? null, today) };
  }, [p, prices, today]);
  if (!p.trades.length && !p.fundTrades?.length) return null;
  return <Sketch title="Tax this year, if it were real" sold={sold} now={now} waiting={waiting} />;
}

/** For real holdings, once someone gives the day they bought them. */
export function OwnedTaxYear({ s, update, values, categories, etfs, waiting }: {
  s: HoldingsState; update: (s: HoldingsState) => void; values: { id: number; label: string; invested: number; value: number | null }[];
  categories: Record<number, string | null | undefined>; etfs: Record<string, EtfQuote | null | undefined>; waiting: boolean;
}) {
  const [open, setOpen] = useState(false);
  const today = dayInIndia(new Date());
  const real = s.holdings.filter(h => h.kind === 'fund' || h.from !== 'paper');
  // One that didn't load has no price either, which is what is said of it then.
  const kindOf = (h: (typeof real)[number]): History['kind'] => { if (h.kind === 'stock' || waiting) return 'equity'; if (h.kind === 'fund') return fundKind(categories[h.code], h.name); const e = etfs[h.symbol]; return e ? etfTaxKind(e) : 'equity'; };
  if (!real.length) return null;
  const row = (id: number) => values.find(v => v.id === id);
  const history: History[] = [], price = new Map<string, number>();
  for (const h of real) {
    const v = row(h.id);
    if (!h.bought || h.bought > today || !v) continue;
    const key = String(h.id), qty = h.kind === 'fund' ? h.units ?? 1 : h.qty;
    if (v.value !== null) price.set(key, v.value / qty);
    history.push({ key, name: v.label, kind: kindOf(h), sales: [], lots: [{ day: h.bought, qty, cost: v.invested / qty, fees: 0 }] });
  }
  const got = heldNow(history, k => price.get(k) ?? null, today);
  const now: Now = { ...got, holdings: got.holdings.map(h => ({ ...h, whole: real.some(x => String(x.id) === h.key && x.kind === 'fund' && x.units === null) })) };
  const undated = real.length - history.length;
  const old = now.holdings.some((h: Holding) => h.parts.some(x => x.bought < rulesOn(today).oldCostBefore));
  return (
    <>
      <Sketch title="Tax if you sold" now={now} waiting={waiting && history.length > 0}>
        {undated ? <p>{history.length ? `${undated} of your ${real.length} holdings ${undated === 1 ? 'has' : 'have'} no purchase date, so ${undated === 1 ? 'it isn’t' : 'they aren’t'} counted.` : 'Tax depends on how long you’ve held something. Add the day you bought it to see what a sale would leave.'}</p> : null}
        {old ? <p className="nx-note">For what you bought before {monthYear(rulesOn(today).oldCostBefore)}, an older rule can lower the gain. It isn’t counted.</p> : null}
        <div><Button size="sm" onClick={() => setOpen(true)}>{history.length ? 'Change purchase dates' : 'Add purchase dates'}</Button></div>
      </Sketch>
      <Dialog open={open} onClose={() => setOpen(false)} title="When did you buy?" kind="sheet" foot={<Button variant="primary" onClick={() => setOpen(false)}>Done</Button>}>
        <div className="tx-dates">
          <p>Leave it empty if you bought on several days: one date would give the wrong tax. Dates stay in this browser.</p>
          {real.map(h => (
            <Input key={h.id} type="date" label={row(h.id)?.label ?? (h.kind === 'fund' ? h.name : h.symbol)} defaultValue={h.bought ?? ''} min="1990-01-01" max={today}
              onChange={e => { const v = e.target.value; if (!v || (v >= '1990-01-01' && v <= today)) update(setBought(s, h.id, v || null)); }} />
          ))}
        </div>
      </Dialog>
    </>
  );
}
