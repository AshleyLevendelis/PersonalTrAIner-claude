# Screen sweep: Nutrition & shopping list (76 inventory items; fake-DB path)

A Sonnet sweeper tried 55 of 76 items (no page errors; the AI is blocked). Not reached: a small target drift (052),
Share (no navigator.share), the Home shop-day card (075); untested: 013, 019, 039, 040, 042, 044, 045, 047, 048, 050,
053-055, 061, 062. Screenshots: shots-nutrition/.

- S2 (to confirm; the reader filed it as "agrees") — editing a meal ALREADY LOGGED AS EATEN also changed its logged
  kcal (575 → 473) and the Week view's Today; his 10 Oct ruling is that a logged meal stays as eaten.
- S2 — NUT-064-3days / NUT-060-shop: in ?list-stale, "Update list" on Thursday rebuilt from Thursday only ("Built from
  Thursday's meals", ×1) while the header still says "7 days": read as a week's shop, a person under-buys ×7. "Shop the
  whole week" from Week view opens the list on "7 days" but empty, with nothing saying to tap Build my list.
- S3 — NUT-046-make / NUT-010-regen: with the meal writer down, "Regenerate all → Make new meals" drops its confirm card
  and shows the failure ("I couldn't reach the meal generator. Your existing plan is unchanged") ~1000px up, off
  screen; the Targets sheet's "Regenerate meals" failure banner sits behind the sheet. (A single meal's regenerate
  failure is inline and clear.)
- S3 — NUT-021-swaptab: the Swap tab with one dish a meal shows only "+ More options" and "Add a meal you already eat",
  no line saying nothing else fits.
- S3 — edited meal names: after Change amount "Chicken and rice with 150g chicken breast" (it went DOWN from 205 g);
  after a swap "Chicken and rice with basmati rice dry instead of white rice" ("dry" leaks into the name).
- S3 — "Not eating out" leaves "Today's lunch is back on the plan." with no Undo (Eating out has one); the swap preview
  repeats "That leaves the day around 1071 kcal short" on a 9 kcal swap (the fixture's own shortfall).
- S3 — eating out: "Light: about your usual size" is estimated at 959 kcal against a usual lunch of 575.
- S3 — "Lower carb" split moved the target 3,045 → 3,046 (rounding creep).
- S3 (low confidence) — Home "16% of targets" with 575/3,045 kcal (19%), 53/160 g protein, 0.25/2 L water: unclear what
  it averages.
- Fine: rings, meal rows, "Meals planned", Week view, Home and the targets sheet agree; food edits and add-food move the
  day total correctly; move to dinner; the 100 kcal move; water with Undo; shopping list quantities, tick, trolley,
  clear, remove, rename, stepper, rough estimate, 3/14-day rebuild; meal tick and untick with Undo; eating out sizes;
  the day-swap refusal; Favourite cuisines.
