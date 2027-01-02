'use client';
// "I have ₹X. What should I do with it?" Five questions, then the amount split into parts that add up to
// it, each with what it goes into and why. The rules are in lib/invest.ts, lib/goals.ts, lib/funds.ts and
// lib/profile.ts. On phones the questions come one at a time and the plan after them; both are always in the
// page, and invest.css shows the one that is wanted.
import { Link } from '../ui/Link';
import { useRef, useState, type ReactNode } from 'react';
import { aimFor, badMeans, badOff, directShare, fundYears, futureCost, growthPath, heldMix, inCompanies, INFLATION, KINDS, MAX_GOALS, mix, RATES, reaches, savePlan, SPLIT_RULES, startYears, updateGoal, type Goal, type PlanToSave } from '@/lib/goals';
import { mainPart, planQuery } from '@/lib/sipStart';
import { FUND_QUERIES } from '@/lib/funds';
import { setAside as asideFor } from '@/lib/goalBook';
import { howLong, monthsToFill, RAISE } from '@/lib/firstMark';
import { inWords } from '@/lib/inr';
import { BOTH_SHARES, effectiveMix, EMERGENCY_MONTHS, EXTRA_FUND, horizonFor, MIN_SLICE, planSentence, roughly, SMALL_PART, splitMoney, yearsFor, type Asset, type Mode } from '@/lib/invest';
import { placed, type Month } from '@/lib/money';
import { pageHref, PATHS } from '@/lib/nav';
import { amountGiven, confirmed, fromRisk, type Risk } from '@/lib/profileBook';
import { RULES } from '@/lib/profileRules';
import { useProfile } from '@/lib/profileStore';
import { listFrom } from '@/lib/whole';
import { fitNew } from '@/lib/wholePlan';
import { withoutCompanies } from '@/lib/withoutCompanies';
import type { OnNav } from '../NextApp';
import { PageHeader } from '../shell/Shell';
import { Chip } from '../ui/Badge';
import { Button } from '../ui/Button';
import { Card } from '../ui/Card';
import { Dialog } from '../ui/Dialog';
import { Disclosure } from '../ui/Disclosure';
import { RupeeInput } from '../ui/Field';
import { Icon } from '../ui/Icon';
import { Segmented } from '../ui/Tabs';
import { Skeleton } from '../ui/State';
import { toast } from '../ui/Toast';
import { InfoTip } from '../ui/Tooltip';
import { laterSheet } from '../ui/later';
import { FirstMark, FUND_RATES } from './plan/FirstMark';
import { keep, kept, type Form } from './invest/form';
import { MoneyHint } from './invest/MoneyHint';
import { PlanFunds } from './invest/PlanFunds';
import { WholeNote } from './invest/WholeNote';
import { useWhole } from './money/useWhole';
import { DepositOrFund } from './plan/DepositOrFund';
import { AimNote, ASSET, Choice, DoItSteps, focusOn, partsOf, percent, RISK_CHOICES, RISK_QUESTION, rupees, SplitList, useSettled, YearsField, yearsText } from './plan/parts';
import './invest.css';

const PractiseSheet = laterSheet(() => import('./invest/PractiseSheet').then(m => m.PractiseSheet));
const StockSheet = laterSheet(() => import('./invest/StockSheet').then(m => m.StockSheet));
const MoneySheet = laterSheet(() => import('./money/MoneySheet').then(m => m.MoneySheet));
const FundSheet = laterSheet(() => import('./plan/FundSheet').then(m => m.FundSheet));

const PRESETS: Record<Mode, number[]> = { once: [25_000, 100_000, 500_000], monthly: [1_000, 5_000, 10_000, 25_000] };
const STEPS = 5;
const LEAST = 100, MOST = 1e11;

const NONE: string[] = [];
/** Why a plan has no companies in it. Fits my profile lists some, so saying nothing would look like a contradiction. */
const NO_COMPANIES = {
  soon: 'You need this within three years, so none of it goes into shares: they can fall by a third and take years to recover.',
  time: 'No single companies here: with under five years, one bad company may not have time to recover.',
  risk: 'No single companies here: you’d sell in a fall, and one company can fall much further than a fund.',
  size: 'No single companies here: the shares part is too small to spread over several, so funds do it for you.',
};

