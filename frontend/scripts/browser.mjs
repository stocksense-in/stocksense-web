// Drives a headless Chrome over a pipe with nothing but Node: no packages and no open port.
import { spawn } from 'node:child_process';
import { existsSync, globSync, mkdtempSync, rmSync } from 'node:fs';
import { homedir, tmpdir } from 'node:os';
import path from 'node:path';

// Edge starts itself again on Windows and drops the pipe, so it isn't in the list.
const PLACES = [
  process.env.BROWSER_PATH,
  ...globSync('.cache/puppeteer/{chrome,chrome-headless-shell}/*/*/{chrome,chrome-headless-shell}{,.exe}', { cwd: homedir() }).map(f => path.join(homedir(), f)),
  'C:/Program Files/Google/Chrome/Application/chrome.exe',
  '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
  '/usr/bin/google-chrome', '/usr/bin/chromium',
];

export const sleep = ms => new Promise(r => setTimeout(r, ms));

export async function launch() {
  const exe = PLACES.find(p => p && existsSync(p));
  if (!exe) throw new Error('No Chrome found. Set BROWSER_PATH to one.');
  const profile = mkdtempSync(path.join(tmpdir(), 'ui-audit-'));
  const child = spawn(exe, ['--headless=new', '--remote-debugging-pipe', `--user-data-dir=${profile}`, '--no-first-run', '--no-default-browser-check',
    '--disable-extensions', '--disable-sync', '--disable-background-networking', '--hide-scrollbars', '--disable-gpu', '--mute-audio', 'about:blank'],
  { stdio: ['ignore', 'ignore', 'ignore', 'pipe', 'pipe'] });
  child.on('exit', () => { for (const w of waiting.values()) w.no(new Error(`${exe} closed`)); });
  const waiting = new Map(), listeners = new Map();
  let id = 0, rest = '';
  child.stdio[4].setEncoding('utf8').on('data', chunk => {
    const parts = (rest + chunk).split('\0');
    rest = parts.pop();
    for (const raw of parts) {
      const m = JSON.parse(raw);
      if (m.id) { const w = waiting.get(m.id); waiting.delete(m.id); if (m.error) w?.no(new Error(`${w.method}: ${m.error.message}`)); else w?.yes(m.result); }
      else listeners.get(m.sessionId)?.(m.method, m.params);
    }
  });
  const send = (method, params = {}, sessionId) => new Promise((yes, no) => {
    waiting.set(++id, { yes, no, method });
    child.stdio[3].write(`${JSON.stringify({ id, method, params, sessionId })}\0`);
  });

  /** A tab with storage of its own. `seed` is put in localStorage before the page's scripts run; `fresh` is a first visit, with nothing in it. `slow` divides the
   *  processor's speed; `net` is a slower connection, in the words of Network.emulateNetworkConditions. What a service worker
   *  of the page fetches by itself is listed in `background`, with `workers`. */
  async function open({ width, height = 900, theme = 'light', seed = {}, reduced = false, slow = 1, net = null, before = '', workers = false, fresh = false }) {
    const { browserContextId } = await send('Target.createBrowserContext');
    const { targetId } = await send('Target.createTarget', { url: 'about:blank', browserContextId, width, height });
    const { sessionId } = await send('Target.attachToTarget', { targetId, flatten: true });
    const cdp = (m, p) => send(m, p, sessionId);
    const tab = { cdp, width, console: [], failed: [], refused: [], trail: [], scripts: 0, requests: 0, api: [], loads: [], background: [], busy: new Map(), quietSince: Date.now() };
    /** The page's service worker is a target of its own. It waits for us, so nothing it asks for is missed. */
    const listen = async worker => {
      const asked = new Map();
      listeners.set(worker, (method, p) => {
        if (method === 'Network.requestWillBeSent') { asked.set(p.requestId, p.request.url); tab.quietSince = Date.now(); }
        if ((method === 'Network.loadingFinished' || method === 'Network.loadingFailed') && asked.has(p.requestId)) { tab.background.push({ url: asked.get(p.requestId), bytes: p.encodedDataLength ?? 0 }); asked.delete(p.requestId); tab.quietSince = Date.now(); }
      });
      // Sent together: it answers none of them before it has been let go.
      await Promise.all([send('Network.enable', {}, worker), ...(net ? [send('Network.emulateNetworkConditions', { offline: false, ...net }, worker)] : []), send('Runtime.runIfWaitingForDebugger', {}, worker)]);
    };
    listeners.set(sessionId, (method, p) => {
      if (method === 'Target.attachedToTarget') listen(p.sessionId).catch(() => {});
      if (method === 'Runtime.consoleAPICalled' && (p.type === 'error' || p.type === 'warning')) tab.console.push(p.args.map(a => a.value ?? a.description ?? '').join(' ').slice(0, 300));
      if (method === 'Runtime.exceptionThrown') tab.console.push(`exception: ${p.exceptionDetails.exception?.description ?? p.exceptionDetails.text}`.slice(0, 300));
      if (method === 'Log.entryAdded' && p.entry.level !== 'verbose' && p.entry.level !== 'info') tab.console.push(`${p.entry.source}: ${p.entry.text} ${p.entry.url ?? ''}`.slice(0, 300));
      // Where the page went and why (anchorClick, reload, ...), for whoever has to find out what happened.
      if (/^Page\.(frameRequestedNavigation|frameNavigated|navigatedWithinDocument)$/.test(method) && !p.frame?.parentId) tab.trail.push({ at: Date.now(), what: `${method.slice(5)} ${p.reason ?? p.frame?.unreachableUrl ?? ''} ${p.url ?? p.frame?.url ?? ''}` });
      if (method === 'Runtime.bindingCalled' && p.name === '__trail') tab.trail.push({ at: Date.now(), what: p.payload });
      if (method === 'Network.requestWillBeSent') { p.size = 0; tab.busy.set(p.requestId, p); tab.requests++; tab.quietSince = Date.now(); }
      if (method === 'Network.responseReceived') { const r = tab.busy.get(p.requestId); if (r) { r.type = p.type; r.status = p.response.status; } if (p.response.status >= 400) tab.refused.push({ status: p.response.status, url: p.response.url }); }
      if (method === 'Network.dataReceived') { const r = tab.busy.get(p.requestId); if (r) r.size += p.dataLength; }
      if (method === 'Network.loadingFinished' || method === 'Network.loadingFailed') {
        const r = tab.busy.get(p.requestId);
        tab.busy.delete(p.requestId); tab.quietSince = Date.now();
        if (method === 'Network.loadingFailed' && !p.canceled) tab.failed.push(`${p.blockedReason ?? p.errorText} ${r?.request.url}`);
        // `bytes` is what came over the line, `size` what it was once unpacked.
        if (r && !r.request.url.startsWith('data:')) tab.loads.push({ url: r.request.url, type: r.type, status: r.status, bytes: p.encodedDataLength ?? 0, size: r.size, from: r.timestamp, to: p.timestamp });
        if (r?.type === 'Script') tab.scripts += p.encodedDataLength ?? 0;
        if (r && /Fetch|XHR/.test(r.type)) tab.api.push({ url: r.request.url, status: r.status, bytes: p.encodedDataLength ?? 0 });
      }
    });
    tab.run = async (fn, ...args) => {
      const { result, exceptionDetails } = await cdp('Runtime.evaluate', { expression: typeof fn === 'string' ? fn : `(${fn})(...${JSON.stringify(args)})`, returnByValue: true, awaitPromise: true });
      if (exceptionDetails) throw new Error(exceptionDetails.exception?.description ?? exceptionDetails.text);
      return result.value;
    };
    /** Waits until nothing has been asked of the network for a moment and no placeholder is left. */
    tab.settle = async (most = 15000) => {
      const end = Date.now() + most;
      while (Date.now() < end) {
        await sleep(100);
        if (tab.busy.size || Date.now() - tab.quietSince < 500) continue;
        if (await tab.run(() => document.readyState === 'complete' && !document.querySelector('main .nx-skel, main [aria-busy="true"]'))) return true;
      }
      return false;
    };
    tab.goto = async (url, most) => { tab.quietSince = Date.now(); await cdp('Page.navigate', { url }); await sleep(150); return tab.settle(most); };
    tab.key = async (key, { shift = false, text } = {}) => {
      const code = { Tab: 9, Escape: 27, Enter: 13, ArrowDown: 40, ArrowUp: 38, ArrowLeft: 37, ArrowRight: 39, ' ': 32 }[key] ?? 0;
      const p = { key, code: key === ' ' ? 'Space' : key, windowsVirtualKeyCode: code, modifiers: shift ? 8 : 0, text: text ?? (key === 'Enter' ? '\r' : key === ' ' ? ' ' : undefined) };
      await cdp('Input.dispatchKeyEvent', { type: p.text ? 'keyDown' : 'rawKeyDown', ...p });
      await cdp('Input.dispatchKeyEvent', { type: 'keyUp', ...p, text: undefined });
    };
    /** No connection at all, for the page and for the service worker that stands in for the network. */
    tab.offline = async off => {
      const line = { offline: off, latency: 0, downloadThroughput: -1, uploadThroughput: -1 };
      const { targetInfos } = await send('Target.getTargets');
      for (const t of targetInfos.filter(x => x.type === 'service_worker' && x.browserContextId === browserContextId)) {
        const { sessionId: worker } = await send('Target.attachToTarget', { targetId: t.targetId, flatten: true });
        await send('Network.enable', {}, worker);
        await send('Network.emulateNetworkConditions', line, worker);
      }
      await cdp('Network.emulateNetworkConditions', line);
    };
    tab.close = async () => { listeners.delete(sessionId); await send('Target.closeTarget', { targetId }).catch(() => {}); await send('Target.disposeBrowserContext', { browserContextId }).catch(() => {}); };
    await Promise.all(['Page.enable', 'Runtime.enable', 'Network.enable', 'Log.enable'].map(m => cdp(m)));
    await cdp('Emulation.setDeviceMetricsOverride', { width, height, deviceScaleFactor: 1, mobile: width < 768 });
    await cdp('Emulation.setFocusEmulationEnabled', { enabled: true });
    if (width < 768) await cdp('Emulation.setTouchEmulationEnabled', { enabled: true });
    if (reduced) await cdp('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-reduced-motion', value: 'reduce' }] });
    if (workers) await cdp('Target.setAutoAttach', { autoAttach: true, waitForDebuggerOnStart: true, flatten: true });
    if (net) await cdp('Network.emulateNetworkConditions', { offline: false, ...net });
    if (slow > 1) await cdp('Emulation.setCPUThrottlingRate', { rate: slow });
    const store = fresh ? seed : { 'stocksense.theme': theme, 'stocksense.ui': 'next', ...seed };
    await cdp('Page.addScriptToEvaluateOnNewDocument', { source: `try{if(!sessionStorage.getItem('audit')){sessionStorage.setItem('audit','1');for(const[k,v]of Object.entries(${JSON.stringify(store)}))localStorage.setItem(k,v)}}catch{};${before}` });
    return tab;
  }

  async function close() {
    await Promise.race([send('Browser.close').catch(() => {}), sleep(3000)]);
    await sleep(500);
    if (child.exitCode === null) child.kill();
    try { rmSync(profile, { recursive: true, force: true, maxRetries: 5, retryDelay: 300 }); } catch { /* a temporary folder; the system clears it */ }
  }
  return { open, close };
}
