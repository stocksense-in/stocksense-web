'use client';
// The six numbers, asked as questions, each with what is normal in the chosen sector and three real companies
// to try it on. Each also has a page of its own (/learn/pe-ratio: ./learn/MetricView.tsx). The explanations ship with the page (lib/metricContent.ts); every figure comes from the API.
import { usePathname, useSearchParams } from 'next/navigation';
import { useEffect, useRef, useState, useSyncExternalStore } from 'react';
import { metricFromPath } from '@/lib/addresses';
import type { LearnMetrics, SectorOption, StockOut } from '@/lib/api';
import { api } from '@/lib/api';
import { fixedScale, METRIC_CONTENT, METRIC_KEYS, metricFromHash, rangeText } from '@/lib/metricContent';
import { pageHref } from '@/lib/nav';
import { LENDERS } from '@/lib/profileBook';
import type { MetricKey } from '@/lib/types';
import { PageHeader } from '../shell/Shell';
import { Card } from '../ui/Card';
import { Disclosure } from '../ui/Disclosure';
import { Select } from '../ui/Field';
import { Icon } from '../ui/Icon';
import { ErrorState, Skeleton } from '../ui/State';
import { Table } from '../ui/Table';
import { MetricPanel } from './learn/MetricPanel';
import { MetricView, NoSuchMetric } from './learn/MetricView';
import './learn.css';

const ALL = 'general';
const STAGES = ['steady', 'high growth', 'loss-making'];

// The open metric is the address's #part, so a link can open it and a reload keeps it.
const HASH = 'stocksense:hash';
const onHash = (f: () => void) => {
  const names = ['hashchange', 'popstate', HASH];
  names.forEach(n => window.addEventListener(n, f));
  return () => names.forEach(n => window.removeEventListener(n, f));
};
const WIDE = '(min-width: 1024px)';
const onWide = (f: () => void) => {
  const m = window.matchMedia(WIDE);
  m.addEventListener('change', f);
  return () => m.removeEventListener('change', f);
};

export function LearnPage() {
  const k = metricFromPath(usePathname());
  return k ? <MetricView key={k} k={k} /> : k === undefined ? <NoSuchMetric /> : <SixQuestions />;
}

