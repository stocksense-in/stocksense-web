'use client';
// Mutual funds, in three steps: what the money is for, the funds of one kind, one fund. The address holds
// the view (openView in lib/mf.ts), so links, back and forward work, and links to the classic page still open.
import { Link } from '../ui/Link';
import { usePathname, useRouter } from 'next/navigation';
import { Suspense, useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { useKept, useKeptRef } from '@/components/kept';
import { fundFromPath, fundHref, fundsAddress } from '@/lib/addresses';
import { api } from '@/lib/api';
import {
  categoryNote, EMPTY_VIEW, fmtDate, type FundCategories, type FundDetail, type FundList as Funds, type FundSummary, isList, kindOf, listQuery, MAX_Q, MAX_SIDES,
  openQuery, openView, type OpenView,
} from '@/lib/mf';
import { useKnown } from '../known';
import { FirstVisit, useQuery } from '../Opening';
import { PageHeader } from '../shell/Shell';
import { Button, ButtonLink, IconButton } from '../ui/Button';
import { Card } from '../ui/Card';
import { Input } from '../ui/Field';
import { Icon } from '../ui/Icon';
import { EmptyState, ErrorState, Loading, Skeleton, SkeletonRows } from '../ui/State';
import { toast } from '../ui/Toast';
import { laterPanel } from '../ui/later';
import { FundList } from './funds/FundList';
import { FundView } from './funds/FundView';
import { KIND_NAMES, type Loaded, useSlow } from './funds/shared';
import type { Got } from './funds/Sides';
import { KindView, Start } from './funds/Start';
import './funds.css';

const Sides = laterPanel('the funds', () => import('./funds/Sides').then(m => m.Sides));

const norm = (s: string) => s.trim().replace(/\s+/g, ' ').slice(0, MAX_Q);
const at = (v: OpenView) => fundsAddress(openQuery(v));

function share(title: string, url = window.location.href) {
  if (navigator.share && matchMedia('(pointer: coarse)').matches) navigator.share({ title, url }).catch(() => {});
  else navigator.clipboard?.writeText(url).then(() => toast('Link copied'), () => toast('Copy the address bar to share this page'));
}

/** A fund by code. The API says "not found" and "not working" the same way, so search for the code to tell: an answer the
 *  browser kept from earlier, such as the list of kinds, would hide that the API is down. */
async function loadFund(code: number, signal: AbortSignal): Promise<FundDetail | 'unknown' | null> {
  const f = await api.mfFund(code, signal);
  if (f || signal.aborted) return f;
  return (await api.mfFunds({ q: String(code), limit: 1 }, signal)) ? 'unknown' : null;
}

/** A fund has an address of its own. The list it was opened from stays in the query, for the way back. */
export function FundsPage() {
  const code = fundFromPath(usePathname());
  const known = useKnown();
  if (!code) return <FirstVisit meanwhile={<><PageHeader title="Funds" /><Card><SkeletonRows rows={5} what="the funds" /></Card></>}><Funds /></FirstVisit>;
  const opening = <><Back href="/funds" label="Funds" /><PageHeader title={<span className="fp-title">{known?.name ?? <Skeleton w={280} h={30} />}</span>} sub={known?.sub} /><FundSkeleton /></>;
  return <Suspense fallback={opening}><Funds code={code} /></Suspense>;
}

function Funds({ code }: { code?: number }) {
  const router = useRouter();
  const params = useQuery();
  const view: OpenView = { ...openView(params), code };
  const server = useKnown();
  const key = openQuery(view);

  const [attempt, setAttempt] = useState(0);
  const retry = () => setAttempt(a => a + 1);

  const [cats, setCats] = useKept<Loaded<FundCategories>>('cats', undefined);
  const kinds = !view.code && !view.compare; // one fund, or a few side by side, say nothing about the kinds
  useEffect(() => {
    if (!kinds) return;
    const ctl = new AbortController();
    api.mfCategories(ctl.signal).then(c => { if (!ctl.signal.aborted) setCats(old => c ?? old ?? null); });
    return () => ctl.abort();
  }, [kinds, attempt, setCats]);

  const lkey = isList(view) ? JSON.stringify({ ...listQuery(view), tracks: view.tracks }) : '';
  const [result, setResult] = useKept<{ key: string; data: Funds | null } | null>('list', null);
  useEffect(() => {
    if (!lkey) return;
    const ctl = new AbortController();
    api.mfFunds(JSON.parse(lkey), ctl.signal).then(data => { if (!ctl.signal.aborted) setResult({ key: lkey, data }); });
    return () => ctl.abort();
  }, [lkey, attempt, setResult]);
  const listing = !!lkey && result?.key !== lkey;
  // Old rows stay, dimmed, while the same list is sorted or paged.
  const rows = result && (!listing || (result.data && sameList(result.key, lkey))) ? result.data : undefined;

  // The open fund, or the one pinned on top of the list it is compared in. Kept, so going back finds the pinned one in place.
  const wanted = view.code ?? view.with;
  const wants = (view.compare ?? (wanted ? [wanted] : [])).join(',');
  const [loaded, setLoaded] = useKept<Record<number, Exclude<Got, undefined>>>('funds', {});
  useEffect(() => {
    if (!wants) return;
    const ctl = new AbortController();
    for (const code of wants.split(',').map(Number)) loadFund(code, ctl.signal).then(data => { if (!ctl.signal.aborted) setLoaded(all => ({ ...all, [code]: data })); });
    return () => ctl.abort();
  }, [wants, attempt, setLoaded]);
  const got = wanted ? loaded[wanted] : undefined;
  const fund = got && got !== 'unknown' ? got : null;

  const go = useCallback((v: OpenView, how: 'push' | 'replace') => router[how](at(v), { scroll: false }), [router]);

  // Search as you type, after a short pause. A link, or back and forward, changes the words too.
  const [draft, setDraft] = useState(view.q);
  const [seenQ, setSeenQ] = useState(view.q);
  if (view.q !== seenQ) {
    setSeenQ(view.q);
    if (norm(draft) !== view.q) setDraft(view.q);
  }
  const search = useCallback((words: string) => {
    const v = openView(key), q = norm(words);
    if (q === v.q) return;
    // A search looks through every fund, not only the kind on screen; clearing it goes back to the start.
    go(q ? { ...EMPTY_VIEW, q, sort: v.q ? v.sort : EMPTY_VIEW.sort } : EMPTY_VIEW, v.q && q ? 'replace' : 'push');
  }, [go, key]);
  useEffect(() => {
    if (norm(draft) === openView(key).q) return;
    const t = setTimeout(() => search(draft), 350);
    return () => clearTimeout(t);
  }, [draft, key, search]);

  // Opening a fund starts at its top; going back returns to the row it was opened from.
  const leftRef = useKeptRef<{ key: string; y: number; code?: number } | null>('left', null);
  const countRef = useRef<HTMLParagraphElement>(null);
  const shownRef = useKeptRef('shown', view.code);
  useLayoutEffect(() => {
    if (shownRef.current === view.code) return;
    const from = shownRef.current;
    shownRef.current = view.code;
    if (view.code) {
      window.scrollTo(0, 0);
      document.getElementById('content')?.focus({ preventScroll: true });
    } else if (leftRef.current?.key === lkey) {
      window.scrollTo(0, leftRef.current.y);
      const links = [...document.querySelectorAll<HTMLElement>(`a[data-code="${from}"]`)];
      links.find(a => a.offsetParent)?.focus({ preventScroll: true });
    } else window.scrollTo(0, 0);
  }, [view.code, lkey, leftRef, shownRef]);
  const listed = useRef(lkey);
  useEffect(() => {
    if (listed.current === lkey) return;
    const before = listed.current ? JSON.parse(listed.current) : null, now = lkey ? JSON.parse(lkey) : null;
    listed.current = lkey;
    // Sorting or paging the same list: say the new count, and start from its top.
    if (before && now && before.category === now.category && before.q === now.q && before.tracks === now.tracks) countRef.current?.focus();
  }, [lkey]);

  // Funds ticked in the lists, to see side by side. Kept while moving between lists; the pinned one is ticked already.
  const [ticked, setTicked] = useKept<number[]>('ticked', []);
  const chosen = view.with && !ticked.includes(view.with) ? [view.with, ...ticked].slice(0, MAX_SIDES) : ticked;
  const choose = (f: FundSummary) => setTicked(chosen.includes(f.code) ? chosen.filter(c => c !== f.code) : [...chosen, f.code]);

  if (view.compare) {
    return (
      <>
        <Back href={at(EMPTY_VIEW)} label="Funds" />
        <PageHeader title="Funds side by side" sub="Two or three funds over the same dates: what each did, how far each fell, and whether they moved together."
          action={view.compare.length > 1 ? <IconButton icon="share" label="Share this comparison" onClick={() => share('Funds side by side')} /> : undefined} />
        <Sides codes={view.compare} got={loaded} retry={() => { setLoaded({}); retry(); }} go={codes => { setTicked(codes); go({ ...EMPTY_VIEW, compare: codes }, 'push'); }} />
      </>
    );
  }

  // ── one fund ──
  const known: FundSummary | undefined = fund ?? result?.data?.funds.find(f => f.code === view.code);
  if (view.code) {
    const back: OpenView = isList(view) ? { ...view, code: undefined } : known ? openView(new URLSearchParams({ category: known.category, ...(known.tracks && { tracks: known.tracks }) })) : EMPTY_VIEW;
    const compare = known ? { ...openView(new URLSearchParams({ category: known.category, ...(known.tracks && { tracks: known.tracks }) })), with: known.code } : EMPTY_VIEW;
    return (
      <>
        <Back href={at(back)} label={back.q ? `Search for “${back.q}”` : back.category ? listTitle(back) : back.all ? 'Every fund' : 'Funds'} />
        {got === 'unknown' ? (
          <>
            <PageHeader title="Fund not found" />
            <Card><EmptyState h="h2" icon="search" title="We don’t have that fund" actions={<Button size="sm" onClick={() => go(EMPTY_VIEW, 'push')}>Search funds</Button>}>It may be a regular plan or closed. We list direct plans that are still open.</EmptyState></Card>
          </>
        ) : (
          <>
            <PageHeader title={<span className="fp-title">{known?.name ?? server?.name ?? (got === null ? 'Fund' : <Skeleton w={280} h={30} />)}</span>}
              sub={known ? `${known.category}, direct plan, growth option` : server?.sub}
              action={known ? <IconButton icon="share" label="Share this fund" onClick={() => share(known.name, window.location.origin + fundHref(known))} /> : undefined} />
            {fund ? <FundView key={fund.code} fund={fund} compareHref={at(compare)} />
              : got === null ? <Card><ErrorState title="We couldn’t load this fund" onRetry={() => { setLoaded({}); retry(); }}>Your saved data is safe. Check your connection and try again.</ErrorState></Card>
              : <FundSkeleton />}
          </>
        )}
      </>
    );
  }

  // ── a list, a kind, or the start ──
  const list = isList(view);
  const category = cats?.categories.find(c => c.category === view.category);
  const title = view.q ? `Funds matching “${view.q}”` : view.category ? listTitle(view) : view.all ? 'Every fund' : view.kind ? KIND_NAMES[view.kind].title : 'Funds';
  const sub = view.q ? undefined
    : view.tracks ? (view.tracks === 'Gold' || view.tracks === 'Silver' ? `They all follow the price of ${view.tracks.toLowerCase()}, so they differ mainly in cost.` : `They all copy the ${view.tracks}, so they differ mainly in cost.`)
    : view.category ? categoryNote(view.category) ?? undefined
    : view.all ? 'Funds of different kinds don’t compare fairly. Choose a kind to compare like with like.'
    : view.kind ? undefined
    : `Direct plans that are still open.${cats?.as_of ? ` Figures to ${fmtDate(cats.as_of)}.` : cats === undefined ? ' Getting the latest day…' : ''}`;
  const up: OpenView | null = view.category && category ? { ...EMPTY_VIEW, kind: kindOf(category) } : list || view.kind ? EMPTY_VIEW : null;
  return (
    <>
      {up ? <Back href={at(up)} label={up.kind ? KIND_NAMES[up.kind].title : 'Funds'} /> : null}
      <PageHeader title={title} sub={sub} action={list ? <IconButton icon="share" label="Share this list" onClick={() => share(title)} /> : undefined} />
      <div className="nx-stack fp">
        <div className="fp-search">
          <Input label="Search a fund or company" hideLabel type="search" icon="search" placeholder="Fund, company or ISIN" maxLength={MAX_Q} value={draft}
            onChange={e => setDraft(e.target.value)} onKeyDown={e => { if (e.key === 'Enter') search(draft); }}
            end={draft ? <IconButton icon="close" label="Clear search" onClick={() => { setDraft(''); search(''); }} /> : undefined} />
        </div>
        {list ? (
          <FundList view={view} result={rows} loading={listing} cats={cats}
            pinned={view.with ? fund : null} countRef={countRef} go={go} retry={() => { setResult(null); retry(); }} clear={() => { setDraft(''); go(EMPTY_VIEW, 'push'); }}
            chosen={chosen} onChoose={choose}
            onOpen={() => { leftRef.current = { key: lkey, y: window.scrollY }; }} />
        ) : view.kind ? <KindView kind={view.kind} cats={cats} retry={() => { setCats(undefined); retry(); }} />
          : <Start cats={cats} retry={() => { setCats(undefined); retry(); }} />}
        {list && ticked.length ? (
          <div className="fp-tray" role="region" aria-label="Funds to compare">
            <p role="status">{chosen.length === 1 ? '1 fund chosen. Add one or two more.' : `${chosen.length} funds chosen`}</p>
            <Button size="sm" variant="quiet" onClick={() => setTicked([])}>Clear</Button>
            {chosen.length > 1 ? <ButtonLink size="sm" variant="primary" href={at({ ...EMPTY_VIEW, compare: chosen })}>Side by side</ButtonLink> : null}
          </div>
        ) : null}
      </div>
    </>
  );
}

const listTitle = (v: OpenView) => (v.tracks === 'Gold' || v.tracks === 'Silver' ? `${v.tracks} funds` : v.tracks ? `${v.tracks} index funds` : v.category);

/** Two list requests for the same kind of fund, or both for a search: only the order, page or words differ. */
function sameList(a: string, b: string): boolean {
  if (!a || !b) return false;
  const [x, y] = [JSON.parse(a), JSON.parse(b)];
  return x.category === y.category && x.tracks === y.tracks && (!x.q === !y.q);
}

function Back({ href, label }: { href: string; label: string }) {
  return <nav aria-label="Back" className="fp-back"><Link href={href} scroll={false}><Icon name="chevron-right" size={16} />{label}</Link></nav>;
}

function FundSkeleton() {
  const slow = useSlow(true);
  return (
    <div className="nx-room"><Loading what="the fund">
      <Skeleton w="60%" h={22} />
      <div className="fd-grid">
        <Card className="fd-chart"><Skeleton w={160} h={34} /><div className="fd-gap"><Skeleton h={300} /></div></Card>
        <Card className="fd-measures">{[0, 1, 2, 3].map(i => <div key={i} className="fd-measure"><Skeleton w="50%" h={14} /><div className="fd-gap"><Skeleton w="40%" h={26} /></div><div className="fd-gap"><Skeleton h={30} /></div></div>)}</Card>
        <div className="fd-side"><Card><Skeleton w="60%" h={20} /><div className="fd-gap"><Skeleton h={120} /></div></Card></div>
      </div>
      {slow ? <p className="nx-note">Still loading…</p> : null}
    </Loading></div>
  );
}
