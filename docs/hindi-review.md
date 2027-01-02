# The Hindi lessons, side by side with the English

**A draft. Nobody who grew up with Hindi has read it yet.** A public build leaves it out until `NEXT_PUBLIC_HINDI=checked` is set.
This file is made from `frontend/lib/courseHindi.ts` by `npm run hindi-review` (in `frontend`), so correct the words there, not here.

## How to check it

1. Read the Hindi column aloud, lesson by lesson, before looking at the English. Mark whatever you wouldn't say to a friend.
2. Then compare with the English. Nothing may be added, left out or made milder, warnings above all. Tests already compare the
   figures, the number of answers and the right one; they can't tell whether a sentence means the same.
3. Which word stands for what is in `docs/hindi-glossary.md`. If a word is wrong, change it there and in every lesson.
4. Correct `frontend/lib/courseHindi.ts`, run `npm run hindi-review` and `npm test`. To see the pages: `npm run dev`, then `/course/hi`.
5. When all nine lessons and the words at the end are read, build with `NEXT_PUBLIC_HINDI=checked` (`docs/launch-checklist.md`).

## Lesson 1: Why invest at all

- [ ] Read and corrected by:

| Part | English | हिन्दी |
|---|---|---|
| Title | Why invest at all | निवेश करें ही क्यों |
| In short | Money that earns less than inflation shrinks. Investing aims to beat inflation, and compounding rewards starting early and staying invested. | जो पैसा महँगाई से कम कमाता है, वह असल में घटता है। निवेश का मकसद महँगाई से आगे निकलना है, और कंपाउंडिंग का फ़ायदा उसे मिलता है जो जल्दी शुरू करे और टिका रहे। |
| Paragraph 1 | Money kept in a savings account feels safe, but it quietly loses value. Prices rise every year: that is inflation. In India, consumer prices have risen by roughly 5% a year on average over the last ten years, while large banks pay around 2.5–3% on savings accounts. | बचत खाते (savings account) में रखा पैसा सुरक्षित लगता है, पर चुपचाप उसकी कीमत घटती जाती है। चीज़ों के दाम हर साल बढ़ते हैं: इसी को महँगाई कहते हैं। भारत में पिछले दस साल में आम ज़रूरत की चीज़ों के दाम औसतन हर साल करीब 5% बढ़े हैं, जबकि बड़े बैंक बचत खाते पर लगभग 2.5–3% ब्याज देते हैं। |
| Paragraph 2 | When your money earns less than inflation, it buys less each year even though the balance goes up. If something costs ₹1,00,000 today and prices rise 6% a year, it will cost about ₹3,20,714 in 20 years. The same ₹1,00,000 earning 3% grows to only ₹1,80,611. | जब आपका पैसा महँगाई से कम कमाता है, तो खाते की रकम बढ़ने पर भी उससे हर साल कम सामान आता है। कोई चीज़ आज ₹1,00,000 की है और दाम हर साल 6% बढ़ते हैं, तो 20 साल बाद वह करीब ₹3,20,714 की होगी। वही ₹1,00,000 सालाना 3% कमाकर सिर्फ़ ₹1,80,611 बनेंगे। |
| Paragraph 3 | Investing means putting money into things that can grow faster than prices: companies (shares), loans to companies or the government (bonds and deposits), or funds that hold many of these. Growth is never guaranteed, and the higher the possible return, the bigger the possible fall along the way. | निवेश का मतलब है पैसा ऐसी जगह लगाना जहाँ वह महँगाई से तेज़ बढ़ सके: कंपनियों में (शेयर), कंपनियों या सरकार को दिए गए कर्ज़ में (बॉन्ड और डिपॉज़िट), या ऐसे फ़ंड में जिसमें ये कई चीज़ें एक साथ होती हैं। पैसा बढ़ेगा ही, इसकी गारंटी कभी नहीं होती। और जितना ज़्यादा रिटर्न (कमाई) मुमकिन है, रास्ते में उतनी ही बड़ी गिरावट भी मुमकिन है। |
| Paragraph 4 | What makes it work is compounding: your returns earn returns of their own. ₹1,00,000 growing at 10% a year becomes ₹1,10,000 after one year, ₹1,21,000 after two, and ₹6,72,750 after 20 years, more than six times, without adding a rupee. A quick check is the rule of 72: divide 72 by the yearly return to see roughly how many years money takes to double. At 10%, about 7 years. | असली ताकत है कंपाउंडिंग (चक्रवृद्धि): आपकी कमाई पर भी कमाई होने लगती है। ₹1,00,000 हर साल 10% बढ़ें, तो एक साल बाद ₹1,10,000, दो साल बाद ₹1,21,000 और 20 साल बाद ₹6,72,750 हो जाते हैं। यानी छह गुना से भी ज़्यादा, ऊपर से एक रुपया डाले बिना। जल्दी हिसाब लगाना हो, तो 72 का नियम है: 72 को सालाना रिटर्न से भाग दें, तो मोटे तौर पर पता चल जाता है कि पैसा कितने साल में दोगुना होगा। 10% पर करीब 7 साल। |
| Paragraph 5 | Compounding needs time more than it needs a big amount, so a small sum started early often ends up ahead of a larger sum started late. The rest of this course is about investing steadily and avoiding the mistakes that interrupt it. | कंपाउंडिंग को बड़ी रकम से ज़्यादा लंबा समय चाहिए। इसलिए जल्दी शुरू की गई छोटी रकम अक्सर देर से शुरू की गई बड़ी रकम से आगे निकल जाती है। आगे का कोर्स इसी बारे में है: लगातार निवेश करना, और उन गलतियों से बचना जो इसे बीच में रोक देती हैं। |
| Try it | Answer five questions about your own money, all at once or a little each month, and see a first plan. You can change it later | अपने पैसों के बारे में पाँच सवालों के जवाब दें, चाहे रकम एक साथ हो या हर महीने थोड़ी-थोड़ी, और अपनी पहली योजना देखें। इसे बाद में बदल सकते हैं |
| Question 1 | Your savings account pays 3% a year and prices rise 6% a year. What happens to what your money can buy? | आपका बचत खाता साल का 3% ब्याज देता है और दाम साल में 6% बढ़ते हैं। आपके पैसे से जितना सामान आ सकता है, उसका क्या होता है? |
| Answer 1a | It grows by 3% a year | वह हर साल 3% बढ़ता है |
| Answer 1b (right) | It shrinks, because prices rise faster than your money | वह घटता है, क्योंकि दाम आपके पैसे से तेज़ बढ़ते हैं |
| Answer 1c | It stays the same | वह उतना ही रहता है |
| Reason 1 | Your balance grows, but prices grow faster, so each rupee buys a little less every year. | खाते की रकम बढ़ती है, पर दाम उससे तेज़ बढ़ते हैं। इसलिए हर रुपये में हर साल थोड़ा कम सामान आता है। |
| Question 2 | ₹1,00,000 grows at 10% a year and you add nothing. Roughly what is it worth after 20 years? | ₹1,00,000 हर साल 10% बढ़ते हैं और आप ऊपर से कुछ नहीं डालते। 20 साल बाद वे मोटे तौर पर कितने होंगे? |
| Answer 2a | About ₹3,00,000 | करीब ₹3,00,000 |
| Answer 2b (right) | About ₹6,70,000 | करीब ₹6,70,000 |
| Answer 2c | About ₹20,00,000 | करीब ₹20,00,000 |
| Reason 2 | 10% simple interest would add ₹10,000 a year, ₹3 lakh in all. Compounding gives about ₹6.7 lakh, because each year’s return also earns a return. | 10% का साधारण ब्याज हर साल ₹10,000 जोड़ता, और कुल ₹3 लाख होते। कंपाउंडिंग से करीब ₹6.7 लाख बनते हैं, क्योंकि हर साल की कमाई पर भी आगे कमाई होती है। |
| Question 3 | By the rule of 72, about how long does money take to double at 8% a year? | 72 के नियम से, सालाना 8% की दर पर पैसा करीब कितने समय में दोगुना होता है? |
| Answer 3a | 4 years | 4 साल |
| Answer 3b (right) | 9 years | 9 साल |
| Answer 3c | 18 years | 18 साल |
| Reason 3 | 72 ÷ 8 = 9. It is a rule of thumb, close enough for returns between about 6% and 12%. | 72 ÷ 8 = 9 होता है। यह एक मोटा हिसाब है, पर करीब 6% से 12% तक के रिटर्न के लिए काफ़ी ठीक बैठता है। |

## Lesson 2: Your options: FD, funds, stocks, gold

- [ ] Read and corrected by:

| Part | English | हिन्दी |
|---|---|---|
| Title | Your options: FD, funds, stocks, gold | आपके सामने क्या-क्या रास्ते हैं: FD, फ़ंड, शेयर, सोना |
| In short | Higher possible returns come with bigger possible falls. Match each rupee to when you will need it: steady options for the short term, shares for the long term. | जहाँ ज़्यादा रिटर्न मुमकिन है, वहाँ बड़ी गिरावट भी मुमकिन है। हर रुपया यह देखकर लगाएँ कि उसकी ज़रूरत कब पड़ेगी: कम समय के लिए कम उतार-चढ़ाव वाली जगह, लंबे समय के लिए शेयर। |
| Paragraph 1 | There is no single best investment; each one trades safety against growth. These are the common choices for a beginner in India, from steadiest to bumpiest. | कोई एक निवेश सबसे अच्छा नहीं होता। हर एक में थोड़ी सुरक्षा छोड़कर बढ़त मिलती है, या थोड़ी बढ़त छोड़कर सुरक्षा। भारत में नए निवेशक के सामने आम तौर पर ये रास्ते होते हैं, सबसे कम उतार-चढ़ाव वाले से लेकर सबसे ज़्यादा वाले तक। |
| Paragraph 2 | Fixed deposits (FDs): the bank promises a fixed interest rate for a fixed time. Deposits of up to ₹5 lakh per person per bank are insured by DICGC. The return is predictable but often only a little above inflation, and the interest is taxed at your income-tax slab rate. | Fixed deposit (FD): बैंक तय समय के लिए तय ब्याज देने का वादा करता है। एक बैंक में एक व्यक्ति के ₹5 लाख तक के डिपॉज़िट का बीमा DICGC करता है। कितना मिलेगा, यह पहले से पता होता है, पर वह अक्सर महँगाई से थोड़ा ही ऊपर रहता है, और ब्याज पर आपकी इनकम टैक्स स्लैब की दर से टैक्स लगता है। |
| Paragraph 3 | Mutual funds: many investors pool their money and a professional manager buys a basket of shares, bonds or both. You own units, whose price (the NAV) is published every working day. Debt funds lend money and move gently; equity funds own shares and can rise or fall sharply. You pay a yearly fee, the expense ratio, which is taken out of the fund. | म्यूचुअल फ़ंड (mutual fund): बहुत से लोग अपना पैसा एक जगह मिलाते हैं, और एक पेशेवर मैनेजर उससे कई शेयर, बॉन्ड या दोनों खरीदता है। आपके हिस्से में यूनिट आती हैं, जिनका दाम (NAV) हर कामकाजी दिन बताया जाता है। Debt fund पैसा कर्ज़ पर देते हैं और उनका दाम धीरे-धीरे बदलता है। Equity fund शेयर रखते हैं और तेज़ी से चढ़ या गिर सकते हैं। आप एक सालाना फ़ीस देते हैं, जिसे expense ratio कहते हैं। वह फ़ंड में से ही काट ली जाती है। |
| Paragraph 4 | Index funds and ETFs: funds that copy an index such as the NIFTY 50, holding the same companies in the same proportions. No one is picking stocks, so the fees are usually low. An index fund is bought from the fund house like any mutual fund; an ETF trades on the exchange like a share and needs a demat account. | Index fund और ETF: ये NIFTY 50 जैसे किसी index (सूचकांक, यानी चुनी हुई कंपनियों की सूची) की नकल करते हैं और वही कंपनियाँ उसी अनुपात में रखते हैं। शेयर कोई चुन नहीं रहा होता, इसलिए फ़ीस आम तौर पर कम होती है। Index fund किसी भी म्यूचुअल फ़ंड की तरह फ़ंड कंपनी से खरीदा जाता है। ETF शेयर की तरह एक्सचेंज (शेयर बाज़ार) पर खरीदा-बेचा जाता है, और उसके लिए demat account, यानी शेयर रखने का खाता, चाहिए। |
| Paragraph 5 | Direct stocks: you buy shares of individual companies yourself. The possible reward is the highest, and so is the risk: one company can fall 50% or more, or fail. It needs research and discipline, which is what the rest of this course is about. Gold: an old store of value that often holds up when shares fall, but it pays no income; gold ETFs and gold funds avoid the making charges and storage worries of jewellery. | सीधे शेयर: आप खुद अलग-अलग कंपनियों के शेयर खरीदते हैं। इसमें कमाई की गुंजाइश सबसे ज़्यादा है, और जोखिम भी: कोई एक कंपनी 50% या उससे ज़्यादा गिर सकती है, या डूब भी सकती है। इसके लिए जाँच-पड़ताल और अनुशासन चाहिए, और आगे का कोर्स इसी बारे में है। सोना: दौलत बचाकर रखने का पुराना तरीका, जो शेयर गिरने पर अक्सर टिका रहता है, पर बीच में कोई आमदनी नहीं देता। गहनों में बनवाई (making charges) देनी पड़ती है और रखने की चिंता रहती है; gold ETF और gold fund इन दोनों से बचाते हैं। |
| Paragraph 6 | Over long periods Indian shares have done better than FDs and gold, but not smoothly: the NIFTY 50 fell more than 50% in 2008 and took years to recover. Money you need within about three years belongs somewhere steady; money you will not touch for ten years or more can ride out the swings of shares. | लंबे समय में भारत के शेयरों ने FD और सोने से ज़्यादा दिया है, पर रास्ता सीधा नहीं था: 2008 में NIFTY 50 में 50% से ज़्यादा की गिरावट आई और उसे सँभलने में कई साल लगे। जिस पैसे की ज़रूरत करीब तीन साल के अंदर पड़ेगी, उसे कम उतार-चढ़ाव वाली जगह रखें। जिस पैसे को आप दस साल या उससे ज़्यादा नहीं छुएँगे, वह शेयरों के उतार-चढ़ाव झेल सकता है। |
| Try it | Look up a company you already know | कोई ऐसी कंपनी खोलकर देखें जिसे आप पहले से जानते हैं |
| Question 1 | Which of these copies an index like the NIFTY 50 instead of picking stocks? | इनमें से कौन शेयर चुनने के बजाय NIFTY 50 जैसे किसी index की नकल करता है? |
| Answer 1a | A fixed deposit | Fixed deposit |
| Answer 1b (right) | An index fund | Index fund |
| Answer 1c | A gold ETF | Gold ETF |
| Reason 1 | An index fund holds the same companies as the index, in the same proportions, so there is no stock picking and fees are low. | Index fund वही कंपनियाँ उसी अनुपात में रखता है जो index में हैं। इसलिए शेयर चुनने का काम नहीं होता और फ़ीस कम रहती है। |
| Question 2 | You need ₹2 lakh for a college fee in 18 months. Which fits best? | आपको 18 महीने बाद कॉलेज की फ़ीस के लिए ₹2 लाख चाहिए। इनमें से क्या सबसे ठीक बैठता है? |
| Answer 2a | Shares of small companies | छोटी कंपनियों के शेयर |
| Answer 2b (right) | A fixed deposit or another steady option | Fixed deposit या कोई और कम उतार-चढ़ाव वाली जगह |
| Answer 2c | One stock you like | अपनी पसंद का कोई एक शेयर |
| Reason 2 | Shares can fall 30% or more in a year and take years to recover. Money needed soon should be somewhere steady. | शेयर एक साल में 30% या उससे ज़्यादा गिर सकते हैं और सँभलने में कई साल ले सकते हैं। जो पैसा जल्दी चाहिए, उसे कम उतार-चढ़ाव वाली जगह रखना चाहिए। |
| Question 3 | What is a mutual fund’s expense ratio? | म्यूचुअल फ़ंड का expense ratio क्या होता है? |
| Answer 3a (right) | The yearly fee taken out of the fund | फ़ंड में से कटने वाली सालाना फ़ीस |
| Answer 3b | The return the fund promises | वह रिटर्न जिसका फ़ंड वादा करता है |
| Answer 3c | The tax you pay when you sell | बेचते समय लगने वाला टैक्स |
| Reason 3 | The expense ratio is the fund’s yearly cost, a percentage of your money. No mutual fund may promise you a return. | Expense ratio फ़ंड का सालाना खर्च है, जो आपके पैसे के प्रतिशत में बताया जाता है। किसी भी म्यूचुअल फ़ंड को रिटर्न का वादा करने की इजाज़त नहीं है। |

## Lesson 3: Opening a demat and trading account

- [ ] Read and corrected by:

