# Exercise planning: how the app measures up to professional standards

**Assessed:** the live version of the app (main branch, 23 December 2026), read-only.
**Assessed as:** a strength and conditioning coach who also assesses personal trainers would mark a colleague's work.
**Date:** 24 December 2026.

---

## 1. The short version

**Overall mark for exercise planning: 6.5 out of 10.**

On the scale used here, 6 is "competent and safe, clearly better than a template, with real gaps" and 8 is "what a good qualified professional delivers to a paying client". The app sits between the two.

| Area | Mark |
|---|---|
| 1. Intake and needs analysis | 5.5 |
| 2. Exercise selection and session design | 7 |
| 3. Dosing: weekly volume, effort, repetitions, rest | 6.5 |
| 4. Starting weights, progression, blocks and lighter weeks | 7 |
| 5. Conditioning, cardio and training alongside a sport | 5.5 |
| 6. Individualisation | 7 |
| 7. Adapting to what actually happens | 7.5 |
| 8. Special groups and training safety | 5.5 |

**Three things to know.**

1. **The best part of the app is what happens after the first session.** How it finds a starting weight, moves it from what was actually lifted, eases back after a break and reacts to pain is as good as the best apps on the market, and in places better. A qualified coach would sign that logic.
2. **The weakest part is what it knows before it plans, and who it plans for without checking.** It does not ask about symptoms, current training, or sport. A 16-year-old gets an adult's plan. Someone who ticks "heart condition" can still be given jumps, which the app's own rule says they should not get.
3. **The plan has no future.** After week 16 the app stays on the last week, which is an easy week, for as long as the person keeps training. Nothing offers a next plan.

Of the 39 standards checked: 1 exceeded, 18 met, 15 partly met, 2 missed, and 3 where the owner ruled differently from normal professional practice (two of which I would not sign).

---

## 2. How this was done, and what is measured against what is judged

**Measured by me**, by running the app's real plan builder with fixed random seeds (scripts and outputs listed in the appendix):

- 720 plans: every mix of 4 goals, 4 experience levels, 3 training styles, 3 session lengths and 2 to 6 days a week. One body type (man, 32, 80 kg, full gym, average recovery).
- About 120 further plans for particular people: ages 16, 17, 68 and 70; pregnancy; knee injury; four health conditions; a Muay Thai player; bodyweight only; home dumbbells; one day and seven days a week; very long sessions.
- I counted weekly sets per muscle the way current research does: a set counts in full for the muscle doing most of the work and as half for the muscles that help.

**Checked by me in the app's code**, wherever I was about to write "missing".

**Taken from the companion notes**, which ran the app's own simulators on the same version: the figures on how weights rise once someone logs, and how often a first weight is too heavy. I read those outputs but did not re-run them.

**Professional judgement**: the verdicts, the marks, and the view on each of the owner's rulings.

**Not assessed:** real users' results (there are none yet), the screens themselves (no browser was run), and how the AI coach words its advice (a separate assessment).

**Words used.** "Effort 8 out of 10" means stopping with about two repetitions left. "Main lift" means the first big lift of a session. "Lighter week" means a planned easy week (a deload).

---

## 3. The standards, and what the app does today

Sources are the standards notes in this folder unless marked. Evidence for every row is in the appendix, by row number.

### Area 1. Intake and needs analysis

| # | What a good professional does | What the app does today | Verdict |
|---|---|---|---|
| 1 | **Screens before planning.** Three facts decide go / go gently / see a GP first: is the person active now, do they have heart, metabolic or kidney disease, do they have symptoms. Known disease or symptoms means clearance before vigorous work ([ACSM screening][whitfield]; [NHS][nhs-adult]). The standard self-check form takes about five minutes and is designed to be filled in without a clinician ([PAR-Q+][parq]). | Stops under-16s. Offers five health ticks inside the injuries question, which can be answered "None". A tick shows one line advising a GP check, then builds the plan anyway. It never asks about symptoms (chest pain, dizziness, breathlessness) or whether the person exercises now. A one-line "check with a doctor" note is shown only to inactive beginners. | **Deliberately different.** Owner's rule: "The app does not screen anyone" (VISION), and health questions "fold into injuries" (14 Nov 2026). I would not sign it as it stands. |
| 2 | **Finds the real constraints**: days, minutes, kit and the weights available, likes and dislikes, sleep and stress ([standards notes, design loop][acsm26]). The better apps ask for the weights a person actually owns. | Asks days, session length, where they train, kit ticks for home trainees, style, cardio liking, sleep and stress. I measured each answer changing the plan. It does not ask a home trainee how heavy their dumbbells go: with no limit stated, a home plan printed up to 36 kg a side; with "10 kg" stated it stopped at 10. | **Partly** |
| 3 | **Establishes training age with evidence**, such as recent lifts or simple ability checks, not a self-chosen label ([NSCA needs analysis][nsca]; internal rulebook T1). Running apps that trusted self-rated ability were blamed for injuries ([benchmark notes][bench]). | One four-way label ("Beginner" to "Advanced"). A card in the first session asks non-beginners for a recent hard squat, bench and deadlift set. The first week tests weights. A self-rated "Advanced" is treated as one level lower until proven (21 Dec 2026). It never asks what the person does now, how long since they trained, or whether they can do a push-up or a pull-up. | **Partly** |
| 4 | **Asks about sport and its weekly timetable** ([NSCA needs analysis][nsca]). | Never asks. If the person happens to mention a sport, or adds it later on Profile, the plan changes a great deal: for a twice-a-week Muay Thai player I measured weekly sets falling from 73 to 45 and the heavy leg days moving onto the class days. If they do not mention it, the plan is built as if they did nothing else. | **Deliberately different.** Owner's ruling 7 Nov 2026: "Remember it when they say it", over asking everyone. I would not sign it. |
| 5 | **Records injuries and present pain, and sorts pain by seriousness** ([NHS red flags][nhs-back]; [NICE osteoarthritis][nice]). | Eight body areas plus "Other". Wherever pain is reported it asks which kind: a niggle (eased for a week), long-standing (kept out of future plans), or sharp, one-sided or worsening (see a professional, nothing changed). An "Other" injury does not change the exercises, and the app says so. | **Meets.** Ahead of every app in the benchmark notes. |

### Area 2. Exercise selection and session design

