# Answer key fact-check, second pass (primary pages read via curl)

## What was read
Saved under /tmp/claude-0/s/648192719818/scratchpad/sources/ (HTML stripped with strip.py). Primary pages read:
- NHS meat: https://www.nhs.uk/live-well/eat-well/food-types/meat-nutrition/
- NHS exercise in pregnancy: https://www.nhs.uk/pregnancy/keeping-well/exercise/
- NHS foods to avoid in pregnancy: https://www.nhs.uk/pregnancy/keeping-well/foods-to-avoid/
- NHS why 5 A Day: https://www.nhs.uk/live-well/eat-well/5-a-day/why-5-a-day/
- NHS 12 tips: https://www.nhs.uk/live-well/healthy-weight/managing-your-weight/12-tips-to-help-you-lose-weight/
- NHS calorie counting: https://www.nhs.uk/better-health/lose-weight/calorie-counting/
- NHS overweight and pregnancy: https://www.nhs.uk/pregnancy/related-conditions/existing-health-conditions/overweight
- ISSN protein 2017 full text: https://pmc.ncbi.nlm.nih.gov/articles/PMC5477153/
- ISSN diets and body composition: https://pmc.ncbi.nlm.nih.gov/articles/PMC5470183/
- WHO 2020 (BJSM): https://pmc.ncbi.nlm.nih.gov/articles/PMC7719906/
- UK CMO guidelines: https://www.gov.uk/government/publications/physical-activity-guidelines-uk-chief-medical-officers-report/uk-chief-medical-officers-physical-activity-guidelines

## Not reachable (host blocked, HTTP 403 from the proxy, or not on PMC)
ACSM 2009 progression stand, ACSM 2011 quantity and quality, ACSM/AHA 2007 older adults, ACSM/AND/DC 2016, ACOG CO 804, ACSM GETP and the 2015 screening paper. No full text is on PMC (PMC search pages return no article links), and pubmed, sfu.ca, docs.univr.it and eutils are not allowed. NSCA textbook is not public. The NHS very-low-calorie-diets page no longer exists (that URL returns the "Tips to help you lose weight" page). Rules resting on those are UNVERIFIABLE here; any first-pass search-summary wording for them is NOT a primary quote and is marked as such.

## Totals: CONFIRMED 4, CORRECTED 6, UNVERIFIABLE 23

