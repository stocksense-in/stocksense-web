// Putting StockSense on a phone's home screen: who can be offered it, and the script that keeps the browser's own offer
// from popping up on arrival. It is offered at the end of a finished lesson, to people who
// check tips often (lib/tipCount.ts) and in Display settings; lib/installStore.ts
// holds the state. Pure, tested in lib/install.test.ts.

/** Holds 'no' once someone has said no. Nothing else is saved. */
export const INSTALL_KEY = 'stocksense.install';
export const INSTALL_EVENT = 'stocksense:install';

/** `ask`: this browser shows its own dialog when asked to. `ios`: it has to be done by hand, from the Share menu. */
export type InstallWay = 'ask' | 'ios' | null;

/** iPads say they are Macs; only the touch screen gives them away. */
export const isIos = (ua: string, touchPoints: number): boolean => /iPhone|iPad|iPod/.test(ua) || (/Macintosh/.test(ua) && touchPoints > 1);

/** Browsers inside other apps have no Share menu that could do it. */
const INSIDE_AN_APP = /FBA[NV]|Instagram|WhatsApp|Line\/|GSA\//;

export function installWay({ caught, installed, ua, touchPoints }: { caught: boolean; installed: boolean; ua: string; touchPoints: number }): InstallWay {
  if (installed) return null;
  if (caught) return 'ask';
  return isIos(ua, touchPoints) && !INSIDE_AN_APP.test(ua) ? 'ios' : null;
}

/** Runs in <head>, because the browser makes its offer once and may do so before React is there. */
export const catchScript = `addEventListener("beforeinstallprompt",function(e){e.preventDefault();window.__install=e;dispatchEvent(new Event("${INSTALL_EVENT}"))})`;
