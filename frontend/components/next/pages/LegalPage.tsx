// The terms, the privacy policy and the disclaimer. Rendered on the server only, so that a public build that may not show
// them (app/terms and its neighbours answer "not found") doesn't carry their words to the browser either.
import { notFound } from 'next/navigation';
import { Fragment } from 'react';
import { LEGAL_DOCS, partsOf, STORED, type LegalId } from '@/lib/legal';
import { legalApproved } from '@/lib/seo';
import { PageHeader } from '../shell/Shell';
import { Card } from '../ui/Card';
import { Gap } from '../ui/Gap';
import { LegalFrame } from './LegalFrame';
import './site.css';

export function LegalPage({ id }: { id: LegalId }) {
  const approved = legalApproved();
  if (process.env.NODE_ENV === 'production' && !approved) notFound();
  const doc = LEGAL_DOCS.find(d => d.id === id)!;
  return (
    <LegalFrame>
      <div className="st nx-stack">
        <PageHeader title={doc.title} sub={doc.lead} />
        {approved ? null : (
          <Card tone="alert" role="note" aria-label="Draft">
            <p><strong>This is a draft. No lawyer has checked it, and it isn’t in force.</strong> It is shown only while the site is being built. The marked gaps are still to be filled in.</p>
          </Card>
        )}
        <Card>
          <div className="nx-stack st-legal" style={{ '--nx-gap': '28px' } as React.CSSProperties}>
            {doc.sections.map(s => (
              <section key={s.title}>
                <h2>{s.title}</h2>
                {s.clauses.map((c, i) => (
                  <Fragment key={c.text}>
                    <p>{partsOf(c.text).map((p, j) => ('who' in p ? <Gap key={j} who={p.who}>{p.need}</Gap> : p.text))}</p>
                    {s.stored && i === 0 ? <ul className="st-list st-stored">{STORED.map(x => <li key={x.key}>{x.what}</li>)}</ul> : null}
                  </Fragment>
                ))}
              </section>
            ))}
          </div>
        </Card>
      </div>
    </LegalFrame>
  );
}
