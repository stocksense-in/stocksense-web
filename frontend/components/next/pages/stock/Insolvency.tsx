// The insolvency warning, in its three sizes: the banner on the company's page, a short notice for pages about your own
// companies, and a tag for lists. All words come from lib/insolvency.
import { Link } from '../../ui/Link';
import type { StockOut } from '@/lib/api';
import { companyHref } from '@/lib/company';
import { caseDay, caseWords, warns, type InsolvencyCase } from '@/lib/insolvency';
import { Badge } from '../../ui/Badge';
import { Card } from '../../ui/Card';
import { Icon } from '../../ui/Icon';
import '../insolvency.css';

function Filing({ c, name }: { c: InsolvencyCase; name: string }) {
  return (
    <p className="nx-note">Its filing of {caseDay(c.date)}{c.quote ? <>: “{c.quote}”</> : '.'}{' '}
      {c.link ? <a href={c.link} target="_blank" rel="noreferrer" className="nx-text-link">Open the filing<span className="nx-sr"> from {name}, in a new tab</span></a> : null}
    </p>
  );
}

export function InsolvencyBanner({ stock: s }: { stock: StockOut }) {
  const w = caseWords(s.insolvency);
  if (!w || !s.insolvency) return null;
  const loud = warns(s.insolvency);
  return (
    <Card tone={loud ? 'alert' : 'default'} aria-labelledby="case-title" className="sp-case">
      {loud ? <Icon name="alert" /> : <Icon name="info" />}
      <div>
        <h2 id="case-title">{w.head}</h2>
        <p>{w.text}</p>
        <Filing c={s.insolvency} name={s.name ?? s.symbol} />
      </div>
    </Card>
  );
}

/** For lists: nothing at all unless the case is open. */
export function InsolvencyTag({ stock }: { stock: Pick<StockOut, 'insolvency'> }) {
  return warns(stock.insolvency) ? <span className="sp-case-tag"><Badge tone="alert" icon="alert">{caseWords(stock.insolvency)!.tag}</Badge></span> : null;
}

/** One company's warning inside another card or sheet, such as before a practice order. */
export function InsolvencyWarning({ stock: s, link = false }: { stock: StockOut; link?: boolean }) {
  if (!warns(s.insolvency)) return null;
  const w = caseWords(s.insolvency)!;
  return (
    <div className="sp-case-warn">
      <Icon name="alert" />
      <div>
        <p><strong>{link ? <Link href={companyHref(s.symbol)}>{s.name ?? s.symbol}</Link> : null}{link ? `: ${w.tag.toLowerCase()}. ` : `${w.head}. `}</strong>{w.text}</p>
      </div>
    </div>
  );
}

/** The companies among yours with an open case, above everything else on the page. */
export function InsolvencyNotices({ stocks }: { stocks: (StockOut | null | undefined)[] }) {
  const open = stocks.filter((s): s is StockOut => !!s && warns(s.insolvency));
  if (!open.length) return null;
  return <Card tone="alert" aria-label="Companies in insolvency" className="nx-stack">{open.map(s => <InsolvencyWarning key={s.symbol} stock={s} link />)}</Card>;
}
