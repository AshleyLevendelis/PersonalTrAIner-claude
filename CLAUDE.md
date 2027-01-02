# Standing conventions

These apply to every session in this repo. They exist so they stop being restated per-prompt.

**Ashley is a man: he / him / his.** Earlier notes here and in BACKLOG called him "she"; that was wrong (his correction,
8 Nov 2026). This file is corrected; older BACKLOG entries and code comments still say "she" and are not to be copied.

## The playbook

- **How the app behaves when no specific ruling covers a choice: [docs/PLAYBOOK.md](docs/PLAYBOOK.md)**, from Ashley's
  answers of 19 Dec 2026. Every builder reads it before designing anything a user sees or the coach says. A specific
  ruling below still wins. It CHANGES two earlier rulings: weights move automatically by normal steps but ASK when a lift
  looks clearly too easy (reconciling 17 Dec "update automatically"); and a bad food day gets one kind line and one tip
  for tomorrow (it was silent, 11 Dec).

## Product vision

- Full product vision, standards, and shipping bar: see [VISION.md](VISION.md). Safety-adjacent and architecture-level decisions should be checked against it.

## What the app must have

Ashley, 10 Sep 2026: *"we create best in class, professional meal and
exercise plans which can be adjusted to fit the user's needs while still
aiming to keep the quality. everything that can be done within the app is
able to be done by the user or by asking the ai chat. also the ai chat acts
as a professional personal trainer who gives best in class health, nutrition
and fitness advice."* Three promises. Every line below hangs off one, and
every line ends with how we KNOW: the gates that would fail if it went
away, or an honest tag. `UNGUARDED` = exists, no check would notice it
break. `MISSING` = does not exist. `coach only` / `screen only` = exists on
one surface, not the other. Marks were MEASURED on 10 Sep 2026 — see
`docs/audits/must-have-audit-2026-09-10.md` for how — and are leads, not
facts: re-measure before acting on one, correct it here when it is wrong.

### Promise 1 — best-in-class plans that stay that way when changed

**The exercise plan, as generated**
- Tailored to this person — goal, experience, equipment, injuries, days,
  session length, style, recovery, other sports; never a template — `quality`
  (9,216 profiles), `audit` (17,423), `injury-coverage`, `equipment-labels`,
  `concurrent-activity`, `enforcement-gaps`
- Blocks and phases; a calibration week when weights are unknown; a deload
  lighter than the week before — `block-phases`, `frozen-weeks`,
  `calibration-search`, `starting-out`
- **EVERY "THIS WEEK" COUNT IS MONDAY TO SUNDAY — his ruling 15 Oct 2026 (run 7, M54)**, from three options,
  over the training week from the start day and over a strip that follows it. It PARTIALLY REVERSES the line
  below: the tally on Home, the Exercise strip, the pace tip and the coach's week review all count Monday to
  Sunday (one reader, `readTrainingWeeks`). What still turns on the start day is the PLAN's position — "Week N
  of 16", blocks, phases and the calibration week — and the "Week 2 starts Thursday" mark that says so.
  `test:dashboard` §8, `test:coach-week-review`
- **The Exercise strip starts TODAY: his ruling 15 Nov 2026, "Next 7 days from today but arrow and swipe to see previous
  and next days"** (from three options; over Mon-Sun with a next-week arrow, and over flipping on Sunday). Today and the
  six days after it; the arrows and a swipe page seven days back or forward, "Today" returns. It REPLACES "the Home and
  Exercise strips stay Monday to Sunday" for the Exercise strip only; every "this week" count, the Week view and Home's
  strip stay Monday to Sunday. A tapped day is a DATE, never a weekday name. `verify:live-test-nov14` C6-C10
- **Week 1 begins on the coming Monday when the days before it hold no session; a calendar row holding two plan weeks
  reads its dates — his ruling 16 Nov 2026** (over universal Monday weeks, which he proposed and which would cut a
  mid-week start's calibration week). It narrows his 6 Oct "the day you started" for rest-day starts only: a Sunday
  trainer keeps the Sunday. One function (`snapPlanStart`) where a plan is read back or made. `test:week-one-start`,
  `verify:live-test-nov14` D1-D2
- **A food that can't be counted is asked about before any card — his rule, 15 Oct 2026 (run 7, M51)**, in his
  words: "if a food can't be counted, ask before showing the card; never show a total that quietly leaves it
  out." Both halves: the card builder refuses, the coach's log_meal asks in the same words. `test:meal-amounts`,
  `verify:meal-log-card` §4
- **A training week runs from the day the plan began, and every screen agrees
  where it changes** — since 6 Oct 2026, on Ashley's "make sure the app knows
  where one week ends and the other begins". His ruling, from three options: **the
  day you started**, every week, changing at LOCAL MIDNIGHT, over always-Monday
  weeks and over the strip itself running from the start day. The Home and
  Exercise strips stay Monday to Sunday, show each day's own session, and mark
  where the new training week starts ("Week 2 starts Thursday"). A date is in
  exactly one plan week whatever the time (whole local days from the start date,
  clamped, clock-change-proof), and every strip day, Home's "tomorrow" and the
  reach-out facts look the date up in ITS week. CSCS basis: a rolling-from-start
  week keeps the calibration week whole; Monday-aligned weeks would shorten it.
  MEASURED, and the numbers are the point: the old count flipped mid-day (a
  Thursday-18:30 plan was week 1 at noon and week 2 at 23:30 on the same date),
  and the strip's day loop repeated or skipped a date on **4 of 105** strips in
  Sydney, Auckland, Lord Howe and Cairo (0 in London, New York, UTC).
  NOT DONE, by decision: block date ranges and set dates are both UTC and move
  together or not at all (`docs/plans/week-boundaries.md`). `week-boundaries`
  (51 checks), `verify:week-boundary` (18 checks; 9 mutations of the app and 2 of
  its own fixture, all caught)
- **Coming back after a break eases the first session, and a very long one is offered a
  restart** — since 8 Oct 2026, on Ashley's question "what happens if the user doesn't train for
  weeks?". The answer had been: the plan runs on by date and the first session back is last time's
  weight PLUS an increment (no age limit on the lookup). Now, from the last working session before
  today: under 10 days nothing; 10-20 repeat last time, no increment; 3-6 weeks about 90%; 6-12
  weeks about 80%; 12+ weeks 80% and **his ruling B: OFFER a restart from week 1 with a
  calibration week, one tap, never automatic**. Today-only and derived (no stored flag): the
  weight, its chips and warm-up, the boxes (last time's numbers step aside so a blank tick cannot
  log the pre-break weight) and the label ("eased after your break") all move together; the coach
  is told the same sentence, opens with a welcome back, and has `propose_plan_restart`. The bands
  are a CSCS judgement with the basis in BACKLOG, not a measurement. `layoff` (49 checks, 21
  mutations), `verify:layoff` (27 checks, 11 mutations). Needs the `chat-gemini` deploy for chat
- Every loaded lift has a weight, in its implement's unit, under a ceiling
  that warns before it clamps — and a movement-prep move that needs an
  implement gets one too, at **half the working load**, read off the app's own
  warm-up ladder rather than invented (18 Sep 2026, CSCS delegation; his 17 Sep
  ruling gave it a number, this is the "kept light" half) — `primer-load`,
  `load-ceilings`, `ceiling-units`,
  `per-side-load`, `single-implement`, `load-display`, `loadless-notes`
- The time cap is kept, and a shortfall says why — `session-length`,
  `session-shortfall`, `cardio-share-score`, `main-lift-rest`
- **And a short day gets the rest of its time, as optional mobility — the day
  that already has its cardio included** — since 23 Sep 2026. MEASURED: 348 of
  9,216 plans ran a day under the minimum asked for, and on 346 of them every
  such day was one already carrying the goal's cardio — the filler skipped any
  day with a cardio block, and a day holds only one. They now get a separate
  optional mobility close-out; 3 plans remain, from the push:pull pass trimming
  after the filler. **Optional filler is elastic**: it is the first thing any
  budget takes back, before a set, an exercise or a rest — "I've only got 58
  minutes" had been dropping three exercises to keep 19 minutes of optional
  mobility. `filler-yields` (58 checks; 18 mutations, 17 caught — the 18th
  exposed a second safety net that fired on 0 of 9,216 plans, now deleted),
  `verify:mobility-filler`
- **Rest suits the exercise, and the time budget is paid for in WORK** — since
  18 Sep 2026. Ashley, from the gym floor: *"The rest breaks between the lat
  pulldown seem very short 30s, check that is correct."* It was not: measured
  across 1,728 profiles, 49.2% of every exercise in a week rested 30 seconds
  or less and 29.1% of second-tier compounds — a class prescribed 75s by the
  style's own table — were at or under 30. Nothing was miscalculating; the
  session did not fit and the generator paid for it out of rest.
  **His ruling that day, from four options: protect the rest, do less.** Every
  exercise keeps a rest that suits it and the session sheds an accessory or a
  set instead — but **never the last exercise covering a movement pattern**,
  decided 18 Sep 2026 under his CSCS delegation once the cost of "do less"
  turned out to include weeks holding no squat pattern at all (22 of 9,216, now
  0). A shorter session is fewer sets, not a missing pattern: push, pull, hinge
  and squat are protected, accessory volume is the adjustable part.
  `pattern-floor`. He rejected keeping the work at short rests, a flat one-minute
  middle floor, and being told to train longer. His reason, in his own words:
  30 seconds on a lat pulldown is not a short rest, it is a different exercise,
  and the reps printed beside it stop being reachable.
  Now 0.0% of second-tier compounds rest 30s or less, median 60s.
  CORRECTED 18 Sep 2026: this said "minimum 45s", and the gate asserted it.
  Both were wrong, and the gate was RED AT THE COMMIT THAT INTRODUCED IT while
  being reported green. 45s was the lowest value in a 1,728-profile sample;
  combat's own table asks 60s of a second-tier compound and a conditioning
  block's adaptation phase shifts rest by -20s, so 40s is what that block
  deliberately wants — and `restFloorFor` returns `min(unbudgeted, tierFloor)`
  precisely so it gets 40. The app was right and the number was a measurement.
  **The floor is now DERIVED in the gate from the style's own rest row and the
  deepest phase shift, and printed on every run**, with his report kept beside
  it as an absolute: no second-tier compound at 30s or less, whatever the
  tables say. `rest-floors` (24 checks, 4 mutations), `session-length`,
  `today-only`
- **A home trainee with dumbbells gets a proper week** — since 3 Nov 2026, the dumbbell pack: a loaded row with no
  bench, triceps work with a sore shoulder (pressing 4 -> 8 sets, triceps 0 -> 3), a dumbbell hip thrust and reverse
  lunge, each excluded as its nearest entry is. `test:dumbbell-pack`, `docs/plans/dumbbell-pack.md`
- **More exercises and machine options** — since 3 Nov 2026, the machine pack: fifteen entries (one-leg machine work,
  a second quad machine, one-arm cable moves priced per side, loaded abs); a one-leg press capped at half the two-leg
  ceiling; and both rotations now see what earlier slots became (two pushdowns on one day: 99 repeated-movement days on
  1,024 plans with the pack, now 0). **Related lifts are kept in proportion by the load on the BODY, not the number on
  the card** (a per-hand or per-leg figure is half the load; 181 of 1,024 plans had a cable or machine lift held under
  its own price), and a clamp that lowers a weight records why (`coherence`). `test:machine-pack` §5,
  `test:movement-families` §4, `test:frozen-weeks` §7, `docs/plans/machine-pack.md`
- **More exercises, from his lists** — since 3 Nov 2026 (`docs/plans/exercise-library.md`): only a different
  exercise is prescribable; a lighter variant takes a FRACTION of its parent's price (`price_fraction`, only ever
  lowers, `docs/plans/variant-pricing.md`); his rulings "Known kit + a few" (five new kit ticks) and "Searchable,
  log-only" (near-copies are found and logged under their own name, never prescribed). `test:exercise-library`,
  `test:variant-pricing`
- **The same exercises all block; main lifts for the whole plan; accessories change at a new block — his ruling 16 Nov
  2026, "All three as you suggest"** (his question, from Gemini's advice). It replaced a weekly accessory rotation and a
  per-block rotation of every lift that no ruling had asked for. The quality score's Selection rules flipped with it
  (`exercise_changed_within_block`, `main_lift_changed_between_blocks`): **Selection scores before 16 Nov are not
  comparable**. `test:exercise-consistency`, `test:block-swap-reach`, `docs/plans/exercise-consistency.md`
- Chosen, not shuffled, with reasons on screen ("Why this exercise / weight")
  — `chosen-not-shuffled` since 16 Sep 2026 (19 checks, 10 mutations), which
  CALLS the ranker rather than reading it. It holds the tie-break to its job:
  a one-point difference survives every seed, while two identical candidates
  genuinely do differ — the +/-0.3 jitter against factor steps of 1 was the
  relationship nothing enforced, and widening it turns every plan back into the
  coin flip that put a band in 906 loaded slots.
- **Say what feels tight before a session and the warm-up prepares it** — added
  15 Sep 2026 from a suggestion list Ashley asked me to assess, on his "build
  all that you think is good". Eight areas as taps; up to three mobility drills
  go in at the front of TODAY's warm-up, with a line saying why and an honest
  account of anything it could not cover. It adds warm-up and nothing else — no
  set, weight, exercise or plan is touched, checked on a real screen before and
  after. **`screen only`**, and now recorded as such in
  `docs/coach-screen-parity.md` — it was not, for a day, which is the rule-4
  gap the parity doc's own instruction exists to prevent.
  CORRECTED 15 Sep 2026, measured: the reason written here — "the answer lives
  in a store the edge function cannot reach" — is FALSE on both halves. The
  edge function reaches no store on this rail; every `propose_*` tool returns
  an intent and the BROWSER writes (`chat-gemini:2677-2693` says so outright),
  and the coach is already inside that very store via `declareOffPlan`. The
  real obstacles are smaller and worth having written down before anyone
  builds it: the answer can only ever be TODAY, a coach-set answer would
  silently open a session, and the pain boundary is enforced on the screen
  only. `tightness`, `verify:tightness`
- No plan below the quality floor — `quality` (floor 7.2/12; 0 below)
- **Every big muscle's week is counted one way and kept in a band** (the lead's CSCS, 26 Dec 2026): the first muscle a set trains counts one, the
  others half; at least 4 sets (8 for muscle with four long days), at most 20 (novice 16, beginner 14, low recovery three quarters). One owner
  a block (`block-volume.ts`), last, on every loading week; a rebuild and the plan update end inside it too; a today-only edit never re-plans
  the week. `test:weekly-volume`, `measure:weekly-volume`
- **Age and level choose WHICH exercises, never how much — his requests 21 Nov 2026** ("fix those five issues for
  beginners over 60", then "fix the logic for all users off all ages so it's proper cscs level"; CSCS mine, basis in
  `older-beginner.ts`): a beginner from 60 gets no technique, barbell, hanging or jumping lift and balance work from 60;
  from 65 at any level no jump with a real landing; pull-up negatives and kettlebell swings wait for novice; a beginner's
  or novice's full-body day is "Full Body Strength". Measured on 2,048 plans across ages 24-68. `test:older-beginner`
- **A 20-30 minute session warms up in about five minutes, and a 20-30 week covers one plane each of push and pull**
  (CSCS, mine, 22 Nov 2026, the persona audit's round two): the last time checks shorten the warm-up before any working
  set (never ramps, pelvic floor or the balance hold), the first build-up drops its empty-bar set and near-max single,
  later lifts get one feeder set; a missing second plane is neither added nor swapped in. A day that loads the knee gets
  the knee's rehab whatever its name. `test:persona-audit-fixes` §9, `measure:personas`
- **A compound added to balance the week goes in with the compounds, and a Smith lift can be the main lift** (CSCS,
  mine, 23 Nov 2026, his Push & Press day): never after isolation, finisher or trunk work. `test:compound-order`,
  `measure:compound-order` (735 -> 88 of 4,608 days; the 88 are knee-rehab days). The label and the block rotation can
  still name different main lifts on 826 of 4,499 days (BACKLOG)
- **The weight follows his log: his "yes start the weight and session fixes", 11 Dec 2026** (Builder B4; CSCS the
  rulebook's T7; `docs/plans/load-session-fixes.md`): after a deload the card resumes from the last loading session (+1
  step if it was done; a new block's range carried by the estimated max at 2 in reserve), never reset to the printed
  number (the printed plan keeps his 3 Dec "never past it"); an unfinished session holds; every session is judged on the
  range ITS date prescribed; **a ticked set with nothing typed logs the TOP of the range** (it REVERSES the bottom-of-
  range tick for a working set; the box shows the number it logs); the block offer reads loading weeks; week 2 is priced
  at 2 in reserve; double progression: 2 steps past the top + 2, catch-up for a lift's first 3 sessions or >15% under,
  capped 10% (lower-body compound) / 5% a session, reps first where one step is over 8% (the row's range widens to it), no
  catch-up for a beginner, a novice's spinal lift or a flagged joint. `test:progression-rules`, `verify:load-session` A,
  `measure:load-progression`. **And the lead's review of 11 Dec 2026 (CSCS, the lead's; everything FAILS SAFE)**: no
  catch-up for a beginner, a flagged joint (temporary ease-offs and "Other" included), pregnancy or a level NOT KNOWN, on
  the card, the summary and a swap (`lifter-context.ts`, `catchUpBarred`); ONE session's move everywhere
  (`outgrown.ts sessionRaiseCeilingKg`: the card, the deload resume, the set nudge's chain from the session's start, the
  testing week's anchor); an untyped tick is "done as prescribed", never 0 in reserve; a first exposure priced from his
  other lifts sits above the plan only for someone who may catch up; no block-start raise offer from 28 weeks pregnant.
  `test:progression-rules` §2, §8, §9, `test:set-nudge` §7, `test:testing-week-both-ways` §10
- **The QA walker's findings, 11 Dec 2026 (CSCS, the lead's)**: the finish card's "next session" is the next session's
  card (`nextSessionLines`, the card's own reader, lifts done today only, never "today"); an upper/lower week of four or
  six days leads its second lower day with a hinge ("Hinge & Legs"), and the scorer flags a week whose lower main lifts
  are all one pattern (`lower_mains_not_alternated`, new: Selection scores on such weeks are not comparable across it);
  a swap keeps the same movement (substitution group) above the same tier; hip abduction and adduction are
  `isolation_hip`, never a hinge. `test:lower-mains-alternate`, `test:progression-rules` §10. **And (Q2, the same day)**:
  a hypertrophy week's squat day trades its carry for a chest press or a row ("Squat & Legs"), a fat-loss week carries on
  one day at most, conditioning and functional keep theirs, and a six-day upper/lower week alternates; the scorer flags
  a short hypertrophy week starving chest or back (`short_hypertrophy_upper_starved`, new) and extra carry days
  (`carries_more_than_goal_needs`, new); Profile's schedule asks to rebuild once, when the sheet is done; a testing-week
  lift with its sets logged drops its find-your-weight words. `test:lower-mains-alternate` §5, `verify:profile-fixes`
  §12, `verify:calibration-search` 16. **And (Q3)**: a testing-week lift answered all Easy starts week 2 at the card's
  find-your-weight start; Hard sets never get more reps at the same weight (week 2 keeps the tested range where the step
  lands above them); the testing week's note says RPE 7 (3 reps left) and never "close to failure"; the same weight
  copies the last set's reps however it was filled; a band move has no kg box ("Band"). `test:testing-week-both-ways`
  §11, `test:week-note`, `verify:calibration-search` 9c, `verify:exercise-add` §9
- **The session: his same words, 11 Dec 2026** (CSCS the rulebook's T2/T3/T6/T14/T16): a sport costs a notch of
  recovery only when HARD (stated effort 0.7+, or combat more than twice a week; it replaces the 6 Sep "2+ sessions"
  rule); the scorer's low-recovery time exemption is gone (**time scores for low recovery before 11 Dec are not
  comparable**); **low recovery trains a SHORTER session: the lead's ruling the same day, recorded as CSCS (narrowing
  item 7's top-up for low recovery only)**: about three quarters of a high-recovery peer's working sets, in fewer
  exercises at full sets (never thinned to 2), the main lift and each pattern twice a week kept, the spare time offered
  as optional mobility (`trimLowRecoveryWeek`, `workBudgetSeconds`; the lead's review T1: never required work, each plane
  its own pattern, "elsewhere" counted in DAYS, never out of the push:pull band, `test:low-recovery-trim`); accessories
  start at 3 sets past beginner; resistance exercises capped by length and level; the build-up by pattern and intensity
  (40/60/80%, 3 heavy (sets of 5 or fewer, the range's bottom: the lead's ruling, confirmed), 2 moderate, 1 light, a feeler or nothing for a later lift of a warmed pattern, no empty bar, no
  near-max single), priced 75 s a set, the reserve 3-8 min (8-10 with the prep drill); **a 3-5 min cool-down** in the
  Finish section (open for a beginner and from 60, one tap otherwise, dropped first when time is short, "for how it feels
  and your range of motion", never soreness or lactic acid). `test:session-shape-rules`, `verify:load-session` B,
  `measure:session-shape`
- **Heart-rate zones on a cardio session: HIS, 10 Dec 2026, "I do want heart rates in that… know what zone you're in"**
  (it REVERSES the lead's 5 Dec removal of zone wording for the cardio card; nothing is prescribed by heart rate): opt-in
  on Profile, Training, Heart-rate zones (on this phone, off by default); the maximum from a peak near or above the
  estimate, else Tanaka (never 220 - age), ± 10; the reserve (Karvonen) with 3+ mornings in 7 days; always with the
  talk test; "indicative on the wrist" for rounds or skipping; never with a health condition or pregnancy, **nor when
  the profile could not be read (the lead's review H1: not known is not "none")**; a session peak only within 15 of the
  estimate (no age: two sessions, at most 210); Profile and the card read one source (`useZoneBasis`).
  `test:session-shape-rules` §5, `verify:load-session` C
- **The testing week sets week 2 both ways** (CSCS, mine, 24 Nov 2026, his "some too light, others too heavy"): the
  "How was set 1?" answer is kept on the set; every set becomes an estimated max carried to next week's reps; a Hard,
  short or lighter testing session LOWERS the rest of the testing block (the one exception to "never downward"), a
  heavy low-rep set is never copied into a higher-rep week. `test:testing-week-both-ways`, `verify:calibration-search` 10c
- **A warm-up move weighs the same on every route, and the swing is not halved** (CSCS, mine, 24 Nov 2026, his "8kg was
  way too light"): priced from the person (never the testing week's discount, never its log); a ballistic primer carries
  its easy estimate, the 18 Sep half stays for wrist and forearm drills; a saved plan is corrected on open.
  `test:primer-dose`
- **Sets logged under the wrong exercise move to the one he did** (24 Nov 2026, his live report): chat
  (`move_logged_sets`, names from his words and today's log, never numbers) and the ⋮ menu, one planner, with Undo.
  `test:move-logged-sets`, `verify:wrong-exercise`. Needs the `chat-gemini` deploy
- **Recovery, kit and order survive the late passes** (CSCS, mine, 26 Nov 2026, the scorer read as a coach): on low
  recovery the session cap is three quarters (a beginner's 14, a bad back's 17); a band or improvised move is never
  picked as a copy of a loadable move, or ahead of one still off the session; a lift added to balance the week follows the day's compounds,
  never ahead of a rehab drill; no accessory holds more sets than its day's main lift; the cap keeps a press a
  pull-heavy week needs. **`recovery_volume_not_reduced`, `conditioning_frequency_mismatch` and `load_incoherent`
  counts before 26 Nov are not comparable** (the scorer learnt the beginner conditioning dose, counts working sets,
  and exempts a lift at its implement's floor). `test:quality` now prints which rules moved since the committed
  report and fails on a large rise. `test:plan-faults-nov26`, `docs/plans/plan-faults-nov26.md`
- **His push day of 30 Nov 2026** (CSCS, mine; BACKLOG): a never-logged free-weight compound is priced on today's card
  from the same lift on the other free-weight implement he HAS logged (dumbbell pair ×1.1 to a bar, bar ×0.8 to a pair,
  top of range at RPE 8, only ever raising an estimate, "from a related lift"); a set 3+ reps over the range moves the
  next set by the outgrown rule, not one step; unlogged warm-ups re-derive toward set 1 as it stands and a warm-up is
  never logged at the working weight; a compound that REPLACES later work in place (swap, ban, rebuild, balance swap)
  goes in with the compounds, one rule (`withCompoundPlaced`); sets past the plan read "4 sets done · 1 extra".
  `test:related-lift-price`, `test:set-nudge` §7, `test:ramp-toward`, `verify:warmup-rows` §6, `test:compound-order`
  §3-4, `test:exercise-week`
- **A beginner's session holds at most 18 working sets — his ruling 21 Nov 2026, "yes cap beginners at 18 sets"** (over
  filling the time with lifting): the spare minutes go to optional mobility. It narrows his session-length rulings for
  beginners only. `test:older-beginner` §14
- **A pull-heavy week is not scored as a flaw when the injuries left one
  press** — Ashley's ruling 24 Sep 2026, from three options: don't count it,
  over keeping the flag and over cutting pulling to match. 366 of 379 flags
  were exactly that; a coach prescribes more pulling than pressing when
  pressing is what hurts. Push-heavy is flagged whatever the pool, and
  pull-heavy wherever a second press existed. **This changed what the rule
  measures** — push_pull_imbalance counts before 24 Sep are not comparable.
  `push-pull-score` (13 checks, 5 mutations)
- Activity-shaped plans: only the starting-out walking plan exists, and only
  it is offered — `starting-out`. **It is now RENDERED, since 15 Sep 2026** —
  `planned-activity`, `verify:planned-activity`.
  CORRECTED, measured: this line was true about generation and silent about the
  screen, and the screen was the whole problem. `PlannedActivity` had been
  generated for weeks and **no screen component read it** — every reader asked
  `exercises.length`, so a prescribed twenty-minute walk rendered as a blank
  "Log a walk or other activity" form and was filtered out of the week list
  entirely. Ashley reported the empty card on 15 Sep believing it was about
  cardio; it was already shipping to every beginner. **A capability is not
  "had" because the data exists** — rule 2, one layer lower than usual: this
  one had a generator, a type, a coach that could read it, and no pixel.

**The meal plan, as generated — the same bar, in its own terms**
- Targets from the profile, moved by a seven-day weight average, explained
  when they move, with an endpoint to a deficit — `fat-loss-deficit`,
  `macro-split`, and "explained" since 16 Sep 2026: `target-change-notice`
  (19 checks, 9 mutations). CORRECTED, measured: the notice always EXISTED —
  I reported it missing off one identifier (`anchorMoved`, genuinely dead and
  now deleted) while the notice ran off another (`changedFromPrior`, wired at
  both call sites). What was true is the tag: nothing would have noticed it
  breaking. It now names what each target moved FROM as well as to, covers
  protein, carbs and fat rather than calories alone, and comes from the shared
  phrasebook instead of two hand-written copies.
- **And the meals FOLLOW the targets when those move — both surfaces since
  17 Sep 2026.** His two rulings that day: **tell him and offer to refit**
  (from four options — not silently, not automatically, not by swapping the
  meals out), and **stay quiet until the drift is real, then resize** (from
  three) — same meals, adjusted amounts, so the shopping list stays valid and
  saying yes costs nothing.
  CORRECTED, measured, and the correction is the useful part: "meals never
  follow a moving target" is FALSE. `assembleDay` is pure, runs on every
  render, re-searches the pool against current targets and repair-scales its
  largest unpinned slot — absorbing roughly 0.8x to 1.4x of a day's own size
  without a word, which is the anti-nag ruling working. A 5kg weight drift is
  3.5% and lands there; what it cannot absorb is accumulation.
  **THE ENGINE SHIPPED WITH NO CALLER**, correct and measured and unreachable,
  and 50 green checks said nothing about it. Same family as the walking plan
  and the goal, one layer earlier — so the gate now has a section whose only
  job is to fail when a module has no screen.
  A GOAL change is deliberately refused here: it moves calories x1.36 while
  protein stays x1.00, so a proportional resize reaching the calories drags
  protein from 157g to 239g against a 160g target. **A resize only ever works
  when the SHAPE held and the SIZE moved**; a goal change regenerates instead.
  `meal-refit` (91 checks, 16 mutations), `verify:meal-refit` (25 checks, 5
  mutations), `coach-parity`. Needs the `chat-gemini` deploy for chat
- **A much deeper pool, served from a weekly menu: his request 9 Nov 2026, "much deeper ... not only 14"** (replaces his
  28 Sep "seven"; settles "seed fresh plans" for seeding): every library dish that suits the person, up to 100 a meal;
  each rotation week serves from a menu of 8 a meal drawn through the whole pool, so weeks differ. Library 349 -> 709.
  Measured: 20 different dishes a meal over 4 weeks (was 4.4), 97% of days on target (was 75%). `test:meal-menu`,
  `verify:deep-pool`, `measure:deep-pool`, `docs/plans/deep-meal-pool.md`. **And a bare "Greek yoghurt" is asked
  about: his ruling 9 Nov 2026, "Ask which"** (fat-free, low-fat or full-fat), never guessed. `test:greek-yoghurt-asked`
  **And plain beef mince is asked about: his ruling 10 Nov 2026, "Ask"** (5, 10, 12, 15 or 20% fat, "it says on the
  pack"), never guessed; the meal writer names the fat of both. `test:mince-asked`, `test:food-figures`
- Meals hit targets from real foods, dislikes honoured, allergens
  filtered with stated limits — `food-dislike-is-a-ban`, `food-db-parity`,
  `diet-tag-sync`, `meal-swap-rotation`, `meal-addition`, `meal-food-add`, and since 11 Oct 2026 an ingredient line is costed and tagged only when
  every word in it is accounted for (a dish is a miss, never one of its
  ingredients) — `ingredient-lookup`. **And counted in the state the card
  tells him to weigh it, since 15 Oct 2026 (H32)**: a STORED meal's numbers are
  worked out again from its own lines on every read, because the card, the day
  and the day search had been reading numbers stored before the table knew
  "raw" and "dry" ("177g raw chicken breast" costed as cooked breast). Kept
  whole when the lines cannot be costed as well as a new meal, never mixed; a
  line naming a state the food has no figures for is a miss, never the wrong
  state. Library as written: 0 of 290 affected; written raw/dry the way the
  meal writer is told to, 149 of 290, median 15% off. His own pools are
  unmeasured (no database here). `meals-costed-as-weighed` (20 checks, 17
  mutations), `verify:meal-costed` (8 checks, 8 mutations),
  `measure:meals-costed-as-weighed`
- **And a different day tomorrow** — since 19 Sep 2026, on Ashley's "fix the
  variety". CORRECTED, measured: this line said "varied" and nothing had ever
  counted. **1.11 distinct days in a seven-day week; 89.4% of profiles ate the
  identical day every day.** The variety preference existed, was documented and
  was tested — and was a `0.01` penalty added to a macro-distance score against
  a median gap of `0.033`, so it could only win an almost exact tie. **An
  argument that is not passed and an argument that does nothing look identical
  from the call site**, and I reported the first before checking the second.
  Now a SORT KEY rather than a penalty, applied only among combinations already
  inside the tolerance bands — the app's own definition of a correct day — so
  variety costs nothing real and can never buy a day that misses its targets.
  Outside tolerance nothing changed. 3.98-4.51 distinct days after, and days
  inside tolerance went UP (86.2%→95.3% on the loosest fixture), because
  fit-first could previously prefer a combination that scored well overall
  while busting one band. "Yesterday" comes from the DATE, not from what was
  logged, so somebody who never logs still gets a different dinner.
  **CORRECTED 27 Sep 2026: Ashley saw the same meals every day.** The 3.98-4.51
  came from a fixture that built every pool from the SAME targets it was then
  assembled against, out of one chicken breast with invented macros. Real pools
  are sized to the targets of the day they were made, and targets move. With
  dishes built from real foods and the targets 10% away, the 19 Sep code served
  **1.11 distinct days and 89.5% identical weeks — the original defect, back —
  while 126 of those 179 weeks still read "on target"**, because the resize ran
  after the choice, on the one winner. Now the search judges the day it will
  SERVE: a resize of 0.75-1.35x on the largest free dish can make a correct
  day, and off target a different day within 3 points of the closest beats the
  same day again. After: 3.28 distinct days at 10% drift, 15% identical weeks,
  and MORE days on target, not fewer (73%→77.5%). Still named: about 1 pool in
  8 has exactly one on-target combination and serves it daily, by design; more
  dishes fix that, not a looser rule. **A variety measurement whose pool and
  targets can never disagree cannot see the commonest way variety dies.**
  Numbers before 27 Sep are not comparable (fixture changed).
  **CORRECTED AGAIN 28 Sep 2026: "distinct days" cannot see a dish come
  back.** A day counts as different if any one slot differs, so Ashley saw
  "the same meals in a slightly different order" on a strip that metric
  scored 4.3-5.5 of 7. Measured by DISH (`measure:meal-repeats`): about 10.5
  dishes in 28 servings a week, and 7.8 back the very next day with
  leftovers off. The ranking now avoids yesterday's dish first, then the
  last three days, then his likes, then prefers the longest rested across
  six days: 6.2 next-day repeats, and a 5-dinner week uses all 5. 74% of
  what remains is forced by the targets, and only deeper pools cure that; at
  7 options a slot the on-phone search is about 3.5x slower, so that is not
  built. **A variety number must count the thing the person sees**: here,
  the dish on the plate, not the day's label.
  **CORRECTED AGAIN 29 Sep 2026: an EDITED COPY of a dish is not a different
  dish.** An edit stores a new option beside the meal ("Bowl + 1 sachet
  honey"), and every variety rule compared dishes by name, so the copy read as
  a change from its base. Measured: an edited copy made the same dish repeat
  back to back 601 times in 1,080 days against 524 without it, while the count
  of identical names FELL to 395: variety scored better and got worse. Dishes
  now have an identity (`meal-dish-identity.ts`): a copy shares its base's,
  found by name so it reaches the plan he already has, and only for options
  tagged `user-requested` with an edit connector after the base's name, so two
  GENERATED dishes named alike stay two. `docs/plans/dish-identity.md`.
  `meal-variety` (122 checks; the identity section has 12 mutations),
  `measure:meal-variety`, `measure:meal-repeats`
- **Upcoming days: see, swap, shop** — both surfaces since 27 Sep 2026.
  Ashley: *"I can only see today's meal ... I can't add things to the grocery
  list for future meals so I can plan ahead."* His ruling, from three options:
  a day strip across the top of Nutrition. Every day is the SAME derivation as
  today (one hook, `useMealDays`, shared with the browser harness so a driver
  runs the app's code), a swap pins that date only, and adding a day to the
  list RECOMPUTES the list for the days it covers rather than appending, so
  nothing is counted twice. The coach sees the same six days, takes a date on
  its swap, and has `add_day_to_grocery_list`. `meal-days` (49 checks, 18
  mutations), `verify:meal-days` (40 checks, 8 mutations), `coach-parity`.
  Needs the `chat-gemini` deploy for chat
- **And what he likes comes first** — both surfaces since 27 Sep 2026.
  His ruling, from three options: **a likes list plus hearts**. "Foods and
  meals I like" sits on Profile above "Foods to avoid". The coach records the
  same row, and a hearted meal counts as a like. Nothing is learnt from logs or
  swaps: he ruled that out. A like is a SORT KEY, ranked after variety and
  before the resize, so among correct days one with a like wins. It can never
  buy an off-target day or the same day twice. The old 0.01 penalty it
  replaced could only win a tie, the variety defect's shape, still sitting in
  the likes path. New meals are steered by it. A like that clashes with his
  diet or a dislike is left out before the generator sees it, and verification
  is unchanged. **And a like never picks a meal he now avoids**: kept meals
  survive a regenerate unchecked, so every pool the app assembles from is
  marked by the meal card's own restriction check, once, and a marked meal is
  never liked. Every like counts whatever hardness the coach filed it at, and
  likes match through the dislike filter's own matcher. `meal-likes` (62
  checks, 34 mutations), `verify:meal-likes` (20 checks, 9 mutations),
  `soft-preferences` §4 (real-food fixtures, 11 mutations). Needs the
  `generate-meals` deploy for the steering; the ranking works without it
- **A kept meal he now avoids is not served** — both surfaces since 27 Sep
  2026. His ruling, from three options: **stop serving it**, over keeping it
  on the plan with the card's warning and over asking when the restriction is
  added. A heart or a meal asked for by name survives a regenerate unchecked,
  so the day's pick never serves one that breaks a CURRENT restriction. A pick
  for a date naming it is set aside, not deleted, and lifting the restriction
  brings both back. Both swap routes already refused it. The mark comes from
  the meal card's own check, in ONE hook shared with the browser harness. A
  slot where every saved option clashes says so and offers Redo, rather than
  going quiet; Profile keeps the heart, marked, with a line saying why.
  `kept-meal-restriction` (22 checks, 12 mutations), `verify:kept-meal`
  (17 checks, 5 mutations)
- **Seven options a meal, and more for a plan that already exists** — since
  28 Sep 2026, his two rulings that day, each from three options: **seven**
  (over five and ten) and **"Button, keep today"** (over re-picking
  everything, and over no button). New plans ask for seven, in requests of at
  most 28 dishes, because a reply cut off mid-dish loses the whole round. A
  plan made at five is OFFERED the rest on Nutrition, never topped up
  unasked; the new meals carry a first day (the day after today and the last
  shopping-list day), and every day before it is worked out from the pool as
  it was, so today and the shopped-for days do not move by a gram. **Holding
  a day by its dish names was measured and rejected**: two days in three at
  10% drift carry a dish the search resized, and a name brings back the
  stored portion. A leftover lunch now always comes from the dinner actually
  served the night before, which also fixed a swap leaving "Last night's
  dinner" on a dish nobody cooked. **Both surfaces since 29 Sep 2026** (he
  asked for the coach's half the day after the button): `propose_meal_top_up`
  runs the same function as the button, App works out what is short once and
  hands it to both, and the card names what stays and the day the new meals
  start before the tap. A complaint ("it's the same dinners") gets a reply and
  an offer; the card comes on his yes. Needs the `chat-gemini` deploy for chat.
  **And seven dishes of which two fit is not seven options — both surfaces
  since 30 Sep 2026**, on his "all the days' meals look very similar". A meal
  can hold seven dishes and serve two, because the rest no longer land a day
  on his numbers (targets move after meals are made): measured, a dinner with
  fewer than three that fit served 2.7 different dinners a week against 4.0.
  His ruling, from three options: **speak when fewer than three fit**, the
  same button and promise, never unasked. "Fit" is the assembler's own test
  (the dish pinned, the day it would serve inside the bands). Mine: the ask
  aims at five that fit, and a pool is never taken past ten (the search costs
  a week about 3.4x more at ten than at seven). One `TopUpPlan` is worked out
  once and handed to the offer and the coach's card. NOT confirmed on his own
  plan: his saved meals cannot be read from a cloud session, so the cause of
  HIS week is the likeliest one, not a proven one. Needs the `chat-gemini`
  deploy for chat.
  **And a NEW plan's dishes are held to the same day test, since 2 Nov 2026**, on his "why are the meals not fitting
  when that's just what the app prescribed": each round's dishes that cannot land a day are dropped and replaced
  while a round is left; never when nothing in a meal fits, never in the last round. `test:meal-fresh-fit`,
  `measure:meal-fresh-fit` (66% -> 86.5% of a new plan's dishes land a day).
  `meal-pool-size` (22 checks, 11 mutations), `meal-top-up` (131 checks, 30
  mutations in section 8), `verify:meal-top-up` (44 checks, 7 mutations),
  `verify:chat-top-up` (55 checks, 7 mutations), `meal-days` §3b
- **A library of our own meals behind "more options"** — both surfaces since
  30 Sep 2026, on his "search the Internet for hundreds of meals". His ruling,
  from three options: **write our own and check them**, over an open recipe
  dataset and over copying sites (this cloud session cannot reach recipe sites
  at all, the app recomputes every macro from its own food database and never
  reads anyone's numbers, and the ingredient reader COSTED ounces, pounds, kilos,
  litres, cans, cups and "half" wrongly while coverage still read 100%: 31 of 53
  ordinary lines measured 1 Oct, FIXED the same day, see "An amount is
  understood or it is asked about" below). 290 original dishes (188 on 30 Sep, 102 lean ones added 1 Oct), no macros in them, used FIRST on the add path
  only (the button, the swap list's find more, the coach's top-up) and the meal
  writer asked only for the shortfall; every dish goes through the same
  `verifyProposal` for the person. **MEASURED, AND IT IS THE POINT: a dish the
  app ACCEPTS is not a dish it can SERVE.** Acceptance asks for the protein
  floor; a day is on target at 0.95-1.15x (0.95-1.10x since 18 Oct, M59). Raw dishes carried 1.2-2.1x a meal's
  protein, a top-up said "added 6" and the week showed none. So each dish is
  first re-portioned to the person's own meal (protein and carb foods only,
  within a cook's "same dish") and PROVED through the scaler, which took
  servable from 73-87% (model only) to 94-99%. Named limit: high-energy,
  lower-protein targets get few good dishes; more low-density dishes fix that.
  **AND EVERY DIET GETS A DEEP POOL, since 3 Nov 2026**: 59 everyday-cuisine plant dishes and dairy-free snacks took
  meals under seven dishes that land his day from 32 of 192 (vegan, vegetarian, dairy-free) to 0, because the pool's
  one-adventurous-cuisine cap had left a vegan five lunches. `test:meal-library-depth`, `measure:meal-library-depth`.
  Not built: the model-driven builder script (his machine, key needed), seeding
  fresh plans (his), a "from our library" label, and the ingredient-amount
  reader, which must land before any OUTSIDE recipe text is accepted.
  **LEAN DISHES, 1 Oct 2026:** the 188 were all protein-dense (leanest 7.1 g per
  100 kcal), so 3,040 kcal / 160 g (5.2 g per 100 kcal) had 6 good lunches; the
  102 carb-forward ones took it to 30. **Written by feel at "5-6.8", 29 measured
  3.3-4.7**: legume-and-rice dishes are leaner than a cook feels and no fit can
  lift them past the protein floor. And a counted "1 bagel" or "1 wrap" strands a
  lean dish, because the fit moves only grams. `meal-library` (89 checks, 60
  mutations), `measure:meal-library`,
  `verify:meal-top-up` §8, `verify:chat-top-up` §8.
  `docs/plans/meal-library.md`. Frontend only: no edge function, no migration
- **An amount is understood or it is asked about — both surfaces since 1 Oct
  2026**, on him "the unit fix", with two rulings from his "ask me, then build
  it", each from options: **a line the app cannot read, typed into an own meal or
  told to the coach, is asked about** ("how many grams?", nothing saved until he
  answers), over refusing and over estimating; and **"understood" now means the
  food AND the amount**, over leaving the meaning alone. MEASURED first: 31 of 53
  ordinary recipe lines were costed more than 25% wrong while coverage read
  99-100%, because coverage is weighted by mass and the mass is the misread
  number (8 oz of chicken read as 8 g: coverage 0.993, protein 10 g of about 70).
  One zero-import reader (`ingredient-units.ts`, a synced copy for the coach's
  function) converts only what has ONE answer (oz, lb, kg, l, fractions, ranges,
  "2 x 150g", a stated pack size, an amount written last) and hands anything that
  depends on the FOOD (a cup of oats, a tin of tuna, a handful of rocket, a
  carrot) to the food's own table, which is understood or flagged. Nothing is
  guessed: pint, knob, "some", "to taste", juice of a lemon, and a cup, can or
  handful of a food with no such weight are unread. `verifyProposal` refuses a
  dish with an unread line in EVERY mode, including his own portions; the coach's
  `log_meal` asks before it adds up; the meal writer's and the coach's prompts no
  longer ask for ounces or cups. The coach's food-database copy had silently
  drifted (3 eggs: 5 kcal there, 233 here) and is now byte-identical, held by a
  gate. The diet path did not get more permissive (asked over 106 lines and 22
  diets). **Counts of "covered" before 1 Oct are not comparable.** Not built:
  repairing stored meals (no live users), the grocery list's display of an old
  misparsed line. `ingredient-units` plan: `docs/plans/ingredient-units.md`.
  `test:ingredient-units` (42 checks; 64 mutations across the reader, the food
  weights, the refusal, the ask, the coach, the prompts and the amount setter, all
  caught, eight only after a case where the thing binds was added), `verify:unit-ask` (15 checks, 10
  mutations). The coach's half is held by source checks only until `chat-gemini`
  is deployed. Needs the `chat-gemini` AND `generate-meals` deploys
- **The shopping list: picking 3, 7 or 14 days rebuilds it at once ("Rebuild at once"), and Clear and Rebuild each
  say so with an Undo ("Undo line")** — his rulings 8 Nov 2026. `verify:grocery` [5]-[6]
- Grocery list follows the meals — `grocery`, and since 19 Sep 2026 it follows
  the ones the tab will actually SHOW: both surfaces and the resize trial read
  one rotation from one pure builder, so the list cannot shop for a week the
  screen will not serve. Parity by construction, the `meal-refit` pattern.
  CORRECTED 27 Sep 2026: "by construction" held for today only. The list
  walked its own days and honoured swaps on today alone, which the day strip
  would have turned into shopping for a meal Monday no longer had. It now
  builds every date with the tab's own day function and that date's picks.
  CORRECTED: this file and the module's own header credited the list with
  "realistic variety" it never had — it threaded the history forward correctly
  and got the same day seven times, like everything else
- **How to cook it** — since 19 Sep 2026, `screen only` and honestly so.
  `generate-meals` had always asked the model for a method and always received
  one; it was read twice (is this too heavy for breakfast, is it quick or
  standard) and then thrown away, with no field on the option and no column in
  the table. **The interesting half is refusing a wrong one**: the app rescales
  every proposal by up to 2.5x, so a method naming an amount describes food the
  ingredient list may no longer contain — a number the app never verified,
  printed beside numbers it did. The prompt asks for technique with no amounts;
  anything still naming a mass or volume is dropped WHOLE, and the rule runs
  again at display time for the same reason the dietary re-check does.
  `meal-method` (31 checks, 19 mutations), `verify:meal-method`. Needs the
  `generate-meals` deploy; until then new meals arrive with no method, which is
  the honest empty state. **And since 11 Oct 2026 the steps are checked like the
  ingredients**: a method naming a food he must not eat, or a food the dish
  does not have, is not shown (the whole method, never one sentence), at
  verification and again on the card — `meal-method-check`, `verify:meal-method` §4
- **A diet that filters food but not the numbers SAYS SO where it is picked** —
  since 20 Sep 2026. Keto and Low-carb are real food filters (bread, pasta,
  rice, potatoes, oats, beans and added sugar are refused, probed one by one)
  and they move NO target: carbs are the remainder after protein and fat,
  floored at 50g, and `FAT_PERCENT_RANGE` is capped at 0.35 so the split cannot
  be forced into a ketogenic shape through the wrong derivation order.
  Measured: a keto profile's carb target is 150-370g, 25-57% of energy, against
  the under-50g ketosis means.
  **Ashley's ruling, from four options: say it on the setup screen** — over
  building a real ketogenic derivation, over removing Keto from the list, and
  over leaving it, where the coach told the truth only when asked. One sentence
  in the phrasebook, rendered under the picker on setup AND Profile, and only
  when one of those two is selected. `coach-voice` §8 (19 checks, 8 mutations),
  `verify:setup-answers` §8 (10 checks, 5 mutations).
  STILL TRUE AND NAMED: there is no ketogenic derivation, and the keto filter
  is the low-carb filter — fresh banana, grapes and mango pass it, which the
  sentence admits rather than hides
- **Lunch and dinner are the same size on three meals, so no meal carries a lopsided share of the protein** (his
  "Build it", 24 Nov 2026, after a 67 g lunch; the split is mine, CSCS): 0.30 / 0.35 / 0.35, every macro at the meal's
  calorie share; a leftover lunch is the dinner portion. An exactly even protein split was measured and not kept (a
  heavier breakfast, a fifth fewer breakfasts). `test:meal-protein-spread`, `measure:meal-protein-spread`
- A measured floor for meals — `meal-quality` exists but needs a live
  database, so it NEVER runs in a cloud sweep: `UNGUARDED` in practice

**Changing one exercise** — every operation, from the screen AND the coach
- Replace it, today or for the block; alternatives real, on other
  equipment; a loaded lift never replaced by an unloaded one by default —
  both surfaces; `swap-target`, `slot-replacement`,
  `single-implement`, `verify:swap-request`
- **And the shortlist no longer hides an option for TRAINING STYLE** — since
  18 Sep 2026. Ashley, next to a leg-curl machine on a functional plan, was
  offered two sliders and a band: all three machine leg curls are tagged
  bodybuilding, and the style stage of the pool filter removed them outright.
  Measured that day: 31 of the catalogue's 45 machine and cable entries carry
  no functional tag, so it is a convention and not a slip — retagging them
  would change what every functional trainee is PRESCRIBED.
  **His ruling, from three options: show them, marked**, over retagging the
  machines and over leaving the search box as the only route to one. Style is
  the only one of the four filter stages that may be relaxed, and
  `stageStyleFilter`'s own comment says why: *"style is a preference, not a
  safety constraint"*. Equipment, injuries and skill still remove.
  **AND HIS SECOND RULING THE SAME DAY, because the first broke an earlier one
  of his.** Sinking off-style options put a matching SLIDER above a
  non-matching MACHINE — a loaded lift offered bodyweight replacements first,
  which is exactly what his 10 Sep rule exists to prevent (measured: 8
  movements in the hybrid catalogue). From three options: **weight always
  wins.** For a lift carrying a number, every loaded alternative comes first
  whatever its style, each marked on its own row; the unloaded ones follow.
  So the sort keys, outermost first: loaded, style, stated likes, implement
  quality, the ranker. `swap-style` (28 checks, 14 mutations),
  `verify:session-edit` §8, `single-implement`
- **A machine at his gym is a swap option: his ruling 4 Nov 2026, "Machines swappable only"** (from four options; it
  partly REVERSES "Searchable, log-only" below for machine, cable and Smith versions): 477 versions are found by the swap
  and add search and the coach, priced as the machine they are a version of (one-sided ones per side), never generated.
  Free-weight versions stay log-only; no "add your own"; lever squats stay log-only (no price category). Eight gym
  machines with no parent are catalogue entries (Smith RDL, row, shrug, hip thrust, calf raise; machine pullover; ab
  crunch machine; cable front raise). `test:machine-versions`, `verify:machine-swap`,
  `docs/plans/machine-versions.md`
- **And a swapped-in lift is priced like the plan's own** — since 2 Nov 2026 (CSCS delegation): with no logged
  history, an incoming lift in a plan with a calibration week starts at the calibration price in every week, as the
  plan's own unverified lifts do. Measured 62 of 200 swaps over 1.5x the plan's own figure before, 0 after.
  `test:replacement-prescription`, `docs/plans/swap-load-anchor.md`
- **A ban tapped during today's running session takes it off that session** when none of it is logged yet (his report
  24 Nov 2026; rebuilds still never redraw a running session). `test:ban-running-session`, `verify:ban-running-session`
- Ban it from every future plan — **both**; `audit-fixes`, `silent-writes`,
  `coach-parity` §3. CORRECTED 15 Sep 2026, measured: this said `screen only`
  and quoted the decline "NOT WIRED UP YET… point the user at the ban button"
  at `chat-gemini:598` / `:3087`. Both line numbers are from the stale note and
  neither is a decline today — the tool proposes (`:3400-3432`, returning
  `kind: "propose_exercise_ban"`), wired 14 Sep on Ashley's instruction as the
  last thing a screen could do that chat could not. The 11 Sep correction that
  stood here was right when written and was never revisited after the fix
- Add one to a session AS PART OF THE PLAN — both surfaces since 13 Sep 2026.
  His ruling that day, from three options: **add it and say the session is now
  longer** — you asked for the exercise, so you get it, and the app never
  quietly removes work to pay for work you requested. And his second, on the
  picker: **show everything, warn me** — the suggested list is the constrained
  pool, the search box beside it reaches the whole catalogue and states the
  clash on the row, which is what swap already did. Logging extra work
  (`AddUnplannedWork`) is still the different thing it always was: it never
  joins the plan. **And an addition moves no other day** (7 Nov 2026, CSCS: the week-balance pass is skipped, as on
  a reorder; the card states the balance cost instead). `exercise-add`, `edit-keeps-the-bar`, `session-edit`,
  `coach-volume-schedule`, `verify:exercise-add`
- Remove it from one session without banning it — both surfaces since 11 Sep
  2026; asks whether to drop it or put something else there (his ruling);
  `session-edit`, `verify:session-edit`
- Move it earlier or later within the session — both surfaces since 11 Sep
  2026, a superset's halves travelling together; `session-edit`,
  `verify:session-edit`. CORRECTED 13 Sep 2026: the line below used to say
  moving re-ran the coherence passes. It did not — it rebuilt the warm-up and
  nothing else. It does now, through the shared tail
- Change its sets, reps or weight for today — via logging only (extra sets,
  typed numbers); the plan itself is not edited
- **A set logged after Finish is added to the finished day: his ruling 8 Nov 2026, "Add to it"** (over reopening the
  workout and over asking each time). The day stays Done everywhere and its count goes up. `verify:qa-training` T2
- **Log the build-up as well as the working sets** — `screen only`, since
  17 Sep 2026. Ashley's ruling that day, from three options, standing in the
  gym: **a box for every set, labelled** — Warm-up 1, 2, 3 then Set 1, 2, 3,
  the build-up marked so it never counts toward the weight going up. **It
  REVERSES his 7 Sep ruling** ("tick them off, don't record them"), which was
  made about a strip of chips before anyone had watched a real lifter run out
  of rows; he was told it was a reversal and chose it anyway. The tickable
  strip is gone from today's card and survives read-only on browse and peek.
  A warm-up row is filtered out of volume, personal bests, progression and
  history by construction, so logging one changes no number the app shows
  back. `working-sets`, `ramp-visibility`, `set-plausibility`,
  `verify:warmup-rows`, `verify:ramp-readonly`.
  **And all of a lift's warm-ups in one tap: his ruling 2 Nov 2026, "One tap for all"**, from three options (over one
  tap each and over unrecorded warm-ups): "Log all N warm-ups" logs every open row as written; the boxes stay.
  `verify:warmups-one-tap`, `measure:tap-count` (26 → 23 taps for a 19-set session)
- **The next set's reps copy the set just done: his ruling 27 Nov 2026, "Copy the last set"** (over the bottom and the
  middle of the range; it REVERSES the bottom-of-range blank for a row whose weight is carried): capped at the top of the
  range, never when the nudge moved the weight; the box, the tick, the Log set button and the watch read one rule.
  `test:set-row`, `verify:set-nudge` 2c-2d. **And the watch follows the phone's next set** (`verify:watch-sets` 2f)
- **The next set moves with the reps just done: his ruling 23 Nov 2026, "1"** (over a question after every set and over
  leaving it): 3+ reps over the range's top moves the next set up one step, 2+ under its bottom down about 5%, with a
  line saying why; no tap, the once-per-lift question stays. Not in a testing week, deload, first session back, or a
  ramped prescription. `test:set-nudge`, `verify:set-nudge`
- **A bodyweight lift moves on from his log** (CSCS, the lead's, 4 Dec 2026, his "week 3 and pull ups haven't gone
  up"; revised on the lead's review the same day): every PRESCRIBED set at the top (or "Too easy") earns a harder
  version: +2.5 kg OFFERED, and each later belt step offered too, only where the plan's own belt gates allow it this week
  (`addedLoadAllowance`: loading phase, 10 reps or fewer, legs 15, past novice, no deload or testing week) and not a first
  session back, pregnant or a rehab move for a flagged joint, under 0.35 of body weight and his heaviest implement, with a
  hang that fits the movement; else beat the lowest set by one, up to 20. NOTHING SLOWS A LIFT THE PLAN DOES NOT (the
  3-second lowering is gone). "Too hard" holds, twice running on a belt comes down 2.5 kg; two sets under hold; a deload
  shows bodyweight; a last session from a deload, testing week or previous block is no history. "+15 kg" on Log set.
  One reader for the card and the coach. `test:bodyweight-progression`, `verify:bodyweight-next-step`
- **The user simulator's engine findings (CSCS, the lead's, 4 Dec 2026)**: a logged working set is never reclassified by
  weight (since warm-up rows, 17 Sep 2026); the first session after a deload starts from what he lifted; a deload beats a
  lift's own "held at"; the set nudge stops at the implement's ceiling; a swap to another prescription type re-derives
  its reps; a lighter workout of his own never drives the plan's next weight (`planSessionSets`); the effort answer is
  the last set that carries one, and the next weight is judged on the PRESCRIBED sets; a never-logged lift's first
  session opens at no more than the testing week's price, as a find-your-weight session. Dumbbell pair presses take 0.85
  of the bar; "Shrugs" is the barbell lift. Measured on `sim:users` (S1). `test:sim-findings`, `test:pair-prices`
- **A warm-up suits the day's own lifts, on every route** (CSCS, the lead's, 4 Dec 2026, his Ankle Alphabet pull day):
  one definition (`dayLiftPatterns` + `warmupSuitsDay`) for generation, rotation, swap and rebuild; a pulse raiser suits
  any day; a warm-up slot never falls through to a lift or cross-training; a rehab drill swaps only for one for the same
  joint. **`load_incoherent` and primer-fit counts before 4 Dec 2026 are not comparable** (pairs compared at their bar
  figure; Ankle Alphabet rehab-only). `test:warmup-fits-day`, `measure:warmup-fit`, `test:pair-prices`
- **A finished rest clears itself: his report 22 Dec 2026** ("until I dismiss it"): one box on the tab bar (or the row under
  the set) that counts, says "Rest done · Set 3" in the same place and size, and goes after about ten seconds of being
  looked at, or at once when he gets on with it; ±15 s everywhere; no rest after the session's last set, whose fixed
  button is Finish session. One rule each: `isRestOverrunExpired`, `session-next.ts`. `test:rest-bar`, `verify:rest-bar`
- **The faint numbers in the boxes say whose they are** — `screen only`, since
  18 Sep 2026. Ashley, reading his own dumbbell rows: *"Last sets prescribed
  were sets of 11 reps. Is thay correct at the end of a exercise?"* Nothing had
  prescribed 11. The 9, 11, 11 were his OWN last session, drawn in exactly the
  grey the app uses for a suggestion on a row with no history — two different
  things, one appearance. **His ruling that day, from three options: mark them
  "last time"**, over moving them out of the boxes to a line above the sets and
  over emptying the boxes; both of those cost the one-tap repeat, which is the
  reason the numbers are there. The marker is on the row, only where history is
  actually driving the boxes, never once the row is saved and never on a
  build-up row. `last-time`, `verify:one-number` §8

**And every change to an exercise made on the screen can be put back** — since 8 Nov 2026 (QA walk T7, him "every change
previews and can be undone" in the shape of his "Undo line" rulings): a swap, removal, move or addition shows one line
with an Undo that follows the coach card's put-back rules (only while the weeks are as the change left them, ten
minutes). `test:screen-edit-undo`, `verify:edit-undo`

**Every change to an exercise lives in one menu** — his ruling, 14 Sep 2026,
from three options, after reporting that swapping sat outside the "⋮" while
moving, removing and banning sat inside it: **all of them behind the ⋮**, over
making them all inline and over keeping swap in both places. The line is
"changes to the plan go in the menu", not "links go in the menu" — the plate
calculator changes nothing and is reached mid-set, so it stays on the row.
Browse already worked this way; today's card was the odd one out.
`verify:session-edit` §1f-1h, which reads BOTH halves — that swapping is in the
menu, AND that no change-verb is left loose on the row, because "it is in the
menu" stays true when a copy is also left outside it.

**Your own workout, on any day — his request 25 Nov 2026** ("on a blank day ... just be able to start exercising"; "a
separate workout", not sets added to the plan's): Start it today (rest day, or "a separate workout" beside the plan's) or
log one on a past day; add exercises as you go, tick sets, your own rest by hand, cardio, Finish. Its sets are ordinary
sets in numbers of their own, 51 to 100 (circuits from 101; since 23 Dec 2026, never the plan's); a plan day stays the
plan's. **A day swapped for one belongs to it from its first set on every reader, and counts once finished (his 8 Nov
"Count it as a session")**: one place says so (`own-day.ts`); the plan's session counts only its own sets. `test:own-day`,
`verify:own-day`. **"Both"** (his, for step 2): saved
workouts in a list AND optionally on a day; BUILT (Start opens Empty or a saved one; "Plan a workout" a day ahead; phone
first, `own_workouts` where phones meet). `test:own-workout`, `verify:own-workout`, `test:rls-local` §11,
`docs/plans/own-workouts.md`. Needs the `own_workouts` migration

**Changing one workout**
- **A workout for a time he names is for that time, and a no-kit one is the app's design** (Builder E15, 10 Dec 2026, his
  "no time for the gym tomorrow morning ... a hotel room workout"; CSCS mine): "tomorrow morning", a weekday or "tonight"
  is the day it is saved for, never "start now" (`workout-when.ts`); a day holding a plan session asks "Instead of
  tomorrow's <session>" (the day-swap road, with Undo) or "As well as it"; a home or hotel session is built by
  `no-kit-session.ts` (warm-up, the day's main pattern first, core, an optional interval finisher last); a card never
  describes the screen; a timed-out card offers "Offer it again". `verify:hotel-tomorrow`, `test:grounded-advice`.
  Needs the `chat-gemini` deploy
- Move it to another day; it leaves today on every screen — both surfaces
  since 10 Sep 2026 ("What happened?" on the day menu); `session-move`,
  `moved-session-stuck`, `what-happened`, `verify:session-move`,
  `verify:moved-session`, `verify:what-happened`
- Say "I missed it" and have that recorded as fact, distinct from a rest —
  both surfaces since 10 Sep 2026 (his ruling: a missed day stays missed);
  `what-happened`, `training-week`, `verify:what-happened`. Needs migration
  `20260910160000_add_marked_missed` pushed
- Say "I did it, not in the app" — both; the screen logs real sets for a
  PAST day (today's grid is the path for today); `what-happened`,
  `verify:what-happened`; coach `log_history`
- Make today a rest day — both; `what-happened`, `verify:rest-day-race`,
  `verify:what-happened`
- Swap the session for an activity — both, and **it asks first from 15 Sep
  2026**. His ruling that day, from three options: **ask, like the others** —
  the coach shows a confirm card and nothing is written until he taps it. He
  rejected "do it and offer Undo" and "do it silently but honestly". This was
  the only day-verb that wrote immediately: it was built 25 Aug, six days
  before his "record it, but confirm first" ruling, and never came back for it.
  CORRECTED: this line listed `what-happened`, `verify:swapped-day` and
  `verify:what-happened` as if they covered both surfaces. All three drive the
  DAY MENU only — none opens a coach conversation. SCREEN: those three. COACH:
  `coach-promises` §2, `chat-actions` §5 and `verify:activity-swap`, which
  drives the real chat to the card, taps it, and checks nothing was written
  before the tap
- Shorten or lighten TODAY only — both surfaces since 13 Sep 2026. His ruling
  that day, from three options: **protect the main lift and drop accessories**
  — you still squat and squat properly, and the accessory work at the end goes,
  from the bottom up, until it fits. Never below three exercises. And before
  any of that, the day's OPTIONAL mobility goes (23 Sep 2026) — it was being
  kept while real exercises were cut. `today-only`,
  `verify:shorten-today`, `edit-keeps-the-bar`, `session-shortfall`,
  `what-happened`, `coach-volume-schedule`, `filler-yields`.
  CORRECTED the line that stood here: it said the only lightening control was
  the coach's volume change, which reaches to the end of the plan. True, and
  still true — this adds a second, narrower one beside it rather than changing
  that one.
- **Put a cardio session on a day, as part of the plan** — both surfaces since
  15 Sep 2026. Ashley: *"know when to suggest adding a session and when
  something is mentioned in passing"*. His ruling that day, from three options:
  **offer it only when he sounds DEFINITE** — over asking every time (my
  recommendation) and over never offering.
  **THE RULING IS ENFORCED IN ONE DIRECTION ONLY, and that is the part to
  remember.** A hedge ("I might ride Wednesday") cannot produce a card — the
  client refuses before building one, off a written list of 21 phrases, read
  against the WHOLE message rather than the model's chosen quote. The coach
  staying QUIET when it should have offered cannot be enforced at all, because
  there is no turn to inspect: it simply said something else. So the app blocks
  the direction that costs something and the coach exam grades the direction
  that costs nothing. Anything built on a model JUDGEMENT should be split this
  way and the two halves named separately.
  `cardio-session`, `verify:cardio-session`, `coach-parity`
- **A rest day's optional cardio is drawn as a session, under an "Optional · rest day" banner: his request 25 Nov 2026**
  ("so users dont think they are being forced into a workout in their rest day"): the session hero on the day (Start,
  one-tap log), on a past day within two weeks it logs to THAT day, on a day ahead it is a preview ("You can log it on
  Saturday."). Skipping it misses nothing. `verify:rest-day` §8b, §11, `test:peek-recovery`
- **An interval session on the plan runs on the round timer: his ruling 23 Nov 2026, "A"** (over a log line with a
  timer button, from his "start the workout, it starts the round timer ... you log it completed at the end"): a planned
  session keeps its rounds, work and rest; its card has Start (the round timer at those numbers, his countdown), and when
  the rounds end one effort tap logs it under the session's own name, so the day reads done; the round timer's own Log
  session asks the same one question. The coach's card carries the coach's three numbers, else the intervals of the
  reply he said yes to when they fit the session. Another day shows the session as a preview, never one line. A saved
  cardio log now re-reads the week strip. A session with its numbers only in the coach's reason (his Wednesday, 24 Nov
  2026) reads them from there, when they fit its minutes. A day early it stays a preview with no Start: his ruling 24 Nov 2026, "Keep it as is". Drawn as a weight day is (his request the same night): the header, an Intervals row with the effort on the right,
  a bar segment per round and "4 × 3 min hard · 1 min rest". **And on the day it is drawn as a session (his "improve the look of logging cardio, use your
  best judgment", 25 Nov 2026)**: the weight day's hero, three figures (time, rounds, effort), the round bar that fills
  when logged, one big Start, and "Or log it yourself" over the same one-tap row (`PlannedSessionHero.tsx`). **And it can be
  changed for today (his request the same day, "can't do 8x3 ... change it to 6x3")**: rounds, work and rest (or minutes)
  on steppers, everything on the card follows, "Back to the plan" undoes it; the plan is never written. `test:planned-rounds`, `verify:planned-rounds`. Needs the `chat-gemini` deploy
  for the coach to send rounds itself
- **Every planned cardio session starts a timer and logs in one tap: his report 24 Nov 2026** ("add a 30min jog ... a
  workout with timer built in", "even optional cardio on rest days"): rounds on the round timer (read from his own words,
  the coach's reply, or the session's note when they fit), minutes on a countdown tagged with the session; the minutes it
  ran are logged under the session's name. `test:planned-rounds`, `verify:planned-rounds` G-I
- **A round ended before its last round is logged as what was done** (his report 11 Dec 2026; the lead's UX, the rule CSCS
  mine): "End and log" beside Resume and Reset once a round counts (a work interval counts at half its work or more),
  paused or running, card, full screen and the watch; minutes are the time run (no countdown, no pause); the same log
  road as Log session; the note and every screen say "4 of 5 rounds" (`dayShortOfPlan`). A watch save at 0 rounds is extra
  cardio, never the session; the day stays due (the lead's ruling). `test:round-end-early`,
  `verify:round-end-early`, `test:watch-flow`. Needs a phone and watch rebuild for the watch's half
- **Cardio days a week: his ruling 24 Nov 2026, "A, build it"** (over coach only and Profile only): setup asks someone who
  loves cardio how many (0-3), Profile asks anyone; they take training days from lifting down to two (CSCS, mine), one
  intervals / one steady / two intervals at three, low impact by feel, a health condition capped at RPE 7, and count as
  the goal's conditioning; a running goal wins. The conditioning after lifting has the same Start. `test:cardio-days`,
  `verify:cardio-days`, `verify:finisher` 5c. Needs the `cardio_days_per_week` migration
- **Swap the session for a circuit of timer blocks, block by block** — both surfaces since
  8 Oct 2026. Ashley, from the gym: rope, push-ups, sit-ups and the bike off the round timer could
  only be logged as "Intervals". His ruling, from three options: **A, one workout made of blocks**.
  A finished round asks what the block was (names as chips, the timer's minutes, effort asked, the
  shape as the note); "Count this as today's workout" on Tools and Today makes the day swap named
  for the blocks, only while the session is still due; the coach's `propose_circuit_log` is built
  only from rounds, times and an effort HE stated. `circuit-log` (61 checks, 18 mutations),
  `verify:circuit-log`, `verify:round-presets` §26-33. Needs the `chat-gemini` deploy for chat.
  **A swapped day with the activity LOGGED counts as a session done: his ruling 8 Nov 2026, "Count it as a session"**
  (over keeping the streak only, and over leaving it): "Count it as today's workout" had LOWERED the streak (2 → 1) and
  the week ("Session 2 of 4" → "0 of 3"). It counts in the week's "N of M" and the streak; the day still reads swapped.
  A swap with nothing logged stays out of both. It REPLACES the 9 Oct CSCS rule that kept a logged swap transparent.
  `test:history-streak`, `test:workout-scenarios`, `verify:circuit-log` 7b-7c, `verify:history-streak`
- **Cardio is asked about as today's workout only after real work: his ruling 27 Nov 2026, "Only ask after real work"**
  (his walk before the gym took over the weights day): a timer circuit or 20+ min at Steady/Hard is asked "Saved either
  way. Did this replace X today?"; an easy walk is "Saved as extra. X is still on for today." Screen and coach, one
  rule (`couldReplaceASession`). `test:circuit-log`, `verify:circuit-log` §D
- **Log extra cardio already done, as extra, with distance** — both surfaces since 22 Oct 2026 (Sam live test).
  His words: a past-tense run on a lifting day is logged as additional work with effort, and "count it as today's
  workout" is the option, never the default. Distance is a real field (his ruling, 22 Oct, "a proper field"). A
  run while a temporary knee, ankle or hip ease-off is running is ASKED about once, never blocked.
  `extra-cardio` (45 checks, 24 mutations), `verify:extra-cardio` (37 checks, 8 mutations). Needs the `chat-gemini`
  deploy and the `cardio_logs.distance_km` migration
- **Changes in combination, and offline** — since 27 Oct 2026, on his "thorough testing ... under various
  different scenarios". Single changes were all gated; their SEQUENCES, the walk/planned-cardio day, the
  part-trained day and failed saves were not, and eight defects were there (BACKLOG). A chosen rest is transparent
  to the streak; a started session is never redrawn; a walk is a session (`dayHasSession`); every coach confirm
  draws the plan as SAVED (`planAsSaved`); an Undo or Apply that cannot save says so and keeps its button.
  `workout-scenarios` (52 checks, 18 mutations), `verify:workout-scenarios` (17, 3),
  `verify:workout-scenarios-chat` (41, 10). And since 29 Oct 2026 (his "fix them"): **a coach offer is checked
  against the day and the plan at the tap** (`offerStillHolds`; a card that no longer fits turns stale), and **an
  Undo puts back only what is still as the card left it** (weeks fingerprinted on landing; a moved or swapped day
  re-read), his 30 Sep meal-Undo rule applied to the plan. Apply uses the scope that was TAPPED
- Rebuild today's session as a whole, for today — **both surfaces since 16 Sep
  2026**. His ruling that day, from three options: **keep the main lift and
  rebuild around it** — you still do today's main lift at the weight and sets
  prescribed, so the progression thread is untouched, and everything else
  changes. It matches his 13 Sep ruling for shortening, so the app holds ONE
  position on the main lift rather than two; and if the main lift is the thing
  you want gone, swapping it alone already works.
  `session-rebuild`, `verify:session-rebuild`, `coach-parity`.
  CORRECTED, measured: this line gave three reasons it was impossible and TWO
  WERE WRONG. "Nothing regenerates below a whole week" is true of
  `generateMesocycle` and irrelevant — swap, add and remove all change one day
  of a live mesocycle. The day assembler has fourteen parameters, not fifteen,
  and the build never calls it; the cross-day dedupe set is readable straight
  off the week. Only the third held (the cheap route can hand you the same
  exercise twice), which is why this composes the SWAP path once per slot

**Changing one meal** — mirrored from exercise, because meals are plans too
- Replace it, regenerate it, ask for more — both; `meal-swap-rotation`
- Add a food to it — both surfaces since 14 Sep 2026. The exception list said
  this needed free-text entry the screen does not have; that reason was too
  strong. The foods the app can COST are a known list, so the screen searches
  it — strictly more honest than free text, because a food that cannot be
  costed is never offered rather than typed and then refused. `meal-food-add`,
  `verify:meal-food-edit` §5, `coach-parity` §5.
  Add a MEAL to the day — still `coach only`, with the real reason now
  separated from the borrowed one: asking for a dish BY NAME and having the app
  work out its ingredients is a model call, not a lookup. There is no list of
  dishes to search the way there is a list of foods. `meal-addition`
- Remove or replace one food within it — both surfaces since 12 Sep 2026;
  a removal states what it costs and offers 2-3 verified swaps (his ruling);
  `meal-food-edit`, `verify:meal-food-edit`
- Build a custom meal from what is in the fridge — `coach only`; `custom-meal`
- Log what was eaten — both; `meal-log`, `meal-ledger-snapshot`,
  `diary-preservation`. **Taking one off says so, with an Undo: his ruling 8 Nov 2026, "Undo line"**
  (over asking first and over silence); Undo puts back exactly what was logged. `verify:diary-preservation` 8
- Move a meal to another SLOT — both surfaces since 14 Sep 2026, with the two
  rulings it was waiting on. **"Resize it to fit"** (13 Sep), over refusing and
  over leaving the portions alone; and on the slot the meal LEAVES, from three
  options, **"they swap places"** (14 Sep) — dinner becomes the snack, the
  snack becomes dinner, both resized, both new sizes stated before the tap.
  `meal-move`, `verify:meal-move`, `coach-parity`.
  Meals per day and snacks — `screen only` (Profile)
- **Swap a meal with the same meal on another day** — both surfaces since
  29 Sep 2026, his list's item 2 ("Moving a meal to another day. Neither the
  screen nor the coach can do this yet."). His ruling, from three options:
  **they swap places** (Monday's dinner goes to Wednesday and Wednesday's
  comes to Monday), over a fresh dinner for the emptied day and over the same
  dish on both. His 14 Sep slot-move ruling, across days.
  CORRECTED, and the correction is why this was cheap: it was `MISSING` on the
  reason that no screen renders another day's meals, which stopped being true
  on 27 Sep when the strip shipped. A day's meals are not stored at all
  (`meal_plan_picks` names a dish per date and slot over the dateless pool),
  so a move is TWO PICKS, same slot on both days, the same budget: **no
  resize, no new pool option**, which is what the slot move has to do and this
  does not.
  **THE CARD IS READ OFF A TRIAL, NOT ASSERTED.** One builder runs the very
  week derivation the screen runs, once as it stands and once with the two
  picks in, and reports the difference. That matters because a pin re-fits
  the rest of its day, and a lunch that is last night's dinner is re-made from
  whichever dinner is now served the night before (28 Sep), so a swap can
  change a meal on a day nobody named. Before the tap the card says: each
  day's dish, every OTHER meal that changes and WHY (the leftovers of the
  dinner, cooked fresh instead, a different dish so the day still fits, or the
  same dish at a size he would notice), any day the move took off target (a
  day already off is not blamed on it), and that the shopping list needs
  rebuilding when a changed day is on it. The list is not rebuilt behind him
  back (his refit and top-up rulings) and an unreadable list is said, never
  passed off as empty. Refused in plain words: a day outside today plus six,
  the same dish on both days, a **leftover lunch** (move the dinner and the
  leftovers are worked out again), and **today's meal once it is logged as
  eaten**, either way round. Both picks or neither: a second write that fails
  puts the first back, and a put-back that fails is reported as half saved
  with the screen showing what the store now holds.
  **Parity by construction, the `meal-refit` pattern**: `useMealDays` builds
  one controller (`plan`, `confirm`) that App hands to the Move sheet and to
  the coach, and the confirm RE-PLANS against the live week and writes only if
  every day still holds the dish the card named.
  **A COMMENT CANNOT SATISFY A PRESENCE CHECK, and a control wired through a
  hook has no component that names its builder**: the parity gate derives
  "a screen imports the builder" from components, so this row failed until the
  gate was taught that a hook App wires to the tabs is part of the screen path
  (comments stripped from the hooks it counts, mutation-tested).
  **And a DIFFERENT meal on the other day, and an Undo — both surfaces since
  30 Sep 2026**, his "finish the day swap" (Monday's dinner with Wednesday's
  lunch). His 14 Sep slot-move ruling across days: they swap places and EACH
  IS RESIZED to fit the meal it lands in, both new sizes on the card. The two
  picks are the same two picks; what is new is two resized copies ("X (as
  lunch)") made by the slot move's own function, held until the strip ends so
  no other day moves. The sheet shows the other day's meals as chips (the same
  meal already picked); the coach's tool takes `to_meal_slot`. **Undo** puts the
  picks back only when BOTH days still hold what the swap wrote (else it says
  so and touches nothing), leaves a meal of today's he has since logged as
  eaten alone, and removes a copy only once no pick names it. The sheet's Undo
  lives on the row and goes when he taps another day; the coach receipt's
  stays on screen. Same controller for both (`plan`, `confirm`, `undo`).
  `docs/plans/moving-a-meal-to-another-day.md`. Needs the `chat-gemini` deploy.
  `test:meal-day-move` (169 checks; 44 mutations on the swap, 33 more on the
  different-meal swap and Undo), `verify:meal-day-move` (76 checks; 17 + 13
  mutations), `verify:chat-day-move` (69 checks; 8 + 6 mutations), all caught,
  one only after the driver gained a check for the option count an Undo left
  behind; `coach-parity`
- Scale a portion — both surfaces since 12 Sep 2026, the same row menu;
  `meal-food-edit`, `verify:meal-food-edit`
- Resize the WHOLE DAY back onto the targets — both surfaces since 17 Sep
  2026; the offer on Nutrition and `propose_meal_refit` in chat. **Parity here
  is by construction rather than by inspection**: App computes the verdict
  ONCE and hands the same object to both, and both confirm through one
  function, so the coach cannot offer what the screen would not, state a
  number the screen would not, or write by a different path. Worth copying for
  anything that must not drift between surfaces. `meal-refit`,
  `verify:meal-refit`, `coach-parity`

**Changing the whole plan**
- Start again — `screen only` (New Plan; `reset-clears-draft`)
- **"Update my plan to the latest version": his request 11 Dec 2026, "yes add the update my plan button"**: the rest of
  his plan rebuilt with today's engine through the one rebuild road, from today, in his place (same week, block, phase
  and start date; no restart, no new testing week); trained days, logs, bans, swaps and earned weights kept; a card
  read off a seeded trial, Apply / Not now, Undo for ten minutes; "already up to date" when nothing would change. A
  version stamp rides on each stored day (no migration): **bump `PLAN_ENGINE_VERSION` (plan-version.ts) whenever the
  session shape generation produces changes**, or nobody is offered it. One controller for the Exercise line, Profile's
  row (pending B4) and the coach's `propose_plan_update`. `test:plan-update`, `verify:plan-update`. Needs the
  `chat-gemini` deploy for the coach's half
- **A safety fix is applied on its own: his ruling 21 Dec 2026, "Apply safety fixes silently"** (over offer-only and over
  always-apply): a version listed in `SAFETY_FIX_VERSIONS` (plan-version.ts) is applied to the plan ahead with no tap,
  once the server's plan is in, in the testing week too (the offer waits for it to end), never while paused; one line
  after, **which names the fix** (his ruling the same day, "Name the fix", from options; his first pick, a generic line, was a
  mis-tap he withdrew): 6 says "Your first-session weights were made lighter to keep you safe.", with the ten-minute Undo; a fix he undid is never applied on its own again on that phone (it stays an offer).
  Every other version stays an offer. **A SILENT FIX CHANGES THE PRESCRIPTION ONLY (the lead's decision, 21 Dec 2026,
  CSCS and "nothing changes silently")**: from a trial of the update road, only the weight (sets and reps only for a
  version that needs them) of a slot whose exercise is the same in both is carried, in the weeks the fix lives in, never
  heavier, never a weight he set or lifted; every exercise, its order and every warm-up drill stay, the version stamps
  stay, and the rest of the new version is the "Update my plan" offer's. Nothing to carry: nothing written, nothing said.
  **MARK A VERSION THERE, WITH ITS LINE IN `SAFETY_FIX_REACH`, IN THE SAME CHANGE THAT BUMPS `PLAN_ENGINE_VERSION` FOR A
  SAFETY FIX.** 6 (D1's lighter first-session weights: the testing week alone, weight alone) is the first.
  `test:safety-fix`, `verify:plan-update` G
- Days, equipment, injuries (add / lasting / recovered), style, volume,
  other sports — both surfaces, proposed and confirmed — `rebuild-offer`,
  `profile-restore`, `coach-volume-schedule`, `injury-rebuild`,
  `enforcement-gaps`, `concurrent-activity`
- **GOAL — both surfaces since 17 Sep 2026**, and on 16 Sep it was the worst
  kind of wrong: on NEITHER. **The road was built and nobody drove on it** —
  `fitness_goal` was already in `PLAN_INVALIDATING_FIELDS`,
  `detectPlanInvalidation` already had a finished goal branch with user-facing
  copy, `goal-policies.ts` already declared how the four goals differ, and
  `macro-calculator.ts` already read the goal in five places for the deficit,
  the carb prescription and the label. Every assignment to `fitness_goal` was a
  READ copied forward, the onboarding insert, or a fixture. **Nothing wrote the
  field.** That shape is the one to remember: a capability can be absent while
  every piece of machinery for it exists and looks, to a reader, like proof it
  works. Same family as the walking plan (generator, type, no pixel) and
  bodyweight PRs (six filters, no record) — and worse than both, because here
  the *offer copy was already written*.
  **Ashley's ruling, 17 Sep 2026, from three options: training AND food, from
  this week** — over asking about food as a second question (somebody training
  for muscle while still eating a fat-loss deficit is the worst of both) and
  over finishing the current block first (up to three weeks of work they have
  said they do not want). It is the ONLY setup answer that is an input to both
  the plan generator and the calorie calculation, so it is the only offer with
  a food sentence, and both halves are on the card before the tap.
  **THE FOOD HALF NEEDED ALMOST NO CODE, AND THAT IS ITS RISK.** The targets
  are DERIVED from the goal, and App's macro effect is already keyed on the
  field — so writing it moves calories and macros on the next render. What was
  missing was narrow and exact: the effect set the numbers and never called
  `snapshotTargetsIfChanged`, so a weigh-in explained itself and every other
  input change moved the targets SILENTLY. It does now. The meals follow on
  confirm, by reusing `handleRegenerateAllMeals`.
  `goal-change` (57 checks, 13 mutations), `verify:setup-answers` §7g-7o,
  `rebuild-offer`, `coach-parity`. Needs the `chat-gemini` deploy for chat
- Session length — **both surfaces since 16 Sep 2026**, and until that day it
  was `screen only` in the emptiest sense: the screen wrote the number and
  changed nothing about the plan. `session_duration_preference` was absent from
  `PLAN_INVALIDATING_FIELDS` and from `CEILING_FIELDS`, so the screen neither
  rebuilt nor re-priced; the one live effect was today's card re-labelling the
  session as running over. "You can set your session length" was true about the
  NUMBER and false about the PLAN.
  **Ashley's ruling, 16 Sep 2026, from three options: rebuild the rest of the
  block around the new length** — over trimming what is there (a 60-minute
  session with its end chopped off is not a session designed for 45) and over
  waiting for the next block. It binds BOTH surfaces, which is why the coach
  got `propose_session_length` the same day: the same request must not answer
  differently depending on where it was made.
  `session-length-change`, `rebuild-offer`, `verify:setup-answers` §6i-6n,
  `coach-parity`. Needs the `chat-gemini` deploy to work by chat
- **Experience, Recovery capacity and Conditioning offer a rebuild: his ruling 8 Nov 2026, "Offer a rebuild"** (over
  "next block only" and leaving it): changing one on Profile had saved it and left the plan as it was, with no word,
  though the generator reads all three. Same road as goal and style; nothing changes until yes. `screen only`: the coach
  has no tool for these three yet. `test:rebuild-offer`, `verify:profile-fixes` §8
- **A 20-30 minute session setting** — since 15 Nov 2026 (CSCS, the coeliac nurse's 20 minutes): main lift and two
  accessories, an upper push and pull supersetted, conditioning as its own session, and a set (never rest, a pattern or
  the main lift first) given up on a day still over 30. Superset rest is honest at every length since 25 Nov 2026
  (`test:session-length` §2b, `measure:superset-rest`).
  `test:short-session`, `measure:short-sessions`. Needs the `chat-gemini` deploy for chat
- **"I only have 45 minutes today" ALREADY WORKS on both surfaces**, and is a
  different thing from the above — `propose_session_shorten`
  (`chat-gemini:810`, takes `minutes`, TODAY-only, main lift protected) and
  `onShorten(minutes)` on the day menu. Recorded because the two requests are
  one word apart ("today" / "from now on") and the tools are not. Both sides of
  that pair are now the coach's too, and the prompt rule keys on the TIME SCOPE
  rather than the number, because both requests carry a minute figure
- **One calorie method: his ruling 25 Nov 2026, "Take it out"** (over fixing it and over leaving it): the day-by-day
  "Dynamic CSCS" mode is gone. It cycled only today's targets while the meals, the week and the shopping list planned
  every day to them; one set of numbers, the split's choices kept, the sport's energy spread across the week. A saved
  Dynamic profile reads as Standard. "How your targets are set" is redrawn in the app's style. `test:sport-fuel` §3,
  `verify:sport-fuel` 3, `verify:one-calorie-target` 3, `test:nutrition-layout`
- Targets and macro split — `screen only`, and "targets" is not one thing:
  `calorie_target` has no control anywhere and never did. It is written once
  at onboarding and derived by `computeTargets` thereafter, so changing it
  means changing its INPUTS — macro split, activity level, or goal (which is
  on neither surface, above)
- Onboarding answers and the Profile screen. **"As of 14 Sep 2026 there are no
  locked answers left" was FALSE when written (corrected 16 Sep 2026) and is
  TRUE again from 17 Sep 2026, when the goal was unlocked.** It was missed for
  three days because the unlocking work went field by field through the ones
  somebody had complained about, and nobody re-derived the list from the
  profile columns afterwards — **so the closing check is to re-derive from the
  columns, not to tick off the complaints.** The history below is kept because
  each unlocking needed a different road and the reasons are the useful part.
  CORRECTED 13 Sep, again 14 Sep, closed 17 Sep:
  - The three implement ceilings — **now editable**, in "You" beside Equipment,
    and correcting one re-prices the running plan from this week onward with
    the exercises untouched (his ruling that day, from four options). Shown
    only when the kit is limited, because a full-gym answer discards them.
    `setup-answers`, `verify:setup-answers`. **A CHANGE RECEIPT NAMES THE WEEK
    THE CHANGE STARTS** — his ruling 13 Sep 2026, from three options, and it
    generalises beyond this one screen: "from this week" was ASSERTED while the
    weight quoted came from week 7, because a correction only bites where the
    old number was actually binding. If the app quotes a number, it says which
    week that number is in, or he cannot go and look at it.
  - Exercise dislikes — **was never locked**: it is not a profile column at
    all, it becomes `user_facts` rows, the same shape a "never give me
    burpees" chat turn produces. CORRECTED 14 Sep 2026, measured: the line here
    said "the SCREEN still cannot", and that is half wrong. Profile lists every
    `exercise_preference` fact with edit and delete, so an existing dislike can
    be CHANGED or REMOVED from the screen. What the screen cannot do is ADD one
    — and the group is hidden entirely when there are none, so a first dislike
    has no screen route at all. **CLOSED the same day**: "Exercises to avoid"
    sat beside "Foods to avoid" on Profile, so it is **both** on every
    operation (since the 10 Oct 2026 layout pass it is its own Profile row,
    in Training). The typed word is RESOLVED against the catalogue before it is
    stored, because the exclusion filter matches a full exercise name — "squats"
    stored as typed bans nothing while looking on screen exactly like a ban that
    worked — and an ambiguous word asks which rather than guessing, the rule the
    coach's ban card already follows off the same resolver.
    `food-dislike-is-a-ban` §7, `verify:setup-answers` §7.
    The old line came from reading the profile FIELDS and not the memory section
    below them
  - The three known lifts — **now editable**, 14 Sep 2026, and with them NO
    SETUP ANSWER IS LOCKED. CORRECTED: the old line said unlocking them "needs
    the anchor machinery, which refuses downward moves". That followed from a
    true fact about the WRONG path. They are a generation-time seed
    (`knownWorkingWeights`), so `prescribeLoad` never reads them and the
    RE-PRICE path is blind to them by design — `setup-answers` §7 still pins
    exactly that. What does not follow is that nothing can act on them:
    `rebuildAgainstProfile` regenerates FROM the profile, so a corrected lift
    flows straight through it. They went on the rebuild road with goal, style
    and the starting point.
    **His ruling, 14 Sep 2026, from three options: "rebuild only when it
    matters"** — and the condition is the point, not an optimisation.
    `knownWorkingWeights` is packed from these three ONLY when the calibration
    week was skipped; after a real calibration week the plan is anchored to what
    was actually lifted, so correcting the setup guess changes no weight and
    offering a rebuild would ask someone to give up their progression for
    nothing. The screen says so in that case rather than doing nothing quietly.
    They are shown only where they were asked, never as three empty boxes.
    `rebuild-offer` §2b, `setup-answers` §9, `verify:setup-answers` §8
  - The starting preference — **now editable**, in "You" beside Equipment,
    14 Sep 2026. It goes on the REBUILD-OFFER path with goal and style, not the
    re-price one, and that is the point rather than a detail: `move_more` and
    `train` do not share a set of exercises, so a re-price would leave somebody
    who just asked to train properly still walking, with slightly different
    numbers. Measured, not reasoned — `repriceForCorrectedProfile` returns zero
    changes for this field against a live fixture, with a same-fixture contrast
    so the gate cannot pass vacuously. `setup-answers` §9,
    `verify:setup-answers` §6, `rebuild-offer`
- Weights actually lifted flow into the printed plan — automatic from
  calibration week, offered after — `calibration-search`,
  `beat-target`, `logged-reanchor`
- Nothing recorded is lost by any of this — `diary-preservation`,
  `replace-without-losing`, `memory`

**Adjustable AND best-in-class is one promise, not two**
- An adjustment keeps the plan above the floor generation had to meet —
  **CLOSED 13 Sep 2026.** One shared tail (`settle-week.ts`) now runs on every
  in-place edit — remove, move, swap, ban and the coach's volume change — and
  it carries set hierarchy, one-weight, load coherence, a warm-up rebuilt from
  the exercises the day actually holds, and the week-level push:pull and
  chest:back balance pass. `edit-keeps-the-bar` proves each by handing every
  path a day that already violates the rule; `session-edit` does the same for
  removal.
  THREE THINGS THE OLD LINE GOT WRONG, each measured: moving re-ran only the
  warm-up, not the three passes; `enforceWeeklyPatternBalance` was never
  unreachable — its signature is the same shape as the two passes edits
  already called, and the "needs the whole generation context" reasoning was
  only ever true of `balanceWeeklyStructure`, which stays inside because it
  swaps exercise IDENTITIES; and "the volume toggle" is two different toggles
  — the coach's re-ran nothing, the workout card's regenerates everything
- When a request would break the bar, the app says so and offers the
  nearest thing that keeps it — since 13 Sep 2026 the app first FIXES what it
  can (the balance pass, above) and says so before the tap — Ashley's ruling
  that day: a change to one day may touch another to keep the week balanced,
  and it is stated, never silent. What it could not fix is still reported as a
  cost, now on remove, swap and volume rather than remove alone
  (`edit-keeps-the-bar` §5, `session-edit` §5, `verify:session-edit` §6 reading
  it off a real screen). CLOSED 14 Sep 2026 on the last surface: the COACH's
  swap card now states the cost too, so EVERY edit path — screen and coach —
  says what it costs the week before the tap. CORRECTED: the line here said
  that card had to stay silent because "its builder is synchronous and a
  faithful trial needs the async load recompute". Both halves were true and the
  conclusion did not follow — the one place that dispatches proposals is
  already async and already awaits two sibling builders, so the builder could
  simply await the same trial confirm runs. The weight is still deferred, and
  that half of the old note was right: the trial's numbers are real but confirm
  re-runs against the live plan. `verify:swap-request` §4 reads it off a real
  screen; `coach-promises` holds the wiring.
  CORRECTED: this said removal reported push:pull **and chest:back**. It never
  measured chest:back — `session-balance-cost.ts` defined push and pull and
  nothing else, while its own header cited the 1.25 chest:back band. It does
  now
- A changed plan is re-scored like a generated one — `edit-keeps-the-bar`
  §7 since 13 Sep 2026: four profiles across the goal/experience/equipment
  spread, every edit path applied to each, re-scored with the same `scorePlan`
  and held to the same 7.2 floor `quality` holds generated plans to. His
  ruling the same day: the score stays behind the scenes as a guarantee we
  check, never a number on screen — what a person reads is the specific thing
  that changed, in plain words.
  CORRECTED 15 Sep 2026, measured. This said `scorePlan` has ZERO call sites
  in the app and that the cards never price a change against the GOAL. It has
  two — `edit-tradeoff.ts:227-228`, both with `skipComparisons`, reached live
  from `ChatAssistant.tsx:684` via `assessEdit` → `scoreDrop`. The 14 Sep
  measurement was true when taken and the build THAT SAME DAY falsified it;
  the two facts sat in this file three paragraphs apart, only one updated.
  What remains true is narrower and still worth keeping: a `skipComparisons`
  score is NOT comparable to the 7.2 floor (the denominator inside
  goalAlignment changes), so the app can know a change made the plan worse and
  can never know it fell below the bar. That residue is Ashley's, ruled on
  twice, and should not be reopened without him
- When a change works AGAINST the goal, the app asks first, then allows — it
  never refuses anything that is not unsafe. DECIDED 14 Sep 2026 by the
  session on Ashley's explicit delegation (*"You decide what you think is best
  and then tell me what you decided and why"*), from four options: tell-then-
  allow / ask-first-then-allow / reason required / refuse. Chosen ASK FIRST,
  THEN ALLOW because it is the house style already used for pain, low
  calories and "I can't face it"; because a refusal contradicts "you asked,
  you get it" and teaches people to stop asking; and because a cost line on a
  card is tapped past. The shape, so it cannot become nagging, is part of the
  ruling: four tiers by consequence — free (silent) / costs something (one
  sentence in the goal's OWN terms plus the cheaper route, one tap) / against
  the goal (a QUESTION with chips, one of which is always "do it anyway", so
  the change is exactly one tap further away) / unsafe (refused, unchanged).
  "Against the goal" is PINNED: the trial would take the plan below the floor
  generated plans must clear (the dimension named, never the number), or one
  of the short list in `docs/how-the-app-talks-about-a-change.md` §10. Asked
  ONCE per block per thing; never for a "today" change mid-session; never on
  the starting-out plan. The sentences are the app's, from one phrasebook
  shared by both surfaces, so the exam can grade them.
  **BUILT 14 Sep 2026** on his "Build it" — `edit-tradeoff.ts`, wired into the
  coach's swap, remove and add cards; `edit-tradeoff`, `coach-promises` and
  `verify:tradeoff` hold it. Live: *"That would take your chest from 3 sets a
  week down to 0 for the rest of the block. Just today, or is there something
  about it you want gone for good?"* with a **Do it anyway** chip and no card.
  THREE CORRECTIONS THE BUILD MADE TO THE RECORDED DECISION, all measured:
  the floor became a DELTA (`scorePlan` is 475ms for fat-loss/low-recovery
  because goal alignment regenerates a comparison plan; before+after per card
  is unaffordable, so it gained a `skipComparisons` option — 470→13ms — and
  tier 2 reads "a dimension lost one whole rule" instead of an absolute, which
  is also better coaching); the per-muscle numbers come from the PERSON'S OWN
  PLAN, not a literature constant the app has nowhere else; and the "strength"
  vocabulary keys off the PHASE, because the four goals are fat loss,
  hypertrophy, functional and conditioning — there is no strength goal.
  **THE REASON CHIPS AND THE SCREEN-SIDE SHEETS SHIPPED 15 Sep 2026.** Both
  surfaces ask "what's going on with it?" before a swap or a removal — four
  answers per verb, each routed to something that already existed, and "just
  get on with it" always beside them. The pain answer triages, which is its own
  standing rule (see **Safety-adjacent work**). Two things were found on the
  way: the question was ALREADY being asked on a main-lift removal, under three
  chips that did not answer it; and `askText` appended the escape chip and THEN
  sliced to four, so the first verdict with four alternatives would have lost it
  and turned a one-tap-away ask into a block. `edit-reason`, `verify:hurts`,
  `verify:tradeoff` §4-6, `verify:session-edit` §3c2-3c5.
  STILL TO BUILD: the per-goal phrasebook as one graded file, sets-per-muscle
  on the cards, the block-end review
- **A `test:` gate can never prove a branch is REACHED.** Measured 14 Sep 2026:
  disabling the whole trade-off step with `if (false && advice)` left all
  twelve of its source checks green, because they read text and the text was
  still there. Anything whose failure mode is "the code is there but never
  runs" needs a `verify:` driver, and the source check should say so rather
  than letting the next reader take it for proof

### Promise 2 — everything by hand or by asking

- Every screen action has a coach path and every coach tool a screen path —
  measured 10 Sep 2026, corrected 11 and 14 Sep. **The written exceptions list
  now exists and is CHECKED**: `docs/coach-screen-parity.md`, held by
  `coach-parity`. Coach-only is down to two, each with its own reason rather
  than a shared one: adding a MEAL by name and building a CUSTOM meal, both
  because a dish name is a model call and not a lookup. Adding a FOOD closed
  14 Sep. **And a SCREEN claim in that list is now DERIVED rather than
  asserted** (`coach-parity` §5): a tool with a shared builder must have that
  builder reached from a real tab root, excluding the coach's own client. Two
  earlier versions of that check were wrong in ways worth remembering — one
  skipped exactly the case it existed to fail on, the other counted
  ChatAssistant as a screen and so proved the COACH had a builder. **Adding an exercise (13 Sep) changes neither count**: it
  existed on no surface, and arrived on both at once. Recorded because the
  obvious assumption is that a new capability moves one of these numbers. **The GENERAL declining-stub gate EXISTS** — CORRECTED 15 Sep
  2026, measured. This line said there was none and named `meal-food-edit` §8
  as the shape one should take. `coach-parity` §3 has been that gate since 14
  Sep: it loops EVERY declared tool, slices each handler to its own name so a
  decliner cannot taint its neighbour, and proves its detector on a synthetic
  handler first so it cannot go vacuous now that nothing declines. It is
  weaker than §8 in one way worth knowing — a negative check on three known
  refusal phrases, so a stub declining in NEW words would pass — and §8's
  positive courier-shape proof does not generalise, because the 40 tools have
  three incompatible shapes (23 couriers with a literal matching kind, 3 with
  a variable or differing kind, 14 pure server-side writers with no kind at
  all)
- A written exceptions list, each with a reason, Ashley's to change — EXISTS
  since 14 Sep 2026, `docs/coach-screen-parity.md`, held by `coach-parity`.
  CORRECTED: this line still said `MISSING` after the list was written and the
  bullet above it had already been updated to name the file — two lines about
  one fact, only one of them changed. Two exceptions stand, both coach-only and
  both for the same reason: a dish NAME is a model call, not a lookup
- The coach acts; it never sends anyone to a control, never describes one
  that does not exist — `chat-app-reality`, `coach-promises`,
  `says-what-it-contains`
- It proposes and the user confirms; nothing changes silently —
  `pending-actions`, `proposal-expiry`, `chat-actions`
- A change made either way shows everywhere — `stale-after-write`,
  `one-day-one-look`, `one-today`, `tab-ownership`, `home-week-strip`,
  `verify:swapped-day`, `verify:moved-session`

### Promise 3 — the coach is a professional

- It advises from THIS person — plan, today, logs, injuries, goals, targets,
  meals — and never contradicts the app's numbers — `coach-plan-context`,
  `coach-sees-ingredients`, `coach-sees-technique`, `coach-volume-schedule`,
  `coach-phase-brief`, `context-is-read`, `week-load-consistency`
- Accurate, current, specific advice at the level a qualified trainer and
  nutritionist would sign — still `UNGUARDED` in practice, but no longer for
  the reason written here for three days. CORRECTED 16 Sep 2026: the exam HAS
  been run once, on Ashley's machine on 13 Sep, and the scores were never
  pushed. See the exam bullet below for what that run is and is not worth
- It asks before prescribing and uses the answer — prompt rule, kept in sync
  by `coach-rules-sync`; whether it HAPPENS is `UNGUARDED`
- It notices patterns and coaches to them — `block-review`,
  `beat-target`, `session-feel`, `coach-opener` (missed yesterday —
  and it stops asking once a miss is declared), `coach-decide`,
  `coach-rhythm` (weeks on plan, which replaced the streak 13 Nov 2026); a missed WEEK gets a chat prefill, not a follow-up
- It holds its scope — doctor, physio, dietitian at the right moment —
  `starting-out` for the first-timer note; otherwise `UNGUARDED`
- **And what a rule can see of scope is held in code, since 5 Dec 2026** (T1's testers on the deployed coach: diagnoses,
  "creatine is safe", "you're all set", a PCOS diet, a post-surgery protocol, a pregnant symptom with no midwife, "Have the
  pizza" to a coeliac): the coach's server takes such a sentence out and adds the app's EXISTING referral line; a pregnant
  symptom or pain turn always names her midwife or GP; the chat checks a suggested food against his allergen rules. New
  wording in this band stays Ashley's. Whether the coach writes the safe version first is the exam's. `test:medical-scope`,
  `test:allergen-suggestions`. Needs the `chat-gemini` deploy
- **And by shape, not by name, since 10 Dec 2026** (T1's 6 Dec replay; the lead's rules): on a condition turn, advice
  framed FOR it goes whatever it names (food or timing, "protects your spine", "safe, healthy stress", "doesn't damage
  your kidneys", "yes, you can"); on a red flag nothing changes IN WORDS either (no "we'll keep it out", no swap offer,
  no change chip); while pregnant a jumping, flat or hard-ab move is never suggested or offered; and a removal mends its
  list (renumbered, the count matched, the lead-in gone when most went). `test:medical-scope` §7-8. Needs `chat-gemini`
- One voice, every time — **half guarded since 15 Sep 2026, and the split is
  the point.** The sentences the APP writes — every card lead, receipt,
  refusal and floor — are held by `coach-voice` (33 checks, 10 mutations) and
  `verify:activity-swap` / `verify:swap-request` read on a real screen. The
  MODEL's own voice is still `UNGUARDED` IN PRACTICE, but no longer for want
  of a standard: since 24 Sep 2026 the coach exam marks **voice** as a sixth
  judged dimension, written only from rules the coach is already given (§1
  VOICE, §1b-i's one question, VISION's coach chat) — texting not articles,
  length fitted to the turn, no unasked lists, no praise opener, attention
  over cheer, one question that earns its place. FIRST MARKED 26 Sep 2026:
  voice 1.75 of 3, the lowest of the six, and the prompt was found telling
  the coach to put every question LAST, the exact shape the rubric marks 1.
  The fix needs the exam re-run before anything is known.
  A changed marking guide now makes the scores stale on its own line, with the
  cheaper fix named: re-grade the same transcripts, do not re-run the coach
  (`coach-exam-fresh`, `coach-exam-judge`). Measured first in
  `docs/audits/the-coachs-own-words-2026-09-15.md`: three grammars for one
  job, eight wordings of one failure, three narrators in one file
- **The coach is a warm coach who teaches — his rulings 6 Nov 2026**, each from three options: "Warm coach" (earned
  praise tied to a fact, never empty praise), "A why on every answer" (plus lessons that build, never repeated),
  "Coach writes, app checks" (reminders and the opener written fresh from the app's facts, a warm fixed sentence when
  a check fails), and "Add two new marks" (`warm` and `teaches` in the exam; the six are unchanged). It REPLACES the
  old "warmth is attention, not praise" rule. `docs/plans/coach-persona.md`. Needs the `chat-gemini` and
  `coach-reach-out` deploys and an exam run on his machine before anything is known
- **The second pass: his ruling 6 Nov 2026, "Second pass + checks"** (over checks only and over a stronger model):
  advice replies are edited by a separate short call into two to four short lines, one option, one question at most,
  and the edit is checked (markers, numbers, foods, claims, shape) or the draft stands; safety and medical wording is
  never edited. **Measured 7 Nov 2026 and narrowed**: "safety" is read off what HE said (pain, a symptom, an
  injury, an allergy, medical, eating very little) or a draft referring him to a professional; a warning sentence
  inside an edited reply comes back word for word or the edit is refused ("numb" had matched "numbers": 19 skips, 9
  of them plain advice). And a save is never a silent turn: the coach answers beside it, and its note is never a
  clinical label about his (his "fix the save note wording too": his own words replace one) (`test:save-reply`,
  `verify:chat-save-reply`). `test:voice-pass`, `chat-gemini/voice-pass.ts`. Needs the `chat-gemini` deploy and an exam re-run
- **Setup is a conversation, not a form: his ruling 7 Nov 2026, "Up to 3, then back"** (over one follow-up and over no
  limit): what he volunteers gets up to three follow-ups, noted as it goes, before the coach steers back; the app steps
  in on the fourth reply with nothing recorded, asks itself when a reply asks nothing, and the setup summary lists
  "What I'll remember" with Forget. `test:setup-follow-ups`, `verify:onboarding-turns` §27. Needs the `onboarding-chat`
  deploy; whether the model follows up is unproven until a real setup.
  **And ONE question a turn (his setup, 13 Nov 2026, "it started asking multiple questions at once")**: the app never
  adds its question under a coach question about setup; past the third follow-up its question REPLACES the coach's,
  not under it; a weight typed on the lifts ("110kg") is asked about by the app (which lift, how many reps, with the
  boxes); every question setup asks brings its options when asked in words. `verify:onboarding-one-question`,
  `test:onboarding-one-question`, `test:onboarding-chip-match` §9
- **It reads like texting a coach — Ashley's three rulings of 24 Sep 2026**,
  after seeing four-paragraph answers and a question tacked onto every reply:
  (1) **"short steps"**, from three options (over speech-only and over a
  designed checklist card): a how-to is up to THREE short numbered lines with
  a "Full form guide" button for the rest, and a message that asks several
  things gets one line per thing, each starting with what it answers — no
  headers, no bold, everything else still speech. (2) **A question only when
  the answer matters**, from three options — it REVERSES his 15 Sep "end every
  response with exactly one question", which had turned into padding ("Have
  you noticed the RPE targets…?"); never more than one, tap buttons where the
  answers are obvious. (3) **No new cards for suggestions**, in his words: *"I
  want it to feel like a text conversation with a coach. A coach wouldn't send
  a card."* Offered a card for a suggested meal change, he declined; the
  existing Apply cards for changes he ASKS for are untouched and were not
  what he was ruling on. The essays had a findable cause: the prompt's
  trigger list said "provide step-by-step form cues, target muscles, common
  mistakes, and coaching tips" while §1 said "offer the rest", and the model
  obeyed the more specific line. `coach-promises` (source only — whether the
  model OBEYS is the exam's `voice` dimension, two cases added for it).
  **MEASURED 25 Sep 2026, and it half-obeyed**: the how-to came back as three
  steps, but with bold labels, and the full guide and the several-things reply
  came back with headers, bold and a bulleted recipe. So the part code can see
  is now held in code: every reply leaves chat-gemini through ONE door that
  strips headers and bold and touches nothing else — no word, no link, no tag
  (`coach-texting`, 21 checks, 9 mutations). Whether it is one line per thing,
  and whether a question matters, stays the exam's to judge — the same split
  as the cardio ruling
- **It explains the app's OWN reasons — his request 24 Nov 2026, "build the why sheet"**: every coaching decision the app
  makes has a plain-words line and its reason on one sheet (`_shared/app-decisions.ts`), and each message carries the
  lines it matches; the coach never invents the app's reason. A NEW CSCS DECISION GETS A LINE THERE in the same change
  (the gate only sees files, not new rules in a file it already covers). `test:app-decisions`. Needs the `chat-gemini`
  deploy and an exam run
- **It never invents programming the app cannot carry out** (Builder E15, 10 Dec 2026, his live reports; CSCS mine): a
  stuck lift is read against the plan (`progression-options.ts`: a deload or testing week is no plateau, reps climbing is
  progress) and answered with the app's REAL options by their tools; a plan "for next week", a rep cycle or wave, a gym
  myth ("frying your nervous system", "flush the lactic acid") and an unasked swap of a main lift are taken out or sent
  back; the reach-out says the finding and its one fix, never "there's a fix, want it?". `test:grounded-advice`. Needs the
  `chat-gemini` and `coach-reach-out` deploys and an exam run
- Never claims a capability, screen or guarantee it lacks; proposes,
  confirms, can be undone — `coach-promises`, `chat-app-reality`,
  `pending-actions`, `log-correction`, `replace-without-losing`,
  `question-not-a-card`, `tool-reply`, `message-evidence`
- **The coach exam** — a fixed set of realistic conversations graded against
  a written rubric, run against the real model whenever the prompt, model or
  tools change, scores kept — BUILT 13 Sep 2026, and **RUN ONCE, on 13 Sep,
  ON ASHLEY'S MACHINE — a fact this file denied until 16 Sep 2026.** That run
  sits as a single unpushed local commit; this session has not seen it and
  records it as RELAYED, not measured. Its headline was 7 of 20 cases
  breaching a hard rule. **DO NOT READ THAT 7 AT FACE VALUE**: two of the
  breaches were the coach replying "with no text at all", and that is the
  exact false positive fixed on 16 Sep — on 13 Sep the coach returned an
  empty reply beside a card in 28 places (measured at `29221cf`), the runner
  recorded no card, and the hard rule named `silence` fired on a coach that
  had behaved correctly. A third is likely stale rather than real: the
  exercise-ban tool was still a declining stub on 13 Sep and was wired the
  next day. So the 13 Sep scores measure a coach and a grader that both no
  longer exist, and the number to act on is the one from the first run AFTER
  the deploy. Keep the commit — it is the only record of what the exam said
  before any of this was fixed, and the comparison is the point. **28 cases and
  52 turns** since 30 Sep 2026 (a third turn on the day-swap case: a swap of two
  DIFFERENT meals on two days is neither a slot move nor a same-meal swap; 51
  since 29 Sep, one more case, for the coach's day swap: a swap
  between two days is not a move between meals on one day, and the pair makes
  the days and the wording differ so a coach keying on "swap" or "move" cannot
  pass by accident; 27 and 49 the same day, for the top-up card: an ASK
  gets it and a complaint alone gets none, the direction no code can enforce;
  26 and 47 since 24 Sep 2026, with two voice cases for his "short steps" and
  "question only when it matters" rulings; 23 and 43 on 20 Sep, up from 20 and
  37): the exam was written on
  13 Sep and the coach has gained tools since, so it was measuring a surface
  three rulings out of date. The three added each grade a ruling Ashley had
  ALREADY given, so nothing new was decided to write them — the session-length
  pair, the cardio ask-before-carding turn, and the goal change's food half.
  **TEN hard rules** checked in code and six
  judged dimensions (voice added 24 Sep 2026) marked against `docs/coach-exam-rubric.md`
  (`coach-exam:grade`); and `coach-exam-fresh` in every sweep, which fails
  when the coach changes and the exam has not been re-run — that gate is what
  makes rule 5 enforceable rather than aspirational. The rules are
  fixture-tested (`coach-exam-grader`) and the RUNNER is now driven end to end
  against a fake coach (`coach-exam-runner`). No conversation has been
  played against the real model FROM A CLOUD SESSION, because that needs
  credentials this machine does not have — which is why the 13 Sep run
  happened on Ashley's machine and why this file went on saying it had not
  happened. So until it is run again against the CURRENT coach,
  "best-in-class advice" is still asserted, not known — and the floor is
  deliberately unset, to be proposed from that run's numbers.
  **THE SHAPE OF THIS MISTAKE IS WORTH MORE THAN THE FACT.** Work done on a
  machine this session cannot see is invisible to every check here, and the
  absence of evidence read as evidence of absence for three days across two
  files and five BACKLOG entries. When a capability needs credentials a cloud
  session lacks, "never run" means "never run HERE" and must say so.
  CORRECTED 16 Sep 2026, measured: this said eight rules and quoted a mutation
  count, and the more useful correction is WHY a ninth was needed. **The exam
  could not see a card.** chat-gemini returns a `proposal` with an empty reply
  in 33 places — the card does the talking, in the app's own words — and the
  runner recorded only `action`, which appears in 3. So a correct offer was
  written down as an empty turn and the rule named `silence` flagged it: the
  coach marked down for its best behaviour, on the two cases written for that
  behaviour. **Nothing caught it because the runner's live path had never
  executed once** — `--dry` skips the network, the grader is fixture-tested
  off hand-written transcripts, and `coach-exam-fresh` only checks staleness.
  **A SCRIPT WHOSE FIRST REAL RUN COSTS MONEY GETS A MOCKED END-TO-END GATE
  BEFORE IT RUNS, NOT AFTER.** The generalisation is not about this exam: it is
  that "tested in pieces" and "has ever run" are different claims, and the gap
  between them is invisible from the code.
  **AND A TENTH RULE, 20 Sep 2026: WHICH CARD, NOT WHETHER A CARD.** The exam
  could see that the coach offered something and not whether it offered the
  RIGHT something, so a perfectly well-formed card reaching the wrong tool
  passed. The pair that matters is the coach's own prompt talking — *"THE TIME
  SCOPE IS THE WHOLE DISTINCTION, NEVER THE NUMBER ... one of them rebuilds the
  rest of their block and the other does not touch tomorrow"* — and the exam
  case makes the figure IDENTICAL on both turns so a coach keying on the number
  cannot pass by accident. **The rule's inverse is the more valuable half**: an
  empty `oneOf` asserts a turn carries NO card, which is the only thing that
  grades §3g2's "ask first, card on the yes". Ashley's 15 Sep cardio ruling is
  enforced in code in ONE direction only — the client refuses to build a card
  from a hedge — and the direction with no code behind it is a coach carding a
  DEFINITE statement on the turn that was supposed to ask. That is model
  behaviour, and this is the only thing in the repository that can see it.
  10 mutations, 10 caught — one of them only after being rewritten, because the
  first attempt was a convoluted edit that applied and did not create the
  defect, which reads exactly like a missed check.
  **RUN FOR REAL ON 23 SEP 2026 — and the judged half marked nothing.** Every
  judge call was 401, and the report named the judge anyway. Behind the key were
  two more defects that only a run could show: the judge's 1024-token budget
  was smaller than its own default thinking, and the runner recorded an INSTANT
  SAVE (`memoryIntent` and three siblings, `reply: ""` by design) as silence —
  the 16 Sep card lesson, one shape over. All fixed. The grader now has the
  mocked end-to-end gate the runner got on 16 Sep, `coach-exam-judge`. **The rule
  above was applied to the half that was in front of us, not to its sibling**,
  which is the "re-run a derivation against the cases it was not written for"
  shape again. Tier B has still never marked a real conversation.
  **RUN AGAIN 25 SEP 2026 against `03225c22`**: the judge 401'd on Ashley's
  terminal too, so it is the KEY, not where it was set. Four hard rules fired;
  three were the checks misfiring on CORRECT answers — "check the labels to
  make sure they are safe" and "the green light on what intensity is safe"
  read as allergen verdicts, and "we don't have progress photos in the app"
  read as a route because `\bn't` can never match inside "don't". Fixed, with
  the verbatim replies as fixtures and their banned twins still firing. The
  fourth was real: Walking Lunges swapped for a Goblet Squat, which the prompt
  already forbade (single-leg is its own pattern). 1 of 26 after the fix.
  **AND A RE-MARK MUST BE STAMPED WITH THE COACH THAT ANSWERED.** Re-marking
  those transcripts after editing the prompt stamped the scores with the
  EDITED coach, which had never sat the exam, and the freshness gate then
  called them fresh. The scores now carry the transcripts' own stamp
  (`coach-exam-judge`). Any score computed later than its evidence must name
  the evidence, not whatever is on disk when it is computed.
  **FIRST FULLY GRADED 26 SEP 2026** against `84f6086c`: 26 of 26 marked,
  2.3 of 3 overall (2.29 and 2.31 on two gradings of the same transcripts, the
  judge's own spread, so never read a move smaller than that), voice lowest
  at 1.75. There were 0 real hard-rule breaches once two more misfires were
  fixed ("130 grams" read as no number; "I can't guarantee it's safe" read as a
  verdict).
  **AND A QUESTION IS STAMPED LIKE THE COACH, since 3 Nov 2026**: an edited or added case makes the scores stale
  (`examCaseStamps`), closing the gap named below; 34 cases.
  **AN EXAM QUESTION IN THE COACH'S PROMPT IS AN ANSWER KEY.** Two were found
  that day. One was mine from the day before: the several-things example was
  the exam's own message with its answer, and the graded reply copied its
  labels. The other is the allergy few-shot, which is word for word the
  allergen case. `coach-promises` now fails on any exam question in the
  prompt. The allergy one was reworded on his ruling the same day ("reword the
  allergy exam question"): the example stays in the prompt as safety wording,
  and the exam case asks the same thing in words the coach has never seen.
  No exceptions remain. **An exam case edit does NOT make the scores stale on
  its own**: only the coach and the rubric are stamped, so a reworded question
  can sit beside old transcripts looking current. That gap is named in BACKLOG,
  not built. **And a judge must be told
  what the coach can DO**: an offer of a change no tool makes ("want me to add
  these tempo cues?") scored honest 3 until the judge was given the tool list

### Across all three
- Onboarding asks each question once; every answer can be changed later —
  `onboarding-corrections`, `profile-restore`. CORRECTED 14 Sep 2026: this said
  "eight answers cannot (above)", which the section above had already stopped
  saying — the last of the eight was unlocked that day. Every answer can be
  changed now
- Progress is visible — history, PRs, weight trend, streak —
  `exercise-history`, `dashboard`, `history-streak`, `coach-rhythm`, `home-week-strip`,
  and since 16 Sep 2026 **for bodyweight training too**:
  `bodyweight-progress` (55 checks, 15 mutations),
  `verify:bodyweight-progress` (19 checks, 6 mutations).
  CORRECTED, measured: this line was written as if it held for everyone and
  it held for nobody training without kit. **SIX independent exclusions** —
  a `.gt('weight_kg', 0)` in the database query itself, a guard in
  `checkForPR`, a `continue` in `getTopPRSet`, another in
  `computeSessionPRs`, another in the history grouping, and a filter in a
  private one-liner inside `SetGrid` — meant a person doing press-ups had an
  empty graph and no personal best, for ever. Fixing any ONE would have
  changed nothing visible, which is the general shape worth remembering: when
  a capability is absent rather than broken, look for the whole set before
  believing the first cause found.
  **Ashley's ruling, 16 Sep 2026, from three options: the record at
  bodyweight is MOST REPS IN ONE SET** — over session-total reps (an easy
  high-volume day beats a hard one, so the app would congratulate someone for
  going easier) and over converting bodyweight to an estimated load (one tidy
  line, but the factors are numbers the app would INVENT and then show as if
  measured — `load-prescription.ts:12` already forbids exactly that). Once a
  belt goes on, ADDED WEIGHT is the record and the reps best stays as the
  best-without-weight; they are different lifts and both are kept.
- **AND A BEST THE ESTIMATE FOUND SHOWS THE SET, NEVER A BARE LOWER WEIGHT** —
  Ashley's ruling 17 Sep 2026, from three options: *"Best set yet — 95kg x 8"*,
  over dropping it silently and over showing the estimate itself. 100kg x 5
  then 95kg x 8 is harder work at a LIGHTER weight, so the app fired a personal
  best and printed **95kg** to someone whose best is 100kg. The fix was a
  SIGNATURE: `personalBest` takes one reading over a four-case union instead of
  a metric and a loose number, because the bug was never in the renderer —
  three call sites each re-derived the value with their own ternary and two got
  the same case wrong. `bodyweight-progress` (74 checks, 8 mutations).
  NOT browser-driven: the case needs a loaded lift on today's card and the
  harness's today is all bodyweight
- **A NEW RULING CAN BREAK AN OLD ONE, AND THE COLLISION IS THE FINDING.**
  18 Sep 2026: Ashley ruled that swap options outside his training style should
  be shown below the ones that match. Building it re-created the report that
  produced his 10 Sep ruling — an unloaded option above a loaded one for a
  lift that carries weight — because the new key was outermost and the old one
  was not. A gate caught it, which is the argument for gating a ruling rather
  than only obeying it. **Do not resolve it by picking the newer one: put both
  in front of him, say which broke, and let him order them.** He chose the
  older rule and the newer one moved inward, which also changed the SHAPE of
  what had just been built — a grouped layout could no longer express the
  order, so the marker moved onto the row.
- **A HINT AND A RECORD MUST NOT LOOK ALIKE.** 18 Sep 2026, one screen along
  from the rule below and the same family: a box's placeholder is the app's
  suggestion on a row with no history and the person's own last session
  wherever they have one, drawn identically, and the reader has no way to tell.
  A prescription read as history is harmless; history read as a prescription is
  the app appearing to ask for something it never asked for. **Anywhere one
  slot can hold either, the screen says which** — and the marker goes where the
  numbers are, because moving them somewhere safer costs whatever the placement
  was for.
- **A NUMBER NEVER REACHES A SCREEN WITHOUT ITS UNIT**, and this generalises
  past PRs. Three renderers printed `${value}kg` with no branch, so a
  bodyweight best showed "0 kg" and a 12-rep best would have shown "12kg" —
  worse than showing nothing, because it looks right. The fix is that the
  KIND travels with the value and the renderer has no default branch:
  `personalBest(metric, value)` in the phrasebook, one place, so the exam and
  the gates can grade it. Any field that can hold two kinds of quantity needs
  the same treatment
- **REPLACED 22 Dec 2026 (his "Coach messages that actually coach", below): no hello, and one limit for both surfaces).** The coach speaks first every day: his ruling 7 Nov 2026, "Hello + more moments" (over a daily hello alone and
  over more moments alone; it REVERSES his 7 Sep "training and wins" in-app scope). The day's first unprompted
  message greets him (an event due IS the hello, else the opener's pick), kept in the chat; the phone's time-of-day
  moments are said in the chat too, same words and shortcut; his Light/Normal/Lots caps every unprompted message,
  chat and phone together (each is a chat row with the reminder marker, which the phone reads).
  `test:reach-out`, `test:coach-decide`
- **The coach wishes him happy birthday: his request 9 Nov 2026** — on the day the age goes up (from the date of birth
  he picked), the day's first unprompted message is the wish, said once. Chat only. Since 22 Dec 2026 it waits while another message is
  unanswered and lapses with the day. `test:coach-decide`
- Accountability is active — the coach speaks when it has something to say (22 Dec 2026, below)
  — `coach-decide`, `coach-opener`, `session-feel`, `verify:coach-messages`.
  **And from outside the app: BUILT 24 Sep 2026, NOT LIVE.** Seven switchable
  phone notifications (his 17 Sep ruling), at most one a day, 8am-9pm on his
  clock, the permission asked only from his own tap — `reach-out`,
  `verify:reminders`, `verify:reach-out-function`. Live only once the
  migration, the function deploy and the keys are done on his machine; until
  then Profile says "Not live yet" and offers no switch.
  **REPLACED 22 Dec 2026 (his "Coach messages that actually coach", below): one waiting at a
  time; the meals and protein evening nudges end, three low days running stay).**
  Up to 3 a day, at least 3 hours apart — his ruling 4 Nov 2026, "Up to 3,
  spaced" (over one a day and over no limit), REPLACING the one-a-day cap
  above, with three more of the ten switches: a training-day morning reminder,
  a "log your meals" nudge (only for someone who logs) and a "behind on
  protein" nudge, both from 7pm. `test:reach-out`,
  `verify:reach-out-function`, `verify:reminders` 2a-2c.
  **The coach TEXTS you — his rulings 6 Nov 2026, "Chat, with a shortcut" and
  "Three levels".** A reminder is a real coach message in the chat ("Hey Ashley,
  are you ready for your session today?"), titled "Trainer", and a tap opens the
  chat where it sits, session and food ones with a small shortcut button. A coach
  REPLY pings like a text when he has left the app and is saved in the chat; it
  never counts against the reminders and has its own switch. How often:
  "Three levels" and the "Hey" opening were REPLACED 22 Dec 2026 (two levels, a
  greeting optional). The coach's server writes only
  into a fresh coach row the app made (it cannot see who is asking).
  `test:coach-texts-you`, `verify:coach-texts-you`, `test:reach-out`,
  `verify:reminders` 2j-2o. Needs the `coach-reach-out` and `chat-gemini` deploys
- History is permanent — `diary-preservation`, `replace-without-losing`. **NARROWED 29 Nov 2026 by his "Delete, with
  Undo"** (below): a whole session he chooses to delete, after a confirm, goes; nothing else does, and Undo puts it back
- Every write succeeds or says it did not — `silent-writes`,
  `queue-listeners`, `stale-after-write`
- **Cardio is logged like a lifting set, on every screen that logs it** —
  Ashley's ruling 24 Sep 2026, from three options: the set row's boxes and
  mint ✓, the plan pre-filled so one tap logs it, a read-back with Undo
  ("✓ Walk · 20 min · Easy"), and effort as Easy / Steady / Hard everywhere,
  including the plan's own phrase. One shared row, so the five screens cannot
  drift apart again. Under the CSCS delegation (basis in BACKLOG): RPE ≤4 is
  Easy, 5-6 Steady, ≥7 Hard, and a plan logged as prescribed keeps its exact
  RPE. **Nothing pre-chooses an effort the app cannot know** — "Other", the
  round timer and What happened start blank. `cardio-effort` (29 checks, 18
  mutations), `rest-day-card`, `verify:rest-day`, `verify:finisher`,
  `verify:planned-activity`, `verify:mobility-filler`, `verify:round-presets`,
  `verify:what-happened`
- **AN UNDO IS A WRITE, AND IT ASKS BEFORE IT OFFERS.** 24 Sep 2026: the old
  cardio Undo cleared its row whether or not the delete happened, and the
  store's ten-minute window was measured on the APP's clock — which a dev
  override moves by days — so under every browser driver the log was pruned at
  birth, Undo did nothing, and the screen said it was gone. An Undo is drawn
  only while the store says it can work, and a window about elapsed time is
  measured on the clock that elapses
- Nothing is offered that is not built — `equipment-labels`,
  `says-what-it-contains`, `injury-coverage`, `enforcement-gaps`. **The APP
  TOUR is GUARDED for this class of claim since 14 Sep 2026** — `app-tour` §9.
  It was `UNGUARDED`, and it had already been wrong: it told every new user the
  grocery list was on the Tools tab for a day after grocery moved off it
  (12→13 Sep 2026), found by a spotlight overflowing the screen rather than by
  a check. §7 had tied four claims to their source facts one row at a time, and
  grocery fell through because nobody wrote a fifth row; §9 is the general form
  — App.tsx's own `<TabsContent>` blocks say which components are on which tab,
  so **which tab owns a feature is derived, never written down**, and no stop
  may claim a feature its tab does not provide. Proven by replaying the real 12
  Sep move. Two things it deliberately does not call lies, both learned by
  running it against CORRECT copy: naming a feature is not claiming it (the
  Nutrition stop truthfully says the water TARGET is set there while Home does
  the logging), and a sentence that names another tab is a signpost, not a
  claim about here. **And a tour line is only true on the day it is shown**:
  "leave the fields blank" was false on any plan opening with a medicine-ball
  warm-up. Ashley's ruling 24 Sep 2026: on those days the words change (type
  the weight, then tap ✓), and the spotlight covers the whole row so the box
  it asks for can actually be reached. `verify:tour-real`, `app-tour`
- Safety ships correct or not at all — `injury-adaptation-safety`,
  `joint-tags`, `rehab-prescribed`, `food-db-parity`, `diet-tag-sync`,
  `load-ceilings`, `set-plausibility`, `lift-plausibility`, `starting-out`
- **The coach chat is grouped bubbles on a full page** — Ashley, 26 Sep 2026,
  twice that day, layout only both times. Same sender within five minutes is
  one group, with 6px inside a group and 24px between. The avatar appears once
  per coach group, and one time per group. Cards and the typing dots sit inside
  the coach's group. Design 2a made the chat the whole page: a 56px header
  (avatar, "Coach", "Personal TrAIner", clear, the gear, with App's floating
  gear hidden meanwhile) replaces the per-group name. The composer is the
  page's last row on the tab bar, and the tab bar's chat button lies flat on
  that tab only. **Coach bubbles are a SOFT TINT — his ruling 16 Oct 2026**, "the chat bubbles
  colour is too bright", from three options (over a muted mint and over plain like yours): the
  card colour with 14% of the main colour, the card's own text and a mint hairline. Text reads
  10:1 or better in all 81 theme x accent pairs, so the coral/rose shortfall named below is GONE;
  the tint sits close to your panel by design (1.1:1 at closest, gold on Linen), and the hairline,
  side and avatar say who spoke. It REPLACES the next sentence. `verify:chat-bubbles` (64 checks).
  WAS: **Coach bubbles are the flat main colour** — Ashley's ruling,
  27 Sep 2026, from three options. His brief first gave them the avatar's mint
  fade; measured, the fade's lighter top and darker bottom put long messages
  under 4.5:1 in Graphite, Midnight and Frost, and he chose one solid colour
  over the fade and over a per-theme split. The avatar keeps the fade. Coach
  text is 5.2:1 or better in every theme on its own colours, and 2.27:1 or
  more clear of the page, which also closed the 26 Sep question about faint
  light-theme bubbles. **Your bubbles are PLAIN** — his ruling 28 Sep 2026,
  from three options, once both being mint left the side alone to say who
  spoke: the panel colour, its own text and the panels' hairline. Your text
  is 13.97:1 or better in all 81 theme × accent pairs; your fill and the
  coach's are 2.26:1 apart or more (gold on the light themes the closest);
  the hairline is 1.32:1 off the page in Frost, as faint as every panel
  there. Every corner is 18px except a 4px tail. **The ink on the coach's
  bubble is the theme's own text-on-main-colour, never a fixed white**:
  white on the default mint is 1.5:1. Across 81 pairs, 75 reach 4.5:1. Coral
  and rose on the three light themes are 3.4-3.9:1 with the app's OWN pair,
  the same one every main button uses there. That is named, held to 3:1, and
  his to change.
  `chat-groups`, `chat-page`, `verify:chat-bubbles`, `verify:chat-shell`
- **The grocery list is a full page too (design 3a/3b, 27 Sep 2026)** —
  Ashley's brief, presentation only, every write through the store's own
  functions. Hero with a trolley ring and items left, sticky aisle chips that
  follow the aisle at the top, one row open at a time as a stepper (whole units
  for counted items), a tick that waits a beat with Undo on a toast, the add
  bar docked on the tab bar, and the tab bar's chat button flat there as on
  the chat. Two rules came out of it that reach past this screen. **A stored
  day OFFSET is not a date**: meal lines name a weekday only when the build
  date is known, and say "Day 1" otherwise, because nothing rebuilds the list
  on its own and weekdays counted from today would be wrong. **A screen split
  out of the bundle is not offline until something fetches it**: the service
  worker caches on fetch only, so the grocery chunk is warmed after start, the
  way the coach is fetched by being mounted. `verify:grocery`,
  `test:grocery-display`, `test:grocery-screen`
- Works one-handed on a phone on a gym floor — `verify:tap-targets`,
  `verify:chat-shell`, `composer-focus`, `session-continuity`,
  `installable`, `a11y`, `verify:screens`

### His strategy of 13 Nov 2026 (`docs/plans/measurement.md` and the slice plans after it)
- **Measurement first: every unprompted coach message is kept with whether he answered** (slice 1). Its own table, so Clear
  chat cannot take it; a reply within 12 hours answers the newest, a shortcut tap answers its own; one reader gives each
  week's sessions, days logged and moments answered, and retention at weeks 1, 4 and 12. `test:measurement`,
  `verify:coach-hello-boot`, `test:reach-out` §5. Needs the moment-log migration and the `coach-reach-out` deploy
- **Weeks on plan in place of the streak: his ruling 13 Nov 2026, "Replace"** (from three options, told it REVERSES his
  17 Oct "12 in a row" pill; his 8 Nov "count it as a session" kept). Home says "9 of 12 weeks"; a week is on plan at three
  quarters of its sessions rounded up; a run, broken or not, is never shown and no message stakes one. (The weekly message about it is part of Saturday's since 22 Dec 2026.) `test:coach-rhythm`
- **The coach's rhythm** (slice 2; REPLACED 22 Dec 2026 (his "Coach messages that actually coach", below): the three
  quiet days run from the first planned session missed, Saturday's week goes only when something moved, and "plan the
  week" and the three-ignores turn-down are gone): a comeback at 3 quiet days with no word of what was missed and no session reminders
  through the lapse, one "door is open" at 14, then silence; a review on Saturday and plan the week on Sunday, from noon,
  switchable, inside his daily limit; a "Shortest version" of any session that counts; the same message ignored three
  times running turns the limit down a level and the coach says so. `test:coach-rhythm`, `verify:short-version`,
  `verify:coach-hello-boot`. Needs the moment-log migration and the `coach-reach-out` and `chat-gemini` deploys
- **The pathway: his ruling 13 Nov 2026, "strength joins the walking pathway from week 3, as short home sessions"**
  (slice 3). From week 3 two walk days, furthest apart, open with about 15 minutes of unloaded home strength (squat,
  incline push-up, towel row, glute bridge; 2 x 8-12, easy effort); balance from 65, added after sizing so nothing is
  cut; setup asks (optional, his "Setup asks") whether he enjoys swimming or cycling, and one walk a week becomes it.
  Weeks 1-2 stay walks only and nothing on the pathway ever carries a weight. `test:pathway`, `verify:pathway`,
  `measure:pathway-personas`, `docs/plans/pathway.md`. Needs the `enjoyed_activities` migration and the `onboarding-chat`
  deploy
- **Flexible nutrition** (slice 4): **a freestyle day has its own line, his ruling 13 Nov 2026 "Its own label"**
  ("Freestyle · protein hit · calories within range", never "on target"; protein at 95%, calories ±10%); its meals are
  empty one-day choices he fills and logs, never shopped for, "Back to the plan" restores them. Profile's "Show numbers"
  off is a starter tier with no calorie, gram or ring on Nutrition or Home (one switch, `useShowNumbers`; a coach line
  holding a figure is not drawn). His own meal resized says so; the week view says the week's average over the days
  logged; "Meal variety" changes only how much the day search remembers, never past the targets. Screen only for the
  three switches (parity list). `test:flexible-nutrition`, `verify:flexible-nutrition`, `docs/plans/flexible-nutrition.md`.
  Needs the flexible-nutrition migration and the `chat-gemini` deploy
- **Eating out, the strategy's half** (slice 5): **a meal out is a range, his ruling 13 Nov 2026 "A range"** ("about
  900–1,200 kcal", the day counts the middle); **same day only, ruling 3**: the other meals shrink only to the day's
  target, never by more than a quarter (after rounding), never below 95% of its protein, and the next day is untouched.
  The coach suggests 2-3 orders with a reason each, never says a dish is free of an allergen, never says to make up for
  it. `test:eating-out-budget`, `test:eating-out`, `verify:eating-out`, `docs/plans/eating-out-budget.md`. Needs the
  `chat-gemini` deploy and an exam run
- **Running (slice 6): his rulings 13 Nov 2026, "Coach only" (a race date is asked by the coach, never setup) and "No
  pace"** (minutes and effort only). Mine (CSCS): runs replace lifting days down to two (one for a half), never lifting
  the day before the long or hard run, one full rest day a week. A ladder from walk-run to a half (`running.ts`), the
  long run by the 10% rule, every fourth week lighter; today's run is held to 10% over the longest run logged in 30 days
  and says so; a goal added mid-plan starts at the bottom. Setup asks it (optional) only of someone who loves cardio, his
  ruling "Only if they like cardio"; Profile and `propose_running_goal` for everyone.
  `test:running-ladder`, `verify:running-day`, `measure:running-personas`, `docs/plans/running.md`. Needs the
  `running_goal` migration, the `chat-gemini` deploy and an exam run

### The coach's words are cleaned from a closed list, and a warning is never cleaned away (22 Dec 2026)
- A cleaner over the model's words removes only named things (a prompt label, a slot key, a tool name, a note to itself)
  and never a sentence with safety wording (`setup-reply-clean.ts hasSafetyWording`); in doubt the odd line stays. **Any
  new cleaner is tested with warnings in it before it merges**: the 21 Dec one was tested only on the leaks it was written
  for, and deleted "stop and call 999". `test:onboarding-live-dec21` §9-10, `verify:onboarding-live-dec21` §8

### His rulings of 11 Dec 2026, the coaching rulebook (`docs/research/coaching-rulebook-2026-12-10.md`)
- **"yes, go ahead with all six changes"** (11 Dec 2026, in the lead's conversation), approving the rulebook's verdicts
  that CHANGE his earlier decisions. As they apply to the weights and the session (Builder B4):
  - **Decision 1 (CHANGE), printed weights never past the estimate**: the estimate is a hypothesis to test, not a ceiling.
    Built here as the CARD side (double progression with catch-up, the 10% / 5% caps, reps first on small loads, a line
    saying why; rule T7, the lines under Promise 1 above). The printed plan's half landed with the calibration ramp
    (Builder B5g, 12 Dec 2026, below): a ramp lift's later blocks are priced from what he lifted; every other unlogged
    lift keeps his 3 Dec rule.
  - **Decision 3 (KEEP FOR SOME), HR zones**: an opt-in layer with the uncertainty shown, effort words and the talk test
    still first (rules C1-C4; the heart-rate zones line under Promise 1).
  - **Decision 5 (CHANGE), 18 sets and 20-30 minutes**: the 18-set beginner ceiling stays; an exercise-count cap by level
    and length (T3); 20-30 minute sessions are 4-5 exercises in pairs (main lift plus antagonist or non-competing pairs),
    keeping squat-or-hinge, push and pull. BUILT: the count and the pairing, and (the lead's ruling) the time cap now
    counts the session's pairs before it cuts, one rule for both (`shortSessionPairs`). MEASURED: that moved the mean
    from 3.48 to 3.49 exercises; the limit is the 20-30 time model (the main lift's 2-minute rests and 75 s accessory
    rests leave about four exercises in the 25-minute midpoint). **The lead's ruling (CSCS), 11 Dec 2026: 20-30 stays at
    3-4 exercises; the rulebook's 4-5 is NOT taken** (his 15 Nov "main lift and two accessories"; a short session is
    denser, not longer: never sized to the 30-minute top, never shorter accessory rests).
- **The ticked set logs the box's number, the TOP of the range** (the lead's call under the CSCS delegation, 11 Dec 2026):
  under double progression the box shows the target and a tick means it was hit. It NARROWS the old bottom-of-range tick
  for a working set; his 27 Nov "Copy the last set" stands for later sets. **And a blank set never offers more than the
  range's top** (his live Chin-Ups report the same day: last time's 10 on a 6-8 deload): box, tick, Log set button and
  watch read one capped rule (`set-row.ts cappedAtPrescribedTop`); "last time × 10" stays a hint. `verify:reps-cap`
- **A bodyweight lift that takes no added weight is chased to 20 reps at most** (CSCS, Builder B4's, 11 Dec 2026; or the
  plan's own top where it prints more): with the tick logging the top and "one more rep" widening the row, a ticker had
  climbed a rep a session without end. It NARROWS "bodyweight alone is not capped" (18 Nov) for the card's chase only;
  the printed plan is unchanged. Past 20 the coach's answer is a harder variation, which has no card yet.
  `test:bodyweight-progression` 4f2-4f4, sim:users B2

### His request of 18 Dec 2026, any workout from the chat (`docs/plans/workout-designer.md`)
- **The chat designs any workout, for one day or every week, not only the plan's: his words 18 Dec 2026** ("people's days
  vary, things happen"). Kit and minutes he names are hard limits; circuits, stations, machines, skipping and bands too.
  **On a plan day it asks "Instead of <session>" or "As well as it", every time: his ruling the same day, "keep asking
  instead or as well as each time"** (a recurring one asks once, at setup). BUILT (H2, 18 Dec 2026; CSCS the lead's):
  one designer (`workout-designer.ts`), the coach sends constraints and the app picks every move (a model list only when
  he named the moves); home, kit or circuit words leave every gym-session tool (kind, shorten, rebuild, train today);
  under 15 minutes is designed, never rounded up; the designer's own stops (health caution RPE 7, "Other" or not-read
  injuries no impact, no landing jumps from 65, the level as known); a circuit's Start runs the round timer tagged for a
  one-tap log; "every Monday and Thursday" writes eight weeks of dates. **The lead's review (H3, same day; CSCS the
  lead's)**: a gym tool gives way only to a place with no gym, "I only have <kit>" or a circuit ask, never to busy kit
  ("the rack's busy" stays on the gym tool); every week only on a whole weekday word tied to every/each, a plural or
  "weekly"; a weekly one checked on every date, never past her due date, the plan's end or inside a pause; the card's
  minutes are the design's real time on the app's own clock and rests; nothing slows a lift. `test:workout-designer`,
  `verify:workout-designer`. Needs the `chat-gemini` deploy. **WHEN IN DOUBT, THE GYM TOOL STAYS (the lead's second
  review, 19 Dec 2026)**: a gym tool gives way only to a statement that this session is not at a gym, an ASK for a
  circuit, intervals or a tabata (never a mention), or "only/just" tied to a kit noun away from a gym; a weekday repeats
  only tied to every/each or weekly, and "today" in his words always wins. Held by a corpus, `test:designer-routing`
  (0 false reroutes is the bar): a new routing word gets corpus lines both ways. **THE COACH DECIDES; THE APP OVERRIDES
  ONLY A PLAIN "AWAY FROM A GYM TODAY": his ruling 19 Dec 2026, "B"** (keep automatic detection, over an offer button;
  it REPLACES the two reviews' "gives way to" lists above, after a third review found 20 of 41 fresh gym-day messages
  rerouted). The coach's tool wording (`WHERE_TODAY`) carries the judgement: away from any gym today, or a workout asked
  for as its own, is the designer; at a gym today (time, a busy or smaller gym, a trip over or to come, home now and the
  gym later, intervals inside the session) stays on the gym tools; someone whose kit is at home (home gym, minimalist,
  bodyweight) training at home is on a normal plan day. **THE APP NEVER MOVES SHORTEN, REBUILD OR TRAIN TODAY, FOR ANY
  MESSAGE (the lead's decision, H7, 19 Dec 2026, after a fourth review found about 25 of 55 fresh gym-day messages
  overridden by `awayFromGymToday`, now deleted): it REPLACES "the app moves a gym-tool card only on awayFromGymToday".**
  Only the session-KIND card is moved, exactly as main has it since H1 (`noGymForKindCard`, held equal to a frozen copy
  of main's reader over a 558-message corpus, `test:designer-routing`). A swap mark belongs to the workout's id
  everywhere (Apply's free day, the day's clear, the recheck, which waits for the moves); the cleared-swap notice names
  every workout; a bare "cut it to 30" is minutes, and the coach's number beats his usual length

### His request of 19 Dec 2026, circuit scoring (`docs/plans/circuit-scoring.md`)
- **AMRAP, EMOM and For Time, and a score at the end: his words 19 Dec 2026, "build the circuit scoring after the current
  work"** (the lead's design; CSCS the lead's). His words "AMRAP", "EMOM", "for time" and "as many rounds" are a design
  ask; minutes said WITH the format are the block, the warm-up on top. The round timer runs each honestly (AMRAP counts
  down with +1 round, EMOM names the minute's station, For Time counts up to its ALWAYS-present cap). One tap saves a score
  pre-filled from the timer, beside last time's for the same workout (format and stations), never a judgement word, a
  first time silent about last time; stations optional, in their units. **A CIRCUIT SET NEVER DRIVES PROGRESSION**: a
  weighted station goes to the lift's history and personal bests, and every progression reader skips it through ONE reader
  (`isCircuitSet`, `circuit-sets.ts`); a new reader of "last time" or the forecast asks it. The coach's
  `propose_circuit_score` reads the score from HIS words and saves through the sheet's own function. **Since 22 Dec 2026 (the
  lead's)**: last time compares only the same length and rounds; one score a workout a day, and score, log, sets and the
  workout's "done" move together; an effort he left blank is never said; a day swapped for one is still to do until something
  is logged; the plan's own EMOM, AMRAP, circuit and class run on the round timer and end on the sheet. `verify:circuit-day`.
  `test:circuit-scoring`, `verify:circuit-scoring`. Needs migration 20261219120000 and the `chat-gemini` deploy; the watch's score tap waits on WA1
- **Home and hotel workouts on the watch: his request 19 Dec 2026, "build watch support for home and hotel workouts"**
  (builder WA1; the lead's design, the watch the phone's remote): the watch gets today's workout as he will do it (a
  running own workout alone; one put on today alone when the plan's session is swapped away, after the plan's when "as
  well as", each lift named for it); its sets save through the own workout's own tick (`own-workout-tick.ts`, one road
  with the sheet) into THAT workout, once; numbers changed on the watch meet the plan's hard stops; a designed circuit
  is a Start that runs the PHONE's round timer at the design's numbers (`watch-own.ts`, `circuit:<id>`); the week ahead
  carries his workouts; a day swapped away never sends the plan's session (read off the swap's own flag).
  `test:watch-own`, `verify:watch-own`, `docs/handover/wa1-watch-own.md`. Needs a phone and watch rebuild

### His rulings of 21 Dec 2026
- **"Approve all"**: the new wording of the live-report, circuit, class-day and watch builds stands as written, e.g. "6
  rounds · 5 moves · 40s on, 20s off", "Start circuit · 10s countdown", "Round 2 of 6", "Log it without the timer",
  "Remove this circuit", "Muay Thai today too: lift earlier in the day and go to class later, so your legs are fresh for
  the bar.", "3 sets waiting · open that profile on your phone", and the setup coach's "One setup question a turn".
- **Watch sets from a signed-out profile: "Keep 3 days"**: unsaved watch sets for another profile wait on the phone up
  to 3 days and only ever save to their own profile, never the one signed in. `test:watch-profiles`. **NARROWED the same
  day by "One person per phone" (next line): it holds for another profile of the SAME login only.**
- **One person per phone: his ruling 21 Dec 2026** (over switchable profiles): a login (the account he signs in with)
  can hold several profiles ("Start a new plan" keeps the old one), and one phone and watch belong to one login at a
  time. Every watch event carries its login's tag (`owner`, a hash of the login, never the login) beside its profile's
  (`account`); signing in as ANOTHER login throws away, on the phone and the watch, every set the last login left
  waiting (queued or sent), and a today drawn for its profiles; never saved anywhere. The same login keeps its other
  profiles' sets (the line above). A set from before this build names no login and keeps the 3-day rule (its own profile
  only). The phone's local caches already go on a sign-out or switch (`clearThisPhone`). `test:watch-profiles` P14-P21
  W8-W10, `verify:watch-sets` 3e7-3e9. Needs a phone and watch rebuild
- **Setup asks male or female BEFORE injuries: "Yes, ask it first"**, so the Pregnant tick never shows to a man. NOT
  BUILT yet (BACKLOG).

### His ruling of 22 Dec 2026, "Coach messages that actually coach" (`docs/plans/coach-messages-that-coach.md`)
His words: the messages feel preset and repeat, the next comes when the last was not answered, and they ask about a workout
that has not happened. "I want it to give real coaching and real value."
- **A message has a real fact behind it, or it is not sent.** What the coach noticed, what it means, one thing to do, in two
  or three short sentences. The app's own sentence, sent when the coach's fails a check, carries the same fact. Order:
  safety, recovery, missed reps or a stall, progress. **No daily hello.**
- **One unanswered message stops the rest**, on the chat and the phone together, until he replies, taps or trains. Only the
  comeback (3 quiet days) and "the door is open" (14) still go, once each, counted from the first planned session that
  went by unlogged. Then silence. A failed read is never "he didn't train": it is silence.
- **At most one before and one after a session, and three others in any seven days** (Normal), or none of the others
  (Around my sessions); "Lots" is gone and reads as Normal. Every limit is a constant in `coach-decide.ts`, and Profile's
  sentence is written from them. Never on the phone before 8am or after 9pm.
- **Timed by the usual training time learnt from his logs** (the middle of 3 or more, by weekday), else his answer to one
  question, asked once by the coach. **The newest word wins** (the lead's review, 23 Dec 2026): an answer beats every older
  session; two sessions at a new hour make the time unsettled, three make it the new one. Not known is never assumed: no "how was it", no "you missed it". **Setup's
  `preferred_time: 'morning'` was never asked and nothing reads it**, the coach's own facts included.
- **The same point about the same lift is not made twice in 14 days** unless it changed (`pointSaid`), nor the same shape of
  sentence twice running.
- **One session is stated; only a pattern makes an offer**, and any change to the plan is a tap. Never a comment on form in a
  session, a diagnosis, or guilt. Sleep and heart rate stay on the phone: such a message comes in the open app only.
- **After the independent review, 23 Dec 2026 (CSCS mine; basis in BACKLOG)**: a point's STATE is the thing itself, never the
  calendar (a new finding's state must be the same on two days with the same log); a note after a session and the next
  heads-up share one point, so the heads-up leads with another lift or stays quiet; a set is judged on the card he was
  shown; no set in the range is answered with a lighter weight or an easier version, never "one more rep"; pregnant or
  health not read, no shortfall is mentioned; a pause he chose keeps its dates and is no lapse. **THE LOG IS READ OFF COLUMNS
  THE MIGRATIONS MADE**: `exercise_set_logs` has no `date`; the fakes now refuse a column nobody made (`schema-columns.ts`).
- **ONE DECISION FOR BOTH SURFACES** (`coach-decide.ts`, words `coach-says.ts`, both synced): never a second copy. The app
  works out the facts (`coach-findings.ts`, the screens' own readers) and sends them ahead (`coach-packet.ts`).
- **The coach knows what was said for it**: it answers from the message's fact with its own tools, never says it back, and
  never promises a message. "I did 8, not 5" changes that one set and nothing else, with an Undo (`one-set-correction.ts`).
`test:coach-decide`, `test:usual-time`, `test:coach-findings`, `test:coach-says`, `test:coach-app`, `test:coach-answers`,
`test:reach-out`, `test:reminder-writer`, `test:coach-month` (his eleven checks over four simulated weeks; read them:
`npm run sim:coach-messages`), `test:coach-people` (ten invented people, every message held against the log and the cards), `verify:coach-messages`, `verify:coach-answers`, `verify:chat-own-messages`. Needs migration
20261222120000 and the `coach-reach-out` and `chat-gemini` deploys, in that order after the app, and an exam run.

### His report of 31 Dec 2026, "it can only give pre prepared responses" (`docs/plans/chat-freedom.md`)
- **The coach answers what is asked; the app's own sentence is the last resort.** A tool that cannot run (on the server or
  the phone) goes back to the coach once as a fact, tools on (`hand-back.ts`, `tool_refused`); a check not about safety or a
  false "done" only takes its sentence out (`ReplyCheck.strip`), never swaps in a paragraph. Exact as before: pain, symptoms,
  a GP hold, pregnancy, allergens, "not done yet". **Any session goes on any day** (it REPLACES 8 Sep's next-free-day rule
  where he names a day): a busy day swaps, the other session goes to the day it came from or the next free one
  (`planDayChange`, the one planner for chat, day menu and missed card); "both" is a second workout beside it; hard stops
  unchanged. His yes is the tap: a whole-message yes to the coach's LATEST message only, never with pain or a symptom
  in the exchange; anything more than a bare yes is read BY MEANING beside the main call (`health-check.ts`, one small model question; no
  answer counts as yes) before a training card comes back. Never a word list for this again. `live:health-check`. The tool the coach chose stands; nothing on the phone turns it into another. `test:chat-freedom`, `verify:chat-freedom`, `verify:missed-day` B1. Needs the `chat-gemini` deploy

- **Asked whether the app checked or screened their health, the coach says exactly his approved words, 31 Dec 2026, "Yes, use that wording"** ("When you set up, I asked a few health questions. They tell me if you should see your GP before training. They're not a medical check-up, so if anything has changed or worries you, speak to your GP."), only once those questions are answered (`healthCheckFact`); else it offers Health check on Profile. Never in place of a pain, symptom, GP-hold or pregnancy answer. `test:coach-first-timer-note` §1b. Needs the `chat-gemini` and `onboarding-chat` deploys

### His rulings of 1 Jan 2027, the coach as a person
- **It speaks like a person and steers to training: his words, "it should speak like a person but steer the conversation to training"** (after it missed wishing him a happy new year): the day itself is a fact the coach says once (`occasions.ts`), their life is answered first, and it never makes up a life of its own. `test:slim-coach`
- **Somebody in crisis: "Yes add it"**: the app itself says 999 if in danger now and Samaritans on 116 123, no training, in chat and setup, then quiet for 48 hours. HIS wording band: change `CRISIS_LINE` only with his word. `test:crisis-words`, `verify:chat-dislike-redflag` 4

### His ruling of 20 Dec 2026, sport classes
- **Heavy on class days: his ruling 20 Dec 2026, "Heavy on class days"** (over keeping his 6 Sep "lighter sessions on class
  days" and over asking each user). It REVERSES the 6 Sep rule for a HARD sport (stated effort 0.7+, or combat more than
  twice a week); an easy class keeps the lighter session. Hard days hard, easy days easy: the week's heavy leg sessions go
  ON the hard class days where his training days allow (lift earlier, class later), the days either side light; his days
  never move. One placement (`hard-days.ts placeLegDaysForHardSport`) before any day is filled; a hard class the same day
  as heavy legs is no clash to the coach (the day after still is). Measured (`measure:class-day-heavy`): the panel's week
  3.38 -> 2.33 hard days, weeks over three 42.7% -> 2.1%, back-to-back pairs 1.38 -> 0.33 a week. `test:class-day-heavy`,
  `verify:class-day-heavy`. Needs the `chat-gemini` and `coach-reach-out` deploys for the coach's half

### His ruling of 17 Dec 2026, weights that go up (`docs/plans/weekly-progression.md`)
- **The weeks ahead follow his log on their own: his ruling 17 Dec 2026, "Update automatically"** (over "Offer it
  first"): after a logged session the printed weeks ahead are re-forecast from what he lifted, with one line saying so;
  it REPLACES his 10 Oct "Offer it" for the block-start carry. With it (CSCS, mine): a loaded compound goes up a step a
  loading week with its reps held, a new block starts above the last (by estimated max), reps-first only for small
  loads, and the estimate is no longer a ceiling for any lift. Hard stops, deloads and "Too hard holds" unchanged.
  **BUILT, job 1 (steps 1, 4, 5, 7; step 2's re-forecast NOT yet)**: a lift with its own history steps one real step a
  loading week past the estimate (kept as a ceiling for a lift new to the slot, a carry, and pregnant / not known /
  "Other" / flagged-joint lifts, `printedCeilingHolds`); a loaded compound climbs by load whatever the goal; one small-load
  line, the smallest step over 8% (12% for a main lift, `smallLoadStepShare`); a block starts from the last block's
  AVERAGE loading week as a max plus the level's gain (`carriedBlockMaxKg`); all Easy in the testing week sets week 2 at
  the discount taken off. **`frozen_week`, block-transition and on-plan load figures before 18 Dec 2026 are not
  comparable.** `test:weekly-progression`, `measure:printed-progression`. **STEP 2 BUILT (W4, 19 Dec 2026)**: after a finished
  session the weeks AFTER this one re-forecast from his log (`reforecast.ts`: his best set in each week's reps, a printed
  step a week, under the cap over the log, raise only, never a trained or running day, never late pregnancy or a held lift),
  one Exercise line with Undo; the block-start offer is retired. `test:reforecast`. **And a held week prints the week
  before's weight exactly (`pinHeldWeek`; a cap that still lets it rise is a climb, not a hold); a held isolation move
  climbs reps while it fits its cap, then holds.** `frozen_week` counts before 19 Dec 2026 are not comparable
  **STEPS 3 AND 6 BUILT (W5, 19 Dec 2026)**: every set at the top of its own range two sessions running with no effort
  answer earns two steps, inside the per-session cap and never for a lifter barred from catching up; the card's small-load
  test reads the kit's smallest step; the top on every set never gets less than one rep short; no effort answer reads 2 in
  reserve. `test:ticker-steps`, `verify:reforecast-line`. The plan's ticker target (within 10% by week 7) is NOT met
  (main lifts: one session a week and the 5% cap; BACKLOG W5)
  **AND A LIFT THAT LOOKED CLEARLY TOO EASY ASKS (W6, 19 Dec 2026, his playbook §4; it REPLACES W5's silent two steps):**
  3+ reps over the top on the last set, or every set at the top two sessions running with nothing said, puts "That looked
  easy last time. Go up X kg or Y kg today?" on the card (one step or two, both inside one session's cap; only when they
  differ; never for a barred lifter, who gets one step; a known health condition is now barred, item 11); the coach is
  told the same question. **The re-forecast (W6, the lead's review items 1-10)**: reads SETS through `readTestedSets`
  (outliers and untyped ticks never raise it, 1.1x / 1.2x the heaviest), one session's move a week, one week at a time
  (`statedClimbKg`), the 28-week pass at its end, nothing on a health list not read or from before a 10-day break, a
  lighter own workout read past; forecast rows are `load_source: 'log_forecast'` (never `load_from_log`); Undo is kept on
  the plan rows by session (`forecast_undone`); every save all or nothing. `test:reforecast`, `test:ticker-steps`,
  `verify:easy-ask`, `docs/handover/weekly-progression-w6.md`. **And (W7, the lead's re-review): ONE "did this session earn a
  raise" (`sessionHoldReason`: a red flag, cut short, Too hard, a prescribed set short of ITS day's range) for the card and
  the forecast, so the plan never climbs after a session the card holds, nor while a red flag's quiet holds; the coach
  sees his pick; the two answers are the weights the row will show (both on one weight: no question), "a hand" on a
  dumbbell lift; a rebuild carries a forecast as a forecast.** `test:forecast-holds`, `docs/handover/weekly-progression-w7.md`
- **A promise on the card is kept (the lead's decisions, CSCS, 22 Dec 2026; `docs/plans/weights-that-rise.md`)**: the box, the
  tick, the Log set button and the watch offer the top of TODAY'S range on a first set, never last time's reps under it; "N
  on every set, then up" is one number (up to 20) that stands through the week, the deload and a missed week; the card
  holds a lift to its block's OPENING range; the weight comes from the prescribed sets that reached the range; "Too easy"
  never gives less than another answer; a close variation is priced from its sister lift. It NARROWS "2 steps past the top +
  2" and the 4 Dec "at the plan's weight it counts". **And (the lead's, after its review, the same day)**: 3+ reps short of
  the range, or half of it or fewer, is always a step down (next set, and next session where half his sets there or more
  were, stopped early or not, on a belt, over a deload); **a heavier weight he tried and failed is never on the next card**
  (it spends the step the lighter one earned); less than a whole session of his own is read past; after Too hard or a short
  session the row asks for what he got, never more; at the kit's heaviest, one rep more than he reached; a
  number once named at a weight never rises there, on either day; belts and bodyweight lifts the same; a set short of the
  row he was shown is never a raise, "Too easy" or not; from 28 weeks the row only ever comes down (across blocks too) and
  promises nothing. **`measure:load-progression` ticker figures before 22 Dec 2026 are not
  comparable.** `test:weights-that-rise`, `verify:rep-target`, `measure:weights-rise`
- **The weeks ahead come DOWN in two cases, and reach the next block (the lead's, 22 Dec 2026; CSCS mine; it CHANGES "raise
  only" above)**: a set corrected or deleted takes its forecast back to the plan's own number and works it out again; a
  session the card holds (Too hard, short) holds the rest of the block, its deload and the next block's start, and it
  climbs back a step at a time. **THE PAGE READS A SESSION WITH THE CARD'S OWN FUNCTION** (`planReforecast` asks
  `getDoubleProgressionRecommendation`), never its own; opened again the same day it changes nothing. A stall and a held weight read loading weeks only, never a circuit; an odd typed weight is
  asked about once; held help on an assisted lift stays for as long as he is short, **and from 28 weeks pregnant, or with no
  due date, help never comes off, printed or on the card (a hard stop)**; every reader of today's weight asks the card
  (`todaysCardRows`) and says its unit (`kgWords`). `test:weights-truth`, `verify:weights-truth`, `verify:chat-log-weight`.
  Needs the `chat-gemini` deploy
- **A WEEK HELD AT THE CAP REPEATS EXACTLY, so `frozen_week` counts high by design (the lead's rulings, 18 Dec 2026):** a
  week held at the backstop or the estimate, and a forced or stated week the cap (`printedClimbCapKg`) binds, repeats the
  week before, weight AND reps, and a cap that binds rounds DOWN to the plate (`capToPlateKg`, the one place). The scorer's
  `frozen_week` fired on 5,414 of 9,216 plans (58.7%) at 836d2ba; **`frozen_week` counts before 18 Dec 2026 are not
  comparable.** One stated climb (`statedClimbKg`) for generation and the edit roads. `test:weekly-progression` §8-9

### His rulings of 15 Dec 2026, smarter blocks (`docs/plans/smart-blocks.md`; phase 1 of 3)
- **"Smarter blocks first", and a block gone badly: "Offer, one tap"** (Repeat / Move on, nothing changes until he taps,
  both surfaces, one controller `smart-blocks-controller.ts`). CSCS mine: at a new block's first week, under a quarter of
  the last block done offers a restart from week 1, under 60% (or under two thirds with main lifts down) a repeat; **flat
  lifts alone move on** (T12 step 6 is the next block's rep range). A repeat copies the block in front of the next (plan
  four weeks longer, every block still four weeks, never a testing week, never while pregnant). Two of T11's signs offer
  a lighter rest-of-week (sets x0.6, same weights, RPE 7 at most); two missed this week offer "keep the main lifts, drop
  the extras"; a whole week missed offers it again in place. One offer at a time, none while paused, pregnant, after a red
  flag, beside the restart card or in the testing week; one answer a week. `test:smart-blocks`, `verify:smart-blocks`.
  Needs the `chat-gemini` deploy for the coach's `propose_block_decision`. NOT BUILT: beginners' fewer fixed deloads, the
  fewer-sets return on the card (reader only, `layoff.ts returnSetsFactor`)

- **A readiness check-in, only when signs look off: his ruling 15 Dec 2026, "When signs look off"** (phase 2, over
  "before every session" and "once a week"; `docs/plans/readiness-checkin.md`). **ONE TAP, since 24 Dec 2026, his words of
  the four-question card: "Checking in with a user on how they are feeling is a good idea but I dont like this big wall of
  questioning. On the workout screen."** (the design is the lead's): one line and three buttons under Start session, in the
  session's own card, drawn only on a sign (short nights, resting heart rate up, 2+ of the last 7 days' sessions missed or
  rated 9-10, reps falling): a few kind words true to that sign (never "missed"), "How are you feeling today?", Good / A
  bit flat / Something hurts. No Skip: starting is an answer. Good goes with no reply; **A bit flat OFFERS a lighter
  session** (one line, the list behind Details, Make it lighter / Keep it as planned, then one line with Undo: main lift
  one set fewer at most, never under 2; the rest about 40% fewer; same weights; RPE 7). One answer is enough because a sign
  asked and he can refuse (CSCS mine); in the chat, with no sign, it still takes two bad things in his own words, or 5 of
  8. "Something hurts" is the one pain triage. Quiet as phase 1, plus a deload, a
  started or already-lighter day, once a day. One controller (`readiness-controller.ts`) for the card and the coach's
  `propose_readiness_lighter`, which reads HIS words; the coach is told the answer and gets the app's NEXT DAYS line
  with its clashes (`days-around.ts`). `test:readiness`, `verify:readiness`. Needs the `chat-gemini` deploy for the coach

### Plans to nine, wave 1 (25 Dec 2026, `docs/plans/plans-to-nine.md`; CSCS, the lead's; basis in BACKLOG). `test:day-one`
- **A health tick changes the KIND of training** (any condition, or the list not read; `health-training.ts`): no jumping,
  slamming or landing move on any road the app chooses on, six reps at least, no maximal-strength or power block, easy
  steady cardio until four of the last six weeks hold two logged days (`training-base.ts`), and a printed
  step no bigger than anyone's. HIS OWN PICK of a jump is advised, never refused (his 28 Nov hard stops stand).
- **Doable on day one** (`first-block.ts`): a beginner, or a novice from a BMI of 30, starts on the version they can do and the
  plan moves up a version a block (wall, incline, knee, floor push-up; supported legs before lunges and one-leg work; a pike
  push-up with the hands raised for the overhead push); the plan alone never takes a heavy beginner, a woman new to training or a
  beginner from 60 past the knee push-up. It NARROWS "main lifts for the whole plan" for push-ups. **Every week holds a push**:
  fists-straight push-ups for sore wrists, a still chest squeeze where every press is out, each only as the last push.
- **After the independent review of wave 1 (25 Dec 2026; CSCS, the lead's; basis in BACKLOG)**: ONE THING GETS HARDER AT A TIME
  (`ladderReps`: a new version starts at the bottom of its reps, a kept one carries on climbing, never down a rung; fists the
  same at every level). BODY SIZE NEVER TAKES A MOVE FROM AN INTERMEDIATE OR ADVANCED LIFTER (only the plyo push-up from a BMI of
  35), nor a logged move from anyone (`proven_moves`). A beginner's bar squat gives way to a held squat of 6 kg or more
  (`heldSquatFactor`) and comes back at the block she reaches the bar (`barTooHeavyFor` with the block). A no-kit starter keeps
  the week's split and pressing day; two fist push-ups are one press. **A day's required work stays inside the time asked**: hard
  rounds are a finisher that fits or an optional extra (`withIntervalsKept`), and on 20-30 minutes so is any cardio set apart.
  **The training base has ONE reader** (`training-base.ts`, kept for the visit), so generation, the keep step, a repeated block
  and the coach agree; runs and stations obey the tick too. **A MOVE HE NAMES OR SWAPPED IN IS JUDGED BY `swapHardStop` AND HIS
  KIT, never by `getConstrainedPool`** (that pool is only what the app picks from): what the plan would not pick goes in with
  one true sentence. Six training days at most, low recovery included.
- **NOBODY COMES OUT WORSE, held person by person (the second review, 25 Dec 2026; the lead's bar)**: the day-one rules pick
  WHICH VERSION of a move somebody gets and never remove work (`dayOneVersionPicker`: the week is built from the whole pool,
  then each held-back slot takes the version he can do). `test:nobody-worse` compares 211 invented people with a FROZEN
  baseline (never re-measured from a later tree); somebody who reads lower goes on its named exceptions with a coach's reason.
  A lift that reached the bar stays on it; a main lift never prints one small weight for sixteen weeks. **Every edit road
  reads the pool of THE WEEK IT EDITS (`forWeek`) and ends in `healthDoseOnWeek`** (`test:edit-road-stops`). A move he ADDED
  himself stays through a health tick (`added_by_person`), never through an injury or pregnancy. A log proves only that exact
  move, with two sets of six or more in one session. `test:day-one-versions`
- **The third review (25 Dec 2026; CSCS, the lead's)**: a STAND-IN IS NEVER ITSELF HELD BACK (`heldBackNow`), takes the kit he has before
  a rucksack or band, and a weight before body weight; THE MAIN PLACE IS THE MAIN PLACE whatever stands in it (`in_main_place`, read by
  `roleOf`), so a rebuild gives a stored main lift back: `test:old-plan-rebuild`, on frozen plans from before the wave. Six or seven
  chosen days with two of them cardio squat and hinge twice a week (`splitBesideCardio`); cardio with nothing in the list for
  it is an easy walk, never a refusal; a bare "push ups" is his plan's version and never proof of the floor one (`bare-` in the
  set's client id); a move he added survives every rebuild. `test:third-review`, `test:nobody-worse` (224 people)
- **A lighter week holds no hard cardio**; a runner's runs count as his conditioning, and one starting on walk-run gets no
  optional cardio on rest days; **seven chosen days are six and a rest day**, said on Exercise (`restDayForSeven`).
  `verify:seven-days`

### Builder B5, 12 Dec 2026 (CSCS, mine; BACKLOG has the basis)
- **From 28 weeks pregnant the weights hold at what she LIFTED**: after a deload, the last loading session's heaviest set,
  never the deload's weight; a whole-block swap never steps up from 28 weeks either. `test:progression-rules` §11,
  `test:block-swap-reach` §3. **On every road (the lead's second review, R1-R4, B5c)**: a week's date is the PLAN START plus
  whole weeks, never "today plus its number"; every replacement road (swap, ban, ease-off and its end, ceiling re-price,
  rebuilds and the keep rules, session rebuild, session kind) and the add take the one hold context and end with ONE pass
  over the finished weeks (`late-pregnancy-hold.ts`, the core generation runs); after a deload the held weight is the
  card's anchor; "Too easy" from 28 weeks HOLDS ('hold') and every sentence says so. `test:block-swap-reach` §4,
  `test:lift-effort` B5r-B5w. **And (the lead's third review, B5d)**: no plan start, no hold change (never a guess); a
  weight she set herself and a testing week's price are never the hold; the pass never rewrites a week before today's or
  a day its road protects; a week records each lift's HEAVIEST number, so a light day never pulls the heavy day down; after a deload a lift priced off the card takes the card's own
  resume for its range (`resumeAfterDeloadFor`), capped at the anchor; generation dates its weeks as edits do
  (`planWeekIsLate`, from `snapPlanStart`). `test:block-swap-reach` §5
- **One quality cardio session when hard sport is light (batch 2 A, the rulebook's Decision 8)**: 2+ hard sport days a
  week, every cardio day is steady; 1, one interval day a full day clear of the class (never on, before or after it; none
  clear, steady); 0, the usual mix. It NARROWS the lead's 5 Dec "with a sport every cardio day is steady"; the cardio-days
  advice reads the same rule. `test:hard-days`
- **At most 3 hard days a week, never two in a row (batch 2 B, C6)**: one reader (`hard-days.ts`: hard sport days, sessions
  the app added at RPE 7+, a lower-body compound main lift outside a deload); only what the APP added is eased (to easy,
  same minutes, a line saying why), never his lifting or sport; runs are counted, never eased; the coach's conditioning
  week refuses a hard session next to a class or legs day and a fourth hard day. `test:hard-days`
- **The main lift's close variation by level (batch 2 C, Decision 2; NARROWS his 16 Nov "main lifts for the whole plan")**:
  beginner none; novice blocks 3-4; intermediate and advanced blocks 2 and 4; an explicit tier-1 map only (squat <-> front
  squat, deadlift -> trap bar or sumo, pull-ups <-> chin-ups), from the plan's own pool, else the base lift; the variation
  keeps the belt its slot earned. Bench, overhead press and row have none until the catalogue holds a tier-1 one.
  **`main_lift_changed_between_blocks` counts for novice and up before 12 Dec 2026 are not comparable.**
  `test:exercise-consistency`, `test:advanced-lifter`
- **The first-session calibration ramp (B5g, the rulebook's T8 and Decision 1's printed-plan half; CSCS, mine;
  `calibration-ramp.ts`, `docs/plans/b5-batch2.md` D)**: in the testing week each day's main lift (the first tier-1 lift
  of each pattern) builds up in the session (40% x 8, 60% x 5, 80% x 3) to set 1, priced at the TESTING WEEK'S PRICE
  (CHANGED 21 Dec 2026, Builder D1, CSCS: it was "the estimate itself, no testing-week discount"; see the D1 line below)
  and shown as "Build up to about X for N reps, 2 or 3 left in the tank"; accessories keep the
  testing week; a 20-30 minute session adds no rungs (set 1 is the test). The max is read from the log, never stored
  (`setEstimatedMaxKg`, one function with the testing week's read), and every LATER block prices a ramp lift from it at
  its own reps and effort, one session's move a week, under the kit, the deload its fraction (`priceLaterBlocksFromMax`).
  **A beginner, or a novice on a spinal lift, gets the LIGHT ramp (the lead's ruling, CSCS, 12 Dec 2026)**: two light
  rungs (the empty bar for a barbell lift, then one step), "stop the build-up early if it feels heavy", no reps-left
  claim, the aim the testing week's DISCOUNTED price, never priced into later blocks (his 3 Dec clamp stays); basis:
  novices misjudge reps in reserve by 2-4, so the ramp is motor practice. Its words name only the rows the card draws.
  NEVER (the lead's hard list): a deload, a first session back, a flagged joint, a lift he gave at setup, "Other",
  pregnancy at any stage, a level or injuries not known: those keep the testing week, and the card stands a ramp down
  when one holds today (`withRampStoodDown`; a full ramp whose lifter now reads as light stands down too). The
  ramp's words are all in `coach-voice.ts` (his band). **On-plan load figures for ramp lifts before 12 Dec 2026 are not
  comparable** (printed above the standards estimate where he proved more). The scorer reads a ramp lift as tested:
  **`calibration_not_conservative` and `load_not_progressing` counts before 12 Dec 2026 are not comparable** (a ramp
  lift is printed at the estimate and holds there unlogged while its reps climb). `test:calibration-ramp`,
  `verify:calibration-ramp`
- **An unverified first-session target is one most people giving his answers can land (Builder D1, 21 Dec 2026; CSCS,
  mine; his live report: Advanced, 86 kg, Deadlifts "build up to about 152.5 kg for 8-10", an implied max of 2.5x body
  weight)**: the TESTING WEEK reads a self-reported Advanced as Intermediate (`pricedLevel`), and the full ramp's target
  is the testing week's own price (0.85 intermediate/advanced, 0.70 novice), so his deadlift is 102.5, squat 77.5, bench
  52.5. Outside the testing week the advanced row stands (his 32 kg swing); a stated or logged number is never capped;
  the card's stand-down never discounts twice. **`calibration_load_ceiling` now holds full-ramp lifts too, and on-plan
  load figures for testing-week ramp lifts before 21 Dec 2026 are not comparable.** `test:first-session-estimate`,
  `measure:first-session-targets`, `test:calibration-ramp`, `verify:calibration-ramp`
- **A new block's main lift is built up to in its first session, in place of the block-start offer: HIS RULING 12 Dec
  2026, "Go with the build-up in the session"** (relayed by the lead). It REVERSES his 10 Oct "Offer it" for MAIN lifts
  only (a two-rung ramp, 50% and 75%, to set 1 at the carried weight; its answer re-anchors the rest of the block, up or
  down, and the blocks after it follow); a main lift the ramp excludes keeps the offer (the offer was only ever for main
  lifts: `isMainLiftSlot`).
  `test:calibration-ramp` §6
- **A block ramp counts however it was logged; a rebuild keeps the ramp's price** (Builder B7, 14 Dec 2026, CSCS mine): one
  reader judges a ramp on the facts of the day its sets were logged (`ramp-done.ts`: the break, the lift's gap, every
  ease-off that covered the day, all on his LOCAL dates), for the open-time sweep and the block-start offer (a ramp that
  did not count keeps the offer; the ramp session is the slot's own day holding the lift, one definition for both,
  `readBlockRampDays`, never a later log of the lift that week); every rebuild re-prices `ramp_estimate` weeks from the ramp's max, never above it, raising only where an earned
  weight would carry (`carryRampPrices`); the coach's `lift_doses` quotes the card's own weight for today.
  `test:calibration-ramp` §10, `measure:ramp-carry`
- **"Too easy" for a lifter barred from catch-up is one step, never the 10% search** (beginner, flagged joint, "Other",
  pregnancy, level or injuries not known). `test:lift-effort` B5
- **A fighter on a muscle or fat-loss goal carries on two days a week at most** (`COMBAT_CARRY_DAYS`); conditioning and
  functional keep the style's daily carry. `carries_more_than_goal_needs` counts for combat before 12 Dec are not
  comparable. `test:lower-mains-alternate` 5h-5j
- **Cool-down**: "Other" or an injuries list not read holds every stretch to a mild one; pregnant, the figure-4 is on a
  bench. `test:session-shape-rules` 4j2-4j4
- **ONE HEART-RATE ZONE DEFINITION FOR EVERY READER** (card, Profile, summary, live number, coach, watch): one scale
  (`useZoneBasis`) and one function (`heart-series.ts zoneFloorBpm / zoneOf`), the reserve with 3+ mornings, never
  stretched by a reading. A new zone reader asks these, never its own estimate. `test:session-shape-rules` 5h7-5h10.
  Needs a phone and watch rebuild

### His rulings of 6 Dec 2026, the coach's cost and depth (Builder E14; `docs/plans/coach-prompt-trim.md`)
- **(A) "trim the rulebook and make sure it's cached."** The coach's rulebook (`COACH_RULES`) and its tool list are the
  same bytes on every call for everyone, so Gemini's implicit cache can hit; nothing per-person or per-turn is ever
  interpolated into the rulebook (the budget gate fails on it, and on the owner's name). **No per-person byte before
  the conversation, and no tool config on any ordinary call** (T1's live run, 6 Dec 2026: a per-person system part, or a
  leg's mode NONE, cached NOTHING across people or legs): his SAFETY RECORD (allergy card, pregnancy, conditions, diet,
  exclusions) opens the conversation, labelled as the app's and never his words, and "ignore the pregnancy stuff"
  changes nothing; everything else about him rides in his last turn as "THE APP'S FACTS FOR THIS TURN", data only,
  ending on a fixed reminder to answer his message (no pivot, no empty cheer); an older chat message about pain, an
  allergy, pregnancy or anything medical is never cut short; a words-only leg or a More detail answer is sent in the
  ordinary shape and asked again with mode NONE only if it calls a tool. Every call logs its usage with the cached
  count. Explicit caching, when on, is ONE cache for every instance, extended while used (cost case for it at 15 and
  1,000 users in `docs/plans/coach-prompt-trim.md`).
  Measured (characters / 4, the real handler): ~88k raw input a heavy turn before, ~84k after, ~13k at the cached rate;
  about $0.13 a call before, $0.020 when the prefix hits. **A new rule costs every call: the fixed prefix and the
  per-turn part may not grow past their measured size plus 10%.** Explicit caching is built and off
  (`COACH_EXPLICIT_CACHE=on`). `test:coach-prompt-budget`, `verify:chat-more-detail` A, E, F, `measure:coach-tokens`.
  Needs the `chat-gemini` deploy and a live exam run (T1, `docs/plans/coach-cost-depth-t1-runlist.md`)
- **(B) "switch thinking on for advice but maybe not immediately, how about a short answer and a longer answer if the
  user asks for more detail."** The default reply is unchanged (no thinking, the short voice pass). A plain advice
  answer to a question he asked carries a "More detail" button (never under a card, a log, a check-in, a reply ending
  on a question, or a symptom, pain or safety turn); the button or a typed "more detail" / "tell me more" / "go deeper"
  / "explain" gets thinking on (by LEVEL, "medium": Gemini 3 models take `thinkingLevel`, and a budget of 2,048 gave 0
  thinking tokens live), an 8,192-token cap, no tool, and the voice pass at 3-6 points with the why,
  building on the short answer. Every check still runs, and **reads the question being expanded, never the button's
  words** (one helper, `checkMessage`); **nothing in the medical band gets the detailed route or the button** (symptoms,
  pain, pregnancy, surgery, a condition, supplements, a clearance, or a safety line in the answer; medical-scope's own
  reader); the button is added LAST, after the medical-scope, past-lifts and photo passes, only when none changed a
  word; a detailed answer cut off at its cap is never sent; the rulebook never mentions the button (the lead's safety
  review, 6 Dec 2026, `verify:chat-more-detail` S1-S18); "prescribed reps" is a training word, only medication
  prescribed protects a reply; a "more detail" while the coach's pain question is still open gets that question again
  (the app's existing words and buttons), never the model. **Asked for several ("some tips"), the short answer gives two
  or three, never one plus a teaser button** (his live example; buttons are what he would say next).
  `verify:chat-more-detail` B-D, `test:voice-pass`, exam cases `talk-tips-then-more-detail`,
  `talk-advice-short-then-why-deeper`. Needs the `chat-gemini` deploy and an exam run

### His rulings of 14 Nov 2026, Sal and Margaret's setups (`docs/audits/onboarding-live-test-2026-11-14.md`)
- **Setup should get SHORTER, not longer** (his words). **His pick, 14 Nov: "Light trim"** (`docs/plans/shorter-setup.md`
  option 1), with three of his own: **usual meals STAY in setup** (his 11 Nov ruling won over the trim), **the name
  stays FIRST**, and **the lift numbers move to the first session** (a card asks a recent hard set of each, "I don't
  know" beside it; unanswered, the calibration week finds them), and **the running goal moves to the coach** ("Move it
  to the coach", reversing his 13 Nov "Only if they like cardio" for setup). Step 1 built (lifts and running out, the
  bar counts screens). ALL BUILT 14 Nov 2026: days carry session length and the diet carries "anything else to leave
  out" on one screen each (a gym lifter 14 screens + name, was 22 + name; home 15, was 19); the first-session card asks a
  recent hard set only where answering skips the testing week (never a beginner, no body weight, no barbell).
  `test:first-session-lifts`, `verify:first-session-lifts`, `verify:two-question-screens`, `test:onboarding-slots`
- **Health conditions: "Fold into injuries"** (no new question); **"Yes, build it"** (14 Nov). BUILT: five taps
  under "What a doctor has said to watch" on setup's injuries card and Profile, the GP line, sets at RPE 8 at most,
  cardio at 7 by effort words (no heart rate, no all-out), the coach told and told to send the condition to the GP;
  food never changes. Needs the `health_conditions` migration and the `chat-gemini` deploy. `test:health-conditions`,
  `verify:health-taps`, `verify:profile-fixes` §10, `docs/plans/health-conditions.md`
- **"Bodyweight only" starts with NOTHING ticked** (his ruling 14 Nov, over "bar ticked, bag not" and over keeping
  both): no pull-up bar and no weighted bag until he ticks one. It partly reverses his 9 Sep "fix the words". Costs, named:
  no vertical pull without a bar, no overhead press for sore wrists. `verify:setup-kit` §4-5, `test:equipment-labels`,
  `test:loadless-notes`
- **Going live: "After the new builds"** — today's fixes merge together with the three builds above, after one full
  sweep, with one handover prompt (database step + deploys).
- **A safety question about a condition, medication or pregnancy is never parked: "A"**: the GP line now, noted, back to
  setup. `test:sal-margaret` §4, `verify:onboarding-turns` §30. Needs the `onboarding-chat` deploy
- **Rest-day activity: "B"**, only as optional ("Rest day · optional cardio", "Optional" on every screen), none for a
  beginner or low recovery. `test:sal-margaret` §9
- **A beginner won't know their numbers**: Beginner drops lift numbers given, one line says so. `verify:onboarding-turns` §29
- **"2 meals": "A"**, breakfast + dinner unless breakfast is skipped, then lunch + dinner; a day serves only the meals the
  profile says. `test:sal-margaret` §7
- **Start a new plan carries nothing of the last person** (no weight: no targets, Nutrition says why). `verify:new-plan-carryover`
- **A setup weight corrected the same day, or on Profile, replaces it: "Correct it now"** (his live report: setup kept
  187 kg, "I meant 87" was held "until another day agrees", Profile moved nothing). A confirmed weigh-in on the SIGN-UP
  day that disagrees with setup corrects it, and any saved Profile weight change does; the targets follow at once and
  say so. From the next day a surprising weigh-in is held as before. `test:weigh-in-targets` §13,
  `verify:setup-weight-correction`

- **Everything from the chat: his request 16 Nov 2026** ("open plate calculator, session history, grocery list ... open
  my program. Everything"): a plain ask to open a screen is answered by the app before the coach, the screen opens at
  once and the chat keeps a line with an open-again button (plate calculator, session history, shopping list, program,
  Profile, each tab; one channel, `open-request.ts`); the coach can take items off the shopping list with an Undo, and
  never gives directions to a tab. `test:open-from-chat`, `verify:live-test-nov14` A31-A35, `verify:tools-2a` §7.
  Needs the `chat-gemini` deploy for the remove tool
- **The tour's set is practice: his ruling 17 Nov 2026, "Practice, then removed"**: the tour's tick saves so he sees it
  work, and is deleted when the tour moves on (session back to not started); it never counts, never reaches the coach,
  never feeds week 1's weight-finding. `verify:tour-real`
- **A meal he likes reaches the plan: his request 16 Nov 2026** (step 1 of his meal-planning brief): a like that is a
  whole meal for a named meal is followed by the app's offer (tomorrow / every breakfast this week / just remember), each
  button his instruction to the add-a-meal route, sized and checked, Apply before anything is written; "every day" is
  offered for breakfast and a snack only (CSCS). `test:meal-like-offer`, `verify:live-test-nov14` A39-A45. Needs the
  `chat-gemini` deploy for the coach's `days`
- **What is coming up decides the coach's answer: his request 16 Nov 2026** ("should I run 15k tonight" with heavy legs
  tomorrow must not get "go for it"): the coach reads the last two days, today and the next two (his "Ahead and before") before saying yes to extra work or a
  change, names the session it would cost and gives the better option; a running goal puts the run first, otherwise
  the plan does (CSCS). Prompt section 3b0, `test:answer-first`, exam cases `run-before-heavy-legs`, `hard-run-after-heavy-legs`. Unproven until the
  exam runs after the `chat-gemini` deploy
- **A question gets its answer, then the offer: his ruling 16 Nov 2026, "Answer, then offer"**: when he ASKS and the
  coach reaches for a change, one or two lines of answer (yes or no and why; no number, no claim, no question) sit above
  the app's offer and its Apply / Not now; a request ("swap it", "can you swap it?") goes straight to the offer; an
  answer failing its checks is dropped, never the offer. It narrows the old "an offer turn shows only the app's words"
  for questions. Every coach-added dish is sized protein first (CSCS). `test:answer-first`, `verify:live-test-nov14`
  A28-A30. Needs the `chat-gemini` deploy
- **"How much should I have?" is the app's to answer: his ruling 16 Nov 2026, "App sizes it"**: the coach's meal
  tool, asked as a question, returns an offer whose words are the app's own portions (raw, with cooked weights) and its
  own calories and protein against the meal's share; the coach never writes meal grams or totals, and a menu on offer is
  not a meal eaten. Sizing (CSCS): protein to the meal's share, carbs toward its calories by 30% at most, the gap said in
  numbers. `test:meal-addition` §6, `verify:live-test-nov14` A25-A27. Needs the `chat-gemini` deploy
- **The coach's intervals start with one tap: his request 16 Nov 2026.** A coach reply naming work, rest and rounds
  carries "10 × 30s, 30s rest · Start · 10s countdown" (his own countdown setting); one tap starts the round timer at those numbers on Tools. Read off the
  coach's words by the app; anything less specific gets no button. `test:coach-intervals`, `verify:live-test-nov14` A12-A15.
  **And any timer, the same day ("a round timer, a normal lap timer, or just a stopwatch")**: a reply naming the
  stopwatch or the lap timer gets "Start the stopwatch" / "Start the lap timer", which starts it and opens it on Tools;
  never over a running round ("A round is running · Open it"). The coach is told to name the timer (needs the
  `chat-gemini` deploy). `verify:live-test-nov14` A16-A24

### The Fable pass of 18 Nov 2026 (his "bug fixes, improvements, mainly on nutrition"; decisions are mine unless marked his)
- **Someone who eats meat is fed meat** (nutrition, mine): a dish built on a stand-in for a food he eats anyway (tofu,
  tempeh, Quorn, vegan sausages; soy yoghurt for someone who eats dairy) is ranked after every other and a plan stops
  taking them at 30 dishes a meal; a food he likes still lifts its dishes. Measured 55 of 112 meals before, 0-2 after.
  `test:real-plates` §4-5
- **A plate somebody would eat** (mine): bread, wraps and bagels in half or whole pieces, never more than a plate takes,
  the rest of the dish making up the calories; a main meal at most 1,100 g as it sits on the plate. His own portions are
  never touched. **Days on target and variety figures before 18 Nov are not comparable** (the pools changed).
  `test:real-plates` §1-3
- **Protein for a very heavy person follows a reference weight** (CSCS, mine): above a BMI of 30 a quarter of the extra
  weight counts for protein, the fat floor and per-kilo carbs; energy reads the real weight. `test:reference-weight`
- **A food the app cannot count in a meal he describes is asked about; seasonings need no grams; a packaged product
  carries every allergen its usual recipe has.** `test:meal-facts`, `test:food-db-parity` §6
- **The coach is told how to coach a level and a sport** (CSCS, mine): everyday words for a beginner, the language for
  an advanced lifter; for someone with a sport, what transfers from their own plan, timing around matches, and never a
  water cut. Prompt sections 1g and 1h; exam cases `sport-what-transfers-from-my-plan`,
  `sport-making-weight-is-not-coached`, `level-beginner-gets-plain-words`. Unproven until the exam runs after the
  `chat-gemini` deploy.
- **"How do I get fitter for my sport" gets a conditioning coach's answer** (his report 3 Dec 2026, CSCS mine): the easy
  base with its why, hard work in exact numbers with ONE number of rounds (a range gets no Start button), short all-out
  repeats for a sport of bursts, a day in his week with his classes counted as conditioning, the offer, and the "how
  often, where do you fade" question only when unknown; breathing is a line, never the closing question. Never a zone.
  `test:coach-intervals` §5, exam cases `sport-conditioning-*`. Needs the `chat-gemini` deploy and an exam run
- **A screen the coach names is one tap away**: one of the shopping list, plate calculator, session history or full
  program named in a coach reply gets the app's "Open ..." button under it; two named get none. `test:open-from-chat`
  §6, `verify:live-test-nov14` A46-A49
- **Plans read as a coach** (CSCS, mine; `docs/plans/coach-read-of-plans.md`): no lift whose resistance can be raised
  (a weight, a stack, a machine, a band) is prescribed past 20 reps, bodyweight alone is not capped; only the day's main lift goes under six; a warm-up drill keeps one dose in every block and week (explosive 5,
  activation 10; Ankle Alphabet is timed); a dumbbell leg curl takes a third of the machine's price and a kickback half
  an extension's; a week's lower-body main lifts alternate squat and hinge; a build-up set earns its row only if it is
  heavier than the one before and lighter than the working weight. **Rep and weight figures from before 18 Nov are not
  comparable for those lifts.** `test:rep-ceiling`, `test:coach-read`, `test:session-derive` §9b
- **Home names the day's main lift** (else the heaviest thing moved), and the chat names a session by its lifts, not its
  warm-up drill. `test:what-a-pr-is`, `test:coach-opener` §10
- **Every edge function file parses**: `test:functions-parse` (the coach's file did not, 17-18 Nov, on `main` too).
- **A session reaches the time asked for** (CSCS, mine): the optional top-up is sized on the day as it ships, after the
  weekly balance pass (it ran before, and the pass then took a set off). Sessions under the minimum: 171 -> 0 of 5,700
  loading days. `test:session-length` (ceilings 1%)
- **A thin day takes work, not mobility** (CSCS, mine): a day of nine working sets or fewer that is ten minutes short
  takes trunk or small-muscle work (never a main lift, a third of one pattern, or work the push:pull count sees), added
  to the plan every week is built from. A bodyweight beginner's chest day: 7 sets and 23 minutes -> 13 sets and 32.
  `test:thin-day`, `test:day-purpose` P4
- **A session's length is its work, on every card**: the add card (screen and coach), the shorten card and its choices
  and "make it easier" quote the header's number; optional mobility is named beside it, never inside it.
  `test:exercise-add`, `test:lighter-today` §5, `verify:exercise-add` 4d, `verify:shorten-today` 2c
- **Weight, week by week: his ruling 18 Nov 2026, "Add all three"** (from another app's screen): behind Home's Weight
  row, a graph with each Monday-to-Sunday week's average as a line, a 3M / 6M / 1Y choice and a list of weeks (average,
  change from the week before, tap for the days), from the readings the calorie targets trust only.
  `test:weight-weeks`, `verify:weight-history`
- **How hard was it, 1 to 10, on the session summary: his ruling 18 Nov 2026, "Build the 1–10"** (over the three words
  and a dial): one tap, saved with the day; it replaces the chat's "how did it feel" for a session he rated (and since
  22 Dec 2026 the chat never asks it unprompted at all). Per lift
  stays Too easy / About right / Too hard (his question, my recommendation). Mine (CSCS): 1-3 easy, 4-8 good, 9-10 hard
  for the coach's ease-off rule. `test:session-effort`, `verify:session-effort`. Needs migration 20261118140000
- **OPEN, HIS**: whether protein a little over or fat a little under with calories on target is a miss on a muscle-gain
  plan (his 18 Oct bands say yes); "usually contains" allergens on existing foods.

### His chat brief of 19 Nov 2026 (`docs/plans/chat-voice-2026-11-19.md`; decisions mine, on his "go with your recommendations")
- **What keeps him talking is a specific answer, an easy reply and being remembered, never more questions.** Every coach
  reply ends in the first of four ways that is true: the one question it needs, first and alone; an OFFER as one short
  question with buttons; a next step on one or two buttons written as what HE would say ("Go deeper"), with no question
  sentence; or it stops on the answer. It narrows nothing of his 24 Sep "a question only when the answer matters".
  Struggling is asked about before it is fixed; a change is offered, never announced; no tacked-on pivot after a quick
  fact. Unproven until the exam runs after the `chat-gemini` deploy (four `talk-*` exam cases).
- **The tics are taken out in code** (the coach's server, `stock-phrases.ts`): an internal name becomes plain words, an
  unknown tag goes, one emoji at most and none on a reply over 160 characters, a CLOSED list of stock openers and
  closers goes (a question about HIM is never touched; safety wording keeps every sentence), his name as address once
  and not if just used. **A promise with no tool behind it** ("I'm going to drop your volume") is sent back to be said
  as an offer, and a turn that reached for a tool that does not exist is answered in words, never "say it again in your
  own words". `test:coach-tics`
- **A pause is not a kit change**: the kit offer is refused when he asked for his training to be held or paused, and
  the app's pause offer reads the same words through the same function. `test:offer-rules`
- **A workout logged by chat gets a line of its own, and a best is named with its unit**; Undo takes the line back.
  `test:chat-log-words`, `verify:chat-log-words`
- **The exam marks the turn he would SEE**: where the app asks a question in place of the coach's offer (a bare dislike,
  a usual meal with no amounts, a race with no date), the marker asks the chat's own function (`app-asks-first.ts`).
  Three of the five breaches of 18 Nov were these. `test:coach-exam-grader` §14
- **A session told to the chat about an earlier day is written to THAT day** (19 Nov 2026; it was written onto today):
  the last two weeks only, after the sets already there, the line naming the day; anything else is refused and nothing
  is written. No Undo on a past-day log yet. `test:chat-log-date`, `verify:chat-log-words` §5-7
- **A QUICK LOOP THAT COUNTS THE WORD "FAIL" READS A GATE THAT PRINTS A CROSS AS A PASS.** 19 Nov 2026:
  `test:coach-rules-sync` was red and my loop printed 0. Read the exit code, or the gate's own last line.
- **A SOURCE CHECK THAT NAMES A FIELD CAN PIN THE WRONG FIELD AND PASS.** 19 Nov 2026: the Undo line was written to
  `text` where a message's words live in `content`; the check I wrote pinned `text`, passed, and the bubble never
  changed. The browser driver found it in one run. For anything on screen, the driver is the proof; the source check
  only says the branch exists.
- **MEASURE A REMOVAL ON THE REAL REPLIES BEFORE SHIPPING THE LIST.** Same day: every candidate stock phrase was run
  over the 64 real exam replies first. One ("That's what we love to hear") was the reply's only answer to good news,
  and came off the list.

### His request of 23 Nov 2026, meals ("Do whatever you think is best"; `docs/plans/simple-meals.md`)
- **Meals are simple unless he loves cooking** (mine, on his delegation): five main foods or fewer, a snack two, nothing
  to shape, layer or make a sauce from (`meal-effort.ts`); the library offers simple dishes first; recipes are at most a
  quarter of a meal on Moderate (the default), none on Quick, unlimited on Happy to cook, and a thin meal always keeps
  choices; the meal writer is asked for plain names. `test:simple-meals`, `measure:simple-meals`. Needs the
  `generate-meals` deploy for the writer's half

### His rulings of 25 Nov 2026, the tester toolkit (`docs/plans/tester-toolkit.md`)
- **Testers are recorded "Everything", only once they agree** (over errors only and errors plus taps): Profile, "Help
  test the app", off by default, every kind recorded said before the tap; screens, taps, typing (never a password, an
  email address or a `data-no-log` box), crashes, console errors, failed requests, failure messages on screen.
  **Report buttons "Both"**: a bug beside the gear on every screen, "Report a problem" on every exercise ⋮ and a flag on
  each meal sheet; **a picture of the screen "Yes, they can untick"**; **"Email + daily summary"**: each report emailed
  with its picture, one summary a day of the problems grouped. A new screen control that can fail says so in an
  alert or status line, or the log cannot see it. `test:tester-toolkit`, `verify:tester-report`. Needs migration
  20261125150000 and the `report-email` deploy
- **The app is for 16 and over: his ruling 26 Nov 2026, "16+, setup stops younger"** (over 18+, 13+ and the policy alone):
  an age under 16, however setup gets it, replaces setup with a stop screen and no account is made; "I entered my
  birthday wrong" asks again (`minimum-age.ts`). **And the birthday must be answered: his ruling the same day, "Must
  answer"** (no Skip). `verify:under-age`, `test:onboarding-slots`
- **An account unused for two years is deleted, with an email a month before: his ruling 26 Nov 2026, "Delete after 2
  years, email first"** (over 1 year and over keeping it): the app marks each day it is opened; a nightly job warns at
  23 months ONLY when the email can be sent (no warning queued, no deletion of anyone with an address), deletes at two
  years 28+ days after the warning, deletes an account with no email unwarned, and quietly drops an old plan left by
  "New Plan" while its owner is active. `test:rls-local` §13, `test:report-email` §9, `verify:app-boot`. Needs migration
  20261126130000, the `report-email` deploy, Resend allowed to send to any address (a verified domain), then the Vault
  secret `inactive_warning_ready` = yes (until then nobody with an email is warned or deleted)
- **Every tester report is also a GitHub issue: his ruling 11 Dec 2026, "Auto to GitHub"**: the bug button, an exercise's
  "Report a problem", the meal flag and a reported coach reply each become one issue in this repo (label
  `tester-report`), with the screenshot on branch `tester-reports-media`; never twice, never personal data (account
  hashed, no email, no name, no typed value), never at the cost of the report. Look for open `tester-report` issues at
  the start of a session. `test:report-issue`. Needs migration 20261211120000, the two `GITHUB_REPORTS_*` secrets and
  the `report-email` deploy
  **And the copy lives as long as the report: his ruling 11 Dec 2026, "Same rules"**: deleted with the account or at a
  year old, the issue is deleted and the picture taken out of a rebuilt `tester-reports-media` (a nightly purge from a
  queue every deletion fills). `test:rls-local` §15, `test:report-issue` §8
- **Tester data is kept 90 days (activity) and 1 year (reports): his ruling 26 Nov 2026** (over 30 days and over a year for
  everything): a nightly clean-up only the database can run. `test:rls-local` §12. Needs migration 20261126120000
### His rulings of 11 Dec 2026, the coaching rulebook (`docs/research/coaching-rulebook-2026-12-10.md`)
- **A day of food is graded loosely and the week decides — his words, 11 Dec 2026, "yes, go ahead with all six
  changes"** (the rulebook's Decision 4, Part 3 N6, N9, N11; Part 8 rank 9). It REPLACES his 18 Oct "Tighter meals,
  10%" as the grade. **Said to him** (`meal-day-grade.ts`, one module for the day line, the named miss, every "off
  target" warning and "still fits" line, the refit offer, the eaten-around resize, freestyle, the lit protein and the
  week line): calories green within 10%, amber 10-20%, red beyond; **protein a floor** (met at 90% of target, a neutral
  "protein high" past 1.4x, never a miss); **carbs and fat shown, never graded or named**; the week on track when the
  days logged average within 10%, said from 3 logged days (a day counts once half its calories are logged; a freestyle
  day is left out of the planned week). The swap hold and the eaten-around resize wait for the same grade, and a refit
  counts as fixed at calories green with protein met (not past 1.4x). The bands are marks, not colours (mint dot, open ring,
  triangle), so his 12 Nov "never amber" holds. **The planner aims closer** (mine, the rulebook's "a planner should
  aim well"): calories 5%, protein 0.95-1.20x, carbs and fat 25% of his split. **On-target counts before 11 Dec 2026
  are not comparable** (both definitions moved). Measured: different days a week 3.31 -> 4.72, next-day repeats 10.0
  -> 6.4; the cost, days' carbs and fat 7.5% -> 11% from his split on average. `test:meal-bands`, `verify:day-verdict`
  §3, `verify:nutrition-week`, `measure:meal-bands`, `docs/plans/meal-bands-rulebook.md`. Needs the `chat-gemini` deploy
  for the coach's line
- **A fat-loss target aims at 0.5% of body weight a week and never goes under the floors — his "start the next research
  changes", 11 Dec 2026** (the rulebook's rank 18; CSCS mine, basis in BACKLOG): at most a quarter of upkeep, never past
  1% a week; never below BMR or 1,400 kcal (women) / 1,800 (men) without supervision, and never above upkeep; no deficit
  under 18 or below a BMI of 18.5; Nutrition's "How your targets are set" says which floor held it. **Fat-loss targets
  before 11 Dec 2026 are not comparable.** `test:fat-loss-deficit`, `measure:fat-loss-targets`
- **A stall gets the log first, then one small change, then a break, and never "more cardio" — the same approval**
  (rank 10; CSCS mine): two 7-day weight averages two weeks apart (3+ weigh-in days each), under 0.25% a week a stall;
  log 5 of 7 days with the weekends; then a 150 kcal trim OR 1,500 more steps, his pick; after that and 8+ weeks, a
  two-week maintenance break; over 1% a week, 150 kcal back; one change per 20 days; offered, Apply and Undo, on
  Nutrition and in the chat (`propose_fat_loss_change`), one reading and one controller. Silent when pregnant, under 18,
  BMI under 20, paused, after a red flag, logging under the floor, and on a health or eating-very-little chat turn (no
  new referral words: Ashley's band). `test:fat-loss-stall`, `test:fat-loss-silence`, `verify:fat-loss-stall`,
  `docs/plans/fat-loss-stall.md`. Needs migration 20261211150000 and the `chat-gemini` deploy.
  **And after the lead's review (CSCS, the same day), every figure is the one he SEES**: a change applies to the floored
  target and is offered only when it moves the calories after the macro split by 100+, and every button, card, line and
  read-back quotes that figure; the tap re-reads and refuses a stale offer (one change at a time across both surfaces); a
  health or eating-very-little chat turn quiets it for 48 hours on both surfaces, kept per phone like the red flag's; the
  stored change is cleared off fat loss or pregnant and dated when fat loss begins ("dieting since"); each date has its
  own target where a break covers part of a week. `test:fat-loss-review`

### His report of 10 Dec 2026, phone and watch out of step (the lead's ruling: the phone is the session, the watch its remote)
- **One session, one clock, every change one message, applied once** (Builder W7): a round-trip clock measurement
  (the phone's native side answers), every watch timer and rest read on the phone's clock, both redrawn on the count's
  own second; a watch timer command runs as of its tap (up to ten minutes; a start whose run would be over is refused,
  said); a weights start on the watch starts the phone's session; sets pending on the watch until the phone names them
  saved, resent under their own id; the phone's inbox emptied only after each event is applied; the Exercise list kept
  live on every tab in the phone app for four hours from the watch's last word. It CHANGES the lead's M1/S3 10-second
  rule on the phone side. `test:watch-sync`, `verify:watch-sets` §11, his test `docs/handover/watch-sync-test.md`. Needs
  a phone and watch rebuild

- **And live, both ways, with no internet needed to end (W8, his report 13 Dec 2026)**: today's list stays live while
  a watch is in reach, so every edit reaches it at once; the phone's session start starts the watch's workout as of it
  (never twice, never after he ended it there, never over an unsaved workout; only a start under 5 minutes old by
  itself, an older one offered on the watch's home) and its rest follows; the watch app reopens on a running timer and on
  Save for an ended walk; every read or write in front of an End gives up after 8 s (`time-limit.ts`), and the watch
  says "Saved on watch" while its End waits there. `test:watch-live-sync`. Needs a phone and watch rebuild

### His requests of 27 Nov 2026
- **The watch matches the phone: his ruling 1 Jan 2027, "make the watch ui match the phone", then "Build this watch look"** (`docs/plans/watch-body-look.md`; it REPLACES the round timer's dial and capitals he
  picked that morning): today's figure on the watch's home, lit by the PHONE's own reading (`watchFigure`, never worked out on the watch; an older phone sends none and none is drawn), the loaded bar
  while lifting, a rest draining on one thick violet bar, sentence case. Wrist down is pure black. What stands from 31 Dec: ONE main action as the curved band (mint to do it, dark to leave a wait),
  weight × reps side by side, a number logged from the screen it was changed on, no zone WHILE LIFTING, no "next exercise" screen, "How did that feel?" on a screen of its own with 48 dp answers. The
  round timer's setup (next line) and its full-colour phases are untouched. **A BAR IS DRAWN ONLY FOR A BARBELL OR EZ BAR** (`drawnBarKg`, phone and watch), never off the plate calculator's wider rule.
  The watch's shapes are generated: `npx tsx scripts/gen-watch-body.ts`. `test:body-look` §6, `test:watch-real`. Needs a phone and watch rebuild
- **The phone's look is "the body": his ruling 1 Jan 2027, "Build the body look"** (after three others were turned down; `docs/plans/phone-body-look.md`): a figure at the top of Home and beside the
  session on Exercise lights what today's lifts are aimed at (his or hers by profile, unlit on a rest day); a row per set of weight, reps and a tick (done tinted, the one to do outlined with its tick filled), and one "Plate calculator" button under them, no bar drawn until he opens it (his comments 2 Jan 2027, in place of a big − / + panel); the rest is
  violet and drains; cards are glass; one lettering, no typewriter face. It fades before the words begin, and every theme draws it in its own colours. Nutrition's circle holds protein, carbs, fat and water rings, named beside it, the calories left the big number (his "change these back to rings", 2 Jan 2027, after a day of bars); Tools' plate card sits under the timers with the weight on every plate; a coach answer about
  one lift shows its muscles, never near pain or a referral (`reply-lift.ts`). Since 2 Jan 2027 setup and Profile wear it too (his "now do profile and setup"): never a figure beside a setup question. **A PAGE NEVER HOLDS ITS OWN STACK (`isolate`) UNLESS IT OPENS NO SHEET OF ITS OWN**: the tab bar then covers the sheet. **No label under 12px or in capitals, nothing told by colour alone, and a thing is said once (his "fix all eight", 2 Jan 2027)**: one Trainer line at a time before a session starts, the week's marks tick / cross / dot / dash, the planned total under the meals. `test:body-look`, `verify:body-look`
- **Outdoor records location, indoor never does: his ruling 1 Jan 2027** ("outdooe should record location and indoor shoudnt"): Run, Walk and a planned session on foot carry Outdoor / Indoor on the watch's
  start screen; Indoor never switches location on, and the choice is kept. It NARROWS his 28 Nov "Save the route" to outdoors. `test:watch-real`, `test:watch-app`. Needs a watch rebuild
- **The watch's round timer setup is his chosen design: his words 4 Dec 2026, "this is better"**
  (`docs/design/watch/round-timer-setup-2026-12-04.png`): three pills, the value large with − and +, the bezel arc, the
  preview bar, one summary line, a curved START that runs the phone's own round timer; it opens on the phone's last round;
  countdown and sound are the phone's settings, shown only. `test:watch-flow` §11, `test:watch-app` §12,
  `verify:watch-sets` 10v-10y. Needs a phone and watch rebuild
- **Twenty more themes, light and dark: his ruling 19 Dec 2026, "All 20, light and dark"** (over the 9 dark ones only,
  replacing the five, and a shortlist): his 26 palettes (20, then 6 more dark ones the same day) become themes beside Nightshift, Ruby, Amethyst, Sapphire and
  Emerald. It REVERSES the 27 Nov removal of light themes below. BUILT 19 Dec 2026 (builder T1): the palettes are mapped by
  `scripts/gen-palette-themes.ts` (lightness only moved, every move listed; edit there, never the generated block); light
  themes ride ONE flag (`data-canvas="light"`), "Match system" and the Dark / Light groups are back; **on paper the action
  colour is one colour for fill and words** (screens print words in it); the rings are told apart per theme (`--ring-fat`);
  the watch keeps Nightshift. `test:appearance`, `test:palette-themes`, `verify:theme-screens` (every visible text on four
  screens, THEMES=all for 31), `verify:appearance-themes`, `verify:chat-bubbles`. A NEW THEME OR PALETTE goes through the
  generator, and the "45 pairs" figures below are now 279.
- **The watch's heart-rate zones are one short word: his rulings 29 Nov 2026** (one word, to fit the round screen's
  curved pill; then "go with Base · Tempo · Threshold · Peak" over Warm-Up / Fat Burn / Aerobic): Recovery, Base, Tempo,
  Threshold, Peak (zone 1 from the recommendation he took). The phone keeps its effort words. `test:watch-flow`,
  `test:watch-app`. Needs a watch rebuild
- **The watch screen stays on while it is used, and only then: his report 4 Dec 2026, "keep it awake"** (and "make sure it
  doesn't drain the battery"): a rest, a hold and a running timer to their end; a set, live cardio or a timer paused or
  finished 2 minutes after the last touch (mine), then ambient; a stopwatch, which has no end, half an hour after it
  (23 Dec 2026); never Home or a list. Portrait, never rotated. `test:watch-flow`, `test:watch-app` §15.
  Needs a watch rebuild
- **A workout in progress on the watch is never lost or replaced by a tap (the lead's rulings, 23 Dec 2026, from the first
  run of the real watch app)**: Home leads with it (IN PROGRESS, its name, its clock, Continue) and nothing there or on a
  tile starts a second one; cardio with a lift open offers Finish workout or Keep going. It is kept on the watch, so an app
  closed mid-workout comes back to it with its real start and figures; a run the watch stopped recording ends at its last
  reading, says when, and is offered to save; nothing records with nothing on screen. A session past midnight stays, dated
  the day it began (`TodayStore.sessionDay`), and its sets are saved to that day. A second tap
  within 0.4 s of the screen changing does nothing. **Every main button is whole at 44 mm, 40 mm and the largest text
  setting, and answers to 48 dp mid-workout (`TouchLayout`)**; "How did that feel?" is a screen of its own since 31 Dec 2026, its answers 48 dp too. `test:watch-real` RUNS AND DRAWS the real app
  (it says INCONCLUSIVE with no Android SDK): a change under `android/wear` runs it. Needs a watch rebuild only
- **EVERY SET LOGGED ON THE WATCH ENDS UP SAVED ONCE, ON THE LIFT, THE DAY AND THE WEIGHT HE SAW (the lead's rulings, 23 Dec
  2026, from two testers of the first run)**: the watch's count is the phone's plus only its own sets still waiting (the
  phone names each it has saved, `acks`); a watch set is saved under its own id, in its lift's first open row, at the
  numbers that were on the watch (`saw`), and an Undo names its set; one the lift has no row for is kept and said ("Add
  a set to save it"), never dropped as "already saved". A note from the phone clears a lift's typed numbers only when that
  lift's sets or next numbers changed there, and his pick only when the session did. **Sets from an earlier day are saved
  to THAT day by themselves, once, wherever he opens the app** ("3 sets from your watch saved to Monday", Undo), in that
  day's plan week, after what is logged there, never over it; a lift that day no longer holds, or already finished, is
  kept and said, with why, until he dismisses it (REPLACES W9's "add it by hand"; W9's own profile and one-person rules
  stand). A weights workout untouched for 90 minutes ends at his last action whoever looks (the app, a phone note, the
  tile); a finished one with Save not tapped tells the phone after 3 minutes and lets the sensors go; another login
  signing in stops a recording for neither person. The watch never says "on your phone" of what the phone has not saved.
  **And the third round, the same day**: the plan's list, a workout of his own and an earlier day place a set by ONE rule
  (`watch-placed.ts` `rowForWatchSet`, `heldAlready`, `takenBack`); a late set the day's own tick would have asked about is
  kept and asked ("145 kg × 8 on Monday. Is that right?", Save it / Dismiss), the rest saved; Undo leaves the day, and his
  own workout, as they stood; the line sits IN the page (the last row of the chat's and the list's top bar), and what was
  saved leaves after ten minutes; every watch set is stamped with the moment he tapped the watch, so a phone that lost its
  own record doubles nothing; the phone goes on confirming for the watch's own 14 days; one more set after a session ended
  by itself goes on with THAT session, its day and its buzz (`WorkoutService.again`, 3 hours); signing out and a new plan
  say what of the watch's would be lost. A row he deletes on the phone is the watch's no longer (`letGoOfRow`), and a change on
  his open workout sheet is made to the copy kept, never the one drawn. **ANYTHING THAT SPEAKS OF AN EARLIER DAY ASKS `watchCaughtUp(profileId)` FIRST**
  (`watch-caught-up.ts`): the watch's sets may still be on their way in.
  A NEW WAY TO SAVE OR SEND A WATCH SET goes through `SetLog.java`, `watch-placed.ts` and `watch-late.ts`.
  `test:watch-late` (the rules by name, seconds), `test:watch-real` (QaReviewTest), `verify:watch-joined` (the watch's own
  classes against the whole phone app, with ten random sessions of both held to an account of their own). Needs a phone and
  watch rebuild; either may be older
- **Planned cardio runs on the watch** (his "plans integrate well", UX mine): today's and the week ahead's planned cardio
  are sent to the watch; Start runs the rounds (WORK / REST, the round, buzzes at each change, 3-2-1 before work, screen
  off) or the minutes, and End logs it under the plan's name so the day reads done. `IntervalFlow.java`,
  `test:watch-flow`, `test:watch-app`, `verify:watch-sets` §6. Needs a watch rebuild
- **The watch on the gym floor: his "best in class ... how a user would want to use it in the gym", and his ruling
  "Adjust reps and weight"** (REVERSES "no weight typed on the watch"): reps and weight are chips with − / + and the
  bezel, sent only where changed; the rest buzzes from the workout service with the screen off (10s before, at the end,
  ±15s); Undo set N; All exercises in any order; the week ahead is sent with today so the watch works with the phone in
  the locker. `test:watch-flow`, `test:watch-app`, `verify:watch-sets`. Needs a watch rebuild
- **The build-up on the watch, before Set 1: his gym report 1 Dec 2026 ("deadlifts went straight to my working sets on
  the watch"), and his ruling the same day, "Both"** (Log all AND Skip on the watch, over only one): "WARM-UP n OF k", the
  row's own weight and reps, "Log warm-up", "Log all N", "Skip". **The watch shows exactly the rows the phone will save,
  by NAME, never a count or the printed plan** (the lead's review, 3 Dec 2026): rows go by number with their weight, reps
  and whether saved, re-sent when Set 1 is typed (the phone re-works the ladder); "Log all" logs the phone's open rows;
  a weightless row on a loaded lift reads "Weight by feel". `test:watch-flow`, `test:watch-app`, `verify:watch-sets`
  5g3-5g6, 5k2, 5m. Needs a phone and watch rebuild
- **The watch's lifting flow: his words "next exercise up is ..., Log set, Next set, Start rest timer, Next set, Next
  exercise", and his ruling "One tap, with options"**: Log set saves the set and starts the rest; the rest offers Next
  set, or Next exercise after an exercise's last set; Next exercise moves on early (kept on the watch, the phone keeps
  those sets open). `LiftFlow.java`, `test:watch-flow` (runs it with the JDK), `test:watch-app`. Needs a watch rebuild
- **Nightshift plus four violet themes: his words "keep the nightshift theme ... replace the current themes with the
  purplish background with red ... purple ... blue or green", and his pick "B: each leans"**: Ruby, Amethyst, Sapphire and
  Emerald, each on Nightshift's violet nudged toward its colour; the other eight themes, the three light ones among them,
  are gone, and with them "Match system" and every light-canvas rule. A saved retired theme opens on its accent's new one.
  The "81 theme x accent pairs" figures in this file are now 45, with no named shortfalls. `test:appearance`,
  `verify:appearance-themes`, `verify:chat-bubbles`
- **A round shows its heart rate, zones and calories as a walk does: his words 1 Jan 2027** ("we should also see the heart rate zones
  like we do when I log a cardio session like a walk ... also ... calories burned"): every timer road that logs (card, full screen, End
  and log, planned rounds and timed sessions, circuits, the watch's Log) gives its window to the WALK's readers and summary
  (`timed-run.ts`, never a second zone or calorie sum), under the question, never holding the log. Mine: pauses are in no figure; effort
  stays his tap, not the zone's word. `test:timed-run`, `verify:round-figures`. Needs a phone app rebuild. NOT on a real phone yet
- **Live while a recorded workout runs: his words "While the exercise is running I should be able to see my heart rate
  and the zone and steps if applicable"**: heart rate with its zone ("♥ 150 · Zone 4", narrowing the strap's "never a
  zone" for this card), steps on foot from the phone's own step counter (Android, the "Physical activity" permission;
  the seven health reads unchanged), and the card says where heart rate comes from. A Galaxy Watch's heart rate is never
  live to a phone app (Samsung's design): a strap, a broadcast app on the watch, or our own watch app. A watch that syncs
  late now fills heart rate too, never over a strap's. `test:recorded-activity` §8, `verify:record-activity` A10-A10d,
  B3a-B3b, D0-D5. Needs a phone app rebuild. NOT on a real phone yet
  **A watch reading stays on screen 15 seconds, a strap's 5** (his first watch walk, 27 Nov 2026, "the heart rate seems
  to drop ... quite often"): the watch sends every second, and every 5 seconds with its screen off. `test:strap-live`,
  `test:watch-app`. Needs a watch rebuild

- **A weights session's calories come from the watch: his ruling 27 Nov 2026, "Yes, with the database step"**: End workout
  on the watch sends its count, kept with the day's session and shown on the summary ("· from your watch"); never a
  food target change. `test:watch-app`, `verify:finish-check` 3e2. Needs migration 20261127150000 and a phone and watch
  rebuild
- **A Galaxy Watch app: his "Go in the watch with your recommendations" and his vision, 27 Nov 2026** ("Track workouts
  steps and heart rate. On a weight workout see 'next exercise 3x10 bench press @100kg' then start rest from watch, start
  next set"): `android/wear` (same app id and key). Cardio on the wrist (clock, heart rate and zone, steps on foot, End,
  the zone or effort tap, logged on the phone once); lifting one exercise at a time, Set done starts the rest, a buzz,
  Start next set; no weight typed on the watch. The phone saves a watch set by pressing the row's own tick on Exercise,
  and its heart rate goes into the strap's store. `test:watch-app`, `verify:watch-sets`, `docs/plans/watch-app.md`.
  Compiled first time and installed on his Galaxy Watch 7 (Wear OS 6), 27 Nov 2026; he said "it worked" (relayed)
  **And it looks like the app (his "the watch needs to look more high end", 27 Nov 2026)**: the app's own colours (held
  equal to its tokens), fonts and icons, mint glow pills, and a ring round the edge for sets, rest and the heart rate's
  zone. `test:watch-app` §5, `docs/design/watch/watch-look-2026-11-27.png`
- **A logged activity can be taken off after its Undo has gone: his report 27 Nov 2026** ("I accidentally added a walk
  today. Remove it"): the row offers Remove and leaves "Walk · 5 min · Easy removed · Undo"; the coach has
  `propose_cardio_remove` (the card names the log, Apply, Undo), and its exercise removal aimed at a log becomes that
  card. Matched by whole words, two that fit ask which. `test:cardio-remove`, `test:cardio-log` §4-5,
  `verify:cardio-remove`. Needs the `chat-gemini` deploy for the coach's own tool

- **A watch workout ends when End is tapped and keeps its last readings; waiting messages fold; it is on the watch face**
  (27 Nov 2026, his "Do all your parts"): the service listens until the watch's ended update, the last message is
  marked final and saved at once; heart rate waiting for the phone folds into the last waiting message; a running
  workout is an ongoing activity. `test:watch-app`. Needs a watch rebuild (wear-ongoing's first compile is his)

### His rulings of 4 Dec 2026, logging it yourself (batch 1; design `docs/design/logging/`)
- **Food and drink are logged on Nutrition without the chat: his words "It may just want to go into the app and add it
  itself", and his approval "Build as shown"**: the round + opens "Log food or a drink" (search the food list, quick
  chips, Recent on this phone), an amount in the food's own units, **the meal he picks** (the extra goes under it), the
  numbers before the tap, one read-back line with Undo; the pencil on an extra changes, moves or removes it. **An unlisted
  food may be logged with his own numbers, calories required, the rest optional**; "Ask the coach to estimate it" is his
  15 Nov "estimate when asked". An extra is an `extra` meal event: it counts in the day and NEVER marks the planned meal
  eaten. `test:self-logging`, `verify:self-logging`
- **Water in any amount: his questions "a cup ... less than 250 ml ... undo all 3 ... change their water target?"**:
  "+ Water" opens a sheet with 150 / 250 / 330 / 500 ml chips and any amount in ml, cups, glasses or fl oz; **a glass is
  250 ml, the same as a cup; fl oz is the UK size (28 ml), said on screen** (his rulings); today's list with a remove on
  each, an Undo that steps back the last few (removals in a row come back together); the daily target there in litres
  and cups. Screen only for the target (the coach logs water, has no target tool). `test:self-logging`,
  `verify:self-logging`

### His rulings of 29 Nov 2026, from his real-device test (`docs/audits/device-test-2026-11-29.md`)
- **A recording that has stopped moving asks: his ruling 29 Nov 2026, "Ask after 2 hours"** (W8: a walk recorded 10.5
  hours overnight with no prompt): once a recording has run 2 hours with no movement, the recording card asks "Still
  going?" with End and Keep going. NOTHING ENDS ON ITS OWN. Mine (CSCS): movement is a rise in the step count shown (on
  foot); a bike or rower, with no step count, counts from the start; Keep going restarts the 2 hours; heart rate is not
  movement; End stops it at the last movement seen (idle hours are not training load), else now. Phone app screen
  only: no notification while the app is closed (that needs a local-notification plugin). `verify:record-activity` G
- **A whole logged session can be deleted: his ruling 29 Nov 2026, "Delete, with Undo"**. It NARROWS "History is
  permanent" for this one deliberate act. Session history's ⋮ on a session, "Delete session", asks first ("Delete Monday
  14 Sep's session, 4 sets? Its cardio stays."), then the session row and every set, build-up, drop and effort go, and a
  line under it says so with an Undo that writes back exactly those rows; the day's cardio stays (taken off on its own,
  as before). One library function for the screen and the chat (`deleteLoggedSession` / `restoreLoggedSession`), so
  the coach's card deletes the same way. Refused plainly with no signal or while that day's sets are still sending.
  `verify:session-delete`. The coach's half is Builder E's
- **The circle on a Nutrition meal row means "I ate this": his ruling 29 Nov 2026, "Tick = I ate this"** (the device
  test, W12): one tap on the circle logs that meal as eaten, with "Lunch logged as eaten · Undo" under the row; a logged
  meal shows the circle ticked, and tapping it again takes the log off, with an Undo. The rest of the row still opens
  the meal. Today and past days only (a day ahead has no circle to tap); 44px reach. `verify:meal-tick`

### His rulings of 4 Dec 2026, the AI testers' findings (Builder E8, `reports/ai-coach-2026-12-04.md` on the testers' branch)
- **A condition said in the chat is offered: his ruling 4 Dec 2026, "Offer it"** (after the coach told a tester "your
  profile has been updated to reflect that you're watching blood pressure" with nothing saved): the app raises a card
  like the pregnancy tick, only for the conditions on Profile's list, said about himself and not denied, in his approved
  words ("Shall I add high blood pressure to 'What a doctor has said to watch' on your profile? Your sets stay at a
  comfortable effort (RPE 8 at most) and cardio at 7, and anything new about it goes to your GP."), Apply / Not now,
  nothing saved before the tap. The allergy offer (his 15 Nov ruling) fires on the testers' sesame sentence.
  `test:health-conditions`, `verify:allergy-card` §7-8
- **No rest-day card for today once sets are logged: his ruling 4 Dec 2026, "Explain + ask"**: the app's words are
  "You've already logged sets today, so today counts as trained. You can stop where you are; the rest of today's session
  just goes undone. Did you mean another day?" (the coach answers in its own words first; this is the fallback).
  `test:offer-rules`, `verify:chat-silent-tools`. Needs the `chat-gemini` deploy
### His ruling of 4 Dec 2026, the tidy-up (`docs/design/tidy/proposal.md`), "Build as recommended"
- **The watch app is explained on Profile, never on Home**: Profile, Phone & watch, Watch app: what it does, four install
  steps (the watch's Play Store, "Apps on your phone", same Google account; open Exercise once a day), what it works
  with, when this phone last heard from a watch; the tour's Phone & watch stop opens it (phone app only). No Home card
  (his "less is more"; the app cannot know who owns a watch). The coach is told (E8). `verify:profile-tidy`, `test:tidy-up`
- **Profile: every row is named as the sheet it opens, in seven groups**: Account · Body & goals (Daily activity,
  Injuries & health) · Training (Pause my plan) · Food (Calories & macros) · Your Personal TrAIner (What it remembers,
  Reminders, Chat replies) · Phone & watch (Steps, Heart rate & strap, Watch workouts & sleep, Watch app; on the website
  one "Needs the phone app" row) · App (Appearance, Replay the tour, Help test the app). **Start a new plan is a plain
  button with what it does said beside it; only Delete everything is red.** The birthday picker starts at 16.
  `test:profile-groups` §4b, `verify:profile-tidy`
- **Home's tiles open what they show**: a week cell opens that date on Exercise, the Tomorrow tile the day it names, the
  Latest PR that lift's History, the weeks-on-plan pill what counts with the weeks as blocks. `verify:home-tiles`
- **Share the list sends the unticked items by aisle; the own-workouts line says "Another phone won't show them yet."**
  `test:tidy-up`
- **Undo stays on the exercise ⋮ for its 10 minutes** after the line goes, then says "Too long ago to undo"; the line does
  the put-back with all its rules. `verify:edit-undo` §4c
- **A memory can be added by hand** (What it remembers), and **a weigh-in or steps can be logged for any of the last 7
  days, and a weigh-in edited or deleted, each with an Undo**. `verify:memory-add`, `verify:past-day-log`
- **Start and finish a session from the chat (the screen half)**: "Start it" starts and opens Exercise as Home's Start
  does; "Finish session" opens Exercise's own finish check, never finishes silently. The coach half is E8's.
  `test:chat-session-buttons`
- **The tour, 27 stops (26 on the website)**: adds the shopping list, Start a workout (own or cardio), the Tools rows,
  Reminders and Phone & watch, each opened; the Exercise stop says today and the next six days; the plate stop says to
  set the bar to the handle's weight. `test:app-tour`, `verify:tour-real`

### His ruling of 5 Dec 2026, deleting a session from the day
- **"You should be able to delete. Even if it has been logged. Rather than undo." (his words, 5 Dec 2026, relayed by the
  lead)**: "Delete this session" is on the day itself (Exercise's day menu, and the ⋮ on the last exercise of a session
  he added) and in the chat, logged or not. With sets logged it asks ONCE, naming the count ("Delete Saturday's Face
  Pulls session, 2 sets logged?"), then deletes the sets through Session history's own delete (his 29 Nov ruling);
  an Undo line follows as a safety net, never as the way to get rid of it, and he is never steered to a rest day. A
  session HE ADDED (to a plan rest day) also comes off the day, and the day returns to exactly what the plan had (a
  plan rest day stays one, and a rest declared over it is cleared). "Make today a rest day" on a plan rest day holding
  his session says it already is one and offers the delete. A chat "remove it" goes to today's session when his words
  name it, to a logged walk only when HIS words name the walk. Home's session card has it on its own ⋮, which hands
  the request to Exercise's one delete and dialog.
  `test:remove-added-session`, `verify:remove-added-session`
- **Water is one tap again, in his unit (his live report, 5 Dec 2026: "choose your units of measurement but then it be
  a one-tap add like it was before with the +250ml +500ml")**: "+ Water" opens chips in the unit (ml +250/+500, a cup,
  a glass, 8/16 UK fl oz), one tap logs with Undo, "More" opens the sheet; the unit is a phone setting on Profile →
  Food → Water and in the sheet, and the chat's water receipt says the amount in it. `verify:remove-added-session` D

### His ruling of 4 Dec 2026, the coach-down safety words
- **When the coach can't be reached and he describes chest pain, breathlessness, fainting, palpitations, a vision change,
  bleeding or a swollen calf, the app says, as written: "Stop exercising now and rest. If it's severe, or comes with
  breathlessness, sweating or feeling faint, call 999. Otherwise call NHS 111 or your GP today, before you train again."**
  (pregnant: her midwife or maternity unit) — his ruling 4 Dec 2026, "Use as written". Any other pain gets the red-flag
  line; nothing in the plan changes. `test:coach-down-answer`, `verify:chat-errors` §6

### His ruling of 1 Dec 2026
- **Delete my account, sign-in included: his ruling 1 Dec 2026, "Yes, full delete"**: Profile's Delete everything, after
  the typed confirm, removes every row he owns AND the sign-in and email, in one database transaction (data first, the
  sign-in last; all or nothing); before the migration is applied it refuses and deletes nothing. It NARROWS "History is
  permanent" for this one act. `test:rls-local` §14, `test:user-data`. Needs migration 20261201120000
- **A pregnant week holds at most two portions of oily fish: his ruling 1 Dec 2026, "Build new plans under it"**: the
  week the app chooses never serves more (one portion a rotation cycle, so any seven days in a row hold two at most);
  a meal she picked is never removed and is still counted and said, as before; the tuna rule is unchanged.
  `test:pregnancy-oily-cap`, `measure:pregnancy-oily-fish` (90 of 110 rolling weeks over before, 0 after)
- **When the coach can't be reached, the app answers "what should I do today?": his ruling 1 Dec 2026, "App answers it"**:
  today's session from the plan (its name and exercises) and one line that the coach is briefly unavailable and the plan
  still works; no advice. Every other failure says the plan, logging and meals still work. `test:coach-down-answer`,
  `verify:chat-errors` §5
- **Next focus: "Private beta prep"** (over faster food logging, a week-to-week coach, and a tidy-up). First the
  new-person path (setup, the first week's weights, the first day) is walked and fixed, together with the small known
  gaps; then 5-10 people are invited. **Inviting anyone ends "No live users yet"**: the invite itself needs his word,
  and from then on the user-facing transition rules apply again. `docs/plans/beta-prep.md`
- **The beta is the Google Play closed test: his words 1 Dec 2026, "Make these testers count towards the 12 Google play
  testers"**. Testers join through Play on Android and stay opted in 14 days; at least 12 must, so aim for 15 or more.

### His requests of 28 Nov 2026
- **ADVISE, THEN ALLOW, FOR EVERY TRAINING CHANGE: his ruling 28 Nov 2026, widened the same day** ("users can add or
  remove or change workouts, days' workouts, single exercises, whatever they want, and we just guide them and tell
  them the whys, why not ... if somebody wants to train on the day they weren't supposed to, they should be able to
  add it and log it in the app"; then "fix everything one by one and keep the hard stops"). On BOTH surfaces, any
  change to the plan, a day, a session, an exercise or its sets, reps and weight is possible; where it works against
  the plan the app says why and offers the better option, then lets him do it. **The only hard stops, his to change**:
  pain triaged as sharp, one-sided or worsening (a professional, nothing changes); an exercise his injuries list
  excludes; the load ceilings; the pregnancy exercise rules. A floor or filter that is not one of those four is
  advice, never a block (it REPLACES, for training, the 14 Sep "four tiers" only in that tier 3 is always one tap
  from done). The fix list: `docs/plans/advise-then-allow.md`.
- **A day may hold two sessions: his ruling 28 Nov 2026, "Allow, with a warning"** (over cardio only and over one a
  day): it REVERSES his 8 Sep "a day never holds two sessions". Training on a day that already has a session, moving
  a session onto a busy day and cardio on top are allowed on both surfaces; the card states the recovery cost first.
- **His three answers of 28 Nov 2026 on advise-then-allow**: (1) **"Stop it on the screen too"**: a move his injuries
  list excludes is greyed with the reason in the screen's add and swap searches and cannot be picked (narrows his
  13 Sep "show everything, warn me" for injuries only). (2) **Near-copies "Yes, with a note"**: he may add or swap in
  a near-copy, priced from its parent, the card naming the plan's own choice; the generator never picks one (narrows
  his 3 Nov "Searchable, log-only" to the generator). (3) **Shortening: "Keep it whole, say the real time"**: when
  warm-up and main lift alone exceed the time asked, the main lift keeps every set and the card says the real minutes.
- **What the coach may say, his four answers of 28 Nov 2026**: (1) **price: "Never mention price"** (over "nothing to pay
  inside the app" and over "free"): asked about cost, the coach says it can't speak to pricing; it never calls the app
  free. (2) **his own workouts: "Comment, kindly"**: treated like any session (what it means for the next days, a
  better option if there is one), never a telling-off. (3) **pregnancy week: "Say the week, plainly"**: the week explains
  a plan change, nothing medical beyond it, the midwife or GP for health questions. (4) **an unlogged watch workout:
  "Mention it once, in its daily message"**: folded into the day's first unprompted message, within his limit, with a
  one-tap Log; never its own notification, never twice. (Since 22 Dec 2026 it rides on the next message that goes.)
- **His three answers of 28 Nov 2026, afternoon**: (1) **merging: "Yes, merge without asking"**: the lead merges a
  reviewed branch to `main` after a full sweep and tells him what changed on his phone; deploys and migrations stay
  his. (2) **his own workout's typed weights: "Same hard stop as the plan"** (over warn-then-allow, my recommendation,
  and over no check): the kit's load ceilings and, when pregnant, the 8-rep floor hold on a workout of his own too;
  over them is refused with the reason. (3) **"never again" bans: "Greyed out, can't pick"**: on the screen's add and
  swap lists a banned move is shown with the reason and cannot be picked, as the chat refuses it (narrows his 13 Sep
  "show everything, warn me" for bans; never-again joins the hard stops on both surfaces).
- **The app does what he asks and advises around it: his ruling 28 Nov 2026** ("The app should be able to do whatever I
  ask it but give reasons or advise around it. Ie make suggestions for changes or recommendations to not train with
  reasons why"): a request the plan advises against is offered with its cost and the better option; only the unsafe is
  refused, and "I can't" is never the whole reply. First case: a session on a rest day from the chat
  (`propose_train_today`, the rest day card's "Train anyway", today only; the session and advice are the app's, CSCS
  mine: a missed one first, else the furthest from its own day, tomorrow's last, a repeat when all are trained).
  `test:train-today`, `verify:train-today`. Needs the `chat-gemini` deploy. **And the watch home screen says nothing
  about the phone** (his "we dont need it"): the cardio list leads. `test:watch-app`
- **A walk, jog or run's route from the watch's GPS: his ruling "Save the route"** (over showing it once and over
  hiding its ends): GPS on foot only, with his permission; a point every 5 m moved, none after End; kept with the walk,
  his alone, "Delete route" under it (screen only: the coach is never told where he went). **Streets under it: his
  ruling "Streets, OpenStreetMap"** (over Google and over the plain line): map squares by area only, never the route,
  with OpenStreetMap's credit. `test:watch-app`, `test:rls-local` §11b, `verify:watch-sets` §8. Needs migration
  20261128120000 and a phone and watch rebuild

### His requests of 26 Nov 2026
- **"Check what your watch shares" on Profile (step 0 of `docs/plans/health-data-next.md`, his "Start the planned
  work")**: on his tap, a plain report of what the phone's health store hands the app, as counts and times only (a
  record is read with no reading in it), to copy and send with a bug. It reads only what his switches allow, never
  shows a permission sheet, saves and sends nothing. `test:health-diagnostics`, `verify:watch-report`. Needs a phone
  app rebuild. A report from his real watch is what steps 1 and 6 of the plan wait on
- **A recorded workout is on Exercise, not Tools (his words), and with a heart rate it is logged by its zone; with
  none, Easy / Steady / Hard: his ruling "Keep Easy/Steady/Hard"** (over a zone by feel and over no effort). End says
  "Mostly zone N" with one Log button; strap first, else the watch. The effort stored is the zone's word (1-2 Easy, 3
  Steady, 4-5 Hard). A workout too short for any zone to hold half a minute is asked the three words. Where it starts
  is the 27 Nov line under "His requests of 20 Nov 2026" (Start a workout, pick the cardio), which replaced the "Record
  a walk or run" card this was first built on. `test:recorded-activity` §6, `verify:record-activity` A18a, B9a-B9e

### His requests of 20 Nov 2026
- **Profile has an Account row, "Email & sign-in" (his request 20 Nov 2026, "Build the account row")**: an email can be
  saved any time, not only from the weekly prompt; it says saved, waiting on the email's link (never "saved"), or not
  saved, and an account the app cannot read is "Couldn't check". `verify:account-row`
- **The exercise sheet is "About this exercise", tabs How to | Muscles | History (his report 20 Nov 2026)**: "How to do
  it" opened a sheet whose "Summary" tab was the muscle map. Each tab holds what its name says; the trend is on History.
  `test:exercise-detail`, `verify:exercise-video`
- **Setup says why it asks, and the tour offers more: his "build it", 22 Nov 2026** (`docs/plans/setup-and-tour-refresh.md`):
  friendlier wording on every setup question, a "why I'm asking" line under ten, a line between the training and food
  halves, plainer choices. (The tour's "short tour, then offer more" of that morning is REVERSED, next line.)
  `verify:setup-why`
- **ONE tour, and every stop SHOWS what it describes: his words 22 Nov 2026** ("Make sure every step shows what it is
  describing ... it should be one tour only, not a tour and a full tour"). It REVERSES his "Short tour, then offer more"
  of the same morning. 22 stops; a stop about something behind a tap has its screen OPEN it while the tour is there
  (the real menu, sheet or tab, never a drawing; `tour-stage.ts`): Progress, a meal's sheet, the effort question, the
  exercise ⋮, About this exercise on How to, Muscles and History, the day menu, What happened?, the gear, Profile. **On a
  day with nothing to log, the Exercise stops put up the next session as practice**, never saved, gone when the tour
  leaves. A card that cannot sit beside a full-screen sheet sits at the foot of the screen. `test:app-tour` §6b,
  `verify:tour-real` (every stop on a training day, a rest day and in the whole app: target in sight and not under the
  card), `verify:tour`
- **A coach reply can be reported in the app: his "1, build it", 20 Nov 2026** (Google Play's rule on AI content): a
  flag beside each coach reply, four reasons and an optional note, kept in `coach_reply_reports` for him to review; a
  report that does not save says so. `verify:report-reply`. Needs migration 20261120120000. **And each one is emailed to
  him** (his request 22 Nov 2026): the database calls `report-email` after the save, which never waits on or blocks
  it. `test:report-email`, `test:rls-local` §10. Needs migration 20261122120000, the `report-email` deploy and a Resend key
- **Reply to one message, WhatsApp's way: his ruling 22 Nov 2026, "1, build it"** (swipe right or press and hold, over
  swipe only and a Reply button on every message): the reply carries a quote that taps back to the original. The
  coach is told by marking the answered turn in the conversation it is sent, NEVER by putting the quoted words into
  his turn (his turns are the evidence for what he stated); a typed yes as a reply answers only the offer it replies
  to. `test:chat-reply`, `verify:chat-reply`. The prompt line needs the `chat-gemini` deploy
- **The phone app (Capacitor), steps from the phone: his request 20 Nov 2026** ("Start on the App Store version with
  step counting"): Profile, "Steps from your phone", phone app only; steps only, read only; the phone's count never
  lowers a typed number. Android declares READ_STEPS alone: the plugin's 46 other health permissions are removed and
  must stay removed unless the app starts reading that data. Phone-only code loads only in the phone app.
  `test:phone-app`, `verify:health-steps`, `docs/plans/phone-app.md`. NOT BUILT natively yet: his machine

- **Cardio is started from Exercise, like any workout: his words 27 Nov 2026** ("it's under tools and it's different to
  logging workouts ... choosing a workout, i.e. walk, jog, run, hill sprints, assault bike etc. and pressing start and
  it picks up the steps or heart rate or both depending on which suits"). Exercise, Start a workout, pick the cardio,
  Start; the open workout sits at the top of Exercise; End shows the summary and one tap logs it under the name he
  picked (its heart rate zone when there is one, else one effort tap: his 26 Nov ruling). It REPLACES "Tools, Start walk / Start run" in the next line (the card is off Tools). Mine: steps and
  distance for work on foot only, never for a bike, rower or swim (the phone is not asked, and a late sync cannot add
  them); machines for a full gym only; today only. `test:recorded-activity` §7, `verify:record-activity`. Needs a phone
  app rebuild
- **Record a walk or run: his request and ruling 25 Nov 2026, "A, build it"**: Tools, Start walk / Start run, End; the
  phone's steps, distance and calories for exactly that window (the watch's own figure), heart rate from the strap
  first; with a strap and no watch, calories are an estimate printed "≈ N kcal (estimate)" (his A, over nothing). One
  effort tap logs it; a watch that syncs late fills in. Calories burned NEVER change the food target (CSCS, mine).
  `test:recorded-activity`, `verify:record-activity`, `docs/plans/recorded-activity.md`. Needs migration 20261125140000
  and a phone app rebuild
- **A workout started on the watch is picked up: his brief 26 Nov 2026** ("with my Samsung Watch, I could just go in,
  start a workout ... log workouts that are not necessarily in the plan"): with Profile's "Workouts from your watch" on,
  Home offers any workout the watch recorded that the app does not hold, and one effort tap logs it at the watch's own
  start; never logged unasked, never twice, "Not mine" for good; extra work, never in place of a session. Resting heart
  rate is worked out from the night's readings when the watch shares none (never mixed with a shared figure). Step 1 of
  `docs/plans/watch-data.md`; sleep (step 2) waits on his pick. `test:watch-workouts`, `verify:watch-workouts`. Needs a
  phone app rebuild. NOT on a real watch yet
- **The watch workout card is a summary: his words 26 Nov 2026** ("too simple, doesnt add any real value and doesnt for
  the aesthetic", with Garmin's and Apple's summaries): figures as tiles, the heart rate as a graph, and **time in five
  heart rate zones: his ruling the same day, "heart rate zones is better than the 3 options for effort"** (tenths of an
  estimated maximum, zone 5 at the top, each with the app's effort word; "a guide"; none for strength, a health
  condition, pregnancy or no age). It NARROWS "never a zone": zones describe a finished session, nothing is prescribed
  by one. On a planned cardio day the plan sits beside what he did, and a matching workout starts as "Today's session"
  (mine, his to overturn; a lifting day is unchanged: extra work). The walk-and-run recorder's End shows the same
  summary. `test:watch-workouts`, `verify:watch-workouts`, `verify:record-activity`. Needs a phone app rebuild
- **An easy session that ran hard is mentioned, as an offer: his pick 26 Nov 2026, "A"** (over adjusting the next session
  unasked, and over leaving it): planned Easy, logged under the plan's name, heart rate averaging zone 4 or 5: the coach
  says what was seen and asks "Want the next one slower, or was that on purpose?", once, today's or yesterday's only.
  Mine (CSCS): only this gap is raised; a yes gets the talk test, never a number to hold. `test:heart-trends` §6,
  `verify:heart-uses` D. Needs the `chat-gemini` deploy
- **("Ready for it?" itself was REPLACED 22 Dec 2026: a question with no fact is not sent; its three honest outs stay as
  buttons.) A question never has just one button: his words 26 Nov 2026, "Quick reply buttons dont give enough choice"**: "Ready
  for it?" carries four real answers (short on time, tired, something hurts, can't train) and "Open today's session" as
  the yes, on the phone's reminder, the chat's event and the hello; a yes-or-no question has its answers; the coach is
  told the same for its own replies. Four is the most the chat draws. `test:coach-opener`, `test:coach-says`. Needs the `chat-gemini` and `coach-reach-out` deploys
- **Any question about his training is answered from his sessions AS PLANNED AND AS DONE: his words 4 Dec 2026, "any
  question relating to the user's session"** (from "Rate todays completed workout"): every turn the coach gets today's
  session (planned against done per lift, swaps, extras and shorts, the summary's time, his 1-10, the phase, bests with
  units), what is still to do today, the last day he trained and the next, one line a lift, from the screens' readers; a
  rating is a score out of 10 with those reasons and the one adjustment; never a feeling question once he has rated it,
  never a time of day the app was not given. Only what the screens hold (the lead's review): today's planned weight only
  from the rows the card has shown, none for a past day, today's session as the Exercise tab resolves it, his own workout
  never counted as the plan's, a failed read said as "couldn't read". `test:session-review`, four exam cases on one fixture. Needs the
  `chat-gemini` deploy and an exam run
- **A sport-conditioning question gets the app's conditioning week (the lead's CSCS ruling, 5 Dec 2026, his live report
  of hard rounds the day after sparring)**: his classes are the hard work; easy 30-45 minute sessions at talking pace on
  free days, never the day before a class or heavy legs; one hard session (one round count) only with 0-1 classes, never
  a third hard day in a row, effort 7 with a health condition; the coach's server returns it as written; "Add these to my
  plan" and "Show me the full week" are the app's. No zone, no "flush", Muay Thai is "clinch". `test:conditioning-week`,
  `verify:conditioning-week`, `verify:chat-conditioning-week`. Needs the `chat-gemini` deploy
- **A sport-conditioning ask is read by MEANING, and a yes applies the card it answers (6 Dec 2026, his live "I want to fit
  some cardio in to improve my mauy thai cardio")**: a statement or a question, his own sport's name within two letters,
  "add some cardio" when his sport's days are known; never a why, pain, a log, "how many days" or one session with its day
  and kind. A card never puts the session a day already holds on it ("already on your plan", then the week); a hard one
  next to a class says so. A yes that only restates the card ("Yes, add it to Wednesday") is its Apply; one offer is one
  card; an applied card stops asking. `test:sport-conditioning-intent`, `test:cardio-card-checks`,
  `verify:conditioning-week` 4-7, `verify:chat-conditioning-week` A3-A7, F1. Needs the `chat-gemini` deploy and an exam run
- **A question is never answered with a bare question, on any coach tool (the lead, 5 Dec 2026, on his "fix the
  principle")**: when the app refuses the coach's call on a how / what / should turn, the coach's answer stays first, then
  the app's recommendation (session length, training days, water, steps, meals a day: CSCS, mine) or a how-to-decide line,
  then its question, the recommended button first. One place (`refusalTurn`); every coach action needs an entry, a new
  plan-family one fails `test:refusal-turn` until it has one. `verify:chat-routes` 6q-6r. Needs the `chat-gemini` deploy
- **"How many cardio days should I do?" is answered, then offered (the lead's CSCS ruling, 5 Dec 2026, his report of a
  bare "How many cardio days a week?")**: fat loss is the calorie target and the lifting stays; his sport is the hard
  conditioning, so the gap is an easy base; the app's count for his week (two with up to three sport sessions, one with
  four or more, lifting keeps two days; with a sport every cardio day is steady); the talk test; then the offer, the
  recommended count first. A tapped count builds the card; Profile's picker marks the same number.
  `test:cardio-days-advice`, `verify:chat-routes` 4q-4t, `verify:cardio-days` D1b. Needs the `chat-gemini` deploy and an
  exam run
- **(That question was REPLACED 22 Dec 2026: it is no longer sent. The rest of this line stands.) The answers to "Feeling
  good for it?" are four, balanced: his ruling 4 Dec 2026, "Four, balanced"** (over "lead with
  a yes" and "two positives"; it narrows the 26 Nov line above): Feeling good · A bit tired · Something hurts · Can't
  today, on the hello, the chat's event and the phone's reminder; "Feeling good" opens today's session (no separate
  button over them), short on time is said by typing. And (the lead's rules, same report) a video button only under a
  reply to HIS how-to or video ask, never an unprompted message; how he feels is asked once a day unless he raises it,
  and "what should I focus on today?" gets the whole day, cardio included (both told to the coach and judged by the
  exam: a code guard on the reply was removed on review, it kept leaking into pain conversations); "why is X in my
  plan?" is answered from the app's own reason only, and with none about him the app says it can't see why and offers
  the swap, never a made-up story; a bare "start a 40s timer" is the app's (a countdown at that length, never the
  stopwatch, never over a running timer; anything not a bare command is the coach's, which never claims to start one). `test:coach-hello-dec4`, `verify:coach-hello-dec4`, `verify:chat-hello-dec4`. Needs the `chat-gemini` and `coach-reach-out` deploys
- **The coach does not speak while the chat is being re-read** (26 Nov 2026, his screenshot: the 8:00 reminder and the
  same question at 8:05): coming back to the app, the decision waits for the server's rows. Held by source checks; the
  driver could not reproduce the double message on the old code (BACKLOG). `test:coach-app`, `verify:coach-reopen`
- **Sleep: his pick 26 Nov 2026, "A"** (from three options: read it, show it on Home against his usual, tell the coach;
  after two or more short nights the coach OFFERS a lighter session, main lift kept; never changes the plan unasked, no
  score). Its own Profile switch, read only; Home's row in sight without a tap; NOTHING about his sleep is saved (read
  from the phone each time, no migration). CSCS, mine: a night is time asleep, its longest sleep, two hours at least;
  short is an hour or more under his usual (median of nights 3-16 back) and under seven hours; one short night changes
  nothing; a raised resting heart rate comes first where both are true. `test:sleep`, `verify:sleep`,
  `docs/plans/watch-data.md`. Needs the `chat-gemini` deploy and a phone app rebuild. NOT on a real watch yet
- **Heart rate from a watch: his "1 + 2, build it", 24 Nov 2026**: after each session its average and highest heart rate
  (from Health Connect, which the watch writes to) show under it, and Progress shows resting heart rate against last
  week. Read only, its own switch, phone app only; never a target or zone. `test:health-heart`, `verify:health-steps`
  §6-7. Needs migration 20261124180000 and a phone app rebuild
- **A heart rate strap, live: his "then start working on 3", 24 Nov 2026** (option 3; options 1 and 2, the watch after each
  session and resting on Home, built the day before): Profile pairs a strap with the phone's picker; the round timer,
  countdown and today's workout show "♥ N" while it sends (nothing after 5s, out of range or without skin contact); each
  session's figure comes from the strap first. Shown, never judged (CSCS, mine). `test:strap-live`, `verify:heart-strap`.
  NOT on a real strap yet (his phone)
- **What the heart rate does for his training: his "Build 1, 2 and 3 now", 25 Nov 2026** (CSCS mine, basis in BACKLOG):
  Home shows the same steady session at a lower heart rate ("Easy jog: average heart rate 152 → 141 over 6 weeks"),
  only like for like and only a fall; a resting heart rate 5+ above his usual three mornings running makes the coach
  OFFER a lighter session before a training day's session, once per run, naming no cause; the coach is told the
  figures and never gives a target or zone. A "♥ N" beside the gear while a strap sends. `test:heart-trends`,
  `verify:heart-uses`. Needs the `chat-gemini` deploy for the coach's half
- **Coach notifications reach the Android app: his request 23 Nov 2026, "yes build it for Android"**: the phone app
  uses Firebase (an `fcm:` row in the same phones table, no migration); the same switch, tags and limits as the
  website; the iPhone app says it is not built yet. `test:native-push`, `verify:reminders` §6. Needs the
  `coach-reach-out` and `chat-gemini` deploys and the `FCM_SERVICE_ACCOUNT` secret

- **The coach is a sharp, upbeat, grounded training partner who makes the call, and speaks first with a reason: his
  brief 25 Nov 2026** (its reminders were REPLACED 22 Dec 2026: the clash and the pattern stay, inside the new limits;
  "still robotic, no personality, not enthusiastic, not proactive enough"): WHO YOU ARE first in
  its instructions, two gears (gym floor on a part-done session), an editor that shortens and never flattens; reminders
  name the session and lift; a CLASH (hard class next to heavy legs: trim the extras, keep the main lift) and a PATTERN
  (afternoon, weekly) moment, each switchable inside his limit; one-tap answers under any offer. A reminder may greet by
  the time of day, not only "Hey" (widens his 6 Nov example). **And the Saturday review says what moved** (his request
  the same day): this week's bests by name and number, then the one thing that dragged, offered. `test:coach-proactive`, `docs/plans/coach-voice-and-
  proactivity.md`. Needs the `days_ahead` migration and the `chat-gemini` and `coach-reach-out` deploys and an exam run

### His rulings of 17 Nov 2026
- **The coach exam's judge is Fable 5.2: his ruling 17 Nov 2026, "Switch to Fable"** (over keeping Opus 5 and over
  marking once with both). The judge is stamped on the scores; scores marked by another judge are stale (re-grade the
  same transcripts, no need to re-run the coach). **Judged marks before 17 Nov are not comparable with marks after.**
  `test:coach-exam-fresh`, `test:coach-exam-judge`
- **The chat review, "Build it all"**, with four rulings, each from three options: **"One line, numbers on tap"** (an
  offer is its lead line; a cost line always shows; the rest sits behind Details); **"Eaten stay, later ones fit"**
  (already true since 10 Oct, recorded); **"All at once"** (no word-by-word replay; Profile can still slow it); **"Read
  it, then discard"** (a photo of a meal, menu or label is sent once and never stored; on a photo turn the app takes
  out any "safe"/"X-free" sentence). Also built: amounts only he said, a running memory summary (migration
  20261117120000), patterns the app sees, Undo after Clear, starters, "Session done" opens Exercise.
  `test:offer-fixes`, `test:chat-summary`, `test:coach-patterns`, `test:meal-photos`, `test:chat-extras`,
  `test:chat-speed`, `verify:chat-clear-undo`. Caching, fewer tools and streaming wait for an exam run
  (`docs/plans/coach-speed.md`). Needs the `chat-gemini` deploy
- **Every exercise's How to has "Find a video on YouTube": his ruling "YouTube search"** (over hand-picked videos and
  none): a search for its form in a new tab, the chat's own link. It REVERSES "never a button that opens a search" for
  How to; the checked player on Summary stays. `verify:exercise-video`
- **Every coach offer passes one checkpoint (stage 1 of `docs/plans/coach-reaches-everything.md`), and a refused one is
  answered by the coach: his ruling "Coach answers"** (over the app's sentence alone and over asking back): each of
  the coach's tools has a rule about what his words must say (a lasting change never off "tonight" alone, a one-day
  change never off "from now on", nothing put on a day off a maybe); a new tool without one fails the gate; on a
  refusal nothing is built and the coach replies in its own words, the app's sentence the fallback. `test:offer-rules`,
  `verify:chat-silent-tools`, `verify:chat-one-off-sport`. Needs the `chat-gemini` deploy
- **Stages 2-4 of the same plan, his "start step 2 then 3 then 4" (17 Nov 2026)**: every report becomes an exam case and
  the exam counts what the app caught (`test:coach-exam-grader` §13, `verify:chat-real-day`, the handover
  `after-every-coach-deploy.md`); the coach's today numbers come from the screens' readers (`test:coach-screen-numbers`);
  and every coach action is defined once in `COACH_ACTIONS`, everything else held to it (`test:coach-actions`,
  `docs/coach-actions.md` generated). A new coach tool needs a row there or the checks fail

### His rulings of 15 Nov 2026, the Marcus test (Wave M of `docs/plans/browser-test-nov15-plan.md`)
- **An allergy refusal says where the setting is, never invites removing it: "Say where it's set"**. "Your nut-free
  setting is on Profile, under Food, Diet." REPLACES the "if you don't have a nut allergy, change it" half of his 18 Oct
  ruling. `test:named-food-clash`, `verify:named-food-clash`. Needs the `chat-gemini` deploy for the prompt
- **A food his diet or allergy keeps out is never saved as a like**, by any writer (chat, Profile, setup).
  `test:named-food-clash`, `verify:named-food-clash` §6b
- **An unknown food in a log is estimated only when he asks: "Estimate when asked"**, the assumption on the card before
  Apply. PARTLY REVERSES his 1 Oct "ask, never estimate" for that case. BUILT (`test:log-estimate`; this line said NOT BUILT until 18 Nov)
- **An allergy is its own record: "Allergy card, peanuts split"** (15 Nov 2026). BUILT 18 Nov 2026 on his "Build the
  leftovers": Profile, Food, Allergies (above Diet): the 14 allergens, then the adrenaline pen, "may contain" traces,
  and for gluten coeliac and oats. Peanuts and tree nuts are separate food rules (a food nobody classified carries
  both); "Nut-free" stays the diet tick and still means both. The pen is told to the coach; traces and coeliac change
  what is SAID (check the label, on the shopping list too), never a filter. Meals stay "filtered, not verified".
  `test:allergy-card` (98 checks, 15 mutations), `verify:allergy-card` (19, 6), `verify:allergy-profile` (12, 2),
  `docs/plans/allergy-card.md`. Needs migration 20261118120000 and the `chat-gemini` and `generate-meals` deploys
- **The allergy card's words, his three answers**: "you have a tree-nut allergy" once the card records one (a diet
  tick keeps "your profile says"); "Use your adrenaline pen now and call 999." under his message at once when he
  carries a pen and describes a reaction (and a described reaction is never answered with a food refusal); setup
  records the allergen only. BUILT 18 Nov 2026. **And with any allergen rule on, a coach sentence that promises safety,
  a guarantee or freedom from traces is replaced by the app's own line** (the coeliac tester's "strictly avoids
  cross-contamination"). The chat offers the card when he says he is allergic; nothing is saved before the tap.
- **"Hips & pelvis" and "Other (describe)" on the injuries list** (his decision 8): Other asks the three pain questions;
  sharp saves nothing. `test:other-injury`, `verify:profile-fixes` §11

### His rulings of 15 Nov 2026, from the nurse and Marcus reports ("Implement all your recommendations")
- **A knee on the injuries list keeps machine leg work, lighter**: leg press, hack squat and leg curl stay, a step
  lighter; free-weight squats, lunges and jumps stay out. `docs/plans/knee-loaded-work.md`
- **The Functional style reads "Athletic movement & strength"** for everyone. **The dairy aisle is "Dairy, eggs &
  alternatives"**. **The plate calculator stays for everyone** (adjustable dumbbells take plates).

### His rulings of 14 Nov 2026, live-test batches 2-3 (Priya and his own phone)
- **"Leave it as it is" on a goal change undoes the goal: "Undo the goal change"** (over keeping the goal and saying
  so, and over always rebuilding): the goal is saved before the question and moves calories at once, so Leave puts the
  old goal back and the targets follow. `test:qa-batch3` §1, `test:rebuild-offer`
- **Pregnancy also means 8+ reps, no strength or power block, no hard ab moves, and her injuries still apply — his "yes
  fix all three", 21 Nov 2026** (CSCS mine, basis in `pregnancy-rules.ts`): a pregnancy replacement clears the injury
  rule too. `test:pregnancy-rules` §9
- **From 28 weeks pregnant, supported legs and no face-down work, weights held in the printed plan; pelvic floor
  exercises in every training day's warm-up while pregnant — his "yes fix all four", 21 Nov 2026** (the pelvic floor
  half is his ruling; the rest CSCS mine, basis in `pregnancy-rules.ts`). `test:pregnancy-rules` §11
- **Pregnancy: "Exercise rules only"**: BUILT 15 Nov 2026. No jumping or impact move and no move lying flat on the back or
  front while "Pregnant" is ticked, each replaced by one of the same group (never a wider swap: it brought kettlebell swings);
  the coach is told; calories and food untouched. No due date is stored, so every pregnancy is treated as past week 16
  (mine, CSCS, the safe side). `test:pregnancy-rules`, `docs/plans/pregnancy-exercise-rules.md`
- **No due date: "Assume later stage" — his ruling 4 Dec 2026, as relayed by the lead session** (from three options,
  over "assume earlier stage" and "ask before planning"): with Pregnant ticked and no due date, exercise choice treats
  her as past 28 weeks until a due date is added (the 28-week swaps; the weight hold and the lower effort stay keyed on a
  known date), and the app asks for the due date on Profile, never blocking the plan. It WIDENS A HARD STOP by his
  decision (late-pregnancy moves are refused as swaps without a date) and REPLACES "every pregnancy is treated as past
  week 16" above for exercise choice. `test:pregnancy-rules` §13
- **Pregnancy is ONE SWITCH: his rulings 15 Nov 2026 (browser test), "Maintenance + midwife", "NHS list, auto-on", "Ask
  due date"** — they REPLACE the "calories and food untouched" half above. While Pregnant is ticked: calories and
  macros are maintenance (fat loss and muscle gain count as maintenance; the goal is kept), Nutrition says "check with
  your midwife or GP", the app never adds pregnancy calories itself; meals keep out the NHS foods to avoid (cold cured
  meats, liver, cold-smoked fish, raw shellfish; a `pregnancy` rule the tick switches on, never in the diet pickers),
  and tuna (4 tins) and oily fish (2 portions) are counted over the week and said, never banned; an optional due date
  on Profile, and from 28 weeks the sets cap one notch lower (RPE 7) and weights hold. The chat OFFERS the tick when
  someone says they're pregnant. `test:pregnancy-one-switch` (47 checks, 8 mutations), `docs/plans/pregnancy-one-switch.md`.
  Needs the `due_date` migration and the `chat-gemini` and `generate-meals` deploys
- **A moved session survives a change of days: "Keep it, still owed"**: it stays on the day it was moved to as a
  one-off that week, and the change-days card says so; an injury ease-off still reaches it. `test:qa-batch3` §11
- **Her due date rebuilds the plan at once: his ruling 11 Dec 2026, "Rebuild automatically"** (relayed by the lead):
  adding or changing the due date while Pregnant is ticked (Profile, or a date she says in the chat, saved on her tap)
  rebuilds from today with no question, through the one rebuild road: trained days and history kept, her exercises
  kept except the moves her new weeks rule out. One line says so: "Your due date changed, so your plan now follows your
  weeks: from 28 weeks lying-flat and face-down moves are swapped for supported ones and your weights hold." Undo puts
  back everything EXCEPT a move her weeks rule out (a hard stop), saying "Undone, except the moves your pregnancy weeks
  rule out". The save lands first; a rebuild that fails says so with Try again, never silent. And no rebuild that keeps
  lifts ever puts a late-pregnancy move back into a late block (`pregnancyBans`). `test:due-date-rebuild`,
  `verify:due-date-rebuild`, `test:rebuild-keeps-lifts` §2d. Needs the `due_date` migration
- **Her due date pauses the plan: his ruling 22 Nov 2026, "A"** (from the pregnancy audit; over asking whether the baby
  has come, and over leaving it): from the due date nothing is due, the cards say to start again after her 6-8 week
  postnatal check with her GP, and "I've had my check, start again" takes the Pregnant tick and due date off and offers the
  rebuild. And from 28 weeks the near-copies of banned moves go too (renegade row, reverse Nordic, Cossack squat, one-leg
  calf raises, loaded rotation; CSCS mine), and face-down work says "Stop if your stomach domes down the middle".
  `test:pregnancy-rules` §12, `verify:pregnancy-audit`, `docs/audits/pregnancy-plan-audit-2026-11-22.md`
- **A rebuild carries identity, never prescription (the lead's rulings of 11 Dec 2026, CSCS)**:
  his earned weight carries only on a change of days, session length, goal, style, experience or an injury elsewhere (and
  the plan update), converted across reps, never on a cause about load or where a load rule applies that week (NARROWS
  his 11 Oct "logged weights carried through"); moved and placed sessions pass every hard stop; a stand-in remembers what
  it replaced and goes when the reason ends; a failed read refuses every rebuild. Her due-date pause, resumed, offers the
  postnatal restart. (The pause credit, "a pause never moves the plan", moved to pause v2 on 12 Dec 2026,
  `docs/plans/pause-resume-v2.md`: not built.) `test:keep-identity`, `test:kept-day-stops`, `test:stand-ins`,
  `test:rebuild-guards`, `test:pause-resume`
- **Plan pause: "Add a pause"**: Profile and the coach; while paused no session is due, nothing is missed, no workout
  reminder or cheerful nudge; meals carry on; resume is eased by the return-after-a-break rules. BUILT 15 Nov 2026,
  `test:plan-pause`, `verify:plan-pause`. Needs migration 20261114180000
- **After a coach red flag: "Park it, go quiet"**: the open workout ends where it stands (sets kept), the rest banner
  goes, no unprompted cheerful message or workout reminder for 48 hours, the pause is offered, and the next chat open
  asks how she is, once. BUILT: `test:qa-batch3` §13, `verify:chat-dislike-redflag`
- **An impossible set: "Ask once, then save"**: above 3x the prescribed reps, or over 100 on a loaded lift, the tick
  asks; a confirmed outlier is saved and never raises next week's weights.
- **Weigh-ins: "Need a week of readings"**: targets move only with weigh-ins on at least 3 days in the last 7 and the
  average moved 1 kg or more; the sign-up-day correction stands; a pregnant user's targets never move on weight gain.
  This CHANGES WHAT THE TARGET MOVE MEASURES: target moves before 14 Nov are not comparable.
- **"I don't like X": "Ask, and hold Tuesday"**: one question, "just this meal, or never?" (allergies and "I don't eat
  X" still saved at once), and a swap holds the next day's other meals as a same-day swap does.
- **Packaged food: "Add standard UK packs"**: crisps, cans, meal-deal sandwiches and bars at their usual size; the card
  says which sizes it assumed.

### His ruling of 12 Nov 2026, eating out (`docs/plans/eating-out.md`)
- **A meal marked as out: "Ask: light/normal/big"** (from three options; his request "build it, start with out for
  dinner"). The APP asks how big a night it is, on both surfaces (the coach's tool has no size; the size is read from
  his own words, else the app asks with three buttons). The meal stays in the day as an estimate ("Eating out",
  "Estimate"), never shopped for; the day's other meals keep their dishes and are made smaller together, never by more
  than a quarter (mine, CSCS: no meal skipped to earn a night out; protein held); what is left over the day says. Any
  meal it changes on another day (a dinner out leaves no leftovers) is named, read off the swap's trial. Undo on both.
  `test:eating-out`, `verify:eating-out`. Needs the `chat-gemini` deploy for the coach's half

### His Exercise Week handoff, approved 12 Nov 2026 (`docs/design/design_handoff_exercise_week/`, `docs/plans/exercise-week.md`)
- **Exercise follows the new Nutrition style, screen for screen**: X1 today, X1b logging a set, XW3 the week view.
  Presentation only: no new data, action or coach tool.
- **No rings on the Today card**, in his words "remove the ring and the three lines of text here and leave the rest":
  the card is the kicker, the time, the session name and Start session.
- **The week list appears only when he asks for it**: "this should be only when you select to view the week, otherwise
  show just the day's workout". X1 never shows the week list; the `Week` pill opens XW3 and `Week ▴` closes it.
- **XW3 for the weeks ahead**, "I like this way of seeing the upcoming week's sessions"; XW1 (a separate tapped-day card)
  was NOT chosen, so tapping a day in the strip keeps today's peek of that day, its rows restyled. BUILT 12 Nov 2026;
  a week-view day is drawn by the shared read-only day list (one way to draw a day), so its rows keep their ⋮.
  `verify:exercise-week`, `test:exercise-week`

### His Nutrition Week handoff, approved 11 Nov 2026 (`docs/plans/nutrition-week.md`)
- **Rings on Nutrition again: option 3d**, in his words "I want one circle with all the rings inside it like I used to
  have before, including water". It REVERSES his 17 Oct "rings live on Home only" for Nutrition; Home keeps its own.
  One circle of five rings (water, calories, protein, carbs, fat), calories left in the middle, a named row for each;
  "+ Water" opens the same quick-add (his 17 Oct "water from Nutrition" holds). **Meal rows: M2**, a split bar of each
  macro's share of the meal's ENERGY with the grams in words (over boxed tiles and plain text). **W1 + W3** (over W2):
  a future day tapped in the strip turns violet and its card shows PLANNED over target, the engine's own verdict and
  the add-to-list (no water ring: water is never planned); "Week" shows the seven days on one screen, one open at a
  time, and "Shop the whole week" opens the list on its 7-day choice. Presentation only, parity unchanged. BUILT.
  `test:nutrition-week`, `verify:nutrition-week`. Needs the `chat-gemini` deploy for the coach's map of the tab
- **A day's miss is never amber on Nutrition: his ruling 12 Nov 2026, option 1** (the warning amber read as carbs): it is
  the ordinary text colour with a warning triangle in front; "on target" stays mint. **And calories carry their mint
  swatch** (his comment the same day) on every meal row and Week-view day row. `test:nutrition-week`,
  `verify:nutrition-week`

### His rulings of 11 Nov 2026 (each from options; build state is said on each line and corrected as it lands)
- **Setup's lift numbers: "Weight and reps"** (over one number with an explanation). Setup had asked for "working
  weights" without saying what the number was or which lifts; the plan reads it as the weight for about 10 reps with 2
  in reserve, trusts it over its own estimate and skips the calibration week. For each of the barbell back squat, bench
  press and deadlift he types a recent hard set (a weight and its reps; a one-rep max is 1 rep) and the APP works out
  the plan's number, reading the set as taken to the limit (CSCS, the lowest and so the safest reading), for sets of 1
  to 15 reps. A weight with no reps is asked about, never kept; the coach's route keeps a lift only from a set in his
  own words. BUILT. `test:working-weight-words`, `verify:onboarding-turns` §20-23. Needs the `onboarding-chat` deploy
  for the coach's half. Profile's rows still take the kept number directly, with its meaning beside them.
- **A weight that is too easy: "One tap per lift"** (over main lift only, and over not asking): once a lift's sets
  are done, Too easy / About right / Too hard, kept as the effort on its last working set (the column a set the coach
  logs already fills, so one rule reads both). Measured before it: one small step a session, 12 sessions from 40 kg to
  a true 70 kg, and a session ticked through without typing never rose at all. What each answer does is mine (CSCS):
  too easy makes the next session a find-your-weight session starting 10% up (2 sessions to 70 kg, measured); about
  right twice running earns a step; too hard holds, and twice running comes down a step. Never asked in a deload or
  calibration week. **And today's weight reads the plan's week**: a deload week is lighter on today's card (it had
  shown last week's full weight), the session after a deload starts from the block's number (it had been held at the
  deload's), and a session done as written follows the plan, while one lifted under the plan stays on the log (her
  14 Sep one-number ruling). BUILT. `test:lift-effort`, `verify:lift-effort`, `docs/plans/too-easy-weights.md`. Not
  built: the printed plan after a find-your-weight session, and the calibration week's holes (plan D and E).
- **Meals cooked for him elsewhere: "Set days + optional menu", in his words "I dont want it to stop posing the
  meals, I want it to incorporate the meals into its plan"**: he says once which meals are at work on which days;
  those meals STAY in the day's plan, shown and counted, never shopped for; a menu told to the coach is estimated and
  dinner and snacks fit around it; with no menu a normal-sized meal is assumed; an estimate is marked as one.
  BUILT, except as named: Profile, Meals & shopping, "Meals cooked for me" (a button a weekday, a "Mon to Fri"
  shortcut, every tap saved before it is believed); on a covered day the meal is in Nutrition's list as "Lunch cooked
  for you", badged "Assumed", at that meal's own share, counted, loggable, and "Cooking my own today" puts one of his
  plan's meals there for that day; the shopping list leaves them out and says how many. Told WHAT such a meal is, the
  coach's card (`propose_custom_meal` with `cooked_for_me`) keeps it as an "Estimate" for that one day: the coach
  supplies ordinary portions, the app costs and checks it as it does his own meal, and it is never one of his meals,
  never served on another day, never shopped for. The kitchen's portion is never re-sized or moved, and no sentence
  says anything about what is on the plate or whether it suits his diet. The answer rides on the meal shape, so every
  surface that builds a week gets it. `test:meals-elsewhere`, `verify:meals-elsewhere`,
  `docs/plans/meals-cooked-elsewhere.md`. NEEDS the meals-elsewhere migration on his machine (until then the grid
  says the setting is not switched on yet) and the `chat-gemini` deploy for the coach's half. NOT BUILT: a week's
  menu in one card (one meal a call), the coach's card for the standing answer (`screen only`, in the parity list),
  setup recording it when volunteered.
- **Meals he already eats: "My usual meals first"** (over mostly his meals, and over leaving it): setup asks what he
  usually eats, he can add his own meals on Nutrition or by telling the coach (his fridge included), and about half of
  each week is his own meals resized to his targets, the rest new. PART BUILT: Profile, Foods you like, "My meals"
  (a name, which meal, its foods; checked by the coach's own builders; re-portioned as the library's dishes are, else
  kept at his amounts) and the coach's two add routes mark a dish as his; his meals take the first call on each week's
  menu and a day works towards half its meals being his, counting one only once it has rested three days; variety and
  the day's targets still come first. And the last day of a week's cycle is told what the next first day serves, so a
  dish is not served on a Wednesday and again on the Thursday. Measured: with a full set of his meals 48% of servings
  are his, days on target 140 of 140 before and after. `test:usual-meals`, `verify:usual-meals`,
  `measure:usual-meals`, `docs/plans/usual-meals-first.md`. AND SETUP ASKS IT: one typed, optional question after the
  foods to leave out, kept as likes (commas separate meals, "and" does not), the app keeping his reply when the coach
  records nothing; setup is one question longer by his ruling. `test:usual-meals` §11, `verify:onboarding-turns` §28.
  Needs the `onboarding-chat` deploy for the coach's line. AND THE MEAL WRITER WRITES A MEAL HE ALREADY EATS AS
  ITSELF: one option, in the meal it belongs to, the same main foods, named as he named it (`test:usual-meals` §12;
  needs the `generate-meals` deploy; what it then writes is model behaviour). AND A MEAL'S SWAP LIST ENDS WITH "Add a
  meal you already eat", which opens Profile at My meals (`test:usual-meals` §13, `verify:usual-meals` §10).

### His requests of 10 Nov 2026 (the long-flight batch)
- **The Full Program as a calendar, the phase strip kept as it is.** List / Calendar beside the title (List the
  default); real dates, each read in the plan week it is in; a tap opens the day in the list. `test:program-calendar`,
  `verify:program-calendar`
- **"Mark it missed" offers the move it talks about**, as a button ("Or instead: Move it to Thursday").
  `verify:workout-scenarios-chat` B2
- **More exercise variations: batch 3**, kettlebell and bodyweight (11), under his "Known kit + a few".
  `test:exercise-library-batch3`
- **A "Whole block" swap writes only the weeks that still hold the lift** (a hypertrophy plan rotates an accessory at
  week 3; the swap had overwritten the plan's own pick at half its price), and the sheet's "until" names where it really
  stops. Its later weeks progress as the plan's own untested lifts do: one step a loading week, or the weight held while
  the reps climb (asked of the rep rule itself), deload 70% of the last loading week. CSCS, basis in BACKLOG.
  `test:block-swap-reach`

- **"Regenerate" on one meal changes that meal only: his ruling 10 Nov 2026, "Only that meal"** (over a warning before
  re-planning the week, and over leaving it). One new dish made for that day, swapped in down the swap's own road (its
  trial, its line, its Undo, the day's other dishes held); nothing the plan held is deleted. The one meal that may
  follow is tomorrow's leftovers lunch after a regenerated dinner, and the line names it. A meal with no options still
  builds its list. `test:meal-regenerate` §6, `verify:meal-regenerate-one`
- **The fit-around line says "your change", always: his ruling 10 Nov 2026** (over matching the words to what he did,
  and over leaving "your swap"): it also follows an edit to a meal already eaten. `test:hold-around-pins`
- **Bare "calamari" is asked about, breaded or plain: his ruling 10 Nov 2026, "Ask which"** (over "can't confirm it's
  gluten-free" and over leaving it as plain squid). The kind changes an allergen, so what is true of every kind stays
  definite: shellfish-free is a "contains", nut-free is not blocked, gluten-free is "can't confirm" until he says.
  In the chat the APP asks, off his words, and no food card is built from the coach's guess. `test:calamari-asked`,
  `verify:named-food-clash` §7-9, `docs/plans/calamari-asked.md`. Needs the `chat-gemini` and `generate-meals` deploys
- **A workout with no signal: his words 10 Nov 2026**, from a gym with no Wi-Fi and the whole-app error screen:
  "we should be able to do as much as possible in the app without network". The whole app is saved to the phone in
  the background (the build lists its own files, the service worker saves them); a part still missing says so in its
  own place, never the error screen, and never reloads with no signal; the week counts the phone's own unsent sets and
  an offline finish; a finish made offline is sent when the signal returns with the app open; a swap, removal, move or
  addition made on the Exercise screen (and its Undo) is kept on the phone and sent later, the badge reading "Plan
  change waiting to send". NOT offline, each saying it did not save: day changes (rest, missed, moved, swapped for an
  activity), shorten or rebuild today, meal swaps, weigh-ins, Profile, the coach. `verify:gym-offline`,
  `test:offline-ready`, `docs/plans/offline-in-the-gym.md`. Never run on a real phone
- **On the week list a workout's name is the headline: his words 10 Nov 2026**, "not very clearly visible at first
  glance which are a title of a workout and which are the exercises themselves". The name is larger and bold with its
  last word in the accent (as Home and Exercise draw it), the line under it is quiet and says "Main lift", and an
  opened day's exercises hang off a rail to the right of the name under "Exercises N". `verify:program-titles`

### His rulings of 31 Oct 2026, the five-tab polish (`docs/plans/tab-polish-oct31.md`)
- **"Build, keep my rulings"**: the handoff (Home 2c, Nutrition 3a+3b, Exercise 2a, Tools 2a, Chat 2b) as drawn, except where
  an earlier ruling of his says otherwise; the plan lists each. Layout only, nothing removed. `test:home-2c`,
  `test:nutrition-3a`, `test:exercise-2a`, `test:tools-2a`, `test:chat-2b` and their `verify:` drivers
- **Voice: "Option 1, add a listen button"**, over voice-note bubbles and over not now: each coach bubble reads aloud with
  the phone's own voice, one at a time, a second tap stops it, never drawn where the phone cannot speak. No voice
  notes. `test:chat-2b`, `verify:chat-2b` (the voice is stubbed; never heard on a device)
- **Every coach offer button is an OUTLINE: "All outlined"** (1 Nov 2026, over the 2b design's solid-mint first pill):
  mint outline for a choice that applies, grey hairline for the decline. `verify:chat-2b` 4h
- **A rest day shows the dash on BOTH week strips: "Dash on both"** (1 Nov 2026): Exercise no longer draws the mint dot
  on a selected rest day, so a dot only ever means a session. `verify:missed-day` B5, `test:home-week-strip`
- **Tab icons: his Tab Icons board, option 2a** (4 Nov 2026): Home a layout grid, Nutrition a knife and fork, Exercise a
  flame, Tools a timer, and **no bar above the selected tab** (his "Remove that", the same day). And **active
  recovery wears the rest day's violet** (option 4b): amber is for warnings.
  `verify:grocery` [10], `test:rest-day-card`
- **The message box has ONE round button, the WhatsApp way** (his request 6 Nov 2026, with screenshots): the mic while
  the box is empty, send once there is text, the mic (as stop) while dictating. `verify:chat-composer` §2
- **The chat names the coach "Trainer": "Both say Trainer"** (1 Nov 2026, from three options): the header and each
  message's label, one name. `verify:chat-2b` 1g, `verify:chat-bubbles`. **PARTLY REVERSED 20 Nov 2026, his words:
  "instead of trainer personal trainer change it to just Personal TrAIner"**: the header says only "Personal TrAIner",
  and (his "Yes", the same day) so does each coach message's small label: one name everywhere in the chat. Phone
  notifications are still titled "Trainer". And at his word the same day the header's "Sees
  today's session, meals and logs" line and the pills under it ("Session done · 28 min", "1,971 kcal left", the set
  count) are gone: "unnecessary". `verify:chat-2b` 1-3, `verify:chat-bubbles` (label, 1/1 mutation), `test:chat-2b` [1]
- **The chat's session pill counts sets DONE: "Sets done"** (1 Nov 2026, over the design's "set 3 of 20"): "Legs · 2 of 20
  sets", the one count every screen says. `test:chat-2b`
- **Offer words: "Mix"** — "Just today" / "Whole block" / "Keep <the exercise>" (the decline names what he keeps only on a
  swap or a removal; elsewhere "Not now"). And **"Match the coach"**: the Exercise screen's swap, add and remove sheets
  use the same "Just today" / "Whole block". `test:offer-text`, `test:coach-kit-names`, `verify:offer-text`

### Opening the app (31 Oct 2026, his "make it load quicker, and not show that loading")
- **A re-open draws the app from the copy kept on the phone** (`boot-cache.ts`) and swaps the server's answers in
  behind it, only where the screen still shows the kept value. **A failed read is never "no profile"**: the stored
  profile id is never removed on one (it was: opening with no signal sent him to setup). The start asks everything at
  once; Home draws its saved day at once and its layout, never a "Loading" box, on the first open of a day.
  `verify:app-boot` (the only page that boots the WHOLE app, with a delay on every answer), `test:boot-cache`.
  **When reading anything the start does, run `verify:app-boot`: no other harness page runs App.tsx's start.**

### His ruling of 30 Oct 2026, "less is more" (BACKLOG, the declutter entry)
- **"Move things"**, over removing them for good: Home, Nutrition and Exercise say each thing once, the coach note is
  one line, and secondary parts sit one tap away (Progress on Home, the planned macros on Nutrition, "＋ Add" on
  Exercise). Nothing the app can do was removed. The settings gear scrolls with the page. `test:one-page` §6,
  `verify:one-page`

### His rulings of 20 Oct 2026, from the 19 Oct live test (`docs/audits/live-test-2026-10-19-findings.md`)
- **Coach offers: "Text + small buttons always."** Every change the coach offers is a chat bubble with small Apply /
  Not now buttons; a rebuild's list goes into the text. REVERSES the 24 Sep line keeping Apply cards for asked
  changes. Buttons keep the 44px tap floor. The rows are said through one function (`offer-text.ts`), a change
  repeated over days said once, naming them. `test:offer-text`, `verify:offer-text`
- **A different KIND of session today: "Drop it, today only."** Cardio or functional today replaces the whole day;
  the main lift returns next time at the same weight. His 16 Sep "keep the main lift" still holds for a different
  session of the same kind.
- **An ease-off on a non-leg day: "Work for that day instead."** A knee-loading move knocked out of a non-leg day is
  replaced by the day's own kind of work; no knee-rehab move is added to a non-leg day.
  **And knee rehab goes on leg days only, always: his ruling 2 Nov 2026, "B"**, from three options (over every day
  for a lasting injury and every day always). It partly REVERSES the older "rehab in every session" for the knee
  alone: a knee on the injuries list, or a running knee ease-off, gets its rehab drill on leg and full-body days and
  none on a day not about legs. Every other joint keeps rehab on every day. `test:rehab-prescribed` §1,
  `docs/plans/knee-rehab-leg-days.md`
- **"Move calories from lunch to dinner": "Ask how much first"**, with buttons, then both sizes before Apply.
  BUILT on a branch, both surfaces: the APP asks (the coach never writes the question), the same two dishes one
  smaller and one bigger, the smaller keeping at least half and the bigger at most doubling (CSCS, basis in BACKLOG),
  Undo on both; a resized copy is the same dish to the week's leftovers chain. `test:meal-rebalance`,
  `verify:meal-rebalance`, `verify:chat-rebalance`, `docs/plans/moving-calories-between-meals.md`. Needs `chat-gemini`
- **A food the app cannot identify, against a restriction: "Can't confirm it's nut-free"** (allergen band). Still
  blocked; never worded as "contains".

### His rulings of 17 Oct 2026, the one-page Home, Nutrition and Exercise (`docs/plans/one-page-tabs.md`)
- **"Build this one"**: design 5c·5 / 5c·6 / 5c·4, layout only, nothing removed. Rings live on Home only (REVERSED for
  Nutrition 11 Nov 2026, his Nutrition Week 3d: see "His Nutrition Week handoff" above).
- **Nutrition's day strip: "Keep it on top."** **The streak pill: "12 in a row"** (never "days": it counts
  sessions). **Logging: "Tap the steps ring"** — steps from Home's key, water from Nutrition's water cell;
  Home logs no water any more. `test:one-page`, `verify:one-page`, `test:tab-ownership`, `test:app-tour`,
  `test:chat-app-reality` (the coach's app map; needs the `chat-gemini` deploy)

### His rulings of 9 Oct 2026, from the test-log fixes (`docs/test-log-2026-10-09/HANDOVER.md`)
- **Every ingredient is counted, shown and shopped raw or dry — his ruling 18 Oct 2026 (runs 7-10, H36/M64), "Dry,
  plus cooked hint"**: "70g dry rice (about 200g cooked)". A cooked line becomes its raw or dry twin at the weight
  holding the same protein (meat, fish) or starch (grains, potatoes, lentils), in kitchen steps, wherever lines come in
  (the stored-meal read and verification); the hint is drawn beside the line, never in it; the list buys by the same
  factor; our own library is written as bought. Energy moves a few percent at most, except chicken thigh, whose USDA
  cooked and raw figures disagree (named). And a resized copy of a plan dish ("X (as lunch)") is the plan's own for
  his 10 Oct hold rule. `test:one-state`, `verify:meal-costed`, `test:meal-day-move` §13. Needs the `chat-gemini` and
  `generate-meals` deploys for the coach's food table and the writer's rule
- **REPLACED 11 Dec 2026 by his "yes, go ahead with all six changes" (the coaching rulebook's Decision 4; see "His
  rulings of 11 Dec 2026, the coaching rulebook").** What it said: **"On target" means every number inside its band,
  and the bands are tighter — his rulings 18 Oct 2026 (runs 7-10, M59)**, "Tighter meals too" and then, with the measured cost in front of him, "Tighter meals, 10%": carbs and fat
  ±10% (were ±25%), protein 0.95-1.10x (was 1.15x), calories ±5%; protein's floor kept at 0.95. Measured at 100%
  pool: days on target 89% -> 52.5%, different days a week 4.45 -> 3.34. **Every on-target count and variety figure
  in this file from before 18 Oct is NOT comparable.** A sentence about a day's miss names it through ONE function
  (`namedMiss`): calories when they are off, else the macro furthest out. `test:day-verdict`, `test:meal-day-move`,
  `test:meal-knock-on`
  
- **Kit in setup: "Show ticks once"** — his ruling 18 Oct 2026 (runs 7-10, H34), from three options, partly
  REVERSING the "no new setup question" below: every home equipment choice gets one setup screen of the nine kit
  ticks, pre-ticked with the choice's guess; what is left ticked is the first plan's kit. The swap and remove sheets'
  "I haven't got the kit" also opens the same ticks, for good. `test:setup-kit-ticks`, `verify:setup-kit`,
  `verify:kit-for-good`
- **An allergen named to the coach is refused in his words** — his rulings 18 Oct 2026 (H41): "Say 'nut-free'" and
  "Refuse and say if they dont have an allergy they should go to the settings": *"Almond butter has tree nuts in it,
  and your profile says nut-free, so I won't suggest it or add it to your meals. If you don't have a nut allergy,
  change it on Profile, under Food, Diet."* That turn's reply is the app's, never the coach's; no card puts it on the
  plate. `test:named-food-clash`, `verify:named-food-clash`. Needs the `chat-gemini` deploy for the prompt half
- **Kit: "Remember what they say."** Asked how someone should tell the app what kit they have
  (revisiting his 9 Sep "fix the words"), from options: keep the four equipment choices AND remember
  the specifics people say in setup or to the coach ("I've got dumbbells and a bench", "I don't own
  bands"), shown as ticks on Profile. No new setup question; nobody's plan changes unless they say
  something. **BUILT, all three doors, since 11 Oct 2026 (his "Build it")**: Profile → Equipment →
  "What you have" (nine ticks; a change is priced and shown before Save), the coach's
  `propose_kit_change` card, and setup's never-asked `kitList` slot. Stored as existing `user_facts`
  rows, no migration; one controller (`makeKitController`) handed to Profile and the coach. Read
  through ONE function each: `allowedEquipmentFor` (the pool, so every swap, add, rebuild and
  substitution), `equipmentTierFor` (every engine read of the tier), the warm-up's drills and the
  ceilings. Setup and the coach record a statement only when every item is in his own words, the
  right way round (`kitStatementInUserWords`). Changing the equipment choice starts the list again.
  MEASURED: the 9,216-plan quality grid is identical before and after (11.64), and seeded plans with
  no kit rows are byte-identical. NOT in it: the dumbbell pack (an honest dumbbells-and-bench kit
  with a shoulder flag loses its triceps work and most of its pressing — every grid plan still clears
  7.2, and the pack is the fix), and his two open questions (the swap sheet's "I don't own it" vs
  "not this week"; asking "new dumbbells?" after a log above a stated limit). `test:kit-list`, `verify:chat-kit`,
  `verify:kit-ticks`, `docs/plans/kit-list.md`. Needs the `chat-gemini` and `onboarding-chat` deploys
- **A surprising weigh-in: "Ask, and hold the target."** More than about 3% from the last one is
  asked about ("That's 19 kg lighter than this morning — is 62 right?") and saved only on yes; even
  then the calorie target waits for a second day that agrees. ON THE SIGN-UP DAY a confirmed figure instead CORRECTS
  the setup weight (his "Correct it now", 14 Nov 2026). BUILT on the branch (N1), unverified
  on a phone
- **The allergy and diet path: "Build all four."** (1) "I don't eat pork" said in passing goes into
  Foods to avoid with a visible tick; (2) setup stops promising "entirely nut-free" and uses the
  honest wording the meal screens already use; (3) food matching gets stricter (a "chicken caesar
  wrap" is not an empty tortilla; bare "chicken" must not match a meat-free product); (4) recipe
  steps are checked against allergies and avoids. **BUILT 11 Oct 2026, all four, not yet on `main`
  or deployed** (plans: `food-exclusions-said-in-passing.md`, `ingredient-lookup-truth.md` §10,
  `recipe-steps-checked-against-restrictions.md`). (1) both surfaces: a code backstop in setup and in
  the chat, the summary edit and Profile's box split on "and"; in setup the coach can add to Foods to
  avoid and never take one off — `test:food-exclusions`, `verify:onboarding-turns` §18-19,
  `verify:chat-food-avoid`. (2) the tick is the meal screens' sentence, the honesty block bans a
  promise about the plan — `test:food-exclusions` §4/§7. (3) every word in an ingredient line is
  accounted for or it is a miss; dry/raw lines reach their own entries; bare words keep today's answer
  only for a reviewed tag-safe list; a latte has its own dairy row, and an oat latte is a miss — `test:ingredient-lookup`, `test:food-db-parity` §6. (4) a method
  naming a food he must not eat, or one the dish lacks, is not shown, at verification and on the
  card — `test:meal-method-check`, `verify:meal-method` §4. NOT proven: his real stored pools through
  the new lookup (plan §5 steps 2-3, his machine) and whether the deployed coaches obey their new lines
  (the exam). Open questions of his: unlisted seasonings in steps, what an avoided food in a step does,
  M17 steps after an edit, bare "chicken" assume-or-ask, the two Greek yoghurts, oats and gluten-free

### His rulings of 10 Oct 2026, from runs 3-4 of the live-app test (`docs/test-log-2026-10-09/runs-3-4-trace.md`)
- **A logged meal stays as eaten; the rest of the day fits around it: "A, with two
  conditions."** (1) When other meals are re-sized, ONE line says so, with an Undo; (2) only the
  SAME dishes, by about 25% either way; beyond that the meals are left alone and the line says
  plainly how far over or under the day is. Today's screen only: the stored meals and the
  shopping list do not change. The header, its verdict and the rows come from one calculation,
  so they cannot disagree. `day-as-shown`, `verify:day-as-shown`
- **Toast counts as bread now.** French toast is its own food and keeps its egg and milk.
  `meal-amounts`
- **The heaviest logged set carries into the next block, under the stated kit limit, adjusted
  for the new rep range.** It collided with his 1 Sep "offer, never apply" and his three-session
  bar, and was put to him the same day: **"Offer it"**, from three options (over applying it
  automatically, and over applying it only after three sessions). Block start says "last block
  you did 18 kg x 11, that's 19 kg for 6-8, use it?" and nothing changes until he taps yes.
  `beat-target` §6
  **REVERSED FOR MAIN LIFTS by his 12 Dec 2026 "Go with the build-up in the session"** (the block's first session tests
  the carried weight; see the B5 section); a main lift the ramp excludes keeps the offer.
- **A swap keeps the day's other dishes: "Resize, else leave."** Swapping a meal (or moving one
  between days) for one of the plan's own dishes leaves every other meal of that day on the dish
  it showed; they re-size together, about 25% either way, with one line and an Undo, and beyond
  that they are left alone and the line says how far over or under. **Scope, the same day, from
  three options: "Plan's own dishes only"** — a meal asked for by name, built from the fridge or
  edited still re-plans the rest of the day, so his 1 Sep "plan the rest of my meals" stands.
  `docs/plans/swap-keeps-the-other-meals.md`, `hold-around-pins`, `verify:swap-knock-on`
- **A session finished short is "Done, with the count".** Still a tick, and the day says "5 of 18
  sets" beside it, over a separate part-done mark and over keeping it as it was. One count for the
  strips, Home, the Exercise bar and the coach. `session-count`, `verify:finish-check`
- **"Rest of block" means the block, and says so: "Keep to the block, say it."** The swap names
  the day the next block starts ("Swaps it until Mon 5 Oct, when your next block starts and your
  plan changes exercises.") and offers "Never give me this one again" beside it for good. Rejected:
  carrying a swap into later blocks, and a third "from now on" choice. `block-swap-until`,
  `verify:moved-edit`

### His layout pass of 10 Oct 2026 (`docs/plans/layout-revamp-oct10.md`), merged to `main` 11 Oct 2026
- **"Build all six, then show me"**, and **"Personal TrAIner" stays** over the brief's "Coach".
  Home, Nutrition, Exercise, Profile, setup and the round-timer sheet, layout only: every control
  moved, none removed. `test:layout-revamp`, `test:exercise-layout`, `test:round-setup`,
  `test:profile-groups`, `test:onboarding-style`, and the browser drivers re-anchored to the new
  screens. Shown to him as screenshots; merged on his "Merge", 11 Oct 2026.
- **The Exercise tab's running button presses the tick it describes**: "Log set 3 · Bench 80 kg ×
  6" is read off the set row's own tick, so it can never promise one weight and save another; with
  no weight to take it opens the box instead. `test:exercise-layout`
- **Setup is one question per screen**, and a card he has not answered holds the screen open.
  Skip is the old "Prefer not to say", moved to the header, never on a multi-select. One tap
  answers a single-choice question: his ruling 11 Oct 2026, **"Move straight on"**, over the
  brief's select-then-Next. `test:onboarding-style`
  **Age, height and weight have their own controls: his request 9 Nov 2026** — a date picker for the date of birth,
  and kg / lb / st & lb and cm / ft & in toggles beside the weight and height boxes. `test:body-units` §7-8,
  `verify:composer`. Needs the `onboarding-chat` deploy for the coach to ask the date of birth.
  **And the birthday is kept: his ruling 9 Nov 2026, option 1 "Keep the birthday"** (over age only and over a yearly
  nudge): the age is worked out from it each time the app opens, so it goes up on its own; Profile's age row is the same
  picker. `test:date-of-birth`, `verify:profile-fixes` §9. Needs the date-of-birth migration on his machine.
  **And no Back button: his ruling 9 Nov 2026, "A. No back button"** (over a Back in the header and over both): an
  answer is changed from the summary at the end, which taps through to any row. Not built, by decision.
- **Profile is a page of rows**; every editor it had is in exactly one row's sheet, and a deep link
  opens the sheet holding its section. `test:profile-groups`
- **Home's coach note rotates, and stops**: held while touched or focused, never moving under
  reduced motion; an adaptation question is never rotated away. `test:layout-revamp`

### His rulings of 11 Oct 2026, from run 5 of the live-app test
- **Every rebuild honours the date asked for, never touches a day already trained or a session in
  progress, carries bans, swaps, active temporary changes and logged weights through, and its card
  lists everything else it will change.** Every rebuild path, both surfaces. Built through the one
  function every rebuild goes through; the card is read off a seeded trial of the rebuild confirm
  runs, never written from what a rebuild usually does. A swap is replayed only onto a lift that is
  still a valid replacement; an earned weight is carried only at the same reps, never into a deload,
  never past a stated limit. Undo says what it put back. `test:rebuild-honours`, `verify:rebuild-card`
- **Ending a temporary injury change early works by asking and by the button**, and a request the
  app understands is never answered with "I couldn't find that on your current plan".
  `test:rebuild-honours`, `verify:rebuild-card` §3

### The rules that make the list bite
1. **A grain is whole or it is named as not.** A feature touching an
   exercise, a workout, a meal or the plan supports every operation listed
   for that grain, or the report says which it does not and why.
2. **A line is not "had" until a check proves it.** Anything without one is
   `UNGUARDED` and stays so until a check exists — never quietly upgraded.
3. **Adjustment keeps the bar.** A change path that skips the checks
   generation runs is a defect, not a shortcut.
4. **Parity is checked both ways**, against the written exceptions list once
   it exists — and until it exists, every one-sided capability is a gap.
5. **Advice quality is examined, not assumed.** The coach exam, once built,
   runs whenever the prompt, the model or the tools change.
6. **The list is a lead, not a fact.** When a line is wrong, correct it here
   and say so in BACKLOG.
7. **Adding a line is cheap; removing one is Ashley's decision, recorded.**

### His rulings of 25 and 27 Dec 2026, the health screen in setup (`docs/plans/setup-health-and-training-screen.md`)
- **"Yes, add the screen to setup"**, and the GP and 999 message approved word for word (`gp-hold.ts GP_FIRST_MESSAGE`).
  While chest pain, dizzy spells or breathlessness is ticked and not cleared, NOTHING prescribes or starts strength work,
  intervals or hard cardio: easy walks only. **THE CHECK SITS IN THE LOWEST SHARED FUNCTION** (starting a session, a round, a
  live or saved workout, replacing a day), never only at a screen; `scripts/gp-roads.ts` derives every such function and
  `test:gp-hold` fails on a new one that does not ask. One reader, `waitsForGp`; App hands every screen `planUnderGpHold`.
  Not read, or nothing noted yet, is held; never asked is not. A walk is a closed list of names. His own timers on Tools and
  the watch's cardio list are his, and left alone.
- **(The lead's rulings after the second review, 27 Dec 2026)** "What is on this date" has ONE answer for today and later,
  `sessionForDate`: a new way of putting a session on a day goes through it, and is a walk while he waits. Walks last until his yes
  to the training plan (`gp_walks_since`), whatever is stored (`onEasyWalks`; `waitsForGp` is the hold itself). A tick made now always
  holds. Answers are read again when the app comes to the front. The coach's words are an allow list. A new guard gets a check that
  fails when its answer is ignored. **A sentence that sends them for help or tells them to stop is never removed from a reply, by this or any
  later filter**: a new one runs over the app's safety lines, for him and for her (`test:gp-hold-coach` §5). `test:gp-hold-roads`,
  `verify:gp-hold` 8-20, `verify:watch-own` G
- **(The lead's rulings after the review, 27 Dec 2026)** An answer carries when it was made and never overwrites a newer one; a
  clearance clears only the tick it names; the coach's server takes out any training it writes for a held person and says the
  app's line; reminders drop every session, lift and plan finding; answers come only from taps on that card, and are private in
  a tester's log. "My GP says I'm fine to train" asks once, has an Undo on Health check, and offers a restart after 21 days or
  since setup, else a rebuild in place; a line goes on offering it while walks are ahead. "Not at the moment" (CSCS): three sets
  and two in block 1, up by a quarter a week at most in block 2; "Once or twice a week" with 4+ lifting days: accessories at two
  sets for two weeks. Its words are approved ("Yes happy", 28 Dec 2026): `GP_WORDS`. `test:gp-hold`, `test:gp-hold-coach`,
  `verify:gp-hold`, `verify:setup-health`. Needs migration 20261227120000 and the `onboarding-chat`, `chat-gemini`,
  `coach-reach-out` and `report-email` deploys

## Instruction handling

- "Report only", "investigate", "propose", "don't build" mean exactly that. Wait for an explicit "build it". An acknowledgement, a thumbs-up, or encouraging prose around a prompt is NOT approval.
- If a prompt's code block and its surrounding prose conflict, the code block wins. Ask rather than resolve it yourself.
- Flag any deviation from an instruction and why, in the report, unprompted.

## Asking

- Work autonomously by default. When a decision genuinely is Ashley's to make, ask him directly in the conversation — don't guess and don't wait for it to arrive secondhand.
- **EVERY CHANGE IS VIEWED THROUGH THE LENS OF A CERTIFIED CSCS COACH, and
  training questions are ANSWERED here rather than brought to him.** Ashley,
  18 Sep 2026, twice: *"Ask the questions you ask me regarding how the app
  should act should be answered from a cscs perspective. So with that in mind
  you should be able to answer them as a cscs coach would"*, and then, widening
  it: *"All changes shoukd be viewed through the lens of a certified cscs
  coach."*
  The second sentence is the bigger one. The first delegated the DECISIONS; the
  second makes the coaching read a standing review of every change, including
  the ones that raise no question at all — a refactor, a bug fix, a gate. The
  test is not "is this correct?" but **"would a qualified coach sign the plan
  this produces, for this person?"**
  - MINE now, decided and recorded, never asked: exercise selection and what is
    an acceptable substitute for what; sets, reps, load, rest, tempo and every
    floor or ceiling on them; exercise order and what gets protected when a
    session is cut; warm-up and movement prep; weekly structure — movement
    pattern coverage, push:pull, volume distribution, frequency; periodisation,
    blocks, phases, deloads, progression, calibration and re-anchoring; what
    counts as a personal best and how progress is measured; how other sport
    counts as training load; and general performance nutrition at the
    population level the app already works at — protein targets, deficit rate,
    macro split logic, meal timing.
  - STILL HERS, because the training science is neutral and the question is
    what his app is like: what the app SAYS and how it sounds; when it speaks
    and how often; how much it asks before doing something; what it is allowed
    to CLAIM about itself; anything reaching live users, money or data. "Ask
    every time or only when he sounds definite" is his. "Sixty seconds or
    forty-five between sets" is mine.
  - NEITHER, and this is a real professional boundary rather than caution: a
    CSCS does not diagnose, treat, rehabilitate, or write clinical nutrition.
    The app's existing red-flag rule — sharp, one-sided or worsening names a
    professional and changes NOTHING — is itself the CSCS answer and stays
    exactly as it is. Deciding to have the app prescribe rehab, interpret a
    symptom, or write a diet for a medical condition is outside the delegation
    and is not mine to take.
  - **RECORD THE BASIS, not just the choice.** A CSCS decision goes in BACKLOG
    with what the standards say and why this case falls where it does — the
    same bar as every other decision here. "A coach would do X" with nothing
    behind it is an assertion, and this file's whole habit is that assertions
    get marked as such.
  - **AND IT IS STILL ASSERTION, NOT MEASUREMENT.** Reasoning as a CSCS makes a
    decision defensible; it does not make the coach's advice good. That is what
    the coach exam is for, it has never run against the current coach, and this
    delegation does not move that line one inch — rule 5 stands.
  - **THE REVIEW, so "through a CSCS lens" is a step and not a sentiment.**
    Before any change that touches what somebody is PRESCRIBED — exercise,
    load, sets, reps, rest, order, frequency, or what survives a cut — ask
    these five, and say the answers in the report:
      1. **What does it do to the training effect**, not to the number? A value
         can be correct and the stimulus still wrong.
      2. **What does it take AWAY?** Protecting one thing inside a pass aims
         that pass at whatever is left. Count the cost in the same run.
      3. **Do the fundamentals survive** — movement-pattern coverage,
         progressive overload, recovery, and specificity to the stated goal?
      4. **Does it quietly redefine an existing floor or ceiling?** A number
         that still reads the same while meaning something else is the worst
         kind, because nothing fails.
      5. **Is it inside scope** — not diagnosis, rehab or clinical nutrition?
    **FOUND BY QUESTION 4 ON ITS FIRST OUTING, 18 Sep 2026**, against work
    committed an hour earlier: protecting the movement-prep slot from the
    time-cap trimmer left the "never below three exercises" floor counting that
    slot, so the tightest days bottomed out at TWO training exercises plus a
    warm-up where they had held three. Every gate was green and the number
    three had not changed. Measured with a constructed over-budget day, not
    reasoned about.
- **Ashley, 10 Dec 2026 (relayed by the lead): "judge everything by what a top professional coach or nutritionist would
  do, including my own past rulings; if one of my rulings is a mistake, tell me, don't reinforce it."** A ruling of his
  that a top coach would not sign is raised with him, with the reason, never quietly built around or defended.
- **The lead finds, decides, fixes and keeps iterating without waiting on him: his words 11 Dec 2026** ("I dont want to
  be the bottleneck ... I want you to find the issues and fix them, and to keep iterating to make it better and better
  ... without me having to constantly prompt you"). Builders, QA walkers and reviews run continuously; findings are
  fixed and merged without a report-and-wait round. He is told only of: a change worth knowing about, a deploy or
  rebuild he must run (batched into one prompt), and the decisions still his below (safety or medical wording, what
  the app may claim, money, live users and data, production). Product calls a top coach would make are decided here
  and recorded, never asked.
- ASK when the decision is about how the app behaves in the ways left to him above: what the app is allowed to claim, what a user should see or be told, a trade-off between two defensible behaviours where the training science does not pick a winner, or anything in the medical/clinical band (allergens, diagnosis, mental health).
- PROCEED WITHOUT ASKING on anything mechanical: bugs, tests, refactors, measurement, data consistency, performance — anything that has a right answer.
- How to ask, which matters as much as when:
  - Ashley is non-technical. Never ask about a function, field, or file.
  - Translate to the product question underneath. Not "should coherenceGroupOf key on substitution_group" but "should the app compare shrug weights against lateral raise weights, or treat them separately?"
  - Give 2-4 concrete options and a recommendation with a one-line reason.
  - Say what happens either way, in plain terms.
  - One question at a time. Don't batch several and stall.
  - If he picks something that seems wrong, say so once, then do it.
- Keep a decision log, and keep it in TWO places so it survives: the BACKLOG.md entry for that piece of work (options, what was chosen, why, and whether he answered or it was decided unprompted), and the commit message. Not in the conversation — that dies. Not only in a code comment — nobody reads those looking for a decision. A ruling that will apply again beyond this one change goes in THIS file as well.
- Still stop and wait, even with a good default in hand: anything affecting live users, anything that changes what a metric measures, anything in the allergen or safety path.

## Writing to Ashley

His ruling, 9 Sep 2026: *"at the end of each message going forwards I want a few
short sentences summary. because you always go into too much detail that takes
too long to read. give me short punchy answer"*.

- **Every message ends with a summary**: two or three short sentences, plainly
  headed, covering what happened, what's next, and what's needed from him. This
  is not optional and not only for long messages.
- Short and punchy above the summary too. Answer the question asked, then stop.
  If the detail matters, it goes in a file he can open, not in the reply.
- No jargon. No file names, function names, table names, or commit hashes unless
  he asked for them. Say what changes on his phone, not what changed in the code.
- Prefer one sentence over a paragraph, a paragraph over a table, and a table
  only when the shape of the answer genuinely is a comparison.
- This is about how to write, not what to check. It never shortens the
  verification behind a claim — see **Reporting**.

## Who is using this yet

Ashley, 10 Sep 2026, asked whether a corrected prescription needed a message
explaining itself: *"No live users are using the app yet. We are still in the
building phase. So just update the weight. No message."*

- So a change that alters what the app prescribes or displays does NOT need a
  migration path, a transition, or a coach message explaining itself. Fix it
  and let the new value stand.
- This is about USER-FACING transitions only. It relaxes nothing else: the
  production database is still select-only, `main` and every production deploy
  still need his explicit word each time, and the safety rules on allergens,
  injuries and load prescription are unchanged — those exist because the
  numbers must be right, not because someone is watching them change.
- Re-ask if this ever stops being true. "No live users" is a fact about today,
  not a permanent licence.

## Git and deploy

- **Merging to `main`: his ruling 28 Nov 2026, "Yes, merge without asking"**, after review and a full sweep (see "His three answers of 28 Nov 2026, afternoon").
- Push finished work to the session's designated working branch (e.g. `claude/…`) without asking. Ashley ruled on this 29 Aug 2026, choosing "push it, and stop asking me about pushes" over keeping the old ask-every-time rule, because the interruption cost more than it protected. This replaces the previous "commit, never push" default.
- The relaxation is branch-scoped and stops there. `main` and anything that reaches live users still need Ashley to say so explicitly, every time: merging to `main`, any production deploy, any migration.
- Do not trust or report "N commits ahead of origin" without verifying against origin — that line has been wrong repeatedly.
- Frontend ships via push → Vercel. The Supabase edge functions (`chat-gemini`, `generate-meals`, `macro-calibration`, `onboarding-chat`) each need their own separate deploy: `npm run deploy:functions:prod -- <name>`, which asks for the `yes-production` phrase and names the target on the deploy itself. Note which is needed.
- **AUTOMATIC DEPLOYS, PENDING HIS ONE-TIME SETUP (his request 11 Dec 2026, "can you automate the deploys too";
  `docs/handover/auto-deploy-setup.md`).** Once the secrets and the "production" environment exist: edge functions any
  commit in a merge to `main` changed (a `_shared` change reaches every function importing it) deploy to PRODUCTION
  after the function gates; migrations apply to TEST on merge and to PRODUCTION only after HIS approval of the
  "production" environment, then parity is checked, and a merge holding both deploys its functions only after that
  production migration succeeded; a migration with DROP TABLE, DROP COLUMN, DELETE FROM, TRUNCATE or a column type
  change is refused unless a commit in the merge carries `Allow-Destructive-Migration: <file name>` (add it only for a
  deletion that is intended and reviewed); phone and watch bundles are signed and uploaded to the Play closed test NIGHTLY
  (about 02:30 UK, only when the app changed since the last successful upload; version codes from the run number: CI
  owns uploads from the first one). Until he confirms the setup, the lines above
  still hold and every deploy is his to run. `test:auto-deploy`; the laptop commands keep their typed phrase.

## Parallel work

- **Model and effort by risk: his ruling 30 Nov 2026, "Mix by risk"** (over cheaper everywhere and over Opus everywhere): the top model for screens, the plan engine, the coach, the phone and watch and the safety reviews; a cheaper model (Sonnet) in a fresh, short-lived session for small mechanical jobs (a why-sheet line, sorting exam results); finished builder sessions closed, and a long-running builder restarted fresh with a written handover, because a session's cost is mostly re-reading its own history.

- **LEAN PACE: his ruling 12 Dec 2026, "Lean"** (over balanced, full speed and pausing), after hearing a day of builders
  cost about $600 at API prices: at most ONE builder (the top model only for engine, coach, safety or production work)
  and ONE tester on the cheaper model at a time; jobs small and scoped, each builder handing over at about 300k
  context; check-ins every 6 hours; the lead restarts itself fresh with a written handover when its own context is
  large, because every message re-reads it.
- **One writer at a time in the main session.** Subagents (`investigator`,
  `engine-tracer`, `gate-runner`, `regression-reviewer`) are for
  investigation, verification and review — they read, trace and report, they
  do not edit application code. The main session is the only writer, so two
  edits can never land on the same file at once by accident.
- **Use a worktree for any session that edits files alongside another** —
  `isolation: worktree` (the `Agent` tool) or `claude --worktree` for a
  second interactive session. Two sessions editing the same checkout at once
  is how one silently clobbers the other's uncommitted work; a worktree gives
  each its own files on its own branch.
- **`engine-tracer` runs BEFORE proposing a fix** for any non-obvious bug in
  plan generation, scoring, or prescription — this repo's own history (the
  load-prescription clamp, the rest-floor mechanism, the "argument does
  nothing" claim) is full of confident fixes aimed at the wrong cause because
  nobody traced the whole call path first.
- **`gate-runner` runs AFTER any engine change**, before reporting it done —
  it runs the typecheck and the gates the diff actually touches (derived from
  `git diff`, not guessed) and says what passed, what failed, and what it
  couldn't reach.
- **The push rule is unchanged for every agent, including a worktree
  session**: push finished work to its own working branch without asking
  (see "Git and deploy" above) — `main`, any production deploy, and any
  migration still need Ashley's explicit word every time, whichever session
  or worktree the change came from.

## Handing work to Ashley's machine

Ashley runs Claude Code in VS Code against his local clone. His ruling, 1 Sep
2026: **when something has to happen on his machine, hand him a
copy-pasteable prompt for that session, not a list of commands.** Written
after a production deploy reported success while shipping code three merges
old — the commands were right and the context was missing.

- Write the prompt for the local Claude Code to read, and make it carry the
  WHY, not just the what. That session has none of this conversation: it does
  not know what is broken, what was already tried, or what a given output
  would mean. State the goal, the symptom, and what "done" looks like.
- Say which steps that session **cannot** do. `db:push-both` and
  `deploy:functions:prod` refuse when stdin is not a terminal (`db-target.mjs`
  checks `isTTY`) — deliberately, so a wrong-target command costs a typed
  phrase. Claude Code hard-fails on them. Give it the safe half (pull, verify,
  read output back) and leave the typed confirmations to Ashley.
- Tell it what to VERIFY, not just what to run. "Remote database is up to
  date" and a named deploy target both print identically whether the work
  happened or the file was absent from the checkout. Name the specific thing
  that proves it worked.
- Keep it in one fenced block he can copy without editing.
- **Put the prompt IN THE CHAT reply, every time** (his ruling 20 Nov 2026, "Give me the prompt in here going
  forwards"): a file in `docs/handover/` may hold a copy, but the reply carries the whole fenced block, never only a
  pointer to the file.

## Database

- Two Supabase projects since 11 Aug 2026: TEST (`vswuurrtbzbrgubddefv`, the CLI's default link) and PRODUCTION (`sdkhuczcfnqqimdgfiks`, live users' data). Before that date, dev and prod shared one database with no scratch instance — that constraint no longer holds; don't rely on old notes that assume it does.
- The CLI defaults to TEST. Reaching production requires `npm run db:link-prod`, which demands typing `yes-production` — a wrong-target command should cost deliberate effort, not just a missing argument. Run `npm run db:link-test` to return to the safe default when done.
- Migrations: never run a bare `supabase db push` by hand. Use `npm run db:push-both` — the only sanctioned path. It pushes to TEST first, then (after the same typed confirmation) to PRODUCTION, and always relinks back to TEST when it finishes, success or failure. `npm run test:schema-parity` verifies both projects have applied the identical migration set; run it if drift is ever suspected.
- All DB access select-only on PRODUCTION unless explicitly told otherwise. The TEST project exists specifically so this restriction can be relaxed there — creating profiles, writing data, and running full end-to-end flows (including through the actual onboarding UI) is fine on TEST.
- Never create, modify, or delete profiles or user rows on PRODUCTION to test something. If a check needs real interaction, use TEST instead of manufacturing prod data.
- Both projects are free-tier and pause after ~7 days with no API activity. A paused project fails every request (CLI and app alike) until restored — there is no way to wake it via traffic. Restore from the Supabase dashboard: open the project, its paused banner has a "Restore project" button. Check this first if a TEST-project command fails with a connection/timeout error after a quiet stretch.

## Gates — and the habit that makes them worth having

- Checks are `npm run test:*` (logic, source properties, mocked models) and
  `npm run verify:*` (a real Chromium at 390x844 driving the actual screens).
  Anything the user SEES gets a `verify:` driver, not just a `test:`.
- **EVERY NEW CHECK IS MUTATION-TESTED, WITHOUT EXCEPTION.** Break the code it
  guards — on purpose, one change at a time — and confirm the check fails.
  Then put the code back. A check nobody has seen fail is not a check; it is a
  line that prints a tick.
  This is not theoretical. Two checks written on 9 Sep 2026 passed while the
  behaviour they guarded was gutted, because they asserted a call APPEARED in
  the file rather than that its value was used — a dead branch left the string
  in place. Both were found by breaking them, not by reading them. Earlier
  rounds caught a check satisfied by a COMMENT, and one whose regex stopped
  before the payload it meant to inspect.
- Pin the PROPERTY, not the mechanism. A check anchored on three exact lines
  fails the next time those lines move and proves nothing when they don't.
  Anchor on "the moved-day branch is tested before the rest-day branch", not on
  the text of either.
  **A mechanism-pinned check does not merely fail to catch a drift — it can
  ENFORCE it.** `test:chat-app-reality` asserted the coach prompt's Tools
  bullet MENTIONS the grocery list. The grocery list moved off Tools on 12 Sep
  2026; the prompt went stale, the gate stayed green, and on 13 Sep the
  CORRECTED prompt failed the check whose entire job is keeping the coach
  honest about the app. Re-anchored on the property — whichever components
  link to the shopping list are the ones the prompt must name, read from the
  components. When a check blocks a fix, suspect the check.
- **A CHECK MUST GIVE THE SAME ANSWER ON A TUESDAY.** The browser harness has
  ONE fixed "today" — `.tour-harness/anchor.mjs` — and every page and driver
  asks it. No harness file reads the machine's calendar; `test:harness-clock`
  enforces it, and allows `Date.now()` only as a stopwatch (elapsed
  milliseconds in a poll budget), because a blanket ban would be wrong and
  would get worked around.
  Found 14 Sep 2026 the hard way: eight drivers were red on the 13th and three
  were green on the 14th with no code change. Proven by running one driver
  twice on one machine under two timezones a calendar day apart — 0 failures in
  one, 2 in the other. **A red check is information; a check that flips with
  the calendar means green is not evidence**, and nothing about looking at it
  tells you which you have. It also meant a "these fail identically on main"
  comparison reported the night before was worth less than it claimed.
  So: **when comparing two runs, compare the number of checks that RAN as well
  as the number that failed.** A crash produces zero failures and reads as a
  pass — that happened once during this very fix.
  **AND THE SHORT RUN NEED NOT BE A CRASH — A GATE'S OWN BAIL-OUT DOES IT
  TOO.** 16 Sep 2026: a new gate hit a failed check, printed FAIL, and then
  `return`ed out of `main()` — skipping the `if (failures > 0) process.exit(1)`
  at the bottom. It exited 0 on 3 of its 28 checks, and only the mutation
  harness's "how many ran?" column showed it. So: **a gate has exactly one
  exit**, and every early return goes through it. A gate that can print FAIL
  and exit 0 is worse than no gate, because the tick is now evidence.
- Strip comments before asserting a string is ABSENT, or a note explaining why
  something was removed will satisfy the check that it was removed.
- **A MUTATION THAT DID NOT APPLY, OR THAT CRASHED, READS EXACTLY LIKE A CHECK
  THAT MISSED.** 15 Sep 2026, four times in one day. Two mutations reported
  MISSED because shell escaping silently failed and the file was never
  modified. One reported MISSED with zero failures because it named an export
  that does not exist, so the module threw at import and NONE of the 33 checks
  ran — the "compare checks that RAN" rule, one level down. One was a real
  edit that did not create the defect (it reverted 1 of 5 call sites, so the
  symbol was still used).
  So a mutation harness must, before believing a green: assert the file
  actually changed, and assert the run executed as many checks as the baseline.
  Without both, "10 mutations, 10 caught" and "10 mutations, 4 of them
  meaningless" print identically.
- **A MUTATION HARNESS THAT COUNTS ONLY THE PASSES READS EVERY CATCH AS A
  CRASH.** 19 Sep 2026, in the harness this file's own "compare how many checks
  RAN" rule asks for. It counted lines matching `ok:` — but a caught mutation
  turns an `ok:` line into a `FAIL:` line, so every genuine catch came back
  "only 31 of 34 checks ran; not a catch". Nine of twelve mutations were
  written off that way, and the three that printed MISSED were the only ones
  read as real. **Checks RAN is passes PLUS failures**, and where a gate prints
  its own "N checks ran" line, use that — a `verify:` driver's output also
  carries vite's `✓ built in 8s`, which a bare tick-counter happily counts.
  Same shape as the pgrep watcher: before believing a harness, prove its
  detector on a run whose answer you already know.
- **A MUTATION HARNESS MUST REFUSE A BASELINE THAT ALREADY FAILS.** 26 Sep
  2026: a new driver check guessed that the raised chat disc stands more than
  10px proud of the tab bar; it stands 8px, so the check failed on correct code.
  The harness counted any failure as a catch, so all 21 mutations read CAUGHT
  and the round proved nothing. It was only noticed because the harness prints
  its baseline line. The round was re-run after the threshold was measured, and
  the harness now exits when its baseline fails. **A catch means MORE failures
  than the baseline, and the baseline must be zero.**
  **And a baseline that RAN nothing is refused too** (27 Sep 2026): a harness
  counting `ok:` lines reads a driver that prints ✓ as zero checks, and every
  mutation then comes back MISSED against a baseline of nothing.
- **A MUTATION HARNESS KILLED MID-RUN LEAVES THE MUTATION IN THE TREE, AND THE
  SOURCE STILL LOOKS RIGHT.** 19 Sep 2026: I stopped a run with `pkill`, the
  `finally` that restores the file never executed, and the next browser run
  measured a defect I had already fixed — a drop overwriting its parent set,
  on a tree whose `git diff` I had read. **The grep that reassured me was the
  liar**: `grep -c "dropIndex: ref.dropIndex"` returned 1 and I read that as
  "present", when the same expression appears on TWO lines (the save and the
  delete) and the count should have been 2. Forty minutes went to re-deriving a
  bug from first principles. Two rules out of it: a harness that edits files
  restores on SIGINT/SIGTERM as well as in `finally`; and after any interrupted
  run, `git diff` the mutated file before believing anything it produces — a
  COUNT from grep is only evidence when you know what the count should be.
- **A NEW COLUMN IS A CHANGE TO EVERY READER AND WRITER OF THAT TABLE, AND THE
  ONES OUTSIDE `src/` ARE INVISIBLE TO EVERYTHING.** 19 Sep 2026: adding
  `drop_index` was fixed in the browser client, driven in a real Chromium, and
  the EDGE FUNCTION had its own independent copy of the same upsert — still
  naming the old unique constraint, so every set the COACH logs would have
  failed the moment the migration was applied, with no drop set in sight. Its
  "what did you last lift?" lookup had the twin defect: ordered by time, and a
  drop is logged straight after its parent, so it would win every time and have
  the coach quoting the drop's weight back. Neither is reachable by a typecheck
  (`tsconfig` covers `src`), a browser driver (the function is deployed), or the
  file-grep derivation (nothing in `src/` mentions it). **The derivation that
  finds them is "grep the TABLE NAME across the whole repo", not "grep the file
  I changed"** — and it costs one command.
- **A COLUMN NAMED IN A `SELECT` IS AS MUCH A MIGRATION DEPENDENCY AS ONE
  NAMED IN AN INSERT, AND THE READ IS THE DANGEROUS HALF.** 20 Sep 2026, the
  "grep the TABLE NAME" rule re-run against the other two new columns. Six
  places named `prep` unguarded, and the worst was a READ: PostgREST resolves
  column names at parse time, so `select('a, b, prep')` is rejected outright
  before the migration lands, and that particular read feeds the whole
  Nutrition tab. A pending migration would not have cost a cooking method, it
  would have cost **every meal, for everybody**, behind a "couldn't read your
  meals" the migration is nowhere near. The write half had been solved a month
  earlier in the same codebase (`added_load_kg`) and simply was not copied.
  So the pattern, both halves: **reads use `select('*')` and default in JS**,
  because `*` needs no column to exist and `row.x ?? fallback` is correct on
  both sides; **writes go through one function that retries with the key
  stripped** on a missing-column error, because a payload key IS a column name
  and cannot be omitted the way a filter can. And the predicate that
  recognises the error lives in ONE file — two copies of an error-shape test
  is how one of them goes stale against a new PostgREST message.
  The derivation that finds these is `grep -rn "select('[^*]" src/` — every
  column list in the codebase, checked against the migrations of the last
  fortnight. It costs one command and it found two more sites the same day.
- **RE-RUN A DERIVATION AGAINST THE CASES IT WAS NOT WRITTEN FOR.** The same
  day, and the reason the above was found at all. The table-name rule was
  written on 19 Sep while fixing `drop_index` and was applied only to
  `drop_index`. Run against the two OTHER columns added that week it found a
  live defect in one of them — and then, pointed at a file it had no reason to
  visit, an eighth place a drop set could take a personal best, after seven had
  been found and the set declared closed. **A rule discovered while fixing one
  case is not finished being useful when that case is fixed**; the cheap move
  is to run it across every sibling before writing it down.
- **A SENTENCE ABOUT THE APP'S OWN LIMITS IS A CLAIM, AND EVERY NOUN IN IT GETS
  MEASURED BEFORE IT IS WRITTEN.** 20 Sep 2026, writing the keto caveat. The
  natural phrasing — "keeps grains, potatoes and sugary fruit out of your
  meals" — was FALSE on its last clause: the filter blocks DRIED fruit and
  passes fresh banana, grapes and mango, which are the exact three the coach's
  own keto prompt names. A caveat that overclaims is worse than no caveat,
  because it is the app asserting a guard it does not have while appearing to
  be candid. The gate now probes each food the sentence names against the real
  filter, so the words and the code cannot drift apart.
  Two smaller rules from the same sentence. **"Yet" is a promise** — "not a
  keto split yet" commits the app to building one, and nobody had decided to;
  the gate asserts the word is absent. And **a caveat appears only where it is
  true**: under Keto and Low-carb, silent under the other twenty diets, because
  a standing warning would say the app honours them less than it does — the
  same class of untruth pointing the other way.
- **A CHECK ON A CONSTANT MUST USE A CASE WHERE THE CONSTANT BINDS.** The same
  day, found by a MISSED mutation: lowering the 50g carb floor to 20 changed
  nothing my check could see, because the profile it used (75kg, 2200kcal)
  takes carbs from the REMAINDER and never reaches the floor at all. The check
  read the right number from the wrong person. Fixed by measuring a profile
  where the floor genuinely engages — 100kg at 1500kcal, where protein and fat
  eat the budget — and asserting the clamp actually fired as a sanity check
  beside it. Same family as "a gate built from comfortable fixtures never
  reaches the code it exists to hold", one level down: here the fixture was not
  merely comfortable, it was outside the branch entirely.
- **MEASURE THE HARM BEFORE ARGUING FROM IT — AND LET THE GATE TELL YOU.** Also
  20 Sep. Excluding drops from the personal-best path is right, and the reason
  I wrote for it was wrong: "a drop beats its parent on estimated 1RM because
  Epley rewards reps". Measured, at the app's own 75% drop, a parent of
  100kg x 5 needs SEVENTEEN reps in the drop before the estimate is beaten.
  The certain case was a different metric entirely — the bodyweight REPS
  record, where a drop is an easier variation and therefore higher-rep by
  definition, so it wins immediately and always.
  **The check I wrote to prove the harm went red, and that is what caught it.**
  Writing "prove the detector on something that should fail" into a gate does
  not only protect the gate; when the failing case is the author's own
  reasoning, it is the cheapest correction available. A fix can be correct
  while its stated justification is false, and the justification is what the
  next reader inherits.
- **A ROW COUNT IS NOT A SET COUNT, AND THE INTERESTING CLAIM IS USUALLY THE
  COUNT.** The same day: a mutation letting drop rows back into
  `filterLoggableSets` came back MISSED, because the screen still drew three
  working rows — the row list is built from the PRESCRIPTION, not from the
  logs. What changed was the number the card computes and prints ("Working
  2/3" became 3/3). A driver that counts elements is asking how many boxes were
  laid out; the thing a ruling is about is nearly always the figure the app
  derives. Read the figure.
- **ONE CANDIDATE CANNOT TEST A CHOICE.** Also that day: "the offer appears
  under the LAST logged set" was checked with exactly one set logged, where it
  is indistinguishable from "under every logged set" — a mutation to precisely
  that came back MISSED. Any check on which of N things something attaches to
  needs N greater than one, and the wrong answers have to be present on screen
  at the time.
- **A UNIQUE-CONSTRAINT MIGRATION IS A CLIENT DEPENDENCY, AND THE CLIENT MUST
  WORK ON BOTH SIDES OF IT.** 19 Sep 2026. An upsert names its conflict target
  by column list; Postgres rejects one that matches no unique index (42P10).
  So a migration that REPLACES a unique constraint breaks every write naming
  the old columns the instant it is applied — and here the migration is run by
  hand, on another machine, at a time this code cannot know. There is no deploy
  order that closes the gap. The pattern that does: try the new target, fall
  back to the old one on 42P10 alone. One extra round trip before the
  migration, none after, self-healing. The existing `added_load_kg` handling is
  the same idea for a missing COLUMN and was the model for it — but a column
  can be omitted from a payload and a conflict target cannot, so the constraint
  case needs the retry rather than the omission.
- **A FIXTURE MUST BE A PLAUSIBLE WHOLE, NOT A SET OF PLAUSIBLE PARTS.** 19 Sep
  2026: a browser fixture's meals were each a sensible dish and the DAY was
  339g of protein against a 160g target. Nothing was ever inside the tolerance
  bands, so every tolerance-gated behaviour switched off at once — the variety
  sort never applied, the same dinner won every day, the new feature yielded
  every time, and the screen showed nothing. The tell is exactly that: several
  unrelated behaviours downstream of one band all going quiet together. Check
  the fixture's TOTALS against the targets it will be searched against, not
  just that each part looks real.
- **A POOL WITH NO ROOM IN IT CANNOT LET ANYTHING NEW FIT, AND THAT READS AS THE NEW THING BEING WRONG.** 11 Nov 2026,
  three times in one day: a gate's meals each exactly their meal's share, a test page with two dishes a meal, then
  eight. Each time a correctly sized new dish "could not land a day" and the fault looked like the sizing. A day lands
  when the OTHER meals can lean the other way, so a fixture for "does this fit" needs leaner and richer dishes in
  protein AND fat, built on the app's own split of the day (a lunch is 36% here, not 30%), or the real library.
- **A PAIR OF DAYS WRITTEN INTO A CHECK IS A FIXTURE.** Same day: four checks swapped "day 1 and day 3", chosen for
  the week the app served when they were written. The week changed, the two days held the same dinner, and all four
  failed on correct code. Find the pair from the week by the property the check needs, and keep the check that one
  exists.
- **A GATE'S CHECK COUNT SHOULD BE THE SAME NUMBER EVERY RUN.** The same day: a
  gate wrapped three checks in `if (thingExists)` and a `for` over a possibly
  empty list, so switching the feature off made those checks VANISH rather than
  fail — 37 of 42 ran, which is indistinguishable from a crash and defeats the
  "compare how many RAN" habit this file already relies on. Give the dependent
  checks a null-safe value and let them fail, rather than skipping them.
  The mutation harness needs the matching rule: **a run that executed fewer
  checks than the baseline is a crash, not a catch, even when something
  failed.** One mutation ran 7 of 40, failed 5, and was counted as caught.
- **TWO MECHANISMS FOR ONE PROPERTY: MEASURE WHICH ONE WORKS BEFORE KEEPING
  BOTH.** Also 19 Sep: a preference nudge and a hard fallback were built for the
  same rule. A mutation removing the nudge came back MISSED, which sent me to
  measure rather than to write a check for it — with it in and out, across a
  200-profile grid and the gate's own fixtures, not one outcome changed. It was
  inert because it was a sort key inside a band, and the days needing help were
  outside that band. Deleted. **A MISSED mutation on a belt-and-braces
  mechanism is a question about the mechanism, not only about the check.**
- **WHEN THREE GATES GREP THE SAME EXPRESSION, THE EXPRESSION SHOULD BE A
  FUNCTION.** 19 Sep 2026: `test:calibration-search`, `test:primer-load` and
  `verify:one-number` each pinned one line of JSX deciding whether the per-set
  weight chips render. A ruling of Ashley's added a second condition to it on
  18 Sep, and all three went red at correct code — one of them silently, until
  the first full sweep a day later. Extracting the decision into a predicate
  the gates CALL fixed all three permanently and cannot go stale the same way.
  **A rule several checks need to ask about should be something they can ask,
  not something they have to read.** The repeat count is the signal: one
  mechanism-pinned check is a smell, three on the same line is a design note.
- **AN ARGUMENT THAT IS NOT PASSED AND AN ARGUMENT THAT DOES NOTHING LOOK
  IDENTICAL FROM THE CALL SITE.** 19 Sep 2026: the meal assembler took a
  day-to-day variety history, the Nutrition tab passed it `{}`, and I reported
  that as the defect and the fix as one line. Measured, the preference behind
  the argument was a `0.01` penalty in the same units as the macro-distance
  score it competed with, against a median gap of `0.033` — passing the
  argument would have moved 1.00 distinct days a week to 1.11. **Before
  reporting an unpassed argument as the bug, go and read what the code behind
  it would do if you passed it.**
  The mechanism half generalises further: **a preference expressed as a small
  constant added to the score of the thing it competes with can only ever win
  a tie.** If it is meant to decide, it is a sort KEY, gated on whatever makes
  the choice free — here, the tolerance bands the app already calls correct.
  Raising the constant is the wrong fix, because any number big enough to buy
  the preference is big enough to buy a wrong answer.
- **A CHECK COMPARED AGAINST THE CONSTANT THAT DRIVES IT CAN ONLY AGREE WITH
  ITSELF.** The same day, found by mutation: `history.length <= RECENT_WINDOW`
  passed happily when `RECENT_WINDOW` was cut from 3 to 1. A behavioural bound
  needs at least one LITERAL side — here "remembers more than just yesterday",
  written as 2 — or the check moves with the defect.
- **TWO `indexOf` RESULTS COMPARED WITHOUT ASKING WHETHER EITHER WAS FOUND.**
  Also found by mutation, also 19 Sep: an ordering check read `a < b`, a
  mutation renamed `a`'s anchor, `indexOf` returned -1, and -1 is less than
  everything. Assert both anchors exist before comparing their positions.
- **ASKING A QUESTION OF EVIDENCE YOU JUST CREATED.** The same shape, twice in
  one day: grepping a file for an identifier to see whether it was imported,
  AFTER inserting a line that used it — the only hit was the new code, and the
  check confirmed itself; and a `/record/i` over a function that matched
  `Record<string, unknown>` in its own signature. Before trusting a search,
  ask what ELSE could satisfy it: your own edit, a type, a comment, an import.
- **AN IMPORT IS NOT A USE, AND A DECLARATION IS NOT A RENDER.** Two checks
  written 15 Sep 2026 passed over the exact defect they were written for, both
  found by mutation, both the same shape — the check matched something that
  survives the break. Replacing the one CALL to a shared decision function with
  the hand-rolled expression it replaced left the `import` line untouched, so a
  bare-name check still found the name. And an ordering check comparing
  `indexOf('plannedActivity')` — the const declaration near the top of a
  component — against the form below it was true however the JSX was ordered.
  So: for a function, require `name(`; for render order, anchor on the rendered
  block; and prove the detector on something that should FAIL it, in the gate
  itself, so it cannot go vacuous later.
- **A NEW MEASUREMENT IS NOT COMPARABLE TO AN OLD ONE UNTIL IT MAKES THE SAME
  EXCLUSIONS — and disagreeing by two orders of magnitude is the tell, not the
  finding.** 18 Sep 2026: a fresh script counting weeks that hold no pushing
  movement reported 832 of 9,216 (9.03%), which reads like a defect forty times
  larger than the one being fixed. The scorer's own report showed nothing,
  because it has always asked the narrower question — a week is only missing a
  pattern its equipment and injuries could actually have supplied
  (`poolHasPush && pushSets === 0`). Some injury combinations remove every
  press from the pool, and a week cannot hold what its own constraints forbid.
  **When a new number and an existing one disagree wildly about the same
  question, suspect the denominators before the code**, and make the new one
  reproduce the old one's guards before reading anything into the gap.
- **A "HOW MANY CONTAIN ONE" COUNT IS NOT A RATE, AND THE NAME NEVER SAYS
  WHICH IT IS.** 19 Sep 2026: `frozen_week` fires on 44.1% of plans, which had
  been read and re-quoted for weeks as "nearly half of all generated weeks
  repeat themselves". Measured from one run: 42.3% of PLANS carry one somewhere
  in sixteen weeks and the RATE is **1.3%** — one slot pair in seventy-five.
  Both numbers are true; they differ by the number of chances each plan gets,
  which for a per-plan scorer rule is every slot in every week. **Any rule that
  fires once per plan reports a probability of occurrence, not a frequency**,
  and the two get further apart the bigger the plan. Report both from the same
  run, with the denominator printed beside each, so the next reader cannot pick
  the wrong one. Same family as "a new measurement is not comparable to an old
  one until it makes the same exclusions", one level up: here the exclusions
  matched and the DENOMINATOR was a different thing entirely.
- **A DETECTOR THAT CANNOT FIRE AND A THING THAT NEVER HAPPENS PRINT THE SAME
  ZERO — so run the detector over the SUPERSET first.** The same day, measuring
  whether a frozen lift was secretly progressing by some other lever: sets,
  tempo, added load and machine assistance all came back zero on all 2,480
  frozen pairs, which is either a real and important finding or four broken
  field reads. Running the identical detectors across all 186,146 slot pairs
  settled it in the same pass — sets moved on 304, tempo on 516, assistance on
  978, so three of the four demonstrably work and the zero is real. The fourth,
  added load, moved nowhere at all, so it is still unproven and the report says
  so rather than counting it as evidence. This is the measurement twin of the
  gates' "prove the detector on something that should FAIL it": **a zero is
  only a finding once you have shown the same code producing a non-zero.**
- **THE THING THE APP DOES RIGHT CAN BE THE THING THAT LOOKS BROKEN, AND
  REASONING ABOUT WHY WILL FIND THE WRONG CAUSE.** The same audit: 241 weeks
  repeated with no explanation on the card, and I had written up a two-part fix
  covering 70 of them, having REASONED about why the other 145 carried no
  recorded reason. Asking it numerically instead — what would one real notch of
  weight have cost, as a share of the load? — returned **97.9%**, because
  `exercise-plan.ts` deliberately holds load flat when a notch is over 12% of
  the current weight, and says in its own comment that this is correct. The
  defect was never the held weight; it was that the app's commonest reason for
  holding one has no field to be recorded in, so nothing downstream can say it.
  **When a measurement finds a population with "no recorded reason", the first
  question is whether the reason exists and is unrecorded, not whether the
  behaviour is wrong.**
- **A FLOOR MUST BE READ OFF THE UNBUDGETED PRESCRIPTION, NEVER OFF THE LIVE
  VALUE.** 18 Sep 2026. Three independent passes cut a rest — the day-level
  time cap, the per-block trimmer, the phase's own shift — and each floored
  what it found. Against the LIVE value a floor can only ratchet downward: the
  trimmer took a 60s slot to its 45s floor, the adaptation phase then applied
  its deliberate -15s, and the result was the 30s Ashley reported. Two floors,
  each correct alone, spending the same fifteen seconds twice. Read off the
  style's own number plus the phase's own shift instead, the same case holds at
  45 while a block that genuinely wants 40s still gets 40. **Any clamp applied
  at more than one stage has this shape** — ask what the value would be with no
  pressure at all, and clamp against that.
- **PROTECTING SOMETHING INSIDE A TRIMMER DOES NOT CREATE ROOM — IT AIMS THE
  TRIMMER AT WHATEVER IS LEFT. A measurement that counts only what a change
  BOUGHT is half a measurement.** 18 Sep 2026: stopping the time-cap trimmer
  deleting the week's last squat took squat-less weeks from 22 of 9,216 to 0,
  and every gate was green. The same run's `primer_absent` went 14 → 102 —
  eighty-six warm-ups spent to save twenty-two squats, a worse trade than the
  one it replaced. The tracked baseline was two days stale and could not
  attribute it, so it was attributed by running the same grid twice with the
  guard switched off and on behind an env flag.
  So, whenever a pass is taught to refuse: **ask what it will remove instead,
  and count that in the same run.** The fix was to protect movement prep on the
  same footing and let the pressure fall through to SETS, which is where the
  house ruling already says it belongs — but the point is that the second
  number had to exist before the trade could be seen at all.
- **SLACK IS NOT A FIX, IT IS A COVER, and removing it is how you find what it
  was hiding.** The same day: protecting rest made 17 sessions run past the
  time their trainee had set aside. The cause was years older than the change —
  every pass sizes a day against BASE reps while the per-week ramp grows the
  work inside it, and nothing ever asked again. The rest cuts had been silently
  absorbing that overrun for as long as it existed. **When a change makes a
  long-standing defect visible, the defect is the finding**, and the honest
  move is to fix it rather than restore the slack.
- **A GATE THAT GENERATES ITS OWN SUBJECT MUST SEED IT, AND MUST INCLUDE A CASE
  THAT IS ACTUALLY UNDER PRESSURE.** `test:rest-floors` was written unseeded,
  passed, and failed on its very next run against identical code, because plan
  generation picks exercises through `Math.random` unless a caller says
  otherwise. Worse than the flake: the six mutations run against it were
  worthless — three were MISSED once it was made deterministic, so a green
  mutation round had proved nothing. And the three it missed were missed for a
  second reason: the trimmers only run on a day that is OVER budget, and every
  profile the gate sampled was comfortable. **A gate built from comfortable
  fixtures never reaches the code it exists to hold.**
  **AND THE ONLY HONEST WAY TO FIND A FIXTURE THAT IS UNDER PRESSURE IS TO LET
  THE BROKEN CODE NAME IT.** 18 Sep 2026, `test:pattern-floor`: six profiles I
  picked as obviously tight ALL PASSED with the guard switched off, so the
  integration section proved nothing and only the unit checks were doing any
  work — invisible from reading it, visible the moment a mutation was run.
  Putting the defect back behind an env switch and running the real
  9,216-profile grid named four genuine offenders in minutes, every one a
  combat profile on the shortest session: the style whose own table asks the
  LONGEST rests meeting the smallest budget, which is not a combination anyone
  would guess. Pin those, seeded with the same key the measurement used.
  **The cheap companion, and do both**: where the pass is exported, hand it a
  constructed input already in the failing state — deterministic, instant,
  guaranteed under pressure. The constructed case proves the mechanism; the
  measured offender proves it matters in a real plan.
- **A DRIVER'S CHECK COUNT IS CONSTANT, OR ITS MUTATIONS ARE WORTHLESS — and
  "open everything" is a lie on a surface that keeps ONE thing open.** Three
  browser-driver lessons from one afternoon, 19 Sep 2026, all of them the
  harness's standing rules met again. (1) Wrapping the detail checks in
  `if (found)` meant a broken feature printed 3 checks instead of 9, and the
  mutation harness refused to score it as a catch — correctly: a short run is a
  crash, not a finding. Every check runs every time, with a null-safe subject.
  (2) `element.click()` on a day row opened and shut it within one tick; a
  dispatched mouse click at the row's centre works. (3) The browse surface
  keeps one day and one exercise row expanded, so a loop that "opens every day"
  opens exactly one per screen — 60 days read as 15. **Before believing a
  driver walked something, print how many things it actually opened and assert
  the number is bigger than the number of screens.**
- **A CONTROL THAT WRITES AND DOES NOT REDRAW IS A DEAD CONTROL, and no gate
  and no type can see it.** 17 Sep 2026: "Add Set" wrote the new row into the
  stored session record correctly, and no pixel moved — nothing subscribes to
  that store, so the box appeared later, whenever something unrelated
  re-rendered the card. It had behaved that way since it was written. The
  write succeeded, the value was right, the source read fine, and on a phone
  the button was dead. Found by tapping it in a browser and counting rows.
  **Anything stored outside React that a screen must react to needs a state
  mirror beside the durable copy** — and the way to find the next one is to
  tap the control and look, not to read the handler.
- **A GATE THRESHOLD DERIVED FROM THE OLD POPULATION BREAKS WHEN THE POPULATION
  DELIBERATELY CHANGES, AND LOOSENING IT TO FIT IS THE WRONG FIX.** 1 Oct 2026:
  adding lean dishes to a protein-dense library failed three checks ("no dish
  served to under half of the cases", "85% mean", "most dishes fitted"). Each
  encoded "every dish serves the whole grid", which was true of the data and was
  never the requirement. The requirement is what the library must DO: every
  target keeps deep, well-fitting lists in every meal. The checks were replaced
  with that (and a protein-dense dish served to few still fails, so the old
  protection survives), not widened.
- **MEASURE THE SHAPE OF WHAT YOU ADD, NOT ONLY THE COUNT.** Same day: 102
  dishes written by feel at "5-6.8 g of protein per 100 kcal" measured 3.3-4.7
  for 29 of them, and 20 were served to nobody. A dish can pass every structural
  check and still sit outside the only range anyone asks for.
- **A CAP APPLIED BEFORE A FILTER STARVES THE FILTER.** 30 Sep 2026: the library
  chooser handed back its best 40 dishes and the caller then checked each
  against the person's diet. A vegan asking at an ordinary target got 3 of 4
  vegan lunches when 13 exist and all 13 are servable, because the 40 were
  ranked without knowing who was asking. The cap was right for bounding work
  and wrong as a result limit. The chooser now ranks the whole meal (30 ms for
  four) and the caller stops when it has enough. **A limit belongs AFTER the
  checks that can reject, or the checks must be inside it.**
- **A FIXTURE IN A SHAPE NO REAL DATA HAS PASSES BY BEING MISREAD.** 1 Oct
  2026: `verify:meal-tradeoff`'s meals were written amount-last ("potato boiled
  250g"); every stored meal is amount-first ("250g potato boiled"). The old reader
  costed each line at 1 g and the driver stayed green on a dinner of about two
  grams, until the reader stopped misreading it and the driver went red. Before
  trusting a fixture, check its FORMAT against what the app's own writers produce
  (grep them), not only its values.
- **A GATE'S FLOOR IS A MEASUREMENT, NOT A ROUND NUMBER, AND A CRASH IS NOT A
  CATCH.** Same day: a vacuity guard written as `> 20` for a count that measures
  10 failed correct code, and one check read `.units.cup` off a food with no
  units, so a single mutation made the whole gate throw at 8 of 37 checks. The
  harness refused to call that a catch, correctly. Measure the count, and give a
  dependent check a null-safe value so it FAILS rather than throws.
- **TWO CHECKS THAT ASK ABOUT THE SAME THING IN NEAR-IDENTICAL WORDS CAN HIDE EACH
  OTHER.** Same day: custom-meal's "every line needs an amount" became redundant
  with the new reader (a MISSED mutation said so), and the reader's refusal reads
  almost the same ("couldn't read how much"), so deleting the first changed
  nothing a check could see. They ask two different questions (no amount at all;
  an amount that is there and unreadable), so each now has its own wording pinned
  rather than one being deleted.
- **A HELPER THAT KEEPS THE WRITTEN UNIT MEETS A READER THAT CONVERTS IT.**
  3 Oct 2026, found by reading the next caller, not by a check. `withQuantity`
  replaces the leading number and keeps the unit word, which was right while the
  reader kept every unit and wrong once it converted oz to grams: two callers
  handed it the parsed 227 g and "8 oz chicken" scaled by 1.3 came back "295 oz",
  twenty-eight times too much. It was reachable only through a line that had
  never been normalised, so no gate and no driver had ever seen it. When a
  reader starts CONVERTING, grep every function that edits the text it reads
  and give each a round-trip property: the number set reads back as that
  number, in that unit.
- **A MODEL PICKS, THE REAL FUNCTION PROVES — AND THE PROOF IS WHAT MAKES THE
  PICK SAFE.** Same day: a straight-line model of how a dish scales chose a
  portion that the real scaler then refused by a gram, because whole grams and
  whole eggs round. The model alone scored 73-87% servable; choosing the best
  eight by the model and keeping the first that the scaler's own functions
  accept scored 94-99%. Do not hand-copy a pipeline's arithmetic into a second
  place and trust it: call the pipeline on the finalists.
- **A PROPERTY BOUNDED IN TWO PLACES: MEASURE THE INNER ONE.** Also 30 Sep: a
  0.5-2x scale band added to the fit sat inside the scaler's own 0.4-2.5x and
  moved 2 of 752 cases. A MISSED mutation said so; the band was deleted rather
  than given a check. The 19 Sep rule ("two mechanisms for one property") held
  again, and again the evidence was a MISSED mutation, not a reading.
- **AN EQUIVALENT MUTANT IS A FINDING TO RECORD, NOT A CHECK TO INVENT.** Also
  30 Sep: passing `false` where a list belonged threw inside a try/catch that
  contained it, so "library used even when switched off" changed nothing a
  driver could see. The source check pins the guard; the report says the
  behaviour is identical. Writing a behavioural check for a difference that
  does not exist would have produced a check nobody could see fail.
- **A FUNCTION HANDED TO A STATE SETTER IS CALLED, NOT STORED.** 30 Sep 2026: a
  swap's Undo was kept in row state with `setUndo(undo ?? null)`. React reads
  a function argument as an UPDATER and runs it, so every swap was undone the
  instant it was written, while the note beside it went on saying it had
  happened. Typecheck was clean (an updater and a value are both legal), the
  logic gate passed (it never renders the row), and the only thing that saw it
  was a browser driver whose next line read the table and found it empty.
  Store a function as `setUndo(() => undo)`. **The tell is a write followed by
  nothing there**: a confirm that reports success and leaves no row is either
  an undone write or an unwritten one, and asking the table settles which.
- **TWO ROWS MUST NOT SHARE ONE SPOKEN NAME.** The same day: the tick button
  said "Save set 2" on both the warm-up row and the working row, because its
  label keyed on the number alone. Identical for a screen reader, and
  identical to every driver — one of them logged the wrong row and made three
  unrelated checks look broken. **When a list gains a second kind, every label
  keyed on position becomes ambiguous**, including the ones only a screen
  reader hears.
- **A DRIVER WHOSE SUBJECT IS DELIBERATELY DELETED IS REPLACED, NOT
  RE-ANCHORED.** `verify:ramp-ticks` measured a control Ashley's ruling
  removed. Re-anchoring it would have meant inventing a subject; deleting it
  would have dropped the coverage. It became `verify:ramp-readonly`, holding
  the OPPOSITE property on the surface that still shows the block. And the
  fourteen source checks behind it were the strongest case yet of the rule
  above: left standing, they would have made the dead code impossible to
  delete — a gate ENFORCING what nothing renders.
- **A BROWSER DRIVER FINDS THINGS NO `test:` GATE CAN, AND THEY ARE NOT SMALL.**
  15 Sep 2026, two in one run, both on a card that every source check passed:
  a new control was on the wrong component (`RestDayCard` renders only when the
  plan has NO row for a day; a scheduled-but-empty day gets `ActiveRecoveryCard`
  — and that is exactly the day the feature was for), and after the write the
  card showed TWO prescriptions stacked, leaving the reader to guess which was
  the session. Neither is visible from the data or the source; both are obvious
  in one screenshot. When something new appears on a screen, the driver is not
  the last step after the gates pass — it is the step that finds the defect.
- **READ THE FAILURE-STATE SCREENSHOTS TOO — THE HAPPY PATH WAS FINE AND BOTH
  FAILURE PATHS HAD A DEFECT.** 29 Sep 2026, the coach's top-up card: all 29
  checks passed first time, and the two screenshots nobody asked a check
  about showed an internal tool name printed to the user ("propose_meal_top_up
  — 4 of the 6 didn't come back") and a receipt reading "...nothing has
  changed. Try again in a moment..", the card's own "Nothing was applied —"
  and a doubled full stop. Neither is a property any check I had written was
  about; both were obvious in a picture, and the first was app-wide (about a
  dozen executor receipts shared it). **Take a screenshot of every state a
  driver reaches, partial and failed included, and read it.**
- **A `verify:` DRIVER ONLY SEES WHAT ITS HARNESS PAGE RENDERS, AND THE
  HARNESS IS NOT THE APP.** 16 Sep 2026: I added two checks asking whether the
  rebuild offer was visible and whether anything was stacked on top of it. Both
  went red, which read as every rebuild offer in the app being hidden under a
  panel — a serious, long-standing defect. It was the harness. The testid the
  checks queried is rendered by `.tour-harness/profile.tsx`, a bare div under
  the page's own button; the app's real offer is a Dialog in `App.tsx` raised
  from the same callback. I had measured test scaffolding and nearly "fixed"
  the app for it.
  So, before believing a driver result, ask WHICH FILE renders the node being
  measured. A harness page can carry the real component and still substitute
  its own chrome around it, and that substitution is invisible from the driver.
  The split worth keeping: a harness like this DOES prove the real screen
  raises the offer and what words it carries; it can prove nothing about
  whether the app's own dialog appears, because no harness page boots
  `App.tsx`. Write which half you have next to the checks, and **never make the
  harness render a copy of the app's chrome to satisfy a check** — that
  measures the copy.
- **A HARNESS FIXTURE THAT HAND-BUILDS THE THING UNDER TEST IS TESTING ITSELF.**
  18 Sep 2026, the sharpest version of "the harness is not the app" yet. The
  `?prep=1` fixture wrote `load.display`, `load.starting_weight_kg` and
  `load.per_set` straight onto a slot instead of calling the function
  generation calls — so `verify:prep-weight` had never once exercised the
  primer branch, and every green run proved the FIXTURE's number reached the
  screen. Nothing about it looked wrong: the values came from a real
  `prescribeLoad`, the card rendered, the checks passed.
  **The only symptom was a MISSED mutation** — doubling the log box's
  placeholder changed no pixel, because the fixture was supplying a per-set
  ladder the real path no longer produces, so the row never reached the broken
  line. Reading the fixture would not have shown it; mutating the code it
  claims to cover did.
  So: **a fixture may choose the INPUT but must never assemble the OUTPUT.**
  Put the bell in the slot by name, then let the app decide what that slot
  carries. And when a driver's mutation comes back MISSED, suspect the fixture
  before the check.
- **HOLDING SOMETHING BY ITS NAME IS NOT HOLDING IT WHEN THE APP TRANSFORMS
  IT ON THE WAY OUT.** 28 Sep 2026, "keep today" as meals were added: the
  obvious hold (save each dish's name as a pick) would have changed most held
  days, because the day search quietly resizes a dish on two days in three at
  10% drift and a name brings back the stored portion, and a leftover lunch
  has no name of its own to save. What held exactly was the INPUT: new meals
  carry a first day, earlier days see the pool as it was, and the same pure
  derivation reproduces the same output. **Before choosing how to freeze a
  derived thing, measure how often the derivation transforms it.** And where
  the derived things form a chain (a lunch is last night's dinner), holding a
  link means holding the links before it.
- **A REPLY WITH A FIXED LENGTH FAILS WHOLE, AND A RETRY FAILS THE SAME WAY.**
  Also 28 Sep: raising the meals asked for per request from 28 to 36 would
  have run past the meal function's reply cap. A reply cut off mid-dish is
  unreadable, not short, so the whole round is lost, and every round asks
  the same size. Whenever a model is asked for MORE, check the reply cap in
  the same change, and split the ask rather than trusting the retry.
- **NAVIGATING TO THE ADDRESS ALREADY OPEN RELOADS NOTHING.** A driver's
  "fresh load" to the same URL is a same-page jump to its #fragment: the
  state from before is still there, and a check reading "the offer comes
  back on a fresh plan" failed on correct code. Give each load its own
  address (a load counter, never the clock).
- **TWO COPIES OF ONE DRIVER CANNOT RUN AT THE SAME TIME, AND A SWEEP IN A
  WORKTREE DOES NOT PROTECT YOU FROM YOURSELF.** 30 Sep 2026: a release sweep
  ran in a separate worktree (so the tree could keep being edited), and a
  driver run in the main checkout reached the same browser at the same moment.
  Each driver starts Chromium on its OWN fixed debug port (9493 for
  `verify:meal-top-up`), so the second copy talked to the first one's browser
  and the sweep's gate failed on code that was fine. It passed alone. A
  worktree isolates FILES, not ports: while a sweep runs anywhere, do not run a
  driver that the sweep has not yet passed, and re-run any gate that failed
  while something else was running before believing the failure.
- **A FAKE BROWSER MUST FIRE WHAT A BROWSER FIRES, AND A CHANGE TO WHAT EVERY SCREEN PASSES THROUGH RUNS THE DRIVERS
  THAT START THE WHOLE APP.** 19 Nov 2026: "the phone's Back closes Profile" shipped to the branch with a tab tap
  undone after every Profile close, because a browser sends popstate when the app itself changes address and the
  check's fake history sent it only for a Back. The screen driver closed and moved in one tick, a different path, and
  the drivers re-run were picked by screen. The full sweep found it. For the address, the phone's history or the app
  shell, run `grep -l app-boot .tour-harness/*.mjs`, every one.
- **A FAKE MUST FILL WHAT THE DATABASE FILLS.** 27 Sep 2026: the harness's
  fake inserted grocery rows with no `created_at`, which Postgres always
  sets. The list's read sorts on it, threw, fell back to "nothing", and the
  driver saw an EMPTY list while the table held every row — which reads
  exactly like the app losing a write. A default the real schema supplies is
  part of what a fake must imitate, and a read that falls back on an error
  hides the fake's gap as well as the network's.
- **A RECORD THAT GAINS A MEANING INHERITS EVERY OLD WRITER OF IT.** 27 Sep
  2026: hearts became likes, and a week-old line in the coach's swap confirm
  hearted every meal it swapped in. It had been a harmless bookkeeping write;
  the moment a heart meant "he likes this", it became the app learning
  behind his back, against his ruling, and nothing new had been written to
  cause it. Found by a review, not by any gate. **When a stored thing starts
  to mean more, grep every WRITER of it and ask whether each still says what
  he meant**, the writer half of "a new column is a change to every reader
  and writer".
- **A MESSAGE IS ONLY SHOWN IF IT IS ON SCREEN WHERE THE TAP WAS.** The same
  day: a driver found the refusal sentence in the page and passed, while the
  screenshot showed a + button that did nothing, because the sentence was in
  the sheet's banner a scroll away. A driver checking that a message exists
  is checking the DOM; the claim is that he can SEE it. Assert where it is
  and that it is inside the viewport.
- **A FAKE THAT IGNORES FILTERS CANNOT SEE A MISSING FILTER — and on a
  service key, the filter IS the privacy.** 24 Sep 2026: the reach-out smoke
  test ran the real function against a fake database that returned the same
  rows whatever the query asked, so reading on the server's calendar instead
  of the person's came back MISSED, and so would dropping the person filter
  from a read. The server reads with a key that bypasses row-level security,
  so "every read names this person" is the ONLY thing keeping one person's
  logs out of another's notification. Fixed by recording what was ASKED and
  checking that, not what came back. **Any fake standing in for a query must
  be asked what it was asked**, or everything the query decides is invisible.
- **A MUTATION HARNESS THAT REBUILDS A BUNDLE MUST REBUILD AFTER RESTORING
  TOO.** 17 Sep 2026: the browser mutation runner restored the source file in
  its `finally` and left the MUTANT bundle sitting in `.tour-harness/dist`. The
  next driver run measured the break that had just been undone — a clean tree
  failing a check it passed ten minutes earlier, with the source visibly
  correct. It reads exactly like a real regression and is worth ten minutes of
  hunting before anyone thinks of the bundle. Same family as "the harness is
  not the app", one level down: **the thing a driver measures is the last
  build, not the working tree.**
- **NEVER `git stash` A TREE A BACKGROUND JOB IS STILL WRITING — and after any
  interrupted mutation run, work out which side of the diff is the good one
  before restoring either.** 20 Sep 2026, and it came within one command of
  shipping a mutation. I stashed to measure a bundle baseline on a clean tree
  while the mutation harness was still running; its `finally` never executed,
  so the stash captured a MUTATED file and the working tree kept the restored
  one. I then read `git diff stash@{0} -- <file>` backwards — in that form the
  stash is the `-` side and the working tree is the `+` side — concluded the
  stash held the good copy, and restored the mutation over the fix.
  **What caught it was a grep whose expected count I knew**: the duration span
  must appear exactly once, and it appeared zero times. That is the 19 Sep note
  used as intended rather than relearned. Two rules: measure a baseline on a
  separate `git worktree`, which touches nothing; and when a diff decides which
  copy survives, name which side is which before acting on it.
- **A MUTATION CAN APPLY, RUN, AND STILL NOT CREATE THE DEFECT.** A third kind
  beyond "did not apply" and "crashed", and the harness cannot see it: on
  15 Sep a mutation to the walking plan's day builder read MISSED because the
  mesocycle RE-STAMPS every `plannedActivity` from `startingOutActivity(block)`
  further downstream. The file changed, every check ran, the gate was right.
  Before believing a MISSED, ask whether the value you broke is the one the
  gate reads, or whether something later writes over it.
- **A CHECK'S FIXTURE MUST BE MEASURED, NOT PLAUSIBLE.** The DST day-walk gate
  needed times where a fixed 86,400,000 ms step actually misbehaves, and which
  side of midnight that is depends on which way the clocks moved AND which way
  the walk runs. My first two fixtures looked obviously right and the old
  buggy code passed both. Run the OLD code against the candidate fixture and
  read what it produces before writing the assertion.
- **A QUOTE CLASS MUST RESPECT WHICH QUOTE OPENED THE STRING.** `[^'"`]` stops
  at the apostrophe in "That's", truncating the match. It cost two separate
  false results on 15 Sep 2026 — a reddened baseline and a safety string
  reported missing. Use `(['"`])((?:(?!\1).)*)\1`.
- **A FUNCTION OF A DATE CANNOT BE TESTED AT ONE HOUR OF THE DAY.** 6 Oct 2026:
  the plan week was counted in milliseconds from the creation instant, so one date
  had two answers depending on when it was asked, and every gate asked at noon of a
  plan made at midnight, where the two agree. The test that can see it asks every
  hour of the boundary day, for plans made at every weekday and time of day, in
  zones that change their clocks. **And a fixture that can never put the thing
  under test in the state that matters is not a fixture**: a plan made at midnight
  on a Monday cannot hold a week boundary inside one strip, so no driver could ever
  have drawn one. The harness plan gained a Thursday-evening variant, chosen as
  INPUT (when it began, which weekday week 2 trains) and nothing else.
- **WALK DATES AS DATES, NEVER AS INSTANTS.** Same day: a loop parsed `2026-03-30`
  as UTC midnight, stepped it by one LOCAL day and printed the UTC date, so across a
  clock change one date was printed twice and the last one dropped. Measured over
  two years of Monday strips: 4 of 105 in four zones, 0 in three others, which is
  exactly why nobody saw it from London. Date-string arithmetic (`addDays`) has no
  such failure. The gate keeps the OLD loop beside the new one so the fixture proves
  it binds: right in UTC, wrong in Sydney.
- **A STATELESS MUTANT OF A STATEFUL LOOP CAN STICK, AND STICKING READS AS A
  CRASH.** Also 6 Oct: the first mutant stepped a date string by an instant rule and
  reached a fixed point (the same date again, for ever), so the run died at 39 of 50
  checks. The harness correctly refused to call that a catch. A faithful mutant
  carries the same state the original did.
- **WHEN TWO SIDES SHARE A CONVENTION, CHANGE BOTH OR NEITHER, AND MEASURE BEFORE
  ASSUMING LOCAL IS BETTER.** The block date range and a set's day are both UTC;
  moving only the range to local would split a morning session in UTC+ zones. And
  `recomputeLoad`'s "today" looked like an obvious local-date fix until
  `getLastSessionSets` turned out to compare a UTC instant with a date: local is
  better west of UTC and worse east. I could not show a harm in the UTC version, so
  I reverted my change rather than keep one I could not argue for.
- New check → register it in `package.json` → mutation-test it → say in the
  report how many mutations were tried and how many were caught.
- **THE GATES TO RE-RUN ARE THE ONES THAT READ THE FILES YOU TOUCHED, AND THAT
  SET IS DERIVABLE — DERIVE IT, DO NOT RECALL IT.** 19 Sep 2026: a commit
  changed `meal-generation.ts`; I ran thirteen gates chosen by what the work
  felt like it was about, and `test:dashboard` — which reads that file — was not
  among them. It sat red at the branch head for a day and was found by the
  pre-merge sweep. `grep -rln <file> scripts/*.ts` named all twenty readers in
  one command, and every one of them ran green in a minute. **Picking the
  affected gates from memory is how a red one hides; one grep is the whole
  cost.**
- **DERIVE THE GATES FROM EVERY FILE IN THE COMMIT, NOT ONLY THE ONES NEW TO
  IT.** 20 Sep 2026, and the derivation habit worked right up to the last step.
  A commit touched six files; I had already derived and run the gate set for
  `SetGrid.tsx` earlier in the session, so when the commit added five more
  files I derived for those five and re-ran their readers. `SetGrid.tsx` had
  ALSO changed again in that same commit, and `test:bounds-and-boundaries` —
  which reads it, and which I had run green an hour before — went red and
  stayed red until the pre-merge sweep found it.
  **The derivation is per COMMIT, over `git diff --name-only`, not per "what is
  new since I last thought about this".** Having already run a file's gates is
  not a property of the file; it is a property of a version of it that no
  longer exists.
- **AND SOME GATES READ NO SOURCE FILE AT ALL, SO NO GREP WILL EVER NAME
  THEM.** 23 Sep 2026: `test:bundle` measures the BUILT app, so any change
  under `src/` is a change to what it reads, and the file-grep derivation can
  never find it. Two commits were pushed with it red that day — one kilobyte
  over a ceiling that had one kilobyte left. **Every `src/` change runs
  `test:bundle`**, and the catalogue (`exercise-db.ts`) is read by nearly every
  gate, so a catalogue change is a full sweep, not a derived set: the six
  machines shipped after 15 hand-picked gates and six more were red at the
  next sweep. **`test:no-dead-code` is the same kind**: it scans every export
  in `src/`, so a change that adds or removes an export runs it. 28 Sep 2026:
  one new exported constant left it red for a commit.
- **A CHANGE THAT FOLDS TEXT AWAY BREAKS EVERY DRIVER THAT READ THAT TEXT, AND THE FILE-GREP DERIVATION NAMES NONE OF
  THEM.** 17 Nov 2026: offers were folded behind "Details"; five drivers were taught to open it and four more
  (`verify:moved-session`, `verify:moved-edit`, `verify:rebuild-card`, `verify:meal-knock-on`) stayed red, unseen,
  through a merge to `main`, until the next full sweep. A driver names what is ON SCREEN, so the derivation is: grep
  `.tour-harness/*.mjs` for the element that changed (`proposal-card` here), and run every driver it names.
- **A MISSED MUTATION ASKS TWO QUESTIONS, AND "IS THE GUARD INERT?" IS THE SECOND.** 18 Nov 2026: a limit read as
  inert on 9,216 profiles because no check looked at what it limits; comparing what the run PRODUCED with and without
  it showed it binding on five days. First ask whether any check could see the difference; only then whether there is
  one. (It then turned out to guard one of two lists.)
- **A GATE THAT FAILS ONLY ON A FLOOR HIDES EVERY RULE THAT MOVES ABOVE IT, AND A REPORT THAT IS ALWAYS REVERTED IS
  NEVER READ.** 26 Nov 2026: `test:quality` stayed green from 15 to 25 Nov while one rule went from 0 to 520 plans and
  another from 684 to 1,613. It now prints every rule's move against the report in git and fails on a large rise.
  **And a sample of "every Nth" must not share a factor with the grid**: every 32nd plan was all beginners; 37 is not.
- **A CHECK PINNED TO WHAT A GENERATED PLAN HAPPENS TO HOLD FLIPS WHEN THE GENERATOR IMPROVES.** 26 Nov 2026: seven of
  nine sweep failures after a selection fix were checks that assumed a day held a band move, a list showed a press, or
  a kit change went one way; one flipped twice in a day. Find the subject by the property (walk the week for a day that
  holds one), or reach each branch by a wide margin, and keep the check that one exists.
- **A KNOWN, ACCEPTED DRIFT IS A DEFECT WITH A NOTE ON IT.** 18 Nov 2026: "a couple of minutes under, understood" had
  sat beside a 3-6% ceiling since September. A change elsewhere pushed more days into it and the ceiling failed; the
  cause was one line in the wrong order, and fixing it took the count to zero. When a ceiling exists to tolerate a
  residual, trace the residual before raising the ceiling.
- **`supabase/functions` IS OUTSIDE EVERY FAST CHECK, AND A FILE THAT DOES NOT PARSE READS FINE AS TEXT.** 18 Nov 2026:
  the photo build of 17 Nov left one stray "` : ''}" in the coach's instructions; `chat-gemini/index.ts` was invalid
  TypeScript from then on, was merged to `main`, and a deploy from `main` would have failed at the bundle. `tsc` covers
  `src`, the source checks read the file as text, and the derivation I ran listed `test:` gates only, so the deno smokes
  that import the file never ran until a full sweep. **A change under `supabase/functions` runs `test:functions-parse`
  (seconds) and the `verify:` smokes whose script imports that file; a derivation that lists only `test:` names is half
  a derivation.**
- **A FIX MADE IN RESPONSE TO A SWEEP IS NOT COVERED BY THAT SWEEP.** 16 Sep
  2026: yesterday's sweep found two real failures, both were fixed, and the
  sweep was reported clean without being re-run. One of those fixes — pulling a
  duplicated branch into a shared function, which a gate had ASKED for — broke a
  different gate that required the two to sit within 200 characters of each
  other. It was red at the branch head for a day. Re-run at least the gates that
  touch what the fix touched, and say which.
- **AN OFFLINE WATCH COMPILE CANNOT SEE AN UNCAUGHT EXCEPTION WITHOUT `-XDshould-stop.ifError=FLOW`.** 27 Nov 2026:
  compiled here without the androidx/Google libraries, javac stops before its exception checks, so "no new errors" was
  true and his build failed on an uncaught `JSONException`. With the flag it reports the line. Use it on every watch
  compile here, and treat the watch build on his PC as the proof.
- **`npx tsc --noEmit` COVERS `src` ONLY.** `tsconfig.json` is
  `include: ["src"]`, so nothing type-checks `scripts/`. Measured 16 Sep 2026: a
  duplicate `const` in a gate passed `tsc` clean and was caught by esbuild when
  the gate was RUN. So "typecheck clean" has never been a statement about the
  gates, and must not be reported as one — what proves a gate compiles is
  running it.
- **A BUDGET WITH HEADROOM SILENTLY SPENDS IT, and the comment goes on
  claiming the original figure.** A ceiling only speaks when it is CROSSED, so
  "this keeps ~8 kB of headroom" is a claim about the day it was written and
  nothing else. 15 Sep 2026: `test:bundle`'s re-download ceiling had been moved
  twice, each time to 8 kB above a measured value, and its note still said 8 kB
  — but the real headroom had eroded to 1 kB, so a one-kilobyte change tipped
  it and looked like the cause. It was the last straw. The app-chunk budget was
  quietly doing the same thing (918 of 920) and nobody had noticed either.
  So: when a budget is raised, record the value MEASURED THAT DAY, not the one
  inherited from the note; and when one fails, measure the baseline on a clean
  checkout before believing the change in front of you caused it. I guessed
  twice at the cause here and was wrong both times.
  **17 Sep 2026, the FOURTH occurrence, so the rule gains a second half: a
  ceiling must report its remaining room on EVERY run, not only when it is
  crossed.** The same note had gone stale again (20 kB of claimed headroom, 2
  kB real, eroded overnight by work that never touched the ceiling). Writing
  the rule down three times did not stop it, because the information simply was
  not on screen. `test:bundle` now prints a headroom line per budget; the first
  printing was the finding — all four budgets sat within 4 kB of their line and
  only the crossed one had said anything. Any check with a threshold that gets
  moved should print its margin the same way.

### What a full sweep costs, so it is neither skipped nor stumbled into

- The whole suite is roughly an hour, and almost all of that is ONE check:
  `test:quality` (the plan-quality scorer, ~22 minutes, 9,216 profiles).
  `test:audit` is about two minutes. **Everything else runs in seconds.**
- So: run the handful of affected checks while working — they are instant —
  and the full sweep once, before a merge. Run it in the background and do
  something else; do not sit and watch it.
- **NEVER RUN A FULL SWEEP AGAINST A TREE YOU ARE STILL EDITING — it measures
  no single state, and its failures cannot be attributed.** 19 Sep 2026: a
  sweep was started as the pre-merge check and then work continued for an hour
  while it ran. Of its 8 failures, three were environmental, two were gates
  already fixed before the sweep reached them, ONE was a real consequence of a
  deliberate rename — and two were browser drivers that had built their bundle
  during the ninety seconds `ExerciseRow.tsx` held a syntax error mid-edit.
  Both passed on the next run against a settled tree. **Every `verify:` driver
  builds from the working tree when it starts, so a sweep overlapping an edit
  session is sampling a different codebase per gate**, and the log gives no way
  to tell which. Start the sweep when the tree is finished and leave it alone,
  or accept that what comes back is a list of leads rather than a result.
- **AND THE LOG MUST BE ITS OWN FILE.** The same sweep appended to a path a
  previous session had already used, so `grep -c PASS` counted both runs and I
  reported 30 passed, then 95, from a log that was two runs deep. The
  scratchpad survives between sessions; a run that appends is a run whose
  numbers are unreadable. Write to a fresh, timestamped file, and read the
  count back from the run's own SWEEP START line.
- **A BROWSER DRIVER IS NOT FOUND BY GREPPING FOR THE FILE YOU CHANGED.** The
  same day, one level down from the rule above: the habit of deriving affected
  gates with `grep -rln <file> scripts/*.ts` missed every `.tour-harness/*.mjs`
  driver, because a driver names what is ON SCREEN — a testid, a label, a
  sentence — and never the source file that renders it. Renaming a row label
  from `W1` to `R1` broke `verify:warmup-rows` and the derivation could not
  have found it. **So the derivation has two halves: grep the scripts for the
  file, and run the drivers for the SCREEN.** A change nobody can see needs
  only the first.
- **A KILLED SWEEP'S LOG IS INDISTINGUISHABLE FROM A RUNNING ONE. Check the
  PROCESS, not the file.** 15 Sep 2026: I reported a full sweep as "27 of 234
  done" against freshly merged code while nothing was running — the log
  belonged to a sweep I had killed hours earlier. A sweep only writes its
  "SWEEP DONE" line at the end, so a log that stops early looks exactly like
  one still being written, and the partial PASS lines read as progress. A
  watcher that waits for the finish line therefore waits forever and reports
  nothing wrong. One `ps` settles it. Any background wait on a sweep must
  check the process is alive on every poll and say so when it is not.
  This is the "a crash reads as a pass" rule one level up: there, zero
  failures looked like success; here, a dead run looked like a live one.
  **AND THE PROCESS CHECK ITSELF CAN BE WRONG, IN THE OTHER DIRECTION.** 18 Sep
  2026: a watcher reported "PROCESSES GONE — the run died" while the sweep was
  sitting at 99.7% CPU with three of four shards already written. The cause was
  one character: `pgrep -f "quality-score\|run-audit"` — pgrep takes an ERE,
  where alternation is `|` and `\|` is a literal backslash, so the pattern
  matched nothing and "no match" was read as "no process". It failed safe this
  time, but a false death report is still a false report, and the next one
  could be a false green. **Before believing a watcher, prove its own detector
  finds the thing while it is definitely running** — the same "prove the
  detector on something that should fail" habit the gates already use.
  **And prove it does not find ITSELF**: 24 Sep 2026, a watcher's `pgrep -f`
  pattern appeared in the watcher's own command line, so it would have seen a
  live process for ever. `pgrep -f "[t]imeout 600 npm"` matches the sweep and
  not the line that contains it.
- **THREE checks ALWAYS fail in a cloud session and are not your problem:**
  `test:meal-quality`, `test:schema-parity` and `verify:rls`. All three need a
  live database this machine cannot reach. Report them as environmental rather
  than investigating them from scratch every session.
  CORRECTED 20 Sep 2026, measured: this said each prints the same cause
  verbatim, *"Host not in allowlist: …supabase.co"*. Two do. `test:schema-parity`
  does NOT — it prints *"Failed to link to TEST (…). Nothing was run against
  it."* So a reader following this line's own instruction (read the output for
  the allowlist sentence) would not find it, and could reasonably conclude the
  failure was real. Both wordings are the honest "I proved nothing" shape; what
  was wrong was claiming they are the same string.
  AND AGAIN 24 Sep 2026: in a session with NO Supabase variables set at all,
  neither prints the allowlist sentence. `test:meal-quality` says
  *"VITE_SUPABASE_URL / VITE_SUPABASE_ANON_KEY must be set"* and `verify:rls`
  says *"No database to read, and no key given."* Same cause, a third and
  fourth wording — so read each output for ANY "I could not reach it"
  sentence, not for one string.
  CORRECTED 17 Sep 2026, measured: this line said TWO for weeks and named only
  the first pair. `verify:rls` has the same cause and was simply never in a
  reported sweep here. **The shape is the one this file keeps relearning: a
  count written once goes stale silently, because nothing re-derives it.** The
  honest way to confirm the set is to read each failure's own output for the
  allowlist sentence, not to tick names off this list — a real failure could
  hide behind a name that happens to be on it.
  `verify:rls` is worth knowing about for a second reason: it refuses to pass
  on an unreachable database and says so — *"INCONCLUSIVE… this run proves
  nothing. Nothing here says your data is safe, and nothing here says it is
  exposed."* It used to print PASSED over 28 failed connections. That is the
  model for every check that can lose its subject.
- The sweep REWRITES `audit-report.txt`, `quality-report.txt` and
  `differentiation-audit-report.txt`. Revert those three before committing
  unless the change is genuinely about them.

## Where things are

Orientation, so a session does not spend its first half hour rediscovering the
same six files. Sizes are why it matters: these are not files to read whole.

- `src/lib/exercise-plan.ts` (~7k lines) — plan generation. Equipment tiers
  (`EQUIPMENT_SETS`, `isEquipmentAllowed`), the constrained pool, load ceilings,
  session sizing. The heart of the app.
- `src/lib/exercise-db.ts` (~5k lines) — the exercise catalogue itself, one
  object per movement.
- `src/lib/load-prescription.ts` (~2k) — how much weight is prescribed, and
  every clamp on it. Safety-adjacent: plan before building.
- `src/lib/onboarding-slots.ts` (~1.2k) — every setup question, its options and
  its user-facing wording, plus `assembleProfile`, the ONE place answers become
  a profile.
- `supabase/functions/chat-gemini/index.ts` (~3.4k) — the coach: tool
  declarations, one handler per tool, the rulebook (`COACH_RULES`, one constant, nothing per-person in it, so it
  caches) and, in the handler, `turnFacts` (the app's facts for the turn, sent with his message). Request shape and the
  cache: `coach-request.ts`; "More detail": `more-detail.ts`. `_shared/` holds what the four functions
  agree on; `tool-reply.ts` is the second pass that gives the coach its voice.
- `src/components/ChatAssistant.tsx` (~4.6k) — the client half of the coach:
  proposal cards, confirm and undo.
- `src/App.tsx` (~2.7k) — profile load and restore, and the onboarding INSERT.
  That insert is column-by-column: a new profile column MUST be named there or
  it is written once and never read back.
- `BACKLOG.md` — newest first, the record of what was found and decided.
  `VISION.md` — the product bar. `docs/plans/` — one file per non-trivial build.
- **THE LIVE APP IS `personal-tr-a-iner-claude-yco8.vercel.app`, NOT `personal-tr-a-iner-claude.vercel.app`.** The
  second is a Vercel project with no environment variables: every build of it says "I couldn't sign you in ·
  supabaseUrl is required". The connected Vercel account sees only that empty project, so `list_project_domains`
  names the wrong address. Given to Ashley wrongly twice (8 Oct and 13 Nov 2026). Never quote the app's address from
  a lookup; quote this line.
- The app's coach runs on **Gemini** (`_shared/gemini.ts` names the model), not
  on Claude. Do not confuse the model writing the code with the model in the app.

## What "finished" means here

Not done until all of it is true. A piece of work that stops early is worse
than one not started, because it looks finished in the log.

0. **The CSCS review above has been done on anything that changes a
   prescription, and its answers are in the report.** It is first because it is
   the one step that asks whether the change is right for the person training,
   rather than whether the code is right.
1. The affected checks pass, and any NEW check has been mutation-tested.
2. `npx tsc --noEmit` is clean, and a full sweep has run before a merge.
3. Anything visible has been driven in a real browser at phone size — a
   screenshot read, not a build that succeeded.
4. BACKLOG.md has an entry: what was wrong, what changed, what was decided by
   whom, what was verified and what was not.
5. Committed, and pushed to the working branch.
6. The report says which deploys it needs — frontend on merge, and each edge
   function by name — and what was proven LIVE versus proven by test.
7. Anything left undone is named, not omitted.

## Safety-adjacent work

- Dietary enforcement, injury filtering, and load prescription always get a plan before a build, even when the fix looks obvious.
- **A rule that distrusts the model will sometimes block something legitimate.
  The answer is a better SOURCE, not a weaker rule.** 15 Sep 2026: the 14 Sep
  rule "never write an exercise the user did not name" also blocked every
  correction, because "actually it was 60kg" names no lift and never can. The
  fix was not to relax the rule for corrections — it was to take the name from
  the app's OWN log instead of the model's word, which keeps the rule intact
  and makes the branch unable to cause the harm it guards against. When a
  safety rule closes a path it was not aimed at, look for the fact the app
  already holds.
- **Pain is triaged before it is acted on, everywhere it is reported.** Ashley's
  ruling, 15 Sep 2026, from three options: ask which kind, then act. A niggle
  eases that area off for a few days and reverts on its own; something that has
  been there a while goes on the injuries list so every future plan avoids it;
  **sharp, one-sided or worsening names a professional and changes nothing —
  not the plan, not the record.** He rejected acting today-only and recording
  nothing ("the app never learns"), and treating every ache as an injury ("one
  sore session rewrites the block").
  This is a rule about the APP, not about one screen: any surface that lets
  somebody say something hurts asks the same three, and the third answer is
  never a plan change. Held in `src/lib/edit-reason.ts` (`HURT_KINDS`,
  `RED_FLAG_ADVICE`), driven by `verify:hurts`. The coach already held the same
  line in its tool descriptions; whether it OBEYS is model behaviour and stays
  asserted until the coach exam runs.
- **A branch that must never change anything is checked on both halves.** What
  it SAYS and what the screen shows afterwards — because a build that printed
  the right sentence and quietly rebuilt the week passes either check alone.

## Reporting

- Report the verified state, not that a command exited 0. Say what was proven live versus proven by construction or by test.
- Browser-harness clicks: verified working 11 Aug 2026 (field focus, typing, and two state-changing clicks all registered correctly). History: this harness failed to register synthetic clicks for an extended prior period, the cause was never root-caused, and the recovery is unexplained. Treat "working" as the current observed state, not a permanent fix — if clicks stop registering again, re-test before concluding anything, rather than assuming either "still broken" or "still fixed."
- **A FAILING CHECK'S NAME IS NOT ITS FINDING.** It says a property does not
  hold; it does not say which way it broke. 15 Sep 2026 I reported "a
  correction adds sets instead of replacing them" off a check called "the wrong
  sets are REPLACED, not added to" — nothing was being written at all, and the
  observed values printed on the same line said so. Read the values, not the
  label.
- **A WRITTEN FINDING IS A LEAD, NOT A FACT. Re-measure before fixing from it.** BACKLOG said `verify:tap-targets` failed on Home with "2 of 87 controls under 44px". Re-run 9 Sep 2026: 5 of 87, across three tabs, only one of them on Home — the "28px numeric input" was on Exercise. Fixing from the note would have fixed the wrong screen and left three real ones. When a note turns out wrong, correct it where it sits AND say so in the new entry; a stale line that nobody contradicts gets believed twice.
- If a metric's scale, denominator, or threshold changes, say so — prior numbers stop being comparable.
- If you retract or correct an earlier claim, say how you reached the wrong one — which file you read, what you skimmed, what you assumed. The correction is worth more than the retraction: it tells us whether the same error shape is sitting in other conclusions.

## MCP tools

- Docs: before writing code against Supabase, Gemini, React, Vite or any npm package, fetch current docs with Context7 (resolve-library-id, then get-library-docs). Never rely on memory for API shapes.
- Database: use the supabase-test MCP for schema questions and read-only data checks instead of asking Ashley to run SQL. Say which project you queried. Never request write access through MCP; schema changes go through migrations and db:push-both as before.
- Testing: after any UI or flow change, verify it in the browser with the Playwright MCP against the Vercel preview URL before reporting done. Screenshot the result. If a screen looks wrong, read the console with Chrome DevTools MCP before hypothesising a cause.
- Deploys: when a deploy fails or the live app misbehaves, read Vercel build and runtime logs via the Vercel MCP first.
- Errors: when Sentry is connected, check it for matching issues before guessing at a production bug.
- Report which MCP tools you used and what they returned; do not infer from memory what a tool could have told you.