const yesNo = (v: boolean | undefined) => (v === undefined ? undefined : v ? 'yes' : 'no');

export function InvestPage({ onNav }: { onNav: OnNav }) {
  const { profile, update: setProfile } = useProfile();
  const money = useWhole(), { whole } = money;
  const { state: goals, current: currentGoals, update: setGoals } = money;
  const [form, setForm] = useState<Form>(kept);
  const [badAmount, setBadAmount] = useState(false);
  const [sheet, setSheet] = useState<Asset | null>(null);
  const [saving, setSaving] = useState(false);
  const [practising, setPractising] = useState(false);
  const [seeing, setSeeing] = useState(false);
  const nextButton = useRef<HTMLButtonElement>(null);
  const set = (patch: Partial<Form>) => setForm(keep(patch));

  // ── answers ──
  const fund = money.goals.find(g => g.kind === 'emergency');
  // Starts from what they have told us: an amount, or what they can put in each month.
  const given = profile !== null && amountGiven(profile);
  const mode: Mode = form.mode ?? (!given && goals?.monthlyBudget ? 'monthly' : 'once');
  const amount = form.amount ?? (mode === 'once' ? Math.floor((money.now.rest ?? 0) >= LEAST ? money.now.rest! : profile?.capital ?? 100_000) : goals?.monthlyBudget ?? 10_000);
  const years = form.years ?? (profile ? yearsFor(profile.horizon) : 7);
  const risk: Risk = profile?.risk ?? 'moderate';
  const hasFund = form.ready ?? (fund ? fund.saved >= fund.target : undefined);
  // Nobody's spending is guessed: until they say it, the emergency question stays open.
  const spends = form.expenses ?? (fund ? Math.round(fund.target / EMERGENCY_MONTHS) : undefined), expenses = spends ?? 0;
  const ready = hasFund === false && spends === undefined ? undefined : hasFund;
  const setAside = form.setAside ?? fund?.saved ?? 0;
  const gap = ready === false ? Math.max(0, EMERGENCY_MONTHS * expenses - setAside) : 0;
  const view = form.view ?? (given || (mode === 'monthly' && profile) ? 'plan' : 'ask'); // somebody who has answered gets their plan, not the questions again

  // A first profile takes its time and amount from the answers here, so that choosing a risk doesn't move them.
  const setRisk = (r: Risk) => {
    if (!given) set({ years, amount });
    const next = profile ? { ...profile, risk: r } : fromRisk(r, horizonFor(years));
    setProfile(!given && mode === 'once' ? confirmed({ ...next, capital: amount }) : next);
  };

  // ── the plan ──
  const asked = { amount, mode, years, risk, emergencyGap: gap }, usual = splitMoney(asked, SPLIT_RULES), { emergencyMonths, target } = usual;
  // For someone who has money already, this goes where the whole lacks something. Nothing is sold for it, and its own years still set the most in shares.
  const toInvest = amount - usual.slices.filter(s => s.asset === 'emergency').reduce((a, s) => a + s.amount, 0), from = startYears(years, risk);
  const sameAs = JSON.stringify([mode, amount, years, risk]), pinned = form.saved?.of === sameAs && goals?.goals.some(g => g.id === form.saved!.id) ? form.saved.fit : undefined;
  const fit = pinned !== undefined ? pinned : whole ? fitNew({ whole, amount: toInvest, once: mode === 'once', own: target, rest: profile ? mix(startYears(yearsFor(profile.horizon), risk), risk) : target, directShare: directShare(from, risk, 1e6, 0), risk, day: money.day, mix }) : null;
  const byWhole = fit ? splitMoney(asked, { ...SPLIT_RULES, mix: () => fit.mix }).slices : usual.slices, fitted = fit?.companies ? withoutCompanies(byWhole) : byWhole;
  const sizes = (xs: typeof fitted) => xs.map(s => `${s.kind} ${s.amount}`).join(), differs = sizes(fitted) !== sizes(usual.slices), fits = differs && !form.alone;
  const full = fits ? fitted : usual.slices;
  const slices = form.funds ? withoutCompanies(full) : full, offered = full.find(s => s.asset === 'stocks')?.amount ?? 0;
  const firstPart = mode === 'monthly' ? mainPart(slices, k => !!FUND_QUERIES[k]) : null;
  const sumOf = (a: Asset) => slices.filter(s => s.asset === a).reduce((x, s) => x + s.amount, 0);
  const emergency = sumOf('emergency');
  const invested = amount - emergency;
  // Prices rise while it fills, so this is longer than the gap divided by the payment, and it is what the saved goal says too.
  const filled = mode === 'monthly' && emergency > 0 ? fundYears(EMERGENCY_MONTHS * expenses, setAside, emergency, risk) : null;
  const raised = filled === null || filled > 5 ? monthsToFill(EMERGENCY_MONTHS * expenses, setAside, emergency, FUND_RATES, RAISE) : null;
  const sooner = raised !== null ? ` Raise what you put in by ${percent(RAISE)} a year and it takes about ${howLong(raised)}.` : '';
  const why = invested > 0 ? inCompanies(invested, years, risk, mode === 'monthly').why : null;
  const held = effectiveMix(slices.filter(s => s.asset !== 'emergency'));
  const inShares = held.equity * invested;
  const per = mode === 'monthly' ? ' a month' : '';
  const byYears = heldMix(effectiveMix(slices), amount > 0 ? emergency / amount : 0, from, risk), less = effectiveMix(slices);
  // A plan with fewer shares than usual keeps them until the date asks for fewer still.
  const later = fits ? (left: number) => { const m = byYears(left); return m.equity > less.equity ? less : m; } : byYears;
  const grow = (badly: boolean) => reaches(mode === 'monthly' ? amount : 0, mode === 'once' ? amount : 0, growthPath(Math.round(years * 12), later, badly ? { off: badOff } : undefined));
  const putIn = mode === 'monthly' ? amount * 12 * years : amount;
  const sentence = planSentence({ mode, slices, owes: form.owes }, rupees);
  const said = useSettled(sentence);

  // A saved plan leads on to practising it. Any other answer makes it another plan, which hasn't been saved.
  const answers = JSON.stringify([mode, amount, years, risk, ready, expenses, setAside, offered > 0 && !!form.funds]);
  // One that only fills the emergency fund is that goal already when they come back.
  const asFund = mode === 'monthly' && invested === 0 && fund && !fund.track && fund.target === EMERGENCY_MONTHS * expenses && setAside === fund.saved && goals?.monthlyBudget === amount ? { id: fund.id, as: answers } : undefined;
  const was = form.saved?.as === answers ? form.saved : asFund;
  const filed = !badAmount && was && goals?.goals.some(g => g.id === was.id) ? was : null;

  // ── moving between questions, and to the plan ──
  const goTo = (step: number) => { set({ step, view: 'ask' }); focusOn(`q${step}`); };
  const showPlan = () => { set({ view: 'plan', step: 1 }); focusOn('plan-title'); };
  const answered = [true, true, profile !== null, ready !== undefined, form.owes !== undefined][form.step - 1];
  const next = () => {
    if (badAmount && form.step === 1) return;
    if (form.step < STEPS) goTo(form.step + 1); else showPlan();
  };
  // Only while questions come one at a time; on a wide screen every answer applies at once.
  const stepping = () => !!nextButton.current?.getClientRects().length;
  const moveOn = () => { if (stepping()) next(); };
  const hint = badAmount ? null : <MoneyHint money={money} mode={mode} amount={amount} saved={filed?.id} onUse={v => set({ amount: v })} onSee={() => setSeeing(true)} />;
  const cameFromPlan = form.step === 1 && (profile !== null && ready !== undefined && form.owes !== undefined);

  return (
    <>
      <PageHeader title="Money to invest" />
      <div className="iv" data-view={view} data-step={form.step}>
        <form className="iv-ask" onSubmit={e => { e.preventDefault(); if (stepping() && answered) next(); }}>
          <div className="iv-progress"><p role="status">{view === 'ask' ? `Step ${form.step} of ${STEPS}` : ''}</p><span aria-hidden="true">{Array.from({ length: STEPS }, (_, i) => <i key={i} data-on={i < form.step || undefined} />)}</span></div>
          <Card as="div" className="iv-questions">
            <h2 className="iv-answers">Your answers</h2>
            <Question n={1} title={mode === 'once' ? 'How much do you have?' : 'How much can you invest a month?'}>
              <Segmented label="One time or every month" value={mode} onChange={m => { set({ mode: m, amount: undefined }); setBadAmount(false); }}
                options={[{ id: 'once', label: 'One time' }, { id: 'monthly', label: 'Every month' }]} />
              <RupeeInput key={mode} hideLabel label={mode === 'once' ? 'Amount' : 'Amount each month'} min={LEAST} max={MOST} value={badAmount ? null : amount}
                error={badAmount ? 'Enter an amount, such as 50,000 or 1.5 lakh.' : null}
                onChange={v => { if (v && v > 0) { setBadAmount(false); set({ amount: Math.min(MOST, Math.max(1, Math.floor(v))) }); } else setBadAmount(true); }} />
              <div className="nx-row nx-wrap iv-presets">
                {PRESETS[mode].map(v => <Chip key={v} pressed={!badAmount && v === amount} onClick={() => { setBadAmount(false); set({ amount: v }); }}>₹{v < 100_000 ? v.toLocaleString('en-IN') : inWords(v)}</Chip>)}
              </div>
              {hint}
              <p className="nx-note">Saving for one thing, such as a house? <Link className="nx-text-link" href={PATHS.goals}>Plan a goal</Link> instead.</p>
            </Question>
            <Question n={2} title="When might you need it?">
              <YearsField hideLabel label="Years from now" value={years} max={40} onChange={v => set({ years: v })}
                hint={years <= 3 ? 'Too soon for shares. They can fall by a third and take years to recover.' : undefined} />
            </Question>
            <Question n={3} title={RISK_QUESTION}>
              <Choice labelledBy="q3" options={RISK_CHOICES} value={profile?.risk} onChange={setRisk} onPick={moveOn} />
              <p className="nx-hint">Saved to your profile.</p>
            </Question>
            <Question n={4} title="Do you have six months of expenses you could reach in a day?">
              <Choice labelledBy="q4" options={[{ id: 'yes', label: 'Yes' }, { id: 'no', label: 'Not yet' }]} value={yesNo(hasFund)}
                onChange={v => set({ ready: v === 'yes' })} onPick={v => { if (v === 'yes') moveOn(); }} />
              {hasFund === false ? (
                <div className="iv-pair">
                  <RupeeInput label="You spend a month" min={LEAST} max={MOST} value={spends ?? null} onChange={v => set({ expenses: v && v > 0 ? v : undefined })} hint="Only what you pay yourself, not what your family pays." />
                  <RupeeInput label="Set aside so far" max={MOST} value={setAside} onChange={v => set({ setAside: v ?? 0 })} />
                </div>
              ) : null}
            </Question>
            <Question n={5} title="Do you owe anything on a credit card or personal loan?">
              <Choice labelledBy="q5" options={[{ id: 'yes', label: 'Yes' }, { id: 'no', label: 'No' }]} value={yesNo(form.owes)}
                onChange={v => set({ owes: v === 'yes' })} onPick={() => { if (stepping()) showPlan(); }} />
            </Question>
          </Card>
          <div className="pl-action">
            {form.step > 1 ? <Button onClick={() => goTo(form.step - 1)}>Back</Button> : cameFromPlan ? <Button onClick={showPlan}>Back to my plan</Button> : null}
            <button ref={nextButton} type="submit" className="nx-btn nx-btn-primary" disabled={!answered || (form.step === 1 && badAmount)}>{form.step === STEPS ? 'See my plan' : 'Next'}</button>
          </div>
        </form>

        <div className="iv-plan nx-stack">
          <div className="iv-recap">
            <p>{rupees(amount)}{mode === 'once' ? ' once' : ' a month'}, for {yearsText(years)}, {RULES[risk].label.toLowerCase()}</p>
            <Button size="sm" onClick={() => goTo(1)}>Change answers</Button>
          </div>
          <div className="iv-recap-hint">{hint}</div>
          {form.owes ? (
            <Card tone="alert" aria-labelledby="debt-first">
              <h2 id="debt-first" className="iv-first">Pay off your card or loan first</h2>
              <p>Clear this first. Cards often charge 36–42% a year; no investment reliably earns that.</p>
            </Card>
          ) : null}
          <Card aria-labelledby="plan-title">
            <h2 id="plan-title" tabIndex={-1} className="iv-title">{form.owes ? 'After that: your plan for ' : 'Your plan for '}{rupees(amount)}{per}</h2>
            {badAmount ? <p className="pl-heed">Enter an amount to update the plan.</p> : null}
            {ready === undefined ? <Ask onAnswer={() => goTo(4)}>{hasFund === false ? 'Say what you spend a month: an emergency fund comes before this plan.' : 'Answer the emergency question: it changes this plan.'}</Ask>
              : form.owes === undefined ? <Ask onAnswer={() => goTo(5)}>Answer the card and loan question: clearing one comes before this plan.</Ask> : null}
            <div className="iv-body" data-stale={badAmount || undefined}>
              <p className="iv-sentence">{sentence}</p>
              {profile === null ? <p className="nx-note iv-assumed">This assumes you’d wait out a fall. Answer that question to fit it to you.</p> : null}
              {emergency > 0 ? (
                <FirstMark expenses={expenses} saved={setAside + (mode === 'once' ? emergency : 0)} monthly={mode === 'monthly' ? emergency : undefined} all={invested > 0 ? amount : undefined}>
                  {emergencyMonths !== null ? <p>{filled === null ? `At ${rupees(emergency)} a month all ${EMERGENCY_MONTHS} months stay out of reach for now, because prices rise faster than the fund grows.${sooner}` : `Your emergency fund is full in about ${emergencyMonths <= 12 ? `${emergencyMonths} month${emergencyMonths === 1 ? '' : 's'}` : `${yearsText(filled)}, as prices rise`}.${sooner}${invested > 0 ? ` Then all ${rupees(amount)} a month follows the rest of the plan.` : ' Then you can start investing.'}`}
                    {filled === null || filled > 5 ? <> Is {rupees(expenses)} a month what you pay yourself? <button type="button" className="nx-text-link" onClick={() => goTo(4)}>Check that figure</button>.</> : null}</p> : null}
                </FirstMark>
              ) : null}
              <SplitList parts={partsOf(slices)} onOpen={setSheet} />
              {offered > 0 ? (
                <div className="iv-companies">
                  <h3 id="iv-companies" tabIndex={-1}>{rupees(offered)}{per} of it: pick companies, or not?</h3>
                  <Choice labelledBy="iv-companies" value={form.funds ? 'fund' : 'pick'} onChange={v => set({ funds: v === 'fund' })}
                    options={[{ id: 'fund', label: 'Keep it in the index fund' }, { id: 'pick', label: 'Learn to pick companies' }]} />
                  <p className="nx-note">Both are fine. The index fund is less work, and single companies can fall further.{form.funds ? ' If you save this as a goal, the goal shows this part as companies again: you can still put that money in the index fund.' : ''}</p>
                </div>
              ) : null}
              {whole === undefined ? <Skeleton h={72} /> : fit && invested > 0 ? <WholeNote fit={fit} least={!!whole?.least} mode={mode} years={years} invested={invested} shares={inShares} usual={effectiveMix(usual.slices.filter(s => s.asset !== 'emergency')).equity * invested} differs={differs} alone={!!form.alone} onAlone={v => set({ alone: v })} /> : null}
              {whole === null ? <p className="nx-note">Some prices didn’t load, so this doesn’t count what you own. <button type="button" className="nx-text-link" onClick={money.own.retry}>Try again</button></p> : null}
              {invested > 0 && !fits ? <AimNote years={years} target={target} slices={slices} mode={mode} /> : null}
              <DepositOrFund held={effectiveMix(slices)} />
              {fits && fit!.companies && usual.slices.some(s => s.asset === 'stocks') && held.equity > 0 ? <p className="nx-note">You hold as much in single companies as a plan this size has for them, so the shares part is all in funds.</p> : null}
              {why && (why === 'soon' || held.equity > 0) ? <p className="nx-note">{NO_COMPANIES[why]}{why === 'soon' ? '' : <> Curious about one? <Link className="nx-text-link" href={pageHref('themes')}>Read about a theme</Link>, and <Link className="nx-text-link" href={PATHS.paper}>practise</Link> before using real money.</>}</p> : null}
              {invested > 0 ? (
                <div className="iv-grow">
                  <h3>In {yearsText(years)}, if growth is near our estimate
                    <InfoTip term="How we estimate growth">The higher figure assumes shares grow {percent(RATES.equity)} a year, bonds {percent(RATES.debt)} and gold {percent(RATES.gold)}. {badMeans(years)} Both figures count the move from shares to bonds as the date nears. Before tax. Prices rise too: the higher figure would buy what {rupees(roughly(grow(false) / futureCost(1, years)))} buys today.</InfoTip>
                  </h3>
                  <p className="iv-range"><span className="nx-num">{rupees(roughly(grow(true)))}</span> to <span className="nx-num">{rupees(roughly(grow(false)))}</span></p>
                  <p className="nx-note">The lower figure is a bad stretch, not the worst. You’d have put in {rupees(putIn)}.{inShares > 0 ? ` In a bad year shares can fall by a third${mode === 'once' ? `: ${rupees(roughly(inShares / 3))} of this plan` : ''}, and take years to recover.` : ''}</p>
                </div>
              ) : null}
            </div>
            {filed ? <p className="iv-kept"><Icon name="check" size={18} /><span>Saved. Next, practise it with virtual money, or <button type="button" className="nx-text-link" onClick={() => onNav('goals', `?goal=${filed.id}`)}>see it as a goal</button>.</span></p> : null}
            <div className="pl-action iv-save">{filed ? <Button variant="primary" onClick={() => setPractising(true)}>Practise this plan</Button>
              : <><Button disabled={badAmount} onClick={() => setPractising(true)}>Practise this plan</Button><Button variant="primary" disabled={badAmount} onClick={() => setSaving(true)}>Save this plan</Button></>}</div>
          </Card>
          {badAmount ? null : <PlanFunds slices={slices} mode={mode} onOpen={setSheet} />}
          <Card>
            <p className="nx-note">{mode === 'monthly' ? 'Never started a SIP?' : 'Never bought a fund?'} <Link className="nx-text-link" href={pageHref('sip', firstPart ? planQuery(firstPart, years) : '')}>Rehearse the first one</Link>, from KYC to selling, with nothing at stake.</p>
            <Disclosure summary="What to do next"><DoItSteps mode={mode} shares={years > 3 && inShares > 0}><button type="button" className="nx-text-link" onClick={() => setPractising(true)}>Practise the whole plan</button> with virtual money first.</DoItSteps></Disclosure>
            <Disclosure summary="How this works"><HowItWorks mode={mode} /></Disclosure>
          </Card>
        </div>
      </div>
      <p className="nx-sr" role="status">{said}</p>

      <FundSheet open={sheet !== null && sheet !== 'stocks'} onClose={() => setSheet(null)} title={sheet ? ASSET[sheet].name : ''} mode={mode} parts={slices.filter(s => s.asset === sheet)} />
      <StockSheet open={sheet === 'stocks'} onClose={() => setSheet(null)} onFund={() => { set({ funds: true }); setSheet(null); focusOn('iv-companies'); }} amount={sumOf('stocks')} mode={mode} risk={risk} years={years} sectors={profile?.sectors ?? []} />
      <PractiseSheet open={practising} onClose={() => setPractising(false)} slices={slices} mode={mode} answers={{ risk, years, sectors: profile?.sectors ?? NONE }} />
      <MoneySheet open={seeing} onClose={() => setSeeing(false)} />
      <SaveDialog open={saving} promised={p => { const s = savePlan(currentGoals(), p)?.state; return s ? money.monthOf(s) : null; }} onClose={() => setSaving(false)} goals={money.goals} amount={amount} onOpenGoal={id => onNav('goals', `?goal=${id}`)} aim={aimFor(mode === 'once' ? invested : 0, mode === 'monthly' ? invested : 0, years, risk)} years={years}
        plan={{
          emergency: gap > 0 ? { target: EMERGENCY_MONTHS * expenses, saved: setAside + (mode === 'once' ? emergency : 0), years: filled ?? Math.max(1, Math.ceil((emergencyMonths ?? 0) / 12)) } : undefined,
          invested: invested > 0 ? { target: 0, saved: mode === 'once' ? invested : 0, years } : undefined,
          budget: mode === 'monthly' ? amount : undefined,
        }}
        onSave={p => {
          const done = savePlan(currentGoals(), p);
          if (!done) return false;
          // A fund that goes by what is in What I own has this beside that.
          const there = mode === 'once' && emergency > 0 ? whole?.places.find(p => p.linked && p.goal.kind === 'emergency') : undefined;
          const state = there ? updateGoal(done.state, there.goal.id, { away: { rupees: Math.round(there.value - there.inList) + emergency, from: listFrom(money.own.state) } }) : done.state;
          setGoals(mode === 'once' ? placed(state, money.now, money.capital, amount) : state);
          toast('Plan saved in this browser');
          // Pinned: saving may have filled an emergency fund, and the plan on screen shouldn't then count that money as extra.
          set({ mode, amount, ready, expenses: spends, setAside, saved: { id: done.id, as: answers, fit, of: sameAs } });
          return true;
        }} />
    </>
  );
}

