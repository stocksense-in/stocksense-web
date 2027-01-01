// What a page is about to ask the API for, asked for while its scripts are still on their way: on a slow phone connection the answer
// is then there when the page can draw it, seconds sooner. A script in <head> does it, because the pages are the same HTML for
// everybody and only the browser knows the address; moving between pages runs no such script, so nothing is asked for twice.
// Pure, tested in lib/ahead.test.ts.
//
// Only what the page asks for as it opens, whatever is saved in the browser, and spelled exactly as lib/api.ts spells it: an answer
// nobody collects is wasted. scripts/page-speed.mjs says so, and fails, when that happens or when a page asks for one twice.

/** Page addresses, and what each asks for. $1 is the part of the address in brackets. */
const PAGES: [address: string, asks: string[]][] = [
  ['/dashboard', ['/market/indices', '/market/overview']],
  ['/stocks/([A-Za-z0-9&_%-]+)', ['/stocks/$1', '/stocks/$1/history?range=1y']],
  ['/funds/([1-9]\\d*)(?:-[^/]*)?', ['/mf/funds/$1']],
  ['/etfs', ['/etfs']],
  ['/etfs/([A-Za-z0-9-]+)', ['/etfs/$1']],
  ['/themes', ['/themes']],
  ['/themes/([a-z][a-z0-9-]*)', ['/themes/$1']],
];
/** These show something else when their address has a query. */
const PLAIN: [address: string, asks: string[]][] = [
  ['/screener', ['/stocks?sort=market_cap&page=1&page_size=25', '/sectors']],
];

/** For <head>, after the script that puts the chosen look on <html>: the classic look asks for other things. */
export function aheadScript(api: string): string {
  return `(function(){try{var d=document;if(d.documentElement.getAttribute("data-ui")!=="next")return;`
    + `var l=${JSON.stringify(PAGES)};if(!location.search)l=l.concat(${JSON.stringify(PLAIN)});`
    + `l.forEach(function(p){var m=new RegExp("^"+p[0]+"$").exec(location.pathname);if(m)p[1].forEach(function(a){`
    + `var k=d.createElement("link");k.rel="preload";k.as="fetch";k.crossOrigin="anonymous";`
    + `k.href=${JSON.stringify(api)}+a.replace("$1",function(){return /^.(stocks|etfs)/.test(p[0])?m[1].toUpperCase():m[1]});d.head.appendChild(k)})})}catch(e){}})()`;
}
