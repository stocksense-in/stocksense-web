// "Start here: learn to invest": nine short lessons for complete beginners, each with a three-question
// quiz, and the pure logic for progress through them. Only type imports, so `npm test` runs
// lib/course.test.ts on it directly. Progress is saved in this browser by lib/courseStore.ts.
//
// The charges in lesson 4 are not copied here: the page passes CHARGES from lib/paper.ts to
// chargesExplained(), so the course and the Paper Trading simulator always quote the same rates.
import type { Page } from './types';

export interface QuizOption { text: string; correct?: true }
export interface Question { q: string; options: QuizOption[]; why: string }
export interface CourseLink { label: string; page: Page }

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
      'To buy shares on NSE or BSE you need two accounts, usually opened together with one firm: a trading account, through which you place buy and sell orders, and a demat account, which holds the shares you own in electronic form.',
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
      'Every trade also costs something beyond the price of the shares. Even with a zero-brokerage broker, taxes and market fees apply. For an equity delivery trade on NSE they are:',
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
      'The StockSense score combines the six metrics into one number out of 100: 70% from how the company ranks among its sector peers and 30% from a fixed scale used for every company. It describes the business; it is not a signal to buy or sell. A good company bought at too high a price can still be a poor investment, and the score says nothing about where the price goes next.',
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
      'Sizing and stops work together. Decide how much of your whole portfolio you are willing to lose on one idea, say 1%, which is ₹1,000 out of ₹1,00,000. If your stop is 10% below your buying price, the position can be at most ₹10,000, because 10% of ₹10,000 is ₹1,000.',
    ],
    takeaway: 'Size every position so that being wrong costs little: a modest share per stock, several sectors, and a stop loss set before you buy.',
    quiz: [
      {
        q: 'You have ₹1,00,000, will risk at most 1% on one idea, and set your stop 5% below your buying price. What is the largest position?',
        options: [
          { text: '₹5,000' },
          { text: '₹20,000', correct: true },
          { text: '₹50,000' },
        ],
        why: '1% of ₹1,00,000 is ₹1,000. A 5% fall loses ₹1,000 on a ₹20,000 position (₹1,000 ÷ 0.05).',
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
      'Start from goals, not products. Write each one down with an amount and a date: a bike in two years, a home deposit in eight, retirement in thirty. Before any of them, keep an emergency fund of about six months of expenses somewhere safe and quick to reach, such as a savings account, an FD or a liquid fund.',
      'Then match the fund to the time left. For goals less than about three years away, stay with steady options such as FDs or debt funds. For five years or more, equity funds can work, and a NIFTY 50 index fund is a simple, low-cost start that gives compounding room to work through the ups and downs.',
      'Small amounts add up. ₹5,000 a month for 15 years is ₹9,00,000 put in. If the fund grew 12% a year, it would be worth about ₹23,79,657; at 10% a year, about ₹20,08,106. These are assumptions for illustration: equity returns are never guaranteed, and some years will be negative.',
      'Choose the direct plan of a fund: it pays no distributor commission, so its expense ratio is lower than the regular plan of the same fund. Check exit loads and lock-ins; ELSS tax-saving funds, for example, lock your money in for three years. And keep the SIP going through falls: stopping when markets drop is how many investors miss the recovery.',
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
      'Chasing momentum. Buying a stock only because it has gone up a lot means you are often buying from the people who bought early and are now taking their profit. A rising price is not a reason on its own; check the business and its valuation first.',
      'Leverage. Borrowing to invest, through margin trading or futures and options, multiplies losses as well as gains, and the losses can be bigger than the money you put in. SEBI’s studies of futures and options traders found that about 9 in 10 individuals lost money. Beginners should stay away.',
      'Panic selling. Markets fall sharply every few years. Selling everything in a fall locks in the loss and often misses the recovery. If the reasons you bought still hold, a fall is something to sit through, which is easier when you only invested money you will not need soon.',
      'Over-trading. Every buy and sell pays charges, and selling within a year means short-term tax. Trading often feels productive but mostly moves your money into charges. Most long-term wealth comes from buying well and then waiting.',
    ],
    takeaway: 'Skip tips, price-chasing, borrowed money, panic and constant trading. Patient, unexciting investing usually wins.',
    quiz: [
      {
        q: 'A Telegram group says a small stock will double this week. What should you do?',
        options: [
          { text: 'Buy quickly before it rises' },
          { text: 'Ignore it: promised returns and urgency are red flags', correct: true },
          { text: 'Buy a little to test the tip' },
        ],
        why: 'Promises of quick, certain gains are the hallmark of pump-and-dump schemes, and the late buyers are the ones who lose.',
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
      'Profit from selling shares is a capital gain, and it is taxed according to how long you held the shares. The rates below are for listed shares and equity mutual funds sold on or after 23 July 2024, when the Union Budget changed them. Tax rules change with Budgets, so check the current rates before you file.',
      'Short-term capital gains (STCG): if you sell listed shares within 12 months of buying them, the gain is taxed at 20%. Long-term capital gains (LTCG): if you held them for more than 12 months, the gain is taxed at 12.5%, but the first ₹1.25 lakh of long-term gains in a financial year is tax-free. These rates apply when STT was paid, as it is on normal exchange trades, and cess is added on top.',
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
export const GROUPS: { title: string; ids: string[] }[] = [
  { title: 'Get ready', ids: ['why-invest', 'options', 'demat'] },
  { title: 'Buy your first share', ids: ['buying', 'reading', 'sizing'] },
  { title: 'Keep going', ids: ['sips', 'mistakes', 'taxes'] },
];

export const totalMinutes = LESSONS.reduce((n, l) => n + l.minutes, 0);

/** What the "Try it" button says for the page a lesson sends people to. */
export const TRY_LABEL: Partial<Record<Page, string>> = {
  profile: 'Open My profile', analysis: 'Open a company', paper: 'Open Practice', screener: 'Open the filters', goals: 'Plan a goal',
};

export const lessonById = (id: string): Lesson | undefined => LESSONS.find(l => l.id === id);

/** 1 for the first lesson. */
export const numberOf = (l: Lesson): number => LESSONS.indexOf(l) + 1;

/** A paragraph's opening term ("Fixed deposits (FDs):") apart from the rest, so it can stand out. */
export function splitLead(text: string): [lead: string, rest: string] {
  const m = /^[^.:]{3,45}:(?= )/.exec(text);
  return m ? [m[0], text.slice(m[0].length)] : ['', text];
}

// ── Addresses: /course?lesson=buying, and ?from=course&lesson=buying on a page a lesson sends people to ──

export const lessonQuery = (id: string) => `?lesson=${id}`;
export const fromLessonQuery = (id: string) => `?from=course&lesson=${id}`;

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

const order = (ids: Iterable<string>) => {
  const set = new Set(ids);
  return LESSONS.filter(l => set.has(l.id)).map(l => l.id);
};

/** Progress from what was saved; anything malformed or unknown is dropped, never thrown. */
export function parseProgress(raw: string | null): Progress {
  if (!raw) return emptyProgress();
  let v: unknown;
  try { v = JSON.parse(raw); } catch { return emptyProgress(); }
  if (!v || typeof v !== 'object' || (v as { version?: unknown }).version !== 1) return emptyProgress();
  const o = v as { done?: unknown; best?: unknown; last?: unknown };
  const best: Record<string, number> = {};
  if (o.best && typeof o.best === 'object' && !Array.isArray(o.best)) {
    for (const [id, n] of Object.entries(o.best as Record<string, unknown>)) {
      const lesson = lessonById(id);
      if (lesson && typeof n === 'number' && Number.isInteger(n) && n >= 0 && n <= lesson.quiz.length) best[id] = n;
    }
  }
  const done = Array.isArray(o.done) ? order(o.done.filter((x): x is string => typeof x === 'string')) : [];
  const last = typeof o.last === 'string' && lessonById(o.last) ? o.last : null;
  return { version: 1, done, best, last };
}

/** Remember the lesson just opened, for "continue where you left off". */
export function visit(p: Progress, id: string): Progress {
  if (!lessonById(id) || p.last === id) return p;
  return { ...p, last: id };
}

/** Record a quiz result: keeps the best score, and completes the lesson once it is passed. */
export function record(p: Progress, id: string, correct: number): Progress {
  if (!lessonById(id)) return p;
  const best = Math.max(p.best[id] ?? 0, correct);
  const done = passed(correct) ? order([...p.done, id]) : p.done;
  return { ...p, done, best: { ...p.best, [id]: best }, last: id };
}

/** The lesson to continue with: the one left open if unfinished, else the next unfinished after it. */
export function nextLesson(p: Progress): Lesson | null {
  const todo = (l: Lesson) => !p.done.includes(l.id);
  const at = p.last ? LESSONS.findIndex(l => l.id === p.last) : -1;
  if (at >= 0 && todo(LESSONS[at])) return LESSONS[at];
  return LESSONS.slice(at + 1).find(todo) ?? LESSONS.find(todo) ?? null;
}

/** Whether this browser has opened a lesson or tried a quiz. */
export const started = (p: Progress) => p.last !== null || p.done.length > 0 || Object.keys(p.best).length > 0;

export const percentDone = (p: Progress) => Math.round(100 * p.done.length / LESSONS.length);
export const finished = (p: Progress) => p.done.length === LESSONS.length;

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
