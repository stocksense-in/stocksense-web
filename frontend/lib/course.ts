// Two courses: "Start here: learn to invest", nine short lessons for complete beginners, and "After your first
// buy", eight on what comes next. Each lesson has a three-question quiz. Also the pure logic for progress through
// them, which works on the first course unless it is given another. Only type imports, so `npm test` runs
// lib/course.test.ts on it directly. Progress is saved in this browser by lib/courseStore.ts.
//
// The charges in lesson 4 are not copied here: the page passes CHARGES from lib/paper.ts to
// chargesExplained(), so the course and the Paper Trading simulator always quote the same rates.
import type { Page } from './types';

export interface QuizOption { text: string; correct?: true }
export interface Question { q: string; options: QuizOption[]; why: string }
export interface CourseLink { label: string; page: Page; /** What else goes in the address, such as a tab. */ query?: string }
export interface LessonGroup { title: string; ids: string[] }

export interface Lesson {
  id: string;
  title: string;
  minutes: number;
  body: string[];
  takeaway: string;
  quiz: Question[];
  tryIt: CourseLink;          // the one thing to go and do after the lesson
  links?: CourseLink[];       // pages to read more on
  charges?: true;             // show the charges on a delivery trade (lesson 4)
  words?: string;             // what else search should find it by
}

/** Quiz answers needed out of 3 to complete a lesson. */
export const PASS = 2;

