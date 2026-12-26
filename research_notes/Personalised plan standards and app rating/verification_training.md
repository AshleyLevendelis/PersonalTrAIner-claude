# Exercise planning: checking the assessment

**What this is.** A second professional tried to overturn the exercise-planning assessment in this folder (`assessment_training.md`), in both directions, and then marked the app again on the same scale.
**Checked against:** the live version of the app (main branch), read-only. Nothing in the app or in the assessment was edited.
**Date:** 24 December 2026.

---

## 1. The short version

**The assessment mostly stands. My overall mark is the same: 6.5 out of 10.** Four of the eight area marks move by half a point, two up and two down, and they cancel out.

| Area | Assessor | Mine | Why I differ |
|---|---|---|---|
| 1. Intake and needs analysis | 5.5 | **6** | One of the three gaps the mark rested on is not a gap: the app does ask how heavy a home trainee's dumbbells go, at the first session. |
| 2. Exercise selection and session design | 7 | **6.5** | The "legs left out" fault is wider than reported (it also hits two-day plans on two other styles), and I found people given exercises they could not do or no pushing work at all. |
| 3. Dosing | 6.5 | 6.5 | Confirmed, including the very high volumes. |
| 4. Starting weights, progression, blocks, lighter weeks | 7 | 7 | Confirmed. One criticism softened, one new reservation; they balance. |
| 5. Conditioning, cardio and sport | 5.5 | **6** | The assessor missed that cardio does get harder over the weeks, and that the conditioning goal does get real cardio sessions, for anyone who asks for cardio days. |
| 6. Individualisation | 7 | 7 | Confirmed. |
| 7. Adapting to what actually happens | 7.5 | 7.5 | Confirmed. |
| 8. Special groups and training safety | 5.5 | **5** | Every fault confirmed, and I found two more for people with a heart condition. |
| **Whole domain** | **6.5** | **6.5** | |

**Three things the final report should take from this.**

1. **Every serious fault the assessor reported is real.** I reproduced each one with my own test people and my own random seeds: no plan after week 16, jumps in plans for people with a heart condition, a 16-year-old's plan identical to an adult's, legs nearly untrained on some plans, runaway volume on long sessions, seven days a week crashing, and printed weights that climb faster for the cautious groups.
2. **Three statements in the assessment are wrong and should not be repeated.** The app does ask about dumbbell weights (at the first session, not in setup). Cardio does progress for people who have cardio days. Someone on the conditioning goal who says they love cardio does get real cardio sessions.
3. **The assessor missed faults as well as strengths.** The most important: a sedentary 58-year-old with a heart condition and high blood pressure is given hard-easy rowing intervals after all three weekly sessions from week 1; a 66-year-old with a heart condition on blood thinners is given heavy blocks of 3 to 5 repetitions; and a 130 kg beginner training at home is given full push-ups for sets of 12 to 14.

Of the 39 standards, I changed one verdict outright (row 2), corrected the facts in eight rows without changing the verdict, and confirmed the rest.

---

## 2. What I did

- **Ran the app's real plan builder for about 545 plans** of my own, with my own seeds, through the same two steps the app itself uses when someone finishes setup. I first checked that the assessor's shortcut (calling the second step alone) gives the same plan: it does.
- **Invented 24 awkward people**, three or more per area, and read what each would actually be given (for example: a sedentary 58-year-old woman with a heart condition; a 130 kg beginner with no kit; a 50 kg beginner woman in a gym; a 66-year-old on blood thinners; a fighter with four hard classes a week; a beginner with sore wrists and no kit; a runner; pregnant women at 14 and 30 weeks).
- **Ran the app's own rules directly** for progression, breaks and fatigue signs, and **re-ran the app's own "do the weights rise" simulator**. It gave the same numbers the assessor quoted.
- **Re-ran the assessor's own analysis** over their saved 720-plan data. The figures in the report reproduce. (The two result files saved in their folder hold an error message, not results, so I regenerated them into my folder.)
- **Searched the whole app**, including the server code, for anything the assessor marked as missing.
- **Opened the outside sources** behind the rows that matter most.
- **Checked every owner's ruling** the assessment relies on against the app's standing notes.

Evidence for every row is in section 12, by script and file.

---

## 3. The one verdict I changed