function Question({ n, title, children }: { n: number; title: string; children: ReactNode }) {
  return <section className="iv-q" data-n={n} aria-labelledby={`q${n}`}><h3 id={`q${n}`} tabIndex={-1}>{title}</h3>{children}</section>;
}

function Ask({ children, onAnswer }: { children: ReactNode; onAnswer: () => void }) {
  return <p className="pl-heed"><Icon name="alert" size={18} /><span>{children} <button type="button" className="nx-text-link" onClick={onAnswer}>Answer it</button></span></p>;
}

/** Says exactly what will be kept, with the target open to change. */
function SaveDialog({ open, onClose, promised, plan, aim, years, amount, goals, onOpenGoal, onSave }: {
  open: boolean; onClose: () => void; /** How a month would stand with the plan saved. */ promised: (p: PlanToSave) => Month | null; plan: PlanToSave; aim: number; years: number; amount: number; goals: Goal[]; onOpenGoal: (id: number) => void; onSave: (p: PlanToSave) => boolean;
}) {
  const [part, setPart] = useState<string | undefined>(undefined);
  const [typed, setTyped] = useState<number | null | undefined>(undefined);
  const [full, setFull] = useState(false);
  const target = typed === undefined ? aim : typed;
  const close = () => { setPart(undefined); setTyped(undefined); setFull(false); onClose(); };
  const { emergency: e, invested: i } = plan;
  // Someone with goals may be planning money that one of them counts already. An emergency fund the plan adds to is shown as it changes.
  const fund = e && goals.find(g => g.kind === 'emergency');
  const others = goals.filter(g => g !== fund);
  const same = others.find(g => String(g.id) === part);
  const asked = others.length > 0 && part === undefined;
  const monthly = plan.budget !== undefined;
  const then = open && monthly && !same && !asked ? promised({ ...plan, invested: i && { ...i, target: target ?? 0 } }) : null;
  const save = () => {
    if (asked || (i && !target)) return;
    if (onSave({ ...plan, invested: i && { ...i, target: target ?? 0 } })) close(); else setFull(true);
  };
  return (
    <Dialog open={open} onClose={close} title="Save this plan" foot={<><Button onClick={close}>Cancel</Button>{same ? <Button variant="primary" onClick={() => { close(); onOpenGoal(same.id); }}>Open that goal</Button>
      : <Button variant="primary" onClick={save} disabled={asked || (!!i && !target)}>Save</Button>}</>}>
      <div className="nx-stack">
        {others.length ? (
          <div className="iv-same">
            <h3 id="iv-same">Is this {rupees(amount)}{monthly ? ' a month' : ''} for a goal you already have?</h3>
            <Choice labelledBy="iv-same" value={part} onChange={setPart}
              options={[{ id: 'new', label: 'No, it’s separate money' }, ...others.map(g => ({ id: String(g.id), label: `Yes, for ${goalName(g)}` }))]} />
          </div>
        ) : null}
        {same ? <p className="nx-prose">Then it stays in that goal, and we don’t save it a second time. {goalName(same)} has {rupees(asideFor(same))} set aside{same.track ? ` and asks for ${rupees(same.track.sip)} a month` : ''}. {monthly ? '' : `If this money isn’t in that yet, ${same.track ? 'add an update there' : 'change “Saved so far” there'}. `}Nothing has been changed.</p> : <>
        <p className="nx-prose">It’s kept as {e && i ? 'two goals' : 'a goal'} in this browser, where you can see what to put in each month.{plan.budget ? '' : ' It counts the money as put in already.'} Nothing is bought.</p>
        {e ? <p><strong>Emergency fund.</strong> {fund ? `Now ${rupees(fund.saved)} of ${rupees(fund.target)}. After saving, ` : ''}{rupees(e.saved)} {fund ? '' : 'set aside '}of {rupees(e.target)}.{fund && fund.saved > 0 && e.saved > fund.saved ? ' If the first figure already counts this money, don’t save it again.' : ''}</p> : null}
        {i ? (
          <>
            <p><strong>Grow wealth.</strong> {i.saved ? `${rupees(i.saved)} put in, for ${yearsText(years)}.` : `A little each month, for ${yearsText(years)}.`}</p>
            <RupeeInput label="Aim for, in today’s money" value={target} onChange={setTyped} max={MOST} error={target ? null : 'Enter what you want to reach.'}
              hint={typed === undefined ? 'What this plan would buy at today’s prices, if returns match our estimate. Change it if you have a figure in mind.' : undefined} />
          </>
        ) : null}
        {then && then.short > 0 ? <p className="pl-heed"><Icon name="alert" size={18} /><span>With this, your goals ask for {rupees(then.asked)} a month. You said you can put away {rupees(then.budget!)}. You can save it, and A goal then shows what would fit.</span></p> : null}
        {full ? <p className="nx-error" role="alert"><Icon name="alert" size={16} />There’s no room for this: we keep up to {MAX_GOALS} goals. Remove one on the A goal page to add another.</p> : null}
        </>}
      </div>
    </Dialog>
  );
}

