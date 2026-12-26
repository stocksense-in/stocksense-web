import type { ReactNode } from 'react';

/** A page that can't be shown: a wrong address, or something that broke. One frame for both looks, so it has no
 *  `data-shell` (app/next.css would hide it from people who chose the classic look). Every page carries this in case
 *  it breaks, so it is plain links and class names: the shared parts would add 10 kB to each. */
export function Stopped({ title, children, action }: { title: string; children: ReactNode; action?: ReactNode }) {
  return (
    <div className="nx">
      <main id="content" className="nx-main nx-stack">
        {/* eslint-disable-next-line @next/next/no-html-link-for-pages -- loads the site afresh, which is the point after a failure */}
        <p className="nx-alone"><a href="/" className="nx-text-link">StockSense</a></p>
        <section className="nx-card nx-card-pad">
          <div className="nx-stack">
            <h1>{title}</h1>
            <p>{children}</p>
            <div className="nx-state-actions">
              {action}
              <a href="/dashboard" className={`nx-btn nx-btn-${action ? 'secondary' : 'primary'}`}>Go to the home page</a>
              {/* eslint-disable-next-line @next/next/no-html-link-for-pages -- as above */}
              <a href="/course" className="nx-btn nx-btn-secondary">Open the course</a>
            </div>
          </div>
        </section>
      </main>
    </div>
  );
}