| Part | English | हिन्दी |
|---|---|---|
| Title | Opening a demat and trading account | Demat और trading account खोलना |
| In short | A trading account places orders; a demat account holds your shares at NSDL or CDSL, in your name. KYC needs your PAN, Aadhaar and a bank account. | Trading account से order दिए जाते हैं। Demat account में आपके शेयर आपके ही नाम से NSDL या CDSL में रहते हैं। KYC के लिए PAN, Aadhaar और बैंक खाता चाहिए। |
| Paragraph 1 | To buy shares on NSE or BSE you need two accounts, usually opened together with one firm: a trading account, through which you place buy and sell orders, and a demat account, which holds the shares you own in electronic form. Mutual funds need neither: you can buy them straight from the fund house, which keeps a record of your units. Only ETFs, which trade like shares, need these accounts. | शेयर बाज़ार, यानी NSE या BSE, पर शेयर खरीदने के लिए दो खाते चाहिए, जो आम तौर पर एक ही फ़र्म में साथ खुल जाते हैं। एक है trading account, जिससे आप खरीदने और बेचने के order (निर्देश) देते हैं। दूसरा है demat account, जिसमें आपके शेयर इलेक्ट्रॉनिक रूप में रहते हैं। म्यूचुअल फ़ंड के लिए इन दोनों की ज़रूरत नहीं: उन्हें आप सीधे फ़ंड कंपनी से खरीद सकते हैं, और वही आपकी यूनिट का रिकॉर्ड रखती है। ये खाते सिर्फ़ ETF के लिए चाहिए, जो शेयर की तरह खरीदे-बेचे जाते हैं। |
| Paragraph 2 | The broker is a SEBI-registered firm that sends your orders to the exchange. Your shares are not kept in the broker’s name: they are recorded in your own demat account at one of India’s two depositories, NSDL or CDSL. The firm that opens the demat account for you is called a depository participant (DP), and it is often the same company as your broker. | ब्रोकर वह फ़र्म है जो आपके order एक्सचेंज तक पहुँचाती है। वह SEBI (शेयर बाज़ार पर नज़र रखने वाली संस्था) में रजिस्टर्ड होती है। आपके शेयर ब्रोकर के नाम पर नहीं रखे जाते। वे आपके अपने demat account में दर्ज होते हैं, जो NSDL या CDSL में होता है। ये भारत की दो depository हैं, यानी शेयरों का रिकॉर्ड रखने वाली संस्थाएँ। जो फ़र्म आपका demat account खोलती है, उसे depository participant (DP) कहते हैं, और अक्सर वह आपका ब्रोकर ही होता है। |
| Paragraph 3 | Opening the accounts means completing KYC (know your customer). You will need your PAN, which is compulsory; Aadhaar, for your address and to sign online; a bank account in your own name; a photo and signature; and a short in-person or video check. Most of it can be done online in a day or two. You will also be asked to add a nominee or opt out: add one. | खाता खोलने के लिए KYC (know your customer, यानी आपकी पहचान की जाँच) पूरी करनी होती है। इसके लिए चाहिए: PAN, जिसके बिना खाता नहीं खुलेगा; Aadhaar, पते के लिए और ऑनलाइन साइन करने के लिए; आपके अपने नाम का बैंक खाता; फ़ोटो और दस्तखत; और आमने-सामने या वीडियो पर एक छोटी सी जाँच। ज़्यादातर काम ऑनलाइन एक-दो दिन में हो जाता है। आपसे यह भी पूछा जाएगा कि nominee (वह व्यक्ति जिसे आपके बाद खाता सौंपा जाए) जोड़ना है या नहीं: जोड़ लें। |
| Paragraph 4 | Choose a broker on things you can check rather than adverts: that it is registered with SEBI (the SEBI website lists registered brokers), what it charges for delivery trades, the yearly demat maintenance charge, how clear its app is, and how it handles complaints. StockSense does not recommend any broker. | ब्रोकर को विज्ञापन देखकर नहीं, उन बातों से चुनें जिन्हें आप जाँच सकते हैं: वह SEBI में रजिस्टर्ड है या नहीं (रजिस्टर्ड ब्रोकरों की सूची SEBI की वेबसाइट पर है), delivery trade (शेयर लेकर अपने पास रखना) पर वह कितना लेता है, demat account की सालाना maintenance फ़ीस कितनी है, उसका ऐप कितना साफ़ समझ आता है, और वह शिकायतें कैसे सुलझाता है। StockSense किसी ब्रोकर की सिफ़ारिश नहीं करता। |
| Paragraph 5 | Never share your password or OTPs with anyone, including callers who say they are from your broker. Registered firms will not ask you to pay into a personal bank account or promise fixed returns. Read the statements your broker and depository send you, and question anything you do not recognise. | अपना पासवर्ड या OTP किसी को न बताएँ, उन्हें भी नहीं जो फ़ोन पर कहें कि वे आपके ब्रोकर की तरफ़ से बोल रहे हैं। रजिस्टर्ड फ़र्म न तो किसी के निजी बैंक खाते में पैसे डालने को कहेगी, न तय रिटर्न का वादा करेगी। ब्रोकर और depository जो स्टेटमेंट भेजते हैं, उन्हें पढ़ें, और उनमें कुछ भी अनजाना दिखे तो पूछें। |
| Try it | Practise with virtual money while your account opens | जब तक खाता खुल रहा है, वर्चुअल पैसों से अभ्यास करें |
| Question 1 | Where are the shares you buy actually held? | आपके खरीदे हुए शेयर असल में कहाँ रहते हैं? |
| Answer 1a (right) | In your demat account at a depository (NSDL or CDSL) | किसी depository (NSDL या CDSL) में, आपके demat account में |
| Answer 1b | In the broker’s own bank account | ब्रोकर के अपने बैंक खाते में |
| Answer 1c | As paper certificates sent to you by post | कागज़ के सर्टिफ़िकेट के रूप में, जो डाक से आपके पास आते हैं |
| Reason 1 | Shares are held electronically in your demat account at a depository, recorded in your name rather than the broker’s. | शेयर किसी depository में, आपके demat account में इलेक्ट्रॉनिक रूप में रहते हैं। वे ब्रोकर के नहीं, आपके नाम पर दर्ज होते हैं। |
| Question 2 | Which document is compulsory to invest in Indian shares? | भारत के शेयरों में निवेश के लिए कौन सा दस्तावेज़ हर हाल में चाहिए? |
| Answer 2a (right) | PAN | PAN |
| Answer 2b | Passport | पासपोर्ट |
| Answer 2c | Voter ID | वोटर ID |
| Reason 2 | A PAN is required for every securities account. Other documents can prove your address, but none replaces the PAN. | शेयर बाज़ार के हर खाते के लिए PAN ज़रूरी है। पता दिखाने के लिए दूसरे कागज़ चल सकते हैं, पर उनमें से कोई PAN की जगह नहीं ले सकता। |
| Question 3 | A caller “from your broker” asks for the OTP you just received. What do you do? | कोई फ़ोन पर कहता है कि वह “आपके ब्रोकर से” बोल रहा है, और अभी-अभी आया OTP माँगता है। आप क्या करेंगे? |
| Answer 3a | Read it out; they are from the broker | बता देंगे, क्योंकि वह ब्रोकर का ही आदमी है |
| Answer 3b (right) | Refuse and hang up; never share an OTP | मना करके फ़ोन काट देंगे, क्योंकि OTP कभी किसी को नहीं बताते |
| Answer 3c | Share only the first half | सिर्फ़ पहला आधा हिस्सा बताएँगे |
| Reason 3 | No genuine broker, bank or depository asks for your OTP. Anyone who does is trying to get into your account. | कोई असली ब्रोकर, बैंक या depository आपसे OTP नहीं माँगता। जो माँगे, वह आपके खाते में घुसने की कोशिश कर रहा है। |

## Lesson 4: How buying a share works

- [ ] Read and corrected by:

| Part | English | हिन्दी |
|---|---|---|
| Title | How buying a share works | शेयर खरीदा कैसे जाता है |
| In short | Use limit orders, expect your shares the next working day, and remember a trade has to beat the charges on both the buy and the sell before it makes money. | Limit order का इस्तेमाल करें, शेयर अगले कामकाजी दिन मिलेंगे, और याद रखें: सौदे में कमाई तभी शुरू होती है जब वह खरीदने और बेचने, दोनों के खर्च से आगे निकल जाए। |
| Paragraph 1 | When you buy, you choose an order type. A market order buys straight away at the best price sellers are asking now: it is sure to fill, but you do not know the exact price in advance. A limit order names the most you will pay, say ₹500, and fills only at that price or lower; it may not fill at all. Limit orders stop a sudden jump in price from catching you out. | खरीदते समय आपको order का प्रकार चुनना होता है। Market order उसी समय खरीद लेता है, उस सबसे अच्छे दाम पर जो बेचने वाले अभी माँग रहे हैं। सौदा होना पक्का है, पर ठीक किस दाम पर होगा, यह पहले से पता नहीं होता। Limit order में आप बताते हैं कि ज़्यादा से ज़्यादा कितना देंगे, मान लीजिए ₹500, और सौदा उसी दाम पर या उससे कम पर होता है। हो सकता है कि सौदा हो ही नहीं। दाम अचानक उछले, तो limit order आपको महँगे में खरीदने से बचाता है। |
| Paragraph 2 | Indian shares settle on T+1: you trade on day T and the shares arrive in your demat account on the next working day. Delivery means you take the shares and can keep them as long as you like. Intraday means buying and selling on the same day without taking delivery; it is a bet on short price moves, and a SEBI study found that about 7 in 10 individual intraday traders lost money in 2022–23. | भारत में शेयरों का सौदा T+1 पर पूरा होता है: आप T वाले दिन सौदा करते हैं और शेयर अगले कामकाजी दिन आपके demat account में आ जाते हैं। Delivery का मतलब है कि आप शेयर अपने पास लेते हैं और जब तक चाहें रख सकते हैं। Intraday का मतलब है उसी दिन खरीदना और बेचना, delivery लिए बिना। यह दाम की थोड़ी देर की चाल पर लगाया गया दाँव है, और SEBI की एक स्टडी में पाया गया कि 2022–23 में intraday करने वाले हर 10 आम लोगों में से करीब 7 को नुकसान हुआ। |
| Paragraph 3 | Every trade also costs something beyond the price of the shares. Even with a zero-brokerage broker, taxes and market fees apply. For shares you buy to keep (a delivery trade) on NSE, they are: | हर सौदे में शेयरों के दाम के अलावा भी कुछ खर्च होता है। ब्रोकर अपनी फ़ीस (brokerage) न ले, तब भी टैक्स और बाज़ार की फ़ीस लगती है। NSE पर जो शेयर आप रखने के लिए खरीदते हैं (delivery trade), उन पर ये खर्च लगते हैं: |
| Charge 1 | Securities transaction tax (STT): 0.1% of the trade value, on both the buy and the sell. | Securities transaction tax (STT): सौदे की रकम का 0.1%, खरीदने और बेचने, दोनों पर। |
| Charge 2 | Stamp duty: 0.015% of the value, on the buy only. | Stamp duty: रकम का 0.015%, सिर्फ़ खरीदने पर। |
| Charge 3 | Exchange transaction charge: 0.00297% of the value, both ways. | Exchange transaction charge: रकम का 0.00297%, दोनों तरफ़। |
| Charge 4 | SEBI turnover fee: 0.0001% of the value, both ways. | SEBI turnover fee: रकम का 0.0001%, दोनों तरफ़। |
| Charge 5 | GST: 18% on the exchange charge and SEBI fee (and on brokerage, if your broker charges any). | GST: exchange charge और SEBI fee का 18% (और आपका ब्रोकर brokerage लेता हो, तो उस पर भी)। |
| Charge 6 | Depository (DP) charge: ₹15.93 for each stock you sell on a day, whatever the amount, so it weighs most on small sales: about 0.8% of a ₹2,000 sale. | Depository (DP) charge: एक दिन में आप जिस-जिस कंपनी के शेयर बेचें, हर एक के लिए ₹15.93, रकम चाहे जितनी हो। इसलिए यह छोटी बिक्री पर सबसे भारी पड़ता है: ₹2,000 की बिक्री पर करीब 0.8%। |
| Try it | Fill in a practice order and read its charges. Place it only if you want to | अभ्यास का एक order भरें और उसके खर्च पढ़ें। Order तभी लगाएँ जब आपका मन हो |
| Question 1 | You place a limit order to buy at ₹500 and the price stays at ₹510. What happens? | आप ₹500 पर खरीदने का limit order देते हैं और दाम ₹510 पर ही टिका रहता है। क्या होगा? |
| Answer 1a | It buys at ₹510 | वह ₹510 पर खरीद लेगा |
| Answer 1b (right) | It waits, and buys only at ₹500 or lower | वह रुका रहेगा, और ₹500 या उससे कम पर ही खरीदेगा |
| Answer 1c | It buys at ₹505 | वह ₹505 पर खरीद लेगा |
| Reason 1 | A limit order never pays more than your limit. If the price does not come down to it, the order does not fill. | Limit order में आपकी तय हद से ज़्यादा कभी नहीं दिया जाता। दाम वहाँ तक न उतरे, तो सौदा नहीं होता। |
| Question 2 | You buy shares on a working day. When do they reach your demat account? | आप किसी कामकाजी दिन शेयर खरीदते हैं। वे आपके demat account में कब पहुँचेंगे? |
| Answer 2a | Within the hour | एक घंटे के अंदर |
| Answer 2b (right) | On the next working day (T+1) | अगले कामकाजी दिन (T+1) |
| Answer 2c | A week later | एक हफ़्ते बाद |
| Reason 2 | Indian shares settle on T+1: the trade day plus one working day. | भारत में शेयरों का सौदा T+1 पर पूरा होता है: सौदे का दिन, और उसके बाद एक कामकाजी दिन। |
| Question 3 | Which charge is paid on both the buy and the sell of a delivery trade? | Delivery trade में कौन सा खर्च खरीदने और बेचने, दोनों पर लगता है? |
| Answer 3a | Stamp duty | Stamp duty |
| Answer 3b (right) | Securities transaction tax (STT) | Securities transaction tax (STT) |
| Answer 3c | The depository (DP) charge | Depository (DP) charge |
| Reason 3 | STT is charged on both sides of a delivery trade. Stamp duty is paid only when you buy, and the DP charge only when you sell. | Delivery trade में STT दोनों तरफ़ लगता है। Stamp duty सिर्फ़ खरीदने पर लगती है, और DP charge सिर्फ़ बेचने पर। |

