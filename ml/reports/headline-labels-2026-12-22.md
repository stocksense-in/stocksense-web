# Headline labels: do two models agree? — 22 Dec 2026

300 headlines from 2013 to 2026, labelled separately by `qwen3.5:9b-q4_K_M` and `gemma4:12b-it-q4_K_M` (`stocksense/headline_labels.py`, version 1). Agreement only: nobody has checked which is right.

| Headlines | n | Topic: same (κ) | Region: same (κ) | Affects a sector: same (κ) | Sector overlap | Same direction | Opposite direction |
|---|---:|---:|---:|---:|---:|---:|---:|
| All | 300 | 74% (0.69) | 88% (0.50) | 62% (0.30) | 28% | 70% of 174 | 3% |
| Matching a keyword rule | 150 | 74% (0.68) | 84% (0.52) | 71% (0.27) | 35% | 69% of 134 | 4% |
| Drawn at random | 150 | 75% (0.67) | 91% (0.42) | 53% (0.22) | 17% | 75% of 40 | 0% |

**What this says:** the topic label is usable (two models agree well beyond chance). "Does it affect a sector?" is not: the models agree on 62%, only modestly better than chance, and name the same sectors only 28% of the time. The question needs rewriting, with examples of what counts, before any 50,000-item run. When both name a sector they rarely point it opposite ways (3%). Many headlines were rebuilt from web addresses, so some are cut short or oddly worded.

κ is agreement beyond chance (0 = none, 1 = perfect). Sector overlap is sectors both named over sectors either named.

## Topics

| Topic | qwen3.5:9b-q4_K_M | gemma4:12b-it-q4_K_M | Both |
|---|---:|---:|---:|
| conflict | 82 | 59 | 54 |
| trade | 25 | 21 | 17 |
| oil | 4 | 2 | 2 |
| rates | 8 | 6 | 6 |
| currency | 0 | 0 | 0 |
| commodities | 8 | 8 | 7 |
| weather | 14 | 15 | 13 |
| policy | 48 | 89 | 46 |
| health | 7 | 6 | 6 |
| company | 40 | 32 | 27 |
| other | 64 | 62 | 45 |

## Where they differ on topic (first 25)

| Headline | qwen3.5:9b-q4_K_M | gemma4:12b-it-q4_K_M |
|---|---|---|
| as ministries lock horns centre seeks ags help in marines case | conflict | policy |
| india post launched international money transfer service instant cash 1 | company | trade |
| battling cong barbs bjp plans offensive | conflict | policy |
| ufos appear over hundred times india china border why extraterrestrials | conflict | other |
| cyclone phailin mad rush at petrol pumps | oil | weather |
| india indonesia and the china factor | other | trade |
| no swachch municipal waste disposal in rajkot | other | policy |
| arson attack one room temple in tando muhammad khan set on fire | conflict | other |
| assembly session begins today rough weather ahead | weather | policy |
| kcr dont like opposition in assembly and outside as well | conflict | other |
| indias defense sector faces malcontents | conflict | company |
| modi accepts chinese pm039s invite | conflict | trade |
| india to engage with china add vigour to us ties president | trade | policy |
| imtiaz ali spreads positive buzz for bengali film teenkahon | company | other |
| extinction of large animals could make climate change worse 999 | other | weather |
| india s defence minister calls on industry to address naval construction shortfalls | conflict | policy |
| india us defence cooperation stuck in a catch 22 situation until india approves the foundational agreements | conflict | trade |
| hazaribag firing opposition to observe sankalp divas | conflict | policy |
| pakistan warns of water war with india if decades old treaty violated | trade | conflict |
| no long term commitment yet for defence expo land goa cm | other | policy |
| pakistan warns of water war with india if decades old treaty violated.ashx | trade | conflict |
| rajoanas sister moves hc against his hanging | conflict | other |
| on seva diwas parrikar takes oath to devote 100 hours in a year for cleanliness | policy | other |
| bar glue market consumption by type application and sales analysis and forecasts to | other | company |
| mamata banerjee condemns gjm violence says ready to talk in conducive atmosphere | conflict | policy |
