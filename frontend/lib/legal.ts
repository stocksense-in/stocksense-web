// DRAFTS of the terms of use, privacy policy and disclaimer, for a lawyer to check. Nobody has approved them.
// They are shown while developing, and publicly only once NEXT_PUBLIC_LEGAL=approved (lib/seo.ts).
//
// Every clause is one of three things, and lib/legal.test.ts checks that it is:
//   rests  a statement of fact about the site, with the files it rests on, from the top of the repository
//   rule   a term we suggest, for the lawyer to accept or change: it claims nothing about how the site works
//   a gap  {owner: what is missing} or {lawyer: the question}, inside the text. Only they can fill it
// To fill a gap, replace the braces with the words. The build refuses "approved" while one is left.
// After any change: `npm run legal-review` writes docs/legal-review.md, the list for the lawyer.

export type LegalId = 'terms' | 'privacy' | 'disclaimer';
export interface Clause { text: string; rests?: string[]; rule?: true }
export interface LegalSection { title: string; clauses: Clause[]; /** Ends with the list of what the browser keeps. */ stored?: true }
export interface LegalDoc { id: LegalId; title: string; lead: string; sections: LegalSection[] }

const fact = (text: string, ...rests: string[]): Clause => ({ text, rests });
const rule = (text: string): Clause => ({ text, rule: true });
const gap = (text: string): Clause => ({ text });

/** Everything the site saves in a browser (localStorage). lib/legal.test.ts finds the names in the code and compares. */
export const STORED: { key: string; what: string; file: string }[] = [
  { key: 'stocksense.course', what: 'Lessons finished in the first course, best quiz scores, and the lesson opened last', file: 'frontend/lib/courseStore.ts' },
  { key: 'stocksense.course.after', what: 'The same for the second course', file: 'frontend/lib/courseStore.ts' },
  { key: 'stocksense.course.lang', what: 'The language chosen for the lessons: English or Hindi', file: 'frontend/lib/courseLangStore.ts' },
  { key: 'stocksense.recall', what: 'Looking back at finished lessons: when each comes back, which questions were asked and which was missed, and when you pressed “Not now”', file: 'frontend/lib/recallStore.ts' },
  { key: 'stocksense.profile', what: 'The profile: the amount to invest, for how long, comfort with risk, and chosen sectors', file: 'frontend/lib/profileStore.ts' },
  { key: 'stocksense.goals', what: 'Goals: names, amounts, years, savings, what you can put away a month, what you have outside them, which of your holdings belong to each, and the updates entered while following one', file: 'frontend/lib/goalsStore.ts' },
  { key: 'stocksense.holdings', what: 'Shares, ETFs, funds and cash entered in “What I own”: quantities, prices paid, dates, and notes on why', file: 'frontend/lib/holdingsStore.ts' },
  { key: 'stocksense.owner', what: 'Whether Home shows the path for people who already own shares, and which of its checks were read', file: 'frontend/lib/ownerStore.ts' },
  { key: 'stocksense.paper', what: 'The practice portfolio: virtual cash, holdings, every practice trade, notes on why, and how those reasons stood at a sale', file: 'frontend/lib/paperStore.ts' },
  { key: 'stocksense.watchlist', what: 'Companies on the watchlist', file: 'frontend/lib/watchlist.ts' },
  { key: 'stocksense.screens', what: 'Saved stock filters and their names', file: 'frontend/lib/screensStore.ts' },
  { key: 'stocksense.changes', what: 'When “What changed” was last opened, and how each company’s checks stood then', file: 'frontend/lib/changesStore.ts' },
  { key: 'stocksense.tax.slab', what: 'The income tax slab chosen for the tax estimate', file: 'frontend/lib/taxStore.ts' },
  { key: 'stocksense.crash', what: 'Games played on “Live through a crash”', file: 'frontend/lib/crashStore.ts' },
  { key: 'stocksense.spot', what: 'Companies read on “Could you have seen it coming?”, and the lines marked in each', file: 'frontend/lib/spotStore.ts' },
  { key: 'stocksense.firstOrder', what: 'Order rehearsals, and the ticks on the list for real money', file: 'frontend/lib/firstOrderStore.ts' },
  { key: 'stocksense.firstSip', what: 'The SIP rehearsal, and the ticks on the list for real money', file: 'frontend/lib/firstSipStore.ts' },
  { key: 'stocksense.sell', what: 'The sale being thought through on “Before you sell”: what it is, each purchase, why, how much, and other gains this year', file: 'frontend/lib/sellStore.ts' },
  { key: 'stocksense.ui', what: 'The chosen look: new or classic', file: 'frontend/lib/uiVersion.ts' },
  { key: 'stocksense.theme', what: 'Light, dark or the device’s own setting', file: 'frontend/lib/uiVersion.ts' },
  { key: 'stocksense.install', what: 'That you said no to putting StockSense on the home screen, so that it isn’t offered again', file: 'frontend/lib/install.ts' },
  { key: 'stocksense.tips', what: 'How many messages you have had checked on “Check a tip”, up to four, to offer the home screen to people who do it often. Nothing of the messages', file: 'frontend/lib/tipCountStore.ts' },
  { key: 'stocksense.copy', what: 'When you last saved a copy of all this, or that you don’t want to be reminded to', file: 'frontend/lib/copyStore.ts' },
  { key: 'stocksense.check', what: 'Written and removed at once, to see whether the browser allows saving', file: 'frontend/lib/browserStorage.ts' },
];