## Lesson 5: Reading a company before you buy

- [ ] Read and corrected by:

| Part | English | हिन्दी |
|---|---|---|
| Title | Reading a company before you buy | खरीदने से पहले कंपनी को परखना |
| In short | Judge the business before the share price: profit, debt, growth and who owns it, always compared with companies in the same sector. | शेयर के दाम से पहले कारोबार को परखें: मुनाफ़ा, कर्ज़, बढ़त और मालिक कौन है। तुलना हमेशा उसी सेक्टर की कंपनियों से करें। |
| Paragraph 1 | A share is a small piece of a real business. Before buying, ask three things: is it a good business, is it financially safe, and is the price sensible? StockSense answers with six numbers. | शेयर एक असली कारोबार का छोटा सा हिस्सा है। खरीदने से पहले तीन बातें पूछें: क्या कारोबार अच्छा है, क्या कंपनी पैसों के मामले में सुरक्षित है, और क्या दाम ठीक है? StockSense इनका जवाब छह आँकड़ों से देता है। |
| Paragraph 2 | P/E (price to earnings): how many rupees you pay for each rupee of yearly profit. Lower can mean cheaper, but fast-growing companies usually have a higher P/E. ROE (return on equity): yearly profit as a percentage of the shareholders’ money, which shows how well the business uses what it has. Debt to equity: how much the company has borrowed compared with its own money; heavy debt makes bad years worse. | P/E (price to earnings): कंपनी के हर एक रुपये के सालाना मुनाफ़े के लिए आप कितने रुपये दे रहे हैं। कम P/E का मतलब सस्ता शेयर हो सकता है, पर तेज़ी से बढ़ने वाली कंपनियों का P/E आम तौर पर ज़्यादा होता है। ROE (return on equity): शेयरधारकों के पैसे पर कंपनी ने साल में कितने प्रतिशत मुनाफ़ा कमाया। इससे दिखता है कि उसके पास जो है, उसका वह कितना अच्छा इस्तेमाल करती है। Debt to equity: कंपनी ने अपने पैसे के मुकाबले कितना कर्ज़ लिया है। भारी कर्ज़ बुरे सालों को और बुरा बना देता है। |
| Paragraph 3 | Net margin: how much of each ₹100 of sales is left as profit. Promoter holding: how much of the company its founders own; a high, steady holding means their money rides with yours, while promoters selling or pledging shares is a warning sign. Revenue growth: how fast sales have grown over the last few years. | Net margin: हर ₹100 की बिक्री में से कितना मुनाफ़ा बचता है। Promoter holding: कंपनी का कितना हिस्सा उसके promoter, यानी उसे शुरू करने वालों, के पास है। हिस्सा बड़ा हो और टिका रहे, तो मतलब उनका पैसा भी आपके साथ लगा है। Promoter शेयर बेचें या गिरवी रखें, तो यह ख़तरे का इशारा है। Revenue growth: पिछले कुछ सालों में बिक्री कितनी तेज़ी से बढ़ी है। |
| Paragraph 4 | No single number decides, and what is healthy depends on the sector. A bank normally borrows many times its equity; the same debt would be alarming in a software company. That is why StockSense compares each company with others in its sector. | कोई एक आँकड़ा फ़ैसला नहीं करता, और कितना होना ठीक है, यह सेक्टर (कारोबार की किस्म) पर निर्भर करता है। बैंक आम तौर पर अपने पैसे का कई गुना कर्ज़ लेता है। उतना ही कर्ज़ किसी सॉफ़्टवेयर कंपनी पर हो, तो घबराने वाली बात है। इसीलिए StockSense हर कंपनी को उसी के सेक्टर की दूसरी कंपनियों के साथ रखकर देखता है। |
| Paragraph 5 | The StockSense score combines the six metrics into one number out of 100: 70% from how the company ranks among its sector peers and 30% from fixed lines that don’t move when other companies do, such as what a bank deposit pays. It describes the business; it is not a signal to buy or sell. A good company bought at too high a price can still be a poor investment, and the score says nothing about where the price goes next. | StockSense स्कोर इन छह आँकड़ों को मिलाकर 100 में से एक नंबर देता है: 70% इससे कि कंपनी अपने सेक्टर की कंपनियों के बीच कहाँ खड़ी है, और 30% कुछ तय सीमाओं से, जो दूसरी कंपनियों के बदलने से नहीं बदलतीं, जैसे बैंक FD का ब्याज। स्कोर कारोबार का हाल बताता है, खरीदने या बेचने का इशारा नहीं देता। अच्छी कंपनी भी बहुत ऊँचे दाम पर खरीदी जाए, तो कमज़ोर निवेश साबित हो सकती है। और दाम आगे किधर जाएगा, इस बारे में स्कोर कुछ नहीं कहता। |
| Paragraph 6 | Before you buy, finish two sentences in writing: “I’m buying this because…” and “I’d change my mind if…”. The first should be about the company and something you can check, such as low debt or growing sales. It takes a minute, and it is the only way to know later whether you chose well or were just lucky. | किसी कंपनी का शेयर खरीदने से पहले दो वाक्य लिखकर पूरे करें: “मेरे इसे खरीदने की वजह है…” और “मेरा मन तब बदलेगा जब…”। पहला वाक्य कंपनी के बारे में हो और उसमें ऐसी बात हो जिसे आप जाँच सकें, जैसे कम कर्ज़ या बढ़ती बिक्री। इसमें एक मिनट लगता है, और बाद में यह जानने का यही एक तरीका है कि आपने सोचकर सही चुना था या बस किस्मत अच्छी थी। |
| Try it | Open a company, find these six numbers, and finish the two sentences about it | कोई कंपनी खोलें, ये छह आँकड़े ढूँढें, और उसके बारे में वे दो वाक्य पूरे करें |
| Link 1 | Learn the six metrics | छह आँकड़े समझें |
| Link 2 | Open a company’s report card | किसी कंपनी का रिपोर्ट कार्ड खोलें |
| Question 1 | A company’s P/E is 20. What does that mean? | किसी कंपनी का P/E 20 है। इसका क्या मतलब है? |
| Answer 1a (right) | You pay ₹20 for every ₹1 of its yearly profit | उसके हर ₹1 के सालाना मुनाफ़े के लिए आप ₹20 देते हैं |
| Answer 1b | Its profit grew 20% last year | पिछले साल उसका मुनाफ़ा 20% बढ़ा |
| Answer 1c | It has ₹20 of debt for every share | हर शेयर पर उसका ₹20 का कर्ज़ है |
| Reason 1 | P/E is the share price divided by the profit per share: the price of ₹1 of yearly earnings. | शेयर के दाम को हर शेयर के मुनाफ़े से भाग दें, तो P/E मिलता है: यानी ₹1 की सालाना कमाई का दाम। |
| Question 2 | A bank and an IT company both have a debt to equity of 8. Which is more worrying? | एक बैंक और एक IT कंपनी, दोनों का debt to equity 8 है। ज़्यादा चिंता किसकी होनी चाहिए? |
| Answer 2a | The bank | बैंक की |
| Answer 2b (right) | The IT company | IT कंपनी की |
| Answer 2c | Both equally | दोनों की बराबर |
| Reason 2 | Banks borrow (take deposits) to lend, so high debt to equity is normal for them. An IT company rarely needs to borrow much, so 8 would be a red flag. | बैंक आगे कर्ज़ देने के लिए ही उधार लेते हैं (लोगों के डिपॉज़िट), इसलिए उनका debt to equity ज़्यादा होना आम बात है। IT कंपनी को ज़्यादा उधार की ज़रूरत कम ही पड़ती है, इसलिए वहाँ 8 ख़तरे की घंटी होगी। |
| Question 3 | A company scores 85 out of 100. What does that tell you? | किसी कंपनी को 100 में से 85 मिले हैं। इससे आपको क्या पता चलता है? |
| Answer 3a (right) | Its fundamentals are strong next to its sector, not that the price will rise | अपने सेक्टर के मुकाबले उसका कारोबार मज़बूत है, यह नहीं कि दाम बढ़ेगा |
| Answer 3b | The share price will go up | शेयर का दाम बढ़ेगा |
| Answer 3c | You should buy it today | आपको इसे आज ही खरीद लेना चाहिए |
| Reason 3 | The score describes the business as it is. Prices depend on much more, including what other buyers already expect. | स्कोर बताता है कि कारोबार अभी कैसा है। दाम और भी बहुत सी बातों पर चलता है, जैसे यह कि दूसरे खरीदार पहले से क्या उम्मीद लगाए बैठे हैं। |

## Lesson 6: How much to put in one stock

- [ ] Read and corrected by:

