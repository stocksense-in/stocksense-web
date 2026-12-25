'use client';
// The saved interface and theme (rules in lib/uiVersion.ts), in step across components and tabs the
// same way as the watchlist. The choice also lives on <html>, where app/next.css reads it.
import { useCallback, useSyncExternalStore } from 'react';
import { defaultUi, parseTheme, parseUi, resolveTheme, THEME_KEY, UI_KEY, type Theme, type UiVersion } from './uiVersion';

const EVENT = 'stocksense:ui';
const DEFAULT = defaultUi();
// Choices made while storage is blocked last for this page view.
const memory: Record<string, string | undefined> = {};

function read(key: string): string | null {
  if (memory[key] !== undefined) return memory[key] ?? null;
  try { return localStorage.getItem(key); } catch { return null; }
}

const ui = (): UiVersion => parseUi(read(UI_KEY)) ?? DEFAULT;
const theme = (): Theme => parseTheme(read(THEME_KEY));
const systemDark = () => window.matchMedia('(prefers-color-scheme: dark)').matches;

function apply() {
  const d = document.documentElement;
  d.setAttribute('data-ui', ui());
  d.setAttribute('data-theme', resolveTheme(theme(), systemDark()));
}

function write(key: string, value: string) {
  try { localStorage.setItem(key, value); memory[key] = undefined; } catch { memory[key] = value; }
  apply();
  window.dispatchEvent(new Event(EVENT));
}

function subscribe(onChange: () => void) {
  // A page that answers 404 is drawn afresh in the browser, <html> included, and the head script doesn't run again: its
  // attributes are then the server's, which hid everything from people who chose the classic look, and lost the dark theme.
  apply();
  const changed = () => { apply(); onChange(); };
  const mq = window.matchMedia('(prefers-color-scheme: dark)');
  window.addEventListener('storage', changed);
  window.addEventListener(EVENT, onChange);
  mq.addEventListener('change', changed);
  return () => {
    window.removeEventListener('storage', changed);
    window.removeEventListener(EVENT, onChange);
    mq.removeEventListener('change', changed);
  };
}

/** The interface to show, and a setter. On the server (and while hydrating) it is the default. */
export function useUiVersion(): [UiVersion, (v: UiVersion) => void] {
  const v = useSyncExternalStore(subscribe, ui, () => DEFAULT);
  return [v, useCallback((x: UiVersion) => write(UI_KEY, x), [])];
}

export function useTheme(): [Theme, (t: Theme) => void] {
  const t = useSyncExternalStore(subscribe, theme, () => 'light' as Theme);
  return [t, useCallback((x: Theme) => write(THEME_KEY, x), [])];
}
