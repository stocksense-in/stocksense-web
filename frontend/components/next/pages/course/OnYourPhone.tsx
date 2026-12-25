'use client';
import { declineInstall, install, useInstallWay } from '@/lib/installStore';
import { useLessonsKept } from '@/lib/offlineStore';
import { Button } from '../../ui/Button';
import { IosSteps } from './IosSteps';
import { useCourseText } from './language';

/** Offers the home screen under a finished lesson: once it is true that the lessons work offline, and never after a no. */
export function OnYourPhone() {
  const way = useInstallWay(true), kept = useLessonsKept(), { t } = useCourseText();
  if (!way || !kept) return null;
  return (
    <div className="cp-phone">
      <h3>{t('Keep the lessons on your home screen?')}</h3>
      {way === 'ios' ? <IosSteps t={t} /> : <p className="nx-note">{t('StockSense then opens like an app. The lessons, the crash and the order rehearsal work without a connection.')}</p>}
      <div className="nx-row">
        {way === 'ask' ? <Button size="sm" onClick={() => void install()}>{t('Add it')}</Button> : null}
        <Button size="sm" variant="quiet" onClick={declineInstall}>{way === 'ask' ? t('No, thanks') : t('Don’t show this again')}</Button>
      </div>
    </div>
  );
}
