'use client';
// The tip itself: which share, where it came from, what it promised and what it asked for. Nothing here is saved.
import { useId, type ReactNode } from 'react';
import { api, type StockOut } from '@/lib/api';
import { wasText } from '@/lib/oldSymbol';
import { useLate } from '@/lib/pricesAsOfStore';
import { ASKS, CLAIMS, PERIODS, SOURCES, type Tip } from '@/lib/tipStart';
import { Chip } from '../../ui/Badge';
import { Button } from '../../ui/Button';
import { Card, SectionHeader } from '../../ui/Card';
import { Disclosure } from '../../ui/Disclosure';
import { RupeeInput, Select } from '../../ui/Field';
import { Price } from '../../ui/Price';
import { Skeleton } from '../../ui/State';
import { Picker } from '../checkup/Picker';
import type { LoadedShare } from './useTip';

type Row = Pick<StockOut, 'symbol' | 'name' | 'was' | 'sector_label'>;
/** Companies we cover, and after them ETFs and the shares on NSE's SME board, from the list a pasted message is searched with. */
async function find(words: string, signal: AbortSignal): Promise<Row[] | null> {
  const [covered, names] = await Promise.all([api.search(words, signal), api.shareNames(signal)]);
  const w = words.trim().toLowerCase(), funds = (names?.etfs ?? []).filter(([s, n, was]) => [s, ...was].some(x => x.toLowerCase().startsWith(w.replace(/ /g, ''))) || n.toLowerCase().includes(w)).map(([symbol, name]) => ({ symbol, name, sector_label: 'ETF' }) as Row),
    small = (names?.sme ?? []).filter(([s, n]) => s.toLowerCase().startsWith(w) || (n ?? '').toLowerCase().includes(w));
  const others = [...funds.slice(0, small.length ? 2 : 6), ...small.map(([symbol, name]) => ({ symbol, name: name ?? symbol, sector_label: 'SME share' }) as Row)];
  return covered && [...covered.slice(0, others.length ? 4 : 6), ...others.slice(0, 6 - Math.min(4, covered.length))];
}
const flip = <T,>(xs: T[], x: T): T[] => (xs.includes(x) ? xs.filter(y => y !== x) : [...xs, x]);

export function TipForm({ symbol, got, tip, onTip, onPick, read, folded }: { /** The questions wait behind these words: the message has answered them, or hasn't been pasted yet. */ folded?: string } & { /** A pasted message has filled in the answers. */ read: boolean; symbol: string | null; got: LoadedShare; tip: Tip; onTip: (change: (t: Tip) => Tip) => void; onPick: (symbol: string | null) => void }) {
  const set = (part: Partial<Tip>) => onTip(t => ({ ...t, ...part }));
  const form = (
      <div className="tp-form">
        {symbol ? <Chosen symbol={symbol} got={got} onChange={() => onPick(null)} /> : (
          <div className="tp-find">
            <Picker<Row> label="Which share?" placeholder="Name or symbol, such as Infosys" min={2} load={find} name={s => s.name ?? s.symbol} picked={null} onPick={s => { if (s) onPick(s.symbol); }}
              row={s => <><span className="nx-clip">{s.name ?? s.symbol}</span><small>{[s.symbol, wasText(s.was), s.sector_label].filter(Boolean).join(', ')}</small></>} />
            <Chip pressed={tip.unlisted} onClick={() => set({ unlisted: !tip.unlisted })}>I can’t find it here</Chip>
          </div>
        )}
        <Question label="Where did it come from?">
          {SOURCES.map(s => <Chip key={s.id} pressed={tip.source === s.id} onClick={() => set({ source: tip.source === s.id ? null : s.id })}>{s.label}</Chip>)}
        </Question>
        <Question label="What did it say?" hint="Choose all that fit.">
          {CLAIMS.map(c => <Chip key={c.id} pressed={tip.claims.includes(c.id)} onClick={() => onTip(t => ({ ...t, claims: flip(t.claims, c.id) }))}>{c.label}</Chip>)}
        </Question>
        {tip.claims.includes('target') ? (
          <div className="tp-target">
            <RupeeInput label="Target price for one share" value={tip.target} onChange={target => set({ target })} max={10_000_000} />
            <Select label="By when" value={tip.period} onChange={period => set({ period })} options={PERIODS.map(p => ({ id: p.id, label: p.label }))} hint="Choose the nearest. A year if it didn’t say." />
          </div>
        ) : null}
        <Question label="Did it ask you to do anything else?">
          {ASKS.map(a => <Chip key={a.id} pressed={tip.asks.includes(a.id)} onClick={() => onTip(t => ({ ...t, asks: flip(t.asks, a.id) }))}>{a.label}</Chip>)}
        </Question>
        <p className="nx-note">Your answers stay on this page. We don’t save or send them.</p>
      </div>
  );
  return folded ? <Card><Disclosure summary={folded}>{form}</Disclosure></Card> : (
    <Card aria-labelledby="tip-form">
      <SectionHeader id="tip-form" title={read ? 'What we read in it' : 'Or answer a few questions'} sub={read ? 'Change anything we got wrong, and tick what we missed.' : 'If it was a call or a video, or you only want to check a share.'} />
      {form}
    </Card>
  );
}

function Question({ label, hint, children }: { label: string; hint?: string; children: ReactNode }) {
  const id = useId();
  return <div role="group" aria-labelledby={id}><p className="nx-label" id={id}>{label}{hint ? <span className="tp-hint">{hint}</span> : null}</p><div className="tp-chips">{children}</div></div>;
}

function Chosen({ symbol, got, onChange }: { symbol: string; got: LoadedShare; onChange: () => void }) {
  const s = typeof got !== 'object' ? null : 'sme' in got ? got.sme : 'etf' in got ? got.etf : got.company.detail.stock, late = useLate();
  return (
    <div className="tp-chosen">
      <div>
        <p className="tp-name">{s?.name ?? symbol}</p>
        {got === 'loading' ? <Skeleton w={140} h={16} /> : s ? <p className="nx-item-sub">{s.symbol}, {s.price === null ? late ? 'no price' : 'no price today' : <Price value={s.price} />}</p> : null}
      </div>
      <Button size="sm" onClick={onChange}>Change</Button>
    </div>
  );
}
