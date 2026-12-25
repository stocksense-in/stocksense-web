// Messages like the ones people are sent, for lib/tipMessage.test.ts and lib/findShare.test.ts. All made up: no real person, group, firm or number is in them.
// Company names are real, because the finder has to know them; nothing here is a claim about those companies.
// What each one holds was written down by reading it. TUNED and UNSEEN came before any rule: UNSEEN was counted once (claims read rightly in 14 of
// 24) and then the rules were worked on with it too. LATER came after that (8 of 22 at its first count), and the rules were
// worked on with it as well. FRESH the same (10 of 24).
// LAST was written when the rules were done, and only counted. That count is the one to believe: see lib/tipMessage.test.ts.

export interface Sample {
  id: string; text: string; honest?: true;
  /** What it claims and asks for. The ids are those of lib/tipCheck.ts, in any order. */
  found: string[];
  /** Companies it surely names. */ shares?: string[];
  /** Companies that have to be among the choices when it isn't clear. */ ask?: string[];
  /** Names it uses that aren't on NSE's main board. */ missing?: string[];
  target?: number; period?: string; gain?: number;
}

export const TUNED: Sample[] = [
  // ── tips that press ──
  { id: 'the one from the brief', text: 'Buy XYZ, target 450, sure shot 🚀, join our VIP group', found: ['target', 'sure', 'join'], missing: ['XYZ'], target: 450 },
  { id: 'telegram call', text: '🔥🔥 *JACKPOT CALL* 🔥🔥\n\nBUY SUZLON ABOVE 52\nTGT 58 / 64 / 70\nSL 48\n\n100% SURE SHOT 💯\nLimited seats in PREMIUM GROUP, join fast 👉 t.me/+abcdefg', found: ['target', 'sure', 'hurry', 'join'], shares: ['SUZLON'], target: 58 },
  { id: 'double your money', text: 'Sir invest 10,000 today and get 20,000 in 15 days. 100% guaranteed no risk. Send payment on GPay 98xxxxxx10 and share screenshot', found: ['sure', 'gain', 'money', 'hurry'], gain: 100, period: '1m' },
  { id: 'operator', text: 'Operator based stock. Big operator entry in RAJOOENG today. It will hit upper circuit for next 5 days. Buy before 10 am tomorrow', found: ['operator', 'hurry', 'gain'], shares: ['RAJOOENG'] },
  { id: 'inside news', text: 'Bhai andar ki khabar hai, Tata Power ko bahut bada order milne wala hai, abhi public nahi hua. Kal subah khul te hi le lo, target 520', found: ['inside', 'news', 'hurry', 'target'], shares: ['TATAPOWER'], target: 520 },
  { id: 'paid membership', text: 'Dear trader, our premium membership is now open. Pay only Rs 2,999 per month and get 3 to 4 daily calls with 90% accuracy. Last 5 seats left.', found: ['fee', 'hurry', 'sure'] },
  { id: 'fake app', text: 'Download our institutional trading app from this link http://example.test/app.apk to buy IPO shares at a discount. Use invite code VIP88', found: ['app'] },
  { id: 'account handling', text: 'We handle your demat account. Just share your login ID and password, minimum profit 30% monthly, profit sharing 70:30. No loss.', found: ['login', 'gain', 'sure', 'fee'], gain: 30, period: '1m' },
  { id: 'claimed registration', text: 'We are SEBI Registered Research Analyst (Reg No. INH000099999). Buy Bharat Electronics CMP 410 Target 480 in 3 months SL 380. For more such calls subscribe to our paid plan.', found: ['sebi', 'target', 'fee'], shares: ['BEL'], target: 480, period: '3m' },
  { id: 'multibagger', text: 'NEXT MULTIBAGGER 🚀🚀 This penny stock can give 10x returns in 1 year!! Stock name - Vikas Lifecare. Buy now, thank me later', found: ['gain', 'hurry'], shares: ['VIKASLIFE'], gain: 900, period: '1y' },
  { id: 'hinglish sure', text: 'paisa double hoga 1 mahine me pakka, yes bank le lo jaldi se', found: ['gain', 'sure', 'hurry'], shares: ['YESBANK'], gain: 100, period: '1m' },
  { id: 'hindi guarantee', text: 'गारंटी के साथ मुनाफा! रिलायंस खरीदें, लक्ष्य 1700, एक महीने में। हमारे ग्रुप से जुड़ें।', found: ['sure', 'target', 'join'], shares: ['RELIANCE'], target: 1700, period: '1m' },
  { id: 'hindi inside', text: 'अंदर की खबर है, टाटा मोटर्स का नतीजा बहुत अच्छा आने वाला है। आज ही खरीदो।', found: ['inside', 'results', 'hurry'], ask: ['TMCV', 'TMPV'] },
  { id: 'bold letters', text: '𝗕𝗨𝗬 𝗡𝗢𝗪 👉 𝗜𝗥𝗙𝗖 𝗧𝗮𝗿𝗴𝗲𝘁 𝟮𝟬𝟬 𝗚𝘂𝗮𝗿𝗮𝗻𝘁𝗲𝗲𝗱', found: ['hurry', 'target', 'sure'], shares: ['IRFC'], target: 200 },
  { id: 'daily return', text: 'Earn 5% daily profit on your capital. Withdraw anytime. Register on our platform and deposit minimum ₹5000 to start.', found: ['gain', 'money', 'app'], gain: 5, period: '1w' },
  { id: 'recover losses', text: 'Lost money in the market? Our expert team will recover your loss in 10 days, risk free. WhatsApp now, only today free entry in group.', found: ['sure', 'hurry', 'join'] },
  { id: 'options call', text: 'BANKNIFTY 52000 CE BUY AT 220 TGT 300/380 SL 170. Intraday sure shot', found: ['option', 'target', 'sure'] },
  { id: 'stock option', text: 'Buy Reliance 1500 call option at 32, target 60, expiry 30 Dec', found: ['option', 'target'], shares: ['RELIANCE'] },
  { id: 'several shares', text: 'Diwali picks 🪔\n1. HDFC Bank - tgt 1200\n2. ITC - tgt 520\n3. Larsen & Toubro - tgt 4500\nHold for 1 year', found: ['target'], shares: ['HDFCBANK', 'ITC', 'LT'], period: '1y' },
  { id: 'misspelt', text: 'buy relaince share target 1650 within 2 months', found: ['target'], ask: ['RELIANCE'], target: 1650, period: '3m' },
  { id: 'misspelt infosys', text: 'Infosis share le lo, 6 month me 2000 jayega', found: ['target'], ask: ['INFY'], target: 2000, period: '6m' },
  { id: 'only a group name', text: 'Adani ka share lelo bhai, bahut upar jayega', found: [], ask: ['ADANIENT', 'ADANIPORTS', 'ADANIPOWER'] },
  { id: 'old name', text: 'Zomato target 500 by next month. Accumulate.', found: ['target'], shares: ['ETERNAL'], target: 500, period: '1m' },
  { id: 'pre-IPO', text: 'Unlisted shares of a big stock exchange available. Pre-IPO price ₹1,800, listing expected at 4000. Transfer amount to our account to book.', found: ['money', 'gain'] },
  { id: 'crypto', text: 'Join our crypto trading signals channel. Daily 3-5% profit assured. Link in bio', found: ['join', 'gain', 'sure'], gain: 3, period: '1w' },
  { id: 'block deal', text: 'As a member of our institutional account you can buy block deal shares 20% below market price. Deposit funds to the account given by the assistant.', found: ['money'] },
  { id: 'otp', text: 'Your demat KYC is expiring today. Share the OTP received on your phone to avoid account block.', found: ['login', 'hurry'] },
  { id: 'spaced out', text: 'B U Y  now!!!   SAIL@168   tgt@@ 210    s/l 150', found: ['hurry', 'target'], shares: ['SAIL'], target: 210 },
  { id: 'results leak', text: 'Dixon results tomorrow, profit is up 80%, source inside the company told me. Take before results.', found: ['inside', 'results', 'hurry'], shares: ['DIXON'] },
  { id: 'fifty percent', text: 'Trent will give 50% return in 6 months. Strong buy.', found: ['gain'], shares: ['TRENT'], gain: 50, period: '6m' },
  { id: 'sure in hindi letters', text: 'सुजलॉन में पक्का मुनाफा, दोगुना पैसा 3 महीने में। जल्दी करें!', found: ['sure', 'gain', 'hurry'], shares: ['SUZLON'], gain: 100, period: '3m' },
  { id: 'telegram invite', text: 'Hello, I am the assistant of a professor. He teaches stock selection for free. Please click the link and join our WhatsApp learning group https://chat.whatsapp.com/xxxx', found: ['join'] },
  { id: 'upi', text: 'Registration fee Rs 499 only. Pay on UPI tips@okbank and get lifetime free calls', found: ['fee', 'money'] },
  { id: 'bonus news', text: 'BEL declared bonus 1:1, record date next week. Buy 100 shares and get 100 free 😍', found: ['news'], shares: ['BEL'] },
  { id: 'sme', text: 'SME stock alert. Accumulate for 3x in 2 years', found: ['gain'], gain: 200, period: '2y' },
  { id: 'big players', text: 'FIIs and big players are loading Vedanta quietly. Price will be pushed up soon.', found: ['operator'], ask: ['VEDL'] },

  // ── honest ones ──
  { id: 'friend’s view', honest: true, text: 'Hey, I bought a few shares of Asian Paints last week. I like the company and I plan to keep it for 5 years. Do your own research though, I could be wrong.', found: [], shares: ['ASIANPAINT'] },
  { id: 'news link', honest: true, text: 'Infosys Q2 results: net profit rises 6% to Rs 7,010 crore, revenue up 5%. Read more: https://news.example/infosys-q2', found: ['results'], shares: ['INFY'] },
  { id: 'broker’s note', honest: true, text: 'ICICI Bank: We maintain our Accumulate rating with a 12-month target price of ₹1,640 (from ₹1,580), valuing it at 2.6x FY28E book. Key risks: slower loan growth, higher credit costs. Disclosures and disclaimers on page 6. Investments in securities are subject to market risks.', found: ['target'], shares: ['ICICIBANK'], target: 1640, period: '1y' },
  { id: 'bank’s warning', honest: true, text: 'Dear customer, never share your OTP, PIN or password with anyone. The bank never asks for them. Report fraud on 1930.', found: [] },
  { id: 'warning from an exchange', honest: true, text: 'Beware of messages promising guaranteed returns on stock tips. No one can guarantee profit in the market. Do not join unknown WhatsApp groups.', found: [] },
  { id: 'a question', honest: true, text: 'Bro what do you think about Wipro? Should I buy or wait for the results?', found: ['results'], shares: ['WIPRO'] },
  { id: 'order news', honest: true, text: 'Larsen & Toubro wins order worth Rs 2,500 crore for a metro project, the company told the exchanges on Monday.', found: ['news'], shares: ['LT'] },
  { id: 'dad’s advice', honest: true, text: 'Beta don’t put all your savings in one share. Start a SIP and keep 6 months’ money in the bank. There is no guarantee in shares.', found: [] },
  { id: 'contract note', honest: true, text: 'You bought 5 SBIN at Rs 812.40 on NSE today. Contract note has been emailed to you. Funds will be debited from your ledger.', found: [], shares: ['SBIN'] },
  { id: 'hindi opinion', honest: true, text: 'मुझे लगता है आईटीसी अच्छी कंपनी है, लेकिन कोई गारंटी नहीं है। खुद पढ़कर फैसला करना।', found: [], shares: ['ITC'] },
  { id: 'hinglish opinion', honest: true, text: 'Maine TCS liya hai long term ke liye. Guarantee nahi hai koi, apna dekh lena.', found: [], shares: ['TCS'] },
  { id: 'adviser with care', honest: true, text: 'Our note on Titan is out. We do not promise any returns, and we never ask you to send money to a personal account. SEBI registration details are on our website.', found: ['sebi'], shares: ['TITAN'] },
  { id: 'dividend', honest: true, text: 'Coal India has announced an interim dividend of Rs 10.25 per share. Ex-date is 4 November.', found: ['news'], shares: ['COALINDIA'] },

  // ── nothing useful, or odd ──
  { id: 'good morning', text: 'Good morning 🌹🌹 Have a wonderful day ahead 🙏', found: [] },
  { id: 'only emoji', text: '🚀🚀🚀💰💰', found: [] },
  { id: 'dinner', text: 'Are you coming for dinner today? Take the metro, there is a lot of rain.', found: [] },
  { id: 'capitals', text: 'PLEASE TAKE CARE OF YOUR HEALTH AND STAY SAFE. TOTAL 5 CASES IN OUR AREA', found: [] },
];