export const LESSONS: Lesson[] = [
  {
    id: 'why-invest',
    title: 'Why invest at all',
    minutes: 4,
    body: [
      'Money kept in a savings account feels safe, but it quietly loses value. Prices rise every year: that is inflation. In India, consumer prices have risen by roughly 5% a year on average over the last ten years, while large banks pay around 2.5–3% on savings accounts.',
      'When your money earns less than inflation, it buys less each year even though the balance goes up. If something costs ₹1,00,000 today and prices rise 6% a year, it will cost about ₹3,20,714 in 20 years. The same ₹1,00,000 earning 3% grows to only ₹1,80,611.',
      'Investing means putting money into things that can grow faster than prices: companies (shares), loans to companies or the government (bonds and deposits), or funds that hold many of these. Growth is never guaranteed, and the higher the possible return, the bigger the possible fall along the way.',
      'What makes it work is compounding: your returns earn returns of their own. ₹1,00,000 growing at 10% a year becomes ₹1,10,000 after one year, ₹1,21,000 after two, and ₹6,72,750 after 20 years, more than six times, without adding a rupee. A quick check is the rule of 72: divide 72 by the yearly return to see roughly how many years money takes to double. At 10%, about 7 years.',
      'Compounding needs time more than it needs a big amount, so a small sum started early often ends up ahead of a larger sum started late. The rest of this course is about investing steadily and avoiding the mistakes that interrupt it.',
    ],
    takeaway: 'Money that earns less than inflation shrinks. Investing aims to beat inflation, and compounding rewards starting early and staying invested.',
    quiz: [
      {
        q: 'Your savings account pays 3% a year and prices rise 6% a year. What happens to what your money can buy?',
        options: [
          { text: 'It grows by 3% a year' },
          { text: 'It shrinks, because prices rise faster than your money', correct: true },
          { text: 'It stays the same' },
        ],
        why: 'Your balance grows, but prices grow faster, so each rupee buys a little less every year.',
      },
      {
        q: '₹1,00,000 grows at 10% a year and you add nothing. Roughly what is it worth after 20 years?',
        options: [
          { text: 'About ₹3,00,000' },
          { text: 'About ₹6,70,000', correct: true },
          { text: 'About ₹20,00,000' },
        ],
        why: '10% simple interest would add ₹10,000 a year, ₹3 lakh in all. Compounding gives about ₹6.7 lakh, because each year’s return also earns a return.',
      },
      {
        q: 'By the rule of 72, about how long does money take to double at 8% a year?',
        options: [
          { text: '4 years' },
          { text: '9 years', correct: true },
          { text: '18 years' },
        ],
        why: '72 ÷ 8 = 9. It is a rule of thumb, close enough for returns between about 6% and 12%.',
      },
    ],
    tryIt: { label: 'Set your amount and horizon in your investment profile', page: 'profile' },
  },
  {
    id: 'options',
    title: 'Your options: FD, funds, stocks, gold',
    minutes: 5,
    body: [
      'There is no single best investment; each one trades safety against growth. These are the common choices for a beginner in India, from steadiest to bumpiest.',
      'Fixed deposits (FDs): the bank promises a fixed interest rate for a fixed time. Deposits of up to ₹5 lakh per person per bank are insured by DICGC. The return is predictable but often only a little above inflation, and the interest is taxed at your income-tax slab rate.',
      'Mutual funds: many investors pool their money and a professional manager buys a basket of shares, bonds or both. You own units, whose price (the NAV) is published every working day. Debt funds lend money and move gently; equity funds own shares and can rise or fall sharply. You pay a yearly fee, the expense ratio, which is taken out of the fund.',
      'Index funds and ETFs: funds that copy an index such as the NIFTY 50, holding the same companies in the same proportions. No one is picking stocks, so the fees are usually low. An index fund is bought from the fund house like any mutual fund; an ETF trades on the exchange like a share and needs a demat account.',
      'Direct stocks: you buy shares of individual companies yourself. The possible reward is the highest, and so is the risk: one company can fall 50% or more, or fail. It needs research and discipline, which is what the rest of this course is about. Gold: an old store of value that often holds up when shares fall, but it pays no income; gold ETFs and gold funds avoid the making charges and storage worries of jewellery.',
      'Over long periods Indian shares have done better than FDs and gold, but not smoothly: the NIFTY 50 fell more than 50% in 2008 and took years to recover. Money you need within about three years belongs somewhere steady; money you will not touch for ten years or more can ride out the swings of shares.',
    ],
    takeaway: 'Higher possible returns come with bigger possible falls. Match each rupee to when you will need it: steady options for the short term, shares for the long term.',
    quiz: [
      {
        q: 'Which of these copies an index like the NIFTY 50 instead of picking stocks?',
        options: [
          { text: 'A fixed deposit' },
          { text: 'An index fund', correct: true },
          { text: 'A gold ETF' },
        ],
        why: 'An index fund holds the same companies as the index, in the same proportions, so there is no stock picking and fees are low.',
      },
      {
        q: 'You need ₹2 lakh for a college fee in 18 months. Which fits best?',
        options: [
          { text: 'Shares of small companies' },
          { text: 'A fixed deposit or another steady option', correct: true },
          { text: 'One stock you like' },
        ],
        why: 'Shares can fall 30% or more in a year and take years to recover. Money needed soon should be somewhere steady.',
      },
      {
        q: 'What is a mutual fund’s expense ratio?',
        options: [
          { text: 'The yearly fee taken out of the fund', correct: true },
          { text: 'The return the fund promises' },
          { text: 'The tax you pay when you sell' },
        ],
        why: 'The expense ratio is the fund’s yearly cost, a percentage of your money. No mutual fund may promise you a return.',
      },
    ],
    tryIt: { label: 'Look up a company you already know', page: 'analysis' },
  },
  {
    id: 'demat',
    title: 'Opening a demat and trading account',
    minutes: 4,
    body: [
      'To buy shares on NSE or BSE you need two accounts, usually opened together with one firm: a trading account, through which you place buy and sell orders, and a demat account, which holds the shares you own in electronic form. Mutual funds need neither: you can buy them straight from the fund house, which keeps a record of your units. Only ETFs, which trade like shares, need these accounts.',
      'The broker is a SEBI-registered firm that sends your orders to the exchange. Your shares are not kept in the broker’s name: they are recorded in your own demat account at one of India’s two depositories, NSDL or CDSL. The firm that opens the demat account for you is called a depository participant (DP), and it is often the same company as your broker.',
      'Opening the accounts means completing KYC (know your customer). You will need your PAN, which is compulsory; Aadhaar, for your address and to sign online; a bank account in your own name; a photo and signature; and a short in-person or video check. Most of it can be done online in a day or two. You will also be asked to add a nominee or opt out: add one.',
      'Choose a broker on things you can check rather than adverts: that it is registered with SEBI (the SEBI website lists registered brokers), what it charges for delivery trades, the yearly demat maintenance charge, how clear its app is, and how it handles complaints. StockSense does not recommend any broker.',
      'Never share your password or OTPs with anyone, including callers who say they are from your broker. Registered firms will not ask you to pay into a personal bank account or promise fixed returns. Read the statements your broker and depository send you, and question anything you do not recognise.',
    ],
    takeaway: 'A trading account places orders; a demat account holds your shares at NSDL or CDSL, in your name. KYC needs your PAN, Aadhaar and a bank account.',
    quiz: [
      {
        q: 'Where are the shares you buy actually held?',
        options: [
          { text: 'In your demat account at a depository (NSDL or CDSL)', correct: true },
          { text: 'In the broker’s own bank account' },
          { text: 'As paper certificates sent to you by post' },
        ],
        why: 'Shares are held electronically in your demat account at a depository, recorded in your name rather than the broker’s.',
      },
      {
        q: 'Which document is compulsory to invest in Indian shares?',
        options: [
          { text: 'PAN', correct: true },
          { text: 'Passport' },
          { text: 'Voter ID' },
        ],
        why: 'A PAN is required for every securities account. Other documents can prove your address, but none replaces the PAN.',
      },
      {
        q: 'A caller “from your broker” asks for the OTP you just received. What do you do?',
        options: [
          { text: 'Read it out; they are from the broker' },
          { text: 'Refuse and hang up; never share an OTP', correct: true },
          { text: 'Share only the first half' },
        ],
        why: 'No genuine broker, bank or depository asks for your OTP. Anyone who does is trying to get into your account.',
      },
    ],
    tryIt: { label: 'Practise with virtual money while your account opens', page: 'paper' },
  },
  {
    id: 'buying',
    title: 'How buying a share works',
    minutes: 5,
    body: [
      'When you buy, you choose an order type. A market order buys straight away at the best price sellers are asking now: it is sure to fill, but you do not know the exact price in advance. A limit order names the most you will pay, say ₹500, and fills only at that price or lower; it may not fill at all. Limit orders stop a sudden jump in price from catching you out.',
      'Indian shares settle on T+1: you trade on day T and the shares arrive in your demat account on the next working day. Delivery means you take the shares and can keep them as long as you like. Intraday means buying and selling on the same day without taking delivery; it is a bet on short price moves, and a SEBI study found that about 7 in 10 individual intraday traders lost money in 2022–23.',
      'Every trade also costs something beyond the price of the shares. Even with a zero-brokerage broker, taxes and market fees apply. For shares you buy to keep (a delivery trade) on NSE, they are:',
    ],
    takeaway: 'Use limit orders, expect your shares the next working day, and remember a trade has to beat the charges on both the buy and the sell before it makes money.',
    quiz: [
      {
        q: 'You place a limit order to buy at ₹500 and the price stays at ₹510. What happens?',
        options: [
          { text: 'It buys at ₹510' },
          { text: 'It waits, and buys only at ₹500 or lower', correct: true },
          { text: 'It buys at ₹505' },
        ],
        why: 'A limit order never pays more than your limit. If the price does not come down to it, the order does not fill.',
      },
      {
        q: 'You buy shares on a working day. When do they reach your demat account?',
        options: [
          { text: 'Within the hour' },
          { text: 'On the next working day (T+1)', correct: true },
          { text: 'A week later' },
        ],
        why: 'Indian shares settle on T+1: the trade day plus one working day.',
      },
      {
        q: 'Which charge is paid on both the buy and the sell of a delivery trade?',
        options: [
          { text: 'Stamp duty' },
          { text: 'Securities transaction tax (STT)', correct: true },
          { text: 'The depository (DP) charge' },
        ],
        why: 'STT is charged on both sides of a delivery trade. Stamp duty is paid only when you buy, and the DP charge only when you sell.',
      },
    ],
    tryIt: { label: 'Place a practice order and see its charges', page: 'paper' },
    charges: true,
  },
  {
    id: 'reading',
    title: 'Reading a company before you buy',
    minutes: 5,
    body: [
      'A share is a small piece of a real business. Before buying, ask three things: is it a good business, is it financially safe, and is the price sensible? StockSense answers with six numbers.',
      'P/E (price to earnings): how many rupees you pay for each rupee of yearly profit. Lower can mean cheaper, but fast-growing companies usually have a higher P/E. ROE (return on equity): yearly profit as a percentage of the shareholders’ money, which shows how well the business uses what it has. Debt to equity: how much the company has borrowed compared with its own money; heavy debt makes bad years worse.',
      'Net margin: how much of each ₹100 of sales is left as profit. Promoter holding: how much of the company its founders own; a high, steady holding means their money rides with yours, while promoters selling or pledging shares is a warning sign. Revenue growth: how fast sales have grown over the last few years.',
      'No single number decides, and what is healthy depends on the sector. A bank normally borrows many times its equity; the same debt would be alarming in a software company. That is why StockSense compares each company with others in its sector.',
      'The StockSense score combines the six metrics into one number out of 100: 70% from how the company ranks among its sector peers and 30% from fixed lines that don’t move when other companies do, such as what a bank deposit pays. It describes the business; it is not a signal to buy or sell. A good company bought at too high a price can still be a poor investment, and the score says nothing about where the price goes next.',
      'Before you buy, finish two sentences in writing: “I’m buying this because…” and “I’d change my mind if…”. The first should be about the company and something you can check, such as low debt or growing sales. It takes a minute, and it is the only way to know later whether you chose well or were just lucky.',
    ],
    takeaway: 'Judge the business before the share price: profit, debt, growth and who owns it, always compared with companies in the same sector.',
    quiz: [
      {
        q: 'A company’s P/E is 20. What does that mean?',
        options: [
          { text: 'You pay ₹20 for every ₹1 of its yearly profit', correct: true },
          { text: 'Its profit grew 20% last year' },
          { text: 'It has ₹20 of debt for every share' },
        ],
        why: 'P/E is the share price divided by the profit per share: the price of ₹1 of yearly earnings.',
      },
      {
        q: 'A bank and an IT company both have a debt to equity of 8. Which is more worrying?',
        options: [
          { text: 'The bank' },
          { text: 'The IT company', correct: true },
          { text: 'Both equally' },
        ],
        why: 'Banks borrow (take deposits) to lend, so high debt to equity is normal for them. An IT company rarely needs to borrow much, so 8 would be a red flag.',
      },
      {
        q: 'A company scores 85 out of 100. What does that tell you?',
        options: [
          { text: 'Its fundamentals are strong next to its sector, not that the price will rise', correct: true },
          { text: 'The share price will go up' },
          { text: 'You should buy it today' },
        ],
        why: 'The score describes the business as it is. Prices depend on much more, including what other buyers already expect.',
      },
    ],
    tryIt: { label: 'Find companies with the Screener', page: 'screener' },
    links: [
      { label: 'Learn the six metrics', page: 'learn' },
      { label: 'Open a company’s report card', page: 'analysis' },
    ],
  },
  {
    id: 'sizing',
    title: 'How much to put in one stock',
    minutes: 4,
    body: [
      'Even careful research is sometimes wrong. A company can disappoint, a sector can fall out of favour, or bad news can arrive overnight. Position sizing, deciding how much goes into each stock, makes sure one mistake cannot sink you.',
      'Keep any one stock to a modest share of your portfolio. Many investors keep it to about 10%, and a quarter is a sensible upper limit for a beginner. With ₹1,00,000, a 10% limit means no more than ₹10,000 in any one company.',
      'Diversification means owning things that do not all fall together. Five bank stocks are really one bet on banks. Spread your money across at least three or four sectors, and remember that a single index fund already holds dozens of companies.',
      'A stop loss is a price, decided in advance, at which you will sell: for example 10% below what you paid. It turns a vague hope into a rule and limits the loss on one idea. Set it when you buy, not after the price has already fallen. It is not perfect: if a stock opens far below your stop after bad news, it sells at that lower price.',
      'Sizing and stops work together. Decide how much of your whole portfolio you are willing to lose on one idea, say 1%, which is ₹1,000 out of ₹1,00,000. If your stop is 10% below your buying price, the most you can put in is ₹10,000, because 10% of ₹10,000 is ₹1,000.',
    ],
    takeaway: 'Decide how much before you buy, so that being wrong costs little: a modest share per stock, several sectors, and a stop loss set before you buy.',
    quiz: [
      {
        q: 'You have ₹1,00,000, will risk at most 1% on one idea, and set your stop 5% below your buying price. What is the most you can put in?',
        options: [
          { text: '₹5,000' },
          { text: '₹20,000', correct: true },
          { text: '₹50,000' },
        ],
        why: '1% of ₹1,00,000 is ₹1,000. A 5% fall on ₹20,000 loses ₹1,000 (₹1,000 ÷ 0.05).',
      },
      {
        q: 'Which portfolio is best diversified?',
        options: [
          { text: 'Five private banks' },
          { text: 'Stocks from banking, IT, consumer goods and pharma', correct: true },
          { text: 'One stock you are very sure about' },
        ],
        why: 'Companies in different sectors are hit by different things, so they are less likely to fall together.',
      },
      {
        q: 'When should you set a stop loss?',
        options: [
          { text: 'When you buy, before the price moves', correct: true },
          { text: 'After the stock has already fallen 20%' },
          { text: 'Never: prices always come back' },
        ],
        why: 'Deciding in advance, while you are calm, is the point. Some stocks never come back.',
      },
    ],
    tryIt: { label: 'Try the sizing and stop-loss missions in Paper Trading', page: 'paper' },
  },
  {
    id: 'sips',
    title: 'SIPs and mutual funds for your goals',
    minutes: 5,
    body: [
      'You do not have to pick stocks to invest well. A systematic investment plan (SIP) puts a fixed amount into a mutual fund every month, automatically. You buy more units when prices are low and fewer when they are high, and the habit matters far more than timing the market.',
      'Start from goals, not products. Write each one down with an amount and a date: a bike in two years, a home deposit in eight, retirement in thirty. Before any of them, keep an emergency fund of about six months of expenses somewhere safe and quick to reach, such as a savings account, an FD or a liquid fund. It can take years to fill, so aim for one month of expenses first: that can already cover a late salary or a repair without borrowing on a card. Then keep going to six, because finding a new job can take longer.',
      'Then match the fund to the time left. For goals less than about three years away, stay with steady options such as FDs or debt funds. For five years or more, equity funds can work, and a NIFTY 50 index fund is a simple, low-cost start that gives compounding room to work through the ups and downs.',
      'Small amounts add up. ₹5,000 a month for 15 years is ₹9,00,000 put in. If the fund grew 12% a year, it would be worth about ₹23,79,657; at 10% a year, about ₹20,08,106. These are assumptions for illustration: equity returns are never guaranteed, and some years will be negative.',
      'Choose the direct plan of a fund: it pays no distributor commission, so its expense ratio is lower than the regular plan of the same fund. Check for an exit load (a fee for taking money out early) and a lock-in; ELSS tax-saving funds, for example, lock your money in for three years. And keep the SIP going through falls: stopping when markets drop is how many investors miss the recovery.',
    ],
    takeaway: 'Write goals with amounts and dates, keep an emergency fund, then run SIPs into low-cost funds matched to how far away each goal is.',
    quiz: [
      {
        q: 'What does a SIP do?',
        options: [
          { text: 'Invests a fixed amount in a fund at regular intervals', correct: true },
          { text: 'Guarantees a 12% yearly return' },
          { text: 'Buys one new stock every month' },
        ],
        why: 'A SIP is just a standing instruction to invest a fixed sum regularly. It does not guarantee any return.',
      },
      {
        q: 'You need money for a goal in 18 months. Where does it belong?',
        options: [
          { text: 'A small-company equity fund' },
          { text: 'A steady option such as an FD or a debt fund', correct: true },
          { text: 'An ELSS tax-saving fund' },
        ],
        why: 'Equity funds can be down 20–30% at the moment you need the money, and ELSS locks money in for three years.',
      },
      {
        q: 'The same fund has a direct plan and a regular plan. Why is the direct plan usually cheaper?',
        options: [
          { text: 'It pays no distributor commission, so its expense ratio is lower', correct: true },
          { text: 'It holds different stocks' },
          { text: 'It is only for experts' },
        ],
        why: 'Both plans hold the same investments. The regular plan’s higher fee pays a distributor, and that difference compounds against you every year.',
      },
    ],
    tryIt: { label: 'Plan a goal with mutual funds', page: 'goals' },
  },
  {
    id: 'mistakes',
    title: 'Common mistakes to avoid',
    minutes: 4,
    body: [
      'Tips. Messages on WhatsApp, Telegram or social media promising that a stock will “double” are a classic trap. Often the senders bought earlier and need buyers to sell to: a pump and dump. SEBI-registered advisers may not guarantee returns. If you did not research it, do not buy it.',
      'Chasing momentum. Buying a stock only because it has gone up a lot means you are often buying from the people who bought early and are now taking their profit. A rising price is not a reason on its own; check the business first, and whether its price is sensible.',
      'Leverage. Borrowing to invest, through margin trading or futures and options, multiplies losses as well as gains, and the losses can be bigger than the money you put in. SEBI’s studies of futures and options traders found that about 9 in 10 individuals lost money. Beginners should stay away.',
      'Panic selling. Markets fall sharply every few years. Selling everything in a fall locks in the loss and often misses the recovery. If the reasons you bought still hold, a fall is something to sit through, which is easier when you only invested money you will not need soon.',
      'Over-trading. Every buy and sell pays charges, and selling within a year means short-term tax. Trading often feels productive but mostly moves your money into charges. Most long-term wealth comes from buying well and then waiting.',
      'Judging a choice by how it turned out. A share bought on a tip can double, and one you checked with care can fall 20%. Over a few months, luck and the whole market move a price more than your homework does. So ask what you knew on the day: was the reason about the company, and was it true? Then a lucky gain won’t teach you a bad habit, and an unlucky loss won’t scare you off a good one.',
    ],
    takeaway: 'Skip tips, price-chasing, borrowed money, panic and constant trading. Judge a choice by what you knew when you made it, not by what the price did next.',
    quiz: [
      {
        q: 'You buy a share on a tip from a Telegram group, and it rises 30%. What does that tell you about the tip?',
        options: [
          { text: 'The group knows what it is doing' },
          { text: 'Very little: it can rise by luck, or because the group is pushing it up to sell', correct: true },
          { text: 'To put in more next time' },
        ],
        why: 'A rise doesn’t make a reason right. You had nothing about the company to check, so you couldn’t have told this tip from one that falls. In a pump and dump the price rises first, and the late buyers lose.',
      },
      {
        q: 'Why is trading with borrowed money dangerous for a beginner?',
        options: [
          { text: 'Losses are multiplied and can be bigger than what you put in', correct: true },
          { text: 'Brokers do not allow it' },
          { text: 'It has no charges, so people trade too much' },
        ],
        why: 'Leverage works both ways: a 10% fall on a position bought with five times your money wipes out half of it.',
      },
      {
        q: 'A stock you researched falls 15% in a market-wide drop, and nothing about the business has changed. What is a sensible first step?',
        options: [
          { text: 'Sell everything at once' },
          { text: 'Re-check why you bought it, and stay if those reasons still hold', correct: true },
          { text: 'Borrow money to buy much more' },
        ],
        why: 'Falls with the whole market are normal. Selling in a panic locks in the loss; borrowing to buy adds a new risk.',
      },
    ],
    tryIt: { label: 'Practise patience with a paper portfolio', page: 'paper' },
  },
  {
    id: 'taxes',
    title: 'Taxes: the basics',
    minutes: 4,
    body: [
      'Profit from selling shares is a capital gain, and it is taxed according to how long you held the shares. The rates below are for listed shares and equity mutual funds sold on or after 23 July 2024, when the Union Budget changed them. The new Income-tax Act, in force since 1 April 2026, kept them. Tax rules change with Budgets, so check the current rates before you file.',
      'Short-term capital gains (STCG): if you sell listed shares within 12 months of buying them, the gain is taxed at 20%. Long-term capital gains (LTCG): if you held them for more than 12 months, the gain is taxed at 12.5%, but the first ₹1.25 lakh of long-term gains in a financial year is tax-free. These rates apply when STT was paid, as it is on normal exchange trades, and cess, an extra 4% of the tax, is added on top.',
      'An example: you bought shares for ₹1,00,000 and sold them for ₹1,30,000. Sold after 8 months, the ₹30,000 gain is short-term, and the tax is ₹6,000 (20%) plus cess. Sold after 14 months, it is long-term and inside the ₹1.25 lakh yearly exemption, so there is no tax on it if you have no other long-term gains that year.',
      'Losses count too. A short-term loss can be set against short-term or long-term gains; a long-term loss only against long-term gains. Losses you cannot use this year can be carried forward for up to 8 years, but only if you file your income-tax return on time.',
      'Dividends are added to your income and taxed at your slab rate. Intraday trading is treated as business income, not as a capital gain. Your broker’s yearly capital-gains statement helps you fill in your return. This lesson is an outline for beginners, not tax advice; for your own situation, ask a chartered accountant.',
    ],
    takeaway: 'Under the rules from 23 July 2024: listed shares held 12 months or less, 20% on the gain; held longer, 12.5% on long-term gains above ₹1.25 lakh a year. Rules change, so check before you file.',
    quiz: [
      {
        q: 'Under the rules from 23 July 2024, you sell listed shares after 10 months at a ₹20,000 gain. How is it taxed?',
        options: [
          { text: 'As a short-term gain, at 20%', correct: true },
          { text: 'As a long-term gain, at 12.5%' },
          { text: 'It is not taxed' },
        ],
        why: 'Listed shares held 12 months or less give a short-term gain, taxed at 20% (plus cess).',
      },
      {
        q: 'Your only long-term gain from shares this financial year is ₹1,00,000. How much tax is due on it?',
        options: [
          { text: 'None: it is inside the ₹1.25 lakh yearly exemption', correct: true },
          { text: '12.5% of ₹1,00,000' },
          { text: '20% of ₹1,00,000' },
        ],
        why: 'The first ₹1.25 lakh of long-term gains on listed equity each financial year is tax-free; 12.5% applies only above that.',
      },
      {
        q: 'How long must you hold listed shares for the gain to count as long-term?',
        options: [
          { text: 'More than 12 months', correct: true },
          { text: 'More than 3 years' },
          { text: 'More than 1 month' },
        ],
        why: 'For listed shares and equity funds the line is 12 months. Other assets, such as property, have different rules.',
      },
    ],
    tryIt: { label: 'Sell a practice trade and see what it made after charges', page: 'paper' },
  },
];

