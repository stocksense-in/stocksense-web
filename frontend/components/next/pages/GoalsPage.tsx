'use client';
// "What will my goal cost, and how much do I need to put in each month?" The goals as a short list, one open
// at a time: beside the list on a wide screen, inside it on a phone. The rules are in lib/goals.ts.
import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import { useState } from 'react';
import { addGoal, badMeans, directShare, feesNote, fundInOrder, INFLATION, KINDS, MAX_GOALS, mix, monthlySip, plan, PLANNER, RATES, removeGoal, startYears, updateGoal, withLess, type Goal, type GoalKind, type Risk } from '@/lib/goals';
import { useGoals } from '@/lib/goalsStore';
import { useFirstSip } from '@/lib/firstSipStore';
import { inShort, monthsBetween, setAside, today } from '@/lib/goalTrack';
import { inWords } from '@/lib/inr';
import { firstMark, howLong } from '@/lib/firstMark';
import { EMERGENCY_MONTHS, EXTRA_FUND, goalMoney, horizonFor, MIN_SLICE, SMALL_PART } from '@/lib/invest';
import { PATHS } from '@/lib/nav';
import { RULES } from '@/lib/profile';
import { useProfile } from '@/lib/profileStore';
import { PageHeader } from '../shell/Shell';
import { Button, ButtonLink } from '../ui/Button';
import { Card } from '../ui/Card';
import { Dialog } from '../ui/Dialog';
import { Disclosure } from '../ui/Disclosure';
import { Input, RupeeInput } from '../ui/Field';
import { Icon } from '../ui/Icon';
import { toast } from '../ui/Toast';
import { InfoTip } from '../ui/Tooltip';
import { StartSheet, type Followed } from './goals/FollowSheets';
import { BadChanged } from './goals/BadChanged';
import { Following } from './goals/Following';
import { SipOutcomes } from './goals/SipOutcomes';
import { Spending } from './goals/Spending';
import { FirstMark, FUND_RATES } from './plan/FirstMark';
import { GoalSplit } from './plan/GoalSplit';
import { RiskSheet } from './plan/RiskSheet';
import { DoItSteps, focusOn, percent, rupees, useSettled, useWide, YearsField, yearsText } from './plan/parts';
import './goals.css';

type Panel = 'add' | 'budget' | 'risk' | 'order' | null;
const MOST = 1e11;
const nameOf = (g: Goal) => g.name.trim() || (KINDS.find(k => k.id === g.kind)?.label ?? 'Goal');
const byYear = (g: Goal) => (g.track ? Number(g.track.by.slice(0, 4)) : new Date().getFullYear() + g.years);
/** A cost years away isn't known to the rupee. */
const about = (v: number) => rupees(Math.round(v / (v >= 100_000 ? 1000 : 100)) * (v >= 100_000 ? 1000 : 100));
/** What the money there is would do for a goal that needs more. */
const stillDoes = (g: Goal, monthly: number, risk: Risk) => {
  const { aim, years } = withLess(g, monthly, risk);
  const mark = g.kind === 'emergency' ? firstMark(Math.round(g.target / EMERGENCY_MONTHS), g.saved, monthly, FUND_RATES) : null;
  return `${mark?.months ? `The first month of expenses is there in about ${howLong(mark.months)}. ` : ''}This reaches about ${about(aim)} in today’s money by ${byYear(g)}${years === null ? '' : `, or all of it by ${byYear({ ...g, years })}`}.`;
};
const sipText = (sip: number) => (sip > 0 ? `${rupees(sip)} a month` : 'Nothing more needed');

