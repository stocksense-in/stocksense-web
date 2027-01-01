// Questions for looking back at a lesson some days after it: three for each, none of them from its quiz. Each puts the lesson's
// idea to work on a small made-up case. They bring in no fact the lesson doesn't have (its sources: docs/course-sources.md).
// `from` is a phrase in the paragraph that explains the answer. The page links there, and lib/recallQuestions.test.ts fails
// when the phrase is gone, so whoever changes a lesson reads its questions again. An `id` is saved in browsers: never reuse one.
import type { Lesson, Question } from './course';
import { withRules } from './rulesLessons.ts';

export interface RecallQuestion extends Question { id: string; from: string }

const WRITTEN: Record<string, RecallQuestion[]> = {
  // ── Your first trade ──
  'why-invest': [
    {
      id: 'why-1', from: 'When your money earns less than inflation',
      q: 'Meera’s ₹50,000 earns 4% in a year. The things she buys go up by 6% over the same year. What can she buy with it now?',
      options: [
        { text: 'More than before: her balance went up by ₹2,000' },
        { text: 'The same as before' },
        { text: 'A little less than before', correct: true },
      ],
      why: 'What cost ₹50,000 now costs ₹53,000, and she has ₹52,000. The balance grew, but prices grew more.',
    },
    {
      id: 'why-2', from: 'the rule of 72',
      q: 'Money in a fund grows 6% a year. By the rule of 72, about when has ₹1,00,000 become ₹4,00,000?',
      options: [
        { text: 'After 12 years' },
        { text: 'After 24 years', correct: true },
        { text: 'After 48 years' },
      ],
      why: '72 ÷ 6 = 12 years to double. It has to double twice, to ₹2,00,000 and then to ₹4,00,000, so about 24 years.',
    },
    {
      id: 'why-3', from: 'Compounding needs time more than it needs a big amount',
      q: 'Asha puts in ₹1,00,000 at 25. Ravi puts in ₹2,00,000 at 45. Neither adds more, and suppose both earn 10% a year. Who has more at 65?',
      options: [
        { text: 'Asha, by a long way', correct: true },
        { text: 'Ravi, because he put in twice as much' },
        { text: 'They end up about level' },
      ],
      why: 'Asha’s money grows for 40 years, to about ₹45 lakh. Ravi’s has 20 years and reaches about ₹13.5 lakh. Twice the time did more than twice the money.',
    },
  ],
  options: [
    {
      id: 'opt-1', from: 'Deposits of up to ₹5 lakh per person per bank',
      q: 'Kiran has ₹8 lakh in fixed deposits, all at one bank. How much of it is insured if the bank fails?',
      options: [
        { text: '₹5 lakh', correct: true },
        { text: 'All ₹8 lakh' },
        { text: 'Nothing' },
      ],
      why: 'The insurance covers up to ₹5 lakh for each person at each bank. With ₹4 lakh at each of two banks, all of it would be covered.',
    },
    {
      id: 'opt-2', from: 'the interest is taxed at your income-tax slab rate',
      q: 'Rohan’s FD pays 7% a year, and he pays 30% tax on the interest. Prices rise 5% a year. How is this money doing?',
      options: [
        { text: 'Growing 7% a year faster than prices' },
        { text: 'Growing 2% a year faster than prices' },
        { text: 'Only about keeping up with prices', correct: true },
      ],
      why: 'Tax takes 30% of the 7%, which leaves 4.9%. That is about as much as prices rise. It is steady, but it isn’t growing.',
    },
    {
      id: 'opt-3', from: 'an ETF trades on the exchange like a share',
      q: 'Two funds copy the NIFTY 50: one is an index fund, the other an ETF. Sunil has no demat account and doesn’t want one. Which can he buy?',
      options: [
        { text: 'Neither, without a demat account' },
        { text: 'The index fund, from the fund house', correct: true },
        { text: 'The ETF' },
      ],
      why: 'An index fund is bought from the fund house, like any mutual fund. An ETF is bought on the exchange like a share, and that takes a demat account.',
    },
  ],
  demat: [
    {
      id: 'dem-1', from: 'they are recorded in your own demat account',
      q: 'You own 40 shares, and one day your broker’s business closes down. Whose are the shares?',
      options: [
        { text: 'The broker’s, until its debts are paid' },
        { text: 'Still yours, recorded in your own name', correct: true },
        { text: 'The exchange’s, which sells them for you' },
      ],
      why: 'The broker only sent your order. The 40 shares are recorded in your own demat account at NSDL or CDSL, in your name and not the broker’s.',
    },
    {
      id: 'dem-2', from: 'Choose a broker on things you can check',
      q: 'Broker A takes ₹20 a trade and nothing a year for the demat account. Broker B takes nothing a trade and ₹300 a year. You expect four trades a year. Which costs you less?',
      options: [
        { text: 'A, although it charges for each trade', correct: true },
        { text: 'B, which takes nothing for a trade' },
        { text: 'Neither: they cost the same' },
      ],
      why: 'A costs 4 × ₹20 = ₹80 a year, B ₹300. “Free trades” is only one part of the bill: add the yearly charge, and count your own trades.',
    },
    {
      id: 'dem-3', from: 'pay into a personal bank account',
      q: 'A man says he is from a registered broker and can open your account today. He wants ₹2,000 in his own bank account first. What do you do?',
      options: [
        { text: 'Pay, if he shows you the firm’s certificate' },
        { text: 'Pay ₹200 first, as a test' },
        { text: 'Pay nothing, whatever he shows you', correct: true },
      ],
      why: 'A registered firm won’t ask you to pay into a personal bank account. A real certificate for the firm says nothing about the man who shows it.',
    },
  ],
  buying: [
    {
      id: 'buy-1', from: 'A limit order names the most you will pay',
      q: 'A share is at ₹200. You place a limit order to buy at ₹205, and the price starts jumping about. What is the most you can pay for a share?',
      options: [
        { text: '₹200' },
        { text: 'Whatever sellers ask when it fills' },
        { text: '₹205', correct: true },
      ],
      why: 'The order fills at your limit or lower. If the price runs past ₹205 it waits, and may not fill at all. Paying whatever sellers ask is a market order.',
    },
    {
      id: 'buy-2', from: 'you trade on day T',
      q: 'You buy a share on Friday. The market is closed on Saturday and Sunday, and Monday is a holiday. When is it in your demat account?',
      options: [
        { text: 'On Saturday' },
        { text: 'On Tuesday', correct: true },
        { text: 'On Monday' },
      ],
      why: 'T+1 counts working days. Friday is T, and the next working day is Tuesday.',
    },
    {
      id: 'buy-3', from: 'Every trade also costs something beyond the price',
      q: 'You buy shares for ₹10,000 and sell them for ₹10,030. The charges were ₹12 when you bought and ₹26 when you sold. How did you do?',
      options: [
        { text: 'You lost ₹8', correct: true },
        { text: 'You made ₹30' },
        { text: 'You made ₹4' },
      ],
      why: 'The price gave you ₹30 and the two sets of charges took ₹38. Taking off only the selling charges is the easy mistake.',
    },
  ],
  reading: [
    {
      id: 'rea-1', from: 'how many rupees you pay for each rupee of yearly profit',
      q: 'A share costs ₹600, and the company earned ₹30 a share last year. A rival in the same sector has a P/E of 35. What can you say?',
      options: [
        { text: 'The share should rise until its P/E is 35 too' },
        { text: 'You pay ₹20 for ₹1 of its profit, less than at the rival', correct: true },
        { text: 'You pay ₹30 for ₹1 of its profit, a little less than at the rival' },
      ],
      why: '₹600 ÷ ₹30 is a P/E of 20. Lower can mean cheaper, or that buyers expect slower growth. Nothing makes the two meet.',
    },
    {
      id: 'rea-2', from: 'how much of each ₹100 of sales is left as profit',
      q: 'Company A sells ₹500 crore a year and keeps ₹25 crore as profit. Company B sells ₹200 crore and keeps ₹20 crore. Which has the higher net margin?',
      options: [
        { text: 'A, because it sells more' },
        { text: 'Neither: they are the same' },
        { text: 'B, although its profit is smaller', correct: true },
      ],
      why: 'B keeps ₹10 of every ₹100 it sells, A only ₹5. The margin compares profit with sales, so size doesn’t decide it.',
    },
    {
      id: 'rea-3', from: 'finish two sentences in writing',
      q: 'Three people write down why they are buying a share. Whose reason can still be checked a year from now?',
      options: [
        { text: '“Sales grew 15% a year, and it has very little debt for its size.”', correct: true },
        { text: '“It has gone up 40% since March, and it should keep going.”' },
        { text: '“Everyone I trust says this company is going places.”' },
      ],
      why: 'Sales and debt are in the company’s results, so you can look whether they still hold. The other two are about the price and other people, not the company.',
    },
  ],
  sizing: [
    {
      id: 'siz-1', from: 'Sizing and stops work together',
      q: 'Of your ₹2,00,000 you put ₹30,000 into one share, with a stop 10% below. The stop sells it at that price. How much of the ₹2,00,000 is gone?',
      options: [
        { text: '10%' },
        { text: '1.5%', correct: true },
        { text: '15%' },
      ],
      why: '10% of ₹30,000 is ₹3,000, and that is 1.5% of ₹2,00,000. A bad fall in one share stays small when the share is a small part.',
    },
    {
      id: 'siz-2', from: 'if a stock opens far below your stop',
      q: 'You buy at ₹100 and set a stop at ₹90. Bad news comes overnight, and the share opens at ₹70. About what price do you get?',
      options: [
        { text: '₹70, where the first buyers are', correct: true },
        { text: '₹90, where the stop was set' },
        { text: '₹100' },
      ],
      why: 'Nobody was buying at ₹90 any more, so it sells near ₹70. A stop can’t protect you from a jump. A modest amount in each share can.',
    },
    {
      id: 'siz-3', from: 'Five bank stocks are really one bet',
      q: 'Nita has ₹20,000 in each of five companies: four banks and a drug maker. Bad news for banks takes 30% off all four, and the drug maker doesn’t move. What has she lost of her ₹1,00,000?',
      options: [
        { text: '₹6,000' },
        { text: '₹30,000' },
        { text: '₹24,000', correct: true },
      ],
      why: '30% of the ₹80,000 in banks is ₹24,000. Five names looked spread out, but four of them were one bet.',
    },
  ],
  sips: [
    {
      id: 'sip-1', from: 'You buy more units when prices are low',
      q: 'You put ₹1,000 a month into a fund. A unit costs ₹50 in the first month and ₹40 in the second. How many units do you have after both?',
      options: [
        { text: '40' },
        { text: '45', correct: true },
        { text: '50' },
      ],
      why: '20 units at ₹50 and 25 at ₹40. The same ₹1,000 bought more after the fall, and you didn’t have to decide anything.',
    },
    {
      id: 'sip-2', from: 'keep an emergency fund of about six months',
      q: 'Farhan spends ₹25,000 a month and has ₹60,000 saved. He wants to start a SIP for a home in 12 years. What comes first?',
      options: [
        { text: 'The SIP, because time matters' },
        { text: 'An ELSS fund, to save tax too' },
        { text: 'Bringing his savings to about ₹1,50,000', correct: true },
      ],
      why: 'Six months of his expenses is ₹1,50,000. Without it, one bad month could make him sell the fund, perhaps in the middle of a fall.',
    },
    {
      id: 'sip-3', from: 'For goals less than about three years away',
      q: 'For eight years you have saved in an equity fund for a goal. It has done well, and you need ₹6 lakh of it in two years. What now?',
      options: [
        { text: 'Start moving the ₹6 lakh to an FD or a debt fund', correct: true },
        { text: 'Leave it where it is, since the fund has done well for eight years' },
        { text: 'Put more into it, to use the last two years' },
      ],
      why: 'A goal gets closer, so its place changes. With two years left there may be no time to recover from a fall, whatever the fund did before.',
    },
  ],
  mistakes: [
    {
      id: 'mis-1', from: 'Borrowing to invest',
      q: 'You have ₹20,000, borrow ₹80,000 and buy shares for ₹1,00,000. They fall 25%. Where does that leave you?',
      options: [
        { text: 'With ₹15,000 of your own money' },
        { text: 'With nothing left, and nothing owed' },
        { text: 'With nothing left, and ₹5,000 owed', correct: true },
      ],
      why: 'The shares are worth ₹75,000 and you owe ₹80,000. Without borrowing, the same fall would have taken ₹5,000 of your ₹20,000.',
    },
    {
      id: 'mis-2', from: 'Every buy and sell pays charges',
      q: 'Two friends own the same share. One holds it all year. The other sells it and buys it back once a month, and pays ₹130 in charges each time. The price ends where it began. How do they compare?',
      options: [
        { text: 'The one who traded is ₹1,560 behind', correct: true },
        { text: 'The one who traded is ahead' },
        { text: 'They are level' },
      ],
      why: '12 × ₹130 = ₹1,560. The one who traded has to earn that back before being any better off, and gains sold within a year are taxed as short-term.',
    },
    {
      id: 'mis-3', from: 'Judging a choice by how it turned out',
      q: 'You bought a company after checking that its debt is low and its sales grow. Three months later it is down 12%, the whole market is down 10%, and both facts still hold. Was it a bad choice?',
      options: [
        { text: 'Yes: a good choice would be up by now' },
        { text: 'You can’t tell that from the fall alone', correct: true },
        { text: 'No: it is sure to come back' },
      ],
      why: 'Over a few months luck and the market move a price more than your homework does. Your reasons were true and still are. That doesn’t promise a rise either.',
    },
  ],
  taxes: [
    {
      id: 'tax-1', from: 'Long-term capital gains (LTCG)',
      q: 'You sell listed shares after three years and gain ₹2,25,000. It is your only gain this year. What is the tax, before cess?',
      options: [
        { text: '{short225k}' },
        { text: '{due225k}', correct: true },
        { text: '{long225k}' },
      ],
      why: 'The first {free} of long-term gains is tax-free. {long} of the other {rest225k} is {due225k}. Taxing the whole gain gives {long225k}, and {short} is the short-term rate.',
    },
    {
      id: 'tax-2', from: 'A short-term loss can be set against',
      q: 'This year you have a short-term gain of ₹30,000 on one share and a long-term loss of ₹30,000 on another. How much of the gain is taxed?',
      options: [
        { text: 'All ₹30,000', correct: true },
        { text: 'None: they cancel out' },
        { text: 'Half of it' },
      ],
      why: 'A long-term loss counts only against long-term gains, so it can’t touch this one. You can carry it forward if you file on time. The other way round, a short-term loss works against both.',
    },
    {
      id: 'tax-3', from: 'Short-term capital gains (STCG)',
      q: 'You bought listed shares on 10 March 2026, and they are up ₹60,000. You have no other gains. Suppose the price stays put: how much less tax, before cess, by selling on 20 March 2027 and not on 1 March?',
      options: [
        { text: 'Nothing: a gain is a gain' },
        { text: '{rates60k} less' },
        { text: '{less60k} less', correct: true },
      ],
      why: 'On 1 March it is under {months} months: {short} of ₹60,000 is {short60k}. On 20 March it is long-term and inside the ₹{freeLakh} lakh that is tax-free. Of course the price won’t stay put.',
    },
  ],

  // ── After your first buy ──
  results: [
    {
      id: 'res-1', from: 'set each quarter beside the same quarter a year ago',
      q: 'A raincoat maker sold for ₹80 crore from July to September last year, ₹50 crore from April to June this year, and ₹88 crore from July to September this year. How fast is it growing?',
      options: [
        { text: 'About 10% a year', correct: true },
        { text: 'About 76% a year' },
        { text: 'Its sales are falling' },
      ],
      why: '₹88 crore against ₹80 crore in the same quarter a year ago is 10%. The 76% compares a rainy quarter with a dry one.',
    },
    {
      id: 'res-2', from: 'Look for one-offs',
      q: 'Profit went from ₹40 crore to ₹55 crore. The notes say ₹20 crore of it came from selling a building. How did the business itself do?',
      options: [
        { text: 'It earned ₹15 crore more' },
        { text: 'It earned ₹5 crore less', correct: true },
        { text: 'It earned ₹20 crore more' },
      ],
      why: 'Without the building, profit was ₹35 crore against ₹40 crore a year ago. The headline rose while the business slipped.',
    },
    {
      id: 'res-3', from: 'A share can fall on good results',
      q: 'Profit is up 20% on a year ago, the margin held, and there are no one-offs. The share falls 6% that day. What is the likeliest reading?',
      options: [
        { text: 'The company must be hiding something' },
        { text: 'The company has stopped growing' },
        { text: 'Buyers had hoped for even more', correct: true },
      ],
      why: 'The price already held what buyers expected. One day’s price is about those hopes. The run of quarters is about the business.',
    },
  ],
  checking: [
    {
      id: 'che-1', from: 'You often don’t need to sell at all',
      q: 'You planned half in shares and half in FDs. You now have ₹70,000 in shares and ₹50,000 in FDs. How much new money in FDs brings the plan back, without selling anything?',
      options: [
        { text: '₹10,000' },
        { text: '₹20,000', correct: true },
        { text: '₹60,000' },
      ],
      why: 'With ₹20,000 more, both sides are ₹70,000. ₹10,000 would be the amount to move if you sold shares, which can mean tax and charges.',
    },
    {
      id: 'che-2', from: 'At each review, ask four questions',
      q: 'At your yearly review every company is still what you bought, none has grown too big, the mix is 2 points off your plan, and the goal is nine years away. What do you do?',
      options: [
        { text: 'Sell the one that did worst' },
        { text: 'Swap one or two, to keep the list fresh' },
        { text: 'Nothing, until the next review', correct: true },
      ],
      why: 'All four answers are fine, and a small drift can wait. A review that ends in doing nothing has done its job.',
    },
    {
      id: 'che-3', from: 'Has any one holding grown too big',
      q: 'You put ₹10,000 into each of ten companies. One has tripled, and the other nine are where they were. How much of the whole is that one now?',
      options: [
        { text: '25%', correct: true },
        { text: '10%' },
        { text: '30%' },
      ],
      why: 'It is ₹30,000 of ₹1,20,000. You never bought more of it, yet a bad year for this one company now matters far more than it did.',
    },
  ],
  selling: [
    {
      id: 'sel-1', from: 'A share that falls 20% has to rise 25%',
      q: 'You paid ₹200 for a share, and it is at ₹150. How much does it have to rise to get back to ₹200?',
      options: [
        { text: '25%' },
        { text: '50%' },
        { text: 'About 33%', correct: true },
      ],
      why: 'It fell 25%, but the way back is ₹50 on ₹150, a third. The deeper the fall, the wider the gap between the two.',
    },
    {
      id: 'sel-2', from: 'if I had this money in cash today',
      q: 'Arun paid ₹500 for a share that is now ₹350. Its customers are leaving, and he wouldn’t buy it today. He plans to sell once it is back at ₹500. What is wrong with that?',
      options: [
        { text: 'The ₹500 matters only to him', correct: true },
        { text: 'He should wait for ₹510' },
        { text: 'Nothing: no sale, no loss' },
      ],
      why: 'The market doesn’t know what he paid, so nothing pulls the price back to ₹500. He has already answered the useful question: he wouldn’t buy it today.',
    },
    {
      id: 'sel-3', from: 'There are three good reasons to sell',
      q: 'You bought a company for its rising sales and low debt. Two years on it is up 60%, both still hold, it is 8% of what you own, and you don’t need the money. Is there a good reason to sell?',
      options: [
        { text: 'Yes: take the gain while it’s there' },
        { text: 'No: your reasons all still hold', correct: true },
        { text: 'Yes: it is due for a fall' },
      ],
      why: 'Your reason still holds, it hasn’t grown too big, and you don’t need the money. “It has gone up” isn’t on the list: a good company passes many new highs.',
    },
  ],
  'choosing-fund': [
    {
      id: 'cho-1', from: 'Cost is the part you can know beforehand',
      q: 'You have ₹2,00,000 for one of two funds that hold the same shares. One costs 0.3% a year in total, the other 1.5%. About how much more does the dearer one take in the first year?',
      options: [
        { text: '₹240' },
        { text: '₹2,400', correct: true },
        { text: '₹24,000' },
      ],
      why: '₹600 against ₹3,000. It is taken every year, and what is taken can’t grow for you, so the gap widens with time.',
    },
    {
      id: 'cho-2', from: 'Compare one fund’s total with another’s total',
      q: 'Fund X’s page gives a base expense ratio of 0.9%. Fund Y’s page gives a total of 1.0%. Which costs less?',
      options: [
        { text: 'X, at 0.9% a year' },
        { text: 'Y, at 1.0% a year' },
        { text: 'You can’t tell until you see X’s total', correct: true },
      ],
      why: 'Trading costs and taxes are added to X’s 0.9% to make its total. Find that figure first, then compare total with total.',
    },
    {
      id: 'cho-3', from: 'how often the fund beat similar funds',
      q: 'Fund A made 48% last year, and beat similar funds in 4 of its last 10 three-year stretches. Fund B made 17%, and beat them in 8 of 10. Which figure tells you most about how steady a fund is?',
      options: [
        { text: 'The 8 in 10', correct: true },
        { text: 'The 48%' },
        { text: 'The 17%' },
      ],
      why: 'One year can be luck, up or down. Ten stretches show a habit. It still doesn’t promise the next one.',
    },
  ],
  'regular-direct': [
    {
      id: 'reg-1', from: 'ELSS units can’t be moved until three years after each was bought',
      q: 'You bought units of an ELSS fund’s regular plan on 5 June 2024, and more on 5 June 2025. Which can you move to the direct plan on 1 July 2027?',
      options: [
        { text: 'All of them' },
        { text: 'None of them until June 2028' },
        { text: 'Only those from 2024', correct: true },
      ],
      why: 'Each purchase has three years of its own. The units from 2025 are free in June 2028. Moving counts as a sale, so look at the tax first.',
    },
    {
      id: 'reg-2', from: 'The regular plan also has its own unit value',
      q: 'A list shows one fund twice, with unit values of ₹82.40 and ₹91.10. Everything else is the same. Which is the direct plan?',
      options: [
        { text: 'The one at ₹82.40' },
        { text: 'The one at ₹91.10', correct: true },
        { text: 'It could be either' },
      ],
      why: 'Both began alike, but the commission has come out of the regular plan every year, so its unit value has fallen behind. A lower unit value isn’t a bargain.',
    },
    {
      id: 'reg-3', from: 'A regular plan isn’t a trick',
      q: 'The regular plan costs Leela about ₹2,000 a year more. Her distributor does the paperwork, and talked her out of selling in the last fall. What is fair to say?',
      options: [
        { text: 'She pays ₹2,000 a year for help, and can judge if it is worth it', correct: true },
        { text: 'She is being cheated, and should switch every unit today' },
        { text: 'The help is free, because nobody has ever sent her a bill for it' },
      ],
      why: 'The commission is the price of the help. If she wouldn’t manage without it, it can be worth paying. What matters is that she knows what it costs.',
    },
  ],
  'small-companies': [
    {
      id: 'sma-1', from: 'Getting out can be hard as well',
      q: 'You hold ₹3,00,000 of a share. On a usual day about ₹1,50,000 of it changes hands. You want to be out today. What is likely?',
      options: [
        { text: 'It all sells at the price on the screen' },
        { text: 'The exchange buys what nobody else wants' },
        { text: 'You push the price down, and may not sell it all', correct: true },
      ],
      why: 'You are trying to sell twice as much as people usually buy in a day. The price on the screen is for a few shares, not for all of yours.',
    },
    {
      id: 'sma-2', from: 'This site uses fixed lines close to those',
      q: 'A company is worth ₹24,000 crore on the exchange. What does this site call it?',
      options: [
        { text: 'Small', correct: true },
        { text: 'Mid-sized' },
        { text: 'Large' },
      ],
      why: 'Anything below ₹30,000 crore is small here. ₹24,000 crore sounds huge, but large begins at ₹1 lakh crore. So “small” covers very different companies.',
    },
    {
      id: 'sma-3', from: 'Only use money you can leave for seven years',
      q: 'You need ₹50,000 for a course in three years. A small-cap fund is up 45% this year. How much of the ₹50,000 belongs in it?',
      options: [
        { text: 'Half' },
        { text: 'None', correct: true },
        { text: 'All of it' },
      ],
      why: 'After January 2018 small companies took more than three years to get back to where they were. Money with a date that close can’t wait for that.',
    },
  ],
  ipos: [
    {
      id: 'ipo-1', from: 'In a fresh issue it goes to the company',
      q: 'An IPO raises ₹1,000 crore. ₹200 crore of it is a fresh issue, and the rest is an offer for sale. How much does the company get, before costs?',
      options: [
        { text: '₹1,000 crore' },
        { text: '₹800 crore' },
        { text: '₹200 crore', correct: true },
      ],
      why: 'Only the fresh issue goes to the company. The other ₹800 crore goes to owners who are selling, so ask why they are selling now.',
    },
    {
      id: 'ipo-2', from: 'small investors are picked by a draw',
      q: '3,00,000 small investors apply to an IPO that has 60,000 lots for them. You ask for three lots. What can you hope for?',
      options: [
        { text: 'A 1 in 5 chance of one lot', correct: true },
        { text: 'A 3 in 5 chance, because you asked for three' },
        { text: 'A fifth of what you asked for' },
      ],
      why: 'There is one lot for every five people, and each one drawn gets a single lot. Asking for more only blocks more of your money.',
    },
    {
      id: 'ipo-3', from: 'Your money isn’t taken when you apply',
      q: 'You have ₹20,000 in the bank and apply for a lot that costs ₹14,800. The shares haven’t been allotted yet. How much of the ₹20,000 can you spend?',
      options: [
        { text: 'All ₹20,000' },
        { text: '₹5,200', correct: true },
        { text: 'Nothing' },
      ],
      why: 'The ₹14,800 is still in your account, but blocked. If you get no shares it is unblocked, and applying has cost you nothing.',
    },
  ],
  tips: [
    {
      id: 'tip-1', from: 'Try the arithmetic, too',
      q: 'A group promises “just 3% a week”. If it were true, about what would ₹10,000 be after a year of 52 weeks?',
      options: [
        { text: '₹13,000' },
        { text: '₹46,500', correct: true },
        { text: '₹25,600' },
      ],
      why: 'Each week’s gain earns too: ₹10,000 × 1.03, 52 times over, is about ₹46,500. Nobody who could do that would need your ₹10,000. The promise is the warning.',
    },
    {
      id: 'tip-2', from: 'Look the name and number up yourself',
      q: 'A channel sells share picks for ₹999 a month. Its owner says he is registered with SEBI and posts a number. What do you check first?',
      options: [
        { text: 'Whether the last ten picks he shows on the channel went up' },
        { text: 'Whether a few paying members will vouch for him' },
        { text: 'Whether SEBI’s own website has that name and number', correct: true },
      ],
      why: 'Anyone can post a number, a certificate or a list of winners. And if he is registered, that means rules and someone to complain to, not that the picks are right.',
    },
    {
      id: 'tip-3', from: 'Pump and dump',
      q: 'Messages push a little-traded share from ₹12 to ₹30. You buy 500 shares at ₹30. The messages stop, and it falls to ₹9. What is left of your ₹15,000?',
      options: [
        { text: '₹4,500', correct: true },
        { text: '₹6,000' },
        { text: '₹10,500' },
      ],
      why: '500 × ₹9 = ₹4,500. The ₹10,500 is what you lost, much of it to the group that bought early and sold to you at ₹30.',
    },
  ],
};

/** Tax figures come from lib/rules.ts, as in the lessons. */
export const RECALL: Record<string, RecallQuestion[]> = withRules(WRITTEN);

/** Where the answer is explained: 1 for the first paragraph, 0 when the lesson no longer has the phrase. */
export const partOf = (l: Lesson, q: RecallQuestion): number => l.body.findIndex(p => p.includes(q.from)) + 1;