| # | What a good professional does | What the app does today | Verdict |
|---|---|---|---|
| 6 | **Covers push, pull, squat and hinge, and trains every major muscle at least twice a week or with enough weekly sets** ([ACSM 2026][acsm26]; [UK Chief Medical Officers 2026][cmo]). | The "hybrid" and "functional" styles do this well. The "bodybuilding" style does not. On two days it gives "Chest & Triceps" and "Back & Biceps": the legs got 2 to 3 sets a week in all 48 such plans I built, and the app's own quality score gave the example 11.6 out of 12. On six days it gives chest twice, back twice, shoulders once and legs once: about 21 to 24 weekly sets for chest, back, shoulders and triceps against 10 for the front of the thigh and 9 for the back. On four to six days this style gave three upper-body sets for every lower-body set. | **Partly** |
| 7 | **Orders the session sensibly** (big lift first, small lifts later, cardio after lifting) **and chooses exercises for a reason** ([ACSM 2026][acsm26]). | Main lift first, then other compounds, small lifts, trunk work; lifting before cardio. Exercises are ranked on fit, not drawn at random, and the reason is shown on screen. 265 exercises; choices respect kit, injury, level and age. | **Meets** |
| 8 | **Keeps the warm-up proportionate**: about 5 to 10 minutes, build-up sets only before the first heavy lift ([Iversen 2021][iversen]; [NHS][nhs-warm]). | Measured: 5.5 minutes for a 30 to 45 minute session, 7.5 for 45 to 60, 9.5 for 60 to 90, plus build-up sets at about 40, 60 and 80% before heavy work. | **Meets** |
| 9 | **Makes short sessions count**: three or four big movements, pairs of opposing exercises, first lift protected ([Iversen 2021][iversen]; [Zhang 2025][zhang]). | A 20 to 30 minute session is a main lift, a paired push and pull, and one more; median 26 minutes. "I've only got 40 minutes" keeps the main lift whole and cuts from the end. A "shortest version" of any session still counts. | **Meets**, and better than most apps. |
| 10 | **Keeps exercises long enough to progress them; varies for interest, not for its own sake** ([Baz-Valle 2019][bazvalle]; [ACSM 2026][acsm26]). | Main lifts stay for the plan, with a close cousin swapped in for experienced lifters. Every other exercise changes at each four-week block. So an accessory lift gets three working weeks, then is replaced by one whose weight has to be found again. The app's simulator found 12 to 28% of accessory lifts never went up. | **Deliberately different.** Owner's ruling 16 Nov 2026. Acceptable for experienced lifters; I would hold them longer for beginners. |
| 11 | **Teaches the movement and offers an easier version** ([UK personal trainer standard][cimspa]). | Written cues, a "How to" sheet, a video for some exercises and a YouTube search link for the rest, and a swap to an easier exercise. It cannot watch anyone lift. | **Partly.** No app in the benchmark does this well. |

### Area 3. Dosing

| # | What a good professional does | What the app does today | Verdict |
|---|---|---|---|
| 12 | **Sets weekly work per muscle for the person's level, goal and time.** Growth is detectable from about 4 weekly sets; about 10 or more is the aim for a trained person who wants muscle; returns flatten near 18 to 20; very high volumes add nothing ([ACSM 2026][acsm26]; [Pelland 2026][pelland]; [Jyväskylä 2026][jyv]). | There is no weekly target per muscle. Volume is whatever the session template and the session length produce. For experienced people on a muscle goal the medians are sound (chest 16.5, back 22.5, front of thigh 19, back of thigh 12). But the back of the thigh, the glutes and the biceps were each under 10 in about 3 plans in 10, and calves were under 4 in over half. At the other end, back was over 20 in two plans in three, and 71 of 720 plans gave some muscle more than 30. Choosing 90-minute-plus sessions produced 169 working sets a week on five days and 193 on six, with 34 to 39 for back and 41 to 56 for trunk. | **Partly** |
| 13 | **Matches load and repetitions to the goal**: heavy sets of about 6 or fewer for strength; anything from 5 to 30 for size ([ACSM 2026][acsm26]; [Currier 2023][currier]). | For experienced lifters, main lifts run 9 to 11 repetitions in the first block, 6 to 8 in muscle blocks, and 4 to 6 (3 to 5 for advanced) in the strength block. People with 6 months' experience never go below 6; beginners stay at 8 to 15. For experienced lifters the "functional strength" goal has six heavy weeks in sixteen and the muscle goal has three. There is no goal called simply "strength". | **Meets** |
| 14 | **Sets effort a little short of failure**, about 2 to 3 repetitions in reserve, easier for beginners ([ACSM 2026][acsm26]; [Refalo 2023][refalo]). | Effort 5 to 6 out of 10 in the first weeks for everyone, 6 to 7 for beginners throughout, 7 to 8 for others, 8 to 9 in the strength block. Explained as "two or three left in the tank". | **Meets** |
| 15 | **Rests long enough to repeat the set**: about 2 minutes or more on big lifts, over 60 seconds elsewhere ([ACSM 2026][acsm26]; [Singer 2024][singer]). | Main lifts 2 minutes, rising to about 2¼ to 2½ in the strength block; other compounds 60 to 75 seconds; small lifts 45 to 60. When time is short the app drops work before it cuts rest. | **Meets**, at the lower end. The owner's ruling of 18 Sep 2026 ("protect the rest, do less") is one a coach would sign. |

### Area 4. Starting weights, progression, blocks and lighter weeks