const API = 'backend/stocksense/api/app.py', CLIENT = 'frontend/lib/api.ts';

export const PRIVACY: LegalDoc = {
  id: 'privacy', title: 'Privacy policy',
  lead: 'What StockSense keeps, what it sends, and to whom.',
  sections: [
    { title: 'In short', clauses: [
      fact('There is no account and no sign-in. The site doesn’t ask for your name, e-mail address, phone number, PAN, or bank details.', 'frontend/components/next/pages/LoginPage.tsx', 'frontend/components/classic/ClassicLogin.tsx'),
      fact('What you save, such as goals, holdings and practice trades, is kept in your own browser.', 'frontend/lib/goalsStore.ts', 'frontend/lib/holdingsStore.ts', 'frontend/lib/paperStore.ts'),
      fact('To show prices and figures, the site asks our server about companies and funds by name. Our server keeps no list of these requests.', CLIENT, 'backend/Dockerfile'),
      fact('The site’s own code sets no cookies and has no analytics, adverts or trackers.', 'frontend/app/layout.tsx', 'frontend/package.json', 'frontend/lib/headers.ts'),
      gap('This policy is from {owner: full legal name of the person or company that runs StockSense, and its address}. In it, “we” means them.'),
    ] },
    { title: 'What is kept in your browser', stored: true, clauses: [
      fact('These are saved on your device, in the browser you used. There is no copy on our server, so we can’t see them, move them to another device or bring them back. You can do that yourself with a copy.', 'frontend/lib/holdingsStore.ts', API),
      fact('“Save a copy”, in Settings, makes a file of them in your browser and gives it to you. We don’t receive it. It leaves out the chosen look, the answer about the home screen and the note about copies. “Bring a copy in” reads such a file in your browser, and isn’t an upload. If you share the file from your phone, it goes to the app you choose, under that app’s own rules. Deleting what is saved here doesn’t delete copies you have made.', 'frontend/lib/savedCopy.ts', 'frontend/components/next/shell/copy/SaveCopy.tsx', 'frontend/components/next/shell/copy/BringCopy.tsx'),
      fact('The file holds your amounts, what you own and your notes, and anyone who opens it can read them, unless you lock it with a password. The password is used only in your browser and isn’t kept or sent, so we can’t open a locked copy or replace a forgotten password.', 'frontend/lib/copyLock.ts', 'frontend/components/next/shell/copy/SaveCopy.tsx'),
      fact('They stay until you delete them. “Delete everything saved here”, in Settings, deletes all of it at once, and so does clearing this site’s data in your browser.', 'frontend/components/next/shell/DeleteSaved.tsx', 'frontend/lib/savedHere.ts'),
      fact('The browser also keeps a copy of some of the site itself, so that the lessons, the crash exercise and the order rehearsal open without a connection: their pages and scripts, and the past market falls the exercise plays. It holds no prices of today and nothing about you. The browser fetches it from our site and server in the background, and a new version of the site replaces it. “Delete everything saved here” removes it too, until you next open one of those pages.', 'frontend/components/next/shell/DeleteSaved.tsx', 'frontend/offline/worker.js', 'frontend/lib/offline.ts'),
      rule('Anyone who uses the same browser can see them. On a shared computer, clear the site’s data when you finish. Some browsers clear saved data by themselves after a time, and a private window forgets it when it closes.'),
    ] },
    { title: 'What is sent to our server', clauses: [
      fact('The companies, ETFs and funds you look at. A page about what you own, practise with or watch asks for all of them, so one request can hold your whole list. It holds names only: never quantities, amounts, prices paid or notes.', 'frontend/components/next/pages/checkup/useChecks.ts', 'frontend/components/next/pages/HomePage.tsx', 'frontend/components/next/pages/changes/useChanges.ts'),
      fact('A broker’s file or a table you bring into “What I own” is read in your browser, and isn’t sent. We skip people’s names and account numbers. The shares, ETFs and funds you then add are asked about by name, as above.', 'frontend/lib/sheetFile.ts', 'frontend/lib/bringIn.ts', 'frontend/components/next/pages/checkup/BringIn.tsx'),
      fact('A message you paste on “Check a tip” is read in your browser, and isn’t sent. The same goes for one you share with StockSense from another app, as long as the site’s own helper is running in your browser. If it isn’t, as on a first start, the message reaches our server once, which drops it without opening, keeping or logging it, and the page tells you.', 'frontend/lib/tipMessage.ts', 'frontend/offline/worker.js', 'frontend/app/tip-check/shared/route.ts'),
      fact('In Practice, also the date you first bought one of the shares you still hold there. It is used to look up splits, bonuses and dividends since.', 'frontend/lib/practiceActions.ts'),
      fact('What you type in a search box, while you type.', 'frontend/components/next/shell/SearchBox.tsx', 'frontend/components/next/pages/checkup/AddSheet.tsx'),
      fact('In “Fits my profile”, the sectors you chose and the limits that follow from your risk level. The amount isn’t sent.', 'frontend/lib/profile.ts', 'frontend/components/next/pages/PremiumPage.tsx'),
      fact('Which kinds of fund a plan or goal needs. Its amounts, dates and name aren’t sent.', 'frontend/lib/fundLoader.ts', 'frontend/lib/funds.ts'),
      fact('What every website receives: your internet (IP) address, the kind of browser you use, and the address of the page.', 'backend/Dockerfile', 'backend/stocksense/api/edge.py'),
      fact('Our server doesn’t write down who asked for what. It sees your internet address while it answers, uses it to allow one prospectus upload at a time from each address, and doesn’t save it.', 'backend/Dockerfile', 'backend/stocksense/log.py'),
      gap('Logs are kept for {owner: how long, at each company chosen to host the site and its server}, and used only for {owner: what for, such as finding faults and stopping abuse}.'),
    ] },
    { title: 'If you upload a prospectus', clauses: [
      fact('“Check a prospectus” sends the PDF you choose to our server, up to 60 MB. A program reads it for red flags and sends the result back to your page.', API, 'frontend/components/next/pages/RHPPage.tsx'),
      fact('We don’t keep the file or the result. While it is being read the file is held in the server’s memory, or in a temporary file that is deleted when the request ends. Your internet address is held in memory for as long, so that each connection sends one file at a time.', API, 'backend/stocksense/api/edge.py', 'backend/stocksense/scan_worker.py'),
      fact('If a file can’t be read, a short technical message about the failure may stay in the log.', 'backend/stocksense/scan_worker.py'),
      rule('It is meant for prospectuses, which are public. Please don’t upload anything private.'),
    ] },
    { title: 'Other companies that receive something', clauses: [
      gap('The companies that carry the site to you see your internet address and what you ask for: {owner: names and countries of the hosts chosen for the site, the server and the network in front of it}.'),
      fact('Google, only in the classic look: it loads its typefaces from Google’s servers, which see your internet address and browser. The new look doesn’t.', 'frontend/components/classic/ClassicFonts.tsx', 'frontend/components/classic/ClassicLogin.tsx', 'frontend/app/layout.tsx'),
      fact('Supabase keeps our market data. Our server reads it there and passes on nothing about you. If our server doesn’t answer, your browser may ask Supabase for the index levels itself, and Supabase then sees your internet address.', 'backend/stocksense/market.py', 'frontend/lib/indices.ts', 'frontend/components/sections/DashboardPage.tsx', 'frontend/lib/supabase.ts'),
      fact('Yahoo Finance, Google News and NSE: our server asks them for some charts, headlines and IPO lists, by company. They see our server, not you.', 'backend/stocksense/sources/chart.py', 'backend/stocksense/sources/news.py', 'backend/stocksense/sources/nse_ipo.py'),
      fact('Sites you open from ours, such as a filing or a news story. They see what any site sees when you visit it, and at most that you came from StockSense, not from which page.', 'frontend/lib/headers.ts'),
      fact('The site has nothing that passes what you save or look at to advertisers or to companies that sell data.', 'frontend/lib/headers.ts', 'frontend/package.json'),
    ] },
    { title: 'Your rights, and how to complain', clauses: [
      gap('{lawyer: the notice, consent and rights that the Digital Personal Data Protection Act asks of a site like this one, given that hosts’ own logs may hold internet addresses beside names of shares}'),
      gap('{lawyer: what applies to visitors under 18}'),
      gap('To ask or complain about your data, write to {owner: name of the grievance officer or contact person, and how to reach them}.'),
    ] },
    { title: 'Changes', clauses: [
      gap('Last changed on {owner: date}. {lawyer: how visitors must be told about a change}'),
    ] },
  ],
};

