import { LESSONS } from '../lib/course.ts';

const quiz = async (p, n) => {
  await p.tab.run(r => { [...document.querySelectorAll('main fieldset')].forEach((f, i) => f.querySelectorAll('input')[r[i]].click()); }, LESSONS[n - 1].quiz.map(q => q.options.findIndex(o => o.correct)));
  await p.press('Check my answers');
};
const TIP = 'URGENT!! Buy Suzlon now at 45, target 90 in 2 months. Operator is entering tomorrow. 100% sure shot. Join our VIP Telegram group https://t.me/vipcalls only 20 seats left';
/** As a broker's website shows it, copied off the page. */
const EIGHT = `Instrument\tQty.\tAvg. cost
INFY\t10\t1450
TCS\t4\t3600
HDFCBANK\t12\t820
ITC\t40\t410
TATAMOTORS\t15\t640
RELIANCE\t8\t1290
SUZLON\t200\t58
IRCTC\t10\t790`;

/** The rehearsal of a first purchase of a fund, from its first question to the end. */
const sip = async p => {
  await p.see('First SIP, KYC'); await p.press('I’ve never done it'); await p.press('Next');
  await p.see('First SIP, where'); await p.press('The fund house itself'); await p.press('Next');
  await p.see('First SIP, the name'); await p.tab.run(() => [...document.querySelectorAll('main .fs-ask label')].at(-1).click()); await p.press('Next');
  await p.see('First SIP, the payment'); await p.tab.run(() => { const l = [...document.querySelectorAll('main .fs-ask label')].find(x => x.innerText.startsWith('Twice')); l?.click(); }); await p.press('Next');
  await p.see('First SIP, the first month'); await p.tab.run(() => document.querySelector('main .fs-ask label').click()); await p.press('Next');
  await p.see('First SIP, the years after'); await p.press('Carry on'); await p.press('After 8 months'); await p.press('Have the money there', { quiet: true });
  await p.press('Next'); await p.see('First SIP, the end');
};

export const WALKS = [
  { id: 'student', who: 'A student with ₹5,000', async walk(p) {
    await p.go('/'); await p.see('Landing');
    await p.press('Start learning'); await p.see('Lesson 1');
    await quiz(p, 1); await p.see('Lesson 1, marked');
    for (let n = 2; n <= 3; n++) { await p.press('Next: ', { quiet: n > 2 }); await quiz(p, n); }
    await p.press('Next: ', { quiet: true }); await p.see('Lesson 4, buying');
    await p.press('Open Practice'); await p.see('Practice, first time');
    await p.press('Buy with virtual money'); await p.see('Order: choose');
    await p.press('Infosys'); await p.see('Order: how many');
    await p.press('Review order'); await p.see('Order: review');
    await p.press('Place practice order'); await p.see('Order: done');
    await p.press('See my portfolio'); await p.see('Practice, after one trade');
    await p.press('Back to the lesson'); await quiz(p, 4);
    for (let n = 5; n <= 9; n++) { await p.press('Next: ', { quiet: true }); await quiz(p, n); }
    await p.see('Lesson 9, marked');
    await p.press('Next: '); await p.see('Money to invest, 1');
    await p.type('main input[inputmode]', '5000'); await p.press('Next');
    await p.see('Money to invest, 2'); await p.press('Next'); await p.see('Money to invest, 3');
    await p.press('Wait it out'); await p.see('Money to invest, 4');
    await p.press('Yes'); await p.see('Money to invest, 5');
    await p.press('No'); await p.see('The plan for ₹5,000');
    await p.press('Save this plan'); await p.see('Save the plan');
    await p.press('Save'); await p.see('Plan saved');
    await p.press('Practise this plan'); await p.see('Practise the plan');
    await p.press('Cancel');
    await p.press('Home', { sel: '.nx-tabbar a' }); await p.see('Home, plan saved');
    await p.press('Start the rehearsal'); await p.see('First SIP, set up');
    await p.press('Start the rehearsal'); await sip(p);
    await p.go('/dashboard'); await p.see('Home, last step');
  } },
  { id: 'saver', who: 'Salaried, ₹20 lakh for a house in 7 years', async walk(p) {
    await p.go('/'); await p.see('Landing');
    await p.press('I’m saving for something'); await p.see('A goal, first time');
    await p.press('Home down payment'); await p.see('The goal, open');
    await p.press('Change how you'); await p.see('Risk');
    await p.press('Close');
    await p.press('Shares', { sel: 'main .gl-split button, main .gl-split a' }); await p.see('Funds for the shares part');
    await p.press('Close');
    await p.press('Rehearse your first SIP'); await p.see('First SIP, set up');
    await p.go('/goals?goal=1');
    await p.press('Follow this goal'); await p.see('Follow'); await p.press('Start following'); await p.see('Goal, followed');
  } },
  { id: 'tip', who: 'Sent a WhatsApp tip', async walk(p) {
    await p.go('/'); await p.see('Landing');
    await p.press('Someone sent me a tip'); await p.see('Tip check, empty');
    await p.type('main textarea', TIP); await p.see('Tip check, read');
    await p.press('Suzlon Energy'); await p.see('Tip check, share chosen');
    await p.press('Open the company'); await p.see('The company’s page');
  } },
  { id: 'owner', who: 'Owns eight shares at a broker', async walk(p) {
    await p.go('/'); await p.see('Landing');
    await p.press('I already own'); await p.see('What I own, empty');
    await p.press('Bring in a whole list'); await p.see('Bring in');
    await p.type('dialog textarea', EIGHT); await p.press('Read what I pasted'); await p.see('Look it over');
    await p.press('Bring in '); await p.see('What I own, eight shares');
    await p.press('Infosys', { sel: 'main button, main a' }); await p.see('One holding');
  } },
  { id: 'order', who: 'Later: rehearsing an order for a share', async walk(p) {
    await p.go('/first-order'); await p.see('First order, set up');
    await p.press('Open the order screen'); await p.see('First order, the screen');
    await p.press('Buy '); await p.see('First order, the day');
    await p.press('Let the '); await p.press('Go to the next'); await p.see('First order, after');
  } },
];
