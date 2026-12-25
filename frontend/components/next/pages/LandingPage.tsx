'use client';
// The front door. It sits outside the app's shell, and has to work with the API down and before any
// script has run: everything but the live example is in the server's HTML.
import Link from 'next/link';
import { useState } from 'react';
import { START_OUTLINE } from '@/lib/courseOutline';
import { useCourse } from '@/lib/courseStore';
import { INFLATION, plan, RATES, type Goal } from '@/lib/goals';
import { useGoals } from '@/lib/goalsStore';
import { useFirstOrder } from '@/lib/firstOrderStore';
import { useHoldings } from '@/lib/holdingsStore';
import { inWords } from '@/lib/inr';
import { next, steps } from '@/lib/journey';
import { DESTINATIONS, PATHS } from '@/lib/nav';
import { charges, FIRST_ORDER, START_CASH, tradeCount } from '@/lib/paper';
import { amountGiven } from '@/lib/profile';
import { usePaperPortfolio } from '@/lib/paperStore';
import { useProfile } from '@/lib/profileStore';
import { useUiVersion } from '@/lib/uiStore';
import { useWatchlist } from '@/lib/watchlist';
import { LAG_DAYS } from '@/lib/pricesAsOf';
import { useLate } from '@/lib/pricesAsOfStore';
import { DisplaySettings } from '../shell/Display';
import { Logo } from '../shell/Header';
import { SiteLinks } from '../shell/SiteLinks';
import { Button, ButtonLink } from '../ui/Button';
import { Dialog } from '../ui/Dialog';
import { Price } from '../ui/Price';
import { Facts } from '../ui/Stat';
import { LiveExample } from './landing/LiveExample';
import './landing.css';

const { lessons: LESSONS, minutes: totalMinutes } = START_OUTLINE;
const PLACES = DESTINATIONS.filter(d => d.id !== 'home');

/** What this browser has saved, as the next step on the beginner's path; null for someone new. */
function useReturning(): { step: ReturnType<typeof next> } | null {
  const { progress } = useCourse();
  const { state: goals } = useGoals();
  const { profile } = useProfile();
  const { portfolio } = usePaperPortfolio();
  const { state: holdings } = useHoldings();
  const { list } = useWatchlist();
  const [order] = useFirstOrder();
  const all = steps({
    lessonsDone: progress.done.length, lessonsTotal: LESSONS.length, goals: goals?.goals.length ?? 0,
    profile: profile !== null && amountGiven(profile), paperTrades: tradeCount(portfolio), watched: list.length, rehearsals: order?.tries ?? 0,
  });
  const saved = progress.done.length > 0 || goals !== null || profile !== null || portfolio !== null || holdings !== null || list.length > 0;
  return saved ? { step: next(all) } : null;
}

export function LandingPage() {
  const back = useReturning();
  const main = back ? { href: PATHS.dashboard, label: 'Open StockSense' } : { href: PATHS.course, label: 'Start learning' };
  return (
    <div className="nx lp" data-shell="next">
      <a href="#content" className="nx-skip">Skip to content</a>
      <Top />
      <main id="content" tabIndex={-1}>
        <section className="lp-in lp-hero">
          <h1>Learn to invest, one clear step at a time.</h1>
          <div>
            <p className="lp-lead">Shares and mutual funds for people in India who are just starting.</p>
            <div className="lp-actions">
              <ButtonLink href={main.href} variant="primary">{main.label}</ButtonLink>
              <ButtonLink href={PATHS.invest}>I have money to invest</ButtonLink>
            </div>
            <p className="lp-promise">
              {back ? <>Welcome back. {back.step ? <>Next: <Link href={PATHS[back.step.page]}>{back.step.title.toLowerCase()}</Link></> : 'You’ve done every step.'}</> : 'Free. No account. No tips.'}
            </p>
            <p className="lp-promise">Someone sent you a tip? <Link href={PATHS.tip}>Check it before you act</Link></p>
          </div>
        </section>
        <LiveExample />
        <Ways />
        <section className="lp-in lp-wont" aria-labelledby="lp-wont">
          <h2 id="lp-wont">What we don’t do</h2>
          <ul>
            <li><strong>Tell you what to buy.</strong> We show how a company or fund compares, and why. The decision is yours.</li>
            <li><strong>Take commission.</strong> You can’t buy shares or funds here. You do that with a broker you choose.</li>
            <li><strong>Ask for your bank details.</strong> There’s no account to open. What you enter is saved in this browser.</li>
          </ul>
        </section>
        <section className="lp-in lp-end" aria-label="Start">
          <p>The first lesson takes {LESSONS[0].minutes} minutes.</p>
          <ButtonLink href={main.href} variant="primary">{main.label}</ButtonLink>
        </section>
      </main>
      <Foot />
    </div>
  );
}

