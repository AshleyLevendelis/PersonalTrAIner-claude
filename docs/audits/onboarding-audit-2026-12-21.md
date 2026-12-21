# Setup audit, 21 December 2026

Read-only. Nothing in the app was changed.

## The report

**1. Diet and allergy buttons.** 21 of the 22 buttons really do keep foods out of your meals. The exception is
Mediterranean, which rules nothing out. All 14 UK allergens are filtered, but three things are weaker than they look:

- **Some filters know very few foods.** Lupin knows 1 food, celery 6, sulphites 12, sesame 12 and mustard 13, out of 482
  in the app. They work on those foods, but they can't catch what the app never labelled.
- **Peanuts have no button in setup.** They sit inside "Nut-free", which also removes tree nuts. Profile's Allergy card
  splits them, but setup never fills that card in.
- **"I'm coeliac", typed in setup, is not caught by the app itself.** It depends on the coach writing it down. The same goes
  for an allergy that isn't on the list, such as kiwi.

A value the app doesn't recognise is handled safely. Setup refuses it, and if one were already stored, every meal would be
refused rather than let through unchecked.

**2. Why setup loops.** I reproduced it on today's version, at your exact counters. The main cause is not the counter and
not only the coach's order. **The app doesn't save the answer, but the conversation carries on as if it had.** The question
stays on the to-do list, so it comes back.

- **"Training · 10 of 15":** daily activity. Your "13k steps" is fixed. "Mostly sat at a desk" or "on my feet all day" is
  still thrown away, even when the coach understood it, and the question returns every time.
- **"Food · 14 of 15":** foods to avoid. If the coach hears "nope" and forgets to record it, the app asks again. It ignored
  "nope", "none" and "nothing at all", four times running.
- **New since this morning's fix: a repeat after a short reply.** If the coach records your answer and only says "Got it."
  or "Perfect.", the app mistakes that for one of the coach's private notes and asks the same question again, right under
  the tick. The version before the fix didn't do this. It matters more now, because you've asked for shorter coach replies.
- **Nothing stops the coach re-asking something already answered.** The coach picks the next question. The app only steps in
  when things go quiet or stall.

I can't prove which of these you hit at "14 of 15", because your conversation wasn't kept. I also can't say how often the
live coach does each one: I scripted its replies.

**3. Answering early.** If the coach records it, it's ticked and not asked again. If the coach misses it, the app only
catches some things itself: listed allergens, foods you don't eat, training days, snacks, steps, another sport and
pregnancy. It does not catch age, height, weight, sex, goal, gym or home, session length, experience or an injury. An early
answer to a question that hasn't opened yet is dropped without a word.

**4. What each answer is worth.** I built first plans with each answer missing.

- **Safety and sizing:** injuries and health, age, weight, height, sex, experience, kit, daily activity, allergies.
  Without height, weight or sex there is no calorie target. Without injuries, a bad knee gets front squats. Without daily
  activity, a desk-bound beginner who wanted walks gets a full lifting plan.
- **Plan-shaping:** goal, days, session length, training style, sleep and stress, cardio feeling, cardio days, meals a day.
- **Nice to have:** training you enjoy, swimming or cycling, usual meals.

**5. A short "Essentials" path.** There isn't one. The old step-by-step version is gone too, so the chat is the only way in.
A gym user sees 15 screens after their name; others see up to 18.

**6. Sections and the progress bar.** Yes, each question can carry its own section and the bar can read only that. Today
the sections are two separate lists on the screen. The step number can also drop back after the app reloads.

**Three faults to fix whatever you decide:**

- **The "Got it." repeat above.** It's small, new and easy to hit, so I'd fix it now.
- **A dead end.** If the coach marks injuries, or your name, as "rather not say", "Generate My Plan" does nothing.
- **Health answers can vanish quietly.** If the live database is missing its health column, blood pressure or pregnancy is
  dropped at sign-up with no warning. I couldn't check the live database, so that needs checking before any build.

## Your decisions

You've already ruled that setup fills the real Allergy card, clear early answers are ticked and skipped, and sex is asked
before injuries. I haven't asked those again.

**1. Who picks the next question?** Your two notes of 21 December disagree.
- A. The app always picks; the coach only words it. **(Recommended: the coach can then never
  repeat a question.)**
