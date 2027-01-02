'use client';
import { useEffect, useId, useState } from 'react';
import { api, type Financials, type History, type StockDetail } from '@/lib/api';
import { fundHref, lessonHref } from '@/lib/addresses';
import { companyHref } from '@/lib/company';
import { fmtDate } from '@/lib/dates';
import { caseWords } from '@/lib/insolvency';
import { watchWords } from '@/lib/extraWatch';
import type { FundDetail } from '@/lib/mf';
import { readNote } from '@/lib/notes';
import { companyFacts, fundMoves, fundMovesText, lastDay, lookFor, moneyDays, moveSince, movesText, openDays, SECTOR_INDEX, WHYS, type Fact, type Why } from '@/lib/sell';
import { dayInIndia } from '@/lib/tax';
import { tipHref } from '@/lib/tipStart';
import { Disclosure } from '../../ui/Disclosure';
import { Input, RupeeInput } from '../../ui/Field';
import { Link } from '../../ui/Link';
import { ErrorState, Loading, Skeleton } from '../../ui/State';
import { Mark, NoteReview } from '../notes/Notes';
import { useReadings } from '../notes/useReadings';
import { Choice } from '../plan/basics';
import { Step, useShut } from '../sip/parts';
import { EtfFacts } from './EtfFacts';
import { abroad, useHolding, type SellStep } from './parts';

/** The reasons about the company itself: for these, its facts are in the open. */
const ABOUT_IT: Why[] = ['gone', 'fell', 'rose', 'said'];

export function WhyStep({ s, set, onNext, onBack }: SellStep) {
  const id = useId(), why = s.why, look = why ? lookFor(why, s.what.kind) : null;
  const facts = s.what.kind === 'etf' && s.what.symbol ? <EtfFacts s={s} from={since(s, dayInIndia(new Date()))} /> : s.what.symbol ? <Company s={s} /> : s.what.code ? <Fund s={s} /> : null;
  return (
    <Step title={`Why are you selling ${s.what.name}?`} sub="Each answer shows what to look at. None of them is wrong." missing={why ? null : 'Choose the one that is closest.'} next="Next: how much" onNext={onNext} onBack={onBack}>
      <div>
        <h3 id={id} className="nx-sr">Why you’re selling</h3>
        <Choice labelledBy={id} value={why ?? undefined} onChange={w => set({ why: w })} options={WHYS.map(w => ({ id: w.id, label: <span className="fo-option"><b>{w.label}</b><small>{w.about}</small></span> }))} />
      </div>
      {/* Only that it is there: the arrow keys pass over several answers, and each has a page of words. */}
      <p role="status" className="nx-sr">{look ? `Below: ${look.title}` : ''}</p>
      {why && look ? (
        <section className="fs-follows">
          <h3>{look.title}</h3>
          {look.lines.map(x => <p key={x}>{x}</p>)}
          {why === 'need' ? <NeedBy s={s} set={set} /> : null}
          {why === 'said' ? <p><Link className="nx-text-link" href={tipHref(s.what.symbol)}>Check what they said</Link>, one claim at a time.</p>
            : why === 'big' ? <p><Link className="nx-text-link" href={lessonHref('sizing')}>How much to put in one stock</Link>, a 4-minute lesson.</p>
            : why === 'fell' || why === 'rose' || why === 'gone' ? <p><Link className="nx-text-link" href={lessonHref('selling')}>When to sell, and when not to</Link>, a 5-minute lesson.</p> : null}
        </section>
      ) : null}
      {why && facts ? (ABOUT_IT.includes(why) ? facts : <Disclosure summary={s.what.kind === 'stock' ? 'How the company is doing' : s.what.kind === 'etf' ? 'How the ETF has done' : 'How the fund has done'}>{facts}</Disclosure>)
        : why && ABOUT_IT.includes(why) ? <p className="nx-note">You typed this one in yourself, so we have no figures for it. Look at its latest results and filings before you decide.</p> : null}
    </Step>
  );
}

