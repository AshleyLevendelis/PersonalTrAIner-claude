# Simplification audit, the findings behind the plan (31 Dec 2026)

## plan-engine

The engine works, but it checks the same things several times over. About 40 passes shape each plan. Nine of them changed no working set, weight or exercise on roughly 1,000 varied invented people, and three more groups can be merged. The most useful finding is a real clash: when he edits a plan, an older balancing rule overrides the newer weekly-volume owner. On an untouched plan it moved sets for 17 of 120 people, usually on a day he had not touched, and took 3 beginners past their set cap.

MEASURED, seeded, on a private copy; with nothing switched off it built plans identical to live for 120 of 120 people. I made 54 single-pass switch-offs and 2 group switch-offs on 120 people. I logged what each edit's fate was on 640. I ran 9 combined variants on 314, including the 54 named people (pregnancy, heart, sore back, no kit). I also ran 260 stress people built to trip these rules.

Of the passes and sub-steps examined:
- 9 never change a set, weight or exercise.
- 6 act on 1 to 3 people in several hundred.
- 5 sets of duplicates can be merged.
- 2 clash.
- The rest are KEEP.

How many first drafts survive:
- even-week trims: 38%
- first optional-mobility top-up: 49%
- beginner and sore-back set cap: 61%
- owner's own ceiling cuts: 69%
- push:pull and chest:back set moves: 80%

LIVE ORDER:
1. Base week: pool filters; exercise selection; time cut 1; small-isolation swap; pairs; set hierarchy; weekly coverage; legs twice; push:pull by count; spare press/thigh swap; two full-body days; over-ceiling drop; third small move; muscle needs its own work; trunk twice; last push; thin day; knee drill; spare-time work; load coherence; time cut 2; rest floor; low-recovery trim.
2. Each block: rotation; time cut 3; set top-up.
3. Each week: loads; hierarchy; settle loads; main rest floor; warm-up; lighter-week cap; rest trim 1; even week; push:pull/chest:back sets; thigh 1; set cap plus thigh 2; light day; mobility top-up 1; filler yield; rest trim 2; short-session trim plus thigh 3; press-day pull; balance and pelvic floor stamps; last time check; short trim 2; drop spare press; mobility top-up 2; one lift one weight; late pregnancy; runs, cardio, formats, hard days; ramp.
4. End of block: same exercises all block; broken pairs; the weekly-volume owner (10 steps); returning-lifter easing; tidy; finisher.
5. A rebuild runs all of that, then puts his lifts back with the older edit balance, then runs the owner again, sets only.

### Editing a plan uses an older balance rule that overrides the weekly-volume owner [FIGHTS (the old edit rule wins, because it runs last on an edit)]
- Where: exercise-plan.ts settleWeekBalance -> enforceWeeklyPatternBalance, called by settle-week.ts settleWeek; against block-volume.ts settleBlockVolume
- Evidence: The owner allows back work up to 1.5x chest, using its own muscle count. The edit rule wants 1.25x, uses a different count, and never asks the session set cap. The real edit function was run on week 6 with NO edit made: sets changed for 17 of 120 people, on another day for 14, past the set cap for 3 beginners (19, 19 and 15 sets against 18, 18 and 14), and past the chosen time for 2. Applied across all loading weeks it changed 35 of 120 people and 270 of 1,440 weeks. Day-weeks over the cap went from 0 to 36, days over time from 5 to 36, and muscle-weeks under the floor from 347 to 371. With only the chest:back half off, it changed 7 people and 6 day-weeks were over the cap.
- Proposal: Give the edit road the owner's own reading: act only when the edit itself pushed the week outside the owner's band, and refuse any move past the set cap or the clock. First step, small: drop the 1.25 chest:back half on the edit road and add the set-cap check. Setting 1.25 to 1.5 alone is not enough; it still changed 23 of 120.
- Risk and proof: Medium. It changes which other-day sets an edit card announces, and session-balance-cost.ts uses the same 1.25 for its sentence, so both must move together. This also fixes a set-cap breach. PROOF: a no-op edit changes nothing on 640 people; zero days over the cap after every edit road; test:edit-keeps-the-bar, test:edit-road-stops, test:session-edit, test:coach-volume-schedule.

### Base-week set hierarchy, load coherence and per-set load matching [DUPLICATE (all three are recalculated for every week later)]
- Where: exercise-plan.ts generateExercisePlan lines 8070, 8077, 8084
- Evidence: Each switched off alone: 0 of 120 plans changed in any field, and 0 of the 266 other people tried singly. The weekly hierarchy (81 inverted days without it), weekly load settling and weekly per-set matching (51 of 120 plans change) all do work.
- Proposal: Delete the three base-week calls and keep the weekly ones.
- Risk and proof: Low. generateExercisePlan's own week is only fed on into generateMesocycle by the app; the dev constraint audit reads it directly. PROOF: byte-identical plans on the 9,216 grid; test:audit; and a check that no screen reads the base week's loads.

### Main-lift rest floor re-applied on the final day [DEAD (never fires)]
- Where: exercise-plan.ts 12328-12337
- Evidence: 0 edits on 640 logged people, and no change on the 314 or 260. The rest is already floored when the row is built and again in the rest trimmer.
- Proposal: Delete, or turn it into a gate check on finished plans.
- Risk and proof: Low. PROOF: a gate asserting that no main lift rests under the floor on the 9,216 grid, green with it deleted; test:rest-floors.

