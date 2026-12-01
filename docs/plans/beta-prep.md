# Private beta prep: a new person's first day (Builder B1, 1 Dec 2026)

His ruling of 1 Dec 2026, "Private beta prep": before 5-10 friends are invited, the path a NEW person walks must be
good. This file is the audit (phase 1) and the fix list (phase 2).

## How it was walked

`node .tour-harness/beta-walk.mjs` (an audit walker, not a gate) boots the WHOLE app as a phone that has never seen it
(`app-boot.html?fresh`: App.tsx's own start, the fake database), and walks one persona from the welcome page through
setup, Generate My Plan, the whole tour, Home, the first Exercise day (start, log every set the run button offers,
answer "How was set 1?", Finish anyway, rate the session), Nutrition day 1 (open a meal, swap it, tick it eaten) and the
first coach chat ("What should I do today?"). Every screen is screenshotted at 390x844 and was read.

Four personas, all `PERSONA=` values in the walker:

| persona | who | setup answers that matter |
|---|---|---|
| `beginner` | Jo, 33, man, 92 kg, sedentary | fat loss, beginner, full gym, Tue/Thu/Sat, 45-60 min |
| `dumbbell` | Priya, 37, woman, 63 kg | muscle growth, **experienced**, minimalist with only dumbbells + flat bench ticked, Mon/Tue/Thu/Sat |
| `senior` | Margaret, 65, woman, 71 kg | functional, beginner, full gym, knees, Tue/Thu/Sat, 30-45 min |
| `pregnant` | Sophie, 32, woman, 66 kg | functional, some experience, full gym, **Pregnant** ticked, Mon/Wed/Fri (first open is a rest day) |

**What a harness walk cannot tell you.** The setup coach is a stand-in that asks the next open question (no model is
reachable from a cloud session), so the coach's own wording in setup is not audited. Meals come from the app's own
library (the `generate-meals` model call answers nothing here), so a real new person's wait for meals is unmeasured.
The training coach is unreachable on purpose, which is the "coach is down" case. No service worker runs in the harness,
so "no signal" is covered by the existing `verify:gym-offline` and `verify:app-boot`, not by this walk. The real
date is the app's today for a new profile (1 Dec 2026, a Tuesday).

**One early "finding" was the harness:** chin-ups for the dumbbell persona (the walker un-ticked the pre-ticked
dumbbells). **And one I first wrote off as the harness was real**, recorded because the wrong call is the useful part:
the first run used the machine's calendar for the new person (1 Dec) while the fake database stamped the profile with
its fixed date (16 Sep), so a day-1 "leftovers" lunch looked like a clock mismatch. With both on one date
(`app-boot.html?fresh&anchor-new`), it was still there, and so was "Protein is behind — 147g to go" at noon on sign-up
day: finding #0 below.

## What works (verified on screen, all four personas)

- Welcome page in ~0.4 s, Get started straight into setup.
- Setup: 13-15 questions, one a screen, every card answered by tap, the summary reads back every answer, Generate My
  Plan builds in 1.4-2.4 s. No page errors in any run.
- The tour: all 22 stops complete with real taps, including the gated "log a set" stop, on a training day and on a
  rest day (the rest day puts up the next session as practice, as designed).
- First workout: Start, the run button logs warm-ups and working sets, "How was set 1?" moves the next set, Finish
  anyway names what is left, the summary counts sets and volume and asks 1-10.
- Nutrition: the day's meals on target, a swap with Undo, the eaten tick with Undo.
- The coach's welcome message names day one's session.

## Findings, ranked

Severity: **blocks** (stops a new person), **confuses** (wrong number, dead end or missing explanation), **polish**.
Screenshots are in the session scratchpad (`beta/<persona>/NN-*.png`); paths are given by persona and step name.

| # | sev | what a new person sees | where | owner |
|---|---|---|---|---|
| 0 | confuses | **FIXED.** Straight after setup the profile the app keeps had no sign-up date (the save asked the database for the id only), so every first-day rule read "not today" until the app was reopened: day 1's lunch was "LEFTOVERS" of a dinner nobody cooked, and Nutrition said "Protein is behind — 147g to go" at noon on sign-up day | `beta2/beginner/63-nutrition-open` | mechanical; `verify:first-day` |
| 1 | confuses | **First-week weights far too light for anyone past beginner**: an EXPERIENCED woman (2+ years) gets 2 kg curls and kickbacks, 4 kg shoulder press, 6 kg rows and floor press; a 65-year-old beginner a 4 kg kettlebell deadlift and 2 kg presses. The file's own history names "2 kg curls" as the defect it fixed. Cause found: the testing week multiplies the estimate by 0.50 for an experienced lifter (0.55 beginner), on top of an estimate that is already the cautious one | `dumbbell/47-exercise-full`, `senior/*exercise-summary` | CSCS, mine; load prescription, so plan before build |
| 2 | confuses | **A pregnant woman's brand-new meal plan holds about 5 portions of oily fish, and the first thing Nutrition says is to swap one or two herself** (NHS: 2 a week). His 15 Nov ruling is "counted and said, never banned", so this is behaving as ruled; the question is whether a NEW plan should be built under the limit | `pregnant/*nutrition-open` | **his question** |
| 3 | confuses | **No way to delete the account itself.** Profile's "Delete everything" removes the plan and logs but leaves the sign-in (the email) behind, so a friend who wants out cannot fully leave; the app stores can require this. Needs a server-side step (a function with the service key) | Profile, Your data | **his question** + a deploy |
| 4 | confuses | **A lift with no printed weight asks a beginner to "type the weight" with no hint** (Landmine Rotation: boxes read "enter kg", run button "Set 1 · Landmine Rotation: type the weight") | `beginner/*exercise-midway` | mechanical + CSCS (what to suggest) |
| 5 | confuses | **"Add a drop · 25kg" on a beginner's first ever working set, in the testing week.** A drop set is an intensity technique; a beginner finding their weight should not be offered one | `beginner/*exercise-ask-*` | CSCS, mine |
| 6 | confuses | **"One set left."** in the coach line after the first set of a two-set warm-up drill, under a session of 18 sets: reads as the session | `beginner/*exercise-log-0` | mechanical (wording names the exercise) |
| 7 | confuses | **Coach down: the first answer a new person gets is "Something went wrong on my side. Response failed — tap to retry"**, and "What should I do today?" is a question the app can answer itself (it knows today's session). Nothing says the rest of the app still works | `*/chat-reply` | screen wording mechanical; an app-side answer is his (what the app may say) |
| 8 | polish | Setup's progress counter changes its total mid-way ("1 of 14" then "4 of 15") | `*/setup-*` | mechanical |
| 9 | polish | The birthday/height/weight card shows grey example numbers (178 cm, 87 kg) that read as already filled in | `*/setup-age` | mechanical |
| 10 | polish | The diet screen opens scrolled, so its question is cut off under the header ("…need to know about?") | `*/setup-dietaryPreferences` | mechanical |
| 11 | check | Sedentary 92 kg beginner, week 1: a 10-minute **Hard** rowing finisher (6 × 20 s) after a ~60-minute session | `beginner/*exercise-midway` | CSCS, mine: measure against the beginner conditioning dose first |
| 12 | check | Pregnant, some experience: kettlebell swings (10 kg × 5) as Monday's primer | plan read | CSCS, mine: against `pregnancy-rules.ts` |
| (a) | known | A saved plan keeps a dumbbell press after the lateral raises until that day is edited or rebuilt | BACKLOG 30 Nov | mine |
| (b) | known | The full-program view shows the standard estimate for a never-logged lift where today's card shows the related-lift price | BACKLOG 30 Nov | mine |

Not findings, measured: setup asks no heaviest-dumbbell question (his ruling, never asked; Exercise asks it on the
day, seen); a new person's first open on a non-training day reads "Rest day" with tomorrow's session named; the coach
waits up to 45 s before the error (a "still thinking" line would help, polish).

## Recommended fix order

1. #1 light first-week weights (plan first: trace, measure the grid, then change the testing-week multiplier or its
   floor; safety-adjacent).
2. #4 a hint for an unpriced loaded lift; #5 no drop offer in a beginner's testing week; #6 the "one set left" wording.
3. #7 the coach-down screen wording (say the plan and logging still work); an app-side answer only if he says yes.
4. #8-#10 setup polish.
5. (a) re-order a saved plan's day on open; (b) the program view and today's card agree.
6. #11, #12: measure, then fix or record why not.
7. #2, #3: his answers.

## Plan for #1, the light first-week weights (CSCS, mine; load prescription, so planned before built)

TRACED (engine-tracer, numbers reproduced by calling `prescribeLoad`): four factors multiply. The week-1 target is
already easy (RPE 5-6 at 11-15 reps, about 0.89 of the 10-rep RPE 8 reference); the testing week then multiplies by
0.50 (experienced) or 0.55 (beginner); a dumbbell pair is halved per hand; and rounding to the nearest 2 kg takes
2.36 to 2. Without the testing-week factor the same slots read curls 4, shoulder press 8, KB deadlift 8. Two knock-ons:
a 2 kg answer takes three or four "Easy" taps (+2 kg each) to reach a real weight, more than a 3-set lift offers; and
week 2 then repeats week 1 because a 2 kg step is over 12% of a light dumbbell, which switches the weekly ramp off.

WHY THE FACTOR EXISTS, and must stay where it bites: an advanced man's deadlift prices at 142.5 kg for 12 easy reps
without it, 65 kg with it. An overclaimed level costs most on a heavy barbell lift.

PROPOSED, each measured on the grid before and after (week-1 per-hand loads at the 2 kg floor; the testing-week and
load gates: `calibration-search`, `testing-week-both-ways`, `load-ceilings`, `primer-load`, `quality`):
1. Keep the factor for barbell, machine and cable work. For a dumbbell pair or a single bell, the testing-week figure
   is never below three quarters of the undiscounted estimate (one probe step under it), because the absolute risk of
   an overclaimed curl is a few kilos and the cost of a 2 kg probe is a wasted testing week.
2. Week 2 of a lift that is still unverified (nothing logged in the testing week) is priced from the undiscounted
   estimate, not frozen at the probe.
3. Not changed: the probe steps, the rounding, the standards table (a coaching judgement to review on its own).
CSCS review of the proposal: (1) training effect: a first set near the intended RPE 5-6 instead of about RPE 2;
(2) takes away: some margin on a person who overstates their level, at dumbbell weights only; (3) fundamentals:
overload and the testing week's purpose restored; (4) no floor or ceiling redefined, the kit and table ceilings still
bind; (5) in scope.

### #1 as built (1 Dec 2026)

- BUILT: change 1. A dumbbell pair or a single bell takes at least 0.75 of the estimate in the testing week; barbell,
  machine and cable keep the tier factor. `measure:testing-week-floor` (144 plans, 1,106 hand-held slots): at the
  2 kg floor 161 (14.6%) -> 48 (4.3%), median 6 -> 8 kg. Her curls 2 -> 4 kg, press 4 -> 6, row 6 -> 10; the 65-year-old's
  kettlebell deadlift 4 -> 6; an advanced deadlift unchanged at 65 kg.
- FOUND ON THE WAY AND FIXED: a lift swapped in for the whole block stepped week 2 from the weight it was first priced
  at, while the day's passes had lowered week 1's row; Single-Arm Dumbbell Bench Press printed 14 then 18 kg. Week 2
  now steps from the weight week 1 shows (`test:block-swap-reach`, which found it).
- NOT BUILT: change 2 (week 2 of an unlogged testing week). Tried and taken out: it moved four other gates' subjects
  (reps walking, hold labels, the rep ceiling's sample), more than its worth while a logged testing week already resets
  week 2 on the day. An unlogged testing week still repeats in week 2.

## #1 REVISED, after the lead's objection (1 Dec 2026) — NOT BUILT beyond commit 8c04074, awaiting the lead

The lead's objection, which I accept: a testing week whose first set is half the estimate is a warm-up, not a test;
Ashley's own session (an experienced man) had three lifts far too light. CSCS basis: a testing set should be one the
person can clearly do for the reps at about RPE 6-7, then the in-session answers find the real number. The danger the
discount guarded (an overclaimed level on a heavy bar) is better handled by the warm-up ramp before the set and the
"How was set 1?" answer after it than by halving everybody.

### Measured: today's testing-week price against the undiscounted estimate (`prescribeLoad`, week 1's reps)

| person | lift (reps) | testing week now | undiscounted RPE 5-6 | undiscounted RPE 6-7 |
|---|---|---|---|---|
| man 85 kg, intermediate | back squat (11-13) | 42.5 | 85 | 85 |
| | bench press | 27.5 | 55 | 57.5 |
| | deadlift | 55 | 112.5 | 115 |
| | barbell row | 27.5 | 55 | 57.5 |
| | overhead press | 20 | 37.5 | 37.5 |
| | dumbbell curl (10-15, per hand) | 8 | 10 | 10 |
| man 85 kg, advanced | back squat | 50 | 112.5 | 115 |
| | bench press | 37.5 | 85 | 85 |
| | deadlift | 62.5 | 140 | 142.5 |
| | barbell row | 32.5 | 70 | 72.5 |
| | overhead press | 22.5 | 50 | 52.5 |
| | dumbbell curl | 12 | 16 | 16 |
| woman 63 kg, intermediate | squat / bench / deadlift / row / OHP / curl | 20 / 20 / 27.5 / 20 / 20 / 4 | 42.5 / 25 / 55 / 25 / 20 / 4 | 42.5 / 25 / 57.5 / 25 / 20 / 4 |
| woman 63 kg, advanced | same order | 27.5 / 20 / 32.5 / 20 / 20 / 6 | 62.5 / 35 / 72.5 / 32.5 / 22.5 / 6 | 62.5 / 35 / 75 / 35 / 22.5 / 6 |

(The woman's bench, row and OHP sit at the 20 kg empty bar either way; "now" already includes 8c04074's hand-held
floor, which is why the curl columns are close.) RPE 6-7 is within one plate step of RPE 5-6 at these reps, so "start
near the RPE 6-7 load" means a factor near 1 on the estimate; the only margin needed is for the estimate itself being
wrong.

### Proposed rule
1. Testing-week factor by experience, every implement: beginner 0.55 (as now, his "as now"), novice 0.70,
   intermediate 0.85, advanced 0.85; the hand-held floor of 0.75 stays for beginners. After, man 85 kg intermediate:
   squat 72.5, bench 47.5, deadlift 95, row 47.5, OHP 32.5; advanced: squat 95, bench 72.5, deadlift 120, row 60,
   OHP 42.5 (worked out as 0.85 x the undiscounted RPE 5-6 figure, rounded to the plate step; to be measured on the grid
   before building). Why not 1.0: the standards table is a population estimate and an overclaim is unverified; 0.85 is
   one to two plate steps of room, which the "How was set 1?" answer recovers in one tap.
2. In-session: today, an "Easy" answer moves the next set +10% or one step; the set nudge (3+ reps over the range)
   is off in the testing week. His rows show the cost: 18 kg printed, he chose 20 x 9 then 22 x 9 and it was still
   easy, because "Easy" is read as RPE 5 and the rule moves one step. Proposal: in the testing week, "Easy" on a set
   at or over the bottom of the range moves the next set by the outgrown rule (to the top of the range at RPE 7,
   at most 20% over the set just done), and the set nudge applies too. To be measured with the same probe ladder the
   tracer ran (2 -> 4 -> 6 -> 8 -> 10 for a 2 kg start; 18 -> 20 -> 22 for his rows).
3. A ballistic warm-up move he has never logged (kettlebell swing, clean, snatch): today it carries the full easy
   estimate (24 Nov ruling, "never halved"), which for an 85 kg advanced man is 32 kg. Proposed: about 0.65 of that,
   rounded DOWN to a real kettlebell size (8, 12, 16, 20, 24, 28, 32 kg): 32 -> 20 kg for him, 26 -> 16 for an
   intermediate man, 14 -> 8 for an intermediate woman. Once he has logged a swing, his log prices it. The label
   "Light — movement prep" then matches the number. It does not touch his 24 Nov floor case (an 8 kg swing for him is
   still lighter than this).

### His three live cases, and what I could not reproduce
- Dumbbell rows 18 kg x 9-11 (RPE 6-7): with no known profile figures, an 85 kg intermediate man's testing price is
  22, advanced 28, so 18 implies a lighter body figure or a non-testing week. Related-lift pricing covers rows, but
  only from a logged barbell row or another row of the same angle in the last 8 weeks, and never on a lift he has
  already logged; I cannot see whether he had one.
- Dumbbell leg curl 32 kg x 15: the generator prices it at 14-18 kg for an 85 kg man (a third of the machine). 32 is
  not reproducible from the generator; the likeliest sources are a swap from the machine leg curl carrying the
  machine's number (the swap-pricing bug fixed in 8c04074 is one such path) or a testing-week write from a logged
  machine curl. Needs his plan rows: a select-only read on his machine (prompt below).
- The 32 kg swing: reproduced exactly (85 kg advanced man; the primer price is the full easy estimate).

Prompt for his machine (read-only, production):
```
In the PersonalTrAIner repo, read-only against PRODUCTION (select only, change nothing): for Ashley's profile, print the
current mesocycle week's rows for "Dumbbell Leg Curl" and "Dumbbell Rows" and "Kettlebell Swings" with suggested_load_kg,
reps, load_source, load_hold, swapped_for, calibration_anchored_kg, weight_set_by_user, and the week number and
is_deload; and his profile's weight_kg, training_experience, gender, max_dumbbell_kg; and any exercise_set_logs in the
last 8 weeks for barbell rows, any row, and any leg curl (date, name, weight, reps). Paste the output back to the cloud
session. Done = those rows printed; nothing written.
```

## Play closed test (the beta IS Google Play's closed test; his scope, 1 Dec 2026)

Google's rule for a new personal developer account: before production, a closed test with **at least 12 testers opted
in for 14 days in a row**. So the 5-10 friends are not enough on their own: 12 or more must join and stay.

### What I could and could not check here
- NOT RUN: the Android build itself. This cloud session has no Android SDK, emulator or phone, so sign-up and sign-in
  inside the app, the first open with no signal, and the health permissions asked only on tap were NOT walked natively.
  The checks for his machine are the prompt at the end of this section.
- READ (source): the Android manifest declares exactly what the app reads, and every unused health permission is removed
  (`tools:node="remove"`; held by `test:phone-app`). Phone-only code loads only in the phone app. The health reads are
  asked from a Profile switch, never at open (`verify:health-steps` and siblings).
- The web-app address appears once, as a FALLBACK for the sign-in link's return address when the page has no origin
  (`auth.ts` `LIVE_APP_ADDRESS`); inside the Android app the origin is the app's own, so a tester is never sent to the
  website. To confirm on a device: the email-change and password links (they open in the browser by design).

### The tester's steps, in plain words
1. Join the test with the link Ashley sends (it opens a Google Play page; tap "Become a tester").
2. Install Personal TrAIner from the Play Store on your Android phone (the link on that page, or search the Play Store
   once you have joined).
3. Open it and set up your plan (about three minutes), then use it as you would: train, log, eat, ask the coach.
4. Stay in the test for at least 14 days in a row and do not uninstall the app; that is what lets the app go public.
5. Tell us what is wrong from inside the app (below).

### The welcome message he can send (draft; wording is his)
> Thanks for testing Personal TrAIner. 1) Tap this link and "Become a tester": <opt-in link>. 2) Install the app from the
> Play Store. 3) Set up your plan and use it for real: train with it, log your meals, ask the coach anything.
> Please keep the app installed and stay in the test for at least 14 days: Google needs 12 testers for 14 days in a row.
> Found something wrong? Tap the bug icon (top of any screen), or "Report a problem" on an exercise's ⋮ menu, or the flag
> on a meal or on any coach reply. If you're happy to, switch on Profile > Help test the app: it records what you tap
> (never passwords or emails) so I can see exactly what went wrong. You can switch it off any time.
> If you have a Galaxy or other Wear OS watch, the app has a watch app too: <watch paragraph, see "The watch" below>.