| # | What a good professional does | What the app does today | Verdict |
|---|---|---|---|
| 16 | **Finds the starting weight from real sets and starts below claimed ability.** Never tests a beginner's maximum ([standards notes, section 4][acsm09]). | Estimates from body weight, sex, level and age, then discounts it. Week 1 is a testing week: each main lift builds up in the session to a set with two or three left. A recent hard set, if known, replaces the guess. With no body details it starts at the empty bar. The app's simulator still found about 1 person in 5 meeting a first weight too heavy for someone like them, and 1 in 4 a bodyweight exercise they could not do. | **Meets.** Better than most apps. |
| 17 | **Moves the weight because of what was logged**: up by about 2 to 10% when the top of the range is reached, more repetitions first when the step would be too big, hold or drop after misses ([ACSM 2009][acsm09]; [Plotkin 2022][plotkin]). | Exactly this. Every set at the top of the range: up one step next time (100% of the time in the app's simulation). Capped at 10% for big leg lifts and 5% otherwise. "Too hard" or a short set holds; twice running drops a step. A lift that looked clearly too easy asks "one step or two?". The weeks ahead are rewritten from the log, with one line and an Undo. | **Meets.** Level with the best apps, and better explained. |
| 18 | **Moves cautious groups more slowly, never faster** ([standards notes, section 8][esc]). | On the day, yes: beginners, sore joints, health conditions and pregnancy move one step at a time. But the plan as first printed does the opposite. With a heart condition or high blood pressure ticked, the same man's squat was printed at 57.5, 62.5, 67.5 kg in weeks 1 to 3, against 57.5, 60, 62.5 healthy, and 82.5 kg in week 7 against 72.5. The app's written rule says the reverse should happen (these groups' printed weights are meant to stop sooner). | **Partly.** A defect. |
| 19 | **Uses simple blocks, and lighter weeks only as needed.** A lighter week cuts sets and can keep the weight. The one trial of a planned week off found no benefit and less strength. Beginners do not need one on a fixed timetable ([Bell 2023][bell]; [Coleman 2024][coleman]; [ACSM 2026][acsm26]). | Sixteen weeks in four blocks. Every fourth week is lighter for everyone, beginners included: sets cut by a third and weights cut to about 70%. Everyone's first block is also an easy introductory block (effort 5 to 7), including an advanced lifter who has typed in their lifts. So 7 of 16 weeks are below a normal training dose. The app also offers a lighter week when two signs of fatigue appear. | **Partly** |
| 20 | **Plans what comes next and reviews formally every 4 to 6 weeks** ([standards notes, section 2][acsm26], convention). | Reviews happen at each block. But at week 16 the plan stops on its last lighter week and stays there. Workout reminders stop. I found no screen or message offering a next plan. The only route is "Start a new plan" on Profile, which begins again with the introductory block and the testing week. | **Misses** |
| 21 | **Makes bodyweight and small-kit training harder over time**: a harder version, slower lowering, one leg, then added load ([internal rulebook T9, T15][iversen]). | Repetitions climb to 20, lowering is slowed in some blocks, and experienced people are offered a weighted belt. There is no step to a harder version. A man training at home with no kit was given box squats, air squats and split squats in every block for 16 weeks. | **Partly** |

### Area 5. Conditioning, cardio and training alongside a sport

| # | What a good professional does | What the app does today | Verdict |
|---|---|---|---|
| 22 | **Helps the person reach 150 minutes of moderate activity a week plus two strength days**, counting walking and sport ([UK Chief Medical Officers 2026][cmo]). | Strength: yes. Cardio is small and mostly optional: one optional 25 to 30 minute easy session a week on a muscle goal, about 10 minutes a week for a beginner on a muscle goal. A daily step target comes from a label (6,000, 8,000 or 10,000), not from the person's own steps. Nothing adds up the week's active minutes or mentions the 150. | **Partly** |
| 23 | **Sets intensity by feel and the talk test; heart-rate zones only as an option, with their uncertainty** ([NHS][nhs-adult]; internal rulebook C1 to C4). | Every cardio line gives an effort word and the talk test. Zones are opt-in, use a sound formula with "give or take 10", and are withheld for health conditions and pregnancy. | **Meets** |
| 24 | **Keeps most cardio easy, hard sessions to one or two a week, and gives beginners an easy base first** ([Oliveira 2024][oliveira]; standards notes section 7). | The rule exists (no more than three hard days, never two running). The output is uneven. A beginner on fat loss got rowing intervals (six 20-second efforts at 7 out of 10) after all three weekly sessions from week 1, and no easy walking. An intermediate on fat loss got three optional easy 40-minute sessions and no intervals. A beginner who chose "Conditioning" on three days got three lifting sessions with 12 to 14 minutes of easy cardio after each, and no cardio session at all. | **Partly** |
| 25 | **Progresses cardio over the weeks**, as it does weights ([ACSM framework][acsm26]). | Runners and first-time walkers get a real ladder. For everyone else week 15 is week 1: the same six rounds of rowing, the same 45 to 53 minutes easy, for 16 weeks. | **Partly** |
| 26 | **Controls the jump in the longest run**, measured against the last 30 days ([Frandsen 2025][frandsen]). | Today's run is held to 10% over the longest run logged in the last 30 days, and says so. | **Meets.** Ahead of most running advice. |
| 27 | **Fits lifting around hard sport**: count the hard sessions, lift before sport, keep some hours between, do not stack hard days ([Schumann 2022][schumann]; [Jyväskylä 2026][jyv]). | When the sport is known: hard sport lowers the lifting volume, hard days are capped at three, and heavy leg days are placed on the class days ("lift earlier, class later") so the days either side are easy. | **Meets when the sport is known** (see row 4). Owner's ruling 20 Dec 2026: I would sign it with one condition, below. |

### Area 6. Individualisation

| # | What a good professional does | What the app does today | Verdict |
|---|---|---|---|
| 28 | **Does not programme differently by sex or by menstrual cycle** ([Refalo 2025][refalo25]; [Colenso-Semple 2023][colenso]). | Same plan shape for men and women; sex changes only the starting weights. No cycle-based rules. | **Meets** |
| 29 | **For older adults: strength, balance and fast-but-controlled lifting, starting low; failure not needed** ([UK Chief Medical Officers 2026][cmo]; [ACSM 2026][acsm26]; [falls evidence][sherrington]). | A beginner from 60 gets machines, dumbbells and cables instead of barbells, no hanging or jumping, a balance hold in every warm-up, a "lift fast, lower slow" cue and optional walks. From 65 everyone gets the balance hold and no landing jumps. An experienced 70-year-old otherwise gets the younger person's plan, including sets of 4 to 6 at effort 8 to 9. | **Meets**, with one reservation: I would cap effort at 8 from 65 unless the person asks for more. |
| 30 | **Fits the kit, the time and the days the person really has** ([ACSM 2026][acsm26]). | Kit, session length (20 minutes to 90-plus) and one to six days all work and are honoured: sessions landed inside the time asked for in my grid. Ticking all seven days makes plan building fail with a generic "something went wrong" message; setup accepts the answer. | **Partly.** One defect. |
| 31 | **Builds around preference and lets the person change things**, because taking part matters more than the perfect prescription ([ACSM 2026][acsm26]). | Any exercise, day, session or the whole plan can be changed on screen or by asking the coach, with the cost explained first and an Undo. Only unsafe changes are refused. | **Exceeds** |

### Area 7. Adapting to what actually happens

| # | What a good professional does | What the app does today | Verdict |
|---|---|---|---|
| 32 | **Handles missed sessions and breaks without punishment**: never doubles up, restarts lower after a long break, with less volume for a week or two ([Halonen 2024][halonen]; internal rulebook T13). | One miss changes nothing. Two misses, or a missed week, bring a one-tap offer. After 10 to 20 days off weights repeat; 3 to 6 weeks, 90%; 6 to 12 weeks, 80%; longer, an offer to restart. The coach is also told that after a month off the first week has "about 65% of the working sets". That part is not built: the sets are not reduced. | **Partly.** Sound, with one statement that is not true. |
| 33 | **Eases off when performance or recovery falls; does not rewrite the plan for one bad night** ([Bell 2023][bell]; [Craven 2022][craven]). | Watches four signs (falling repetitions, raised resting heart rate, short nights, very hard sessions). One sign brings four quick questions and perhaps a lighter session today; two bring an offer of a lighter rest of the week. Always an offer. Without a watch only two of the four signs can appear. | **Meets** |
| 34 | **Treats a plateau as a question**: check attendance, sleep and effort first, change one thing ([Jyväskylä 2026][jyv]). | A stall is three sessions with no progress against the plan. A lighter week or a held weight is not called a stall. The coach is given the lift and one real option. Adding sets is not the reflex. | **Meets** in its rules. How the coach words it is untested on the current version. |
| 35 | **When something hurts mid-plan: modify for a niggle, keep the joint working where it tolerates it, refer the serious** ([NICE osteoarthritis][nice]; [NHS red flags][nhs-back]). | The three-way pain question from row 5 applies everywhere. A flagged knee keeps machine leg work: I measured leg press, step-downs and knee-strengthening drills, with 13 weekly sets for the front of the thigh. | **Meets.** Ahead of the market. |

### Area 8. Special groups and training safety

| # | What a good professional does | What the app does today | Verdict |
|---|---|---|---|
| 36 | **With a known heart, blood-pressure or metabolic condition: start light to moderate, no all-out or impact work until cleared, and condition-specific care** such as low-sugar risk on diabetes medicines ([ACSM screening][whitfield]; [ESC 2024][esc]; [ACSM diabetes 2022][t2d]). | A tick caps set effort at 8 and cardio at 7, withholds heart-rate zones and slows weight increases on the day. The app's own written rule for these people is "no jumps", and its coach is told to advise "no all-out effort, sprint, jump or impact work at all". The rule reaches the optional jump-training block and the coach's advice, but not the rest of the plan: 31 of 48 plans I built for the four conditions (aged 50) contained box jumps, broad jumps, clap push-ups or medicine-ball slams as warm-up drills, and a few ended with burpees or side-to-side bounds. All four conditions are treated alike; nothing is specific to diabetes or blood thinners. | **Partly.** A safety gap. |
| 37 | **Pregnancy**: stay active at moderate effort; no impact, no lying flat in later pregnancy, no new vigorous activity; pelvic floor work; clear stop signs ([NHS 2026][nhs-preg]). | No jumping, no lying flat or face down, no heavy sets under 8 repetitions, no strength block, pelvic floor work in every warm-up, effort capped and weights held from 28 weeks, easy cardio only. I measured no interval sessions in any pregnant plan. The plan pauses at the due date. | **Meets.** The strongest special-group work in the app. |
| 38 | **After birth**: gentle walking and pelvic floor work early; after the 6 to 8 week check, build from moderate to vigorous over at least three months; avoid sit-ups, planks and impact at first where the stomach muscles have separated ([NHS][nhs-postnatal]; [UK Chief Medical Officers 2026][cmo]). | Training is paused from the due date with a line about the postnatal check. Afterwards the offer is a normal plan from week 1 with pregnancy settings off. There is no walking or pelvic floor guidance during the pause, no staged return, and no way for someone who joins after giving birth to say so. | **Partly** |
| 39 | **Ages 16 and 17**: weights only with a qualified adult teaching and supervising; technique first; no maximal work ([NHS][nhs-young]). | The training plan for a 16 or 17-year-old was identical, line for line, to a 32-year-old's (140 of 140 exercise lines). No supervision note exists. | **Misses** |

---

## 4. The gaps: what they cost a real person, and what to change

"Coaching" decisions belong to the project's lead. "Owner" decisions cover what the app says or claims, anything medical, and the owner's own rulings.

| # | What it costs a real person | Recommended change (what the person would see) | Size | Evidence | Decision |
|---|---|---|---|---|---|
| 1 | Someone with chest pain on exertion, or a heart condition and no current exercise, is handed a full plan with heavy sets and hard intervals. A human trainer who did this would fail their assessment. | One extra screen: "Do you exercise regularly now?" and "Any of these: chest pain or tightness on effort, dizziness or fainting, breathlessness at rest?". A yes to symptoms, or a condition with no current exercise, gives a gentle starter plan (walks and light strength) and a clear "check with your GP, then tap here" to unlock the rest. This is a self-check, not a diagnosis. | Medium | Strong as a professional standard; modest as proof of harm prevented | Owner |
| 2 | A home trainee is shown weights they do not own, and may conclude the app does not fit them. | When dumbbells or kettlebells are ticked, ask "How heavy do they go?" on the same screen. | Small | Good (benchmark apps do it) | Coaching; adds a tap to setup, so tell the owner |
| 3 | A heavy novice is given pull-up negatives for 9 to 11 repetitions; someone back after two years is planned as a regular. People meet exercises they cannot do in week 1. | Two taps in setup: "Training regularly now?" (yes / back after a break / new) and "Can you do 5 push-ups? One pull-up?". Bodyweight exercises then start at a version the person can do. | Medium | Moderate | Coaching; wording for the owner |
| 4 | A footballer or boxer who does not think to mention it gets a full plan on top of their sport: too much hard work, legs trained the day before a match. | One optional screen: "Do you play a sport or go to classes? Which days?" with Skip. The owner asked for a shorter setup (14 Nov 2026); this is the question I would add even so, because no other answer changes the plan as much. | Small | Strong as professional practice | Owner (reverses the 7 Nov ruling) |
| 6 | Two days a week on the "bodybuilding" style leaves the legs almost untrained. Six days trains them once. | Two or three days on any style: whole-body sessions. Four or more days: legs at least twice a week. Lower-body sets never less than half the upper-body sets. | Medium | Strong | Coaching |
| 10 | A beginner's smaller lifts change before they have learned them, and each new one starts light again. | For beginners, keep the same accessory lifts for two blocks (eight weeks). Others unchanged. | Small | Weak (convention) | Owner, on coaching advice |
| 11 | Nobody checks technique. | No change now. Not solved by any rival, and costly. | Large | Weak | Owner |
| 12 | Some muscles get too little to grow well. People who pick long sessions get far more work than does any good, with a real risk of sore joints and of giving up. | A weekly allowance per muscle: at least 4 sets for everyone, at least 10 for the main muscles of an experienced person on a muscle goal, and no more than about 20 to 24. Spare session time goes to longer rests on the big lifts, optional conditioning or mobility, as already happens for beginners. | Medium to large | Strong for the shape, moderate for the exact numbers | Coaching; it narrows "ask for 90 minutes, get 90 minutes of lifting", so tell the owner |
| 18 | The people the app is most careful with are shown the fastest-rising weights on paper. Someone following the printed plan lifts 10 kg more by week 7 than a healthy person would. | Printed weights for these groups rise by the same or smaller steps than everyone else's. | Small | Strong (it contradicts the app's own rule) | Coaching |
| 19 | A beginner training twice a week spends a quarter of the plan on easy weeks they do not need. An advanced lifter waits until week 5 for a proper session. | Beginners and people on one or two days: a lighter week every eight weeks, or when the fatigue signs appear. Experienced lifters who give their lifts: skip the introductory block. Lighter weeks cut sets and keep most of the weight. | Small to medium | Moderate | Coaching |
| 20 | Anyone who stays past four months trains an easy week for ever, with no reminders, or restarts from scratch and loses their momentum. This hits exactly the users the app most wants to keep. | In week 15 or 16: a short review ("what moved, what is next") and a next plan offered in one tap, carrying the current weights and skipping the testing and introductory weeks for anyone who is not a beginner. | Medium | Strong (basic programme design) | Coaching for the plan; owner for the words |
| 21 | Home trainees stop progressing once 20 repetitions is easy. | At the top of the range, offer the next harder version (for example split squat to rear-foot-raised split squat; incline push-up to push-up to feet-raised). | Medium | Moderate | Coaching |
| 22 | A person can follow the plan fully and still be well short of the national activity guideline without knowing. | A weekly line, "Active minutes: 95 of 150", counting walks, sport, cardio and steps. Two optional easy sessions offered to everyone, beginners included. | Small | Strong | Coaching; wording for the owner |
| 24 | Beginners get the hard version; people who chose "Conditioning" get little conditioning. | Beginners: easy walking or cycling on rest days first, intervals from the second block and at most once or twice a week. "Conditioning" goal: at least two real cardio sessions a week, one of which becomes harder over time. | Small to medium | Moderate | Coaching |
| 25 | Fitness stops improving after the first few weeks because nothing gets harder. | Cardio grows a little each block: a few minutes longer, or one more round. | Medium | Strong as a principle | Coaching |
| 30 | A keen person who ticks every day gets an error and no plan. | Offer six days and one rest day, with a line saying why. | Small | n/a (defect) | Coaching |
| 32 | The coach can tell someone their first week back has fewer sets when it does not. | Build the reduction (about two thirds of the sets in the first week after a month off), or remove the line. | Small | Weak for the exact number | Coaching |
| 36 | A person who ticked "heart condition" or "on blood thinners" is asked to do box jumps or slams in a warm-up, while the app's own rule, and its coach, say no jumps or impact for them. | No jumping, slamming or burpee items anywhere in a plan with a health tick. Then decide whether diabetes and blood thinners need their own lines (for example, carry fast sugar; avoid fall-risk moves). | Small for the fix; medium for condition-specific lines | Strong | Coaching for the fix (it is the app's stated rule); owner for any new medical wording |
| 38 | A new mother returns to a full plan, possibly with planks, jumps or running, as soon as she taps "I've had my check". | During the pause: optional gentle walks and pelvic floor work. After the check: a 12-week staged return (no impact, no planks or sit-ups at first, loads built gradually), and a "recently had a baby" tick in setup. | Medium | Good (NHS and Chief Medical Officers) | Owner |
| 39 | A 16-year-old lifts alone to an adult's plan. NHS advice is that under-18s use weights only when a qualified adult teaches and supervises them. | For under-18s: one plain line at setup ("learn these lifts with a qualified adult watching"), effort capped at 7, one step at a time, no heavy low-repetition block. | Small | Good (NHS) | Owner |

