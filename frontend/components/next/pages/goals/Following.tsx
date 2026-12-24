'use client';
// "Am I on course?" for one goal: the answer, why, what would close a gap, the chart, and how the mix
// moves as the date nears. Every figure and sentence comes from lib/goalTrack.ts.
import { useMemo, useState, type CSSProperties } from 'react';
import { categories, INFLATION, LOWER_BY, PLANNER, updateGoal, type GoalsState, type Mix, type Risk } from '@/lib/goals';
import {
  changedElsewhere, course, EARLY_DAYS, enough, glide, headline, held, latest, monthsBetween, options, path, reasons, staleFor, sureness, today,
} from '@/lib/goalTrack';
import { inWords } from '@/lib/inr';
import { apportion, type Asset } from '@/lib/invest';
import { Button, IconButton } from '../../ui/Button';
import { Disclosure } from '../../ui/Disclosure';
import { Icon } from '../../ui/Icon';
import { LineChart } from '../../ui/LineChart';
import { Table } from '../../ui/Table';
import { Segmented } from '../../ui/Tabs';
import { toast } from '../../ui/Toast';
import { FundSheet } from '../plan/FundSheet';
import { ASSET, focusOn, kindName, percent, rupees, SmallParts, SplitList, yearsText, type Part } from '../plan/parts';
import { ChangeSheet, monthOf, nice, UpdateSheet, withUpdate, type Followed } from './FollowSheets';
import { useOwned } from './useOwned';

/** A sum years away isn't known to the rupee. */
const about = (v: number) => rupees(Math.round(v / (v >= 100_000 ? 1000 : 100)) * (v >= 100_000 ? 1000 : 100));
const axis = (v: number) => `₹${inWords(v) || Math.round(v)}`;
/** "₹5.3 to 5.38 lakh": short enough for a phone's table. */
const range = (low: number, high: number) => {
  const [unit, word] = high >= 1e7 ? [1e7, ' crore'] : high >= 1e5 ? [1e5, ' lakh'] : [1, ''];
  const say = (v: number) => (v / unit).toLocaleString('en-IN', { maximumFractionDigits: unit > 1 ? 2 : 0 });
  return `₹${say(low)} to ${say(high)}${word}`;
};
const PARTS = ['equity', 'debt', 'gold'] as const;
const mixText = (m: Mix) => {
  const pct = apportion(PARTS.map(a => m[a]), 100);
  return PARTS.map((a, i) => (pct[i] > 0 ? `${ASSET[a].name.toLowerCase()} ${pct[i]}%` : '')).filter(Boolean).join(', ');
};
const span = (months: number) => (months < 1 ? 'less than a month' : months < 12 ? `${Math.floor(months)} month${Math.floor(months) === 1 ? '' : 's'}` : yearsText(Math.round(months / 12)));

