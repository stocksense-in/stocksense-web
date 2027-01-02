'use client';
// The front door. It sits outside the app's shell, and has to work with the API down and before any
// script has run: everything but the live example is in the server's HTML.
import Link from 'next/link';
import { useState } from 'react';
import { lessonHref } from '@/lib/addresses';
import { START_OUTLINE } from '@/lib/courseOutline';
import { DESTINATIONS, PATHS } from '@/lib/nav';
import type { Page } from '@/lib/types';
import { useUiVersion } from '@/lib/uiStore';
import { stepHref, usePath } from '../path/usePath';
import { LAG_DAYS } from '@/lib/pricesAsOf';
import { useLate } from '@/lib/pricesAsOfStore';
import { DisplaySettings } from '../shell/Display';
import { Logo } from '../shell/Header';
import { BringCopy } from '../shell/KeepCopy';
import { SiteLinks } from '../shell/SiteLinks';
import { Button, ButtonLink } from '../ui/Button';
import { Dialog } from '../ui/Dialog';
import { Icon } from '../ui/Icon';
import { LiveExample } from './landing/LiveExample';
import './landing.css';

const { lessons: LESSONS, minutes: totalMinutes } = START_OUTLINE;
const PLACES = DESTINATIONS.filter(d => d.id !== 'home');

/** The questions people arrive with, each opening the one page that answers it. */
const DOORS: { page: Page; label: string }[] = [
  { page: 'invest', label: 'I have some money to invest' },
  { page: 'goals', label: 'I’m saving for something' },
  { page: 'tip', label: 'Someone sent me a tip' },
  { page: 'checkup', label: 'I already own shares or funds' },
];

export function LandingPage() {
  const { known, now } = usePath(), [bring, setBring] = useState(false);
  const main = known ? { href: PATHS.dashboard, label: 'Open StockSense' } : { href: lessonHref(LESSONS[0].id), label: 'Start learning' };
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
            </div>
            <p className="lp-promise">
              {known ? <>Welcome back. {now ? <>Next: <Link href={stepHref(now)}>{now.title.toLowerCase()}</Link></> : 'You’ve done every step.'}</> : `The first lesson takes ${LESSONS[0].minutes} minutes. Free, no account.`}
            </p>
            <nav aria-labelledby="lp-doors" className="lp-doors">
              <h2 id="lp-doors">Or start from where you are</h2>
              <ul>{DOORS.map(d => <li key={d.page}><Link href={PATHS[d.page]}>{d.label}<Icon name="chevron-right" size={18} /></Link></li>)}</ul>
            </nav>
            {/* What is saved stays in one browser, so on a new phone this page is where somebody arrives with their file. */}
            <p className="lp-copy">Saved a copy on another phone or computer? <button type="button" aria-haspopup="dialog" onClick={() => setBring(true)}>Bring a copy in</button></p>
            <BringCopy open={bring} onClose={() => setBring(false)} />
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
          <p>Ready when you are.</p>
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

function Ways() {
  const late = useLate();
  return (
    <section className="lp-in lp-ways" aria-labelledby="lp-ways">
      <h2 id="lp-ways">Learn it, plan it, practise it</h2>
      <div className="lp-course">
        <div>
          <h3><Link href={PATHS.course}>Learn the basics in {totalMinutes} minutes</Link></h3>
          <p>{LESSONS.length} short lessons, each with a quiz. Stop anywhere and carry on later.</p>
        </div>
        <ol>{LESSONS.map(l => <li key={l.id} style={{ flexGrow: l.minutes }}><span>{l.title}</span> <small>{l.minutes} min</small></li>)}</ol>
      </div>
      <div className="lp-pair">
        <div>
          <h3><Link href={PATHS.goals}>Plan a goal</Link></h3>
          <p>See what it will cost by then, and what to put aside each month, even if markets do badly.</p>
        </div>
        <div>
          <h3><Link href={PATHS.paper}>Practise with virtual money</Link></h3>
          <p>Buy and sell real companies at real prices{late ? `, ${LAG_DAYS} days old or more,` : ','} with real charges, before you risk a rupee.</p>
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
        <p>Share prices are from NSE, company figures from the companies’ own filings, with Yahoo Finance for some they don’t give, and fund prices from AMFI.</p>
        <SiteLinks />
        <button type="button" onClick={() => { setUi('classic'); window.scrollTo(0, 0); }}>Switch to the classic look</button>
      </div>
    </footer>
  );
}
