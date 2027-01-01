// Titles, descriptions and the sitemap for every public page, in one place. The site's address
// comes from NEXT_PUBLIC_SITE_URL once it is deployed (M4.2). Pure, tested in lib/seo.test.ts.

export const SITE_NAME = 'StockSense';
export const TAGLINE = 'Learn to invest in Indian stocks and mutual funds';
export const DESCRIPTION =
  'Learn how to buy your first stock, plan goals with SIPs, and practise with virtual money on real NSE prices. '
  + 'Every company compared with similar ones, every number explained. Educational, not investment advice.';

/** app/opengraph-image.tsx. Named on every page, because a page's own openGraph replaces the site's. */
const SHARE_IMAGE = { url: '/opengraph-image', width: 1200, height: 630, alt: `${SITE_NAME}: ${TAGLINE}` };

export interface Route {
  path: string;
  title: string;
  description: string;
  priority: number; // sitemap hint, 0 to 1
  index?: false;    // keep out of search results
  legal?: true;     // a draft until a lawyer has approved it: see legalApproved
}

/** The terms, the privacy policy and the disclaimer are drafts until NEXT_PUBLIC_LEGAL=approved. Until then a public
 *  build answers their addresses with "not found", and nothing links to them. next.config.ts refuses to build them as
 *  approved while lib/legal.ts still has a gap. */
export const legalApproved = (env: string | undefined = process.env.NEXT_PUBLIC_LEGAL): boolean => env === 'approved';

export const LEGAL_LINKS = [{ path: '/terms', label: 'Terms' }, { path: '/privacy', label: 'Privacy' }, { path: '/disclaimer', label: 'Disclaimer' }];

