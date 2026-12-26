# How the Personal TrAIner app sets food targets and builds, serves and adjusts meals today

Scope and how to read this. Everything describes the app's `main` branch at commit 3b9f7d0a (read-only checkout at `/tmp/claude-0/s/569630305575/scratchpad/audit-main`). File references are to that checkout, written `file:line` (`src/lib/` is dropped where obvious: `macro-calculator.ts:176` means `src/lib/macro-calculator.ts` line 176). "Run" means a script I ran on 24 Dec 2026; my own scripts and outputs are in `/tmp/claude-0/s/569630305575/scratchpad/research-scratch/app_nutrition_engine/` (`run.ts`, `grid.ts`, `sweep.ts`, `targets.ts`, `probes.ts`, `foods.ts`, `nutrients.ts`; the app's own measuring scripts are saved there as `m-*.txt`). Nothing is a recommendation or a mark. Three unmerged branches (coach messages, watch fixes, phone fixes) exist and are not described.

The one big limit: the AI meal writer needs a network key and could not be run. Real new plans hold up to 7 AI-written dishes a meal plus library dishes up to 100 a meal; my weeks stand in library dishes for the AI's seven. No real person's saved meals were seen.

## Which answers about a person change their targets or their meals, and how? Which are collected and ignored?

### Takeaway
Calorie and macro targets come from nine things only: sex, age, height, weight, daily activity, goal, training experience (beginner or not), any other sport with its days, and the macro-split choice, plus pregnancy. How often, how long and how hard the person trains in the app, their planned cardio and running, sleep and stress, medical conditions other than pregnancy, and diet type do not move the numbers. Meals are shaped by diet and allergies, foods to avoid, likes, meals a day, snacks, cooking time, breakfast skipping, leftovers and variety settings.

### Cited Findings

**What reaches the calorie and macro targets**
- Resting energy is Mifflin-St Jeor, using weight, height, age and sex (male +5, female -161) — [`macro-calculator.ts:87-92`]. Setup asks for sex as "should I use the male or female formula?" with only those two options — [`onboarding-slots.ts:818-819, 1080`].
- Daily burn = resting energy x activity: sedentary 1.2, light 1.375, moderate 1.55, very active 1.725; a fifth level (1.9) exists in code and is deliberately not offered — [`macro-calculator.ts:12-18`; `onboarding-slots.ts:373-388`].
- The activity question is "Outside of training, how active are your days?" — [`onboarding-slots.ts:987`]. If someone types a step count instead, it is mapped: under 5,000 sedentary, under 7,500 light, under 12,500 moderate, else very active — [`onboarding-capture.ts:244-257`].
- **Gym sessions, planned cardio days and running in the app's own plan add no energy to the target.** Only "another sport" does: (MET - 1) x weight x 1 hour per class day, spread evenly over the week — [`macro-calculator.ts:98-107`; `setup-sports.ts` "WHAT A SPORT COSTS IN ENERGY", `sportSessionKcal`, `sportKcalPerWeek`]. Run: the same woman (72 kg, light, fat loss) gets 1,559 kcal whether she trains 2 days or 6 days of 60-90 minutes with 3 cardio days; three weekly running classes recorded as another sport raise it to 1,782 — [run `targets.ts`]. Calories burned on a recorded walk, run or watch workout never change the target — [`supabase/functions/_shared/app-decisions.ts:454-455`].
- Goal: fat loss sets a deficit (next section); muscle growth adds a flat 300 kcal to everyone; functional strength and conditioning are maintenance — [`macro-calculator.ts:209-223`].
- Protein, default "Balanced" split: 2.0 g/kg; "Higher protein" 2.4; "Lower carb" 2.0; "Higher carb" 1.8. A beginner gets 0.4 g/kg less, never below 1.6 — [`macro-calculator.ts:248-275`]. Custom sliders allow 1.6-2.4 g/kg protein and 20-35% fat — [`macro-calculator.ts:284-285`].
- Fat is a share of calories (25% default, 20% or 35% on other presets) and never under 0.6 g/kg; carbohydrate is what is left, never under 50 g — [`macro-calculator.ts:287-340`].
- Conditioning goal ignores all of that and uses 20% protein / 25% fat / 55% carbohydrate — [`macro-calculator.ts:368-377`]. So protein per kilo depends on calories: 95 kg active man 166 g (1.75 g/kg); 50 kg sedentary woman 70 g (1.4 g/kg); 72 kg light woman 98 g (1.36 g/kg) — [run `targets.ts`].
- Above a BMI of 30 a "reference weight" (weight at BMI 30 plus a quarter of the excess) sets protein and the fat floor; energy still uses real weight — [`macro-calculator.ts:77-85, 380`].
- Pregnant (a tick in the injuries/health question or on Profile): fat loss and muscle growth count as maintenance; no pregnancy calories are ever added; Nutrition says to check calories with a midwife or GP — [`health-conditions.ts` `nutritionGoalOf`, `PREGNANCY_CALORIE_LINE`; `src/components/NutritionDisplay.tsx:523`]. Run: goal conditioning while pregnant keeps the 20/25/55 split, so 98 g protein rather than 144 g for the same woman — [run `targets.ts`].
- Missing sex, height, weight or age means no target at all, never a guess — [`macro-calculator.ts:54-58, 385-388`].

**What reaches the meals**
- Diets and allergies are hard filters; foods to avoid are a hard filter; both are applied to every dish — [`meal-generation.ts:596-657`].
- Meals a day (2, 3 or 4) and snacks set how the day is split — [`meal-generation.ts:84-168`]:

| Meals | Breakfast | Lunch | Dinner | Snack |
|---|---|---|---|---|
| 2 | 45% | - | 55% | - |
| 2, breakfast skipped | - | 45% | 55% | - |
| 3 | 30% | 35% | 35% | - |
| 3 + snack | 27% | 31.5% | 31.5% | 10% |
| 4 | 25% | 30% | 30% | 15% |
| 4, "no snacks" | 29% | 35% | 35% | - |

  Every macro takes the same share as calories, so protein is not spread evenly between meals and snack. "4 meals" means three meals plus a bigger snack slot, not a fourth main meal.
- Cooking time: Quick takes only simple dishes, Moderate lets proper recipes be up to a quarter, Happy to cook has no limit; a "simple" dish is five main foods or fewer (a snack two) with nothing to shape, layer, batter or make a sauce from — [`meal-effort.ts:25-78`].
- Likes and usual meals are favoured (details in question 3). Favourite cuisines and breakfast style (quick and cold, cooked) steer the AI writer and add to the library ranking — [`meal-library.ts` `chooseFromLibrary`; `generate-meals/index.ts:174-234`].
- "Usually skip" breakfast only removes breakfast on two meals a day; on three or four it just asks the AI writer for a lighter breakfast while the day still gives it 25-30% — [`meal-generation.ts:98-109`; `generate-meals/index.ts:177`].
- Profile-only settings, not asked in setup: cook once eat twice (on unless turned off), meal variety (variety / some / same), meals cooked for me, show numbers, macro split (on Nutrition), step target, due date, allergy card — [`src/components/ProfileScreen.tsx:2227-2233`; `meal-rotation.ts:282-343`; `src/components/NutritionDisplay.tsx:1005`; `allergies.ts`].

**Collected, but not used for food targets or meals**
- Training days, session length, equipment, training style, cardio feeling, cardio days, running goal, recovery (sleep and stress), injuries, high blood pressure, heart condition, diabetes or pre-diabetes, blood thinners: none is read by the calculator or the meal code — [search of `macro-calculator.ts`, `nutrition-targets.ts`, `meal*.ts` for those fields returned nothing; run `targets.ts`: low recovery and diabetes leave the target at 1,559 kcal]. The health-conditions file says this is deliberate: "It never changes food" — [`health-conditions.ts:12`].
- Diet type does not move the numbers: vegan and keto give the same targets as no diet — [run `targets.ts`].
- Recorded only if the person volunteers it, never asked: other sports, favourite cuisines, breakfast style, name of kit — [`onboarding-slots.ts:1351-1378`]. So someone who does Muay Thai three times a week and does not mention it has that energy left out.
- Not asked anywhere in the setup list: target weight or pace, body fat, dieting history, eating-disorder history, menstrual status, breastfeeding, alcohol, current intake, budget, household size, shift work, food skills beyond cooking time, supplements — [the full list of setup questions is `onboarding-slots.ts:984-1161`; a search for "breastfe" in `src` and `supabase/functions` returned nothing; the health list holds five items, `health-conditions.ts:24-30`].

**One person, one answer changed at a time** — [run `targets.ts`; "floor" is what held a fat-loss target up]

```
SAM, one answer changed at a time
as she is                                                  1559 kcal  P144 C149 F43  upkeep 1953 floor - (Fat-loss deficit)
activity sedentary                                         1419 kcal  P144 C114 F43  upkeep 1704 floor bmr (Fat-loss deficit)
activity moderate                                          1806 kcal  P144 C195 F50  upkeep 2201 floor - (Fat-loss deficit)
activity active                                            2053 kcal  P144 C241 F57  upkeep 2450 floor - (Fat-loss deficit)
activity very_active                                       2304 kcal  P144 C288 F64  upkeep 2698 floor - (Fat-loss deficit)
goal hypertrophy                                           2255 kcal  P144 C278 F63  upkeep 1953 floor - (Hypertrophy surplus)
goal functional                                            1954 kcal  P144 C223 F54  upkeep 1953 floor - (Maintenance adjustment)
goal conditioning                                          1954 kcal  P98 C269 F54  upkeep 1953 floor - (Conditioning adjustment)
experience beginner                                        1559 kcal  P115 C178 F43  upkeep 1953 floor - (Fat-loss deficit)
experience intermediate                                    1559 kcal  P144 C149 F43  upkeep 1953 floor - (Fat-loss deficit)
experience advanced                                        1559 kcal  P144 C149 F43  upkeep 1953 floor - (Fat-loss deficit)
split higher_protein                                       1559 kcal  P173 C120 F43  upkeep 1953 floor - (Fat-loss deficit)
split lower_carb                                           1557 kcal  P144 C108 F61  upkeep 1953 floor - (Fat-loss deficit)
split higher_carb                                          1559 kcal  P130 C163 F43  upkeep 1953 floor - (Fat-loss deficit)
male formula                                               1802 kcal  P144 C194 F50  upkeep 2181 floor minimum (Fat-loss deficit)
age 64                                                     1399 kcal  P144 C109 F43  upkeep 1746 floor minimum (Fat-loss deficit)
no weight given                                            NO TARGET
sex not given                                              NO TARGET
trains 2 days                                              1559 kcal  P144 C149 F43  upkeep 1953 floor - (Fat-loss deficit)
trains 6 days, 90 min                                      1559 kcal  P144 C149 F43  upkeep 1953 floor - (Fat-loss deficit)
running classes on 3 days (another sport)                  1782 kcal  P144 C189 F50  upkeep 2178 floor - (Fat-loss deficit)
low recovery                                               1559 kcal  P144 C149 F43  upkeep 1953 floor - (Fat-loss deficit)
diabetes                                                   1559 kcal  P144 C149 F43  upkeep 1953 floor - (Fat-loss deficit)
pregnant                                                   1954 kcal  P144 C223 F54  upkeep 1953 floor - (Maintenance while pregnant)
pregnant, conditioning goal                                1954 kcal  P98 C269 F54  upkeep 1953 floor - (Conditioning adjustment)
keto                                                       1559 kcal  P144 C149 F43  upkeep 1953 floor - (Fat-loss deficit)
vegan                                                      1559 kcal  P144 C149 F43  upkeep 1953 floor - (Fat-loss deficit)
trim of 150 taken                                          1419 kcal  P144 C114 F43  upkeep 1953 floor bmr (Fat-loss deficit)
two trims                                                  1419 kcal  P144 C114 F43  upkeep 1953 floor bmr (Fat-loss deficit)
on a maintenance break                                     1954 kcal  P144 C223 F54  upkeep 1953 floor - (Maintenance break)

UNDER 18, AND EDGES
17-year-old, fat loss                                      2888 kcal  P102 C440 F80  upkeep 2886 floor age (Fat-loss deficit)
17-year-old, muscle growth                                 3185 kcal  P102 C494 F89  upkeep 2886 floor - (Hypertrophy surplus)
17-year-old BMI 32 (101 kg), fat loss                      2810 kcal  P154 C373 F78  upkeep 2809 floor age (Fat-loss deficit)
BMI 18.6 woman 50.6 kg fat loss                            1399 kcal  P101 C161 F39  upkeep 1658 floor minimum (Fat-loss deficit)
BMI 16.7 woman muscle growth                               1934 kcal  P94 C268 F54  upkeep 1635 floor - (Hypertrophy surplus)
BMI 16.7 woman functional                                  1637 kcal  P94 C214 F45  upkeep 1635 floor - (Maintenance adjustment)
160 kg man 178 cm sedentary fat loss beginner              2547 kcal  P178 C299 F71  upkeep 3058 floor bmr (Fat-loss deficit)
conditioning, 95 kg man active                             3316 kcal  P166 C456 F92  upkeep 3317 floor - (Conditioning adjustment)
conditioning, 50 kg woman sedentary                        1403 kcal  P70 C193 F39  upkeep 1403 floor - (Conditioning adjustment)
78-year-old woman 48 kg functional, sedentary              1078 kcal  P77 C125 F30  upkeep 1078 floor - (Maintenance adjustment)

Sam split by meals
2 meals no snack {"breakfast":"702 kcal/65 g P","dinner":"857 kcal/79 g P"}
3 meals no snack {"breakfast":"468 kcal/43 g P","lunch":"546 kcal/50 g P","dinner":"546 kcal/50 g P"}
3 meals + snack {"breakfast":"421 kcal/39 g P","lunch":"491 kcal/45 g P","dinner":"491 kcal/45 g P","snack":"156 kcal/14 g P"}
4 meals + snack {"breakfast":"390 kcal/36 g P","lunch":"468 kcal/43 g P","dinner":"468 kcal/43 g P","snack":"234 kcal/22 g P"}
4 meals no snack {"breakfast":"459 kcal/42 g P","lunch":"550 kcal/51 g P","dinner":"550 kcal/51 g P"}
dinner out light {"calories":491,"protein":45,"carbs":47,"fat":14}
dinner out normal {"calories":663,"protein":45,"carbs":72,"fat":22}
dinner out big {"calories":835,"protein":45,"carbs":98,"fat":29}
```

