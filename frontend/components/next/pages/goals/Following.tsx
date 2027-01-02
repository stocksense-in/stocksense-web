'use client';
// "Am I on course?" for one goal: the answer, why, what would close a gap, the chart, and how the mix
// moves as the date nears. Every figure and sentence comes from lib/goalTrack.ts.
import { useMemo, useState, type CSSProperties } from 'react';
import { moveOut, putRight, saleCost } from '@/lib/goalMix';
import { badMeans, BAD_LONGEST, INFLATION, PLANNER, updateGoal, type Goal, type GoalsState, type Mix, type Risk } from '@/lib/goals';
import {
  addMonths, changedElsewhere, course, daysBetween, EARLY_DAYS, enough, fall, glide, headline, held, inTodaysMoney, lastStep, latest, leads, lookDue, monthsBetween, nextLook, options, path, plannedPut, reasons, RECENT_DAYS,
  STALE_DAYS, staleFor, sureness, timeLeft, today, verdict, withTrack, type Glide,
} from '@/lib/goalTrack';
import { inWords } from '@/lib/inr';
import { apportion, EMERGENCY_MONTHS } from '@/lib/invest';
import { useLate } from '@/lib/pricesAsOfStore';
import { sellHref } from '@/lib/sellHref';
import { rulesOn } from '@/lib/rules';
import { yearOf } from '@/lib/tax';
import type { Place } from '@/lib/whole';
import { Button, IconButton } from '../../ui/Button';
import { Disclosure } from '../../ui/Disclosure';
import { Icon } from '../../ui/Icon';
import { Link } from '../../ui/Link';
import { LineChart } from '../../ui/LineChart';
import { Table } from '../../ui/Table';
import { InfoTip } from '../../ui/Tooltip';
import { Segmented } from '../../ui/Tabs';
import { toast } from '../../ui/Toast';
import { FirstMark } from '../plan/FirstMark';
import { GoalSplit } from '../plan/GoalSplit';
import { ASSET, focusOn, percent, rupees, yearsText } from '../plan/basics';
import { AfterFall, LastYear, MovingOut, PuttingRight, type Moving, type SharesNow } from './Care';
import { ChangeSheet, UpdateSheet, withUpdate, type Change } from './FollowSheets';
import { about, monthOf, nice, range, type Followed } from './words';
import { Spending } from './Spending';
import type { Owned } from './useOwned';
import { YearlyLook } from './YearlyLook';

const axis = (v: number) => `₹${inWords(v) || Math.round(v)}`;
const PARTS = ['equity', 'debt', 'gold'] as const;
const mixText = (m: Mix) => {
  const pct = apportion(PARTS.map(a => m[a]), 100);
  return PARTS.map((a, i) => (pct[i] > 0 ? `${ASSET[a].name.toLowerCase()} ${pct[i]}%` : '')).filter(Boolean).join(', ');
};
const span = (months: number) => (months < 1 ? 'less than a month' : months < 12 ? `${Math.floor(months)} month${Math.floor(months) === 1 ? '' : 's'}` : yearsText(Math.round(months / 12)));

/** The shares part and what to do about it: entered with the last update, else from what they hold, else as the plan would
 *  have it while a step is near. */
function care(g: Followed, now: string, mix: Glide, actual: Mix | null): { held: SharesNow | null; move: Moving | null; right: ReturnType<typeof putRight>; cost: ReturnType<typeof saleCost> | null } {
  const t = g.track, none = { held: null, move: null, right: null, cost: null };
  // The last figures, from before a change of plan too: the money is where it was.
  const last = t.updates.at(-1);
  if (!last || now >= t.by || daysBetween(last.on, now) > RECENT_DAYS) return none;
  const { value, put } = last, toStep = mix.next ? monthsBetween(now, mix.next.on) : Infinity, near = toStep <= 12, left = monthsBetween(now, t.by);
  const entered = last.shares ?? (actual ? actual.equity * value : null);
  const step = lastStep(t, g.kind, now, PLANNER);
  const byPlan = step ? step.equity : near ? mix.now.equity : 0;
  if (entered === null && !byPlan) return none;
  const h: SharesNow = { shares: entered ?? byPlan * value, known: entered !== null }, m = { value, shares: h.shares, sip: t.sip };
  const to = near ? mix.next!.mix.equity : mix.now.equity;
  const plan = near || mix.now.equity === 0 ? moveOut(m, to, near ? toStep : -(step ? monthsBetween(step.on, now) : 12), left) : null;
  if (plan) {
    const days = plan.parts.map(p => addMonths(now, p.after)), years = new Set(days.map(d => yearOf(d).label)).size;
    // By the rules known for the days of the parts: the dearest, since it says "up to".
    const costs = [now, ...days].map(d => saleCost(plan.total, { ...m, put }, step?.equity ?? mix.now.equity, years, rulesOn(d))).sort((a, b) => b.tax - a.tax);
    return { held: h, right: null, cost: null, move: { plan, on: near ? mix.next!.on : step?.on ?? now, to, twoYears: years > 1, cost: plan.total > 0 ? costs[0] : null } };
  }
  // With a step out of shares less than a year away, buying more of them would only have to be undone.
  const right = near ? null : putRight(m, mix.now.equity);
  return { held: h, move: null, right, cost: right?.over && right.months === null ? saleCost(right.rest, { ...m, put }, mix.now.equity, 1, rulesOn(now)) : null };
}

