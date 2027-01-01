'use client';
// Offers the home screen to somebody who checks tips often, and says what it can't do. Never on a first tip, never after a no.
import { declineInstall, install, useInstallWay } from '@/lib/installStore';
import { offlineOn } from '@/lib/offline';
import { mayOffer } from '@/lib/tipCount';
import { Button } from '../../ui/Button';
import { Card, SectionHeader } from '../../ui/Card';
import { toast } from '../../ui/Toast';
import { IosSteps } from '../course/IosSteps';

export function OnPhone({ before }: { before: number }) {
  const way = useInstallWay(true);
  if (!way || !mayOffer(before) || (way === 'ask' && !offlineOn())) return null;
  return (
    <Card aria-labelledby="tip-phone">
      <SectionHeader id="tip-phone" title="Do you get messages like this often?" />
      <div className="tp-phone">
        {way === 'ask' ? (
          <>
            <p>With StockSense on your phone’s home screen, tap Share on a message, choose StockSense, and it opens here, filled in. The message stays on your phone.</p>
            <p className="nx-note">Not every chat app has Share for a message. If yours only copies, open StockSense and tap “Paste” here.</p>
          </>
        ) : (
          <>
            <p>An iPhone doesn’t let websites into its Share list, so you’d still copy the message and tap “Paste” here. From the home screen you get here sooner: open StockSense, then Explore, then Tip check.</p>
            <IosSteps />
          </>
        )}
        <div className="nx-row">
          {way === 'ask' ? <Button size="sm" onClick={() => void install().then(yes => { if (yes) toast('Added. It can take a minute until StockSense is in the Share list'); })}>Add it</Button> : null}
          <Button size="sm" variant="quiet" onClick={declineInstall}>{way === 'ask' ? 'No, thanks' : 'Don’t show this again'}</Button>
        </div>
      </div>
    </Card>
  );
}