function Top() {
  const [menu, setMenu] = useState(false);
  return (
    <>
      <header className="lp-top">
        <div className="lp-in">
          <Logo />
          <nav aria-label="Main"><ul>{PLACES.map(d => <li key={d.id}><Link href={PATHS[d.opens]}>{d.label}</Link></li>)}</ul></nav>
          <Button variant="quiet" size="sm" aria-haspopup="dialog" onClick={() => setMenu(true)}>Menu</Button>
        </div>
      </header>
      <Dialog open={menu} onClose={() => setMenu(false)} title="Menu" kind="sheet">
        <nav aria-label="Pages" className="lp-menu">
          <ul>{PLACES.map(d => <li key={d.id}><Link href={PATHS[d.opens]}><strong>{d.label}</strong><span>{d.question}</span></Link></li>)}</ul>
        </nav>
        <DisplaySettings />
      </Dialog>
    </>
  );
}

/** Lessons named on a phone, where the list would push everything else down. */
const SHOWN = 4;

const DEPOSIT: Goal = { id: 0, kind: 'house', name: 'Home down payment', target: 1_000_000, years: 10, saved: 0 };

function Ways() {
  const late = useLate();
  const p = plan(DEPOSIT, 'moderate');
  const rupees = (v: number) => `₹${inWords(Math.round(v / 1000) * 1000)}`;
  const nearest = (v: number) => <Price value={Math.round(v / 100) * 100} digits={0} />;
  return (
    <section className="lp-in lp-ways" aria-labelledby="lp-ways">
      <h2 id="lp-ways">Learn it, plan it, practise it</h2>
      <div className="lp-course">
        <div>
          <h3><Link href={PATHS.course}>Learn the basics in {totalMinutes} minutes</Link></h3>
          <p>{LESSONS.length} short lessons, each with a quiz. Stop anywhere and carry on later.</p>
        </div>
        <ol>{LESSONS.map((l, i) => <li key={l.id} data-more={i >= SHOWN || undefined} style={{ flexGrow: l.minutes }}><span>{l.title}</span> <small>{l.minutes} min</small></li>)}<li className="lp-rest">and {LESSONS.length - SHOWN} more</li></ol>
      </div>
      <div className="lp-pair">
        <div>
          <h3><Link href={PATHS.goals}>Plan a goal</Link></h3>
          <p>See what it will cost by then, and what to put aside each month.</p>
          <Facts items={[
            { label: 'Home down payment today', value: rupees(DEPOSIT.target) },
            { label: `The same in ${DEPOSIT.years} years`, value: rupees(p.cost) },
            { label: 'To put aside each month', value: nearest(p.sip) },
            { label: 'To get there even in a bad stretch', value: nearest(p.sipIfBad) },
          ]} />
          <p className="nx-note">Worked example: prices rising {Math.round(INFLATION * 100)}% a year, shares returning {Math.round(RATES.equity * 100)}% and bonds {Math.round(RATES.debt * 100)}%.</p>
        </div>
        <div>
          <h3><Link href={PATHS.paper}>Practise with virtual money</Link></h3>
          <p>Buy and sell real companies at real prices{late ? `, ${LAG_DAYS} days old or more,` : ''} before you risk a rupee.</p>
          <Facts items={[
            { label: 'Virtual money to start with', value: <Price value={START_CASH} /> },
            { label: 'Charges to buy ₹10,000 of shares', value: <Price value={charges('BUY', FIRST_ORDER).total} /> },
            { label: 'Charges to sell them', value: <Price value={charges('SELL', FIRST_ORDER).total} /> },
          ]} />
          <p className="nx-note">The taxes and fees of a real trade. Your broker’s own fee, if any, is extra.</p>
        </div>
      </div>
    </section>
  );
}

function Foot() {
  const [, setUi] = useUiVersion();
  return (
    <footer className="lp-foot">
      <div className="lp-in">
        <p>For learning, not investment advice. StockSense isn’t a SEBI-registered adviser.</p>
        <p>Share prices are from NSE, company figures from Yahoo Finance and the companies’ own filings, and fund prices from AMFI.</p>
        <SiteLinks />
        <button type="button" onClick={() => { setUi('classic'); window.scrollTo(0, 0); }}>Switch to the classic look</button>
      </div>
    </footer>
  );
}
