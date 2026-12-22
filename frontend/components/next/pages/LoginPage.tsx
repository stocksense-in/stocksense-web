'use client';
// There is nothing to sign in to until accounts arrive (M4.4), so this says so and shows no form.
import { PATHS } from '@/lib/nav';
import { PageHeader, Shell } from '../shell/Shell';
import { ButtonLink } from '../ui/Button';
import { Card } from '../ui/Card';

export function LoginPage() {
  return (
    <Shell>
      <PageHeader title="You don’t need an account" sub="Accounts aren’t open yet, and everything works without one." />
      <Card style={{ maxWidth: 640 }}>
        <div className="nx-stack">
          <p>Your lessons, goals, profile, watchlist, holdings and practice trades are saved in this browser, on this device.</p>
          <p>Clearing this site’s data in your browser deletes them, and they won’t show up on another device.</p>
          <div className="nx-row nx-wrap"><ButtonLink href={PATHS.dashboard} variant="primary">Go to Home</ButtonLink><ButtonLink href={PATHS.course}>Start learning</ButtonLink></div>
        </div>
      </Card>
    </Shell>
  );
}