/** How the new interface groups the list. Display only: nothing is locked. */
export const GROUPS: LessonGroup[] = [
  { title: 'Get ready', ids: ['why-invest', 'options', 'demat'] },
  { title: 'Buy your first share', ids: ['buying', 'reading', 'sizing'] },
  { title: 'Keep going', ids: ['sips', 'mistakes', 'taxes'] },
];

// ── The second course: what comes after the first purchase ──
//
// The rules and figures here were checked against official sources on 22 December 2026. They are listed, lesson
// by lesson, in docs/course-sources.md: check them again there when a rule changes.

export const AFTER_LESSONS: Lesson[] = [
  {
    id: 'results',
    title: 'Reading a quarterly result',
    minutes: 5,
    words: 'quarter earnings revenue profit margin year on year financials audit cash flow',
    body: [
      'Once you own a share, the company reports to you every three months. Results for the quarters ending in June, September and December must be out within 45 days. The January to March quarter comes with the full-year results, within 60 days. Companies on the SME boards report every six months instead. Full-year results are audited; the quarters in between usually get a lighter check called a limited review.',
      'Compare like with like: set each quarter beside the same quarter a year ago, not the one just before it. A company that makes air coolers always sells more in summer. If it sold ₹120 crore this June quarter and ₹100 crore in the last one, sales grew 20%. Against the March quarter you would mostly be measuring the weather.',
      'Read three lines, in order: sales, profit, then margin, which is profit as a share of sales. Say sales rose from ₹100 crore to ₹120 crore and profit from ₹10 crore to ₹10.8 crore. Both grew, but the margin slipped from 10% to 9%: the company sold more and kept less of each rupee. The next question is why. Costs may have jumped for a while, or it may be cutting prices to keep its customers.',
      'Look for one-offs: money that will not come again. If profit jumps from ₹10 crore to ₹25 crore, but ₹14 crore of that came from selling land, the business itself earned ₹11 crore. The notes under the results say so. The September and March results also show the balance sheet and the cash flow, so check twice a year that profit is turning into cash and that debt is not creeping up.',
      'A share can fall on good results, because buyers had already paid for even better ones. It can rise on poor results too. So don’t judge a result by the day’s price, and don’t judge a company by one quarter. Look at the last eight side by side and ask one thing: is this still the business I thought I was buying?',
    ],
    takeaway: 'Compare each quarter with the same quarter a year ago. Read sales, profit and margin, take out one-offs, and judge the run of quarters rather than the latest one.',
    quiz: [
      {
        q: 'A company sells most of its sweets around Diwali. What should you compare its December quarter with?',
        options: [
          { text: 'The September quarter just before it' },
          { text: 'The December quarter a year ago', correct: true },
          { text: 'The average of the whole market' },
        ],
        why: 'Both December quarters have the same festive season in them, so the difference shows how the business is doing.',
      },
      {
        q: 'Sales rise from ₹200 crore to ₹250 crore and profit from ₹20 crore to ₹22.5 crore. What happened to the margin?',
        options: [
          { text: 'It fell, from 10% to 9%', correct: true },
          { text: 'It rose, because profit rose' },
          { text: 'It stayed at 10%' },
        ],
        why: '₹20 crore is 10% of ₹200 crore; ₹22.5 crore is 9% of ₹250 crore. Profit grew, but more slowly than sales.',
      },
      {
        q: 'Profit doubles, and the notes say half of it came from selling an old factory. What did the business do?',
        options: [
          { text: 'It doubled its profit' },
          { text: 'It lost money' },
          { text: 'It earned about what it did before', correct: true },
        ],
        why: 'Take out the factory sale and half the doubled profit is left, which is last year’s figure. A factory can be sold only once.',
      },
    ],
    tryIt: { label: 'Open a company’s financials and compare its latest quarter with the same quarter a year ago', page: 'analysis', query: 'tab=financials' },
    links: [{ label: 'What each number means', page: 'learn' }],
  },
  {
    id: 'checking',
    title: 'Checking on what you own',
    minutes: 4,
    words: 'portfolio review rebalance rebalancing how often statement cas mix',
    body: [
      'Prices change every second, and an app that shows them makes you feel you should do something. Mostly you shouldn’t. A calm routine is enough: look at each company when its quarterly results come out, and at everything you own together once or twice a year. Put the dates in your calendar, so the market doesn’t choose them for you.',
      'At each review, ask four questions. Is every company still the business you bought? Has any one holding grown too big? Is the split between shares and steady money still what you planned? Is any goal now less than three years away? If the answers are fine, the review is over, and doing nothing is the right result.',
      'Rebalancing means bringing your mix back to the plan. Say you planned 70% in shares and 30% in FDs, and put in ₹70,000 and ₹30,000. A year later the shares have grown 30%, to ₹91,000, and the FDs 6%, to ₹31,800. Shares are now 74% of ₹1,22,800. Moving ₹5,040 from shares to FDs would bring them back to 70%. You would be selling a little of what went up, which is hard to do without a rule.',
      'You often don’t need to sell at all. Selling can mean tax, charges or an exit load, so put new money where the mix is short: send the next few months’ savings to the FD instead. A small drift can wait. StockSense mentions your mix only when a part is more than 5 percentage points from your plan.',
      'Once a year, also check that the records are right. NSDL or CDSL sends you one statement of the shares and mutual funds held under your PAN. It comes for any month in which you bought or sold something, and every six months if you didn’t. Open it, match it with what you think you own, and ask about anything you don’t recognise.',
    ],
    takeaway: 'Check companies when results come out and the whole portfolio once or twice a year. Bring a drifting mix back with new money first, and sell only if that isn’t enough.',
    quiz: [
      {
        q: 'You planned 60% in shares. After a good year they are 63%. What is a sensible first step?',
        options: [
          { text: 'Sell all the shares while they are up' },
          { text: 'Put the next few months’ savings into the steady part', correct: true },
          { text: 'Change the plan to 63%' },
        ],
        why: 'The drift is small, and new money fixes it without tax or charges. The plan was set by your goals, and those haven’t changed.',
      },
      {
        q: 'How often does a long-term investor need to review the whole portfolio?',
        options: [
          { text: 'Once or twice a year', correct: true },
          { text: 'Every day the market is open' },
          { text: 'Only after a crash' },
        ],
        why: 'Businesses and plans change slowly. Looking daily mostly shows you noise and tempts you to trade.',
      },
      {
        q: 'Your half-yearly statement shows fewer shares than you think you own. What do you do?',
        options: [
          { text: 'Ignore it: apps are always right' },
          { text: 'Buy more to make up the number' },
          { text: 'Ask your broker and the depository about it now', correct: true },
        ],
        why: 'The depository’s record is what counts. A mistake or misuse is easier to put right when you report it early.',
      },
    ],
    tryIt: { label: 'Add what you own, or a few you are thinking about, and read the checks', page: 'checkup' },
  },
  {
    id: 'selling',
    title: 'When to sell, and when not to',
    minutes: 5,
    words: 'sell exit loss profit booking hold tax fall',
    body: [
      'Most advice is about buying, yet selling is where people lose their nerve. It gets easier if you write one or two lines when you buy: why I own this, and what would prove me wrong. “Sales growing over 15% a year with little debt” can be checked later. “It will go up” can’t.',
      'There are three good reasons to sell. The reason you bought has gone: growth has stopped, debt has piled up, or you no longer trust the people running it. One holding has grown so big that a bad year for it would be a bad year for you. Or you need the money: when a goal is about three years away, start moving what it needs into something steady, a part at a time.',
      'Some reasons only feel good. “It has fallen” is not enough when the whole market fell and the business is fine. “It has gone up” is not enough either: companies that do well for ten years pass through many new highs. And “I’ll sell once I get my money back” ties you to a price the market doesn’t know about. Ask instead: if I had this money in cash today, would I buy this share?',
      'Take a failing business seriously while the loss is small, because losses get harder to undo. A share that falls 20% has to rise 25% to get back. One that falls 50%, from ₹10,000 to ₹5,000, has to double. Averaging down, which means buying more as it falls, makes sense only if your reasons still hold and the holding stays a modest size.',
      'Count tax, but don’t let it decide. Say you have a ₹40,000 gain on listed shares. Sold within 12 months, the tax is 20%, or ₹8,000, plus cess. Sold after more than 12 months, there is none if your long-term gains that year stay within ₹1.25 lakh. For a sound company, waiting a few weeks can be worth it. For a broken one it isn’t: the price can lose more than the tax you save.',
    ],
    takeaway: 'Sell when your reason for owning it has gone, when it has grown too big, or when you need the money. The price you paid is not a reason to sell or to stay.',
    quiz: [
      {
        q: 'You bought a company because it had almost no debt. It has now borrowed heavily and profit is falling. The share is 10% below what you paid. What matters most?',
        options: [
          { text: 'Waiting until you are back to what you paid' },
          { text: 'The reason you bought it has gone', correct: true },
          { text: 'That it is only down 10%' },
        ],
        why: 'The case for owning it has changed. The market doesn’t know what you paid, so your buying price says nothing about what comes next.',
      },
      {
        q: 'A share falls 50%. How much must it rise to get back to where it was?',
        options: [
          { text: '50%' },
          { text: '75%' },
          { text: '100%', correct: true },
        ],
        why: '₹100 falls to ₹50. From ₹50 it needs another ₹50, which is a 100% rise.',
      },
      {
        q: 'You sell listed shares after 9 months at a gain of ₹15,000. Roughly what is the tax, before cess?',
        options: [
          { text: '₹3,000', correct: true },
          { text: '₹1,875' },
          { text: 'Nothing: it is under ₹1.25 lakh' },
        ],
        why: 'Held for 12 months or less, the gain is short-term and taxed at 20%. The ₹1.25 lakh exemption is only for long-term gains.',
      },
    ],
    tryIt: { label: 'Read why you bought each company in Practice beside what has happened since, and add what would make you sell it', page: 'paper' },
    links: [{ label: 'What a company has told the exchange lately', page: 'analysis', query: 'tab=events' }],
  },
  {
    id: 'choosing-fund',
    title: 'Choosing a mutual fund',
    minutes: 5,
    words: 'index active direct regular expense ratio cost exit load consistency mf',
    body: [
      'Choose the kind of fund first, from your goal and the years you have. Then choose the fund. Most of what happens to your money comes from the kind: two funds that own large Indian companies will behave far more like each other than like a gold fund.',
      'Index or active? An index fund copies a list such as the NIFTY 50. An active fund pays a manager to do better than the list. Most don’t: S&P’s scorecard for India found that over the ten years to June 2026, more than 70% of active funds fell behind their index in every category it covers. Some did better, but it is hard to know which ones in advance. That is why an index fund is a common first choice.',
      'Cost is the part you can know beforehand. Suppose a fund’s investments earn 11% a year before costs. ₹1,00,000 left for 20 years becomes about ₹7,63,752 if the fund takes 0.3% a year, and about ₹6,14,161 if it takes 1.5%. The gap is about ₹1.5 lakh. Since April 2026 funds list a base expense ratio, with trading costs and taxes such as GST added to make the total. Compare one fund’s total with another’s total.',
      'Pick the direct plan if you are choosing for yourself. It holds the same investments as the regular plan but pays no commission to a distributor, so it costs less every year. The next lesson shows how to tell which one you hold, and what moving means.',
      'Then check two things. Consistency: how often the fund beat similar funds over many three-year stretches, and how far it fell in its worst spell. Last year’s winner proves little. Exit load: a fee for leaving early. If it is 1% within a year, taking out ₹50,000 after six months costs ₹500. SEBI’s limit is 3%, and each fund’s own documents give its rule. An ELSS fund locks your money in for three years.',
    ],
    takeaway: 'Choose the kind of fund from your goal, then look for low cost, a direct plan and a steady record. Last year’s top return tells you the least.',
    quiz: [
      {
        q: 'Two index funds copy the NIFTY 50. One costs 0.2% a year in total, the other 0.9%. Which is likely to leave you with more?',
        options: [
          { text: 'The one at 0.9%, because a higher fee buys better shares' },
          { text: 'They will be the same, because the index is the same' },
          { text: 'The one at 0.2%', correct: true },
        ],
        why: 'Both hold the same companies, so the main difference between them is what they take out each year.',
      },
      {
        q: 'What does S&P’s scorecard say about active funds in India over the ten years to June 2026?',
        options: [
          { text: 'Most fell behind their index', correct: true },
          { text: 'Nearly all beat their index' },
          { text: 'None ever beats an index' },
        ],
        why: 'More than 70% fell behind in every category covered. Some did beat it, but picking those in advance is the hard part.',
      },
      {
        q: 'A fund charges a 1% exit load within one year. You take out ₹20,000 after eight months. What does the load cost?',
        options: [
          { text: 'Nothing' },
          { text: '₹200', correct: true },
          { text: '₹2,000' },
        ],
        why: '1% of ₹20,000 is ₹200. After the year is over there would be no load.',
      },
    ],
    tryIt: { label: 'Open a fund and compare its cost, its record and its worst fall with similar funds', page: 'funds' },
  },
  {
    id: 'regular-direct',
    title: 'Regular or direct: which plan do you hold?',
    minutes: 4,
    words: 'regular direct plan commission distributor bank agent switch elss exit load mutual fund',
    body: [
      'Every mutual fund comes in two plans. They own the same shares and bonds, run by the same people. The direct plan is bought from the fund company itself. The regular plan is bought through a bank, an agent or a distributor, and pays them a commission every year. You never get a bill for it: it comes out of the fund, so your units grow a little more slowly.',
      'How much more slowly? Comparing the two plans of the same fund shows it. Over the three years to December 2026, the middle regular plan of a large cap fund earned about 1.2% a year less than its direct plan, and of a share index fund about 0.6% less. That sounds small. ₹5,000 a month for 20 years at 11% a year becomes about ₹40,78,036. At 10% a year it becomes about ₹36,19,934: about ₹4.6 lakh less, on ₹12,00,000 put in.',
      'To tell which you hold, read the fund’s full name in your statement or app. If it says Direct, it is direct. If it says Regular, it is regular. If it says neither, it is almost certainly regular: about one regular plan in five leaves the word out. The regular plan also has its own unit value, lower than the direct one.',
      'Moving to the direct plan counts as selling the old units and buying new ones, even within one fund. So tax on any gain can fall due, by the same rules as any other sale. Funds stopped charging exit load for this move in April 2025. ELSS units can’t be moved until three years after each was bought. There is a simpler first step: start new SIPs in the direct plan and leave the old units where they are. Nothing is sold, so there is no tax.',
      'A regular plan isn’t a trick. The commission pays for help: choosing funds, paperwork, and someone to talk to when markets fall. If you get that help and would not manage without it, it can be worth the cost. The question is whether you know what you pay and what you get for it.',
    ],
    takeaway: 'The same fund costs more in its regular plan, every year. Find out which you hold, what it costs you in rupees, and what help you get for it.',
    quiz: [
      {
        q: 'Your statement says “Alpha Large Cap Fund - Growth”, with no other words. Which plan is it, most likely?',
        options: [
          { text: 'The direct plan, because it doesn’t say regular' },
          { text: 'The regular plan, because it doesn’t say direct', correct: true },
          { text: 'Neither: only some funds have plans' },
        ],
        why: 'Direct plans nearly always say Direct in the name. Many regular plans carry no word for it at all.',
      },
      {
        q: 'You hold ₹2,00,000 in a regular plan that earns 1% a year less than the direct plan. About what does that cost you this year?',
        options: [
          { text: '₹200' },
          { text: '₹2,000', correct: true },
          { text: 'Nothing, because no one sends a bill' },
        ],
        why: '1% of ₹2,00,000 is ₹2,000. It is taken inside the fund, so you see it only as slower growth, and it happens every year.',
      },
      {
        q: 'You want to stop paying the commission, but selling now would mean tax on a large gain. What can you do without selling anything?',
        options: [
          { text: 'Start new SIPs in the direct plan and leave the old units where they are', correct: true },
          { text: 'Ask the fund to rename your units' },
          { text: 'Switch the old units, since a switch within one fund isn’t a sale' },
        ],
        why: 'New money in the direct plan sells nothing, so there is no tax. A switch does count as a sale, even within one fund.',
      },
    ],
    tryIt: { label: 'Add a fund you own and see which plan it is and what it costs', page: 'checkup' },
  },
  {
    id: 'small-companies',
    title: 'Smaller companies: the pull and the risk',
    minutes: 5,
    words: 'small cap smallcap midcap niche risk liquidity circuit',
    body: [
      'Indian funds sort companies by market value. The 100 biggest are large companies, the 101st to the 250th are mid-sized, and everything from the 251st down is small. This site uses fixed lines close to those: large is ₹1 lakh crore or more, mid-sized is ₹30,000 crore or more, and anything below that is small. That last group holds most of the companies on the exchange, from sound family businesses to ones that will not survive.',
      'Why they tempt: a company with sales of ₹200 crore can double more easily than one with ₹2,00,000 crore. Fewer people study it, so a good one can go unnoticed for years. And everyone has heard of a share that went up ten times. You hear much less about the ones that went to nearly nothing.',
      'How they hurt: they fall further and take longer to recover. From its high in January 2018 to its low in March 2020, the NIFTY Smallcap 250 fell 61%. Over the same stretch the NIFTY 50 fell 32%, and by July 2020 it was back above its January 2018 high. The small companies took until May 2021, more than three years in all. That is an index of 250 companies; many single ones did worse.',
      'Getting out can be hard as well. If only ₹2 lakh of a share changes hands in a day, even a ₹50,000 sale can push the price down. The exchange also limits how far most shares can move in a day, often to 5%, 10% or 20%. When bad news comes, a share can sit at its lower limit with no buyers for days. After big moves NSE also puts some shares under extra watch: the limit can shrink to 5% or 2%, and a few trade only once a week. The company’s page here says so near the top. Look closely, too, at who runs the company, whether they have pledged their shares, and whether one customer brings most of the sales.',
      'How much is enough? None is a fine answer, and a beginner misses nothing by starting with large companies. If you do want some, decide the total first. With ₹1,00,000, keeping ₹10,000 in small companies means that if they halve, you lose ₹5,000, or 5% of the whole. Spread it over several companies, or use a small-cap fund, which must keep at least 65% in small companies and does the spreading for you. Only use money you can leave for seven years or more.',
    ],
    takeaway: 'Small companies can grow fast, but they fall further, recover more slowly and are harder to sell. Decide a small total first, spread it, and remember that none is fine too.',
    quiz: [
      {
        q: 'You keep ₹15,000 of ₹1,00,000 in small companies, and they fall by 60%. How much of the whole have you lost?',
        options: [
          { text: '9%', correct: true },
          { text: '15%' },
          { text: '60%' },
        ],
        why: '60% of ₹15,000 is ₹9,000, which is 9% of ₹1,00,000. A small total turns a very bad fall into one you can live with.',
      },
      {
        q: 'A small company has bad news, and its share opens at the day’s lower limit with no buyers. What can you do that day?',
        options: [
          { text: 'Sell at yesterday’s price' },
          { text: 'Ask the exchange to buy it' },
          { text: 'Place a sell order and wait: it may not sell', correct: true },
        ],
        why: 'A sale needs a buyer. At the lower limit there may be none, and the same can happen the next day, whatever stop loss you set.',
      },
      {
        q: 'Which is a sensible way to own small companies?',
        options: [
          { text: 'Put most of your money in the one you like most' },
          { text: 'Set a small total, then spread it over several or use a fund', correct: true },
          { text: 'Buy whichever rose most last month' },
        ],
        why: 'You can’t know which ones will fail, so limit the total and spread it. No single company should be able to do much damage.',
      },
    ],
    tryIt: { label: 'See the companies that pass your profile’s checks, and read the risks above the list first', page: 'premium' },
  },
  {
    id: 'ipos',
    title: 'IPOs: how they work, and why waiting is fine',
    minutes: 5,
    words: 'ipo apply allotment lot upi asba listing gain prospectus drhp rhp sme gmp',
    body: [
      'An IPO is the first time a company’s shares are sold to the public. Find out where the money goes. In a fresh issue it goes to the company, to build a factory or repay loans. In an offer for sale it goes to the owners who are selling. Many IPOs are a mix. The sellers choose the timing and know the business far better than you do, so ask why they are selling now.',
      'You apply through your broker or bank, in lots. A lot is a fixed number of shares: at ₹150 a share, a lot of 100 costs ₹15,000. On the main board, the smallest application is set between ₹10,000 and ₹15,000, and up to ₹2 lakh you count as a small investor. On the SME board you need at least two lots worth more than ₹2 lakh. Your money isn’t taken when you apply. It is blocked in your bank account, and with UPI you have to approve that request by 5 pm on the day the issue closes.',
      'If more people want shares than there are lots, small investors are picked by a draw. Say 2,00,000 people apply and there are 50,000 lots: one in four gets a single lot. Asking for more lots doesn’t help then, and neither does applying early. If you get nothing, the money is unblocked. The shares start trading three working days after the issue closes.',
      'Many people apply only to sell on the first day. SEBI studied 144 main board IPOs from April 2021 to December 2023, and individual investors had sold half of what they were given, by value, within a week. That is a bet on the mood of one morning. The “grey market premium” you will see quoted is unofficial, and nobody has to stand behind it.',
      'You lose little by waiting. After listing, the share can be bought on any working day, with real prices and a few quarterly results to read. If you do want to apply, read the prospectus for warning signs first: most of the money going to the sellers, losses with no clear end, a few customers bringing most of the sales, criminal cases against the people in charge, or vague plans for the money. StockSense reads main board prospectuses for signs like these.',
    ],
    takeaway: 'Your money is only blocked until shares are allotted, and a popular issue comes down to luck. Read the prospectus for warning signs, and remember you can always buy after listing.',
    quiz: [
      {
        q: 'An IPO is entirely an offer for sale. Who gets the money you pay?',
        options: [
          { text: 'The company, to grow' },
          { text: 'The existing owners who are selling', correct: true },
          { text: 'SEBI' },
        ],
        why: 'In an offer for sale, existing owners sell their own shares. The company gets nothing from it.',
      },
      {
        q: 'Four times as many small investors apply as there are lots. How do you improve your chance of getting some?',
        options: [
          { text: 'Apply for more lots' },
          { text: 'Apply in the first hour' },
          { text: 'You can’t: it is a draw, one lot each', correct: true },
        ],
        why: 'When there aren’t enough lots to go round, applicants are drawn by lot and each one picked gets a single lot.',
      },
      {
        q: 'You didn’t get any shares in an IPO you had studied and liked. What now?',
        options: [
          { text: 'Watch it after listing, read its first results, then decide', correct: true },
          { text: 'Buy at any price on the first morning' },
          { text: 'Pay someone who promises allotment next time' },
        ],
        why: 'The share is on the exchange every working day after listing. There is no hurry, and nobody can promise you an allotment.',
      },
    ],
    tryIt: { label: 'Open a main board IPO and read what its prospectus check found', page: 'ipo' },
    links: [{ label: 'Check a prospectus yourself', page: 'rhp' }],
  },
  {
    id: 'tips',
    title: 'Is it research, or a tip?',
    minutes: 5,
    words: 'scam fraud tip telegram whatsapp fake app sebi registered guaranteed returns pump dump',
    body: [
      'Research tells you what the business does, what it earns, what could go wrong, who wrote it and what they gain. You can check each step and disagree. A tip gives you a name, a target price and a reason to hurry. If you can’t explain in two sentences why you own something, you have bought a tip, even if it came from a friend.',
      'Anyone who is paid to give share advice or recommendations in India must be registered with SEBI, as an investment adviser or a research analyst. Look the name and number up yourself on SEBI’s website. Don’t trust a screenshot: fraudsters copy real firms’ names and certificates. Registration means there are rules and someone to complain to. It doesn’t mean the advice is right.',
      'No one may promise you a return on shares. Guaranteed returns are illegal in this market, so the promise itself tells you to leave. Try the arithmetic, too. “Just 2% a week” would turn ₹10,000 into about ₹28,000 in a year. Someone who could really do that would not need your money.',
      'Pump and dump: a group quietly buys a small, little-traded share at ₹10. Then the messages start, on Telegram, WhatsApp and video channels, and new buyers push it to ₹25. The group sells to them. You put in ₹25,000 for 1,000 shares; the messages stop, the price drops to ₹8, and you have ₹8,000. A sharp rise with no news from the company is a warning, not proof that the tip works.',
      'Fake apps: in November 2026 SEBI warned about WhatsApp groups that pose as registered firms. They send people to trading apps that show invented profits, and to bank accounts in other names. Before you pay, check the firm’s UPI ID or bank account with the SEBI Check tool on SEBI’s website. Registered firms can collect money through UPI IDs that have “@valid” in them. If you have been cheated, call 1930 or report it at cybercrime.gov.in straight away. For a complaint about a registered firm, use SEBI’s SCORES site.',
    ],
    takeaway: 'Research can be checked; a tip can only be believed. Look up the registration yourself, walk away from any promised return, and check where your money is going before you pay.',
    quiz: [
      {
        q: 'A “SEBI registered” expert offers a guaranteed 5% a month and sends a photo of a certificate. What does that tell you?',
        options: [
          { text: 'It is safe, because there is a certificate' },
          { text: 'It is worth trying with a small amount' },
          { text: 'It is a fraud: no one may guarantee returns', correct: true },
        ],
        why: 'Guaranteeing returns is illegal, so a genuine registered firm won’t do it. Certificates are easy to copy.',
      },
      {
        q: 'An app from a WhatsApp group shows your ₹20,000 has become ₹60,000, but you must pay a “tax” before you can take it out. What is going on?',
        options: [
          { text: 'The profit is invented, and the “tax” is more of your money', correct: true },
          { text: 'It is normal: tax is always paid in advance' },
          { text: 'You should pay quickly, before the price falls' },
        ],
        why: 'A fake app can show any number. Capital gains tax goes to the government with your return, never to an app before a withdrawal. Stop paying and call 1930.',
      },
      {
        q: 'A share you have never heard of is up 80% this month, and three channels are praising it. The company has announced nothing. What does this look like?',
        options: [
          { text: 'A discovery you should act on today' },
          { text: 'A pump and dump', correct: true },
          { text: 'A sign of good results to come' },
        ],
        why: 'A price racing ahead with no news, plus a crowd urging you to buy, is how a pump and dump looks from outside. The people praising it need buyers.',
      },
    ],
    tryIt: { label: 'Look up a company someone has told you about, and write your own two sentences for or against it', page: 'analysis' },
  },
];

