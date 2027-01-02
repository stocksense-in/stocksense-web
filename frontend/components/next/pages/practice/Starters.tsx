'use client';
// A company to choose for an order, and the well-known ones to start with.
import { STARTERS } from '@/lib/paper';
import { Price } from '../../ui/Price';
import { Skeleton } from '../../ui/State';
import { InfoTip } from '../../ui/Tooltip';
import type { Quotes } from './usePractice';

export function CompanyButton({ symbol, name, sector, price, onPick }: { symbol: string; name: string; sector: string | null; price: number | null | undefined; onPick: (symbol: string) => void }) {
  return (
    <li>
      <button type="button" className="nx-item pt-company" onClick={() => onPick(symbol)}>
        <span style={{ minWidth: 0 }}><span className="nx-item-name pt-two">{name}</span><span className="nx-item-sub nx-clip">{[symbol, sector].filter(Boolean).join(', ')}</span></span>
        <span className="nx-item-end">{price === undefined ? <Skeleton w={64} /> : price === null ? <span className="nx-item-sub">No price yet</span> : <Price value={price} />}</span>
      </button>
    </li>
  );
}

export function Starters({ quotes, onPick, offline }: { quotes: Quotes; onPick: (symbol: string) => void; offline?: boolean }) {
  return (
    <ul className="nx-list">
      {STARTERS.map(s => {
        const q = quotes[s.symbol];
        return <CompanyButton key={s.symbol} {...s} price={q === undefined && !offline ? undefined : q?.price ?? null} onPick={onPick} />;
      })}
    </ul>
  );
}

export function SafetyTip() {
  return <InfoTip term="Safety sale">Also called a stop loss. If the price drops this far, your shares are sold for you. After a sudden fall the sale can happen lower. Practice checks it only while this page is open.</InfoTip>;
}
