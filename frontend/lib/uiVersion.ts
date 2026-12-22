// Which interface this browser shows: the new one or the classic one, and the new one's colour theme.
// Pure, tested in lib/uiVersion.test.ts; the store that saves the choice is lib/uiStore.ts.

export type UiVersion = 'classic' | 'next';
export type Theme = 'light' | 'dark' | 'system';

export const UI_KEY = 'stocksense.ui';
export const THEME_KEY = 'stocksense.theme';

export const UI_NAMES: Record<UiVersion, string> = { next: 'New look', classic: 'Classic look' };
export const THEMES: { id: Theme; label: string }[] = [
  { id: 'light', label: 'Light' }, { id: 'dark', label: 'Dark' }, { id: 'system', label: 'System' },
];

export const parseUi = (raw: string | null | undefined): UiVersion | null => (raw === 'classic' || raw === 'next' ? raw : null);
export const parseTheme = (raw: string | null | undefined): Theme => (raw === 'dark' || raw === 'system' ? raw : 'light');

/** What a first-time visitor gets: NEXT_PUBLIC_UI, or the new interface when it is unset. */
export function defaultUi(env: string | undefined = process.env.NEXT_PUBLIC_UI): UiVersion {
  return parseUi(env) ?? 'next';
}

export const resolveTheme = (t: Theme, systemDark: boolean): 'light' | 'dark' => (t === 'system' ? (systemDark ? 'dark' : 'light') : t);

/**
 * Runs in <head> before anything is painted. The server can't know the saved choice, so this puts it on
 * <html>; app/next.css then keeps a shell that doesn't match it hidden until React has swapped it.
 */
export function bootScript(fallback: UiVersion): string {
  return `(function(){var d=document.documentElement,u="${fallback}",t="light";try{var a=localStorage.getItem("${UI_KEY}");`
    + `if(a==="classic"||a==="next")u=a;t=localStorage.getItem("${THEME_KEY}")||t}catch(e){}`
    + `var k=t==="dark"||(t==="system"&&matchMedia("(prefers-color-scheme: dark)").matches);`
    + `d.setAttribute("data-ui",u);d.setAttribute("data-theme",k?"dark":"light")})()`;
}