---

## 5. The owner's rulings, judged plainly

The owner asked to be told when a past ruling is a mistake.

**Rulings I would not sign**

- **"The app does not screen anyone"** (VISION; health ticks folded into injuries, 14 Nov 2026). The reasoning was that screening is a clinical act the app is not qualified to perform. That is a misreading. The standard pre-exercise check is a self-completed form made for exactly this purpose, and its only output is "carry on" or "see your GP first". Asking two more questions is not diagnosis. Not asking them is the single biggest gap between this app and a qualified trainer.
- **Sport is not asked about in setup** (7 Nov 2026). Sport changes the plan more than any other answer I tested, and the app has excellent logic for it that most players will never reach.
- **"16 and over" with no change to training** (26 Nov 2026). The age limit is reasonable. Giving 16 and 17-year-olds an unsupervised adult plan with no word about supervision is not.

**Rulings I would sign with a condition**

- **Heavy legs on a hard class day** (20 Dec 2026). "Hard days hard, easy days easy" is a recognised approach and the measured result is good (far fewer back-to-back hard days). The condition: it only works if lifting and the class are hours apart. Someone who lifts at 6pm and spars at 7pm is worse off. The app should ask once, and otherwise put heavy legs on the day furthest from the classes.
- **Accessory lifts change every block** (16 Nov 2026). Fine for experienced lifters. Beginners would do better keeping them for two blocks.
- **"Age only adds safeguards and never downgrades"** (13 and 21 Nov 2026). Right in spirit: older people are not fragile and respond well to strength training. I would add one safeguard: effort capped at 8 from age 65 unless the person asks otherwise.
- **"A time cap is a promise: ask for 90 minutes, get roughly 90"** (VISION). Right for session length. Wrong if it means 90 minutes of lifting. The owner already accepted this for beginners (18-set cap, 21 Nov 2026); it should apply to everyone.