function NeedBy({ s, set }: Pick<SellStep, 's' | 'set'>) {
  const shut = useShut(), today = dayInIndia(new Date()), w = s.what, open = openDays(shut);
  const by = s.by, last = by ? lastDay(by, today, w.kind, open, abroad(w)) : null, now = moneyDays(today, w.kind, open, abroad(w));
  const years = by ? (Date.parse(by) - Date.parse(today)) / 86_400_000 / 365 : 0;
  return (
    <>
      <div className="fs-two">
        <Input label="When do you need it?" type="date" min={today} max="2099-12-31" value={by ?? ''} onChange={e => set({ by: e.target.value || null })} />
        <RupeeInput label="How much in hand?" value={s.need} onChange={need => set({ need: need && need > 0 ? need : null })} />
      </div>
      {by && by >= today ? (
        <p><strong>{last ? `The last day that works is about ${fmtDate(last)}.` : `That may be too soon: sold today, the money may reach your bank only by ${fmtDate(now.bank)}.`}</strong> {last ? `Sold then, the money should be in your bank by ${fmtDate(by)}. Leave a few days spare: ${w.kind !== 'fund' ? 'an order may not fill' : 'a transfer can be late'}.` : w.kind !== 'fund' ? 'Ask your broker how soon it pays out.' : 'Liquid funds are often quicker. Ask the fund house.'}
          {years > 3 ? ' That is years away, so there is time to take it out in parts.' : ''}</p>
      ) : by ? <p>That day has passed.</p> : null}
    </>
  );
}

const since = (s: SellStep['s'], today: string): { day: string; words: string } => {
  const first = s.buys.map(b => b.day).filter(d => d !== null).sort()[0];
  const fiveAgo = `${Number(today.slice(0, 4)) - 5}${today.slice(4)}`, yearAgo = new Date(Date.parse(today) - 365 * 86_400_000).toISOString().slice(0, 10);
  return first && first > fiveAgo && first < today ? { day: first, words: `Since you ${s.buys.length > 1 ? 'first bought it' : 'bought it'} on ${fmtDate(first)}` } : { day: yearAgo, words: 'Over the last year' };
};

const TONE = { look: { icon: 'alert', tone: 'look' }, ok: { icon: 'check', tone: 'ok' }, none: { icon: 'info', tone: 'none' } } as const;
function Lines({ facts }: { facts: Fact[] }) {
  return <ul className="nt-lines">{facts.map(f => <li key={f.id}><Mark {...TONE[f.state]} /><div><strong>{f.title}</strong><p>{f.text}</p></div></li>)}</ul>;
}