### Inferences
- Because training energy is left out, "maintenance" for someone who lifts 4-6 days is an estimate of a day without the training. The app's correction for that is the weight trend, which acts by itself only for fat loss (see question 6).
- Because other sports are never asked about, the sport calories depend on whether the person happens to mention the sport.

### Gaps
- How often real people volunteer a sport or a cuisine in setup: needs the live database.

## For ten contrasting people, what are the targets and what does a real week of meals look like, in numbers?

### Takeaway
Fourteen invented people were run through the real target calculator, real plan-maker and real week builder. Calories land within about 1% every day. Protein typically lands 4-14% away from target, nearly always above. Eleven of fourteen get 16-23 different dishes in a week, and a vegan, gluten-free, nut-free woman on two meals gets 8 in 14 servings. Two plans break down: the keto man gets no dinner and the same roughly 1,330 kcal tempeh salad every lunch, and the 17-year-old gets 11 dishes in four weeks.

### Cited Findings
- Method — [run `run.ts`, output `weeks-B-diet-aware-writer.md`]. For each person: `computeTargets`, then the app's own `generateMealPools` with an in-memory stand-in for the database and with the AI writer replaced by a stand-in that hands back library dishes allowed by the person's diet and re-portioned to the meal's numbers, then `serveDates` for 28 days from Monday 4 Jan 2027 with leftovers on (the default). Fixed order, repeatable.
- Sensitivity — a cruder stand-in writer that ignores diet and numbers gave the same picture (`weeks-A-blind-writer.md`), except the 17-year-old's protein came out at about 200 g rather than 145 g against a 102 g target, and the pescatarian's month fell from 72 to 34 different dishes.
- Fibre, fruit and vegetables, fish and meat are MY estimates, not the app's: it holds none of them. Method and limits are under question 4.

| Person | Upkeep | Target kcal | P / C / F g | Different dishes, week 1 / 4 weeks | Fibre g/day | Fruit+veg portions/day | Oily fish portions by week | Red + processed meat g by week |
|---|---|---|---|---|---|---|---|---|
| 1 Sam, woman 34, 72 kg, fat loss | 1953 | 1559 | 144/149/43 | 23 / 73 | 21 | 6.3 | 0.4, 0.4, 0.4, 0.9 | 1419, 624, 700, 923 |
| 2 Marcus, man 28, 78 kg, muscle, quick cooking | 2744 | 3045 | 156/414/85 | 22 / 65 | 47 | 9.9 | 1.7, 4.1, 8.0, 5.8 | 385, 170, 220, 637 |
| 3 Fatima, woman 41, 68 kg, vegan, fat loss, beginner | 1592 | 1401 | 109/149/41 | 16 / 46 (21 servings) | 37 | 7.3 | 0 | 0 |
| 4 George, man 71, 74 kg, functional, beginner | 2014 | 2016 | 118/260/56 | 20 / 69 | 33 | 6.8 | 0, 2.0, 2.6, 1.4 | 559, 639, 1060, 991 |
| 5 Priya, woman 31, 70 kg, pregnant, goal fat loss | 1955 | 1954 | 140/227/54 | 23 / 74 | 30 | 7.2 | 0, 0.8, 0.4, 0 | 1279, 1120, 1131, 839 |
| 6 Dan, man 45, 122 kg, BMI 38, fat loss, beginner | 2543 | 2118 | 164/226/62 | 20 / 75 | 30 | 8.0 | 0.9, 1.1, 0, 1.0 | 813, 1547, 1640, 1028 |
| 7 Chloe, woman 24, 58 kg, conditioning, pescatarian | 2327 | 2329 | 116/320/65 | 22 / 72 | 48 | 9.5 | 2.2, 0, 0.4, 5.0 | 0 |
| 8 Kofi, boy 17, 64 kg, muscle, very active, beginner | 2886 | 3185 | 102/494/89 | 11 / 11 | 55 | 4.6 | 2.1, 1.6, 1.6, 1.6 | 365 each week |
| 9 Ines, woman 29, 47 kg, BMI 16.7, goal fat loss | 1669 | 1670 | 94/220/46 | 22 / 69 | 29 | 5.5 | 0.8, 2.5, 1.9, 0.9 | 551, 435, 565, 661 |
| 10 Omar, man 36, 84 kg, muscle, halal, Muay Thai x3 | 3056 | 3357 | 202/428/93 | 21 / 68 | 52 | 10.3 | 8.0, 3.2, 0, 3.7 | 892, 681, 1231, 60 |
| 11 Helen, woman 55, 63 kg, coeliac, dairy-free | 1642 | 1642 | 126/181/46 | 22 / 47 | 32 | 7.9 | 2.5, 0, 0, 0 | 211, 962, 1452, 1010 |
| 12 Tom, man 38, 95 kg, keto, fat loss | 2617 | 2094 | 190/203/58 | 8 / 14 (21 servings) | 57 | 9.2 | 0 | 105, 0, 215, 0 |
| 13 Aisha, woman 26, 61 kg, vegan + gluten-free + nut-free, 2 meals | 1848 | 1847 | 122/225/51 | 8 / 18 (14 servings) | 50 | 8.5 | 0 | 0 |
| 14 Edith, woman 75, 52 kg, fat loss, sedentary | 1144 | 1144 | 83/131/32 | 23 / 71 | 18 | 4.9 | 0.6, 1.7, 0.9, 0.9 | 701, 455, 734, 423 |

