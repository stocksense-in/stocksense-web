'use client';
// Red herring prospectuses filed with SEBI in recent weeks, each read by the prospectus checker
// before the issue opens. Everything here comes from SEBI's public register (ipo-pipeline job).
import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { api, type IpoPipeline as Pipeline, type PipelineIssue } from '@/lib/api';
import { companyHref } from '@/lib/company';

const day = (s: string | null) => (s ? new Date(s + 'T00:00:00').toLocaleDateString('en-IN', { day: 'numeric', month: 'short' }) : '');

function Issue({ i }: { i: PipelineIssue }) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const high = i.flags.filter(f => f.severity === 'high').length;
  return (
    <div className="card" style={{ marginBottom: 8, padding: '12px 14px' }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', gap: 10, alignItems: 'baseline', flexWrap: 'wrap' }}>
        <div style={{ fontSize: 13, fontWeight: 700, color: 'var(--cream)' }}>
          {i.company}
          {i.symbol && (
            <button className="pill pill-g" style={{ fontSize: 8, marginLeft: 8, cursor: 'pointer', verticalAlign: 'middle' }}
              onClick={() => router.push(companyHref(i.symbol ?? ''))} title="It has listed: open its analysis">
              Listed · {i.symbol} →
            </button>
          )}
        </div>
        <div style={{ fontSize: 9.5, color: 'var(--cream-mute)', fontFamily: 'var(--f-mono)' }}>
          RHP {day(i.filed)}
          {i.price_band && <> · <a href={i.price_band_url ?? undefined} target="_blank" rel="noopener noreferrer" style={{ color: 'var(--gold)', textDecoration: 'none' }}>price band {day(i.price_band)} ↗</a></>}
          {' · '}<a href={i.url} target="_blank" rel="noopener noreferrer" style={{ color: 'var(--gold)', textDecoration: 'none' }} title="The red herring prospectus on SEBI's site">prospectus ↗</a>
        </div>
      </div>

      {i.pages === 0 ? (
        <div style={{ fontSize: 10.5, color: 'var(--cream-mute)', marginTop: 6 }}>Not read yet: the prospectus couldn&apos;t be fetched or read. The next daily run tries again.</div>
      ) : i.flags.length === 0 ? (
        <div style={{ fontSize: 10.5, color: 'var(--green)', marginTop: 6 }}>
          No serious flags in {i.clear + i.low} checks of {i.pages} pages{i.low ? ` (${i.low} minor)` : ''}.
        </div>
      ) : (
        <>
          <div style={{ display: 'flex', gap: 4, flexWrap: 'wrap', alignItems: 'center', marginTop: 8 }}>
            {i.flags.map(f => (
              <span key={f.id} className={f.severity === 'high' ? 'pill pill-r' : 'pill pill-gold'} style={{ fontSize: 8 }} title={f.summary}>{f.title}</span>
            ))}
            <button className="btn-ghost" style={{ fontSize: 9, padding: '2px 8px', marginLeft: 'auto' }} onClick={() => setOpen(o => !o)} aria-expanded={open}>
              {open ? 'Hide details' : 'What was found'}
            </button>
          </div>
          {open && (
            <div style={{ marginTop: 10, display: 'grid', gap: 8 }}>
              {i.flags.map(f => (
                <div key={f.id} style={{ fontSize: 10.5, lineHeight: 1.6, color: 'var(--cream-dim)', borderLeft: `2px solid ${f.severity === 'high' ? 'var(--red)' : 'var(--gold)'}`, paddingLeft: 10 }}>
                  <strong style={{ color: 'var(--cream)' }}>{f.title}.</strong> {f.summary}
                  {f.track_record && <div style={{ fontSize: 9.5, color: 'var(--cream-mute)', marginTop: 2 }}>{f.track_record}</div>}
                </div>
              ))}
              <div style={{ fontSize: 9, color: 'var(--cream-mute)' }}>
                {high ? `${high} high-severity, ` : ''}{i.flags.length - high} medium; {i.clear} checks found nothing. Page numbers and quotes: run the RHP scanner on the prospectus.
              </div>
            </div>
          )}
        </>
      )}
    </div>
  );
}

export function IpoPipeline() {
  const [doc, setDoc] = useState<Pipeline | null | undefined>(undefined);

  useEffect(() => {
    const ctl = new AbortController();
    api.pipeline(ctl.signal).then(d => { if (!ctl.signal.aborted) setDoc(d); });
    return () => ctl.abort();
  }, []);

  if (!doc || doc.issues.length === 0) return null;
  const coming = doc.issues.filter(i => !i.symbol);
  const listed = doc.issues.filter(i => i.symbol);
  return (
    <div style={{ marginTop: 16 }}>
      <div className="ct" style={{ marginBottom: 3 }}>Filed with SEBI · read before they open</div>
      <div style={{ fontSize: 11, color: 'var(--cream-dim)', marginBottom: 10, lineHeight: 1.6 }}>
        Mainboard companies that filed a red herring prospectus in the last {doc.window_days} days, newest first. An issue
        usually opens within a few weeks of filing, and a price-band filing means it&apos;s days away. Each prospectus has
        been read by the same checker as the RHP scanner.
      </div>
      {coming.map(i => <Issue key={i.company + i.filed} i={i} />)}
      {listed.length > 0 && (
        <>
          <div className="ct" style={{ margin: '14px 0 8px' }}>Filed in the same weeks, now listed · {listed.length}</div>
          {listed.map(i => <Issue key={i.company + i.filed} i={i} />)}
        </>
      )}
    </div>
  );
}
