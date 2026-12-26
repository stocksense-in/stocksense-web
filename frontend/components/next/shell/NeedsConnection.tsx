'use client';
import { useEffect } from 'react';
import { PATHS } from '@/lib/nav';
import { OFFLINE_FALLBACK } from '@/lib/offline';

/** The worker shows this under the address that was asked for, so loading it again tries that page. */
const again = () => { if (window.location.pathname === OFFLINE_FALLBACK) window.location.assign(PATHS.dashboard); else window.location.reload(); };

/** In place of a page that can't be had without a connection. Like Stopped, it stands in both looks and is plain links,
 *  each of which loads its page from what is kept. */
export function NeedsConnection() {
  useEffect(() => {
    window.addEventListener('online', again);
    return () => window.removeEventListener('online', again);
  }, []);
  return (
    <div className="nx">
      <main id="content" className="nx-main nx-stack">
        <p><strong>StockSense</strong></p>
        <section className="nx-card nx-card-pad">
          <div className="nx-stack">
            <h1>This page needs a connection</h1>
            <p>Prices, scores and fund figures change, so we don’t keep old ones on your device to show you later. What you saved in this browser is still there.</p>
            <div className="nx-state-actions">
              <button type="button" className="nx-btn nx-btn-primary" onClick={again}>Try again</button>
              <button type="button" className="nx-btn nx-btn-secondary" onClick={() => window.history.back()}>Go back</button>
            </div>
          </div>
        </section>
        <section className="nx-card nx-card-pad" aria-labelledby="works">
          <div className="nx-stack">
            <h2 id="works">These work without one</h2>
            {/* A connection that comes back as someone leaves must not load this page again and take them back to it. */}
            <ul className="nx-list" onClick={() => window.removeEventListener('online', again)}>
              <li><a className="nx-item" href={PATHS.course}><span className="nx-text-link">The lessons of both courses, with their quizzes</span></a></li>
              <li><a className="nx-item" href={PATHS.crash}><span className="nx-text-link">Live through a crash, one decision at a time</span></a></li>
              <li><a className="nx-item" href={PATHS.order}><span className="nx-text-link">Rehearse your first real order</span></a></li>
            </ul>
          </div>
        </section>
      </main>
    </div>
  );
}
