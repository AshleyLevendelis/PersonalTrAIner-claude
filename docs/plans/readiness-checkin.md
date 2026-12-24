# The readiness check-in, and the coach looking ahead (phase 2 of 3)

His ruling, 15 Dec 2026: **"When signs look off"** (over "before every session" and over "once a week"). A 10-second
check-in before a session, shown ONLY when the app already sees signs he may be run down, never as a daily nag. From his
answers the app may OFFER a lighter session for today: one tap, Undo, today only, never automatic. Both surfaces through
one controller (phase 1's shape). Phase 1: `docs/plans/smart-blocks.md`.


> **REPLACED IN PART, 24 Dec 2026.** The card of four questions is one line and three buttons under Start session (his "I
> dont like this big wall of questioning"; BACKLOG has the design and the basis). "A bit flat" offers the lighter session;
> the four-answer score below is now the chat's reading of his own message only. When it asks, the quiet rules, the lighter
> session and Undo stand as written.

## Traced first (15 Dec 2026)

- **Lighter today already exists**: `lighter-today.ts` ("make it easier", one set off each exercise, `lightened_from`
  for "Put the full session back") and the coach's `propose_volume_change` scope today. Neither caps effort or protects
  the main lift's sets; both are what HE asks for. The check-in's offer is the app's, from his answers.
- **The signs already have readers**: `smart-blocks.ts` (`fatigueSigns`, `repsFallingTwiceRunning`, `tallySessions`),
  `smart-blocks-facts.ts` (Home's own day count and each session's 1-10), `heart-trends.ts recoveryFlag` (via
  `health-heart.ts readHeartPicture`), `sleep-nights.ts` (via `health-sleep.ts readSleepPicture`, phone app only).
  Phase 1 never passed sleep or resting heart rate into its facts (its hand-over item 3). This does, for both phases.
- **The coach already looks ahead in words**: prompt §3b0 "Ahead and before" (read the last two days and the next two
  before saying yes to more work or a change), and `hard-days.ts` (hard sport days, heavy leg days, back-to-back hard
  days) decides the plan's own hard-day budget. What the coach does NOT get is the app's own reading of the next days:
  it has to infer heavy legs and class clashes from the plan text, and it is never told "the app found a clash".

## What gets built

### 1. The check-in (`readiness.ts` decides, `readiness-controller.ts` is the one controller)

**When it is asked** (CSCS, mine). Any ONE of these signs, read from facts the app already keeps:
1. a run of short nights (the sleep reader's own flag: two or more short nights; phone app);
2. resting heart rate 5+ above his usual three mornings running (`recoveryFlag`; phone app);
3. two or more of the last seven days' sessions missed or rated 9-10 out of 10, counted together (Home's own count);
4. reps falling two sessions running on a main lift at the same weight (phase 1's reader).

One sign is enough to ASK (a question costs ten seconds; T11 needs two signs before the APP changes a week, and here the
answers are the second reading). Without a watch, signs 3 and 4 still ask.

**Never asked** (quiet and one-at-a-time, phase 1's rules plus the day's own): paused, pregnant, within 48 hours of a red
flag, the testing week, the long-break restart on offer, a phase 1 offer on the card, a deload week (already lighter),
the first session back from a break (already eased), a day already made lighter or eased by phase 1's lighter week, a
day with any working set logged or the session started, no session today, already answered (or skipped) today.

**The questions**, one tap each, four rows: Sleep (Good / OK / Poor), Energy (Good / OK / Low), Soreness (None / Some /
Very sore), Stress (Low / Some / High). "Something hurts" sits apart, under the rows, and opens the app's ONE pain triage
(the Tightness sheet's hurt step, `edit-reason.ts HURT_KINDS`): sharp, one-sided or worsening names a professional and
changes nothing. "Skip" closes it for today.

**What the answers decide** (CSCS, mine; a wellness questionnaire's reading, not a measurement). Each answer scores 0
(good), 1 (middling), 2 (worst). A lighter session is OFFERED when two or more answers are at their worst, or the four
add up to 5 or more of 8. Otherwise "train as planned", with one line (one bad answer: "start with your warm-up and
judge the first working set").

**"Lighter" means** (CSCS, mine; T11's deload content applied to one day, smaller on the main lift): every exercise keeps
its weight; the main lift loses at most one working set and never goes under 2 (its progression thread is kept, his 13
Sep "protect the main lift" ruling); every other working exercise takes about 40% fewer sets (phase 1's
`easedSets`, never under 1); every working exercise's effort is capped at RPE 7 (3 reps in the tank, phase 1's
`easedIntensity`); warm-up and prep drills unchanged. Today only, the rest of the week untouched (the "make it easier"
rule: no week-balance pass). It writes the same `lightened_from` mark, so the card's own "Put the full session back"
works, and the session header says it is lighter.

**One controller** (`readiness-controller.ts`): `due()`, `answer()`, `confirm()`, `decline()`, `undo()`, `coachLine()`.
The answers are kept on this phone for the day (no migration). Undo for ten minutes while today's session is as the
Apply left it and nothing is logged (lighter-today's own `undoLighterToday`).

### 2. The coach

- **Told the answers**: one line in the turn's facts when he answered today (`readiness_today`), and what came of it.
- **`propose_readiness_lighter`** (courier, no arguments the model fills): the APP reads how he feels from HIS OWN
  MESSAGE (`readinessFromWords`: slept badly, knackered, legs wrecked, stressed), merged with today's taps, and runs the
  same decision. A lighter session is the same card (Apply / Not now, Undo); "train as planned" is said as the app's
  sentence; a pain word gets the triage question and builds nothing. Offer rule: his words must say how he feels today.
- **Looks ahead**: a `days_around` line built on the phone from `hard-days.ts` and `days-ahead.ts` (the same readers the
  plan and the reminders use): today and the next three days, each day's session, heavy legs, his hard classes, and the
  app's CLASHES (a hard leg-taxing class the day before or the day of heavy legs; two hard days back to back; a fourth
  hard day in seven). Prompt §3b0 gains one sentence: name the app's clash when answering about today or proposing a
  change. Sent only when there is a session or class in the window; inside the +10% budget.

## Not in phase 2 (named)

- A moved or borrowed session today is not offered the check-in (the controller finds today's session by its plan date;
  it fails safe by asking nothing).
- Whether the model calls `propose_readiness_lighter` when it should is model behaviour (needs the `chat-gemini` deploy
  and an exam case).
- Phase 1's hand-over items 1, 2 and 4 (beginners' deloads, the fewer-sets return on the card, a reactive deload
  dropping week 4) are not in this phase.
