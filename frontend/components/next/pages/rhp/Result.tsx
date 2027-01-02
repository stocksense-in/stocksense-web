'use client';
// What one scan found: the count, then each warning with its page and quote in the open, most serious first.
import { useState, type Ref } from 'react';
import type { ScanFinding, ScanResult } from '@/lib/api';
import { byLevel, LEVEL, resultSentence, shortQuote } from '@/lib/prospectus';
import { Badge } from '../../ui/Badge';
import { Button } from '../../ui/Button';
import { Card } from '../../ui/Card';
import { Disclosure } from '../../ui/Disclosure';

const anchor = (id: string) => `warning-${id}`;

export function Result({ result, name, onAnother, heading }: { result: ScanResult; name: string; onAnother: () => void; heading: Ref<HTMLHeadingElement> }) {
  const { main, minor } = byLevel(result.findings);
  const nothing = !result.findings.length;
  return (
    <div className="nx-stack rp">
      <Card className="rp-answer">
        <p className="nx-note rp-file">{name}, {result.pages.toLocaleString('en-IN')} {result.pages === 1 ? 'page' : 'pages'}</p>
        <h2 ref={heading} tabIndex={-1}>{resultSentence(result)}</h2>
        <p className="nx-prose">{nothing ? 'That doesn’t prove the company is safe: read the Risk Factors section.' : 'Every company lists risks. What matters is how big they are for this one. Read the pages before deciding.'}</p>
        <p className="nx-note">This result isn’t saved. Print or copy it if you need it.</p>
        <Button size="sm" onClick={onAnother}>Check another</Button>
      </Card>
      <div className="rp-found" data-plain={main.length < 2 || undefined}>
        {main.length > 1 ? (
          <nav aria-label="Warnings" className="rp-contents">
            <ol>
              {main.map(f => <li key={f.id}><a href={`#${anchor(f.id)}`}>{f.title}</a><small>{LEVEL[f.severity] ?? LEVEL.medium}</small></li>)}
            </ol>
          </nav>
        ) : null}
        <div className="nx-stack">
          {main.length ? <h2 className="nx-sr">Warnings, most serious first</h2> : null}
          {main.map(f => <Card key={f.id} as="article" id={anchor(f.id)} tabIndex={-1} className="rp-warning"><Warning f={f} /></Card>)}
          {minor.length ? (
            <Card>
              <Disclosure summary={<h2 className="rp-sum">Minor points ({minor.length})</h2>}>
                <ul className="nx-list rp-minor">{minor.map(f => <li key={f.id}><Warning f={f} /></li>)}</ul>
              </Disclosure>
            </Card>
          ) : null}
          {result.unread?.length ? (
            <Card>
              <h2 className="rp-sum">Couldn’t be read ({result.unread.length})</h2>
              <p className="nx-prose">The program didn’t find the figures for these, so it can’t say either way. Look for them yourself.</p>
              <ul className="rp-clear">{result.unread.map(c => <li key={c.id}>{c.title}</li>)}</ul>
            </Card>
          ) : null}
          {result.clear.length ? (
            <Card>
              <Disclosure summary={<h2 className="rp-sum">Nothing to warn of ({result.clear.length})</h2>}>
                <ul className="rp-clear">{result.clear.map(c => <li key={c.id}>{c.title}{c.note ? `: ${c.note}` : ''}</li>)}</ul>
                <p className="nx-note">This means the program saw no sign of it. The risk can still be there.</p>
              </Disclosure>
            </Card>
          ) : null}
        </div>
      </div>
    </div>
  );
}

function Warning({ f }: { f: ScanFinding }) {
  return (
    <>
      <h3>{f.title}<Badge tone={f.severity === 'high' ? 'alert' : 'neutral'} icon={f.severity === 'low' ? undefined : 'alert'}>{LEVEL[f.severity] ?? LEVEL.medium}</Badge></h3>
      <p>{f.summary}</p>
      {f.evidence.slice(0, 3).map((e, i) => <Quote key={i} page={e.page} text={e.quote} />)}
      <Disclosure summary="Why it matters">{f.why}</Disclosure>
      {f.track_record ? <Disclosure summary="How past IPOs with this did">{f.track_record}</Disclosure> : null}
    </>
  );
}

function Quote({ page, text }: { page: number; text: string }) {
  const [all, setAll] = useState(false);
  const short = shortQuote(text);
  return (
    <blockquote>
      <strong>Page {page}:</strong> “{all || !short ? text : short}”
      {short ? <> <button type="button" className="nx-text-link" aria-expanded={all} onClick={() => setAll(a => !a)}>{all ? 'Show less' : 'Show all'}</button></> : null}
    </blockquote>
  );
}
