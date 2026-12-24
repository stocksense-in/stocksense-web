import Link from 'next/link';
import type { ReactNode } from 'react';
import { SITE_NAME } from '@/lib/seo';
import { ButtonLink } from '../ui/Button';
import { Card } from '../ui/Card';

/** A page that can't be shown: a wrong address, or something that broke. One frame for both looks, so it has no
 *  `data-shell` (app/next.css would hide it from people who chose the classic look). */
export function Stopped({ title, children, action }: { title: string; children: ReactNode; action?: ReactNode }) {
  return (
    <div className="nx">
      <main id="content" className="nx-main">
        <p><Link href="/" className="nx-text-link">{SITE_NAME}</Link></p>
        <Card>
          <div className="nx-stack">
            <h1>{title}</h1>
            <p>{children}</p>
            <div className="nx-state-actions">
              {action}
              <ButtonLink href="/dashboard" variant={action ? 'secondary' : 'primary'}>Go to the home page</ButtonLink>
              <ButtonLink href="/course" variant="secondary">Open the course</ButtonLink>
            </div>
          </div>
        </Card>
      </main>
    </div>
  );
}