export function Following({ goal: g, risk, state, current, update }: { goal: Followed; risk: Risk; state: GoalsState; current: () => GoalsState; update: (s: GoalsState) => void }) {
  const [panel, setPanel] = useState<'update' | 'change' | null>(null);
  const [asset, setAsset] = useState<Asset | null>(null);
  const t = g.track, now = today();
  const own = useOwned(panel === 'update' || t.holds.length > 0);
  const c = course(t, g.kind, now, PLANNER);
  const stale = staleFor(t, now);
  const over = now >= t.by;
  const short = c && c.state !== 'early' && !enough(c, t) && !(c.state === 'past' && c.value >= t.cost);
  const ways = c && short ? options(t, g.kind, c, now, PLANNER) : null;
  const why = c && c.state !== 'early' && c.state !== 'past' ? reasons(c, t, rupees, about) : null;
  const put = (s: GoalsState, said: string) => {
    const before = current().goals.find(x => x.id === g.id);
    update(s);
    setPanel(null);
    toast(said, before ? { label: 'Undo', run: () => { const cur = current(); update({ ...cur, goals: cur.goals.map(x => (x.id === g.id ? before : x)) }); } } : undefined);
  };
  const keepOld = () => put(updateGoal(current(), g.id, { target: t.seen.target, years: t.seen.years, saved: t.seen.saved }), 'Still following the same plan');

  return (
    <div className="gf">
      {changedElsewhere(g) ? (
        <div className="pl-heed"><Icon name="alert" size={18} /><div><p>This goal was changed outside its plan: it now says {rupees(g.target)} in {yearsText(g.years)}. The figures below are still for the plan you started.</p>
          <p className="nx-row"><Button size="sm" onClick={() => setPanel('change')}>Follow the changed goal</Button><Button size="sm" variant="quiet" onClick={keepOld}>Keep the plan</Button></p></div></div>
      ) : null}

      <div className="gf-answer">
        <p className="gf-head" id={`gf-${g.id}`} tabIndex={-1} data-state={c?.state}>{c ? headline(c, t, about) : over ? 'The date has passed without an update.' : 'Following since ' + nice(t.from) + '.'}</p>
        {c ? (
          <p>{c.state === 'past' ? `That was on ${nice(c.on)}, your last update.` : <>On {nice(c.on)} you had {rupees(c.value)}{c.state === 'early' ? ` and had put in ${rupees(c.put)}. In the first ${EARLY_DAYS} days, the day a payment goes in matters more than anything else.` : `. The plan expects ${about(c.low)} to ${about(c.normal)} by then.`}</>}</p>
        ) : over ? null : <p>Add your first update once a payment has gone in: what you’ve put in and what it is worth.</p>}
        {why ? <p>{sureness(c!)}</p> : null}
        {stale !== null ? <p className="gf-stale"><Icon name="clock" size={18} />{latest(t) ? `Last updated ${stale} days ago.` : `Started ${stale} days ago, with no update yet.`} One line brings it up to date.</p> : null}
        <div className="nx-row gf-do">
          <Button icon="plus" onClick={() => setPanel('update')}>Add an update</Button>
          <Button variant="quiet" onClick={() => setPanel('change')}>{over ? 'Set a new date' : 'Change the plan'}</Button>
        </div>
      </div>

      {why ? (
        <section>
          <h3>Why it differs from the plan</h3>
          <dl className="gf-why"><div><dt>What you put in</dt><dd>{why.put}</dd></div><div><dt>What the market did</dt><dd>{why.market}</dd></div></dl>
        </section>
      ) : null}

      {c && c.state !== 'past' && c.state !== 'early' ? (
        <p>{t.sip > 0 ? `With ${rupees(t.sip)} a month from here` : 'With nothing more put in'} and returns as planned, you’d have about {about(c.finish)} in {monthOf(t.by)}. The goal will cost about {about(t.cost)}.</p>
      ) : null}

      {ways ? (
        <section>
          <h3>{over ? 'What can still change' : 'What would close the gap'}</h3>
          <p className="nx-note">Any one of these is enough if returns are as planned. {over ? 'A mix of them works too.' : 'A mix of them works too, and so does waiting to see.'}</p>
          <ul className="nx-list gf-ways">
            {ways.sip !== null ? <li><span>Put in more<small>Same date, same target</small></span><strong className="nx-num">{rupees(ways.sip)} a month<small>instead of {rupees(t.sip)}</small></strong></li> : null}
            {ways.later ? <li><span>Give it longer<small>{t.sip > 0 ? 'Same amount a month' : 'Nothing more put in'}</small></span><strong className="nx-num">{monthOf(ways.later.by)}<small>{ways.later.months < 12 ? span(ways.later.months) : `about ${span(ways.later.months)}`} later</small></strong></li> : null}
            {ways.smaller ? <li><span>Aim for less<small>In today’s prices, {over ? 'what you have' : 'same date and amount'}</small></span><strong className="nx-num">{rupees(ways.smaller.today)}<small>about {about(ways.smaller.then)} by then</small></strong></li> : null}
          </ul>
        </section>
      ) : null}

      <Chart g={g} now={now} />
      <MixAhead g={g} now={now} value={c?.value ?? t.lump} actual={t.holds.length && own.rows ? held(own.state, own.rows, t.holds).mix : null} unpriced={t.holds.length > 0 && own.failed} onOpen={setAsset} />

      {t.updates.length ? (
        <Disclosure summary={`Your updates (${t.updates.length})`}>
          <Table caption="Your updates" rows={[...t.updates].reverse()} rowKey={u => u.on} columns={[
            { key: 'on', label: 'Day', cell: u => nice(u.on) },
            { key: 'put', label: 'Put in', num: true, cell: u => rupees(u.put) },
            { key: 'value', label: 'Worth', num: true, cell: u => rupees(u.value) },
            { key: 'remove', label: 'Remove', num: true, cell: u => <IconButton icon="close" label={`Remove the update of ${nice(u.on)}`} onClick={() => put(updateGoal(current(), g.id, { track: { ...t, updates: t.updates.filter(x => x.on !== u.on) } }), 'Update removed')} /> },
          ]} />
        </Disclosure>
      ) : null}
      <Disclosure summary="How we work this out">
        <p>The plan’s range runs from returns {percent(LOWER_BY)} a year below our planning rates up to those rates. Inside it, or within one monthly payment of it, counts as on course. The mix, and so the rate, changes at each step towards bonds. Prices are taken to rise {percent(INFLATION)} a year.</p>
        <p>We don’t know on which days money went in between two updates, so we spread it evenly. Tax and fund costs aren’t counted. Everything stays in this browser.</p>
      </Disclosure>
      <div><Button variant="quiet" size="sm" onClick={() => { put(updateGoal(current(), g.id, { track: undefined }), 'No longer followed. The goal stays'); focusOn(`goal-${g.id}`); }}>Stop following</Button></div>

      {panel === 'update' ? <UpdateSheet goal={g} state={state} own={own} onClose={() => setPanel(null)} onSave={(u, holds) => put(withUpdate(current(), g, u, holds), 'Update saved')} /> : null}
      {panel === 'change' ? <ChangeSheet goal={g} risk={risk} onClose={() => setPanel(null)} onSave={next => { const s = current(); put({ ...s, goals: s.goals.map(x => (x.id === g.id ? { ...next, name: x.name } : x)) }, 'Following the changed plan'); }} /> : null}
      <Funds g={g} now={now} asset={asset} onClose={() => setAsset(null)} />
    </div>
  );
}