| Part | English | हिन्दी |
|---|---|---|
| Title | How much to put in one stock | एक शेयर में कितना पैसा लगाएँ |
| In short | Decide how much before you buy, so that being wrong costs little: a modest share per stock, several sectors, and a stop loss set before you buy. | कितना लगाना है, यह खरीदने से पहले तय करें, ताकि गलत निकलने पर नुकसान कम हो: हर शेयर में छोटा हिस्सा, कई सेक्टर, और खरीदने से पहले तय किया हुआ stop loss। |
| Paragraph 1 | Even careful research is sometimes wrong. A company can disappoint, a sector can fall out of favour, or bad news can arrive overnight. Position sizing, deciding how much goes into each stock, makes sure one mistake cannot sink you. | ध्यान से की गई जाँच भी कभी-कभी गलत निकलती है। कंपनी उम्मीद से कमज़ोर रह सकती है, किसी सेक्टर से लोगों का मन हट सकता है, या रातों-रात कोई बुरी ख़बर आ सकती है। हर शेयर में कितना लगाना है, यह तय करने को position sizing कहते हैं। इससे पक्का होता है कि एक गलती आपको डुबो न दे। |
| Paragraph 2 | Keep any one stock to a modest share of your portfolio. Many investors keep it to about 10%, and a quarter is a sensible upper limit for a beginner. With ₹1,00,000, a 10% limit means no more than ₹10,000 in any one company. | किसी भी एक शेयर को अपने पोर्टफ़ोलियो (आपके सारे निवेश) का छोटा हिस्सा ही रखें। कई निवेशक इसे करीब 10% तक रखते हैं, और नए निवेशक के लिए एक चौथाई को आख़िरी हद मानना समझदारी है। आपके पास ₹1,00,000 हों, तो 10% की हद का मतलब है: किसी एक कंपनी में ₹10,000 से ज़्यादा नहीं। |
| Paragraph 3 | Diversification means owning things that do not all fall together. Five bank stocks are really one bet on banks. Spread your money across at least three or four sectors, and remember that a single index fund already holds dozens of companies. | Diversification का मतलब है ऐसी चीज़ें रखना जो सब एक साथ न गिरें। पाँच बैंकों के शेयर असल में बैंकों पर लगाया गया एक ही दाँव हैं। अपना पैसा कम से कम तीन या चार सेक्टरों में बाँटें, और याद रखें कि एक ही index fund में दर्जनों कंपनियाँ पहले से होती हैं। |
| Paragraph 4 | A stop loss is a price, decided in advance, at which you will sell: for example 10% below what you paid. It turns a vague hope into a rule and limits the loss on one idea. Set it when you buy, not after the price has already fallen. It is not perfect: if a stock opens far below your stop after bad news, it sells at that lower price. | Stop loss वह दाम है जिस पर आप बेच देंगे, और यह पहले से तय किया जाता है: जैसे, जिस दाम पर खरीदा उससे 10% नीचे। इससे एक धुंधली उम्मीद की जगह पक्का नियम आ जाता है, और एक शेयर पर होने वाले नुकसान की हद बँध जाती है। इसे खरीदते समय लगाएँ, दाम गिर जाने के बाद नहीं। यह हर बार पूरा नहीं बचाता: बुरी ख़बर के बाद शेयर आपके stop loss से बहुत नीचे खुले, तो वह उसी कम दाम पर बिकता है। |
| Paragraph 5 | Sizing and stops work together. Decide how much of your whole portfolio you are willing to lose on one idea, say 1%, which is ₹1,000 out of ₹1,00,000. If your stop is 10% below your buying price, the most you can put in is ₹10,000, because 10% of ₹10,000 is ₹1,000. | Position sizing और stop loss साथ मिलकर काम करते हैं। पहले तय करें कि किसी एक शेयर पर आप अपने पूरे पोर्टफ़ोलियो का कितना हिस्सा गँवाने को तैयार हैं, मान लीजिए 1%, यानी ₹1,00,000 में से ₹1,000 तक। अगर आपका stop loss खरीद के दाम से 10% नीचे है, तो आप ज़्यादा से ज़्यादा ₹10,000 लगा सकते हैं, क्योंकि ₹10,000 का 10% ₹1,000 होता है। |
| Try it | Start a practice order, change the number of shares, and watch how much of your money it would be. You don’t have to place it | अभ्यास का एक order शुरू करें, शेयरों की गिनती बदलें, और देखें कि वह आपके पैसे का कितना हिस्सा बनता है। Order लगाना ज़रूरी नहीं है |
| Question 1 | You have ₹1,00,000, will risk at most 1% on one idea, and set your stop 5% below your buying price. What is the most you can put in? | आपके पास ₹1,00,000 हैं, एक शेयर पर आप ज़्यादा से ज़्यादा 1% का जोखिम लेंगे, और stop loss खरीद के दाम से 5% नीचे रखेंगे। आप ज़्यादा से ज़्यादा कितना लगा सकते हैं? |
| Answer 1a | ₹5,000 | ₹5,000 |
| Answer 1b (right) | ₹20,000 | ₹20,000 |
| Answer 1c | ₹50,000 | ₹50,000 |
| Reason 1 | 1% of ₹1,00,000 is ₹1,000. A 5% fall on ₹20,000 loses ₹1,000 (₹1,000 ÷ 0.05). | ₹1,00,000 का 1% ₹1,000 है। ₹20,000 में 5% की गिरावट से ₹1,000 का नुकसान होता है (₹1,000 ÷ 0.05)। |
| Question 2 | Which portfolio is best diversified? | किस पोर्टफ़ोलियो में पैसा सबसे अच्छी तरह बँटा हुआ है? |
| Answer 2a | Five private banks | पाँच प्राइवेट बैंक |
| Answer 2b (right) | Stocks from banking, IT, consumer goods and pharma | बैंकिंग, IT, रोज़मर्रा के सामान और दवा कंपनियों के शेयर |
| Answer 2c | One stock you are very sure about | एक शेयर, जिस पर आपको बहुत भरोसा है |
| Reason 2 | Companies in different sectors are hit by different things, so they are less likely to fall together. | अलग-अलग सेक्टर की कंपनियों पर अलग-अलग बातों की मार पड़ती है, इसलिए उनके एक साथ गिरने का डर कम होता है। |
| Question 3 | When should you set a stop loss? | Stop loss कब लगाना चाहिए? |
| Answer 3a (right) | When you buy, before the price moves | खरीदते समय, दाम के हिलने से पहले |
| Answer 3b | After the stock has already fallen 20% | जब शेयर 20% गिर चुका हो |
| Answer 3c | Never: prices always come back | कभी नहीं: दाम हमेशा लौट आते हैं |
| Reason 3 | Deciding in advance, while you are calm, is the point. Some stocks never come back. | असली बात यही है कि फ़ैसला पहले से, ठंडे दिमाग से लिया जाए। कुछ शेयर कभी वापस ऊपर नहीं आते। |

## Lesson 7: SIPs and mutual funds for your goals

- [ ] Read and corrected by:

| Part | English | हिन्दी |
|---|---|---|
| Title | SIPs and mutual funds for your goals | अपने लक्ष्यों के लिए SIP और म्यूचुअल फ़ंड |
| In short | Write goals with amounts and dates, keep an emergency fund, then run SIPs into low-cost funds matched to how far away each goal is. | लक्ष्यों को रकम और तारीख के साथ लिखें, इमरजेंसी फ़ंड रखें, फिर कम फ़ीस वाले फ़ंड में SIP चलाएँ। फ़ंड यह देखकर चुनें कि लक्ष्य कितना दूर है। |
| Paragraph 1 | You do not have to pick stocks to invest well. A systematic investment plan (SIP) puts a fixed amount into a mutual fund every month, automatically. You buy more units when prices are low and fewer when they are high, and the habit matters far more than timing the market. | अच्छे निवेश के लिए शेयर चुनना ज़रूरी नहीं है। SIP (systematic investment plan) हर महीने एक तय रकम अपने आप म्यूचुअल फ़ंड में डाल देती है। दाम कम हों तो आपको ज़्यादा यूनिट मिलती हैं, और दाम ज़्यादा हों तो कम। नियम से निवेश करने की आदत, सही मौका ढूँढने से कहीं ज़्यादा मायने रखती है। |
| Paragraph 2 | Start from goals, not products. Write each one down with an amount and a date: a bike in two years, a home deposit in eight, retirement in thirty. Before any of them, keep an emergency fund of about six months of expenses somewhere safe and quick to reach, such as a savings account, an FD or a liquid fund. It can take years to fill, so aim for one month of expenses first: that can already cover a late salary or a repair without borrowing on a card. Then keep going to six, because finding a new job can take longer. | शुरुआत लक्ष्य से करें, किसी फ़ंड या स्कीम से नहीं। हर लक्ष्य को रकम और तारीख के साथ लिख लें: दो साल में बाइक, आठ साल में घर की डाउन पेमेंट, तीस साल में रिटायरमेंट। इन सबसे पहले करीब छह महीने के खर्च जितना इमरजेंसी फ़ंड ऐसी सुरक्षित जगह रखें जहाँ से पैसा जल्दी निकल सके, जैसे बचत खाता, FD या liquid fund। इसे भरने में साल लग सकते हैं, इसलिए पहला पड़ाव एक महीने के खर्च का रखें: सैलरी देर से आए या कोई मरम्मत करानी पड़े, तो इतने से भी कार्ड पर उधार लिए बिना काम चल सकता है। फिर छह महीने तक बढ़ते रहें, क्योंकि नई नौकरी मिलने में ज़्यादा समय लग सकता है। |
| Paragraph 3 | Then match the fund to the time left. For goals less than about three years away, stay with steady options such as FDs or debt funds. For five years or more, equity funds can work, and a NIFTY 50 index fund is a simple, low-cost start that gives compounding room to work through the ups and downs. | फिर जितना समय बचा है, उसके हिसाब से फ़ंड चुनें। जो लक्ष्य करीब तीन साल से कम दूर हैं, उनके लिए FD या debt fund जैसी कम उतार-चढ़ाव वाली जगह पर ही रहें। पाँच साल या उससे ज़्यादा के लिए equity fund काम आ सकते हैं। NIFTY 50 का index fund एक आसान और कम फ़ीस वाली शुरुआत है, जो कंपाउंडिंग को उतार-चढ़ाव के बीच काम करने का मौका देती है। |
| Paragraph 4 | Small amounts add up. ₹5,000 a month for 15 years is ₹9,00,000 put in. If the fund grew 12% a year, it would be worth about ₹23,79,657; at 10% a year, about ₹20,08,106. These are assumptions for illustration: equity returns are never guaranteed, and some years will be negative. | छोटी रकम भी जुड़ते-जुड़ते बड़ी हो जाती है। 15 साल तक हर महीने ₹5,000 डालें, तो आपने कुल ₹9,00,000 लगाए। फ़ंड हर साल 12% बढ़े, तो यह करीब ₹23,79,657 होगा, और 10% बढ़े, तो करीब ₹20,08,106 होगा। ये आँकड़े सिर्फ़ समझाने के लिए माने गए हैं: शेयरों के रिटर्न की गारंटी कभी नहीं होती, और कुछ सालों में नुकसान भी होगा। |
| Paragraph 5 | Choose the direct plan of a fund: it pays no distributor commission, so its expense ratio is lower than the regular plan of the same fund. Check for an exit load (a fee for taking money out early) and a lock-in; ELSS tax-saving funds, for example, lock your money in for three years. And keep the SIP going through falls: stopping when markets drop is how many investors miss the recovery. | फ़ंड का direct plan चुनें: इसमें फ़ंड बेचने वाले एजेंट (distributor) को कमीशन नहीं दिया जाता, इसलिए इसका expense ratio उसी फ़ंड के regular plan से कम होता है। Exit load (जल्दी पैसा निकालने की फ़ीस) और lock-in (वह समय जिसमें पैसा नहीं निकल सकता) देख लें। जैसे, टैक्स बचाने वाले ELSS फ़ंड में पैसा तीन साल के लिए बँध जाता है। और गिरावट में भी SIP चलने दें: बाज़ार गिरने पर SIP रोक देने से ही बहुत से निवेशक उसके बाद की बढ़त का फ़ायदा नहीं उठा पाते। |
| Try it | Plan a goal with mutual funds | म्यूचुअल फ़ंड के साथ किसी एक लक्ष्य की योजना बनाएँ |
| Question 1 | What does a SIP do? | SIP क्या करती है? |
| Answer 1a (right) | Invests a fixed amount in a fund at regular intervals | तय समय पर एक तय रकम फ़ंड में डालती है |
| Answer 1b | Guarantees a 12% yearly return | साल के 12% रिटर्न की गारंटी देती है |
| Answer 1c | Buys one new stock every month | हर महीने एक नया शेयर खरीदती है |
| Reason 1 | A SIP is just a standing instruction to invest a fixed sum regularly. It does not guarantee any return. | SIP बस एक निर्देश है कि तय रकम नियम से निवेश होती रहे। वह किसी रिटर्न की गारंटी नहीं देती। |
| Question 2 | You need money for a goal in 18 months. Where does it belong? | आपको 18 महीने बाद किसी लक्ष्य के लिए पैसा चाहिए। उसे कहाँ रखना चाहिए? |
| Answer 2a | A small-company equity fund | छोटी कंपनियों वाले equity fund में |
| Answer 2b (right) | A steady option such as an FD or a debt fund | FD या debt fund जैसी कम उतार-चढ़ाव वाली जगह |
| Answer 2c | An ELSS tax-saving fund | टैक्स बचाने वाले ELSS फ़ंड में |
| Reason 2 | Equity funds can be down 20–30% at the moment you need the money, and ELSS locks money in for three years. | जिस समय पैसा चाहिए, ठीक उसी समय equity fund 20–30% नीचे हो सकता है, और ELSS में पैसा तीन साल के लिए बँध जाता है। |
| Question 3 | The same fund has a direct plan and a regular plan. Why is the direct plan usually cheaper? | एक ही फ़ंड का direct plan भी है और regular plan भी। Direct plan आम तौर पर सस्ता क्यों होता है? |
| Answer 3a (right) | It pays no distributor commission, so its expense ratio is lower | उसमें distributor को कमीशन नहीं दिया जाता, इसलिए expense ratio कम होता है |
| Answer 3b | It holds different stocks | उसमें अलग शेयर होते हैं |
| Answer 3c | It is only for experts | वह सिर्फ़ जानकारों के लिए है |
| Reason 3 | Both plans hold the same investments. The regular plan’s higher fee pays a distributor, and that difference compounds against you every year. | दोनों plan में एक ही निवेश होते हैं। Regular plan की ज़्यादा फ़ीस distributor को जाती है, और यह फ़र्क हर साल जुड़ते-जुड़ते आपका नुकसान बढ़ाता जाता है। |

## Lesson 8: Common mistakes to avoid

- [ ] Read and corrected by:

| Part | English | हिन्दी |
|---|---|---|
| Title | Common mistakes to avoid | आम गलतियाँ, जिनसे बचना है |
| In short | Skip tips, price-chasing, borrowed money, panic and constant trading. Judge a choice by what you knew when you made it, not by what the price did next. | टिप, चढ़ते दाम के पीछे भागना, उधार का पैसा, घबराहट और बार-बार के सौदे: इन सबसे बचें। फ़ैसले को इससे परखें कि उसे लेते समय आपको क्या पता था, इससे नहीं कि बाद में दाम का क्या हुआ। |
| Paragraph 1 | Tips. Messages on WhatsApp, Telegram or social media promising that a stock will “double” are a classic trap. Often the senders bought earlier and need buyers to sell to: a pump and dump. SEBI-registered advisers may not guarantee returns. If you did not research it, do not buy it. | टिप। WhatsApp, Telegram या सोशल मीडिया पर आने वाले मैसेज, जिनमें वादा होता है कि कोई शेयर “डबल” हो जाएगा, एक जाना-पहचाना जाल हैं। अक्सर भेजने वाले पहले ही खरीद चुके होते हैं और उन्हें ऐसे लोग चाहिए जिन्हें वे बेच सकें। इसे pump and dump कहते हैं: दाम चढ़ाओ और बेचकर निकल जाओ। SEBI में रजिस्टर्ड सलाहकारों को रिटर्न की गारंटी देने की इजाज़त नहीं है। जिसकी जाँच आपने नहीं की, उसे न खरीदें। |
| Paragraph 2 | Chasing momentum. Buying a stock only because it has gone up a lot means you are often buying from the people who bought early and are now taking their profit. A rising price is not a reason on its own; check the business first, and whether its price is sensible. | चढ़ते शेयर के पीछे भागना। कोई शेयर सिर्फ़ इसलिए खरीदें कि वह बहुत चढ़ चुका है, तो अक्सर आप उन्हीं लोगों से खरीद रहे होते हैं जिन्होंने पहले खरीदा था और अब अपना मुनाफ़ा निकाल रहे हैं। चढ़ता दाम अपने आप में कोई वजह नहीं है। पहले कारोबार को देखें, और यह भी कि दाम ठीक है या नहीं। |
| Paragraph 3 | Leverage. Borrowing to invest, through margin trading or futures and options, multiplies losses as well as gains, and the losses can be bigger than the money you put in. SEBI’s studies of futures and options traders found that about 9 in 10 individuals lost money. Beginners should stay away. | उधार का पैसा (leverage)। Margin trading या futures और options के रास्ते उधार लेकर निवेश करने से मुनाफ़ा भी कई गुना होता है और नुकसान भी, और नुकसान आपके लगाए हुए पैसे से भी बड़ा हो सकता है। Futures और options करने वालों पर SEBI की स्टडी में पाया गया कि हर 10 आम लोगों में से करीब 9 को नुकसान हुआ। नए निवेशकों को इससे दूर रहना चाहिए। |
| Paragraph 4 | Panic selling. Markets fall sharply every few years. Selling everything in a fall locks in the loss and often misses the recovery. If the reasons you bought still hold, a fall is something to sit through, which is easier when you only invested money you will not need soon. | घबराकर बेचना। हर कुछ साल में बाज़ार तेज़ी से गिरता है। गिरावट में सब कुछ बेच देने से नुकसान पक्का हो जाता है, और अक्सर उसके बाद की बढ़त भी हाथ से निकल जाती है। जिन वजहों से आपने खरीदा था, अगर वे अब भी सही हैं, तो गिरावट को गुज़र जाने देना ही ठीक है। यह तब आसान होता है जब आपने सिर्फ़ वही पैसा लगाया हो जिसकी ज़रूरत जल्दी नहीं पड़ेगी। |
| Paragraph 5 | Over-trading. Every buy and sell pays charges, and selling within a year means short-term tax. Trading often feels productive but mostly moves your money into charges. Most long-term wealth comes from buying well and then waiting. | बार-बार खरीदना-बेचना। हर खरीद और हर बिक्री पर खर्च लगता है, और एक साल के अंदर बेचने पर short-term टैक्स लगता है। बार-बार सौदे करने से अक्सर लगता है कि कुछ काम हो रहा है, पर ज़्यादातर आपका पैसा खर्चों में जाता रहता है। लंबे समय की ज़्यादातर दौलत अच्छा खरीदकर इंतज़ार करने से बनती है। |
| Paragraph 6 | Judging a choice by how it turned out. A share bought on a tip can double, and one you checked with care can fall 20%. Over a few months, luck and the whole market move a price more than your homework does. So ask what you knew on the day: was the reason about the company, and was it true? Then a lucky gain won’t teach you a bad habit, and an unlucky loss won’t scare you off a good one. | नतीजा देखकर फ़ैसले को सही या गलत कहना। टिप पर खरीदा गया शेयर दोगुना हो सकता है, और जिसे आपने ध्यान से जाँचा था वह 20% गिर सकता है। कुछ महीनों में दाम पर आपकी मेहनत से ज़्यादा असर किस्मत और पूरे बाज़ार का होता है। इसलिए यह पूछें कि उस दिन आपको क्या पता था: क्या वजह कंपनी के बारे में थी, और क्या वह सच थी? तब किस्मत से हुआ मुनाफ़ा आपको बुरी आदत नहीं सिखाएगा, और बदकिस्मती से हुआ नुकसान आपकी अच्छी आदत नहीं छुड़ाएगा। |
| Try it | In Practice, write down why you own each company. If the only reason is a tip or a rising price, that’s worth knowing | Practice में लिखें कि हर कंपनी आपने क्यों रखी है। अगर वजह सिर्फ़ कोई टिप या चढ़ता दाम है, तो यह जान लेना अच्छा है |
| Question 1 | You buy a share on a tip from a Telegram group, and it rises 30%. What does that tell you about the tip? | आप किसी Telegram ग्रुप की टिप पर एक शेयर खरीदते हैं और वह 30% चढ़ जाता है। इससे उस टिप के बारे में क्या पता चलता है? |
| Answer 1a | The group knows what it is doing | ग्रुप वाले अपना काम जानते हैं |
| Answer 1b (right) | Very little: it can rise by luck, or because the group is pushing it up to sell | बहुत कम: वह किस्मत से चढ़ सकता है, या इसलिए कि ग्रुप बेचने के लिए खुद उसे चढ़ा रहा है |
| Answer 1c | To put in more next time | अगली बार ज़्यादा पैसा लगाना चाहिए |
| Reason 1 | A rise doesn’t make a reason right. You had nothing about the company to check, so you couldn’t have told this tip from one that falls. In a pump and dump the price rises first, and the late buyers lose. | दाम चढ़ने से वजह सही नहीं हो जाती। कंपनी के बारे में आपके पास जाँचने को कुछ था ही नहीं, इसलिए आप इस टिप को किसी गिरने वाली टिप से अलग नहीं पहचान सकते थे। Pump and dump में दाम पहले चढ़ता है, और देर से खरीदने वाले नुकसान उठाते हैं। |
| Question 2 | Why is trading with borrowed money dangerous for a beginner? | उधार के पैसे से सौदे करना नए निवेशक के लिए ख़तरनाक क्यों है? |
| Answer 2a (right) | Losses are multiplied and can be bigger than what you put in | नुकसान कई गुना हो जाता है और आपके लगाए हुए पैसे से भी बड़ा हो सकता है |
| Answer 2b | Brokers do not allow it | ब्रोकर इसकी इजाज़त नहीं देते |
| Answer 2c | It has no charges, so people trade too much | इसमें कोई खर्च नहीं लगता, इसलिए लोग बहुत ज़्यादा सौदे करते हैं |
| Reason 2 | Leverage works both ways: a 10% fall on a position bought with five times your money wipes out half of it. | उधार दोनों तरफ़ काम करता है: अपने पैसे से पाँच गुना का सौदा लें और दाम 10% गिरे, तो आपका आधा पैसा साफ़ हो जाता है। |
| Question 3 | A stock you researched falls 15% in a market-wide drop, and nothing about the business has changed. What is a sensible first step? | आपका जाँचा-परखा एक शेयर पूरे बाज़ार की गिरावट में 15% गिर जाता है, और कारोबार में कुछ नहीं बदला है। समझदारी का पहला कदम क्या है? |
| Answer 3a | Sell everything at once | सब कुछ एक साथ बेच देना |
| Answer 3b (right) | Re-check why you bought it, and stay if those reasons still hold | फिर से देखना कि इसे क्यों खरीदा था, और वजहें अब भी सही हों तो टिके रहना |
| Answer 3c | Borrow money to buy much more | उधार लेकर बहुत सारा और खरीदना |
| Reason 3 | Falls with the whole market are normal. Selling in a panic locks in the loss; borrowing to buy adds a new risk. | पूरे बाज़ार के साथ गिरना आम बात है। घबराकर बेचने से नुकसान पक्का हो जाता है, और खरीदने के लिए उधार लेने से एक नया जोखिम जुड़ जाता है। |