### The second rest trim, the filler-yield step, the drop-a-spare-press loop and the second optional-mobility top-up [DEAD (four late repair steps written for overruns that earlier passes now prevent)]
- Where: exercise-plan.ts 12572-12582, 12716-12731, 12734
- Evidence: 0 edits from any of the four across 640 logged people. Switched off with the others, no change was traced to them on the 314 or on the 260 stress people, which included 52 two-day 20-30 minute people, the case the press loop was written for.
- Proposal: Delete all four. The owner's pushing-back-level step and the last time check already hold these lines.
- Risk and proof: Low to medium. The press loop has a real history (the persona audit's C18). PROOF: byte-identical 9,216 grid, npm run measure:personas unchanged, test:session-length, test:filler-yields, test:push-pull-score.

### Lighter-week set cap (beginner 18, sore back 22) [DUPLICATE, but safety-adjacent: replace with one final check, never simply delete]
- Where: exercise-plan.ts 12359-12362; also block-volume.ts end, easeIntoTraining, settleRebuiltVolume and capRebuiltBlock
- Evidence: 0 edits on 640 people, and no change on 314 or on 260, which included 52 beginners at 90+ minutes and 52 low-recovery sore backs, the people it was written for. The rule that a lighter week never holds more than the loading weeks is written three more times. The owner's copy only visits days it changed, so by reading there is a possible gap this cap still covers. I never built a case where it binds.
- Proposal: One function, run last on every road: lighter week no more than the loading weeks, and every day inside sessionSetCap. Remove the copies once it exists.
- Risk and proof: Medium: it protects beginners and sore backs. PROOF: first construct a day where it binds and watch it work, then a gate that no day of any week is past the cap on generation and every edit or rebuild road.

### Front and back of the thigh in proportion: five copies of one 2.5x rule [MERGE]
- Where: exercise-plan.ts 5932 (swap), balanceThigh called at 12451, 12478 and 12590, the light-day check 12512; block-volume.ts step 6
- Evidence: All four set-moving copies off together: 0 of 314 plans changed. On the 640 log the first copy acted on 13 people and 91% of its edits stood. On the 260 stress people each copy acted once, on a different person; for one of them, a novice with a sore knee on 30-45 minutes, the first call and the owner's step each changed the result.
- Proposal: Keep the exercise swap in the base week and the owner's step at the end; delete the three middle calls. Let the owner's step also run down to two sets on a 20-30 session, which is the only thing the third call added.
- Risk and proof: Low to medium: knee trainees on short weeks are where it binds. PROOF: thigh-past-2.5x weeks no higher on 1,000 people of 2-3 days with a knee flag, plus test:persona-audit-fixes.

### Time is cut three separate times before the weekly passes start [MERGE]
- Where: stageTimeCap (exercise-plan.ts 7969), enforceDayDurationBudget on the base week (8079), sizeBlockToRestBudget (10921)
- Evidence: The first cut runs before the week knows what each muscle needs. With only it off, on 314 people: muscle-weeks under their floor 767 to 659 (23 people better, 15 worse), over the ceiling 192 to 174, short days 5,578 to 5,468, no extra day over time, no cap breach, quality score up 1.4 in total. The later cuts still did the fitting. The second and third cuts matter: switched off alone they changed 21 and 33 of 120, and the third leaves more under-floor weeks and 566 more sets when removed.
- Proposal: Drop the selection-time cut and let the one that knows the block's real rests do it. Then try folding the base-week cut into the same function.
- Risk and proof: Medium: 125 of 314 plans change and 98 hold different exercises, about one extra exercise per 130 rows. It is a plan change, not a tidy-up, so it needs a coach's read. PROOF: test:nobody-worse, test:quality, test:pattern-floor, test:rest-floors, test:short-session, and a read of the 15 people who got worse.

### Optional mobility is sized before the owner, then sized again after it [MERGE]
- Where: applyDurationFiller at 12545 and 12734, and again in tidySettledDays (9414)
- Evidence: On 640 people 51% of the first top-up's changes were redone, nearly all by the owner. Running it once, after the owner, on every lifting day: 50 of 314 plans changed, optional cardio and mobility only; no set, exercise, rest or load moved. It is not free: 828 fewer optional minutes of 113,226, and the quality score down 2.7 in total across 2 people.
- Proposal: Size it once per block, last. First find why those 2 people lost score; probably the refill meets a cardio slot added in between.
- Risk and proof: Low for training. PROOF: identical sets, rests and loads; no day newly under its minimum; test:session-length and verify:mobility-filler.

### Chest:back 1.25 rule during generation [FIGHTS (bent by the owner, which allows 1.5)]
- Where: exercise-plan.ts MUSCLE_BAND, 6507 onward
- Evidence: Off during generation: 139 of 314 plans change, muscle-weeks under the floor +37, over the ceiling -15, big days -41, exercises at two sets -854. At 1.5: 74 plans change, under the floor +12 (1 person worse), over the ceiling -12, push:pull out of band -12, score +0.4. So it still does a little for thin chests.
- Proposal: Set one figure for the whole app, 1.5, counted by the owner's ledger, and use it in generation, on edits and in the sentence the card says.
- Risk and proof: Low to medium. PROOF: test:nobody-worse on chest sets, and a look at the one person who falls under the floor.

### Push:pull set balancing each week [KEEP, but it belongs in the owner]
- Where: exercise-plan.ts enforceWeeklyPatternBalance, first half (12390)
- Evidence: Switching off this pass with its chest:back half takes out-of-band weeks from 154 to 393 on 120 people. The owner does not cover it: it only stops balance getting worse and levels pushing above pulling, never pulling past 1.5x. Removing it does free 63 over-ceiling muscle-weeks, a sign the two pull against each other (443 of its moves on 640 people were undone by the ceiling step).
- Proposal: Later, give the owner a pulling-past-1.5x step with the same exemption where injuries leave one press, then delete this pass from generation.
- Risk and proof: High if removed first. PROOF: out-of-band weeks at or below today's on 640 people, with the shoulder-injury exemption held.

### Even week (trim the biggest day) and light day (fill the smallest) [KEEP the job, MERGE the two passes]
- Where: exercise-plan.ts 12383-12389 and 12487-12535; the owner's own versions are uneven() and spareWorkFits
- Evidence: They look redundant, since only 38% of the even-week edits survive, but they are not. Both off on 314 people: oversized days 186 to 700 and undersized days 106 to 440, with 134 plans changed. The owner only refuses to make the shape worse, so it needs an even start. The two use different numbers: middle day +2, middle day +3, 1.4 times the middle, and 60% of the biggest.
- Proposal: Keep today. If the owner is extended, give it an active even-the-week step with one definition of too big, then drop both.
- Risk and proof: High if simply deleted. PROOF: big and light day counts no higher than 186 and 106 on the same 314 people.

### Beginner and sore-back set cap in loading weeks [KEEP (safety)]
- Where: exercise-plan.ts 12454-12479, capBeginnerSets
- Evidence: Off: 256 day-weeks over the cap on 120 people, 0 with it on. The owner respects the cap on what it adds but does not bring a day down to it. 39% of its edits are later reworked, mostly by the owner's bring-twos-to-threes step.
- Proposal: Keep. Move its ranking into the owner only if the owner learns to cut to the cap.
- Risk and proof: High if removed.

### The weekly-volume owner's ten steps [KEEP, with two that barely fire]
- Where: block-volume.ts
- Evidence: Whole owner off, 120 people: muscle-weeks under the floor +152, over the ceiling +364, exercises at two sets +3,308. Working steps: ceiling (337 over without it), floor (+107 under), threes (+3,624 pairs), push level (+54 weeks). Rare: spend what the ceiling freed (1 of 120 people; 18 of 640 logged) and low recovery's take-off (3 of 120). It is not settled after one run: a second pass changed 34 of 120 plans and cut over-ceiling weeks from 108 to 57.
- Proposal: Try merging the aim step into the later aim-from-the-clock step, then look at why a second run still improves things. One order that settles first time could be worth more than any single deletion.
- Risk and proof: Medium. My second run did not pass the block's list of protected work, so part of that gain may be cuts it should not make. PROOF: an owner that changes nothing when run twice with the same rules, and test:nobody-worse.

### The time checks at the end of the week [KEEP the last time check; MERGE the 20-30 minute trims]
- Where: exercise-plan.ts 12688-12700, 12584, 12705, 12933
- Evidence: Last time check off: 97 more day-weeks over the chosen time on 120 people. The first 20-30 trim changed 10 of 120. The second changed 1 of 260 stress people and none of the 314, but that one ran late without it. The third copy, after pairs break up, was not isolated.
- Proposal: Have the last time check apply the 20-30 rule itself (down to two sets, main lift last), and drop the separate trims.
- Risk and proof: Medium: the 20-30 minute promise. PROOF: 0 late days on 500 short-session people; test:short-session.

### Legs twice a week swap, press-day pull, one lift one weight, third small move, spare press/thigh swap, keep the finisher [KEEP for now (rare but real)]
- Where: exercise-plan.ts 5696, 12649 with 12890, 12740, the third-small and spare-press blocks, keepFinisher 9489
- Evidence: Legs twice: 3 of 640 people, 1 of 314. Press-day pull: 1 of 314. One lift one weight: 1 of 314 and 1 of 260. Third small move: 18 of 640. Spare press/thigh swap: 10 of 640. Finisher: 3 of 314 and 2 of 260. On the one press-day person, removing it scored slightly better (+0.4) with 42 fewer sets; legs twice was also +0.4 without it.
- Proposal: Second-wave candidates. Press-day pull carries about 40 lines in two places for almost nobody and is the first to try removing, once the owner can add a pull.
- Risk and proof: Low in numbers, but each was written for a real person. PROOF: rerun npm run measure:personas and read the few plans that change.

### The other weekly checks on a rebuild: hard-day budget, late-pregnancy hold and the owner run again [MERGE (read, not measured)]
- Where: plan-adaptations.ts rebuildAgainstProfile 930-965; keep-his-lifts.ts 432, 489; plan-invalidation.ts 638; exercise-plan.ts settleRebuiltVolume 9513
- Evidence: A rebuild generates a full plan, puts his lifts back (running the older edit balance on touched days), repeats the hard-day budget and pregnancy hold, runs the owner sets-only up to twice, then has its own cap, easing and tidy. On an untouched plan the rebuild's volume step changed 11 of 120 people.
- Proposal: One settle-the-written-weeks function in one order for generate, rebuild and edit: his lifts, hard stops, set cap, clock, owner, pregnancy hold last.
- Risk and proof: High: pregnancy, injuries and bans all pass through here. Do it last. PROOF: every edit-road and pregnancy gate, plus a no-op rebuild that returns the same plan.

### The same limits written many times over [MERGE (no plan change)]
- Where: exercise-plan.ts, block-volume.ts, session-balance-cost.ts
- Evidence: By reading: the 1.5 push:pull limit appears in more than a dozen places, the 2.5 thigh limit in three plus the owner, at least three separate push/pull set counters stand beside the owner's, and the four-chest-set rule remains as a bare number in three places though the owner's floor is 4 or 8. About 280 of the 625 lines of late weekly passes are history comments.
- Proposal: One small file of week readings (push, pull, chest, back, thigh, biggest day) that every pass, the edit card and the scorer ask. Move the history to BACKLOG.
- Risk and proof: Low. PROOF: byte-identical plans on the 9,216 grid.

### Base-week builders: coverage, push:pull by count, over-ceiling drop, muscle needs its own work, trunk twice, last push, thin day, spare-time work, knee drill, two full-body days, low-recovery trim, top-up [KEEP]
- Where: exercise-plan.ts balanceWeeklyStructure 5281-6313, trimLowRecoveryWeek, computeDurationTopUp
- Evidence: They choose exercises, which the owner cannot add. Off alone, on 120 people: coverage +54 under-floor weeks and 24 lost movement patterns; muscle needs its own +106; last push +84 and 120 lost patterns; over-ceiling drop +21 under and +27 over. The top-up is less clear-cut: without it, 27 fewer out-of-balance weeks and score +1.2, but 2,229 fewer sets and 99 more short days. The knee drill fired for 2 of 640 and is injury work: keep.
- Proposal: Leave in place. Thin day (37 of 640) and spare-time work (135 of 640) both add work to a short day and could become one step later. Thin day off gave 24 fewer over-ceiling weeks and +0.8 score.
- Risk and proof: High if removed; low for that one merge.

### Shortest pipeline I would aim for [MERGE (a design, not proven as a whole)]
- Where: generateMesocycle, rebuildAgainstProfile, settleWeek
- Evidence: I tested a blunt version: every dead or duplicate pass, even week, light day, the first thigh call and the chest:back rule off, with mobility sized once. 222 of 314 plans changed, oversized days rose by 493 and the score fell 1.5. Also removing the first time cut brought under-floor weeks down by 102 and the score to -0.1, but days stayed uneven (+466). So a bulk deletion is NOT as good. The owner must first learn an even-the-week step and a pulling-past-1.5x step.
- Proposal: (1) Base week: filter, select, cover movements and muscles, trunk, last push, spare-time work, low recovery. (2) Block: rotate, one time cut, top-up. (3) Week: loads, warm-up, rest trim, health stamps, last time check. (4) Block end: same exercises all block, broken pairs, set cap, owner (extended), lighter week, mobility once. (5) Runs, cardio, hard days, pregnancy hold, build-up. Edits and rebuilds use steps 4 and 5 only. Order of work: the edit clash; the dead passes; thigh, mobility and short-trim merges; the first time cut; then the owner's two new steps.
- Risk and proof: Low for the first two stages, medium after. PROOF for each stage: byte-identical grid where nothing should change, otherwise test:nobody-worse, test:quality and npm run measure:personas.

## coach

The coach carries 338,000 characters of standing instructions on every message: a 189,000-character rulebook and 79 tools. The rulebook contradicts itself in at least ten places, which likely explains some of the odd answers. About half of it could go. The checks on its replies mostly do separate jobs, but three of them also reject correct answers.

FIXED TEXT (measured): rulebook 188,693 characters, 37 sections, 628 non-blank lines, 366 bullets, 416 uses of "never". Tool list 149,621 characters, 79 tools, 7 of them never mentioned in the rulebook. Together about 84,600 tokens (characters / 4) against the budget gate's 87,230 ceiling, so about 2,600 left. The largest section, "food logging and nutrition", is 53,533 characters; only about 14,800 are food tools.
RULEBOOK/TOOL OVERLAP (measured by shared words): 146 rulebook lines (65,215 characters) name a tool. 50 lines (22,323 characters) share 70% or more of their words with that tool's own description. 89 lines (41,165) share 55% or more.
CHECKS, IN ORDER (read). (1) Sent back once, then a fixed sentence: plan claimed as changed, pregnant and eating, wrong day or time, tool call written as text, promise/later week/rep scheme, weather, unasked main-lift swap, kit he lacks, already done today. (2) Voice edit, re-checked on the same list. (3) About 17 removals or button fixes: markup, tags, invented buttons, internal names, emoji, stock openers and closers, price, dose reasons, myths, name, buttons. (4) Unlogged past lifts, GP hold, medical scope, allergen-free claims, photo claims, More detail, fat-loss quiet. (5) On the phone: plan claim and today's facts again, food clash, safety promises, allergen-free again, food labels.
WHAT FIRES (measured): each check alone on 811 distinct real replies (AI testers 4-6 Dec, coach exams 26 Nov to 3 Dec). Fires / nothing else caught it: medical scope 55/46, done today 25/22, emoji 14/11, myths 12/10, allergen-free 9/6, plan claim 8/6, food labels 8/5, safety promises 6/2, plan promise 5/4, weather 5/5, stock opener 4/2, kit 3/1, tool leak 3/1, pregnancy eating 3/1, price 3/2, internal names 2/0, stock closer 1/1.
TOOLS, TARGET (my estimate): 79 to about 38, 150,000 to about 75,000 characters. Rulebook 189,000 to about 95,000. Total about 42,000 tokens.

### 'I slept badly' or 'I'm knackered today' is sent to three different tools [FIGHTS]
- Where: supabase/functions/chat-gemini/index.ts 2719 and 3015 plus the volume tool (volume change), 2946 (readiness check), 3424-3425 (shortest version)
- Evidence: Measured on the evaluated text. The volume tool lists 'I'm knackered today', 'go easy on me this morning' and 'I slept badly' as its own examples. The readiness tool claims slept badly, knackered, legs wrecked and stressed. The sleep and heart-rate rules say offer the shorten tool with minutes 0. Nothing in code picks a winner, so it is the model's choice each time.
- Proposal: One rule: how he feels today goes to the readiness tool (his 15 Dec ruling, the newest). Time goes to shorten. Volume change is for lasting changes only. Delete the other mentions.
- Risk and proof: Low to medium: a one-day lighter session asked for outright still needs a route. Prove with exam cases for tired, short on time and always too much.

### Every tool is explained twice, in the rulebook and in its own description [DUPLICATE]
- Where: index.ts 2962-3077 (sections 3a to 3h), 3221-3287, 3373-3391; tool list from line 523
- Evidence: Measured: 50 lines (22,323 characters) share at least 70% of their words with the tool they name; 89 lines (41,165) share at least 55%. Word overlap is a guide, not proof that each line is redundant. One line lists 28 tools only to say every card has its own buttons.
- Proposal: Tool descriptions own when to use a tool and what it does. The rulebook keeps one short routing table and the rules that cover all tools. Saves roughly 40,000 characters.
- Risk and proof: Medium: some second copies were added after real failures. The gates also pin wording: 152 literals across 86 check files match the rulebook, 77 of them in the food section, though some are incidental. Prove with a full exam run before and after on the same questions.

### 79 tools, many of them the same action split by detail [MERGE]
- Where: index.ts, tool list from line 523; COACH_ACTIONS in _shared/offer-rules.ts
- Evidence: Sizes measured, merge judged by reading. Groups: today's session (shorten, readiness, rebuild, kind, train today) 13,550 characters; one day (move, rest, missed, activity instead) 7,851; one exercise (swap, remove, add, reorder, dose, ban) 11,707; one food in a meal (4 tools) 7,262; moving meals or calories (3) 5,565; standing settings (12) 19,425; taking a log off (4) 4,346; logging sets (3) 7,881; pause, restart, update, block (4) 5,221; memory (3) 5,972; shopping (4) 3,452; injuries (3) 4,754. That is 55 tools and 96,986 characters.
- Proposal: About 14 tools with a 'what' field replace those 55, leaving about 38 in total. Ban stays separate, and settings become two tools. The server turns each merged call back into today's card names, so the phone, the cards and the pain and GP holds do not change. Start with food in a meal and taking a log off.
- Risk and proof: Medium: fields that were required become optional, so the server must check them. The pain, GP and wording rules must be looked up on the translated name, never the merged one. Prove one family at a time with test:offer-rules, test:coach-actions, test:coach-parity and an exam run.

### The coach is taught an offer no tool can carry out: 'take a set off each lift for the next two weeks' [FIGHTS]
- Where: index.ts 2791 and the example at 3149-3154, against 3014 and 3381
- Evidence: Measured on the evaluated tool: the volume change takes a day, lighter or heavier, and today or to the end of the plan. No set count and no two weeks. Its rule says never name a number of sets, and rule 4b says never offer what no tool does.
- Proposal: Reword both examples to something a tool does ('Want me to make this week's sessions lighter?').
- Risk and proof: Very low. test:coach-tics uses a similar sentence as a sample reply and needs re-reading.

### The weather check rejects the correct answer [KEEP]
- Where: supabase/functions/chat-gemini/weather-check.ts
- Evidence: Measured: 5 fires on 811 replies, only 1 a real invented forecast. Two were 'I don't have live weather updates, so check a weather app', which is what the rulebook asks for. Two repeated the 35 degrees he had typed himself, because '35 degrees outside' is not read as a temperature.
- Proposal: Keep it. Teach it 'I don't have weather updates' and to accept any number he gave.
- Risk and proof: Low. Use these five real replies as the test cases.

### The 'already done today' check rejects true praise and correct lines [KEEP]
- Where: supabase/functions/chat-gemini/done-today-check.ts
- Evidence: Measured: 25 fires, the most of any send-back check, and 22 that nothing else caught. By my reading at least 7 are false, such as 'Crushed those PRs on the Low Row and Chin-Ups today' and 'your dinner puts back the energy from today's full body session'. Each costs a second model call and can end in a fixed sentence.
- Proposal: Flag only a sentence that tells him to do the lift. Let past-tense praise, log reading and food lines through.
- Risk and proof: Low to medium: it does catch real mistakes. Re-run on the same 25.

### The phone's safety-promise check replaces sentences that have nothing to do with food [FIGHTS]
- Where: src/lib/allergy-chat.ts withoutSafetyPromises, called in ChatAssistant.tsx around 8046
- Evidence: Measured: 6 fires. At least 3 were wrong: a shift-work reply ('the easiest way to guarantee you hit your workouts'), a reply about cost, and the honest 'it isn't a lab guarantee'. Each is replaced by an allergy line for anyone with an allergen setting.
- Proposal: Run it only on sentences about food or allergens, and leave a denied guarantee alone. This is allergen wording, so the lead reviews the change.
- Risk and proof: Safety path: narrow it only with cases where it binds. 'All totally safe' about sushi in pregnancy must still go.

### Three separate checks look for 'this food is safe or free of X', and one of them runs on both server and phone [MERGE]
- Where: _shared/allergen-free-claims.ts (server and phone), _shared/photo-safety.ts, src/lib/allergy-chat.ts
- Evidence: Measured with all three forced on over 811 replies: allergen-free 9, safety promises 8, photo 7. Only 2 were caught by both of the first two; alone they caught 6, 5 and 4. So all do real work, but they are three word lists for one idea. After the server's pass the phone's second allergen-free run found 0. The list also removes a correct warning: 'regular oats aren't guaranteed to be gluten-free'.
- Proposal: One file with one list and one honest line, used by both sides, keeping every phrase any of the three catches. Keep the food label check separate; it adds a line rather than removing a claim.
- Risk and proof: Safety path. Prove that every sentence caught today is still caught, plus the oats warning passing.

### The coach is told the gym sessions on class days are the lighter ones [OUT OF DATE]
- Where: index.ts 3402, against 3051
- Evidence: Read. His 20 Dec ruling puts heavy legs on hard class days. Line 3051 was updated, but line 3402 still says those sessions 'were deliberately made the lighter ones'. The coach can therefore describe his plan wrongly.
- Proposal: Fix line 3402: hard class days carry the heavy legs, easy class days the lighter session.
- Risk and proof: Very low.

### The rulebook says bodyweight-only people have a pull-up bar and a weighted bag [OUT OF DATE]
- Where: index.ts 2980
- Evidence: Measured on the evaluated text: the same tool's own field says 'no kit at all: no pull-up bar, no weighted bag', and the engine's bodyweight list holds bodyweight only. His 14 Nov ruling is that nothing starts ticked.
- Proposal: Delete that sentence. The tool already says it correctly.
- Risk and proof: Very low.

### Allergy facts in the rulebook no longer match the food list [OUT OF DATE]
- Where: index.ts 3359-3360
- Evidence: Measured: it says only ten foods carry celery, sesame, mustard, lupin or sulphite marks. There are now 35 of 482. It also says peanuts are filtered together with tree nuts, but they have been separate since his 15 Nov ruling.
- Proposal: Remove the counts and the food list, keep 'most foods with these are not marked', and correct the nut line. The lead signs off the wording.
- Risk and proof: Safety wording. Keep the caution, change only the wrong facts, and check them against the food list so they cannot go stale again.

### An example shows the coach swapping a lift for a sore knee without asking what kind of pain it is [FIGHTS]
- Where: index.ts 3166-3168, against 2714 and 2966
- Evidence: Read. For 'knee's a bit off' the example offers Leg Press or Goblet Squat at once. The rules say ask which kind of pain first, and his 15 Nov ruling keeps free-weight squats out for a listed knee. The code holds a card until he answers, but a plain reply like this one makes no card, so I found no check on it.
- Proposal: Change the example to the three-way pain question the app already uses.
- Risk and proof: Low, and it moves in the safe direction.

### 'I hate cottage cheese' is answered two ways [FIGHTS]
- Where: index.ts 3155-3156, against 3243
- Evidence: Read. The example says 'it's off your plans' straight away. The rule says 'I hate X' means record nothing, and the app asks 'just this meal, or never?' (his 14 Nov ruling).
- Proposal: Delete the example.
- Risk and proof: Very low.

### The rule for a stuck lift contradicts the newer one [OUT OF DATE]
- Where: index.ts 3423, against 3408
- Evidence: Read. The older line says suggest a deload week or a variation swap, or 'backing off 10%'. The newer one says offer one of the app's listed options only, never a percentage or another main lift. A code check then sends back an unasked main-lift swap, so the newer rule wins after a wasted round.
- Proposal: Delete the two older instructions.
- Risk and proof: Very low. test:grounded-advice covers the newer rule.

### The coach is told to send people to a screen for things it can do itself [FIGHTS]
- Where: index.ts 2995 and 3380, against 2991 and the rest of 3380
- Evidence: Read. Line 2995 says session length is changed on Profile and 'saying so is the honest answer', four lines after the tool that does it. Line 3380 names Profile for training days and Nutrition for logging food, though it has tools for both, and the same line ends by saying so for training days.
- Proposal: Delete the redirect in 2995 and the two examples in 3380.
- Risk and proof: Very low.

### Three tools for logging sets point at each other [MERGE]
- Where: index.ts, tools log_workout, log_workout_session, log_workout_set
- Evidence: Measured on the evaluated text: log_workout_set says prefer log_workout_session for several sets. That one says it is deprecated, use log_workout. The rulebook adds a paragraph on which to use, because log_workout cannot mark a warm-up or a drop set. Together 7,881 characters.
- Proposal: Let log_workout mark warm-up and drop sets, then retire the other two.
- Risk and proof: Medium: this writes to his history. Prove with test:chat-log-words, test:chat-log-date and warm-up and drop cases before retiring anything.

### One paragraph on where he trains today is pasted into five tools [DUPLICATE]
- Where: index.ts, WHERE_TODAY
- Evidence: Measured: 1,078 characters, 5 copies.
- Proposal: Keep one copy, on the workout-of-his-own tool, with a short pointer on the others. Saves about 4,000 characters and disappears if the today tools merge.
- Risk and proof: Medium: his 19 Dec ruling leaves this call to the coach, so the wording matters. Prove with the routing cases in a live exam run.

### Moving a session onto a busy day is still forbidden in three places [OUT OF DATE]
- Where: index.ts 3389, the propose_session_move description, src/lib/session-move.ts
- Evidence: Read. All three say a day with a session cannot take a second. His 28 Nov ruling allows two with a warning. The builder on docs/plans/chat-freedom.md already has the code half.
- Proposal: Make sure the same change updates the rulebook line and the tool description, or the coach will keep saying no.
- Risk and proof: None beyond that builder's work.

### The [ACTION: ...] tags do nothing [DEAD]
- Where: index.ts 3079-3080; src/lib/reply-text.ts; voice-pass.ts 184
- Evidence: Searched: no code in src acts on either tag. The app only strips them, and the edit pass is told to preserve them.
- Proposal: Delete the instruction. Keep the stripping, for old messages.
- Risk and proof: Very low.

### The rulebook's map of the app is long and already out of date [OUT OF DATE]
- Where: index.ts 2804-2823 (12,334 characters)
- Evidence: Measured against Profile's rows: Heart-rate zones and Water are missing from the map. The section repeats the timer, price and directions rules, and the app itself answers 'open X' before the coach sees it.
- Proposal: Cut to one line a tab plus a Profile list generated from the real rows, about 4,000 characters.
- Risk and proof: Low. test:chat-app-reality reads this section and must read the generated list.

### Style rules repeated across sections [DUPLICATE]
- Where: index.ts sections 0, 1, 1b-i, 1b-ii, 1a, 1b, 3 and 4
- Evidence: Measured lines per rule: a question is not a command 22; it is only a card until he taps 18; never state calories yourself 13; no filler closers 12; one question 11; no directions to a screen 7. The edit pass and the code checks also enforce several of these.
- Proposal: State each once. Sections 0 to 1b-ii, about 23,700 characters, could be about 9,000 with six examples.
- Risk and proof: Medium: this is the coach's voice. Prove with the exam's voice, warm and asks marks, run twice to know the normal spread.

### Older code checks repeated on the phone [DUPLICATE]
- Where: ChatAssistant.tsx around 9084-9110 (plan claim, today's facts)
- Evidence: Read: the same functions the server runs. The phone copy exists only for the gap between a phone release and a coach deploy, and it cannot ask again, so it goes straight to a fixed sentence. I did not count how often it fires.
- Proposal: Remove both once automatic coach deploys are confirmed working. Keep the food and allergy checks.
- Risk and proof: Low after that, real before it. Log the phone copy for two weeks and remove it at zero.

### Nine send-back checks share one retry, so a fix for one can fail another and end in a fixed sentence [MERGE]
- Where: supabase/functions/chat-gemini/tool-reply.ts resolvePlainReply
- Evidence: Read. A reply is refused for the first problem only, gets one retry told only that problem, and any other problem on the retry gives the fixed line. Each added check makes canned replies more likely. The main-lift swap check even borrows the rep-scheme paragraph as its last resort.
- Proposal: Tell the retry every problem at once. Where the fault is one sentence, remove the sentence instead of replacing the reply. Hand this to the chat-freedom builder.
- Risk and proof: Medium: medical and pregnancy lines must keep their own last resort.

### Medical scope, GP hold, pregnancy eating, plan claim, tool leak and unlogged past lifts [KEEP]
- Where: medical-scope.ts, gp-hold-scope.ts, pregnancy-eating.ts, _shared/plan-claim.ts, tool-leak.ts, past-performance.ts
- Evidence: Measured: medical scope fired on 55 real replies and was alone on 46, including named diagnoses and 'exercise in pregnancy is safe'. Past lifts did not fire on the real replies but caught its own test sentences alone, so that is no evidence against it. GP hold did not bind here because no reply came from a held person.
- Proposal: Leave them alone. Section 1c can point at the six things a coach never does once instead of restating them.
- Risk and proof: High if touched.

## rulebook

The written rules are mostly a diary. CLAUDE.md is about 415,000 characters (roughly 104,000 tokens, loaded by every session), and several lines that are now wrong still sit beside the rulings that replaced them. One of them is in the coach's own instructions: it says the app has no health screening, but it has had one since 25 Dec.


Measured:
- CLAUDE.md: 414,382 characters, 4,690 lines. The "What the app must have" list is 319k (77%) and the lessons about checks are 61k (15%).
- In CLAUDE.md: 517 dated mentions, about 90 "needs ... deploy" notes, 32 "CORRECTED" notes, and about 800 references to check names.
- package.json: 958 check scripts (628 test:, 330 verify:). 128 names have both a test: and a verify:.
- Heuristic text scan of scripts/test-*.ts: 597 files mention a source path or read a file. 445 have at least one assertion whose literal looks like source code, 170 have ten or more, about 5,000 such assertions in all. This is an upper-bound signal, not a count of brittle checks.
- 162 test files mention the coach's server files and 205 mention ChatAssistant.
- Coach-only tools: 3, where CLAUDE.md says 2.

Classes below: 1 safety wording out of date, then OUT OF DATE, FIGHTS, DUPLICATE and MERGE items.


### The coach's instructions say 'THERE IS NO HEALTH QUESTIONNAIRE AND NO MEDICAL SCREENING... the app never clears anyone to train' and 'say the app does not do one'. His 25 Dec ruling added a health check to setup, with a GP hold and a 'My GP says I'm fine' clearance on Profile. VISION.md and one check still enforce the old position. [OUT OF DATE (safety and medical wording; needs his approval to reword)]
- Where: supabase/functions/chat-gemini/index.ts:2819; supabase/functions/_shared/coach-rules.ts:34; VISION.md:143; scripts/test-coach-first-timer-note.ts
- Evidence: READ and grepped. The sentence is in both prompt copies. The same file holds gp_hold code and the why-sheet has a health-check line. ProfileScreen has a 'Health check' row. The prompt itself names no health check.
- Proposal: Reword to describe the health check as it is. Update VISION's 'no health questionnaire' paragraph to his 25 Dec ruling, and re-anchor the first-timer check. Do this first.
- Risk and proof: Medical band, so the words are his. Do not loosen the GP hold code.

### Reminder limits are stated four ways. 4 Nov 'up to 3, 3h apart', 6 Nov 'Light 1 / Normal 3 / Lots 5', 7 Nov 'daily hello' and 'his setting caps chat and phone', and 22 Dec 'at most one before, one after and three others in 7 days; Lots gone; No daily hello; one unanswered stops the rest'. 22 Dec stands. [OUT OF DATE]
- Where: CLAUDE.md Promise 3 and Across all three; 13 Nov rhythm lines
- Evidence: Grep: coach-decide.ts has OTHERS_PER_WEEK = 3; 'lots' survives only as an input type in coach-reach-out.ts; the boot driver asserts the message is not the old hello.
- Proposal: Keep only the 22 Dec block plus the later-compatible parts (comeback at day 3, door open at 14, Saturday review and Sunday plan if still in coach-decide). Move the rest to history.
- Risk and proof: A session following an old line could rebuild the hello or the 5-a-day cap.

### The written exceptions list, which CLAUDE.md calls checked, says a cross-day meal move and rebuilding today's session are on neither surface. Both shipped (16 and 29-30 Sep). It and CLAUDE.md also say session feel is chat-only and 'not collected by a button', but 18 Nov added the 1-10 buttons on the summary. CLAUDE.md says two coach-only exceptions; there are three rows. [OUT OF DATE]
- Where: docs/coach-screen-parity.md (row at line 106, tail section 'Deliberately on neither surface'); CLAUDE.md Promise 2
- Evidence: Grepped: 3 EXCEPTION rows and 3 'coach only' rows in coach-actions.md. The stale tail section was read. The file itself notes nothing in the sweep reads that section.
- Proposal: Delete the two stale bullets and the measured-on-14-Sep narrative. Fold the screen counterpart and exception reason into COACH_ACTIONS so docs/coach-actions.md is the one generated list. That is a MERGE of two docs into one.
- Risk and proof: Low. coach-parity reads the md table, so it has to be moved to read the list.

### 'Heavy on class days' is marked NOT BUILT in CLAUDE.md but is built. [OUT OF DATE]
- Where: CLAUDE.md 'His ruling of 20 Dec 2026, sport classes'
- Evidence: Grep: src/lib/hard-days.ts:301 and placeLegDaysForHardSport; exercise-plan.ts:7877; a why-sheet line at app-decisions.ts:494.
- Proposal: State it as built. The 6 Sep 'lighter on class days' rule now applies to easy classes only.
- Risk and proof: A builder could build it a second time.

### Pending rulings live only in BACKLOG (3.7 MB). They include setup down to about 7 steps (which reverses his 11 Nov 'usual meals stay in setup' and narrows the 14 Nov 'Light trim'), the Allergy card in setup, the 'Where today?' switch and the setup redesign. CLAUDE.md still presents the older setup rulings as current. [OUT OF DATE]
- Where: BACKLOG.md:1140-1144 against CLAUDE.md 11 and 14 Nov setup rulings
- Evidence: Read the BACKLOG entries. CLAUDE.md carries only 'sex before injuries' of that set. Builds after 21 Dec were not exhaustively checked.
- Proposal: Give the new CLAUDE.md a short 'Ruled, not built' list.
- Risk and proof: A future session defends a reversed ruling.

### The playbook conflicts with later or other rulings. 'A missed session: offer to move it' against 22 Dec 'one session is stated; only a pattern makes an offer'. 'Two sessions missed... want a 20-minute version' against the 13 Nov comeback message saying no word of what was missed. [FIGHTS]
- Where: docs/PLAYBOOK.md sections 4 and 6
- Evidence: Read both. CLAUDE.md says a specific ruling beats the playbook, so 22 Dec and 13 Nov win on unprompted messages.
- Proposal: Add one line to the playbook saying these apply when he opens the chat or the screen, not to unprompted messages. Confirm that with him.
- Risk and proof: His own words on both sides, so ask him if the reading is unclear.

### The playbook (and the top of CLAUDE.md) says a bad food day gets one kind line and one tip for tomorrow, replacing the 11 Dec silence. I found no trace of it being built. [OUT OF DATE (unbuilt ruling stated as behaviour)]
- Where: docs/PLAYBOOK.md section 5; CLAUDE.md 'The playbook'
- Evidence: Grep of the coach prompt, coach-says, coach-findings and BACKLOG found no food version. Only the training 'bad day is a smaller yes'. A differently worded build could be missed.
- Proposal: Verify with one seeded run of the coach findings, then list it under 'Ruled, not built'.
- Risk and proof: Low.

### Reversed pairs still written out in full, newer one standing. Streak pill '12 in a row' (17 Oct) to weeks on plan (13 Nov). Apply cards (24 Sep) to text with small buttons (20 Oct). Block-start offer (10 Oct) to the build-up ramp for main lifts (12 Dec), then the offer retired (19 Dec). 'Offer it first' to 'update automatically' (17 Dec), then ask when clearly too easy (19 Dec). Daily one notification to up to 3 to the 22 Dec limits. [DUPLICATE]
- Where: CLAUDE.md, several dated sections
- Evidence: Read; each later entry says it replaces or reverses the earlier one.
- Proposal: Write each topic once with the standing rule. Move the superseded text to docs/history.
- Risk and proof: Dropping a surviving half of a partly reversed ruling. Keep a ledger mapping every old quote to its new home or 'superseded by'.

### More reversed or narrowed pairs, newer standing. A day never holds two sessions (8 Sep) to allow with a warning (28 Nov). Searchable, log-only (3 Nov) to machines swappable (4 Nov) to near-copies may be added (28 Nov). Show everything, warn me (13 Sep) to injuries and bans greyed out (28 Nov). Tick off warm-ups (7 Sep) to a box per set (17 Sep). Stop serving rings on Nutrition (17 Oct) to one circle of rings (11 Nov). Light themes removed (27 Nov) to 26 light and dark themes (19 Dec). End with one question (15 Sep) to only when it matters (24 Sep). Coach voice 'attention not praise' to warm coach (6 Nov) to training partner (25 Nov). Name 'Trainer' (1 Nov) to 'Personal TrAIner' (20 Nov). [DUPLICATE]
- Where: CLAUDE.md
- Evidence: Read.
- Proposal: Same consolidation as above.
- Risk and proof: '81 theme x accent pairs' and similar numbers go stale. Drop measured figures from rules.

### The coaching rulebook approval of 11 Dec has two separate sections with the same heading, and the calorie, protein and on-target bands are described in three places (18 Oct bands, 'REPLACED 11 Dec', 11 Dec grading). [MERGE]
- Where: CLAUDE.md two '### His rulings of 11 Dec 2026, the coaching rulebook' sections; 9 Oct section
- Evidence: Read the headings.
- Proposal: One 'Food grading' rule and one 'Load and session' rule.
- Risk and proof: Low.

### Pregnancy, injury and health rules are spread over many dated entries (14, 15, 21, 22 Nov, 4 Dec, 11 Dec, B5/B5c/B5d, 25-27 Dec), with widenings such as 'no due date means assume late'. Several say 'calories and food untouched', which 15 Nov replaced. [MERGE]
- Where: CLAUDE.md
- Evidence: Read.
- Proposal: One docs/safety.md holding the current hard stops (pain triage, injuries and bans, load ceilings, pregnancy, health ticks, GP hold, allergens), linked from the short CLAUDE.md. Change no code.
- Risk and proof: High if a clause is lost. Have a second reader diff clause by clause before deleting. Do not remove any safety rule or its checks.

### CLAUDE.md's description of itself and the code is stale. It gives ChatAssistant as about 4.6k lines (it is 12,837), exercise-plan about 7k (12,995), App.tsx 2.7k (4,989) and the coach file 3.4k (6,652). It says a full sweep is about an hour and 'everything else runs in seconds', with 330 browser checks now. [OUT OF DATE]
- Where: CLAUDE.md 'Where things are' and 'What a full sweep costs'
- Evidence: wc -l and a count of package.json scripts. Sweep time was not measured.
- Proposal: Delete line counts. Time one sweep and state it once.
- Risk and proof: None.

### Process rules that cost time on every change: every new check must be mutation-tested; anything visible needs a real-browser driver; a full sweep before every merge; CSCS answers in each report; a BACKLOG entry plus a commit record plus CLAUDE.md for rulings. Each new entry in CLAUDE.md then raises the cost of every later session. The instruction 'report back before building' also sits beside 'the lead decides and keeps iterating' (11 Dec). [MERGE]
- Where: CLAUDE.md Gates, What finished means, Asking
- Evidence: Read. Time cost not measured.
- Proposal: Keep the protective rules (safety plan first, mutation test for safety checks, browser check for visible changes, sweep before merge, deploy and migration approval). Make mutation testing required for safety and money paths only. Stop recording build narrative in CLAUDE.md. The mutation change is his or the lead's call.
- Risk and proof: Less mutation testing lets weak checks in.

### About 60,000 characters of war stories on writing checks. [MERGE]
- Where: CLAUDE.md 'Gates'
- Evidence: Measured size 60,977 characters. Many points repeat (checks ran, mutation did not apply, fixtures, detectors).
- Proposal: Move to docs/testing-lessons.md and keep about ten one-line rules.
- Risk and proof: Low. Read on demand when writing a check.

### Checks: 958 scripts, many asserting source text. test-watch-app has about 398 code-literal matches; calibration-ramp 92, session-review 84, coach-promises 69, ease-off-guards 64. These fail on refactors and can pass on dead code, as CLAUDE.md itself records. One guards a superseded position (the first-timer check above). Coach wording is pinned by several gates at once. [MERGE]
- Where: package.json, scripts/test-*.ts
- Evidence: Heuristic text scan. I ran no gate and no mutation, so I call no check dead. I did not measure how many pin the same property or how many guard removed features beyond the one example.
- Proposal: Do not mass-delete. (1) Per area, a mutation run finds checks that never fail alone. (2) Replace source-literal pins with behaviour calls, starting with watch-app. (3) Run one build of the browser harness for all verify: scripts instead of one vite build each.
- Risk and proof: Some source pins are the only guard for Android code that cannot run here, and many for the edge function.

### Proposed shape. CLAUDE.md of about 25-30k characters, down from 414k (about 93% smaller): who he is; how to work, ask, report, deploy and use the database; hard safety stops in brief; current product rules by area, one line each with its ruling date and doc link; 'Ruled, not built'; where things are; ten testing rules. Then docs/rulings/{plan,food,coach,safety,screens,watch}.md hold every standing ruling with his quote; docs/history.md holds superseded text and measurements; docs/testing-lessons.md holds the war stories. PLAYBOOK stays. [MERGE]
- Where: CLAUDE.md and docs/
- Evidence: Sizes measured. The target size is my estimate.
- Proposal: Do it as one docs-only change with a ledger listing every quoted ruling and its destination, checked by script (every quoted string in the old file appears somewhere in docs/) and by a second reader. Move rulings, never drop them. Around 58 gates or scripts may read docs, so grep for CLAUDE.md readers before moving text.
- Risk and proof: A standing ruling lost in the move, or a session not opening the area file. The ledger check guards the first.
