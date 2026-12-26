'use client';
// One metric on a page of its own: what it is, a sum in small numbers, what is usual, when it misleads and what to read beside
// it. The words are in lib/metricPages.ts and the server writes them into the page, with the usual figures that aren't prices.
import { metricHref } from '@/lib/addresses';
import { companyHref, DEFAULT_SYMBOL } from '@/lib/company';
import { METRIC_CONTENT, METRIC_KEYS } from '@/lib/metricContent';
import { METRIC_PAGES } from '@/lib/metricPages';
import { PATHS } from '@/lib/nav';
import type { MetricKey } from '@/lib/types';
import { PageHeader } from '../../shell/Shell';
import { ButtonLink } from '../../ui/Button';
import { Card, SectionHeader } from '../../ui/Card';
import { Link } from '../../ui/Link';
import { LessonLink } from '../course/LessonLink';
import { Usual } from './Usual';

export function MetricView({ k }: { k: MetricKey }) {
  const p = METRIC_PAGES[k];
  return (
    <>
      <PageHeader title={p.title} crumbs={[{ label: 'Metrics', href: PATHS.learn }, { label: p.name }]} />
      <div className="mp">
        <div className="nx-stack mp-main">
          <Card tone="brass" as="div" className="mp-short">
            <p><strong>What it is.</strong> {p.what}</p>
            <p><strong>What is good?</strong> {p.answer}</p>
          </Card>

          <Card aria-labelledby="mp-sum">
            <SectionHeader id="mp-sum" title="The sum, in small numbers" sub="A made-up company." />
            <dl className="mp-sum">
              {p.sum.lines.map(l => <div key={l.label}><dt>{l.label}</dt><dd className="nx-num">{l.value}</dd></div>)}
              <div><dt>{p.sum.result.label}</dt><dd className="nx-num">{p.sum.result.value}</dd></div>
            </dl>
            <p className="nx-prose">{p.sum.then}</p>
          </Card>

          <Usual k={k} />

          <Card aria-labelledby="mp-wrong">
            <SectionHeader id="mp-wrong" title="When it misleads" />
            <dl className="mp-wrong">{p.misleads.map(m => <div key={m.title}><dt>{m.title}</dt><dd>{m.text}</dd></div>)}</dl>
          </Card>

          <Card aria-labelledby="mp-beside">
            <SectionHeader id="mp-beside" title="What to read beside it" />
            <ul className="mp-beside nx-alone">{p.beside.map(b => <li key={b.k}><Link className="nx-text-link" href={metricHref(b.k)}>{METRIC_PAGES[b.k].name}</Link><span>{b.text}</span></li>)}</ul>
          </Card>
        </div>

        <aside className="nx-stack mp-side">
          <Card as="div">
            <h2 className="mp-h">See it on a real company</h2>
            <p className="mp-seen">{p.seen.text}</p>
            <ButtonLink size="sm" href={companyHref(DEFAULT_SYMBOL, p.seen.tab)} iconEnd="arrow-right">Open Infosys as an example</ButtonLink>
            <LessonLink id={p.lesson} ask="New to this? Read" />
          </Card>
          <Card as="div">
            <h2 className="mp-h">The six numbers</h2>
            <Six now={k} />
          </Card>
          <p className="nx-note">No figure here is a reason to buy or sell. It is one question answered about a company, out of several.</p>
        </aside>
      </div>
    </>
  );
}

const Six = ({ now }: { now?: MetricKey }) => (
  <ul className="mp-six">
    {METRIC_KEYS.map(x => <li key={x}><Link href={metricHref(x)} aria-current={x === now ? 'page' : undefined}>{METRIC_CONTENT[x].question}<small>{METRIC_PAGES[x].name}</small></Link></li>)}
  </ul>
);

/** The address named a number we don't explain. */
export const NoSuchMetric = () => (
  <>
    <PageHeader title="We don’t have a page on that number" sub="The link may be old or mistyped. These are the six we explain." crumbs={[{ label: 'Metrics', href: PATHS.learn }]} />
    <Card aria-label="The six numbers"><Six /></Card>
  </>
);