/** `goal` is as it is kept, and `live` the same with today's worth of what it has in What I own: every answer here goes by that. */
export function Following({ goal: g, live, own, place, onSame, risk, spare, state, current, update }: { goal: Followed; live: Followed; own: Owned; place: Place | undefined; onSame: () => void; risk: Risk; spare: number; state: GoalsState; current: () => GoalsState; update: (s: GoalsState) => void }) {
  const [panel, setPanel] = useState<'update' | 'change' | 'look' | null>(null);
  const [change, setChange] = useState<Change>({});
  const [thenLook, setThenLook] = useState(false);
  const t = g.track, now = today(), isLive = live !== g && live.track.updates.at(-1)?.on === now && place?.linked;
  const c = course(live.track, g.kind, now, PLANNER);
  const stale = staleFor(live.track, now);
  const over = now >= t.by;
  const short = c && c.state !== 'early' && !enough(c, t) && !(c.state === 'past' && c.value >= t.cost);
  const ways = c && short ? options(live.track, g.kind, c, now, PLANNER) : null;
  const actual = t.holds.length && own.rows ? held(own.state, own.rows, t.holds, state.goals.filter(x => x.id !== g.id)).mix : null;
  const mix = glide(t, g.kind, now, PLANNER), left = monthsBetween(now, t.by);
  const look = care(live, now, mix, own.failed ? null : actual);
  const fell = c && short && daysBetween(c.on, now) <= RECENT_DAYS ? fall(live.track, g.kind, c, PLANNER) : null;
  // With years to go, a fall is no reason to change the plan today: the ways to close the gap wait behind a click.
  const calm = !!fell && mix.now.equity > 0 && !(mix.next && monthsBetween(now, mix.next.on) <= 12);
  const due = lookDue(t, now), fresh = isLive || (c !== null && daysBetween(c.on, now) <= STALE_DAYS);
  const to = over ? null : leads(live.track, g.kind, now, PLANNER);
  const openChange = (from: Change) => { setChange(from); setPanel('change'); };
  const openLook = () => { setThenLook(!fresh); setPanel(fresh ? 'look' : 'update'); };
  const mixSays = g.kind === 'emergency' ? 'All of it stays out of shares: it has to be there on a bad day.'
    : look.move ? `It is time to move money out of shares. The steps are on the goal, under “${look.move.plan.late ? 'Moving out of shares' : `Before the step on ${nice(look.move.on)}`}”.`
      : look.right ? `It has moved away from the plan. The goal says how to bring it back${look.right.months !== null ? ' with new money, without selling' : ''}.`
        : look.held?.known ? 'It is close to the plan. Nothing to do.'
          : mix.now.equity === 0 ? 'The plan has all of this out of shares. Check that yours is.' : `The plan has ${percent(mix.now.equity)} in shares. Enter how much you have there with your next update, and we can compare.`;
  // What went in isn't known for today, so why it differs waits for an update.
  const why = c && !isLive && c.state !== 'early' && c.state !== 'past' ? reasons(c, t, rupees, about) : null;
  const put = (s: GoalsState, said: string) => {
    const before = current().goals.find(x => x.id === g.id);
    update(s);
    setPanel(null);
    toast(said, before ? { label: 'Undo', run: () => { const cur = current(); update({ ...cur, goals: cur.goals.map(x => (x.id === g.id ? before : x)) }); } } : undefined);
  };
  const keepOld = () => put(updateGoal(current(), g.id, { target: t.seen.target, years: t.seen.years, saved: t.seen.saved }), 'Still following the same plan');

  /** A changed plan starts from today's worth, which was never an update of theirs. */
  const kept = (next: Goal, x: Goal): Goal => ({ ...next, name: x.name, track: next.track && { ...next.track, updates: t.updates } });

  return (
    <div className="gf">
      {changedElsewhere(g) ? (
        <div className="pl-heed"><Icon name="alert" size={18} /><div><p>This goal was changed outside its plan: it now says {rupees(g.target)} in {yearsText(g.years)}. The figures below are still for the plan you started.</p>
          <p className="nx-row"><Button size="sm" onClick={() => openChange({})}>Follow the changed goal</Button><Button size="sm" variant="quiet" onClick={keepOld}>Keep the plan</Button></p></div></div>
      ) : null}

      <div className="gf-answer">
        <p className="gf-head" id={`gf-${g.id}`} tabIndex={-1} data-state={c?.state}>{c ? headline(c, t, about, !!fell?.since) : over ? 'The date has passed without an update.' : 'Following since ' + nice(t.from) + '.'}</p>
        {c ? (
          <p>{c.state === 'past' ? `That was on ${nice(c.on)}, your last update.` : isLive ? <>Today it has {rupees(c.value)}{place!.away > 0 ? `, ${rupees(place!.inList)} of it in What I own` : ' in What I own'}{c.state === 'early' ? `. In the first ${EARLY_DAYS} days, the day a payment goes in matters more than anything else.` : `. The plan expects ${range(c.low, c.normal)} by now.`} <button type="button" className="nx-text-link" aria-haspopup="dialog" onClick={onSame}>Change what’s in it</button></> : <>On {nice(c.on)} you had {rupees(c.value)}{c.state === 'early' ? ` and had put in ${rupees(c.put)}. In the first ${EARLY_DAYS} days, the day a payment goes in matters more than anything else.` : `. The plan expects ${range(c.low, c.normal)} by then.`}</>}</p>
        ) : over ? null : <p>Add your first update once a payment has gone in: what you’ve put in and what it is worth.{stale !== null ? ` Going by the plan, you’d have put in ${rupees(plannedPut(t, now))} by now.` : ''}</p>}
        {to ? (
          <p>{t.sip > 0 ? `With ${rupees(t.sip)} a month from here` : 'With nothing more put in'}, it’s heading for <strong className="nx-num gf-to">{range(to.low, to.normal)}</strong> in {monthOf(t.by)}, and will cost about {about(t.cost)}. {verdict(to, t.cost, about)}
            <InfoTip term="Where the range comes from">The higher figure takes returns as planned. It isn’t a promise, and good years can do better. {badMeans(left / 12)}</InfoTip></p>
        ) : null}
        {(why || isLive) && c && c.state !== 'early' && c.state !== 'past' && !look.move && !fell ? <p>{sureness(c!)}</p> : null}
        {place?.ask ? <button type="button" className="pl-heed mo-heed" aria-haspopup="dialog" onClick={onSame}><Icon name="info" size={18} /><span>{place.ask === 'rest' ? `What it has in What I own is worth ${rupees(place.inList)}, well under your last figure.` : 'Is this money in What I own too?'} <strong>Say which it is</strong></span></button> : null}
        {due ? (
          <div className="gf-look"><p><strong>Time for your yearly look.</strong> {t.looked ? `The last one was on ${nice(t.looked)}.` : `This plan began on ${nice(t.from)}.`} It takes a few minutes{fresh ? '' : ' and starts with today’s figures'}.</p>
            <Button variant="primary" icon="clock" onClick={openLook}>Take the yearly look</Button></div>
        ) : null}
        {stale !== null && !due ? <p className="gf-stale"><Icon name="clock" size={18} />{latest(t) ? `Last updated ${stale} days ago.` : `Started ${stale} days ago, with no update yet.`} One line brings it up to date.</p> : null}
        <div className="nx-row gf-do">
          <Button icon="plus" onClick={() => { setThenLook(false); setPanel('update'); }}>Add an update</Button>
          <Button variant="quiet" onClick={() => openChange({})}>{over ? 'Set a new date' : 'Change the plan'}</Button>
        </div>
        <p className="nx-note">Thinking of selling some of it? Go through <Link className="nx-text-link" href={sellHref({ goal: g.id })}>Before you sell</Link>.</p>
      </div>

      {fell ? <AfterFall g={g} f={fell} mix={mix} now={now} left={left} later={ways?.later} held={look.move ? null : look.held} about={about} /> : null}
      {look.move && look.held ? <MovingOut m={look.move} spent={g.kind === 'retirement'} held={look.held} sip={t.sip} now={now} about={about} /> : null}
      {look.right && look.held ? <PuttingRight r={look.right} held={look.held} equity={mix.now.equity} value={live.track.updates.at(-1)!.value} sip={t.sip} left={left} cost={look.cost} about={about} /> : null}
      {c ? <LastYear g={g} c={c} about={about} /> : null}

      {why ? (
        <section>
          <h3>Why it differs from the plan</h3>
          <dl className="gf-why"><div><dt>What you put in</dt><dd>{why.put}</dd></div><div><dt>What the market did</dt><dd>{why.market}</dd></div></dl>
        </section>
      ) : null}

      {ways && calm ? <Disclosure summary="If you’d still like to close the gap now"><Ways ways={ways} sip={t.sip} over={over} onUse={openChange} /></Disclosure>
        : ways ? <section><h3>{over ? 'What can still change' : 'What would close the gap'}</h3><Ways ways={ways} sip={t.sip} over={over} onUse={openChange} /></section> : null}

      <Chart g={live} now={now} />
      <MixAhead g={g} now={now} m={mix} value={c?.value ?? t.lump} actual={actual} fixing={look.move !== null || look.right !== null} unpriced={t.holds.length > 0 && own.failed} onUse={() => put(updateGoal(current(), g.id, { split: 2 }), 'Using the newer split')} />
      {g.kind === 'retirement' ? <Spending sum={Math.round(inTodaysMoney(t.cost, t.by, now, PLANNER) / 1000) * 1000} risk={t.risk} /> : null}

      {t.updates.length ? (
        <Disclosure summary={`Your updates (${t.updates.length})`}>
          <Table caption="Your updates" rows={[...t.updates].reverse()} rowKey={u => u.on} columns={[
            { key: 'on', label: 'Day', cell: u => nice(u.on) },
            { key: 'put', label: 'Put in', num: true, cell: u => rupees(u.put) },
            { key: 'value', label: 'Worth', num: true, cell: u => rupees(u.value) },
            ...(t.updates.some(u => u.shares !== undefined) ? [{ key: 'shares', label: 'In shares', num: true, cell: (u: typeof t.updates[number]) => (u.shares === undefined ? '–' : rupees(u.shares)) }] : []),
            { key: 'remove', label: 'Remove', num: true, cell: u => <IconButton icon="close" label={`Remove the update of ${nice(u.on)}`} onClick={() => put(updateGoal(current(), g.id, { track: { ...t, updates: t.updates.filter(x => x.on !== u.on) } }), 'Update removed')} /> },
          ]} />
        </Disclosure>
      ) : null}
      <Disclosure summary="How we work this out">
        <p>At each point the plan’s range runs from a bad stretch of just that length up to our planning rates. A bad stretch is one that at most 1 in 10 past ones of its length fell below, in the same mix. In the first year it has been about 1 in 5, because so short a time can bring anything. Our records begin in 2007, so past {BAD_LONGEST} years it is a careful guess. Inside the range, or within one monthly payment of it, counts as on course, unless payments were missed. The mix, and so the rate, changes at each step towards bonds. Prices are taken to rise {percent(INFLATION)} a year.</p>
        <p>We don’t know on which days money went in between two updates, so we spread it evenly. Tax and fund costs aren’t counted. Everything stays in this browser.</p>
      </Disclosure>
      {!over && !due ? <p className="nx-note">Your next yearly look: {monthOf(nextLook(t))}.{c ? <> <button type="button" className="nx-text-link" onClick={openLook}>Take it now</button></> : null}</p> : null}
      <div><Button variant="quiet" size="sm" onClick={() => { put(updateGoal(current(), g.id, withTrack(g, undefined)), 'No longer followed. The goal stays'); focusOn(`goal-${g.id}`); }}>Stop following</Button></div>

      {panel === 'update' ? <UpdateSheet goal={g} state={state} own={own} onClose={() => setPanel(null)} onSave={(u, holds, away) => { put(withUpdate(current(), g, u, holds, away), 'Update saved'); if (thenLook && daysBetween(u.on, now) <= STALE_DAYS) setPanel('look'); }} /> : null}
      {panel === 'change' ? <ChangeSheet goal={live} risk={risk} change={change} onClose={() => setPanel(null)} onSave={next => { const s = current(); put({ ...s, goals: s.goals.map(x => (x.id === g.id ? kept(next, x) : x)) }, 'Following the changed plan'); }} /> : null}
      {panel === 'look' ? <YearlyLook goal={live} now={now} needs={ways?.sip ?? null} spare={spare} mix={mixSays} onClose={() => setPanel(null)}
        onSave={(next, changed) => { const s = current(); put({ ...s, goals: s.goals.map(x => (x.id === g.id ? kept(next, x) : x)) }, changed ? 'Following the changed plan' : 'Looked at for this year'); }} /> : null}
    </div>
  );
}