export const AFTER_GROUPS: LessonGroup[] = [
  { title: 'Look after what you own', ids: ['results', 'checking', 'selling'] },
  { title: 'Choose with more care', ids: ['choosing-fund', 'regular-direct', 'small-companies', 'ipos'] },
  { title: 'Protect yourself', ids: ['tips'] },
];

// ── The two courses ──

export type CourseId = 'start' | 'after';
export interface Course { id: CourseId; title: string; lessons: Lesson[]; groups: LessonGroup[]; minutes: number }

const minutes = (lessons: Lesson[]) => lessons.reduce((n, l) => n + l.minutes, 0);

export const totalMinutes = minutes(LESSONS);

/** The nine lessons up to a first purchase. Everything that counts "the course" (the home page, the landing page,
 *  the classic look) means this one. */
export const START: Course = { id: 'start', title: 'Your first trade', lessons: LESSONS, groups: GROUPS, minutes: totalMinutes };
export const AFTER: Course = { id: 'after', title: 'After your first buy', lessons: AFTER_LESSONS, groups: AFTER_GROUPS, minutes: minutes(AFTER_LESSONS) };
export const COURSES: Course[] = [START, AFTER];

/** What the "Try it" button says for the page a lesson sends people to. */
export const TRY_LABEL: Partial<Record<Page, string>> = {
  profile: 'Open My profile', analysis: 'Open a company', paper: 'Open Practice', screener: 'Open the filters', goals: 'Plan a goal',
  checkup: 'Open What I own', funds: 'Open the funds', premium: 'See the companies', ipo: 'See the IPOs',
};

