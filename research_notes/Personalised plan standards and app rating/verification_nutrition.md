# Checking the nutrition assessment: what holds, what changes, and the corrected scores

Checked 24 December 2026 against the same version of the app the assessor used (the `main` branch, commit 3b9f7d0a), read-only. Nothing in the app or in the assessment was edited. My scripts and their outputs are in `/tmp/claude-0/s/569630305575/scratchpad/research-scratch/verify-nutrition/`.

## The result in one page

**The assessment is mostly right, and its whole-domain score of 6 out of 10 stands.** Of its 40 verdicts I changed 3, and corrected the wording or the evidence behind 9 more. Three area scores move down by half a point to a point; five stay where they are.

**The three verdicts I changed**

1. **Keto and low-carb (row 17): "misses" becomes "partly".** The assessor's headline, "no dinner on any of 28 days and one enlarged lunch", came from the test set-up, not from the app. The app's meal writer (an AI) could not be reached, and the stand-in used could only hand back dishes from the app's own library, which holds no low-carb dinners at all. When I gave the stand-in ordinary low-carb plates, as the real writer is told to write them, both people got a dinner every day, calories within 1%, and protein met. What is really wrong is narrower: "keto" is not ketogenic (117 to 131 g of carbohydrate a day in my run), the screen still shows an ordinary carbohydrate target, choice is thin and repetitive, and if the writer fails there is no fallback.
2. **The fat-loss review (row 9): "meets" becomes "partly".** Its order of steps is right, as the assessor found. But it goes silent far more often than his nine scenarios showed. It says nothing whenever the person's food log averages below their calorie floor, and for many people that floor sits just under the target. Across 72 ordinary body types with flat weight and a full log, it was silent for 46 when the log averaged 90% of target. Half-logged days (breakfast only) also silence it. And a person logging 740 kcal a day over target is told "your log is solid" and offered a cut.
3. **Variety (row 28): "exceeds" becomes "meets".** It is excellent for ordinary diets, as measured. For restricted diets it collapses: a vegan who also avoids soy got seitan in 112 of 112 servings and the same breakfast for 28 days.

**Four things the assessor missed or under-read**

- **"Low-FODMAP" is on the diet list and is not delivered.** It is a diet the NHS says a dietitian recommends. The app's filter for it lets through milk, yoghurt, wheat bread and pasta, beans, chickpeas, lentils, honey, apples, cauliflower and mushrooms.
- **Small older women are given about 1,000 to 1,100 kcal a day as "upkeep"**, beside a sentence saying the app never goes below 1,400 kcal for women.
- **A pregnant woman is served protein shakes** as snacks, on top of the high protein the assessor found.
- **When a meal has no dishes at all, the app enlarges the other meals to carry the whole day** and still grades the day "on target". The assessor saw this happen for keto and read it as a keto problem. It is a general fault, and the code's own note says it must never happen.

**Corrected scores**

| Area | Assessor | Mine | Why |
|---|---|---|---|
| 1. Intake and assessment | 5 | 5 | Confirmed |
| 2. Energy targets and how they are adjusted | 6.5 | **6** | The fat-loss review is silent in most ordinary stalls; small older women get about 1,000 kcal |
| 3. Protein, carbohydrate and fat | 7 | 7 | Keto is less broken than reported; protein crowding is confirmed |
| 4. Diet quality and nutrient adequacy | 3.5 | 3.5 | Confirmed by my own runs |
| 5. The meal plan itself | 7.5 | 7.5 | Keto softened; restricted-diet variety and the "folded meal" fault added. They cancel out |
| 6. Flexibility and sticking to it | 7.5 | 7.5 | Grading confirmed by test; the rest not re-tested |
| 7. Allergens, medical diets, special groups | 6 | **5.5** | Low-FODMAP offered and not delivered; protein shakes in pregnancy |
| 8. Monitoring, plateaus, under-eating | 6 | **5** | The review's silences; fast loss at the lean edge is ignored; nothing at all outside fat-loss goals |
| **Whole domain** | **6** | **6** | The average of my eight is 5.9 |

Revised count of the 40 standards: **exceeds 3, meets 11, partly 16, misses 10** (the assessor had 4, 11, 14, 11).