function SixQuestions() {
  const params = useSearchParams();
  const asked = params?.get('sector') || ALL;
  const hash = useSyncExternalStore(onHash, () => window.location.hash, () => '');
  const wide = useSyncExternalStore(onWide, () => window.matchMedia(WIDE).matches, () => false);
  const [sectors, setSectors] = useState<SectorOption[] | null>(null);
  const [guide, setGuide] = useState<{ sector: string; data: LearnMetrics | null } | null>(null);
  const [companies, setCompanies] = useState<{ sector: string; rows: StockOut[] } | null>(null);
  const [picked, setPicked] = useState<string | null>(null);
  const [attempt, setAttempt] = useState(0);
  const [told, setTold] = useState('');
  const changed = useRef(false);

  // An address can name a sector that doesn't exist.
  const sector = sectors && !sectors.some(s => s.code === asked) ? ALL : asked;
  // Wide screens always have one open beside the list; on phones the list comes first.
  const open: MetricKey | null = metricFromHash(hash) ?? (wide ? METRIC_KEYS[0] : null);

  useEffect(() => {
    const ctl = new AbortController();
    api.sectors(ctl.signal).then(s => { if (s && !ctl.signal.aborted) setSectors(s); });
    return () => ctl.abort();
  }, [attempt]);

  useEffect(() => {
    const ctl = new AbortController();
    api.learn(sector, ctl.signal).then(data => {
      if (ctl.signal.aborted) return;
      setGuide({ sector, data });
      if (data && changed.current) setTold(`Ranges for ${sector === ALL ? 'all companies' : data.sector_label}`);
    });
    // A few more than are shown, as not every company reports every figure.
    api.screen({ sector: sector === ALL ? undefined : sector, sort: 'market_cap', page_size: 8 }, ctl.signal)
      .then(r => { if (!ctl.signal.aborted) setCompanies({ sector, rows: r?.results ?? [] }); });
    return () => ctl.abort();
  }, [sector, attempt]);

  // Arriving at /learn#roe goes to that question.
  useEffect(() => {
    const k = metricFromHash(window.location.hash);
    if (!k) return;
    const h = document.getElementById(k);
    h?.querySelector('button')?.focus({ preventScroll: true });
    h?.scrollIntoView({ block: 'start', behavior: 'instant' });
  }, []);

  const goTo = (s: string, metric: MetricKey | null) => {
    window.history.replaceState(null, '', `${pageHref('learn')}${s === ALL ? '' : `?sector=${s}`}${metric ? `#${metric}` : ''}`);
    window.dispatchEvent(new Event(HASH));
  };

  // While another sector loads, the last ranges stay, dimmed, under their own name.
  const failed = guide?.sector === sector && guide.data === null;
  const data = guide?.data ?? null;
  const busy = guide !== null && guide.sector !== sector;
  const loading = guide === null;
  const lender = LENDERS.has(data?.sector ?? sector);
  const label = !data || data.sector === ALL ? '' : `${data.sector_label} `;

  const range = (k: MetricKey) => {
    if (k === 'de' && lender) return 'not compared for lenders';
    const r = data?.metrics.find(m => m.metric === k)?.peers?.typical_range;
    return r ? `most are ${rangeText(r)}` : null;
  };

  return (
    <>
      <PageHeader title="Metrics" sub="Six numbers tell you most of what matters about a company."
        action={
          <div className="lm-sector">
            <Select label="What’s normal in" value={sector} onChange={s => { changed.current = true; setTold(''); goTo(s, metricFromHash(hash)); }}
              hint="None means much alone. Compare a company with others like it."
              options={[{ id: ALL, label: 'All companies' }, ...(sectors ?? (sector === ALL ? [] : [{ code: sector, label: data?.sector_label ?? sector }])).map(s => ({ id: s.code, label: s.label }))]} />
          </div>
        } />
      <p className="nx-sr" role="status">{told}</p>
      {failed ? (
        <Card className="lm-failed">
          <ErrorState title="We couldn’t load today’s ranges." onRetry={() => { setGuide(null); setAttempt(a => a + 1); }}>The explanations are all here.</ErrorState>
        </Card>
      ) : null}

      <Card pad={false} className="lm-metrics" aria-label="Six questions" aria-busy={busy || loading}>
        {METRIC_KEYS.map(k => {
          const c = METRIC_CONTENT[k];
          const on = open === k;
          const r = range(k);
          return (
            <div key={k} className="lm-metric">
              <h2 id={k}>
                <button type="button" aria-expanded={on} aria-controls={`lm-panel-${k}`} onClick={() => goTo(sector, on && !wide ? null : k)}>
                  <span>
                    {c.question}
                    <small data-dim={busy || undefined}>{c.name}{r ? `: ${r}` : null}{loading ? <Skeleton w={96} h={12} /> : null}</small>
                  </span>
                  <Icon name="chevron-down" size={18} />
                </button>
              </h2>
              <div id={`lm-panel-${k}`} className="lm-panel" hidden={!on}>
                {on ? (
                  <MetricPanel k={k} metric={data?.metrics.find(m => m.metric === k) ?? null} label={label} everyone={!data || data.sector === ALL}
                    lender={k === 'de' && lender} loading={loading} busy={busy} note={k === 'pe' ? data?.market_note ?? null : null}
                    companies={companies?.sector === sector ? companies.rows : []} picked={picked} onPick={setPicked} />
                ) : null}
              </div>
            </div>
          );
        })}
      </Card>

      <div className="lm-more">
        {data ? (
          <Disclosure summary="How a company’s stage changes things">
            <dl className="lm-stages">
              {STAGES.filter(s => data.stages[s]).map(s => <div key={s}><dt>{s[0].toUpperCase() + s.slice(1)}</dt><dd>{data.stages[s]}</dd></div>)}
            </dl>
          </Disclosure>
        ) : null}
        <Disclosure summary="How the score is made">
          <p className="nx-prose">
            Each number is scored out of 100, then combined. 70% is how it compares with similar companies today; 30% comes from fixed lines.
            A high score describes healthy figures, not a rising price.
          </p>
          {data ? (
            <>
              <p className="nx-prose lm-why-scale">
                These are the lines{data.sector === ALL ? '' : ' for the sector you picked'}, and the word beside a figure on a company’s page goes by them. For P/E and margin each kind of business has its own, from ten years of its companies’ filings. The rest mean the same everywhere, so half a sector can be weak on one of them when times are hard for it.
              </p>
              <Table caption="Where the words begin, and each number’s share of the score" phone="cards" rows={data.metrics} rowKey={m => m.metric}
                columns={[
                  { key: 'name', label: 'Number', cell: m => <strong>{METRIC_CONTENT[m.metric as MetricKey]?.name ?? m.label}</strong> },
                  { key: 'weight', label: 'Share of score', num: true, cell: m => `${Math.round(m.weight * 100)}%` },
                  { key: 'strong', label: 'Strong', num: true, cell: m => fixedScale(m.healthy_range)?.strong ?? '–' },
                  { key: 'fair', label: 'Fair', num: true, cell: m => fixedScale(m.healthy_range)?.fair ?? '–' },
                  { key: 'weak', label: 'Weak', num: true, cell: m => fixedScale(m.healthy_range)?.weak ?? '–' },
                ]} />
            </>
          ) : null}
        </Disclosure>
      </div>
    </>
  );
}