export function GoalsPage() {
  const { state, update, current } = useGoals();
  const { profile } = useProfile();
  const asked = Number(useSearchParams().get('goal'));
  const wide = useWide();
  const [picked, setPicked] = useState<number | null | undefined>(undefined);
  const [panel, setPanel] = useState<Panel>(null);
  const [removing, setRemoving] = useState<Goal | null>(null);

  const goals = state?.goals ?? [];
  const risk: Risk = profile?.risk ?? 'moderate';
  const day = today();
  // A goal being followed asks for what its own plan does, until its date.
  const sips = goals.map(g => (g.track ? (day >= g.track.by ? 0 : g.track.sip) : monthlySip(plan(g, risk).sip)));
  const total = sips.reduce((a, v) => a + v, 0);
  const budget = state?.monthlyBudget ?? null;
  const over = budget !== null && total > budget;
  const open = goals.find(g => g.id === (picked === undefined ? asked : picked)) ?? (wide ? goals[0] : undefined);
  const close = () => setPanel(null);

  const add = (kind: GoalKind) => {
    const before = current();
    const after = addGoal(before, kind);
    if (after === before) return;
    update(after);
    setPicked(before.nextId);
    setPanel(null);
    focusOn(`goal-${before.nextId}`);
  };
  const editor = open?.track ? (
    <div className="gl-edit" key={`${open.id}-followed`}>
      {wide ? <h2>{nameOf(open)}</h2> : null}
      <Following goal={open as Followed} risk={risk} spare={budget === null ? 0 : Math.max(0, budget - total)} state={state!} current={current} update={update} />
      <Input label="Name" value={open.name} maxLength={60} onChange={e => update(updateGoal(current(), open.id, { name: e.target.value }))} />
      <div><Button variant="quiet" size="sm" icon="close" onClick={() => setRemoving(open)}>Remove this goal</Button></div>
    </div>
  ) : open ? (
    <Editor key={open.id} goal={open} risk={risk} wide={wide} budget={budget} onChange={patch => update(updateGoal(current(), open.id, patch))} onRemove={() => setRemoving(open)} />
  ) : null;

  return (
    <>
      <PageHeader title="A goal" sub={goals.length ? undefined : 'Turn something you want into a monthly amount.'}
        action={goals.length ? <Button icon="plus" className="gl-add" onClick={() => setPanel('add')}>Add a goal</Button> : undefined} />
      {!goals.length ? (
        <Card aria-labelledby="gl-start">
          <h2 id="gl-start" className="gl-start">What are you saving for?</h2>
          <p className="nx-prose">Pick one. You’ll see what it will cost and how much to put in each month.</p>
          <KindList onPick={add} />
          <p className="nx-note gl-else">Have some money and no goal for it? <Link className="nx-text-link" href={PATHS.invest}>See how to split it</Link>.</p>
        </Card>
      ) : (
        <>
        {state!.toldBad ? null : <BadChanged state={state!} risk={risk} now={day} onClose={() => { update({ ...current(), toldBad: true }); focusOn(`goal-${(open ?? goals[0]).id}`); }} />}
        <div className="gl">
          <div className="nx-stack">
            <div className="gl-total">
              <p className="gl-sum">{total > 0 ? <><strong className="nx-num">{rupees(total)}</strong> a month</> : <strong>Nothing more needed</strong>} for {goals.length === 1 ? 'one goal' : `${goals.length} goals`}</p>
              <p>{budget === null ? 'How much can you invest a month? ' : over ? `You said you can invest ${rupees(budget)}. ` : `Within the ${rupees(budget)} you can invest${budget - total >= 100 ? `: ${rupees(budget - total)} isn’t in a goal yet` : ''}. `}
                <button type="button" className="nx-text-link" onClick={() => setPanel('budget')}>{budget === null ? 'Add' : 'Change'}<span className="nx-sr"> what you can invest a month</span></button></p>
              {over ? <button type="button" className="pl-heed gl-over" aria-haspopup="dialog" onClick={() => setPanel('order')}><Icon name="alert" size={18} /><span>More than you can invest. <strong>See what to do first</strong></span></button> : null}
              {goals.filter(g => setAside(g) > 0).length > 1 ? <p className="nx-note">Each goal counts its own money. If two of them hold the same rupees, lower one.</p> : null}
            </div>
            <Card pad={false} aria-label="Your goals">
              <ul className="nx-list gl-list">
                {goals.map((g, i) => {
                  const on = g.id === open?.id;
                  return (
                    <li key={g.id} data-on={(wide && on) || undefined}>
                      <button type="button" id={`goal-${g.id}`} className="gl-goal" aria-expanded={wide ? undefined : on} aria-current={wide && on ? 'true' : undefined} onClick={() => setPicked(!wide && on ? null : g.id)}>
                        <span className="gl-name">{nameOf(g)}</span><span className="gl-by">by {byYear(g)}</span>
                        <span className="nx-num gl-sip-of">{g.track && day >= g.track.by ? null : sipText(sips[i])}{g.track ? <small>{inShort(g, day, PLANNER)}</small> : null}</span><Icon name={wide ? 'chevron-right' : 'chevron-down'} size={18} />
                      </button>
                      {!wide && on ? editor : null}
                    </li>
                  );
                })}
              </ul>
            </Card>
            <p className="nx-note">Risk: {RULES[risk].label}{profile ? '' : ', until you tell us'}. <button type="button" className="nx-text-link" onClick={() => setPanel('risk')}>Change<span className="nx-sr"> how you’d feel about a fall</span></button></p>
          </div>
          {wide && open ? <Card aria-label={nameOf(open)}>{editor}</Card> : null}
        </div>
        </>
      )}
      <Card className="gl-more">
        {goals.some(g => g.track) ? <Disclosure summary="How to start: what to do outside StockSense"><DoItSteps mode="monthly"><Link className="nx-text-link" href={PATHS.sip}>Rehearse your first SIP</Link>, from KYC to selling, or <Link className="nx-text-link" href={PATHS.paper}>practise buying a fund</Link> with virtual money.</DoItSteps></Disclosure> : null}
        <SipOutcomes />
        <Disclosure summary="How this works">
          <p><strong>Where the numbers come from.</strong> Prices are taken to rise {percent(INFLATION)} a year, shares {percent(RATES.equity)}, bonds {percent(RATES.debt)} and gold {percent(RATES.gold)}. These are rough long-run figures, not forecasts. A bad stretch takes off what at most 1 in 10 past stretches of the same length and mix fell below since 2007; for goals over nine years away it is a careful guess, because our records are too short to count. The move from shares to bonds as the date nears is counted. SIPs are taken as paid at the start of each month and rounded up to ₹100.</p>
          <p><strong>Direct or regular plans.</strong> Choose the direct plan of a fund: same fund, lower yearly cost, which adds up over the years. Two or three funds for a goal is plenty.</p>
          <p><strong>Few funds.</strong> One fund each for shares, bonds and gold. A part in shares under {rupees(SMALL_PART.monthly)}, or in gold under {rupees(MIN_SLICE.monthly)}, goes to bonds, never the other way round. A second share fund joins once it would hold {rupees(EXTRA_FUND.monthly)} a month.</p>
          <p><strong>What isn’t included.</strong> Tax and fund costs.</p>
        </Disclosure>
      </Card>
      {goals.length ? <div className="gl-another"><Button block icon="plus" onClick={() => setPanel('add')}>Add another goal</Button></div> : null}

      <Dialog kind="sheet" open={panel === 'add'} onClose={close} title="What are you saving for?">
        {goals.length >= MAX_GOALS ? <p>You have {MAX_GOALS} goals, the most we keep. Remove one to add another.</p> : <KindList onPick={add} />}
      </Dialog>
      <BudgetSheet open={panel === 'budget'} onClose={close} budget={budget} onSave={v => update({ ...current(), monthlyBudget: v })} />
      <RiskSheet open={panel === 'risk'} onClose={close} horizon={horizonFor(open?.years ?? 7)} />
      <Dialog kind="sheet" open={panel === 'order'} onClose={close} title="What to do first">
        <div className="nx-stack">
          <ol className="pl-steps">
            <li>Fill the emergency fund.</li>
            <li>Then the goal you need soonest.</li>
            <li>If a goal still doesn’t fit, move its date, aim for less, or raise the amount 10% a year as you earn more.</li>
          </ol>
          <div>
            <h3>How far {rupees(budget ?? 0)} a month goes</h3>
            <ul className="nx-list gl-order">
              {fundInOrder(goals.map(g => (g.track ? { ...g, years: monthsBetween(day, g.track.by) / 12 } : g)), sips, budget ?? 0).map(({ goal, need, gets }) => (
                <li key={goal.id}><span className="gl-name">{nameOf(goal)}<small>{need === 0 ? 'Nothing more needed' : gets === need ? 'Covered in full' : gets > 0 ? `${rupees(need - gets)} short${goals.some(g => g.id === goal.id && g.track) ? '' : `. ${stillDoes(goal, gets, risk)}`}` : `Waits for its ${rupees(need)}`}</small></span><strong className="nx-num">{rupees(gets)}</strong></li>
              ))}
            </ul>
          </div>
        </div>
      </Dialog>
      <Dialog open={removing !== null} onClose={() => setRemoving(null)} title={removing ? `Remove “${nameOf(removing)}”?` : ''}
        foot={<><Button onClick={() => setRemoving(null)}>Keep it</Button><Button variant="primary" onClick={() => {
          if (!removing) return;
          update(removeGoal(current(), removing.id));
          setPicked(null);
          setRemoving(null);
          toast('Goal removed');
        }}>Remove goal</Button></>}>
        <p>Its amounts are deleted from this browser. Your other goals stay.</p>
      </Dialog>
    </>
  );
}

