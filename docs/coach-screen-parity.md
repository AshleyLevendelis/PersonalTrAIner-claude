# What the coach can do, what the screen can do, and where they differ

Ashley's second promise: *"everything that can be done within the app is able to
be done by the user or by asking the ai chat."* This file is the written record
that promise is checked against — CLAUDE.md's rule 4 says parity is checked both
ways *against the written exceptions list once it exists*, and that **until it
exists, every one-sided capability counts as a gap**. This is that list.

`test:coach-parity` reads this file. A coach tool that is not in the table below
fails the check, so a new tool cannot be added without someone deciding what its
screen counterpart is. A row claiming a tool that does not exist fails too.

**Measured 14 Sep 2026.** Method: the tool list is read from
`supabase/functions/chat-gemini/index.ts`; each screen counterpart was found by
following the control that performs the same change. Marks are facts about that
day, not promises — re-measure before relying on one, and correct it here when
it is wrong.

## Every coach tool, and the control that does the same thing

`SCREEN` = a control exists that makes the same change.
`EXCEPTION` = deliberately coach-only, with the reason on the row.

| Tool | Screen counterpart | Notes |
|---|---|---|
| `add_day_to_grocery_list` | SCREEN | Nutrition → the day strip → a day → "Add Monday to the shopping list", since 27 Sep 2026. Both call the same store function, which recomputes the list for the days it covers plus the new one, so a day is never counted twice. Both have Undo, through the same recompute the other way. Upcoming days only on both: today's meals come from the list's own Rebuild. |
| `add_to_grocery_list` | SCREEN | Tools → Grocery list, the add row. |
| `ban_exercise` | SCREEN | The exercise row's menu. Wired to chat 14 Sep 2026; it was the last screen-only capability. |
| `check_off_grocery_item` | SCREEN | Tapping an item on the grocery list. |
| `remove_from_grocery_list` | SCREEN | Swiping or deleting an item on the grocery list (and its Undo). |
| `log_meal` | SCREEN | Nutrition → the meal's log control, and since 4 Dec 2026 (batch 1) the round + on "Today's meals" → "Log food or a drink": search the food list, an amount in the food's own units, the meal it goes under, or "It's not listed" with his own numbers. Same meal ledger (an extra under the meal he picks); the pencil on an extra changes or removes it, with Undo. |
| `log_steps` | SCREEN | Home → Today so far. |
| `log_water` | SCREEN | Nutrition → "+ Water" → the water sheet (since 4 Dec 2026, batch 1; Home has logged no water since 17 Oct 2026): any amount in ml, cups, glasses or UK fl oz, today's list with a remove on each and an Undo for the last few, and the daily target. The target is the coach's too, `propose_water_target` (below). |
| `log_weight` | SCREEN | Home → the weigh-in row. |
| `log_workout` | SCREEN | Exercise → the set grid. |
| `log_workout_session` | SCREEN | Exercise → finish session. |
| `log_workout_set` | SCREEN | Exercise → the set grid's tick. |
| `move_logged_sets` | SCREEN | Exercise → a logged exercise's ⋮ → "Logged the wrong exercise?" (the same planner, move-logged-sets.ts). |
| `propose_concurrent_activity` | SCREEN | Profile → other sports. |
| `propose_custom_meal` | EXCEPTION | Coach-only FOR A NAMED DAY. NARROWED AGAIN 11 Nov 2026 (his "My usual meals first"): the screen can now add a meal he describes (a name, which meal, its foods with amounts) to that meal's options, on Profile → Foods you like → My meals, through this tool's own builder and `propose_meal_addition`'s, so it is checked by the same code; it can then be chosen for a day from the meal's swap list. What stays coach-only is doing both in one step, "make this my lunch today", and (11 Nov 2026) a meal SOMEBODY ELSE COOKS: with `cooked_for_me` the coach supplies ordinary portions and the app keeps it as an ESTIMATE for that one day, never one of his options and never shopped for (`meals-elsewhere.ts`); the screen has no form for that. NARROWED 14 Sep 2026: the "no free-text entry" half of this reason is gone — the food search built for `propose_meal_food_add` could serve here too. What is left is the real reason: a custom meal is an open-ended list of foods AND a dish name AND a decision about what the rest of the day does around it, which is a screen someone has to design, not a control to bolt onto a row. |
| `propose_equipment_adaptation` | SCREEN | Profile → Equipment. |
| `propose_kit_change` | SCREEN | Profile → Equipment → "What you have", the ticks, since 11 Oct 2026 (Ashley's 9 Oct ruling, "Remember what they say"). **By construction, the `meal-refit` pattern**: App builds one kit controller (kit-change.ts `plan` / `apply`) and hands the same object to the ticks and to the coach, so the same change is priced against the same plan and saved by one function on both. Both show what changes on the plan before anything is saved. The coach's card is refused before it is built when the kit is not in her own words (`kitStatementInUserWords`). Distinct from `propose_equipment_adaptation`, which is a trip and reverts on its own; this is the kit she owns. |
| `propose_exercise_add` | SCREEN | The session's "Add an exercise" row. Both surfaces since 13 Sep 2026. |
| `propose_exercise_dose` | SCREEN | The exercise row's ⋮ → change sets, reps or weight (Builder A, advise-then-allow item 12). The coach's card (28 Nov 2026, Builder E) runs the screen's own `changeExerciseDose` / `changeExerciseWeight`: the same advice, the same hard stops (the load ceilings, the pregnancy rules), Just today or Whole block. |
| `propose_meals_elsewhere` | SCREEN | Profile → Food → Meals & shopping → "Meals cooked for me". The coach's card (28 Nov 2026, Builder E, advise-then-allow item 1) is planned and applied through `makeMealsElsewhereController` over App's save, which calls the same `saveMealsElsewhere` Profile's section calls directly (Profile does not use the controller); Undo only while the days are as the card left them. |
| `propose_freestyle_day` | SCREEN | Nutrition's "Freestyle this day" / "Back to the plan". The coach's card runs Builder D's `planFreestyle` over the same `FreestyleController` the screen uses; Undo is its opposite call. |
| `propose_cardio_days` | SCREEN | Profile → Goal → "Cardio days". The card leads with `detectPlanInvalidation`'s own words for the same change and lists `describeRebuild` off a seeded trial, as Profile's rebuild offer does; Apply confirms that seed (`executeCardioDays`, the running goal's road: rebuild first, write second), and Undo puts the weeks and the count back. |
| `propose_enjoyed_training` | SCREEN | Profile → Training → "Training you enjoy" (four taps, any of them; also asked once in setup). Every type is read from HIS words (`coach-routes/enjoyed-training.ts`), the card leads with `detectPlanInvalidation`'s own words for the same change and lists `describeRebuild` off a seeded trial; Apply confirms that seed (`executeEnjoyedTraining`, the cardio days' road), and Undo puts the weeks and the picks back. |
| `propose_macro_split` | SCREEN | Nutrition → "How your targets are set" presets. Builder D's `planMacroSplit`; Apply and Undo are App's `handleMacroSplitChange`, the card's own save; Undo only while his split is still the one the card set. Presets only; exact grams stay on the screen's slider. |
| `propose_water_target` | SCREEN | Nutrition → "Targets & plan settings" → Water target, Edit, and the water sheet's target −/+ ("+ Water", N1's batch 1); one range, 1-6 litres, for all three. The amount is read from his words (`planWaterTarget`); Apply is water-store's `setWaterTargetMl`, the screen's own save; Undo only while the target is still the one the card set. |
| `propose_profile_answer` | SCREEN | Profile → the row for that answer (Body & goals → Goal: experience; Body & goals → Daily activity: activity level, step target; Training → Style & recovery: recovery, conditioning; Food → Meals & shopping: meals a day, snacks, cooking time, cuisines, breakfast). The value is read from his words against Profile's own options (`planProfileAnswer`); Apply is Profile's save (`updateProfileField`) with the same rebuild offer Profile gives for experience, recovery and conditioning; Undo only while the answer is still the one the card set. |
| `propose_exercise_remove` | SCREEN | The exercise row's menu. Both surfaces ask why first since 15 Sep 2026, with the same four answers. |
| `propose_train_today` | SCREEN | The rest day card's "Train anyway" (borrow another day's session, today only). Both surfaces since 28 Nov 2026, his ruling "the app should be able to do whatever I ask it but give reasons or advise around it": the coach's card borrows through the same store and carries the advice the screen does not. |
| `propose_lift_effort` | SCREEN | Exercise → a lift, once its sets are in → Too easy / About right / Too hard (his 11 Nov 2026 "One tap per lift"). The coach's card (Builder D's route, wired 28 Nov 2026) writes the same answer on the same set (the lift's last working set, as logged) through the same facade, so the next weight hears it either way. Today only, as the screen asks it. |
| `propose_own_workout` | SCREEN | Exercise → a day → "Start a workout" (Empty or one of "My workouts") and "Plan a workout" for a day ahead (his 25 Nov 2026 own-workout requests, "Both"). The coach's card (advise-then-allow fix 13, 28 Nov 2026) writes through the same store functions (`saveOwnWorkout`, `saveOwnPlan`, `workoutFromPlan`), so Exercise shows what the chat made; it starts one now or saves one for a day. Logging one AFTER the fact as its own workout is screen-only for now (the screen's save lives in its sheet); the coach logs what he did on that day with `log_workout`. |
| `propose_session_delete` | SCREEN | Session history's ⋮, Delete session (it asks first, then an Undo line), the same delete and Undo (`session-delete.ts`). Since 29 Nov 2026, his ruling "Delete, with Undo". |
| `propose_log_remove` | SCREEN | Nutrition → a meal row's circle (a tap on a ticked circle takes the log off, with an Undo) and the water entry's Undo. What comes off is read from his words and today's own log (`decideLogRemove`); Apply is the circle's own `voidMealEvents` or water-store's `deleteLog`; Undo logs the same contents again. Today only. |
| `propose_set_delete` | SCREEN | Exercise → a logged set's delete on today's grid (two taps). The set is read from his words and today's own log (`decideSetDelete`), one set or he is asked which; Apply is the grid's own `deleteSet`; Undo writes the same row back while no set has taken its place. Today only, as the screen. |
| `propose_cardio_remove` | SCREEN | A logged activity's row (Remove, then an Undo line), on Exercise's Additional work and the rest day card. Since 27 Nov 2026. |
| `propose_exercise_reorder` | SCREEN | The exercise row's menu. |
| `propose_exercise_swap` | SCREEN | "Swap exercise" on the row. Both surfaces ask why first since 15 Sep 2026 — a different four, because a swap and a removal have different reasons. |
| `propose_injury_adaptation` | SCREEN | Profile → Injuries. |
| `propose_injury_as_lasting` | SCREEN | Profile → Injuries. |
| `propose_injury_recovered` | SCREEN | Profile → Injuries. |
| `propose_meal_addition` | EXCEPTION | Coach-only for a dish he only NAMES (a meal he lists the foods of has a screen route since 11 Nov 2026: see `propose_custom_meal`). Asking for a dish BY NAME and having the app work out its ingredients is a model call, not a lookup — there is no list of dishes to search the way there is a list of foods. The screen offers the verified pool and "find more options" instead. |
| `propose_meal_food_add` | SCREEN | The meal row's "Add food" control, since 14 Sep 2026. The old exception said this needed free-text entry the screen does not have. That reason was too strong: the foods the app can cost are a KNOWN LIST, so the screen SEARCHES it — strictly more honest than free text, because a food that cannot be costed is never offered rather than typed and then refused. |
| `propose_meal_food_remove` | SCREEN | The food row's menu, since 12 Sep 2026. |
| `propose_meal_food_replace` | SCREEN | The food row's menu, since 12 Sep 2026. |
| `propose_meal_food_resize` | SCREEN | The food row's menu, since 12 Sep 2026. |
| the health check and how often they train now | SCREEN ONLY, by decision, since 27 Dec 2026 | Profile → Body & goals → "Health check" and "Training now", and setup's own screen. The coach never records either: a symptom is his own tap. When he says his GP is happy, the app offers a card that is the SAME tap as Exercise's "My GP says I'm fine to train" (`propose_gp_clear`, app-raised, no coach tool). |
| a food or meal they like | BOTH, since 27 Sep 2026 | Profile → Nutrition → "Foods and meals I like" (add and remove), and the coach's `record_fact` with polarity like. One list of `user_facts` rows, so the two cannot drift. Until then only the coach could ADD a like; the screen could edit or delete one it had recorded. Hearted meals are listed beside it and count as likes too. |
| favourite a meal | BOTH, since 19 Sep 2026 | The coach has written `favorite_meals` since July and the screen could not add to it — the coach knew your favourites and the Nutrition tab had no way to name one. A heart on the meal row now marks it, through the same `markFavourite` the coach calls, so the two cannot drift. A favourite survives a regenerate, like a meal asked for by name. |
| `propose_meal_move` | SCREEN | The meal row's Move control, since 14 Sep 2026. Same day only on BOTH surfaces alike. CORRECTED 27 Sep 2026: the reason written here was that no screen renders another day's meals, and the day strip now does. Moving a meal BETWEEN days is still built on neither surface; changing an upcoming day's meal is a swap with that day's date, on both. |
| `propose_meal_day_move` | SCREEN | The meal row's Move control → "Swap it with another day's dinner" → a day, since 29 Sep 2026, on today and on every day of the strip. Ashley's ruling that day, from three options: **they swap places** (Monday's dinner goes to Wednesday and Wednesday's comes to Monday), over a fresh dinner for the emptied day and over the same dish on both. **By construction, the `meal-refit` pattern**: one controller from `useMealDays` (`plan`, `confirm`) is handed to the Nutrition tab's Move sheet and to the coach, so the coach cannot offer a swap the sheet would refuse. The card is read off a TRIAL of the week the screen serves, and says before the tap which OTHER meals change (a lunch that is last night's dinner follows it), any day the move took off target, and whether the shopping list needs rebuilding. Refused in plain words: a day outside today plus six, the same dish on both days, a leftover lunch, and a meal already logged as eaten today. The confirm re-plans and writes only if both days still hold what the card named; both picks or neither. **Since 30 Sep 2026, on BOTH surfaces alike: a DIFFERENT meal on the other day** (Monday's dinner with Wednesday's lunch; the sheet's second row of meal chips after a day is chosen, the tool's `to_meal_slot`): they swap places and each is resized to fit the meal it lands in, both new sizes on the card, the resized copies held until the strip ends so no other day moves. **And an Undo on both**, the same function: the sheet's button beside the note, the coach receipt's Undo. It puts back only when both days still hold what the swap wrote, says so and touches nothing when they do not, and leaves a meal of today's that she has since logged as eaten alone. |
| `propose_meal_rebalance` | SCREEN | The meal row's Move control → "Or move some of its calories to…" → a meal → an amount, since 20 Oct 2026, on today and every day of the strip. Ashley's ruling that day (live test of 19 Oct, "move some of lunch's calories to dinner" answered with "tell me which"): **ask how much first**, with buttons, then both new sizes before the tap. **By construction, the `meal-refit` pattern**: one controller from `useMealDays` (`dayMove.rebalance`: `plan`, `confirm`, `undo`) is handed to the Move sheet and to the coach, so the question, the amounts offered (100 / 200 / 300, only what the meals can take), the card and the write are one function on both. The same two dishes, one made smaller and one bigger, as resized copies pinned to that date (the day swap's two-pick write, both or neither); the card is read off a trial and names each meal's kcal and protein before and after, the day's total, and anything else that changes. Bounds: the smaller meal keeps at least half, the bigger at most doubles; asked for more, the most that fits, said. Undo on both. A meal logged as eaten today stays as eaten. |
| `propose_eating_out` | SCREEN | The meal sheet on Nutrition → "Eating out" → Light / Normal / Big night, since 12 Nov 2026, on today and every day of the strip. His request that day ("build it, start with out for dinner") and his ruling from three options, **"Ask: light/normal/big"**: the APP asks how big a night it is, on both surfaces (the coach's card is built only when his own words say the size, else the app replies with the question and the three as buttons). **By construction, the `meal-refit` pattern**: one controller from `useMealDays` (`eatingOut`: `mark`, `clear`) is handed to the meal sheet and to the coach, so the estimate, the refusals and the write are one function on both. The meal stays in the day as an estimate (a one-day option tagged cooked elsewhere: never shopped for, never resized, never moved), and the rest of the day fits around it. Undo on both; the row's "Not eating out" puts it back. What he will ORDER is still `propose_custom_meal` with `cooked_for_me`. |
| `propose_meal_refit` | SCREEN | Nutrition → the "Resize them" offer above the meal list, since 17 Sep 2026. Ashley's two rulings that day: tell her and offer to refit, and stay quiet until the drift is real. **The strongest parity row in this table, and by construction rather than by inspection**: App computes the verdict ONCE and hands the same object to the Nutrition tab and to the coach, and both confirm through one function. The coach cannot offer a resize the screen would not offer, cannot state a number the screen would not state, and cannot write by a different path — there is one answer and one write, read twice. |
| `propose_fat_loss_change` | SCREEN | Nutrition → the one-line fat-loss offer above the meal list (Trim / Aim for N steps / Take the break / Add back, and Not now), since 11 Dec 2026 (the coaching rulebook's rank 10, N18). **By construction, the `meal-refit` pattern**: App reads the weight trend ONCE (`readFatLossTrend`), hands the same reading to the tab and to the coach, and both apply and undo through one controller (`fatLossController`), so the coach cannot offer a trim, a step target or a break the screen would not, or state a number it did not give. The coach's server refuses it on a turn about health or eating very little (`fat-loss-silence.ts`) and is not given the reading there. |
| `propose_meal_top_up` | SCREEN | Nutrition → the "Get more options" offer above the meal list, since 28 Sep 2026 (Ashley: "Button, keep today"); the coach's card since 29 Sep 2026, when she asked for the coach's half. **By construction, the `meal-refit` pattern**: App works out which meals are short ONCE (short of seven servable options, or since 30 Sep 2026 with fewer than three that fit today's numbers: one `TopUpPlan`), hands the same answer to the tab and to the coach, and both confirm through one function (`runMealTopUpNow`), so the coach cannot top up something the button would refuse, and both keep today and every day on the shopping list exactly as they were. The card states the day the new meals start before the tap, off the same strict read of the list; a list it cannot read is a refusal, not a guess. **A complaint is not an ask**: "it's the same dinners" gets a reply and an offer, and the card comes on her yes (her 24 Sep "a coach wouldn't send a card"). Distinct from the per-meal "find new ones" offer, which stays: it fires when she has run out of swaps for a meal she is choosing TODAY, where holding today would defeat it. |
| `propose_plan_pause` | SCREEN | Profile → "Pause my plan" / "Resume my plan" at the foot of the page, and Exercise → today's card → "Resume my plan" while paused, since 14 Nov 2026 (his ruling "Add a pause"). **By construction**: both confirm through App's one `handlePlanPause`, and the coach's card is refused when it would change nothing (already paused, or not paused to resume). |
| `propose_plan_restart` | SCREEN | Exercise → today's card → "Start again from week 1" in the coming-back-after-a-break notice, since 8 Oct 2026. Ashley's ruling that day, from three options: after a very long break (twelve weeks or more since the last working session) OFFER to start the plan again from week 1 with a calibration week, one tap, never automatic. **By construction**: the break is measured once by the same function on both surfaces (`getLastWorkingSessionDate` → `layoffStatus`), both decide whether it is still on offer with `restartStillOffered` (only in that band, and only while the plan began on or before the last session, so a plan already restarted is never offered again), and both confirm through App's one `handleRestartPlan`, which builds the plan with `buildRestartedPlan`. After a shorter break the coach's card is refused with the reason, as the screen simply does not offer it. |
| `propose_block_decision` | SCREEN | Exercise → the smarter-blocks card (what the app saw, the one change, its two buttons: Repeat / Move on for a block that went badly), drawn only when the app's own reading of his block or week finds something to offer. His ruling 15 Dec 2026, "Offer, one tap". **By construction**: App builds ONE controller (`makeSmartBlockController`, smart-blocks-controller.ts) and hands the same object to the Exercise card and the coach; both plan, confirm, decline and undo through it, so the card's words are the same trial and Apply re-works the offer at the tap. Nothing to offer is said so and no card is built. |
| `propose_readiness_lighter` | SCREEN | Exercise → the readiness check-in (one line and three buttons under Start session: Good, A bit flat, Something hurts), drawn only when the app sees signs he may be run down, before today's session starts; "A bit flat" brings the offer of a lighter session (Make it lighter / Keep it as planned) and one line with Undo. His ruling 15 Dec 2026, "When signs look off", one tap since 24 Dec 2026. **By construction**: App builds ONE controller (`makeReadinessController`, readiness-controller.ts) and hands the same object to the Exercise card and the coach; the chat's card is read off HIS OWN message, with today's tap, by the same decision (`readinessDecision`) and applies and undoes through the same controller. The chat is not gated on the signs: he raised it himself. |
| `propose_plan_update` | SCREEN | Exercise → a quiet "Your plan can be updated to the latest version · See what changes" line, drawn only when the plan ahead was built by an older version AND a trial of the update would change something; and Profile → Training → "Update my plan" (added once Builder B4's Profile work merges). Ashley's ruling 11 Dec 2026, "yes add the update my plan button". **By construction**: App builds ONE controller (`makePlanUpdateController`, plan-update.ts) and hands the same object to the Exercise line, Profile's row and the coach; all three plan, confirm and undo through it, so the card's words are the same trial and Apply runs the same seeded rebuild (`rebuildFromCurrentWeek`, from today). An up-to-date plan is said so on every surface and no card is built. |
| `propose_cardio_log` | SCREEN | Exercise → Add unplanned work → Cardio (and the rest-day card's activity chips): the activity, minutes, effort and, since 22 Oct 2026, distance, logged as extra with the lift left on the plan; "Count it as today's workout" on Tools and the Today card while the session is still due. Since 22 Oct 2026, on Sam's live test ("I went for a 40 minute run at lunch, about 6km, pretty hard" was offered as a replacement). **By construction**: both write the same one cardio row through `saveCardioLog`, and the coach's "Count it as today's workout" is the same day swap. The coach's offer is built only from minutes, effort and distance she stated, and both surfaces ask the same ease-off question after an impact activity (`cardio-ease-off.ts`). |
| `propose_circuit_log` | SCREEN | Tools → Timers → a finished round's "Log session" asks "What was this block?" (her block names as chips, the timer's minutes and shape, the effort asked), and "Count it as today's workout" on Tools and on the Exercise tab's Today card, since 8 Oct 2026. Ashley's ruling that day, from three options: A, one workout made of blocks. **By construction**: both write one cardio row per block under its own name with the shape (`blockShape`) as its note, and both count it as the day's workout with the same day swap named by `circuitName`, only while the day's session is still due. The coach's card is built only from rounds, times and an effort she stated. |
| `propose_circuit_score` | SCREEN | Tools → the round timer of a circuit designed from the chat (an AMRAP, EMOM, For Time or rounds circuit, since 19 Dec 2026): when it ends, "Log session" opens the score, pre-filled from the timer (the AMRAP's +1 round tally, the For Time's clock, the rounds done), beside last time's for the same workout. **By construction**: the sheet and the coach's card save through one function (`saveCircuitScore`); the coach's score is read by the app from his words (`scoreSaid`), never the model's numbers, and its card never logs station weights (only what he wrote on the sheet does). Since 22 Dec 2026 a score told again for the same workout that day CHANGES it on both (never a second log); deleting is "Delete this score" on the sheet, or the coach's `propose_cardio_remove` (the score goes with its log). |
| `propose_meal_swap` | SCREEN | The meal row's swap control, on today and, since 27 Sep 2026, on any day of the Nutrition strip (the tool takes that day's `date`). One write for both: the strip's own pick for that date. |
| see an upcoming day's meals | BOTH, since 27 Sep 2026 | The Nutrition tab's day strip; the coach is given the same six days by name (UPCOMING MEALS), from the same derivation the strip draws, so it cannot describe a Monday the screen would not serve. |
| `propose_missed_session` | SCREEN | The day menu → "What happened?". |
| `propose_rest_day` | SCREEN | The day menu → "What happened?". |
| `propose_schedule_change` | SCREEN | Profile → training days. |
| `propose_session_move` | SCREEN | The day menu → "What happened?" (a free day, or "swap with" a day that has a session) and the missed day's "Do it today". Doing both on one day is the Exercise screen's own workout, "as well as". |
| `propose_cardio_session` | SCREEN | "Make this a cardio day" on the rest / recovery card, since 15 Sep 2026. Same executor as the coach confirm, so both write the rest of the block. |
| `propose_session_shorten` | SCREEN | The day menu, since 13 Sep 2026. |
| `propose_session_length` | SCREEN | Profile → "Session length". Both surfaces since 16 Sep 2026, and **both rebuild** — Ashley's ruling that day, from three options: rebuild the rest of the block around the new length, over trimming what is already there and over waiting for the next block. The screen half had to change too: `session_duration_preference` was not in `PLAN_INVALIDATING_FIELDS`, so setting it wrote the number and left every session at the old length. Distinct from `propose_session_shorten`, which is TODAY only — the time scope is the whole difference and both carry a figure in minutes. |
| `propose_running_goal` | SCREEN | Profile → Goal → "Running goal" (and setup's optional question). Both surfaces since 13 Nov 2026 (strategy slice 6, `docs/plans/running.md`), and both rebuild from the live week. The coach alone takes a RACE DATE (his ruling that day: the coach asks it, setup never does) and what he runs now; Profile shows a race date once one is set. |
| `propose_session_rebuild` | SCREEN | The day menu, since 16 Sep 2026 — "Give me a different session". Ashley's ruling that day: the main lift is kept, everything else rebuilt around it. |
| `propose_session_kind_today` | SCREEN | The day menu, since 20 Oct 2026 — "A different kind of session today" (Cardio / Functional / Bodybuilding / Hybrid, her own style left out, with an optional "Any moves you want in it?" box). Ashley's ruling that day, "Drop it, today only": the whole day changes, main lift included, and the main lift is back next time it is due. **By construction, the `meal-refit` pattern**: both surfaces plan through `planSessionKindToday`, word the offer through `buildSessionKindTodayProposal`, write through `confirmSessionKindToday` (exactly the week the offer showed, or nothing) and put it back through `undoSessionKindToday`. Distinct from `propose_session_rebuild` (same kind, keeps the main lift) and `propose_style_change` (lasting). |
| `propose_style_change` | SCREEN | Profile → training style. |
| `propose_goal_change` | SCREEN | Profile → "Goal", first row of Training setup. Both surfaces since 17 Sep 2026, and until then it was on NEITHER — the last setup answer with no way to change it, when every piece of machinery for it already existed (`fitness_goal` was already in `PLAN_INVALIDATING_FIELDS`, `detectPlanInvalidation` already had the branch, `macro-calculator` already read the goal for the deficit). Nothing wrote the field. **Ashley's ruling that day, from three options: training AND food, from this week** — the block rebuilds AND the calorie and macro targets move, over asking about food separately and over waiting for the next block. It is the only tool here whose confirm also rebuilds the meals, and the only one whose card has a food line. Distinct from `propose_style_change`: goal is WHAT you train for, style is HOW. |
| `propose_volume_change` | SCREEN | The workout card's volume control. |
| `record_context_fact` | SCREEN | Profile → Memory. |
| `record_fact` | SCREEN | Profile → Memory. |
| `record_goal` | SCREEN | Profile → Goals. |
| `record_session_feel` | EXCEPTION | Coach-only by Ashley's ruling, 8 Sep 2026: how a session felt is asked in chat, not collected by a button. |
| `set_display_name` | SCREEN | Profile → Name. |
| `propose_session_activity_swap` | SCREEN | The day menu → "What happened?" → "I did something else instead". Both surfaces now ask before writing (Ashley, 15 Sep 2026); the coach's card and the sheet call the same writer. |

## Things the screen can do that the coach cannot

**Seventeen screen-only, as of 23 Dec 2026**: changing the usual training time joined (the bullet below). Before that: **Sixteen screen-only, as of 4 Dec 2026**, re-derived from the bullets that day: the water target joined (batch 1),
and two bullets added since 28 Nov (changing one exercise's sets, reps or weight; the bodyweight added-weight offer)
had not moved the count, the failure named below, a fourth time. The three switches of the freestyle bullet count as
three. Before that: **Twelve screen-only, as of 28 Nov 2026** (saying how a lift felt left that day, the coach's `propose_lift_effort`; "Train anyway" left that day, the coach's `propose_train_today`; deleting a walk's route joined that day; picking up a workout the watch
recorded on 26 Nov; the macro MODE
was taken out on 25 Nov, his "Take it out": one method, the split's choices kept) — the pre-session tightness check,
macro split, logging a build-up set, logging a drop set,
which meals are cooked for him on which days, a freestyle day, "Show
numbers", "Meal variety", cardio days a week, recording a walk or run, picking up a workout the watch recorded, and
deleting a walk's route
(re-derived from the bullets on 25 Nov 2026: the freestyle three and cardio days
had been added as bullets without the count moving, the failure the note below
names, a third time). The calorie target below is a seventh entry but
a different kind: it is on NEITHER surface and cannot be, because it is
derived rather than set.
CORRECTED 22 Sep 2026: this said "Four... as of 17 Sep 2026" while the
drop-set bullet below it (added 19 Sep) was never folded into the count —
exactly the failure this section's own note already names ("somebody edited
a bullet and left the header alone"). Re-derived from the bullets rather
than assumed, per that note's own instruction. Found answering Ashley's
"how confident are you that everything can be changed from chat" — the
count is one of the numbers that answer rests on.

**THE COUNT IS RE-DERIVED FROM THE BULLETS, NEVER CARRIED FORWARD.** It has
been wrong twice — "None" while tightness shipped, then "One" while three more
sat listed underneath it. Both times somebody edited a bullet and left the
header alone. Count what is below before trusting what is here.

- **Picking up a workout the watch recorded.** `screen only`, added 26 Nov 2026 with the feature (his brief that day;
  `src/lib/watch-workouts.ts`): Home → "From your watch", in the phone app with Profile's switch on. The offer is made
  from the phone's own health store, which the coach's server cannot read, so the coach cannot make it; what it CAN do
  already exists, logging a workout he tells it about, and one logged from the watch reaches it as an ordinary cardio
  log. NOT BUILT: the coach is not told that a watch workout is waiting to be logged.

- **Recording a walk or run** (any cardio since 27 Nov 2026). `screen only`, added 25 Nov 2026 with the feature (his
  ruling, "A, build it"; `src/lib/activity-recording.ts`). MOVED 27 Nov 2026 on his words ("it's under tools and it's
  different to logging workouts"): Exercise → Start a workout → pick the cardio → Start, then End. Start and End are physical acts
  timed by the phone, so the coach cannot be the one to press them; what it CAN do already exists, logging a walk he
  tells it about (its existing extra-cardio logging), and a recorded walk reaches it as an ordinary cardio log. NOT BUILT: the coach is not
  yet told a log's steps and calories burned.

- **Changing one exercise's sets, reps or weight.** `screen only`, added 28 Nov 2026 with the feature (advise, then
  allow, item 12): "Change sets, reps or weight" on every exercise's ⋮, today and a peeked day. NOT BUILT rather than
  decided against: the coach's tool is Builder B's, calling the same `changeExerciseDose` / `changeExerciseWeight` and
  showing their `advice` on the offer.
- **Taking a bodyweight lift's added-weight offer ("Add 2.5 kg today").** `screen only`, added 4 Dec 2026 with the
  feature (bodyweight-progression.ts). The coach is told the card's own line, offer included, and can talk it through;
  the tap is on the row because it changes only today's row (the plan is never written), is read at the moment he is
  about to lift, and is kept on the phone for that day alone. A coach card for it would be an offer to accept an offer.
  Revisit if he asks the coach to "add the weight today" and it cannot.
- **The water unit (ml, cups, glasses or UK fl oz).** `screen only`, added 5 Dec 2026 with the one-tap water chips (his
  live report: "choose your units of measurement but then it be a one-tap add"): Profile → Food → Water, and the picker
  in the water sheet. A setting of this phone, chosen once; the coach's water log and its receipt SAY the amount in it
  ("Logged 1 cup (250 ml) of water"), so the two surfaces never disagree about the unit. Revisit if he asks the coach
  to "log my water in cups from now on" and it cannot.
- **Changing when he usually trains.** `screen only`, added 23 Dec 2026 with the coach messages: Profile → Reminders,
  the four answers under the usual time. The coach asks the question once itself (the app takes the tap) and its sport
  card saves a gym time he states with his sport, but no tool changes it on its own. Told "I train evenings now" it says
  what happens: the messages follow three logged sessions, or that row sets it today.
- **Which messages the coach sends, and how often.** `screen only`, written down 23 Dec 2026 (the switches are from
  24 Sep): Profile → Reminders, a switch for each kind and Normal or "Around my sessions". Told "stop messaging me" the
  coach says at once that it is their call, and where the switches are; it has no tool and never says it is done. A tool
  here would let a misheard sentence switch off what he asked for. Revisit if he asks and the walk to Profile annoys him.
- **Deleting a walk's route.** `screen only`, added 28 Nov 2026 (his "Save the route"): "Delete route" under the
  logged walk. Deliberately not the coach's: the coach is never told where he went (the points hold where he lives),
  so it has nothing to name the route by. Deleting the walk itself is both surfaces (`propose_cardio_remove`).
- **Freestyle a day, and the starter tier's "Show numbers" and "Meal variety" switches.** `screen only`, added
  13 Nov 2026 with the strategy's slice 4 (`docs/plans/flexible-nutrition.md`): Nutrition's "Freestyle this day",
  and two rows on Profile → Food → Meals & shopping. The coach logs what he ate on a freestyle day with its existing food
  logging, is told when numbers are off, and sees the week's average. NOT BUILT rather than decided against: a coach
  card for each.

- **Cardio days a week.** `screen only`, added 24 Nov 2026 with the feature (his ruling, "A, build it";
  `src/lib/cardio-days.ts`): asked in setup of someone who loves cardio, and Profile → Goal → "Cardio days". The coach
  cannot set the COUNT. What it can do is the per-day half that already existed: "make Wednesday my HIIT day" is
  `propose_cardio_session`, for every week of the block, with the rounds read from his words. NOT BUILT rather than
  decided against: a coach card offering the count, on the running goal's shape (`propose_running_goal`).

- **Which meals are cooked for him, on which days.** `screen only`, added
  11 Nov 2026 with the feature (his ruling, "Set days + optional menu"):
  Profile → Food → Meals & shopping → "Meals cooked for me", a button a weekday. The
  coach cannot set it and is told to say so plainly and name where it is,
  never to claim it recorded it. NOT BUILT rather than decided against: the
  plan (`docs/plans/meals-cooked-elsewhere.md`) has a coach card for it, and
  it would be the kit card's shape (one controller handed to Profile and the
  coach). What the coach CAN do is the other half: told WHAT such a meal is,
  `propose_custom_meal` with `cooked_for_me` makes it that day's estimate.
  And a day he cooks his own is a swap (`propose_meal_swap` on the coach's
  side, "Cooking my own today" on the row).
- **"Train anyway" on a rest day** — CLOSED 28 Nov 2026: both surfaces (`propose_train_today`, his ruling that day). Kept for the record: recorded 30 Sep 2026, NOT RULED. The rest-day
  card offers "Borrow another day's session — today only", and the coach cannot
  say the same thing ("train today, just this once"). Found re-checking the
  open list: the screen half existed and was missing from this document, the
  rule-4 gap this file is for. Deliberate in one way worth knowing: the coach's
  prompt says wanting to train is never, by itself, a reason to touch the plan
  (measured live 1 Sep 2026, when "I want to work out today" rebuilt sixteen
  weeks), so a coach path would need its own tool that changes TODAY only and
  asks first. Hers to rule whether it should exist.
- **Saying something feels tight before a session.** Eight areas as taps on the
  Exercise screen; up to three mobility drills go into today's warm-up. There
  is no coach path. CORRECTED 15 Sep 2026: this section said "None, as of 14
  Sep 2026" and stayed saying it while the tightness feature shipped
  screen-only THE NEXT DAY — the doc's own closing instruction ("if a screen
  control is added without a coach path, it belongs here with a reason") was
  not followed by the person adding it, which was me.
  **The reason recorded in CLAUDE.md for having no coach path was wrong**, and
  is corrected there too: it said the answer "lives in a store the edge
  function cannot reach". The edge function reaches no store on this rail —
  every `propose_*` tool returns an intent and the BROWSER writes, and the
  coach is already inside that same store via `declareOffPlan`. The real
  obstacles are smaller and different: the answer can only ever be TODAY (the
  record is keyed to one date), a coach-set answer would silently open a
  session (`patchRecord` defaults `status: 'running'`), and the pain boundary
  is enforced only on the screen today.
  **`test:coach-parity` STRUCTURALLY CANNOT catch this class.** §1 derives its
  universe from tools DECLARED in the edge function, so a screen feature with
  no tool is invisible to it, and §4 only checks this section is non-empty —
  `**None,` satisfies it forever. That hole is named, not fixed.

**THE COUNT IN THIS SECTION WAS WRONG, and the hole named above is exactly
why.** Corrected 16 Sep 2026: it opened "One, as of 15 Sep 2026" and listed
only the pre-session tightness check, while CLAUDE.md's own must-have list had
said "Session length — `screen only`; targets and macro mode — `screen only`"
the whole time. Three more, in one file, contradicted by another file, and
`test:coach-parity` could not see any of them because none has a declared tool
to derive a row from. Two documents, one of them right, and the gate blind to
the difference.

- ~~**Session length.**~~ **CLOSED 16 Sep 2026** — it has a coach tool now and
  a row in the table above. It sat here for less than a day, which is the
  shortest an entry has lasted, and the note it carried is worth keeping: "the
  screen can do this" was itself only half true, because changing it had never
  rebuilt the plan. Closing it meant fixing the screen as well as adding the
  tool.
- **Macro split**. `screen only`. (The macro MODE, Standard / Dynamic CSCS, was taken out 25 Nov 2026, his ruling
  "Take it out".) It bypasses the Profile screen's own writer and is applied from `App.tsx`
  with its own optimistic-apply and revert, so a coach path cannot simply
  reuse the profile-field executor.
- **Logging a build-up set.** `screen only`, added 17 Sep 2026 the same day the
  rows were built — written here BY the person adding it, which is the thing
  this section has twice failed at. Ashley's ruling that day gave every
  build-up step its own box in the grid; the coach's `log_workout_set` writes
  working sets and has no way to say a set was a warm-up. The reason it is not
  simply a parameter: the coach's own view of a session filters
  `is_warmup=eq.false`, so a coach that could WRITE a warm-up would immediately
  be unable to READ it back or correct it — a one-way door for the one surface
  whose whole job is conversation. Closing it means giving the coach the
  filtered-out half too, which is a bigger change than a flag.
- **Saying how a lift felt.** `screen only` FOR A SET ALREADY LOGGED, added
  11 Nov 2026 the day it was built (his ruling "One tap per lift": Too easy,
  About right, Too hard, once a lift's sets are done). The answer is kept as
  the effort on the lift's last working set, which is the SAME column the
  coach's `log_workout_set` fills when he tells it an effort, and one rule
  reads both (progression-engine.ts). So an effort said while the coach logs
  the set counts exactly as a tap does. What the coach cannot do is add or
  change the answer on a set that is already in the log: it has no tool that
  edits one field of a logged set, and "that bench felt easy" said afterwards
  goes to the session's feel, which the weight rule does not read. Named, not
  built.
- **Logging a DROP set.** `screen only`, added 19 Sep 2026 the day the rows
  were built, and written here by the person adding it rather than found later.
  It is the build-up entry above with one extra reason on top.
  The shared reason: the coach's `log_workout_set` writes a working set and has
  no way to say a row was a continuation of the one before it. The extra one is
  that a drop needs a PARENT — "I did a drop after squats" does not say after
  which set, so a coach path needs a clarification round-trip the screen gets
  for free by being tapped on the row itself.
  **What was closed instead, because it was the part that could do harm:** the
  coach's own "what did you last lift?" lookup took the most recent row by
  time, and a drop is logged immediately after its working set — so it would
  have won that query every time and had the coach answering "last time you did
  35kg" about a lift taken to 47.5, and resolving an unstated weight to the
  drop. That is the same class as the coach quoting a different weight from the
  plan, which this app has had once already. Held by `coach-plan-context` §7.
- ~~**Topping every meal up to seven options in one tap.**~~ **CLOSED 29 Sep
  2026** — `propose_meal_top_up` in chat, with a row in the table above. It sat
  here for one day, written by the person who built the button, which is the
  entry this section exists for. Closing it needed no new decision: the coach
  proposes, she taps, and the card says before the tap what it will not touch
  (Ashley's 28 Sep "Button, keep today"), so this is her own ruling applied to
  the second surface. It costs a `chat-gemini` deploy, and the coach exam is
  stale until it is re-run.
- **The calorie target itself.** On NEITHER surface, and not a gap that can be
  closed as written: there is no control because the number is derived by
  `computeTargets`, not stored as an intention. Changing "targets" means
  changing an input.
- ~~**The fitness goal.**~~ **CLOSED 17 Sep 2026** — a Goal row on Profile and
  `propose_goal_change` in chat, with a row in the table above. It had been on
  NEITHER surface while every piece of machinery for it existed, which is why
  it sat in this section rather than being caught by the gate.
  **AND THIS BULLET WAS LEFT STALE FOR A DAY BY THE PERSON WHO CLOSED IT** —
  me. I noticed it, said in the same message that I would fix it, and shipped
  without doing so; it went to `main` still claiming the goal was unreachable.
  That is the second time this file's own closing instruction has been ignored
  by whoever added the capability (the tightness entry, 15 Sep, was the first),
  and it is the same root cause both times: **nothing in the sweep reads this
  section**, so only the author's memory keeps it true. Noticing the rule is
  not following it.

Banning an exercise was the previous entry and closed 14 Sep 2026. This
section exists so the answer stays written down rather than
recounted from scratch each time; if a screen control is added without a coach
path, it belongs here with a reason.

## Deliberately on neither surface

- **Moving a meal to another DAY.** CORRECTED 14 Sep 2026: this bullet said "to
  another day or slot" and the slot half was already wrong when it was written
  — the row above records `propose_meal_move` as SCREEN the same day, and the
  coaching question it cited (refuse / refit / rescale) was answered by Ashley
  on 13 Sep ("resize it to fit") and again on 14 Sep ("they swap places"). What
  is genuinely on neither surface is the cross-DAY move, and for a different
  reason: no screen renders another day's meals, so the destination is
  somewhere she cannot see, check or undo by looking. It needs a future-day
  meal view first.
- **Rebuilding today's session from scratch.** Nothing regenerates below a whole
  week, and a rebuilt day loses the progression thread on the main lift — also
  a coaching call.
