'use client';
import { Link } from '../../ui/Link';
import { useState } from 'react';
import { fmtCrore, type ThemeCompany } from '@/lib/api';
import { companyHref } from '@/lib/company';
import { compareHref, MAX_COMPARE } from '@/lib/compare';
import { LENDERS } from '@/lib/profile';
import { SIZE_WORDS, sizeOf } from '@/lib/screens';
import { PART_WORDS, partOf } from '@/lib/themes';
import { rupees } from '@/lib/tipCheck';
import { ButtonLink } from '../../ui/Button';
import { Card, SectionHeader } from '../../ui/Card';
import { Table } from '../../ui/Table';
import { InfoTip } from '../../ui/Tooltip';
import { WatchTag } from '../stock/ExtraWatch';

const none = <span className="nx-note">–</span>;

/** Every company of a theme on the figures that tell them apart. Sorted only by the reader: no total and no winner. */
export function SideBySide({ members, closed, yours }: { members: ThemeCompany[]; /** Left out: in insolvency or with an open case. */ closed: number; /** Rupees for one company when their answer allows one, otherwise all they have. */ yours: number | null }) {
  const [chosen, setChosen] = useState<string[]>([]);
  const toggle = (s: string) => setChosen(c => (c.includes(s) ? c.filter(x => x !== s) : [...c, s]));
  const full = chosen.length >= MAX_COMPARE;
  return (
    <Card aria-labelledby="th-side" className="th-side">
      <SectionHeader id="th-side" title="Side by side" sub="Choose a heading to sort by it. No column says which company is better: each one is a question to look into." />
      <Table caption="The companies of this theme side by side" phone="scroll" tall flush rows={members} rowKey={m => m.stock.symbol} current={m => chosen.includes(m.stock.symbol)} columns={[
        { key: 'name', label: 'Company', sort: m => m.stock.name ?? m.stock.symbol, cell: m => <div className="th-cell"><Link href={companyHref(m.stock.symbol)} className="sc-name">{m.stock.name ?? m.stock.symbol}</Link><WatchTag stock={m.stock} />
          {yours !== null && m.stock.price !== null && m.stock.price > yours ? <small>One share costs more than your {rupees(yours)}</small> : null}</div> },
        { key: 'part', label: 'How much is this theme', sort: m => m.share ?? (m.near ? 0.2 : 0.1), num: true,
          tip: <InfoTip term="How much is this theme">The part of its sales the company itself puts in this theme, in its annual report or an earnings call. Most don’t say. An annual report can list more of it under other names.</InfoTip>,
          cell: m => (m.share !== null ? <>{`${m.evidence.some(e => e.kind === 'share' && e.source.startsWith('Earnings call')) ? '' : 'At least '}${Math.round(m.share)}%`}<small>of its sales</small></> : <><span>Not stated</span><small>{partOf(m) === 'near' ? 'Close industry' : PART_WORDS.side.short}</small></>) },
        { key: 'cap', label: 'Worth', num: true, sort: m => m.stock.market_cap, cell: m => { const s = sizeOf(m.stock.market_cap); return s ? <>{fmtCrore(m.stock.market_cap)}<small>{SIZE_WORDS[s]}</small></> : none; } },
        { key: 'fall', label: 'Worst fall', num: true, sort: m => m.trading?.fall?.pct ?? null, tip: <InfoTip term="Worst fall">The deepest fall from a high to a low in the last five years, by closing prices. A company listed for a short time has had less time to fall.</InfoTip>,
          cell: m => (m.trading?.fall ? <>−{Math.round(Math.abs(m.trading.fall.pct))}%<small>{m.trading.fall.back_date ? 'Came back since' : 'Not back since'}</small></> : none) },
        { key: 'traded', label: 'Traded a day', num: true, sort: m => m.trading?.typical ?? null, tip: <InfoTip term="Traded a day">Rupees of it that change hands on a typical day. The less there is, the harder it is to sell without pushing the price down.</InfoTip>,
          cell: m => (m.trading ? rupees(m.trading.typical) : none) },
        { key: 'pe', label: 'P/E', num: true, sort: m => m.stock.pe, tip: <InfoTip term="P/E">What buyers pay for each rupee of a year’s profit. A company that made a loss has none.</InfoTip>, cell: m => (m.stock.pe !== null ? `${m.stock.pe.toFixed(0)}×` : <span>None<small>Usually a loss</small></span>) },
        { key: 'cagr', label: 'Sales growth', num: true, sort: m => m.stock.cagr, tip: <InfoTip term="Sales growth">A year, over the last three years. It says what happened, not what will.</InfoTip>, cell: m => (m.stock.cagr !== null ? `${m.stock.cagr < 0 ? '−' : ''}${Math.abs(m.stock.cagr).toFixed(0)}%` : none) },
        { key: 'de', label: 'Debt', num: true, sort: m => (lender(m) ? null : m.stock.de), tip: <InfoTip term="Debt">What it owes for each rupee its owners have in it. Above 1 it owes more than they have in it, which is a lot for most businesses.</InfoTip>, cell: m => (m.stock.de !== null && !lender(m) ? `${m.stock.de.toFixed(1)}×` : none) },
        { key: 'pick', label: 'Choose', cell: m => { const on = chosen.includes(m.stock.symbol); return <label className="th-pick"><input type="checkbox" checked={on} disabled={full && !on} onChange={() => toggle(m.stock.symbol)} /><span className="nx-sr">Choose {m.stock.name ?? m.stock.symbol} to compare in detail</span></label>; } },
      ]} />
      <div className="th-chosen" aria-live="polite">
        {chosen.length >= 2 ? <ButtonLink size="sm" href={compareHref(chosen)}>Compare these {chosen.length} in detail</ButtonLink> : <p className="nx-note">Choose two or three to compare them in detail{chosen.length ? ': one more to go' : ''}.</p>}
      </div>
      {closed ? <p className="nx-note">{closed === 1 ? 'One company' : `${closed} companies`} in insolvency or with an open case {closed === 1 ? 'isn’t' : 'aren’t'} in this table. {closed === 1 ? 'It is' : 'They are'} at the end of the filings view.</p> : null}
    </Card>
  );
}

const lender = (m: ThemeCompany) => !!m.stock.sector && LENDERS.has(m.stock.sector);
