'use client';
// Every primitive of the new interface with the states it has to handle. Dev only: /ui-gallery.
import { useState } from 'react';
import type { StockOut } from '@/lib/api';
import { fmtNum, fmtPct, fmtRupees } from '@/lib/api';
import { Shell, PageHeader } from '../shell/Shell';
import { Badge, Chip, LevelBadge } from '../ui/Badge';
import { BarChart } from '../ui/BarChart';
import { BarList, MoveBars } from '../ui/BarList';
import { Button, ButtonLink, IconButton } from '../ui/Button';
import { Card, SectionHeader } from '../ui/Card';
import { Dialog } from '../ui/Dialog';
import { Disclosure } from '../ui/Disclosure';
import { Input, RupeeInput, Select, Slider, Switch } from '../ui/Field';
import { Icon, ICON_NAMES } from '../ui/Icon';
import { LineChart } from '../ui/LineChart';
import { Meter, ProgressBar } from '../ui/Meter';
import { Change } from '../ui/Price';
import { FundRow, List, StockRow } from '../ui/Rows';
import { Facts, Stat, StatGrid } from '../ui/Stat';
import { EmptyState, ErrorState, SkeletonRows } from '../ui/State';
import { Table } from '../ui/Table';
import { Segmented, TabPanel, Tabs } from '../ui/Tabs';
import { toast } from '../ui/Toast';
import { InfoTip, Tooltip } from '../ui/Tooltip';

const stock = (symbol: string, name: string, price: number | null, change_pct: number | null, pe: number | null, roe: number | null, sector_label = 'IT Services') =>
  ({ symbol, name, price, change_pct, pe, roe, sector_label }) as StockOut;
const STOCKS = [
  stock('SAMPLE', 'Sample Industries Limited', 1098.9, 0.34, 14.6, 30),
  stock('LONGNAME', 'The Extraordinarily Long Company Name of Western India and Overseas Holdings Limited', 128450.05, -12.4, 212.4, 4.2, 'Construction, Engineering and Project Services'),
  stock('NODATA', 'Newly Listed Company Limited', null, null, null, null, 'Pharma'),
  stock('FLAT', 'Unchanged Limited', 42, 0, 9.1, 11.8, 'Banks'),
];
const DAYS = Array.from({ length: 180 }, (_, i) => new Date(Date.UTC(2026, 5, 1 + i)).toISOString().slice(0, 10));
const wave = (k: number, base: number) => DAYS.map((_, i) => base + Math.sin(i / (9 + k)) * 18 + Math.cos(i / 31) * 30 + i * (0.35 - k * 0.12));
const PRICE = [{ label: 'Price', values: wave(0, 1000) }];
const THREE = [{ label: 'Foreign institutions', values: wave(1, 300) }, { label: 'Mutual funds', values: wave(2, 220).map((v, i) => (i > 60 && i < 75 ? null : v)) }, { label: 'Insurers', values: wave(3, 140) }];
const day = (v: string | number, place: 'axis' | 'tip') => new Date(`${v}T00:00:00Z`).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', timeZone: 'UTC', ...(place === 'tip' ? { year: 'numeric' } : {}) });
const whole = (v: number) => fmtRupees(v, 0);
type Tab = 'one' | 'two' | 'three';