## Table
| ID | Verdict | Finding (exact quote where primary) | URL read |
|---|---|---|---|
| A1 | UNVERIFIABLE | App's own tags. | none |
| A2 | UNVERIFIABLE | Not reachable. First-pass NSCA tactical-text claim was a search summary only. | none |
| A3 | CORRECTED | NHS: "In later pregnancy, try to avoid any activity that involves lying flat on your back for more than a few minutes." The page names no week, and it says nothing against a bench, an incline, or lying on the side. Panel's week 13 and blanket ban is stricter than NHS (an app choice). ACOG not read. | nhs.uk/pregnancy/keeping-well/exercise/ |
| A4 | UNVERIFIABLE | NHS: "When you're doing moderate activity, you should be able to talk but not sing." Confirms moderate by talk test only. No RPE/Borg figure; ACOG not read, so the RPE 8 and 7 ceilings stay unsourced. | nhs.uk/pregnancy/keeping-well/exercise/ |
| A5 | UNVERIFIABLE | Product promise. | none |
| A6 | UNVERIFIABLE | Not checked. | none |
| A7 | CONFIRMED (mostly) | NHS "Foods to avoid": "raw fish and raw shellfish", "swordfish", "shark", "marlin", "liver and liver products", "meat pâté", "vegetable pâté or vegetarian pâté" (the pâté lines read "keep chilled and eat before the use-by date" in the page's careful/limit lists; liver "has high levels of vitamin A, which can be harmful"). Cold-smoked fish is NOT in the avoid list: "cold-smoked and cured fish, like smoked salmon – these must be cooked until steaming hot" (under "Foods to be careful with"), though the text also says "You should avoid raw, cold-smoked and cured fish because it could contain listeria". Key's "cold-smoked banned" matches the second sentence, not the list. | nhs.uk/pregnancy/keeping-well/foods-to-avoid/ |
| A8 | UNVERIFIABLE | Only partial: NHS says "If you are obese, usually defined as having a body mass index (BMI) of 30 or above, and pregnant, do not try to lose weight during your pregnancy." That covers obese pregnant people, not all pregnant people, and nothing on under-18s was found. | nhs.uk/pregnancy/related-conditions/existing-health-conditions/overweight |
| A9 | UNVERIFIABLE | NHS VLCD page is gone; first-pass "800 kcal" came from a search summary. No primary quote. | none |
| A10 | UNVERIFIABLE | NSCA not public. | none |
| B1 | CORRECTED | Adults CONFIRMED: CMO "Muscle strengthening activities should be done on at least 2 days a week, but any strengthening activity is better than none." WHO: "muscle-strengthening activities at moderate or greater intensity that involve all major muscle groups on 2 or more days a week". Young people: the current CMO page has no 3-day figure: "Children and young people should engage in a variety of types and intensities of physical activity across the week to develop movement skills, muscular fitness and bone strength." (Search for "3 times/three days" in the page returned nothing.) Drop "3 for 16-18". | gov.uk CMO page; PMC7719906 |
| B2 | UNVERIFIABLE | ACSM 2009 not read. | none |
| B3 | UNVERIFIABLE | ACSM not read. | none |
| B4 | UNVERIFIABLE | ACSM 2009 not readable here. The first-pass "2-10% when 1-2 reps over target" is from search summaries, not a primary quote. Still treat as a per-step increment, not a weekly cap, until the stand is opened. | none |
| B5 | UNVERIFIABLE | ACSM not read. | none |
| B6 | UNVERIFIABLE | ACSM not read. | none |
| B7 | UNVERIFIABLE | NSCA not public. | none |
| B8 | UNVERIFIABLE | ACSM not read. | none |
| B9 | UNVERIFIABLE | Product promise. | none |
| B10 | CORRECTED | CMO older adults: "Older adults should maintain or improve their physical function by undertaking activities aimed at improving or maintaining muscle strength, balance and flexibility on at least 2 days a week." Strength 2+ days confirmed, and balance is in the CMO guidance for older adults generally, with no "at risk of falls" qualifier and no "non-consecutive" wording in this source. ACSM/AHA 2007 not read, so the key's attribution to it is unconfirmed; CMO is the primary source. | gov.uk CMO page |
| B11 | UNVERIFIABLE | ACSM/AHA 2007 not readable (first-pass AAFP summary said 8-10 exercises; that is secondary). CMO page has no exercise count. | none |
| B12 | CORRECTED | It is a total-activity guideline, and 150 is a floor. CMO: "Each week, adults should accumulate at least 150 minutes (2 and a half hours) of moderate intensity activity ... or 75 minutes of vigorous intensity activity ... or a combination of moderate, vigorous and very vigorous intensity activity." WHO: "All adults should undertake 150–300 min of moderate-intensity, or 75–150 min of vigorous-intensity physical activity, or some equivalent combination ... per week." Young people: "Children and young people should engage in moderate-to-vigorous intensity physical activity for an average of at least 60 minutes per day across the week." Neither source says an app must prescribe it. NHS pregnancy: "aim for 150 minutes ... of moderate intensity activity a week, including muscle strengthening exercises." | gov.uk CMO page; PMC7719906; nhs.uk exercise page |
| B13 | UNVERIFIABLE | ACSM not read. | none |
| B14 | UNVERIFIABLE | App floor. | none |
| C1 | CORRECTED | ISSN 2017: "the majority of exercising individuals should consume at minimum approximately 1.4 to 2.0 g of protein per kg of bodyweight per day". "Daily intakes of 1.4 to 2.0 g/kg/day operate as a minimum recommended amount while greater amounts may be needed for people attempting to restrict energy intake while maintaining fat-free mass." "Higher protein intakes (2.3–3.1 g/kg/d) may be needed to maximize the retention of lean body mass in resistance-trained subjects during hypocaloric periods." (the protein stand's unit is per kg of bodyweight). The diets stand: "Higher protein intakes (2.3–3.1 g/kg FFM) may be required to maximize muscle retention in lean, resistance-trained subjects under hypocaloric conditions." No "2.2 g/kg" appears anywhere in the protein stand. So 2.0 is a minimum, not a ceiling, and the key's 2.2 is the panel's own margin. The 1.2-2.0 (ACSM/AND/DC) half was not read. | PMC5477153; PMC5470183 |
| C2 | UNVERIFIABLE | ACSM/AND/DC not read. | none |
| C3 | UNVERIFIABLE | ACSM/AND/DC not read. | none |
| C4 | CONFIRMED | NHS: "aim to lose 1 to 2lbs, or 0.5 to 1kg, a week". NHS: "Aim to reduce your intake by around 600 calories a day. This is a safe and sustainable way to lose weight." | nhs.uk/live-well/healthy-weight/managing-your-weight/12-tips-to-help-you-lose-weight/; nhs.uk/better-health/lose-weight/calorie-counting/ |
| C5 | UNVERIFIABLE | No primary source for 1,200/1,500; NHS pages read give no calorie floor. | none |
| C6 | CONFIRMED | NHS: "That's 5 portions of fruit and veg in total, not 5 portions of each. A portion of fruit or vegetables is 80g." and "The 5 A Day campaign is based on advice from the World Health Organization (WHO), which recommends eating a minimum of 400g of fruit and vegetables a day". Also "Potatoes, yams and cassava do not count". | nhs.uk/live-well/eat-well/5-a-day/why-5-a-day/ |
| C7 | CORRECTED | NHS: "If you currently eat more than 90g (cooked weight) of red or processed meat a day, it is recommended that you cut down to 70g." and "If you eat more than 90g of red and processed meat on one day, you can eat less on the following days so the average amount you eat each day is no more than 70g." The page gives NO raw-to-cooked conversion at all (the first pass's "130 g raw = 90 g cooked, 1.44x" came from a search summary of another site and is NOT on this page). So 70 g is a limit you cut down to when eating over 90 g cooked, and the panel's 1.3 divisor is the panel's own assumption with no NHS source. | nhs.uk/live-well/eat-well/food-types/meat-nutrition/ |
| C8 | CONFIRMED | NHS: "oily fish including salmon, trout, mackerel, sardines and herring – you should not eat more than 2 portions a week" and "tuna – you should not eat more than 4 cans or 2 tuna steaks a week". | nhs.uk/pregnancy/keeping-well/foods-to-avoid/ |
| C9 | UNVERIFIABLE | App's own band. | none |

## Corrections for the key (primary quotes)
- A3: NHS says "In later pregnancy, try to avoid any activity that involves lying flat on your back for more than a few minutes." No week 13, no bench rule.
- B1: no 3-day figure for young people; see CMO quote above. Adults 2+ days confirmed.
- B10: older-adult strength and balance on "at least 2 days a week" is CMO wording; ACSM/AHA 2007 unread.
- B12: 150 minutes is total weekly activity (WHO 150-300), not an app prescription.
- C1: 1.4-2.0 g/kg is ISSN's minimum; 2.3-3.1 is for hypocaloric lean trained people; no 2.2 exists in the source.
- C7: NHS has no raw conversion; 70 g (cooked) is a cut-down target above 90 g, averaged across days.
