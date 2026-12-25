'use client';
import { Icon } from '../ui/Icon';
import { Segmented } from '../ui/Tabs';
import { useTheme, useUiVersion } from '@/lib/uiStore';
import { THEMES } from '@/lib/uiVersion';
import { DeleteSaved } from './DeleteSaved';

const THEME_ICON = { light: 'sun', dark: 'moon', system: 'monitor' } as const;

/** Theme, the way back to the classic look, and deleting what is saved. Shown in the settings menu, a sheet on phones. */
export function DisplaySettings() {
  const [theme, setTheme] = useTheme();
  const [, setUi] = useUiVersion();
  return (
    <div className="nx-stack">
      <div className="nx-field">
        <span className="nx-label">Theme</span>
        <Segmented label="Theme" value={theme} onChange={setTheme} options={THEMES.map(t => ({ id: t.id, label: <><Icon name={THEME_ICON[t.id]} size={16} />{t.label}</> }))} />
      </div>
      <button type="button" className="nx-switchback" onClick={() => { setUi('classic'); window.scrollTo(0, 0); }}>
        <Icon name="swap" />
        <span><strong>Switch to the classic look</strong><small>The dark and gold design. You can switch back from its sidebar.</small></span>
      </button>
      <DeleteSaved />
    </div>
  );
}