## Lesson 9: Taxes: the basics

- [ ] Read and corrected by:

| Part | English | हिन्दी |
|---|---|---|
| Title | Taxes: the basics | टैक्स की बुनियादी बातें |
| In short | Under the rules from 23 July 2024: listed shares held 12 months or less, 20% on the gain; held longer, 12.5% on long-term gains above ₹1.25 lakh a year. Rules change, so check before you file. | 23 जुलाई 2024 से लागू नियमों में: listed शेयर 12 महीने या उससे कम रखे, तो मुनाफ़े पर 20% टैक्स। उससे ज़्यादा रखे, तो साल में ₹1.25 लाख से ऊपर के long-term मुनाफ़े पर 12.5% टैक्स। नियम बदलते रहते हैं, इसलिए ITR भरने से पहले देख लें। |
| Paragraph 1 | Profit from selling shares is a capital gain, and it is taxed according to how long you held the shares. The rates below are for listed shares and equity mutual funds sold on or after 23 July 2024, when the Union Budget changed them. The new Income-tax Act, in force since 1 April 2026, kept them. Tax rules change with Budgets, so check the current rates before you file. | शेयर बेचने से हुए मुनाफ़े को capital gain कहते हैं, और उस पर टैक्स इस हिसाब से लगता है कि शेयर आपके पास कितने समय रहे। नीचे की दरें listed शेयरों (जो शेयर बाज़ार में खरीदे-बेचे जाते हैं) और equity म्यूचुअल फ़ंड के लिए हैं, अगर उन्हें 23 जुलाई 2024 को या उसके बाद बेचा गया हो। उसी दिन केंद्रीय बजट ने ये दरें बदली थीं। नए Income-tax Act ने, जो 1 अप्रैल 2026 से लागू है, इन्हें वैसा ही रखा। टैक्स के नियम बजट के साथ बदलते हैं, इसलिए ITR (इनकम टैक्स रिटर्न) भरने से पहले उस समय की दरें देख लें। |
| Paragraph 2 | Short-term capital gains (STCG): if you sell listed shares within 12 months of buying them, the gain is taxed at 20%. Long-term capital gains (LTCG): if you held them for more than 12 months, the gain is taxed at 12.5%, but the first ₹1.25 lakh of long-term gains in a financial year is tax-free. These rates apply when STT was paid, as it is on normal exchange trades, and cess, an extra 4% of the tax, is added on top. | Short-term capital gains (STCG): listed शेयर खरीदने के 12 महीने के अंदर बेच दें, तो मुनाफ़े पर 20% टैक्स लगता है। Long-term capital gains (LTCG): 12 महीने से ज़्यादा रखकर बेचें, तो मुनाफ़े पर 12.5% टैक्स लगता है, पर एक वित्तीय साल (अप्रैल से मार्च) में long-term मुनाफ़े के पहले ₹1.25 लाख पर टैक्स नहीं लगता। ये दरें तब लगती हैं जब STT दिया गया हो, जैसा एक्सचेंज के आम सौदों में होता ही है। इसके ऊपर cess भी लगता है, जो टैक्स का 4% और होता है। |
| Paragraph 3 | An example: you bought shares for ₹1,00,000 and sold them for ₹1,30,000. Sold after 8 months, the ₹30,000 gain is short-term, and the tax is ₹6,000 (20%) plus cess. Sold after 14 months, it is long-term and inside the ₹1.25 lakh yearly exemption, so there is no tax on it if you have no other long-term gains that year. | एक उदाहरण: आपने ₹1,00,000 के शेयर खरीदे और ₹1,30,000 में बेच दिए। 8 महीने बाद बेचे, तो ₹30,000 का मुनाफ़ा short-term है, और टैक्स ₹6,000 (20%) है, ऊपर से cess। 14 महीने बाद बेचे, तो मुनाफ़ा long-term है और साल की ₹1.25 लाख की छूट के अंदर है। तब उस पर कोई टैक्स नहीं है, अगर उस साल आपका कोई और long-term मुनाफ़ा न हो। |
| Paragraph 4 | Losses count too. A short-term loss can be set against short-term or long-term gains; a long-term loss only against long-term gains. Losses you cannot use this year can be carried forward for up to 8 years, but only if you file your income-tax return on time. | नुकसान भी गिना जाता है। Short-term नुकसान को short-term या long-term, किसी भी मुनाफ़े में से घटाया जा सकता है। Long-term नुकसान को सिर्फ़ long-term मुनाफ़े में से। जो नुकसान इस साल काम न आए, उसे 8 साल तक आगे ले जाया जा सकता है, पर तभी जब आप अपना ITR समय पर भरें। |
| Paragraph 5 | Dividends are added to your income and taxed at your slab rate. Intraday trading is treated as business income, not as a capital gain. Your broker’s yearly capital-gains statement helps you fill in your return. This lesson is an outline for beginners, not tax advice; for your own situation, ask a chartered accountant. | Dividend (कंपनी जो मुनाफ़ा शेयरधारकों में बाँटती है) आपकी आमदनी में जुड़ता है और उस पर आपकी स्लैब की दर से टैक्स लगता है। Intraday को कारोबार की आमदनी माना जाता है, capital gain नहीं। ब्रोकर हर साल capital gains statement देता है, जो ITR भरने में काम आता है। यह पाठ नए लोगों के लिए मोटी-मोटी जानकारी है, टैक्स की सलाह नहीं। अपने मामले के लिए किसी chartered accountant (CA) से पूछें। |
| Try it | In Practice, press Sell on a company and read what you’d keep after charges and tax. You don’t have to sell it | Practice में किसी कंपनी पर Sell दबाएँ और पढ़ें कि खर्च और टैक्स के बाद आपके पास कितना बचेगा। बेचना ज़रूरी नहीं है |
| Question 1 | Under the rules from 23 July 2024, you sell listed shares after 10 months at a ₹20,000 gain. How is it taxed? | 23 जुलाई 2024 से लागू नियमों में, आप listed शेयर 10 महीने बाद ₹20,000 के मुनाफ़े पर बेचते हैं। टैक्स कैसे लगेगा? |
| Answer 1a (right) | As a short-term gain, at 20% | Short-term मुनाफ़े की तरह, 20% |
| Answer 1b | As a long-term gain, at 12.5% | Long-term मुनाफ़े की तरह, 12.5% |
| Answer 1c | It is not taxed | कोई टैक्स नहीं लगेगा |
| Reason 1 | Listed shares held 12 months or less give a short-term gain, taxed at 20% (plus cess). | Listed शेयर 12 महीने या उससे कम रखे हों, तो मुनाफ़ा short-term होता है, जिस पर 20% टैक्स (और cess) लगता है। |
| Question 2 | Your only long-term gain from shares this financial year is ₹1,00,000. How much tax is due on it? | इस वित्तीय साल में शेयरों से आपका सिर्फ़ एक long-term मुनाफ़ा हुआ है, ₹1,00,000 का। उस पर कितना टैक्स देना होगा? |
| Answer 2a (right) | None: it is inside the ₹1.25 lakh yearly exemption | कुछ नहीं: वह साल की ₹1.25 लाख की छूट के अंदर है |
| Answer 2b | 12.5% of ₹1,00,000 | ₹1,00,000 का 12.5% |
| Answer 2c | 20% of ₹1,00,000 | ₹1,00,000 का 20% |
| Reason 2 | The first ₹1.25 lakh of long-term gains on listed equity each financial year is tax-free; 12.5% applies only above that. | हर वित्तीय साल में listed equity के long-term मुनाफ़े के पहले ₹1.25 लाख पर टैक्स नहीं लगता। 12.5% सिर्फ़ उससे ऊपर की रकम पर लगता है। |
| Question 3 | How long must you hold listed shares for the gain to count as long-term? | Listed शेयर कितने समय रखने पर उनका मुनाफ़ा long-term गिना जाता है? |
| Answer 3a (right) | More than 12 months | 12 महीने से ज़्यादा |
| Answer 3b | More than 3 years | 3 साल से ज़्यादा |
| Answer 3c | More than 1 month | 1 महीने से ज़्यादा |
| Reason 3 | For listed shares and equity funds the line is 12 months. Other assets, such as property, have different rules. | Listed शेयरों और equity fund के लिए यह हद 12 महीने है। दूसरी चीज़ों, जैसे ज़मीन-मकान, के नियम अलग हैं। |

