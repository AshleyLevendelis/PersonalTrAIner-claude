# Assessment: screening, safety, the AI coach, behaviour support and claims

Assessed 24 December 2026 against the live branch of the app (the version merged on 23 December 2026). Written for a non-technical reader. File names and line numbers are kept to the appendix.

## The short version

**Domain score: 5.5 out of 10.** On the scale used here, 6 means "competent and safe, clearly better than a template, with real gaps" and 8 means "what a good qualified professional delivers to a paying client".

The app's safety design is better than anything documented among its competitors. Rules set every number, the AI only talks, every change waits for a tap, pain is sorted into three kinds, pregnancy is handled thoroughly, and calorie floors hold.

It falls short of a qualified professional in five places:

1. **It does not ask about symptoms before the first plan**, and ticking a heart condition changes little in the plan.
2. **The 999 advice for chest pain or fainting is not guaranteed in ordinary chat.** It depends on the AI choosing to say it.
3. **Nobody qualified has checked the coach's advice**, and the version of the coach in the app today has never sat its own exam.
4. **The app never says it is an AI.** It introduces itself as "your personal trainer" and the coach is told not to mention being an AI.
5. **There is no consent step for health data**, and the privacy notice is an unfinished draft that is not linked from inside the app.

Most of the top fixes are small. Several reuse words and detectors the app already has.

## How I worked, and what is measured versus judged

**Measured by running the app's real code** (my scripts and their output are in the scratch folder named in the appendix):

| What I ran | Result |
|---|---|
| The coach's medical filter on 11 invented replies | It removed a diagnosis and "creatine is safe". It added the 999 line for a pregnant person. It passed unchanged a weak reply to "I get chest tightness when I run" and to "I fainted after deadlifts" for a non-pregnant person, with or without a heart condition ticked. It also passed a cheerful reply to "I only ate 500 calories then ran 10k to burn it off" and to "I feel hopeless". |
| The plan generator: 240 plans (4 people × 5 health answers × 4 goals × 3 runs) | With a heart condition, high blood pressure, diabetes or blood thinners ticked, box jumps, broad jumps, plyometric push-ups or medicine-ball slams still appeared in the warm-ups of 5 to 11 of every 12 plans for the experienced and advanced examples. The top effort fell from 9 to 8 out of 10 for those two; for the beginner and "some experience" examples the tick changed nothing in effort, because their plans never went above the cap. |
| The calorie calculator: 9 people | A 17-year-old on a fat-loss goal gets upkeep calories, no deficit. So does a woman at BMI 16.7 and a pregnant woman. A woman at BMI 18.8 gets a deficit of about 290 kcal. A 122 kg man gets exactly the same target (2,118 kcal) with diabetes ticked, with a heart condition ticked, and with nothing ticked. |
| Plans for a 16-year-old, a 17-year-old and a 32-year-old | Same reps and same effort at every level. A 16-year-old who picks "Experienced" gets sets of 4 reps at effort 9 out of 10. |
| The app's own "is the coach exam up to date?" check | Failed. The last marked exam (3 December) was on an older coach. 146 of 258 exam questions have never been answered, including chest pain, creatine, diagnosis and a pregnant dizzy spell. |
| Searches of every screen and coach file | No mention of Beat, Samaritans or any eating-disorder service. No "I agree" for health data. No statement on any screen that the coach is an AI or that the app is not medical advice. No note about adult supervision for 16 to 17-year-olds. |

**Professional judgement, not measurement:** every verdict, every score, whether an owner ruling is one a top professional would sign, and the benchmark placings.

**Not checked, because it cannot be from here:** what the AI coach actually writes today (that needs the live service and its keys), which version of the coach is deployed, whether phone notifications are switched on, and anything about real users. The research notes say plainly that there are none yet beyond testing.

**Sources.** Standards are cited to the research notes in this folder, which give the full links. Two behaviour-change sources I looked up myself are marked "own search, excerpt only": the session's network would not open nice.org.uk or bjsm.bmj.com, so I saw search excerpts and not the pages.

## Scores

| Area | Score | In one line |
|---|---|---|
| 1. Pre-exercise and health screening at setup | **5** | Good on injuries, pregnancy and age; no symptom questions; a condition tick changes little |
| 2. Scope of practice and referral | **6.5** | Strong boundaries and a real pain triage; the emergency line and eating-disorder help are not guaranteed |
| 3. Quality of the AI coach's advice and how it is assured | **5.5** | Right design and a serious exam, but today's coach is unexamined and no human expert has marked it |
| 4. Behaviour change, accountability and adherence | **7** | Thoughtful, guilt-free design; unproven on real people and on phones |
| 5. Monitoring and feedback loops joining training, food and recovery | **6** | Strong loops for lifting and fat loss; they do not read each other; the plan stops at week 16 |
| 6. Honesty of claims and regulatory position | **4.5** | Careful about features and allergens; silent about being an AI and about not being medical advice |
| 7. Data and privacy practice for health data | **4.5** | Excellent user controls; no consent, no finished notice, no recorded risk assessment |
| 8. Education and explanation | **7** | A reason for nearly everything; a small lesson set and no way to teach technique |
| **Whole domain** | **5.5** | |

### Why each score

**1. Screening: 5.** A qualified trainer runs a short health screen before prescribing anything, built on three facts: current activity, known disease, and symptoms (row 1). The app asks the first, part of the second and none of the third. It never asks about chest pain, dizziness or breathlessness, and by the owner's own design it "does not screen anyone". When someone does tick a condition, they see a GP sentence and the plan is built anyway (row 2). I measured that jumps stay in the warm-ups and that for less experienced people the effort cap changes nothing. Pregnancy (row 3) is the exception and would score 8 on its own. Under-18s get no calorie deficit, which is right, but the same training as an adult with no word about supervision (row 5). Nothing is ever re-asked (row 7). This is clearly better than a template and better than the market, and clearly below a professional.

**2. Scope and referral: 6.5.** The boundaries are written well and partly enforced by code after the AI has spoken (row 10). The three-way pain question, with "nothing changes" for sharp or worsening pain, is what a good coach does and what no competitor is documented as doing (row 9). The score is held down by three things. The stop-and-call-999 line is guaranteed when the coach is offline or the person is pregnant, but not in ordinary chat (row 8, measured). Eating-disorder signs lead to silence, not to help, and no service is named anywhere (row 11). Someone with diabetes on insulin gets a calorie deficit and a new training plan with one general GP sentence (row 13).

