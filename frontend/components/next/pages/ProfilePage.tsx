'use client';
// What StockSense assumes about this person, and what that changes. The rules are in lib/profile.ts; answers
// are saved in this browser by lib/profileStore.ts, which the classic page and every plan use too.
import Link from 'next/link';
import dynamic from 'next/dynamic';
import { useEffect, useRef, useState } from 'react';
import { useSavingWorks } from '@/lib/browserStorage';
import { pageHref } from '@/lib/nav';
import { useGoals } from '@/lib/goalsStore';
import { amountGiven, checks, confirmed, defaultProfile, MIN_POSITION, RULES, spreadSentence, type Profile } from '@/lib/profile';
import { useProfile } from '@/lib/profileStore';
import type { OnNav } from '../NextApp';
import { Badge } from '../ui/Badge';
import { Button } from '../ui/Button';
import { Card, SectionHeader } from '../ui/Card';
import { Dialog } from '../ui/Dialog';
import { Icon } from '../ui/Icon';
import { InfoTip } from '../ui/Tooltip';
import { ProfileForm } from './profile/ProfileForm';
import './profile.css';

/** Only somebody with goals or a monthly amount has more to add up than what is on this page. */
const MoneyLine = dynamic(() => import('./profile/MoneyLine').then(m => m.MoneyLine), { loading: () => null });

const USED_IN = [
  { href: pageHref('goals'), label: 'A goal' }, { href: pageHref('invest'), label: 'Money to invest' },
  { href: pageHref('premium'), label: 'Fits my profile' }, { href: pageHref('checkup'), label: 'What I own' },
];

export function ProfilePage({ onNav }: { onNav: OnNav }) {
  const { profile, update, clear } = useProfile();
  const { state: goals } = useGoals();
  const saving = useSavingWorks();
  const [asking, setAsking] = useState(false);
  const [told, setTold] = useState('');
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);
  useEffect(() => () => clearTimeout(timer.current), []);

  const p = profile ?? defaultProfile();
  const short = p.horizon === '3m';

  // Said once the hand has stopped, so dragging the slider isn't a stream of announcements.
  const say = (text: string) => {
    clearTimeout(timer.current);
    timer.current = setTimeout(() => {
      setTold(text);
      timer.current = setTimeout(() => setTold(''), 2500);
    }, 500);
  };
  const change = (patch: Partial<Profile>) => {
    const next = confirmed({ ...p, ...patch });
    update(next);
    say(`${saving ? 'Saved. ' : ''}${spreadSentence(next)}`);
  };
  const go = () => {
    if (!profile || !amountGiven(profile)) update(confirmed(p));
    if (short) onNav('funds', '?category=Liquid');
    else onNav('premium');
  };
  const goText = short ? 'See safer places for short-term money' : profile ? 'See companies that fit' : 'Save and see what fits';

  return (
    <>
      <div className="nx-pagehead">
        <div>
          <h1 className="nx-row">My profile<span className="pf-saved" data-on={told !== '' && saving} aria-hidden="true"><Icon name="check" size={16} />Saved</span></h1>
          <p>We use this to size your plan and choose which companies to show. Saved in this browser only.</p>
          {profile ? null : <p className="pf-start">Change these to match you.</p>}
        </div>
      </div>
      <p className="nx-sr" role="status">{told}</p>
      {saving ? null : <p className="nx-note pf-unsaved">Your browser isn’t saving this, so it will be forgotten when you leave.</p>}

      <div className="pf-split">
        <Card aria-label="Your answers"><ProfileForm value={p} onChange={change} sectors /></Card>

        <div className="nx-stack pf-side">
          <Card tone="brass" aria-labelledby="pf-means">
            <SectionHeader id="pf-means" title="What this means" />
            <p className="pf-name">{RULES[p.risk].label}</p>
            <p className="pf-spread">
              {p.capital >= MIN_POSITION ? 'Spread over ' : ''}{p.capital >= MIN_POSITION ? lower(spreadSentence(p)) : spreadSentence(p)}
              <InfoTip term="Spreading out">At least ₹10,000 in each company, so charges stay small. Spreading out matters more than any single choice.</InfoTip>
            </p>
            {profile && !amountGiven(profile) ? <p className="nx-note">₹{p.capital.toLocaleString('en-IN')} is our starting figure, not something you told us: change it to yours.</p> : null}
            <h3>We’ll check</h3>
            <ul className="pf-checks">{checks(p).map(c => <li key={c}><Badge>{c}</Badge></li>)}</ul>
            <div className="pf-go"><Button variant="primary" onClick={go}>{goText}</Button></div>
          </Card>
          <p className="pf-used">Used in {USED_IN.map((u, i) => (
            <span key={u.href}>{i === 0 ? '' : i === USED_IN.length - 1 ? ' and ' : ', '}<Link href={u.href}>{u.label}</Link></span>
          ))}.</p>
          {goals ? <MoneyLine /> : null}
          {profile ? <div><Button variant="quiet" size="sm" onClick={() => setAsking(true)}>Reset</Button></div> : null}
        </div>
      </div>

      <div className="pf-bar"><Button variant="primary" block onClick={go}>{goText}</Button></div>

      <Dialog open={asking} onClose={() => setAsking(false)} title="Go back to the starting answers?"
        foot={<>
          <Button onClick={() => setAsking(false)}>Keep mine</Button>
          <Button variant="primary" onClick={() => { clear(); setAsking(false); }}>Reset</Button>
        </>}>
        <p>Your goals, practice trades and what you own stay as they are.</p>
      </Dialog>
    </>
  );
}

const lower = (s: string) => s[0].toLowerCase() + s.slice(1);
