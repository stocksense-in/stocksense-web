// What people come to do, one after another as they would do it. `up` is with everything working, `down` with the API unreachable:
// then a page must do what it can without it, or say what is wrong. The words are the ones on the screen. When a page is
// reworded, change them here; when it is only reordered, nothing here needs to change.
import { mkdtempSync, readdirSync, readFileSync, renameSync, rmSync, statSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { LESSONS } from '../../lib/course.ts';
import { RECALL } from '../../lib/recallQuestions.ts';
import { metricHref } from '../../lib/addresses.ts';
import { companyHref } from '../../lib/company.ts';
import { DESTINATIONS, PATHS, SITE_PAGES } from '../../lib/nav.ts';

const sample = name => path.join(path.dirname(fileURLToPath(import.meta.url)), '..', '..', 'lib', 'samples', name);
/** Folds that some pages put things under, on a phone. */
const LIST = /before real money/, FIGURES = /^The figures behind this/, MARKET = /^More: biggest moves/;
const button = { role: 'button' }, link = { role: 'link' }, radio = { role: 'radio' };
/** Waits until what is saved is as it should be. */
const saves = (me, key, what, ok) => me.holds(`waiting for ${what} to be saved`, `(() => { const v = JSON.parse(localStorage.getItem('stocksense.${key}') ?? 'null'); return !!v && (${ok})(v); })()`);

// ── Learning ──────────────────────────────────────────────────────────────

const answer = async (me, quiz) => {
  for (const q of quiz) await me.press(q.options.find(o => o.correct).text, radio);
  await me.press('Check my answers');
  await me.sees('3 of 3. Lesson done.');
};
const keptForOffline = me => me.holds('waiting for the lessons to be kept for use offline', async () => (await caches.keys()).length > 0 && !!navigator.serviceWorker.controller);

/** One lesson read at home, the next on a train without any connection. What is finished there still counts afterwards. */
async function noConnection(me) {
  const [one, two] = LESSONS;
  await me.go(`/course/${one.id}`);
  await keptForOffline(me);
  await me.noConnection(true);
  me.expects(/ERR_FAILED .*[?&]_rsc=/); // links that the page would have asked for early
  await me.go(`/course/${two.id}`);
  await me.heading(two.title);
  me.expects(/ERR_FAILED .*\/_next\/static\/chunks\//); // a part of the page nobody has used before, and so isn't kept
  await me.press('Search', button);
  // The box is kept too once a lesson has been open for a few seconds. Either it opens, or it says why not; the lesson stays.
  const search = await me.holds('waiting for search to open or to say why it can’t', () => {
    const d = document.querySelector('dialog[open]');
    return d?.querySelector('input') ? 'open' : /Search didn.t load/.test(d?.innerText) ? 'not kept' : '';
  });
  await me.press(search === 'open' ? 'Close search' : 'Close', button);
  await answer(me, two.quiz);
  await saves(me, 'course', 'the finished lesson', `v => v.done.includes(${JSON.stringify(two.id)})`);
  await me.go('/dashboard');
  await me.heading('This page needs a connection');
  await me.press('The lessons of both courses', link);
  await me.sees('1 of 9');
  await me.noConnection(false);
  await me.go('/dashboard');
  await me.heading('What to do next');
}

/** A finished lesson comes back as a question some days later, and not again the same day. */
async function lookBack(me) {
  const [one] = LESSONS;
  await me.go(`/course/${one.id}`);
  await answer(me, one.quiz);
  await me.go('/dashboard');
  await me.heading('What to do next');
  if (await me.has('A quick look back', { role: 'heading' })) throw new Error('the lesson came back on the day it was finished');
  await me.later(3);
  await me.go('/dashboard');
  await me.heading('A quick look back');
  await me.press('Look back', link);
  await me.arrives('/course/recall');
  await me.sees('Question 1 of 1');
  const asked = await me.tab.run(() => document.querySelector('legend').textContent);
  const q = RECALL[one.id].find(x => x.q === asked);
  if (!q) throw new Error(`“${asked}” isn’t a question about the lesson that was finished`);
  await me.press(q.options.find(o => o.correct).text, radio);
  await me.press('Check my answer');
  await me.sees('Right.');
  await saves(me, 'recall', 'the answer', `v => v.lessons[${JSON.stringify(one.id)}].step === 1`);
  await me.press('Finish');
  await me.heading(/^That's all for now/);
  await me.reload();
  await me.heading('Nothing to look back at today');
}

/** From the list of numbers to one number's own page, and on to a company. */
async function metric(me) {
  await me.go('/learn');
  await me.press('How well does it use its money?', button);
  await me.press(/with a worked sum/, link);
  await me.arrives(ROE);
  await metricPage(me);
  await me.sees(/half are between/);
  await me.press('Open Infosys as an example', link);
  await me.arrives(/^\/stocks\/INFY/);
  await me.heading('Infosys Limited');
}
const ROE = metricHref('roe');
const metricPage = async me => { await me.heading('The sum, in small numbers'); await me.heading('When it misleads'); };
const metricDown = async me => {
  await me.go(ROE);
  await metricPage(me);
  await me.press('Debt to equity', link);
  await me.arrives(metricHref('de'));
  await metricPage(me);
};

/** From the first page to the end of the first lesson, and on to the second. */
async function firstLesson(me) {
  const [one, two] = LESSONS;
  await me.go('/');
  await me.press(/^Start (learning|lesson 1)/);
  if (await me.holds('waiting for the course or its first lesson', () => (/^\/course/.test(location.pathname) ? location.pathname : '')) === '/course') await me.press(/^Start lesson 1/);
  await me.arrives(`/course/${one.id}`);
  await me.heading(one.title);
  // One wrong answer everywhere first: it has to say so, and let them try again.
  for (const q of one.quiz) await me.press(q.options.find(o => !o.correct).text, radio);
  await me.press('Check my answers');
  await me.sees('0 of 3.');
  await me.press('Try again');
  for (const q of one.quiz) await me.press(q.options.find(o => o.correct).text, radio);
  await me.press('Check my answers');
  await me.sees('3 of 3. Lesson done.');
  await me.press(`Next: ${two.title}`);
  await me.arrives(`/course/${two.id}`);
  await me.heading(two.title);
  await me.reload();
  await me.heading(two.title);
  await me.go('/course');
  await me.sees('1 of 9');
}

/** Someone reading a real company's old figures before its name. */
async function spot(me) {
  await me.go('/spot-the-trouble');
  await me.press('Read the first company');
  await me.press('Net profit', button);
  await me.press('Interest on its debt', button);
  await me.press('Check my 2 marks');
  await me.heading('What the lines say');
  await me.reload(); // half way: it opens where they were
  await me.heading('What the lines say');
  await me.press('See who it was');
  await me.heading('What happened');
  await me.press('Read another company');
  await me.heading('Company 2 of 13');
}

async function crash(me) {
  await me.go('/crash');
  await me.type('How much', '50000');
  await me.press('Start with ₹50,000');
  await me.sees('Decision 1 of');
  await me.press('Hold', button);
  await me.sees('Decision 2 of');
  await me.press('Sell', button);
  await me.press('Half', button);
  await me.sees('You sold some');
  await me.reload();
  await me.sees('Decision 3 of');
  await me.press('Change nothing more and see the end');
  await me.heading(/^You ended with ₹/);
  await me.reload();
  await me.heading(/^You ended with ₹/);
  await me.press('Try another fall');
  await me.press(/^Start with ₹/);
  await me.sees('Decision 1 of');
}

// ── A first purchase, rehearsed ───────────────────────────────────────────

async function firstOrder(me) {
  await me.go('/first-order');
  await me.press('Open the order screen');
  await me.heading('Infosys Limited');
  await me.press('One share more');
  await me.press('Limit', radio);
  await me.press('Market', radio);
  await me.press(/^Buy \d+ shares?, as a rehearsal/);
  await me.heading('Your order is in');
  await me.reload();
  await me.press('Let the day play out');
  await me.heading('The day is over');
  await me.press('Go to the next working day');
  await me.heading('Your contract note');
  await me.press('My first order is small', { role: 'checkbox', under: LIST });
  await me.type("Why I'm buying", 'To learn how it works');
  await saves(me, 'firstOrder', 'the reason', 'v => v.why === "To learn how it works" && v.checks.length === 1');
  await me.reload();
  await me.heading('Your contract note');
  await me.sees('1 of 9 done');
  await me.press('Place it in Practice', link);
  await me.arrives(/^\/paper-trading/);
  await me.heading('Buy Infosys Limited');
}

/** From a company's page to what its sale would leave, with a reload half way. */
async function sell(me) {
  await me.go(companyHref('INFY'));
  await me.press('Before you sell', link);
  await me.arrives(/^\/sell/);
  await me.heading('Infosys Limited');
  await me.press('Next: why');
  await me.sentBack('Shares', 'whole number of shares');
  await me.type('Shares', '20');
  await me.type('Paid for one share', '900');
  await me.press('Next: why');
  await me.press(/^It has fallen/, radio);
  await me.heading('Was it the company, or everything?');
  await me.sees('Latest results');
  await sellSteps(me, 'Infosys Limited', 10);
}
/** The same with a name and a price typed by hand, which needs nothing from us. */
async function sellDown(me) {
  await me.go('/sell');
  await me.press('Type its name and price yourself');
  await me.type('Company', 'My Company');
  await me.type('Price of one share now', '150');
  await me.type('Shares', '200');
  await me.type('Paid for one share', '100');
  await me.press('Next: why');
  await me.press(/^I need the money by a date/, radio);
  await me.type('How much in hand?', '5000');
  await sellSteps(me, 'My Company', 100);
}
async function sellSteps(me, name, half) {
  await me.press('Next: how much');
  await me.press('A part', radio);
  await me.press('Half', button);
  await saves(me, 'sell', 'how many', `v => v.qty === ${half}`);
  await me.type('Everything you have saved and invested', '100000');
  await me.sees('After, if you spend it');
  await me.press(/^Next: what you.d get/);
  await me.heading('What reaches your bank');
  await me.sees('The money reaches your account with the broker');
  await me.reload();
  await me.heading('What reaches your bank');
  await me.press('Next: the order');
  await me.press(/^A share that.s hard to sell/, radio);
  await me.press(/^Sell \d+ shares, as a rehearsal/);
  await me.heading('Your order is in');
  await me.press('Let the day play out');
  await me.sees('With few buyers, the more you sell at once the lower the price goes');
  await me.press('Next: the money');
  await me.sees('Nothing has been sold');
  await me.press('Done');
  await me.press('Clear it and start again');
  await me.heading('What are you thinking of selling?');
}

async function firstSip(me) {
  await me.go('/first-sip');
  await me.type('Into this fund each month', '2000');
  await me.press('Start the rehearsal');
  await sipSteps(me);
}

/** From the first question to the list for real money, with a reload half way. */
async function sipSteps(me) {
  await me.press('It says Validated', radio);
  await me.press('Next: where to buy');
  await me.press('An investing app', radio);
  await me.press('Next: find the fund');
  await me.press(/Direct Plan - Growth$/, radio);
  await me.press('Next: set up the payment');
  await me.press('SIP', radio);
  await me.pick("I'm paid on", 'The 1st');
  await me.pick('Take the SIP on', 'The 5th');
  await me.press('Twice the instalment', radio);
  await me.reload();
  await me.press('Next: the first purchase');
  await me.press(/11 am/, radio);
  await me.sees('The account statement');
  await me.press('Next: the years after');
  await me.press('Have the money there next month', radio);
  await me.press('Carry on', radio);
  await me.press(/^After \d+ years, as planned/, radio);
  await me.press('See what you chose');
  await me.press('My KYC says Validated', { role: 'checkbox', under: LIST });
  await me.sees('1 of 8 done');
  await me.reload();
  await me.sees('1 of 8 done');
}

/** The fund that pays its money out, chosen by mistake, and put right from the list at the end. */
async function sipMended(me) {
  await me.go('/first-sip');
  await me.type('Into this fund each month', '2000');
  await me.press('Start the rehearsal');
  await me.press("I've never done it", radio);
  await me.press('Next: where to buy');
  await me.press('The fund house itself', radio);
  await me.press('Next: find the fund');
  await me.press(/IDCW Payout$/, radio);
  await me.press('Next: set up the payment');
  await me.press('SIP', radio);
  await me.pick("I'm paid on", 'The 1st');
  await me.pick('Take the SIP on', 'The 5th');
  await me.pick('Raise it each year by', 'Not at all');
  await me.press('Twice the instalment', radio);
  await me.press('Next: the first purchase');
  await me.press(/11 am/, radio);
  await me.press('Next: the years after');
  await me.press('Have the money there next month', radio);
  await me.press('Carry on', radio);
  await me.press(/^After \d+ years, as planned/, radio);
  await me.press('See what you chose');
  await me.heading("You've been through it, and one thing is worth changing");
  await me.sees("Do this first. Nothing can be bought until it's accepted");
  await me.press('Change this: Plan', button);
  await me.press(/Direct Plan - Growth$/, radio);
  await me.press('Next: set up the payment');
  await me.press('Next: the first purchase');
  await me.press('Next: the years after');
  await me.press('See what you chose');
  await me.heading("You've been through all of it once");
}

// ── A plan and what comes of it ───────────────────────────────────────────

/** ₹5,000 to a plan, saved as a goal that is followed and still there tomorrow. */
async function plan(me, { apiDown = false } = {}) {
  await me.go('/');
  await me.press(/^I have (some )?money to invest/);
  await me.arrives('/invest');
  await me.type('Amount', '5000');
  await me.press('Next', button);
  await me.type('Years from now', '8');
  await me.press('Next', button);
  await me.press('Wait it out');
  await me.heading(/six months of expenses/);
  await me.press('Yes');
  await me.heading(/credit card or personal loan/);
  await me.press('No');
  await me.heading('Your plan for ₹5,000');
  if (apiDown) await me.sees(/couldn't load|didn't load/);
  else await me.press(/^Navi Nifty 50 Index Fund|Index fund \(NIFTY 50\) ₹/);
  if (!apiDown) { await me.sees(/pass/); await me.press('Close', button); }
  await me.press('Save this plan');
  await me.press('Save', { ...button, inside: 'Save this plan' });
  await saves(me, 'goals', 'the plan', 'v => v.goals.length === 1 && v.goals[0].saved === 5000');
  const split = async () => (await me.things()).filter(t => t.role === 'button' && /^(Shares|Bonds|Gold) .*%/.test(t.name)).map(t => t.name).join('; ');
  const here = await split();
  if (!here) throw new Error('the plan doesn’t say how the money is split');
  await me.press('Practise this plan');
  if (apiDown) await me.sees("The funds and prices didn't load");
  else {
    await me.press(/^Place (all|both|the) /);
    await saves(me, 'paper', 'the practice orders', 'v => v.fundTrades?.length === 2 && v.cash === 95000');
  }
  await me.press('Close', button);
  await me.press('see it as a goal');
  await me.arrives(/^\/goals/);
  await me.heading(/^How to split what you've saved/);
  const there = await split();
  if (there !== here) throw new Error(`the same money is split in two ways. Money to invest: ${here}. A goal: ${there}`);
  await me.press('Follow this goal');
  await me.press('Start following');
  await me.sees('No update yet');
  await me.press('Add an update');
  await me.press('Close', button);
  await me.reload();
  await me.sees(/Following since \d+ \w+ 20\d\d/);
  await me.go('/goals');
  await me.press(/^Grow wealth/, button);
  await me.press('Stop following');
}

/** One amount a month and one sum, changed in one place and followed everywhere; a goal that doesn't fit is moved; two amounts that disagree are asked about. */
async function money(me) {
  await me.go('/goals');
  await me.press('Car', button);
  await me.press('Say what you can put away', button);
  await me.type('You can put away each month', '12000');
  await me.type('You have now, in no goal', '50000');
  await me.press('Save', { ...button, inside: 'Your money' });
  await saves(me, 'goals', 'what they have', 'v => v.monthlyBudget === 12000 && v.loose.rest === 50000');
  await me.press(/See what would fit$/, button);
  await me.press(/^Move it from 20\d\d to 20\d\d/, button);
  await saves(me, 'goals', 'the later date', 'v => v.goals[0].years > 4 && v.goals[0].target === 800000');
  await me.gone('See what would fit');
  await me.go('/invest');
  await me.sees(/of the ₹12,000 a month you can put away|all of the ₹12,000 a month/);
  await me.press('See your money', button);
  await me.type('You can put away each month', '20000');
  await me.press('Save', { ...button, inside: 'Your money' });
  await me.sees('₹20,000 a month you can put away');
  await me.go('/profile');
  await me.sees('You can put away ₹20,000 a month');
  await me.type('How much do you have to invest?', '80000');
  await saves(me, 'profile', 'the other amount', 'v => v.capital === 80000');
  await me.go('/goals');
  await me.press(/Which amount is right\?$/, button);
  await me.press(/^₹50,000, as I said here before/, radio);
  await me.press('Save', { ...button, inside: 'Your money' });
  await saves(me, 'profile', 'the amount they chose', 'v => v.capital === 50000');
  await me.reload();
  await me.sees(/Not in a goal ?₹50,000/);
  await me.gone('Which amount is right?');
}

/** The total a page shows, kept to compare with the next page's. */
const totals = (me, where, box) => me.holds(`comparing the total ${where}`, `(() => {
  const el = document.querySelector('${box}'), n = el && /₹([\\d,]{4,})/.exec(el.textContent)?.[1].replaceAll(',', '');
  if (!n) return false;
  const before = sessionStorage.getItem('total');
  sessionStorage.setItem('total', before ?? n);
  return !before || before === n;
})()`);

/** A goal's savings are shares that are in the list too. They say so once, and every page has the same total; new money goes by all of it. */
async function oneTotal(me) {
  await me.go('/checkup');
  await me.press('Bring in a whole list');
  await me.give(sample('zerodha-kite.csv'));
  await me.press('Bring in 6 holdings');
  await me.press('Keep them');
  await me.go('/goals');
  await me.press('Car', button);
  await me.type('Saved so far', '20000');
  await me.press(/Say which is which$/, button);
  await me.press('Choose which for Car', button);
  await me.press(/Tata Power/, { role: 'checkbox' });
  await me.press('Save', { ...button, inside: 'Where is the money for Car?' });
  await saves(me, 'goals', 'which holding is the goal’s', 'v => v.goals[0].holds.join() === "stock:TATAPOWER" && v.goals[0].away.rupees === 0');
  await me.press('Done', button);
  await me.gone('Say which is which');
  await me.sees('in What I own');
  await totals(me, 'on A goal', '.mo-line ~ .mo-line');
  await me.go('/checkup');
  await me.sees('of it is set aside for Car');
  await me.sees(/shares, for Car/);
  await totals(me, 'on What I own', '.cu-worth');
  await me.reload();
  await me.sees('of it is set aside for Car');
  await me.go('/invest');
  await me.type('Amount', '100000');
  await me.press('Next', button);
  await me.type('Years from now', '8');
  await me.press('Next', button);
  await me.press('Wait it out');
  await me.press('Yes');
  await me.heading(/credit card or personal loan/);
  await me.press('No');
  await me.heading('With what you have already');
  await me.sees('Nothing you own has to be sold');
  await totals(me, 'on Money to invest', '.iv-whole');
  await me.press('Split it on its own', radio);
  await me.sees('as if it were all you have');
}

// ── Practice ──────────────────────────────────────────────────────────────

async function practice(me) {
  await me.go('/paper-trading');
  await me.press('Infosys', button);
  await me.type('How many shares?', '5');
  await me.press('Review order');
  await me.press('Place practice order');
  await me.sees('You own 5 shares of Infosys Limited');
  await me.press('See my portfolio');
  await me.heading('Holdings (1)');
  await me.reload();
  await me.heading('Holdings (1)');
  await me.press('Sell', button);
  await me.press('Review order');
  await me.sees(/charges for buying and selling took ₹\d/);
  await me.press('Place practice order');
  await me.sees(/sold 5 shares|You sold/i);
  await saves(me, 'paper', 'the sale', 'v => v.positions.length === 0 && v.trades.length === 2');
}

// ── What I own ────────────────────────────────────────────────────────────

async function holdings(me) {
  await me.go('/checkup');
  await me.press('Bring in a whole list');
  await me.give(sample('zerodha-kite.csv'));
  await me.press('Bring in 6 holdings');
  await me.sees('6 holdings are in your list');
  await me.press('Keep them');
  await me.reload();
  await me.heading('Holdings (6)');
  await me.press('ITC Limited', button);
  await me.press('Remove from this list');
  await me.press('Remove', button);
  await me.heading('Holdings (5)');
  await me.press('Remove everything');
  await me.press('Remove all');
  await me.heading('See how your investments hold together');
  await me.reload();
  await me.heading('See how your investments hold together');
}

/** A share and a fund, each typed in, and what selling the share would leave. */
async function byHand(me) {
  await me.go('/checkup');
  await me.press('Add a holding');
  await me.type('Company or ETF', 'ITC');
  await me.press(/^ITC Limited/, { role: 'option' });
  await me.type('How many shares', '5');
  await me.type('Average price you paid for one', '310');
  await me.press('Add shares');
  await me.press('Mutual fund', radio);
  await me.type('Mutual fund', 'navi nifty 50');
  await me.press(/^Navi Nifty 50/, { role: 'option' });
  await me.type('Put in altogether', '2000');
  await me.type('Worth today', '2040');
  await me.press('Add fund', button);
  await me.press('Close', button);
  await me.reload();
  await me.heading('Holdings (2)');
}

/** Two ETFs added by hand, one by a symbol it had before, then thinking of selling one, then buying one with practice money. */
async function ownEtf(me) {
  await me.go('/checkup');
  for (const [words, name, qty, paid] of [['setfgold', /^SBI Gold ETF/, '10', '80'], ['niftybees', /Nippon India ETF Nifty 50 BeES/, '100', '250']]) {
    await me.press('Add a holding', button);
    await me.type('Company or ETF', words);
    await me.press(name, { role: 'option' });
    await me.type('How many units', qty);
    await me.type('Average price you paid for one', paid);
    await me.press('Add units', button);
    await me.sees(/Added/);
    await me.press('Close', button);
  }
  await saves(me, 'holdings', 'both', 'v => v.holdings.length === 2 && v.holdings.every(h => h.kind === "etf")');
  await me.reload();
  await me.heading('Holdings (2)');
  await me.press(/^SBI Gold ETF/, button);
  await me.press('Before you sell', link);
  await me.arrives(/^\/sell/);
  await me.sees('SBI Gold ETF');
  await me.press('Next: why');
  await me.press(/^It has risen/, radio);
  await me.sees('It holds gold');
  await me.press('Next: how much');
  await me.press('All of it', radio);
  await me.press(/^Next: what you.d get/);
  await me.heading('What reaches your bank');
  await me.go('/etfs/NIFTYBEES');
  await me.press('Try it with practice money', link);
  await me.type('How many units?', '5');
  await me.press('Review order');
  await me.press('Place practice order');
  await me.sees('You own 5 units of Nippon India ETF Nifty 50 BeES');
  await saves(me, 'paper', 'its kind', 'v => v.positions[0].etf === "equity"');
  await me.press('See my portfolio');
  await me.press('Sell', button);
  await me.type('How many units?', '2');
  await me.press('Review order');
  await me.press('Place practice order');
  await me.sees('You still own 3 units');
  await me.holds('making sure nobody is told off for a reason we never asked for', () => !document.body.innerText.includes('How you decided'));
}

// ── Looking things up ─────────────────────────────────────────────────────

const TIP = 'INFY will double in 2 months! Guaranteed returns. Buy now, target 2000. Join our Telegram group';
async function tip(me) {
  await me.go('/tip-check');
  await me.type('The message', TIP);
  await me.sees('Warning signs found');
  await me.press('Infosys Limited', button);
  await me.press("Open the company's page", { ...link, under: FIGURES });
  await me.arrives(/^\/stocks\/INFY/);
  await me.heading('Infosys Limited');
}

/** What somebody said on the phone, then a friend's word about an IPO. Neither names a company, so what comes next isn't about a share. */
async function call(me) {
  await me.go('/tip-check');
  await me.type('The message', 'A man called from my broker. He will trade for me if I give him my login and OTP');
  await me.sees('Keep your password and OTP to yourself');
  await me.sees('Stop here.');
  await me.sees("Did they say they're from your broker or bank?");
  await me.heading('Warn others who got it');
  if (await me.has('Already bought it?')) throw new Error('a call about a password is answered as if it were about a share');
  await me.type('The message', 'Apply in this IPO, GMP is 80%, sure listing gain');
  await me.sees('Is it about an IPO?');
  await me.sees('Ask which company it means, and why.');
  await me.press('See how past IPOs did on theirs', link);
  await me.arrives(/^\/ipo/);
}

/** What a phone does when a message is shared with the installed app: it posts a form to the address in the manifest. */
const shareWith = (me, text) => me.tab.run(async words => {
  const to = (await (await fetch(document.querySelector('link[rel=manifest]').href)).json()).share_target;
  const form = Object.assign(document.createElement('form'), { method: to.method, action: to.action, enctype: to.enctype });
  form.append(Object.assign(document.createElement('input'), { type: 'hidden', name: to.params.text, value: words }));
  document.body.append(form);
  setTimeout(() => form.submit());
}, text);
const inBox = (me, words) => me.holds('waiting for the message to be in the box', w => (document.querySelector('textarea')?.value ?? '').startsWith(w), words);
const nowhereElse = (me, words) => me.holds('making sure the message is in no address and nothing saved', async w => location.href.endsWith('/tip-check') && !JSON.stringify({ ...localStorage }).includes(w)
  && !(await Promise.all((await caches.keys()).map(async n => (await (await caches.open(n)).keys()).map(r => r.url)))).flat().some(u => u.includes('shared')), words);

/** A message shared from a chat: on a phone that isn't ready, then on one that is, and the next one after that. An answer goes back to the group. */
async function shared(me) {
  await me.go('/tip-check');
  await shareWith(me, TIP);
  await me.sees('It came to our server instead, which dropped it without opening or keeping it');
  await me.arrives('/tip-check');
  await me.go(`/course/${LESSONS[0].id}`);
  await keptForOffline(me);
  await shareWith(me, TIP);
  await me.arrives('/tip-check');
  await inBox(me, TIP);
  await me.sees('Nobody can promise a return on shares');
  await nowhereElse(me, 'INFY will double');
  if (await me.has('Do you get messages like this often?', { role: 'heading' })) throw new Error('the home screen is offered with the first tip');
  await me.press('Infosys Limited', button);
  await me.press('Write an answer');
  await me.holds('waiting for the answer to name the share and the day', () => /^I looked at this message about Infosys on \d+ \w+ \d{4}\./.test([...document.querySelectorAll('textarea')].at(-1)?.value));
  await me.type('Your answer', 'Does anyone know where this came from?');
  await me.press('Copy the answer');
  await me.sees(/Copied\. Paste it in the chat|didn't allow copying/);
  await me.reload();
  await me.holds('waiting for the message to be gone', () => document.querySelector('textarea')?.value === '');
  if (await me.has(/didn't reach this page/, { role: 'alert' })) throw new Error('loading the page again says that a message was lost');
  // The next one. A hidden browser makes no offer to install by itself, so one is made here.
  await me.go('/tip-check');
  await shareWith(me, 'Suzlon le lo bhai, 1 mahine me paisa double, pakka');
  await inBox(me, 'Suzlon le lo');
  await me.tab.run(() => dispatchEvent(Object.assign(new Event('beforeinstallprompt', { cancelable: true }), { prompt: async () => {}, userChoice: Promise.resolve({ outcome: 'accepted' }) })));
  await me.heading('Do you get messages like this often?');
  await me.press('No, thanks');
  await me.gone('Do you get messages like this often?');
  const { 'stocksense.install': no, 'stocksense.tips': tips } = await me.kept();
  if (no !== 'no' || tips !== '2') throw new Error(`it kept ${no} and ${tips}`);
}
const sharedDown = async me => {
  await me.go(`/course/${LESSONS[0].id}`);
  await me.holds('waiting for the worker', () => !!navigator.serviceWorker.controller);
  await shareWith(me, TIP);
  await inBox(me, TIP);
  await me.sees('Nobody can promise a return on shares');
  await me.press('Write an answer');
  await me.sees('Your answer');
};

/** A list, one of its companies, and Back to the same list. */
async function screener(me) {
  await me.go('/screener');
  await me.press('Good returns, little debt');
  await me.arrives(/min_roe=18/);
  const list = await me.tab.run(() => location.search);
  await me.press(/Limited$/, link);
  await me.arrives(/^\/stocks\/[A-Z]/);
  await me.press('Before you buy', { role: 'tab' });
  await me.press('Holders', { role: 'tab' });
  await me.arrives(/tab=holders/);
  await me.go('/screener' + list);
  await me.press(/Limited$/, link);
  await me.arrives(/^\/stocks\/[A-Z]/);
  await me.back();
  await me.arrives('/screener' + list);
  await me.press(/Limited$/, link);
  await me.arrives(/^\/stocks\/[A-Z]/);
}

async function fund(me) {
  await me.go('/funds');
  await me.type('Search a fund or company', 'parag parikh flexi');
  await me.press('Parag Parikh Flexi Cap Fund');
  await me.arrives(/^\/funds\/122639-parag-parikh-flexi-cap/);
  await me.heading('Parag Parikh Flexi Cap Fund');
  await me.press('5 years', radio);
  await me.press('Compare with similar funds', link);
  await me.arrives(/^\/funds\?/);
  await me.press(/^Compare /, button); // the one they came from is already in
  await me.press('Side by side', link);
  await me.arrives(/^\/funds\?compare=/);
  await me.heading('Funds side by side');
  await me.type('Add another fund', 'nifty 50 index');
  await me.press(/Nifty 50 Index Fund/i, { role: 'option' });
  await me.arrives(/compare=\d+(,|%2C)\d+(,|%2C)\d+/);
  await me.press(/^Remove /, button);
  await me.arrives(/compare=\d+(,|%2C)\d+$/);
  await me.back();
  await me.arrives(/compare=\d+(,|%2C)\d+(,|%2C)\d+/);
}

/** An ETF somebody was told about: the message names it, its price is far above what it holds, and the list has calmer ones. */
async function etf(me) {
  await me.go('/tip-check');
  await me.type('The message', 'Buy MAFANG target 400 in 1 month');
  me.expects(/404 .*\/stocks\/MAFANG/); // it asks for a company first, and there is none by that name
  await me.press(/NYSE FANG\+ ETF/, button);
  await me.sees('MAFANG is an ETF, not a company’s share');
  await me.press('Everything we have on this ETF', link);
  await me.arrives('/etfs/MAFANG');
  await me.sees("How far it has strayed in a year");
  await me.press('All ETFs', link);
  await me.arrives('/etfs');
  await me.press('Gold', button);
  await me.arrives('/etfs?kind=gold');
  await me.press('Nippon India ETF Gold BeES', link);
  await me.arrives('/etfs/GOLDBEES');
  await me.sees('How far it has strayed in a year');
  await me.back();
  await me.arrives('/etfs?kind=gold');
  await me.press('Search', button);
  await inSearch(me);
  await me.write('niftybees');
  await me.press(/Nippon India ETF Nifty 50 BeES/, { role: 'option' });
  await me.arrives('/etfs/NIFTYBEES');
}

/** Addresses in messages and bookmarks from before December 2026. */
async function oldAddresses(me) {
  for (const [old, now, title] of [
    ['/analysis?s=INFY&tab=holders', '/stocks/INFY?tab=holders', 'Infosys Limited'],
    ['/funds?code=122639', /^\/funds\/122639/, 'Parag Parikh Flexi Cap Fund'],
    ['/course?lesson=buying', '/course/buying', 'How buying a share works'],
    ['/themes?t=railways', '/themes/railways', /rail/i],
    ['/stocks', '/screener', 'Stocks'],
    ['/etfs/setfgold', '/etfs/SBIGOLD', /SBI Gold ETF/],
  ]) { await me.go(old); await me.arrives(now); await me.heading(title); }
}

const inSearch = me => me.holds('waiting for the search field to have the focus', () => document.activeElement?.getAttribute('role') === 'combobox');
/** Search with the keyboard alone. */
async function search(me) {
  await me.go('/dashboard');
  await me.press('Search', button); // on a phone it is a button; from here on, only keys
  await inSearch(me);
  await me.write('tata consultancy');
  await me.sees('Tata Consultancy Services Limited');
  await me.key('ArrowDown'); // to “Companies that make or do…”, and back
  await me.key('ArrowUp');
  await me.key('Enter');
  await me.arrives(/^\/stocks\/TCS/);
  await me.heading('Tata Consultancy Services Limited');
}

/** Leaves something in every corner that saves, and then wants all of it gone. */
async function forget(me) {
  await me.go('/course/why-invest');
  await saves(me, 'course', 'the lesson opened last', 'v => v.last === "why-invest"');
  await keptForOffline(me);
  await me.go('/stocks/INFY');
  await me.press('Watch', button);
  await saves(me, 'watchlist', 'the watched company', 'v => v.includes("INFY")');
  await me.go('/crash');
  await me.press(/^Start with ₹/);
  await me.sees('Decision 1 of');
  await me.go('/goals');
  await me.press('Car', button);
  await saves(me, 'goals', 'the goal', 'v => v.goals.length === 1');
  await me.go('/spot-the-trouble');
  await me.press('Read the first company');
  await me.go('/first-order');
  await me.press('My broker is registered with SEBI', { role: 'checkbox', under: LIST });
  await saves(me, 'firstOrder', 'the tick', 'v => v.checks.length === 1');
  await me.press('Settings', button);
  await me.press('Dark', radio);
  await me.press('Delete everything saved here');
  await me.press('Keep', button);
  const kept = Object.keys(await me.kept()).filter(k => k.startsWith('stocksense.'));
  if (kept.length < 7) throw new Error(`leaving things behind: only ${kept.join(', ')} were saved`);
  await me.press('Delete everything saved here');
  await me.press('Delete everything', button);
  await me.arrives('/');
  await me.gone('Welcome back');
  await me.holds('making sure nothing is left', async () => localStorage.length === 0 && !(await caches.keys()).length && !(await navigator.serviceWorker.getRegistrations()).length);
  await me.go('/goals');
  await me.heading('What are you saving for?');
}

/** Saves a copy, loses everything, and gets it back from the file. Then a second copy, locked, into a browser that has things of its own. */
async function keepCopy(me) {
  const folder = mkdtempSync(path.join(tmpdir(), 'stocksense-copy-'));
  await me.tab.cdp('Page.setDownloadBehavior', { behavior: 'allow', downloadPath: folder });
  // Moved aside under a name of its own: Chrome writes the next one of the day over it here.
  const saved = async as => {
    for (let i = 0; i < 100; i++, await new Promise(r => setTimeout(r, 100))) {
      const f = readdirSync(folder).find(x => /^stocksense-copy-.*\.txt$/.test(x) && statSync(path.join(folder, x)).size); // empty: Chrome is still writing it
      if (f) { renameSync(path.join(folder, f), path.join(folder, as)); return path.join(folder, as); }
    }
    throw new Error(`waiting for the file: there is ${readdirSync(folder).join(', ') || 'nothing'}`);
  };
  const ours = async () => Object.fromEntries(Object.entries(await me.kept()).filter(([k]) => k.startsWith('stocksense.') && k !== 'stocksense.copy'));
  const same = (a, b, what) => { for (const k of Object.keys(a)) if (a[k] !== b[k]) throw new Error(`${what}: ${k} was ${a[k]} and is ${b[k]}`); };
  try {
    await me.go(`/course/${LESSONS[0].id}`);
    await answer(me, LESSONS[0].quiz);
    await me.go('/goals');
    for (const [i, kind] of ['Car', 'Home down payment', 'Retirement', 'Emergency fund'].entries()) {
      if (i) await me.press('Add another goal', button);
      await me.press(kind, button);
      await saves(me, 'goals', kind, `v => v.goals.length === ${i + 1}`);
    }
    // Four goals are a lot to lose, so Home offers it once.
    await me.go('/dashboard');
    await me.press('Settings', button);
    await me.press('Dark', radio);
    await me.press('Close', button);
    await me.heading("Keep a copy of what you've entered");
    const before = await ours();
    await me.press('Save a copy', button);
    await me.sees('4 goals');
    await me.sees('1 finished');
    await me.press('Save the file', button);
    await me.sees('Your browser is saving stocksense-copy-');
    const file = await saved('open.txt');
    if (!readFileSync(file, 'utf8').includes('"stocksense.goals"')) throw new Error('the file has no goals in it');
    await me.press('Close', button);
    await me.gone("Keep a copy of what you've entered");

    await me.press('Settings', button);
    await me.press('Delete everything saved here');
    await me.press('Delete everything', button);
    await me.arrives('/');
    await me.holds('making sure nothing is left', () => localStorage.length === 0);

    // The front page, which is where a new phone starts too.
    await me.press('Bring a copy in', button);
    await me.give(sample('zerodha-kite.csv'));
    await me.sees("This isn't a StockSense copy");
    await me.give(file);
    await me.sees('4 goals');
    await me.press('Bring it in', button);
    await me.sees('Your copy is in.');
    same(before, await ours(), 'after bringing it back');
    await me.press('Go to Home', button);
    await me.arrives('/dashboard');
    await me.heading('What to do next');
    await me.holds('waiting for the dark theme', () => document.documentElement.dataset.theme === 'dark');

    // Locked this time, and brought into a browser that has changed since.
    await me.press('Settings', button);
    await me.press('Save a copy', button);
    await me.press('Lock it with a password', { role: 'switch' });
    await me.type('A new password, only for this file', 'mango-rickshaw-seven');
    await me.type('The same password again', 'mango-rickshaw');
    await me.press('Save the file', button);
    await me.sentBack('The same password again', 'aren’t the same');
    await me.type('The same password again', 'mango-rickshaw-seven');
    await me.press('Save the file', button);
    await me.sees('Your browser is saving stocksense-copy-');
    const locked = await saved('locked.txt');
    if (/goals|Car/.test(readFileSync(locked, 'utf8').replace(/"data":"[^"]+"/, ''))) throw new Error('the locked file shows what is in it');
    await me.tab.run(() => { const s = JSON.parse(localStorage.getItem('stocksense.goals')); localStorage.setItem('stocksense.goals', JSON.stringify({ ...s, goals: s.goals.slice(0, 1).map(g => ({ ...g, name: 'Scooter' })) })); });
    await me.go('/goals');
    const here = await ours();
    await me.press('Settings', button);
    await me.press('Bring a copy in', button);
    await me.give(locked);
    await me.type("The file's password", 'wrong-password');
    await me.press('Open it', button);
    await me.sees("That password doesn't open this file");
    await me.type("The file's password", 'mango-rickshaw-seven');
    await me.press('Open it', button);
    await me.press('Keep both', radio);
    await me.sees('5 goals');
    await me.press('Add from the copy', button);
    await me.sees('Your copy is in.');
    await saves(me, 'goals', 'all five goals', 'v => v.goals.length === 5 && v.goals[0].name === "Scooter"');
    await me.press('Undo', button);
    await me.sees('Everything here is as it was before');
    same(here, await ours(), 'after undoing');
  } finally { rmSync(folder, { recursive: true, force: true }); }
}

// ── All of it ─────────────────────────────────────────────────────────────

/** Every page there is a way to, from its tab. */
async function lookRound(me) {
  await me.go('/dashboard');
  await me.press(MARKET);
  for (const d of DESTINATIONS) {
    await me.press(d.label, link);
    await me.arrives(at => at.split('?')[0] === PATHS[d.opens]);
    for (const t of d.tabs) for (const p of t.pages) {
      if (d.tabs.length > 1) await me.press(t.label, { ...link, inside: d.label });
      if (t.pages.length > 1) await me.press(p.label, link);
      await me.arrives(at => at.split('?')[0] === PATHS[p.page]);
      await me.holds('waiting for the page to finish loading', () => !!document.querySelector('main h1') && !document.querySelector('main [aria-busy="true"]'));
    }
  }
  for (const p of SITE_PAGES) { await me.press(p.label, link); await me.arrives(PATHS[p.page]); }
}

/** The connection goes and comes back: "Try again" has to bring what was missing. */
/** From an everyday word to a company's own words. What was typed stays out of the address, and Back finds it again. */
async function work(me) {
  await me.go('/find-by-work');
  await me.press(/^Railway wagons and coaches/, button);
  await me.heading('Railway wagons and coaches');
  await me.type('Companies that make or do…', 'who sells sona?');
  await me.press('Find', button);
  await me.heading('Jewellery');
  await me.sees('of its sales');
  await me.type('Money you have to invest', '500');
  await me.sees(/more than your ₹500/);
  await me.press(/^Titan/, link);
  await me.arrives(/^\/stocks\/TITAN/);
  await me.sees('How it earns its money');
  await me.back();
  await me.arrives('/find-by-work');
  await me.heading('Jewellery');
}
const workDown = async me => {
  await me.go('/find-by-work');
  await me.sees("We couldn't load what companies do");
  await me.press('Try again', button);
  await me.sees("We couldn't load what companies do");
};

async function tryAgain(me) {
  for (const [path, wrong, right] of [
    ['/screener', "We couldn't load the companies", /Limited$/], ['/crash', "We couldn't load the market history", /^Start with ₹/],
    ['/themes', "We couldn't load the themes", /railways/i], ['/first-order', "We couldn't load a price", 'Choose another company'],
    ['/funds?q=parag', "We couldn't load the funds", /^Parag Parikh/], ['/tip-check?s=INFY', "The share's figures didn't load", FIGURES],
    ['/etfs', "We couldn't load the ETFs", /^Nippon India/],
  ]) {
    await me.cutOff(true);
    await me.go(path);
    await me.sees(wrong);
    await me.cutOff(false);
    await me.press('Try again', button);
    await me.shown(right);
  }
}

/** Sheets whose code comes after the page: pressed before it is there, on a weak signal and with none. The focus goes in, and back to the button. */
async function lateSheets(me) {
  await me.go('/goals');
  await me.press('Car', button);
  await saves(me, 'goals', 'the car', 'v => v.goals.length === 1');
  const real = /^(?!Not here yet)./;
  let late = 0;
  for (const [path, press, title, first] of [
    ['/goals', 'Say what you can put away', 'Your money'], ['/goals', 'Follow this goal', real, /^Car/], ['/goals', /^Shares .*₹/, real, /^Car/],
    ['/checkup', 'Add a holding', 'Add a holding'], ['/paper-trading', 'Infosys', real],
  ]) {
    const open = async () => { await me.go(path); if (first) await me.press(first, button); await me.shown(press, button); };
    // No signal: the sheet says so, and the same press again brings it.
    await open();
    await me.noConnection(true);
    await me.press(press, button);
    await me.focusIn(/./);
    const without = await me.has('Try again', button);
    await me.noConnection(false);
    if (without) { late++; await me.press('Try again', button); await me.focusIn(title); }
    await me.key('Escape');
    await me.focusAt(press);
    // A weak one: it comes late.
    await open();
    await me.slow(1500);
    await me.press(press, button);
    await me.focusIn(title);
    await me.key('Escape');
    await me.focusAt(press);
    await me.slow(0);
  }
  if (!late) throw new Error('no sheet was pressed before its code came, so this tried nothing');
}

// ── With the API unreachable ──────────────────────────────────────────────

/** Pages that can do nothing without it say so, and never leave someone waiting. */
async function saysSo(me) {
  for (const [path, words, under] of [
    ['/dashboard', "Market data didn't load", MARKET], ['/crash', "We couldn't load the market history"], ['/first-order', "We couldn't load a price"],
    ['/screener', "We couldn't load the companies"], ['/funds?q=parag', "We couldn't load the funds"], ['/themes', "We couldn't load the themes"], ['/etfs', "We couldn't load the ETFs"],
    ['/ipo', "We couldn't load today's IPOs"], ['/rhp-analyser', "We couldn't load the ones already checked"], ['/geopolitics-engine', "Today's headlines aren't loading"],
    ['/learn', "We couldn't load today's ranges"], ['/compare?s=INFY,TCS', "Company data didn't load"], ['/tip-check?s=INFY', "The share's figures didn't load"],
  ]) {
    await me.go(path);
    if (under) await me.press(under);
    await me.sees(words);
    if (!await me.has('Try again', button)) throw new Error(`${path} says what is wrong and offers no way to try again`);
    await me.holds(`waiting for ${path} to stop loading`, () => !document.querySelector('main [aria-busy="true"]'));
  }
  // A page the server never drew before can't be drawn now. It has to say so, and not that the fund doesn't exist.
  // No journey or list leads to this one, so the server never has.
  me.expects(/500|Minified React error #441/);
  await me.go('/funds/100033');
  await me.sees(/couldn't load this fund/);
}

const orderDown = async me => {
  await me.go('/paper-trading');
  await me.sees("Prices aren't loading");
  await me.press('Infosys', button);
  await me.sees("The price didn't load");
  await me.press('Close', button);
};
const sipDown = async me => {
  await me.go('/first-sip');
  await me.press('carry on with a made-up fund');
  await me.press('Start the rehearsal');
  await sipSteps(me);
};
const holdingsDown = async me => {
  await me.go('/checkup');
  await me.press('Bring in a whole list');
  await me.sees("We couldn't load the list of companies and funds");
  await me.press('Try again', button);
  await me.sees("We couldn't load the list of companies and funds");
};
const searchDown = async me => {
  await me.go('/dashboard');
  await me.press('Search', button);
  await inSearch(me);
  await me.write('tata consultancy');
  await me.sees("Company search isn't answering right now");
};
const tipDown = async me => {
  await me.go('/tip-check');
  await me.type('The message', TIP);
  await me.sees('Nobody can promise a return on shares');
};

export const JOURNEYS = [
  { id: 'lesson', up: firstLesson, down: firstLesson },
  { id: 'no-connection', up: noConnection },
  { id: 'look-back', up: lookBack },
  { id: 'metric', up: metric, down: metricDown },
  { id: 'plan', up: plan, down: me => plan(me, { apiDown: true }) },
  { id: 'money', up: money, down: money },
  { id: 'one-total', up: oneTotal },
  { id: 'first-order', up: firstOrder },
  { id: 'sell', up: sell, down: sellDown },
  { id: 'first-sip', up: firstSip, down: sipDown },
  { id: 'sip-mended', up: sipMended },
  { id: 'crash', up: crash },
  { id: 'spot', up: spot, down: spot },
  { id: 'tip', up: tip, down: tipDown },
  { id: 'call', up: call },
  { id: 'shared', up: shared, down: sharedDown },
  { id: 'practice', up: practice, down: orderDown },
  { id: 'holdings', up: holdings, down: holdingsDown },
  { id: 'by-hand', up: byHand },
  { id: 'own-etf', up: ownEtf },
  { id: 'screener', up: screener },
  { id: 'work', up: work, down: workDown },
  { id: 'fund', up: fund },
  { id: 'etf', up: etf },
  { id: 'old-addresses', up: oldAddresses },
  { id: 'search', up: search, down: searchDown },
  { id: 'forget', up: forget },
  { id: 'keep-copy', up: keepCopy, down: keepCopy },
  { id: 'look-round', up: lookRound, down: lookRound },
  { id: 'try-again', up: tryAgain },
  { id: 'late-sheets', up: lateSheets },
  { id: 'says-so', down: saysSo },
];