export const ROUTES: Route[] = [
  { path: '/', title: `${SITE_NAME}: ${TAGLINE}`, description: DESCRIPTION, priority: 1 },
  { path: '/course', title: 'Learn to invest: a free course for beginners',
    description: 'Nine short lessons from why to invest to your first trade: demat accounts, how orders and charges work, reading a company, SIPs, mistakes to avoid and taxes, with quizzes. Then eight more for after your first buy.', priority: 0.9 },
  { path: '/goals', title: 'Goal planner: how much SIP you need',
    description: 'What your goal will cost, the monthly SIP to reach it, the split between shares, bonds and gold for your horizon, and which kinds of mutual fund fit. With what SIPs into NIFTY 50 really returned.', priority: 0.9 },
  { path: '/invest', title: 'How to invest an amount: funds and stocks for your money',
    description: 'Enter what you have, once or monthly, and when you need it: emergency fund first, then shares, bonds and gold, real mutual funds that pass clear checks, and stocks sized to your amount.', priority: 0.9 },
  { path: '/funds', title: 'Mutual fund explorer: returns, consistency and risk',
    description: 'Every direct-plan mutual fund by category: 1, 3 and 5-year returns against the typical fund, how consistently each beat it, swings, worst falls and NAV charts.', priority: 0.8 },
  { path: '/etfs', title: 'ETFs on NSE: is the price near what they hold?',
    description: 'Every exchange-traded fund on NSE: what it follows, how far its market price is from the value of what it holds, how much is traded in a day, and what it did in good and bad years.', priority: 0.8 },
  { path: '/paper-trading', title: 'Paper trading on real NSE prices',
    description: 'Practise buying and selling shares from NSE’s main board with a virtual ₹1,00,000: real prices, real Indian delivery charges, stop losses, and your return against NIFTY 50.', priority: 0.8 },
  { path: '/analysis', title: 'Stock analysis: every score explained',
    description: 'Any NSE company: its score against sector peers, results, shareholding and pledges, filings, news and a beginner’s before-you-buy checklist.', priority: 0.8 },
  { path: '/screener', title: 'Stock screener for NSE',
    description: 'Filter the companies on NSE’s main board by score, valuation, returns on equity, debt, size, insider buying, fund buying and red flags. Save screens and share them as links.', priority: 0.7 },
  { path: '/profile', title: 'Your investment profile',
    description: 'Set how much you can invest, for how long and how much risk you can live with, and see how many stocks to hold and how much in each.', priority: 0.6 },
  { path: '/checkup', title: 'Portfolio check-up for your stocks and mutual funds',
    description: 'List the stocks and funds you own and see their value, gains, how much rides on one company or sector, your mix against your profile, and how each holding does on clear checks.', priority: 0.7 },
  { path: '/premium', title: 'Stocks that fit your profile',
    description: 'NSE stocks that pass checks set by your risk level and sectors, each with its reasons, size and how many shares your amount buys.', priority: 0.6 },
  { path: '/compare', title: 'Compare two or three NSE companies side by side',
    description: 'Size, profit, growth, debt, price and owners of two or three companies in plain words, their prices over the same dates, and seven questions to ask before buying.', priority: 0.6 },
  { path: '/themes', title: 'Themes: niche stocks explained, from their own filings',
    description: 'Defence, railways, power equipment, solar, electric vehicles, water and more: what each is, what usually goes wrong, and the listed companies whose own filings show they work in it.', priority: 0.7 },
  { path: '/find-by-work', title: 'Find Indian companies by what they make or do',
    description: 'Type pumps, chai, railway wagons or dawai and see which NSE companies’ own filings say they do it, in their words, with how much of their sales it is.', priority: 0.7 },
  { path: '/tip-check', title: 'Got a stock tip? Check it before you act',
    description: 'Someone told you to buy a share. See which signs in the message matter, how much of the share is really traded, how far its price has already moved, and how often a target like that was reached.', priority: 0.8 },
  { path: '/what-changed', title: 'What changed for the shares and funds you hold',
    description: 'Results, dividend dates, stake changes and filings for the companies you own, practise with or watch, in plain words, with what each usually means for an owner.', priority: 0.4 },
  { path: '/ipo', title: 'IPO analyser: prospectus red flags before you apply',
    description: 'Upcoming IPOs from SEBI filings with each prospectus read for red flags, how past IPOs with the same flags did, and recent listings.', priority: 0.7 },
  { path: '/rhp-analyser', title: 'RHP scanner: red flags in an IPO prospectus',
    description: 'Upload a DRHP or RHP and see its red flags with page-numbered quotes, and how past IPOs with each flag did after listing.', priority: 0.6 },
  { path: '/learn', title: 'Learn the metrics: P/E, ROE, debt and more',
    description: 'What P/E, return on equity, debt to equity, margins, promoter holding and growth mean, and what is healthy for each kind of business.', priority: 0.6 },
  { path: '/crash', title: 'Live through a stock market crash',
    description: 'Put an amount into a real fall in Indian shares and decide at each step whether to hold, sell or add, without knowing what comes next. Then see what your choices cost or made.', priority: 0.8 },
  { path: '/spot-the-trouble', title: 'Read a company’s results: could you have seen it coming?',
    description: 'Real Indian companies’ filed figures on a past day, without the name. Mark what worries you in sales, interest, cash and pledged shares, then see who it was and what happened.', priority: 0.8 },
  { path: '/first-order', title: 'Your first real share order, rehearsed',
    description: 'Practise on a broker’s order screen: market or limit, delivery or intraday. See what each choice costs in rupees, when the shares arrive and what the contract note says.', priority: 0.8 },
  { path: '/first-sip', title: 'Your first SIP, rehearsed: from KYC to selling',
    description: 'Practise starting a mutual fund SIP with your own numbers: KYC, direct or regular, the date, the bank mandate, which day’s NAV you get, a bounced payment, exit load and tax.', priority: 0.8 },
  { path: '/sell', title: 'Before you sell a share or a fund',
    description: 'Thinking of selling? Look at why, how much, and what reaches your bank after charges, exit load and capital gains tax by purchase date. Then rehearse the order. Nothing you type leaves your browser.', priority: 0.8 },
  { path: '/geopolitics-engine', title: 'Geopolitics and Indian sectors',
    description: 'Which sectors today’s world news touches, and what those sectors did after similar events since 2012, with ranges and sample sizes.', priority: 0.5 },
  { path: '/dashboard', title: 'Market dashboard', description: 'Indices, sector moves, market breadth, the economy and your next step.', priority: 0.5 },
  { path: '/how-it-works', title: 'How it works: the score, the data and our tests',
    description: 'What the StockSense score is made of, where each figure comes from and how old it can be, what we tested and couldn’t show, and what the site can’t tell you.', priority: 0.6 },
  { path: '/about', title: 'About StockSense',
    description: 'What StockSense is for, who it is for, and why no company, fund or broker can pay to be shown here.', priority: 0.4 },
  { path: '/terms', title: 'Terms of use', description: 'The terms for using StockSense, what the site is and isn’t, and what you can and can’t do with it.', priority: 0.2, legal: true },
  { path: '/privacy', title: 'Privacy policy', description: 'What StockSense keeps in your browser, what is sent to a server, and which other companies receive anything.', priority: 0.2, legal: true },
  { path: '/disclaimer', title: 'Disclaimer', description: 'StockSense is for learning. What its scores, checks and figures can’t tell you, and what to do before you invest.', priority: 0.2, legal: true },
  { path: '/login', title: 'Sign in', description: DESCRIPTION, priority: 0, index: false },
  { path: '/offline', title: 'No connection', description: 'Shown when a page can’t be reached: which parts of StockSense work without a connection.', priority: 0, index: false },
  { path: '/ui-gallery', title: 'Interface gallery', description: 'The building blocks of the StockSense interface, for people working on the site.', priority: 0, index: false },
];

