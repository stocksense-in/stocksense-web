// NSE's extra-watch lists in their sizes: the notice on the company's page, a tag for lists, a warning before an order,
// and the note on lists that leave such shares out. All words come from lib/extraWatch.
import { Link } from '../../ui/Link';
import type { StockOut } from '@/lib/api';
import { companyHref } from '@/lib/company';
import { leftOutLine, listHref, watchDay, watched, watchWords } from '@/lib/extraWatch';
import { warns } from '@/lib/insolvency';
import { LessonLink } from '../course/LessonLink';
import { Badge } from '../../ui/Badge';
import { Card } from '../../ui/Card';
import { Disclosure } from '../../ui/Disclosure';
import { Icon } from '../../ui/Icon';
import '../extraWatch.css';

const Out = ({ href, children, where }: { href: string; children: string; where: string }) => (
  <a href={href} target="_blank" rel="noreferrer" className="nx-text-link">{children}<span className="nx-sr"> {where}, in a new tab</span></a>
);

/** `lesson`: false where the page has its own way to the lessons. */
export function WatchBanner({ stock: s, lesson = true }: { stock: Pick<StockOut, 'watch'>; lesson?: boolean }) {
  const w = watchWords(s.watch);
  if (!w || !s.watch) return null;
  const loud = s.watch.level === 'stop' || s.watch.notice?.kind === 'suspension';
  return (
    <Card tone={loud ? 'alert' : 'brass'} aria-labelledby="watch-title" className={`sp-watch${loud ? ' sp-watch-loud' : ''}`}>
      <Icon name={loud ? 'alert' : 'eye'} />
      <div>
        <h2 id="watch-title">{w.head}</h2>
        <h3 className="nx-sr">What it means for buying and selling</h3>
        <ul>{w.means.map(m => <li key={m}>{m}</li>)}</ul>
        {w.why.map(t => <p key={t} className="nx-note">{t}</p>)}
        <p className="nx-note">
          {w.names.length ? <>NSE’s name for it: {w.names.join('; ')}. </> : null}
          By NSE’s file of {watchDay(s.watch.as_of)}, which holds from the next trading day.{s.watch.lists.length && s.watch.series !== 'BZ' ? ' Being listed doesn’t mean the company did something wrong.' : ''}{' '}
          <Out href={listHref(s.watch)} where="on NSE’s website">What NSE says</Out>
          {s.watch.notice ? <> · <Out href={s.watch.notice.link} where="on NSE’s website">Read NSE’s notice</Out></> : null}
        </p>
        {lesson ? <LessonLink id="small-companies" ask="Why shares like this are harder to sell:" /> : null}
      </div>
    </Card>
  );
}

/** For lists. Beside an insolvency tag only when trading itself has stopped or is weekly: one warning is enough. */
export function WatchTag({ stock: s }: { stock: Pick<StockOut, 'watch' | 'insolvency'> }) {
  const w = watchWords(s.watch);
  if (!w || (warns(s.insolvency) && s.watch?.level !== 'stop')) return null;
  return <span className="sp-watch-tag"><Badge tone={s.watch?.level === 'stop' ? 'alert' : 'brass'} icon={s.watch?.level === 'stop' ? 'alert' : 'eye'}>{w.tag}</Badge></span>;
}

/** Before a practice order. Practice doesn't copy these limits, so it says what a real order would meet. */
export function WatchWarning({ stock: s }: { stock: StockOut }) {
  const w = watchWords(s.watch);
  if (!w || !s.watch) return null;
  return (
    <div className={`sp-watch-warn${s.watch.level === 'stop' ? ' sp-watch-loud' : ''}`}>
      <Icon name={s.watch.level === 'stop' ? 'alert' : 'eye'} />
      <div>
        <p><strong>{w.head}.</strong> {w.short}</p>
        {w.means.length > 1 ? <Disclosure summary="What else changes"><ul>{w.means.slice(1).map(m => <li key={m}>{m}</li>)}</ul></Disclosure> : null}
        <p className="nx-note">Practice doesn’t copy these limits. By NSE’s file of {watchDay(s.watch.as_of)}.</p>
      </div>
    </div>
  );
}

const NAMED = 8;

/** Under a list that suggests companies: how many passed and were left out, and which. */
export function LeftOut({ asOf, stocks }: { asOf: string | null; stocks: StockOut[] }) {
  const out = stocks.filter(s => watched(s.watch));
  return (
    <p className="nx-note">
      {leftOutLine(asOf, asOf ? out.length : 0)}
      {asOf && out.length ? <> {out.slice(0, NAMED).map((s, i) => <span key={s.symbol}>{i ? ', ' : ''}<Link href={companyHref(s.symbol)} className="nx-text-link">{s.name ?? s.symbol}</Link></span>)}{out.length > NAMED ? ` and ${out.length - NAMED} more` : ''}.</> : null}
    </p>
  );
}