export function Gallery() {
  const [tab, setTab] = useState<Tab>('one');
  const [range, setRange] = useState('1y');
  const [amount, setAmount] = useState<number | null>(150000);
  const [years, setYears] = useState(7);
  const [on, setOn] = useState(true);
  const [picked, setPicked] = useState('it');
  const [open, setOpen] = useState<'dialog' | 'sheet' | null>(null);
  return (
    <Shell>
      <PageHeader title="Interface gallery" sub="Every building block of the new interface with the states it has to handle. The figures are made up." crumbs={[{ label: 'Interface gallery' }]} />
      <div className="nx-stack" style={{ '--nx-gap': '24px' } as React.CSSProperties}>
        <Card>
          <SectionHeader title="Buttons" sub="One primary action per view." />
          <div className="nx-row nx-wrap">
            <Button variant="primary" onClick={() => toast('Added to your watchlist', { label: 'Undo', run: () => toast('Removed') })}>Show a message</Button>
            <Button icon="star">Watch</Button><Button variant="quiet" iconEnd="arrow-right">All sectors</Button>
            <Button variant="primary" busy>Saving</Button><Button disabled>Not available</Button><Button size="sm">Small</Button>
            <ButtonLink href="/course" variant="secondary" iconEnd="arrow-right">A link</ButtonLink>
            <IconButton icon="star" label="Watch" /><IconButton icon="star" filled label="Stop watching" aria-pressed />
          </div>
        </Card>
        <Card>
          <SectionHeader title="Badges and chips" sub="Green and red only ever mean money up or down." />
          <div className="nx-row nx-wrap">
            <LevelBadge verdict="Strong" suffix=" fundamentals" /><LevelBadge verdict="Fair" /><LevelBadge verdict="Weak" />
            <Badge>Bulk deal</Badge><Badge tone="brass" icon="ruler">Healthy</Badge><Badge tone="alert" icon="alert">Red flag</Badge><Badge tone="gain" icon="arrow-up">Bought</Badge><Badge tone="loss" icon="arrow-down">Sold</Badge>
            {[['it', 'IT Services'], ['banks', 'Banks'], ['auto', 'Auto']].map(([id, l]) => <Chip key={id} pressed={picked === id} onClick={() => setPicked(id)}>{l}</Chip>)}
          </div>
        </Card>
        <div className="nx-cols">
          <Card>
            <SectionHeader title="Form controls" />
            <div className="nx-stack">
              <RupeeInput label="Amount to invest" value={amount} onChange={setAmount} min={500} max={100000000} tip={<InfoTip term="Amount">Money you won’t need for at least three years.</InfoTip>} />
              <Input label="Company" icon="search" placeholder="Infosys or INFY…" name="company" />
              <Input label="Goal name" defaultValue="" error="Give the goal a name, such as “Home”." name="goal" />
              <Select label="Sector" value={picked} onChange={setPicked} options={[{ id: 'it', label: 'IT Services' }, { id: 'banks', label: 'Banks' }, { id: 'auto', label: 'Auto' }]} />
              <Slider label="Years until you need it" value={years} onChange={setYears} min={1} max={30} format={v => `${v} ${v === 1 ? 'year' : 'years'}`} hint="Longer horizons can carry more shares." />
              <Switch label="Only funds older than five years" checked={on} onChange={setOn} />
            </div>
          </Card>
          <Card>
            <SectionHeader title="Healthy ranges" sub="The brass stretch is where the figure should sit; the needle is where it does." />
            <div className="nx-stack" style={{ '--nx-gap': '28px' } as React.CSSProperties}>
              <Meter label="Return on equity" value={30} min={0} max={40} low={15} high={25} format={v => fmtPct(v, 0)} />
              <Meter label="Rank among peers" value={8} min={0} max={100} low={25} high={75} mid={50} ends={['Weakest', 'Strongest']} band="Middle half of peers" />
              <Meter label="52-week range" value={1098} min={980} max={1728} format={whole} />
              <div><p className="nx-label">3 of 9 lessons</p><ProgressBar label="Lessons done" value={3} max={9} /></div>
            </div>
          </Card>
        </div>
        <Card>
          <SectionHeader title="Line chart" sub="Point at it, drag, or focus it and use the arrow keys." action={<Segmented label="Range" value={range} onChange={setRange} options={[{ id: '1mo', label: '1M', name: '1 month' }, { id: '6mo', label: '6M', name: '6 months' }, { id: '1y', label: '1Y', name: '1 year' }]} />} />
          <LineChart x={DAYS} series={PRICE} format={fmtRupees} formatAxis={whole} formatX={day} summary="Sample price, June to November 2026" reference={{ value: 1020, label: 'Bought at ₹1,020' }} />
        </Card>
        <Card>
          <SectionHeader title="Several lines" />
          <LineChart x={DAYS} series={THREE} format={v => fmtNum(v, 1)} formatX={day} summary="Three sample series" height={200} />
        </Card>
        <Card>
          <SectionHeader title="Bars" sub="A part can sit inside its whole. A loss drops below the line." />
          <BarChart name="Revenue" partName="Net profit" height={200} bars={[["Dec 2025", 420, 60], ["Mar 2026", 455, 72], ["Jun 2026", 380, -40], ["Sept 2026", 510, 88]].map(([label, value, part]) => ({ label: String(label), value: Number(value), part: Number(part) }))} format={v => `${v < 0 ? '−' : ''}₹${fmtNum(Math.abs(v), 0)} Cr`} summary="Sample revenue and profit over four quarters" />
        </Card>

        <div className="nx-cols">
          <Card><SectionHeader title="Shares of a whole" /><BarList max={100} items={[{ label: "Promoters", note: "The founders and their group", value: 52, shown: "52%" }, { label: "Mutual funds", value: 21, shown: "21%" }]} /></Card>
          <Card>
            <SectionHeader title="Moves either side of nothing" />
            <MoveBars items={[{ label: "IT Services", pct: 1.4, shown: "+1.40%" }, { label: "Real Estate", pct: -0.9, shown: "−0.90%" }]} />
            <Disclosure summary="What is this?"><p>Detail that most people can skip.</p></Disclosure>
          </Card>
        </div>

        <Card>
          <SectionHeader title="Table" sub="Sorts by any column; on phones each row becomes a card." />
          <Table flush caption="Sample companies" rows={STOCKS} rowKey={s => s.symbol} current={s => s.symbol === 'SAMPLE'} columns={[
            { key: 'name', label: 'Company', sort: s => s.name, cell: s => <><div className="nx-item-name">{s.name}</div><div className="nx-item-sub">{s.symbol}</div></> },
            { key: 'price', label: 'Price', num: true, sort: s => s.price, cell: s => fmtRupees(s.price) },
            { key: 'chg', label: 'Change', num: true, sort: s => s.change_pct, cell: s => <Change pct={s.change_pct} /> },
            { key: 'pe', label: 'P/E', num: true, sort: s => s.pe, tip: <InfoTip term="P/E">What investors pay for each rupee of yearly profit.</InfoTip>, cell: s => fmtNum(s.pe) },
            { key: 'roe', label: 'ROE', num: true, sort: s => s.roe, cell: s => fmtPct(s.roe) },
          ]} />
        </Card>
        <div className="nx-cols">
          <Card><SectionHeader title="Rows" /><List>{STOCKS.map((s, i) => <StockRow key={s.symbol} stock={s} spark={i === 2 ? undefined : PRICE[0].values.slice(i * 20, i * 20 + 40)} />)}
            <FundRow fund={{ code: 1, name: 'Sample Flexi Cap Fund Direct Plan Growth', category: 'Flexi Cap Fund', return_1y: 4.1, return_3y: 17.3, return_5y: 19 }} /></List></Card>
          <Card>
            <SectionHeader title="Figures" />
            <StatGrid><Stat large label="Last price" value="₹1,098.90" note="Close of 22 Dec" /><Stat label="Market cap" value="₹4.45 L Cr" tip={<InfoTip term="Market cap">The price of one share times the number of shares: what the whole company is valued at.</InfoTip>} /><Stat label="Debt to equity" value="0.09×" note="Almost none" /></StatGrid>
            <Facts items={[{ label: 'Typical in IT Services', value: '15 to 43' }, { label: 'Points in the score', value: '14.2 of 20' }]} />
          </Card>
        </div>
        <Card>
          <Tabs name="demo" label="Demo tabs" value={tab} onChange={setTab} tabs={[{ id: 'one', label: 'Loading' }, { id: 'two', label: 'Empty' }, { id: 'three', label: 'Error' }]} />
          <TabPanel name="demo" value={tab}>
            <div style={{ paddingTop: 20 }}>
              {tab === 'one' ? <SkeletonRows what="sample rows" /> : tab === 'two'
                ? <EmptyState icon="star" title="Nothing on your watchlist yet" actions={<Button size="sm" icon="search">Find a company</Button>}>Watch a company and its price, score and news-worthy events show up here.</EmptyState>
                : <ErrorState title="Company data didn’t load" onRetry={() => toast('Trying again')}>The StockSense server isn’t answering. Your watchlist and goals are saved in this browser and are safe.</ErrorState>}
            </div>
          </TabPanel>
        </Card>
        <Card>
          <SectionHeader title="Dialogs and tips" />
          <div className="nx-row nx-wrap"><Button onClick={() => setOpen('dialog')}>Open a dialog</Button><Button onClick={() => setOpen('sheet')}>Open a sheet</Button><Tooltip text="Shown on hover and on keyboard focus"><Button variant="quiet">Hover me</Button></Tooltip></div>
          <Dialog open={open !== null} kind={open ?? 'dialog'} onClose={() => setOpen(null)} title="Remove this goal?" foot={<><Button onClick={() => setOpen(null)}>Keep it</Button><Button variant="primary" onClick={() => setOpen(null)}>Remove goal</Button></>}>
            <p className="nx-prose">“Home down payment” and its plan will be removed from this browser.</p>
          </Dialog>
        </Card>
        <Card>
          <SectionHeader title="Icons" />
          <div className="nx-iconwall">{ICON_NAMES.map(n => <div key={n}><Icon name={n} size={24} /><small>{n}</small></div>)}</div>
        </Card>
      </div>
    </Shell>
  );
}
