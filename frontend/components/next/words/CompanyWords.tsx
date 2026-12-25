// "Infosys in plain words": what a company filed, answered as questions. Drawn on the server, so it is there for people whose
// phone is slow and for search engines, and it stays under the page once that has loaded.
import { Fragment } from 'react';
import { companyHref } from '@/lib/company';
import { day, measures, parts, shortName, lastHolders, type CompanyFacts } from '@/lib/companyWords';
import { caseWords, type InsolvencyCase } from '@/lib/insolvency';
import { PATHS } from '@/lib/nav';
import { Card, SectionHeader } from '../ui/Card';
import { Disclosure } from '../ui/Disclosure';
import { Link } from '../ui/Link';
import { LessonLink } from '../pages/course/LessonLink';
import '../pages/words.css';

export function CompanyWords({ facts: c, insolvency, similar }: { facts: CompanyFacts; insolvency: InsolvencyCase | null; similar: { symbol: string; name: string | null }[] }) {
  const name = shortName(c.name, c.symbol), warning = caseWords(insolvency), figures = measures(c), to = c.results?.quarters.at(-1)?.period_end, held = lastHolders(c)?.quarter_end;
  return (
    <Card aria-labelledby="words" className="ww">
      <SectionHeader id="words" title={`${name} in plain words`} sub="Four questions to ask about any company, mostly from its own filings. No share prices here: they are above." />
      {warning ? <div className="ww-warn"><h3>{warning.head}</h3><p>{warning.text}</p></div> : null}
      <div className="ww-parts">
        {parts(c).map(p => <section key={p.id}><h3>{p.title}</h3>{p.text.map(t => <p key={t}>{t}</p>)}</section>)}
        {c.results ? null : <p>We have no results filed by {name} that we can read yet, so we can’t say whether it makes money. That can happen with a company that listed recently.</p>}
      </div>
      {/* The page above shows the same measures, so here they are folded. They stay in the HTML. */}
      <Disclosure summary="What its score is made of">
        <div className="ww-score">
        <p>The StockSense score puts up to six figures of a company beside those of similar ones: what its shares cost for each rupee of profit (P/E), its return on equity, debt, profit margin, growth in sales, and how much its
          promoters own. It describes the business as it is. When we tested past scores, we couldn’t show that they tell how a share will do. <Link href={PATHS.how} className="nx-text-link">How it works</Link></p>
        {figures.length ? (
          <dl className="ww-figures">
            {figures.map(m => <div key={m.label}><dt>{m.label}<small>{m.means}</small></dt><dd><strong className="nx-num">{m.value}</strong>{m.place ? <small>{m.place}</small> : null}</dd></div>)}
          </dl>
        ) : null}
        </div>
      </Disclosure>
      {similar.length ? <p>Similar companies: {similar.map((s, i) => <Fragment key={s.symbol}>{i ? ', ' : ''}<Link href={companyHref(s.symbol)} className="nx-text-link">{shortName(s.name, s.symbol)}</Link></Fragment>)}.</p> : null}
      <LessonLink id="reading" ask="New to this? Start with" />
      <p className="nx-note">From filings with NSE{to ? `: ${c.results!.basis === 'consolidated' ? 'results of the whole group' : 'the company’s own results'} to ${day(to)}` : ''}{held ? `${to ? ', ' : ': '}shareholding on ${day(held)}` : ''}.{c.results?.metrics.debt_equity != null ? ' The debt figure is from Yahoo Finance.' : ''} Put into words by
        fixed rules, not by a person. It is for learning, not a reason to buy or sell.</p>
    </Card>
  );
}