**Rulings a top coach would sign as they stand**

"Protect the rest, do less" (18 Sep), the three-way pain question (15 Sep), advise-then-allow with four hard stops (28 Nov), the 18-set beginner cap (21 Nov), weights that update from the log automatically but ask when a lift looks too easy (17 and 19 Dec), heart-rate zones as an opt-in extra (10 Dec), running by minutes and effort with no pace (13 Nov), and the pregnancy rulings (15 Nov to 11 Dec).

---

## 6. Marks by area

**1. Intake and needs analysis: 5.5.** The app collects goal, time, kit, injuries and recovery well, and each answer visibly changes the plan (row 2). It handles injuries better than any rival (row 5). But a professional's consultation rests on screening, real training history and the sport timetable, and the app has none of the three by default (rows 1, 3, 4). Level is a label the person chooses. A competent intake, short of a professional one.

**2. Exercise selection and session design: 7.** Sessions are well built: sensible order, proportionate warm-up, real reasons for each choice, strong short-session design (rows 7, 8, 9). The mark is held down by the bodybuilding split, which starves the legs (row 6), and by accessories that change before a beginner has learned them (row 10).

**3. Dosing: 6.5.** Effort, repetitions and rest are all set as a good coach would set them (rows 13, 14, 15). Weekly volume is the weak point: nobody is in charge of it. It is fine in the middle of the range, thin for some muscles, and far too high when someone picks long sessions on many days (row 12).