/** What closes the gap, each with its cost in rupees, and a way to take it. */
function Ways({ ways, sip, over, onUse }: { ways: ReturnType<typeof options>; sip: number; over: boolean; onUse: (c: Change) => void }) {
  const use = (what: string, change: Change) => <Button size="sm" onClick={() => onUse(change)}>Try this<span className="nx-sr">: {what}</span></Button>;
  return (
    <>
      <p className="nx-note">Any one of these is enough if returns are as planned. {over ? 'A mix of them works too.' : 'A mix of them works too, and so does waiting to see.'}</p>
      <ul className="nx-list gf-ways">
        {ways.sip !== null ? <li><span>Put in more<small>{rupees(ways.sip - sip)} more a month, about {about(ways.extra)} in all</small></span><strong className="nx-num">{rupees(ways.sip)} a month</strong>{use('put in more', { sip: ways.sip })}</li> : null}
        {ways.later ? <li><span>Give it longer<small>{ways.later.paid > 0 ? `About ${about(ways.later.paid)} more paid in, and ` : ''}{ways.later.paid > 0 ? 'the' : 'The'} price up by about {about(ways.later.dearer)}</small></span><strong className="nx-num">{monthOf(ways.later.by)}<small>{timeLeft(ways.later.months)} later</small></strong>{use('give it longer', { by: ways.later.by, sip })}</li> : null}
        {ways.smaller ? <li><span>Aim for less<small>About {about(ways.smaller.less)} less than the {about(ways.smaller.today + ways.smaller.less)} it costs today</small></span><strong className="nx-num">{about(ways.smaller.today)}<small>in today’s prices</small></strong>{use('aim for less', { target: ways.smaller.today, sip })}</li> : null}
      </ul>
    </>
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

function MixAhead({ g, now, m, value, actual, fixing, unpriced, onUse }: { g: Followed; now: string; m: Glide; value: number; fixing: boolean; actual: Mix | null; unpriced: boolean; onUse: () => void }) {
  const late = useLate();
  const t = g.track;
  if (now >= t.by) return null;
  const moves = m.next ? (m.now.equity - m.next.mix.equity) * value : 0;
  return (
    <>
      <section>
        <h3>From shares to bonds as the date nears</h3>
        <ul className="gf-mix">
          <Bar label="Planned now" mix={m.now} />
          {actual ? <Bar label="What you hold" mix={actual} /> : null}
          {m.next ? <Bar label={`From ${nice(m.next.on)}`} mix={m.next.mix} /> : null}
        </ul>
        {unpriced ? <p className="nx-note">Some {late ? '' : 'of today’s '}prices didn’t load, so what you hold {actual ? 'is shown in part' : 'isn’t shown'}.</p> : null}
        {m.next ? (
          <p>With {span(monthsBetween(now, t.by))} left, shares have time to recover from a fall. That time runs out as the date nears, so with {yearsText(m.next.yearsLeft)} left the plan moves {m.next.mix.equity > 0 ? 'part of what is in shares' : 'everything still in shares'} to bonds, which go up and down less.{moves >= 100 ? ` On ${rupees(value)}, that is about ${about(moves)}.` : ''}</p>
        ) : g.kind === 'emergency' ? <><p>An emergency fund has to be there on a bad day, so none of it is ever in shares.</p><FirstMark expenses={Math.round(t.seen.target / EMERGENCY_MONTHS)} saved={value} monthly={t.sip} /></>
          : <p>The plan now keeps all of this out of shares: a fall this close to the date might not be made up in time.{fixing || actual ? '' : ' If some of yours is still there, enter how much with your next update, and we’ll show how to move it.'}</p>}
      </section>
      {t.sip > 0 ? <section><h3>{fixing && m.now.equity > 0 ? `The plan’s split of ${rupees(t.sip)} a month` : `Where each month’s ${rupees(t.sip)} goes now`}</h3>{fixing && m.now.equity > 0 ? <p className="nx-note">Not for now: until the mix is right, new money goes to one side, as above.</p> : null}<GoalSplit key={g.split} goal={g} amount={t.sip} mode="monthly" years={m.years} risk={t.risk} onUse={onUse} /></section> : null}
    </>
  );
}
