'use client';
import { IosSteps } from '../pages/course/IosSteps';
import { Icon } from '../ui/Icon';
import { Segmented } from '../ui/Tabs';
import { install, useInstallWay } from '@/lib/installStore';
import { useTheme, useUiVersion } from '@/lib/uiStore';
import { THEMES } from '@/lib/uiVersion';
import { DeleteSaved } from './DeleteSaved';
import { KeepCopy } from './KeepCopy';

const THEME_ICON = { light: 'sun', dark: 'moon', system: 'monitor' } as const;

/** Theme, the way back to the classic look, and what is saved: a copy of it, and deleting it. Shown in the settings menu, a sheet on phones. */
export function DisplaySettings() {
  const [theme, setTheme] = useTheme();
  const [, setUi] = useUiVersion();
  const way = useInstallWay();
  return (
    <div className="nx-stack">
      <div className="nx-field">
        <span className="nx-label">Theme</span>
        <Segmented label="Theme" value={theme} onChange={setTheme} options={THEMES.map(t => ({ id: t.id, label: <><Icon name={THEME_ICON[t.id]} size={16} />{t.label}</> }))} />
      </div>
      {way === 'ask' ? (
        <button type="button" className="nx-switchback" onClick={() => void install()}>
          <Icon name="plus" />
          <span><strong>Put it on your home screen</strong><small>It opens like an app. The lessons work without a connection.</small></span>
        </button>
      ) : way === 'ios' ? <div className="nx-field"><span className="nx-label">On your home screen</span><IosSteps /></div> : null}
      <button type="button" className="nx-switchback" onClick={() => { setUi('classic'); window.scrollTo(0, 0); }}>
        <Icon name="swap" />
        <span><strong>Switch to the classic look</strong><small>The dark and gold design. You can switch back from its sidebar.</small></span>
      </button>
      <KeepCopy />
      <DeleteSaved />
    </div>
  );
}
