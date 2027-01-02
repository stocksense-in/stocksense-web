// What a page's HTML may show before its scripts have run. The HTML is the same for everybody, and holds what a first visit sees: on a
// slow phone that can be read two seconds sooner than anything the scripts draw. It is wrong for somebody with something saved, and for a
// link with a question in it. A script in <head> looks for both before anything is painted, and app/next.css then shows a placeholder instead.
// Only whether something is saved is looked at, in this browser. Pure, tested in lib/opening.test.ts; components/next/Opening.tsx uses it.

/** Pages that open differently for somebody who is back, and what they have saved then. */
export const SAVED: Record<string, string[]> = {
  '/funds': [],
  '/screener': ['stocksense.profile', 'stocksense.screens'],
  '/goals': ['stocksense.goals'],
  '/checkup': ['stocksense.holdings', 'stocksense.goals', 'stocksense.profile'],
  '/paper-trading': ['stocksense.paper'],
  '/tip-check': [],
};

/** For <head>: puts data-back on <html> when the page will show something else than its HTML. */
export function openingScript(): string {
  return `(function(){try{var k=${JSON.stringify(SAVED)}[location.pathname];if(k&&(location.search||location.hash||k.some(function(x){return localStorage.getItem(x)})))`
    + `document.documentElement.setAttribute("data-back","")}catch(e){}})()`;
}