const goalName = (g: Goal) => g.name.trim() || (KINDS.find(k => k.id === g.kind)?.label ?? 'Goal');

function HowItWorks({ mode }: { mode: Mode }) {
  return (
    <>
      <p><strong>What comes first.</strong> Costly debt, then {EMERGENCY_MONTHS} months of expenses, then investing. {mode === 'monthly' ? 'Until the emergency fund is full, half of each month goes to it, or all of it when half is too little for a fund. One month of expenses is only the first mark: the split stays the same when you pass it, because that is a start and not a full fund.' : 'One month of expenses is only the first mark on the way.'}</p>
      <p><strong>The split.</strong> More years and more comfort with falls mean more in shares. Money needed within three years stays out of them. The index fund gets the largest share, small companies the smallest.</p>
      <p><strong>Minimums.</strong> Funds that ask for more than a part has are left out when another passes. The minimums are AMFI’s, for a one-time purchase. We don’t have SIP minimums, which are often lower.</p>
      <p><strong>Few funds.</strong> One fund each for shares, bonds and gold. A part in shares under {rupees(SMALL_PART[mode])}{mode === 'monthly' ? ' a month' : ''}, or in gold under {rupees(MIN_SLICE[mode])}, goes to bonds, so folding it doesn’t add risk. A second or third share fund joins once it would hold {rupees(EXTRA_FUND[mode])}{mode === 'monthly' ? ' a month' : ''}. Some index funds that pass our checks take ₹100 at a time. {mode === 'monthly' ? <>A plan that aims for {percent(BOTH_SHARES)} or more in shares starts with one fund that holds both, until bonds can have {rupees(MIN_SLICE.monthly)} of their own.</> : `A plan that aims for ${percent(BOTH_SHARES)} or more in shares starts with one fund that holds both, from ${rupees(MIN_SLICE.once)}, until bonds can have ${rupees(MIN_SLICE.once)} of their own.`} Parts are rounded to ₹100 and add up to your amount.</p>
      <p><strong>What you have already.</strong> What I own, your goals and what you have to invest are added up, each rupee once. A goal’s money counts by that goal’s date. This money then goes where the whole has less than planned, in proportion. It never has more in shares than its own years allow, and money needed within three years has none. {mode === 'monthly' ? 'For a monthly amount we look a year ahead. ' : ''}Once saved as a goal, it shows the usual split for its years.</p>
      <p><strong>A goal gets the same split.</strong> The same amount and years give the same answer on A goal. Two things differ on purpose: here part of the money can fill your emergency fund first, and a goal you follow moves to bonds as its date nears.</p>
      <p><strong>Growth.</strong> The rates are rough long-run figures, not forecasts, before tax and fund costs. Prices are taken to rise {percent(INFLATION)} a year.</p>
      <p>Everyone with the same answers sees the same plan. New to this? <Link className="nx-text-link" href={PATHS.course}>Start the course</Link>, or <Link className="nx-text-link" href={PATHS.goals}>plan for a goal</Link>.</p>
    </>
  );
}