- A goal of fat loss with no deficit: Ines (BMI 16.7) and Edith (upkeep of 1,144 is already under the 1,400 floor) are both fed at upkeep — [same run; `macro-calculator.ts:176-191`]. Ines's screen label is still "Fat-loss deficit" with 0 beside it — [`macro-calculator.ts:439-445`; run output "Fat-loss deficit 1, held by floor: bmi"].
- Keto (Tom): the number of library dishes that pass the keto filter is 17 breakfasts, 1 lunch, 0 dinners, 70 snacks of 813 — [run `probes.ts`]. His plan therefore had 10 breakfasts, 1 lunch, 0 dinners; the lone lunch was enlarged to about 1,330 kcal and 105 g protein (410-420 g of tempeh with 230 g of salad leaves; lunch's normal share is 660 kcal) to make the calories up; served carbohydrate 127-147 g and fat 102-106 g against targets of 203 g and 58 g; the day is still graded "on target" because carbohydrate and fat are not graded — [run]. With the AI writer reachable he would get up to 7 AI dishes in each meal instead of an empty dinner; the library would add little, because no ingredient-legal keto day can meet the 203 g carbohydrate target within the planner's 25% band — [reading `meal-generation.ts:906-993, 1140-1146`; not run]. The screen says "No dinner yet. Nothing we tried fitted keto and your targets." with a way to try again — [`empty-meal.ts:32-46`; `src/components/MealPlan.tsx:781`].
- **Code and notes disagree here.** A comment says a missing meal is "NEVER silently folded into another slot's portions" and the coach is told never to say the calories were moved into other meals — [`meal-generation.ts:1524-1529`; `empty-meal.ts:48-51`]. In my run they were moved: the guard looks for a meal whose dish list is present but empty, and a meal with nothing saved has no list at all, so the day search treated Tom's day as complete and doubled lunch — [`meal-generation.ts:2153, 2287`; `meal-store.ts:844`; run `check.ts`, which printed lunch 1,331 kcal with no missing meal recorded].
- The teenager (Kofi): 494 g carbohydrate (62% of energy) and 102 g protein. That mix is so lean that the planner finds no day inside its own bands, so the library is refused dish by dish and he keeps only the first 7 a meal — [run; `meal-generation.ts:950-953`].
- That second problem depends on protein per calorie. Run: with no diet, the pool collapses to 7 dishes a meal at 3.1 g protein per 100 kcal, is thin at 3.6, and is deep (roughly 40 or more dishes in each main meal) from about 4.1 up — [run `sweep.ts`]:

```
kcal protein g/100kcal | pool b/l/d/s | days in planner band | graded ok | protein served | dishes in 4 weeks
1600 80 5.0 | 61/89/98/52 | 28/28 | 28/28 | 92 | 66
1600 95 5.9 | 83/93/100/58 | 28/28 | 28/28 | 106 | 75
1600 110 6.9 | 79/98/100/54 | 28/28 | 28/28 | 121 | 67
2200 90 4.1 | 45/58/70/29 | 28/28 | 28/28 | 105 | 61
2200 110 5.0 | 68/82/100/52 | 28/28 | 28/28 | 126 | 67
2200 130 5.9 | 92/100/100/58 | 28/28 | 28/28 | 145 | 73
2800 100 3.6 | 8/7/30/38 | 28/28 | 28/28 | 117 | 37
2800 120 4.3 | 49/68/88/45 | 28/28 | 28/28 | 140 | 62
2800 140 5.0 | 66/78/100/54 | 28/28 | 28/28 | 160 | 70
3200 100 3.1 | 7/7/7/7 | 0/28 | 28/28 | 148 | 11
3200 115 3.6 | 41/32/23/25 | 28/28 | 28/28 | 134 | 51
3200 130 4.1 | 50/54/69/40 | 28/28 | 28/28 | 152 | 57
3200 145 4.5 | 53/56/78/48 | 28/28 | 28/28 | 167 | 63
3200 160 5.0 | 72/66/88/58 | 28/28 | 28/28 | 182 | 68
3600 130 3.6 | 10/19/37/32 | 28/28 | 28/28 | 152 | 33
3600 150 4.2 | 38/45/60/44 | 28/28 | 28/28 | 175 | 55
3600 170 4.7 | 57/54/64/45 | 28/28 | 28/28 | 196 | 65
3600 190 5.3 | 62/57/70/56 | 28/28 | 28/28 | 215 | 72
```

- Lunch on most days is last night's dinner (leftovers on by default), so a week holds about 6-7 cooked dinners, and the first day of each week cooks lunch fresh — [`meal-rotation.ts:291-295, 367-400, 485-498`].

**The full first weeks, exactly as served** (P/C/F in grams; "leftovers" = last night's dinner; pool = dishes held per meal)

#### 1 Sam: woman 34, 72 kg, 165 cm, light, fat loss, some experience
BMI 26.4; BMR 1420; upkeep 1953; target 1559 kcal (Fat-loss deficit -394, aimed loss 0.50%/wk); protein 144 g (2.00 g/kg real weight, reference weight 72 kg, 37% kcal), carbs 149 g (38%), fat 43 g (25%, 0.60 g/kg); steps 8000; food rules: none
Pool: breakfast 45, lunch 76, dinner 78, snack 41
| Day | breakfast | lunch | dinner | snack | kcal | P | C | F | protein per meal |
|---|---|---|---|---|---|---|---|---|---|
| Mon | Quinoa breakfast bowl | Prawn cocktail sandwich | Pork chop with mash and carrots | Cottage cheese and cucumber | 1549 | 156 | 139 | 43 | 46/48/46/16 |
| Tue | Poached haddock with egg and toast | Pork chop with mash and carrots (leftovers) | Pork loin with apple and cabbage | Tuna and sweetcorn pot | 1548 | 160 | 129 | 44 | 40/46/55/20 |
| Wed | Banana protein pancakes | Pork loin with apple and cabbage (leftovers) | Turkey shepherd's pie with mash | Ham and oatcakes | 1558 | 158 | 153 | 36 | 41/55/48/15 |
| Thu | Bircher muesli with apple and quark | Chicken primavera pasta | Steak with roasted vegetables and potato | Sardines on crispbread | 1559 | 147 | 155 | 42 | 40/46/46/15 |
| Fri | Cottage cheese protein pancakes | Steak with roasted vegetables and potato (leftovers) | Chicken gyros with pitta and tzatziki | Tuna nicoise snack pot | 1555 | 151 | 145 | 43 | 41/46/49/15 |
| Sat | Turkey and egg white breakfast wrap | Chicken gyros with pitta and tzatziki (leftovers) | Pork and pepper rice noodle stir-fry | Cottage cheese and crackers | 1561 | 151 | 139 | 43 | 41/49/47/15 |
| Sun | Boiled eggs with ham on rye crispbread | Pork and pepper rice noodle stir-fry (leftovers) | Oven-baked breaded cod with chips and peas | Protein shake and oatcakes | 1555 | 152 | 140 | 42 | 40/47/50/16 |
Week 1: 23 different dishes in 28 servings; 4 weeks: 73 in 112. Days inside planner band 7/7 and 28/28; graded on target 7/7 and 28/28. Mean miss over 28 days: kcal 0.3%, protein 6.0%, carbs 4.3%, fat 4.3%.
Protein per meal over 28 days (min-max g): breakfast 39-46, lunch 46-55, dinner 46-55, snack 15-23
Estimated: fibre week 1 20 g/day (28-day mean 21, lowest day 13, days at 30 g+ 0/28; 13.6 g per 1,000 kcal); fruit+veg portions week 1 5.6/day (28-day mean 6.3, lowest day 4.0, days at 5+ 24/28); oily fish by week 0.4/0.4/0.4/0.9 portions of 140 g; all fish by week 3.6/5.1/8.1/4.9; unprocessed red meat (cooked-equivalent) by week 1209/539/515/618 g; processed meat by week 210/85/185/305 g; wholegrain share of grain weight 49%; simple dishes 69%

#### 2 Marcus: man 28, 78 kg, 180 cm, moderate, muscle growth, experienced, 4 meals, quick cooking
BMI 24.1; BMR 1770; upkeep 2744; target 3045 kcal (Hypertrophy surplus 301); protein 156 g (2.00 g/kg real weight, reference weight 78 kg, 20% kcal), carbs 414 g (54%), fat 85 g (25%, 1.09 g/kg); steps 10000; food rules: none
Pool: breakfast 55, lunch 68, dinner 80, snack 31
| Day | breakfast | lunch | dinner | snack | kcal | P | C | F | protein per meal |
|---|---|---|---|---|---|---|---|---|---|
| Mon | Oat and egg white waffles with strawberries | Ham and cheese toastie with tomato soup | Seared tuna with quinoa and green beans | Cottage cheese and peach rice cakes | 3031 | 187 | 416 | 71 | 43/48/64/31 |
| Tue | Banana walnut porridge | Seared tuna with quinoa and green beans (leftovers) | Chicken shawarma with rice and hummus | Cottage cheese and crackers | 3065 | 186 | 424 | 75 | 42/64/55/25 |
| Wed | Diner home fries with turkey and egg whites | Chicken shawarma with rice and hummus (leftovers) | Trout with new potatoes and watercress | Boiled eggs and oatcakes | 3036 | 183 | 434 | 66 | 46/55/57/25 |
| Thu | Porridge with stewed plums and skyr | Ham and cheese toastie with tomato soup | Georgian chicken with walnut sauce and rice | Tuna and crackers | 3039 | 167 | 405 | 84 | 43/48/50/26 |
| Fri | Peanut butter banana toast with yoghurt | Georgian chicken with walnut sauce and rice (leftovers) | Steak, egg and oven chips | Greek yoghurt and granola | 3042 | 169 | 420 | 81 | 43/50/51/25 |
| Sat | Tomato mozzarella toast with egg | Steak, egg and oven chips (leftovers) | Prawn and tomato pasta | Sardines on crackers | 3055 | 178 | 407 | 80 | 47/53/53/24 |
| Sun | Baked sweet potato with yoghurt and peanut butter | Prawn and tomato pasta (leftovers) | Barbecue chicken with corn and slaw | Spiced paneer cubes | 3056 | 184 | 422 | 76 | 43/53/58/30 |
Week 1: 22 different dishes in 28 servings; 4 weeks: 65 in 112. Days inside planner band 7/7 and 28/28; graded on target 7/7 and 28/28. Mean miss over 28 days: kcal 0.3%, protein 14.0%, carbs 2.1%, fat 8.4%.
Protein per meal over 28 days (min-max g): breakfast 40-53, lunch 48-64, dinner 48-65, snack 24-39
Estimated: fibre week 1 42 g/day (28-day mean 47, lowest day 29, days at 30 g+ 27/28; 15.5 g per 1,000 kcal); fruit+veg portions week 1 9.2/day (28-day mean 9.9, lowest day 4.9, days at 5+ 27/28); oily fish by week 1.7/4.1/8.0/5.8 portions of 140 g; all fish by week 4.4/5.4/8.6/8.9; unprocessed red meat (cooked-equivalent) by week 215/0/0/427 g; processed meat by week 170/170/220/210 g; wholegrain share of grain weight 36%; simple dishes 94%

#### 3 Fatima: woman 41, 68 kg, 162 cm, sedentary, fat loss, beginner, vegan, no snacks
BMI 25.9; BMR 1327; upkeep 1592; target 1401 kcal (Fat-loss deficit -191, held by floor: minimum, aimed loss 0.26%/wk); protein 109 g (1.60 g/kg real weight, reference weight 68 kg, 31% kcal), carbs 149 g (43%), fat 41 g (26%, 0.60 g/kg); steps 6000; food rules: vegan
Pool: breakfast 49, lunch 21, dinner 28
| Day | breakfast | lunch | dinner | kcal | P | C | F | protein per meal |
|---|---|---|---|---|---|---|---|---|
| Mon | Tofu and mushroom scramble on toast | Coronation tofu sandwich | Soy mince and bean chilli with rice | 1408 | 114 | 162 | 40 | 34/39/41 |
| Tue | Smoky seitan and avocado toast | Soy mince and bean chilli with rice (leftovers) | Tempeh and sweet potato bowl | 1399 | 115 | 156 | 42 | 35/41/39 |
| Wed | Silken tofu French toast with berries | Tempeh and sweet potato bowl (leftovers) | Soy mince meatballs in tomato sauce with spaghetti | 1396 | 113 | 154 | 43 | 34/39/40 |
| Thu | Tofu frittata with courgette and basil | Smashed edamame, tofu and chilli toast | Soy mince and lentil bolognese | 1399 | 114 | 151 | 43 | 34/39/41 |
| Fri | Tomato and olive tofu scramble on toast | Soy mince and lentil bolognese (leftovers) | Vegan mince shepherd's pie | 1399 | 114 | 162 | 36 | 33/41/39 |
| Sat | Chocolate raspberry protein porridge | Vegan mince shepherd's pie (leftovers) | Seitan Sunday roast with potatoes and veg | 1401 | 117 | 149 | 41 | 37/39/41 |
| Sun | Tofu and pinto bean breakfast bowl | Seitan Sunday roast with potatoes and veg (leftovers) | Seitan fajita bowl | 1400 | 115 | 145 | 45 | 34/41/41 |
Week 1: 16 different dishes in 21 servings; 4 weeks: 46 in 84. Days inside planner band 7/7 and 28/28; graded on target 7/7 and 28/28. Mean miss over 28 days: kcal 0.4%, protein 5.4%, carbs 3.9%, fat 4.0%.
Protein per meal over 28 days (min-max g): breakfast 33-38, lunch 39-44, dinner 39-44
Estimated: fibre week 1 37 g/day (28-day mean 37, lowest day 26, days at 30 g+ 25/28; 26.2 g per 1,000 kcal); fruit+veg portions week 1 6.2/day (28-day mean 7.3, lowest day 4.4, days at 5+ 26/28); oily fish by week 0.0/0.0/0.0/0.0 portions of 140 g; all fish by week 0.0/0.0/0.0/0.0; unprocessed red meat (cooked-equivalent) by week 0/0/0/0 g; processed meat by week 0/0/0/0 g; wholegrain share of grain weight 57%; simple dishes 76%

#### 4 George: man 71, 74 kg, 172 cm, light, functional, beginner
BMI 25.0; BMR 1465; upkeep 2014; target 2016 kcal (Maintenance adjustment 2); protein 118 g (1.59 g/kg real weight, reference weight 74 kg, 23% kcal), carbs 260 g (52%), fat 56 g (25%, 0.76 g/kg); steps 8000; food rules: none
Pool: breakfast 90, lunch 100, dinner 100, snack 64
| Day | breakfast | lunch | dinner | snack | kcal | P | C | F | protein per meal |
|---|---|---|---|---|---|---|---|---|---|
| Mon | Quinoa porridge with banana | Prawn and avocado quinoa salad | Pork with roast veg and rice | Quark and granola | 2036 | 137 | 256 | 57 | 37/41/42/17 |
| Tue | Quinoa porridge with banana | Pork with roast veg and rice (leftovers) | Fish fingers, potatoes and green beans | Quark and granola | 2017 | 133 | 273 | 49 | 37/42/38/17 |
| Wed | Yoghurt muesli bowl with berries | Fish fingers, potatoes and green beans (leftovers) | Teriyaki chicken noodles | Boiled eggs and oatcakes | 2017 | 128 | 277 | 46 | 33/38/44/14 |
| Thu | Weetabix with yoghurt and blueberries | Lamb kofta pitta | Fish fingers, potatoes and green beans | Smoky roasted chickpeas and edamame | 2001 | 125 | 261 | 55 | 35/39/38/14 |
| Fri | Berry quark bowl with granola | Fish fingers, potatoes and green beans (leftovers) | Lamb chops with couscous and peas | Greek yoghurt and granola | 2018 | 126 | 253 | 60 | 35/38/40/13 |
| Sat | Greek yoghurt with honey, walnuts and muesli | Lamb chops with couscous and peas (leftovers) | Turkey shepherd's pie with mash | Cottage cheese and pineapple | 2014 | 131 | 246 | 57 | 34/40/41/16 |
| Sun | Poached eggs and wilted spinach on toast | Turkey shepherd's pie with mash (leftovers) | Beef and bean chilli with rice | Spiced paneer cubes | 2025 | 133 | 248 | 58 | 34/41/44/13 |
Week 1: 20 different dishes in 28 servings; 4 weeks: 69 in 112. Days inside planner band 7/7 and 28/28; graded on target 7/7 and 28/28. Mean miss over 28 days: kcal 0.4%, protein 11.8%, carbs 3.9%, fat 7.7%.
Protein per meal over 28 days (min-max g): breakfast 33-39, lunch 38-46, dinner 38-46, snack 12-22
Estimated: fibre week 1 30 g/day (28-day mean 33, lowest day 24, days at 30 g+ 20/28; 16.4 g per 1,000 kcal); fruit+veg portions week 1 6.7/day (28-day mean 6.8, lowest day 3.9, days at 5+ 25/28); oily fish by week 0.0/2.0/2.6/1.4 portions of 140 g; all fish by week 6.3/3.5/2.6/1.4; unprocessed red meat (cooked-equivalent) by week 559/524/695/716 g; processed meat by week 0/115/365/275 g; wholegrain share of grain weight 51%; simple dishes 80%

#### 5 Priya: woman 31, 70 kg, 166 cm, light, pregnant, goal set to fat loss
BMI 25.4; BMR 1422; upkeep 1955; target 1954 kcal (Maintenance while pregnant -1); protein 140 g (2.00 g/kg real weight, reference weight 70 kg, 29% kcal), carbs 227 g (46%), fat 54 g (25%, 0.77 g/kg); steps 8000; food rules: pregnancy
Pool: breakfast 81, lunch 94, dinner 100, snack 52
| Day | breakfast | lunch | dinner | snack | kcal | P | C | F | protein per meal |
|---|---|---|---|---|---|---|---|---|---|
| Mon | Baked beans and scrambled eggs on toast | Ham ploughman's lunch | Beef and mushroom pasta bake | Skyr and banana | 1951 | 151 | 227 | 51 | 41/45/48/17 |
| Tue | Raspberry and almond overnight oats | Beef and mushroom pasta bake (leftovers) | Steak fajitas | Cottage cheese and peach rice cakes | 1961 | 157 | 231 | 48 | 42/48/51/17 |
| Wed | Carrot cake overnight oats | Steak fajitas (leftovers) | Bacon and butternut squash risotto | Cottage cheese and crackers | 1946 | 157 | 225 | 50 | 39/51/52/14 |
| Thu | Porridge with stewed plums and skyr | Ham, cheese and salad sandwich | Lamb chops with couscous and peas | Tuna and crackers | 1954 | 146 | 220 | 55 | 42/45/45/15 |
| Fri | Apple cinnamon overnight oats | Lamb chops with couscous and peas (leftovers) | Pork chop with mash and carrots | Protein shake and oatcakes | 1950 | 146 | 227 | 54 | 40/45/45/16 |
| Sat | Baked sweet potato with yoghurt and peanut butter | Pork chop with mash and carrots (leftovers) | Chicken souvlaki plate | Crab and avocado rice cakes | 1960 | 148 | 225 | 54 | 42/45/46/15 |
| Sun | Poached haddock with egg and toast | Chicken souvlaki plate (leftovers) | Turkey shepherd's pie with mash | Quark and granola | 1952 | 151 | 219 | 53 | 42/46/47/16 |
Week 1: 23 different dishes in 28 servings; 4 weeks: 74 in 112. Days inside planner band 7/7 and 28/28; graded on target 7/7 and 28/28. Mean miss over 28 days: kcal 0.4%, protein 8.6%, carbs 2.4%, fat 4.1%.
Protein per meal over 28 days (min-max g): breakfast 38-47, lunch 45-52, dinner 45-52, snack 14-21
Estimated: fibre week 1 27 g/day (28-day mean 30, lowest day 19, days at 30 g+ 13/28; 15.2 g per 1,000 kcal); fruit+veg portions week 1 6.9/day (28-day mean 7.2, lowest day 3.1, days at 5+ 23/28); oily fish by week 0.0/0.8/0.4/0.0 portions of 140 g; all fish by week 1.0/1.1/3.3/4.9; unprocessed red meat (cooked-equivalent) by week 944/650/726/557 g; processed meat by week 335/470/405/282 g; wholegrain share of grain weight 39%; simple dishes 77%

#### 6 Dan: man 45, 122 kg, 179 cm (BMI 38), sedentary, fat loss, beginner
BMI 38.1; BMR 2119; upkeep 2543; target 2118 kcal (Fat-loss deficit -425, held by floor: bmr, aimed loss 0.32%/wk); protein 164 g (1.34 g/kg real weight, reference weight 102.6 kg, 31% kcal), carbs 226 g (43%), fat 62 g (26%, 0.51 g/kg); steps 6000; food rules: none
Pool: breakfast 80, lunch 97, dinner 96, snack 53
| Day | breakfast | lunch | dinner | snack | kcal | P | C | F | protein per meal |
|---|---|---|---|---|---|---|---|---|---|
| Mon | Greek yoghurt with honey, walnuts and muesli | Chicken and black bean quesadilla | Tuna and sweetcorn pasta bake | Banana protein shake | 2098 | 182 | 220 | 56 | 47/59/57/19 |
| Tue | Greek yoghurt with honey, walnuts and muesli | Tuna and sweetcorn pasta bake (leftovers) | Light chicken parmigiana with pasta | Protein shake with milk | 2125 | 190 | 230 | 52 | 47/57/62/24 |
| Wed | Berry quark bowl with granola | Light chicken parmigiana with pasta (leftovers) | Garlic prawn linguine | Sardines on crackers | 2128 | 188 | 238 | 51 | 48/62/62/17 |
| Thu | Ham and egg breakfast burrito | Tuna puttanesca pasta | Steak fajitas | Cottage cheese and pineapple | 2118 | 173 | 216 | 61 | 45/56/55/17 |
| Fri | Scrambled egg breakfast tacos | Steak fajitas (leftovers) | Beef burger with potato wedges and salad | Greek yoghurt and banana | 2118 | 177 | 221 | 60 | 45/55/57/19 |
| Sat | Greek yoghurt with honey, walnuts and muesli | Beef burger with potato wedges and salad (leftovers) | Beef and mushroom pasta bake | Sardines on crackers | 2124 | 177 | 211 | 63 | 47/57/56/17 |
| Sun | Cottage cheese overnight oats | Beef and mushroom pasta bake (leftovers) | Chicken souvlaki plate | Tuna cracker bites | 2114 | 178 | 211 | 62 | 49/56/56/16 |
Week 1: 20 different dishes in 28 servings; 4 weeks: 75 in 112. Days inside planner band 7/7 and 28/28; graded on target 7/7 and 28/28. Mean miss over 28 days: kcal 0.6%, protein 9.3%, carbs 4.6%, fat 5.8%.
Protein per meal over 28 days (min-max g): breakfast 45-53, lunch 53-64, dinner 53-64, snack 16-24
Estimated: fibre week 1 23 g/day (28-day mean 30, lowest day 19, days at 30 g+ 12/28; 14.2 g per 1,000 kcal); fruit+veg portions week 1 8.3/day (28-day mean 8.0, lowest day 5.0, days at 5+ 27/28); oily fish by week 0.9/1.1/0.0/1.0 portions of 140 g; all fish by week 4.3/5.0/0.0/8.1; unprocessed red meat (cooked-equivalent) by week 763/1302/1350/793 g; processed meat by week 50/245/290/235 g; wholegrain share of grain weight 42%; simple dishes 71%

#### 7 Chloe: woman 24, 58 kg, 168 cm, very active, conditioning, experienced, pescatarian
BMI 20.5; BMR 1349; upkeep 2327; target 2329 kcal (Conditioning adjustment 2); protein 116 g (2.00 g/kg real weight, reference weight 58 kg, 20% kcal), carbs 320 g (55%), fat 65 g (25%, 1.12 g/kg); steps 12000; food rules: pescatarian
Pool: breakfast 100, lunch 73, dinner 81, snack 50
| Day | breakfast | lunch | dinner | snack | kcal | P | C | F | protein per meal |
|---|---|---|---|---|---|---|---|---|---|
| Mon | Bean and cheese molletes with eggs | Tuna pasta salad | Pesto salmon with roasted tomatoes and couscous | Smoky roasted chickpeas and edamame | 2338 | 131 | 303 | 67 | 34/40/41/16 |
| Tue | Hummus and egg breakfast wrap | Pesto salmon with roasted tomatoes and couscous (leftovers) | Haddock with mash and peas | Spiced paneer cubes | 2344 | 136 | 312 | 61 | 36/41/44/15 |
| Wed | Smoky tempeh rashers on toast with tomatoes | Haddock with mash and peas (leftovers) | Fish and coconut stew with rice | Sardines on crackers | 2329 | 136 | 339 | 52 | 40/44/39/13 |
| Thu | Fried plantain with eggs and black beans | Tempeh and edamame rice bowl | Pea and edamame risotto with crispy tofu | Maple tempeh bites with apple slices | 2325 | 125 | 325 | 67 | 32/40/40/13 |
| Fri | Peach and ricotta oat bowl | Pea and edamame risotto with crispy tofu (leftovers) | Quorn cottage pie | Peanut banana oat smoothie | 2331 | 127 | 319 | 65 | 34/40/40/13 |
| Sat | Soft polenta with eggs and mushrooms | Quorn cottage pie (leftovers) | Vegan chilli-loaded baked potato | Sardines on crackers | 2327 | 129 | 317 | 63 | 34/40/42/13 |
| Sun | Tofu and spinach breakfast bagel | Vegan chilli-loaded baked potato (leftovers) | Spanish chickpea, tofu and spinach stew | Boiled eggs with toast soldiers | 2364 | 137 | 318 | 67 | 35/42/42/18 |
Week 1: 22 different dishes in 28 servings; 4 weeks: 72 in 112. Days inside planner band 7/7 and 28/28; graded on target 7/7 and 28/28. Mean miss over 28 days: kcal 0.4%, protein 13.4%, carbs 2.6%, fat 4.3%.
Protein per meal over 28 days (min-max g): breakfast 32-41, lunch 38-44, dinner 38-44, snack 13-22
Estimated: fibre week 1 47 g/day (28-day mean 48, lowest day 25, days at 30 g+ 26/28; 20.6 g per 1,000 kcal); fruit+veg portions week 1 8.1/day (28-day mean 9.5, lowest day 4.3, days at 5+ 27/28); oily fish by week 2.2/0.0/0.4/5.0 portions of 140 g; all fish by week 5.5/5.6/1.3/5.0; unprocessed red meat (cooked-equivalent) by week 0/0/0/0 g; processed meat by week 0/0/0/0 g; wholegrain share of grain weight 35%; simple dishes 69%

#### 8 Kofi: boy 17, 64 kg, 178 cm, very active, muscle growth, beginner, 4 meals
BMI 20.2; BMR 1673; upkeep 2886; target 3185 kcal (Hypertrophy surplus 299); protein 102 g (1.59 g/kg real weight, reference weight 64 kg, 13% kcal), carbs 494 g (62%), fat 89 g (25%, 1.39 g/kg); steps 12000; food rules: none
Pool: breakfast 7, lunch 7, dinner 7, snack 7
| Day | breakfast | lunch | dinner | snack | kcal | P | C | F | protein per meal |
|---|---|---|---|---|---|---|---|---|---|
| Mon | Smoked salmon bagel with cucumber | Mackerel and potato salad | Battered tofu with chips and mushy peas | Kiwi and hemp seed soy yoghurt pot | 3176 | 143 | 500 | 73 | 35/40/40/28 |
| Tue | Tiramisu-style protein overnight oats | Battered tofu with chips and mushy peas (leftovers) | Beef massaman-style curry with potatoes | Cottage cheese and crackers | 3202 | 144 | 495 | 77 | 39/40/45/20 |
| Wed | Soft polenta with eggs and mushrooms | Beef massaman-style curry with potatoes (leftovers) | Battered tofu with chips and mushy peas | Boiled eggs and oatcakes | 3191 | 148 | 468 | 86 | 37/45/40/26 |
| Thu | Smoked salmon bagel with cucumber | Mackerel and potato salad | Battered tofu with chips and mushy peas | Boiled eggs and oatcakes | 3193 | 141 | 487 | 79 | 35/40/40/26 |
| Fri | Tiramisu-style protein overnight oats | Battered tofu with chips and mushy peas (leftovers) | Beef massaman-style curry with potatoes | Cottage cheese and crackers | 3202 | 144 | 495 | 77 | 39/40/45/20 |
| Sat | Soft polenta with eggs and mushrooms | Beef massaman-style curry with potatoes (leftovers) | Battered tofu with chips and mushy peas | Boiled eggs and oatcakes | 3191 | 148 | 468 | 86 | 37/45/40/26 |
| Sun | Egg, ham and cheese breakfast bagel | Battered tofu with chips and mushy peas (leftovers) | Chicken enchilada rice bake | Cottage cheese and crackers | 3211 | 142 | 499 | 73 | 41/40/41/20 |
Week 1: 11 different dishes in 28 servings; 4 weeks: 11 in 112. Days inside planner band 0/7 and 0/28; graded on target 7/7 and 28/28. Mean miss over 28 days: kcal 0.4%, protein 41.6%, carbs 2.2%, fat 11.9%.
Protein per meal over 28 days (min-max g): breakfast 35-41, lunch 40-45, dinner 40-45, snack 20-28
Estimated: fibre week 1 55 g/day (28-day mean 55, lowest day 44, days at 30 g+ 28/28; 17.1 g per 1,000 kcal); fruit+veg portions week 1 4.7/day (28-day mean 4.6, lowest day 2.6, days at 5+ 8/28); oily fish by week 2.1/1.6/1.6/1.6 portions of 140 g; all fish by week 2.1/1.6/1.6/1.6; unprocessed red meat (cooked-equivalent) by week 340/340/340/340 g; processed meat by week 25/25/25/25 g; wholegrain share of grain weight 23%; simple dishes 40%

#### 9 Ines: woman 29, 47 kg, 168 cm (BMI 16.7), light, fat loss
BMI 16.7; BMR 1214; upkeep 1669; target 1670 kcal (Fat-loss deficit 1, held by floor: bmi, aimed loss 0.00%/wk); protein 94 g (2.00 g/kg real weight, reference weight 47 kg, 23% kcal), carbs 220 g (53%), fat 46 g (25%, 0.98 g/kg); steps 8000; food rules: none
Pool: breakfast 85, lunch 97, dinner 100, snack 60
| Day | breakfast | lunch | dinner | snack | kcal | P | C | F | protein per meal |
|---|---|---|---|---|---|---|---|---|---|
| Mon | Hummus and egg breakfast wrap | Minestrone with beans, pasta and bacon | Pork with roast veg and rice | Skyr and banana | 1662 | 102 | 211 | 45 | 25/31/33/12 |
| Tue | Cottage cheese protein pancakes | Pork with roast veg and rice (leftovers) | Steak fajitas | Edamame and corn salsa pot | 1649 | 105 | 215 | 42 | 28/33/33/11 |
| Wed | Potato rosti with smoked salmon and poached egg | Steak fajitas (leftovers) | Fish fingers, potatoes and green beans | Turkey and avocado rice cakes | 1651 | 99 | 214 | 45 | 25/33/31/10 |
| Thu | Peach and ricotta oat bowl | Cheesy beans on toast | Lamb chops with couscous and peas | Smoked salmon on crispbread | 1663 | 98 | 219 | 45 | 26/31/31/9 |
| Fri | Ham, tomato and cottage cheese toast | Lamb chops with couscous and peas (leftovers) | Fish fingers, potatoes and green beans | Granola yoghurt cup | 1664 | 101 | 218 | 45 | 29/31/31/10 |
| Sat | Sausage, potato and egg hash | Fish fingers, potatoes and green beans (leftovers) | Jerk chicken thighs with rice and peas | Peach quark bowl | 1657 | 102 | 213 | 47 | 25/31/36/10 |
| Sun | Caprese omelette with toast | Jerk chicken thighs with rice and peas (leftovers) | Cheese omelette with new potatoes and salad | Smoked salmon bagel | 1646 | 108 | 199 | 45 | 31/36/31/10 |
Week 1: 22 different dishes in 28 servings; 4 weeks: 69 in 112. Days inside planner band 7/7 and 28/28; graded on target 7/7 and 28/28. Mean miss over 28 days: kcal 0.7%, protein 11.8%, carbs 4.0%, fat 6.3%.
Protein per meal over 28 days (min-max g): breakfast 25-35, lunch 30-38, dinner 31-38, snack 9-15
Estimated: fibre week 1 27 g/day (28-day mean 29, lowest day 20, days at 30 g+ 10/28; 17.2 g per 1,000 kcal); fruit+veg portions week 1 5.5/day (28-day mean 5.5, lowest day 2.1, days at 5+ 16/28); oily fish by week 0.8/2.5/1.9/0.9 portions of 140 g; all fish by week 4.5/2.5/2.6/0.9; unprocessed red meat (cooked-equivalent) by week 441/255/420/613 g; processed meat by week 110/180/145/48 g; wholegrain share of grain weight 44%; simple dishes 68%

#### 10 Omar: man 36, 84 kg, 183 cm, moderate + Muay Thai 3 days, muscle growth, advanced, halal, higher protein split
BMI 25.1; BMR 1809; upkeep 3056; target 3357 kcal (Hypertrophy surplus 301); protein 202 g (2.40 g/kg real weight, reference weight 84 kg, 24% kcal), carbs 428 g (51%), fat 93 g (25%, 1.11 g/kg); steps 10000; food rules: halal
Pool: breakfast 82, lunch 65, dinner 77, snack 56
| Day | breakfast | lunch | dinner | snack | kcal | P | C | F | protein per meal |
|---|---|---|---|---|---|---|---|---|---|
| Mon | Peanut butter overnight oats | Tuna, sweetcorn and pasta salad | Turkey shepherd's pie with mash | Spiced paneer cubes | 3358 | 226 | 416 | 94 | 62/73/69/22 |
| Tue | Peanut butter overnight oats | Turkey shepherd's pie with mash (leftovers) | Lamb keema with peas and rice | Cottage cheese and pineapple | 3359 | 227 | 413 | 93 | 62/69/69/27 |
| Wed | Quark with cherries and toasted oats | Lamb keema with peas and rice (leftovers) | Steak, chips and peas | Sardines on crackers | 3364 | 221 | 419 | 93 | 61/69/70/21 |
| Thu | Blueberry baked oats | Caprese pasta salad with cannellini beans | Salmon and broccoli pasta with lemon | Boiled eggs with toast soldiers | 3355 | 215 | 427 | 92 | 60/69/66/20 |
| Fri | Yoghurt muesli bowl with berries | Salmon and broccoli pasta with lemon (leftovers) | Salmon fishcakes with salad | Sardines on crackers | 3339 | 208 | 435 | 89 | 56/66/65/21 |
| Sat | Savoury oat bowl with egg and spinach | Salmon fishcakes with salad (leftovers) | Beef mince pasta | Greek yoghurt and banana | 3379 | 225 | 413 | 94 | 58/65/78/23 |
| Sun | Salmon and egg rice breakfast | Beef mince pasta (leftovers) | Aubergine and lentil parmigiana with garlic bread | Ricotta and strawberry toast | 3359 | 221 | 397 | 95 | 56/78/66/22 |
Week 1: 21 different dishes in 28 servings; 4 weeks: 68 in 112. Days inside planner band 7/7 and 28/28; graded on target 7/7 and 28/28. Mean miss over 28 days: kcal 0.4%, protein 11.3%, carbs 4.3%, fat 5.6%.
Protein per meal over 28 days (min-max g): breakfast 56-76, lunch 65-78, dinner 65-78, snack 20-31
Estimated: fibre week 1 50 g/day (28-day mean 52, lowest day 36, days at 30 g+ 28/28; 15.6 g per 1,000 kcal); fruit+veg portions week 1 9.9/day (28-day mean 10.3, lowest day 6.2, days at 5+ 28/28); oily fish by week 8.0/3.2/0.0/3.7 portions of 140 g; all fish by week 9.3/4.9/8.1/14.9; unprocessed red meat (cooked-equivalent) by week 892/646/1046/0 g; processed meat by week 0/35/185/60 g; wholegrain share of grain weight 44%; simple dishes 73%

#### 11 Helen: woman 55, 63 kg, 160 cm, light, functional, coeliac on the allergy card + dairy-free
BMI 24.6; BMR 1194; upkeep 1642; target 1642 kcal (Maintenance adjustment 0); protein 126 g (2.00 g/kg real weight, reference weight 63 kg, 31% kcal), carbs 181 g (44%), fat 46 g (25%, 0.73 g/kg); steps 8000; food rules: dairy-free, gluten-free, oat-free
Pool: breakfast 24, lunch 30, dinner 49, snack 21
| Day | breakfast | lunch | dinner | snack | kcal | P | C | F | protein per meal |
|---|---|---|---|---|---|---|---|---|---|
| Mon | Diner home fries with turkey and egg whites | Chicken burrito bowl | Barbecue chicken with corn and slaw | Salted edamame | 1659 | 141 | 177 | 45 | 38/43/44/15 |
| Tue | Crab and avocado egg cups | Barbecue chicken with corn and slaw (leftovers) | Turkey and black bean chilli with sweet potato | Chicken and hummus rice cakes | 1634 | 149 | 147 | 52 | 43/44/47/15 |
| Wed | Soy yoghurt protein bowl with berries | Turkey and black bean chilli with sweet potato (leftovers) | Chicken cacciatore with crushed potatoes | Jerky and edamame snack box | 1632 | 141 | 174 | 44 | 38/47/42/14 |
| Thu | Sweet polenta porridge with berries | Tuna and sweetcorn jacket potato | Baked salmon with greens and new potatoes | Turkey slices and an apple | 1639 | 137 | 181 | 46 | 36/44/40/17 |
| Fri | Diner home fries with turkey and egg whites | Baked salmon with greens and new potatoes (leftovers) | Cod with new potatoes and peas | Soy yoghurt protein pot with berries | 1646 | 140 | 170 | 45 | 38/40/48/14 |
| Sat | Persian herb omelette | Cod with new potatoes and peas (leftovers) | Haddock, leek and potato traybake | Nutritional yeast popcorn with edamame | 1643 | 146 | 167 | 46 | 39/48/45/14 |
| Sun | Vanilla chia pudding with protein | Haddock, leek and potato traybake (leftovers) | Pork with roast veg and rice | Crab and avocado rice cakes | 1643 | 140 | 178 | 46 | 37/45/44/14 |
Week 1: 22 different dishes in 28 servings; 4 weeks: 47 in 112. Days inside planner band 7/7 and 28/28; graded on target 7/7 and 28/28. Mean miss over 28 days: kcal 0.4%, protein 11.5%, carbs 5.0%, fat 4.6%.
Protein per meal over 28 days (min-max g): breakfast 34-43, lunch 40-49, dinner 40-49, snack 13-17
Estimated: fibre week 1 33 g/day (28-day mean 32, lowest day 23, days at 30 g+ 15/28; 19.5 g per 1,000 kcal); fruit+veg portions week 1 8.1/day (28-day mean 7.9, lowest day 4.1, days at 5+ 27/28); oily fish by week 2.5/0.0/0.0/0.0 portions of 140 g; all fish by week 9.3/1.4/2.1/2.8; unprocessed red meat (cooked-equivalent) by week 122/819/1024/1010 g; processed meat by week 88/143/428/0 g; wholegrain share of grain weight 12%; simple dishes 72%

#### 12 Tom: man 38, 95 kg, 182 cm, light, fat loss, experienced, keto
BMI 28.7; BMR 1903; upkeep 2617; target 2094 kcal (Fat-loss deficit -523, aimed loss 0.50%/wk); protein 190 g (2.00 g/kg real weight, reference weight 95 kg, 36% kcal), carbs 203 g (39%), fat 58 g (25%, 0.61 g/kg); steps 8000; food rules: keto
Pool: breakfast 10, lunch 1, dinner 0, snack 29
| Day | breakfast | lunch | dinner | snack | kcal | P | C | F | protein per meal |
|---|---|---|---|---|---|---|---|---|---|
| Mon | Soy yoghurt protein bowl with berries | Tempeh Caesar-style salad | NONE | Skyr and banana | 2102 | 181 | 147 | 102 | 55/105/-/21 |
| Tue | Vanilla chia pudding with protein | Tempeh Caesar-style salad | NONE | Casein shake | 2102 | 194 | 127 | 106 | 57/107/-/30 |
| Wed | Soy yoghurt protein bowl with berries | Tempeh Caesar-style salad | NONE | Turkey slices and an apple | 2099 | 185 | 140 | 103 | 55/106/-/25 |
| Thu | Soy yoghurt protein bowl with berries | Tempeh Caesar-style salad | NONE | Quark with mango | 2104 | 186 | 145 | 103 | 55/106/-/25 |
| Fri | Vanilla chia pudding with protein | Tempeh Caesar-style salad | NONE | Casein shake | 2102 | 194 | 127 | 106 | 57/107/-/30 |
| Sat | Soy yoghurt protein bowl with berries | Tempeh Caesar-style salad | NONE | Protein shake and a banana | 2103 | 185 | 142 | 103 | 55/105/-/25 |
| Sun | Vanilla chia pudding with protein | Tempeh Caesar-style salad | NONE | Quark with mango | 2095 | 188 | 138 | 106 | 57/106/-/25 |
Week 1: 8 different dishes in 21 servings; 4 weeks: 14 in 84. Days inside planner band 0/7 and 0/28; graded on target 7/7 and 28/28. Mean miss over 28 days: kcal 0.3%, protein 2.2%, carbs 32.2%, fat 78.9%.
Protein per meal over 28 days (min-max g): breakfast 54-57, lunch 105-107, dinner none served, snack 20-31
Estimated: fibre week 1 56 g/day (28-day mean 57, lowest day 43, days at 30 g+ 28/28; 27.0 g per 1,000 kcal); fruit+veg portions week 1 8.7/day (28-day mean 9.2, lowest day 7.4, days at 5+ 28/28); oily fish by week 0.0/0.0/0.0/0.0 portions of 140 g; all fish by week 0.0/0.0/0.0/0.0; unprocessed red meat (cooked-equivalent) by week 0/0/0/0 g; processed meat by week 105/0/215/0 g; wholegrain share of grain weight 0%; simple dishes 100%

#### 13 Aisha: woman 26, 61 kg, 164 cm, light, functional, vegan + gluten-free + nut-free, 2 meals, skips breakfast, no snacks
BMI 22.7; BMR 1344; upkeep 1848; target 1847 kcal (Maintenance adjustment -1); protein 122 g (2.00 g/kg real weight, reference weight 61 kg, 26% kcal), carbs 225 g (49%), fat 51 g (25%, 0.84 g/kg); steps 8000; food rules: vegan, gluten-free, nut-free
Pool: lunch 20, dinner 20
| Day | lunch | dinner | kcal | P | C | F | protein per meal |
|---|---|---|---|---|---|---|---|
| Mon | Soy mince and black bean stuffed sweet potato | Tofu laksa-style noodle soup | 1852 | 132 | 230 | 54 | 64/68 |
| Tue | Tofu laksa-style noodle soup (leftovers) | Soy mince and bean chilli with rice | 1856 | 133 | 239 | 47 | 56/77 |
| Wed | Soy mince and bean chilli with rice (leftovers) | Tofu laksa-style noodle soup | 1837 | 131 | 223 | 53 | 63/68 |
| Thu | Jacket potato with smoky beans and tofu | Smoky tempeh and bean bake with potato wedges | 1847 | 128 | 226 | 53 | 60/68 |
| Fri | Smoky tempeh and bean bake with potato wedges (leftovers) | Vegan mince shepherd's pie | 1840 | 130 | 223 | 51 | 56/74 |
| Sat | Vegan mince shepherd's pie (leftovers) | Vegetable paella with tofu and butter beans | 1847 | 128 | 222 | 54 | 60/68 |
| Sun | Vegetable paella with tofu and butter beans (leftovers) | BBQ tofu with sweet potato and corn | 1850 | 124 | 229 | 60 | 56/68 |
Week 1: 8 different dishes in 14 servings; 4 weeks: 18 in 56. Days inside planner band 7/7 and 28/28; graded on target 7/7 and 28/28. Mean miss over 28 days: kcal 0.3%, protein 3.9%, carbs 3.3%, fat 9.5%.
Protein per meal over 28 days (min-max g): lunch 55-64, dinner 68-77
Estimated: fibre week 1 47 g/day (28-day mean 50, lowest day 37, days at 30 g+ 28/28; 27.2 g per 1,000 kcal); fruit+veg portions week 1 7.7/day (28-day mean 8.5, lowest day 4.5, days at 5+ 25/28); oily fish by week 0.0/0.0/0.0/0.0 portions of 140 g; all fish by week 0.0/0.0/0.0/0.0; unprocessed red meat (cooked-equivalent) by week 0/0/0/0 g; processed meat by week 0/0/0/0 g; wholegrain share of grain weight 2%; simple dishes 50%

#### 14 Edith: woman 75, 52 kg, 155 cm, sedentary, fat loss, beginner
BMI 21.6; BMR 953; upkeep 1144; target 1144 kcal (Fat-loss deficit 0, held by floor: upkeep, aimed loss 0.00%/wk); protein 83 g (1.60 g/kg real weight, reference weight 52 kg, 29% kcal), carbs 131 g (46%), fat 32 g (25%, 0.62 g/kg); steps 6000; food rules: none
Pool: breakfast 72, lunch 93, dinner 100, snack 46
| Day | breakfast | lunch | dinner | snack | kcal | P | C | F | protein per meal |
|---|---|---|---|---|---|---|---|---|---|
| Mon | Scrambled egg breakfast tacos | Creamy chicken and mushroom pasta | Beef chilli with rice | Greek yoghurt with pomegranate | 1147 | 94 | 124 | 32 | 24/28/30/12 |
| Tue | Cottage cheese and pineapple bowl | Beef chilli with rice (leftovers) | Bacon and butternut squash risotto | Greek yoghurt and berries | 1146 | 96 | 128 | 31 | 24/30/31/12 |
| Wed | Berry quark bowl with granola | Bacon and butternut squash risotto (leftovers) | Salmon poke-style bowl | Ham and crackers | 1142 | 92 | 117 | 36 | 23/31/29/9 |
| Thu | Oat and egg white waffles with strawberries | Chicken and avocado quinoa bowl | Lamb chops with couscous and peas | Edamame and sweetcorn salsa cup | 1148 | 86 | 131 | 32 | 24/28/27/9 |
| Fri | Berry rice pudding | Lamb chops with couscous and peas (leftovers) | Steak, chips and peas | Nutritional yeast popcorn with edamame | 1150 | 86 | 130 | 34 | 23/27/27/9 |
| Sat | Vanilla protein porridge | Steak, chips and peas (leftovers) | Turkey shepherd's pie with mash | Cottage cheese and crackers | 1132 | 88 | 124 | 32 | 25/27/28/8 |
| Sun | Diner home fries with turkey and egg whites | Turkey shepherd's pie with mash (leftovers) | Pork chop with mash and carrots | Cottage cheese and grapes | 1143 | 87 | 130 | 31 | 23/28/27/9 |
Week 1: 23 different dishes in 28 servings; 4 weeks: 71 in 112. Days inside planner band 7/7 and 28/28; graded on target 7/7 and 28/28. Mean miss over 28 days: kcal 0.6%, protein 8.0%, carbs 2.3%, fat 3.8%.
Protein per meal over 28 days (min-max g): breakfast 23-29, lunch 27-31, dinner 27-31, snack 8-13
Estimated: fibre week 1 18 g/day (28-day mean 18, lowest day 9, days at 30 g+ 0/28; 15.6 g per 1,000 kcal); fruit+veg portions week 1 5.3/day (28-day mean 4.9, lowest day 2.6, days at 5+ 11/28); oily fish by week 0.6/1.7/0.9/0.9 portions of 140 g; all fish by week 0.6/1.7/1.1/5.7; unprocessed red meat (cooked-equivalent) by week 511/455/524/278 g; processed meat by week 190/0/210/145 g; wholegrain share of grain weight 40%; simple dishes 79%

### Inferences
- People with ordinary diets get a varied, recognisable, home-cooking week. The weak spots are where the food filter and the numbers disagree (keto, low-carb) and where calories are high for the protein (light, very active beginners).

### Gaps
- Whether a real keto user's empty dinner is common: it needs the AI writer to fail or return nothing legal.
- What the AI writer would have contributed. In a normal plan at most 7 of roughly 40-100 dishes a meal are its own, and the weekly menu draws across the whole pool, so most served dishes would still be library dishes (inferred from `meal-generation.ts:66-76, 1140-1146` and `meal-menu.ts:67-111`).

## How close do served days land to the targets, and how varied is a week and a month?

### Takeaway
On the current code and library, days land within about 0.5% of calories, 3-5% of carbohydrate, 4-7% of fat and about 11% over on protein, and nearly every day passes both the planner's and the user-facing test. A week holds about 21-22 different dishes in 28 servings and a month about 60-75, with next-day repeats almost entirely the deliberate leftover lunch.

### Cited Findings

**Where a dish comes from and how it is checked**
- A library of 813 original dishes (170 breakfasts, 224 lunches, 230 dinners, 189 snacks), stored with ingredients and method and no macros — [run `foods.ts`, `measure:meal-library`; `meal-library-data.ts` header].
- An AI writer (Gemini) asked for about 7 dishes a meal with the meal's four numbers, diet rules, dislikes, likes, cuisines and cooking time; "code will re-measure and scale every ingredient" — [`supabase/functions/generate-meals/index.ts:315-346`]. A dinner is asked to be "a protein, a carb and vegetables"; there is no instruction on fibre, vegetable portions, fish frequency (except in pregnancy), red meat, salt or sugar — [same file, 155-160 and 319-337].
- The person's own meals (typed on Profile or told to the coach) — [`my-meals.ts`; `custom-meal.ts`].
- Every dish from any source goes through one check, `verifyProposal`: every amount must be readable; at least 80% of the food by weight must be found in the app's food table (100% in effect for anyone with a diet or allergy, because one unknown line breaks the rule); diet, allergy and foods-to-avoid rules; portions scaled to the meal's calories (0.4x to 2.5x); bread in whole or half pieces and a plate of at most 1,100 g; the result within 7% of the meal's calories and at or above its protein — [`meal-generation.ts:540-730`; `portion-scaler.ts:21-25, 226-243`; `meal-costing.ts:20`]. The AI's own macro figures are never read — [`meal-generation.ts:16-17`]. The person's own meals keep their stated amounts and skip only the calorie, protein and slot-style checks — [`meal-generation.ts:555-573, 659-670`].
- Library dishes also have protein foods (0.5-1.35x) and starch foods (0.5-2.6x) re-portioned to the person's numbers and must land a full day on target — [`meal-library.ts:85-160`; `meal-generation.ts:947-953`]. So a dish's vegetables stay as written while meat and starch move.
- Cooking steps that name an amount, a banned food or a food not in the dish are not shown — [`meal-generation.ts:493-533`].
- For someone who eats meat or dairy, dishes built on stand-ins (tofu, tempeh, Quorn, soy yoghurt) go last and stop at 30 dishes a meal — [`meal-library.ts:188-225`].

**How a day and a week are assembled**
- Each rotation week draws a menu of 8 dishes a meal from the person's pool, moving on so consecutive weeks do not overlap; at most one adventurous cuisine a meal on a menu — [`meal-menu.ts:33, 67-111`].
- The day search tries every combination and ranks them in this order: inside the planner's bands; no dish from yesterday; no dish from the last three days; the person's own and liked meals (aiming at half the day being theirs); longest rested over six days; no resize needed; closest fit — [`meal-generation.ts:1785-1880, 1893-1919`].
- Planner's bands: calories within 5%, protein 0.95-1.20 of target, carbohydrate and fat within 25% — [`meal-generation.ts:1509-1513`]. One dish may be quietly resized 0.75-1.35x to make a day fit — [`meal-generation.ts:1949-1950`].
- Nothing in the ranking looks at food quality: there is no term for vegetables, fibre, fish, red meat or processed meat, except the pregnancy cap on oily fish — [`meal-generation.ts:1672-1677, 1785-1826`; `meal-rotation.ts:411-440`].
- "Meal variety" on Profile only changes how far back the search remembers: six days, one day, or none — [`meal-rotation.ts:329-339`].

**Measured closeness and variety**
- 54 invented people (two sexes, three body sizes, three goals; no diet, vegetarian, dairy-free), 28 days each — [run `grid.ts`, output `grid.txt`]: graded on target 1,512 of 1,512 days; inside the planner's bands 1,512 of 1,512; mean miss 0.5% calories, 3.2% carbohydrate, 5.9% fat; protein served 1.11x target; 21.7 different dishes a week and 66.8 in four weeks (of 112 servings).
- My 14 people: 12 of 14 inside the planner's bands on all 28 days; the keto man and the 17-year-old on none; all 392 days graded "on target" — [run `run.ts`].
- Protein per meal is steady by design. Typical ranges over 28 days: Sam breakfast 39-46 g, lunch and dinner 46-55, snack 15-23; Omar (202 g target) lunch and dinner 65-78 g; Edith breakfast 23-29, lunch and dinner 27-31 — [run `run.ts`].
- App's own scripts, run today: `measure:meal-week` 19.8 dishes a week, 99.9% of days in the bands with 7 dishes a meal; `measure:deep-pool` 83 dishes a meal, 19.1 different dishes a meal in four weeks (against 6.0 with the first seven only), 100% of days; `measure:simple-meals` simple dishes 90% on Quick, 67% on Moderate, 50% on Happy to cook; `measure:meal-protein-spread` largest single meal 77-92 g protein, mean 50/59/59/20 g by meal, 65.7% of days with a main meal more than 15% over an even split; `measure:usual-meals` a full set of a person's own meals makes up 52% of servings with days still 100% on target — [`m-*.txt`].
- `measure:meal-repeats` (modelled pools of 7 dishes): with leftovers on, 6.4 of 28 servings a week repeat a dish from the day before, 4.7 of them the leftover lunch; with leftovers off, 1.1 — [run].
- Pools are kept in step when targets move: if the meals no longer fit, the app offers to resize the same dishes, never silently — [`meal-refit.ts:18-41`].

**Changing meals**
- Swap a meal for one day (the other dishes keep and are resized together by at most about a quarter, with Undo), regenerate one meal, add or remove or swap one food, move a meal to another slot or swap it with another day, move calories between meals, add a meal by name (coach only), add your own meal — [`meal-rotation.ts:792-925`; `hold-around-pins.ts`; `meal-food-edit.ts`; `meal-move.ts`; `meal-day-move.ts`; `meal-rebalance.ts`; `my-meals.ts`].
- Eating out: the app asks light, normal or big and estimates 1.0x, 1.35x or 1.7x of the meal's planned calories, protein unchanged, extra energy split between carbohydrate and fat; shown as a range about 15% either side. The day's other meals shrink by at most a quarter, protein held at 95%; the next day is untouched. Run: Sam's 491 kcal dinner becomes 491, 663 or 835 — [`eating-out.ts` `EATING_OUT_FACTOR`, `EATING_OUT_SPREAD`; `meal-rotation.ts:825-900`; run `targets.ts`].
- Freestyle day: the plan steps aside, the person logs what they eat, and it is graded on protein and calories only — [`freestyle.ts:9-31`].
- Meals cooked elsewhere (by weekday): stay in the day at that meal's normal share, marked assumed, never shopped for; the app says it does not know what is on the plate — [`meals-elsewhere.ts:1-33`].

**Shopping list**
- Built from the same day function the screen uses, so it matches the meals shown, for 3, 7 (default) or 14 days; leftovers bought once with the dinner; meals out, cooked elsewhere and freestyle left out; cooked weights turned back into dry weights — [`grocery-store.ts:798-845, 311-330`; `cook-once.ts:47`]. It carries the label warnings in question 5 — [`src/components/GroceryList.tsx:629-630`]. It has no cost, budget or household-size setting (none found in the file's exports).

**Logging and grading**
- One tap logs a planned meal; "Log food or a drink" searches the 482-food table by name, or takes the person's own numbers (calories required) — [`food-quick-log.ts:1-60, 213`; run `foods.ts`]. The search covers this list only; I found no barcode or branded-product lookup in the food-logging code.
- A logged day: calories within 10% on target, 10-20% a little off, beyond 20% well off; protein "met" from 90% of target; protein above 1.4x a neutral note; carbohydrate and fat shown and never graded — [`meal-day-grade.ts:27-50, 88-140`].
- The week: average of logged days within 10% is "on track", said only from 3 days; days logged under half the target are left out as unfinished — [`meal-day-grade.ts:41-43`; `weekly-average.ts:18-27, 59-76`].

**Water and steps**
- Water target is 2,000 ml for everyone until they change it (1-6 litres); it is not worked out from weight, activity or heat — [`src/components/NutritionDisplay.tsx:232`; `supabase/migrations/20260807090000_create_dashboard_tables.sql:52`; `water-units.ts:40-41`]. If asked, the coach suggests about 35 ml per kilo — [`app-decisions.ts:491`].
- Step target from activity level: 6,000 / 8,000 / 10,000 / 12,000, described in the code as "a convention, not a measurement", and editable — [`steps-target.ts:18-45`]. Someone who says they walk 6,000 steps is classed "light" and given 8,000 — [with `onboarding-capture.ts:253-255`].

### Inferences
- "On target" for a planned day is close to automatic, so it says little about how good a day's food is.
- Numbers for days on target before 11 Dec 2026 in the project notes cannot be compared with these: the bands were widened then — [`meal-generation.ts:1500-1508`].

### Gaps
- Closeness of real plans months after sign-up, when weight has moved.

## What does the app know about the quality of the diet it serves beyond calories and macros?

### Takeaway
Almost nothing. The food table holds calories, protein, carbohydrate and fat only, so fibre, sugars, saturated fat, salt, vitamins, minerals and fruit-and-vegetable portions cannot be checked, shown or coached from data. My own estimates suggest fruit, vegetables and fibre are generally good except on low-calorie plans, while oily fish is erratic and red plus processed meat is often high for meat eaters.

### Cited Findings
- 482 foods, each with exactly four figures per 100 g: `kcal, protein, carbs, fat` — [run `foods.ts`; `food-db.ts` `Macros100g`]. Figures are described as USDA / McCance convention values, several "as recalled" or from pack labels — [`food-db.ts:11-19, 156-190`].
- A search of the whole app and server code for fibre, saturated fat, sodium, vitamins, micronutrients and five-a-day found no nutrition use: only words in chat safety filters — [grep over `src/lib`, `src/components`, `supabase/functions`].
- Each food also has a category (482 foods: 114 protein, 99 starch, 83 condiment, 46 vegetable, 45 dairy, 36 fruit, 34 fat, 25 other) and tags for allergens, legume, grain, refined sugar, high-carb, high-FODMAP and processed meat — [run `foods.ts`; `food-db.ts:36-92`]. **The processed-meat tag is filled in on 15 foods and used by no rule**; the code comment says so — [`food-db.ts:84-90`; run]. There is no red-meat or wholegrain tag.
- So the diet-quality checks that exist are: calories and macros; protein per meal through the split; variety of dishes; simplicity; piece and plate-size realism; and, for pregnancy only, a weekly count of tuna and oily fish — [`pregnancy-food.ts`; `meal-effort.ts`; `portion-scaler.ts`]. Checks that could be approximated from categories and tags but do not exist: vegetable and fruit grams, processed meat, legumes, oily fish for everyone. Checks that cannot exist on today's data: fibre, free sugars, saturated fat, salt, calcium, iron, iodine, B12, vitamin D, omega-3.
- "Mediterranean" as a diet choice filters nothing; it only adds a sentence to the AI writer's prompt, and does not touch library choice — [`diet-rules.ts` `mediterranean: []`; `generate-meals/index.ts:128-132`; run `probes.ts`: all 813 dishes pass].
- The coach's shared scope rules hold no guidance on fibre or vegetables — [grep of `supabase/functions/_shared/coach-rules.ts` for vegetable, wholegrain, fibre, alcohol, caffeine, supplement: one passing mention of hydration]. The team's own research document discusses fibre, vitamin B12 for vegans, folic acid and caffeine in pregnancy, but as research, not as something built — [`docs/research/coaching-rulebook-2026-12-10.md:189, 1604-1625, 1757-1762`].

**My estimates over 54 people x 4 weeks** — [run `grid.ts`]

| Group | Fibre g/day | Days at 30 g+ | Fruit+veg portions/day | Days at 5+ | Weeks with under 1 / 1-2 / 2-4 / over 4 oily fish portions | Weeks with red + processed meat over 490 g |
|---|---|---|---|---|---|---|
| All 54 | 41.8 | 76% | 8.8 | 92% | 137 / 38 / 28 / 13 of 216 | 119 of 216 |
| No diet (18) | 34.5 | 61% | 7.9 | 89% | 27 / 23 / 16 / 6 of 72 | 61 of 72 (mean 885 g, of which processed 228 g) |
| Vegetarian (18) | 51.3 | 92% | 9.9 | 96% | none | none |
| Dairy-free (18) | 39.7 | 75% | 8.5 | 91% | 38 / 15 / 12 / 7 of 72 | 58 of 72 (mean 923 g, processed 219 g) |
| Targets under 1,800 kcal (8) | 26.4 | 30% | 6.6 | 78% | 24 / 4 / 4 / 0 of 32 | 15 of 32 |
| Targets 2,600+ (16) | 54.6 | 98% | 10.5 | 98% | 35 / 12 / 11 / 6 of 64 | 37 of 64 |

- Lowest cases among my 14: Edith (1,144 kcal) 18 g fibre a day and no day at 30 g; Sam (1,559 kcal) 21 g and no day at 30 g. Highest: 52-57 g a day for Omar, Kofi and Tom — [run `run.ts`].
- Wholegrain share of grain foods by weight: about 39% on average; 12% for the coeliac, 2% for the gluten-free vegan — [run].
- Swings week to week are large because nothing balances them: Marcus 1.7, 4.1, 8.0, 5.8 oily fish portions in four consecutive weeks; Omar 8.0, 3.2, 0, 3.7 — [run].

**Method and limits of my estimates.** Ingredient lines were resolved with the app's own lookup and gram conversion. Fibre uses a table I wrote from general knowledge of food composition (`nutrients.ts`), so treat it as within about a quarter either way; foods with no figure (oils, spices, meats) count as zero. Fruit and vegetable portions are 80 g, 30 g for dried fruit (one a day at most), pulses one a day at most, sweet potato counted, potato not; tinned tomatoes, passata, salsa and avocado count, with no cap per food. Red meat is beef, lamb and pork: raw mince and raw pork loin x 0.7 for cooked weight, other cuts at the listed weight, so weeks heavy in steak or chops may be overstated by up to about 30%. Processed meat is the app's own tag. Oily fish uses the app's own pregnancy definition and 140 g a portion. Salt, sugar, saturated fat and vitamins were not estimated.

### Inferences
- The library itself is vegetable-rich, and a dish's vegetables are not scaled up with a bigger appetite except by the whole-dish scaling, so quality is a by-product of how dishes were written rather than something the planner aims at.
- Low-energy fat-loss plans are where estimated fibre falls short of 30 g most often.

### Gaps
- No real nutrient data to check my fibre estimates against. Salt is likely a question for ham, soy sauce, smoked fish and cheese-heavy weeks but cannot be put into numbers.

## How are allergies, diets, pregnancy and dislikes enforced, where exactly can something slip through, and what does the app say about its own limits?

### Takeaway
Diets and allergens are enforced in code on every ingredient line, and a food the table does not recognise is refused rather than assumed safe. What can slip through is a recognised food whose tags do not cover what some brands contain (for example ordinary stock passes gluten-free and pancake mix passes egg-free), anything about traces or brands, and foods-to-avoid typed in a word the app does not match. The app says plainly and often that ingredients are "filtered, not verified".

### Cited Findings

**How it works**
- 22 diets can be picked, plus four rules switched on for people (pregnancy, peanut-free, tree-nut-free, oat-free) — [`diet-rules.ts` `FORBIDDEN_TAGS`, `SELECTABLE_DIETARY_PREFERENCES`]. Each maps to banned tags; one unidentified ingredient breaks every active rule; an unknown diet value refuses everything rather than being ignored — [`diet-rules.ts` `validateMealAgainstDiet`].
- The check runs when a meal is made, added, swapped in, and again whenever saved meals are shown: a kept meal that breaks a newer restriction is not served — [`meal-generation.ts:644-657`; `meal-restriction-check.ts:1-30`; `meal-menu.ts:71`].
- Allergy card (Profile): 14 allergens, adrenaline pen, "may contain" traces, coeliac, oats. The allergen filters food; pen, traces and coeliac change only what is said — [`allergies.ts:1-60, 118-130`; `src/components/profile/AllergiesEditor.tsx:33-90`].
- Foods to avoid match words in the dish name and ingredients, with category words understood: "fish", "dairy", "seafood", "soy", "beef", "peppers", "spicy food" all kept the right test dish out — [run `probes.ts`; `meal-ingredients.ts` `containsPhrase`].
- Dishes in the library that pass each rule (breakfast / lunch / dinner / snack of 170 / 224 / 230 / 189) — [run `probes.ts`]: vegetarian 140/90/87/139; vegan 66/58/64/66; pescatarian 152/126/128/163; gluten-free 98/92/125/141; dairy-free 98/153/167/111; halal 157/205/208/182; kosher 155/171/164/170; low-FODMAP 119/144/111/162; paleo 21/11/24/30; keto and low-carb 17/1/0/70.

**Where something can slip through (each tested against the real filter with `probes.ts`)**
- Gluten-free: chicken, beef and vegetable broth, Indian curry paste, beef jerky, granola, oats and oatcakes, BBQ sauce, chips, falafel, oyster sauce, ham and Quorn mince all pass. The filter does catch soy sauce, couscous, cornflakes, gravy granules, miso, gochujang, crackers and Worcestershire sauce. Oats are allowed on a gluten-free diet unless the allergy card says "no oats at all"; a line then says to buy certified oats — [`allergies.ts:86-110`].
- Egg-free: pancake mix, "fresh pasta" (read as plain cooked pasta), fish fingers and gnocchi pass.
- Celery-free: chicken and beef broth, gravy and coleslaw pass; vegetable broth is caught. Mustard-free: mayonnaise, curry powder and BBQ sauce pass. Sesame-free: falafel, bagel and burger bun pass. Soy-free: bread passes. Sulphite-free: raisins and prawns pass.
- Nut-free: curry paste, dark chocolate, coconut, sesame pass (labels vary by brand).
- Low-FODMAP: wholemeal bread, apple, honey, chickpeas, mushroom, avocado and skimmed milk pass; only 36 foods carry the tag (onion, garlic, leek, stone fruit and others). So the filter is narrower than its name.
- Halal and kosher check pork, alcohol, shellfish and meat-with-dairy, not slaughter; the code records this as a partial check — [`diet-rules.ts` comments]. I found no sentence on the setup, Profile or phrase-book screens saying so.
- Keto and low-carb: grapes, mango, banana, apple and a protein bar pass. The picker says: "Keto keeps bread, pasta, rice, potatoes, beans and added sugar out of your meals — but not fresh fruit. Your daily carb target stays a standard one, not a keto split." — [`coach-voice.ts:1617-1634`; shown in setup and on Profile, `SlotChipsCard.tsx:217`, `ProfileScreen.tsx:2105`].
- Foods to avoid: "eggplant" did not catch aubergine, "cilantro" did not catch coriander, "pulses" did not catch chickpeas.
- The project's own list leaves one question open: "usually contains" allergens on existing foods (bread and soy, mayonnaise and mustard, stock and celery) — [`BACKLOG.md:8172-8173`; `CLAUDE.md:2270`]. The coach is told the five minor allergens are tagged on only about ten foods and "treat any question about these five as one the data can barely answer" — [`supabase/functions/_shared/coach-rules.ts:53`]. (That count is out of date: the table now also tags sandwiches, breaded chicken, fish fingers, beer, pork sausage, gherkins, red wine and others, about 27 foods for celery, mustard or sulphites alone.)
- Crustaceans and molluscs share one shellfish rule — [`allergies.ts` `RULE_FOR`].
- Meals out and meals cooked elsewhere are outside every filter, and the app says it does not know what is on the plate — [`meals-elsewhere.ts:24-28`].

**Coeliac and traces**
- A coeliac gets the gluten-free filter plus label lines: "Check the label for a certified gluten-free mark on stock, sauces, cereals, bars and baked goods", "Buy oats marked certified gluten-free", and for traces "Check for 'may contain' warnings on stock, sauces, cereals, bars, protein powder and baked goods" — [`allergies.ts:86-130`; `allergen-free-claims.ts:24-27`]. They appear on the shopping list and the allergy card — [`GroceryList.tsx:630`; `AllergiesEditor.tsx:33`]. Soy sauce is refused and tamari accepted — [run].

**Pregnancy**
- While ticked, meals leave out foods tagged for the NHS avoid list: chorizo, pepperoni, salami, chicken liver, smoked salmon and oysters — [run `probes.ts`/grep of `pregnancy_avoid`]. Mould-ripened and blue cheeses, pâté, smoked mackerel, shark, swordfish, prosciutto and goat's cheese are not in the food table at all, so a dish naming one is refused as unidentified — [run].
- Passing the pregnancy filter: red wine and beer as ingredients, energy drink, coffee, ham, feta, bean sprouts, raw egg (read as egg) — [run]. No library dish is lost to it in bulk: 165/218/226/185 of 170/224/230/189 pass.
- Oily fish: weeks the app chooses are held to two 140 g portions; run today 0 of 110 rolling weeks over, worst 1.6 — [`meal-rotation.ts:411-440`; `measure:pregnancy-oily-fish`]. In my pregnant example the four weeks held 0, 0.8, 0.4 and 0 portions. Tuna (4 tins) is counted and said, never capped — [`pregnancy-food.ts:12-66`].
- Nothing in the food code mentions folic acid, vitamin D, iodine, caffeine or alcohol limits — [grep]. Calories: maintenance, "Check your calories with your midwife or GP."

**What it says about its limits**
- "Ingredients are filtered, not verified. Check labels if you have an allergy." on the meals screen and shopping list, with a longer note on brands, preparation and cross-contamination in setup and Profile — [`MealPlan.tsx:793`; `GroceryList.tsx:629`; `SlotChipsCard.tsx:204`; `ProfileScreen.tsx:2122`].
- The coach may never say a food is safe or free of an allergen; its server removes such a sentence and adds "I can't check traces or cross-contamination. Ingredients are filtered, not verified, so keep checking labels." — [`allergen-free-claims.ts:24-140`; `coach-rules.ts:50-62`].

### Inferences
- The filter is strictest where the food is unknown and weakest where a known food was never given a tag, which is the opposite of what the "refuse if unsure" design might suggest to a reader.
- Broth, curry paste and similar are used in library dishes (vegetable broth in 15, chicken broth in 14, curry paste in 6), so these gaps are reachable in ordinary weeks and rest on the label line.

### Gaps
- Whether the live AI writer proposes foods that fall in these gaps.

## What moves the targets over time, what does the app do at a fat-loss stall, and what protects someone from eating too little?

### Takeaway
Targets move with a trusted 7-day weight average (at least 3 weigh-in days, at least 1 kg), with changed answers, and with changes the person accepts. Fat loss has a full feedback loop (log first, then one small change, then a diet break, and calories back if loss is too fast). There is no equivalent loop for muscle gain or maintenance. Hard floors stop the app setting a very low target; what the person actually eats is not policed beyond going quiet.

### Cited Findings

**The fat-loss target**
- Aim 0.5% of body weight a week at 7,700 kcal per kilo; deficit never more than 25% of upkeep; never past 1% a week including trims — [`macro-calculator.ts:144-202`].
- Never below resting energy, nor 1,400 kcal (women) or 1,800 (men); if upkeep is under that floor, the target is upkeep — [`macro-calculator.ts:150, 183-191`].
- No deficit under 18 or below a BMI of 18.5 — [`macro-calculator.ts:181-182`]. Run: a 17-year-old at BMI 32 with a fat-loss goal gets 2,810 kcal, upkeep.
- These protections are only on the fat-loss path. A woman of BMI 16.7 with a "functional" goal gets plain maintenance (1,637) and with muscle growth +300; a 17-year-old with muscle growth gets +300 — [run `targets.ts`; `macro-calculator.ts:209-223`]. I found no message about being underweight anywhere in the app: 18.5 appears only in the calculator — [grep of `src/lib` and `src/components`].
- BMI 18.6 still gets a deficit (upkeep 1,658 to 1,399) — [run].
- `measure:fat-loss-targets`, run today, 1,080 bodies: 0 targets below resting energy, 0 below 1,400/1,800, 0 implying over 1% a week; median deficit 382 kcal and 0.5% a week; 190 bodies get no deficit; floors binding on 464 (minimum 146, BMI 144, resting 128, upkeep 46) — [`m-fat-loss-targets.txt`].
- A small, old or sedentary woman can sit well under 1,400 because the floor never lifts a target above upkeep: Edith 1,144; a 78-year-old of 48 kg on a functional goal 1,078 — [run `targets.ts`].
- Under 16 cannot sign up — [`minimum-age.ts:2-9`].

**What moves targets**
- Weight: the 7-day average of trusted weigh-ins, only with weigh-ins on 3 or more of the last 7 days and a move of 1 kg or more from the weight the target was last set from — [`nutrition-targets.ts:154, 277, 336-344`]. The move is announced with old and new numbers — [`nutrition-targets.ts:347-433`].
- A surprising weigh-in (more than 3% from the last, plus 0.15% a day since) is asked about; if confirmed it is saved but does not count until another day agrees within 1 kg — [`weigh-in-check.ts:40-110`]. A same-day correction of the sign-up weight, or a Profile weight edit, moves targets at once — [`nutrition-targets.ts:497-558`].
- Changing goal, activity, age, height, sex, experience, sport or macro split recalculates immediately, because targets are worked out on every read — [`nutrition-targets.ts:1-21, 59-65`].
- One set of numbers for every day of the week: no training-day or rest-day difference — [`nutrition-targets.ts:59-65`].

**What never moves them**
- Food logged, steps, workouts done, calories burned, sleep, resting heart rate, a single weigh-in; and pregnancy weight gain (the weight is frozen once a target exists) — [`nutrition-targets.ts:287-344`; `app-decisions.ts:455, 612, 621`].
- For muscle growth, functional and conditioning goals nothing checks whether weight is doing what the goal intends; the trend reader stops at once for any goal but fat loss — [`fat-loss-trend.ts:147-151`].

**At a stall (fat loss only)**
- Reading: two 7-day averages two weeks apart, each with 3+ weigh-in days. Under 0.25% a week is a stall; over 1% is too fast, once past the first fortnight — [`fat-loss-trend.ts:44-66, 180-240`].
- Step 1, the log: food logged on 5 of 7 days in both weeks and at most one of four weekend days missing; otherwise it only asks for a full week of logging — [`:235-237`].
- Step 2, one small change, the person's choice: 150 kcal less (never below the floors, and offered only if it moves the visible target by at least 100), or 1,500 more steps than their average — [`:247-265`].
- Step 3, after a change has been tried and 8+ weeks of dieting: a two-week maintenance break — [`:239-245`].
- Too fast: 150 kcal a day back — [`:224-232`].
- Nothing changes without a tap; Apply has an Undo; "Not now" rests that step for 7 days; one change per 20 days; never "more cardio" — [`:56-61, 419-433`; `fat-loss-trend.ts:15-25`]. Shown on Nutrition and offered by the coach from the same reading — [`src/components/NutritionDisplay.tsx:683-700`; `fat-loss-trend.ts:5-6`].
- Run: Sam's first 150 trim takes her from 1,559 to 1,419 (her resting energy floor), and a second changes nothing — [run `targets.ts`]. For anyone already held at a floor, steps or a break are all that can be offered.

**What protects against eating too little**
- The floors above; the plan itself always aims at the target; eating-out days shrink other meals by at most a quarter and keep 95% of protein — [as cited].
- The stall offer goes silent when: pregnant, under 18, BMI under 20, plan paused, 48 hours after a red-flag or a chat about health or eating very little, or when logged food averages under the floor — [`fat-loss-trend.ts:147-166`; `fat-loss-quiet.ts`; `supabase/functions/chat-gemini/fat-loss-silence.ts:9-29`]. Silence is all it does: the comment records that new referral wording is not written there — [`fat-loss-trend.ts:29-31`].
- Logging very little triggers no warning on screen that I could find. Days under half the target are treated as unfinished logs and left out of the week's average; the code says "a genuinely very low day is the coach's to raise" — [`weekly-average.ts:18-24`]. Low protein does get a mention: three logged days running under 80%, or an evening nudge at least 20 g short — [`coach-patterns.ts:107-116`; `coach-moments.ts:332, 386`].
- In chat the coach is instructed to say disordered-eating talk is outside what it can advise on, and to ask what is behind an extreme low number before anything else — [`coach-rules.ts:43-44`]. Whether the live AI does so was not tested.

### Inferences
- A person whose activity answer is wrong on a muscle-gain or maintenance goal is not corrected by the app; only a fat-loss user is.

### Gaps
- How often the stall ladder has fired for real people: no data. The change also needs a database step (`fat-loss-trend.ts:412-413` shows a "not switched on yet" message if it is missing); I could not check the live database.

## What does the app measure about its own meals, and what do the latest measurements say?

### Takeaway
It measures closeness to calories and macros, variety, repeats, pool depth, simplicity, protein spread, correct weighing states and pregnancy fish, with a dozen repeatable scripts, all run on made-up people and library dishes. All currently look good. It measures nothing about nutritional quality, and its one check of real AI-written meals needs the live database and did not run here.

### Cited Findings
- Scripts run today and results — [`m-*.txt` in the scratch folder]:

| Script | What it answers | Today's result |
|---|---|---|
| fat-loss-targets | are fat-loss targets safe? | 1,080 bodies, 0 under resting energy or the minimums |
| meal-bands | do served days fit? | graded on target 100% as made; 97.4% when pools were made for targets 10% too high |
| meal-variety | different days in a week | 4.6-4.8 of 7 on 7-dish pools; 3-4.5% of weeks identical |
| meal-repeats | dishes coming back | 15.3 dishes a week with leftovers, 18.1 without (7-dish pools) |
| meal-week | the week as served | 19.8 dishes, 99.9% of days in band; falls to 77% or 49% if a person pins an oversized lunch daily |
| deep-pool | library depth over a month | 83 dishes a meal; 19.1 different a meal in 4 weeks |
| meal-library, -depth | does each diet have choices? | 813 dishes, 0 structural faults; 10+ dishes a meal for 8 common diets at every target tried (keto, paleo, low-carb not in the test) |
| simple-meals | how much cooking? | 90 / 67 / 50% simple for quick / moderate / loves cooking |
| meal-protein-spread | is protein lopsided? | lunch and dinner 59 g, breakfast 50, snack 20 on average; largest meal 92 g |
| usual-meals | do own meals fit? | 105 of 110 typed meals can sit in an on-target day |
| pregnancy-oily-fish | NHS limit | 0 of 110 weeks over two portions |
| meals-costed-as-weighed | raw or cooked confusion | 561 library lines name a state, all 561 reach the right entry |
| empty-meals | AI writer down | no meal left empty for the 6 people tried, fewest 7 dishes (keto not among them) |
| meal-fresh-fit | does a new plan's dish fit? | 559 of 559 |

- `test:meal-quality` grades real AI-made meals from the live function and database on diet safety, macro accuracy, pool size, variety and cuisine spread — [`scripts/run-meal-quality.ts:1-60`]. The project notes say it never runs in a cloud session — [`CLAUDE.md`, "A measured floor for meals"]; not run here.
- The committed `quality-report.txt` and `audit-report.txt` cover training plans only; neither mentions meals or nutrition — [grep].
- **Notes and code disagree** in three places. (1) `CLAUDE.md` still quotes many earlier variety and on-target figures; it says itself they are not comparable after 11 Dec 2026, and today's are higher. (2) `CLAUDE.md` describes a library of 290 then 709 dishes; the code holds 813. (3) The comment above the food table says about 275 foods; it holds 482 — [`food-db.ts:21`; run `foods.ts`].

### Inferences
- The scripts test the diets the library serves well. Keto and low-carb (1 lunch, 0 dinners) and very lean high-calorie targets, the two failures I found, are outside all of them.

### Gaps
- Every measurement, the app's and mine, is on invented people and library dishes. Nothing here shows what a real user's saved meals look like, what the AI writer currently returns, or whether people cook and eat the meals.