**4. Starting weights, progression, blocks and lighter weeks: 7.** The core is excellent: a safe start, weights that follow the log, honest explanations (rows 16, 17). That alone would earn 8 to 9. It is pulled down by the frame around it: no plan after week 16 (row 20), too many easy weeks (row 19), weak progression without equipment (row 21), and printed weights that rise fastest for the people who should rise slowest (row 18).

**5. Conditioning, cardio and sport: 5.5.** Intensity by feel, optional zones, the long-run rule and the sport logic are all sound (rows 23, 26, 27). But cardio is treated as an add-on to lifting. It does not progress, it is not counted against the national guideline, a beginner gets the hard version while the person who asked for conditioning gets little of it (rows 22, 24, 25), and the sport logic depends on a question that is never asked.

**6. Individualisation: 7.** Strong on kit, time, injuries, older beginners and preference, and correctly indifferent to sex (rows 28, 29, 30, 31). Weaker where it relies on self-rated level (row 3), where a 16-year-old or an experienced 70-year-old gets the standard adult plan (rows 29, 39), and it offers no way to prioritise a muscle group, which two rivals do.

**7. Adapting to what actually happens: 7.5.** The best area. Missed sessions, breaks, fatigue, stalls and pain all have defined, proportionate responses, offered rather than imposed (rows 32 to 35, 17). It loses marks because the promised set reduction after a break is not built, volume never adapts, people without a watch are half-blind to fatigue, and none of it has yet been seen working on real users.

**8. Special groups and training safety: 5.5.** Pregnancy and older beginners are handled with real care (rows 37, 29), and the hard stops are robust. But this is the area where mistakes hurt people, and there are four: no screening (row 1), jumps in plans for people with heart conditions (row 36), nothing for 16 and 17-year-olds (row 39), and no staged return after birth (row 38).

**Whole domain: 6.5.** Clearly better than a template and safer than most apps. Not yet what a good qualified professional delivers, mainly because of what it does not ask, what it does not cap, and what happens after week 16.

---

## 7. Against the best current apps

From the benchmark notes in this folder. Rivals were not tested hands-on, so this compares the app as measured with rivals as documented.

| Capability | Best documented | The app |
|---|---|---|
| Setup that changes the plan | Alpha Progression, MacroFactor Workouts | **Level** on goal, level, days, time and kit. **Behind** on available weights and muscle priorities. **Ahead** on injuries and health ticks. |
| Safe starting weights | MacroFactor Workouts (gives no weight until one is logged) | **Ahead.** Testing week with an in-session build-up. |
| Weight progression from the log | Hevy, Alpha Progression, MacroFactor Workouts | **Level**, and better explained. |
| Sets adjusted per muscle from feedback | RP Hypertrophy, JuggernautAI | **Behind.** No weekly volume control at all. |
| Blocks and lighter weeks | RP Hypertrophy, JuggernautAI | **Level** within the 16 weeks. **Behind** after them: rivals roll on to the next block. |
| Readiness that changes today | JuggernautAI, Garmin | **Level.** Asks only when signs appear, which fits the evidence better than asking daily. |
| Swapping exercises | Hevy, MacroFactor Workouts | **Ahead.** Like-for-like, priced, once or for the block, with the cost stated. |
| Missed-session repair and eased return | Runna | **Level.** |
| Running plans | Runna | **Behind** on depth. **Ahead** on the long-run safety rule. |
| Beginners | Runna (running); RP is unsuited to beginners | **Ahead** for lifting: walking start, capped sessions, older-beginner rules. |
| Injury, pain and pregnancy safety | No app documented as doing it well | **Ahead.** |
| Health screening | None documented | **Level** with a weak market; behind a human trainer. |
| Explaining its reasons | MacroFactor | **Ahead.** |

---

## 8. Five strengths most worth protecting

1. **Weights that follow the log.** Up when the range is topped, held or lowered when it is not, capped per session, and explained in one line.
2. **The safe start.** A testing week, an in-session build-up, a discount for self-rated ability, and never a maximum test.
3. **Pain handling.** One three-way question everywhere, a serious answer that changes nothing and sends the person to a professional, and a sore joint that keeps working within tolerance.
4. **Pregnancy and older-beginner rules.** Detailed, conservative and consistent across every route into the plan.
5. **Fit to real life.** Sessions that land inside the time asked for, short versions that count, rest protected before work, and "advise, then allow" on every change.

## 9. Ten changes that would most benefit real users, in order