- B. The coach may choose among the questions still open.

**2. Which questions leave setup?** One note keeps only the essentials; the other moves only the "nice to have" ones.
- A. Move cardio feeling, training you enjoy, meals a day and usual meals; keep training style. About 11 screens.
  **(Recommended: with style missing, about 12 exercises in the gym user's first week changed.)**
- B. Move training style as well. About 10 screens, and the plan may be rebuilt in week 1.
- C. Move only the "nice to have" ones. About 13 screens.

**3. When someone describes their day instead of tapping an activity level:**
- A. Show the four choices with the likely one highlighted, so one tap confirms it. **(Recommended: it ends the loop and
  still never guesses from a job, which was your November rule.)**
- B. Save clear phrases like "sat all day" straight away, and ask only about jobs.
- C. Keep it as it is.

**4. An allergy that isn't one of the 14, such as kiwi** (safety, so yours):
- A. Add "Something else": it goes on foods to avoid, with a line saying the app only matches that word. **(Recommended:
  nothing said is lost, and the app doesn't overclaim.)**
- B. Say plainly that the app can't filter it, and save it as a note only.

**5. "I'm coeliac", typed anywhere in setup** (safety, so yours):
- A. Turn on gluten-free at once, mark coeliac on the Allergy card and show a tick. **(Recommended: it's a clear statement,
  and missing it is the worse mistake.)**
- B. Ask "Shall I add that?" first.

**6. Someone who won't answer the injuries question** (safety, so yours):
- A. It can't be skipped; "None" is one tap. **(Recommended: it matches your rule that a refused question stays open.)**
- B. Allow "Rather not say" and build a cautious plan.

**7. Where sex and injuries sit in the four sections.** Asked early but filed under Body, the bar would jump back and forth.
- A. Put them in About, with goal, experience, activity and sleep. **(Recommended: the bar only moves forward.)**
- B. Keep sex in Body and ask it later, after injuries.

**Summary:** Setup loops because answers get dropped, and this morning's fix added a new repeat that needs fixing now.
Allergies are filtered, but some filters are thin. I need your seven answers, and the live database checked, before anything is built.

---

# Technical appendix

Code read at `cf6ac9a` (main, 21 Dec 2026). Labels: **PROVEN** = the real function or the real setup screen was run;
**READ** = from the code only; **NOT ESTABLISHED** = could not be settled here.

How it was proven: the real setup component at 390x844 with the coach's replies scripted (the repo's own `.onb-harness`
page, built to a folder outside the repo), and throwaway scripts calling the real functions. No live AI, no database.
The scripted coach proves what the app does with a reply. It does not measure how often the live coach sends that reply.

Short names: **CO** = `src/components/onboarding/ConversationalOnboarding.tsx`, **OS** = `src/lib/onboarding-slots.ts`,
**DR** = `src/lib/diet-rules.ts`, **FN** = `supabase/functions/onboarding-chat/index.ts`,
**RR** = `supabase/functions/onboarding-chat/reply-resolver.ts`.

## Q1. Every diet and allergy chip

Path, setup: chip -> `dietaryPreferences` -> `assembleProfile` (OS) -> column `dietary_preferences` -> `mealRestrictionsOf`
(`src/lib/health-conditions.ts:109`) -> first meal build (`src/App.tsx:2157`) -> `validateMealAgainstDiet` (DR) on every
dish. Rules: `FORBIDDEN_TAGS`, DR:71. Chips on screen are DR:162's list (22). A line the food table cannot identify breaks
every active rule (DR:248).

"Foods" = entries of 482 the rule forbids. "Dishes" = library dishes of 813 refused with only that rule on. Both PROVEN.
No library dish has an unidentified line (the lupin rule refuses none), so every refusal is the rule itself.

| Setup chip (Profile, Diet has the same 22) | Enforced? | Foods | Dishes | Note |
|---|---|---|---|---|
| Vegetarian | Enforced | 87 | 357 | |
| Vegan | Enforced | 174 | 559 | |
| Pescatarian | Enforced | 51 | 244 | |
| Keto | Enforced (foods only) | 147 | 725 | same filter as Low-carb; does not move the carb target, and says so |
| Low-carb | Enforced (foods only) | 147 | 725 | |
| Halal | Enforced in part | 23 | 61 | pork and alcohol; slaughter cannot be checked (DR comment) |
| Kosher | Enforced in part | 34 | 153 | pork, shellfish, meat with dairy |
| Paleo | Enforced | 186 | 727 | |
| **Mediterranean** | **Excludes nothing** | 0 | 0 | empty rule, DR:106. Its one effect: a food the app cannot identify is refused. PROVEN |
| Dairy-free | Enforced | 84 | 284 | |
| Gluten-free | Enforced | 83 | 357 | oats stay in |
| Nut-free | Enforced | 23 | 70 | peanuts and tree nuts together |
| Egg-free | Enforced | 40 | 160 | |
| Soy-free | Enforced | 47 | 289 | |
| Shellfish-free | Enforced | 16 | 33 | crustaceans and molluscs together |
| Fish-free | Enforced | 23 | 106 | |
| Celery-free | Enforced, thin | 6 | 22 | celery, stock cube, broth, breaded chicken, nuggets, yeast extract |
| Sesame-free | Enforced, thin | 12 | 53 | |
| Mustard-free | Enforced, thin | 13 | 20 | |
| Lupin-free | Enforced, thin | 1 | 0 | lupin flour only |
| Sulphite-free | Enforced, thin | 12 | 11 | |
| Low-FODMAP | Enforced | 36 | 277 | |
| "None — next" | Stores an empty list and marks the question answered | | | |

### The 14 UK regulated allergens

| Allergen | Setup chip | Profile, Allergies card | Rule |
|---|---|---|---|
| Celery | Celery-free | yes | celery-free |
| Cereals containing gluten | Gluten-free | yes, plus coeliac and oats | gluten-free (and oat-free: 8 foods) |
| Crustaceans | **no chip of its own**, inside Shellfish-free | yes | shellfish-free |
| Eggs | Egg-free | yes | egg-free |
| Fish | Fish-free | yes | fish-free |
| Lupin | Lupin-free | yes | lupin-free |
| Milk | Dairy-free | yes | dairy-free |
| Molluscs | **no chip of its own**, inside Shellfish-free | yes | shellfish-free |
| Mustard | Mustard-free | yes | mustard-free |
| Peanuts | **no chip of its own**, inside Nut-free | yes | peanut-free (11 foods) |
| Sesame | Sesame-free | yes | sesame-free |
| Soybeans | Soy-free | yes | soy-free |
| Sulphur dioxide / sulphites | Sulphite-free | yes | sulphite-free |
| Tree nuts | **no chip of its own**, inside Nut-free | yes | tree-nut-free (19 foods) |

- The card's rules: `src/lib/allergies.ts:33` (`RULE_FOR`), editor at `src/components/ProfileScreen.tsx:2065`. On the card
  the allergen is enforced; the adrenaline pen, "may contain" and coeliac taps are **stored and said, never a filter**; "no
  oats" is a filter. READ.
- Setup never writes the card: the sign-up insert has no `allergies` field (`src/App.tsx`, `profileInsert`). READ.

### Unrecognised values

- Setup refuses anything outside the 22: `kiwi-free`, `celery`, `peanut-free`, `pregnancy` all fail the slot check. PROVEN.
- A stored unknown value ("nut-allergy", "Celery", "Nut-Free") fails every meal, never passes it (DR:220). PROVEN.
  Meal building names it and stops (`src/lib/meal-generation.ts:651`). READ.
- Profile draws only the 22 chips, so I found no control that removes a stored unknown value, though the message sends
  people there. READ, not driven. Reachable only if a value got in some other way.
- A stored copy of a rule only the app may switch on (`peanut-free`, `pregnancy`) is ignored
  (`src/lib/health-conditions.ts:118`). READ.

### Allergies said in words (the app's own catch, coach recording nothing) — PROVEN

| Typed | Result |
|---|---|
| "I have a sesame allergy", nuts, peanut, celery, lupin, mustard, sulphites, milk, lactose, molluscs, crustaceans | the right filter goes on |
| "I'm allergic to salmon", squid, anchovies, barley | goes to foods to avoid (that word), not to the fish, shellfish or gluten filter |
| **"I'm coeliac"** | **nothing**: `detectAllergenTags` (OS:346) needs a phrase like "allergic" (OS:332) as well as the food word |
| **"I'm allergic to kiwi"** | **nothing** |

The coach is separately told to set the filter (FN:378). Whether it does so for "coeliac" is NOT ESTABLISHED.

Stale comments, not behaviour: OS:318 ("only these seven"), DR's header ("16 values") and its lupin note ("NO food"; there
is one), and `src/components/ChatAssistant.tsx:406` ("five allergens with no tag mechanism").

