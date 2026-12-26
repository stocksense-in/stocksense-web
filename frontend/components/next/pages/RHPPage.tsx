'use client';
import Link from 'next/link';
import { useEffect, useRef, useState } from 'react';
import { api, scanProspectus, type IpoPipeline, type ScanResult } from '@/lib/api';
import { companyKey, foundIn, fullName, ipoHref } from '@/lib/ipo';
import { PATHS } from '@/lib/nav';
import { fileProblem, MAX_MB, scanProblem } from '@/lib/prospectus';
import { PageHeader } from '../shell/Shell';
import { Button, ButtonLink } from '../ui/Button';
import { Card, SectionHeader } from '../ui/Card';
import { Disclosure } from '../ui/Disclosure';
import { Icon } from '../ui/Icon';
import { EmptyState, ErrorState, SkeletonRows } from '../ui/State';
import { Result } from './rhp/Result';
import { useLoaded } from './ipo/useLoaded';
import './rhp.css';

type View = { at: 'start'; note?: string } | { at: 'reading'; file: File } | { at: 'done'; file: File; result: ScanResult } | { at: 'failed'; file: File; text: string; retry: boolean; offline?: boolean };

const LEAVE = 'The prospectus is still being read. Leave this page and stop?';

/** Asks before the page is left while a scan runs: closing the tab, or following a link inside the site. */
function useStayWhile(busy: boolean) {
  useEffect(() => {
    if (!busy) return;
    const unload = (e: BeforeUnloadEvent) => e.preventDefault();
    const click = (e: MouseEvent) => {
      const a = (e.target as Element).closest?.('a[href]');
      if (!a || a.getAttribute('target') === '_blank' || a.getAttribute('href')?.startsWith('#') || e.ctrlKey || e.metaKey || e.shiftKey) return;
      if (!window.confirm(LEAVE)) { e.preventDefault(); e.stopPropagation(); }
    };
    window.addEventListener('beforeunload', unload);
    document.addEventListener('click', click, true);
    return () => { window.removeEventListener('beforeunload', unload); document.removeEventListener('click', click, true); };
  }, [busy]);
}