export const TERMS: LegalDoc = {
  id: 'terms', title: 'Terms of use',
  lead: 'What you can expect from StockSense, and what we ask of you.',
  sections: [
    { title: 'Who we are', clauses: [
      gap('StockSense is run by {owner: full legal name, what kind of business it is, and its registered address}. In these terms, “we” means them.'),
      gap('By using the site you accept these terms. {lawyer: whether using the site is enough, or visitors must agree in some other way}'),
    ] },
    { title: 'What the site is', clauses: [
      fact('StockSense is for learning about shares and mutual funds in India. It explains companies’ and funds’ figures, helps you plan, and lets you practise with virtual money.', 'frontend/lib/nav.ts', 'frontend/lib/course.ts'),
      fact('You can’t buy or sell anything here. No order leaves the site, and it never holds your money. Orders in Practice and in the rehearsals are pretend.', 'frontend/lib/paper.ts', 'frontend/lib/firstOrder.ts', 'frontend/lib/firstSip.ts', API),
      fact('There is nothing to pay and no account to open.', 'frontend/components/next/pages/LoginPage.tsx', API),
      gap('{owner: whether anything will be charged for later, and how the site pays its costs}'),
    ] },
    { title: 'Not investment advice', clauses: [
      rule('Nothing here is a recommendation to buy, sell or hold anything. The disclaimer says more, and is part of these terms.'),
      gap('StockSense isn’t a SEBI-registered investment adviser. {lawyer: whether any part of the site needs registration with SEBI, as an adviser or a research analyst; the pages to look at are listed in docs/launch-checklist.md, step 1}'),
    ] },
    { title: 'The figures', clauses: [
      fact('They come from NSE, SEBI, AMFI, Yahoo Finance, news sites and official statistics, and from the companies’ own filings. “How it works” says which is which and how old each can be.', 'frontend/lib/howItWorks.ts'),
      fact('They can be late, incomplete or wrong. We check some against each other, and leave out some that don’t agree.', 'backend/stocksense/earnings.py', 'backend/stocksense/filed.py'),
      rule('Check anything that matters at its source before you act on it.'),
      gap('{lawyer: whether prices less than thirty days old may be shown at all, under SEBI’s rule on price data for education}'),
    ] },
    { title: 'Using it fairly', clauses: [
      rule('Please don’t copy the data in bulk, overload the site, try to break into it, or present its words as advice from us.'),
      fact('An upload can be 60 MB at most, and each connection can have one at a time. A file that takes too long to read is refused.', 'backend/stocksense/api/edge.py', 'backend/stocksense/scan_worker.py'),
      rule('Upload only prospectuses and other public documents.'),
      gap('{lawyer: what visitors may copy and share, given the terms of NSE, AMFI, Yahoo and the news sites}'),
    ] },
    { title: 'Other people’s names and sites', clauses: [
      rule('Company, fund and index names belong to their owners. We use them only to say what a figure is about.'),
      fact('For news we show the headline, the name of the site that wrote it, and a link to it. We don’t copy the article.', 'backend/stocksense/sources/news.py', 'frontend/components/next/pages/GeoPage.tsx'),
      rule('We don’t run the sites we link to and aren’t responsible for them.'),
      gap('{lawyer: whether NSE’s index names, company names and headlines may be used the way the site uses them}'),
    ] },
    { title: 'If something goes wrong', clauses: [
      rule('The site can be slow, unavailable or changed at any time.'),
      gap('{lawyer: limits on our responsibility, in words that hold under Indian law}'),
      fact('What you save is only in your browser, and we can’t recover it if it is lost. You can save a copy of it in Settings. Keeping that copy safe is up to you.', 'frontend/lib/browserStorage.ts', 'frontend/lib/paperStore.ts', 'frontend/lib/savedCopy.ts'),
    ] },
    { title: 'Law, contact and changes', clauses: [
      gap('{lawyer: governing law, courts, and how disputes are settled}'),
      gap('Write to us at {owner: an address people can use}. Complaints go to {owner: name of the grievance officer or contact person}, who answers within {lawyer: the time the law asks for}.'),
      gap('Last changed on {owner: date}.'),
    ] },
  ],
};

