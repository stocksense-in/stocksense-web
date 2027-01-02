'use client';
import { Link } from '../../ui/Link';
import { Sideways } from '../../ui/Sideways';
import type { ReactNode } from 'react';
import { fmtCrore, fmtNum, fmtPct, type StockOut } from '@/lib/api';
import { companyHref } from '@/lib/company';
import { compareHref } from '@/lib/links';
import { LENDERS } from '@/lib/profileBook';
import { firstOrder, rowFigures, type Screen, SIZE_WORDS, sizeOf, type Sort } from '@/lib/screens';
import { scoreVerdict } from '@/lib/today';
import { WatchTag } from '../stock/ExtraWatch';
import { InsolvencyTag } from '../stock/Insolvency';
import { LevelBadge } from '../../ui/Badge';
import { Icon } from '../../ui/Icon';
import { OneOffMark } from '../../ui/OneOff';
import { Price } from '../../ui/Price';
import { InfoTip } from '../../ui/Tooltip';
import type { Typical } from './data';
import { ScoreTip } from './ScoreTip';
import { noPe } from '@/lib/pe';
import { dated } from '@/lib/pricesAsOf';
import { useLate } from '@/lib/pricesAsOfStore';

const FIGURES = {
  pe: { label: 'P/E', full: 'P/E', show: (s: StockOut) => (s.pe === null ? null : fmtNum(s.pe)) },
  roe: { label: 'ROE', full: 'Return on equity', show: (s: StockOut) => (s.roe === null ? null : fmtPct(s.roe)) },
  de: { label: 'Debt', full: 'Debt to equity', show: (s: StockOut) => (s.de === null ? null : `${fmtNum(s.de, 2)}×`) },
};
const why = (s: StockOut, k: keyof typeof FIGURES) => (k === 'de' && s.sector && LENDERS.has(s.sector) ? 'Not used for lenders' : (k === 'de' || k === 'roe') && s.used_up ? 'Owners’ money used up' : k === 'pe' ? noPe(s) : 'Not reported');

/** A dash that says why it is one. */
const Missing = ({ children }: { children: string }) => <span className="sc-missing"><span aria-hidden="true">–</span><small>{children}</small></span>;

const Score = ({ stock: s }: { stock: StockOut }) => (s.score === null ? <span className="sc-missing"><small>Not scored</small></span>
  : <span className="sc-score"><strong className="nx-num">{s.score}</strong><LevelBadge verdict={scoreVerdict(s.score)} /></span>);

const Compare = ({ stock: s }: { stock: StockOut }) => <Link href={compareHref([s.symbol])} className="nx-text-link sc-compare">Compare<span className="nx-sr"> {s.name ?? s.symbol} with another company</span></Link>;

interface Props { rows: StockOut[]; screen: Screen; caption: string; typical: Typical | null; onSort: (s: Sort) => void }

/** Phones and tablets: who, how big, at what price, and the figures the screen is about. */
export function CompanyRows({ rows, screen }: Props) {
  const figures = rowFigures(screen);
  return (
    <ul className="nx-list sc-rows">
      {rows.map(s => {
        const size = sizeOf(s.market_cap);
        return (
          <li key={s.symbol} className="sc-row">
            <div>
              <Link href={companyHref(s.symbol)} className="sc-name">{s.name ?? s.symbol}</Link>
              <InsolvencyTag stock={s} />
              <WatchTag stock={s} />
              <p className="nx-item-sub">{[s.sector_label, size && SIZE_WORDS[size]].filter(Boolean).join(', ')}{s.price === null ? null : <>, <Price value={s.price} /></>}</p>
              <p className="sc-figures">{figures.map(k => <span key={k}>{FIGURES[k].label} <strong className="nx-num">{FIGURES[k].show(s) ?? why(s, k).toLowerCase()}</strong>{k === 'pe' || k === 'roe' ? <OneOffMark stock={s} figure={k} /> : null}</span>)}</p>
              <Compare stock={s} />
            </div>
            <Score stock={s} />
          </li>
        );
      })}
    </ul>
  );
}

/** Desktop: the same companies as a table whose headings sort the whole list, not just this page. */
export function CompanyTable({ rows, screen, caption, typical, onSort }: Props) {
  const dir = screen.order ?? firstOrder(screen.sort);
  const late = useLate();
  const th = (key: Sort | null, label: string, tip?: ReactNode, num = true) => (
    <th scope="col" className={num ? 'nx-td-num' : undefined} aria-sort={key === screen.sort ? (dir === 'asc' ? 'ascending' : 'descending') : undefined}>
      {key ? <button type="button" className="nx-sort" onClick={() => onSort(key)}>{label}<Icon name="arrow-down" size={14} /></button> : label}{tip}
    </th>
  );
  const usual = (v?: string) => (v ? ` Typical for ${typical?.group}: ${v}.` : '');
  return (
    <Sideways label={caption} className="nx-table-scroll nx-table-flush">
      <table className="nx-table sc-table">
        <caption className="nx-sr">{caption}</caption>
        <thead>
          <tr>
            {th('name', 'Company', undefined, false)}
            {th('score', 'Score', <ScoreTip />)}
            {th('market_cap', 'Size', <InfoTip term="Company size">What the whole company {dated(late, 'costs at today’s share price', d => `cost at the share price of ${d}`, 'costs')} (market value). Large is over ₹1 lakh crore, mid-sized over ₹30,000 crore.</InfoTip>)}
            {th(null, 'Price')}
            {th('pe', 'P/E', <InfoTip term="Price to earnings (P/E)">{`What you pay for each ₹1 of yearly profit.${usual(typical?.pe)}`}</InfoTip>)}
            {th('roe', 'ROE', <InfoTip term="Return on equity (ROE)">{`Profit on every ₹100 of the owners’ money.${usual(typical?.roe)}`}</InfoTip>)}
            {th('de', 'Debt', <InfoTip term="Debt to equity">{`Borrowing for every ₹1 the owners have in.${usual(typical?.de)} Not used for lenders, whose business is borrowing.`}</InfoTip>)}
          </tr>
        </thead>
        <tbody>
          {rows.map(s => {
            const size = sizeOf(s.market_cap);
            return (
              <tr key={s.symbol} data-link>
                <td><Link href={companyHref(s.symbol)} className="sc-name">{s.name ?? s.symbol}</Link><small>{[s.symbol, s.sector_label].filter(Boolean).join(', ')}</small><InsolvencyTag stock={s} /><WatchTag stock={s} /><Compare stock={s} /></td>
                <td className="nx-td-num"><Score stock={s} /></td>
                <td className="nx-td-num">{size ? <>{SIZE_WORDS[size]}<small>{fmtCrore(s.market_cap)}</small></> : <Missing>Not reported</Missing>}</td>
                <td className="nx-td-num">{s.price === null ? <Missing>No price</Missing> : <Price value={s.price} />}</td>
                {(['pe', 'roe', 'de'] as const).map(k => <td key={k} className="nx-td-num">{FIGURES[k].show(s) ?? <Missing>{why(s, k)}</Missing>}{k === 'de' ? null : <OneOffMark stock={s} figure={k} />}</td>)}
              </tr>
            );
          })}
        </tbody>
      </table>
    </Sideways>
  );
}