| Row | Assessor's verdict | My verdict | Why | Evidence |
|---|---|---|---|---|
| **2. Finds the real constraints** (kit and the weights available) | **Partly.** "It does not ask a home trainee how heavy their dumbbells go." | **Meets**, with one reservation. | The app asks "What are your heaviest dumbbells?" (and the same for a kettlebell or a loaded bag) on the day's workout screen, the first time a session needs that kit, for everyone not in a full gym. Asking at first use and not in setup was the owner's deliberate choice. "I'm not sure" is a valid answer and stops the question. The reservation: the 16-week plan a person can browse before that first session shows weights they may not own. For a typical person this is small: for a novice woman at home the heaviest weight printed in 16 weeks was 12 kg a hand, and 8 kg in week 1. The assessor's "36 kg a side" was one single-leg exercise for an experienced man. | `src/lib/load-ceiling-prompt.ts:19-22` (asked at first use, the owner's call) and `:127-146` (when it is asked); `src/components/exercise/TodayPanel.tsx:2517-2540` (shown on today's screen); my run `b2.ts` (row 2 lines in `out/b2.txt`). |

**Effect on the recommended changes:** the assessment's change "ask how heavy the dumbbells go, on the kit screen" should be dropped or reduced to "also ask it where the full plan is first shown".

---

## 4. Rows where the verdict stands but the facts need correcting

| Row | What the assessment says | What is actually true | Evidence |
|---|---|---|---|
| **3. Training age** | "It never asks ... how long since they trained." | Partly true. The level question's own choices carry this: "Beginner: new to this, or coming back after a long break", "Some experience: training fairly regularly for 6+ months", "Experienced: 2+ years, comfortable with the big lifts". A returner is steered to Beginner. Also, "a self-rated Advanced is treated one level lower until proven" applies only to the first week's weights. My self-rated advanced returner still got 130 working sets a week and a block of 3 to 5 repetitions. Verdict stays **Partly**. | `src/lib/onboarding-slots.ts:61-66`; `CLAUDE.md:2074-2080` (testing week only); my person P2 in `out/people.txt`. |
| **6. Covers every muscle** | "The hybrid and functional styles do this well. The bodybuilding style does not." | The bodybuilding fault is confirmed (two days: front of thigh 3 weekly sets; five days: legs once a week, 66 upper-body sets to 22 lower; six days: 71 to 21). But the problem is wider. On two days a week the "functional" style gave the chest 2 weekly sets and the "combat" style gave the front of the thigh 4. In the assessor's own saved data, 56 of 144 two-day plans had the front of the thigh under 4 weekly sets and 35 had the chest under 4, and most of the chest cases were not bodybuilding plans. Verdict stays **Partly**; the fix should cover every two-day plan, not one style. | My run `b1.ts` (rows 6 and 6b in `out/b1.txt`); assessor's data re-run, `out/assessor_an2_rerun.txt`. |
| **19. Blocks and lighter weeks** | "Everyone's first block is an easy introductory block ... including an advanced lifter who has typed in their lifts. So 7 of 16 weeks are below a normal training dose." | The effort labels are as stated (weeks 1 to 3 read 5-6, 5-6, 6-7 for every level). But for someone who gives their lifts the weights are not light: a man who said he benches 115 kg was printed 4 sets of 9 to 11 at 110 kg in week 2, labelled "effort 5 to 6". That is a real session with the wrong label. For people who give no lifts the first block is light, as the assessor says. Also, the outside sources do not say beginners need no fixed lighter weeks (see section 6); that part is professional judgement, which I share. Verdict stays **Partly**, with weaker evidence than stated. | My person P10 in `out/people.txt`; `out/d1.txt` (row 14 line). |
| **24. Cardio mix** | "A beginner who chose Conditioning ... got no cardio session at all." | True for someone who says they only "tolerate" cardio. Anyone who says they love cardio is asked how many cardio days they want, and then gets real sessions. An experienced person on the conditioning goal with two cardio days got about 96 to 120 minutes a week (two planned sessions and one long easy one); with three cardio days, a weekly hard interval session as well. Anyone can also set cardio days on Profile. Separately, a sedentary beginner who picks "ease in" gets a walking plan from 20 up to 35 minutes with home strength from week 3. Verdict stays **Partly**: the question should reach everyone on the conditioning and fat-loss goals, and I confirmed the uneven output (beginners on fat loss get intervals three times a week; experienced people get three easy sessions and no intervals). | `src/lib/onboarding-slots.ts:1028-1035` (asked only of cardio lovers); my run `cardio.ts`, `out/cardio.txt`. |
| **25. Cardio progression** | "For everyone else week 15 is week 1." | Wrong for cardio-day sessions. The interval session grows every block (work time 30, 35, 40, then 45 seconds; rounds 8, 9, 10 within a block), and the walking and running plans climb as the assessor says. What does not progress: cardio after lifting, rest-day cardio, and steady cardio-day sessions, which rise within a block and then reset (for example 35, 39, 41, 30 minutes, repeated four times). Verdict stays **Partly**. | `out/cardio.txt` (P21 and P21b, week by week). |
| **28. Sex** | "Sex changes only the starting weights." | Nearly. With body weight held the same, a man's and a woman's plan had the same sets and effort on every line, but 8% to 10% of lines had different repetitions and 3% to 12% a different exercise. The cause is the app's small-weights rule (when the next weight step is too big, repetitions go up instead), not a rule about sex. Verdict stays **Meets**. | My runs `d1.ts`, `d2.ts` (`out/d1.txt`, `out/d2.txt`). |
| **36. Health conditions** | "31 of 48 plans ... contained box jumps, broad jumps, clap push-ups or medicine-ball slams." | Confirmed in direction; my wider sample is lower. Of 144 plans (four conditions, ages 34, 55 and 62, three levels, four goals): 34 had a jump, clap push-up, burpee or bounding item, 35 had ball slams, and 63 (44%) had one or the other. It is mainly experienced people: beginners 3 of 32 with a jump item, intermediate and advanced 18 of 32 each. Verdict stays **Partly, a safety gap**, and it is worse than reported (see section 8). | My runs `b1.ts` (row 36) and `d1.ts` (row 36L). |
| **38. After birth** | "Afterwards the offer is a normal plan from week 1." | True, with a mitigation the assessor did not mention: the restart begins with a week of finding weights and then three weeks at low effort, and the first sessions back are eased. There is still no ban on impact, planks or sit-ups, and no walking or pelvic floor guidance during the pause. Verdict stays **Partly**. Note the source: the "avoid sit-ups, planks and high-impact exercise to start with" advice is real NHS advice, but it is on a different NHS page from the one cited, and that page also says to avoid heavy lifting at first. | `src/lib/plan-pause.ts:72-85`; NHS page checked, section 6. |

---

## 5. Rows I confirmed by my own test

| Row | Assessor's verdict | Confirmed? | What I ran and saw | Evidence |
|---|---|---|---|---|
| 1. Screening | Deliberately different | Yes | No symptom question and no "do you exercise now" question in setup. The level and daily-activity questions do let a sedentary beginner choose a walking start. | `onboarding-slots.ts:984-1104`; `VISION.md:139-148` |
| 4. Sport not asked | Deliberately different | Yes | The sport slot exists and is never asked. | `onboarding-slots.ts:1161-1171, 1368` |
| 9. Short sessions | Meets | Yes | Three awkward people on 20 to 30 minutes: main lift, one opposing pair, one more; 24 to 29 minutes. | `out/b2.txt` (row 9) |
| 12. Weekly volume | Partly | Yes, and worse at the top | Advanced, bodybuilding style, five days, 90-plus minutes: **179 working sets a week**; chest 46, shoulders 57, back 41.5 weekly sets; front of thigh 16, all on one day. A beginner on six days got 96 sets a week. | P5 and P7 in `out/people.txt` |
| 13, 14, 15. Repetitions, effort, rest | Meets | Yes | Reproduced from the assessor's data. One addition: on the conditioning goal, rests are 90 seconds on main lifts and 40 seconds on other compounds. | `out/assessor_an_rerun.txt`; P12 in `out/people.txt` |
| 17. Weights follow the log | Meets | Yes | The app's own rules, run for ten lifters: top of the range earns one step; well past the top in an early session earns two (8% on a squat, inside the 10% cap); a short set holds; a beginner, a heart condition or a sore joint gets one step only; "too easy" at 28-plus weeks pregnant holds. The app's simulator, re-run by me: 163 of 163 and 32 of 32 raises after the top of the range. | `c1.ts`, `out/c1.txt`; `out/weights-rise-rerun.txt` |
| 18. Cautious groups move slower | Partly, a defect | Yes | Man, 46, 88 kg: with high blood pressure ticked his squat was printed 75, 80, 85 kg in weeks 1 to 3, against 75, 77.5, 80 without. Woman, 52: deadlift 30, 35, 40 against 30, 32.5, 35. The pattern is: faster in the first two blocks, then held flat in the third while the healthy plan keeps climbing. | `out/b2.txt` (row 18) |
| 20. No plan after week 16 | Misses | Yes | Searched the app and server for any end-of-plan offer, message or next plan: none. The week counter stops at the last week; reminders stop; the owner's playbook does not mention it. | `src/lib/calculations.ts:46-62`; `supabase/functions/_shared/reach-out.ts:217`; `docs/PLAYBOOK.md` |
| 21. Bodyweight progression | Partly | Yes, and wider | An **advanced** man with no kit got air squats, box squats, lateral lunges and table rows for sets of 10 to 14, the same leg exercises a novice gets. | P24 in `out/people.txt` |
| 22. The 150 minutes | Partly | Yes | Nothing counts weekly active minutes. The only mention of 150 is in a code comment behind optional walks for older beginners. The daily step target on Home is the nearest thing. | Search results; `src/lib/exercise-plan.ts:6604-6611`; `src/lib/steps-target.ts` |
| 26. Long-run rule | Meets | Yes | The rule exists and is used by the screen that shows today's run. | `src/lib/running.ts:593-606`; `src/components/exercise/RestDayCard.tsx:637` |
| 27. Lifting around sport | Meets when known | Yes for one or two classes | Built and used by the plan builder. See section 8 for four classes. | `src/lib/exercise-plan.ts:7131`; `CLAUDE.md:1929-1937` |
| 29. Older adults | Meets, one reservation | Yes | A 68-year-old beginner's warm-up includes a single-leg balance hold; a 72-year-old beginner at home got gentle exercises, cool-down walks and two optional 20-minute walks. A 70-year-old advanced lifter got 3 to 5 repetitions at effort 8 to 9. | `out/b1.txt` (row 29); P14, P20 in `out/people.txt` |
| 30. Seven days | Partly, a defect | Yes | All six seven-day profiles I tried crashed. Setup accepts any number of days above zero. | `out/a1.txt`; `onboarding-slots.ts:1019` |
| 32. Breaks | Partly | Yes | Weights ease as stated (25 days off: 90%; 45 days: 80%). The "fewer sets" figure is worked out (0.65) and used by nothing. | `out/b1.txt` (row 32); search for `returnSetsFactor`: one definition, no caller |
| 33. Fatigue signs | Meets | Yes | Without a watch, two of the four signs cannot appear. Two worst answers offer a lighter session; one does not. | `src/lib/readiness.ts:44-73`; `out/b2.txt` (row 33) |
| 37. Pregnancy | Meets | Yes | Three pregnant women: effort capped at 7 (8 at 14 weeks), nothing under 8 repetitions, no strength block, no jumps, pelvic floor work in the warm-up, easy cardio only. | `out/b1.txt`, `out/b2.txt` (row 37); P17, P18 |
| 39. Ages 16 and 17 | Misses | Yes | Identical to a 32-year-old's plan on every line at three levels (448 of 448, 440 of 440, 444 of 444). An "experienced" 16-year-old reaches the heavy strength block at effort 8 to 9. No supervision wording anywhere in training. | `out/a1.txt` (row 39) |

Rows 5, 7, 8, 10, 11, 16, 23, 31, 34 and 35 I checked by reading the code and the plans above and found nothing to overturn; reservations on 7, 16 and 27 are in section 8.

---

## 6. The outside standards: do the sources say what the rows claim?

| Row | Claim in the assessment | Source | Result |
|---|---|---|---|
| 39 | Under-18s: weights only when a qualified adult teaches and supervises | NHS, physical activity for children and young people | **Confirmed.** "Young people can use weights for resistance exercise if a qualified adult trains them to use weights correctly and supervises them." The page covers ages 5 to 18. It does not say "technique first; no maximal work"; that part is the assessor's addition. |
| 22, 6 | 150 minutes of moderate activity a week plus strength work on two days | UK Chief Medical Officers' guidelines (updated 10 July 2026); NHS adults page | **Confirmed**, both. |
| 1 | People who have not exercised for some time, or have a medical condition, should check first | NHS adults page | **Confirmed.** "Speak to your GP first if you have not exercised for some time, or if you have medical conditions or concerns." |
| 1 | The standard self-check form: seven questions, about five minutes, self-completed | PAR-Q+ paper | **Confirmed**, with two corrections. The paper is Bredin and colleagues, 2013, not "Warburton, 2011". A "yes" leads to follow-up questions and then, if needed, to a qualified exercise professional or a further online check; it is not simply "see your GP". |
| 1, 36 | The three-fact screening rule (active now, known disease, symptoms) | ACSM screening paper | **Could not open** (the site refused automated reading). The description matches my professional knowledge of the 2015 ACSM rule, with one nuance: for an inactive person with a known condition, the rule recommends clearance before starting, not only "before vigorous work". That makes row 1 and row 36 stronger, not weaker. |
| 12, 6, 14 | About 10 or more weekly sets for growth; returns flatten near 18 to 20; train all major muscles at least twice a week; 2 to 3 repetitions in reserve | ACSM 2026 (an overview of reviews) | **Confirmed.** "Higher volumes (10 or more sets a week)"; diminishing returns beyond about 18 to 20; "at least twice weekly"; 2 to 3 in reserve suggested. The "about 4 weekly sets" floor is from two other papers (one of which, Iversen 2021, I confirmed). |
| 15 | "About 2 minutes or more on big lifts, over 60 seconds elsewhere (ACSM 2026; Singer 2024)" | ACSM 2026 | **Only partly confirmed.** ACSM 2026 gives no rest recommendation and reports that resting under or over one minute made no difference to strength. The two-minute figure is long-standing convention. The Singer paper I could not open. The app's rests are still reasonable. |
| 19 | "The one trial of a planned week off found no benefit and less strength" | Coleman 2024 | **Confirmed**, and worth stating precisely: it tested a full week of no lifting, in trained people, in a nine-week programme. It does not test the app's kind of lighter week. |
| 19 | "A lighter week cuts sets and can keep the weight"; "Beginners do not need one on a fixed timetable" | Bell 2023 (expert consensus); ACSM 2026 | **First half confirmed** (reduce volume; intensity may stay or fall; planned and as-needed both endorsed). **Second half not in either source.** ACSM 2026 does not mention lighter weeks; the consensus gives no beginner guidance. It is a fair professional view, not a cited fact. |
| 26 | Injury risk rises when one run is more than 10% longer than the longest in the last 30 days | Frandsen 2025 | **Confirmed** exactly (hazard 1.64 for 10 to 30% longer). |
| 8, 9 | Short sessions: three or four big movements, pairs; warm-up proportionate | Iversen 2021; NHS warm-up page | **Confirmed.** Iversen: one leg, one pull, one push; at least 4 weekly sets per muscle; pairing roughly halves the time; little support for a general warm-up when time is short. NHS: a warm-up "should take at least 6 minutes". |
| 27 | Lift before sport, keep some hours between | Schumann 2022 | **Partly confirmed.** No loss of strength or size from combining; explosive strength suffers when both are in the same session; three hours apart removes it. The paper found **no** effect of order, so "lift before sport" is convention. |
| 37 | Pregnancy: moderate effort, no lying flat later on, no new vigorous activity, pelvic floor work, clear stop signs | NHS exercise in pregnancy | **Mostly confirmed.** Lying flat, no new vigorous activity and "stop if you feel uncomfortable, too hot or unwell" are there. Pelvic floor work is not on the cited page, and "no impact" is not stated (the page warns against falls and bumps). The app is stricter than the page. |
| 38 | After the 6 to 8 week check, build from moderate to vigorous over at least three months; avoid sit-ups, planks and impact at first | UK Chief Medical Officers; NHS | **Confirmed**, the second from a different NHS page ("Your post-pregnancy body") than the one cited. |

Not opened by me, so still resting on the earlier notes: the Singer rest review, Pelland 2026, the Jyväskylä 2026 paper, the European cardiology guideline, the ACSM diabetes statement, and the NSCA and UK personal-trainer standards documents.

---

## 7. The owner's rulings the assessment relies on

| Ruling as described | Real? | Dated correctly? | Described correctly? |
|---|---|---|---|
| "The app does not screen anyone" (VISION); health questions "fold into injuries", 14 Nov 2026 | Yes | Yes | Yes. `VISION.md:143`; `CLAUDE.md:2153`. |
| Sport: "Remember it when they say it", 7 Nov 2026 | Yes | Yes | Yes, but it is recorded in the work log (`BACKLOG.md`, the 7 Nov entry), not in the standing notes. Worth knowing: on 15 Dec 2026 the owner did accept one new optional setup question ("Any training you enjoy?"), so an optional question is not ruled out in principle. |
| Accessory lifts change each block, 16 Nov 2026 ("All three as you suggest") | Yes | Yes | Yes. `CLAUDE.md:163-167`; restated in the playbook. |
| "Protect the rest, do less", 18 Sep 2026 | Yes | Yes | Yes. `CLAUDE.md:124`. |
| Heavy legs on a hard class day, 20 Dec 2026 | Yes | Yes | Yes, and it is built on the live version. `CLAUDE.md:1929-1937`. |
| "16 and over", 26 Nov 2026 | Yes | Yes | Yes. `CLAUDE.md:2321`. |
| 18-set cap for beginners, 21 Nov 2026 | Yes | Yes | Yes. `CLAUDE.md:289`. |
| "Age only adds safeguards and never downgrades" (13 and 21 Nov 2026) | In substance | Partly | **Not quite as described.** The phrase comes from a planning document and the work log. The standing note of 21 Nov reads "Age and level choose which exercises, never how much", made at the owner's request but recorded as the builder's own coaching decision. So this is a coaching decision the lead can revisit, not an owner's ruling to overturn. |
| "A time cap is a promise: ask for 90 minutes, get roughly 90" (VISION) | Yes | Undated | Yes. `VISION.md:48`. |
| "Self-rated Advanced treated one level lower", 21 Dec 2026 | Yes | Yes | Narrower than described: first-week weights only (section 4, row 3). |
| Pain question (15 Sep), advise-then-allow (28 Nov), weights update automatically (17 and 19 Dec), heart-rate zones opt-in (10 Dec), running by minutes and effort (13 Nov), pregnancy rulings (15 Nov to 11 Dec), YouTube link (17 Nov) | Yes | Yes | Yes. |

---

## 8. Faults and strengths the assessor missed

**Faults (each from my own run of the real plan builder)**

| # | Who | What they are given | Why it matters | Evidence |
|---|---|---|---|---|
| A | Woman, 58, 92 kg, sedentary, beginner, heart condition and high blood pressure, fat-loss goal | Rowing intervals (six rounds of 20 seconds hard, 40 easy, effort 7) after **all three** weekly sessions from week 1. Her cardio is word for word the same as a healthy person's. In week 2 she is also given rear-foot-raised split squats. | The health tick caps how hard, but not what kind. A trainer would start an uncleared, inactive person with a heart condition on easy steady work. | P1 in `out/people.txt`; `out/d1.txt` (row 36c) |
| B | Man, 66, advanced, heart condition and blood thinners | A "maximal strength" block and a "power" block, each with sets of 3 to 5 repetitions on bench, squat and deadlift, plus pull-ups and kettlebell swings. | The app's own reasoning for these people is "no maximal efforts and no breath-holding strain". Pregnancy removes the heavy blocks and keeps everything at 8 or more repetitions; a heart condition does not. | P19 in `out/people.txt`; `out/b1.txt` (row 36d) |
| C | Man, 130 kg, beginner, no kit | Full push-ups for 3 sets of 12 to 14, pike push-ups for 4 sets of 12 to 14, single-leg deadlifts and step-downs for 4 sets of 12 to 14, all labelled "effort 5 to 6". | He cannot do these. Body weight plays no part in choosing bodyweight exercises. This is the person behind the simulator's "1 in 4 met a bodyweight exercise they could not do". | P3 in `out/people.txt` |
| D | Woman, 25, 50 kg, beginner, gym | Incline barbell bench press, landmine press and a Smith-machine row at the empty 20 kg bar for 13 to 15 repetitions, in the same week as a dumbbell bench press at 2 kg a hand. | The barbell cannot go below 20 kg, so for a light beginner the first barbell weights are too heavy and do not agree with the dumbbell weights. | P9 in `out/people.txt` |
| E | Woman, 35, beginner, no kit, sore wrists, two short sessions | **No pushing exercise at all** for 16 weeks: no chest, shoulder or triceps work. 16 working sets a week. | A coach would find a wrist-friendly push. | P6 in `out/people.txt` |
| F | Experienced, conditioning goal, loves cardio, two cardio days | The hard interval session appears **only in the lighter weeks** (weeks 4, 8, 12, 16). In normal weeks the app turns it into an easy session because the week already has its hard days. | The hardest cardio lands in the weeks meant for recovery. | `out/cardio.txt` (P21) |
| G | Runner with a 10 km goal, starting from walk-run | Two walk-run sessions of 25 to 29 minutes, and beside them two optional "long aerobic sessions (running, rowing, cycling)" of 45 to 53 minutes from week 1. | The optional sessions contradict the careful run ladder if she runs them. | P13 in `out/people.txt` |
| H | Fighter with four hard classes a week, lifting on three days | A heavy squat day between two class days, and a circuit day with bounding and mountain climbers the day before a class. Hard work on six days of seven. | The sport logic works well for one or two classes; at four it has nowhere good to put things and does not say so. | P12 in `out/people.txt` |
| I | People who tick sets without typing | In the app's own simulator the weight on the card was more than 15% lighter than the person could lift on 35% of sessions (25% to 27% for people who type in what they lifted). | The safe start is safe, and for beginners (who move one step at a time) it can stay too light for weeks. | `out/weights-rise-rerun.txt`, first block |

**Strengths the assessor undersold**

- **Cardio days.** Real, progressive conditioning exists (section 4, rows 24 and 25). It is just not offered to everyone who needs it.
- **The walking start.** A sedentary beginner who chooses to ease in gets walks that grow from 20 to 35 minutes and gentle home strength from week 3. This is close to what the assessment asks for in its change 7.
- **The first-session kit question** (section 3).
- **The break rule distinguishes a whole-plan break from one neglected lift**, and never raises a number on return.

---

## 9. Corrected marks, area by area

**1. Intake and needs analysis: 6** (assessor 5.5). Screening, real training history and sport are still missing, and those are the heart of a professional's first meeting. But kit weights are asked, the level labels do carry "coming back after a break", and a sedentary beginner is offered a gentler start. That lifts it to "competent, with real gaps".

**2. Exercise selection and session design: 6.5** (assessor 7). Ordering, warm-up, short sessions and the reasons shown are as good as the assessor says. But a whole-body coverage fault that reaches three of four styles on two days a week, plus people handed exercises they cannot do (faults C, D) or no pushing at all (fault E), is more than a good professional would let through.

**3. Dosing: 6.5** (same). Effort, repetitions and rest are sound. Weekly volume has no owner: 179 sets a week at the top, under 4 weekly sets for a muscle at the bottom.

**4. Starting weights, progression, blocks and lighter weeks: 7** (same). The logging engine is confirmed by its own simulator and by my direct tests. The missing next plan is confirmed. The lighter-week criticism rests on weaker evidence than stated, but fault I (cards often well under ability) is a new reservation.

**5. Conditioning, cardio and sport: 6** (assessor 5.5). Cardio days progress, the conditioning goal can be served properly, and walkers and runners get real ladders. Still uneven, not counted against the national guideline, and dependent on questions most people are never asked (faults F, G, H).

**6. Individualisation: 7** (same). Very broad and mostly well done. Edges fail: seven days, an advanced person with no kit, sore wrists with no kit, ages 16 and 17.

**7. Adapting to what actually happens: 7.5** (same). Rules confirmed by running them. The unbuilt "fewer sets after a break" and no adaptation of volume remain.

**8. Special groups and training safety: 5** (assessor 5.5). Pregnancy and older beginners are excellent. But for people with a health tick the app changes how hard and not what kind: jumps, intervals for the inactive, and heavy low-repetition blocks all remain (faults A, B), on top of no screening, nothing for 16 and 17-year-olds and no staged return after birth.

**Whole domain: 6.5** (same).

---

## 10. Recommended changes: what I would add, drop or reorder

**Drop**

- "Ask how heavy the dumbbells go on the kit screen" (the assessment's gap 2). It is already asked at the first session. At most: ask it where the full plan is first shown.

**Reword**

- Gap 24 and change 7 ("Conditioning goal: at least two real cardio sessions"): the sessions exist. The change is to **ask the cardio-days question of everyone on the conditioning or fat-loss goal**, not only people who say they love cardio.
- Gap 25 ("cardio grows a little each block"): already true for cardio-day intervals. Extend it to steady sessions and to cardio after lifting.
- Gap 19 (lighter weeks by need): keep it, but mark the evidence as "expert consensus and professional judgement", not "moderate". The app's lighter week is within normal practice.
- Gap 6 (legs): apply to **every two-day plan on every style**, not only bodybuilding.

**Add**

1. **For anyone with a health tick: no sets under 6 repetitions and no "maximal strength" or "power" block, and easy steady cardio in place of intervals until they have some weeks logged** (faults A, B). This follows the app's own stated reasoning, as pregnancy already does, so it is a coaching fix. Any new wording about conditions stays with the owner.
2. **Exercises a person can do on day one** (faults C, D, E): choose bodyweight exercises by body weight and level; give light beginners dumbbells or machines where the empty bar is too heavy; always include one push, with a wrist-friendly version when wrists are flagged.
3. **Keep hard cardio out of lighter weeks** (fault F), and **remove the optional long sessions from a new runner's plan** (fault G).
4. **Say so when sport leaves no good day** (fault H): with three or more hard classes, offer upper-body lifting between class days and tell the person why.

**My order for the ten changes**

1. Health-tick fixes: no jumps or slams, printed weights no faster than anyone else's, no heavy low-repetition blocks, no intervals for inactive beginners. Small, and it is the safety item. (Assessment's 2, widened.)
2. Give the plan a future at week 16. (Assessment's 1.)
3. The two-question safety check. Owner's decision. (Assessment's 3.)
4. Put someone in charge of weekly volume, and train legs and chest properly on every two-day plan. (Assessment's 5, widened.)
5. Exercises a person can do on day one. (New.)
6. Ask about sport and current training in setup. Owner's decision on sport. (Assessment's 4, without the dumbbell question.)
7. A proper mode for 16 and 17-year-olds. Owner's decision. (Assessment's 6.)
8. Cardio: offer cardio days to everyone on the conditioning and fat-loss goals, easy base first for beginners, keep intervals out of lighter weeks, and count active minutes against 150. (Assessment's 7, reworded.)
9. A staged return after birth. Owner's decision. (Assessment's 9.)
10. Small repairs: lighter weeks by need, harder bodyweight versions, the promised set reduction after a break, seven-day weeks. (Assessment's 8 and 10.)

---

## 11. What I could not check

- **The screens.** No browser was run (and the browser checks were off limits). Everything about what a person sees is read from the code.
- **Whether the server-side coach changes are live.** Many of the coach's abilities are recorded in the app's notes as waiting on a server update. I could not see the live server.
- **Whether a typed-in dumbbell limit immediately re-prices the weeks already printed.** The question is asked and saved; a change on Profile is documented as re-pricing the plan; I did not trace the first-session route to the end.
- **How the coach words anything.** Separate assessment.
- **Real users' results.** There are none yet.
- **Five outside sources** (listed at the end of section 6) and the benchmark of rival apps.
- **A full repeat of the assessor's 720-plan grid.** I re-analysed their saved data and ran about 545 plans of my own, aimed at awkward cases and the rows that drive the marks.
- **Two of my ten direct progression checks** (a set one repetition short of the top, and "too hard" at the top) could not be tested with the pieces I called directly, so I make no claim on them.
- A model of ability sits behind the app's simulator. Its "too light" and "too heavy" rates are estimates.

---

## 12. Evidence: scripts and outputs

All in `/tmp/claude-0/s/569630305575/scratchpad/research-scratch/verify-training/` (outputs in its `out/` folder). Each was run as `cd /tmp/claude-0/s/569630305575/scratchpad/audit-main && NODE_ENV=production npx tsx <script>`.

| Script | Output | What it covers |
|---|---|---|
| `lib.ts` | | Shared helper. Builds a plan the way the app does at the end of setup (`src/App.tsx:2270-2272`). |
| `a1.ts` | `out/a1.txt` | Same result by the app's route and the assessor's shortcut; seven days (row 30); health ticks, first pass (row 36; this pass over-counted by matching "woodchop", corrected in `b1.ts`); ages 16 and 17 (row 39). |
| `people.ts` | `out/people.txt` | The 24 awkward people: every week's set count, cardio in weeks 1, 7 and 15, weekly sets per muscle, and weeks 2 and 7 printed in full. |
| `cardio.ts` | `out/cardio.txt` | Cardio week by week for seven people (rows 22, 24, 25). |
| `b1.ts` | `out/b1.txt` | Health ticks, clean count (row 36); the 66-year-old's heavy blocks; bodybuilding and other styles by days (row 6); older beginner's warm-up (row 29); pregnancy (row 37); breaks (row 32). The script stops with an error after the row 32 lines; the remaining checks were re-run in `b2.ts`. |
| `b2.ts` | `out/b2.txt` | Printed weights with and without a health tick (row 18); pregnancy main lifts and warm-up; fatigue signs (row 33); home dumbbells (row 2); 20 to 30 minute sessions (row 9). |
| `c1.ts` | `out/c1.txt` | The app's progression rules run directly for ten lifters (rows 17, 18). |
| `d1.ts`, `d2.ts` | `out/d1.txt`, `out/d2.txt` | Man against woman (row 28); health ticks by level; cardio with and without a heart condition; effort labels by week. |
| (app's own) `scripts/measure-weights-rise.ts` | `out/weights-rise-rerun.txt` | The app's simulator, re-run; identical to the figures the assessor quoted. |
| (assessor's) `an.py`, `an2.py` over their saved `grid.json` | `out/assessor_an_rerun.txt`, `out/assessor_an2_rerun.txt` | The assessor's 720-plan analysis, regenerated. |
| | `web/` | Saved copies of the NHS and government pages checked in section 6. |

App files cited above are under `/tmp/claude-0/s/569630305575/scratchpad/audit-main/`.
