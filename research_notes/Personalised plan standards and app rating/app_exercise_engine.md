# How the app builds, progresses and adapts an exercise plan today

**What was read.** The app's main branch at commit 3b9f7d0a (a read-only copy at `/tmp/claude-0/s/569630305575/scratchpad/audit-main`). File references such as `load-prescription.ts:293` are in its `src/lib/` folder unless a longer path is given. Nothing in that copy was changed. Three unmerged branches (new coach messages, watch fixes, phone fixes) exist, are not live and are not covered.

**What was run.** Small scripts in `/tmp/claude-0/s/569630305575/scratchpad/research-scratch/app_exercise_engine/` that call the app's own plan generator (`generateMesocycle`) with a fixed random seed, so they repeat. Run from the checkout: `NODE_ENV=production npx tsx <that folder>/run.ts` (15 invented people), `sens.ts` (one answer changed at a time), `vol.ts` (weekly sets over 192 plans), `rise.ts` (simulated logging), `cat.ts` (exercise pools), `extra.ts` (past week 16), `seven2.ts` (seven days), `run2.ts` (running), `p3.ts` (the advanced man's main lifts). Outputs are in the `out/` folder there. The app's own `measure:` scripts were also run and are named where used. The 45-minute quality run, `test:audit` and all browser checks were NOT run.

**Words used.** "Working set" = a real set, not a warm-up. "RPE" = effort out of 10 (RPE 8 = about 2 reps left). "Step" = the smallest useful weight increase. "Testing week" = week 1, where weights are found. "Deload" = a planned easier week. "Printed plan" = the weights shown for weeks ahead; "card" = today's session as shown on the Exercise screen.

**Limits of the evidence.** Everything here is from code and simulation. No real person's logs were read. Printed numbers assume nothing has been logged; once somebody logs, their later weights are rewritten from the log.

## 1. Which answers about a person change their plan, and how? Which are collected and ignored?

### Takeaway

About twenty answers really change the training plan. Goal, experience, equipment, days, session length, training style, recovery and injuries change the exercises or the amount of work; sex, body weight and age (from 40) mostly change only the starting weights. Daily activity level, height (except at a high BMI), preferred time and being 16 rather than 32 change nothing in the training plan. Other sport changes a lot but setup never asks about it. Choosing all seven days makes plan-building fail.

### Cited Findings

**What setup asks** (`onboarding-slots.ts:983-1164`; turned into a profile at `:1498`)
- Name, goal (fat loss, muscle, general strength/"functional", conditioning), experience (beginner, some, experienced, advanced), daily activity, where they train (full gym, home gym, minimal kit, bodyweight), kit ticks for the home choices, injuries and health card, training days, session length (20-30, 30-45, 45-60, 60-90, 90+), style, feeling about cardio, extra training they enjoy, sleep and stress (used as "recovery"), exercises to avoid, birthday, height, weight, sex, then food questions.
- Asked only of some: "start with walks or train" (only a beginner who is sedentary, with a fat-loss or conditioning goal); cardio days a week, 0-3 (only if they love cardio); swimming/cycling (only on the walking start) (`onboarding-slots.ts:983-1164`).
- Recent squat, bench and deadlift sets are asked by a card in the first session, or typed on Profile. Never asked of a beginner; needs a barbell and body data (`first-session-lifts.ts:55-68`).
- **Never asked, only kept if the person volunteers it or adds it on Profile:** other sports they do (`onboarding-slots.ts:1161,1171`), a full kit list (`:1156`), heaviest dumbbell / kettlebell / bag (`:1133-1141`). A running goal is told to the coach or set on Profile.
- **Not asked anywhere in setup:** what training they do now, how long since they last trained, how many push-ups or pull-ups they can do, how far they walk or run now (no such slot in `onboarding-slots.ts:983-1164`).
- Minimum age 16 (`minimum-age.ts:9`).

**What each answer does.** Test: one baseline person (man, 32, 178 cm, 80 kg, experienced, muscle goal, full gym, 45-60 minutes, four days, moderate recovery, hybrid style). His week 2 is 66 working sets, 24 exercises, sessions of 41, 45, 49 and 41 minutes. Then one answer changed at a time (`sens.ts`, output `out/sens.txt`, `out/sens2.txt`).

| Answer changed | What happened to the plan |
|---|---|
| Height; daily activity (light → sedentary or very active); preferred time; diet; step target; coach persona | **Nothing. Identical plan.** (Height counts only for jumps, at BMI 35 or more: `jump-gates.ts:21-48`) |
| Age 32 → 16 | **Identical plan**, same exercises, sets and weights |
| Age 32 → 45 / 62 | Same exercises; bench 50 → 47.5 kg / 35 kg. Starting weights drop 0.7% a year past 40 (`load-prescription.ts:767-770`); at 62 one lift also changed |
| Sex → woman | Same shape; bench 30 kg instead of 50 |
| Weight 80 → 110 kg | Same shape; bench 67.5 kg |
| No weight, age or sex given | Priced as a 50 kg, 60-year-old woman: bench 20 kg (`load-prescription.ts:2200`) |
| Goal → fat loss | 17 of 24 exercises kept, 68 sets, a carry day, a third block of higher-rep "metabolic" work, a 19-minute Friday session, two optional 39-minute rest-day sessions |
| Goal → conditioning | 14 of 24 kept, 59 sets, main lift 4×11-13, a "Conditioning & Core" day, two 50-minute easy rest-day sessions |
| Goal → functional | 9 of 24 kept, last block becomes "Power", two optional rest-day sessions |
| Experience → beginner / some / advanced | 61 / 67 / 81 weekly sets (from 66). Beginner: 13-15 reps, bench 20 kg, effort 6-7 in week 7 |
| Style → functional / bodybuilding | 71 / 61 sets, different split and exercises |
| Kit → home / minimal / bodyweight | 66 / 73 / 53 sets. Minimal kit has no barbell main lift; bodyweight swaps the strength block for a metabolic one |
| Session length 20-30 / 30-45 / 60-90 / 90+ | 33 / 57 / 89 / 137 weekly sets; 12 / 20 / 32 / 40 exercises |
| Days 1 / 2 / 3 / 5 / 6 | 18 / 36 / 47 / 81 / 83 sets. One to three days = full body |
| **Days 7** | **Plan building fails** (below) |
| Recovery → low | 45 sets (from 66), 16 exercises (from 24), at most four lifting days (`exercise-plan.ts:6863`) |
| Recovery → high | Same plan as moderate, for this person |
| Cardio "avoid" / "love" | No rest-day cardio / one more optional session |
| Two cardio days | Two full-body lifting days plus 23 and 35 minutes steady |
| 5k running goal | Two lifting days plus two 26-minute walk-runs |
| Enjoys circuits / HIIT / classes / jumps | Adds a 17-minute circuit / a 12-minute interval block / a 40-minute class-style day (three lifting days) / 5-6 minutes of jumps on leg days |
| Injury: back / knees / shoulders / neck / wrists / hips / elbows / ankles | Exercises kept, of 24: 8 / 9 / 5 / 9 / 4 / 8 / 5 / 6. Weekly sets: 81 / 71 / 69 / 61 / 75 / 69 / 67 / 60 |
| Injury typed under "Other" (tested: rib pain) | **Same 24 exercises.** Only caution rules on effort and weight steps apply |
| High blood pressure or diabetes ticked | Same exercises, same sets; effort capped at 8 for sets, 7 for cardio |
| Hard Muay Thai twice a week | Treated as low recovery: 45 sets |
| Easy football once a week | Order of days changed |
| Known lifts typed | Only weights change (bench 77.5 kg); the testing week is skipped |

**Seven days a week fails**
- With all seven days ticked the generator throws `Cannot read properties of undefined (reading 'forbidden_patterns')`, raised at `exercise-plan.ts:4093` from `:7147`: the day splits stop at six (`exercise-plan.ts:2266-2300`). All 36 style × recovery × goal combinations tried failed (`seven.ts`). Setup's own validator accepts Monday to Sunday and the app's profile builder then fails at the same place, while six days works (`seven2.ts`). In the app that error leads to "Something went wrong while building your plan. Check your connection and try again." (`src/App.tsx:231, 2690-2692`). Profile's day editor blocks zero days, not seven (`src/components/ProfileScreen.tsx:642-670`). No mention of it was found in BACKLOG.md.

**Settings that exist but do nothing or cannot be reached**
- A "split preference" (push/pull/legs, upper/lower, bro split) exists in the generator (`exercise-plan.ts:2236-2264`) but the app always sends "recommended" (`onboarding-slots.ts:1479`); no screen sets it.
- Preferred training time is hard-coded to "morning" (`onboarding-slots.ts:1535-1542`; the note there says it was "measured to produce byte-identical plans").
- The "combat" style is no longer offered to new users (`onboarding-slots.ts:180-183`), though the app's own test grids still include it.

**After setup.** Changing days, kit, injuries, goal, style, experience, recovery, session length, cardio feeling or days, running goal, health conditions or known lifts offers a rebuild that waits for a yes; a due date rebuilds at once (`plan-invalidation.ts:89`).

### Inferences

- For a given goal, level, kit, days and length, the plan's *shape* is the same for a man of 30 and a woman of 55; what differs is the starting weights and some jumps. Personalisation of exercise choice comes from goal, style, kit, injuries, level, pregnancy and (for older beginners) age.
- Because sport is not asked about, a player who does not mention it gets a plan as if they had no other training.

### Gaps

- How many real people volunteer sport, kit limits or running goals was not measurable (no user data).
- Whether the setup conversation (a language model) reliably records volunteered answers was not tested.

## 2. For ten contrasting people, what does the first week and the whole plan actually contain, in numbers?

### Takeaway

Everyone except a first-time walker gets 16 weeks: four blocks of four weeks, three building and one lighter. A 45-60 minute session is typically one main lift, two or three other compound lifts, one or two smaller lifts and some trunk work. Weekly sets ranged from 27 (a runner) to 212 (an advanced six-day trainee on 90+ minutes). Fifteen people were generated, not ten.

### Cited Findings

**The frame**
- Block order by goal (`periodization.ts:226-281`): muscle = adaptation → muscle-building → strength → muscle-building. General strength ends in a power block. Fat loss = adaptation → muscle → metabolic → muscle. Conditioning = adaptation → metabolic → muscle → metabolic. A beginner gets "consolidation" in place of strength; bodyweight and pregnant trainees get no strength or power block (`exercise-plan.ts:9166-9212`).
- What a block changes (`periodization.ts:92-217`): adaptation has sets ×0.8, 3 more reps, shorter rest, effort 6.5; muscle-building sets ×1.1, effort 8; strength 3 fewer reps, 45 s more rest, effort 8.5; power sets ×0.85, 4 fewer reps, 60 s more rest, effort 7.5; metabolic 4 more reps, 20 s less rest, effort 7.5. Effort is capped by level at 7 / 8 / 9 / 9.5 and climbs through weeks 1-3 (`:362-396`).
- Base prescription by style (`exercise-plan.ts:610-636`): 4 sets main, 3 for others. Reps: hybrid main 6-10, functional main 5-8, bodybuilding 6-8 / 8-12 / 12-15. Rest: main 90-120 s, second compounds 75-120 s, small lifts 60 s.
- Weekly split (`exercise-plan.ts:2266-2300`): hybrid is full body up to three days, then Push / Pull & Hinge / Squat / Upper Pull at four. Bodybuilding is a body-part split.
- Exercises per session: one main lift, 2 / 2 / 2 / 4 / 5 further compounds and 1 / 1 / 2 / 3 / 4 small lifts by session length (`exercise-plan.ts:2313`). Beginners hold at most 18 working sets a session, a bad back 22, and low recovery about three quarters (`:8764-8850`). Trunk work at least twice a week (`:5589`). No exercise more than twice a week (`:2396`). Pushing and pulling, and chest and back, are kept in a set ratio (`:5859`).
- Exercises stay the same inside a block and accessories change at each new block. The main lift swaps for a close cousin in blocks 3-4 (some experience) or 2 and 4 (experienced, advanced), never for a beginner. The only swaps are back ↔ front squat, deadlift ↔ trap-bar or sumo, pull-up ↔ chin-up (`main-lift-variation.ts:20-60`).
- Lifting tempo ("3-0-1") is given only to unweighted exercises (`exercise-plan.ts:7513-7558`).
- Catalogue: 265 exercises (10 main lifts, 114 compounds, 101 small lifts, 13 cardio, 27 warm-up moves). Choices open to the baseline man 221; home 148; minimal kit 110; bodyweight 47; bad shoulder 141; back plus knees 157 (`cat.ts`).

**Warm-up, cool-down, conditioning**
- Warm-up: up to 5 minutes easy cardio (2-3 when short), 2-3 mobility drills, one movement drill, then build-up sets for the first lift (about 40/60/80% before heavy sets, 40/65% before moderate, 50% before light; a beginner at most two). The 15 people's warm-ups took 5-10 minutes; across 8,240 generated days the warm-up was 23-25% of a 45-60 minute session (`measure:session-shape`, `out/m-session-shape.txt`).
- Cool-down: 2-3 optional stretches, shown only if the session still fits its time; open by default for beginners and from 60 (`cool-down.ts:100-140`). Six of the 15 people had none on any day.
- Conditioning by goal (`exercise-plan.ts:6483-6509`): fat loss = short finishers after lifting plus optional 35-minute easy rest-day sessions; conditioning = 40 minutes steady or 25 minutes intervals, and 45 minutes easy; muscle and general strength = an optional 25-minute easy session. Beginners and low recovery get no rest-day cardio, except two optional 20-minute walks for older or pregnant beginners.

**Session length as generated** (`measure:session-shape`, `measure:short-sessions`)
- 20-30 min: median 26.2 minutes, 3.5 exercises. 30-45: median 39.3 minutes, 4.9 exercises, 13-15 sets. 45-60: 45-51 minutes, 6 exercises, 15-19 sets. 60-90: 61-64 minutes, 8 exercises, 24-25 sets. 90+: 80-84 minutes, 10-11 exercises, 34-37 sets. Sessions sit near the bottom of each band.

