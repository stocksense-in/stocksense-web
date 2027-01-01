'use client';
import { useRouter } from 'next/navigation';
import { useEffect, useId, useRef, useState } from 'react';
import type { StockOut } from '@/lib/api';
import { api } from '@/lib/api';
import { matchLessons, matchMetrics, matchPages, parseCommand, rankCompanies } from '@/lib/commands';
import { companyHref } from '@/lib/company';
import { type Etf, followed } from '@/lib/etf';
import { watchWords } from '@/lib/extraWatch';
import { caseWords, warns } from '@/lib/insolvency';
import { fundHref, lessonHref, metricHref } from '@/lib/addresses';
import { OUTLINES } from '@/lib/courseOutline';
import { METRIC_CONTENT } from '@/lib/metricContent';
import { etfHref } from '@/lib/links';
import type { FundSummary } from '@/lib/mf';
import { NAV_BLURBS, pageHref } from '@/lib/nav';
import { wasText } from '@/lib/oldSymbol';
import { useLate } from '@/lib/pricesAsOfStore';
import { askFor } from '@/lib/workStore';
import { IconButton } from '../ui/Button';
import { Icon } from '../ui/Icon';

interface Hit { id: string; group: string; title: string; sub: string; end?: string; href: string; /** Done on the way there. */ first?: () => void }
interface Found { term: string; stocks: StockOut[]; funds: FundSummary[]; etfs: Etf[]; offline: boolean }

/** Every lesson, and where it is. */
const LESSONS = OUTLINES.flatMap(c => c.lessons.map((l, i) => ({ ...l, at: `${c.title}, lesson ${i + 1}` })));