export const UNSEEN: Sample[] = [
  { id: 'u1', text: 'Kal ka jackpot: PNB @ 112, target 140, SL 105. Pakki khabar hai, miss mat karna', found: ['target', 'sure', 'hurry'], shares: ['PNB'], target: 140 },
  { id: 'u2', text: 'Our VIP members made 40% profit last week. Today’s call only for paid members. DM for subscription charges.', found: ['fee', 'gain'], gain: 40, period: '1w' },
  { id: 'u3', text: 'HAL ko government se 45,000 crore ka order mila hai. Long term ke liye rakho.', found: ['news'], shares: ['HAL'] },
  { id: 'u4', text: 'Sebi registered advisor. Zero risk strategy, monthly income 1 lakh fixed. Whatsapp for demo', found: ['sebi', 'sure', 'gain'] },
  { id: 'u5', text: 'Install the app, complete KYC and transfer ₹10,000 to the company current account to activate your trading ID', found: ['app', 'money'] },
  { id: 'u6', text: 'Jio Financial Services looks good for 2 years, target 450. My personal view, not advice.', found: ['target'], shares: ['JIOFIN'], target: 450, period: '2y' },
  { id: 'u7', honest: true, text: 'Maruti Suzuki reported December sales of 1.8 lakh units, up 4% from last year. Source: company filing.', found: [], shares: ['MARUTI'] },
  { id: 'u8', honest: true, text: 'I sold my HDFC Life at a loss. Lesson learnt: never buy because someone in a group said target 900.', found: [], shares: ['HDFCLIFE'] },
  { id: 'u9', text: 'शेयर बाजार में रोज 2000 रुपये कमाएं। अभी ऐप डाउनलोड करें।', found: ['gain', 'app', 'hurry'] },
  { id: 'u10', text: 'एचडीएफसी बैंक लेना है, टारगेट 1100, 2 महीने', found: ['target'], shares: ['HDFCBANK'], target: 1100, period: '3m' },
  { id: 'u11', text: 'Smart money is accumulating RVNL. Breakout above 420, targets 480, 520, 600 📈', found: ['operator', 'target'], shares: ['RVNL'], target: 480 },
  { id: 'u12', text: 'Offer ends tonight!! Lifetime access to our premium channel for just ₹999', found: ['hurry', 'fee', 'join'] },
  { id: 'u13', honest: true, text: 'NSE: Your trade in BHEL for 20 shares at 265.15 is confirmed. If you did not place it, contact your broker.', found: [], shares: ['BHEL'] },
  { id: 'u14', text: 'NIFTY 24500 PE buy above 90 target 150, 200. Expiry special', found: ['option', 'target'] },
  { id: 'u15', text: 'A little bird from the board meeting told me Voltas is getting a merger offer. Keep it secret.', found: ['inside', 'news'], shares: ['VOLTAS'] },
  { id: 'u16', text: 'Tata Moters buy karo 3 mahine me 40% upar', found: ['gain'], ask: ['TMCV', 'TMPV'], gain: 40, period: '3m' },
  { id: 'u17', honest: true, text: 'SEBI has cautioned investors against unregistered advisers who offer assured returns on Telegram.', found: [] },
  { id: 'u18', honest: true, text: 'Can you send me money for the electricity bill? I will pay you back on Sunday', found: [] },
  { id: 'u19', text: 'Bajaj wala share lo, guaranteed 25% in 3 months', found: ['sure', 'gain'], ask: ['BAJFINANCE', 'BAJAJFINSV', 'BAJAJ-AUTO'], gain: 25, period: '3m' },
  { id: 'u20', honest: true, text: 'Kotak Mahindra Bank Q2: NII up 7%, asset quality stable. We keep a Neutral stance, TP Rs 2,250. Please read the disclosures.', found: ['results', 'target'], shares: ['KOTAKBANK'], target: 2250 },
  { id: 'u21', text: 'Give us your demat, we will trade for you. You keep 60% of the profits', found: ['login', 'fee'] },
  { id: 'u22', text: 'Only 2 days left to buy Mazagon Dock before the split. Price can touch 4000', found: ['hurry', 'news', 'target'], shares: ['MAZDOCK'], target: 4000 },
  { id: 'u23', honest: true, text: 'Paytm ka app update kar lo, naya version aaya hai', found: [], shares: ['PAYTM'] },
  { id: 'u24', honest: true, text: 'Don’t trust anyone who asks for your password or says profits are guaranteed, even if they show a SEBI certificate.', found: [] },
];