/** What the new look asks for where the classic line names a page by its old name, or asks for a trade that nobody
 *  needs to make in order to learn the thing. */
const TRY: Record<string, CourseLink> = {
  'why-invest': { label: 'Set your amount, and how long you can leave it, in My profile', page: 'profile' },
  buying: { label: 'Fill in a practice order and read its charges. Place it only if you want to', page: 'paper' },
  reading: { label: 'Open a company, find these six numbers, and finish the two sentences about it', page: 'analysis' },
  sizing: { label: 'Start a practice order, change the number of shares, and watch how much of your money it would be. You don’t have to place it', page: 'paper' },
  mistakes: { label: 'In Practice, write down why you own each company. If the only reason is a tip or a rising price, that’s worth knowing', page: 'paper' },
  taxes: { label: 'In Practice, press Sell on a company and read what you’d keep after charges and tax. You don’t have to sell it', page: 'paper' },
};
export const tryOf = (l: Lesson): CourseLink => TRY[l.id] ?? l.tryIt;

/** A lesson of either course. */
export const lessonById = (id: string): Lesson | undefined => COURSES.flatMap(c => c.lessons).find(l => l.id === id);

export const courseOf = (l: Lesson): Course => COURSES.find(c => c.lessons.includes(l)) ?? START;

/** Its place in its own course: 1 for the first lesson. */
export const numberOf = (l: Lesson): number => courseOf(l).lessons.indexOf(l) + 1;

