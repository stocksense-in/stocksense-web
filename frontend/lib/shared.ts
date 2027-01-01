// A message shared with the installed app from another one's Share button. How it travels: the phone posts it to SHARE_TARGET.action, the
// service worker (offline/worker.js) answers that itself and holds the text in its memory, and the tip check asks it for the text.
// It is never in an address, in storage or in a request to us. Without a worker the post reaches app/tip-check/shared/route.ts, which
// doesn't open it. Pure, tested in lib/shared.test.ts.

export const TIP_PATH = '/tip-check';
/** After the #, which browsers never send: that a message is waiting, or that one came to our server and was dropped. */
export const SHARED = `${TIP_PATH}#shared`, NOT_SHARED = `${TIP_PATH}#not-shared`;
/** How long the worker holds a message nobody asks for, and how long the page waits for its answer. */
export const HOLD_MS = 120_000, ANSWER_MS = 3_000;

/** For app/manifest.ts. A post, because a get would put the message in the address. */
export const SHARE_TARGET = {
  action: `${TIP_PATH}/shared`, method: 'POST' as const, enctype: 'multipart/form-data' as const,
  params: { title: 'title', text: 'text', url: 'url' },
};

export type Parts = Partial<Record<'title' | 'text' | 'url', unknown>>;

/** One message from what an app hands over. Many put the address in the text as well, or the text's start in the title. */
export function sharedText(parts: Parts | null | undefined): string {
  const [title, text, url] = (['title', 'text', 'url'] as const).map(k => (typeof parts?.[k] === 'string' ? (parts[k] as string).trim() : ''));
  return [title && !text.includes(title) ? title : '', text, url && !text.includes(url) ? url : ''].filter(Boolean).join('\n');
}