export function siteUrl(env: string | undefined = process.env.NEXT_PUBLIC_SITE_URL): string {
  return (env && /^https?:\/\//.test(env) ? env : 'http://localhost:3000').replace(/\/+$/, '');
}

export function route(path: string): Route {
  const r = ROUTES.find(x => x.path === path);
  if (!r) throw new Error(`No SEO entry for ${path}`);
  return r;
}

/** May search engines list it? */
export const indexed = (r: Route, approved = legalApproved()): boolean => r.index !== false && (!r.legal || approved);

/** Next.js metadata for one page. The home page's title is used as is; others get the site name. */
export function pageMeta(path: string) {
  const r = route(path);
  return {
    title: path === '/' ? { absolute: r.title } : r.title,
    description: r.description,
    alternates: { canonical: path },
    openGraph: { title: r.title, description: r.description, url: path, siteName: SITE_NAME, type: 'website' as const, locale: 'en_IN', images: [SHARE_IMAGE] },
    twitter: { card: 'summary_large_image' as const, title: r.title, description: r.description, images: [SHARE_IMAGE.url] },
    ...(!indexed(r) ? { robots: { index: false, follow: true } } : {}),
  };
}

/** Metadata for a page of its own: a company, a fund, a lesson, a theme. Its picture is the opengraph-image.tsx beside it, which
 *  Next adds because none is named here. `index: false` for a page with too little to say. */
export function ownMeta({ path, title, description, index = true }: { path: string; title: string; description: string; index?: boolean }) {
  return {
    // With the site's name after it a long title would be cut in search results.
    title: title.length > 55 ? { absolute: title } : title,
    description,
    alternates: { canonical: path },
    openGraph: { title, description, url: path, siteName: SITE_NAME, type: 'website' as const, locale: 'en_IN' },
    twitter: { card: 'summary_large_image' as const, title, description },
    ...(index ? {} : { robots: { index: false, follow: true } }),
  };
}

/** The trail shown on the page, for search results. The only structured data we use: Google's course list wants three courses led by
 *  teachers, and we have two that nobody leads. Never ratings or reviews. */
export const trail = (items: { name: string; path: string }[], base = siteUrl()) => ({
  '@context': 'https://schema.org', '@type': 'BreadcrumbList',
  itemListElement: items.map((x, i) => ({ '@type': 'ListItem', position: i + 1, name: x.name, item: base + x.path })),
});

/** JSON for a script tag. Names come from data, and one holding "</script>" must not end the tag. */
export const jsonForHtml = (x: unknown): string => JSON.stringify(x).replace(/[<>&\u2028\u2029]/g, c => `\\u${c.charCodeAt(0).toString(16).padStart(4, '0')}`);

export function sitemapEntries(base = siteUrl(), now = new Date(), approved = legalApproved()) {
  return ROUTES.filter(r => indexed(r, approved)).map(r => ({
    url: `${base}${r.path === '/' ? '' : r.path}`, lastModified: now, priority: r.priority,
  }));
}