/** A paragraph's opening term ("Fixed deposits (FDs):") apart from the rest, so it can stand out. */
export function splitLead(text: string): [lead: string, rest: string] {
  const m = /^[^.:]{3,45}:(?= )/.exec(text);
  return m ? [m[0], text.slice(m[0].length)] : ['', text];
}

// ── The way back: ?from=course&lesson=buying on a page a lesson sends people to. A lesson's own address is in lib/addresses.ts ──

export const fromLessonQuery = (id: string, more?: string) => `?from=course&lesson=${id}${more ? `&${more}` : ''}`;

type Params = { get(name: string): string | null } | null;
export const lessonFromParams = (p: Params): Lesson | null => lessonById(p?.get('lesson') ?? '') ?? null;
/** The lesson to go back to, when this page was opened from one. */
export const cameFromLesson = (p: Params): Lesson | null => (p?.get('from') === 'course' ? lessonFromParams(p) : null);

// ── Quiz ──

/** Correct answers, given the index chosen for each question (null for unanswered). */
export function score(lesson: Lesson, answers: (number | null)[]): number {
  return lesson.quiz.reduce((n, q, i) => {
    const a = answers[i];
    return n + (a != null && q.options[a]?.correct ? 1 : 0);
  }, 0);
}

export const passed = (correct: number) => correct >= PASS;