function Chart({ g, now }: { g: Followed; now: string }) {
  const [view, setView] = useState<'far' | 'all'>('far');
  const t = g.track;
  const d = useMemo(() => {
    const all = path(t, g.kind, PLANNER), end = all.length - 1;
    const last = latest(t);
    const reached = Math.max(monthsBetween(t.from, now), last ? monthsBetween(t.from, last.on) : 0);
    const upTo = view === 'all' ? end : Math.min(end, Math.max(12, Math.ceil(reached) + 3));
    const shown = all.slice(0, upTo + 1);
    const values: (number | null)[] = shown.map(() => null);
    if (t.lump > 0) values[0] = t.lump;
    for (const u of t.updates) if (u.on >= t.from) values[Math.min(upTo, Math.round(monthsBetween(t.from, u.on)))] = u.value;
    const step = upTo > 24 ? 12 : 3;
    return {
      whole: upTo === end, x: shown.map(p => p.day), series: [{ label: 'What you had', values, sparse: true, color: 'var(--nx-ink)' }],
      band: { label: 'The plan’s range', low: shown.map(p => p.low), high: shown.map(p => p.normal) },
      rows: shown.map((p, i) => ({ ...p, had: values[i] })).filter((p, i) => i % step === 0 || i === upTo || p.had !== null), last, final: shown[upTo],
    };
  }, [t, g.kind, now, view]);
  const summary = `The plan’s range reaches ${about(d.final.low)} to ${about(d.final.normal)} by ${monthOf(d.final.day)}. ${d.last ? `You had ${rupees(d.last.value)} on ${nice(d.last.on)}.` : 'No updates yet.'}`;
  return (
    <section>
      <div className="nx-row nx-row-between gf-chart-head"><h3>The plan and what you had</h3>
        {d.whole && view === 'far' ? null : <Segmented label="How much of the plan to show" value={view} onChange={setView} options={[{ id: 'far', label: 'So far' }, { id: 'all', label: 'To the date' }]} />}</div>
      <LineChart x={d.x} series={d.series} band={d.band} format={about} formatAxis={axis} formatX={(v, place) => (place === 'axis' ? monthOf(String(v)) : nice(String(v)))} summary={summary} height={220} axisLabels={4} />
      <Disclosure summary="Show as table">
        <Table caption={summary} phone="scroll" rows={d.rows} rowKey={r => r.day} columns={[
          { key: 'day', label: 'Month', cell: r => monthOf(r.day) },
          { key: 'plan', label: 'The plan’s range', num: true, cell: r => range(r.low, r.normal) },
          { key: 'had', label: 'What you had', num: true, cell: r => (r.had === null ? '–' : rupees(r.had)) },
        ]} />
      </Disclosure>
    </section>
  );
}