## Q2. Replays and loops

**What decides the next question**

1. The coach. It gets the open list as "STILL UNKNOWN" and is told to "Pick whatever comes next naturally" (FN:296-297).
2. The app chooses which options go under its words (`chooseCard`, `src/lib/onboarding-chip-match.ts`), never the question.
3. The app asks by itself only when a turn shows nothing (CO:1663), when nobody asked anything, after 4 replies with
   nothing recorded (CO:1748-1772), or when the network fails. Those use the fixed order (`openSlotsInOrder`, OS:1456).

So the tracker is right about what is unanswered. The failures are in what gets **recorded**, in what the coach is **told**
mid-turn, and in the missing guard on **what the coach may ask**.

| # | Mechanism | Evidence | On main today? |
|---|---|---|---|
| L1 | **Activity answer refused.** The coach's record is dropped unless his words contain a level name such as "sedentary" (CO:1040, OS:1179). No message says so; it stays in the open list. | PROVEN with a coach that mapped it correctly every time. "Mostly sat at a desk", "On my feet all day" and "I walk the dog twice a day": all unrecorded. Header "Training · 10 of 15" before, after, and when asked a third time. | **Live.** Only a step count was fixed |
| L1b | The step reader gives up if the message also says want, goal, aim or hope (`src/lib/onboarding-capture.ts:246`) | PROVEN: "I want to build muscle and I do 13k steps a day" reads nothing | **Live** |
| L2 | **A typed answer nobody records.** Only "usual meals" has an app back-up (CO:1565). "Foods to avoid" has none. | PROVEN: "Nope", "No, I'll eat anything", "none", "nothing at all"; "Food · 14 of 15" every time | **Live**, when the coach forgets to record |
| L3 | **The coach re-asks an answered question in words.** The buttons are refused; the sentence is not. | PROVEN: shown twice as the headline with no buttons, then the app stepped in | **Live** |
| L4 | **The server's back-up uses the list from before the turn.** With no usable words it asks `remaining[0]` (RR:130), which can be the slot just recorded. The coach's second try also re-reads the old list (FN:242, built once per turn). | PROVEN: it records "full gym" and replies "Where will you be training?". On screen: a tick for Full gym above the same question. | **Live** |
| L5 | **Short replies are read as internal notes, added by the 21 Dec fix.** Any reply under 8 letters counts as "mostly debris" (`src/lib/setup-reply-clean.ts:94`, and the server's copy). The server then goes straight to L4's back-up with no second try. The phone does the same, picking its question before applying that reply's answers (CO:1533-1534). | PROVEN both ways for "Got it.", "Noted.", "Easy.", "Nice one.", "Perfect.", "Lovely.": the answer is ticked, then the same question is asked. "Fair enough." and longer pass. The build before the fix moved on to the next question. | **Live, new** (the phone half with the app; the server half once the setup function is deployed) |

- **His report.** On the build before that morning's fix, "I do roughly 13k steps a day" was refused and re-asked at
  "Training · 10 of 15". PROVEN. On main it records "Very active". PROVEN.
- **"14 of 15"** matches L2 and L3 exactly, but the conversation was not kept, so which one he hit is NOT ESTABLISHED.
- Foods to avoid normally sits on the diet card. It is asked alone when the diet answer was typed and the coach recorded
  only the diet. READ.
- A way out exists: tapping an activity option ends L1, and "Skip" ends L2. PROVEN. But Skip is missing when the app asked
  the foods question because of a short reply (L5): that path does not mark which question it asked (CO:1534-1536). PROVEN.
- **How often** the live coach triggers L2 to L5 is NOT ESTABLISHED.
- An earlier note the same day said the 21 Dec fix covers most of the loops. L1 to L5 show five paths still open.

**What would close it** (a direction, not built or tested): refuse the coach's question when it isn't open and ask the app's
own; stop treating a short, clean reply as notes; give L4 and L5 the list after this turn's answers; never drop an answer without showing the choices it was read
against; record a plain "no" to a typed question the app is waiting on.

## Q3. Early answers

- **Recorded by the coach:** accepted in any order, ticked, off the list. PROVEN ("I want to build muscle, I'm 86kg and I've
  got about 50 minutes" gave three ticks).
- **Caught by the app with the coach recording nothing.** PROVEN from one long message: nut-free, no pork, Mon/Wed/Fri, 3
  meals, a snack. Missed in the same message: age, height, weight, sex, goal, gym, an hour, five years' training, bad knee,
  and the steps (L1b).
- The app's own readers: allergens CO:1374, foods CO:1396, snacks and meals CO:1409, days CO:1437, steps CO:1446, other
  sports CO:1458, lifts typed as sets CO:1592, pregnancy (`fillSexFromPregnancy`), and an exact option label typed out
  (`tryVolunteeredCapture`, CO:381).
- **Too early:** an answer to a question that doesn't apply yet is discarded (CO:1050) with only a console note. PROVEN: "I
  want two cardio days a week" before the cardio question kept nothing.

## Q4. What changes in the first plan when an answer is missing

PROVEN by building the 16-week plan through `assembleProfile`, `generateExercisePlan`, `generateMesocycle` and
`computeTargets`, with and without each answer, same random seed. Three people, so read the sizes as examples, not averages:

- **A**: gym man, 37, 86 kg, intermediate, muscle, bad knee, low recovery. 48 sets in week 1; 3,394 kcal.
- **B**: home woman, 62, 64 kg, beginner, dumbbells, sore shoulder, high blood pressure. 31 sets; 1,399 kcal.
- **C**: desk-bound beginner, 45, who chose walks first. 0 sets in week 1; 1,629 kcal.

"Required" = blocks finishing. The rest must be answered or skipped once. Fallbacks are what the engine assumes.

### Safety and sizing

| Answer | Required | Read by | Missing means |
|---|---|---|---|
| Injuries and health | asked, may be "none" | exercise filter, rehab, load, effort caps, pregnancy rules, calories | A: front squat, kettlebell deadlift and Smith calf raise come in; the knee drill goes. B: dumbbell shoulder press on a sore shoulder. A pregnant woman (31, fat loss): plyo push-ups come in and calories fall 1,847 to 1,494 |
| Age | **yes** (16+) | calories, load, over-60 rules | no calorie target. A's weights x0.74. B loses the over-60 beginner rules: walking lunges and Romanian deadlifts appear |
| Weight | no | calories, every load | no calorie target. A's weights x0.59 (assumes 50 kg) |
| Height | no | calories | no calorie target; training unchanged |
| Sex | no | calories, load table | no calorie target. Weights read the lower (female) table: bench 50 to 30 kg |
| Experience | **yes** | exercise choice, sets, load, testing week | treated as "Some experience" for choice and sets. A as a beginner: 37 to 44 sets, bench 20 to 25 kg, and 27.5 to 40 kg by week 6 |
| Equipment | **yes** | exercise pool, load | assumes a **full gym**. B at home gets a landmine press and single-arm cable row |
| Kit ticks (home) | asked | exercise pool | falls back to the choice's guess: B's week 1 swaps 5 to 6 exercises |
| Daily activity | **yes** | calories, walking plan or lifting plan | assumes moderate. C gets **38 sets of lifting instead of walks**, and 2,000 kcal instead of 1,629. A loses 316 kcal |
| Diet and allergies | asked | every meal | no filter. Of 813 library dishes, 70 fail nut-free and 357 fail gluten-free |
| Foods to avoid | asked | meals | not left out of meals. READ |

The lower load table for an unknown sex is deliberate: `ASSUMED_BODY`, `src/lib/load-prescription.ts:2178`, assumes the light
end until the person says or lifts something. An earlier note called it a wrong default. It is the cautious side; the real
cost is no calorie target and a start about 40% too light for a man like A.

### Plan-shaping

| Answer | Required | Read by | Missing means |
|---|---|---|---|
| Training days | **yes** | the whole week | **the plan cannot be built** (the generator fails) |
| Goal | **yes** | goal policy, calories | plan as muscle growth but no goal calories: A 3,394 to 3,094; B 1,399 to 1,633 |
| Session length | **yes** | time budget, sets | assumes 45-60 min. A 704 to 720 sets over 16 weeks; B's weeks all change |
| Training style | **yes** | exercise choice, rest, reps | assumes Hybrid. **A: 12 of week 1's exercises change.** B: 31 to 26 sets |
| Sleep and stress | **yes** | sets | assumes "Getting by". A 48 to 58 sets, B 31 to 43 |
| Starting point (C only) | **yes** when asked | walking pathway | week 1 changes; the sets do not |
| Cardio feeling | **yes** | cardio dose | A: same exercises, cardio part differs. B: the cardio day goes, 31 to 35 sets |
| Cardio days | asked if they love cardio | weekly split | none. B as above |
| Meals a day | **yes** | meal split | 3 meals. Training and daily calories unchanged |

### Nice to have (what to name if it moves to the coach)

| Answer | Field it writes | Plan change it causes |
|---|---|---|
| Training you enjoy | `enjoyed_training` | A: same exercises; the conditioning part differs |
| Swimming or cycling (C only) | `enjoyed_activities` | one walk a week becomes that activity |
| Usual meals | food-likes rows | his own meals are ranked into the week. READ |

"High" and "moderate" recovery gave the same plan for A and B, so that question has three answers and two outcomes.
The repo's own `report:slot-impact` shows the same, and currently exits red because six newer questions aren't listed in it.

## Q5. Essentials path

None (searched for essentials, quick or short setup and classic). The step-by-step questionnaire was removed; the chat is
the only door (CO:82, `src/App.tsx:4117`). Nearest things: the 14 Nov trim, which stopped asking bonus questions
(`NEVER_BLOCKING_SLOTS`, OS:1339), and the Skip button.

Screens after the name (PROVEN): gym 15; home 16; loves cardio 16; home and loves cardio 17; desk-bound beginner on fat
loss 16; that beginner at home who loves cardio 18, the most possible. Decision 2's screen counts are for a gym user and assume sex stays its own screen: 15 minus 4, minus 5 and minus 2.

## Q6. A section on each question, and the bar reading only that

Feasible. 40 questions are defined and 23 can be asked; each already falls in exactly one section.

- `SlotDef` (OS:572) has no section today. The label comes from two lists on the screen (CO:436-438), and anything not
  listed is "Training" by default. The count comes from OS:1386. So label and count are separate.
- Four sections already run in one unbroken order: About, Training, Body, Food. Asking sex before injuries while it stays in
  Body would break that (decision 7). Injuries must stay in the opening block (`test:onboarding-order`).
- "Never backwards" holds in memory only (CO:788, 2322). PROVEN: after switching to home kit the header held at 13 of 17,
  and a reload showed 12 of 17. The total also changes with the answers (15 to 18).
- Progress lives only on the phone (`src/lib/onboarding-draft-store.ts:27`). Resuming on a second device needs server
  storage, so a database change, and it would hold health answers before setup is finished.

## Other faults found on the way

1. **Generate does nothing after a declined question.** The coach's "decline" is allowed for anything not marked required
   (OS:1335, CO:674), which includes injuries, name and exercises to avoid. The null then crashes `assembleProfile` (OS:1581,
   1583, 1530). PROVEN: the summary says "Not given", the button is tapped and no plan is made. The coach is told not to
   decline injuries; nothing in the app enforces it. Diet can be declined too and becomes no filter at all.
2. **Health answers can be dropped silently at sign-up.** If the database lacks the column, the insert is retried without it
   (`src/App.tsx:2383`), and only the training-you-enjoy answer gets a warning (`src/App.tsx:2396`). READ. Whether the live
   database has the column is NOT ESTABLISHED (no database was touched).

## Not established

- What the live coach does, and how often: every coach reply here was scripted.
- Which path produced his "14 of 15".
- Whether every setup column exists on the live database.
- Averages across many people for Q4.

## Checks run

Green on this commit: `test:onboarding-slots`, `test:onboarding-one-question`, `test:setup-follow-ups`,
`test:allergy-card`, `test:onboarding-live-dec21`, `test:onboarding-order`, `test:diet-tag-sync`. None of them fails on L1 to
L5 or on the dead end. `verify:onboarding-turns` was not run.
