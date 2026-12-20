# Handover: weights that go up, W5 → the lead (19 Dec 2026)

Branch `claude/weekly-progression-4`. Read the BACKLOG entry "WEIGHTS THAT GO UP, W5" (top of the file) first; W4's
handover (`weekly-progression-w4.md`) is the one before.

## Done and pushed

1. **`verify:reforecast-line`** (27 checks, 8 of 8 mutations caught): the weeks-ahead line on the whole app at 390x844 —
   nothing moves mid-session, Finish draws the line, saved and drawn weights move for next week only, Undo puts back,
   the next morning does not re-forecast the same log, and Undo after a plan change says there is nothing to put back.
   `app-boot.html?reforecast-log` is the fixture (input only).
2. **Step 3, the ticker** (`stepsEarned` 'top_twice'): two silent sessions at the top earn two steps, inside the caps and
   never for a barred lifter. `test:ticker-steps`.
3. **Step 6, the four small defects**, each re-measured on the old code: 1, 2 and 4 fixed; 3 is not a defect as stated
   (pinned). `test:ticker-steps` §3-6.
4. Main: nothing to merge (3ff77eb is the base). Full sweep at bd15e97: `test:` 585/591, `verify:` 306/307; the four
   environmental (meal-quality, schema-parity, rls, coach-exam-fresh) and three real ones, all fixed and re-run green
   (harness-clock, local-dates, plan-update). `test:standards-panel`: same as main except report-only B4 5 -> 4.

## What the lead should decide

- **The plan's ticker target is not met** (a ticker 20% stronger than the guess within 10% by week 7). Main lifts did not
  move (5/30 caught up before and after); accessories doubled (15 → 32 of 183). The binding limits are one session a week
  per lift, three loading weeks a block, the deload breaking the chain, and the 5% per-session cap (the lead's S6) holding
  an upper-body lift under 100 kg to one 2.5 kg step. Options, none taken: carry "two silent tops" across the deload into
  the resume; a wider upper-body cap; or ask "How was it?" of a ticker more visibly (Ashley's band). My CSCS view: the cap
  is right; the effort question is the lever.
- **Defect 2's edge**: "Too easy" for a lifter barred from catch-up still holds below a plan that already steps (R5b
  kept). A one-rep-short session can therefore still out-price a barred "Too easy" on a small load. Kept because R5b's
  sentence promises the hold; worth one look.

## Wording for Ashley's sign-off (W4's lines plus W5's)

W4 (the weeks ahead):
- "Your next weeks now follow what you lifted: Barbell Bench Press 85 → 90 kg."
- "Your next weeks now follow what you lifted: 3 lifts go up (A 1 → 2 kg, B 3 → 4 kg, …)."
- "Undo" / "Putting back…"
- "Put back as it was. It moves again after your next logged session."
- "Your plan has changed since, so there is nothing to put back."
- "That didn't save. Try Undo again."
- The two why-sheet lines W4 added (the re-forecast; the kit-limit deload), and W4's "not known" health wording in its
  BACKLOG entry.

W5 (new):
- "Hit 10 reps on every set two sessions running, so two steps: up to 105kg. Reps reset toward the bottom of the range."
- Why-sheet, the progression line rewritten: "Two steps when a set beats the range by 2+, in a lift's first 3 sessions,
  after every set at the top twice running with no effort answer, or when the sets show it is over 15% light; at most 10%
  a session on a lower-body compound, 5% on the rest; where the kit's smallest step is over 8%, reps first. One step at a
  time for a beginner, a novice's spinal lift, an injury, pregnancy or an unknown level." Why: "...every set at the top
  twice running with nothing said is a sign the weight is light, so it moves faster..."

## Deploys

Frontend on merge. `chat-gemini` for the why-sheet line (the coach reads `_shared/app-decisions.ts`). No migration.