## How I checked

- **Ran the app's real code** for my own made-up people: the target calculator on about 40, the plan-maker and week-builder on 17 people for 28 days each, the fat-loss review in 18 situations plus a 72-body grid, and the diet filter on about 110 foods and all 813 library dishes.
- **Searched the whole codebase**, including the server functions, for every capability the assessor said was missing.
- **Opened the outside sources** behind the rows that carry the scores (table below).
- **Checked each owner's ruling** the assessor cited against the dated lines in the app's standing notes.

**One limit shared with the assessor.** Neither of us could reach the AI meal writer or the live AI coach. For keto and low-carb I replaced the writer with 26 low-carb dishes I wrote myself. That is closer to the real thing than a library-only stand-in, but it is still a stand-in.

## 1. Rows where I changed the verdict

| Row | Assessor | Mine | What I found | Evidence |
|---|---|---|---|---|
| 9. Corrects the estimate from the person's own weight | Meets | **Partly** | The order of steps is right where it speaks. It is silent when the logged food averages under the floor (the higher of resting burn and 1,400 or 1,800 kcal). For people whose target is held at the floor, a log averaging 95% of target is enough to silence it. Of 72 body types (BMI 20 and over, flat weight, every day logged): silent for 30 when the log averaged 95% of target, 46 at 90%, 51 at 85%. Days with only a breakfast logged count as days of eating very little, so a patchy logger gets silence, not "log every day". A person logging 2,300 kcal against a 1,559 target is told "your log is solid" and offered a 132 kcal cut. A woman at BMI 19.9 losing 1.5% a week is told nothing, not even the "add food back" offer. The app's own rulebook (tree 4.5, step 7) says to stop the deficit below BMI 20; the app only goes quiet | `margin.ts` and `margin.out`; `partial.ts` (cases A to D); `targets2.out` section 5 (V6, V7, V8); `src/lib/fat-loss-trend.ts:147-166` (the silence test at line 164 counts any day with food, where the logging test at line 213 counts only days at half the target or more); rulebook lines 2203-2225 |
| 17. Delivers the eating style it offers | Misses | **Partly** | With 26 hand-written low-carb lunches and dinners offered raw to the app's own checks: dinner served on 28 of 28 days for both people, calories 0.1% and 0.4% from target, protein met. Low-carb woman: 77 to 92 g of carbohydrate a day (about 22% of energy), which is a low-carb diet. Keto man: 117 to 131 g a day, which is not ketogenic. The screen shows carbohydrate targets of 151 g and 203 g, contradicting the food. The app's checks refused 11 of the 21 dishes they looked at, because a fatty low-carb plate cannot reach a meal that is 36% protein. Choice was thin: 6 and 8 different dishes in four weeks, and only 2 or 3 different dinners. The keto man got steak or lamb mince on 28 of 28 nights (about 2.7 kg of red meat a week). The assessor's "no dinner" is what happens only if the writer returns nothing; I reproduced that too | `keto1.ts` (every library dinner holds a starch: potato in 53, white rice in 49, pasta in 27 of 230); `keto2.ts` and `keto2.md` (K1, K2, and K3 for the no-writer case); `keto3.out` (dishes accepted and refused); `supabase/functions/generate-meals/index.ts:103` (what the writer is told); `src/lib/meal-generation.ts:540-700` (the checks) |
| 28. Variety across the week | Exceeds | **Meets** | Confirmed for ordinary diets: 66 to 75 different dishes in four weeks. Not for restricted ones. Vegan and soy-free woman: 13 dishes in 112 servings, one breakfast for 28 days, seitan in every serving (still true at the lower beginner protein level). Kosher, nut-free and egg-free man: the same salmon dinner four nights in week one. Low-carb: 6 to 8 dishes | `weeks2-aem.md` (person a), `seitan.out`, `weeks2-bcdfg.md` (person g), `keto2.md` |

## 2. Rows where the verdict stands but the assessment needs correcting