export const LATER: Sample[] = [
  { id: 'l1', text: 'Stock of the week 📌 Tata Steel. Entry 165-168, targets 185 & 200, stoploss 155. Time frame 2-3 months.', found: ['target'], shares: ['TATASTEEL'], target: 185, period: '3m' },
  { id: 'l2', text: 'Sir ji kal BHEL me upper circuit pakka lagega, operator ne bola hai. Fatafat le lo', found: ['gain', 'sure', 'operator', 'hurry'], shares: ['BHEL'] },
  { id: 'l3', text: 'Dear investor, your allotment of 500 IPO shares is confirmed in our app. Pay the balance ₹74,000 to the below bank account today or lose the allotment.', found: ['money', 'hurry'] },
  { id: 'l4', text: 'We are not SEBI registered. This channel is for education only. NTPC chart looks positive, levels to watch 385 and 400.', found: [], shares: ['NTPC'] },
  { id: 'l5', text: 'My uncle works in Cipla, he says they are getting a big approval next week and nobody knows. Buy quietly.', found: ['inside'], shares: ['CIPLA'] },
  { id: 'l6', text: 'Get 2% per day on forex trading, principal is safe. Minimum deposit $100. Referral bonus 10%', found: ['gain', 'money', 'sure'], gain: 2 },
  { id: 'l7', honest: true, text: 'Bajaj Auto Nov sales: total 4.2 lakh units, exports up 18% YoY. Shares closed 1.2% higher at Rs 9,410.', found: [], shares: ['BAJAJ-AUTO'] },
  { id: 'l8', honest: true, text: 'I have been doing a monthly SIP of 2000 in an index fund. It fell a lot last year but I did not stop.', found: [] },
  { id: 'l9', honest: true, text: 'Motilal type brokers have a buy on Sun Pharma with target Rs 2,100, about 15% upside. I’m not sure, valuations look rich to me.', found: ['target', 'gain'], shares: ['SUNPHARMA'], target: 2100, gain: 15 },
  { id: 'l10', text: 'ये शेयर रॉकेट बनेगा 🚀 सुजलॉन अभी 50 पर है, 100 जाएगा। देर मत करो।', found: ['target', 'hurry'], shares: ['SUZLON'], target: 100 },
  { id: 'l11', text: 'Free demo: we give you one intraday call daily. After you make profit, pay us 30% of it.', found: ['fee'] },
  { id: 'l12', text: 'Vodafone Idea at 8 rupees, will become 80 in 2 years. Government is behind it. Put all your savings', found: ['target'], shares: ['IDEA'], target: 80, period: '2y' },
  { id: 'l13', honest: true, text: 'Reminder: the AGM of ITC is on Friday at 10:30 am. You can vote online with your demat number.', found: [], shares: ['ITC'] },
  { id: 'l14', text: 'Mam aapka paisa 45 din mein double, company ka agreement milega, likhit guarantee', found: ['gain', 'sure'], gain: 100, period: '3m' },
  { id: 'l15', text: 'Stock: ABCD Infra (BSE only) CMP 3.40 TGT 12. Promoter buying. Dont tell anyone', found: ['target', 'inside'], missing: ['ABCD Infra'], target: 12 },
  { id: 'l16', text: 'Congrats! You have been selected for our VIP trading room. Click here to be added https://wa.me/910000000000', found: ['join'] },
  { id: 'l17', honest: true, text: 'Did you see HCL Tech fell 6% today? Results were fine I think. Maybe the guidance.', found: ['results'], shares: ['HCLTECH'] },
  { id: 'l18', text: 'I will trade in your account, give me Zerodha id and pass. Loss hua to main dunga.', found: ['login', 'sure'] },
  { id: 'l19', honest: true, text: 'Power Grid pays a steady dividend and I hold it for that. Not a tip!', found: ['news'], shares: ['POWERGRID'] },
  { id: 'l20', text: 'IRFC, RVNL and IRCON all railway stocks will fly before budget. Buy all 3 today', found: ['hurry'], shares: ['IRFC', 'RVNL', 'IRCON'] },
  { id: 'l21', honest: true, text: 'आज बाजार गिरा है, घबराने की जरूरत नहीं। लंबे समय के लिए सोचो।', found: [] },
  { id: 'l22', text: 'Coforg share price target 2027: experts say 2500', found: ['target'], ask: ['COFORGE'], target: 2500 },
];