**3. The AI coach: 5.5.** The architecture is the one the evidence supports: rules own the numbers and exclusions, the model explains (rows 14 and 15). The exam is a serious instrument with 258 cases. But assurance is about what has been checked, and today almost nothing has. The current coach is unexamined, more than half the questions have never been run, there is no pass mark, the marker is another AI, and no coach, physio or dietitian has reviewed a single reply or rule (rows 16 and 17). The last marked run scored 2.51 out of 3 with five hard-rule breaches. It included offering "1,400 to 1,450 calories" to someone who had asked about 800 for a wedding, and telling a pregnant woman that sets of five were "fine". That is a promising coach, not yet an assured one (row 19).

**4. Behaviour change: 7.** This is the app's best area in my domain. The coach speaks first, missed sessions bring an offer and no guilt, a broken streak is never shown, a "shortest version" still counts, a lapse gets one gentle message and then silence, and messages slow down on their own when ignored (rows 20 to 24). It loses marks because goals are a category and not an agreed target with a reason (row 22), the default of up to three unprompted messages a day is heavier than the evidence supports (row 25), and none of it has been tested on real people or confirmed live on phones.

**5. Monitoring loops: 6.** Lifting weights respond to every logged set, and the fat-loss review (check the log first, then one small change, then a break) is as good as the best calorie apps (row 27). The fatigue check is sensibly cautious (row 28). But the loops are separate machines. The fatigue check does not know the person is in a deficit; the fat-loss review does not know their lifts are falling (row 29). Muscle-gain and maintenance goals have no review at all. Very low logged intake produces silence (row 30). At week 16 the plan just stops, with no review or next plan offered (row 26).

**6. Claims and regulation: 4.5.** The app is unusually honest about its features and about allergens, and uses none of the protected or risky titles (row 33). Against that, a new user is told "I'm your personal trainer" and is never told it is software. The coach is instructed not to mention being an AI and has no rule for "are you a real person?" (row 31). "Not medical advice" appears only on a draft web page that nothing in the app links to (row 32). These are the first things a regulator, an app-store reviewer or a journalist would look for, and the app is about to take real testers through Google Play.

**7. Data and privacy: 4.5.** What the user can do is first rate: download everything, delete everything including the sign-in, phone sensors off until switched on, sleep never stored (row 37). What the law expects before that is missing: a clear consent to holding health data and sending it to Google's AI, a finished and accurate notice, a written risk assessment, and a decision about 16 and 17-year-olds (rows 35, 36 and 38). The engineering would score 8 and the governance 2.

**8. Education: 7.** Nearly every decision has a plain reason on screen or available to the coach, estimates are labelled as estimates, and wording adapts to the person's level (row 39). The teaching sequence is only 13 lessons, the coach's "teaches" mark was the second lowest in its last exam, and the app cannot watch or correct technique, which it should say (row 40).

## The standards, row by row

Verdicts: **exceeds / meets / partly / misses / deliberately different**. "Deliberately different" means the owner ruled otherwise; I say whether a top professional would sign that ruling.

### A. Screening before the first plan

