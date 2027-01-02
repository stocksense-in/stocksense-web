'use client';
import Link from 'next/link';
import { useEffect, useId, useState } from 'react';
import { api } from '@/lib/api';
import { useSavingWorks } from '@/lib/browserStorage';
import { asked, LEAST, MADE_UP, mainPart, MOST, type Run, type SipFund } from '@/lib/firstSip';
import { FUND_QUERIES } from '@/lib/funds';
import { categories, KINDS, monthlySip, plan, SPLIT_RULES, startYears, type Goal, type Risk } from '@/lib/goals';
import { monthsBetween, today } from '@/lib/goalBook';
import { useMoney } from '@/lib/moneyStore';
import { goalMoney, splitBefore, splitMoney } from '@/lib/invest';
import type { FundSummary } from '@/lib/mf';
import { pageHref } from '@/lib/nav';
import { useProfile } from '@/lib/profileStore';
import { Button } from '../../ui/Button';
import { Card } from '../../ui/Card';
import { Disclosure } from '../../ui/Disclosure';
import { RupeeInput, Select } from '../../ui/Field';
import { ErrorState, Loading, Skeleton } from '../../ui/State';
import { Picker } from '../checkup/Picker';
import { kindName, percent, rupees, YearsField } from '../plan/basics';
import { fundByCode, fundOfKind, madeUp, priced } from './fund';

/** Somewhere the numbers can come from: a goal, the plan someone just made, or an example. */
interface Source { id: string; label: string; purpose: string; goal: number | null; amount: number; years: number; kind: string; whole: number; /** Money there already, put in at once. */ once?: boolean }

const EXAMPLE: Source = { id: 'example', label: 'An example: ₹5,000 a month for 10 years', purpose: 'An example', goal: null, amount: 5000, years: 10, kind: 'Flexi Cap Fund', whole: 5000 };
const fits = (n: number) => Math.min(MOST, Math.max(LEAST, Math.round(n)));

/** The main part of what a goal's plan puts in each month, or of what is there already when nothing more is needed: a first SIP is one fund. Null when there is neither. */
function fromGoal(g: Goal, risk: Risk): Source | null {
  const years = g.track ? monthsBetween(today(), g.track.by) / 12 : g.years;
  if (years < 0.1) return null;
  const r = g.track?.risk ?? risk, monthly = g.track?.sip ?? monthlySip(plan(g, r).sip), once = !(monthly > 0), whole = once ? g.saved : monthly;
  if (!(whole > 0)) return null;
  const split = splitMoney(goalMoney({ ...g, years }, monthly, r), SPLIT_RULES), was = splitBefore(whole, split.target), kinds = categories(startYears(years, r, g.kind), r, g.kind);
  // A goal that still has the older split rehearses that one: each part's first kind of fund.
  const slices: { asset: string; kind: string; amount: number }[] = g.split === 2 ? split.slices : (['equity', 'debt', 'gold'] as const).flatMap(asset => kinds[asset].slice(0, 1).map(c => ({ asset, kind: c.name, amount: was[asset] })));
  const most = mainPart(slices, k => !!FUND_QUERIES[k]);
  if (!most) return null;
  const name = g.name.trim() || KINDS.find(k => k.id === g.kind)!.label;
  return { id: `goal-${g.id}`, label: `${name}${g.track ? ' (you follow it)' : ''}`, purpose: name, goal: g.id, amount: fits(most.amount), years: Math.min(40, Math.max(1, Math.round(years))), kind: most.kind, whole, once };
}

const find = (words: string, signal: AbortSignal) => api.mfFunds({ q: words, limit: 8 }, signal).then(l => l && l.funds.filter(priced).slice(0, 6));