// ── Progress ──

export interface Progress {
  version: 1;
  done: string[];                  // lesson ids completed, in course order
  best: Record<string, number>;    // best quiz score per lesson tried, 0–3
  last: string | null;             // the lesson opened most recently
}

export const emptyProgress = (): Progress => ({ version: 1, done: [], best: {}, last: null });

const inCourse = (c: Course, id: string) => c.lessons.find(l => l.id === id);

const order = (c: Course, ids: Iterable<string>) => {
  const set = new Set(ids);
  return c.lessons.filter(l => set.has(l.id)).map(l => l.id);
};

/** Progress from what was saved; anything malformed or unknown is dropped, never thrown. */
export function parseProgress(raw: string | null, c: Course = START): Progress {
  if (!raw) return emptyProgress();
  let v: unknown;
  try { v = JSON.parse(raw); } catch { return emptyProgress(); }
  if (!v || typeof v !== 'object' || (v as { version?: unknown }).version !== 1) return emptyProgress();
  const o = v as { done?: unknown; best?: unknown; last?: unknown };
  const best: Record<string, number> = {};
  if (o.best && typeof o.best === 'object' && !Array.isArray(o.best)) {
    for (const [id, n] of Object.entries(o.best as Record<string, unknown>)) {
      const lesson = inCourse(c, id);
      if (lesson && typeof n === 'number' && Number.isInteger(n) && n >= 0 && n <= lesson.quiz.length) best[id] = n;
    }
  }
  const done = Array.isArray(o.done) ? order(c, o.done.filter((x): x is string => typeof x === 'string')) : [];
  const last = typeof o.last === 'string' && inCourse(c, o.last) ? o.last : null;
  return { version: 1, done, best, last };
}