function KindList({ onPick }: { onPick: (k: GoalKind) => void }) {
  return (
    <ul className="gl-kinds">
      {KINDS.map(k => (
        <li key={k.id}><button type="button" onClick={() => onPick(k.id)}><span>{k.label}<small>{k.id === 'emergency' ? 'Most people start here' : `Starts at ₹${inWords(k.target)} in ${yearsText(k.years)}`}</small></span><Icon name="plus" size={18} /></button></li>
      ))}
    </ul>
  );
}

function BudgetSheet({ open, onClose, budget, onSave }: { open: boolean; onClose: () => void; budget: number | null; onSave: (v: number | null) => void }) {
  const [typed, setTyped] = useState<number | null | undefined>(undefined);
  const value = typed === undefined ? budget : typed;
  const close = () => { setTyped(undefined); onClose(); };
  const save = () => { onSave(value && value > 0 ? value : null); close(); };
  return (
    <Dialog kind="sheet" open={open} onClose={close} title="What you can invest" foot={<Button variant="primary" onClick={save}>Save</Button>}>
      <form onSubmit={e => { e.preventDefault(); save(); }}>
        <RupeeInput label="How much can you invest a month?" value={value} onChange={setTyped} max={MOST} hint="After rent, bills and loan payments. Leave it empty if you’d rather not say." />
      </form>
    </Dialog>
  );
}