export const DISCLAIMER: LegalDoc = {
  id: 'disclaimer', title: 'Disclaimer',
  lead: 'What StockSense can’t do for you. Please read it before you use a figure from here with real money.',
  sections: [
    { title: 'For learning, not advice', clauses: [
      gap('StockSense isn’t a SEBI-registered investment adviser. {lawyer: the exact words needed here, and whether registration is needed}'),
      rule('Nothing on the site tells you to buy, sell or hold anything, even where a company or fund is named beside your amount, goal or profile.'),
      fact('We don’t know your full situation: only what you type in, and its amounts never leave your browser.', 'frontend/lib/profileStore.ts', 'frontend/lib/goalsStore.ts'),
      rule('For advice about your own money, speak to an adviser registered with SEBI, and check the registration on SEBI’s site.'),
    ] },
    { title: 'You can lose money', clauses: [
      rule('Shares and mutual funds can fall in value, and you can get back less than you put in. Past returns don’t tell you future ones.'),
      gap('{lawyer: any standard risk warning that SEBI or AMFI requires, word for word}'),
    ] },
    { title: 'The score, the checks and the red flags', clauses: [
      fact('The score sums up a company’s figures today. When we tested past scores, we couldn’t show that they tell you how a share will do.', 'ml/reports/score-track-record-2026-12.md', 'backend/stocksense/blend.py'),
      fact('“Strong”, “Fair” and “Weak” describe the figures, not the share. “Passes our checks” means that a company or fund met fixed limits, which are the same for everybody who picks the same options.', 'backend/stocksense/api/app.py', 'frontend/lib/funds.ts', 'frontend/lib/profile.ts'),
      fact('A clean prospectus check doesn’t mean an IPO is safe. The program looks for a fixed list of signs, and can miss them or misread a page.', 'backend/stocksense/rhp.py', 'ml/reports/ipo-flags-2026-11-29.md'),
      fact('What followed past events, falls or insider trades is history. It is not a forecast.', 'docs/event-study-2026-10.md', 'ml/reports/insider-buying-2026-12.md'),
    ] },
    { title: 'Plans and practice', clauses: [
      fact('Plans and goals use growth rates we chose: 11% a year for shares, 7% for bonds and 8% for gold, with prices rising 6%. Real returns will differ, and some years will be negative.', 'frontend/lib/goals.ts'),
      fact('Practice trades are filled at the last price we have, with no effect on it. Real orders can fill at a worse price or not at all.', 'frontend/lib/paper.ts'),
      fact('Tax and charges are estimates. They leave things out, and the pages say what.', 'frontend/lib/tax.ts', 'frontend/lib/paper.ts', 'docs/course-sources.md'),
    ] },
    { title: 'The figures', clauses: [
      fact('Prices are not live. Some figures come from filings that can be months old, and any figure can be wrong.', 'frontend/lib/howItWorks.ts', 'backend/stocksense/market.py'),
      fact('What funds charge and what they own isn’t shown. Shares listed only on BSE or on the boards for small companies have no page or score.', 'docs/publishable-layer-2026-11.md', 'backend/stocksense/symbols.py'),
      fact('Lists such as themes and warnings are made by rules that read filings, and some entries will be wrong or late.', 'docs/themes-2026-12.md', 'docs/insolvency-2026-12.md', 'docs/extra-watch-2026-12.md'),
    ] },
    { title: 'Interests', clauses: [
      fact('No company, fund house or broker can pay to be shown on StockSense or to be shown higher. The site has no place for it.', API, 'frontend/lib/funds.ts', 'backend/stocksense/analytics.py'),
      gap('{owner: whether the people who run StockSense own shares or funds shown on it, and how that is made known}'),
      gap('Last changed on {owner: date}.'),
    ] },
  ],
};