export function Setup({ query, open, onCarryOn, onStart }: {
  query: ReturnType<typeof asked>; /** A rehearsal under way that a link has come in on top of. */ open: Run | null; onCarryOn: () => void;
  onStart: (r: Pick<Run, 'purpose' | 'goal' | 'fund' | 'amount' | 'years' | 'mode'>) => void;
}) {
  const id = useId();
  const saving = useSavingWorks();
  const { state, month } = useMoney();
  const { profile } = useProfile();
  const risk: Risk = profile?.risk ?? 'moderate';

  const goals = [...state?.goals ?? []].sort((a, b) => Number(!!b.track) - Number(!!a.track)).flatMap(g => fromGoal(g, risk) ?? []);
  const linked: Source[] = query.amount && query.years ? [{
    id: 'plan', label: 'The plan you just made', purpose: 'My plan', goal: null, amount: query.amount, years: query.years, whole: query.amount, kind: query.kind && FUND_QUERIES[query.kind] ? query.kind : EXAMPLE.kind,
  }] : [];
  // What they said they can put away, while no goal has asked for it.
  const mine: Source[] = !goals.length && month.budget !== null && month.budget >= LEAST ? [{ ...EXAMPLE, id: 'mine', label: `What you can put away: ${rupees(month.budget)} a month for 10 years`, purpose: 'My monthly amount', amount: fits(month.budget), whole: month.budget }] : [];
  const sources = [...linked, ...goals, ...mine, EXAMPLE];
  const [source, setSource] = useState(query.goal ? `goal-${query.goal}` : '');
  const from = sources.find(s => s.id === source) ?? sources[0];

  const [typed, setAmount] = useState<number | null | undefined>(undefined);
  const [slid, setYears] = useState<number | undefined>(undefined);
  const amount = typed === undefined ? from.amount : typed, years = slid ?? from.years;
  const [picked, setPicked] = useState<FundSummary | null>(null);
  const [searching, setSearching] = useState(false);
  const [tried, setTried] = useState(false);
  const [attempt, setAttempt] = useState(0);
  const [pretend, setPretend] = useState(false);

  // The fund: one they chose here, the one a link named, or the first of the plan's largest kind that passes the checks.
  const code = picked?.code ?? query.fund, key = code ? `code:${code}` : `kind:${from.kind}:${from.amount}`;
  const [loaded, setLoaded] = useState<{ key: string; fund: SipFund | null } | null>(null);
  useEffect(() => {
    const ctl = new AbortController();
    const [what, name, about] = key.split(':');
    (what === 'code' ? fundByCode(Number(name), ctl.signal) : fundOfKind(name, Number(about), ctl.signal)).then(fund => { if (!ctl.signal.aborted) setLoaded({ key, fund }); });
    return () => ctl.abort();
  }, [key, attempt]);
  const fund = pretend ? madeUp() : loaded?.key === key ? loaded.fund : undefined;

  const bad = amount === null || amount < LEAST ? `Enter ${rupees(LEAST)} or more.` : amount > MOST ? `Enter ${rupees(MOST)} or less.` : null;
  const over = !from.once && from.id !== 'example' && month.budget !== null && amount !== null && amount > month.budget;
  const part = from.goal !== null && from.whole > from.amount;

  return (
    <div className="fo-setup">
      <Card>
        <form className="nx-stack fo-form" noValidate onSubmit={e => { e.preventDefault(); setTried(true); if (!bad && fund) onStart({ purpose: from.purpose.slice(0, 80), goal: from.goal, fund, amount: Math.round(amount!), years, mode: from.once ? 'once' : undefined }); }}>
          <h2 id="sip-at" tabIndex={-1}>Set up the rehearsal</h2>
          {open ? (
            <div className="fs-open">
              <p>You have one under way: {rupees(open.amount)}{open.mode === 'once' ? '' : ' a month'} for {open.purpose}.</p>
              <Button size="sm" onClick={onCarryOn}>Carry on with it</Button>
            </div>
          ) : null}
          {sources.length > 1 ? <Select label="Whose numbers" options={sources.map(s => ({ id: s.id, label: s.label }))} value={from.id} onChange={v => { setSource(v); setAmount(undefined); setYears(undefined); setPretend(false); }} />
            : <p className="nx-note">You have no goal saved here, so this starts from an example. Change anything, or <Link className="nx-text-link" href={pageHref('goals')}>plan for a goal</Link> first.</p>}
          <RupeeInput label={from.once ? 'Into this fund, once' : 'Into this fund each month'} value={amount} onChange={setAmount} error={tried || (amount ?? 0) > MOST ? bad : null}
            hint={over ? `More than the ${rupees(month.budget!)} a month you said you can put away. It’s only a rehearsal, so you can go on.` : part && typed === undefined ? `Your goal’s plan is ${rupees(from.whole)}${from.once ? ' at once' : ' a month'}. This much goes into its main kind of fund: ${kindName(from.kind).toLowerCase().replace('nifty', 'NIFTY').replace('psu', 'PSU')}.` : undefined} />
          <YearsField label="For how long" value={years} max={30} onChange={setYears} />
          {searching ? (
            <Picker<FundSummary> label="Fund" placeholder="Name, such as flexi cap" min={3} load={find} name={f => f.name} picked={picked} onPick={f => { setPicked(f); if (f) setPretend(false); }}
              hint={picked ? 'We hold its unit value and, for most funds, what its regular plan has cost.' : 'Any open fund we have.'} row={f => <><span className="nx-clip">{f.name}</span><small>{f.category}</small></>} />
          ) : fund === undefined ? <Loading what="a fund to rehearse with"><Skeleton w="60%" h={24} /><Skeleton w="40%" /></Loading>
            : fund ? (
              <div className="nx-field">
                <span className="nx-label" id={`${id}-fund`}>Fund</span>
                <div className="fs-fund">
                  <div><p className="nx-item-name">{fund.name}</p><p className="nx-item-sub">{fund.category}. {fund.code === null ? 'Made up for this rehearsal' : code ? 'The one you chose' : 'An example that passes our checks, not a suggestion'}</p></div>
                  {fund.code === null ? null : <Button size="sm" onClick={() => setSearching(true)} aria-label="Choose another fund">Change</Button>}
                </div>
              </div>
            ) : null}
          {fund === null ? (
            <ErrorState title="We couldn’t load a fund" onRetry={() => { setLoaded(null); setAttempt(a => a + 1); }}>
              Your numbers are safe. You can also {code && !searching ? <><button type="button" className="nx-text-link" onClick={() => setSearching(true)}>choose another fund</button>, or </> : null}<button type="button" className="nx-text-link" onClick={() => { setSearching(false); setPretend(true); }}>carry on with a made-up fund</button>. Every step works the same.
            </ErrorState>
          ) : null}
          <Button type="submit" variant="primary" disabled={!fund}>Start the rehearsal</Button>
          {saving ? null : <p className="nx-note">Your browser isn’t saving, so leaving the page ends the rehearsal.</p>}
        </form>
      </Card>

      <div className="nx-stack fo-how">
        <section>
          <h2>How it goes</h2>
          <ol className="fo-list">
            <li>You go through what a fund house or an app asks, in the same order. You can stop and come back.</li>
            <li>Each answer shows what follows from it, in rupees where we can. Try the wrong ones: nothing is at stake.</li>
            <li>Then you jump ahead: a payment that fails, a first bad year, a raise, and selling.</li>
          </ol>
        </section>
        <Disclosure summary="What’s real and what’s made up">
          <p><strong>Real:</strong> the fund’s name and unit value, what its regular plan has cost, the rules, the dates and the tax rates.</p>
          <p><strong>An assumption:</strong> growth of {percent(fund ? fund.rate : 0.11)} a year, the goal planner’s figure for a fund like this. It’s a rough long-run number, not a forecast. Fund costs and tax aren’t in it.</p>
          <p><strong>Made up:</strong> the screens, the folio number{fund?.code === null ? `, and ${MADE_UP.name} itself` : ''}. They aren’t copied from any app, and we earn nothing from any place you could use.</p>
        </Disclosure>
        <Disclosure summary="What we don’t have">
          <p>A fund’s exit load, the smallest SIP it takes, its yearly cost and the dates it offers. The fund house’s scheme information document has all four. The rehearsal says where each one matters.</p>
        </Disclosure>
      </div>
    </div>
  );
}