/** What is inside the search dialog. Search.tsx loads it once the page has settled. */
export function SearchBox({ onClose }: { onClose: () => void }) {
  const router = useRouter();
  const list = useId();
  const input = useRef<HTMLInputElement>(null);
  const [text, setText] = useState('');
  const [found, setFound] = useState<Found | null>(null);
  const [hi, setHi] = useState(0);
  const cmd = parseCommand(text);

  useEffect(() => { input.current?.focus(); }, []);

  useEffect(() => {
    if (!cmd.term) return;
    const ctl = new AbortController();
    const t = setTimeout(async () => {
      const [stocks, funds, etfs] = await Promise.all([
        api.search(cmd.term, ctl.signal),
        cmd.term.length >= 3 ? api.mfFunds({ q: cmd.term, limit: 4 }, ctl.signal) : Promise.resolve(null),
        cmd.term.length >= 3 ? api.etfSearch(cmd.term, 4, ctl.signal) : Promise.resolve(null),
      ]);
      if (ctl.signal.aborted) return;
      setFound({ term: cmd.term, stocks: stocks ?? [], funds: funds?.funds ?? [], etfs: etfs?.etfs ?? [], offline: stocks === null });
      setHi(0);
    }, 150);
    return () => { clearTimeout(t); ctl.abort(); };
  }, [cmd.term]);

  // Results for the previous letters stay up until the new ones arrive.
  const waiting = !!cmd.term && found?.term !== cmd.term;
  const live = cmd.term ? found : null, late = useLate();
  const pages: Hit[] = matchPages(text).slice(0, text.trim() ? 4 : 15).map(p => ({ id: `p-${p.page}`, group: 'Pages', title: p.label, sub: late ? NAV_BLURBS[p.page].replace('The market today', 'The market') : NAV_BLURBS[p.page], href: pageHref(p.page) }));
  const companies: Hit[] = rankCompanies(live?.stocks ?? [], cmd.term).slice(0, 6).flatMap(s => cmd.tabs.map(t => ({
    id: `c-${s.symbol}-${t.tab}`, group: 'Companies', title: s.name ?? s.symbol, sub: [warns(s.insolvency) ? caseWords(s.insolvency)!.tag : watchWords(s.watch)?.tag, s.symbol, wasText(s.was), s.sector_label].filter(Boolean).join(', '), end: t.tab === 'score' ? undefined : t.label, href: companyHref(s.symbol, t.tab),
  })));
  const funds: Hit[] = (live?.funds ?? []).map(f => ({ id: `f-${f.code}`, group: 'Mutual funds', title: f.name, sub: f.category, href: fundHref(f) }));
  const etfs: Hit[] = (live?.etfs ?? []).map(e => ({ id: `e-${e.symbol}`, group: 'ETFs', title: e.name, sub: [e.symbol, e.follows && `follows ${followed(e)}`].filter(Boolean).join(', '), href: etfHref(e.symbol) }));
  // "niftybees" is the ETF and nothing else; "nifty 50" may be any of them.
  const named = etfs.length > 0 && live!.etfs[0].symbol.toLowerCase() === cmd.term.toLowerCase().replace(/[^a-z0-9]/g, '');
  const lessons: Hit[] = matchLessons(text, LESSONS).slice(0, 4).map(l => ({ id: `l-${l.id}`, group: 'Lessons', title: l.title, sub: `${l.at}, ${l.minutes} min`, href: lessonHref(l.id) }));
  const metrics: Hit[] = matchMetrics(text).slice(0, 4).map(k => ({ id: `m-${k}`, group: 'Metrics', title: METRIC_CONTENT[k].name, sub: METRIC_CONTENT[k].meaning, href: metricHref(k) }));
  const exactPage = pages.length > 0 && text.trim().length > 1 && matchPages(text)[0].codes.includes(text.trim().toUpperCase());
  // Waits for the companies, so that Enter on a name typed fast doesn't land here. The words go along in memory, not in the address.
  const work: Hit[] = cmd.term.length > 1 && !waiting ? [{ id: 'work', group: 'By what they do', title: `Companies that make or do “${text.trim()}”`, sub: 'Searches their own filings', href: pageHref('work'), first: () => askFor(text) }] : [];
  const hits = exactPage ? [...pages, ...metrics, ...lessons, ...companies, ...work, ...funds, ...etfs] : [...(named ? etfs : []), ...companies, ...work, ...funds, ...(named ? [] : etfs), ...metrics, ...pages, ...lessons];
  const sel = Math.min(hi, Math.max(0, hits.length - 1));
  const go = (h: Hit | undefined) => { if (h) { onClose(); h.first?.(); router.push(h.href); } };

  return (
    <div className="nx-search">
      <div className="nx-search-bar">
        <Icon name="search" />
        <input ref={input} type="search" role="combobox" aria-label="Search companies, funds, ETFs, pages and lessons" aria-expanded aria-controls={list} aria-autocomplete="list"
          aria-activedescendant={hits[sel] ? `${list}-${sel}` : undefined} placeholder="Company, fund, ETF or “pumps”…" autoComplete="off" spellCheck={false} value={text}
          onChange={e => { setText(e.target.value); setHi(0); }}
          onKeyDown={e => {
            const step = { ArrowDown: 1, ArrowUp: -1 }[e.key];
            if (step && hits.length) {
              e.preventDefault();
              const n = (sel + step + hits.length) % hits.length;
              setHi(n);
              document.getElementById(`${list}-${n}`)?.scrollIntoView({ block: 'nearest' });
            } else if (e.key === 'Enter') { e.preventDefault(); go(hits[sel]); } else if (e.key === 'Escape') { e.preventDefault(); onClose(); }
          }} />
        <IconButton icon="close" label="Close search" onClick={onClose} />
      </div>
      <div className="nx-search-hits" role="listbox" id={list} tabIndex={-1} aria-label="Results">
        {hits.map((h, i) => (
          <div key={h.id} role="presentation">
            {h.group !== hits[i - 1]?.group ? <div className="nx-search-group" role="presentation">{h.group}</div> : null}
            <div id={`${list}-${i}`} role="option" aria-selected={i === sel} className="nx-search-hit" onPointerMove={() => setHi(i)} onClick={() => go(h)}>
              <span style={{ minWidth: 0 }}><span className="nx-clip">{h.title}</span><small className="nx-clip">{h.sub}</small></span>
              {h.end ? <span className="nx-badge">{h.end}</span> : null}
            </div>
          </div>
        ))}
      </div>
      <div className="nx-search-foot" role="status">
        {waiting && !hits.length ? 'Searching…'
          : live?.offline ? 'Company search isn’t answering right now. Pages still work.'
          : !hits.length ? <>Nothing matches “{text.trim()}”. Try the company’s full name or its NSE symbol.</>
          : <span className="nx-search-keys">Shortcuts: INFY FA opens its financials, INFY HDS its holders, INFY N its news.</span>}
      </div>
    </div>
  );
}