export const LEGAL_DOCS: LegalDoc[] = [TERMS, PRIVACY, DISCLAIMER];

export type Who = 'owner' | 'lawyer';
export type Part = { text: string } | { who: Who; need: string };

const GAP = /\{(owner|lawyer): ([^{}]+)\}/g;

/** A clause split into plain words and gaps. */
export function partsOf(text: string): Part[] {
  const out: Part[] = [];
  let from = 0;
  for (const m of text.matchAll(GAP)) {
    if (m.index > from) out.push({ text: text.slice(from, m.index) });
    out.push({ who: m[1] as Who, need: m[2] });
    from = m.index + m[0].length;
  }
  if (from < text.length) out.push({ text: text.slice(from) });
  return out;
}

export interface Gap { doc: string; section: string; who: Who; need: string }

/** Everything still missing, in reading order. */
export const gaps = (docs: LegalDoc[] = LEGAL_DOCS): Gap[] => docs.flatMap(d => d.sections.flatMap(s => s.clauses.flatMap(c =>
  partsOf(c.text).flatMap(p => ('who' in p ? [{ doc: d.title, section: s.title, who: p.who, need: p.need }] : [])))));

/** Why the documents can't be published as approved, or null. next.config.ts stops the build on it. */
export function notReady(docs: LegalDoc[] = LEGAL_DOCS): string | null {
  const left = gaps(docs);
  return left.length ? `NEXT_PUBLIC_LEGAL is "approved", but ${left.length} gaps in frontend/lib/legal.ts are not filled. The first: ${left[0].need}` : null;
}