function Editor({ goal: g, risk, wide, budget, onChange, onRemove }: { goal: Goal; risk: Risk; wide: boolean; budget: number | null; onChange: (patch: Partial<Goal>) => void; onRemove: () => void }) {
  const [bad, setBad] = useState(g.target <= 0);
  const [starting, setStarting] = useState(false);
  const [sipDone] = useFirstSip();
  const p = plan(g, risk);
  const sip = monthlySip(p.sip);
  const from = startYears(g.years, risk, g.kind), split = mix(from, risk, g.kind);
  // A goal with the older split says how much of its shares part could go into companies; the newer one shows it as a part.
  const own = g.split === 2 ? 0 : directShare(from, risk, g.saved * split.equity, p.sip * split.equity);
  const money = goalMoney(g, sip, risk);
  const said = useSettled(bad ? 'Enter what it costs today.' : sip > 0 ? `${rupees(sip)} a month` : 'You’ve already saved enough if returns match our estimate.');
  const name = <Input label="Name" value={g.name} maxLength={60} onChange={e => onChange({ name: e.target.value })} />;

  const rehearse = sip > 0 && sipDone !== null && !sipDone.been; // a first SIP is gone through once before it is set up
  return (
    <div className="gl-edit">
      <h2 className={wide ? undefined : 'nx-sr'}>{nameOf(g)}</h2>
      {g.kind === 'other' ? name : null}
      <div className="gl-inputs">
        <RupeeInput label="Costs today" value={bad ? null : g.target} max={MOST} error={bad ? 'Enter what it costs today.' : null}
          onChange={v => { if (v && v > 0) { setBad(false); onChange({ target: v }); } else setBad(true); }} />
        <RupeeInput label="Saved so far" value={g.saved} max={MOST} onChange={v => onChange({ saved: v ?? 0 })} />
        <div className="gl-years"><YearsField label="Years away" value={g.years} max={50} onChange={v => onChange({ years: v })} /></div>
      </div>

      <div className="gl-result" data-stale={bad || undefined}>
        {sip > 0 ? (
          <p className="gl-need"><strong className="nx-num">{rupees(sip)}</strong> a month
            <InfoTip term="How we work it out">Assumes shares grow {percent(RATES.equity)} a year, bonds {percent(RATES.debt)} and gold {percent(RATES.gold)}, and that some of the shares move to bonds as the date nears. Real returns will differ, and some years will be negative.</InfoTip></p>
        ) : <p className="gl-enough">You’ve already saved enough if returns match our estimate.</p>}
        <p>It will cost about {about(p.cost)} by {byYear(g)}, as prices rise.
          <InfoTip term="Future cost">Prices rise about {percent(INFLATION)} a year, so ₹100 of things today costs about ₹{Math.round(100 * (1 + INFLATION) ** 10)} in ten years.{g.kind === 'education' ? ` ${feesNote()}` : ''}</InfoTip></p>
        {p.sipIfBad > 0 ? <p>To get there even in a bad stretch: {rupees(monthlySip(p.sipIfBad))} a month. <InfoTip term="A bad stretch">{badMeans(g.years)}</InfoTip></p> : null}
        {g.kind === 'emergency' && sip > 0 ? (
          <FirstMark expenses={Math.round(g.target / EMERGENCY_MONTHS)} saved={g.saved} monthly={Math.min(sip, budget ?? sip)} budgeted={budget !== null && budget < sip}>
            <p className="nx-note">This takes {rupees(g.target)} as {EMERGENCY_MONTHS} months of what you spend.</p>
          </FirstMark>
        ) : null}
        {money.amount > 0 ? (
          <div className="gl-split">
            <h3>{sip > 0 ? 'Where it goes each month' : 'How to split what you’ve saved'}</h3>
            {split.equity === 0 ? <p className="nx-note">{g.kind === 'emergency' ? 'An emergency fund has to be there on a bad day, so none of it goes into shares: they can fall by a third and take years to recover.' : 'You need this money soon, so none of it goes into shares: they can fall by a third and take years to recover.'}</p> : null}
            {sip === 0 && money.amount * split.equity >= MIN_SLICE.once ? <p className="nx-note">In a bad year shares can fall by a third: about {rupees(Math.round(money.amount * split.equity / 300) * 100)} of this. They can take years to recover.</p> : null}
            <GoalSplit key={g.split} goal={g} {...money} onUse={() => { onChange({ split: 2 }); toast('Using the newer split', { label: 'Undo', run: () => onChange({ split: undefined }) }); }} />
            {own > 0 && sip > 0 ? <p className="nx-note">Up to {percent(own)} of the shares part, about {rupees(sip * split.equity * own)} a month, could go into companies you pick yourself. <Link className="nx-text-link" href={PATHS.premium}>See stocks that fit your profile</Link></p> : null}
            {g.split === 2 && split.equity > 0 ? <p className="nx-note"><Link className="nx-text-link" href={PATHS.invest}>Money to invest</Link> gives this same split for the same amount and years, unless part of it fills your emergency fund first.</p> : null}
          </div>
        ) : null}
      </div>
      {bad || g.kind !== 'retirement' ? null : <Spending sum={g.target} risk={risk} />}
      {bad ? null : (
        <div className="gl-follow">
          <div><h3>What to do next</h3><p>{rehearse ? 'Go through your first SIP once with these numbers, from KYC to selling. Then set it up for real, and follow this goal here.' : 'Set it up outside StockSense, then follow this goal here to see each month whether you’re on course.'}</p>
            <Disclosure summary="How to set it up"><DoItSteps mode={sip > 0 ? 'monthly' : 'once'} shares={g.years > 3 && split.equity > 0}><Link className="nx-text-link" href={PATHS.paper}>Practise buying a fund</Link> with virtual money first.</DoItSteps></Disclosure></div>
          <div className="gl-follow-do">
            {rehearse ? <ButtonLink variant="primary" href={`${PATHS.sip}?goal=${g.id}`}>Rehearse your first SIP</ButtonLink> : null}
            <Button variant={rehearse ? undefined : 'primary'} icon="target" aria-haspopup="dialog" onClick={() => setStarting(true)}>Follow this goal</Button>
          </div>
          {sip > 0 && !rehearse ? <p className="nx-note">You can <Link className="nx-text-link" href={`${PATHS.sip}?goal=${g.id}`}>rehearse a first SIP</Link> with these numbers again.</p> : null}
          {sip === 0 && g.saved > 0 ? <p className="nx-note">Never bought a fund? <Link className="nx-text-link" href={`${PATHS.sip}?goal=${g.id}`}>Rehearse the first one</Link>, from KYC to selling, with nothing at stake.</p> : null}
        </div>
      )}
      {g.kind === 'other' ? null : name}
      {starting ? <StartSheet goal={g} risk={risk} onClose={() => setStarting(false)} onSave={track => { onChange({ track }); toast('Following this goal'); focusOn(`gf-${g.id}`); }} /> : null}
      <div><Button variant="quiet" size="sm" icon="close" onClick={onRemove}>Remove this goal</Button></div>
      <p className="nx-sr" role="status">{said}</p>
    </div>
  );
}