1. **Give the plan a future** (row 20). A review and a one-tap next plan at week 16, carrying the weights forward.
2. **Take jumps and slams out of plans for people with a health tick, and stop their printed weights rising faster than everyone else's** (rows 36, 18). Small, and it makes what the coach says true.
3. **Add the two-question safety check** (row 1). Symptoms and current activity, with a gentle starter plan until a GP says go. Owner's decision.
4. **Ask about sport, current training and two simple abilities in setup** (rows 4, 3, 2). About three taps. Owner's decision on the sport question.
5. **Put someone in charge of weekly volume** (rows 12, 6). A floor and a ceiling per muscle, legs twice a week on four or more days, whole-body sessions on two.
6. **A proper mode for 16 and 17-year-olds** (row 39). A supervision line and gentler rules. Owner's decision.
7. **Make cardio a real part of the plan** (rows 22, 24, 25). Easy base first for beginners, real sessions for the conditioning goal, progress each block, and a weekly "active minutes" count against 150.
8. **Lighter weeks by need** (row 19). Fewer for beginners and two-day trainees; no introductory block for experienced lifters.
9. **A staged return after birth** (row 38). Owner's decision.
10. **Three small repairs**: harder versions for bodyweight training (row 21), the promised set reduction after a long break (row 32), and seven-day weeks (row 30).

---

## Appendix A. Evidence by row

Paths are in the app's code unless they start with "my run". My scripts and outputs are in `/tmp/claude-0/s/569630305575/scratchpad/research-scratch/assess-training/` (outputs in its `out/` folder).

| Row | Evidence |
|---|---|
| 1 | Questions: `src/lib/onboarding-slots.ts:983-1164`. GP line: `src/lib/health-conditions.ts:212-218`. Doctor note only for inactive beginners: `src/components/onboarding/ConversationalOnboarding.tsx:2673-2683`. "No screening": `VISION.md:143`; `CLAUDE.md:2153`. Companion notes `app_intake_safety_coaching.md` sections 1 and 2. |
| 2 | One-answer-at-a-time test in `app_exercise_engine.md` section 1. Dumbbell limit: my run `v7.ts` (36 kg a side with no limit, 10 kg with one). The question exists but is never asked: `onboarding-slots.ts:1133, 1364`. |
| 3 | `onboarding-slots.ts:986`; `src/lib/first-session-lifts.ts`; `CLAUDE.md` Builder D1 line (21 Dec 2026). Searched setup and its coach for any push-up, pull-up or "currently training" question: none. Simulator figures: `app_exercise_engine.md` section 7. |
| 4 | `onboarding-slots.ts:1161-1171, 1368`; `BACKLOG.md:10890-10895` (ruling of 7 Nov 2026). My run `v1.ts` item 5 (73 to 45 sets; deadlift and squat days on class days). |
| 5 | `src/lib/edit-reason.ts:246-336`; `src/lib/other-injury.ts`. |
| 6 | My runs `grid.ts` + `an.py` + `an2.py` (bodybuilding 4 to 6 days: chest 24, shoulders 30, triceps 22, front of thigh 10.5, back of thigh 9; upper to lower direct sets 3.0 to 1; all 48 two-day bodybuilding plans under 4 sets for the front of the thigh) and `bb.ts` (the two-day and six-day weeks printed; score 11.6). |
| 7 | `src/lib/exercise-plan.ts` (ranking and ordering); `CLAUDE.md` "Chosen, not shuffled"; companion notes section 2. |
| 8 | My run `an.py` (warm-up seconds 330 / 450 / 565 by session length). |
| 9 | My grid (session minutes); companion notes section 2 (20 to 30 minute sessions, median 26.2). `CLAUDE.md` "Shortest version". |
| 10 | `CLAUDE.md:163` (ruling of 16 Nov 2026); app's simulator output `m-weights-rise.txt` (accessories that never rose: 12 to 28%; a new variation starts at a median 0.80 of ability). |
| 11 | `CLAUDE.md` ("About this exercise" sheet; YouTube search ruling of 17 Nov 2026). |
| 12 | My runs `an.py`, `an2.py`, `v5.ts`. "No invented target" is stated in the code: `src/lib/edit-tradeoff.ts:99-109`. 90-plus minutes on five days: 169 sets, back 34.5, trunk 41.5; on six days (advanced): 193 sets, back 38.5, trunk 56.5, sessions of 87 to 97 minutes. |
| 13, 14, 15 | My run `an.py`, sections "Main-lift reps/rest" and "RPE strings". |
| 16 | `src/lib/load-prescription.ts`; `src/lib/calibration-ramp.ts`; my run `v5.ts` (no body data: empty-bar weights). Simulator figures from the companion notes section 7. |
| 17 | `src/lib/progression-engine.ts:455-662` (read by me); `src/lib/reforecast.ts`; app's simulator `m-weights-rise.txt` (163 of 163 and 32 of 32 raises after the top of the range). |
| 18 | My run `v2.ts` part (a): squat, deadlift and bench printed week by week for healthy, high blood pressure and heart condition. The written rule: `supabase/functions/_shared/app-decisions.ts:115`. |
| 19 | My run `an.py` (lighter-week sets 68% of the week before; effort 5 to 6 in week 2 for all levels); `v2.ts` (weights about 70 to 75%). "Beginners' fewer fixed deloads: NOT BUILT" in `CLAUDE.md`, smart-blocks section. |
| 20 | `src/lib/calculations.ts:46-62` (the week count stops at the last week; "post-cycle regeneration is a Phase B / coach concern"); reminders stop at the plan's end: `supabase/functions/_shared/reach-out.ts:217`. Searched all app and server code for any end-of-plan message or offer: none. |
| 21 | My run `v1.ts` item 9; `CLAUDE.md` ("a harder variation, which has no card yet", 11 Dec 2026). |
| 22 | My run `v2.ts` part (h); `src/lib/steps-target.ts:38-44`. Searched for "150": only code comments. |
| 23 | `CLAUDE.md` heart-rate zones ruling (10 Dec 2026); cardio lines printed in my runs. |
| 24, 25 | My runs `v2.ts` part (h), `v3.ts`, `v4.ts`, `v6.ts`. |
| 26 | `src/lib/running.ts:16-17, 593-631`. |
| 27 | `CLAUDE.md:1929-1937` (ruling of 20 Dec 2026, built); `src/lib/hard-days.ts`; my run `v1.ts` item 5. |
| 28 | Companion notes section 1 (sex changes weights only). |
| 29 | `src/lib/older-beginner.ts` (rules from 60 and 65; "lift fast, lower slow" from 60, shown at `src/components/exercise/ExerciseRow.tsx:383`); balance hold: `src/lib/pathway.ts:19-45`, `src/lib/warmup.ts:969-982`. My runs `v1.ts` item 8 and `v5.ts` (68-year-old beginner; 70-year-old intermediate at 4 to 6 repetitions, effort 8 to 9). |
| 30 | My grid (720 of 720 built; minutes within the band); `v1.ts` item 1 and `v3.ts` (seven days fails; setup accepts seven). |
| 31 | `CLAUDE.md` "advise, then allow" (28 Nov 2026); `docs/coach-screen-parity.md`. |
| 32 | `src/lib/layoff.ts:35-62`. The set reduction has no caller: searched for `returnSetsFactor` across the app and server. The coach's line: `supabase/functions/_shared/app-decisions.ts:297`. |
| 33 | `src/lib/readiness.ts`; `src/lib/smart-blocks.ts`; both shown on screen (`ReadinessCheckin.tsx`, `SmartBlockOffer.tsx`). |
| 34 | `src/lib/coach-patterns.ts`; `src/lib/progression-options.ts`. |
| 35 | My run `v1.ts` item 7 (leg press 4 sets of 8 to 10, step-downs, knee drills). |
| 36 | My run `v1.ts` item 3 (impact items in 9, 7, 5 and 10 of 12 plans for heart condition, high blood pressure, diabetes and blood thinners). The jump rule covers only the optional "jump training" choice: `src/lib/jump-gates.ts:35-37`. The app's stated rule ("no jumps"): `src/lib/health-conditions.ts:63-70`. Coach's instruction: `supabase/functions/chat-gemini/index.ts:2858`. |
| 37 | `src/lib/pregnancy-rules.ts`; my run `v1.ts` item 6. |
| 38 | `src/lib/plan-pause.ts:72-85`. Searched for postnatal handling: only the pause and the restart. |
| 39 | My run `v1.ts` item 2 (140 of 140 lines identical at 16 and at 17). Searched for any supervision wording: none in training. |