### Play Console checklist (his machine; the console is his)
- [ ] App created with the id `uk.co.personaltrainerapp` (permanent).
- [ ] A release in **Testing > Closed testing**, with **versionCode raised** for every upload (the repo is at
      versionCode 2 / 1.1; the watch app at 1001).
- [ ] Testers: a list of emails or a Google Group; **12 or more** opted in, kept for **14 days** without a gap.
- [ ] **Data safety form updated to what the app collects TODAY** (docs/store/listing.md is out of date: it says steps
      only). Add: Health and fitness (steps, distance, active calories, heart rate, resting heart rate, exercise
      sessions and sleep, each read only when switched on in Profile; sleep is not stored); **Location: precise** (a walk
      or run's route from the watch's GPS, kept with the walk, his to delete); **App activity: app interactions** and
      **App info and performance: crash logs and diagnostics** (the tester recording, only for those who switch it on,
      kept 90 days, reports 1 year); **Photos**: read once for the coach and not stored (say so; Google may not count it
      as collected); Messages (the coach chat); Email (optional). Shared: none (Gemini, Resend as service providers).
- [ ] **Health Connect declaration** updated the same way: READ_STEPS, READ_DISTANCE, READ_ACTIVE_CALORIES_BURNED,
      READ_HEART_RATE, READ_RESTING_HEART_RATE, READ_EXERCISE, READ_SLEEP (each with its reason; listing.md has steps).