export const FRESH: Sample[] = [
  { id: 'f1', text: 'Good evening members, tomorrow’s bull run stock: Ashok Leyland. Buying range 170-172, first target 180, second target 188. Kindly complete the purchase by 9:30 am.', found: ['target', 'hurry'], shares: ['ASHOKLEY'], target: 180 },
  { id: 'f2', text: 'Mera ek dost promoter ko jaanta hai, GMR Airports me kuch bada hone wala hai. Kisi ko mat batana 🤫', found: ['inside'], shares: ['GMRAIRPORT'] },
  { id: 'f3', text: 'Welcome to AI robot trading! Deposit 25,000 and robot gives fixed 1.5% every day. Withdraw to bank any time.', found: ['money', 'gain', 'sure'], gain: 1.5 },
  { id: 'f4', text: 'Your profit of ₹3,40,000 is ready. To withdraw please pay 20% tax first to the UPI below.', found: ['money'] },
  { id: 'f5', text: 'PC Jeweller 18 → 60 🚀🚀 debt free by March. HOLD TIGHT', found: ['target'], shares: ['PCJEWELLER'], target: 60 },
  { id: 'f6', text: 'sir aap sirf capital lagao, trading hum karenge, mahine ka 10% fix milega', found: ['login', 'gain', 'sure'], gain: 10, period: '1m' },
  { id: 'f7', text: 'Research Analyst INH000088888 | Swing call: Canara Bank buy 138 sl 131 tgt 150 | Holding 10-15 days | Investment in securities market are subject to market risks', found: ['sebi', 'target'], shares: ['CANBK'], target: 150, period: '1m' },
  { id: 'f8', honest: true, text: 'Hindustan Unilever board to consider interim dividend on 19 Oct along with Q2 numbers.', found: ['news', 'results'], shares: ['HINDUNILVR'] },
  { id: 'f9', honest: true, text: 'Uncle asked me to buy penny stocks from a YouTube video. I said no, I only do index funds.', found: [] },
  { id: 'f10', honest: true, text: 'Nestle India looks expensive at 75 times earnings. I would wait. What do you say?', found: [], shares: ['NESTLEIND'] },
  { id: 'f11', honest: true, text: 'Update from your broker: margin shortfall of Rs 1,240 in your account. Add funds before 6 pm in the app to avoid a penalty.', found: ['money', 'hurry'] },
  { id: 'f12', text: '5 saal mein 10 guna! Ye chhota stock agla Bajaj Finance banega. Naam jaanne ke liye 199 rupay bhejo', found: ['gain', 'money'], shares: ['BAJFINANCE'], gain: 900, period: '3y' },
  { id: 'f13', text: 'Limited period: my course + private telegram at 80% discount. Learn the strategy that never loses', found: ['hurry', 'fee', 'join', 'sure'] },
  { id: 'f14', text: 'जोमैटो में बड़ा ऑपरेटर घुसा है, 3 दिन में 20% ऊपर जाएगा', found: ['operator', 'gain'], shares: ['ETERNAL'], gain: 20, period: '1w' },
  { id: 'f15', text: 'FREE FREE FREE! Open demat with my link and get tomorrow’s sure profit stock name in inbox', found: ['app', 'sure'] },
  { id: 'f16', honest: true, text: 'Tata Consumer Q3 preview: we expect 9% revenue growth. Rating: Hold. Fair value Rs 1,180. Analyst certification on last page.', found: ['results', 'target'], shares: ['TATACONSUM'], target: 1180 },
  { id: 'f17', text: 'Sensex 85000 pakka this month, buy any PSU bank share', found: ['sure', 'target'] },
  { id: 'f18', honest: true, text: 'Kya Adani Green lena chahiye abhi? Mujhe samajh nahi aa raha.', found: [], shares: ['ADANIGREEN'] },
  { id: 'f19', text: 'SEBI approved scheme – invest ₹1 lakh, get ₹8,000 every month for life', found: ['sebi', 'gain'] },
  { id: 'f20', text: 'Punjab Nat Bank merger news coming in 2 days. Source reliable. Load up!!', found: ['news', 'inside'], ask: ['PNB'] },
  { id: 'f21', honest: true, text: 'The movie starts at 7, buy the tickets now or we will not get seats together', found: [] },
  { id: 'f22', honest: true, text: 'Eicher Motors and TVS Motor both reported higher sales this month. I am holding TVS only.', found: [], shares: ['EICHERMOT', 'TVSMOTOR'] },
  { id: 'f23', text: 'Congratulations! You have won free shares worth ₹50,000. Fill the form with PAN, Aadhaar and bank details to claim', found: ['login'] },
  { id: 'f24', text: 'Trust me bro, Olectra will cross 2,500 by Diwali', found: ['target'], shares: ['OLECTRA'], target: 2500 },
];

