'use client';
import { declineInstall, install, useInstallWay } from '@/lib/installStore';
import { useLessonsKept } from '@/lib/offlineStore';
import { IosSteps } from '../../shell/IosSteps';
import { Button } from '../../ui/Button';

/** Offers the home screen under a finished lesson: once it is true that the lessons work offline, and never after a no. */
export function OnYourPhone() {
  const way = useInstallWay(true), kept = useLessonsKept();
  if (!way || !kept) return null;
  return (
    <div className="cp-phone">
      <h3>Keep the lessons on your home screen?</h3>
      {way === 'ios' ? <IosSteps /> : <p className="nx-note">StockSense then opens like an app. The lessons, the crash and the order rehearsal work without a connection.</p>}
      <div className="nx-row">
        {way === 'ask' ? <Button size="sm" onClick={() => void install()}>Add it</Button> : null}
        <Button size="sm" variant="quiet" onClick={declineInstall}>{way === 'ask' ? 'No, thanks' : 'Don’t show this again'}</Button>
      </div>
    </div>
  );
}
