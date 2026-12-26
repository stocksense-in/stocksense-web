import { Link } from '../../ui/Link';
import { OneOffMark } from '../../ui/OneOff';
import type { CallQuote, CompanyEvents, CompanyHeadline, Concall, StockOut } from '@/lib/api';
import { fmtCrore, fmtNum, fmtPct, timeAgo } from '@/lib/api';
import { companyHref } from '@/lib/company';
import { careful } from '@/lib/oneOff';
import { scoreVerdict } from '@/lib/today';
import { Badge, LevelBadge, type BadgeTone } from '../../ui/Badge';
import { Card, SectionHeader } from '../../ui/Card';
import { Change, Price } from '../../ui/Price';
import { EmptyState } from '../../ui/State';
import { Facts } from '../../ui/Stat';
import { Table } from '../../ui/Table';

const day = (s: string) => new Date(s.length > 10 ? s : s + 'T00:00:00').toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' });
const sentence = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);
const NewTab = () => <span className="nx-sr"> (opens in a new tab)</span>;

const GROUPS: { id: string; label: string; tone: BadgeTone; means: string }[] = [
  { id: 'warning', label: 'Red flag', tone: 'alert', means: 'default, fraud, insolvency, an auditor resigning, late results' },
  { id: 'exchange', label: 'Exchange query', tone: 'alert', means: 'the exchange asked about a price jump or a report' },
  { id: 'legal', label: 'Legal', tone: 'alert', means: 'regulators, court cases, licences' },
  { id: 'results', label: 'Results', tone: 'brass', means: 'board meetings and quarterly results' },
  { id: 'orders', label: 'Order win', tone: 'neutral', means: 'orders and contracts won' },
  { id: 'deals', label: 'Deal', tone: 'neutral', means: 'acquisitions, mergers, tie-ups' },
  { id: 'capital', label: 'Capital', tone: 'neutral', means: 'dividends, splits, buybacks, new shares' },
  { id: 'rating', label: 'Rating', tone: 'neutral', means: 'credit ratings on its debt' },
  { id: 'management', label: 'Management', tone: 'neutral', means: 'directors, executives or auditors changing' },
  { id: 'business', label: 'Business', tone: 'neutral', means: 'new capacity, products, monthly updates' },
];
const Side = ({ buy }: { buy: boolean }) => <Badge tone={buy ? 'gain' : 'loss'} icon={buy ? 'arrow-up' : 'arrow-down'}>{buy ? 'Bought' : 'Sold'}</Badge>;

