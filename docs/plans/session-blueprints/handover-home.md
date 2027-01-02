# Handover: the sheets at home, with an injury, and a style that means something (3 Jan 2027)

Branch `claude/blueprints`, pushed. What changed and why is `blueprints.md` (u); the decisions and who made them are the top BACKLOG entry. Nothing is merged or deployed. Needs the `chat-gemini` deploy for the coach's words (why-sheet lines). The plan version stays 12: it has not been live.

## Measured (`npm run sim:lived -- --source blueprint`, honest lifter, weeks 3, 7 and 11)

NUMBERS

The made-up lifters gain 0.3 to 1.2% a week (2% a beginner), and a home dumbbell step is 12 to 17%, so about a third of big lifts still read the same kilos in weeks 3 and 11 with their reps climbing. Nothing here moves that but a smaller step. Counting reps past fifteen, sets all at the top and sets short of the range says more about whether a lift is stuck.

## Gates and drivers

GATES

## Look at these first

1. **A home gym's dumbbells now go up in ones to 10 kg** (`dumbbell-rack.ts`, one line). It changes the 2 January decision, for somebody with a bench only. Nothing asks what dumbbells he has; if the owner would rather not assume it, put the line back.
2. **The two-second hold** is new wording on a card ("Same 6kg, done a harder way: hold each rep still for 2 seconds at the bottom"). Never for a pregnancy, a health tick, a sore joint or "Other".
3. **A style still changes little** for a beginner who trains for fat loss, a conditioning goal, and nothing at all with no kit. Profile offers the rebuild to them too.
4. **CLAUDE.md lines that now read differently**: 16 Nov "accessories change at a new block" is one a day on the sheets; 2 Jan "a home set keeps twos"; "up to 20" is for small lifts.

## Left, in order of worth

- A sore joint opens light (the safety price) and climbs one step at a time: the injured group's biggest remaining fault, and not mine to change.
- A functional week in a gym for a sore back is led by machines (chest press, shoulder press): the supported lists do not know the style.
- Two presses in a half-hour week of four days give seven press sets to seven pulls only when the overhead press fits; where it does not, nobody presses overhead that week at 20 to 30 minutes.
- Somebody who only ticks stays about a fifth light: the easy question is the only signal.
- The band pulldown's weight is not known, so a home pull is only ever "a stronger band".
- Carries are never read from the log.

## Tools (scratch, `hom/`)

`people.json` (32) and `cold.json` (22, not looked at until the work was done), `run.sh NAME [people]`, `an.py BEFORE AFTER [people]`, `show.py`/`w3.py` (a plan on a screen), `mut.py` (the breaks), `gates.sh` (every gate that reads a changed file).