**The fifteen people at a glance** (`run.ts`, `out/summary.md`; score is the app's own, out of 12)

| Person | Sessions and minutes (week 2) | Working sets in weeks 1 / 2 / 4 (deload) / 7 / 8 (deload) / 11 / 15 / 16 (deload) | Blocks | App's own score /12 |
|---|---|---|---|---|
| P01 Beginner woman 34, fat loss, gym, 3 days | 59, 55, 56 | 47 / 47 / 32 / 46 / 32 / 47 / 46 / 32 | Anatomical Adaptation → Hypertrophy → Metabolic Conditioning → Hypertrophy | 11.6 |
| P02 Intermediate man 29, muscle, gym, 5 days, bodybuilding, 60-90 | 67, 64, 67, 63, 64 | 120 / 120 / 80 / 127 / 80 / 126 / 127 / 80 | Anatomical Adaptation → Hypertrophy → Maximal Strength → Hypertrophy | 11.6 |
| P03 Advanced man 35, muscle, gym, 4 days hybrid, knows lifts 140/105/180 | 69, 59+16 optional, 64, 60 | 101 / 101 / 64 / 97 / 64 / 97 / 102 / 64 | Anatomical Adaptation → Hypertrophy → Maximal Strength → Hypertrophy | 11.6 |
| P04 First-timer woman 52, inactive, chose walks | walks only | 0 / 0 / 16 / 16 / 16 / 16 / 16 / 16 | Anatomical Adaptation → Hypertrophy → Metabolic Conditioning → Hypertrophy | 10 |
| P05 Beginner woman 68, general strength, dumbbells/bands at home, 2 days | 43, 41 | 32 / 32 / 24 / 28 / 24 / 29 / 28 / 24 | Anatomical Adaptation → Hypertrophy → Consolidation → Hypertrophy | 10 |
| P06 Pregnant woman 31, 20 weeks, intermediate, gym, 3 days | 49, 44+11 optional, 44+10 optional | 48 / 48 / 32 / 59 / 32 / 48 / 59 / 32 | Anatomical Adaptation → Hypertrophy → Metabolic Conditioning → Hypertrophy | 11.6 |
| P07 Novice man 47, bad back + knees, home gym, 3 days | 49, 50, 50 | 66 / 66 / 38 / 66 / 38 / 66 / 66 / 38 | Anatomical Adaptation → Hypertrophy → Metabolic Conditioning → Hypertrophy | 12 |
| P08 Muay Thai fighter man 26, conditioning, hard class Tue/Thu/Sat, gym Mon/Tue/Thu | 31+21 optional, 38+14 optional, 39+13 optional | 38 / 38 / 26 / 38 / 26 / 38 / 38 / 26 | Anatomical Adaptation → Metabolic Conditioning → Hypertrophy → Metabolic Conditioning | 10.9 |
| P09 Runner man 38, 10k goal, novice lifter, 5 days | 42+10 optional, 55 | 27 / 27 / 18 / 27 / 18 / 27 / 27 / 18 | Anatomical Adaptation → Metabolic Conditioning → Hypertrophy → Metabolic Conditioning | 10.3 |
| P10 Bodyweight-only man 23, muscle, novice, nothing ticked, 4 days | 32+20 optional, 39+13 optional, 40+12 optional, 28+24 optional | 53 / 53 / 36 / 53 / 36 / 53 / 53 / 36 | Anatomical Adaptation → Hypertrophy → Metabolic Conditioning → Hypertrophy | 12 |
| P11 Dumbbells-and-bench woman 30, muscle, novice, max 12 kg, 3 days, 30-45 | 44, 44, 45 | 54 / 54 / 32 / 47 / 32 / 42 / 47 / 32 | Anatomical Adaptation → Hypertrophy → Maximal Strength → Hypertrophy | 12 |
| P12 Busy intermediate woman 41, 20-30 minutes, gym, 3 days | 29, 29, 30 | 34 / 32 / 24 / 32 / 24 / 35 / 32 / 24 | Anatomical Adaptation → Hypertrophy → Maximal Strength → Hypertrophy | 11.2 |
| P13 Boy 16, muscle, beginner, gym, 3 days | 54, 48, 45 | 47 / 47 / 32 / 46 / 32 / 46 / 46 / 32 | Anatomical Adaptation → Hypertrophy → Consolidation → Hypertrophy | 12 |
| P14 Man 58, high blood pressure, low recovery, intermediate, 4 days | 47, 44+8 optional, 35+17 optional, 45+7 optional | 45 / 45 / 34 / 45 / 34 / 45 / 45 / 34 | Anatomical Adaptation → Hypertrophy → Metabolic Conditioning → Hypertrophy | 11.6 |
| P15 Advanced woman 33, general strength, functional style, 6 days, 90+ | 116, 91, 103, 80+20 optional, 96, 53+47 optional | 212 / 212 / 116 / 204 / 116 / 184 / 173 / 114 | Anatomical Adaptation → Hypertrophy → Maximal Strength → Power & Expression | 11.2 |

**Points worth noticing in those plans** (all from the tables below)
- **The 68-year-old beginner's printed goblet squat is 4 kg in every loading week for all 16 weeks** and the floor press 2 kg a hand, with only reps moving. That is the unlogged plan; with simulated honest logging the goblet squat went 4 → 6 kg in week 2, stayed at 6 kg to week 13 while reps climbed from 11 to 20, then 8 kg in week 14 (`out/rise-P05-honest.txt`).
- The bodyweight-only man does Air Squats 4×8-15 in every block; there is no harder leg exercise scheduled later.
- The printed plan takes the advanced man's heavy block to bench 5×3-5 at 127.5 → 130 → 132.5 kg (weeks 9-11), sumo deadlift 217.5 → 227.5 kg and squat 170 → 180 kg, against stated 10-rep weights of 105, 180 and 140 kg. His pull-ups stay at bodyweight throughout, even in the 3-5 rep block, until he logs (`p3.ts`).
- The advanced six-day woman gets 212 working sets a week and sessions up to 116 minutes.
- The fighter (hard classes Tue/Thu/Sat) and the high-blood-pressure man each get reduced weeks (38 and 45 sets).
- The runner gets two lifting days and three walk-runs growing from 25 to 35 minutes, plus one optional easy aerobic session.
- The first-timer gets three 20-minute walks (one a swim, which she said she enjoys) for two weeks; from week 3 two of the days open with four unloaded moves, 2×8-12.
- Paired (superset) exercises appeared in only two of the 15 plans: the 20-30 minute one, and one pair for the fighter.
- The app's score is 10-12 out of 12 for all of them.

**Full plans, by person.** Each cell is sets × reps and weight. W4 is a deload; W7 is the hardest muscle-building week; W15 is the last loading week. "BW" = bodyweight. Where an exercise name appears in a later column, the plan changes to that exercise. Warm-up drills are left out. (Weeks 8 and 16 are in `out/people.md`.)


#### P01 Beginner woman 34, fat loss, gym, 3 days
- Weekly sets per muscle, main muscle only — week 1: quads 15, back 12, chest 9, core 5, hamstrings 3, shoulders 3; week 7: quads 14, back 12, chest 9, core 5, hamstrings 3, shoulders 3; week 16: quads 10, back 8, chest 6, core 4, hamstrings 2, shoulders 2.
- Same, app's own count (a set counts for every muscle it lists) — week 1: glutes 18, quads 18, shoulders 14, hamstrings 12, chest 12, triceps 12, back 12, biceps 12, core 11, erectors 3; week 7: glutes 17, quads 17, shoulders 15, core 14, triceps 12, back 12, biceps 12, hamstrings 11, chest 9, erectors 3.
- Printed effort — week 1 RPE 5-6; week 3: 6-7; week 7: 6-7; week 11: 6-7.

**Monday** — Full Body Strength (week 1: 58 min). conditioning: Rowing Intervals — 6 rounds of 20s hard / 40s easy 10 min, effort 7/10

| Week 1 exercise (rest) | W1 | W2 | W4 deload | W7 | W15 |
| --- | --- | --- | --- | --- | --- |
| Trap Bar Deadlift (120s) | 3×11-13 20kg | 3×13-15 20kg | 2×11-13 20kg | 3×8-10 30kg | 3×8-10 40kg |
| Dumbbell Floor Press (60s) | 3×11-13 4kg/hand | 3×13-15 4kg/hand | 2×13-15 2kg/hand | Dumbbell Squeeze Press 3×12-14 4kg/hand | Incline Machine Press 3×10-12 17.5kg |
| Single-Arm Lat Pulldown (60s) | 3×11-13 5kg/side | 3×13-15 5kg/side | 2×11-13 5kg/side | Iso-Lateral Pulldown 3×12-14 15kg | 3×13-15 5kg/side |
| Dumbbell Lateral Lunge (60s) | 3×11-13 2kg/hand | 3×13-15 2kg/hand | 2×11-13 2kg/hand | Dumbbell Reverse Lunge 2×13-15 2kg/hand | Walking Lunges 2×13-15 4kg/hand |
| Chest-Supported Row (60s) | 3×11-13 4kg/hand | 3×13-15 4kg/hand | 2×13-15 2kg/hand | Dumbbell Rows 3×12-14 6kg/hand | Landmine Row 3×12-14 20kg |
| Dumbbell Woodchop (45s) | 2×12-15 2kg | 2×14-17 2kg | 2×12-15 2kg | Russian Twist 2×16-19 2kg | Russian Twist 2×17-20 2kg |

**Wednesday** — Full Body Strength (week 1: 53 min). conditioning: Rowing Intervals — 6 rounds of 20s hard / 40s easy 10 min, effort 7/10

| Week 1 exercise (rest) | W1 | W2 | W4 deload | W7 | W15 |
| --- | --- | --- | --- | --- | --- |
| Barbell Squats (120s) | 3×11-13 20kg | 3×13-15 20kg | 2×11-13 20kg | 3×8-10 30kg | 3×8-10 32.5kg |
| Incline Dumbbell Press (60s) | 3×11-13 4kg/hand | 3×13-15 4kg/hand | 2×13-15 2kg/hand | Incline Machine Press 3×12-14 15kg | Single-Arm Dumbbell Bench Press 3×13-15 6kg/side |
| Neutral-Grip Seated Cable Row (60s) | 3×11-13 7.5kg | 3×13-15 7.5kg | 2×13-15 5kg | Seated Cable Row 3×12-14 12.5kg | Single-Arm Cable Row 3×12-14 7.5kg/side |
| Dumbbell Reverse Lunge (60s) | 3×11-13 2kg/hand | 3×13-15 2kg/hand | 2×11-13 2kg/hand | Step-Ups 3×12-14 4kg/hand | Bulgarian Split Squats 3×12-14 4kg/hand |
| Dead Bug (45s) | 3×30-45s BW | 3×35-50s BW | 2×30-45s BW | Hollow Body Hold 3×40-55s BW | Plank 3×40-55s BW |

**Friday** — Full Body Strength (week 1: 54 min). conditioning: Rowing Intervals — 6 rounds of 20s hard / 40s easy 10 min, effort 7/10

| Week 1 exercise (rest) | W1 | W2 | W4 deload | W7 | W15 |
| --- | --- | --- | --- | --- | --- |
| Barbell Squats (120s) | 3×11-13 20kg | 3×13-15 20kg | 2×11-13 20kg | 3×8-10 30kg | 3×8-10 32.5kg |
| Neutral-Grip Dumbbell Press (60s) | 3×11-13 4kg/hand | 3×13-15 4kg/hand | 2×13-15 2kg/hand | Single-Arm Dumbbell Bench Press 3×12-14 6kg/side | Dumbbell Bench Press 3×12-14 6kg/hand |
| Pull-Ups (Assisted) (60s) | 3×11-13 40kg help | 3×12-14 35kg help | 2×11-13 30kg help | Single-Arm Lat Pulldown 3×13-15 5kg/side | Lat Pulldown 3×12-14 17.5kg |
| Single-Leg Leg Press (60s) | 3×11-13 12.5kg/side | 3×13-15 12.5kg/side | 2×13-15 10kg/side | 3×13-15 15kg/side | 3×12-14 20kg/side |
| Landmine Press (60s) | 3×11-13 20kg | 3×13-15 20kg | 2×11-13 20kg | Smith Machine Shoulder Press 3×12-14 20kg | Smith Machine Shoulder Press 3×13-15 22.5kg |

#### P02 Intermediate man 29, muscle, gym, 5 days, bodybuilding, 60-90
- Weekly sets per muscle, main muscle only — week 1: chest 24, shoulders 24, back 18, triceps 12, core 12, quads 9, glutes 6, hamstrings 6, calves 6, biceps 3; week 7: chest 26, shoulders 25, back 21, triceps 12, core 12, quads 10, hamstrings 6, calves 6, biceps 3, glutes 3, erectors 3; week 16: chest 16, shoulders 16, back 12, triceps 8, core 8, quads 6, glutes 4, hamstrings 4, calves 4, biceps 2.
- Same, app's own count (a set counts for every muscle it lists) — week 1: shoulders 48, triceps 33, back 30, chest 27, core 24, biceps 15, glutes 15, hamstrings 12, quads 9, erectors 6, calves 6; week 7: shoulders 49, triceps 36, core 27, back 27, chest 26, biceps 18, glutes 16, hamstrings 16, quads 10, erectors 6, calves 6.
- Printed effort — week 1 RPE 5-6; week 3: 6-7; week 7: 7-8; week 11: 8-9.

**Monday** — Chest & Triceps (week 1: 66 min). 

| Week 1 exercise (rest) | W1 | W2 | W4 deload | W7 | W15 |
| --- | --- | --- | --- | --- | --- |
| Barbell Bench Press (120s) | 3×9-11 47.5kg | 3×9-11 50kg | 2×11-13 37.5kg | 4×6-8 62.5kg | 4×6-8 67.5kg |
| Chest Dips (105s) | 3×11-13 BW | 3×12-14 BW | 2×11-13 BW | 3×10-12 BW | 3×10-12 BW |
| Neutral-Grip Dumbbell Press (105s) | 3×11-13 20kg/hand | 3×13-15 20kg/hand | 2×13-15 14kg/hand | 3×12-14 24kg/hand | 3×8-10 28kg/hand |
| Push-Ups (105s) | 3×11-13 BW | 3×12-14 BW | 2×11-13 BW | 3×10-12 BW | 3×10-12 BW |
| Skull Crushers (45s) | 3×10-15 20kg | 3×12-17 20kg | 2×12-17 15kg | Dumbbell Tricep Kickback 3×15-20 4kg/hand | Dumbbell Tricep Kickback 3×15-20 4kg/hand |
| Rope Tricep Pushdown (45s) | 3×10-15 20kg | 3×12-17 20kg | 2×12-17 15kg | Skull Crushers 3×14-19 22.5kg | Tricep Pushdowns 3×15-20 22.5kg |
| Dumbbell Flyes (45s) | 3×10-15 10kg/hand | 3×12-17 10kg/hand | 2×12-17 8kg/hand | 3×15-20 10kg/hand | 3×15-20 12kg/hand |
| Pec Deck Machine (45s) | 3×10-15 22.5kg | 3×12-17 22.5kg | 2×12-17 15kg | 3×14-19 25kg | 3×15-20 27.5kg |

**Tuesday** — Back & Biceps (week 1: 62 min). 

| Week 1 exercise (rest) | W1 | W2 | W4 deload | W7 | W15 |
| --- | --- | --- | --- | --- | --- |
| Chin-Ups (120s) | 3×9-11 BW | 3×10-12 BW | 2×9-11 BW | Pull-Ups 4×8-10 BW+5kg | Pull-Ups 4×8-10 BW+5kg |
| Iso-Lateral High Row (105s) | 3×11-13 45kg | 3×11-13 47.5kg | 2×13-15 35kg | Landmine Row 4×8-10 60kg | Seated Cable Row 4×8-10 62.5kg |
| Lat Pulldown (105s) | 3×11-13 45kg | 3×11-13 47.5kg | 2×13-15 35kg | Single-Arm Lat Pulldown 4×12-14 27.5kg/side | 4×8-10 62.5kg |
| Pull-Ups (Assisted) (105s) | 3×11-13 20kg help | 3×12-14 15kg help | 2×11-13 10kg help | Lat Pulldown 3×8-10 60kg | Single-Arm Lat Pulldown 3×13-15 30kg/side |
| Bayesian Cable Curl (45s) | 3×10-15 7.5kg/side | 3×12-17 7.5kg/side | 2×12-17 5kg/side | Cable Curls 3×14-19 20kg | Dumbbell Curls 3×14-19 8kg/hand |
| Machine Pullover (45s) | 3×10-15 17.5kg | 3×12-17 17.5kg | 2×12-17 12.5kg | Straight-Arm Pulldown 3×14-19 20kg | 3×15-20 20kg |
| Reverse Pec Deck (45s) | 3×10-15 12.5kg | 3×12-17 12.5kg | 2×12-17 10kg | 3×15-20 12.5kg | 3×15-20 15kg |
| Cable Rear Delt Fly (45s) | 3×10-15 5kg/side | 3×12-17 5kg/side | 2×10-15 5kg/side | 3×15-20 5kg/side | 3×15-20 5kg/side |

**Wednesday** — Legs & Calves (week 1: 68 min). 

| Week 1 exercise (rest) | W1 | W2 | W4 deload | W7 | W15 |
| --- | --- | --- | --- | --- | --- |
| Front Squat (120s) | 3×9-11 57.5kg | 3×9-11 60kg | 2×11-13 45kg | Barbell Squats 4×6-8 72.5kg | Barbell Squats 4×6-8 77.5kg |
| Hip Thrust (105s) | 3×11-13 50kg | 3×11-13 52.5kg | 2×13-15 37.5kg | Machine Hip Thrust 3×8-10 65kg | Barbell Glute Bridge 3×8-10 70kg |
| Single-Leg Leg Press (105s) | 3×11-13 37.5kg/side | 3×11-13 40kg/side | 2×13-15 27.5kg/side | 3×13-15 45kg/side | 3×12-14 50kg/side |
| Smith Machine Romanian Deadlift (105s) | 3×11-13 50kg | 3×11-13 52.5kg | 2×13-15 37.5kg | Back Extension Machine 3×8-10 65kg | Reverse Hyper Machine 3×8-10 65kg |
| Leg Extensions (45s) | 3×10-15 37.5kg | 3×10-15 40kg | 2×12-17 30kg | Single-Leg Leg Extension 3×14-19 22.5kg/side | Single-Leg Leg Extension 3×15-20 22.5kg/side |
| Dumbbell Leg Curl (45s) | 3×10-15 12kg | 3×12-17 12kg | 2×12-17 8kg | 3×14-19 14kg | 3×14-19 14kg |
| Standing Calf Raise Machine (45s) | 3×10-15 60kg | 3×10-15 62.5kg | 2×12-17 45kg | Leg Press Calf Raise 3×10-15 75kg | Smith Machine Calf Raise 3×10-15 77.5kg |
| Seated Calf Raises (45s) | 3×10-15 60kg | 3×10-15 62.5kg | 2×12-17 45kg | Calf Raises 3×10-15 75kg | Calf Raises 3×11-16 80kg |

**Friday** — Shoulders & Abs (week 1: 62 min). 

| Week 1 exercise (rest) | W1 | W2 | W4 deload | W7 | W15 |
| --- | --- | --- | --- | --- | --- |
| Overhead Press (120s) | 3×9-11 30kg | 3×9-11 32.5kg | 2×11-13 25kg | 4×6-8 42.5kg | 4×6-8 45kg |
| Cable Y-Raise (45s) | 3×10-15 5kg/side | 3×12-17 5kg/side | 2×10-15 5kg/side | Lateral Raises 3×12-17 8kg/hand | Cable Lateral Raises 3×14-19 7.5kg/side |
| Front Raises (45s) | 3×10-15 6kg/hand | 3×12-17 6kg/hand | 2×12-17 4kg/hand | 3×15-20 6kg/hand | 3×15-20 6kg/hand |
| Cable Front Raise (45s) | 3×10-15 12.5kg | 3×12-17 12.5kg | 2×12-17 10kg | 3×15-20 12.5kg | 3×15-20 15kg |
| Face Pulls (45s) | 3×10-15 12.5kg | 3×12-17 12.5kg | 2×12-17 10kg | Rear Delt Flyes 3×14-19 6kg/hand | Cable Rear Delt Fly 3×15-20 5kg/side |
| Rotary Torso Machine (45s) | 3×10-15 20kg | 3×12-17 20kg | 2×12-17 15kg | 3×15-20 20kg | 3×15-20 20kg |
| Reverse Crunch (45s) | 3×18-23 BW | 3×19-24 BW | 2×18-23 BW | Ab Crunch Machine 3×14-19 20kg | 3×17-22 BW |
| Reverse Hyper Machine (105s) | 3×11-13 50kg | 3×11-13 52.5kg | 2×13-15 37.5kg | Romanian Deadlifts 3×8-10 34kg/hand | Smith Machine Romanian Deadlift 3×8-10 65kg |

**Saturday** — Chest & Triceps (week 1: 64 min). 

| Week 1 exercise (rest) | W1 | W2 | W4 deload | W7 | W15 |
| --- | --- | --- | --- | --- | --- |
| Barbell Bench Press (120s) | 3×9-11 47.5kg | 3×9-11 50kg | 2×11-13 37.5kg | 4×6-8 62.5kg | 4×6-8 67.5kg |
| Chest Dips (105s) | 3×11-13 BW | 3×12-14 BW | 2×11-13 BW | 3×10-12 BW | 3×10-12 BW |
| Dumbbell Tricep Kickback (45s) | 3×10-15 4kg/hand | 3×12-17 4kg/hand | 2×12-17 2kg/hand | Overhead Tricep Extension 3×14-19 12kg | Overhead Tricep Extension 3×15-20 12kg |
| Tricep Pushdowns (45s) | 3×10-15 20kg | 3×12-17 20kg | 2×12-17 15kg | Dumbbell Tricep Kickback 3×15-20 4kg/hand | Rope Tricep Pushdown 3×15-20 22.5kg |
| Face Pulls (45s) | 3×10-15 12.5kg | 3×12-17 12.5kg | 2×12-17 10kg | Rear Delt Flyes 3×14-19 6kg/hand | Cable Rear Delt Fly 3×15-20 5kg/side |
| Shrugs (45s) | 3×10-15 52.5kg | 3×10-15 55kg | 2×12-17 40kg | Smith Machine Shrug 3×10-15 67.5kg | Dumbbell Shrugs 3×14-19 24kg/hand |
| Hanging Leg Raises (105s) | 3×11-13 BW | 3×12-14 BW | 2×11-13 BW | 3×10-12 BW | 3×10-12 BW |
| Rotary Torso Machine (45s) | 3×10-15 20kg | 3×12-17 20kg | 2×12-17 15kg | 3×15-20 20kg | 3×15-20 20kg |
- **Thursday** — Rest day · optional cardio. optional: Active Recovery Walk or Light Swim (easy) 25 min, effort 3/10.

#### P03 Advanced man 35, muscle, gym, 4 days hybrid, knows lifts 140/105/180
- Weekly sets per muscle, main muscle only — week 1: back 21, core 14, chest 12, quads 11, shoulders 10, triceps 7, glutes 7, hamstrings 7, biceps 6, calves 6; week 7: back 19, core 14, chest 13, quads 11, hamstrings 8, shoulders 7, triceps 7, glutes 6, biceps 6, calves 6; week 16: back 16, core 10, chest 6, shoulders 6, hamstrings 6, quads 6, triceps 4, biceps 4, calves 4, glutes 2.
- Same, app's own count (a set counts for every muscle it lists) — week 1: shoulders 37, core 25, triceps 23, back 23, biceps 22, glutes 19, hamstrings 19, chest 16, quads 15, erectors 11, calves 6; week 7: shoulders 31, core 27, back 26, triceps 22, glutes 22, biceps 21, chest 17, hamstrings 14, quads 11, erectors 8, calves 6.
- Printed effort — week 1 RPE 5-6; week 3: 6-7; week 7: 7-8; week 11: 8-9.

**Monday** — Push & Press (week 1: 68 min). 

| Week 1 exercise (rest) | W1 | W2 | W4 deload | W7 | W15 |
| --- | --- | --- | --- | --- | --- |
| Barbell Bench Press (120s) | 4×9-11 100kg | 4×9-11 102.5kg | 2×11-13 72.5kg | 5×6-8 117.5kg | 5×6-8 122.5kg |
| Arnold Press (60s) | 4×11-13 24kg/hand | 4×13-15 24kg/hand | 2×13-15 16kg/hand | Dumbbell Shoulder Press 2×12-14 24kg/hand | Landmine Press 4×8-10 62.5kg |
| Tricep Dips (60s) | 4×11-13 BW | 4×12-14 BW | 2×11-13 BW | Seated Dip Machine 4×8-10 47.5kg | Seated Dip Machine 4×8-10 47.5kg |
| Neutral-Grip Dumbbell Press (60s) | 4×11-13 40kg/hand | 4×11-13 42kg/hand | 2×13-15 30kg/hand | 4×8-10 50kg/hand | 4×8-10 50kg/hand |
| Hanging Leg Raises (60s) | 3×11-13 BW | 3×12-14 BW | 2×11-13 BW | 3×10-12 BW | 3×10-12 BW |
| Cable Lateral Raises (45s) | 3×10-15 12.5kg/side | 3×12-17 12.5kg/side | 2×12-17 10kg/side | Cable Y-Raise 2×14-19 12.5kg/side | Machine Lateral Raise 2×14-19 25kg |
| Machine Tricep Extension (45s) | 3×10-15 40kg | 3×10-15 42.5kg | 2×12-17 30kg | Overhead Tricep Extension 3×11-16 28kg | Skull Crushers 3×10-15 45kg |
| Plank Shoulder Taps (45s) | 3×18-23 BW | 3×19-24 BW | 2×18-23 BW | Side Plank 3×40-55s BW | Copenhagen Plank 3×40-55s BW |

**Tuesday** — Pull & Hinge (week 1: 58 min + 17 optional). optional: Mobility & Movement Prep Flow 17 min, effort 2/10

| Week 1 exercise (rest) | W1 | W2 | W4 deload | W7 | W15 |
| --- | --- | --- | --- | --- | --- |
| Sumo Deadlift (120s) | 4×9-11 170kg | 4×9-11 175kg | 2×11-13 125kg | Deadlifts 5×6-8 197.5kg | Deadlifts 5×6-8 202.5kg |
| Single-Arm Lat Pulldown (60s) | 2×11-13 37.5kg/side | 2×11-13 40kg/side | 2×13-15 30kg/side | Iso-Lateral Pulldown 2×8-10 90kg | 3×8-10 45kg/side |
| Single-Arm Kettlebell Row (60s) | 2×11-13 38kg/side | 2×11-13 40kg/side | 2×13-15 30kg/side | Smith Machine Bent-Over Row 2×8-10 87.5kg | T-Bar Rows 2×8-10 87.5kg |
| Good Mornings (60s) | 4×11-13 82.5kg | 4×11-13 85kg | 2×13-15 60kg | Reverse Hyper Machine 3×8-10 95kg | Single-Leg Dumbbell RDL 3×8-10 48kg/side |
| Seated Leg Curl (45s) | 3×10-15 62.5kg | 3×10-15 65kg | 2×12-17 47.5kg | Iso-Lateral Kneeling Leg Curl 3×14-19 30kg/side | 3×11-16 70kg |
| Cable Shrug (45s) | 2×10-15 85kg | 2×10-15 87.5kg | 2×12-17 62.5kg | Dumbbell Shrugs 2×11-16 38kg/hand | Shrugs 3×10-15 92.5kg |
| Cable Rope Hammer Curl (45s) | 3×10-15 35kg | 3×10-15 37.5kg | 2×12-17 27.5kg | Dumbbell Curls 3×15-20 14kg/hand | Incline Dumbbell Curls 3×15-20 14kg/hand |
| Landmine Rotation (45s) | 3×10-15 30kg | 3×12-17 30kg | 2×12-17 20kg | Rotary Torso Machine 3×14-19 30kg | 2×15-20 32.5kg |

**Thursday** — Squat & Legs (week 1: 64 min). 

| Week 1 exercise (rest) | W1 | W2 | W4 deload | W7 | W15 |
| --- | --- | --- | --- | --- | --- |
| Barbell Squats (120s) | 4×9-11 132.5kg | 4×9-11 137.5kg | 2×11-13 100kg | Front Squat 5×6-8 127.5kg | Front Squat 5×6-8 130kg |
| Dumbbell Floor Press (60s) | 4×11-13 40kg/hand | 4×11-13 42kg/hand | 2×13-15 30kg/hand | Dumbbell Squeeze Press 4×8-10 30kg/hand | Incline Dumbbell Press 4×8-10 48kg/hand |
| Barbell Reverse Lunge (60s) | 4×11-13 47.5kg | 4×11-13 50kg | 2×13-15 37.5kg | Bulgarian Split Squats 3×8-10 28kg/hand | Dumbbell Reverse Lunge 3×8-10 28kg/hand |
| Ab Wheel Rollout (60s) | 2×11-13 BW | 2×12-14 BW | 2×11-13 BW | 2×10-12 BW | 2×10-12 BW |
| Leg Extensions (45s) | 3×10-15 65kg | 3×10-15 67.5kg | 2×12-17 50kg | Single-Leg Leg Extension 3×10-15 37.5kg/side | Single-Leg Leg Extension 3×10-15 37.5kg/side |
| Single-Leg Dumbbell Calf Raise (45s) | 3×10-15 18kg/side | 3×12-17 18kg/side | 2×12-17 12kg/side | 3×15-20 18kg/side | 3×15-20 18kg/side |
| Seated Calf Raises (45s) | 3×10-15 107.5kg | 3×10-15 110kg | 2×12-17 80kg | Calf Raises 3×10-15 112.5kg | Calf Raises 3×10-15 117.5kg |
| Cable Woodchops (45s) | 3×10-15 30kg | 3×12-17 30kg | 2×12-17 20kg | Landmine Rotation 3×14-19 32.5kg | 3×15-20 32.5kg |

**Friday** — Upper Pull & Core (week 1: 59 min + 16 optional). optional: Mobility & Movement Prep Flow 16 min, effort 2/10

| Week 1 exercise (rest) | W1 | W2 | W4 deload | W7 | W15 |
| --- | --- | --- | --- | --- | --- |
| Pull-Ups (120s) | 4×9-11 BW | 4×10-12 BW | 2×9-11 BW | 5×8-10 BW+10kg | 5×8-10 BW+10kg |
| Dumbbell Rows (60s) | 2×11-13 38kg/hand | 2×11-13 40kg/hand | 2×13-15 30kg/hand | Iso-Lateral High Row 2×8-10 87.5kg | Neutral-Grip Seated Cable Row 2×8-10 87.5kg |
| Iso-Lateral Pulldown (60s) | 2×11-13 75kg | 2×11-13 77.5kg | 2×13-15 55kg | Lat Pulldown 2×8-10 87.5kg | 2×8-10 92.5kg |
| Single-Arm Lat Pulldown (60s) | 4×11-13 37.5kg/side | 4×11-13 40kg/side | 2×13-15 30kg/side | 2×8-10 45kg/side | 3×8-10 45kg/side |
| Smith Machine Shrug (45s) | 3×10-15 85kg | 3×10-15 87.5kg | 2×12-17 62.5kg | Cable Shrug 2×10-15 95kg | Machine Shrug 3×10-15 95kg |
| Dumbbell Curls (45s) | 3×10-15 14kg/hand | 3×12-17 14kg/hand | 2×12-17 10kg/hand | Hammer Curls 3×14-19 14kg/hand | Machine Preacher Curl 3×11-16 37.5kg |
| Cable Front Raise (45s) | 3×10-15 22.5kg | 3×12-17 22.5kg | 2×12-17 15kg | Front Raises 3×14-19 12kg/hand | Front Raises 3×15-20 12kg/hand |
| Bird Dog (45s) | 3×18-23 BW | 3×19-24 BW | 2×18-23 BW | Copenhagen Plank 3×40-55s BW | Hollow Body Hold 3×40-55s BW |
- **Wednesday** — Rest day · optional cardio. optional: Active Recovery Walk or Light Swim (easy) 25 min, effort 3/10.

#### P04 First-timer woman 52, inactive, chose walks
- Weekly sets per muscle, main muscle only — week 1: none; week 7: quads 4, chest 4, back 4, glutes 4; week 16: quads 4, chest 4, back 4, glutes 4.
- Same, app's own count (a set counts for every muscle it lists) — week 1: none; week 7: glutes 8, hamstrings 8, quads 4, chest 4, shoulders 4, triceps 4, core 4, back 4, biceps 4.
- Printed effort — week 1 RPE 3 (walks); week 3: 5-6; week 7: 5-6; week 11: 5-6.
- **Monday** — Walk. session: w1 Walk 20 min, w2 Walk 20 min, w4 Swim 20 min, w8 Swim 25 min, w9 Swim 30 min, w12 Swim 30 min, w16 Swim 35 min (effort 3/10).

**Wednesday** — Walk (week 1: 0 min). session: w1 Walk 20 min, w2 Walk 20 min (effort 3/10)

| Week 1 exercise (rest) | W1 | W2 | W4 deload | W7 | W15 |
| --- | --- | --- | --- | --- | --- |
| — | — | — | Box Squat (Bodyweight) 2×8-12 BW | Box Squat (Bodyweight) 2×8-12 BW | Box Squat (Bodyweight) 2×12-15 BW |
| — | — | — | Incline Push-Ups 2×8-12 BW | Incline Push-Ups 2×8-12 BW | Incline Push-Ups 2×12-15 BW |
| — | — | — | Towel Row 2×8-12 BW | Towel Row 2×8-12 BW | Towel Row 2×12-15 BW |
| — | — | — | Glute Bridge 2×8-12 BW | Glute Bridge 2×8-12 BW | Glute Bridge 2×12-15 BW |

**Saturday** — Swim (week 1: 0 min). session: w1 Swim 20 min, w2 Swim 20 min (effort 3/10)

| Week 1 exercise (rest) | W1 | W2 | W4 deload | W7 | W15 |
| --- | --- | --- | --- | --- | --- |
| — | — | — | Box Squat (Bodyweight) 2×8-12 BW | Box Squat (Bodyweight) 2×8-12 BW | Box Squat (Bodyweight) 2×12-15 BW |
| — | — | — | Incline Push-Ups 2×8-12 BW | Incline Push-Ups 2×8-12 BW | Incline Push-Ups 2×12-15 BW |
| — | — | — | Towel Row 2×8-12 BW | Towel Row 2×8-12 BW | Towel Row 2×12-15 BW |
| — | — | — | Glute Bridge 2×8-12 BW | Glute Bridge 2×8-12 BW | Glute Bridge 2×12-15 BW |

#### P05 Beginner woman 68, general strength, dumbbells/bands at home, 2 days
- Weekly sets per muscle, main muscle only — week 1: quads 9, chest 6, back 6, glutes 5, shoulders 4, core 2; week 7: quads 7, back 5, core 5, shoulders 5, chest 4, glutes 2; week 16: quads 6, chest 4, back 4, shoulders 4, glutes 4, core 2.
- Same, app's own count (a set counts for every muscle it lists) — week 1: glutes 14, shoulders 13, quads 9, triceps 8, core 7, chest 6, back 6, biceps 6, erectors 5, hamstrings 3; week 7: shoulders 15, core 10, glutes 9, quads 7, triceps 7, back 5, biceps 5, chest 4, hamstrings 4, erectors 2.
- Printed effort — week 1 RPE 5-6; week 3: 6-7; week 7: 6-7; week 11: 6-7.

**Tuesday** — Full Body Strength (week 1: 41 min). conditioning: Light Walk or Mobility Flow (easy) 20 min, effort 3/10

| Week 1 exercise (rest) | W1 | W2 | W4 deload | W7 | W15 |
| --- | --- | --- | --- | --- | --- |
| Goblet Squats (60s) | 3×11-13 4kg | 3×13-15 4kg | 2×13-15 2kg | 3×13-15 4kg | 3×13-15 4kg |
| Dumbbell Floor Press (60s) | 3×11-13 2kg/hand | 3×13-15 2kg/hand | 2×11-13 2kg/hand | 2×13-15 2kg/hand | 2×13-15 2kg/hand |
| Single-Arm Kettlebell Row (60s) | 3×11-13 2kg/side | 3×13-15 2kg/side | 2×11-13 2kg/side | 3×13-15 2kg/side | 3×13-15 2kg/side |
| Dumbbell Lateral Lunge (60s) | 3×11-13 2kg/hand | 3×13-15 2kg/hand | 2×11-13 2kg/hand | Dumbbell Reverse Lunge 2×12-14 2kg/hand | Dumbbell Reverse Lunge 2×13-15 2kg/hand |
| Bird Dog (45s) | 2×15-18 BW | 2×16-19 BW | 2×13-16 BW | Dead Bug 2×40-55s BW | Plank Shoulder Taps 2×14-17 BW |
| Rear Delt Flyes (45s) | 2×12-15 2kg/hand | 2×14-17 2kg/hand | 2×10-13 2kg/hand | 2×17-20 2kg/hand | 2×17-20 2kg/hand |

**Friday** — Full Body Strength (week 1: 40 min). 

| Week 1 exercise (rest) | W1 | W2 | W4 deload | W7 | W15 |
| --- | --- | --- | --- | --- | --- |
| Kettlebell Deadlift (60s) | 3×11-13 4kg | 3×13-15 4kg | 2×13-15 2kg | 2×13-15 4kg | 2×13-15 4kg |
| Knee Push-Ups (60s) | 3×11-13 BW | 3×12-14 BW | 2×11-13 BW | Push-Ups 2×10-12 BW | Incline Push-Ups 2×10-12 BW |
| Band Lat Pulldown (60s) | 3×11-13 BW | 3×12-14 BW | 2×11-13 BW | Kneeling Band Lat Pulldown 2×10-12 BW | Kneeling Band Lat Pulldown 2×10-12 BW |
| Step-Ups (Bodyweight) (60s) | 3×11-13 BW | 3×12-14 BW | 2×11-13 BW | Dumbbell Lateral Lunge 2×13-15 2kg/hand | Lateral Lunge (Bodyweight) 2×10-12 BW |
| Dumbbell Shoulder Press (60s) | 2×11-13 2kg/hand | 2×13-15 2kg/hand | 2×9-11 2kg/hand | 3×13-15 2kg/hand | 3×13-15 2kg/hand |
| Plank (45s) | 2×30-45s BW | 2×35-50s BW | 2×30-45s BW | Plank Shoulder Taps 3×14-17 BW | Bird Dog 3×14-17 BW |
- **Monday** — Rest day · optional cardio. optional: Easy walk (easy) 20 min, effort 3/10.
- **Wednesday** — Rest day · optional cardio. optional: Easy walk (easy) 20 min, effort 3/10.

#### P06 Pregnant woman 31, 20 weeks, intermediate, gym, 3 days
- Weekly sets per muscle, main muscle only — week 1: quads 15, chest 9, back 9, core 6, shoulders 6, hamstrings 3; week 7: quads 19, back 12, chest 11, shoulders 7, core 6, hamstrings 4; week 16: quads 10, chest 6, back 6, core 4, shoulders 4, hamstrings 2.
- Same, app's own count (a set counts for every muscle it lists) — week 1: shoulders 24, quads 18, glutes 18, core 15, chest 12, triceps 12, back 12, biceps 9, hamstrings 9, erectors 3; week 7: shoulders 29, glutes 26, quads 19, core 18, back 16, hamstrings 15, triceps 15, biceps 12, chest 11, erectors 4.
- Printed effort — week 1 RPE 5-6; week 3: 6-7; week 7: 7-8; week 11: 6-7.

**Monday** — Full Body Strength (week 1: 48 min). 

| Week 1 exercise (rest) | W1 | W2 | W4 deload | W7 | W15 |
| --- | --- | --- | --- | --- | --- |
| Front Squat (120s) | 3×9-11 32.5kg | 3×9-11 37.5kg | 2×11-13 27.5kg | Barbell Squats 4×8-10 50kg | Barbell Squats 4×8-10 45kg |
| Archer Push-Ups (60s) | 3×11-13 BW | 3×12-14 BW | 2×11-13 BW | Chest Press Machine 3×12-14 25kg | Incline Push-Ups 3×10-12 BW |
| Dumbbell Rows (60s) | 3×11-13 12kg/hand | 3×13-15 12kg/hand | 2×13-15 8kg/hand | Iso-Lateral High Row 4×12-14 30kg | Neutral-Grip Seated Cable Row 4×12-14 30kg |
| Dumbbell Reverse Lunge (60s) | 3×11-13 8kg/hand | 3×13-15 8kg/hand | 2×13-15 6kg/hand | Smith Machine Split Squat 3×12-14 20kg | Single-Leg Leg Press 3×12-14 15kg/side |
| Landmine Rotation (45s) | 3×12-15 22.5kg | 3×14-17 22.5kg | 2×12-15 20kg | 3×17-20 22.5kg | Side Plank 3×40-55s BW |
| Face Pulls (45s) | 3×12-15 5kg | 3×14-17 5kg | 2×12-15 5kg | Rear Delt Flyes 3×16-19 4kg/hand | Cable Rear Delt Fly 3×16-19 5kg/side |

**Wednesday** — Full Body Strength (week 1: 43 min + 12 optional). optional: Mobility & Movement Prep Flow 12 min, effort 2/10

| Week 1 exercise (rest) | W1 | W2 | W4 deload | W7 | W15 |
| --- | --- | --- | --- | --- | --- |
| Trap Bar Deadlift (120s) | 3×9-11 55kg | 3×9-11 60kg | 2×11-13 45kg | Deadlifts 4×8-10 70kg | Deadlifts 4×8-10 67.5kg |
| Incline Dumbbell Press (60s) | 3×11-13 10kg/hand | 3×13-15 10kg/hand | 2×13-15 8kg/hand | Incline Machine Press 4×12-14 27.5kg | Incline Barbell Bench Press 4×13-15 22.5kg |
| Single-Arm Kettlebell Row (60s) | 3×11-13 12kg/side | 3×13-15 12kg/side | 2×13-15 8kg/side | Smith Machine Bent-Over Row 4×12-14 30kg | Bent-Over Dumbbell Row 4×12-14 14kg/hand |
| Step-Ups (60s) | 3×11-13 8kg/hand | 3×13-15 8kg/hand | 2×13-15 6kg/hand | Walking Lunges 4×12-14 10kg/hand | Single-Leg Leg Press 4×12-14 15kg/side |
| Plank Shoulder Taps (45s) | 3×15-18 BW | 3×16-19 BW | 2×15-18 BW | Side Plank 3×40-55s BW | Side Plank 3×40-55s BW |

**Friday** — Full Body Strength (week 1: 43 min + 11 optional). optional: Mobility & Movement Prep Flow 11 min, effort 2/10

| Week 1 exercise (rest) | W1 | W2 | W4 deload | W7 | W15 |
| --- | --- | --- | --- | --- | --- |
| Barbell Squats (120s) | 3×9-11 40kg | 3×9-11 45kg | 2×11-13 32.5kg | Front Squat 4×8-10 40kg | Front Squat 4×8-10 37.5kg |
| Chest Press Machine (60s) | 3×11-13 22.5kg | 3×13-15 22.5kg | 2×13-15 15kg | Incline Barbell Bench Press 4×12-14 22.5kg | Incline Machine Press 4×13-15 27.5kg |
| Single-Arm Lat Pulldown (60s) | 3×11-13 12.5kg/side | 3×13-15 12.5kg/side | 2×13-15 10kg/side | Iso-Lateral Pulldown 4×12-14 30kg | 4×13-15 12.5kg/side |
| Cossack Squat (Bodyweight) (60s) | 3×11-13 BW | 3×12-14 BW | 2×11-13 BW | Dumbbell Lateral Lunge 4×12-14 10kg/hand | Single-Leg Leg Press 4×12-14 15kg/side |
| Landmine Press (60s) | 3×11-13 20kg | 3×13-15 20kg | 2×11-13 20kg | Push Press 4×12-14 20kg | Single-Arm Kettlebell Press 4×12-14 8kg/side |
- **Tuesday** — Rest day · optional cardio. optional: Active Recovery Walk or Light Swim (easy) 25 min, effort 3/10.
- **Thursday** — Rest day · optional cardio. optional: Active Recovery Walk or Light Swim (easy) 25 min, effort 3/10.

#### P07 Novice man 47, bad back + knees, home gym, 3 days
- Weekly sets per muscle, main muscle only — week 1: quads 22, back 16, chest 11, glutes 8, core 5, shoulders 4; week 7: quads 22, back 16, chest 11, glutes 8, core 5, shoulders 4; week 16: quads 14, back 8, chest 6, glutes 4, core 4, shoulders 2.
- Same, app's own count (a set counts for every muscle it lists) — week 1: quads 22, shoulders 22, glutes 19, back 16, biceps 16, chest 15, triceps 15, core 9, hamstrings 8; week 7: glutes 24, quads 22, back 16, biceps 16, triceps 15, shoulders 15, chest 11, core 9, hamstrings 8.
- Printed effort — week 1 RPE 5-6; week 3: 6-7; week 7: 7-8; week 11: 7-8.

**Monday** — Full Body Strength (week 1: 48 min). 

| Week 1 exercise (rest) | W1 | W2 | W4 deload | W7 | W15 |
| --- | --- | --- | --- | --- | --- |
| Seated Short-Arc Quad Set (45s) | 2×15-18 BW | 2×16-19 BW | 2×15-18 BW | Banded Terminal Knee Extension 2×14-17 BW | Banded Terminal Knee Extension 2×14-17 BW |
| Dumbbell Hip Thrust (60s) | 4×9-11 36kg | 4×9-11 38kg | 2×11-13 28kg | Hip Thrust 4×6-8 50kg | 4×7-9 48kg |
| Neutral-Grip Dumbbell Press (60s) | 3×9-11 14kg/hand | 3×11-13 14kg/hand | 2×11-13 10kg/hand | 3×10-12 16kg/hand | 3×10-12 20kg/hand |
| Pull-Up Negatives (60s) | 4×9-11 BW | 4×10-12 BW | 2×9-11 BW | Band Lat Pulldown 4×8-10 BW | 4×8-10 BW |
| Low Box Step-Up (60s) | 3×9-11 BW | 3×10-12 BW | 2×9-11 BW | Step-Down (Eccentric) 3×8-10 BW | Step-Down (Eccentric) 3×8-10 BW |
| Inverted Row (60s) | 4×9-11 BW | 4×10-12 BW | 2×9-11 BW | Chest-Supported Row 4×10-12 20kg/hand | 4×8-10 BW |
| Dead Bug (45s) | 2×30-45s BW | 2×35-50s BW | 2×30-45s BW | Side Plank 2×40-55s BW | 2×40-55s BW |

**Wednesday** — Full Body Strength (week 1: 48 min). 

| Week 1 exercise (rest) | W1 | W2 | W4 deload | W7 | W15 |
| --- | --- | --- | --- | --- | --- |
| Banded Terminal Knee Extension (45s) | 3×12-15 BW | 3×13-16 BW | 2×12-15 BW | Seated Short-Arc Quad Set 3×14-17 BW | Seated Short-Arc Quad Set 3×14-17 BW |
| Spanish Squat (60s) | 4×30-45s BW | 4×35-50s BW | 2×30-45s BW | 4×40-55s BW | 4×40-55s BW |
| Dumbbell Squeeze Press (60s) | 4×9-11 8kg/hand | 4×11-13 8kg/hand | 2×11-13 6kg/hand | 4×10-12 10kg/hand | 4×10-12 12kg/hand |
| Dumbbell Rows (60s) | 4×9-11 16kg/hand | 4×11-13 16kg/hand | 2×11-13 12kg/hand | 4×10-12 20kg/hand | 4×10-12 24kg/hand |
| Step-Down (Eccentric) (60s) | 4×9-11 BW | 4×10-12 BW | 2×9-11 BW | Low Box Step-Up 4×8-10 BW | Low Box Step-Up 4×8-10 BW |
| Plank Shoulder Taps (45s) | 3×15-18 BW | 3×16-19 BW | 2×15-18 BW | Side Plank 3×40-55s BW | Dead Bug 3×40-55s BW |

**Friday** — Full Body Strength (week 1: 49 min). 

| Week 1 exercise (rest) | W1 | W2 | W4 deload | W7 | W15 |
| --- | --- | --- | --- | --- | --- |
| Seated Short-Arc Quad Set (45s) | 2×15-18 BW | 2×16-19 BW | 2×15-18 BW | Banded Terminal Knee Extension 2×14-17 BW | Banded Terminal Knee Extension 2×14-17 BW |
| Barbell Glute Bridge (60s) | 4×9-11 37.5kg | 4×9-11 40kg | 2×11-13 30kg | Dumbbell Hip Thrust 4×6-8 48kg | 4×6-8 55kg |
| Single-Arm Dumbbell Bench Press (60s) | 4×9-11 14kg/side | 4×11-13 14kg/side | 2×11-13 10kg/side | Barbell Floor Press 4×6-8 42.5kg | Dumbbell Bench Press 4×10-12 22kg/hand |
| Chest-Supported Row (60s) | 4×9-11 16kg/hand | 4×11-13 16kg/hand | 2×11-13 12kg/hand | 4×10-12 20kg/hand | 4×10-12 24kg/hand |
| Step-Down (Eccentric) (60s) | 4×9-11 BW | 4×10-12 BW | 2×9-11 BW | Low Box Step-Up 4×8-10 BW | Low Box Step-Up 4×8-10 BW |
| Landmine Press (60s) | 4×9-11 22.5kg | 4×11-13 22.5kg | 2×9-11 20kg | Single-Arm Kettlebell Press 4×10-12 12kg/side | Dumbbell Shoulder Press 4×10-12 14kg/hand |
- **Tuesday** — Rest day · optional cardio. optional: Easy Aerobic Base (walking, cycling, swimming) (easy) 35 min, effort 4/10.
- **Thursday** — Rest day · optional cardio. optional: Easy Aerobic Base (walking, cycling, swimming) (easy) 35 min, effort 4/10.
- **Saturday** — Rest day · optional cardio. optional: Easy Aerobic Base (walking, cycling, swimming) (easy) 35 min, effort 4/10.

#### P08 Muay Thai fighter man 26, conditioning, hard class Tue/Thu/Sat, gym Mon/Tue/Thu
- Weekly sets per muscle, main muscle only — week 1: back 14, core 6, quads 6, chest 6, hamstrings 3, shoulders 3; week 7: back 9, shoulders 8, core 6, quads 6, triceps 3, hamstrings 3, chest 3; week 16: back 10, quads 4, chest 4, core 2, glutes 2, hamstrings 2, shoulders 2.
- Same, app's own count (a set counts for every muscle it lists) — week 1: core 21, shoulders 19, glutes 18, back 17, quads 10, chest 9, triceps 9, biceps 9, hamstrings 6, calves 4, erectors 3; week 7: shoulders 28, core 25, back 14, quads 13, glutes 12, triceps 9, biceps 9, chest 6, hamstrings 6, erectors 3.
- Printed effort — week 1 RPE 5-6; week 3: 6-7; week 7: 7-8; week 11: 7-8.

**Monday** — Conditioning & Core (week 1: 30 min + 22 optional). optional: Mobility & Movement Prep Flow 22 min, effort 2/10

| Week 1 exercise (rest) | W1 | W2 | W4 deload | W7 | W15 |
| --- | --- | --- | --- | --- | --- |
| A1 Farmer's Walk (45s) | 2×40m 22kg/hand | 2×40m 24kg/hand | 2×40m 16kg/hand | Overhead Carry 2×50m 20kg/side | Trap Bar Carry 2×50m 50kg |
| A2 Hanging Leg Raises (alternate) | 3×11-13 BW | 3×12-14 BW | 2×11-13 BW | 3×14-16 BW | 3×14-16 BW |
| Plank Shoulder Taps (30s) | 3×18-23 BW | 3×19-24 BW | 2×18-23 BW | Side Plank 3×40-55s BW | Copenhagen Plank 3×40-55s BW |
| Battle Ropes (30s) | 4×30s BW | 4×35s BW | 2×30s BW | 4×40s BW | 4×40s BW |
| Skater Bounds (30s) | 4×30s BW | 4×35s BW | 2×30s BW | Bear Crawl 4×40s BW | High Knees 4×40s BW |

**Tuesday** — Full Body Strength (week 1: 39 min + 15 optional). optional: Mobility & Movement Prep Flow 15 min, effort 2/10

| Week 1 exercise (rest) | W1 | W2 | W4 deload | W7 | W15 |
| --- | --- | --- | --- | --- | --- |
| Barbell Squats (90s) | 3×8-9 65kg | 3×8-9 67.5kg | 2×10-11 50kg | Front Squat 3×10-11 65kg | Front Squat 3×10-11 67.5kg |
| Single-Arm Dumbbell Bench Press (45s) | 3×11-13 18kg/side | 3×13-15 18kg/side | 2×13-15 12kg/side | Close-Grip Bench Press 3×12-14 45kg | Dumbbell Floor Press 3×17-19 22kg/hand |
| Dumbbell Rows (45s) | 3×11-13 20kg/hand | 3×13-15 20kg/hand | 2×13-15 14kg/hand | Landmine Row 3×12-14 50kg | T-Bar Rows 3×12-14 50kg |
| Step-Ups (45s) | 3×11-13 12kg/hand | 3×13-15 12kg/hand | 2×13-15 8kg/hand | Walking Lunges 3×16-18 14kg/hand | Dumbbell Lateral Lunge 3×16-18 14kg/hand |
| Farmer's Walk (45s) | 3×40m 22kg/hand | 3×40m 24kg/hand | 2×40m 16kg/hand | Overhead Carry 3×50m 20kg/side | Trap Bar Carry 3×50m 50kg |

**Thursday** — Full Body Strength (week 1: 39 min + 14 optional). optional: Mobility & Movement Prep Flow 14 min, effort 2/10

| Week 1 exercise (rest) | W1 | W2 | W4 deload | W7 | W15 |
| --- | --- | --- | --- | --- | --- |
| Deadlifts (90s) | 3×8-9 87.5kg | 3×8-9 90kg | 2×10-11 65kg | Trap Bar Deadlift 3×10-11 102.5kg | Trap Bar Deadlift 3×10-11 107.5kg |
| Dumbbell Bench Press (45s) | 3×11-13 18kg/hand | 3×13-15 18kg/hand | 2×13-15 12kg/hand | Dumbbell Floor Press 3×16-18 20kg/hand | Incline Dumbbell Press 3×16-18 20kg/hand |
| T-Bar Rows (45s) | 3×11-13 40kg | 3×11-13 42.5kg | 2×13-15 32.5kg | Bent-Over Dumbbell Row 3×16-18 22kg/hand | Landmine Row 3×12-14 52.5kg |
| Lat Pulldown (45s) | 3×11-13 40kg | 3×11-13 42.5kg | 2×13-15 32.5kg | Single-Arm Lat Pulldown 3×16-18 22.5kg/side | 3×12-14 50kg |
| Landmine Press (45s) | 3×11-13 25kg | 3×13-15 25kg | 2×11-13 20kg | Push Press 3×16-18 30kg | Dumbbell Shoulder Press 3×16-18 14kg/hand |

#### P09 Runner man 38, 10k goal, novice lifter, 5 days
- Weekly sets per muscle, main muscle only — week 1: quads 6, back 6, core 6, chest 3, hamstrings 3, shoulders 3; week 7: quads 6, back 6, chest 3, glutes 3, hamstrings 3, shoulders 3, core 3; week 16: quads 4, back 4, core 4, chest 2, erectors 2, shoulders 2.
- Same, app's own count (a set counts for every muscle it lists) — week 1: glutes 13, core 12, quads 7, hamstrings 6, chest 6, shoulders 6, triceps 6, back 6, biceps 6, erectors 3; week 7: glutes 13, core 9, shoulders 9, quads 7, hamstrings 6, chest 6, triceps 6, back 6, biceps 6, erectors 3.
- Printed effort — week 1 RPE 5-6; week 3: 6-7; week 7: 7-8; week 11: 7-8.
- **Monday** — Walk-run. session: w1 Walk-run 25 min, w2 Walk-run 26 min, w4 Walk-run 19 min, w8 Run 19 min, w9 Run 25 min, w12 Run 23 min, w16 Run 27 min (effort 4/10).

**Tuesday** — Full Body Strength (week 1: 42 min + 11 optional). optional: Mobility & Movement Prep Flow 11 min, effort 2/10

| Week 1 exercise (rest) | W1 | W2 | W4 deload | W7 | W15 |
| --- | --- | --- | --- | --- | --- |
| Barbell Squats (90s) | 3×11-13 45kg | 3×11-13 47.5kg | 2×13-15 35kg | 3×12-14 55kg | 3×12-14 62.5kg |
| Single-Arm Dumbbell Bench Press (60s) | 3×13-15 12kg/side | 3×15-17 12kg/side | 2×15-17 8kg/side | Smith Machine Bench Press 3×13-15 37.5kg | Chest Press Machine 3×13-15 42.5kg |
| Dumbbell Rows (60s) | 3×13-15 14kg/hand | 3×15-17 14kg/hand | 2×15-17 10kg/hand | Iso-Lateral High Row 3×13-15 37.5kg | Neutral-Grip Seated Cable Row 3×13-15 42.5kg |
| Single-Leg Leg Press (60s) | 3×13-15 30kg/side | 3×15-17 30kg/side | 2×15-17 22.5kg/side | 3×17-19 35kg/side | 3×18-20 40kg/side |
| Side Plank (45s) | 3×30-45s BW | 3×35-50s BW | 2×30-45s BW | Bird Dog 3×21-26 BW | Hollow Body Hold 3×40-55s BW |
- **Wednesday** — Rest day · optional cardio. optional: Long Aerobic Session (running, rowing, cycling) (easy) 45 min, effort 5/10.

**Thursday** — Conditioning & Core (week 1: 54 min). 

| Week 1 exercise (rest) | W1 | W2 | W4 deload | W7 | W15 |
| --- | --- | --- | --- | --- | --- |
| Romanian Deadlifts (60s) | 3×13-15 14kg/hand | 3×15-17 14kg/hand | 2×15-17 10kg/hand | Single-Leg Dumbbell RDL 3×17-19 16kg/side | Back Extension Machine 3×13-15 47.5kg |
| Landmine Press (60s) | 3×13-15 20kg | 3×15-17 20kg | 2×13-15 20kg | 3×17-19 22.5kg | 3×18-20 25kg |
| Lat Pulldown (60s) | 3×13-15 27.5kg | 3×15-17 27.5kg | 2×15-17 20kg | Single-Arm Lat Pulldown 3×17-19 20kg/side | 3×18-20 30kg |
| Pallof Press (45s) | 3×10-15 BW | 3×11-16 BW | 2×10-15 BW | Plank 3×40-55s BW | Side Plank 3×40-55s BW |
| Elliptical (0s) | 1×1200s BW | 1×1200s BW | 1×1200s BW | 1×1200s BW | 1×1200s BW |
- **Friday** — Walk-run. session: w1 Walk-run 25 min, w2 Walk-run 26 min, w4 Walk-run 19 min, w8 Run 19 min, w9 Run 25 min, w12 Run 23 min, w16 Run 27 min (effort 4/10).
- **Saturday** — Walk-run. session: w1 Walk-run 25 min, w2 Walk-run 26 min, w4 Walk-run 19 min, w8 Run 19 min, w9 Run 25 min, w12 Run 23 min, w16 Run 28 min (effort 4/10).

#### P10 Bodyweight-only man 23, muscle, novice, nothing ticked, 4 days
- Weekly sets per muscle, main muscle only — week 1: core 13, quads 9, back 8, glutes 7, chest 6, hamstrings 6, shoulders 2, calves 2; week 7: core 16, quads 9, back 8, chest 6, hamstrings 6, glutes 4, shoulders 2, calves 2; week 16: core 10, quads 6, hamstrings 4, back 4, glutes 4, chest 2, shoulders 2, triceps 2, calves 2.
- Same, app's own count (a set counts for every muscle it lists) — week 1: core 22, glutes 18, hamstrings 14, shoulders 10, quads 9, triceps 8, back 8, biceps 8, erectors 7, chest 6, calves 2; week 7: core 20, glutes 17, hamstrings 14, shoulders 10, quads 9, triceps 8, back 8, biceps 8, chest 6, erectors 4, calves 2.
- Printed effort — week 1 RPE 5-6; week 3: 6-7; week 7: 7-8; week 11: 7-8.

**Monday** — Push & Press (week 1: 31 min + 21 optional). optional: Mobility & Movement Prep Flow 21 min, effort 2/10

| Week 1 exercise (rest) | W1 | W2 | W4 deload | W7 | W15 |
| --- | --- | --- | --- | --- | --- |
| Decline Push-Ups (60s) | 4×11-13 BW | 4×12-14 BW | 2×11-13 BW | 4×10-12 BW | 4×10-12 BW |
| Pike Push-Ups (60s) | 2×11-13 BW | 2×12-14 BW | 2×11-13 BW | 2×10-12 BW | 2×10-12 BW |
| Hollow Body Hold (45s) | 3×30-45s BW | 3×35-50s BW | 2×30-45s BW | Plank 3×40-55s BW | Side Plank 3×40-55s BW |
| Reverse Crunch (45s) | 3×18-23 BW | 3×19-24 BW | 2×18-23 BW | 3×17-22 BW | 3×17-22 BW |

**Tuesday** — Pull & Hinge (week 1: 38 min + 14 optional). optional: Mobility & Movement Prep Flow 14 min, effort 2/10

| Week 1 exercise (rest) | W1 | W2 | W4 deload | W7 | W15 |
| --- | --- | --- | --- | --- | --- |
| Single-Leg RDL (Bodyweight) (60s) | 4×11-13 BW | 4×12-14 BW | 2×11-13 BW | 4×10-12 BW | 4×10-12 BW |
| Towel Row (60s) | 4×11-13 BW | 4×12-14 BW | 2×11-13 BW | Table Row 4×10-12 BW | Table Row 4×10-12 BW |
| Single-Leg Glute Bridge (60s) | 4×11-13 BW | 4×12-14 BW | 2×11-13 BW | 4×10-12 BW | 4×10-12 BW |
| Single-Leg Sliding Leg Curl (45s) | 2×18-23 BW | 2×19-24 BW | 2×18-23 BW | Sliding Leg Curl 2×17-22 BW | Sliding Leg Curl 2×17-22 BW |
| Plank (45s) | 2×30-45s BW | 2×35-50s BW | 2×30-45s BW | Plank Shoulder Taps 2×17-22 BW | Bird Dog 2×17-22 BW |

**Thursday** — Squat & Legs (week 1: 39 min + 13 optional). optional: Mobility & Movement Prep Flow 13 min, effort 2/10

| Week 1 exercise (rest) | W1 | W2 | W4 deload | W7 | W15 |
| --- | --- | --- | --- | --- | --- |
| Air Squat (60s) | 4×11-13 BW | 4×12-14 BW | 2×11-13 BW | 4×10-12 BW | 4×10-12 BW |
| Incline Push-Ups (60s) | 2×11-13 BW | 2×12-14 BW | 2×11-13 BW | Knee Push-Ups 2×10-12 BW | Close-Grip Push-Ups 2×10-12 BW |
| Step-Down (Eccentric) (60s) | 3×11-13 BW | 3×12-14 BW | 2×11-13 BW | Step-Ups (Bodyweight) 3×10-12 BW | Low Box Step-Up 3×10-12 BW |
| Chair Leg Extension (45s) | 2×18-23 BW | 2×19-24 BW | 2×18-23 BW | 2×17-22 BW | 2×17-22 BW |
| Single-Leg Calf Raise (Bodyweight) (45s) | 2×18-23 BW | 2×19-24 BW | 2×18-23 BW | Calf Raises (Bodyweight) 2×17-22 BW | Calf Raises (Bodyweight) 2×17-22 BW |
| Plank Shoulder Taps (45s) | 2×18-23 BW | 2×19-24 BW | 2×18-23 BW | Side Plank 2×40-55s BW | Dead Bug 2×40-55s BW |

**Friday** — Upper Pull & Core (week 1: 28 min + 24 optional). optional: Mobility & Movement Prep Flow 24 min, effort 2/10

| Week 1 exercise (rest) | W1 | W2 | W4 deload | W7 | W15 |
| --- | --- | --- | --- | --- | --- |
| Table Row (60s) | 4×11-13 BW | 4×12-14 BW | 2×11-13 BW | 4×10-12 BW | 4×10-12 BW |
| Bird Dog (45s) | 3×18-23 BW | 3×19-24 BW | 2×18-23 BW | Dead Bug 3×40-55s BW | Plank 3×40-55s BW |
| Reverse Crunch (45s) | 3×18-23 BW | 3×19-24 BW | 2×18-23 BW | 3×17-22 BW | 3×17-22 BW |
- **Wednesday** — Rest day · optional cardio. optional: Active Recovery Walk or Light Swim (easy) 25 min, effort 3/10.

#### P11 Dumbbells-and-bench woman 30, muscle, novice, max 12 kg, 3 days, 30-45
- Weekly sets per muscle, main muscle only — week 1: quads 16, back 14, chest 11, core 6, hamstrings 4, shoulders 3; week 7: quads 15, back 12, chest 9, hamstrings 3, glutes 3, shoulders 3, core 2; week 16: quads 10, back 8, chest 6, hamstrings 2, core 2, glutes 2, shoulders 2.
- Same, app's own count (a set counts for every muscle it lists) — week 1: shoulders 25, glutes 23, quads 16, chest 14, triceps 14, back 14, core 13, biceps 11, hamstrings 10; week 7: glutes 21, shoulders 20, quads 15, core 14, hamstrings 12, chest 12, triceps 12, back 12, biceps 9, erectors 6.
- Printed effort — week 1 RPE 5-6; week 3: 6-7; week 7: 7-8; week 11: 7-8.

**Monday** — Full Body Strength (week 1: 42 min). 

| Week 1 exercise (rest) | W1 | W2 | W4 deload | W7 | W15 |
| --- | --- | --- | --- | --- | --- |
| Single-Leg Dumbbell RDL (60s) | 4×11-13 8kg/side | 4×13-15 8kg/side | 2×13-15 6kg/side | Romanian Deadlifts 3×12-14 10kg/hand | Romanian Deadlifts 3×13-15 10kg/hand |
| Dumbbell Bench Press (60s) | 4×11-13 6kg/hand | 4×13-15 6kg/hand | 2×13-15 4kg/hand | 3×12-14 8kg/hand | 3×13-15 8kg/hand |
| Bent-Over Dumbbell Row (60s) | 4×11-13 6kg/hand | 4×13-15 6kg/hand | 2×13-15 4kg/hand | Dumbbell Rows 3×12-14 8kg/hand | Dumbbell Rows 3×13-15 10kg/hand |
| Dumbbell Lateral Lunge (60s) | 3×11-13 4kg/hand | 3×13-15 4kg/hand | 2×13-15 2kg/hand | Dumbbell Reverse Lunge 3×13-15 4kg/hand | Bulgarian Split Squats 3×13-15 4kg/hand |
| Side Plank (45s) | 3×30-45s BW | 3×35-50s BW | 2×30-45s BW | Bird Dog 3×17-22 BW | Hollow Body Hold 3×40-55s BW |

**Wednesday** — Full Body Strength (week 1: 42 min). 

| Week 1 exercise (rest) | W1 | W2 | W4 deload | W7 | W15 |
| --- | --- | --- | --- | --- | --- |
| Goblet Squats (60s) | 3×11-13 8kg | 3×13-15 8kg | 2×13-15 6kg | 3×12-14 10kg | 3×13-15 12kg |
| Dumbbell Floor Press (60s) | 3×11-13 6kg/hand | 3×13-15 6kg/hand | 2×13-15 4kg/hand | Dumbbell Squeeze Press 3×13-15 4kg/hand | Single-Arm Dumbbell Bench Press 3×13-15 8kg/side |
| Dumbbell Rows (60s) | 3×11-13 6kg/hand | 3×13-15 6kg/hand | 2×13-15 4kg/hand | Bent-Over Dumbbell Row 3×12-14 8kg/hand | Bent-Over Dumbbell Row 3×13-15 10kg/hand |
| Dumbbell Reverse Lunge (60s) | 3×11-13 4kg/hand | 3×13-15 4kg/hand | 2×13-15 2kg/hand | Walking Lunges 3×12-14 6kg/hand | Dumbbell Lateral Lunge 3×13-15 4kg/hand |
| Dumbbell Pullover (45s) | 3×10-15 4kg | 3×12-17 4kg | 2×12-17 2kg | 3×15-20 4kg | 3×15-20 4kg |
| Plank (45s) | 3×30-45s BW | 3×35-50s BW | 2×30-45s BW | Plank Shoulder Taps 2×17-22 BW | Bird Dog 2×17-22 BW |

**Friday** — Full Body Strength (week 1: 43 min). 

| Week 1 exercise (rest) | W1 | W2 | W4 deload | W7 | W15 |
| --- | --- | --- | --- | --- | --- |
| Dumbbell Front Squat (60s) | 4×11-13 4kg/hand | 4×13-15 4kg/hand | 2×13-15 2kg/hand | Goblet Squats 3×12-14 10kg | Goblet Squats 3×13-15 12kg |
| Dumbbell Squeeze Press (60s) | 4×11-13 4kg/hand | 4×13-15 4kg/hand | 2×13-15 2kg/hand | Neutral-Grip Dumbbell Press 3×12-14 6kg/hand | Dumbbell Bench Press 3×13-15 8kg/hand |
| Bent-Over Dumbbell Row (60s) | 4×11-13 6kg/hand | 4×13-15 6kg/hand | 2×13-15 4kg/hand | Dumbbell Rows 3×12-14 8kg/hand | Dumbbell Rows 3×13-15 10kg/hand |
| Bulgarian Split Squats (60s) | 3×11-13 4kg/hand | 3×13-15 4kg/hand | 2×13-15 2kg/hand | 3×13-15 4kg/hand | 3×13-15 4kg/hand |
| Dumbbell Shoulder Press (60s) | 3×11-13 4kg/hand | 3×13-15 4kg/hand | 2×13-15 2kg/hand | Half-Kneeling Single-Arm Dumbbell Press 3×12-14 4kg/side | 3×13-15 4kg/hand |
- **Tuesday** — Rest day · optional cardio. optional: Active Recovery Walk or Light Swim (easy) 25 min, effort 3/10.

#### P12 Busy intermediate woman 41, 20-30 minutes, gym, 3 days
- Weekly sets per muscle, main muscle only — week 1: chest 9, back 9, quads 8, core 5, hamstrings 3; week 7: chest 9, quads 8, back 8, core 4, hamstrings 3; week 16: quads 6, back 6, chest 4, core 2, hamstrings 2, triceps 2, glutes 2.
- Same, app's own count (a set counts for every muscle it lists) — week 1: shoulders 15, quads 11, glutes 11, core 11, chest 9, triceps 9, back 9, biceps 9, hamstrings 6, erectors 3; week 7: shoulders 14, glutes 11, back 11, core 10, chest 9, triceps 9, quads 8, biceps 8, hamstrings 6, erectors 3.
- Printed effort — week 1 RPE 5-6; week 3: 6-7; week 7: 7-8; week 11: 8-9.

**Monday** — Full Body Strength (week 1: 30 min). 

| Week 1 exercise (rest) | W1 | W2 | W4 deload | W7 | W15 |
| --- | --- | --- | --- | --- | --- |
| Barbell Squats (120s) | 3×9-11 40kg | 3×9-11 42.5kg | 2×11-13 32.5kg | Front Squat 3×6-8 45kg | Front Squat 3×6-8 45kg |
| A1 Dumbbell Bench Press (60s) | 3×11-13 10kg/hand | 3×13-15 10kg/hand | 2×13-15 8kg/hand | Dumbbell Floor Press 3×12-14 12kg/hand | Incline Barbell Bench Press 3×12-14 22.5kg |
| A2 Smith Machine Bent-Over Row (alternate) | 3×11-13 22.5kg | 3×13-15 22.5kg | 2×11-13 20kg | T-Bar Row Machine 3×12-14 27.5kg | Bent-Over Dumbbell Row 3×13-15 14kg/hand |
| Dead Bug (45s) | 3×30-45s BW | 2×35-50s BW | 2×30-45s BW | Hollow Body Hold 2×40-55s BW | Plank 2×40-55s BW |

**Wednesday** — Full Body Strength (week 1: 29 min). 

| Week 1 exercise (rest) | W1 | W2 | W4 deload | W7 | W15 |
| --- | --- | --- | --- | --- | --- |
| Trap Bar Deadlift (120s) | 3×9-11 52.5kg | 3×9-11 55kg | 2×11-13 40kg | Deadlifts 3×6-8 67.5kg | Deadlifts 3×6-8 72.5kg |
| A1 Incline Dumbbell Press (60s) | 3×11-13 10kg/hand | 3×13-15 10kg/hand | 2×13-15 8kg/hand | Incline Machine Press 3×12-14 27.5kg | Single-Arm Dumbbell Bench Press 3×12-14 12kg/side |
| A2 Bent-Over Dumbbell Row (alternate) | 3×11-13 12kg/hand | 2×13-15 12kg/hand | 2×13-15 8kg/hand | Chest-Supported Row 3×12-14 14kg/hand | Iso-Lateral High Row 3×12-14 27.5kg |
| Single-Leg Leg Press (60s) | 2×11-13 42.5kg/side | 2×13-15 42.5kg/side | 2×13-15 30kg/side | 2×12-14 50kg/side | 2×13-15 57.5kg/side |

**Friday** — Full Body Strength (week 1: 29 min). 

| Week 1 exercise (rest) | W1 | W2 | W4 deload | W7 | W15 |
| --- | --- | --- | --- | --- | --- |
| Front Squat (120s) | 3×9-11 32.5kg | 3×9-11 35kg | 2×11-13 27.5kg | Barbell Squats 3×6-8 52.5kg | Barbell Squats 3×6-8 57.5kg |
| A1 Smith Machine Bench Press (60s) | 3×11-13 22.5kg | 3×13-15 22.5kg | 2×11-13 20kg | Barbell Floor Press 3×12-14 27.5kg | Close-Grip Bench Press 3×12-14 22.5kg |
| A2 Single-Arm Lat Pulldown (alternate) | 3×11-13 12.5kg/side | 3×13-15 12.5kg/side | 2×13-15 10kg/side | Iso-Lateral Pulldown 2×12-14 27.5kg | 2×13-15 15kg/side |
| Plank (45s) | 2×30-45s BW | 2×35-50s BW | 2×30-45s BW | Plank Shoulder Taps 2×17-22 BW | Bird Dog 2×17-22 BW |
- **Tuesday** — Rest day · optional cardio. optional: Active Recovery Walk or Light Swim (easy) 25 min, effort 3/10.

#### P13 Boy 16, muscle, beginner, gym, 3 days
- Weekly sets per muscle, main muscle only — week 1: quads 15, back 12, chest 9, core 5, glutes 3, shoulders 3; week 7: quads 15, back 12, chest 6, core 4, glutes 3, triceps 3, shoulders 3; week 16: quads 10, back 8, chest 6, glutes 4, core 2, shoulders 2.
- Same, app's own count (a set counts for every muscle it lists) — week 1: glutes 18, quads 18, shoulders 15, hamstrings 12, chest 12, triceps 12, back 12, biceps 12, core 11, erectors 3; week 7: shoulders 23, glutes 18, quads 18, hamstrings 15, triceps 12, back 12, biceps 12, core 10, chest 9, erectors 3.
- Printed effort — week 1 RPE 5-6; week 3: 6-7; week 7: 6-7; week 11: 6-7.

**Monday** — Full Body Strength (week 1: 52 min). conditioning: Easy Cooldown Walk (easy) 8 min, effort 2/10

| Week 1 exercise (rest) | W1 | W2 | W4 deload | W7 | W15 |
| --- | --- | --- | --- | --- | --- |
| Sumo Deadlift (120s) | 3×11-13 22.5kg | 3×11-13 25kg | 2×11-13 20kg | 3×8-10 35kg | 3×8-10 45kg |
| Chest Press Machine (60s) | 3×11-13 10kg | 3×13-15 10kg | 2×13-15 7.5kg | Close-Grip Bench Press 3×12-14 20kg | Dumbbell Floor Press 3×12-14 8kg/hand |
| Neutral-Grip Seated Cable Row (60s) | 3×11-13 10kg | 3×13-15 10kg | 2×13-15 7.5kg | Seated Cable Row 3×12-14 15kg | Single-Arm Cable Row 3×13-15 10kg/side |
| Dumbbell Lateral Lunge (60s) | 3×11-13 4kg/hand | 3×13-15 4kg/hand | 2×13-15 2kg/hand | Dumbbell Reverse Lunge 3×12-14 6kg/hand | Walking Lunges 3×13-15 4kg/hand |
| Cable Crunch (45s) | 3×10-15 7.5kg | 3×12-17 7.5kg | 2×12-17 5kg | Ab Crunch Machine 2×14-19 7.5kg | Ab Crunch Machine 2×15-20 7.5kg |

**Wednesday** — Full Body Strength (week 1: 47 min). 

| Week 1 exercise (rest) | W1 | W2 | W4 deload | W7 | W15 |
| --- | --- | --- | --- | --- | --- |
| Barbell Squats (120s) | 3×11-13 20kg | 3×13-15 20kg | 2×11-13 20kg | 3×8-10 30kg | 3×8-10 40kg |
| Incline Dumbbell Press (60s) | 3×11-13 4kg/hand | 3×13-15 4kg/hand | 2×13-15 2kg/hand | Incline Machine Press 3×12-14 15kg | Single-Arm Dumbbell Bench Press 3×12-14 8kg/side |
| Iso-Lateral High Row (60s) | 3×11-13 10kg | 3×13-15 10kg | 2×13-15 7.5kg | Landmine Row 3×12-14 20kg | Seated Cable Row 3×13-15 17.5kg |
| Single-Leg Leg Press (60s) | 3×11-13 12.5kg/side | 3×13-15 12.5kg/side | 2×13-15 10kg/side | 3×12-14 15kg/side | 3×12-14 20kg/side |
| Lat Pulldown (60s) | 3×11-13 10kg | 3×13-15 10kg | 2×13-15 7.5kg | Single-Arm Lat Pulldown 3×12-14 10kg/side | 3×13-15 12.5kg |
| Plank (45s) | 2×30-45s BW | 2×35-50s BW | 2×30-45s BW | Plank Shoulder Taps 2×17-22 BW | Bird Dog 2×17-22 BW |

**Friday** — Full Body Strength (week 1: 45 min + 8 optional). optional: Mobility & Movement Prep Flow 8 min, effort 2/10

| Week 1 exercise (rest) | W1 | W2 | W4 deload | W7 | W15 |
| --- | --- | --- | --- | --- | --- |
| Barbell Squats (120s) | 3×11-13 20kg | 3×13-15 20kg | 2×11-13 20kg | 3×8-10 30kg | 3×8-10 40kg |
| Barbell Floor Press (60s) | 3×11-13 20kg | 3×13-15 20kg | 2×11-13 20kg | Chest Press Machine 3×12-14 12.5kg | Dumbbell Bench Press 3×13-15 8kg/hand |
| Seated Machine Row (60s) | 3×11-13 10kg | 3×13-15 10kg | 2×13-15 7.5kg | Single-Arm Cable Row 3×12-14 10kg/side | Smith Machine Bent-Over Row 3×12-14 20kg |
| Walking Lunges (60s) | 3×11-13 4kg/hand | 3×13-15 4kg/hand | 2×13-15 2kg/hand | Bulgarian Split Squats 3×12-14 6kg/hand | Dumbbell Reverse Lunge 3×13-15 6kg/hand |
| Landmine Press (60s) | 3×11-13 20kg | 3×13-15 20kg | 2×11-13 20kg | Shoulder Press Machine 3×12-14 15kg | Smith Machine Shoulder Press 3×12-14 20kg |

#### P14 Man 58, high blood pressure, low recovery, intermediate, 4 days
- Weekly sets per muscle, main muscle only — week 1: back 11, quads 9, core 7, chest 6, shoulders 3, glutes 3, hamstrings 3, biceps 3; week 7: back 13, quads 9, chest 6, hamstrings 6, shoulders 3, core 3, biceps 3, glutes 2; week 16: back 10, quads 6, chest 4, shoulders 4, hamstrings 4, glutes 2, biceps 2, core 2.
- Same, app's own count (a set counts for every muscle it lists) — week 1: core 15, shoulders 14, back 13, quads 12, glutes 11, biceps 10, chest 9, triceps 9, hamstrings 6, erectors 3; week 7: core 18, glutes 16, back 16, shoulders 11, quads 11, biceps 10, triceps 9, hamstrings 9, chest 6, erectors 5.
- Printed effort — week 1 RPE 5-6; week 3: 6-7; week 7: 7-8; week 11: 7-8.

**Monday** — Push & Press (week 1: 46 min). conditioning: Easy Cycling or Incline Walk (easy) 10 min, effort 4/10

| Week 1 exercise (rest) | W1 | W2 | W4 deload | W7 | W15 |
| --- | --- | --- | --- | --- | --- |
| Barbell Bench Press (120s) | 3×8-10 50kg | 3×8-10 55kg | 2×8-10 40kg | 3×6-8 62.5kg | 3×6-8 62.5kg |
| Landmine Press (60s) | 3×9-11 32.5kg | 3×9-11 35kg | 2×11-13 25kg | Push Press 3×6-8 40kg | Single-Arm Kettlebell Press 3×10-12 16kg/side |
| Neutral-Grip Dumbbell Press (60s) | 3×9-11 20kg/hand | 3×11-13 20kg/hand | 2×11-13 14kg/hand | 3×11-13 24kg/hand | 3×6-8 26kg/hand |
| Plank Shoulder Taps (45s) | 3×15-18 BW | 3×16-19 BW | 2×15-18 BW | Side Plank 3×40-55s BW | Copenhagen Plank 3×40-55s BW |

**Tuesday** — Pull & Hinge (week 1: 43 min + 9 optional). conditioning: Rowing Intervals — 6 rounds of 20s hard / 40s easy 10 min, effort 7/10

| Week 1 exercise (rest) | W1 | W2 | W4 deload | W7 | W15 |
| --- | --- | --- | --- | --- | --- |
| Sumo Deadlift (120s) | 3×8-10 97.5kg | 3×8-10 102.5kg | 2×8-10 75kg | Deadlifts 3×6-8 122.5kg | Deadlifts 3×6-8 125kg |
| Iso-Lateral Pulldown (60s) | 2×9-11 47.5kg | 2×9-11 52.5kg | 2×11-13 40kg | Lat Pulldown 2×6-8 62.5kg | 2×6-8 62.5kg |
| Renegade Row (60s) | 2×9-11 10kg/hand | 2×11-13 10kg/hand | 2×11-13 8kg/hand | 2×11-13 12kg/hand | 2×11-13 14kg/hand |
| Seated Leg Curl (45s) | 3×12-15 37.5kg | 3×12-15 42.5kg | 2×14-17 30kg | Iso-Lateral Kneeling Leg Curl 3×16-19 22.5kg/side | 3×15-18 42.5kg |

**Thursday** — Squat & Carry (week 1: 35 min + 17 optional). optional: Mobility & Movement Prep Flow 17 min, effort 2/10

| Week 1 exercise (rest) | W1 | W2 | W4 deload | W7 | W15 |
| --- | --- | --- | --- | --- | --- |
| Front Squat (120s) | 3×8-10 60kg | 3×8-10 65kg | 2×8-10 50kg | Barbell Squats 3×6-8 85kg | Barbell Squats 3×6-8 87.5kg |
| Suitcase Carry (60s) | 2×40m 24kg/side | 2×40m 26kg/side | 2×40m 20kg/side | Trap Bar Carry 2×50m 57.5kg | Overhead Carry 2×50m 22kg/side |
| Single-Leg Leg Press (60s) | 3×9-11 40kg/side | 3×9-11 42.5kg/side | 2×11-13 32.5kg/side | 3×11-13 47.5kg/side | 3×10-12 50kg/side |
| Single-Leg Leg Extension (45s) | 3×12-15 17.5kg/side | 3×14-17 17.5kg/side | 2×14-17 12.5kg/side | Leg Extensions 3×13-16 42.5kg | Leg Extensions 3×15-18 42.5kg |

**Friday** — Upper Pull & Core (week 1: 43 min + 9 optional). conditioning: Incline Walk or Cycling (easy) 10 min, effort 4/10

| Week 1 exercise (rest) | W1 | W2 | W4 deload | W7 | W15 |
| --- | --- | --- | --- | --- | --- |
| Chin-Ups (120s) | 3×8-10 BW | 3×9-11 BW | 2×8-10 BW | Pull-Ups 3×8-10 BW+5kg | Pull-Ups 3×8-10 BW+5kg |
| T-Bar Row Machine (60s) | 2×9-11 47.5kg | 2×9-11 52.5kg | 2×11-13 40kg | T-Bar Rows 2×6-8 62.5kg | Chest-Supported Row 2×6-8 32kg/hand |
| Dumbbell Shrugs (45s) | 2×12-15 20kg/hand | 2×14-17 20kg/hand | 2×14-17 14kg/hand | Machine Shrug 2×12-15 62.5kg | Smith Machine Shrug 2×12-15 62.5kg |
| Machine Preacher Curl (45s) | 3×12-15 17.5kg | 3×14-17 17.5kg | 2×14-17 12.5kg | Preacher Curl (EZ bar) 3×16-19 20kg | Bayesian Cable Curl 3×16-19 10kg/side |
| Side Plank (45s) | 2×30-45s BW | 2×35-50s BW | 2×30-45s BW | Bird Dog 2×14-17 BW | Dead Bug 2×40-55s BW |

#### P15 Advanced woman 33, general strength, functional style, 6 days, 90+
- Weekly sets per muscle, main muscle only — week 1: back 41, core 38, chest 34, quads 33, glutes 28, hamstrings 13, shoulders 9, triceps 7, calves 6, biceps 3; week 7: back 42, quads 33, core 33, chest 32, glutes 27, shoulders 10, hamstrings 9, triceps 7, calves 6, erectors 3, biceps 2; week 16: core 26, back 20, quads 14, chest 14, glutes 14, shoulders 8, triceps 6, hamstrings 6, calves 4, biceps 2.
- Same, app's own count (a set counts for every muscle it lists) — week 1: core 86, glutes 73, shoulders 67, quads 49, back 47, hamstrings 47, triceps 44, chest 38, biceps 37, calves 16, erectors 12; week 7: core 83, shoulders 77, glutes 69, hamstrings 55, quads 50, back 50, triceps 43, chest 40, biceps 34, calves 13, erectors 12.
- Printed effort — week 1 RPE 5-6; week 3: 6-7; week 7: 7-8; week 11: 8-9.

**Monday** — Full Body Power (week 1: 105 min). conditioning: EMOM · 8 min: Kettlebell Swings, Step-Ups (Bodyweight), Decline Push-Ups 8 min, effort 7/10

| Week 1 exercise (rest) | W1 | W2 | W4 deload | W7 | W15 |
| --- | --- | --- | --- | --- | --- |
| Single-Arm Dumbbell Bench Press (60s) | 4×11-13 10kg/side | Front Squat 5×8-9 35kg | Front Squat 2×10-11 27.5kg | Barbell Squats 5×6-7 52.5kg | Barbell Squats 4×3-4 60kg |
| Renegade Row (60s) | 4×11-13 6kg/hand | Single-Arm Dumbbell Bench Press 4×13-15 10kg/side | Single-Arm Dumbbell Bench Press 2×13-15 8kg/side | Barbell Floor Press 4×11-13 27.5kg | Dumbbell Bench Press 4×10-12 18kg/hand |
| Step-Ups (60s) | 4×11-13 8kg/hand | Renegade Row 4×13-15 6kg/hand | Renegade Row 2×13-15 4kg/hand | Renegade Row 4×12-14 8kg/hand | Renegade Row 3×11-13 8kg/hand |
| Suitcase Deadlift (60s) | 4×11-13 16kg/side | Step-Ups 4×13-15 8kg/hand | Step-Ups 2×13-15 6kg/hand | Walking Lunges 4×12-14 10kg/hand | Reverse Hyper Machine 3×10-12 27.5kg |
| Single-Arm Lat Pulldown (60s) | 4×11-13 12.5kg/side | Suitcase Deadlift 4×13-15 16kg/side | Suitcase Deadlift 2×13-15 12kg/side | Back Extension Machine 3×8-10 42.5kg | 3×11-13 17.5kg/side |
| Single-Leg Glute Bridge (60s) | 4×11-13 BW | Single-Arm Lat Pulldown 4×13-15 12.5kg/side | Single-Arm Lat Pulldown 2×13-15 10kg/side | Single-Arm Lat Pulldown 4×12-14 15kg/side | Hip Thrust 3×6-8 40kg |
| Lat Pulldown (60s) | 4×11-13 22.5kg | Single-Leg Glute Bridge 4×12-14 BW | Single-Leg Glute Bridge 2×11-13 BW | Barbell Glute Bridge 3×8-10 37.5kg | 3×11-13 30kg |
| Kettlebell Swing (Heavy) (60s) | 4×11-13 12kg | Lat Pulldown 4×13-15 22.5kg | Lat Pulldown 2×13-15 15kg | Lat Pulldown 3×12-14 27.5kg | 3×11-13 16kg |
| Chest Dips (60s) | 4×11-13 BW | Kettlebell Swing (Heavy) 4×13-15 12kg | Kettlebell Swing (Heavy) 2×13-15 8kg | Kettlebell Swing (Heavy) 3×12-14 14kg | 3×8-10 BW+17.5kg |
| Copenhagen Plank (45s) | 2×30-45s BW | Chest Dips 4×12-14 BW | Chest Dips 2×11-13 BW | Chest Dips 3×10-12 BW | Pallof Press 3×10-13 BW |
| — | — | Copenhagen Plank 2×35-50s BW | Copenhagen Plank 2×30-45s BW | Dead Bug 3×40-55s BW | — |
- **Tuesday** — Push & Press, 89 min, 11 exercises, 39 working sets. optional: Easy Cooldown Walk (easy) 12 min, effort 2/10
- **Wednesday** — Pull & Hinge, 94 min, 11 exercises, 42 working sets. 
- **Thursday** — Squat & Carry, 79 min, 10 exercises, 34 working sets. optional: Easy Cooldown Walk (easy) 22 min, effort 2/10
- **Friday** — Full Body Power, 92 min, 11 exercises, 42 working sets. 
- **Saturday** — Conditioning & Core, 50 min, 4 exercises, 12 working sets. optional: Easy Cooldown Walk (easy) 50 min, effort 2/10
- **Sunday** — Rest day · optional cardio. optional: Active Recovery Walk or Light Swim (easy) 25 min, effort 3/10.

### Inferences

- Volume is driven mostly by session length and number of days; level changes it less (61 to 81 sets across all four levels at four days, 45-60 minutes).
- The strength block lowers weekly sets rather than raising them, and sets are flat inside each block, so within a block progress has to come from weight, reps and effort.

### Gaps

- The plans were generated without logged data, so they show what is printed on day one.
- Fifteen invented people are illustrations, not a sample of real users.

## 3. What exactly moves a weight up, holds it or brings it down, on the day and in the printed weeks ahead?

### Takeaway

Day one's weight is an estimate from body weight, sex, level and age, discounted, then corrected by a testing week. After that the rule is "hit the top of the rep range on every set and the weight goes up a step". "Too hard", a set below the range or a session cut short holds it; two such sessions running bring it down. The weeks ahead are rewritten from what was lifted, usually upward. In simulation, when the card named a target and it was hit, the weight rose every time inside a block; on small weights the target itself moves to more reps first, so the weight can sit still for weeks.

### Cited Findings

**The first weight**
- One-rep max = body weight × a strength standard for sex and level, then × an age factor, then × a percentage for the reps and effort (`load-prescription.ts:293-406`). Examples, as multiples of body weight (beginner / some / experienced / advanced): men's squat 0.75 / 1.25 / 1.5 / 2.0; women's squat 0.5 / 0.75 / 1.0 / 1.5; men's bench 0.5 / 0.75 / 1.0 / 1.5; men's deadlift 1.0 / 1.5 / 2.0 / 2.5. Other lifts are fractions of those.
- In the testing week that is cut to 55% / 70% / 85% / 85% by level, and to at most 70% from age 60 or if age is unknown (`:1769-1794`). Knee-injury leg weights are cut a further fifth (`:2349`).
- Lowest and highest weights: bar 20 kg, dumbbell 2 kg; dumbbell 50 kg a hand, kettlebell 48 kg, bar 300 kg, cable stack 100 kg, leg press 400 kg (`:896, 945-986`). A stated kit limit wins.
- **Testing week.** Each day's main lift builds up inside the session (40% × 8, 60% × 5, 80% × 3) to a first real set, "2 or 3 left in the tank" (`calibration-ramp.ts:57`). Beginners, over-60s and people with some experience on lower-back-heavy lifts get a gentler version (empty bar × 8, then 60% × 5). It is not used for a deload, a first session back, a sore joint, "Other" injuries, pregnancy, unknown level, or 20-30 minute sessions (`:100-120`). Other lifts aim for three reps left, and Easy / About right / Hard moves the next set. Week 2 is set from what was logged (`calibration-anchor.ts:103-232`).
- Someone who types a recent squat, bench or deadlift set skips the testing week (not a beginner). The advanced example man did.

**On the day (the card)**, all in `progression-engine.ts` unless said

| What happened last time | What today's weight does |
|---|---|
| Every set reached the top of its range | Up one step (`:970-1016`), or, where the step is large for a small weight, the rep target goes up first |
| Any set 2+ over the top, or first three sessions on the lift, or more than 15% too light | Up two steps, never more than 10% (lower-body compound) or 5% (everything else) in a session (`:579-621`; `outgrown.ts:22-40`) |
| "Too easy" | A find-your-weight session starting 10% up (`:556`) |
| Last set 3+ over, or top on all sets twice with no answer | Asks "one step or two?" (`:991-1006`) |
| "About right" twice at the same weight | Up one step (`:1020-1027`) |
| Within the range, not at the top | Same weight, more reps wanted |
| "Too hard", any set under the range, session cut short, or a red-flag symptom | Hold (`:467-474, 911-937`) |
| Two such sessions running, or best set 3+ short | Down one step (`:914-926`) |
| Deload week | 70% of the last heavy week; afterwards resumes from the pre-deload weight (`:1293-1322`) |

- A step is about 3.5% for main lifts and 7.5% for others, rounded to the kit: 2.5 kg on a bar, 2 kg a dumbbell, 2.5 kg on a stack (`load-prescription.ts:1407-1572`). Where one step is over 8% of a small weight (12% for a main lift), reps climb first, up to 20 (`reps-first.ts`; `progression-engine.ts:531, 951-959`).
- **One step at most, whatever happened**, for: beginners, people with some experience on lower-back-heavy lifts, a flagged joint, "Other" injuries, a health condition, pregnancy, or level not known (`:651-661`). From 28 weeks pregnant: always hold (`:519, 543`).
- During the session, a set 3+ over the range moves the next set up; 2+ under moves it down about 5% (`set-nudge.ts:29-31`).
- Bodyweight lifts: all sets at the top offers +2.5 kg where a belt is allowed (experienced and above, 10 reps or fewer, up to 35% of body weight), else one more rep up to 20 (`bodyweight-progression.ts:27-29`). At 20 no harder exercise is offered on the card (rulebook note in CLAUDE.md, 11 Dec 2026: "a harder variation, which has no card yet").
- Circuit sets never change a lift's weight (`circuit-sets.ts`).

**The printed weeks ahead**
- With nothing logged, a lift climbs one step a loading week to 10% above its estimate (15% with some experience, 20% for a beginner), then holds the weight while reps or effort move. A new block starts from the last block's average with a small gain by level (5 / 3.5 / 2 / 1%) (`exercise-plan.ts:9221-9238`).
- After each logged session, later weeks are rewritten from the log: up by at most one session's move a week, with a line on screen and an Undo. They come down only when the weight is being held or a log is corrected. Skipped if the health list could not be read, in late pregnancy or pregnancy with no due date, after a red flag, or after a 10-day break (`reforecast.ts:148` onward).
- Week-to-week change in the printed plan, 624 loading-week pairs (`measure:printed-progression`): up 319, held 305 (296 with reps climbing, 9 with nothing moving), down 0. Block to block, the implied best rose in 45 cases, stayed in 1, fell in 2.
- **People the app is cautious with get a bigger first printed jump.** Same man, week 1 → 2 → 3: healthy, bench 47.5 → 50 → 52.5, squat 70 → 72.5 → 75; with high blood pressure or an "Other" injury, bench 47.5 → 52.5 → 55, squat 70 → 75 → 80, then stopping at the estimate and staying flat for longer later (front squat 72.5 throughout blocks 2 and 4, against 72.5 → 80 for the healthy man) (`sens.ts`). The cautious branch uses a 5 kg barbell step (`load-prescription.ts:1817, 2615-2639`); the normal branch caps at 2.5 kg upper and 5 kg lower (`:1471-1479`). This is the plan as printed before logging; the card's own per-session caps still apply once they log.

**Does it work? Simulated logging** (`npx tsx scripts/measure-weights-rise.ts`, run at this commit: 10 invented people × 8 ways of logging, 15 weeks, 20,756 lift-sessions; `out/m-weights-rise.txt`)
- When every set hit the top, the next loading session went up 100% of the time inside a block (163 of 163 for someone who only ticks; 32 of 32 for honest logging), and 100% across a deload or missed week.
- After three or more weeks without that lift: 1 of 18 (ticks), 0 of 5 (honest). This is the ease-back rule and exercise rotation at work.
- Honest loggers: main lower-body lifts +9.1 kg a month on the card, main upper +5.8, other compounds +1.7, small lifts +0.9. By week 15 the card was at 0.99-1.02 of what the simulated person could truly lift, so much of the early rise is catching up from a low start.
- 27% of an honest logger's sessions were more than 15% too light; 51% for someone 25% stronger than the estimate; 11% fell short of the range.
- The broader user simulator found an exception: 91 of 489 people (18.6%) had at least one lift they beat three sessions running that stayed put, because on small weights the target reps widen first (question 7).
- Accessory lifts that never rose over 4+ loading sessions: 28% (ticks), 12% (honest), 25% (someone truly stalled).
- When the main lift passed to its cousin, the cousin started at a median 0.80 of what the person could lift.

### Inferences

- The engine is strongest in weeks 2 onward for someone who logs. Week 1 depends on a formula from body weight and a self-chosen level.
- For small-weight lifters (older, lighter, beginners with dumbbells) progress will mostly be reps, because one dumbbell step is a large share of the weight.

### Gaps

- No real logs were available, so real-life accuracy of starting weights is unknown. The simulated people's strength comes from a model.
- The app's wider user simulator was run at this commit; its results, including cases where a beaten weight did not rise, are under question 7.

## 4. How many working sets a week does each muscle group get, by goal and level, and how does that change across a block?

### Takeaway

An experienced lifter on a muscle goal gets a median of about 16 chest, 19 back, 10 quad and 7 hamstring sets a week, counting each set only for its main muscle; direct arm and calf work is about 3-6 sets. The range is wide because body-part splits and long sessions add a lot of upper-body work. Sets do not rise within a block; they step between blocks and fall by roughly a third in deloads. No weekly target per muscle is set by goal or level.

### Cited Findings

- Method: 192 plans (man, 32, 80 kg, full gym, moderate recovery; 3-5 days, two styles, 45-60 and 60-90 minutes, all goals and levels), medians across 12 plans per row (`vol.ts`, `out/vol.txt`). Two counts are possible. "Main muscle" counts a set once. The app's own tags count a set for every muscle it lists, which roughly doubles or triples shoulders, triceps, biceps and glutes.

**Total working sets a week**

| Goal / level | Week 1 | Week 7 (muscle block) | Week 8 (deload) | Week 11 (third block) | Week 15 |
|---|---|---|---|---|---|
| Muscle, beginner | 70 | 67 | 48 | 69 | 70 |
| Muscle, some experience | 82 | 82 | 58 | 78 | 82 |
| Muscle, experienced | 81 | 92 | 58 | 76 | 91 |
| Muscle, advanced | 93 | 96 | 56 | 78 | 96 |
| Fat loss, beginner → advanced | 67 / 84 / 83 / 87 | 66 / 83 / 83 / 91 | 50 / 58 / 58 / 60 | 70 / 82 / 83 / 87 | 67 / 83 / 81 / 91 |
| General strength, beginner → advanced | 67 / 84 / 83 / 89 | 68 / 82 / 91 / 98 | 50 / 56 / 56 / 62 | 70 / 76 / 74 / 76 | 70 / 82 / 72 / 69 |
| Conditioning, beginner → advanced | 60 / 80 / 78 / 79 | 60 / 77 / 78 / 78 | 42 / 56 / 54 / 56 | 59 / 77 / 75 / 86 | 60 / 77 / 78 / 78 |

**Sets per muscle in week 7, main muscle only: median [lowest-highest]**

| Goal / level | Chest | Back | Shoulders | Quads | Hamstrings | Glutes | Biceps | Triceps | Calves | Trunk |
|---|---|---|---|---|---|---|---|---|---|---|
| Muscle, beginner | 9 [3-21] | 14 [8-18] | 8 [2-14] | 11 [9-15] | 5 [2-6] | 0 [0-3] | 3 [0-6] | 6 [0-12] | 3 [0-3] | 6 [4-14] |
| Muscle, some | 12 [6-24] | 17 [10-23] | 8 [3-21] | 9 [9-15] | 6 [3-12] | 3 [0-9] | 3 [0-6] | 6 [0-12] | 3 [0-6] | 6 [5-17] |
| Muscle, experienced | 16 [8-26] | 19 [12-30] | 10 [2-22] | 10 [10-24] | 7 [3-10] | 3 [0-7] | 3 [0-6] | 6 [0-12] | 3 [0-6] | 8 [5-21] |
| Muscle, advanced | 16 [9-27] | 20 [11-28] | 8 [2-23] | 12 [11-19] | 8 [3-11] | 3 [0-9] | 3 [0-6] | 6 [0-12] | 3 [0-6] | 8 [5-21] |
| Fat loss, beginner | 9 [5-21] | 13 [7-18] | 7 [2-14] | 9 [7-15] | 4 [0-6] | 3 [0-5] | 3 [0-6] | 4 [0-12] | 2 [0-3] | 6 [4-16] |
| Fat loss, some | 12 [6-24] | 16 [9-25] | 9 [3-21] | 12 [9-15] | 6 [0-6] | 3 [0-12] | 3 [0-6] | 6 [3-12] | 3 [0-6] | 6 [5-16] |
| Fat loss, experienced | 12 [6-24] | 18 [10-21] | 9 [3-24] | 12 [9-15] | 6 [3-6] | 3 [0-12] | 3 [0-6] | 6 [0-12] | 3 [0-6] | 9 [5-19] |
| Fat loss, advanced | 13 [8-27] | 18 [11-27] | 7 [3-22] | 14 [10-20] | 7 [3-12] | 3 [0-16] | 3 [0-6] | 6 [0-12] | 3 [0-6] | 9 [6-18] |
| General strength, beginner | 9 [5-21] | 14 [7-19] | 6 [2-14] | 11 [7-15] | 6 [2-9] | 0 [0-3] | 3 [0-6] | 4 [0-12] | 2 [0-3] | 6 [4-14] |
| General strength, some | 12 [6-24] | 17 [9-26] | 9 [3-24] | 12 [9-18] | 6 [0-9] | 3 [0-9] | 3 [0-6] | 6 [0-12] | 3 [0-6] | 6 [3-15] |
| General strength, experienced | 12 [8-27] | 19 [12-25] | 10 [2-22] | 13 [10-20] | 7 [4-12] | 3 [0-11] | 3 [0-6] | 6 [0-12] | 3 [0-6] | 6 [5-20] |
| General strength, advanced | 13 [8-26] | 17 [12-25] | 12 [3-22] | 13 [10-22] | 7 [6-11] | 3 [0-9] | 3 [0-6] | 7 [0-12] | 3 [0-6] | 6 [5-20] |
| Conditioning, beginner | 9 [4-21] | 12 [9-18] | 6 [3-14] | 9 [9-15] | 3 [2-5] | 5 [0-6] | 2 [0-6] | 5 [0-12] | 3 [0-3] | 6 [5-15] |
| Conditioning, some | 9 [4-24] | 14 [9-21] | 9 [3-21] | 9 [9-15] | 6 [0-6] | 3 [0-18] | 3 [0-6] | 6 [3-12] | 3 [0-6] | 6 [3-24] |
| Conditioning, experienced | 9 [4-27] | 15 [10-20] | 9 [3-27] | 9 [9-15] | 6 [3-9] | 6 [0-15] | 3 [0-6] | 6 [0-12] | 3 [0-6] | 6 [5-21] |
| Conditioning, advanced | 9 [4-27] | 15 [8-20] | 9 [3-27] | 9 [9-15] | 6 [3-6] | 6 [3-15] | 3 [0-6] | 6 [0-12] | 3 [0-6] | 9 [6-24] |

**How days, length and style move it (experienced, muscle goal, week 7, one plan each)**

| Days / length / style | Total | Chest | Back | Shoulders | Quads | Hams | Biceps | Triceps | Calves |
|---|---|---|---|---|---|---|---|---|---|
| 3 / 45-60 / hybrid | 56 | 11 | 14 | 3 | 18 | 4 | 0 | 0 | 0 |
| 3 / 45-60 / bodybuilding | 57 | 11 | 13 | 2 | 10 | 6 | 3 | 3 | 3 |
| 4 / 45-60 / hybrid | 73 | 8 | 16 | 9 | 10 | 7 | 6 | 3 | 3 |
| 4 / 60-90 / bodybuilding | 100 | 19 | 19 | 19 | 10 | 9 | 3 | 6 | 6 |
| 5 / 45-60 / bodybuilding | 94 | 20 | 18 | 13 | 10 | 3 | 3 | 12 | 3 |
| 5 / 60-90 / bodybuilding | 127 | 26 | 24 | 22 | 10 | 6 | 3 | 12 | 6 |
| 5 / 60-90 / hybrid | 136 | 16 | 30 | 14 | 19 | 10 | 6 | 7 | 6 |

- **How often a muscle is trained** (week 7, median across 3-5 day plans, any set that lists the muscle): muscle goal, chest 2-3 days, back 2-3, shoulders 4, quads 1-2, hamstrings 2, glutes 2-3, biceps 2, triceps 3, calves 1, trunk 3-4. For some experience and above on a muscle goal, the quad median is **one day a week** (`out/vol.txt`; half of these plans are body-part splits).
- **Across a block:** weeks 1-3 of a block hold the same number of sets (the app's scorer penalises a block whose sets move, rule `sets_not_flat`, `quality-score.ts`). Week 4 falls to about 60-75%, usually two sets an exercise. The strength block carries fewer sets than the muscle blocks.
- **Is there a weekly target per muscle?** None was found by goal or level. Volume comes out of the session template (exercises per session × sets), then ratio rules (push:pull, chest:back) and session caps. The scorer has one check, for a short muscle-goal week with too little chest or back (`short_hypertrophy_upper_starved`), and the persona check asks only that chest, back and legs each get at least 4 sets (`scripts/measure-personas.ts`, rule C17).
- An earlier audit (`docs/audits/weekly-volume-2026-09-18.md`) counted a median of 15 sets a session, 23.6% of sessions above 20, 14.1% above 24 and a maximum of 53. Those predate the later beginner cap and low-recovery trim.

### Inferences

- Quads stay near 10 sets on a bodybuilding split however many days are added, while chest, back and shoulders more than double.
- A three-day hybrid week holds no direct arm or calf work.
- Whether a count looks high or low depends on the counting rule: "shoulders 10" by main muscle is "28" by the app's own tags.

### Gaps

- One body type only (man, 32, full gym, moderate recovery). Women and home kit were seen only in the 15 people.
- Which muscle counts as "main" is the first one listed for each exercise in the catalogue; it is not a scientific weighting.

## 5. What happens to the plan when sessions are missed, when a block goes badly, or when the person reports fatigue or pain?

### Takeaway

One missed session changes nothing. Bigger problems bring an offer, never an automatic change: an easier rest of week, a shorter week, a repeated block or a restart. After a break, weights ease automatically by how long it was. Pain is sorted into three kinds, and the serious kind changes nothing except to say see a professional. Two gaps between what the coach is told and what happens: reduced sets after a month off are not applied, and nothing prompts a new plan after week 16.

### Cited Findings

**Missed sessions and breaks**
- One missed session: the plan is unchanged and it can be moved to another day. Two or more missed this week: an offer to keep the main lifts and drop the small extras. A whole week missed: an offer to do that week again (`smart-blocks.ts:35-216`).
- Time off (`layoff.ts:41-46`), applied automatically to today's weights: under 10 days nothing; 10-20 days repeat last weights, except that up to 14 days off a step already earned still goes up (`todays-card-weights.ts:442-445`, a 22 Dec 2026 decision; in the simulation 11 of 36 people coming back met this); 3-6 weeks 90%; 6-12 weeks 80%; 12+ weeks 80% plus an offer to restart from week 1. The same applies to a single lift not done for a while (`:74`).
- **Code and notes disagree.** The coach is told: "After 28 days or more off, the first week back has about 65% of the working sets and the second about 85%" (`supabase/functions/_shared/app-decisions.ts:297`). The functions that would do it (`layoff.ts:170, 186`) are called only from a test file (`grep -rn "returnSets" src supabase scripts`), and `docs/handover/smart-blocks-phase1.md:12` says "READER ONLY". So weights ease; the number of sets does not.

**A block that went badly** (`smart-blocks.ts:35-216`)
- Judged in the first week of the next block, with at least four sessions scheduled. Under 25% done: offer to restart. Under 60%, or under two thirds with main lifts down 5% or more: offer to repeat the block, making the plan four weeks longer. Lifts merely flat: move on.
- One tap, with Undo; nothing happens until tapped. Silent while paused, pregnant, after a red flag, when a restart is already offered, or in the testing week.

**Fatigue**
- Two of four signs together (reps falling two sessions running, resting heart rate 5+ above usual for three mornings, short nights, two sessions rated 9-10) offer an easier rest of the week: about 40% fewer sets, main lifts at least two sets, effort at most 7 (`smart-blocks-apply.ts:185-204`).
- A readiness check of four taps (sleep, energy, soreness, stress) appears only when a sign is present, not before every session. Two worst answers, or 5 of 8 points, offers a lighter session today at the same weights (`readiness.ts:37-131`).
- Heart-rate and sleep signs need the phone app and a watch. A short night is under 7 hours and an hour or more under usual (`sleep-nights.ts:33-34`).

**Pain** (`edit-reason.ts:246-336`)
- A niggle: that area is eased off for 7 days, then goes back by itself. There a while: goes on the injuries list and future plans avoid it. Sharp, one-sided or getting worse: a sentence naming a professional; the plan is not changed; cheerful messages stop for 48 hours.
- What an injury does: removes the exercises that load the joint, adds rehab drills (knee drills on leg days only) and lowers some weights. Example: a back flag removes barbell squats, deadlifts, bent rows and overhead press; a knee flag removes squats, lunges and leg extensions and adds Spanish squats and short-range knee work (`cat.ts`).

**Short on time and pausing**
- "I only have N minutes" keeps the main lift whole and cuts extras from the end (`exercise-plan.ts:8574-8700`). A paused plan has nothing due and nothing counted as missed, but its calendar keeps running (`docs/plans/pause-resume-v2.md` describes the credit as not built).

**The end of the plan**
- After week 16 the app stays on week 16, a deload week, for as long as the person keeps training (`calculations.ts:46-62`, whose comment says a new plan after the cycle "is a Phase B / coach concern"; `extra.ts` returned week 16 at 17 and at 30 weeks). Workout reminders stop (`reach-out.ts:217`). No screen or message offering a next plan was found; the route is Profile, "Start a new plan". Logged weights still move on the card.

**Rebuilds.** A changed answer rebuilds from today, keeps trained days and history, and keeps exercises and earned weights unless the new answer rules them out (`keep-his-lifts.ts`).

### Inferences

- The app reacts mostly to clear, multi-sign trouble. A person who trains twice of four planned sessions every week will see offers, but the plan stays a four-day plan unless they accept or change their days.
- For someone without a watch only two of the four fatigue signs can ever appear (falling reps and high session ratings).

### Gaps

- The offers were read in code and in the app's tests, not seen on a live screen.
- Whether the coach chat spots pain or fatigue in free text is model behaviour and was not tested.

## 6. What does the app refuse to do, for whom, and why?

### Takeaway

There are few outright refusals: exercises that clash with a listed injury, exercises on a "never again" list, pregnancy exclusions, weights above a safe or stated kit limit, fewer than 8 reps while pregnant, users under 16, and any plan change on red-flag pain. Everything else is "advise, then allow". The special groups differ in how far the plan bends: older beginners, pregnancy and injuries change a lot; health conditions change effort only; 16-17 year-olds change nothing.

### Cited Findings

**Hard stops** (`swap-advice.ts:61-83`; the same stops cover workouts of the person's own and designed ones, `designer-stops.ts`)

| Refused | For whom | Reason given |
|---|---|---|
| Making an account | Under 16 | App is for 16 and over (`minimum-age.ts:9`) |
| An exercise that loads a listed sore joint | Anyone with that injury listed | The injury |
| A "never again" exercise | Anyone who banned it | Their own choice |
| Jumping, lying flat, face-down, strong twisting or hard ab moves | Pregnant | Safety; a wider list from 28 weeks or with no due date (`pregnancy-rules.ts`) |
| Under 8 reps, or a strength/power block | Pregnant | Same |
| A weight over the kit ceiling or the person's stated limit | Everyone | Implausible or unavailable |
| Any plan change | Sharp, one-sided or worsening pain | Sends to a professional |

**Special groups, as built**
- **First-timers on the walking start** (`starting-out.ts:31-88`, `pathway.ts:52-111`): 20-minute easy walks, +5 minutes a block to a cap of 45; from week 3 two 15-minute unweighted home strength starts; balance work from 65. Only offered to a sedentary beginner with a fat-loss or conditioning goal.
- **Beginners:** at most 18 working sets a session, effort 6-7, no strength block, two build-up sets at most, one step at a time.
- **Beginners from 60** (`older-beginner.ts:36-172`): no barbell, hanging, technical or jumping lifts; balance work; weights cut by age; two optional easy walks. From 65 no landing jumps at any level. An experienced 66-year-old's exercise choices are almost those of a 32-year-old (219 against 221 exercises).
- **16-17 year-olds:** no training difference at all. A 16-year-old's plan was identical to a 32-year-old's in the test, with the same 221-exercise pool. No supervision note or load rule for this age was found in the training code.
- **Pregnancy** (`pregnancy-rules.ts`): the exclusions above; from 28 weeks supported leg work, effort at most 7 and weights held; pelvic floor exercises in every warm-up; no testing-week build-up. The plan pauses at the due date.
- **After birth:** resuming, after the 6-8 week check, offers a restart from week 1. No separate postnatal programme, question or setting was found.
- **Health conditions** (high blood pressure, heart condition, diabetes, blood thinners; `health-conditions.ts`): sets at effort 8 at most, cardio 7, no jumps block, no heart-rate zones. Exercises and sets unchanged. New symptoms are sent to the GP.
- **"Other" injury:** the exercise list is not filtered; the build-up is skipped and weights go up one step at a time.
- **Low recovery** (poor sleep or high stress): about three quarters of the sets, at most four lifting days, no required rest-day cardio.
- **Sport players** (`concurrent-activity.ts:207-258`, `hard-days.ts`): only hard sport, or combat more than twice a week, lowers the volume by one notch. Heavy legs go on the hard class day so other days are light; app-added hard cardio never makes a fourth hard day or two in a row.
- **Runners** (`running.ts:75-99`; `run2.ts`): walk-run from 8 × 60 s to continuous, long run +10% a week, every fourth week lighter. Weeks to goal from nothing: 5k 21, 10k 29, half 38; from a 30-minute base 6, 14, 23. Four days for a 10k is two runs and two lifting days. Minutes and effort only, no pace. Three of the four "from nothing" targets are longer than the 16-week lifting plan.
- **Bodyweight only:** no pull-up bar assumed. Moves progress by reps and slower lowering. 47 possible exercises.
- **Dumbbells only / stated maximum:** weights stop at the stated limit, reps climb instead.
- **20-30 minutes:** main lift and two or three others, median 26 minutes; no in-session build-up test.

**Everything else** is allowed with the reason given first: training on a rest day, two sessions in a day, removing a main lift, extra sets (recorded as the owner's ruling of 28 Nov 2026; `docs/plans/advise-then-allow.md`).

### Inferences

- Someone whose problem is not one of the listed joints or conditions can believe the plan has been adapted to it when only effort and step size have.
- The cautious groups' larger printed second-week step (question 3) sits oddly beside the rule that they move one step at a time.

### Gaps

- The coach's own refusals in chat (medical questions, diagnosis) belong to the companion notes and were not tested here.
- Nothing in the app checks a user's stated age, injury or condition.

## 7. What does the app measure about its own plans, and what do the latest measurements say?

### Takeaway

The app marks every generated plan on six qualities (12 points) and expects at least 7.2. Across 9,216 test plans the average is about 11.7-11.8 and none falls below the floor. The marks check the plan's internal logic, not whether real people get results, and the test grid is one body type. The app's user simulator, run again here on 600 simulated people, is more critical: about 1 person in 5 met a first weight too heavy for someone like them, and about 1 in 4 a bodyweight move they could not really do.

### Cited Findings

**The scorer** (`quality-score.ts:207-1391`)
- Six parts, two points each: fits the time, structure, progression, exercise selection, matches the goal, warm-up fits the session. About 35 rules, for example: warm-up missing, core before the main lift, main lift rested too briefly, deload too heavy, weight and reps both unchanged from one week to the next, pushing and pulling out of balance, no squat / hinge / push / pull in a week, cardio amount wrong for the goal, volume not cut for low recovery.
- It does not mark weekly sets per muscle against a target, weights against a person's real strength, age suitability, injuries (other checks do that) or anything logged.
- Its grid (`quality-grid.ts:41-79`) is one person: man, 30, 178 cm, 80 kg, four days. It varies goal, level, kit, length, style, recovery, cardio feeling and injuries. No women, ages, sports, health conditions, or other day counts.

**Latest numbers**
- Newest, from the notes (`BACKLOG.md:6-15`, 22 Dec 2026): 0 of 9,216 under the floor; plans with at least one unchanged week 4,100 (44%); low recovery not reduced enough 462 (5%); conditioning over its time share 58. This run was not repeated here.
- Committed report file (`quality-report.txt`, last changed 3 Dec 2026 in git, so older than the current weight rules): average 11.73; 9,050 plans at 11-12 and 166 at 10-11; unchanged week 4,568 (49.6%); low recovery 726 (7.9%); push/pull 54.
- "Unchanged week" is high by design according to CLAUDE.md (18 Dec 2026): a lift at its cap repeats exactly. It counts plans with at least one such week, not the share of weeks.
- Constraint audit (`audit-report.txt`, 26 Nov 2026): 17,423 combinations, 100% passed, average 24.9 exercises a week, average session 44 minutes.
- Persona audit, **run here at this commit** (`measure:personas`, 1,100 plans, 23 groups, 31 rules, 1.9 minutes; `out/m-personas.txt`): every plan generated; 0 breaches of the nine safety rules (injuries, pregnancy, older beginners, health caps, set caps); four coaching rules broken by 1 or 2 plans each (session over time 2, thigh balance 2, session short 1, a missing pattern 1).
- User simulator, **run here at this commit** (`npx tsx scripts/sim-users.ts --n 600`, 600 simulated people, 26,477 sessions, 0 crashes; `out/sim-now.txt`), beside the last committed report (11 Dec 2026, commit 66d0bbd, 3,000 people, before the December weight changes). Figures are the share of people who met the problem at least once, not the share of sessions. Rows marked * lean on the simulator's own model of strength. The two runs hold different people, so small differences mean little.

| Check | Now | 11 Dec |
|---|---|---|
| First weight for a lift is too heavy for a typical person giving those answers * | 104 of 489 (21.3%) | 966 of 2,447 (39.5%) |
| First weight too heavy at the lightest the kit goes * | 118 of 489 (24.1%) | 608 of 2,447 (24.8%) |
| After the testing week, a tested lift still does not fit the person * | 136 of 600 (22.7%) | 792 of 2,998 (26.4%) |
| A bodyweight move on the plan is too hard (cannot do half the bottom of the range) * | 158 of 581 (27.2%) | 750 of 2,932 (25.6%) |
| A loaded lift beaten three sessions running did not go up | 91 of 489 (18.6%) | 199 of 2,447 (8.1%) |
| A block-start offer the person took was more than they could lift * | 86 of 470 (18.3%) | 0 of 190 |
| First session back after 10+ days off was heavier than the last one (now deliberate up to 14 days, see question 5) | 11 of 36 (30.6%) | 0 of 212 |
| A set added after Finish lost its "Too easy" answer | 30 of 89 (33.7%) | 143 of 449 (31.8%) |
| A deload lift not lighter than the week before | 42 of 600 (7.0%) | 422 of 3,000 (14.1%) |
| A jump of over 15% between sessions | 20 of 600 (3.3%) | 617 of 3,000 (20.6%) |
| Bodyweight lift chased past 20 reps | 19 of 581 (3.3%) | 171 of 2,932 (5.8%) |
| Session over the time set aside | 1 of 600 | 9 of 3,000 |
| Exercise excluded by injury or pregnancy; weight over a ceiling; missing squat/hinge/push/pull; warm-up not matching the day; rest too short | 0 | 0 to a handful |

  - What the "did not go up" cases look like: small dumbbell or cable weights, where the reps-first rule widens the target instead. Example: beginner, Dumbbell Lateral Lunge 6 kg, 12-14 asked and 16-17 done, then 12-18 asked and 19-20 done, then 12-20 asked and 22-23 done, still 6 kg.
  - What the "heavier after a break" cases look like: one earned kit step up after a missed week, e.g. 14 → 16 kg on a dumbbell press.
  - What the "deload not lighter" cases look like: small cable weights already at the lightest useful setting (7.5 kg and 7.5 kg); a few go up (dumbbell shrugs 10 → 12 kg).
  - The simulator also flags 295 of 600 people for "main lift changed between blocks". That check still enforces an older rule; the change to a close cousin in blocks 2-4 is now deliberate (`main-lift-variation.ts`).
- Weight-rise simulation, run here: see question 3.

**What is recorded about real use.** Sessions, days logged and replies to coach messages are kept to compute retention at weeks 1, 4 and 12 (`docs/plans/measurement.md`). No measured result for real users was found, and the notes say there are no live users beyond testing.

### Inferences

- Scores of 10-12 for nearly every plan mean the scorer no longer separates good plans from average ones; it catches broken ones. The 212-set week scored 11.2 and the 68-year-old's flat 4 kg plan scored 10.
- The scorer would not have seen three things found here: the seven-day failure (the grid is four days), identical plans for a 16-year-old, and the end of the plan at week 16.

### Gaps

- The full quality run was not repeated (45 minutes, excluded by the brief), so the 22 December figures are from the notes.
- The simulator run here used 600 people, not the usual 3,000, and its rates depend on an invented model of strength.
- `measure:volume` and `standards-panel` were not run because they write into the checkout; `measure:compound-order` was started and hit its time limit with no output.
- No outcome data exists to say whether people who follow these plans get stronger, leaner or stay with it.
