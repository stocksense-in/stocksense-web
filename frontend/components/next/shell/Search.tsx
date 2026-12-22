'use client';
import { useRouter } from 'next/navigation';
import { useEffect, useId, useRef, useState } from 'react';
import type { StockOut } from '@/lib/api';
import { api } from '@/lib/api';
import { matchLessons, matchPages, parseCommand, rankCompanies } from '@/lib/commands';
import { companyHref } from '@/lib/company';
import { caseWords, warns } from '@/lib/insolvency';
import { COURSES, courseOf, lessonQuery, numberOf } from '@/lib/course';
import type { FundSummary } from '@/lib/mf';
import { NAV_BLURBS, pageHref } from '@/lib/nav';
import { IconButton } from '../ui/Button';
import { Dialog } from '../ui/Dialog';
import { Icon } from '../ui/Icon';

interface Hit { id: string; group: string; title: string; sub: string; end?: string; href: string }
interface Found { term: string; stocks: StockOut[]; funds: FundSummary[]; offline: boolean }

const OPEN = 'stocksense:search';
/** Opens the shell’s search from anywhere on a page. */
export const openSearch = () => window.dispatchEvent(new Event(OPEN));

/** Opens search with "/" or Ctrl/Cmd+K from anywhere that isn't a text field. */
export function useSearchShortcut(open: () => void) {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const el = e.target as HTMLElement | null;
      const typing = !!el && (/^(INPUT|TEXTAREA|SELECT)$/.test(el.tagName) || el.isContentEditable);
      if ((e.key === '/' && !typing) || ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k')) { e.preventDefault(); open(); }
    };
    window.addEventListener('keydown', onKey);
    window.addEventListener(OPEN, open);
    return () => { window.removeEventListener('keydown', onKey); window.removeEventListener(OPEN, open); };
  }, [open]);
}

export function SearchDialog({ open, onClose }: { open: boolean; onClose: () => void }) {
  return <Dialog open={open} onClose={onClose} title="Search" kind="search" hideTitle>{<SearchBox onClose={onClose} />}</Dialog>;
}

function SearchBox({ onClose }: { onClose: () => void }) {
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
      const [stocks, funds] = await Promise.all([
        api.search(cmd.term, ctl.signal),
        cmd.term.length >= 3 ? api.mfFunds({ q: cmd.term, limit: 4 }, ctl.signal) : Promise.resolve(null),
      ]);
      if (ctl.signal.aborted) return;
      setFound({ term: cmd.term, stocks: stocks ?? [], funds: funds?.funds ?? [], offline: stocks === null });
      setHi(0);
    }, 150);
    return () => { clearTimeout(t); ctl.abort(); };
  }, [cmd.term]);

  // Results for the previous letters stay up until the new ones arrive.
  const live = cmd.term ? found : null;
  const pages: Hit[] = matchPages(text).slice(0, text.trim() ? 4 : 15).map(p => ({ id: `p-${p.page}`, group: 'Pages', title: p.label, sub: NAV_BLURBS[p.page], href: pageHref(p.page) }));
  const companies: Hit[] = rankCompanies(live?.stocks ?? [], cmd.term).slice(0, 6).flatMap(s => cmd.tabs.map(t => ({
    id: `c-${s.symbol}-${t.tab}`, group: 'Companies', title: s.name ?? s.symbol, sub: [warns(s.insolvency) ? caseWords(s.insolvency)!.tag : null, s.symbol, s.sector_label].filter(Boolean).join(', '), end: t.tab === 'score' ? undefined : t.label, href: companyHref(s.symbol, t.tab),
  })));
  const funds: Hit[] = (live?.funds ?? []).map(f => ({ id: `f-${f.code}`, group: 'Mutual funds', title: f.name, sub: f.category, href: `/funds?code=${f.code}` }));
  const lessons: Hit[] = matchLessons(text, COURSES.flatMap(c => c.lessons)).slice(0, 4).map(l => ({ id: `l-${l.id}`, group: 'Lessons', title: l.title, sub: `${courseOf(l).title}, lesson ${numberOf(l)}, ${l.minutes} min`, href: pageHref('course', lessonQuery(l.id)) }));
  const exactPage = pages.length > 0 && text.trim().length > 1 && matchPages(text)[0].codes.includes(text.trim().toUpperCase());
  const hits = exactPage ? [...pages, ...lessons, ...companies, ...funds] : [...companies, ...funds, ...pages, ...lessons];
  const sel = Math.min(hi, Math.max(0, hits.length - 1));
  const go = (h: Hit | undefined) => { if (h) { onClose(); router.push(h.href); } };
  const waiting = !!cmd.term && found?.term !== cmd.term;

  return (
    <div className="nx-search">
      <div className="nx-search-bar">
        <Icon name="search" />
        <input ref={input} type="search" role="combobox" aria-label="Search companies, funds, pages and lessons" aria-expanded aria-controls={list} aria-autocomplete="list"
          aria-activedescendant={hits[sel] ? `${list}-${sel}` : undefined} placeholder="Company, fund, page or lesson…" autoComplete="off" spellCheck={false} value={text}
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
      <div className="nx-search-hits" role="listbox" id={list} aria-label="Results">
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