- [ ] **Account deletion**: in the app (Profile > Your data > Delete everything, which from migration 20261201120000
      deletes the sign-in too), AND a **web URL** for the form: the privacy page's "Delete your account" section
      (`/privacy.html#delete-account`). The migration must be applied before the release goes to testers.
- [ ] Privacy policy URL: https://personal-tr-a-iner-claude-yco8.vercel.app/privacy.html
- [ ] Sign-in for Google's review: none needed (the app makes an account on first open); say so in the review notes.
- [ ] Target audience: 16 and over (the app stops anyone younger at setup, his 26 Nov ruling); not designed for children.
- [ ] AI-generated content: the coach's replies are AI; each has an in-app report flag (already in listing.md).

### What could fail review or break for a tester who installed from Play
1. **Data safety and Health Connect answers out of date** (above): the commonest rejection; fix before uploading.
2. **Account deletion**: built (this branch), live only once the migration is applied; until then the button says it
   is not switched on and deletes nothing. A web deletion URL is required in the form.
3. **Location on the watch** (`ACCESS_FINE_LOCATION`, foreground location service for the route): needs the location
   declaration in the Console and a prominent in-app reason before the system prompt (the route is asked on tap; to
   confirm on a device that the reason shows first).
4. **Bluetooth (heart rate strap)** on Android 12+ is `neverForLocation`; the location permission is capped at Android
   11 for the old scan rule. Fine as declared.