type Got = { detail: StockDetail; fin: Financials | null; own: History | null; nifty: History | null; sector: History | null };
function Company({ s }: Pick<SellStep, 's'>) {
  const symbol = s.what.symbol!, h = useHolding(s.what), note = h?.kind === 'stock' ? readNote(h.note) : null;
  const today = dayInIndia(new Date()), from = since(s, today), range = from.day < new Date(Date.parse(today) - 360 * 86_400_000).toISOString().slice(0, 10) ? '5y' : '1y';
  const { readings, retry } = useReadings([symbol]), reading = readings[symbol];
  const [got, setGot] = useState<Got | null | undefined>(undefined);
  const [attempt, setAttempt] = useState(0);
  useEffect(() => {
    const ctl = new AbortController();
    (async () => {
      const detail = await api.stock(symbol, ctl.signal), ix = detail?.stock.sector ? SECTOR_INDEX[detail.stock.sector] : undefined;
      const [fin, own, nifty, sector] = detail ? await Promise.all([detail.available.financials ? api.financials(symbol, ctl.signal) : null, api.history(symbol, range, ctl.signal), api.history('NIFTY50', range, ctl.signal), ix ? api.history(ix.symbol, range, ctl.signal) : null]) : [null, null, null, null];
      if (!ctl.signal.aborted) setGot(detail && { detail, fin, own, nifty, sector });
    })();
    return () => ctl.abort();
  }, [symbol, range, attempt]);
  const again = () => { setGot(undefined); setAttempt(a => a + 1); retry(); };

  const ix = got?.detail.stock.sector ? SECTOR_INDEX[got.detail.stock.sector] : undefined, sector = ix ? moveSince(got?.sector?.points, from.day) : null;
  const moves = got ? movesText({ share: moveSince(got.own?.points, from.day), market: moveSince(got.nifty?.points, from.day), sector: ix && sector !== null ? { name: ix.name, pct: sector } : null }, from.words) : [];
  const watch = got ? watchWords(got.detail.stock.watch) : null, trouble = got ? caseWords(got.detail.stock.insolvency) : null;
  const paid = s.buys.reduce((n, b) => n + b.qty * b.price, 0) / s.buys.reduce((n, b) => n + b.qty, 0);
  return (
    <div className="nx-stack se-facts nt">
      {h ? <section><h3>{note ? 'What you wrote when you bought it' : 'Your reason for buying it'}</h3>{note
        ? <NoteReview symbol={symbol} note={note} reading={reading} gainPct={paid > 0 ? (s.what.price / paid - 1) * 100 : null} onRetry={again} />
        : <p>You didn’t write one down. Try to remember it: what did you believe about the company, and is that still true? For the next one, What I own has a place to write it.</p>}</section> : null}
      {got === undefined || reading === undefined ? <Loading what="how the company is doing"><Skeleton h={20} /><Skeleton w="80%" h={20} /><Skeleton w="60%" h={20} /></Loading>
        : got === null ? <ErrorState title="The company’s figures didn’t load" onRetry={again}>You can go on without them. What you typed is safe.</ErrorState> : (
          <>
            {moves.length ? <section><h3>How far it moved, and how far the others did</h3>{moves.map(x => <p key={x}>{x}</p>)}</section> : null}
            <section><h3>The company itself</h3>
              {trouble ? <p><strong>{trouble.head}.</strong> {trouble.text}</p> : null}
              {watch ? <p><strong>{watch.head}.</strong> {watch.short}</p> : null}
              <Lines facts={companyFacts(reading, got.fin)} />
              {got.detail.stock.watch && !watch && !trouble ? <p className="nx-note">It is on none of NSE’s lists of shares to watch.</p> : null}
              <p className="se-more"><Link className="nx-text-link" href={companyHref(symbol)}>Everything we have on {s.what.name}</Link></p>
            </section>
          </>
        )}
    </div>
  );
}

function Fund({ s }: Pick<SellStep, 's'>) {
  const code = s.what.code!, from = since(s, dayInIndia(new Date()));
  const [f, setF] = useState<FundDetail | null | undefined>(undefined);
  const [attempt, setAttempt] = useState(0);
  useEffect(() => {
    const ctl = new AbortController();
    api.mfFund(code, ctl.signal).then(d => { if (!ctl.signal.aborted) setF(d); });
    return () => ctl.abort();
  }, [code, attempt]);
  if (f === undefined) return <Loading what="how the fund has done"><Skeleton h={20} /><Skeleton w="80%" h={20} /></Loading>;
  if (f === null) return <ErrorState title="The fund’s figures didn’t load" onRetry={() => { setF(undefined); setAttempt(a => a + 1); }}>You can go on without them. What you typed is safe.</ErrorState>;
  const lines = fundMovesText(fundMoves(f, from.day), from.words);
  return (
    <div className="nx-stack se-facts">
      <section><h3>The fund, and others of its kind</h3>
        {lines.length ? lines.map(x => <p key={x}>{x}</p>) : <p>We don’t have its values back to then.</p>}
        {s.what.plan === 'regular' && lines.length ? <p className="nx-note">These are the direct plan’s values. Yours is the regular plan, which grows a little less each year because of its commission.</p> : null}
        <p className="se-more"><Link className="nx-text-link" href={fundHref(f)}>Everything we have on this fund</Link></p>
      </section>
    </div>
  );
}
