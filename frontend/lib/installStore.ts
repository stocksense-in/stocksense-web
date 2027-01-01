'use client';
// Whether this browser can put StockSense on the home screen, and the answer someone gave (rules in lib/install.ts).
import { useSyncExternalStore } from 'react';
import { INSTALL_EVENT, INSTALL_KEY, installWay, type InstallWay } from './install';

interface InstallPrompt extends Event { prompt: () => Promise<unknown>; userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }> }
declare global { interface Window { __install?: InstallPrompt | null } }

let refused = false; // for this page view, when the browser doesn't save
const tell = () => window.dispatchEvent(new Event(INSTALL_EVENT));
const saidNo = (): boolean => { try { return refused || localStorage.getItem(INSTALL_KEY) === 'no'; } catch { return refused; } };

const way = (): InstallWay => installWay({
  caught: !!window.__install,
  installed: window.matchMedia('(display-mode: standalone)').matches || (navigator as { standalone?: boolean }).standalone === true,
  ua: navigator.userAgent, touchPoints: navigator.maxTouchPoints,
});

function subscribe(onChange: () => void) {
  const done = () => { window.__install = null; onChange(); };
  window.addEventListener(INSTALL_EVENT, onChange);
  window.addEventListener('storage', onChange);
  window.addEventListener('appinstalled', done);
  return () => {
    window.removeEventListener(INSTALL_EVENT, onChange);
    window.removeEventListener('storage', onChange);
    window.removeEventListener('appinstalled', done);
  };
}

export function declineInstall() {
  refused = true;
  try { localStorage.setItem(INSTALL_KEY, 'no'); } catch { /* remembered until the page is left */ }
  tell();
}

/** Shows the browser's own dialog, and gives whether they said yes. It can be shown once, and "no" there is a no here. */
export async function install(): Promise<boolean> {
  const offer = window.__install;
  if (!offer) return false;
  await offer.prompt();
  const { outcome } = await offer.userChoice;
  window.__install = null;
  if (outcome === 'dismissed') declineInstall(); else tell();
  return outcome === 'accepted';
}

/** How this browser can do it, or null. With `unlessRefused`, also null after a no. */
export const useInstallWay = (unlessRefused = false): InstallWay =>
  useSyncExternalStore(subscribe, () => (unlessRefused && saidNo() ? null : way()), () => null);