export function FilingsPanel({ e, name }: { e: CompanyEvents; name: string }) {
  const counts = GROUPS.filter(g => e.counts[g.id]);
  const flags = (e.counts.warning ?? 0) + (e.counts.legal ?? 0);
  const ins = e.insiders;
  return (
    <div className="sp-side sp-side-even">
      <Card>
        <SectionHeader title={`What ${name} told the exchange`} sub={`Notable filings${e.since ? ` from ${day(e.since)}` : ''}${e.as_of ? ` to ${day(e.as_of)}` : ''}, newest first. Routine notices are left out; red flags never are.`} />
        {!e.announcements.length ? <EmptyState icon="document" title="Nothing notable in the past year" /> : (
          <ul className="nx-list sp-filings nx-alone">
            {e.announcements.map((a, i) => {
              const g = GROUPS.find(x => x.id === a.group);
              return (
                <li key={a.at + i}>
                  <div className="nx-row"><Badge tone={g?.tone} icon={g?.tone === 'alert' ? 'alert' : undefined}>{g?.label ?? a.group}</Badge><span className="nx-note">{day(a.at)}</span></div>
                  {a.link ? <a href={a.link} target="_blank" rel="noopener noreferrer">{a.title}<NewTab /></a> : <p>{a.title}</p>}
                </li>
              );
            })}
          </ul>
        )}
      </Card>
      <div className="nx-stack sp">
        <Card tone={e.counts.warning ? 'alert' : 'default'}>
          <SectionHeader title="The past year, counted" sub={flags ? 'Read the red flags and legal filings before anything else.' : `No red flags or legal filings${e.as_of ? ` up to ${day(e.as_of)}` : ''}.`} />
          {counts.length ? <Facts items={counts.map(g => ({ label: <span>{g.label}<small>{g.means}</small></span>, value: e.counts[g.id] }))} /> : null}
        </Card>
        <Card>
          <SectionHeader title="Insiders’ own trades" sub="Promoters, directors and key managers buying or selling on the market." />
          {!ins ? <p>None{e.insiders_until ? ` in the year to ${day(e.insiders_until)}` : ''}.</p> : (
            <>
              <Facts items={[{ label: `Bought, ${ins.buys} trade${ins.buys === 1 ? '' : 's'}`, value: fmtCrore(ins.bought_cr ?? 0) }, { label: `Sold, ${ins.sells} trade${ins.sells === 1 ? '' : 's'}`, value: fmtCrore(ins.sold_cr ?? 0) }]} />
              {e.insider_note ? <p>{e.insider_note}</p> : null}
              <ul className="nx-list sp-trades">{ins.trades.map((t, i) => <li key={t.date + t.person + i}><span><strong>{t.person}</strong><small>{t.role}, {day(t.date)}</small></span><span><strong className="nx-num">{fmtCrore(t.value_cr)}</strong><Side buy={t.side === 'buy'} /></span></li>)}</ul>
            </>
          )}
          <p className="nx-note">From disclosures under SEBI’s insider-trading rules{e.insiders_until ? `, to ${day(e.insiders_until)}` : ''}. Gifts, pledges and transfers within the family are left out.</p>
        </Card>
        {e.deals_since ? (
          <Card>
            <SectionHeader title="Large investors’ trades" sub="Over 0.5% of the company in a day (bulk), or ₹10 crore in one trade (block)." />
            {!e.deals?.length ? <p>None since {day(e.deals_since)}.</p> : (
              <ul className="nx-list sp-trades">{e.deals.map((d, i) => <li key={d.date + d.client + i}><span><strong>{d.client}</strong><small>{d.kind === 'block' ? 'Block' : 'Bulk'}, {day(d.date)}, {d.quantity.toLocaleString('en-IN')} shares at ₹{d.price.toLocaleString('en-IN')}</small></span><span><strong className="nx-num">{fmtCrore(d.value_cr)}</strong><Side buy={d.side === 'buy'} /></span></li>)}</ul>
            )}
            <p className="nx-note">Collected daily since {day(e.deals_since)}.</p>
          </Card>
        ) : null}
      </div>
    </div>
  );
}

const CHANGE: Record<string, { label: string; tone: BadgeTone; means: string }> = {
  changed: { label: 'Changed', tone: 'brass', means: 'the figures differ from last time' }, new: { label: 'New', tone: 'ink', means: 'not given last time' },
  repeated: { label: 'Repeated', tone: 'neutral', means: 'the same figures as last time' }, dropped: { label: 'Not repeated', tone: 'alert', means: 'given last time, not found this time' },
};

function Quote({ q, source }: { q: CallQuote; source: string }) {
  return <figure className="sp-quote"><blockquote>“{q.text}”</blockquote><figcaption>{q.topic ? `${sentence(q.topic)}, ` : ''}<a href={`${source}#page=${q.page}`} target="_blank" rel="noopener noreferrer">page {q.page}<NewTab /></a></figcaption></figure>;
}

