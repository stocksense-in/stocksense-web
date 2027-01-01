'use client';
import '@/app/classic.css';
import React, { Suspense, useState, useEffect, useRef } from 'react';
import { Page } from '@/lib/types';
import { PAGE_TITLES, NAV_ITEMS, NAV_SECTIONS } from '@/lib/constants';
import { DashboardPage } from '@/components/sections/DashboardPage';
import { AnalysisPage } from '@/components/sections/AnalysisPage';
import { companyHref, type CompanyTab } from '@/lib/company';
import { CommandBar } from '@/components/ui/CommandBar';
import { DelayedNote } from '@/components/ui/DelayedNote';
import { MarketBadge } from '@/components/ui/MarketBadge';
import { SidebarFooter } from '@/components/ui/SidebarFooter';
import { IPOPage } from '@/components/sections/IPOPage';
import { ScreenerPage } from '@/components/sections/ScreenerPage';
import { GeoPage } from '@/components/sections/GeoPage';
import { PremiumPage } from '@/components/sections/PremiumPage';
import { ProfilePage } from '@/components/sections/ProfilePage';
import { GoalsPage } from '@/components/sections/GoalsPage';
import { InvestPage } from '@/components/sections/InvestPage';
import { FundsPage } from '@/components/sections/FundsPage';
import { PaperTradingPage } from '@/components/sections/PaperTradingPage';
import { RHPPage } from '@/components/sections/RHPPage';
import { LearnPage } from '@/components/sections/LearnPage';
import { CoursePage } from '@/components/sections/CoursePage';
import { CheckupPage } from '@/components/sections/CheckupPage';
import { NewLookOnly } from '@/components/ui/NewLookOnly';
import { usePathname, useRouter } from 'next/navigation';
import { RECALL_HREF } from '@/lib/addresses';
import { Constellation } from '@/components/landing/Constellation';
import { CustomCursor } from '@/components/landing/CustomCursor';

/* ══ TIMELINE DATA ══ */
const STEPS = [
  {
    num: '01', icon: '◈', tag: 'DISCOVERY',
    title: 'Search any stock or IPO',
    body: 'Type a ticker like INFY or a name like HDFC Bank. StockSense pulls the price, sector, 52-week range and market cap, plus the company’s own filed results, shareholding and dividend record — an identity card for every company listed on NSE.',
    features: ['2,600+ NSE companies', 'Results and shareholding from company filings', 'Type-ahead search with sector tags'],
  },
  {
    num: '02', icon: '▦', tag: 'ANALYSIS',
    title: 'See the full metric breakdown',
    body: 'Six metrics — P/E, return on equity, debt to equity, net margin, promoter holding and revenue growth — each placed among the company’s sector peers, with the range that is healthy for that kind of business and how the company compares with its own history. A bank’s debt to equity of 9× is normal; the same ratio in IT is a red flag. StockSense shows the difference.',
    features: ['Where it ranks among sector peers', 'Healthy ranges and its own history', 'Plain-language notes on every metric'],
  },
  {
    num: '03', icon: '◉', tag: 'GEOPOLITICS',
    title: 'Get live geopolitical context',
    body: 'World events move Indian sectors. The Geopolitics Engine reads the day’s headlines — conflicts, oil, tariffs, rates — and shows which sectors they touch. Then it shows what those sectors actually did after similar events since 2012: crude spikes, rupee slides, global sell-offs. History, with confidence ranges, not predictions.',
    features: ['Sector exposure from live headlines', 'Event study: 12 event types since 2012', 'Confidence ranges and sample sizes on every number'],
  },
  {
    num: '04', icon: '★', tag: 'SCORE',
    title: 'Read the reasoning, not a tip',
    body: 'The StockSense score sums the six metrics into one number out of 100: 70% from how the company compares with its sector peers, 30% from fixed lines, such as whether it earns more than a bank deposit pays. Every point is explained — "P/E 15 is better than 74% of IT companies; ROE 30% is in the top quarter; promoter holding 16% is in the bottom quarter." It describes the business. It never tells you to buy or sell.',
    features: ['Strong, fair or weak — on fundamentals', 'Every point traced to a metric', 'Says which metrics are missing and what that means'],
  },
  {
    num: '05', icon: '◎', tag: 'SIMULATION',
    title: 'Paper trade before risking capital',
    body: 'Start with a virtual ₹1,00,000 and trade any NSE stock at its real price, paying the same taxes and charges a real delivery trade pays. Set stop losses, follow your profit and loss, and see how you are doing against NIFTY 50 over the same days, all without risking a rupee. Six missions teach the habits that matter: a stop on every position, three sectors, no single stock over a quarter of the portfolio, and patience.',
    features: ['Virtual ₹1,00,000, real prices, real charges', '6 learning missions with progress tracking', 'Your return against NIFTY 50 over the same days'],
  },
];