| Row | Verdict (unchanged) | Correction | Evidence |
|---|---|---|---|
| 1. Assessment before planning | Partly | "Mediterranean changes nothing" is true of the filter only. The AI meal writer is told to lean towards olive oil, fish, pulses and wholegrains and to keep red and processed meat occasional | `supabase/functions/generate-meals/index.ts:132` |
| 6. Energy from real training load | Misses | Confirmed, with a sense of size. Using the app's own formula for a sport, three 45 to 60 minute lifting sessions cost a 70 kg person about 60 kcal a day, inside the equation's own error. The gap matters for heavy trainers (150 to 250 kcal a day, as the assessor said) and for small older people. The code's own note wrongly says gym sessions are already counted | `confirm.out` (man 52: upkeep 2,070 with no training and with six long sessions); `src/lib/setup-sports.ts:138-166` |
| 7. Moderate pace and no clinical-range intakes | Meets | Holds for deficits. It does not hold for small older women, whose "upkeep" is itself in the range NICE reserves for specialist services: woman of 80, 45 kg: 992 kcal; woman of 70, 48 kg: 1,103 kcal. The targets sheet tells the first that her target is upkeep because a cut "would go below 1,400 kcal for women ... the lowest the app sets" | `targets2.out` sections 1 and 2; `weeks2-aem.md` (persons e and m: fibre 15 to 18 g, under 5 portions of fruit and vegetables on most days); `src/lib/coach-voice.ts:1220` |
| 10. The same check for other goals | Misses | Not quite "nothing". Home shows weekly weight averages, and the AI coach is handed the weekly rate of change on every turn, so it can answer if asked. Nothing prompts it and it has no means to change the target. Worse than reported in one way: a woman on a maintenance goal losing 1.2% a week while logging 1,100 kcal also hears nothing | `confirm.out`; `chat-gemini/index.ts:3712` (weight trend in the coach's facts); `fat-loss-trend.ts:150` |
| 13. Protein matched to the group | Partly | The standard is mis-stated. The 2026 position stand gives 1.2 to 1.6 g per kg for the general population and 1.6 to 2.2 "combined with resistance training". The app's users are given resistance training, so 2.0 sits inside the right range. The real fault is protein as a share of energy on small plans: 33 to 45% in the runs, and the meals then serve 5 to 16% above target (2.2 to 2.5 g per kg as eaten) | Source opened (table below); `weeks2-*.md` protein lines for all 14 people |
| 21. Fish | Misses | Confirmed (a man was served 10.4 oily portions in one week, a woman of 24 got 3.6). The NHS limit of two is for "girls, women who are planning a pregnancy or may have a child one day, and pregnant and breastfeeding women", not "before the menopause". The estimate counts raw weight, so it runs about a fifth high | `weeks2-bcdfg.md` (b), `weeks2-hijkln.md` (h); NHS fish page |
| 34. Allergens | Partly | One of the assessor's examples is wrong for the UK: the leading fish fingers contain fish and wheat, not egg. I could not check the other brand examples. The general point (common shop foods with unmarked allergens) stands. Two more small gaps: parmesan and pesto pass "vegetarian"; soy yoghurt, tofu, soy milk and peanut butter pass "paleo" | Retailer listings for Birds Eye cod fish fingers (search extract); `probes2.out` |
| 35. Pregnancy | Partly | (c) is narrower than stated: 200 kcal over is graded "a little off" only when the target is under 2,000 kcal (1,954 target: 200 over is amber, 194 over is green; 2,200 target: green). Add: 76 of the 794 library dishes that pass the pregnancy rule contain protein powder, and a pregnant vegetarian at BMI 38 was served 189 g of protein a day with "Protein shake with milk" as a snack. The rule does not exclude alcohol or caffeine, though no library dish contains alcohol | `targets2.out` section 4; `probes3.out`; `weeks2-hijkln.md` (k) |
| 39. Watching behaviour | Partly | "Loss over 1% a week brings an offer of 150 kcal back" needs two limits: never in about the first five weeks, and never at a BMI under 20, where the review is silent | `targets2.out` V3 and V8; `fat-loss-trend.ts:156 and 227` |

## 3. Rows I confirmed by my own test

| Row | Verdict confirmed | My test | Evidence |
|---|---|---|---|
| 2, 36, 38 | Partly, Misses, Misses | No code anywhere mentions breastfeeding or asks about eating disorders. The coach is told to name "a doctor" for disordered eating; Beat is not named. Numbers-off mode is not offered at setup | Code search (zero hits for "breastfe"; "Beat" only as an ordinary word); `_shared/coach-rules.ts:43`; setup question list at `onboarding-slots.ts:984-1161` |
| 3 | Partly | Ticking diabetes leaves the target identical (1,452 kcal, 120 g protein). The line shown is about exercise only | `targets2.out`; `src/lib/health-conditions.ts:217` |
| 4, 12 | Meets | The targets sheet names the floor that held the number and the weight protein was worked out from | `coach-voice.ts:1211-1232` |
| 8 | Meets | No deficit for a boy of 17 at BMI 36, a pregnant 16-year-old, or BMI 18.48. BMI 18.5 exactly gets a deficit | `targets2.out` section 1 |
| 10, 11 | Misses, Partly | Muscle-gain goal while losing 0.6% a week: nothing said. Surplus of a flat 300 kcal: +11% for an active man, +17% for a small woman | `confirm.out`; `targets2.out` |
| 14, 15 | Partly, Meets | Conditioning goal: woman of 70, 48 kg, gets 55 g of protein (1.15 g per kg), 15 to 17 g a meal as a target and 16 to 24 g as served. Everyone else got 0.4 g per kg or more per main meal | `targets2.out` section 3; `weeks2-aem.md` (e) |
| 16, 32 | Meets | A day with 20 g of carbohydrate and 150 g of fat is graded fine if calories and protein are met. Protein counts as met at 90% | `targets2.out` section 4 |
| 18, 19, 22 | Partly, Misses, Misses | My estimates (the assessor's estimator, which I read and found sound): fibre 15 to 25 g on plans under 1,600 kcal, with no day at 30 g for a typical dieting woman; red and processed meat 640 to 1,550 g a week for a man gaining muscle | `weeks2-*.md` |
| 23 | Misses | No code or coach instruction mentions B12, vitamin D, folic acid, iodine or calcium | Code search |
| 25 | Exceeds | 12 of my 14 awkward people (every one except the two low-carb diets): all 28 days inside the planner's limits, calories 0.3 to 0.6% from target on average, worst single day 2.3% | `weeks2-*.md` |
| 26 | Exceeds | 1,631 ingredient lines over three people: every one found in the food table; only ready-made foods (mashed potato, cooked polenta) are in a cooked state | `rawcheck.out` |
| 27, 30, 33 | Partly, Misses, Partly | 482 foods; no barcode, budget or household setting; five alcohol entries, calories only | `probes3.out`; code search |
| 29 | Meets | Typical main plate 280 to 870 g. One more odd extreme: a two-meals-a-day man was given a dinner of 5 eggs plus 200 g of egg white, and a 1,317 g plate | `weeks2-hijkln.md` (l) |
| 37 | Partly | The coach is told the person's age but has no rule for under-18s | `chat-gemini/index.ts:3687`; search for age rules |

Not re-tested, taken on the assessor's and the notes' evidence: rows 5, 20, 24, 31, 40, and the eating-out and freestyle parts of rows 32 and 33.

## 4. The outside standards: did the source say what the row claims?

| Standard (rows) | Result | Source |
|---|---|---|
| Fibre 30 g a day; adults average about 20 g (19) | Confirmed | NHS, "How to get more fibre into your diet" (opened) |
| At least 2 portions of fish a week, 1 oily, 140 g a portion; oily fish maximum 2 for some women, 4 for men (21) | Confirmed, with the wording correction in section 2 | NHS, "Fish and shellfish" and "Breastfeeding and diet" (opened) |
| Red and processed meat: cut to 70 g a day, cooked weight (22) | Confirmed | NHS, "Meat in your diet" (opened) |
| 5 portions of 80 g (18) | Confirmed | NHS, "5 A Day portion sizes" (opened) |
| Lose 0.5 to 1 kg a week; diets under 800 or 1,200 kcal only with a dietitian (7) | Confirmed in the NHS's words. NICE's own page could not be opened | NHS, "Obesity" (opened) |
| Pregnancy: +200 kcal in the last three months; no intentional weight loss. Breastfeeding: +330 kcal for the first six months (35, 36) | Confirmed. The 330 assumes the mother loses about 0.8 kg a month, so slow loss is expected; the app's full deficit on top is too much | SACN, "Nutrition and maternal weight outcomes", summary (opened) |
| Pregnancy: 4 cans of tuna, 2 portions of oily fish, 200 mg of caffeine (35) | Confirmed | NHS, "Foods to avoid in pregnancy" (opened) |
| Protein: 1.2 to 1.6 g per kg for the general population; 1.6 to 2.2 with resistance training; 1.9 to 3.2 for lean trained people in a deficit; lose 0.5 to 1.0% a week; 7 to 14-day averages plus one other measure; at least three protein meals (7, 9, 12, 13, 15) | Confirmed, number for number. Row 13 applied the wrong band (section 2) | ISSN position stand on diets for weight reduction, October 2026 (opened) |
| 1.4 to 2.0 g per kg for most people who exercise (14) | Confirmed | ISSN position stand on protein, 2017 (opened) |
| A 5% against a 15% surplus; 17 people; faster gain mostly adds fat (11) | Confirmed | Helms and colleagues, 2023 (opened) |
| More than 28 days of daily weights for a firm estimate (9) | Confirmed | Hall and Chow, 2011 (opened) |
| Apps under-read energy by 202 kcal a day; 57 with the same food table (27) | Confirmed | 2021 meta-analysis of diet-record apps (opened) |
| Nutrient shortfalls under 1,200 kcal (women) or 1,800 (men); avoid prolonged protein above 2 g per kg (3, 23) | Confirmed | Joint advisory on GLP-1 therapy, 2025 (opened) |
| High-protein supplements in pregnancy "may be harmful" (35) | Confirmed from a search summary only: one trial, more small-for-dates babies | Cochrane review CD000032, 2015 (not opened in full) |
| See a GP; Beat (38, 39). Vegans: B12, iodine, selenium, calcium, vitamin D. Vitamin D in autumn and winter (23). 14 units (33). 6 to 8 glasses (24) | Confirmed | NHS pages (opened) |
| Low-FODMAP is recommended by a dietitian and cuts some fruit and vegetables, milk and wheat (my addition) | Confirmed | NHS, "IBS: further help and support" (opened) |
| **Could not confirm:** NICE NG246 and NG69 (800 to 1,200 kcal wording, under-18s, eating-disorder screening); the kidney-disease ceiling of 1.3 g per kg; 25 to 30 g of protein a meal for older adults; SACN's activity levels | The sites could not be reached or blocked automated reading | |

## 5. The "deliberately different" verdicts: are the cited rulings real?

All are real and correctly dated in the app's standing notes. Four are described a little wrongly.

| Cited as | In the notes | Comment |
|---|---|---|
| Shorter setup, 14 Nov | "Setup should get SHORTER, not longer", 14 Nov 2026 | Correct |
| Keto caveat on the picker, 20 Sep | "say it on the setup screen", 20 Sep 2026, over building a true keto target and over removing Keto | Correct |
| One set of numbers a day, 25 Nov | "Take it out", 25 Nov 2026 | Correct |
| The week decides, protein a floor, 11 Dec | "yes, go ahead with all six changes", 11 Dec 2026 | Correct |
| Maintenance plus midwife in pregnancy, 15 Nov; oily fish cap | 15 Nov 2026; the cap is a separate ruling of 1 Dec 2026 | Correct |
| 16 and over, 26 Nov | "16+, setup stops younger", 26 Nov 2026 | **The ruling set the age limit only.** Nobody ruled that 16 and 17-year-olds should see full numbers, so "full numbers for 16 and 17-year-olds (26 Nov)" overstates it |
| "Health conditions never change food", 14 Nov | "Fold into injuries" and "Yes, build it", 14 Nov 2026; the built description says food never changes | Correct in substance |
| Silence on eating very little, 11 Dec | Listed among the review's silent cases, with the wording reserved for the owner | **Not a ruling to stay silent.** It is an unfinished piece waiting for his words |
| The 0.5% pace, floors and plateau order, 11 Dec | Built on his "start the next research changes"; the numbers were the project lead's decision | **Approved by him, not chosen by him** |
| Simple meals by default, 23 Nov | The lead's decision on his "do whatever you think is best" | Same |
| Kind line after a bad food day, 19 Dec, not built | In the playbook of 19 Dec; no code for it | Correct |
| Open question on "usually contains" | Listed as open and his | Correct |

## 6. Faults and strengths the assessor missed

**Faults**

| What | Consequence for a real person | Evidence |
|---|---|---|
| The fat-loss review is silent when the log averages under the floor, including half-logged days | The commonest stall, a small or desk-based dieter whose log reads a little under target, gets no message at all | `margin.out`, `partial.out` |
| A log well over target still gets "your log is solid" and a cut | The person is told to aim lower when the plan is simply not being followed | `targets2.out` V6 |
| Fast loss at a BMI under 20 gets no response, and BMI 18.5 to 20 gets a full deficit | The lean person losing fastest is the one nobody speaks to | `targets2.out` V8 and section 1 |
| Low-FODMAP is offered and passes milk, wheat, pulses, honey, apples, cauliflower and mushrooms | A person with IBS gets a "low-FODMAP" week with black bean stew, pasta, couscous, honey and cottage cheese. 230 of the 536 library dishes that pass contain a classic high-FODMAP food | `probes2.out`, `probes3.out`, `weeks2-bcdfg.md` (c) |
| Upkeep of about 1,000 to 1,100 kcal for small older women | A woman of 70 who trains is planned 1,107 kcal and 55 g of protein, beside words saying the app never goes below 1,400 | `targets2.out`, `weeks2-aem.md` |
| A meal with no dishes is folded into the others | With no dinners saved, lunch became a 1,330 kcal salad with 420 g of tempeh and the day read "on target". The screen does say "No dinner yet" with a retry button, but not that lunch has doubled. The coach is told never to say the calories were moved | `fold.out`; `src/lib/meal-generation.ts:2151` (a meal counts as missing only if it is listed with an empty list) and the note at lines 2280-2286 |
| High protein on a small plan forces narrow food | Vegan and soy-free at 1,399 kcal: wheat protein (seitan) at every meal for four weeks, which is also a poor single source of protein | `seitan.out` |
| Protein shakes in pregnancy | Served as snacks while the plan already runs at about 29% protein | `probes3.out`, `weeks2-hijkln.md` (k) |

**Strengths**

| What | Evidence |
|---|---|
| The plan lands on the numbers for awkward people too: four allergens at once, halal and dairy-free at 4,053 kcal, two meals a day, 992 kcal | `weeks2-*.md` |
| "Add food back" is not held up by a patchy log; at the floor only steps are offered, never a cut; the first fortnight's water loss is not read as "too fast" | `targets2.out` V1, V3, V4 |
| Kosher refuses meat and dairy in one dish; vegetarian refuses chicken stock, fish sauce and Worcestershire sauce; foods it does not know are refused | `probes2.out` |
| An empty meal is announced in plain words with a retry | `src/lib/empty-meal.ts:24-37` |
| The coach's medical-scope filter treats supplements, pregnancy and conditions as a protected band in code, not only in instructions | `chat-gemini/medical-scope.ts:490-501` |

## 7. The recommended changes: what I would add, drop or reorder

**Add**

| Change, as the person would see it | Size | Decision |
|---|---|---|
| **Mend the fat-loss review's silences.** Count only fully logged days when judging "eating very little". When a full log reads under the floor and weight is flat, ask the person to check the log. When the log reads well over target, say so and offer no cut. Let "add food back" appear at any BMI | Small | Coaching for the logic; owner for the words |
| **Low-FODMAP:** take it off the list, or label it "only with your dietitian" and filter the main groups (milk, wheat, pulses, honey, certain fruit and vegetables) | Small | Owner |
| **No plan under about 1,200 kcal without a flag.** When upkeep itself comes out that low, say it is a rough estimate, count the training, and never show the "never below 1,400" sentence beside a 992 kcal target | Small | Coaching; owner for the words |
| **Never enlarge the other meals when a meal has no dishes.** Show the day as short of a meal | Small | Coaching |
| **While pregnant, leave out protein-powder dishes** (joins the assessor's item 4) | Small | Owner |

**Change**

- **Item 5 (keto and low-carb).** Drop "no dinner and a giant salad" as the reason. The reasons that stand: keto is not ketogenic, the carbohydrate and fat figures on screen contradict the food, and choice is thin. Low-carb can stay with its caveat if the carbohydrate and fat figures are hidden or reset for that diet. Keto should be renamed or removed.
- **Item 7 (protein).** Do not lower everyone to 1.6 g per kg. The evidence gives 1.6 to 2.2 for people who lift, which is who the app trains. Cap protein at about a third of energy, start the reference weight lower than BMI 30, and keep the floor of 1.4 on a conditioning goal (1.2 for older adults).
- **Item 2.** Split it. Checking muscle-gain and maintenance goals against real weight helps everyone on those goals. Counting the plan's own training matters mainly for heavy trainers and small older people.

**My order**

1. Respond to under-eating, ask at the door, refuse an unhealthy goal weight, and no deficit by default at BMI 18.5 to 20 (assessor's 1 and half of 10).
2. Mend the fat-loss review's silences (new).
3. Pregnancy and breastfeeding (assessor's 4).
4. One question on medical diets and medicines, and the low-FODMAP fix (assessor's 9, moved up, plus new).
5. Check every goal against real weight; count the plan's training; flag plans under 1,200 kcal (assessor's 2, plus new).
6. Fibre, saturated fat, salt, sugars and food-group marks in the food table, then use them (assessor's 3).
7. Mark "usually contains" allergens (assessor's 6).
8. Keto and low-carb put right, and the folded-meal fault (assessor's 5, moved down).
9. Protein capped as a share of energy (assessor's 7, reworded).
10. Diet-specific nutrient lines, and a gentler default for 16 and 17-year-olds (assessor's 8 and the other half of 10).

Items 2 to 4 move up because each is small and removes a risk for a named group.

## 8. What I could not check


- **The AI meal writer and the live AI coach.** Everything about what the writer produces for keto, low-carb or any other diet, and what the coach says about food, is untested by both of us.
- **Real users' saved meals and real conversations.**
- **NICE guidance, the kidney-disease protein ceiling, per-meal protein for older adults and SACN's activity levels** (section 4).
- **Brand recipes** behind the allergen examples, apart from one.
- **The saturated-fat estimates** (row 20), the shopping list and swaps (row 31), eating out and freestyle days (rows 32 and 33), and the comparison with other apps. I did not re-run these.
- **Screens.** I ran the code behind them, not a phone. Where I quote on-screen words, they are the sentences the code builds.

## Appendix: my scripts and outputs

All in `/tmp/claude-0/s/569630305575/scratchpad/research-scratch/verify-nutrition/`. Each was run from the app folder with `NODE_ENV=production npx tsx <script>`.

| File | What it does | Output |
|---|---|---|
| `targets2.ts` | Target calculator on 40 awkward people; the day grade at its edges; the fat-loss review in 11 situations | `targets2.out` |
| `margin.ts` | 72 fat-loss body types: when does the review go silent? | `margin.out` |
| `partial.ts` | Half-logged days and near-target logs against the review | `partial.out` |
| `confirm.ts` | Rows 6 and 10 for my own people | `confirm.out` |
| `harness.ts`, `weeks2.ts` | Plan-maker and week-builder for 14 awkward people, 28 days each | `weeks2-aem.md`, `weeks2-bcdfg.md`, `weeks2-hijkln.md` |
| `keto1.ts`, `keto2.ts`, `keto3.ts` | Why no library dinner passes keto; keto and low-carb weeks with hand-written low-carb dishes, and with none; how many of my dishes the app accepted | `keto1.out`, `keto2.md`, `keto3.out` |
| `fold.ts` | Where a missing dinner gets folded into lunch | `fold.out` |
| `seitan.ts` | The vegan, soy-free woman at two protein levels | `seitan.out` |
| `probes2.ts`, `probes3.ts` | Diet filter: low-FODMAP, paleo, halal, kosher, vegetarian, gluten-free, pregnancy; counts over the 813 library dishes | `probes2.out`, `probes3.out` |
| `rawcheck.ts` | Are served ingredients counted raw or dry? | `rawcheck.out` |
| `web/` | The NHS and SACN pages as fetched | text files |