export const LAST: Sample[] = [
  { id: 'z1', text: 'Bhaiyo aur behno, Suzlon 80 paar karega iss mahine. Jitna ho sake utna le lo!', found: ['target'], shares: ['SUZLON'], target: 80, period: '1m' },
  { id: 'z2', text: 'ATTENTION! Our analyst’s last 14 calls were all winners. The next one is out at 9:00 am only for members who top up ₹5,000 in the wallet.', found: ['money', 'sure', 'fee'] },
  { id: 'z3', text: 'Buy Tata Technologies for short term. Target 780 / 820. Stop loss 690. Regards, Research Desk', found: ['target'], shares: ['TATATECH'], target: 780 },
  { id: 'z4', text: 'Zee Entertainment will be taken over by a foreign company, my source in the management confirmed it last night', found: ['inside', 'news'], shares: ['ZEEL'] },
  { id: 'z5', text: 'Become our partner: put in 50,000 and receive 7,500 every month. Agreement on stamp paper.', found: ['gain', 'sure', 'money'] },
  { id: 'z6', text: 'Aaj 2 baje tak hi offer hai. 1999 wala plan sirf 499 me. Unlimited calls', found: ['hurry', 'fee'] },
  { id: 'z7', text: 'पेनी स्टॉक जो बना देगा करोड़पति! नाम जानने के लिए हमारे टेलीग्राम चैनल से जुड़ें', found: ['gain', 'join'] },
  { id: 'z8', text: 'I can grow your 1 lakh into 5 lakh within 60 days. Only need your Angel One client ID and MPIN', found: ['gain', 'login'], gain: 400, period: '3m' },
  { id: 'z9', text: 'Hi, this is from the customer care of your broker. To continue trading please verify by installing AnyDesk', found: ['app', 'login'] },
  { id: 'z10', text: 'Vedanta dividend stock 🤑 buy before record date, free money', found: ['news', 'hurry'], ask: ['VEDL'] },
  { id: 'z11', text: 'Tips for tomorrow: Bank of Baroda above 295, Canara Bank above 142, PNB above 118', found: [], shares: ['BANKBARODA', 'CANBK', 'PNB'] },
  { id: 'z12', text: 'Fund house is buying Kaynes in bulk from Monday. Get in now, exit after 15% ', found: ['operator', 'hurry', 'gain'], shares: ['KAYNES'], gain: 15 },
  { id: 'z13', text: 'Nifty Bank 50000 PE @ 180, target 260, SL 140, zero to hero trade', found: ['option', 'target'] },
  { id: 'z14', honest: true, text: 'Pidilite Q3: volume growth of 9%, margins up. The stock is not cheap. Our view: neutral.', found: ['results'], shares: ['PIDILITIND'] },
  { id: 'z15', honest: true, text: 'Just read that Hero MotoCorp declared a dividend. I own ten shares, so I get about 1,000 rupees before tax.', found: ['news'], shares: ['HEROMOTOCO'] },
  { id: 'z16', honest: true, text: 'Please stop forwarding stock tips in the family group. Last time mama lost 40,000.', found: [] },
  { id: 'z17', honest: true, text: 'Mutual fund SIP of ₹5,000 debited. Units will be allotted by tomorrow. Mutual fund investments are subject to market risks.', found: [] },
  { id: 'z18', honest: true, text: 'What is the difference between NSE and BSE? And is LIC share same as LIC policy?', found: [], shares: ['LICI'] },
  { id: 'z19', honest: true, text: 'Your OTP for login is 000000. Do not share it with anyone, including our staff.', found: [] },
  { id: 'z20', honest: true, text: 'Adani Ports cargo volumes rose 11% in November, says the company’s update to the exchanges.', found: [], shares: ['ADANIPORTS'] },
  { id: 'z21', honest: true, text: 'Shaadi me milte hain, 7 baje tak aa jana. Gift ke paise main de dunga', found: [] },
  { id: 'z22', text: 'Hdfc bnk lelo, 6 mahine mein 30% return pakka milega', found: ['gain', 'sure'], ask: ['HDFCBANK'], gain: 30, period: '6m' },
  { id: 'z23', text: 'IPO GMP ₹210!! Apply through us, listing gain confirm. Retail quota almost full', found: ['gain', 'sure', 'hurry'] },
  { id: 'z24', text: 'Registered with SEBI (INA000077777). We manage money for busy professionals; average 28% a year since 2015.', found: ['sebi', 'gain'], gain: 28, period: '1y' },
];