/* ══ TYPEWRITER DATA ══ */
const FEATURES = [
  { cat: 'STOCK REPORT CARD', txt: 'See exactly where every metric sits — ideal vs actual, in plain language. PE, ROE, D/E explained for your sector.' },
  { cat: 'GEOPOLITICS ENGINE', txt: 'Oil spike? Rupee slide? See which sectors the news touches, and what they did after similar events since 2012.' },
  { cat: 'IPO ANALYSER', txt: 'Who is bidding — institutions, HNIs, retail — and how much. What subscription numbers tell you, and what they don’t.' },
  { cat: 'PAPER TRADING', txt: 'Trade with virtual ₹1,00,000 in real market conditions. Learn stop-losses and sizing before it costs you.' },
  { cat: 'RHP SCANNER', txt: 'Drop any DRHP. The scanner reads every page and flags customer concentration, litigation and offers for sale, with page numbers.' },
];

export default function ClassicApp({
  initialPage
}: {
  initialPage?: Page
} = {}) {
  const router = useRouter();
  const recall = usePathname() === RECALL_HREF; // part of the course, in the new look only
  const [inApp, setInApp] = useState(!!initialPage);
  const [activePage, setActivePage] = useState<Page>(initialPage ?? 'dashboard');

  const [navOpen, setNavOpen] = useState(false);  // the sidebar drawer on phones

  const navTo = (page: Page, query = '') => {
    setActivePage(page);
    setNavOpen(false);
    const routeMap: Record<Page, string> = {
      dashboard: '/dashboard', analysis: '/analysis', ipo: '/ipo',
      paper: '/paper-trading', rhp: '/rhp-analyser', geo: '/geopolitics-engine',
      screener: '/screener', premium: '/premium', profile: '/profile', goals: '/goals', funds: '/funds', learn: '/learn', course: '/course', invest: '/invest', checkup: '/checkup', compare: '/compare', crash: '/crash', spot: '/spot-the-trouble', order: '/first-order', sip: '/first-sip', sell: '/sell', changes: '/what-changed', themes: '/themes', etf: '/etfs', work: '/find-by-work', tip: '/tip-check', how: '/how-it-works', about: '/about',
    };
    router.push(routeMap[page] + query);
  };

  // Command bar: open a company on a given tab, from any page. The address carries it.
  const openCompany = (symbol: string, tab: CompanyTab) => { setActivePage('analysis'); setNavOpen(false); router.push(companyHref(symbol, tab)); };

  const enter = (page: Page) => {
    setInApp(true);
    navTo(page);
  };

  const navSections = NAV_SECTIONS.map(label => ({ label, items: NAV_ITEMS.filter(i => i.section === label) }));

  /* ── Typewriter ── */
  const [twCat, setTwCat] = useState(FEATURES[0].cat);
  const [twDisp, setTwDisp] = useState('');
  const twRef = useRef({ fi: 0, ci: 0, phase: 'type' as 'type' | 'pause' | 'erase', pauseAt: 0 });

  useEffect(() => {
    if (inApp) return;
    let raf: number;
    let last = 0;
    const loop = (now: number) => {
      raf = requestAnimationFrame(loop);
      const s = twRef.current;
      const spd = s.phase === 'erase' ? 15 : 33;
      if (now - last < spd) return;
      last = now;
      const full = FEATURES[s.fi].txt;
      if (s.phase === 'type') {
        if (s.ci < full.length) { s.ci++; }
        else { s.phase = 'pause'; s.pauseAt = now; }
      } else if (s.phase === 'pause') {
        if (now - s.pauseAt > 2300) s.phase = 'erase';
      } else {
        if (s.ci > 0) s.ci--;
        else { s.fi = (s.fi + 1) % FEATURES.length; s.phase = 'type'; setTwCat(FEATURES[s.fi].cat); }
      }
      setTwDisp(full.slice(0, s.ci));
    };
    raf = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(raf);
  }, [inApp]);

  /* ── Timeline IntersectionObserver ── */
  const timelineRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (inApp || !timelineRef.current) return;
    // Small delay to ensure DOM is fully rendered after hydration
    const timer = setTimeout(() => {
      if (!timelineRef.current) return;
      const observer = new IntersectionObserver((entries) => {
        entries.forEach(e => {
          if (e.isIntersecting) e.target.classList.add('visible');
        });
      }, { threshold: 0.05, rootMargin: '0px 0px -40px 0px' });
      const steps = timelineRef.current.querySelectorAll('.timeline-step');
      steps.forEach(s => observer.observe(s));
      return () => observer.disconnect();
    }, 100);
    return () => clearTimeout(timer);
  }, [inApp]);

  /* ── Scroll indicator fade ── */
  useEffect(() => {
    if (inApp) return;
    const handler = () => {
      const el = document.querySelector('.scroll-indicator') as HTMLElement | null;
      if (el) { const p = window.scrollY / window.innerHeight; el.style.opacity = String(1 - Math.min(p * 2, 1)); }
    };
    window.addEventListener('scroll', handler);
    return () => window.removeEventListener('scroll', handler);
  }, [inApp]);

  return (
    <>
      {/* ── LANDING ── */}
      {!inApp && (
        <div style={{ background: 'var(--bg)', minHeight: '100vh', position: 'relative', overflow: 'hidden' }}>
          {/* Constellation canvas background — fixed, full viewport */}
          <Constellation />
          {/* Custom gold dot + ring cursor */}
          <CustomCursor />
          <nav className="land-nav">
            <div className="logo">Stock<span className="logo-gold">Sense</span></div>
            <div className="nav-links">
              <a onClick={() => enter('analysis')}>Analysis</a>
              <a onClick={() => enter('ipo')}>IPO Scorer</a>
              <a onClick={() => enter('geo')}>Geopolitics</a>
              <a onClick={() => enter('paper')}>Paper Trading</a>
            </div>
            <div className="nav-right">
              <button className="btn-ghost-nav" onClick={() => router.push('/login')}>Sign in</button>
              <button className="btn-nav-cta" onClick={() => enter('profile')}><span>Find my stocks →</span></button>
            </div>
          </nav>

          <section className="hero">
            <div className="hero-inner">
              <div className="eyebrow"><div className="eye-dot" />India&apos;s Geopolitical Intelligence Platform</div>
              <div className="headline-block"><span className="hl-main">The Market Moves on</span></div>
              <div className="tagline-line">
                <span className="hl-intelligence">Intelligence</span>
                <span className="sep-comma">,</span>
                <span className="hl-not">not</span>
                <span className="hl-luck">Luck.</span>
              </div>
              <div className="div-rule" />
              <p className="sub">Real fundamentals, live geopolitics, institutional tools —<br />built for Indian retail investors.</p>
              <div className="tw-wrap">
                <div className="tw-category">{twCat}</div>
                <div className="tw-text">{twDisp}<span className="tw-cursor" /></div>
              </div>
              <div className="btns">
                <button className="btn-primary" onClick={() => enter('course')}><span>Start here: learn to invest ↗</span></button>
                <button className="btn-outline" onClick={() => enter('analysis')}><span>Analyse a Stock →</span></button>
              </div>
            </div>
            <div className="scroll-indicator"><div className="scroll-line" /><span>Scroll</span></div>
          </section>

          {/* ── TIMELINE ── */}
          <section className="timeline-section" style={{ position: 'relative', zIndex: 10 }}>
            <div className="timeline-inner" ref={timelineRef}>
              <div className="timeline-line" />
              <div className="timeline-eyebrow">HOW IT WORKS</div>
              <div className="timeline-title">Five steps to investing<br />with intelligence.</div>

              {STEPS.map((s, i) => (
                <div key={s.num} className="timeline-step" style={{ transitionDelay: `${i * 0.12}s` }}>
                  <div className="step-dot">
                    <span className="step-dot-icon">{s.icon}</span>
                    <span className="step-dot-num">{s.num}</span>
                  </div>
                  <div className="step-content">
                    <div className="step-tag">{s.tag}</div>
                    <div className="step-title">{s.title}</div>
                    <div className="step-body">{s.body}</div>
                    {s.features && (
                      <div className="step-features">
                        {s.features.map((f, fi) => (
                          <div key={fi} className="step-feature">
                            <span className="step-feature-dot" />
                            <span>{f}</span>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                </div>
              ))}

              <div className="timeline-cta">
                <button className="btn-primary" onClick={() => enter('course')}><span>Start for free →</span></button>
                <div className="timeline-cta-note">No account needed: nine short lessons, then plan your goals and practise with virtual money.</div>
              </div>
            </div>
          </section>
        </div>
      )}

      {/* ── APP SHELL ── */}
      {inApp && (
        <div className="app-shell" data-shell="classic">
          {navOpen && <div className="sb-backdrop" onClick={() => setNavOpen(false)} />}
          <div className={`sidebar${navOpen ? ' open' : ''}`}>
            <div className="sb-brand">
              <div className="sb-logo">Stock<span>Sense</span></div>
              <div className="sb-tier">India Equities Platform</div>
            </div>
            <div className="sb-nav">
              {navSections.map(({ label, items }) => (
                <div key={label}>
                  <div className="nav-sec">{label}</div>
                  {items.map(item => (
                    <div key={item.id} className={`ni${activePage === item.id ? ' active' : ''}`} onClick={() => navTo(item.id)}>
                      <span className="ni-ic">{item.icon}</span>
                      {item.label}
                      {item.pro && <span className="pro-tag">PRO</span>}
                    </div>
                  ))}
                </div>
              ))}
            </div>
            <SidebarFooter onNav={navTo} />
          </div>

          <div className="main-area">
            <div className="topbar">
              <div className="tb-left">
                <button className="tb-menu" aria-label="Open the menu" aria-expanded={navOpen} onClick={() => setNavOpen(o => !o)}>☰</button>
                <div className="tb-title">{PAGE_TITLES[activePage]}</div>
              </div>
              <CommandBar onPage={p => navTo(p)} onCompany={openCompany} />
              <div className="tb-r">
                <MarketBadge />
                <button className="btn-ghost" style={{ padding: '5px 12px', fontSize: 10 }} onClick={() => setInApp(false)}>← Home</button>
              </div>
            </div>
            <div className="content">
              <DelayedNote />
              {activePage === 'dashboard'  && <DashboardPage onNav={navTo} />}
              {activePage === 'analysis'   && <Suspense fallback={null}><AnalysisPage /></Suspense>}
              {activePage === 'ipo'        && <IPOPage />}
              {activePage === 'screener'   && <ScreenerPage />}
              {activePage === 'geo'        && <GeoPage />}
              {activePage === 'premium'    && <PremiumPage onNav={navTo} />}
              {activePage === 'profile'    && <ProfilePage onNav={navTo} />}
              {activePage === 'goals'      && <GoalsPage onNav={navTo} />}
              {activePage === 'invest'     && <InvestPage onNav={navTo} />}
              {activePage === 'funds'      && <FundsPage />}
              {activePage === 'paper'      && <PaperTradingPage />}
              {activePage === 'rhp'        && <RHPPage />}
              {activePage === 'learn'      && <LearnPage />}
              {activePage === 'course'     && (recall ? <NewLookOnly what="Looking back at lessons you’ve finished" /> : <CoursePage onNav={navTo} />)}
              {activePage === 'checkup'    && <CheckupPage />}
              {activePage === 'changes'    && <NewLookOnly what="What changed for the companies and funds you hold" />}
              {activePage === 'compare'    && <NewLookOnly what="Comparing companies side by side" />}
              {activePage === 'themes'     && <NewLookOnly what="The list of themes, such as defence and water," />}
              {activePage === 'etf'        && <NewLookOnly what="The list of ETFs" />}
              {activePage === 'work'       && <NewLookOnly what="Finding companies by what they do" />}
              {activePage === 'tip'        && <NewLookOnly what="Checking a tip before you act on it" />}
              {activePage === 'crash'      && <NewLookOnly what="Living through a market crash" />}
              {activePage === 'spot'       && <NewLookOnly what="Reading a company before you’re told its name" />}
              {activePage === 'order'      && <NewLookOnly what="Rehearsing your first real order" />}
              {activePage === 'sip'        && <NewLookOnly what="Rehearsing your first SIP" />}
              {activePage === 'sell'       && <NewLookOnly what="Going through a sale before you make it" />}
              {activePage === 'how'        && <NewLookOnly what="The page on how the score, the data and our tests work" />}
              {activePage === 'about'      && <NewLookOnly what="The page about StockSense" />}
            </div>
          </div>
        </div>
      )}
    </>
  );
}