export function RHPPage() {
  const [view, setView] = useState<View>({ at: 'start' });
  const [over, setOver] = useState(false);
  const [pipeline, retryPipeline] = useLoaded(api.pipeline);
  const [rules, retryRules] = useLoaded(api.prospectusRules);
  const input = useRef<HTMLInputElement>(null);
  const running = useRef<AbortController | null>(null);
  const heading = useRef<HTMLHeadingElement>(null);
  const choose = useRef<HTMLButtonElement>(null);
  const reading = view.at === 'reading';

  useStayWhile(reading);
  useEffect(() => () => running.current?.abort(), []); // leaving stops the upload
  useEffect(() => { if (view.at === 'done') heading.current?.focus(); }, [view.at]);

  const scan = async (file: File) => {
    const problem = fileProblem(file);
    if (problem) { setView({ at: 'failed', file, text: problem, retry: false }); return; }
    const ctl = new AbortController();
    running.current = ctl;
    setView({ at: 'reading', file });
    const out = await scanProspectus(file, ctl.signal);
    if (ctl.signal.aborted) return;
    if ('result' in out) setView({ at: 'done', file, result: out.result });
    else { const p = scanProblem(out.error); setView({ at: 'failed', file, text: p.text, offline: p.offline, retry: p.offline || /busy/i.test(out.error) }); }
  };
  const backToStart = (note?: string) => {
    running.current?.abort();
    setView({ at: 'start', note });
    setTimeout(() => choose.current?.focus());
  };

  return (
    <>
      <PageHeader title="Check a prospectus" sub="We read every page and show the warning signs, with page numbers." />
      <p className="nx-sr" role="status">{reading ? `Reading ${view.file.name}` : view.at === 'done' ? 'Finished reading' : view.at === 'start' ? view.note : ''}</p>
      {view.at === 'done' ? <Result result={view.result} name={view.file.name} onAnother={() => backToStart()} heading={heading} /> : (
        <div className="nx-stack rp">
          <div className="rp-split">
            <Card className="rp-drop" data-over={over || undefined}
              onDragOver={e => { e.preventDefault(); if (!reading) setOver(true); }}
              onDragLeave={e => { if (!e.currentTarget.contains(e.relatedTarget as Node)) setOver(false); }}
              onDrop={e => { e.preventDefault(); setOver(false); const f = e.dataTransfer.files?.[0]; if (f && !reading) scan(f); }}>
              <input ref={input} type="file" accept="application/pdf,.pdf" className="nx-sr" tabIndex={-1} aria-label="Prospectus PDF"
                onChange={e => { const f = e.target.files?.[0]; e.target.value = ''; if (f) scan(f); }} />
              {reading ? (
                <>
                  <h2 className="rp-name">Reading {view.file.name}</h2>
                  <p className="nx-prose">A long document can take a minute or two. Keep this page open.</p>
                  <div className="rp-wait" role="progressbar" aria-label={`Reading ${view.file.name}`}><span /></div>
                  <Button onClick={() => backToStart('Cancelled. Nothing was kept.')}>Cancel</Button>
                </>
              ) : (
                <>
                  {view.at === 'failed' ? (
                    <div className="rp-failed" role="alert"><Icon name="alert" /><div><p>{view.text}{view.offline && pipeline ? ' You can still see the ones we’ve already read.' : ''}</p>{view.retry ? <Button size="sm" onClick={() => scan(view.file)}>Try again</Button> : null}</div></div>
                  ) : view.note ? <p className="nx-prose">{view.note}</p> : null}
                  <Button ref={choose} variant="primary" icon="document" onClick={() => input.current?.click()}>Choose a PDF</Button>
                  <p className="nx-note"><span className="rp-dropword">Or drop it here. </span>Up to {MAX_MB} MB. We don’t keep the file.</p>
                  <Disclosure summary="Where do I find one?">
                    <p>A prospectus (called a DRHP or RHP) is the document a company must publish before an IPO. They’re on SEBI’s site under Filings, then Public issues, and on NSE’s IPO pages.</p>
                  </Disclosure>
                </>
              )}
            </Card>
            <AlreadyChecked pipeline={pipeline} retry={retryPipeline} />
          </div>
          <Card>
            <Disclosure summary={<h2 className="rp-sum">What we look for{rules?.length ? ` (${rules.length})` : ''}</h2>}>
              {rules === undefined ? <SkeletonRows rows={5} what="the list of checks" />
                : rules === null ? <ErrorState title="The list of checks didn’t load" onRetry={retryRules} />
                : (
                  <ul className="nx-list rp-rules">
                    {rules.map(r => <li key={r.id}><h3>{r.title}</h3><p>{r.why}</p>{r.track_record ? <Disclosure summary="How past IPOs with this did">{r.track_record}</Disclosure> : null}</li>)}
                  </ul>
                )}
            </Disclosure>
          </Card>
        </div>
      )}
    </>
  );
}

function AlreadyChecked({ pipeline, retry }: { pipeline: IpoPipeline | null | undefined; retry: () => void }) {
  const read = (pipeline?.issues ?? []).filter(i => i.pages > 0).slice(0, 5); // newest first already
  return (
    <Card>
      <SectionHeader title="Already checked for you" />
      {pipeline === undefined ? <SkeletonRows rows={5} what="prospectuses already checked" />
        : pipeline === null ? <ErrorState title="We couldn’t load the ones already checked" onRetry={retry}>Check your connection and try again.</ErrorState>
        : !read.length ? <EmptyState icon="document" title="None in the last few weeks">New prospectuses are read as companies file them.</EmptyState>
        : (
          <>
            <ul className="nx-list">
              {read.map(i => {
                const f = foundIn(i);
                return (
                  <li key={i.url}>
                    <Link href={ipoHref(companyKey(i.company))} className="rp-row">
                      <span className="rp-two">{fullName(i.company)}</span>
                      <span className="rp-check" data-state={f.state}><Icon name={f.state === 'flags' ? 'alert' : 'check'} size={16} />{f.text}</span>
                    </Link>
                  </li>
                );
              })}
            </ul>
            <ButtonLink href={PATHS.ipo} variant="quiet" size="sm" className="rp-all">See all IPOs</ButtonLink>
          </>
        )}
    </Card>
  );
}