/** Remember the lesson just opened, for "continue where you left off". */
export function visit(p: Progress, id: string, c: Course = START): Progress {
  if (!inCourse(c, id) || p.last === id) return p;
  return { ...p, last: id };
}

/** Record a quiz result: keeps the best score, and completes the lesson once it is passed. */
export function record(p: Progress, id: string, correct: number, c: Course = START): Progress {
  if (!inCourse(c, id)) return p;
  const best = Math.max(p.best[id] ?? 0, correct);
  const done = passed(correct) ? order(c, [...p.done, id]) : p.done;
  return { ...p, done, best: { ...p.best, [id]: best }, last: id };
}

/** The lesson to continue with: the one left open if unfinished, else the next unfinished after it. */
export function nextLesson(p: Progress, c: Course = START): Lesson | null {
  const todo = (l: Lesson) => !p.done.includes(l.id);
  const at = p.last ? c.lessons.findIndex(l => l.id === p.last) : -1;
  if (at >= 0 && todo(c.lessons[at])) return c.lessons[at];
  return c.lessons.slice(at + 1).find(todo) ?? c.lessons.find(todo) ?? null;
}

/** Where someone who has just practised goes on: the lesson that sent them, whose quiz is still open, or the next one. */
export function goOn(p: Progress): { label: string; href: string } | null {
  const l = nextLesson(p);
  if (!l) return null;
  if (!started(p)) return { label: 'Start the course', href: '/course' };
  return { label: l.id === p.last ? `Back to lesson ${numberOf(l)}` : 'Next lesson', href: `/course/${l.id}` };
}

/** Whether this browser has opened a lesson or tried a quiz. */
export const started = (p: Progress) => p.last !== null || p.done.length > 0 || Object.keys(p.best).length > 0;

export const percentDone = (p: Progress, c: Course = START) => Math.round(100 * p.done.length / c.lessons.length);
export const finished = (p: Progress, c: Course = START) => p.done.length === c.lessons.length;

// ── Worked numbers (the lesson text quotes them; the tests check they agree) ──

/** A lump sum after `years` of growth at `ratePct` a year, compounded yearly. */
export const compound = (principal: number, ratePct: number, years: number) =>
  principal * (1 + ratePct / 100) ** years;

/** A monthly SIP after `years`, invested at the start of each month, growing at `ratePct` a year. */
export function sipValue(monthly: number, ratePct: number, years: number): number {
  const r = (1 + ratePct / 100) ** (1 / 12) - 1;
  let v = 0;
  for (let m = 0; m < years * 12; m++) v = (v + monthly) * (1 + r);
  return v;
}

export const rupees = (x: number) => '₹' + Math.round(x).toLocaleString('en-IN');

// ── Charges (lesson 4), from the rates the Paper Trading simulator uses ──

export interface ChargeRates { stt: number; exchange: number; sebi: number; stamp: number; gst: number; dp: number }

const pct = (rate: number) => `${+(rate * 100).toPrecision(6)}%`;

/** One plain line per charge on an equity delivery trade, with its rate. */
export function chargesExplained(r: ChargeRates): string[] {
  return [
    `Securities transaction tax (STT): ${pct(r.stt)} of the trade value, on both the buy and the sell.`,
    `Stamp duty: ${pct(r.stamp)} of the value, on the buy only.`,
    `Exchange transaction charge: ${pct(r.exchange)} of the value, both ways.`,
    `SEBI turnover fee: ${pct(r.sebi)} of the value, both ways.`,
    `GST: ${pct(r.gst)} on the exchange charge and SEBI fee (and on brokerage, if your broker charges any).`,
    `Depository (DP) charge: ₹${r.dp.toFixed(2)} for each stock you sell on a day, whatever the amount, so it weighs most on small sales: about ${(100 * r.dp / 2000).toFixed(1)}% of a ₹2,000 sale.`,
  ];
}
