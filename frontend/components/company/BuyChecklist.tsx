'use client';
// "Before you buy": what a beginner should check before putting money into a share, answered with
// this company's own numbers (rules in lib/checklist.ts), then how much their saved profile would
// put into one stock and a link to practise it in Paper Trading. Describes; never recommends.
import Link from 'next/link';
import type { CompanyEvents, Financials, Holders, ScoreDetail, StockOut } from '@/lib/api';
import { fmtRupees } from '@/lib/api';
import { checklist, practiceHref, sharesFor, tally, type Check, type Status } from '@/lib/checklist';
import { LENDERS, RULES, sizing } from '@/lib/profile';
import { useProfile } from '@/lib/profileStore';

const BADGE: Record<Status, { label: string; cls: string }> = {
  pass: { label: 'Pass', cls: 'pill pill-g' },
  watch: { label: 'Watch', cls: 'pill pill-gold' },
  fail: { label: 'Fail', cls: 'pill pill-r' },
  na: { label: 'N/A', cls: 'pill' },
};
const PAPER_CASH = 100_000; // what a Paper Trading portfolio starts with
const mono = { fontFamily: 'var(--f-mono)' } as const;

interface Props {
  stock: StockOut;
  score: ScoreDetail;
  fin: Financials | null;
  holders: Holders | null;
  events: CompanyEvents | null;
  /** Which of financials / holders / events this company has but that haven't arrived yet. */
  waiting: { financials: boolean; holders: boolean; events: boolean };
}

const WAITS_ON: Partial<Record<Check['id'], keyof Props['waiting']>> = { profit: 'financials', promoters: 'holders', filings: 'events' };

function Row({ c, loading }: { c: Check; loading: boolean }) {
  const b = BADGE[c.status];
  return (
    <div style={{ display: 'flex', gap: 14, alignItems: 'flex-start', padding: '12px 0', borderBottom: '1px solid rgba(201,168,76,0.06)' }}>
      <span className={loading ? 'pill' : b.cls} style={{ minWidth: 48, justifyContent: 'center', marginTop: 1, color: loading || c.status === 'na' ? 'var(--cream-mute)' : undefined, border: loading || c.status === 'na' ? '1px solid var(--border)' : undefined }}>
        {loading ? '…' : b.label}
      </span>
      <div style={{ minWidth: 0 }}>
        <div style={{ fontSize: 12, fontWeight: 600, color: 'var(--cream)', marginBottom: 3 }}>{c.question}</div>
        {loading
          ? <p className="mc-plain" style={{ color: 'var(--cream-mute)' }}>Loading…</p>
          : <>
              <p className="mc-plain">{c.reason}</p>
              {c.figure !== '—' && <div style={{ fontSize: 10, color: 'var(--cream-mute)', marginTop: 4, ...mono }}>{c.figure}</div>}
            </>}
      </div>
    </div>
  );
}

export function BuyChecklist({ stock, score, fin, holders, events, waiting }: Props) {
  const { profile } = useProfile();
  const checks = checklist({ stock, score, fin, holders, events, lender: !!stock.sector && LENDERS.has(stock.sector) });
  const isLoading = (c: Check) => { const k = WAITS_ON[c.id]; return !!k && waiting[k]; };
  const t = tally(checks.filter(c => !isLoading(c)));
  const name = stock.name ?? stock.symbol;
  const price = stock.price;
  const size = profile ? sizing(profile) : null;
  const shares = size ? sharesFor(size.perStock, price) : 0;
  const cost = price ? shares * price : 0;

  return (
    <div className="g2" style={{ alignItems: 'start' }}>
      <div className="card">
        <div className="ct">Before you buy</div>
        <p className="mc-plain" style={{ marginBottom: 6 }}>
          Seven questions worth answering before putting money into any share, answered with {name}&apos;s own numbers.
          They describe the company; whether it suits you is your call.
        </p>
        <div style={{ display: 'flex', gap: 14, flexWrap: 'wrap', fontSize: 10, ...mono, marginBottom: 4 }}>
          <span style={{ color: 'var(--green)' }}>{t.pass} pass</span>
          <span style={{ color: 'var(--gold)' }}>{t.watch} to watch</span>
          <span style={{ color: 'var(--red)' }}>{t.fail} fail</span>
          {t.na > 0 && <span style={{ color: 'var(--cream-mute)' }}>{t.na} not applicable</span>}
        </div>
        {checks.map(c => <Row key={c.id} c={c} loading={isLoading(c)} />)}
      </div>

      <div className="card card-gold">
        <div className="ct" style={{ color: 'var(--gold)' }}>How much, if you buy</div>
        {size && profile ? (
          <>
            <p className="mc-plain">
              Your profile ({RULES[profile.risk].label.toLowerCase()}, {fmtRupees(profile.capital, 0)}) spreads money over {size.holdings} stock{size.holdings === 1 ? '' : 's'},
              so no single one can hurt much: about <strong style={{ color: 'var(--cream)', ...mono }}>{fmtRupees(size.perStock, 0)}</strong> each.
            </p>
            {price == null ? (
              <p className="mc-plain" style={{ marginTop: 8 }}>There&apos;s no current price for {stock.symbol}, so the share count can&apos;t be worked out.</p>
            ) : shares > 0 ? (
              <div className="stat-r" style={{ marginTop: 10 }}>
                <span className="sl">At {fmtRupees(price)} a share</span>
                <span className="sv" style={{ ...mono, color: 'var(--cream)' }}>{shares} share{shares === 1 ? '' : 's'} · {fmtRupees(cost, 0)}</span>
              </div>
            ) : (
              <p className="mc-plain" style={{ marginTop: 8 }}>
                One share costs {fmtRupees(price)}, more than the {fmtRupees(size.perStock, 0)} your profile puts into one stock: even a single share would be a bigger bet than planned.
              </p>
            )}
            {cost > PAPER_CASH && (
              <p className="mc-plain" style={{ marginTop: 8, color: 'var(--cream-mute)' }}>
                Paper Trading starts with {fmtRupees(PAPER_CASH, 0)}, so practise with fewer shares.
              </p>
            )}
          </>
        ) : (
          <p className="mc-plain">
            How much of your money should go into one share depends on how much you have and how much risk you can take.{' '}
            <Link href="/profile" style={{ color: 'var(--gold)' }}>Save an investment profile</Link> and this shows the amount and the number of shares.
          </p>
        )}
        <div style={{ marginTop: 14 }}>
          <Link href={practiceHref(stock.symbol, shares > 0 ? shares : null)} className="btn-gold-main" style={{ display: 'inline-block', textDecoration: 'none' }}>
            <span>Practise this in Paper Trading ↗</span>
          </Link>
          <p className="mc-plain" style={{ marginTop: 8, fontSize: 10, color: 'var(--cream-mute)' }}>
            Virtual money at real prices, with real charges. Educational only, not investment advice.
          </p>
        </div>
      </div>
    </div>
  );
}