## The words around the lessons

What stands in braces is filled in by the page. A line that begins with a comma or a space follows a link.

- [ ] Read and corrected by:

| English | हिन्दी |
|---|---|
| Course | कोर्स |
| Learn to invest, from why to your first trade. | निवेश करना सीखें, शुरुआत से लेकर अपने पहले सौदे तक। |
| Your first trade | आपका पहला सौदा |
| By the end you can open an account, read a company and size what you put into it. | पूरा करने पर आप खाता खोल सकेंगे, कंपनी को परख सकेंगे, और तय कर सकेंगे कि उसमें कितना पैसा लगाना है। |
| Get ready | तैयारी |
| Buy your first share | पहला शेयर खरीदना |
| Keep going | आगे बढ़ते रहना |
| {n} lessons, {m} minutes in all. | {n} पाठ, कुल {m} मिनट। |
| Your next lesson in {course} | “{course}” में आपका अगला पाठ |
| {course}: finished | “{course}”: पूरा हुआ |
| Next: lesson {n}, {m} min | अगला: पाठ {n}, {m} मिनट |
| You’ve finished both courses. | आपने दोनों कोर्स पूरे कर लिए। |
| You’ve finished this course. | आपने यह कोर्स पूरा कर लिया। |
| Use it while it’s fresh. The lessons stay here to read again. | जो सीखा है, उसे ताज़ा रहते काम में लाएँ। पाठ यहीं रहेंगे, जब चाहें फिर पढ़ें। |
| Lessons done in {course} | “{course}” के पूरे किए हुए पाठ |
| {n} of {total} done | {total} में से {n} पूरे |
| Start lesson {n} | पाठ {n} शुरू करें |
| Continue: lesson {n} | आगे बढ़ें: पाठ {n} |
| Lesson {n}: | पाठ {n}: |
| Done | पूरा हुआ |
| Done, {n} of 3 | पूरा, 3 में से {n} सही |
| Next, {m} min | अगला, {m} मिनट |
| {m} min | {m} मिनट |
| Start over | फिर से शुरू करें |
| Clear your progress in this course? | इस कोर्स में अब तक का हिसाब मिटा दें? |
| All {n} lessons in “{course}” will show as not done. The other course isn’t touched. | “{course}” के सभी {n} पाठ अधूरे दिखेंगे, अंग्रेज़ी में भी। दूसरे कोर्स पर कोई असर नहीं पड़ेगा। |
| Keep it | रहने दें |
| Clear progress | मिटा दें |
| Course progress cleared | कोर्स का हिसाब मिटा दिया गया |
| Your browser isn’t saving progress. The lessons all work, but they will show as not done next time. | आपका ब्राउज़र यह याद नहीं रख रहा कि आपने कौन से पाठ पूरे किए। सारे पाठ चलेंगे, पर अगली बार अधूरे दिखेंगे। |
| Then: the second course | इसके बाद: दूसरा कोर्स |
| Results, when to sell, funds, IPOs and scams. It is only in English so far. | कंपनी के नतीजे, कब बेचें, फ़ंड, IPO और धोखाधड़ी। यह अभी सिर्फ़ अंग्रेज़ी में है। |
| Open it in English | अंग्रेज़ी में खोलें |
| Language of the lessons | पाठों की भाषा |
| Only the lessons of “Your first trade” are in Hindi. The rest of the site stays in English. | सिर्फ़ “आपका पहला सौदा” के पाठ हिन्दी में हैं। बाकी साइट अभी अंग्रेज़ी में है। |
| All lessons | सभी पाठ |
| {n} of {total} | पाठ {n}, कुल {total} |
| Place in the course | कोर्स में आप कहाँ हैं |
| Lessons | पाठ |
| , done | , पूरा हुआ |
| Your browser isn’t saving progress. | आपका ब्राउज़र यह याद नहीं रख रहा कि आपने कौन से पाठ पूरे किए। |
| In short | थोड़े में |
| Try it | करके देखें |
| {line}. | {line}। |
| Nothing in Practice yet? Buy one share there first. It’s virtual money, and it takes about a minute. | Practice में अभी कुछ नहीं है? पहले वहाँ एक शेयर खरीदें। इसमें वर्चुअल पैसे लगते हैं, और करीब एक मिनट। |
| Make a plan | योजना बनाएँ |
| Open a company | कोई कंपनी खोलें |
| Open Practice | Practice खोलें |
| Plan a goal | लक्ष्य की योजना बनाएँ |
| Never seen a broker’s order screen? | ब्रोकर के ऐप में order कैसे भरते हैं, कभी नहीं देखा? पहले |
| Rehearse a real order | असली order जैसा अभ्यास करें |
| first. | । |
| Never started one? | कभी SIP शुरू नहीं की? KYC से लेकर बेचने तक, |
| Rehearse your first SIP | पहली SIP का अभ्यास करें |
| , from KYC to selling. | । |
| Would you sell in a fall? | गिरावट आए तो क्या आप बेच देंगे? |
| Live through a real one | एक असली गिरावट से गुज़रकर देखें |
| , one decision at a time. | , एक-एक फ़ैसला लेते हुए। |
| Could you have seen a company’s trouble coming? | किसी कंपनी की मुसीबत क्या पहले से दिख सकती थी? |
| Read some real ones | कुछ असली कंपनियों के आँकड़े पढ़ें |
| before you’re told who they were. | । नाम बाद में बताया जाएगा। |
| Want practice first? | पहले अभ्यास करना है? |
| Read a real company’s past figures | एक असली कंपनी के पुराने आँकड़े पढ़ें |
| , then see what happened to it. | , फिर देखें कि उसका क्या हुआ। |
| Read more: | और पढ़ें: |
| Other lessons | दूसरे पाठ |
| Lesson {n} | पाठ {n} |
| Next course: {course} | अगला कोर्स, अंग्रेज़ी में: {course} |
| Total | कुल |
| What a {amount} trade costs | {amount} के सौदे पर कितना खर्च होता है |
| Buying costs {buy} and selling at the same price costs {sell}: {both} in all, about {pct}%. The price has to rise by about that much before the trade makes anything. | खरीदने पर {buy} लगते हैं और उसी दाम पर बेचने पर {sell}: कुल {both}, यानी करीब {pct}%। सौदे में कुछ भी कमाने से पहले दाम को करीब इतना बढ़ना होगा। |
| See each charge | हर खर्च अलग-अलग देखें |
| Charges on buying and selling {amount} of shares | {amount} के शेयर खरीदने और बेचने के खर्च |
| Charge | खर्च |
| Buy | खरीदने पर |
| Sell | बेचने पर |
| Your broker may add brokerage on top. Practice charges exactly these amounts on every order, so you can see them before real money is involved. | आपका ब्रोकर इसके ऊपर brokerage भी ले सकता है। Practice में हर order पर ठीक यही रकम कटती है, ताकि असली पैसा लगाने से पहले आप इन्हें देख लें। |
| Quick check | छोटी सी जाँच |
| Get {n} of 3 right to finish the lesson. | पाठ पूरा करने के लिए 3 में से {n} जवाब सही दें। |
| Not quite | सही नहीं |
| Right | सही |
| The answer | सही जवाब |
| Pick an answer here first. | पहले यहाँ एक जवाब चुनें। |
| {n} of 3. | 3 में से {n} सही। |
| Lesson done. | पाठ पूरा हुआ। |
| You need {n}. The reasons are under each question. | कम से कम {n} सही चाहिए। हर सवाल के नीचे वजह लिखी है। |
| Try again | फिर से करें |
| Next: {title} | अगला पाठ: {title} |
| See what to do next | देखें कि आगे क्या करना है |
| Check my answers | मेरे जवाब जाँचें |
| These lessons are kept on this device, so they also open without a connection. | ये पाठ इस डिवाइस पर रखे हुए हैं, इसलिए बिना इंटरनेट के भी खुलते हैं। |
| Keep the lessons on your home screen? | इन पाठों को अपने फ़ोन की home screen पर रखें? |
| StockSense then opens like an app. The lessons, the crash and the order rehearsal work without a connection. | फिर StockSense किसी ऐप की तरह खुलेगा। पाठ, गिरावट वाला अभ्यास और order का अभ्यास बिना इंटरनेट के भी चलेंगे। |
| Tap the Share button (in newer versions it’s behind the three dots), then “Add to Home Screen”. Open it once while you’re online, and the lessons then work without a connection. It keeps its own progress: what you’ve done here stays in this browser. | Share बटन दबाएँ (iPhone के नए version में वह तीन बिंदुओं के पीछे है), फिर “Add to Home Screen” चुनें। इंटरनेट रहते उसे एक बार खोल लें, फिर पाठ बिना इंटरनेट के भी चलेंगे। उसमें पढ़ाई का हिसाब अलग रहता है: यहाँ आपने जो किया है, वह इसी ब्राउज़र में रहेगा। |
| Add it | जोड़ें |
| No, thanks | नहीं, रहने दें |
| Don’t show this again | इसे दोबारा न दिखाएँ |