const Bar = ({ label, mix }: { label: string; mix: Mix }) => (
  <li><span>{label}</span><div className="pl-bar" aria-hidden="true">{PARTS.map(a => (mix[a] > 0 ? <i key={a} style={{ flexGrow: mix[a], background: ASSET[a].color } as CSSProperties} /> : null))}</div><small>{mixText(mix)}</small></li>
);

function MixAhead({ g, now, value, actual, unpriced, onOpen }: { g: Followed; now: string; value: number; actual: Mix | null; unpriced: boolean; onOpen: (a: Asset) => void }) {
  const t = g.track;
  if (now >= t.by) return null;
  const m = glide(t, g.kind, now, PLANNER);
  const moves = m.next ? (m.now.equity - m.next.mix.equity) * value : 0;
  const off = actual ? (actual.equity - m.now.equity) * value : 0;
  const cats = categories(m.years, t.risk, g.kind);
  const assets = PARTS.filter(a => m.now[a] > 0);
  const amounts = apportion(assets.map(a => m.now[a]), t.sip, 100), pcts = apportion(assets.map(a => m.now[a]), 100);
  const parts: Part[] = assets.map((a, i) => ({ asset: a, amount: amounts[i], pct: pcts[i], sub: cats[a].map(c => kindName(c.name)).join(', ') })).filter(p => p.amount > 0);
  return (
    <>
      <section>
        <h3>From shares to bonds as the date nears</h3>
        <ul className="gf-mix">
          <Bar label="Planned now" mix={m.now} />
          {actual ? <Bar label="What you hold" mix={actual} /> : null}
          {m.next ? <Bar label={`From ${nice(m.next.on)}`} mix={m.next.mix} /> : null}
        </ul>
        {unpriced ? <p className="nx-note">Some of today’s prices didn’t load, so what you hold {actual ? 'is shown in part' : 'isn’t shown'}.</p> : null}
        {actual && Math.abs(actual.equity - m.now.equity) >= 0.05 ? <p>You hold about {about(Math.abs(off))} {off > 0 ? 'more' : 'less'} in shares than the plan has for the time left. Where new money goes can bring it closer without selling anything.</p> : null}
        {m.next ? (
          <p>With {span(monthsBetween(now, t.by))} left, shares have time to recover from a fall. That time runs out as the date nears, so with {yearsText(m.next.yearsLeft)} left the plan moves {m.next.mix.equity > 0 ? 'part of what is in shares' : 'everything still in shares'} to bonds, which go up and down less.{moves >= 100 ? ` On ${rupees(value)}, that is about ${about(moves)}.` : ''}</p>
        ) : g.kind === 'emergency' ? <p>An emergency fund has to be there on a bad day, so none of it is ever in shares.</p>
          : <p>The plan now keeps all of this out of shares: a fall this close to the date might not be made up in time.</p>}
      </section>
      {parts.length ? <section><h3>Where each month’s {rupees(t.sip)} goes now</h3><SplitList parts={parts} onOpen={onOpen} /><SmallParts parts={parts} mode="monthly" /></section> : null}
    </>
  );
}

function Funds({ g, now, asset, onClose }: { g: Followed; now: string; asset: Asset | null; onClose: () => void }) {
  const t = g.track, m = glide(t, g.kind, now, PLANNER), cats = categories(m.years, t.risk, g.kind);
  const amount = asset && asset in cats ? apportion(PARTS.map(a => m.now[a]), t.sip, 100)[PARTS.indexOf(asset as typeof PARTS[number])] : 0;
  return <FundSheet shared={amount > 0 ? { amount, mode: 'monthly' } : undefined} open={asset !== null} onClose={onClose} title={asset ? ASSET[asset].name : ''} parts={asset && asset in cats ? cats[asset as keyof typeof cats].map(c => ({ kind: c.name, why: c.why })) : []} />;
}