5. Age gate: 16+ (setup stops younger). OK.
6. No unused permissions found in the phone manifest.

### Prompt for his machine (Android checks the cloud cannot run)
```
In the PersonalTrAIner repo on Windows (PowerShell), on branch main after the lead merges the beta-prep work:
WHY: the private beta is Google Play's closed test, so the Android app is what testers use. These checks need a real
Android phone (or an emulator with Play services) and cannot run in the cloud.
1. npm ci; npm run test:phone-app; npm run phone:sync; build and install the debug app on the phone (as in Prompt 1).
2. Uninstall any earlier copy first, so it opens as a brand-new person. Walk: the welcome page, Get started, the whole
   setup, Generate My Plan, the tour to the end. Report anything that looks wrong, with a screenshot.
3. Sign-up/sign-in INSIDE the app: Profile > Account, save an email; confirm the email's link returns to the app (not a
   browser tab left on the website). Then Sign out of this phone, and "I already have an account" to sign back in.
4. No signal on first open: put the phone in aeroplane mode, force-stop the app, open it. Report what shows.
5. Health permissions asked only on tap: confirm NO permission prompt appears at open or during setup; then Profile >
   Steps from your phone: the Health Connect sheet appears only then.
6. Delete account (once migration 20261201120000 is on the TEST project): Profile > Your data > Delete everything,
   type delete; confirm the app returns to the welcome page and the email can no longer sign in.
Done = a short report per step, with screenshots of anything wrong. Nothing is uploaded or published.
```

