# Dumbbell pair presses, working-set chest:back, and which implement "Shrugs" is

4 Dec 2026. The lead's decisions after reviewing B3's pair-price round (CSCS, the lead's).

## 1. A dumbbell pair press takes 0.85 of the bar figure

- **What is wrong.** The `bench` and `overhead` categories are priced off the barbell lift. A pair halves that total per
  hand, so a pair carries 100% of what the bar would. Measured on the grid: an advanced lifter gets a 42 kg-a-hand
  dumbbell bench (84 on the body) beside a 90 kg bar.
- **The rule.** In `dumbbell` (pair) mode only, the `bench` and `overhead` categories take 0.85 after the per-hand
  halving.
- **CSCS basis.** A pair moves about 80-90% of a bar: each arm stabilises on its own and the range is longer. Isolation
  work keeps 0.8, because the stability cost is larger relative to such a small load.
- **Left alone.**
  - Rows: a one-arm row lets each hand carry close to a bar's share.
  - Single-implement presses: CHANGED in the sweep the same day. A one-arm dumbbell or kettlebell press takes 0.85 too
    (it had priced over the pair it is modelled on, 40 beside 32 a hand).
  - The never-logged related-lift path: a pair priced from a logged bar takes 0.8 (his 30 Nov push day). That is a
    second, separate rule, and it is reported here rather than changed.
- **Measure.** `measure:pair-prices`, per category and level, before and after.

## 2. The plan's chest:back pass counts working sets only

The pass in `exercise-plan.ts` (`muscleSetsFor`) adds up every exercise in the week, warm-up drills included. Face pulls
and pull-aparts on a pull day therefore read as back volume, so the pass can trim chest-day work in response to a
warm-up. Warm-up drills (`mechanics_tier === 'primer'`) are now left out, the same as `test:muscle-balance` since
4 Dec 2026. Measure the change in working chest and back sets and in the number of weeks over 1.5x.

## 3. "Shrugs" is a barbell lift

- **What is wrong.** "Shrugs" lists a barbell OR dumbbells (`equipment_alternatives`). The pricing mode reads the
  plural "dumbbells" first, so the card always says "per hand" and prices a pair. A lifter on a bar types the bar
  total into a per-hand box. The log stores the number as typed, and the next session reads it back as per hand,
  which is double.
- **The fix.** "Shrugs" becomes the barbell lift (`equipment: ['barbell']`). "Dumbbell Shrugs" already exists and is
  the pair lift. The implement is then known from the name, which is what every log is keyed on.
  - Someone with only dumbbells is given Dumbbell Shrugs. Both lifts are in the same substitution group.
  - The card shows a bar total.
- **Old logs.** A "Shrugs" log is now read as a bar total.
  - A lifter who used a bar typed a bar total, so it now reads correctly.
  - A lifter who used dumbbells typed a per-hand figure, so it reads as half the bar's load and the next weight comes
    out light. That is the safe direction.
  - There are no live users (his ruling, 10 Sep 2026), so nothing is migrated.

## 4. KB swing

Advanced 32 kg at 10-12 stays, per the lead.