export function CallPanel({ c, name }: { c: Concall; name: string }) {
  const changes = [...c.changes.filter(x => x.status !== 'repeated'), ...c.changes.filter(x => x.status === 'repeated')];
  return (
    <div className="nx-cols">
      <div className="nx-stack sp">
        <Card>
          <SectionHeader title="What it reported" sub={`On the call filed ${day(c.filed)}, in the company’s own words.`} />
          {c.highlights.length ? c.highlights.map((q, i) => <Quote key={i} q={q} source={c.source} />) : <p>No results with figures were found in the prepared remarks.</p>}
        </Card>
        <Card>
          <SectionHeader title="What management expects" sub="A hope, not a promise. Compare it with what they deliver over the next few quarters." />
          {c.guidance.length ? c.guidance.map((q, i) => <Quote key={i} q={q} source={c.source} />) : <p>No figures about the future on this call. Many companies don’t give any.</p>}
        </Card>
      </div>
      <div className="nx-stack sp">
        {c.previous_filed ? (
          <Card>
            <SectionHeader title="What changed since last time" sub={`Against the call filed ${day(c.previous_filed)}.`} />
            {!changes.length ? <p>Nothing on this call could be matched to the last one. Read both to compare.</p> : (
              <ul className="nx-list sp-filings nx-alone">
                {changes.map((x, i) => {
                  const s = CHANGE[x.status] ?? CHANGE.changed;
                  return (
                    <li key={i}>
                      <div className="nx-row"><Badge tone={s.tone} title={s.means}>{s.label}</Badge><strong>{sentence(x.topic)}</strong></div>
                      {x.before && x.status !== 'repeated' ? <div className="sp-before"><span>Before</span><p>“{x.before.text}” (page {x.before.page})</p></div> : null}
                      {x.now ? <Quote q={x.now} source={c.source} /> : null}
                    </li>
                  );
                })}
              </ul>
            )}
          </Card>
        ) : null}
        <p className="nx-note">Every line is quoted from the <a href={c.source} target="_blank" rel="noopener noreferrer">transcript {name} filed with NSE<NewTab /></a>. Rules pick them (sentences with figures from the company’s own speakers); StockSense writes none of it. Read the call for context.</p>
      </div>
    </div>
  );
}

export function PeersPanel({ stock, peers }: { stock: StockOut; peers: StockOut[] }) {
  const times = (v: number | null, d = 1) => (v === null ? '—' : `${fmtNum(v, d)}×`);
  return (
    <Card>
      <SectionHeader title={`The largest ${stock.sector_label ?? 'sector'} companies`} sub="Compare like with like: a P/E that is high for one sector is ordinary in another." />
      <Table flush caption="Sector peers" rows={[stock, ...peers.filter(p => p.symbol !== stock.symbol)]} rowKey={s => s.symbol} current={s => s.symbol === stock.symbol} columns={[
        { key: 'name', label: 'Company', sort: s => s.name, cell: s => <Link href={companyHref(s.symbol)}><strong>{s.name ?? s.symbol}</strong><small>{s.symbol}</small></Link> },
        { key: 'price', label: 'Price', num: true, cell: s => <Price value={s.price} /> },
        { key: 'chg', label: 'Change', num: true, sort: s => s.change_pct, cell: s => <Change pct={s.change_pct} /> },
        { key: 'cap', label: 'Market value', num: true, sort: s => s.market_cap, cell: s => fmtCrore(s.market_cap) },
        { key: 'pe', label: 'P/E', num: true, sort: s => careful(s, 'pe'), cell: s => <>{times(s.pe)}<OneOffMark stock={s} figure="pe" /></> },
        { key: 'roe', label: 'ROE', num: true, sort: s => careful(s, 'roe'), cell: s => <>{fmtPct(s.roe)}<OneOffMark stock={s} figure="roe" /></> },
        { key: 'de', label: 'Debt to equity', num: true, sort: s => s.de, cell: s => times(s.de, 2) },
        { key: 'score', label: 'Score', num: true, sort: s => s.score, cell: s => (s.score === null ? 'Not scored' : <span className="sp-peer-score">{s.score}<LevelBadge verdict={scoreVerdict(s.score)} /></span>) },
      ]} />
    </Card>
  );
}

export function NewsPanel({ items, name }: { items: CompanyHeadline[]; name: string }) {
  return (
    <Card>
      <SectionHeader title="Headlines" sub={`Recent stories that mention ${name}. StockSense doesn’t write or check them.`} />
      {!items.length ? <EmptyState icon="document" title="No recent headlines">Smaller companies can go weeks without any. Filings are the better source for them.</EmptyState> : (
        <ul className="nx-list sp-filings nx-alone">{items.map(n => <li key={n.link}><a href={n.link} target="_blank" rel="noopener noreferrer">{n.title}<NewTab /></a><p className="nx-note">{[n.source, timeAgo(n.published)].filter(Boolean).join(', ')}</p></li>)}</ul>
      )}
    </Card>
  );
}
