'use client';
// "About": what the site is for, that nobody pays to be shown, and two things only the owner can write.
import type { ReactNode } from 'react';
import { PATHS } from '@/lib/nav';
import { PageHeader } from '../shell/Shell';
import { ButtonLink } from '../ui/Button';
import { Card, SectionHeader } from '../ui/Card';
import { Gap } from '../ui/Gap';
import './site.css';

/** For the owner: write each answer between the quotes and the marked gap goes away (docs/launch-checklist.md, step 8). */
const MONEY: ReactNode = null;    // how StockSense makes money, or who pays its costs, in a sentence or two
const WHO: ReactNode = null;      // who runs it, and an address people can write to

export function AboutPage() {
  return (
    <div className="st nx-stack">
      <PageHeader title="About StockSense" sub="A place to learn how investing in India works before you do it with real money." />
      <Card aria-labelledby="about-for">
        <SectionHeader id="about-for" title="What it is for" />
        <div className="nx-stack nx-prose">
          <p>Many people buy their first share because of a message, a friend or a rising price. StockSense is for someone who would rather understand it first.</p>
          <p>You can learn the basics in short lessons, see what a company’s figures mean beside those of similar companies, plan for a goal with shares and mutual funds, and practise with virtual money.</p>
          <p>It explains and compares. It doesn’t tell you what to buy, and you can’t buy anything here. When we name companies or funds for your amount or goal, the page shows which checks they passed and what would remove them.</p>
          <p>StockSense isn’t a SEBI-registered adviser, and nothing here is advice about your own situation.</p>
        </div>
      </Card>
      <Card aria-labelledby="about-paid">
        <SectionHeader id="about-paid" title="Nobody pays to be shown" />
        <div className="nx-stack nx-prose">
          <p>No company, fund house or broker can pay to appear here, or to appear higher. Lists are ordered by a figure you can see, such as size, score or returns, or by an order the page explains.</p>
          <p>There are no adverts, and no links that earn us a commission.</p>
        </div>
      </Card>
      <Card aria-labelledby="about-money">
        <SectionHeader id="about-money" title="How it makes money" />
        <div className="nx-stack nx-prose">
          <p>Nothing here costs you anything, and there is no paid version.</p>
          <p>{MONEY ?? <Gap who="owner">how StockSense makes money, or who pays for running it.</Gap>}</p>
        </div>
      </Card>
      <Card aria-labelledby="about-who">
        <SectionHeader id="about-who" title="Who runs it" />
        <div className="nx-prose"><p>{WHO ?? <Gap who="owner">who runs StockSense, and how to write to them about a mistake or a question.</Gap>}</p></div>
      </Card>
      <Card aria-labelledby="about-trust">
        <SectionHeader id="about-trust" title="Should you trust it?" />
        <div className="nx-stack nx-prose">
          <p>Judge for yourself. We list where every kind of figure comes from, how old it can be, what we tested and couldn’t show, and what is missing.</p>
          <div className="nx-row nx-wrap"><ButtonLink href={PATHS.how}>See how it works</ButtonLink></div>
          <p>What you save stays in your browser. To show prices, the site asks our server about companies and funds by name, and never sends the amounts you hold.</p>
        </div>
      </Card>
    </div>
  );
}
