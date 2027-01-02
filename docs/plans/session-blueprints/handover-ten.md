# Handover: what a coach does and the card did not (2 Jan 2027)

Branch `claude/blueprints`, pushed. What changed and why: `blueprints.md` (t) and the top BACKLOG entry. Nothing is merged or deployed. Needs the `chat-gemini` deploy for the coach's words (why-sheet lines, `_shared/app-decisions.ts`).

## Open, in order of worth

1. **Lifts that sit on the same kilos.** 23% of an honest lifter's lifts show one weight in weeks 3, 7 and 11. Most are right (the next dumbbell is a quarter more). What would move them is smaller steps (micro plates, 1 kg pairs at home), not another rule.
2. **Week 3 is a little heavier than it was** (6.7% of cards over 10%, from 3.8%), the price of a testing week that arrives sooner.
3. **Somebody who only ticks** stays light: nothing tells the app the weight was easy. The "two sessions at the top" question is the only signal.
4. **Carries** keep the sheet's weight and are never read from the log.
5. **A sore joint or a health tick opens at the safety price**, half or less of what the lift could be, and climbs one step at a time. Not touched: it is a safety rule.
6. Body weight only, and the top of a ladder reached mid-block: the card says so; the next rung waits for the next block.

## Lines CLAUDE.md needs (not edited)

- 14 Nov "Rest-day activity: B, only as optional" and 1 Jan's beginner walks: except fat loss on the sheets, where two easy sessions (20 to 35 minutes, effort 4; one on low recovery) are part of the plan; skipping one is never a miss. `test:rest-day-in-plan`, `verify:rest-day-in-plan`.
- 12 Dec "the main lift's close variation by level": scored plans only; on the sheets the big lifts stay for the plan. `test:steady-ranges`.
- 11 Dec "20-30 stays at 3-4 exercises" and "never shorter accessory rests": on the sheets five places, pairs on 45 s between the halves.
- 11 Dec double progression: the last set may be a rep short of the top, except for a lifter held to one step at a time; Hard at the top holds and is not a step down; a small load's number is the reps that leave eight, at most twenty.
- 24 Nov and 1 Dec testing week: Easy at the top of the range is about a fifth more (5 kg at least on a loaded leg lift from 15 kg), a tenth for anybody held back.
- 2 Jan "the first set's box aims two reps past last time" is one past, and none where the weight holds.

## Tools (scratch, `ten/`)

`an.py` (two saved runs side by side), `mut.py` (the breaks), `runall.sh` (a list of gates four at a time in a worktree), `drv.sh` (the browser drivers one at a time).
