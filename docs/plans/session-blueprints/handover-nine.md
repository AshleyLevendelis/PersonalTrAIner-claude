# Handover: the coach's page (2 Jan 2027)

Branch `claude/blueprints`, pushed. What changed and why: `blueprints.md` (s) and the top BACKLOG entry. Nothing is merged or deployed.

## Open, in order of worth

1. **Weights hold longer for an honest lifter near his limit.** Same kilos in weeks 3, 7 and 11: 146 of 566 lifts, from 80 of 588. Reps climb inside 8 to 12 in most of them (the identical line twice: 32 of 566, from 32 of 588). "Every set at the top" waits on the last, tired set. A small change to weigh: step when the last set alone is one rep short.
2. **The week view still prints the plan's climb**, a step a week, so it can stand over the card. The forecast after a session corrects it only some of the time. The printed belt on pull-ups (+10 kg in block 3) is the worst of it.
3. **Lifts under eight reps that are left** (469 of 7,170 cards, from 1,117 of 7,254) are big steps on light lifts opening at six. At home with a 2 kg step at 4 kg that lasts a block or two.
4. Twenty to thirty minutes of fat loss holds no cardio. Older learners' four days still begin with legs every day. Body weight only, past a beginner, has no carry.
5. A fighter's hard rounds stay on the heavy leg day.
6. Accessories changing at each block is the owner's ruling, and every marker of the sheets has named it.

## Lines CLAUDE.md needs (not edited)

- Under the 11 Nov "A weight that is too easy" line: "about right twice running earns a step" and "a session done as written follows the plan" no longer hold (2 Jan 2027).
- Under 17 Dec weekly progression: the plan's own next number never raises the card; only every set at the top of the range, or Too easy. The 19 Dec small-load size ("two past the top") is now the reps that leave eight at the next weight.
- Under 11 Dec "The ticked set logs the box's number, the TOP of the range": the first set's box aims two reps past last time (two over the bottom at a new weight), never past the top.
- Under 4 Dec "A bodyweight lift moves on": added weight the plan prints is earned too; short twice comes down; reps are chased to 15, not 20; a pull-up and a chin-up share one history.
- New: on the sheets every lift keeps one range all plan (8-12, small 10-15, light 12-15, sore legs 10-15, an advanced athlete's lead 4-6). `test:steady-ranges`.

## Tools

`nine/` (scratch): `people.json`, `measure.ts` (400 varied people, share with each fault), `week.ts` (a person's week by number), `tr.py` (a lift session by session from a saved run), `mut.py` (the breaks for `test:steady-ranges`).
