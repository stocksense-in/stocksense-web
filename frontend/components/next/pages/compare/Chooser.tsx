'use client';
import { Link } from '../../ui/Link';
import { useEffect, useState } from 'react';
import { api, type StockOut } from '@/lib/api';
import { companyHref } from '@/lib/company';
import { MAX_COMPARE, suggest } from '@/lib/compare';
import { wasText } from '@/lib/oldSymbol';
import { useLate } from '@/lib/pricesAsOfStore';
import { useWatchlist } from '@/lib/watchlist';
import { Chip } from '../../ui/Badge';
import { IconButton } from '../../ui/Button';
import { Price } from '../../ui/Price';
import { Skeleton } from '../../ui/State';
import { Picker } from '../checkup/Picker';
import type { Loaded } from './useCompare';

const find = (words: string, signal: AbortSignal) => api.search(words, signal).then(l => l && l.slice(0, 6));

/** The companies being compared, a search for another, and a few that would make sense beside them. */
export function Chooser({ symbols, got, onAdd, onRemove }: { symbols: string[]; got: Record<string, Loaded>; onAdd: (symbol: string) => void; onRemove: (symbol: string) => void }) {
  const [round, setRound] = useState(0);
  const late = useLate();
  const [again, setAgain] = useState<string | null>(null);
  const add = (s: string) => { if (symbols.includes(s)) { setAgain(s); return; } setAgain(null); onAdd(s); };
  const first = symbols.map(s => got[s]).find(c => typeof c === 'object');
  const peers = typeof first === 'object' ? suggest(first.detail.peers, symbols) : [];
  const full = symbols.length >= MAX_COMPARE;
  return (
    <div className="cmp-choose">
      {symbols.length ? (
        <ul className="cmp-chosen">
          {symbols.map((s, i) => {
            const c = got[s];
            const name = typeof c === 'object' ? c.detail.stock.name ?? s : s;
            return (
              <li key={s} data-n={i + 1}>
                <div>
                  {typeof c === 'object' ? <Link href={companyHref(s)} className="cmp-name">{name}</Link> : <p className="cmp-name">{s}</p>}
                  {c === undefined ? <Skeleton w={120} h={16} />
                    : c === 'unknown' ? <p className="cmp-problem">Nothing on NSE is listed by this symbol. Search by name instead.</p>
                    : c === 'failed' ? <p className="cmp-problem">This company didn’t load.</p>
                    : <p className="nx-item-sub">{s}, {c.detail.stock.price === null ? late ? 'no price' : 'no price today' : <Price value={c.detail.stock.price} />}</p>}
                </div>
                <IconButton icon="close" label={`Remove ${name}`} onClick={() => onRemove(s)} />
              </li>
            );
          })}
        </ul>
      ) : null}
      {full ? <p className="nx-note">Three is the most that can be read side by side. Remove one to try another.</p> : (
        <>
          <div className="cmp-find">
            <Picker<StockOut> key={round} label={symbols.length ? 'Add another company' : 'First company'} placeholder="Name or symbol, such as Infosys" min={2} load={find} name={s => s.name ?? s.symbol}
              hint={again ? `${again} is already here.` : undefined} picked={null} onPick={s => { if (s) { add(s.symbol); setRound(r => r + 1); } }}
              row={s => <><span className="nx-clip">{s.name ?? s.symbol}</span><small>{[s.symbol, wasText(s.was), s.sector_label].filter(Boolean).join(', ')}</small></>} />
          </div>
          {peers.length ? <Suggestions label={`${first && typeof first === 'object' ? first.detail.stock.sector_label ?? 'The same sector' : ''}, largest first`} items={peers.map(p => ({ symbol: p.symbol, name: p.name }))} onAdd={add} /> : null}
          <Watched chosen={symbols} onAdd={add} />
        </>
      )}
    </div>
  );
}

function Suggestions({ label, items, onAdd }: { label: string; items: { symbol: string; name: string | null }[]; onAdd: (symbol: string) => void }) {
  return (
    <div role="group" aria-label={label} className="cmp-suggest">
      <p className="nx-note">{label}</p>
      <div>{items.map(i => <Chip key={i.symbol} icon="plus" title={i.name ?? undefined} aria-label={`Add ${i.name ?? i.symbol}`} onClick={() => onAdd(i.symbol)}>{(i.name ?? i.symbol).replace(/\s+(limited|ltd\.?)$/i, '')}</Chip>)}</div>
    </div>
  );
}

function Watched({ chosen, onAdd }: { chosen: string[]; onAdd: (symbol: string) => void }) {
  const { list } = useWatchlist();
  const left = list.filter(s => !chosen.includes(s)).slice(0, 6);
  const key = left.join(',');
  const [names, setNames] = useState<Record<string, string | null>>({});
  useEffect(() => {
    if (!key) return;
    const ctl = new AbortController();
    api.screen({ symbols: key, page_size: 6 }, ctl.signal).then(p => { if (p && !ctl.signal.aborted) setNames(n => ({ ...n, ...Object.fromEntries(p.results.map(s => [s.symbol, s.name])) })); });
    return () => ctl.abort();
  }, [key]);
  return left.length ? <Suggestions label="From your watchlist" items={left.map(s => ({ symbol: s, name: names[s] ?? null }))} onAdd={onAdd} /> : null;
}
