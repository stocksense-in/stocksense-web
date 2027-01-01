'use client';
import { useSearchParams } from 'next/navigation';
import { useEffect, useMemo, useState } from 'react';
import { useKept } from '@/components/kept';
import { api } from '@/lib/api';
import { fmtDate } from '@/lib/dates';
import { atRisk, type EtfList as All, farFrom, matching, type Shelf, SHELVES, shelfOf, size, WARN } from '@/lib/etf';
import { etfHref } from '@/lib/links';
import { PageHeader } from '../../shell/Shell';
import { Chip } from '../../ui/Badge';
import { Button, IconButton } from '../../ui/Button';
import { Card, SectionHeader } from '../../ui/Card';
import { Disclosure } from '../../ui/Disclosure';
import { Input, Select } from '../../ui/Field';
import { Link } from '../../ui/Link';
import { EmptyState, ErrorState, SkeletonRows } from '../../ui/State';
import { EtfTable } from './EtfTable';

const STEP = 30;
type Order = 'traded' | 'gap' | 'name';
const ORDERS: { id: Order; label: string }[] = [{ id: 'traded', label: 'Most traded first' }, { id: 'gap', label: 'Furthest from value first' }, { id: 'name', label: 'By name' }];

export function EtfList() {
  const params = useSearchParams();
  const asked = params.get('kind'), kind = SHELVES.find(s => s.id === asked)?.id ?? null, q = (params.get('q') ?? '').slice(0, 60);
  const [data, setData] = useKept<All | null | undefined>('etfs', undefined);
  const [attempt, setAttempt] = useState(0);
  const [draft, setDraft] = useState(q);
  const [order, setOrder] = useKept<Order>('order', 'traded');
  const [most, setMost] = useKept('most', STEP);
  useEffect(() => {
    const ctl = new AbortController();
    api.etfs(ctl.signal).then(r => { if (!ctl.signal.aborted) setData(old => r ?? old ?? null); });
    return () => ctl.abort();
  }, [attempt, setData]);

  const go = (k: Shelf | null, words: string) => {
    const p = new URLSearchParams({ ...(k && { kind: k }), ...(words.trim() && { q: words.trim() }) });
    window.history.replaceState(null, '', etfHref() + (p.size ? `?${p}` : ''));
    setMost(STEP);
  };
  // Another address, such as by the back button, changes the words too.
  const [seen, setSeen] = useState(q);
  if (q !== seen) { setSeen(q); if (draft.trim() !== q) setDraft(q); }

  const rows = useMemo(() => {
    const some = matching(data?.etfs ?? [], q).filter(e => !kind || shelfOf(e) === kind);
    if (order === 'gap') some.sort((a, b) => Math.abs(b.gap?.pct ?? 0) - Math.abs(a.gap?.pct ?? 0));
    if (order === 'name') some.sort((a, b) => a.name.localeCompare(b.name, 'en'));
    return some;
  }, [data, q, kind, order]);
  const far = useMemo(() => farFrom(data?.etfs ?? []), [data]);
  const shelf = SHELVES.find(s => s.id === kind);

  return (
    <>
      <PageHeader title="ETFs" sub="Funds you buy on the exchange like a share, through a demat account. Most copy an index or hold gold. The price you pay can differ from what they hold." />
      <div className="nx-stack ef">
        {far.length ? (
          <Card tone="alert" aria-labelledby="ef-far">
            <h2 id="ef-far" className="ef-h">{far.length === 1 ? 'One ETF trades' : `${far.length} ETFs trade`} far from what {far.length === 1 ? 'it holds' : 'they hold'}</h2>
            <p className="ef-text">Somebody who buys one of these pays well over the worth of its shares, and loses the extra if the gap closes. At the widest gap below, that would be {size(atRisk(Math.max(...far.map(e => e.gap!.pct))))} of what was paid, with no fall in the shares themselves.</p>
            <ul className="ef-far">{far.map(e => <li key={e.symbol}><Link href={etfHref(e.symbol)}>{e.name}</Link><span className="nx-num">{size(e.gap!.pct)} {e.gap!.pct > 0 ? 'above' : 'below'}</span></li>)}</ul>
            <p className="nx-note">A gap of {WARN}% or more, on the newest day with both a price and a value.</p>
          </Card>
        ) : null}

        <Card aria-labelledby="ef-all">
          <SectionHeader id="ef-all" title={shelf ? shelf.label : 'Every ETF on NSE'} sub={shelf ? shelf.note : 'In no order of merit. Choose a kind, or search.'} />
          <div className="ef-tools">
            <Input label="Search ETFs" hideLabel type="search" icon="search" placeholder="Symbol, name or index, such as Niftybees" maxLength={60} value={draft}
              onChange={e => { setDraft(e.target.value); go(kind, e.target.value); }}
              end={draft ? <IconButton icon="close" label="Clear search" onClick={() => { setDraft(''); go(kind, ''); }} /> : undefined} />
            <Select label="Order" value={order} onChange={setOrder} options={ORDERS} />
          </div>
          <div className="ef-chips" role="group" aria-label="Kind">
            <Chip pressed={!kind} onClick={() => go(null, draft)}>All</Chip>
            {SHELVES.map(s => <Chip key={s.id} pressed={kind === s.id} onClick={() => go(kind === s.id ? null : s.id, draft)}>{s.label}</Chip>)}
          </div>
          {data === undefined ? <SkeletonRows rows={8} what="ETFs" />
            : data === null ? <ErrorState title="We couldn’t load the ETFs" onRetry={() => { setData(undefined); setAttempt(a => a + 1); }}>Your saved data is safe. Check your connection and try again.</ErrorState>
            : !data.etfs.length ? <EmptyState icon="funnel" title="No ETFs to show yet">The list is made every evening and isn’t here yet.</EmptyState>
            : !rows.length ? <EmptyState icon="search" title="No ETF matches" actions={<Button size="sm" onClick={() => { setDraft(''); go(null, ''); }}>Show all</Button>}>Try the symbol, or fewer words. We list only ETFs on NSE, and not the funds that hold them.</EmptyState>
            : (
              <>
                <p className="ef-count" role="status">{rows.length === 1 ? '1 ETF' : `${rows.length} ETFs`}. Prices to {fmtDate(data.as_of)}, values to {fmtDate(data.nav_to)}.</p>
                <EtfTable rows={rows.slice(0, most)} caption="ETFs on NSE: price against value, traded value, return and worst fall" />
                {rows.length > most ? <div className="ef-more"><Button onClick={() => setMost(most + STEP)}>Show {Math.min(STEP, rows.length - most)} more</Button></div> : null}
              </>
            )}
        </Card>

        <Card>
          <Disclosure summary="How this works, and what is missing">
            <p>Prices are NSE’s closing prices. Values are the NAVs that AMFI publishes, matched by ISIN. A price and a value are compared only when both are of the same day; until December 2026 we hold one value a week.</p>
            <p>What an ETF follows is read from its name. Returns and falls are of what it holds, adjusted for splits of its units. Payouts aren’t in our data, so an ETF that paid something out did a little better than shown.</p>
            <p>We don’t have what each ETF costs a year (the expense ratio). The fund house gives it on its website.</p>
            {data?.closed.length ? <p>Gone in the last three years: {data.closed.map(c => `${c.name ?? c.symbol} (${c.symbol}), last traded ${fmtDate(c.last_day)}`).join('; ')}. An ETF that closes pays out the value of its units.</p> : null}
          </Disclosure>
        </Card>
      </div>
    </>
  );
}
