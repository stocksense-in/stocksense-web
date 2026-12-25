# Hindi glossary

One word for one thing, everywhere in the Hindi lessons (`frontend/lib/courseHindi.ts`). Written before the translation. No native
speaker has checked it yet: change a line here first, then the lessons. `lib/courseHindi.test.ts` reads the last column, and fails when
a lesson uses a word from it.

## How we write

- **The Hindi people speak**, with "आप". Where everyone says the English or Urdu word (टैक्स, ब्याज, मुनाफ़ा, नुकसान), so do we; no textbook Sanskrit.
- **What an app or a form shows stays in English letters**, because that is how people will meet it: SIP, demat account, limit order, NAV.
  It gets a short Hindi explanation where the course first uses it, and none after that.
- **Words that Hindi took in long ago are in Devanagari:** शेयर, बैंक, कंपनी, ब्रोकर, फ़ंड, टैक्स.
- **Pages and buttons of StockSense keep their English names** (My profile, Practice, Sell), since the rest of the site is English.
- **Digits** are 0–9, with ₹, %, लाख and करोड़, grouped as on the site: ₹1,00,000. A sentence doesn't end on a digit, because "9।" reads like 91.
- **Spelling:** a dot under ज़ and फ़ (ज़्यादा, मुनाफ़ा) and in ख़तरा, ख़बर and आख़िरी, none in नुकसान, खर्च, रकम, गलत and कीमत. चंद्रबिंदु where it belongs: महँगाई, पाँच, जाँच.
- **Nobody's gender is guessed:** "मेरे खरीदने की वजह", not "मैं खरीद रहा हूँ".
- **Never** "best", "recommended" or "buy this", as on the rest of the site.

## Kept in English letters

| English | In the lessons | Explained the first time as | Don't write |
|---|---|---|---|
| savings account | बचत खाता | बचत खाते (savings account) | सेविंग्स |
| fixed deposit, FD | FD, fixed deposit | बैंक तय समय के लिए तय ब्याज देने का वादा करता है | सावधि जमा |
| NAV | NAV | यूनिट का दाम | एनएवी |
| expense ratio | expense ratio | फ़ंड की सालाना फ़ीस | व्यय अनुपात |
| index | index | सूचकांक, यानी चुनी हुई कंपनियों की सूची | इंडेक्स |
| index fund, debt fund, equity fund, liquid fund, gold fund, ETF | the same | कर्ज़ पर पैसा देते हैं (debt); शेयर रखते हैं (equity) | इक्विटी, डेट फ़ंड, ईटीएफ |
| demat account | demat account | शेयर रखने का खाता | डीमैट, डिमैट |
| trading account | trading account | जिससे आप खरीदने और बेचने के order देते हैं | ट्रेडिंग अकाउंट |
| SEBI | SEBI | शेयर बाज़ार पर नज़र रखने वाली संस्था | सेबी |
| depository, DP | depository, DP | शेयरों का रिकॉर्ड रखने वाली संस्था | डिपॉज़िटरी, निक्षेपागार |
| KYC | KYC | आपकी पहचान की जाँच | केवाईसी |
| nominee | nominee | वह व्यक्ति जिसे आपके बाद खाता सौंपा जाए | नामिती |
| order, market order, limit order | the same (masculine: order दिया) | खरीदने या बेचने का निर्देश | ऑर्डर, आदेश |
| T+1 | T+1 | अगला कामकाजी दिन | |
| delivery, intraday | the same | शेयर लेकर अपने पास रखना; उसी दिन खरीदना और बेचना | डिलीवरी, इंट्राडे |
| brokerage | brokerage | ब्रोकर की फ़ीस | दलाली |
| STT, stamp duty, GST, DP charge | the same | the table beside them explains | स्टांप शुल्क |
| P/E, ROE, debt to equity, net margin, promoter holding, revenue growth | the same | each in its own sentence | |
| promoter | promoter | कंपनी शुरू करने और चलाने वाले | प्रमोटर, प्रवर्तक |
| position sizing, diversification, stop loss | the same | each in its own sentence | स्टॉप लॉस, विविधीकरण |
| SIP | SIP (feminine: SIP चलती है) | हर महीने एक तय रकम, अपने आप | एसआईपी, सिप |
| direct plan, regular plan, distributor | the same | फ़ंड बेचने वाला एजेंट (distributor) | डायरेक्ट प्लान |
| exit load, lock-in | the same | जल्दी पैसा निकालने की फ़ीस; वह समय जिसमें पैसा नहीं निकल सकता | |
| pump and dump, leverage, margin trading, futures, options | the same | दाम चढ़ाओ और बेचकर निकल जाओ; उधार का पैसा | |
| capital gain, short-term, long-term, STCG, LTCG, cess, listed | the same | शेयर बेचने से हुआ मुनाफ़ा | पूँजीगत लाभ, अल्पकालिक, दीर्घकालिक |
| dividend | dividend | कंपनी जो मुनाफ़ा शेयरधारकों में बाँटती है | लाभांश |
| home screen, Share, Add to Home Screen | the same | what the phone itself shows | होम स्क्रीन |
| income-tax return | ITR | इनकम टैक्स रिटर्न | आयकर विवरणी |

## In Hindi

| English | In the lessons | Note | Don't write |
|---|---|---|---|
| invest, investment, investor | निवेश, निवेशक | | विनियोग |
| beginner | नया निवेशक, नए लोग | | नौसिखिया |
| share, stock | शेयर | one word for both | स्टॉक |
| stock market, the exchange | शेयर बाज़ार, एक्सचेंज | | स्टॉक मार्केट |
| mutual fund, fund | म्यूचुअल फ़ंड, फ़ंड | | |
| units | यूनिट | feminine | |
| return (on money) | रिटर्न | "कमाई" where that is plainer | प्रतिफल |
| profit, gain | मुनाफ़ा | | लाभ |
| loss | नुकसान | | हानि |
| price | दाम | | मूल्य |
| cost, charge | खर्च | for charges on a trade | शुल्क |
| fee | फ़ीस | | |
| inflation | महँगाई | | मुद्रास्फीति |
| interest | ब्याज | | |
| compounding | कंपाउंडिंग | चक्रवृद्धि, यानी कमाई पर भी कमाई | |
| risk | जोखिम | | |
| fall | गिरावट | | |
| swings, ups and downs | उतार-चढ़ाव | | अस्थिरता |
| steady (of an investment) | कम उतार-चढ़ाव वाला | not "safe", which English doesn't say | |
| debt, loan | कर्ज़ | | ऋण |
| borrowed money | उधार का पैसा | | |
| business | कारोबार | | व्यवसाय |
| sales, revenue | बिक्री | | राजस्व |
| sector | सेक्टर | कारोबार की किस्म | क्षेत्र |
| portfolio | पोर्टफ़ोलियो | आपके सारे निवेश | |
| trade | सौदा | | व्यापार |
| goal | लक्ष्य | | |
| emergency fund | इमरजेंसी फ़ंड | | आपातकालीन |
| tax | टैक्स | | आयकर, करदाता |
| financial year | वित्तीय साल | अप्रैल से मार्च | |
| tip | टिप | someone's word that a share will rise | |
| virtual money | वर्चुअल पैसे | not "नकली", which sounds forged | नकली |
| practise, practice | अभ्यास | the page itself is "Practice" | |
| lesson | पाठ | | |
| course | कोर्स | | पाठ्यक्रम |
| number, figure, metric | आँकड़ा | | |