### #1 as built, after the lead's approval (1 Dec 2026)
- Testing-week factor: beginner 0.55, novice 0.70, intermediate 0.85, advanced 0.85, every implement. 8c04074's
  hand-held 0.75 floor is gone (superseded); its whole-block swap fix stays. Kit ceilings, pregnancy holds, the 60+ and
  health-condition rules are untouched (they act after the estimate). An 85 kg intermediate man's testing deadlift
  55 -> 95 kg; advanced 62.5 -> 120.
- "Easy" in the testing week, on a set at or past the bottom of the range: the set's reps plus 5 (Easy = 5+ left) give an
  estimate, the next set aims at the top of the range with 3 left, rounded down to a step, at most 20% over the set just
  done, never less than the old step. Inside the range the math lands where the old +10% did (his 20 x 9 easy rows:
  the next set is 22 either way); a set well past the range now moves further (a 60 kg barbell row x 16 on a 9-11 range: 65 -> 67.5).
- **His 23 Nov "1" ruling's exclusion becomes**: "not in a testing week" -> "in a testing week, UP only": a set 3+ reps
  over the range moves the next set up as on any other week (the box that waited on "How was set N?" is filled);
  never down there (coming down is the answer's and the week's both-ways rule's). Deloads, the first session back and
  ramped prescriptions stay excluded.
- A warm-up swing: 0.65 of its easy estimate, rounded DOWN to a real bell (6, 8, 10, 12, 14, 16, 20, 24, 28, 32...),
  never over the estimate. His case 32 -> 20 kg (the 24 Nov "8 kg was way too light" case stays well clear); an
  intermediate man 16, an intermediate woman 8, a beginner woman 6. Label unchanged: "Light — movement prep".
- The 32 kg dumbbell leg curl: NOT reproduced and NOT changed. Every generator and swap route applies the one-third
  price (`price_fraction` 0.33, inside `prescribeLoad`), and every carried number (slot inheritance, the unverified
  ramp) is capped by the lift's own estimate. Leading guesses: a testing-week anchor or a "just today" swap that
  carried a logged machine-curl weight. Needs his rows: the read-only prompt above.

CSCS review of what was built: (1) training effect: the testing week's first set is near the intended RPE 6-7, so it
tests rather than warms up, and a set clearly past the range moves the next one within the session; (2) takes away:
margin for an overclaimed level (an advanced deadlift now starts at 120 x 12 rather than 62.5), recovered by the warm-up
ramp first and the "How was set 1?" answer after; a beginner keeps the old margin; (3) fundamentals: overload restored,
patterns untouched, recovery unchanged; (4) no floor or ceiling redefined: the kit limits, table ceilings, bar floor and
pregnancy holds bind as before, and the swing's label now matches its number; (5) in scope.

### Draft for his approval: the privacy page's deletion section (NOT in privacy.html yet; the lead puts it to him)
Google's form asks for a web link where someone can delete their account, even without the app. Proposed as a new
section of `public/privacy.html`, linked as `/privacy.html#delete-account`, and the existing "Your control" sentence
updated to match. To publish only once migration 20261201120000 is applied (before it, the button refuses).

> **Delete your account** (id `delete-account`)
> You can delete your account and everything in it at any time. In the app, on your phone or on the web
> (personal-tr-a-iner-claude-yco8.vercel.app), open Profile, then Your data, then Delete everything, and type "delete"
> to confirm. This removes your account and its sign-in (your email address too), your plan, your meals, every
> weigh-in and logged set, your workouts and routes, and your whole chat history, straight away. It cannot be undone.
> If you can no longer open the app, email ashleylevendelis@gmail.com from the address on your account and ask for it
> to be deleted; we will delete it within 30 days and reply to say it is done.

Two choices in it are his: the email route (and its 30 days), and naming the web address. "Your control" would read:
"On Profile, under Your data, you can download everything the app has stored about you as one file, or delete your
account and everything in it (see Delete your account below)."
