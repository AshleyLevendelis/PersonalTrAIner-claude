# Fat-loss targets and the stall tree (11 Dec 2026)

The coaching rulebook (`docs/research/coaching-rulebook-2026-12-10.md`), Part 8 ranks 18 and 10, approved by Ashley
("start the next research changes"). CSCS and population-level nutrition calls, delegated to us; the basis is below.

## Rank 18: the target

**Before** (measured, `npm run measure:fat-loss-targets`, 1,080 bodies: six ages, two sexes, fifteen weights, three
heights, four activity levels): the deficit was 20% of maintenance, capped at 500 kcal, floored at 1,200 (women) or
1,500 (men). The median aim was already about 0.5% of body weight a week, but:

| | before | after |
|---|---|---|
| targets below estimated BMR | 210 (19.4%) | 0 |
| targets below 1,400 F / 1,800 M (while still a deficit) | 293 (27.1%) | 0 |
| a fat-loss target ABOVE upkeep (a surplus) | 9 (small, sedentary, older) | 0 |
| deficit over 25% of upkeep | 0 | 0 |
| aimed loss over 1% a week | 0 | 0 |
| no deficit at all | 9 | 190 (144 under a BMI of 18.5, 46 whose upkeep is under the floor) |
| median deficit | 461 kcal | 382 kcal |
| aimed rate where no floor binds | 0.3-0.9% a week | 0.5% a week (or a quarter of upkeep) |

**After** (`fatLossTarget` in `macro-calculator.ts`):
1. Deficit = 0.5% of body weight a week at 7,700 kcal a kilo (5.5 kcal per kg a day), at most a quarter of upkeep,
   and never past 1% a week, trims included (N3).
2. Floors: never below estimated BMR, never below 1,400 (women) / 1,800 (men) (N1). A floor never lifts a fat-loss
   target above upkeep: then the target is upkeep, no deficit.
3. No deficit under 18 (N1, S1) or below a BMI of 18.5 (N3).
4. "How your targets are set" says which floor held the target, or the starting pace and that the trend checks it.

Who moves: heavier people get a rate-based deficit above the old 500 (a 150 kg man 825 kcal, 0.5% a week, within the
NHS 0.5-1 kg a week); sedentary people are held at their BMR (a sedentary upkeep is 1.2 x BMR, so at most a 16.7% cut);
small men are held at 1,800. **Targets before 11 Dec 2026 are not comparable.**

**The trend correction** (N1, N2) was measured first: the app re-ran the formula on a moved weight (3 weigh-in days in
7, a 1 kg move) but never compared the weight trend with the aimed rate. That comparison is the stall tree below, in
both directions (too slow: the tree; too fast: calories back). It is offered, never applied unasked (his 17 Sep rulings
on moving meals and targets).

## Rank 10: the stall tree (`fat-loss-trend.ts`)

- **The trend:** two 7-day averages of the weigh-ins the targets trust, the last 7 days and the 7 ending two weeks
  earlier, each from 3+ days. Under 0.25% of body weight a week is a stall (N2: off the 0.5% aim by over 0.25%); over
  1% is too fast, once the first fortnight of water is past.
- **The order (N18, Part 4.5):** the log first (food on 5 of 7 days each week, at most one of four weekend days
  missing; a day counts at half its target, the week line's rule); then one small change, his pick: trim 150 kcal (less
  where the floors leave 100-149; none under 100) or 1,500 steps above his own 14-day average (C10; never a lower target);
  then, after a small change and 8+ weeks of dieting, a two-week maintenance break, offered. Too fast: 150 kcal back.
- **One change at a time:** nothing is read for 20 days after a change or a break (both compared weeks after it).
- **Silent:** not fat loss (pregnancy reads as maintenance), under 18, BMI under 20 (Part 4.5 step 7), paused, a red
  flag's 48 hours, logging under his floor. The coach's server is also silent on a health or eating-very-little turn
  (`fat-loss-silence.ts`), and is not given the reading. No referral wording was written: that band is Ashley's.
- **Both surfaces, one reading, one controller:** App reads it once (`fat-loss-store.ts`) and hands it to Nutrition's
  one-line offer and the coach (`propose_fat_loss_change`, `fat_loss_context`); both apply and undo through
  `makeFatLossController`. Stored in `fitness_profiles.calorie_adjustment` (migration 20261211150000); before it runs,
  Apply says it is not switched on yet and writes nothing.

## The review's fixes (the lead, 11 Dec 2026; `test:fat-loss-review`)

1. A change applies to the FLOORED target: `target = clamp(floored - trim, floors, upkeep)`, so an add-back at a floor
   really raises it. An option is offered only if it moves the calories after the macro split (carb and fat floors
   included) by 100+; `FatLossOption.targetAfter` is that figure and every button, line, card row, coach fact, read-back
   and the targets sheet's trim line quote it.
2. A red flag announces itself (`fat-loss-quiet.ts` `QUIET_CHANGED`); the trend hook (`useFatLossTrend`) re-reads at once.
3. A silenced chat turn marks the reply (`fatLossQuiet`); the phone keeps 48 hours (per phone) and sends
   `fat_loss_quiet`, which silences the server's facts and card too.
4. Apply re-reads at the tap (`sameOffer`): same step, same change, same figure, or nothing is written.
5. Undo compares `adjustmentKey`s and leaves a step target he changed by hand, saying so.
6. `adjustmentOnGoalChange` / `adjustmentOnRestart`: cleared off fat loss or pregnant, fresh and dated (`since`) on it.
7. Failed steps read: no steps option. Unknown activity level: silent, no floor figure.
8. `targetsByDate`: each date sized to its own target (strip, Week view, future day, list, trials, eating out); a
   midnight re-read; the coach's split card reads today.
9. Numbers off: no figure anywhere in the offer; a gain is "gone up".
10. The coach gets the offer (Not now holds).

## Not built, named

- A rate selector (N3's "goal-rate selector with warnings above 1%"); the rate is the default for everyone.
- N18 steps 2, 4 and 5 (a new training block, the menstrual cycle, protein under 90%, sleep): not read by the tree.
- Either quiet synced across phones (each is kept on the phone that raised it).
- The Week view's single week line still grades against today's target (each day's own row uses its own).
- "Dieting since" falls back to the account's start for a fat-loss goal set before this change (no `since` stored).
- Hypertrophy's flat +300 is untouched (N1's +5-15% is a separate change).
- The coach's half is proven by source checks and the exam cases only until `chat-gemini` is deployed and the exam runs.