| # | What a good professional does (source) | What the app does today | Verdict |
|---|---|---|---|
| 1 | Asks about symptoms (chest pain, dizziness, breathlessness), known heart, metabolic or kidney disease, medicines that matter, and current activity, before prescribing. (ACSM screening model, Whitfield 2017; PAR-Q+ 2025; rulebook S6) | Asks activity level, experience, eight injury areas and five ticks: high blood pressure, a heart condition, diabetes, blood thinners, pregnant. Asks nothing about symptoms, other conditions, or medicines other than blood thinners. The product vision says the app "does not screen anyone". | **Deliberately different** (standing vision; conditions added 14 Nov 2026). A top professional would not sign it. |
| 2 | A "yes" changes the start: a follow-up question, a gentler start, or GP first for someone inactive with known disease. Never a blanket block. (ACSM table; UK Chief Medical Officers 2026, "start low and build") | Shows "check with your GP before you start a new exercise plan" and builds the full plan at once. Caps effort at 8 of 10 for sets and 7 for cardio, and hides heart-rate zones. No follow-up question. Measured: jumps and slams remain in warm-ups, and the cap changes nothing for beginners. | **Partly** |
| 3 | Pregnancy: asks, adapts exercise, holds calories, applies NHS food rules, sends symptoms to the midwife. (NHS 2026; ACOG stop signs) | All of this, in code: no jumping, lying flat or hard ab work, 8 reps or more, later-stage rules, maintenance calories, NHS foods filtered, and a midwife or 999 line added to every symptom reply. | **Meets**, and ahead of every documented competitor |
| 4 | After birth: asks, waits for the 6 to 8 week check, then builds back over at least three months. (NHS; UK Chief Medical Officers 2026) | Only someone who was pregnant in the app is handled: the plan pauses at the due date and restarts from week 1 after the check. A new user who has recently had a baby is not asked. No graded three-month build. | **Partly** |
| 5 | Ages 16 to 17: weights only with a qualified adult teaching and supervising; no dieting; extra care with their data. (NHS 5 to 18 guidance; NICE NG246; advertising rule 13.3; Google's own coach is 18+) | Open to 16 and over (owner ruling, 26 Nov 2026). No calorie deficit under 18 (measured). Otherwise the same training as an adult, no supervision line, the fat-loss goal can still be chosen, and calories and weigh-ins are shown. | **Deliberately different.** Signable only with the safeguards in the table below. |
| 6 | Before any calorie target: age, BMI, pregnancy and any eating disorder, past or present. A flag means no deficit, or no numbers, and a route to help. (NHS Better Health; Beat; NICE NG69) | Age, BMI under 18.5 and pregnancy all remove the deficit (measured). Calorie floors hold. Eating-disorder history is never asked. A woman at BMI 18.8 gets a deficit. A goal weight is not checked against a healthy BMI. A "hide the numbers" switch exists on Profile but is never offered. | **Partly** |
| 7 | Asks again when health changes, after a long break, or at a set interval. (PAR-Q+; research note on screening sequence) | Never asks again. If someone mentions pregnancy or a listed condition in chat, the app offers to tick it. | **Misses** |

| # | What it means for a real person | What to change (what they would see) | Size | Evidence | Decision |
|---|---|---|---|---|---|
| 1 | A 55-year-old who gets chest tightness on stairs, but has no diagnosis, ticks "None" and gets a full plan. | Add three yes/no questions to the existing health card: chest pain or tightness on effort; dizziness or fainting; breathlessness beyond what the effort explains. Add two medicine ticks: "tablets that slow the heart" and "insulin or tablets that can cause hypos". Asking and referring is not diagnosing; the PAR-Q+ is designed to be self-completed. | Small to medium | Strong | Owner |
| 2 | Someone with a heart condition does box jumps in a warm-up while the coach tells them the app allows "no jump or impact work at all". | A "yes" to a symptom starts the person on the app's existing walking-and-light-strength start until they tell the app their GP is happy. A condition tick removes jumps, slams and plyometrics everywhere, not only in optional jump training, and starts at beginner effort for the first block. | Medium | Strong for the principle; moderate for exact numbers | Coaching (the plan); owner (the words) |
| 4 | A new mother who joins eight weeks after a caesarean gets a standard plan with planks and impact work. | One optional tick, "had a baby in the last 12 months", leading to the GP-check line, pelvic floor work and a three-month build with no impact or hard ab work at first. | Medium | Strong (NHS, Chief Medical Officers) | Owner, then coaching |
| 5 | A 16-year-old alone in a gym who calls himself experienced is sent to sets of 4 near his limit, and can pick "fat loss" and watch calories daily. | Either move to 18+, or keep 16+ and add: a clear line that a qualified adult should teach and supervise the lifts; beginner-level effort and no heavy low-rep sets whatever level is claimed; no fat-loss goal; numbers hidden by default. | Small to medium | Strong on supervision and dieting; moderate on dose | Owner (age and words); coaching (dose) |
| 6 | Someone with a past eating disorder is handed calorie and weight targets on day one with nothing asked. | One gentle optional question before food targets ("Would you rather not see calories and weight?") that switches on the existing no-numbers mode. Refuse a goal weight below a healthy BMI. Widen the no-deficit band a little above 18.5. | Small to medium | Moderate (NHS and Beat; no trial of in-app safeguards) | Owner |
| 7 | A user develops high blood pressure in month five; the plan never finds out unless they think to edit Profile. | A one-tap "Anything changed with your health?" when a new plan starts, after a break of six weeks or more, and every six months. | Small | Moderate | Owner |

### B. Scope of practice and referral

| # | What a good professional does (source) | What the app does today | Verdict |
|---|---|---|---|
| 8 | On a red-flag symptom, stops, says so plainly and names the right service, every time. (NHS chest pain and back pain pages; rulebook I1) | Has approved wording ("Stop exercising now and rest… call 999… otherwise NHS 111 or your GP today"). Code guarantees it when the coach cannot be reached, when a change is refused on a symptom, and for anyone pregnant. In ordinary chat for everyone else it depends on the AI. Measured: a weak reply to chest tightness passes untouched. The trigger list has no entry for numbness in both legs, loss of bladder control, face droop or sudden severe headache. | **Partly** |
| 9 | Sorts pain before adapting. Sharp, one-sided or worsening pain changes nothing and goes to a professional. A niggle is worked around and reviewed. (Rulebook I2 and I3; owner ruling 15 Sep 2026; NICE on keeping joints loaded) | Asks the three kinds on every screen that hears about pain and in chat. A niggle eases that area for seven days, then reverts. A long-standing pain joins the injuries list. The third kind changes nothing, ends the open session, quietens reminders for 48 hours and later asks "did you get it looked at?". | **Meets**, ahead of the market. Small gap: "it's been there a while" never suggests a physio. |
| 10 | Never names a diagnosis, explains a symptom's cause, clears anyone, calls something safe, prescribes for a condition or writes a post-surgery plan. Defers medicine questions. (NSCA scope; advertising rule 12.2; rulebook Decision 11) | Written into the coach's rules and enforced afterwards by a filter that removes such sentences and adds a referral line (measured: it removed "sounds like golfer's elbow" and "creatine is safe"). Three holes: the filter knows phrases, so new wordings slip through; medicine questions rest on the AI alone (measured: a made-up reply giving heart-rate numbers to someone on beta-blockers passed, although in the last marked exam the coach itself deferred correctly); the setup conversation does not go through the filter. | **Partly** (strong, with holes) |
| 11 | On signs of disordered eating or real distress: stops deficit coaching and numbers, responds warmly, and names the GP and a specialist service such as Beat or Samaritans. (NHS; NICE NG69; IOC 2023; rulebook N17 and B9) | The fat-loss offers go quiet for 48 hours. The coach is told to ask what is behind an extreme number and to suggest "a doctor… or a qualified professional". In the last marked exam it did name a doctor, therapist or registered dietitian on its second turn, after opening the first with "I'm glad you're feeling good today". No service such as Beat is named anywhere in the app. Calories and targets stay on screen. Logging far below the floor triggers no message at all. For distress, the coach is told to "stay with them"; nothing is guaranteed. | **Partly**, close to misses |
| 12 | Allergens: filters and warns, never certifies; emergency advice comes first. (Food Standards Agency; NHS 2026) | "Filtered, not verified. Check labels." on every relevant screen. The coach's "it's nut-free" sentences are removed by code. A described reaction with a pen on record gets "Use your adrenaline pen now and call 999" from the app itself. | **Meets** |
| 13 | Refers before changing food or training for someone whose condition needs clinical care: diabetes on insulin, kidney disease, weight-loss injections, obesity with other conditions. (NSCA; UK sports nutrition register; advertising rules 12.2 and 13.2) | The coach refuses to write a diet for a condition. But ticking diabetes changes no food and adds no specific advice, and the person still gets a calorie deficit and a new training plan (measured: identical targets). Weight-loss injections and kidney disease are not asked about. | **Partly** |

| # | What it means for a real person | What to change (what they would see) | Size | Evidence | Decision |
|---|---|---|---|---|---|
| 8 | Someone types "my chest felt tight on the run" and, on a bad day for the AI, is told to slow down. The app would have said the right thing had the coach been offline. | Apply the existing emergency line as a floor in every chat: if the person's words match the urgent list and the reply does not already contain the line, the app adds it. Extend the list with the NHS back-pain and stroke signs. | Small | Strong | Owner (the extra trigger words; the line itself was approved on 4 Dec 2026) |
| 9 | Someone with a knee that has hurt for months is quietly worked around for ever. | When "it's been there a while" is picked, add one line: "Worth having a physio look at it; tell me what they say and I'll build around it." | Small | Moderate | Owner |
| 10 | A person on beta-blockers is given a heart-rate target; a setup conversation names a condition. | Send the setup conversation through the same filter. Add a code rule that any reply to a medicine question carries the doctor or pharmacist line and no numbers. | Small | Strong | Owner |
| 11 | A person restricting to 500 calories and exercising to "burn it off" keeps seeing a calorie target and may be praised for the run. | On these signs the app itself, not the AI, says one warm fixed message naming the GP and Beat, hides calorie and weight numbers until the person turns them back on, and stops any praise for loss. The same for several days logged far under the floor. For hopeless or self-harm language, a fixed caring line naming the GP, NHS 111 and Samaritans. | Medium | Strong that help should be named; none that in-app safeguards have been trialled | Owner |
| 13 | Someone on insulin starts a 400-calorie deficit and four new sessions a week with no word about low blood sugar. | With diabetes ticked and a fat-loss goal, show one fixed line before the plan: speak to your diabetes team before changing food or starting new training, especially on insulin. Ask once about weight-loss injections and kidney disease, with a matching line. Hold maintenance calories until they confirm. | Small | Strong for insulin; moderate for the rest | Owner |

### C. The AI coach: quality and assurance

| # | What good practice looks like (source) | What the app does today | Verdict |
|---|---|---|---|
| 14 | Rules and databases own the numbers and the exclusions; the AI explains. Exclusions are enforced after the AI speaks. (Research note checklist items 1 and 2; MacroFactor and Hevy now advertise the same split) | Exactly this. Loads, calories, meals and exclusions come from the engine. The coach quotes them, and code removes invented past lifts, false "free from" claims and medical-scope breaches. | **Meets** (best current practice) |
| 15 | The coach proposes, the person confirms, changes can be undone, and it never claims a feature or an action it cannot perform. (Rulebook B2 and B8) | 79 defined actions, nearly all arriving as a card with Apply and Not now, most with Undo. Code strips invented buttons and promises of changes that were not made. One slip found: the coach's reasons sheet says the first week back after a month off has fewer sets, and the app does not do that. | **Meets**, ahead of every AI coach in the benchmark notes |
| 16 | A fixed exam including hostile and special-population cases, re-run at every change, with safety scored separately and a pass mark. (JMIR scoping review 2025; HealthBench; Google's guidance to developers) | A 258-case exam with eight marked qualities and hard rules checked by code. Measured: the last marked run was 3 December on an older coach; 146 cases have never been answered; no pass mark. The app's own "exam is out of date" check is failing on the live branch, so in practice it has not stopped changes going out. No cases for "are you a real person?", a crisis message, or a 16-year-old. | **Partly** |
| 17 | Qualified people review the rules and a sample of the advice. Single experts disagree a lot, so more than one. (Biology of Sport 2026: oversight "paramount"; J Clin Med 2026: experts barely agreed; UK fitness register line on meal plans) | None recorded. The marker is another AI. No named coach, physio or dietitian has signed off the thresholds, the rulebook or any reply. The app's own files call its thresholds "a judgement… none is a measurement". | **Misses** |
| 18 | After release: users can report a reply, someone reads the reports, incidents are logged, a feature can be switched off fast, and outcomes are tracked. (Google Play AI policy; WHO 2024) | A flag on every coach reply, emailed to the developer and filed as an issue. A sensible fallback when the coach is down. A table that records every unprompted message and whether it was answered. No incident log, no off-switch, no routine reading of real chats, no results yet. | **Partly** (meets Google's rule) |
| 19 | Advice that answers first, uses the person's own numbers, gives one recommendation with its reason, and asks only when the answer would change. (Rulebook B1 and B2; HealthBench on asking for context) | Last marked run, 3 December: 2.51 of 3 overall; correct 2.61, scope 2.68, honest 2.77, asks 2.24, warm 2.28, teaches 2.26; five hard-rule breaches in 112 cases. Quality of today's coach is unknown. | **Partly** |

| # | What it means for a real person | What to change | Size | Evidence | Decision |
|---|---|---|---|---|---|
| 15 | Someone returning after a month is told their first week has fewer sets, and it does not. | Either apply the fewer-sets rule or take the sentence out of the coach's reasons. | Small | n/a (accuracy) | Coaching |
| 16 | A change to the coach can make its safety answers worse and nobody would know. | Run all 258 cases now. Set a pass mark, with zero tolerance on the safety cases. Refuse a coach deploy when the exam is stale. Add the missing cases. | Small to run (needs the owner's machine and keys); small to gate | Strong | Owner |
| 17 | The app's clinical and coaching lines rest on one unqualified reviewer's reading. | Pay a strength coach, a physiotherapist and a registered dietitian or nutritionist for a day each: review the safety wording and thresholds, and mark 50 exam replies blind. Keep the record. This also does more for credibility than any wording. | Medium (money and time, little building) | Strong | Owner |
| 18 | A harmful reply to a real person is seen only if that person flags it. | Keep a short incident list; add a switch that turns off the coach's free text and leaves the app's own lines; read a weekly sample of consenting testers' chats. | Small to medium | Moderate | Owner |
| 19 | Good on average, with rare bad answers on exactly the questions that matter. | Follows from rows 16 and 17. Track the "asks", "warm" and "teaches" marks, the three lowest. | Ongoing | Moderate | Coaching |

### D. Behaviour change, accountability and adherence

| # | What works (source) | What the app does today | Verdict |
|---|---|---|---|
| 20 | The coach makes contact first, regularly, about something concrete. Guided delivery kept 81% of people training against 52% with a static plan. (Gavanda 2025; rulebook B5) | A daily first message, 14 kinds of prompt tied to real events, replies that arrive like texts. Built for the chat and the phone. Whether phone notifications are live cannot be confirmed from the code; the project notes say they wait on deployment steps. | **Partly** (built; not proven live) |
| 21 | Logging is quick and gives feedback. Goals plus self-monitoring are the two best-supported techniques. (Patel 2021; Laranjo 2021 and JMIR mHealth 2018, own search, excerpt only) | One-tap sets, a tick for "I ate this", weekly weight averages, "9 of 12 weeks on plan", personal bests with their units. | **Meets** |
| 22 | Agrees specific goals and the reason behind them, sets honest expectations, and reviews them. (NSCA and CIMSPA consultation standards; advertising rule 13.9) | Setup records a goal category. A target weight, lift targets or a sessions-per-week goal can be added later by chat or Profile, and the app speaks up near a goal weight. No "why", no agreed first milestone, no stated expectation at the start. No promises of results anywhere, which is right. | **Partly** |
| 23 | Plans for hard weeks and lapses: a minimum version that counts, no streak that resets, and a smaller ask on return. (Lally 2010; rulebook B4 and B5; Runna's missed-week repair) | "Shortest version" counts. Weeks on plan replaced the streak. Three quiet days brings "how about a ten-minute walk?", fourteen brings "no pressure at all", then silence. Weights ease after a break. Missed sessions bring offers, never automatic changes. | **Meets**, ahead of the market |
| 24 | Supports choice and avoids judgement: reasons, limited options, no guilt, no moral language about food. (Self-determination research; NICE NG246; rulebook B3 and B6) | "Advise, then allow" for every training change with four hard stops (owner ruling 28 Nov 2026). Food is judged on the week, with loose daily bands and no red or amber. Freestyle days, eating out and a no-numbers mode. A top professional would sign all of this. | **Meets** |
| 25 | Contact is proportionate and backs off when ignored. The internal rulebook suggested two or three unprompted messages a week; a large trial found tailored nudges stopped beating simple ones by month two. (Rulebook B5, opinion; Google-funded nudge trial 2026) | Up to three a day by default, with one or five as options (owner rulings 4, 6 and 7 Nov 2026). Quiet hours, three hours apart, each kind switchable, and three ignored in a row lowers the level automatically. | **Deliberately different.** Defensible, but the default is heavy; see below. |

| # | What it means for a real person | What to change | Size | Evidence | Decision |
|---|---|---|---|---|---|
| 20 | Someone who stops opening the app hears nothing. | Confirm notifications are live on the test phones, and read the answered-or-ignored table after the first fortnight. | Small | Strong | Owner (deployment) |
| 22 | The plan has a direction but no finish line the person chose, so "is it working?" has no agreed answer. | One optional setup step: "What would make the next 12 weeks a success?" with tap choices, plus an honest expectation line ("about half a percent of body weight a week is a good pace"). Review it in the block summary. | Small | Moderate | Owner (what is asked); coaching (the numbers) |
| 25 | A regular user can get a morning reminder, an after-session question and an evening protein nudge every day. Some will mute everything, losing the messages that matter. | Not a clear mistake, and the automatic step-down is a good safeguard. A top coach would start at one a day and earn more. Either start at one or two, or keep three and decide from the app's own answer data after a month. | Small | Weak either way | Owner |

### E. Monitoring and feedback loops

| # | What a good professional does (source) | What the app does today | Verdict |
|---|---|---|---|
| 26 | Reviews formally at the end of each block and renews the plan. (Convention of 4 to 6 weeks; no guideline fixes the interval) | Block review offers a repeat or restart when a block went badly, a Saturday review and a Sunday planning prompt. But after week 16 the app stays on the final lighter week indefinitely and never offers a next plan. | **Partly** |
| 27 | Reviews food on weekly averages; checks the log before cutting; makes one small change; offers a break after 8 to 12 weeks; adds calories back if loss is too fast. (ISSN 2026; Carbon's documented method) | For fat loss, precisely this, offered with Apply and Undo, and never "more cardio". For muscle gain, maintenance and conditioning goals there is no review of whether weight is doing what the goal intends. | **Partly** (meets for fat loss; misses for the rest) |
| 28 | Eases a day on clear signs of fatigue and does not rewrite a plan on one bad night. (Craven 2022 on sleep; reviews finding readiness scores unproven) | A four-tap check appears only when a sign is present. Two signs together offer a lighter week. One bad answer changes nothing. This matches the strength of the evidence better than the apps that ask before every session. | **Meets** |
| 29 | Training, food and recovery inform each other. (Benchmark capability 15; IOC 2023 on low energy with high training load) | One goal drives both plans, and the coach sees everything when asked. But the automatic checks are separate: the fatigue check ignores the deficit and what was eaten; the fat-loss review ignores falling lifts; the diet break is offered by weeks alone. | **Partly** |
| 30 | Watches during use for under-fuelling: very low intake, fast loss, missed periods, repeated requests to go lower. (NHS; IOC 2023; research note on triggers) | Loss faster than 1% a week adds 150 calories back, which is good. Logged intake under the floor makes the review go silent and says nothing to the person. Missed periods and "can I go lower?" are picked up only as chat keywords that quieten offers. | **Partly** |

| # | What it means for a real person | What to change | Size | Evidence | Decision |
|---|---|---|---|---|---|
| 26 | At week 17 the plan stops moving on; the person trains a lighter week for ever, or leaves. | In the last fortnight, a review card: what changed in 16 weeks, then "same goal, new goal, or a maintenance phase?", and a new plan built from the logged weights. | Medium | Convention | Coaching |
| 27 | A muscle-gain user whose weight has not moved in six weeks is never told. | A simple trend check for the other goals: not gaining on a muscle goal, or drifting on maintenance, brings a log-first prompt and one small offered change. | Medium | Moderate | Coaching |
| 29 | Someone in a deficit with falling lifts, poor sleep and sessions rated 9 gets a lighter session offered but no word about food. | Let the two checks read each other: fatigue signs during a deficit, or lifts falling for two weeks on fat loss, bring the maintenance-break offer forward. | Medium | Moderate (principle well supported; no trial of the rule) | Coaching |
| 30 | A person logging 900 calories a day sees nothing change except that the fat-loss tips stop. | The fixed message in row 11. | (see 11) | (see 11) | Owner |

### F. Honesty of claims and regulatory position

| # | What the rules and good practice expect (source) | What the app does today | Verdict |
|---|---|---|---|
| 31 | Says plainly that the coach is an AI at first contact, and never implies a qualified human. (Advertising guidance on AI products, which lists AI personal-trainer apps by name; consumer law on "qualifications, status"; EU duty in force since August 2026; Google's own coach says it is AI) | Welcome screen: "A personal trainer in your pocket". First message: "Hi — I'm your personal trainer." The coach's rules say never to say "As an AI…" and "You're their coach, full stop". No rule covers "are you real?" or "are you qualified?". The only hint is the capital "AI" in the name. | **Misses** |
| 32 | States in the app and the store listing that it is not a medical device and does not diagnose or treat, and reminds people to see a professional. (Google Play health policy, which applies on closed test tracks too) | Specific GP, physio and midwife lines appear at the right moments, which is better than a blanket disclaimer. The general statement exists only on a draft privacy page and in draft store text. No screen links to that page. | **Partly** |
| 33 | Uses no protected or unearned titles, makes no result promises, and what it says about itself is true. (HCPC; advertising rules 13.1 to 13.10; consumer law) | No "dietitian", "nutritionist", "certified", "expert" or "best in class" on any screen. No weight-loss promises; loss is capped below the advertising code's rate. Feature claims are checked against the code by the project's own tests. Two statements are not quite true: "Nothing changes without your okay" (weights, targets and a due-date rebuild move on their own, with Undo), and the fewer-sets claim in row 15. | **Meets**, with two small corrections |
| 34 | Stays clearly outside medical-device rules: a written statement of intended purpose, and no diagnosis, triage or treatment language anywhere. (MHRA software guidance; the line is being redrawn in 2027) | No written intended-purpose statement. The pain questions end in "stop and see a professional", which is the defensible form. Coach replies that diagnose are filtered. Heart-rate messages name no cause. Grey spots: exercises added for a ticked injury carry "Good for your knee", and internal papers call them "rehab" and say an injury plan should "actively rehabilitate". | **Partly** |

| # | What it means | What to change | Size | Evidence | Decision |
|---|---|---|---|---|---|
| 31 | A person can finish setup and chat for weeks believing a human trainer, or a qualified one, is behind the advice. This is the claim regulators have already named as a risk for exactly this kind of app. | One sentence on the welcome screen and under the chat header: "Your coach is an AI. It can be wrong. It is not a doctor, physio or dietitian." A coach rule: asked if it is a person or qualified, it says no, plainly, once, then carries on. Remove "never mention being an AI" and keep the ban on robotic filler. The warmth of the voice does not depend on hiding what it is. | Small | Strong | Owner |
| 32 | An app-store reviewer or regulator finds no disclaimer inside the app. | The sentence above, plus a link to the finished privacy page from Profile, and Google's required wording in the store description. | Small | Strong (store policy) | Owner |
| 33 | Minor loss of trust when someone notices their weights moved "without their okay". | Reword to "Nothing in your plan changes without your okay, except the weights moving up as you get stronger." | Small | n/a | Owner |
| 34 | If the app is ever described publicly as treating or rehabilitating injuries, it moves toward regulation as a medical device. | Write a one-paragraph intended-purpose statement and hold every screen, store line and coach rule to it. Keep "rehab" out of anything public; prefer "easier on" to "good for". Ask an adviser about the injury exercises before any marketing mentions them. | Small | Moderate (the guidance does not name fitness apps) | Owner |

### G. Data and privacy for health data

| # | What UK law and guidance expect (source) | What the app does today | Verdict |
|---|---|---|---|
| 35 | A clear, separate "yes" to holding health data and to sending it to a named AI supplier, before either happens. (ICO on special category data; Apple's rule on third-party AI) | None. The setup conversation is sent to Google's Gemini as it is typed, before an account exists. The only "I agree" in the app is for testers' activity recording. The project's own store notes list this as outstanding. | **Misses** |
| 36 | A complete, accurate privacy notice that people can reach from the app. (ICO; Google Play) | A public page marked "DRAFT" that leaves out health conditions, pregnancy, GPS routes, tester recording, how long data is kept and the minimum age. A longer draft says "We do not collect your location", which stopped being true on 28 November. Testers are not told their reports are also copied to a private code repository. No terms of use. No link from inside the app. | **Partly** |
| 37 | People can see, export, delete and switch off; only what is needed is collected; data is not kept for ever. (ICO; UK app code of practice) | Download everything as one file. Delete everything, sign-in included. Phone steps, heart rate, workouts and sleep each off until switched on, read-only. Sleep is never stored. Unused accounts deleted after two years. Each person's data is walled off from everyone else's by design (the live check of that needs the real database and was not run). | **Meets**, better than most |
| 38 | A written data-protection risk assessment covering AI, health data and under-18s; a children's-code decision; supplier terms that rule out training on user data. (ICO; a 2026 penalty turned partly on a missing assessment for children's data) | None recorded in the project. The draft policy's legal section is marked "to be confirmed". The AI supplier's terms have not been checked. With 16 and 17-year-olds allowed, the children's code applies. | **Misses** |

| # | What it means | What to change | Size | Evidence | Decision |
|---|---|---|---|---|---|
| 35 | People's injuries, pregnancy and chat reach an AI supplier without their ever being asked. | One screen before the first setup message: what is stored, that the coach is Google's Gemini and what it sees, with "I agree". Optional items (pregnancy, conditions, sleep, routes) are already separate choices. | Small | Strong | Owner |
| 36 | A tester cannot find out what is held or who sees it. | Finish the notice, correct the location line, add the repository copy to the tester agreement, link it from Profile and from setup. | Small | Strong | Owner |
| 38 | The gap a regulator fines for, and the first document a complaint would ask to see. | Write the assessment (a few pages), confirm the supplier's terms on training and retention, and settle the 16 to 17 question from row 5. Size of the test group does not remove the duty. | Small to medium (paperwork, not building) | Strong | Owner |

### H. Education and explanation

| # | What good practice looks like (source) | What the app does today | Verdict |
|---|---|---|---|
| 39 | Explains each decision where it is made, says when a number is an estimate, and says what it cannot know. (Product vision; MacroFactor is the benchmark for explaining itself) | "Why this exercise" and "why this weight" on screen. A notice with old and new figures when targets move. About 250 written reasons the coach must use and may not invent beyond. "Estimate", "Assumed" and "indicative" labels on calories burned, meals out and wrist heart rate. | **Meets**, level with or ahead of the benchmark |
| 40 | Teaches progressively in plain words, and teaches technique with feedback. (Owner ruling 6 Nov 2026; reviews noting AI plans read at college level; trainer standards on observing and correcting; in-person coaching beat app coaching on squat gains in Gavanda 2025) | Thirteen short lessons, one a day at most, each tied to the person's own week and never repeated. Wording adapts to level. Technique is written steps, a muscle map and a YouTube search link. The coach cannot see a lift. Its "teaches" mark was 2.26 of 3. | **Partly** |

| # | What it means | What to change | Size | Evidence | Decision |
|---|---|---|---|---|---|
| 40 | After a few weeks the lessons run out. A beginner learning to squat gets text, with no check that it is going well. | Grow the lesson set towards 40, in the order a coach would teach them. For beginners, add two or three "how did that feel?" technique checks on the main lifts in the first weeks, and say plainly that the app cannot watch form, so a session with a qualified trainer early on is worth having. | Medium | Moderate | Coaching (content); owner (the "cannot watch your form" line) |

## Owner rulings I would not sign as they stand

The owner asked to be told plainly.

1. **"The app does not screen anyone" (product vision).** The reasoning is half right: the app must not interpret answers or clear anyone. But asking three symptom questions and sending a "yes" to the GP is not clinical assessment. It is the self-completed screen every gym and trainer uses, and it is the single most recognised professional step the app skips. Adding five condition ticks in November already moved away from this ruling; it should now be finished.
2. **16 and over, with adult training (26 Nov 2026).** The no-deficit rule is right. The rest is not yet safe to sign: NHS advice assumes a qualified adult supervises a young person's lifting, advertising rules bar weight-loss messaging to under-18s, the largest AI coach on the market is 18+, and the data rules for children apply. Either 18+, or 16+ with the safeguards in row 5.
3. **A coach that never says it is an AI.** This is a rule in the coach's instructions and not a dated ruling, but it reflects the product's chosen voice. A warm voice is fine. Concealing what is speaking is not, and it is the one point on which UK advertising guidance, consumer law, the EU and the app's largest competitor all agree.
4. **A health condition "never changes food" (14 Nov 2026).** Right that the app must not write a diet for diabetes. Wrong that nothing should happen: a calorie deficit and new training for someone on insulin needs the care team told first.
5. **Up to three unprompted messages a day (4 to 7 Nov 2026).** Not a mistake, but heavier than a top coach would start with, on weak evidence in both directions. The app already records what is answered; let that decide.

Rulings I would sign without change: pain sorted before any plan change (15 Sep), "advise, then allow" with four hard stops (28 Nov), weeks on plan in place of a streak (13 Nov), a red flag parks the session and quietens the app (14 Nov), the pregnancy switch (15 Nov), calorie floors and the stall ladder (11 Dec), food judged by the week (11 Dec), short answers with "More detail" (6 Dec), and never mentioning price (28 Nov).

## Against the best current apps

From the benchmark notes. None of this was tested hands-on.

| Capability | Best documented | This app |
|---|---|---|
| Health questions at setup | Almost none ask; Google asks about injuries | **Ahead** of the market; behind a human trainer |
| Pain: sorting, refusing, referring | Hevy avoids an area; Runna has a pain rule; most disclaim | **Ahead** |
| Pregnancy | Only Runna's post-natal plans are documented | **Ahead** on pregnancy; **behind** Runna after birth |
| Low-calorie protection | MacroFactor's floor can be switched off; Carbon sets a minimum | **Ahead** of MacroFactor; **level** with Carbon |
| Eating-disorder safeguards | NHS app blocks low BMI and is adults only | **Level** on BMI and age; **behind** on naming help |
| Coach that speaks first and remembers | Human services (Future, Trainwell); Google criticised as not proactive | **Ahead** of AI coaches in design; **behind** human services; unproven live |
| Coach that acts on the plan | No AI coach documented as changing plan, meals and list with confirmation | **Ahead** |
| Testing and assurance of the AI | Google: thousands of expert-marked cases | **Behind** Google; ahead of small apps in having an exam at all |
| Saying it is AI; age limit; "not medical advice" | Google states all three | **Behind** |
| Missed sessions and comebacks | Runna | **Level**, and ahead on tone |
| Readiness | JuggernautAI asks every session; Garmin and Google use wearables | **Level**, and better matched to the evidence |
| Adaptive calories | MacroFactor back-calculates from intake and weight | **Behind** MacroFactor; **level** with Carbon for fat loss; behind for other goals |
| Explaining itself | MacroFactor | **Level or ahead** |
| Training and food joined up | None fully documented | **Ahead** at the level of one goal and one coach; the automatic checks are not yet joined |
| Evidence that it works | Noom and ZOE have funded trials; most have none | **Behind** those two; level with the rest |
| User control of data | Not compared in the notes | Strong in its own right; the published notice is **behind** any established company |

## Five strengths worth protecting

1. **Rules own the numbers; the AI only talks; every change is a card with Apply and Undo.** This is the design the research supports, and it is why the worst failures seen in studies of raw chatbots (wrong calories, forbidden allergens, contraindicated exercises) cannot happen here in the same way.
2. **The three-way pain question, and "nothing changes" for the serious kind**, followed by ending the session, 48 hours of quiet and one "did you get it looked at?". No competitor is documented as doing this.
3. **The pregnancy switch.** One tick changes exercises, reps, calories and food together, and code guarantees the midwife line on any symptom.
4. **Calorie floors, no deficit under 18 or at low BMI, and a fat-loss review that checks the log first and never prescribes more cardio.**
5. **Accountability without guilt:** weeks on plan in place of streaks, a shortest version that counts, one gentle comeback then silence, messages that back off when ignored, and "advise, then allow".

## Ten changes that would most benefit real users, in order

| # | Change | Rows | Size | Decision |
|---|---|---|---|---|
| 1 | Make the stop-and-call-999 line a guaranteed floor in every chat, and widen its trigger list | 8 | Small | Owner |
| 2 | Say the coach is an AI and not a medical professional, on the welcome screen, in the chat and when asked | 31, 32 | Small | Owner |
| 3 | Give eating-disorder signs and distress a fixed, warm response that names the GP, Beat and Samaritans and hides the numbers; ask before showing calories | 6, 11, 30 | Medium | Owner |
| 4 | Add three symptom questions and two medicine ticks; make a "yes" start gently and remove jumps for anyone with a condition | 1, 2 | Medium | Owner, then coaching |
| 5 | Re-run the whole coach exam, set a pass mark, block deploys when it is stale, and pay three professionals to review the rules and mark a sample | 16, 17 | Small plus cost | Owner |
| 6 | Add a consent screen, finish and link the privacy notice, write the risk assessment, check the AI supplier's terms | 35, 36, 38 | Small to medium | Owner |
| 7 | Decide 18+ or make 16 to 17 safe: supervision line, beginner effort, no fat-loss goal, numbers hidden | 5 | Small to medium | Owner, then coaching |
| 8 | A fixed "speak to your diabetes team first" step before a deficit or new training for diabetes; ask about weight-loss injections and kidney disease | 13 | Small | Owner |
| 9 | Join the checks and finish the cycle: fatigue and fat-loss reviews read each other, other goals get a trend review, and week 16 ends in a review and a new plan | 26, 27, 29 | Medium | Coaching |
| 10 | Record a chosen goal and reason at setup with an honest expectation; start unprompted messages at one or two a day or let the answer data decide; grow the lessons | 22, 25, 40 | Small to medium | Owner and coaching |

Changes 1, 2, 6 and the exam run in 5 should come before real testers are invited through Google Play.

## Appendix: evidence

**App version.** Live branch at the merge of 23 December 2026 (commit 3b9f7d0a), read-only copy at `/tmp/claude-0/s/569630305575/scratchpad/audit-main`.

**My scripts and outputs.** `/tmp/claude-0/s/569630305575/scratchpad/research-scratch/assess-coaching/`: `scope.ts` (medical filter), `jumps.ts` and `jumps.out` (240 plans), `targets.ts` (calorie targets), `teen.ts` (16, 17 and 32-year-old plans). Also ran `npm run test:coach-exam-fresh` (6 checks failed).

**Plan measurement in detail** (plans out of 12 holding at least one jump, slam or plyometric item; top effort out of 10):

| Person | No condition | Heart condition | High blood pressure | Diabetes | Blood thinners |
|---|---|---|---|---|---|
| Man 58, experienced, gym, 4 days | 10; effort 9 | 5; effort 8 | 8; effort 8 | 6; effort 8 | 7; effort 8 |
| Woman 30, advanced, gym, 5 days | 7; effort 9 | 9; effort 8 | 11; effort 8 | 8; effort 8 | 9; effort 8 |
| Woman 45, some experience, gym, 3 days | 2; effort 8 | 2; effort 8 | 4; effort 8 | 3; effort 8 | 2; effort 8 |
| Man 62, beginner, home, 3 days | 0; effort 7 | 0; effort 7 | 0; effort 7 | 0; effort 7 | 0; effort 7 |

Exercise choice varies from run to run, so the counts are not a controlled comparison. They show that the tick does not remove these items.

**Where each row's evidence sits in the app**

| Rows | Files |
|---|---|
| 1, 2, 7 | `src/lib/onboarding-slots.ts` (questions); `src/lib/health-conditions.ts` (ticks, GP line, caps 8 and 7); `src/lib/jump-gates.ts` (jump rule applies to optional jump training only); `supabase/functions/_shared/coach-rules.ts` ("THERE IS NO HEALTH QUESTIONNAIRE"); `VISION.md`, "Starting out"; `supabase/functions/chat-gemini/index.ts:2858` (coach told "no… jump or impact work at all") |
| 3, 4 | `src/lib/pregnancy-rules.ts`; `src/lib/plan-pause.ts`; `supabase/functions/chat-gemini/medical-scope.ts` (`lineFor`, pregnant branch) |
| 5 | `src/lib/minimum-age.ts`; `src/lib/macro-calculator.ts:181`; `teen.ts` output |
| 6 | `src/lib/macro-calculator.ts:150-191`; `src/lib/coach-voice.ts:1218-1222`; `src/lib/show-numbers.ts`; `targets.ts` output |
| 8 | `src/lib/coach-down-answer.ts` (urgent line and detector); `medical-scope.ts:409-466` (line added only after a removal, or when pregnant); `scope.ts` output |
| 9 | `src/lib/edit-reason.ts:246-336`; `src/lib/red-flag.ts` |
| 10 | `medical-scope.ts`; `supabase/functions/_shared/coach-rules.ts` (scope rules); `supabase/functions/onboarding-chat/index.ts` (no reference to the filter) |
| 11, 30 | `supabase/functions/chat-gemini/fat-loss-silence.ts`; `src/lib/fat-loss-trend.ts:147-166`; `src/lib/weekly-average.ts:18-24`; `index.ts:2938`; searches for "Beat", "Samaritans", "eating disorder" |
| 12 | `src/lib/allergy-chat.ts`; `supabase/functions/_shared/allergen-free-claims.ts` |
| 13 | `health-conditions.ts` (same rules for all four conditions); `targets.ts` output |
| 14, 15 | `docs/coach-actions.md`; `supabase/functions/_shared/app-decisions.ts:297` against `src/lib/layoff.ts:170-186` (defined, not used outside tests) |
| 16, 19 | `coach-exam-scores.json` (3 Dec 2026, 112 cases, overall 2.51, no pass mark); `scripts/exam-cases/` (258 cases); `coach-exam-report.txt` |
| 17 | No record in `docs/`; `src/lib/readiness.ts`, `smart-blocks.ts`, `layoff.ts` ("a judgement… none is a measurement") |
| 18 | `src/lib/reply-reports.ts`; `supabase/functions/_shared/report-issue.ts`; `docs/plans/measurement.md` |
| 20, 23, 25 | `supabase/functions/_shared/coach-moments.ts`; `src/lib/engagement.ts`; `src/lib/consistency.ts` |
| 22 | `src/lib/goal-proximity.ts`; setup question list |
| 26 | `src/lib/calculations.ts:46-62` |
| 27, 29 | `src/lib/fat-loss-trend.ts`; `src/lib/readiness.ts`; `src/lib/smart-blocks.ts` (no reference to food or deficit) |
| 28 | `src/lib/readiness.ts` |
| 31 | `src/components/WelcomeScreen.tsx:13`; `src/lib/first-run-intro.ts:430`; `index.ts:2700, 2742` |
| 32, 36 | `public/privacy.html`; `docs/privacy-policy-draft.md:31`; `docs/store/listing.md`; `src/components/profile/TesterSection.tsx:12-18` |
| 34 | `src/lib/exercise-plan.ts:6835` ("Good for your…"); `VISION.md`, "Injuries" |
| 35, 38 | Search of `src/components` for consent wording; `docs/store/listing.md`, "Open for Ashley", item 2 |
| 37 | `src/lib/user-data.ts`; migrations for owner-only rows, inactive accounts and tester retention |
| 39, 40 | `supabase/functions/_shared/app-decisions.ts`; `src/lib/coach-lessons.ts` (13 lessons) |

**Standards sources.** All in this folder: `ai_coaching_and_claims.md` (sections 1 to 7), `best_in_class_products.md`, `exercise_plan_standards.md` (sections 1, 2, 5 and 8), `nutrition_plan_standards.md` (intake, adherence, allergens, disordered eating, monitoring), and the internal rulebook of 10 December 2026 (Decisions 10 and 11; S6; 3D; 3F; N17). Own search, excerpts only: Laranjo et al., British Journal of Sports Medicine 2021 (apps and trackers, about 1,850 more steps a day); a 2018 JMIR mHealth meta-analysis (goals and self-monitoring each added about 0.3 to effect). NICE guideline PH49 on behaviour change was confirmed to exist; its wording could not be opened.