## Appendix B. Limits of this assessment

- My grids use one body type. Women, older people and home kit were checked as individual cases, not in bulk.
- Plans were generated with nothing logged. What a person sees after logging was read from the code and from the app's own simulator, not watched on a phone.
- "Too heavy" and "could not do it" rates come from the app's simulator, which uses an invented model of strength.
- The benchmark apps were not used hands-on; their side of the comparison is from their makers' documents and reviews.
- Sources marked "search extract" below were not read in full.

## Sources

Most are quoted from `exercise_plan_standards.md` and `best_in_class_products.md` in this folder, which record how each was checked.

[acsm26]: https://pmc.ncbi.nlm.nih.gov/articles/PMC12965823/
[whitfield]: https://pmc.ncbi.nlm.nih.gov/articles/PMC7059860/
[parq]: https://pmc.ncbi.nlm.nih.gov/articles/PMC3596208
[nhs-adult]: https://www.nhs.uk/live-well/exercise/physical-activity-guidelines-for-adults-aged-19-to-64/
[nhs-back]: https://www.nhs.uk/conditions/back-pain/
[nhs-warm]: https://www.nhs.uk/live-well/exercise/how-to-warm-up-before-exercising/
[nhs-preg]: https://www.nhs.uk/pregnancy/keeping-well/exercise/
[nhs-postnatal]: https://www.nhs.uk/baby/support-and-services/keeping-fit-and-healthy-with-a-baby/
[nhs-young]: https://www.nhs.uk/live-well/exercise/physical-activity-guidelines-children-and-young-people/
[nice]: https://www.nice.org.uk/guidance/ng226/chapter/recommendations
[cmo]: https://www.gov.uk/government/publications/physical-activity-guidelines-uk-chief-medical-officers-report/uk-chief-medical-officers-physical-activity-guidelines
[nsca]: https://www.nsca.com/globalassets/certification/certification-pdfs/certified-strength-and-conditioning-specialist-job-task-analysis-summary-2025.pdf
[cimspa]: https://www.cimspa.co.uk/globalassets/document-downloads-library-all/education-and-training/prof-standards-and-mts/cimspa-ps-personal-trainer-v1.1.pdf
[bench]: https://the5krunner.com/runna/
[pelland]: https://link.springer.com/article/10.1007/s40279-025-02344-w
[jyv]: https://pmc.ncbi.nlm.nih.gov/articles/PMC13322123/
[currier]: https://pmc.ncbi.nlm.nih.gov/articles/PMC10579494/
[refalo]: https://pmc.ncbi.nlm.nih.gov/articles/PMC9935748/
[refalo25]: https://pmc.ncbi.nlm.nih.gov/articles/PMC11869894/
[colenso]: https://pmc.ncbi.nlm.nih.gov/articles/PMC10076834/
[singer]: https://pmc.ncbi.nlm.nih.gov/articles/PMC11349676/
[iversen]: https://pmc.ncbi.nlm.nih.gov/articles/PMC8449772/
[zhang]: https://pmc.ncbi.nlm.nih.gov/articles/PMC12011898/
[bazvalle]: https://pmc.ncbi.nlm.nih.gov/articles/PMC6934277/
[acsm09]: https://pubmed.ncbi.nlm.nih.gov/19204579/
[plotkin]: https://pmc.ncbi.nlm.nih.gov/articles/PMC9528903/
[bell]: https://pmc.ncbi.nlm.nih.gov/articles/PMC10511399/
[coleman]: https://pmc.ncbi.nlm.nih.gov/articles/PMC10809978/
[halonen]: https://onlinelibrary.wiley.com/doi/10.1111/sms.14739
[craven]: https://pmc.ncbi.nlm.nih.gov/articles/PMC9584849/
[schumann]: https://pmc.ncbi.nlm.nih.gov/articles/PMC8891239/
[frandsen]: https://pmc.ncbi.nlm.nih.gov/articles/PMC12421110/
[oliveira]: https://pmc.ncbi.nlm.nih.gov/articles/PMC11329428/
[esc]: https://academic.oup.com/eurheartj/advance-article-pdf/doi/10.1093/eurheartj/ehae178/58916755/ehae178.pdf
[t2d]: https://www.ovid.com/jnls/acsm-msse/fulltext/10.1249/mss.0000000000002800~exercisephysical-activity-in-individuals-with-type-2
[sherrington]: https://pubmed.ncbi.nlm.nih.gov/30703272/

Two sources were added by me and seen only as search extracts: the PAR-Q+ self-screening form ([Warburton and colleagues, 2011][parq]: seven yes/no questions, about five minutes, self-administered) and the Cochrane review of exercise to prevent falls ([Sherrington and colleagues, 2019][sherrington]: balance and functional exercise reduces falls in older people living at home).