const cell = (s: string) => s.replace(/\|/g, '\\|');
const shown = (text: string) => partsOf(text).map(p => ('who' in p ? `**[${p.who.toUpperCase()}: ${p.need}]**` : p.text)).join('');

/** docs/legal-review.md: every statement beside what it rests on. */
export function reviewDoc(docs: LegalDoc[] = LEGAL_DOCS): string {
  const all = gaps(docs), of = (who: Who) => all.filter(g => g.who === who);
  const list = (who: Who) => of(who).map(g => `- [ ] ${g.need[0].toUpperCase()}${g.need.slice(1)} (${g.doc}, “${g.section}”)`).join('\n');
  const body = docs.map(d => `## ${d.title}\n\n${d.lead}\n\n` + d.sections.map(s => {
    const rows = s.clauses.map(c => `| ${cell(shown(c.text))} | ${c.rests ? c.rests.map(f => `\`${f}\``).join('<br>') : c.rule ? 'A term we suggest, not a fact about the site' : 'To be filled in'} |`);
    const stored = s.stored ? `\n\n| Saved in the browser | Name | File |\n|---|---|---|\n${STORED.map(x => `| ${cell(x.what)} | \`${x.key}\` | \`${x.file}\` |`).join('\n')}` : '';
    return `### ${s.title}\n\n| Statement | Rests on |\n|---|---|\n${rows.join('\n')}${stored}`;
  }).join('\n\n')).join('\n\n');
  return `# Terms, privacy policy and disclaimer: drafts for the lawyer

**Drafts. No lawyer has read them, and nothing here says that the site follows any law.** Written from the code on 25 December 2026.
This file is made from \`frontend/lib/legal.ts\` by \`npm run legal-review\` (in \`frontend\`). Change the words there, not here.

- **Facts** about the site each name the files they rest on. If a file changes, its statement has to be read again.
- **Terms we suggest** are ours to propose and the lawyer's to change.
- **[OWNER: …]** and **[LAWYER: …]** are gaps that only they can fill. We made up no name, address, registration or legal claim.

To read them as pages: \`npm run dev\` in \`frontend\`, then open \`/terms\`, \`/privacy\` and \`/disclaimer\`. A public build answers those
addresses with "not found" until \`NEXT_PUBLIC_LEGAL=approved\` is set, and refuses to build with that setting while a gap is left.

## What the code can't tell

- **The hosts.** Vercel, Fly.io and Cloudflare are suggestions in \`docs/launch-checklist.md\`. Each keeps its own logs and may set its own
  cookies (Cloudflare does for some protections). The policy says that the site's *own code* sets none. Check again once they are chosen.
- **The server's log.** The request log is switched off (\`--no-access-log\` in \`backend/Dockerfile\`), because a request for someone's prices
  lists their shares. The hosts in front of the server may still log each request with the visitor's address: check their settings.
- **Upstox.** The price table can hold real-time prices from a personal Upstox account while the owner uses that job. They must be out
  before launch (\`docs/launch-checklist.md\`, step 2), and the drafts are written as if they were.
- **Supabase in the browser** is used only if \`NEXT_PUBLIC_SUPABASE_URL\` is set for the site. The launch checklist doesn't set it. If it stays unset, the
  second half of that statement can go.
- **The old sign-in form** in the classic look is hidden unless \`NEXT_PUBLIC_ACCOUNTS=on\`. It isn't connected to anything, and what is typed there goes nowhere.
  When accounts open, the privacy policy has to be written again.
- **The code is public** on GitHub, with the daily data files. They hold market data and nothing about visitors.

## To be filled in by the owner

${list('owner')}

## Questions for the lawyer

${list('lawyer')}

The wider questions (SEBI's 30-day rule, data licences, registration) are in \`docs/launch-checklist.md\`, step 1.

${body}
`;
}
