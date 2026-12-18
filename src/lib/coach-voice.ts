// ---------------------------------------------------------------------------
// THE COACH'S OWN WORDS — one voice, in the sentences the app writes itself.
//
// A large share of what a person reads as "the coach" never touches the model:
// every proposal card lead, every receipt title, every refusal, every save
// failure is a string in this repo. `docs/audits/the-coachs-own-words-2026-09-15.md`
// measured that surface before any of it was changed and found six things,
// of which two matter most:
//
//   - 18 proposal builders, 9 leads. Half the cards said NOTHING — including
//     the exercise swap, the most-used verb in the app.
//   - The nine that spoke used THREE grammars for one job: "I can X:" on
//     exercise edits, "I'll X. Shall I?" on day verbs, and "Want me to X?" on
//     the quick-reply chips for those very same day verbs, 945 lines away in
//     the same file. A person marking a rest day met two of them in one minute.
//
// ASHLEY'S RULING, 15 Sep 2026, from three options: **"Want me to X?"** — over
// "I'll X. Shall I?" and over "I can X:". It is the warmest of the three and
// reads least like an app, and it has a second effect she did not have to
// choose: the chips already spoke this way, so the card and the chip now agree
// instead of contradicting each other.
//
// WHY THE VERB PHRASE STAYS AT THE CALL SITE. This module does not hold 18
// finished sentences. It holds the SHAPE — `ask()` — and each builder passes
// the phrase describing its own change. A lookup table of whole sentences
// would drag every builder's facts (day names, exercise names, minute counts)
// into one file that knows nothing about them, and the first slot that did not
// fit would be written inline again, which is exactly how the drift above
// started.
//
// WHY THIS FILE STAYS CHEAP TO IMPORT. `tradeoff-shape.ts:1-22` records what a
// careless import here costs: pulling `edit-tradeoff` into the nutrition sheet
// dragged the 5,000-line exercise catalogue and the plan scorer into the main
// chunk and tripped `test:bundle`. This module is imported by BOTH the chat
// client and the nutrition sheet, so it must not become that seam again.
//
// The property is TRANSITIVE WEIGHT, not "no imports" — a rule of "type-only
// imports, nothing else" would be easy to state, easy to check and wrong, since
// the one runtime re-export below (`edit-reason`, itself a leaf that imports a
// single type) costs nothing and prevents a second copy of the safety text.
// `test:coach-voice` §1 walks the runtime import graph from here and fails if
// it reaches the exercise catalogue, the plan scorer, or the Supabase client.
//
// WHAT IS DELIBERATELY NOT HERE, each for its own reason:
//   - `edit-reason.ts` — already the right shape, and its safety text
//     (HURT_KINDS, RED_FLAG_ADVICE) is re-exported below BY REFERENCE, never
//     re-worded. Pain wording is Ashley's ruling of 15 Sep and copying it
//     would create a second version to drift.
//   - `accountability.ts` — third person, written for the MODEL to read.
//   - `tool-reply.ts`'s *_NUDGE constants — instructions to the model.
//   - `coach-tips.ts` — dashboard tiles, a different medium from a chat bubble.
// ---------------------------------------------------------------------------

import type { FitnessGoal, MacroTargets } from './types'
import { READY_ANSWERS } from './feeling-asked'
import { stallMessage, stallChips, stallDrag, type OptionKey } from './stall-words'
import { KNOWN_WEIGHT_REFERENCE_REPS, KNOWN_WEIGHT_REFERENCE_IN_RESERVE, LIFT_SET_MAX_REPS } from './working-weight'

// ---------------------------------------------------------------------------
// TARGETS THAT MOVED ON THEIR OWN
// ---------------------------------------------------------------------------

/** Deterministic thousands separator. toLocaleString would read the machine's
 *  locale, and a gate that gives a different answer on a different machine is
 *  not a gate — the same rule as the harness clock, one level down. */
const grouped = (n: number): string => String(Math.round(n)).replace(/\B(?=(\d{3})+(?!\d))/g, ',')

/** Every target that can move, in the order a person reads them. */
const TARGET_FIELDS: ReadonlyArray<{ key: keyof MacroTargets; label: string; unit: string }> = [
  { key: 'calories', label: 'calories', unit: '' },
  { key: 'protein', label: 'protein', unit: 'g' },
  { key: 'carbs', label: 'carbs', unit: 'g' },
  { key: 'fat', label: 'fat', unit: 'g' },
]

/**
 * WHAT CHANGED AND WHAT IT CHANGED FROM, when the app retunes daily targets
 * off a moved weight trend. Returns null when nothing actually moved, so a
 * caller cannot announce a change that did not happen.
 *
 * WHY IT NAMES THE OLD NUMBER. The two hand-written copies this replaces said
 * "Your calorie target updated to 2,400 kcal" — a figure with nothing to
 * measure it against. Ashley's ruling on the implement ceilings (13 Sep 2026)
 * generalises: if the app quotes a number, it says where that number sits, or
 * she cannot go and look at it.
 *
 * WHY IT NAMES MORE THAN CALORIES. Protein, carbs and fat are derived from the
 * same weight and move in the same instant. Announcing only the calorie change
 * tells someone tracking protein that nothing happened to their protein.
 *
 * WHY IT IS ONE SENTENCE AND NOT A LIST. This renders as a coach nudge on
 * Home, in the same strip as every other thing the coach says. A four-row
 * table there would read as a report, not as a trainer mentioning something.
 */
/**
 * WHY THE CAUSE IS AN ARGUMENT, added 17 Sep 2026 after shipping this broken.
 *
 * The sentence used to end with a hardcoded "moved with your recent weigh-ins",
 * and on 16 Sep this function gained a fourth caller: the effect that recomputes
 * targets when the GOAL, age, height, activity level or macro mode changes.
 * So switching from fat loss to muscle growth told somebody their weigh-ins had
 * done it. Nobody had weighed in.
 *
 * A single sentence with one cause baked into it is safe exactly until it gets
 * a second caller, and nothing about adding that caller makes the problem
 * visible — the sentence still reads perfectly. Any phrasebook line that
 * ASSERTS WHY should take the why from the caller that knows it.
 */
export type TargetMoveCause = 'weigh_in' | 'goal' | 'settings' | 'fat_loss_change' | 'unknown'

const CAUSE_CLAUSE: Record<TargetMoveCause, string> = {
  // Named in the person's own terms, never the field that changed. "Recent"
  // rather than "your weigh-in" because the anchor moves on a seven-day
  // average, so no single reading is the one responsible.
  weigh_in: 'with your recent weigh-ins',
  goal: 'with your new goal',
  // The honest catch-all: age, height, activity level and macro mode all land
  // here, and naming them individually would be a list nobody reads. It still
  // says a CHANGE caused it rather than implying the app moved on its own.
  settings: "now you've changed your details",
  // A fat-loss change he tapped yes to (fat-loss-trend.ts): a trim, a maintenance break, or calories added back.
  fat_loss_change: 'with the change you said yes to',
  // A COLD START KNOWS NOTHING, and must not guess. restoreSession compares
  // today's targets against the last stored snapshot, which could have moved
  // for any reason, on any day, possibly on another device. Every other clause
  // here asserts a cause; this one asserts only elapsed time, which is the one
  // thing that path can actually stand behind.
  unknown: 'since you were last here',
}

export function targetsMoved(
  before: MacroTargets,
  after: MacroTargets,
  cause: TargetMoveCause,
): string | null {
  const moved = TARGET_FIELDS
    .filter(f => Math.round(before[f.key]) !== Math.round(after[f.key]))
    .map(f => `${f.label} ${grouped(before[f.key])}${f.unit} to ${grouped(after[f.key])}${f.unit}`)
  if (moved.length === 0) return null
  const list = moved.length === 1
    ? moved[0]
    : `${moved.slice(0, -1).join(', ')} and ${moved[moved.length - 1]}`
  // FALLBACK, NOT DECORATION. src/ is typechecked so every real caller passes
  // a cause — but scripts/ is not (tsconfig is include: ["src"]), and a gate
  // calling the old two-argument signature produced the user-facing sentence
  // "Your daily targets moved undefined — calories 2,200 to 2,400." while
  // still passing, because its assertions read the list and not the clause.
  // Measured 17 Sep 2026. A sentence that reaches a screen can never be
  // allowed to contain the word undefined; the gate below pins the clause so
  // this fallback cannot quietly become the normal path.
  return `Your daily targets moved ${CAUSE_CLAUSE[cause] ?? CAUSE_CLAUSE.unknown} — ${list}.`
}

/**
 * THE MEALS NO LONGER ADD UP TO THE TARGET, said once, with both numbers.
 *
 * Ashley's ruling, 17 Sep 2026: tell her and offer to refit — not silently,
 * not automatically. This is the telling half, and it deliberately asserts NO
 * CAUSE. targetsMoved above names why the target moved because its caller
 * knows; this one is reached from a drift that accumulated over weeks out of
 * every input at once, so "your meals no longer match" is the whole of what
 * the app can stand behind.
 *
 * Calories only, and that is a choice rather than an omission. The protein,
 * carb and fat bands are part of the same verdict, but four numbers against
 * four other numbers is a table, and the card's rows already carry the detail
 * for anyone who wants it.
 */
export function mealsDrifted(mealCalories: number, targetCalories: number): string {
  return `Your meals add up to ${grouped(mealCalories)} calories against a ${grouped(targetCalories)} target. I can resize them — same meals, different amounts.`
}

/**
 * MORE MEALS TO CHOOSE FROM — Ashley's ruling, 28 Sep 2026: "Button, keep
 * today". Offered, never done unasked (her standing ruling on running out of
 * swaps), and the offer states the promise that makes it safe to tap: today
 * and the days already shopped for do not move.
 *
 * `counts` are how many options each short meal has now.
 */
export function moreMealOptionsOffer(counts: number[], target: number): string {
  const fewest = Math.min(...counts)
  const have = counts.every(c => c === counts[0])
    ? `Your meals have ${fewest} ${fewest === 1 ? 'option' : 'options'} each.`
    : `Some of your meals have only ${fewest} ${fewest === 1 ? 'option' : 'options'}.`
  return `${have} I can top each one up to ${target}, so your week repeats less. Today, and any day on your shopping list, stay exactly as they are.`
}

/**
 * THE OFFER FOR A DEEP POOL (9 Nov 2026, his "much deeper pool"): every dish of the app's own library that suits her,
 * not a number to top up to, because how many suit her is only known once each is checked. The same promise as the
 * offer above, which is what makes the tap safe (his 28 Sep "Button, keep today").
 */
export function moreMealLibraryOffer(counts: number[]): string {
  const fewest = Math.min(...counts)
  const have = counts.every(c => c === counts[0])
    ? `Your meals have ${fewest} ${fewest === 1 ? 'option' : 'options'} each.`
    : `Some of your meals have only ${fewest} ${fewest === 1 ? 'option' : 'options'}.`
  return `${have} I can add every dish from our own meal library that suits you, so each week brings different meals. Today, and any day on your shopping list, stay exactly as they are.`
}

const MEAL_PLURAL: Record<string, string> = { breakfast: 'breakfasts', lunch: 'lunches', dinner: 'dinners', snack: 'snacks' }
const joinPlain = (items: string[]) =>
  items.length <= 1 ? (items[0] ?? '') : `${items.slice(0, -1).join(', ')} and ${items[items.length - 1]}`

/**
 * THE OFFER FOR A MEAL WITH SEVEN DISHES AND FEW THAT FIT (30 Sep 2026): the
 * count above says "you have five", this says "you have seven and two of them
 * work". One meal gets its numbers; several get none, because a sentence
 * carrying three ratios is one nobody reads. "Fit" is the assembler's own
 * test (a day with that dish lands within the bands), so it is the word the
 * rest of the app uses for a day that works.
 */
export function moreMealFitOffer(items: { slot: string; fitting: number; have: number }[]): string {
  const promise = 'Today, and any day on your shopping list, stay exactly as they are.'
  if (items.length === 1) {
    const { slot, fitting, have } = items[0]
    const plural = MEAL_PLURAL[slot] ?? `${slot}s`
    // EVERY ONE FITS, THERE ARE JUST FEW (run 7, L47): "Only 2 of your 2 lunches fit" read as a complaint about
    // dishes that are fine. Her wording: "You only have 2 lunches, so they keep repeating."
    if (fitting >= have && have > 0) return `You only have ${have} ${have === 1 ? slot : plural}, so ${have === 1 ? 'it keeps' : 'they keep'} repeating. I can add more. ${promise}`
    // ONE MEAL IS NOT "NONE OF YOUR 1 BREAKFASTS" (Margaret, 14 Nov 2026).
    const lead = fitting === 0 && have === 1
      ? `Your one ${slot} doesn't fit your targets right now, so it keeps repeating.`
      : fitting === 0
      ? `None of your ${have} ${plural} fit your targets right now, so your ${plural} keep repeating.`
      : `Only ${fitting} of your ${have} ${plural} ${fitting === 1 ? 'fits' : 'fit'} your targets right now, so your ${plural} keep repeating.`
    return `${lead} I can add some that do. ${promise}`
  }
  const names = joinPlain(items.map(i => MEAL_PLURAL[i.slot] ?? `${i.slot}s`))
  if (items.every(i => i.have > 0 && i.fitting >= i.have)) return `You only have a few ${names}, so they keep repeating. I can add more. ${promise}`
  return `Very few of your ${names} fit your targets right now, so they keep repeating. I can add some that do. ${promise}`
}

/**
 * What happened when she tapped it. Every outcome says whether anything
 * changed, because "nothing has changed" is the fact she needs when it fails.
 * `startLabel` is "tomorrow", "on Thursday" or "on Monday 6 October".
 */
export function moreMealOptionsWhy(r: { reached: boolean; listUnreadable: boolean }): string {
  if (r.listUnreadable) return "I couldn't check your shopping list just then"
  return r.reached ? "I couldn't find new meals that fit your targets" : "I couldn't reach the meal generator just then"
}

export function moreMealOptionsDone(r: { added: number; asked: number; reached: boolean; listUnreadable: boolean; startLabel: string; listUpdated?: boolean | null; deep?: boolean }): string {
  if (r.added === 0) {
    // Every failure says nothing changed, and the two that are about a
    // connection say to try again; "no meal fits" would not get better.
    const retry = r.listUnreadable || !r.reached ? ' Try again in a moment.' : ''
    return `${moreMealOptionsWhy(r)}, so nothing has changed.${retry}`
  }
  // STARTED TOMORROW ON HER PICK (M62): the days after today changed, so the receipt says what happened to the list.
  const lead = r.listUpdated === true
    ? `Added ${r.added} new ${r.added === 1 ? 'meal' : 'meals'}. They start ${r.startLabel}, and your shopping list is updated to match.`
    : r.listUpdated === false
      ? `Added ${r.added} new ${r.added === 1 ? 'meal' : 'meals'}. They start ${r.startLabel}, but I couldn't update your shopping list, so it still has the old meals on it. Rebuild it before you shop.`
      : `Added ${r.added} new ${r.added === 1 ? 'meal' : 'meals'}. They start ${r.startLabel}; every day before then stays as it was.`
  // "There's room to try again" holds on both surfaces: the screen still
  // offers it, and the coach can be asked. Neither has to point at a control.
  return r.added < r.asked && !r.deep ? `${lead} That's fewer than I asked for, so there's room to try again.` : lead
}

/**
 * THE COACH'S CARD FOR "MORE OPTIONS FOR EVERY MEAL" (29 Sep 2026) — the same
 * change the Nutrition tab's "Get more options" makes, through the same
 * function, so the two are worded from one place. The card states before the
 * tap what it will NOT touch, because that promise is what makes it safe to
 * tap (Ashley's ruling of 28 Sep, "Button, keep today").
 */
export const MORE_MEALS = {
  /** Completes "Do you want me to ...". */
  lead: 'add more options to each of your meals',
  /**
   * Said on the card before the tap, as ONE item: the card prints its
   * unchanged items joined with commas after "Unchanged:", so two full
   * sentences read as ".,". This is the promise that makes the tap safe.
   */
  unchanged: 'Today and every day on your shopping list, and every option you already have — nothing is removed or resized.',
  starts: (startLabel: string) => `The new meals start ${startLabel}; every day before then stays as it was.`,
  /** M62: the start is past the day strip, so the offer says so and offers sooner. */
  startsLate: (startLabel: string) => `The new meals would start ${startLabel}, after the days you can see here, because your shopping list runs until then.`,
  /** The second button when the start is past the strip. */
  sooner: 'Start them tomorrow and update my shopping list',
  takesAMoment: 'Finding new meals takes a moment.',
  /** Completes "Do you want me to ..." when a meal has dishes but too few that fit. */
  leadFit: 'add meals that fit your targets, where too few of your dishes do',
  /**
   * ONE ROW OF THE CARD (run 7, L47, 20 Oct 2026): "N of M fit" only when some do NOT fit. When every dish fits and
   * there are just few, "2 of your 2 fit" reads as a complaint about dishes that are fine, so the row counts options,
   * as the screen's offer does ("You only have 2 lunches").
   */
  row: (fitting: number | undefined, have: number, add: number, deep = false) => (deep
    // THE DEEP OFFER (9 Nov 2026): how many suit her is known only once each is checked, so the row names a ceiling.
    ? { before: `${have} option${have === 1 ? '' : 's'}`, after: `up to ${have + add} options from our library` }
    : fitting !== undefined && fitting < have
    ? { before: `${fitting} of ${have} fit`, after: `up to ${fitting + add} of ${have + add} fit` }
    : { before: `${have} option${have === 1 ? '' : 's'}`, after: `${have + add} option${have + add === 1 ? '' : 's'}` }),
  /** No card, and why: the three days the request cannot be met. */
  refusals: {
    full: (size: number) => `Every meal already has at least ${size} options, so there's nothing to add. If the same ones keep coming up, tell me which and I'll swap them.`,
    crowded: "Some of your meals have plenty of dishes but few that fit your targets, and adding more would slow the app down, so I can't top them up. If the same ones keep coming up, tell me which and I'll swap them.",
    building: "I'm still building your first set of meals — give me a moment and ask me again.",
    noBody: "I need your height, weight, age and sex before I can build meals around your targets — you can add them in Profile.",
    listUnreadable: "I couldn't check your shopping list just then, so I can't say which days would stay as they are. Try again in a moment.",
  },
} as const

const cap = (s: string) => (s ? s[0].toUpperCase() + s.slice(1) : s)
const poss = (day: string) => `${day}'s`

/**
 * What ELSE an edit to one meal changes — adding a food, a custom meal
 * (meal-knock-on.ts). The changes themselves are said in the day swap's own
 * sentences (DAY_MOVE, below); these are the three it has no use for.
 */
/**
 * An edited meal is for ONE day — Ashley's ruling, 2 Nov 2026 ("Today only"): adding, taking out, swapping or
 * re-weighing a food changes that day's meal, and every other day keeps the dish as it was. One sentence for the
 * four edit cards, so they cannot drift apart.
 */
export const oneDayEdit = (slot: string, when: string, original: string): string =>
  `Just for ${when}. On other days your ${slot} stays ${original}.`

export const KNOCK_ON = {
  /** The trial ran and no other meal moved. */
  none: 'No other meal on your plan changes.',
  /** There was no week to try it on, or the trial failed: said, never guessed. */
  unknown: "I couldn't check what this does to your other meals.",
  listUnknown: "I couldn't check your shopping list. If this day is on it, rebuild the list afterwards to match.",
  /** A day's total, read off the trial (2 Nov 2026, the move's card). Within 25 kcal reads as no change worth a number. */
  dayTotal: (day: string, was: number, now: number): string => {
    const d = now - was
    const whose = day === 'today' ? 'Your day' : `${day[0].toUpperCase()}${day.slice(1)}`
    return Math.abs(d) < 25
      ? `${whose} lands within a few calories of where it was.`
      : `${whose} goes ${d > 0 ? 'up' : 'down'} about ${grouped(Math.abs(d))} kcal, to ${grouped(now)} kcal.`
  },
}

/**
 * SWAPPING A MEAL WITH ANOTHER DAY'S — Ashley's ruling, 29 Sep 2026, from three
 * options: they SWAP PLACES (Monday's dinner goes to Wednesday and Wednesday's
 * comes to Monday), over giving the emptied day a fresh dinner and over eating
 * the same dish on both. One phrasebook for the Move sheet and the coach's
 * card, because both are the same change through the same builder.
 *
 * `day` is a possessive that already reads as a sentence opener: "Today's",
 * "Wednesday's". Nothing here states a number the trial did not produce.
 */
export const DAY_MOVE = {
  /** Completes "Want me to ...". `day` is a plain label: "today" or "Wednesday". */
  lead: (slot: string, day: string, otherDay: string) => `swap ${poss(day)} ${slot} with ${poss(otherDay)}`,
  swapped: (slot: string, day: string, otherDay: string) =>
    `${cap(poss(day))} ${slot} and ${poss(otherDay)} swap places, so both days keep a ${slot}.`,
  /** Two DIFFERENT meals on two days (30 Sep 2026): Monday's dinner with Wednesday's lunch. */
  leadAcross: (slot: string, day: string, otherSlot: string, otherDay: string) =>
    `swap ${poss(day)} ${slot} with ${poss(otherDay)} ${otherSlot}`,
  swappedAcross: (slot: string, day: string, otherSlot: string, otherDay: string) =>
    `${cap(poss(day))} ${slot} and ${poss(otherDay)} ${otherSlot} swap places, and each is resized to fit the meal it lands in.`,
  unchangedAcross: 'The foods in each meal — only how much of each changes, to fit the meal it lands in',
  /** One item: the card prints these after "Unchanged:". */
  unchanged: 'The two swapped meals themselves, their foods and their amounts — only which day each one is on',
  /** A card row's label: "Today's dinner", "Wednesday's dinner". */
  rowLabel: (day: string, slot: string) => `${cap(poss(day))} ${slot}`,
  stillOnTarget: 'Both days are re-fitted around the swap and still land on your target.',
  /**
   * NAMES WHAT IS OFF (runs 7-10, M59): calories when they are off; otherwise the macro furthest outside its band,
   * so a day off on fat is never described as "about 12 under". `miss` is the engine's own verdict (dayVerdict).
   */
  offTarget: (day: string, kcal: number, offBy: number, miss?: { macro: string; delta: number }) =>
    !miss || miss.macro === 'calories'
      ? `${cap(day)} would come to ${grouped(kcal)} kcal, about ${grouped(Math.abs(offBy))} ${offBy > 0 ? 'over' : 'under'} your target.`
      : `${cap(day)} would come to ${grouped(kcal)} kcal, but ${miss.macro} ${grouped(Math.abs(miss.delta))} g ${miss.delta > 0 ? 'over' : 'under'} your target.`,
  /** A meal OTHER than the two named that changes with the swap: a different dish. */
  alsoLeftover: (day: string, slot: string, to: string) =>
    `${cap(poss(day))} ${slot} becomes ${to}, the leftovers of the dinner the night before.`,
  alsoFresh: (day: string, slot: string, to: string) =>
    `${cap(poss(day))} ${slot} becomes ${to}, cooked fresh instead of leftovers.`,
  // "SO THE DAY STILL FITS" ONLY WHEN IT DOES (8 Nov 2026, QA round 3): it was said over a day 21 g of protein over, and
  // over one a change took from 20 g over to 46 g over. `fits` is that day's own verdict after the change.
  alsoRefit: (day: string, slot: string, to: string, fits = true) =>
    `${cap(poss(day))} ${slot} becomes ${to}${fits ? ', so the day still fits' : ''}.`,
  /** ...or the same dish at a different size. */
  alsoResized: (day: string, slot: string, from: number, to: number, fits = true) =>
    `${cap(poss(day))} ${slot} goes from ${grouped(from)} to ${grouped(to)} kcal${fits ? ' so the day still fits' : ''}.`,
  andMore: (n: number) => `${n} more ${n === 1 ? 'meal changes' : 'meals change'} too.`,
  listStale: (days: string[]) =>
    `${cap(days.join(' and '))} ${days.length === 1 ? 'is' : 'are'} on your shopping list, so rebuild the list afterwards to match.`,
  listUnknown: "I couldn't check your shopping list. If either day is on it, rebuild the list afterwards to match.",
  /** The receipt's per-day row detail. */
  became: (to: string) => `→ ${to}`,
  done: (slot: string, day: string, otherDay: string) =>
    `${cap(poss(day))} ${slot} and ${poss(otherDay)} have swapped places.`,
  doneAcross: (slot: string, day: string, otherSlot: string, otherDay: string) =>
    `${cap(poss(day))} ${slot} and ${poss(otherDay)} ${otherSlot} have swapped places, each resized to fit.`,
  /** No card, and why. None of these points at a control. */
  refusals: {
    noBody: "I need your height, weight, age and sex before I can work out how your days fit together — you can add them in Profile.",
    whichSlot: 'Which meal did you want to swap — breakfast, lunch, dinner or a snack?',
    whichDays: "Which two days did you mean? For example, Monday's dinner with Wednesday's.",
    outOfRange: 'I can only swap meals between today and the next six days — which days did you mean?',
    sameDay: "Those are the same day, so there's nothing to swap.",
    sameDayOtherMeal: "Those two meals are on the same day. To trade two meals within a day, ask for one to move into the other's slot.",
    noSuchMeal: (slot: string) => `Your plan doesn't have a ${slot} at the moment, so there's nothing to swap it with. You can change how many meals a day you eat in Profile.`,
    nothingThere: (slot: string, day: string) => `There's no ${slot} planned for ${day} to swap with.`,
    sameDish: (slot: string, day: string, otherDay: string) =>
      `${cap(poss(day))} ${slot} and ${poss(otherDay)} are already the same meal, so there's nothing to swap.`,
    leftover: (day: string) =>
      `${cap(poss(day))} lunch is leftovers of the dinner the night before, so it can't be moved on its own. Move that dinner and the leftovers are worked out again from it.`,
    eaten: (slot: string) => `You've already logged today's ${slot} as eaten, so it can't move.`,
    /** A meal somebody else cooks for him (meals-elsewhere.ts) is not a dish of his to move. */
    elsewhere: (slot: string, day: string) =>
      `${cap(poss(day))} ${slot} is cooked for you, so there's no meal of yours there to swap. If you're cooking your own that day, pick a meal on that day's ${slot} first.`,
    ledgerUnreadable: "I couldn't check what you've eaten today just then, so I can't move today's meals. Try again in a moment.",
    notInPlan: (day: string, slot: string) => `${cap(poss(day))} ${slot} isn't one of your saved options any more, so I can't move it.`,
    wouldNotHold: "I can't make that swap fit your plan.",
    /** The swap would put one dish on one day twice (whole-app test #13). */
    twiceInDay: (day: string, dish: string, slot: string, otherSlot: string) =>
      `That would serve ${dish} twice ${day === 'today' ? 'today' : `on ${day}`}, as ${slot} and ${otherSlot}, so I haven't swapped them. Pick a different meal to swap with.`,
  },
  /** Putting a swap back. Every line says whether anything changed. */
  undo: {
    /** The claim alone, for a receipt whose title already says "Put back". */
    asTheyWere: (slot: string, day: string, otherSlot: string, otherDay: string) =>
      // "Today's and Tuesday's dinners", never "Today's dinner and Tuesday's are" (whole-app QA walk, 7 Nov 2026).
      slot === otherSlot
        ? `${cap(poss(day))} and ${poss(otherDay)} ${/(ch|sh|s)$/.test(slot) ? `${slot}es` : `${slot}s`} are as they were.`
        : `${cap(poss(day))} ${slot} and ${poss(otherDay)} ${otherSlot} are as they were.`,
    /** The sheet's note, which has no title to carry the words. */
    done: (slot: string, day: string, otherSlot: string, otherDay: string) =>
      `Put back: ${DAY_MOVE.undo.asTheyWere(slot, day, otherSlot, otherDay)}`,
    changed: "One of those meals has changed since, so I've left both as they are.",
    eaten: (slot: string) => `You've logged today's ${slot} as eaten since, so I've left both as they are.`,
    ledgerUnreadable: "I couldn't check what you've eaten today just then, so I've left both as they are. Try again in a moment.",
    saveFailed: "I couldn't put them back just then, so nothing has changed. Try again in a moment.",
    halfSaved: "Only half of it went back — try again to finish it.",
  },
  /** The sheet's line under a failed tap. `partial`: something did land, so it must not say "nothing". */
  failureLine: (why: string, partial: boolean) =>
    partial ? `${cap(why.replace(/[.!?]+$/, ''))}.` : `Nothing was swapped — ${why.replace(/[.!?]+$/, '')}.`,
  /** Why nothing changed, as a clause with no full stop (see moreMealOptionsWhy). */
  why: {
    changed: 'your meals changed since I asked',
    saveFailed: "the swap didn't save",
    halfSaved: 'only half of the swap saved — try it again to finish it',
  },
} as const

/**
 * MOVING CALORIES FROM ONE MEAL TO ANOTHER — Ashley's ruling, 20 Oct 2026: "Ask how much first", with buttons, then both
 * new sizes before Apply (meal-rebalance.ts). One phrasebook for the Move sheet and the coach, because both are the same
 * change through the same builder. `day` is a plain label ("today", "Wednesday"); nothing here states a number the
 * builder's trial did not produce.
 */
export const REBALANCE = {
  /** THE ASK, the app's and never the model's: the two meals as served now, then the question. */
  ask: (day: string, from: string, fromKcal: number, to: string, toKcal: number) =>
    `${cap(poss(day))} ${from} is ${grouped(fromKcal)} kcal and ${to} ${grouped(toKcal)}. How much should I move from ${from} to ${to}?`,
  /** One amount button. Carries the amount AND the meal, so a tap is a whole answer on its own. */
  chip: (kcal: number, to: string) => `${grouped(kcal)} kcal to ${to}`,
  /** Completes "Want me to ...". */
  lead: (kcal: number, day: string, from: string, to: string) => `move about ${grouped(kcal)} kcal from ${poss(day)} ${from} to ${to}`,
  rowLabel: (day: string, slot: string, name: string) => `${cap(poss(day))} ${slot} · ${name}`,
  size: (kcal: number, protein: number) => `${grouped(kcal)} kcal · ${grouped(protein)} g protein`,
  note: (delta: number) => (Math.abs(delta) < 10 ? 'same size' : `${delta > 0 ? 'up' : 'down'} ${grouped(Math.abs(delta))} kcal`),
  unchanged: "The foods in both meals, and your day's total — only how much of each of these two",
  /** The day's total, read off the trial. Within rounding: said as held. */
  dayHeld: (kcal: number) => `Your day stays at about ${grouped(kcal)} kcal: the same food, moved from one meal to the other.`,
  /** The two meals' sum moved by more than rounding should. Said as what it is. */
  dayMoved: (from: number, to: number) =>
    `Rounding to amounts you can measure takes these two meals from ${grouped(from)} to ${grouped(to)} kcal together.`,
  /** The day was off target, and its other meals are re-fitted around the two (her 10 Oct hold rule). */
  dayRefit: (from: number, to: number) =>
    `The rest of the day is re-fitted around these two towards your target, so your day goes from ${grouped(from)} to ${grouped(to)} kcal.`,
  /** PROTEIN NAMED: it moves with the food, and the card says how much. */
  protein: (from: string, lost: number, to: string, gained: number) =>
    `${cap(from)} goes down about ${grouped(lost)} g of protein and ${to} up about ${grouped(gained)} g.`,
  /** Asked for more than the meals can take: the most it can move, said. */
  capped: (asked: number, most: number, from: string, to: string) =>
    `${cap(from)} can only give ${to} about ${grouped(most)} kcal with both still a sensible meal, so this moves ${grouped(most)} rather than ${grouped(asked)}.`,
  /** A lunch that is last night's dinner: what a different size means for it. */
  leftover: (day: string, bigger: boolean) =>
    `${cap(poss(day))} lunch is the leftovers of the dinner the night before, so it becomes a ${bigger ? 'bigger' : 'smaller'} portion of those.`,
  done: (kcal: number, day: string, from: string, to: string) => `Moved about ${grouped(kcal)} kcal from ${poss(day)} ${from} to ${to}.`,
  /** The claim alone, for a receipt whose title already says "Put back". */
  asTheyWere: (day: string, from: string, to: string) => `${cap(poss(day))} ${from} and ${to} are as they were.`,
  /** The sheet's note, which has no title to carry the words. */
  undoDone: (day: string, from: string, to: string) => `Put back: ${REBALANCE.asTheyWere(day, from, to)}`,
  /** The receipt's row detail. */
  became: (kcal: number) => `now ${grouped(kcal)} kcal`,
  /** No card, and why. None of these points at a control. */
  refusals: {
    noBody: "I need your height, weight, age and sex before I can resize your meals — you can add them in Profile.",
    whichSlots: 'Which two meals — move calories from which one to which?',
    /** Two meals named and no way to tell which way: asked, with both directions as buttons. */
    whichWay: (a: string, b: string) => `Which way — from ${a} to ${b}, or from ${b} to ${a}?`,
    whichWayChip: (from: string, to: string) => `From ${from} to ${to}`,
    sameSlot: "That's the same meal, so there's nothing to move.",
    noSuchMeal: (slot: string) => `Your plan doesn't have a ${slot} at the moment. You can change how many meals a day you eat in Profile.`,
    nothingThere: (slot: string, day: string) => `There's no ${slot} planned for ${day}.`,
    outOfRange: 'I can only change meals for today and the next six days — which day did you mean?',
    eaten: (slot: string) => `You've already logged today's ${slot} as eaten, so it stays as you ate it.`,
    /** A meal somebody else cooks for him: the portion is the kitchen's, not his to change. */
    elsewhere: (slot: string, day: string) =>
      `${cap(poss(day))} ${slot} is cooked for you, so its size isn't yours to change. I can move calories between the meals you cook yourself.`,
    ledgerUnreadable: "I couldn't check what you've eaten today just then, so I can't change today's meals. Try again in a moment.",
    tooSmall: (kcal: number) => `${grouped(kcal)} kcal is too small to notice on the plate — that much is just the rounding.`,
    noRoom: (from: string, to: string) => `There's no room to move calories from ${from} to ${to} without one of them stopping being a sensible meal.`,
    wouldNotHold: "I can't make that change fit your plan.",
  },
  /** Why nothing changed, as a clause with no full stop. */
  why: {
    changed: 'your meals changed since I asked',
    saveFailed: "the change didn't save",
    halfSaved: 'only half of the change saved — try it again to finish it',
  },
  failureLine: (why: string, partial: boolean) =>
    partial ? `${cap(why.replace(/[.!?]+$/, ''))}.` : `Nothing was moved — ${why.replace(/[.!?]+$/, '')}.`,
  /**
   * THE WHOLE-DAY RESIZE'S "NOTHING TO RESIZE" (19 Oct 2026): it said "tell me which" to somebody who had named two
   * meals. With two named it offers the calorie move instead of asking for what she already said.
   */
  refitFits: (twoNamed: boolean) =>
    twoNamed
      ? "Your meals already add up to your targets, near enough, so there's nothing to resize as a whole. If you'd like some of one meal's calories moved to the other, tell me which way and I'll ask how much."
      : "Your meals already add up to your targets, near enough — nothing to resize. If a particular meal feels off, tell me which and I'll look at that one.",
} as const

/**
 * WHAT THE COACH TEXTS YOU, and it is the coach saying it.
 *
 * Ashley chose notifications on 17 Sep 2026, and on 6 Nov 2026 asked for them
 * to read like a message from your coach on WhatsApp: "Hey Ashley, are you
 * ready for your session today?", "Hey Ashley, how was the workout this
 * morning?". The SAME sentence is the notification and the coach's message in
 * the chat (her ruling "Chat, with a shortcut"), so it is written once, here,
 * where `test:coach-moments` and the coach exam can grade it.
 *
 * A TEXT, NOT A LOCK-SCREEN LABEL: sentence case, her name first when the app
 * knows it, a question where one is natural. Never an exclamation mark — a
 * coach checking in, not an app shouting.
 *
 * NO NUMBERS EXCEPT THE WEEK'S SESSIONS, deliberately. The message may be read
 * hours late; a figure quoted in it is one the app cannot promise is still true.
 * The weekly review is the exception because the count IS its subject ("3 of 4
 * sessions done"), and it is said on the Saturday it is read. The streak line
 * went with the streak (his 13 Nov 2026 ruling, weekly consistency instead).
 *
 * No grams and no named food on the protein line: it cannot see her diet or
 * her allergies, and "a protein-rich snack" is true for every one of them.
 */
export interface CoachMessageDetail {
  /** The name the coach uses for her (the profile's display name). Blank means no name: "Hey, …". */
  name?: string | null
  /** This week's sessions so far, Monday to Sunday, for the weekly review (his strategy, 13 Nov 2026). */
  weekDone?: number
  weekPlanned?: number
  /** Meals accounted for today, for the meal line's two wordings. */
  mealsLogged?: number
  /** When the session being asked about finished, in her words. Absent reads as "earlier". */
  finishedWhen?: 'this morning' | 'this afternoon' | 'this evening' | 'yesterday' | null
  /** What is coming up (25 Nov 2026): today's session, a clash, a pattern. Absent reads as the plain sentence. */
  session?: { name: string; lift: string | null; weight: string | null } | null
  clash?: { activity: string; when: 'today' | 'yesterday'; lift: string | null } | null
  pattern?: { kind: 'stuck_lift'; lift: string; weight: string; sessions: number; option?: OptionKey; repsTop?: number; lighter?: string; easy?: 'step' | 'reps_first' | 'hold' } | { kind: 'too_hard'; times: number } | { kind: 'low_protein'; days: number } | null
  /** This week's bests, named with their numbers (25 Nov 2026, the review that says what moved). */
  weekBests?: { lift: string; best: string }[]
}

export function coachMessage(key: string, d: CoachMessageDetail = {}): string {
  const name = (d.name ?? '').trim()
  const hey = name ? `Hey ${name}, ` : 'Hey, '
  switch (key) {
    case 'session_feel': return `${hey}how was the workout ${d.finishedWhen ?? 'earlier'}?`
    case 'workout_today': {
      // THE SESSION BY NAME (25 Nov 2026, his "not proactive enough"): which session, and the lift it is built around.
      const s = d.session
      if (!s) return `${hey}are you ready for your session today?`
      return `${hey}${s.name} today${s.lift && s.weight ? `, with ${s.lift} at ${s.weight}` : ''}. Ready for it?`
    }
    case 'load_clash': {
      const c = d.clash
      const session = d.session?.name ?? "today's session"
      if (!c) return ''
      return c.when === 'today'
        ? `${hey}${session} and ${c.activity} on the same day. Lift first, and want me to trim the extras so your legs have something left?`
        : `${hey}${c.activity} yesterday and ${session} today, so your legs may be tired. Want me to trim the extras and keep ${c.lift ?? 'the main lift'} as planned?`
    }
    case 'pattern_spotted': {
      const p = d.pattern
      if (!p) return ''
      // THE FINDING AND THE ONE BEST OPTION, never "there's a fix, want it?" (Builder E15, progression-options.ts).
      if (p.kind === 'stuck_lift') return stallMessage(hey, p) ?? ''
      if (p.kind === 'too_hard') return `${hey}you've marked ${p.times} lifts as too hard this week. Want your next session lighter so you recover?`
      return `${hey}protein's come in under your target ${p.days} days running. A protein snack in the evening would close most of the gap. Want one added to your day?`
    }
    case 'session_not_logged': return `${hey}today's session is still waiting. Even a short one keeps you moving forward. Got twenty minutes?`
    case 'missed_yesterday': return `${hey}yesterday's session got away from you, and that's fine. Want to move it or let it go?`
    case 'comeback': return `${hey}how about a ten-minute walk today? Small still counts.`
    case 'door_open': return `${hey}no pressure at all. Whenever you want to pick things back up, I'm here, and we'll start gently.`
    case 'week_review': {
      const done = Math.max(0, d.weekDone ?? 0)
      const planned = Math.max(0, d.weekPlanned ?? 0)
      // WHAT MOVED AND WHAT DRAGGED (25 Nov 2026, his "build the weekly review that says what moved"): a best set this
      // week, named with its number, and the one thing to change, said as an offer. Without either, the plain review.
      const bests = d.weekBests ?? []
      const moved = bests.length === 0 ? ''
        : bests.length === 1 ? `, and a new best on ${bests[0].lift}: ${bests[0].best}`
          : `, and new bests on ${bests[0].lift} (${bests[0].best}) and ${bests[1].lift} (${bests[1].best})`
      const p = d.pattern
      const drag = !p ? null
        : p.kind === 'stuck_lift' ? stallDrag(p)
          : p.kind === 'too_hard' ? `You've marked ${p.times} lifts too hard though. Want your next session lighter?`
            : `Protein came in under target ${p.days} days running though: a protein snack in the evening would close most of it. Want one added?`
      if (planned > 0 && done >= planned) return `${hey}your week so far: all ${planned} sessions done${moved}. ${drag ?? (moved ? "That's real progress. Anything you'd change for next week?" : "That's the part most people find hardest. Anything you'd change for next week?")}`
      if (done > 0) return `${hey}your week so far: ${done} of ${planned} sessions done${moved}. ${drag ?? 'Want a quick look at what worked, and what to change for next week?'}`
      return `${hey}this week didn't go to plan, and that's fine. ${drag ?? 'Want to make next week easier to fit in?'}`
    }
    case 'plan_week': return `${hey}shall we plan next week? Which days suit training, and any meals out I should know about?`
    case 'meal_not_logged': return (d.mealsLogged ?? 0) >= 1
      ? `${hey}just one meal logged today. Add the rest so your numbers add up?`
      : `${hey}nothing logged on Nutrition yet today. Got a minute to add what you've eaten?`
    case 'protein_short': return `${hey}you're behind on protein today. It's what rebuilds the muscle you train, so a protein-rich snack this evening would help close the gap.`
    case 'block_review': return `${hey}that's a block done, well done. Want to see what moved?`
    case 'beat_target': return `${hey}you're beating the weights I set you, which means you're getting stronger. Want them raised?`
    // A KEY WITH NO SENTENCE IS NOT A SENTENCE. Returning something generic
    // here would let a new moment ship with placeholder words nobody wrote,
    // which is exactly how a screen ends up speaking in a voice no one chose.
    default: return ''
  }
}

/**
 * THE SHORTCUT UNDER A MESSAGE (her ruling 6 Nov 2026, "Chat, with a
 * shortcut"): a reminder opens the chat, and one about the session or food
 * carries a small button to it, so the one tap she liked is still there.
 */
export function coachMessageShortcut(key: string): 'exercise' | 'nutrition' | null {
  if (key === 'workout_today' || key === 'session_not_logged' || key === 'load_clash') return 'exercise'
  if (key === 'meal_not_logged' || key === 'protein_short') return 'nutrition'
  return null
}

/** The shortcut's words, the same on every message that carries it. */
export function coachShortcutLabel(to: 'exercise' | 'nutrition'): string {
  return to === 'exercise' ? "Open today's session" : 'Open Nutrition'
}

// ---------------------------------------------------------------------------
// ASKING
// ---------------------------------------------------------------------------

/**
 * `ask('take **Lateral Raises** out of Monday')`
 *   → `'Want me to take **Lateral Raises** out of Monday?'`
 *
 * Pass a bare verb phrase: no leading capital, no trailing punctuation. Both
 * are added here, so a caller cannot half-apply the house style.
 *
 * The opener is inlined rather than held in an exported constant. A constant
 * would have been the obvious way to let a gate compare the chips against the
 * cards — but nothing in the app would have imported it, and `test:no-dead-code`
 * is right to call that out: an export no caller reads is how GOAL_NOUN ended up
 * written and dead. A gate can call ask('x') and read the prefix off the result,
 * which is a stronger check anyway because it exercises the function.
 */
/**
 * A PERSONAL BEST, WITH ITS UNIT ATTACHED. One function, because the three
 * places that show a PB — the badge on the set row, the end-of-session
 * summary and Home's recent list — each used to print `${newWeight}kg` and
 * would have rendered a 12-rep best as "12kg". A number in the wrong unit
 * is worse than no number: it looks right.
 *
 * Ashley's ruling, 16 Sep 2026: at bodyweight the record is the most reps
 * in one set; once a belt goes on, the record is the added weight. Hers of
 * 17 Sep added a fourth: a best the estimate found shows the whole SET. So
 * the readings are four sentences, not one sentence with a variable.
 */
export type BestReading =
  | { kind: 'load'; weightKg: number }
  | { kind: 'added_load'; addedKg: number }
  | { kind: 'reps'; reps: number }
  /** A timed hold's best, in seconds (device test, 29 Nov 2026, B10: "Side Plank · 40 reps"). */
  | { kind: 'hold'; seconds: number }
  /**
   * A best the ESTIMATE found, not the bar. You lifted less weight for more
   * reps and worked harder for it — real progress that a heaviest-ever record
   * cannot see. It shows the whole set, because the alternative is what this
   * used to do: fire on the estimate and then print the lighter weight on its
   * own, so someone whose best is 100kg read "95kg" labelled as a best.
   * Ashley's ruling, 17 Sep 2026, from three options.
   */
  | { kind: 'best_set'; weightKg: number; reps: number }

/**
 * ONE ARGUMENT, NOT A METRIC AND A LOOSE NUMBER. The old signature was
 * (metric, value) and every one of its three call sites re-derived `value`
 * with its own ternary over four fields — which is the bug surface, not the
 * renderer. A caller that picked the wrong field passed a valid number for
 * the wrong kind and this function had no way to know.
 */
export function personalBest(reading: BestReading): string {
  if (reading.kind === 'reps') return `${reading.reps} reps`
  if (reading.kind === 'hold') return `${reading.seconds} s`
  if (reading.kind === 'added_load') return `+${reading.addedKg}kg`
  if (reading.kind === 'best_set') return `${reading.weightKg}kg × ${reading.reps}`
  return `${reading.weightKg}kg`
}

/**
 * The words that go beside a best_set reading, so both screens that show one
 * say the same thing. Kept here rather than written twice: two copies of a
 * four-word qualifier is two things to drift, and the drifted one is the one
 * nobody re-reads.
 */
/**
 * WHAT YOU DID LAST TIME, said so it cannot be read as an instruction.
 *
 * Ashley, 17 Sep 2026, looking at her own dumbbell rows: *"Last sets
 * prescribed were sets of 11 reps. Is thay correct at the end of a
 * exercise?"* Nothing had prescribed 11. The faint numbers in the boxes were
 * her OWN last session — 9, 11, 11 — shown in the same grey the app uses for
 * a hint, with nothing saying which they were. She read her history as a
 * prescription, and it is the only reading the screen supported.
 *
 * Her ruling, 18 Sep 2026, from three options: **mark them "last time"** —
 * the numbers stay in the boxes where her thumb is, and the row says what
 * they are. She rejected moving them out of the boxes to a line above the
 * sets (history one glance further away mid-set) and emptying the boxes
 * entirely (a number to type on every set instead of a tap).
 *
 * ONE ARGUMENT OVER A UNION, the same shape as personalBest above and for the
 * same reason: a reps count and a kilo figure are different quantities, and a
 * caller holding a loose number must not be able to render it as either.
 */
export type LoggedSetReading =
  | { kind: 'loaded'; weightKg: number; reps: number }
  | { kind: 'bodyweight'; reps: number }
  | { kind: 'added_load'; addedKg: number; reps: number }

/** What is left of the day's calories, or how far over it is: never "0 left" past the target (M33). */
export function kcalLeftOrOver(remainingKcal: number): string {
  const n = Math.round(remainingKcal)
  return n < 0 ? `${-n} over` : `${n} left`
}

/** "lunch", "lunch and dinner", "breakfast, lunch and snack". */
function slotList(slots: string[]): string {
  return slots.length <= 1 ? (slots[0] ?? '') : `${slots.slice(0, -1).join(', ')} and ${slots[slots.length - 1]}`
}

/** The day's one named miss (meal-generation's namedMiss): calories when they are off, else the macro furthest out. */
export type DayMiss = { macro: 'calories' | 'protein' | 'carbs' | 'fat'; delta: number }

/**
 * HOW FAR OFF THE DAY IS, NAMING THE SAME MISS AS THE HEADER (1 Nov 2026, whole-app test): the header said "fat 11 g
 * under" and the line under it "87 kcal under your target", inside the calorie band. With a named miss given, that is
 * what is said; without one (an older caller), the calorie gap as before.
 */
function missGap(deltaKcal: number, miss: DayMiss | null | undefined): string {
  if (miss && miss.macro !== 'calories') return `${grouped(Math.abs(miss.delta))} g ${miss.delta > 0 ? 'over' : 'under'} your ${miss.macro} target`
  const d = miss ? miss.delta : deltaKcal
  // THOUSANDS GROUPED as every other number on the screen (QA walk Q2, 11 Dec 2026: "The day is 1009 kcal under").
  return `${grouped(Math.abs(d))} kcal ${d > 0 ? 'over' : 'under'} your target`
}

/**
 * THE ONE LINE UNDER TODAY'S MEALS WHEN THE DAY FITS AROUND WHAT WAS EATEN
 * (Ashley's ruling, 10 Oct 2026: "says so in one line with an undo"; beyond
 * about 25% "leaves the meals alone and says plainly how far over or under").
 * Null when there is nothing to say.
 */
export function aroundEatenLine(a:
  | { kind: 'none' }
  | { kind: 'kept'; deltaKcal: number; miss?: DayMiss | null }
  | { kind: 'resized'; factor: number; slots: string[]; eatenVsPlanKcal: number; eatenSlots: string[] }
  | { kind: 'too_far'; deltaKcal: number; miss?: DayMiss | null }): string | null {
  const gap = (d: number) => missGap(d, a.kind === 'kept' || a.kind === 'too_far' ? a.miss : null)
  if (a.kind === 'none') return null
  if (a.kind === 'kept') return `Your meals are as planned. Today is ${gap(a.deltaKcal)}.`
  if (a.kind === 'too_far') return `Today is ${gap(a.deltaKcal)}: too far to fix by changing portions, so your meals are as planned.`
  const more = a.eatenVsPlanKcal > 0
  const pct = Math.round(Math.abs(a.factor - 1) * 100)
  // WHEN WHAT WAS EATEN MATCHED THE PLAN, IT IS NOT THE REASON (8 Nov 2026, QA round 3): "Breakfast came to 0 kcal less
  // than planned, so dinner and snack are 1% smaller" blamed a meal eaten exactly as planned. The re-fit is then for
  // the day's own targets, and it says that.
  if (Math.abs(a.eatenVsPlanKcal) < 10) {
    return `To land today on your targets, ${slotList(a.slots)} ${a.slots.length === 1 ? 'is' : 'are'} ${pct}% ${a.factor < 1 ? 'smaller' : 'bigger'}.`
  }
  return `${slotList(a.eatenSlots).replace(/^./, c => c.toUpperCase())} came to ${grouped(Math.abs(a.eatenVsPlanKcal))} kcal ${more ? 'more' : 'less'} than planned, so ${slotList(a.slots)} ${a.slots.length === 1 ? 'is' : 'are'} ${pct}% ${a.factor < 1 ? 'smaller' : 'bigger'} today.`
}

/** What the fit-around line calls what he did: one word for a swap and for an edit (his ruling, below). */
const WHAT_HE_DID = 'your change'
/**
 * THE ONE LINE WHEN A SWAP HELD THE DAY'S OTHER DISHES (runs 3-4, M34;
 * Ashley 10 Oct 2026, "Resize, else leave"): the same promise as the logged-
 * meal line above, one line, an Undo beside a resize, and the gap said
 * plainly when the dishes could not fit. Null when there is nothing to say.
 *
 * "YOUR CHANGE", ALWAYS (his ruling 10 Nov 2026, over matching the words to what he did and over leaving it): the
 * same line follows an EDIT to a meal already eaten, where nothing was swapped, and it said "your swap" there too.
 */
export function heldAroundLine(h:
  | { kind: 'none'; slots: string[] }
  | { kind: 'resized'; factor: number; slots: string[]; deltaKcal: number; sizes?: { slot: string; fromKcal: number; toKcal: number }[] }
  | { kind: 'too_far'; slots: string[]; deltaKcal: number; miss?: DayMiss | null }
  | { kind: 'kept'; slots: string[]; deltaKcal: number; miss?: DayMiss | null }): string | null {
  const gap = (d: number) => missGap(d, h.kind === 'kept' || h.kind === 'too_far' ? h.miss : null)
  const yours = `your ${slotList(h.slots)}`
  if (h.kind === 'none') return null
  if (h.kind === 'kept') return `Kept ${yours} as planned after ${WHAT_HE_DID}. The day is ${gap(h.deltaKcal)}.`
  if (h.kind === 'too_far') return `Kept ${yours} as planned: fitting ${h.slots.length === 1 ? 'it' : 'them'} around ${WHAT_HE_DID} would take more than a 25% change. The day is ${gap(h.deltaKcal)}.`
  // WHAT EACH MEAL REALLY CAME TO (live test, 19 Oct 2026): one factor, rounded per ingredient, lands each meal
  // differently, so the line names each meal's own change rather than the factor asked for.
  if (h.sizes && h.sizes.length > 0) {
    const pctOf = (z: { fromKcal: number; toKcal: number }) => z.fromKcal > 0 ? Math.round(Math.abs(z.toKcal / z.fromKcal - 1) * 100) : 0
    // NOTHING TO SAY WHEN NOTHING MOVED (QA walk, 10 Nov 2026): every meal rounding to 0% printed "your breakfast is
    // the same size, your lunch is the same size and your snack is the same size", with an Undo for nothing.
    if (h.sizes.every(z => pctOf(z) === 0)) return null
    const each = h.sizes.map(z => {
      const pct = pctOf(z)
      return pct === 0 ? `your ${z.slot} is the same size` : `your ${z.slot} is ${pct}% ${z.toKcal < z.fromKcal ? 'smaller' : 'bigger'}`
    })
    const list = each.length === 1 ? each[0] : `${each.slice(0, -1).join(', ')} and ${each[each.length - 1]}`
    return `To fit around ${WHAT_HE_DID}, ${list}. Same ${h.slots.length === 1 ? 'dish' : 'dishes'}.`
  }
  const pct = Math.round(Math.abs(h.factor - 1) * 100)
  if (pct === 0) return null
  return `To fit around ${WHAT_HE_DID}, ${yours} ${h.slots.length === 1 ? 'is' : 'are'} ${pct}% ${h.factor < 1 ? 'smaller' : 'bigger'}. Same ${h.slots.length === 1 ? 'dish' : 'dishes'}.`
}

/**
 * WHAT A LOGGED SET SAYS UNDER ITS ROW, in its own unit (runs 3-4, M42): a
 * 33-second plank read "33 reps" and one rep read "1 reps".
 */
export function setReading(set: { count: number; unit: 'reps' | 'seconds' | 'meters'; isBodyweight: boolean; weightKg: number; addedLoadKg?: number | null; unloadedWord?: string | null }): string {
  const n = set.count
  const amount = set.unit === 'seconds' ? `${n} s` : set.unit === 'meters' ? `${n} m` : `${n} ${n === 1 ? 'rep' : 'reps'}`
  // WEIGHT ADDED TO BODYWEIGHT IS SAID (a tester, 18 Nov 2026: chin-ups with 5 kg on a belt read "8 reps · Bodyweight",
  // the belt lost). Tested FIRST, as loggedSetReading does: a belted set is a bodyweight row that also carries a load.
  if (set.addedLoadKg != null && set.addedLoadKg > 0) return `${amount} · Bodyweight +${set.addedLoadKg}kg`
  // A BAND MOVE SAYS "Band" (the Exercise walk, 18 Nov 2026, E9): the card's own badge reads Band and the line under
  // its logged set read "Bodyweight". The word is the card's (unloadedLoadLabel), handed in; absent, "Bodyweight".
  return set.isBodyweight ? `${amount} · ${set.unloadedWord || 'Bodyweight'}` : `${amount} @ ${set.weightKg}kg`
}

/**
 * ONE OTHER MEAL A SWAP CHANGED, said after the tap (runs 3-4, M34). A
 * different dish is named; a resize is said as a size.
 */
export function swapKnockOnLine(c: { slot: string; kind: 'dish' | 'size'; from: string | null; to: string; fromKcal: number | null; toKcal: number }): string {
  const slot = c.slot.charAt(0).toUpperCase() + c.slot.slice(1)
  if (c.kind === 'dish') return `${slot} changed too, so the day still fits: ${c.from ?? 'nothing'} is now ${c.to}.`
  return `${slot} changed size so the day still fits: ${c.to}, ${c.fromKcal == null ? '?' : grouped(c.fromKcal)} → ${grouped(c.toKcal)} kcal.`
}

/**
 * WHAT "REST OF BLOCK" MEANS, said on the swap (Ashley, 10 Oct 2026, "Keep to
 * the block, say it"): the date it ends and that the plan then changes
 * exercises. `until` is the next block's first day as the screen says a date
 * ("Mon 5 Oct", day-labels.ts's shortDate, formatted by the caller so the
 * phrasebook imports nothing); null on the last block.
 */
export function blockSwapLine(until: string | null, why: 'block' | 'rotation' = 'block'): string {
  if (!until) return 'Swaps it for the rest of your plan.'
  // The plan changes THIS exercise before the block ends (an accessory's variation rotates mid-block): the swap
  // stops there, and the line says so rather than naming a block end it never reaches (QA walk, 10 Nov 2026).
  return why === 'rotation'
    ? `Swaps it until ${until}, when your plan moves this slot on to its next exercise.`
    : `Swaps it until ${until}, when your next block starts and some exercises change.`
}

/**
 * A CATALOGUE TIER IN PLAIN WORDS (runs 3-4, LOW): the swap sheet printed
 * "tier2 compound". Never a raw code on screen.
 */
export function tierWords(tier: string | null | undefined): string {
  switch (tier) {
    case 'tier1_compound': return 'main compound'
    case 'tier2_compound': return 'compound'
    case 'tier3_isolation': return 'isolation'
    case 'primer': return 'warm-up'
    case 'cardio': return 'cardio'
    default: return (tier ?? '').replace(/_/g, ' ').replace(/\btier\s*\d\b/g, '').trim() || 'exercise'
  }
}

/**
 * THE WEIGHT IN THE BOX IS THE SET JUST DONE (H25, 10 Oct 2026). Shown under a
 * working row only when the carried number differs from the plan's, so the
 * faint figure never reads as a prescription it is not.
 */
export function sameAsSet(setNumber: number): string {
  return `weight from set ${setNumber}`
}

/**
 * THE NEXT SET MOVED BY THE REPS JUST DONE (his ruling 23 Nov 2026, "1"; set-nudge.ts). Says what he did and what
 * the box now holds, so the changed number is never mistaken for the plan's.
 */
export function setNudgeLine(n: { reps: number; fromSet: number; kg: number; direction: 'up' | 'down'; atCeiling?: boolean }): string {
  return n.direction === 'up'
    ? `${n.reps} reps on set ${n.fromSet}, so up to ${n.kg} kg${n.atCeiling ? ', as heavy as this goes' : ''}`
    : `${n.reps} reps on set ${n.fromSet}, so down to ${n.kg} kg`
}

/**
 * MORE WORKING SETS LOGGED THAN PLANNED (30 Nov 2026, his bench: 4 logged against "3 × 6-8"). Extra sets are allowed;
 * the card says the count he did beside the plan's, never "4/3" and never a bar that stops at 3. Null when he did not
 * go past the plan.
 */
export function extraSetsLine(done: number, planned: number): string | null {
  if (!(planned > 0) || !(done > planned)) return null
  const extra = done - planned
  return `${done} sets done · ${extra} extra`
}


/**
 * A WARM-UP TICKED AT SET 1'S WEIGHT (30 Nov 2026): refused, and says to go lighter. Never tells him to log a warm-up
 * he did as a working set: that would be a record of a set nobody did (the lead's review, M5).
 */
export function warmupAtWorkingWeight(kg: number, workingKg: number): string {
  return kg === workingKg
    ? `${kg} kg is your Set 1 weight, so it isn't a warm-up. Go lighter here.`
    : `${kg} kg is over your Set 1 weight (${workingKg} kg), so it isn't a warm-up. Go lighter here.`
}

export function lastTime(reading: LoggedSetReading): string {
  // NEVER A BARE COUNT. "last time 9" beside a weight box reads as 9kg;
  // the kind travels with the number, same rule as personalBest.
  if (reading.kind === 'bodyweight') return `last time bodyweight × ${reading.reps}`
  if (reading.kind === 'added_load') return `last time +${reading.addedKg}kg × ${reading.reps}`
  return `last time ${reading.weightKg}kg × ${reading.reps}`
}

/**
 * The bridge from a stored set to the reading above, for the same reason
 * `bestReadingOf` exists: the caller must not rebuild it with a ternary.
 * That exact shape is what put "12 kg" on a reps record — three call sites,
 * each with its own ternary, two of them wrong.
 *
 * The order of the branches is the whole content of this function. A belted
 * dip carries `is_bodyweight: true` AND an added load, so added load must be
 * tested first or it renders as a plain bodyweight set with its belt lost.
 * And a row with no weight is a bodyweight row whether or not the flag was
 * set — the flag arrived later than the rows, so history predates it.
 */
export function loggedSetReading(log: {
  weight_kg: number
  reps_completed: number
  is_bodyweight?: boolean | null
  added_load_kg?: number | null
}): LoggedSetReading {
  if (log.added_load_kg != null && log.added_load_kg > 0) {
    return { kind: 'added_load', addedKg: log.added_load_kg, reps: log.reps_completed }
  }
  if (log.is_bodyweight || !(log.weight_kg > 0)) {
    return { kind: 'bodyweight', reps: log.reps_completed }
  }
  return { kind: 'loaded', weightKg: log.weight_kg, reps: log.reps_completed }
}

/**
 * The heading over the swap options that clear every constraint except the
 * trainee's training style. Ashley's ruling, 18 Sep 2026: show them, below
 * the ones that match, with a line saying what they are.
 *
 * IT DOES NOT NAME THE STYLE, deliberately. The four style labels are phrases
 * ("Functional / athletic", "Combat / conditioning") that do not fit inside a
 * possessive, and a second copy of them here would be a second thing to drift.
 * There is exactly one training style on a profile, so "your training style"
 * points at it without ambiguity.
 */
/**
 * COOK ONCE, EAT TWICE — the two sentences that keep a deliberate repeat from
 * reading as an accidental one.
 *
 * On 19 Sep 2026 the app was fixed to stop serving the same meals every day.
 * Hours later it was taught to serve tonight's dinner again at lunch, on
 * purpose. From the outside those are the same thing, so each side of the pair
 * has to say which it is: the dinner promises the repeat before it happens,
 * and the lunch names where it came from. A repeat the app cannot explain is
 * indistinguishable from the bug.
 *
 * Both are here rather than inline so test:coach-voice and the coach exam can
 * grade them alongside every other sentence the app writes.
 */
export const COOK_ONCE = {
  /** On the dinner that will be cooked in double. */
  dinner: 'Cook both portions together — tomorrow\'s lunch is this.',
  /** On the lunch that came out of last night's pan. */
  lunch: 'Last night\'s dinner.',
  /** Above the batch rows (runs 7-10, H37): cook it all tonight, keep tomorrow's lunch aside. */
  batchHeading: 'Cook it all tonight, then keep tomorrow\'s lunch aside:',
} as const

export const OUTSIDE_YOUR_STYLE = 'Outside your training style'

export const BEST_SET_QUALIFIER = 'best set'

/**
 * The bridge for callers that hold a PRMetric and its already-chosen number —
 * Home's recent list, which is built from the PR cache's heaviest-ever
 * figures and therefore can never be the estimate case.
 *
 * It exists so that caller does not rebuild a reading with a ternary, which
 * is exactly the shape that put "12 kg" on a reps record. There is no
 * 'best_set' branch here ON PURPOSE: a metric alone cannot express it, so a
 * caller holding only a metric must not be able to claim one.
 */
export function bestReadingOf(metric: 'load' | 'added_load' | 'reps', value: number, setReps?: number, hold?: boolean): BestReading {
  // A timed hold logs its seconds in the reps box, so its "most reps" best is seconds (B10). The caller says which.
  if (metric === 'reps') return hold ? { kind: 'hold', seconds: value } : { kind: 'reps', reps: value }
  // A best the estimate found carries its set's reps: the whole set, never a bare lighter weight (17 Sep ruling).
  if (metric === 'load' && setReps != null && setReps > 0) return { kind: 'best_set', weightKg: value, reps: setReps }
  if (metric === 'added_load') return { kind: 'added_load', addedKg: value }
  return { kind: 'load', weightKg: value }
}

/**
 * "Back Squat at 62.5kg" / "Press-Up at 15 reps" / "Chin-Up at +10kg" — a
 * record named in a sentence, with its unit, in ONE place.
 *
 * Four sentence builders (the Home tip, the coach's two nudges, and the text
 * handed to the coach) each wrote `${name} at ${weightKg}kg` off a shape that
 * carried only a weight — so a reps record, whose weight is legitimately 0,
 * came out as "Standing Band Hip Abduction at 0kg" (M16/L32, 9 Oct 2026). The
 * kind travels with the number now and none of them can drop it: the shape
 * they are handed has no `weightKg` to reach for.
 */
export interface RecordFact { exerciseName: string; metric: 'load' | 'added_load' | 'reps'; value: number; setReps?: number; /** A timed hold: the value is seconds. */ hold?: boolean }
export function recordPhrase(pr: RecordFact): string {
  return `${pr.exerciseName} at ${personalBest(bestReadingOf(pr.metric, pr.value, pr.setReps, pr.hold))}`
}

/**
 * WHEN SOMETHING HAPPENED, said so it cannot be heard as "just now" (1 Nov 2026). A best is shown for
 * seven days, and "That's a PR — bench at 80 kg" on a Sunday about Thursday's set reads as a session
 * she just finished, on a day she trained nothing: the same untruth as the coach's "you've just
 * wrapped up your workout". "today", "yesterday", else "on Thursday". `today` is the app's date.
 */
export function whenSaid(date: string, today: string): string {
  if (date === today) return 'today'
  const d = new Date(`${date}T12:00:00`)
  const t = new Date(`${today}T12:00:00`)
  if (Math.round((t.getTime() - d.getTime()) / 86_400_000) === 1) return 'yesterday'
  return `on ${d.toLocaleDateString('en-US', { weekday: 'long' })}`
}

export function ask(verbPhrase: string): string {
  // ALREADY A QUESTION (18 Nov 2026, read off a screenshot: "Want me to Shall I record your tree-nut allergy...?", and
  // the Pregnant tick's offer read the same way): words that open with their own question are said as written.
  if (/^(shall i|should i|want me to|do you want|would you like)\b/i.test(verbPhrase.trim())) return verbPhrase.trim()
  // ...and words that already ask their own question and go on after it ("Pause your plan from today? Nothing will be
  // due ...", the lead's review, 5 Dec 2026: it read "Want me to Pause your plan from today? ... until you resume?"). A
  // lone trailing "?" is a caller's slip and is still normalised below.
  if (/\?\s+\S/.test(verbPhrase.trim())) return verbPhrase.trim()
  const trimmed = verbPhrase.trim().replace(/[.?!:]+$/, '')
  return `Want me to ${trimmed}?`
}

/**
 * "Which exercise did you want to take out?" — the five hand-written variants
 * of this question the audit found, as one shape.
 *
 * The verb is the caller's because it is the only part that differs, and
 * because a generic "which one did you mean?" is worse coaching: it makes the
 * person remember what they just asked for.
 */
export function whichOne(noun: string, verbPhrase: string): string {
  return `Which ${noun} did you want to ${verbPhrase}?`
}

// ---------------------------------------------------------------------------
// WHEN IT CANNOT
// ---------------------------------------------------------------------------

/**
 * The plan has not arrived yet. Five verbatim copies of this existed.
 *
 * NOT an apology: nothing is wrong, the data is in flight. An apology here
 * teaches people that the app is fragile.
 */
export const NOT_LOADED_YET = "Your plan hasn't loaded yet — give it a moment and ask me again."

/** The week specifically, which fails differently from the whole plan. */
export const WEEK_NOT_LOADED = "I can't see this week on your plan just now — give it a moment and ask me again."

/**
 * A write did not land. EIGHT wordings of this existed across 13 call sites —
 * "could not be saved", "didn't save", "Could not save this", with and without
 * a named subject and with three different tails.
 *
 * ONE SENTENCE, AND IT NAMES THE THING. Saying what failed matters more than
 * saying it warmly: a bare "that didn't save" leaves a person unsure which of
 * two taps to repeat.
 *
 * IT DELIBERATELY DOES NOT SAY "NOTHING HAS CHANGED", and that was a real bug
 * caught before it shipped. The first draft did, because it reads as reassuring
 * and is true at most call sites. It is false at
 * `pending-action-executor.ts:1025`: the shorten path pushes its result into
 * `landed` and returns the new mesocycle BEFORE attempting the save, so the
 * session on screen really is shorter and only the persistence failed. That
 * sentence would have contradicted the landed line printed directly beside it —
 * the app claiming a fact about its own state that its own receipt disproves,
 * which is the exact defect class the 15 Sep claim guard exists for.
 *
 * What is true at all 13 sites is only that the save failed. Whether anything
 * changed locally is knowable from the receipt's own `landed` list, so the
 * surface that has that list says it, and this sentence does not guess.
 */
/**
 * HOW TO TRAIN A SUPERSET, said once under the pair rather than on each row.
 *
 * The first half has always been there. The SECOND half is Ashley's handoff,
 * 19 Sep 2026: when a member of the pair has a build-up, the footnote says so
 * — because the alternation instruction, read literally, tells somebody to
 * alternate their warm-up sets with the other exercise, and that is not how
 * a superset is run. You ramp the loaded lift on its own, then start pairing.
 *
 * DECIDED HERE UNDER THE CSCS DELEGATION, and the basis rather than the
 * assertion: a build-up exists to prepare ONE movement's tissue and groove
 * its pattern at rising load. Alternating it with an unrelated exercise adds
 * fatigue and time between the very steps that are meant to run close
 * together, and the second exercise gets a warm-up it did not need. The
 * pairing begins once the ramp has done its job.
 *
 * Empty string when nothing ramps, so the caller renders one line rather
 * than a line with a trailing separator — the shape `couldNot` uses below.
 */
export function supersetAlternation(rampedLabels: string[] = []): string {
  const base = 'alternate — no rest between'
  if (rampedLabels.length === 0) return base
  const names = rampedLabels.length === 1
    ? rampedLabels[0]
    : `${rampedLabels.slice(0, -1).join(', ')} and ${rampedLabels[rampedLabels.length - 1]}`
  return `${base} · ramp ${names} first, then start the pairing`
}

export function didNotSave(thing: string): string {
  return `${thing} didn't save. Check your connection and give it another go.`
}

/**
 * AN EASE-OFF THAT DID NOT SAVE AND COULD NOT BE TAKEN BACK OFF EITHER (B6 third review, D): part of it is on his plan
 * with nothing to end it, so "didn't save" alone would be untrue. The screen re-reads and shows what was saved.
 */
export const EASE_OFF_HALF_SAVED = "That didn't save, and part of it stayed on your plan: the connection dropped before it could be taken back off. Your plan now shows what was saved."

/**
 * EASE_OFF_HALF_SAVED WHEN THE PLAN COULD NOT BE READ BACK EITHER (B6 fifth review): the screen still shows the plan from
 * before, so "your plan now shows what was saved" would be untrue. NEW WORDING, his band.
 */
const EASE_OFF_HALF_SAVED_UNREAD = "That didn't save, and part of it stayed on your plan: the connection dropped before it could be taken back off. Reopen the app to see what was saved."

/** The half-saved line for whether the stored plan was read back onto the screen (one choice for every caller). */
export const easeOffHalfSaved = (readBack: boolean): string => (readBack ? EASE_OFF_HALF_SAVED : EASE_OFF_HALF_SAVED_UNREAD)

/** HIS LIFTS COULD NOT BE PUT BACK (B6 third review, C): the change itself landed, this follow-on did not. */
export const STAND_INS_NOT_BACK = "Your own exercises couldn't be put back just now, so the ones standing in for them are still on your plan."

/**
 * HIS LIFTS WERE PART PUT BACK AND COULD NOT BE TAKEN OFF AGAIN (B6 fourth review, 3; EASE_OFF_HALF_SAVED's shape): some
 * weeks have his own exercises back and some do not, so "couldn't be put back" alone would be untrue. NEW WORDING, his band.
 */
export const STAND_INS_PART_BACK = "Your own exercises only came back in part: the connection dropped before the rest could be saved or the first part taken back off. Your plan now shows what was saved."

/** STAND_INS_PART_BACK when the stored plan could not be read back either (B6 fifth review). NEW WORDING, his band. */
export const STAND_INS_PART_BACK_UNREAD = "Your own exercises only came back in part: the connection dropped before the rest could be saved or the first part taken back off. Reopen the app to see what was saved."

/**
 * WHY SOMETHING ON THE "DIDN'T SAVE" LIST DID NOT SAVE, in words — H20, 9 Oct
 * 2026.
 *
 * The card printed the failure exactly as the browser threw it: the tester
 * read "Dumbbell Floor Press · set 4 · TypeError: Failed to fetch". Nobody
 * should have to know what a TypeError is to find out whether their set is
 * safe, and `queue-health.ts` already said so about its own field ("the
 * underlying failure ... never the primary message") — the card ignored it.
 *
 * TWO SENTENCES, because there are two situations a person can act on
 * differently: there was no connection (try again when there is one), or the
 * app could not save it (trying again may not help). Everything else the raw
 * text might say — a constraint name, a column, a status — is for the console,
 * which still gets it.
 *
 * WHICH of the two applies is decided by `queue-health.plainSyncError`, which
 * can see the failure; this holds the words and nothing else, so the
 * phrasebook stays the leaf `test:coach-voice` §1 keeps it.
 */
export function didNotSaveReason(noConnection: boolean): string {
  return noConnection ? 'There was no connection when this was saved.' : "The app couldn't save this."
}

/**
 * What is true of ANYTHING on that list, whichever queue it came from: every
 * one of them keeps a refused item on the phone until it is retried or thrown
 * away. The same sentence the cardio notice has used since 30 Aug, so the two
 * surfaces that say it cannot drift.
 */
export const STILL_ON_THIS_DEVICE = 'Still saved on this device, but not in your history yet.'

/**
 * THE SESSION SCREEN WHEN IT CANNOT REACH THE SERVER — H20.
 *
 * `known` is the claim's licence. "Your sets are safe" is only said when the
 * rows on screen are ones this phone holds or the server has confirmed; when
 * the phone has never managed to read the day, it does not know what is saved
 * and says the one thing it does know — that whatever is logged now is kept.
 */
/**
 * WHY HIS PROTEIN IS NOT "2 g x HIS WEIGHT" (18 Nov 2026). Shown where the targets are explained, only when the
 * reference weight differs from his bodyweight (macro-calculator.ts nutritionReferenceWeightKg). The reason is said as
 * a fact about protein, never as a remark about him.
 */
/**
 * WHERE A FAT-LOSS TARGET WAS HELD, AND WHY (11 Dec 2026, the coaching rulebook's N1 and N3; macro-calculator.ts
 * fatLossTarget). Said plainly where the targets are explained, only when a floor binds; with none, the pace the
 * deficit aims at and that the weight trend checks it. Facts about the app's rule, never a remark about him.
 */
export function targetFloorLine(
  floor: { kind: 'bmr' | 'minimum' | 'upkeep' | 'bmi' | 'age'; kcal: number } | null,
  gender: 'male' | 'female' | null | undefined,
  aimedRatePerWeek: number | null,
  weightKg: number | null | undefined,
): string | null {
  const n = (v: number) => grouped(Math.round(v))
  const lowest = gender === 'male' ? '1,800 kcal for men' : '1,400 kcal for women'
  if (floor?.kind === 'bmr') return `Held at ${n(floor.kcal)} kcal, your resting burn: the app never sets a fat-loss target below it without a professional's supervision.`
  if (floor?.kind === 'minimum') return `Held at ${n(floor.kcal)} kcal, the lowest the app sets (${lowest}) without a professional's supervision.`
  if (floor?.kind === 'upkeep') return `No deficit: any cut would go below ${lowest} or your resting burn, the lowest the app sets without a professional's supervision, so your target is your upkeep.`
  if (floor?.kind === 'bmi') return 'No deficit: your weight is already under the healthy range for your height, so your target is your upkeep.'
  if (floor?.kind === 'age') return 'No deficit under 18: your target is your upkeep.'
  if (aimedRatePerWeek && aimedRatePerWeek > 0 && weightKg && weightKg > 0) {
    const kg = Math.round(aimedRatePerWeek * weightKg * 10) / 10
    return `Set to lose about ${kg} kg a week (${(Math.round(aimedRatePerWeek * 1000) / 10).toFixed(1)}% of your weight), a starting estimate: after two weeks of weigh-ins the app checks it against your trend.`
  }
  return null
}

export function referenceWeightLine(referenceKg: number): string {
  return `Protein and fat are worked out from ${Math.round(referenceKg)} kg rather than your full weight, because protein needs follow muscle, not total weight.`
}

export function reconnectingLine(known: boolean): string {
  return known
    ? 'Reconnecting — your sets are safe.'
    : "Reconnecting — can't check today's sets yet. Anything you log now is kept on this phone."
}

/**
 * "3 working sets · 2 logged" — the second half, which is only a number when
 * the phone has something to count from. On a reload with a dead connection
 * and nothing remembered, "0 logged" is not a fact, it is the absence of one;
 * that is what the tester read as six lost sets.
 */
export function loggedCountLabel(count: number, state: { known: boolean; loading: boolean }): string {
  if (state.known || count > 0) return `${count} logged`
  return state.loading ? 'checking what’s logged…' : 'can’t check what’s logged yet'
}

/** Under a set row that has not reached the server yet. */
export const SET_WAITING_TO_SEND = 'on this phone, waiting to send'

/**
 * What the app says the first time a lift is logged, where it used to raise a
 * trophy. Decided unprompted on 9 Oct 2026 (reversible — the tracer's owner
 * question, default taken as instructed): nothing special beyond this one
 * quiet line. A first log is where a record STARTS; it is not one.
 */
/**
 * WEEKS ON PLAN, IN PLACE OF THE STREAK — his ruling 13 Nov 2026 ("Replace", told it reverses his 17 Oct "12 in a row"
 * pill). Home's pill says "9 of 12 weeks"; a screen reader and the coach hear the whole sentence. A run, and a broken
 * run, is never said (docs/plans/coach-rhythm.md §2a). Null when there is no finished week to count yet.
 */
/**
 * THE COACH TURNS ITSELF DOWN, AND SAYS SO (his strategy, 13 Nov 2026, slice 2): said once, in the chat, when the
 * same message has gone unanswered three times running. Names the new level and where to change it back.
 */
export function turnedDownLine(level: 'Light' | 'Normal'): string {
  return `I've turned my messages down to ${level}, because the last few went unanswered. You can change it any time in Profile, Reminders.`
}

export function weeksOnPlanPill(w: { onPlan: number; of: number } | null): string | null {
  return w && w.of > 0 ? `${w.onPlan} of ${w.of} ${w.of === 1 ? 'week' : 'weeks'}` : null
}
export function weeksOnPlanSentence(w: { onPlan: number; of: number } | null): string | null {
  if (!w || w.of === 0) return null
  return w.of === 1
    ? (w.onPlan === 1 ? 'last week on plan' : 'last week not quite on plan')
    : `${w.onPlan} of the last ${w.of} weeks on plan`
}

/**
 * THE QUESTION BEFORE FINISHING WITH SETS STILL TO DO (M12, 9 Oct 2026).
 *
 * One tap on Finish ended a session at 9 of 24 sets with nothing asked. The
 * layout design drew this sheet (LAYOUT-DESIGN.md §3.7 — the partial variant
 * "lists the unlogged remainder ... without judgment") and it was never
 * built. Decided unprompted, reversible, from the brief's own wording: asked
 * only when planned sets remain; never when everything is done.
 */
export const FINISH_CHECK = {
  title: (done: number, planned: number) => `${done} of ${planned} sets done — finish anyway?`,
  finish: 'Finish',
  keepGoing: 'Keep going',
} as const

/** "+1 extra" — sets beyond the plan, said beside the fraction and never inside it. Empty when there are none. */
export function extraSetsNote(extraSets: number): string {
  return extraSets > 0 ? `+${extraSets} extra` : ''
}

/**
 * Finish tapped with cardio logged and no set. The card said "Nothing logged"
 * over a walk it had just listed as saved. Decided unprompted, reversible
 * (X1's owner question, option b): say what IS saved, without deciding that a
 * walk closes a lifting day.
 */
export function noSetsButCardio(activities: string[]): string {
  const what = activities.length === 1 ? activities[0].toLowerCase() : 'cardio'
  return `No sets logged — your ${what} is saved.`
}

/**
 * The sync badge, in the words the waiting row itself uses ("on this phone, waiting to send"). It read "Saved Offline
 * (2 sets queued)". A change to the PLAN can be waiting too (a swap made with no signal, 10 Nov 2026): no count for
 * the plan, because one swap for a whole block is several stored weeks and one change to the person who made it.
 */
export function waitingToSend(sets: number, planChange: boolean): string {
  const counted = `${sets} set${sets === 1 ? '' : 's'}`
  if (!planChange) return `${counted} waiting to send`
  return sets > 0 ? `${counted} and a plan change waiting to send` : 'Plan change waiting to send'
}

export const FIRST_LOG_NOTE = 'First time logged — this is your baseline'
/** Under a set row the server refused, beside its Retry. */
export const SET_DID_NOT_SAVE = "didn't save"

/**
 * The narrator. The audit found "I", "We", "Couldn't" and the passive in one
 * file; a coach is one person, and that person is "I".
 */
export function couldNot(verbPhrase: string): string {
  return `I couldn't ${verbPhrase.trim().replace(/[.?!]+$/, '')}.`
}

// ---------------------------------------------------------------------------
// HOW FAR A CHANGE REACHES
//
// Three meanings, previously written six ways between them. The distinction is
// real coaching information — "just today" and "just this week" are different
// promises — so the fix is one sentence each, not one sentence for all three.
// ---------------------------------------------------------------------------

export const SCOPE = {
  /** Today's session only; tomorrow is untouched. */
  today: (day: string) => `Just today — ${day} is back to normal next week.`,
  /** This week only; the block continues as planned. */
  thisWeek: (day: string) => `Just this week — ${day} is back to normal from next week.`,
  /** Every remaining week of the current block. */
  restOfBlock: 'For the rest of this block — every week from here, not just today.',
  /** Everything already recorded survives. Said wherever a rebuild is offered. */
  historyKept: "Anything you've already logged stays exactly as it is.",
} as const

// ---------------------------------------------------------------------------
// THE PER-GOAL VOCABULARY
//
// CLAUDE.md lists "the per-goal phrasebook as one graded file" as STILL TO
// BUILD. Half of it was built and DEAD: `edit-tradeoff.ts:174` defines
// GOAL_NOUN with exactly one use site, inside a `reason` string that every
// reader re-wraps and nothing renders. Those words had never reached a person.
//
// Revived here, live, and widened to the four clauses the cards actually need.
// The four goals are fat loss, hypertrophy, functional and conditioning —
// there is no "strength" goal, which is why the strength vocabulary keys off
// the PHASE elsewhere and not off this table.
// ---------------------------------------------------------------------------

/**
 * THE VERB THAT AGREES WITH A MUSCLE GROUP (8 Nov 2026, QA round 3: "Your hamstrings goes from 12 sets … hamstrings
 * grows"). Hamstrings, glutes, quads, shoulders, biceps, triceps and calves are plural; chest, back and core are not.
 */
export const groupVerb = (group: string, singular: string, plural: string): string => (/s$/.test(group.trim()) ? plural : singular)

export interface GoalTerms {
  /** What they are training for, as they would say it. */
  noun: string
  /** Why the volume for a muscle group matters, in this goal's own terms. */
  whyVolume: (group: string) => string
  /** Why protein matters here specifically. */
  whyProtein: string
  /** The direction that works against this goal, named plainly. */
  wrongWay: string
}

export const GOAL_TERMS: Record<FitnessGoal, GoalTerms> = {
  hypertrophy: {
    noun: 'building muscle',
    whyVolume: g => `${g} ${groupVerb(g, 'grows', 'grow')} from the work you do for it`,
    whyProtein: 'muscle is built from it — under-eating protein wastes the training',
    wrongWay: 'less work for a muscle than the week before',
  },
  fat_loss: {
    noun: 'losing fat while keeping muscle',
    whyVolume: g => `that work is what keeps ${g} on you while you're eating less`,
    whyProtein: "it's what stops the weight you lose coming off your muscle",
    wrongWay: 'cutting training volume at the same time as calories',
  },
  functional: {
    noun: 'getting stronger and moving well',
    whyVolume: g => `${g} ${groupVerb(g, 'carries', 'carry')} a lot of what you're training for`,
    whyProtein: 'strength work needs something to rebuild with',
    wrongWay: 'dropping the movements that carry the most',
  },
  conditioning: {
    noun: 'your conditioning',
    whyVolume: g => `it's work your week is built around, and ${g} ${groupVerb(g, 'does', 'do')} a lot of it`,
    whyProtein: 'it keeps the muscle you have while you work on the engine',
    wrongWay: 'losing the sessions that build the engine',
  },
}

// ---------------------------------------------------------------------------
// RECEIPTS
//
// 44 titles across 20 confirm branches. The audit's finding was register
// collapse: bare verbs ('Swapped') beside a sentence ('Session shortened for
// today') beside a judgement ('Never again') — four lengths and two points of
// view in one column a person reads one row of at a time.
//
// THE RULE: a success is what HAPPENED, in one or two words, past tense. A
// failure is what DIDN'T, in the first person. The pairing is the point, which
// is why they live in one object and a gate can demand both.
// ---------------------------------------------------------------------------

export interface ReceiptTitles {
  /** Past tense, 1-3 words. What happened. */
  done: string
  /** First person. What didn't. */
  failed: string
}

/**
 * The line above a workout the chat logged for him (log-words.ts). A best is named with its unit; anything else is
 * one plain line, never the card's own title said twice.
 */
export const LOG_WORDS = {
  logged: "Got it, that's logged.",
  corrected: "Got it, that's corrected.",
  best: (exercise: string, best: string, more: number) =>
    `That's a new best on ${exercise}: ${best}.${more > 0 ? ` And ${more} more ${more === 1 ? 'best' : 'bests'} in there.` : ''} Nice work.`,
  /** A session told to the chat about an earlier day: said with the day, so nobody thinks it landed on today. */
  loggedOn: (day: string) => `Got it, that's logged on ${day}.`,
  notLoggedOn: (day: string) => `That didn't save, so nothing was added to ${day}. Try again in a moment.`,
  /** One detail short, for an earlier day: asked in one go (the follow-up card is today's). */
  pastTitle: (day: string, saved: boolean) => `${saved ? 'Logged' : 'Not logged'} · ${day}`,
  /** What that line becomes once the log is taken back with Undo. */
  undone: "That's taken back.",
  /** ...and what its card says ("Logged · Wednesday was taken back" read as a sentence about a title). */
  undoneDetail: 'Those sets are off your log. Everything is as it was before.',
} as const

/**
 * A card whose change was taken back with Undo. Its title had stayed "Rescheduled" with only the button gone
 * (run 5, 11 Oct 2026). "Put back" is the word the meal day-swap's Undo already uses.
 */
export const RECEIPTS_UNDONE = {
  title: 'Put back',
  // No label (QA round 3, 8 Nov 2026): "Put back · Undone That change was taken back." said it twice, run together.
  label: '',
  // A bare receipt title ("Swapped") is a verb, not a thing that can be taken back (QA round 2, 8 Nov 2026: "Swapped was
  // taken back"); a sentence ("Swapped Lat Pulldown for Seated Cable Row.") names the change itself.
  detail: (was: string) => /\s/.test(was.trim())
    ? `${was.replace(/[.!]+$/, '')} was taken back. Everything is as it was before.`
    : 'That change was taken back. Everything is as it was before.',
  // AN UNDO THAT DID NOT HAPPEN SAYS SO ON THE CARD (run 7, 15 Oct 2026, M53). Each is a statement of fact: nothing
  // was changed, and whether a second tap can work.
  refusedLabel: "Couldn't undo",
  tooLate: 'Undo only lasts 10 minutes, so nothing was changed.',
  cannot: "This one can't be undone from here, so nothing was changed.",
  failed: "That didn't undo, so nothing was changed. Try again in a moment.",
  // IT WAS CHANGED AGAIN SINCE (29 Oct 2026): putting this card's version back would wipe the newer change. The
  // button stays, because undoing the newer change first makes this one fit again.
  changedSince: "It's been changed again since, so nothing was changed. Undo the newer change first.",
  // A SET LOGGED SINCE (QA round 2, 8 Nov 2026): the day is not as the change left it, and putting the old exercise
  // back would file the set as extra work and offer its numbers to an exercise that was never done.
  loggedSince: "You've logged a set since, so nothing was changed.",
  // Some weeks went back and putting them forward again failed too: the honest state is "partly", and reopening the
  // app reads what was saved.
  halfDone: "Only part of that went back, and I couldn't put the rest as it was. Reopen the app to see your plan as saved.",
} as const

/**
 * AN OFFER TAPPED WITH NO CONNECTION (27 Oct 2026). Said under the offer, whose buttons stay: nothing was changed, and
 * the same tap works once she is back online. In the words the failed Undo already uses.
 */
export const OFFER_UNREACHABLE = "That didn't go through, so nothing was changed. Try again in a moment."

export const RECEIPTS: Record<string, ReceiptTitles> = {
  propose_exercise_swap: { done: 'Swapped', failed: "I couldn't swap that" },
  propose_exercise_add: { done: 'Added', failed: "I couldn't add that" },
  propose_exercise_remove: { done: 'Removed', failed: "I couldn't remove that" },
  propose_exercise_reorder: { done: 'Reordered', failed: "I couldn't move that" },
  propose_exercise_ban: { done: 'Banned', failed: "I couldn't ban that" },
  propose_session_shorten: { done: 'Shortened', failed: "I couldn't shorten it" },
  propose_session_rebuild: { done: 'Rebuilt', failed: "I couldn't rebuild it" },
  propose_session_kind_today: { done: 'Today swapped', failed: "I couldn't change today's session" },
  propose_cardio_session: { done: 'Scheduled', failed: "I couldn't add that session" },
  propose_volume_change: { done: 'Adjusted', failed: "I couldn't adjust it" },
  propose_schedule_change: { done: 'Rescheduled', failed: "I couldn't change the schedule" },
  propose_session_length: { done: 'Sessions resized', failed: "I couldn't change your session length" },
  propose_running_goal: { done: 'Running goal set', failed: "I couldn't change your running goal" },
  propose_style_change: { done: 'Restyled', failed: "I couldn't change the style" },
  // CAUGHT BY THIS FILE'S OWN GATE, 17 Sep 2026: my first title was "Rebuilt
  // for your new goal", a sentence where every sibling is a word or two, and
  // test:coach-voice failed it on the three-word ceiling. The ceiling is
  // right — a receipt says what happened, and the card above it already said
  // what that means.
  propose_goal_change: { done: 'Goal changed', failed: "I couldn't change your goal" },
  propose_rest_day: { done: 'Marked as rest', failed: "I couldn't mark that day" },
  propose_train_today: { done: 'On for today', failed: "I couldn't put that session on today" },
  propose_lift_effort: { done: 'Noted', failed: "I couldn't note that" },
  propose_exercise_dose: { done: 'Changed', failed: "I couldn't change it" },
  propose_meals_elsewhere: { done: 'Saved', failed: "I couldn't save that" },
  propose_freestyle_day: { done: 'Saved', failed: "I couldn't change that day" },
  propose_cardio_days: { done: 'Rebuilt', failed: "I couldn't change it" },
  propose_enjoyed_training: { done: 'Rebuilt', failed: "I couldn't change it" },
  propose_macro_split: { done: 'Switched', failed: "I couldn't switch it" },
  propose_water_target: { done: 'Changed', failed: "I couldn't change it" },
  propose_profile_answer: { done: 'Changed', failed: "I couldn't change it" },
  propose_own_workout: { done: 'Workout set up', failed: "I couldn't set that workout up" },
  propose_missed_session: { done: 'Marked as missed', failed: "I couldn't mark that day" },
  propose_cardio_remove: { done: 'Taken off', failed: "I couldn't take that off" },
  propose_set_delete: { done: 'Taken off', failed: "I couldn't take that off" },
  propose_log_remove: { done: 'Taken off', failed: "I couldn't take that off" },
  propose_session_delete: { done: 'Session deleted', failed: "I couldn't delete that session" },
  propose_session_move: { done: 'Moved', failed: "I couldn't move that session" },
  propose_session_activity_swap: { done: 'Swapped', failed: "I couldn't swap that day" },
  propose_weigh_in: { done: 'Weigh-in saved', failed: "I couldn't save that weigh-in" },
  propose_injury_adaptation: { done: 'Adapted', failed: "I couldn't adapt it" },
  propose_injury_as_lasting: { done: 'Saved', failed: "I couldn't save that" },
  propose_injury_recovered: { done: 'Cleared', failed: "I couldn't clear that" },
  propose_equipment_adaptation: { done: 'Adapted', failed: "I couldn't adapt it" },
  propose_kit_change: { done: 'Kit saved', failed: "I couldn't save your kit" },
  propose_concurrent_activity: { done: 'Added', failed: "I couldn't add that" },
  propose_meal_swap: { done: 'Swapped', failed: "I couldn't swap that meal" },
  propose_meal_move: { done: 'Moved', failed: "I couldn't move that meal" },
  propose_meal_addition: { done: 'Added', failed: "I couldn't add that meal" },
  propose_meal_food_add: { done: 'Added', failed: "I couldn't add that" },
  propose_meal_food_remove: { done: 'Removed', failed: "I couldn't remove that" },
  propose_meal_food_replace: { done: 'Replaced', failed: "I couldn't replace that" },
  propose_meal_food_resize: { done: 'Resized', failed: "I couldn't change the amount" },
  propose_custom_meal: { done: 'Saved', failed: "I couldn't save that meal" },
  propose_meal_refit: { done: 'Resized', failed: "I couldn't resize your meals" },
  propose_fat_loss_change: { done: 'Changed', failed: "I couldn't make that change" },
  propose_meal_top_up: { done: 'Added', failed: "I couldn't add more meals" },
  propose_plan_restart: { done: 'Plan started again', failed: "I couldn't start your plan again" },
  propose_plan_update: { done: 'Plan updated', failed: "I couldn't update your plan" },
  propose_block_decision: { done: 'Plan changed', failed: "I couldn't change your plan" },
  propose_readiness_lighter: { done: 'Today made lighter', failed: "I couldn't change today's session" },
  propose_plan_pause: { done: 'Done', failed: "I couldn't change your plan's pause" },
  propose_pregnancy_tick: { done: 'Done', failed: "I couldn't save that to your profile" },
  propose_due_date: { done: 'Due date saved', failed: "I couldn't save your due date" },
  propose_health_condition: { done: 'Done', failed: "I couldn't save that to your profile" },
  propose_allergy_record: { done: 'Allergy recorded', failed: "I couldn't save that to your profile" },
  propose_meal_day_move: { done: 'Swapped over', failed: "I couldn't swap those meals" },
  propose_meal_rebalance: { done: 'Moved', failed: "I couldn't move those calories" },
  propose_eating_out: { done: 'Eating out added', failed: "I couldn't mark that meal as out" },
  propose_circuit_log: { done: 'Logged', failed: "I couldn't log that workout" },
  propose_cardio_log: { done: 'Logged', failed: "I couldn't log that" },
}

// ---------------------------------------------------------------------------
// SAFETY TEXT LIVES IN edit-reason.ts, AND THIS FILE DOES NOT TOUCH IT.
//
// Ashley's pain ruling of 15 Sep 2026 is a rule about the APP: every surface
// where somebody says something hurts asks the same three questions, and the
// third answer names a professional and changes nothing. A second copy of those
// words would be a second thing to drift, and the half that drifted would be
// the half nobody re-read.
//
// THIS FILE FIRST RE-EXPORTED HURT_KINDS AND RED_FLAG_ADVICE, and that was
// wrong twice over. Nobody imported them from here — both screens take them
// straight from edit-reason, as they always did — so the re-export was dead.
// And it was not free: it was this module's only runtime edge, and test:bundle
// caught the app's re-download tipping to exactly its ceiling. Ashley's ruling
// of 14 Sep on that number was to take weight OFF the first-paint path rather
// than raise the ceiling a second time, so it came off.
//
// The rule it was meant to serve is unchanged and now sits where it belongs:
// test:coach-voice §5 asserts this file holds no copy of the safety text at
// all. That was always the real property; the re-export was a mechanism for it.
// ---------------------------------------------------------------------------

// ---------------------------------------------------------------------------
// WHAT PICKING KETO ACTUALLY BUYS — Ashley's ruling, 20 Sep 2026.
//
// Keto and Low-carb are offered at setup and DO filter food: bread, pasta,
// rice, potatoes, oats, beans and added sugar are all refused by
// `FORBIDDEN_TAGS`, measured rather than assumed. What they do NOT do is
// change the daily numbers — `computeMacroSplitTargets` derives carbs as the
// REMAINDER of calories after protein and fat, with a 50g floor, and
// `FAT_PERCENT_RANGE` is deliberately capped at 0.35 so the split can never be
// forced into a ketogenic shape through the wrong derivation order. Measured
// the same day: a keto profile's carb target is 150-370g, i.e. 25-57% of
// energy, against the under-50g/under-10% a ketogenic diet means.
//
// Her ruling, from four options — say it on the setup screen — over building a
// real ketogenic derivation, over removing Keto from the list, and over
// leaving it (where the coach tells the truth only when asked, and nothing
// says it where the choice is made).
//
// TWO THINGS THIS SENTENCE DELIBERATELY DOES NOT CLAIM, both measured before
// it was written:
//   - It does not say "sugary fruit". The filter blocks DRIED fruit (raisins,
//     dates, figs, dried apricots) and lets fresh banana, grapes and mango
//     through — so the coach prompt's own keto rule names three fruits the
//     code-level guard permits. Claiming them here would be the app asserting
//     a filter it does not have.
//   - It does not say "yet". "Not a keto split yet" is a promise to build one,
//     and nobody has decided to.
// ---------------------------------------------------------------------------

/** The two diets the food filter honours and the daily targets do not. */
const MACRO_BLIND_DIETS: Record<string, string> = { keto: 'Keto', 'low-carb': 'Low-carb' }

/**
 * The caveat for a dietary selection, or null when nothing selected needs one.
 * Returns null for every other diet — vegan, the allergen lanes and the rest
 * are enforced by the same ingredient filter AND need no target change, so
 * they are honoured in full and must not carry a warning that implies
 * otherwise.
 */
export function dietTargetCaveat(selected: readonly string[] = []): string | null {
  const named = Object.keys(MACRO_BLIND_DIETS)
    .filter(key => selected.includes(key))
    .map(key => MACRO_BLIND_DIETS[key])
  if (named.length === 0) return null
  const subject = named.join(' and ')
  const verb = named.length > 1 ? 'keep' : 'keeps'
  const split = named.length > 1 || named[0] === 'Keto' ? 'a keto split' : 'a low-carb split'
  return `${subject} ${verb} bread, pasta, rice, potatoes, beans and added sugar out of your meals — but not fresh fruit. Your daily carb target stays a standard one, not ${split}.`
}

// ---------------------------------------------------------------------------
// COMING BACK AFTER A BREAK (8 Oct 2026, docs/plans/layoff-handling.md).
//
// The card, the row notes and the coach's opener all say the same thing about
// a break, so the sentences live here. A break is named in DAYS under two weeks
// and in WEEKS after, rounded, because "it's been 23 days" reads like the app
// counting against you. Never "you missed" — a break is not a failure.
// ---------------------------------------------------------------------------

/** "12 days" / "3 weeks" — how long the break was, in words a person uses. */
function breakLength(daysAway: number): string {
  if (daysAway < 14) return `${daysAway} days`
  const weeks = Math.round(daysAway / 7)
  return `${weeks} weeks`
}

/** The one line on today's card while the first session back is eased. Null when nothing is eased. */
export function layoffCardLine(s: { band: string; daysAway: number; factor: number }): string | null {
  if (s.band === 'none') return null
  const away = breakLength(s.daysAway)
  if (s.band === 'hold') return `Back after ${away}, so today repeats last time's weights. No increase until you've had one session back.`
  const pct = Math.round(s.factor * 100)
  return `Back after ${away}, so today's weights are eased to about ${pct}% of last time. They climb back from your next session.`
}

/** The row note for one lift on the first session back. */
export function layoffLiftNote(s: { band: string }, fromKg: number, toKg: number, added = false): string {
  const fmt = (kg: number) => `${added ? '+' : ''}${kg}kg`
  if (s.band === 'hold' || toKg >= fromKg) return `Held at ${fmt(fromKg)} after your break — no increase this session.`
  return `Eased to ${fmt(toKg)} from ${fmt(fromKg)} after your break. Easy reps today; it climbs back from here.`
}

/**
 * The card's note when ONE lift has been away while training went on (layoff.ts liftLayoff, 18 Nov 2026). It says how
 * long, because "after your break" would be false: he has not had one.
 */
export function staleLiftNote(daysAway: number, fromKg: number, toKg: number, added = false): string {
  const fmt = (kg: number) => `${added ? '+' : ''}${kg}kg`
  const ago = daysAway < 14 ? `${daysAway} days ago` : `${Math.round(daysAway / 7)} weeks ago`
  if (toKg >= fromKg) return `Held at ${fmt(fromKg)}: you last did this one ${ago}. No increase this session.`
  return `Eased to ${fmt(toKg)} from ${fmt(fromKg)}: you last did this one ${ago}. It climbs back from here.`
}

/** The restart offer after a very long break (her ruling, 8 Oct 2026: offer, never automatic). */
export function layoffRestartOffer(daysAway: number): string {
  return `It's been ${breakLength(daysAway)}. Want to start your plan again from week 1, with a calibration week to find your weights? Today is eased either way.`
}

/** The coach's opener after a break — warm, one question that earns its place. */
export function welcomeBackOpener(daysAway: number): string {
  return `good to see you — it's been ${breakLength(daysAway)}. how did the break go?`
}

/** The restart card (the coach's half of the offer). */
export const PLAN_RESTART = {
  lead: 'start your plan again from week 1, with a calibration week to find your weights',
  unchanged: 'Your history, meals and settings stay exactly as they are.',
  calibration: 'Week 1 is a calibration week: you find your working weights again before the ramp starts.',
  /** The plan has already been started again since the break. */
  alreadyStarted: "Your plan has already started again from week 1 since your break, so there's nothing to restart — today's weights are eased while you find your feet.",
  /** Refused after a break shorter than twelve weeks (or none): the screen does not offer it either. */
  notNow: (daysAway: number) => daysAway >= 10
    ? `Starting over is for coming back after twelve weeks or more — it's been ${breakLength(daysAway)}, and today's weights are already eased for that. They climb back from your next session.`
    : "Starting over is for coming back after a long break, and you're training regularly — your plan carries on as it is.",
}

// ---------------------------------------------------------------------------
// WHAT THE APP SAYS WHEN AN ALLERGY IS SWITCHED ON (11 Oct 2026)
// ---------------------------------------------------------------------------
// Test log H13: setup's own tick said "Nut-free will be kept out of every
// meal", directly above the app's line that it cannot check brands or
// cross-contamination. Ashley's 9 Oct ruling: setup uses the honest wording
// the meal screens already use. That sentence is here once, word for word as
// MealPlan and GroceryList print it, so a gate can hold the two together.

/** The meal screens' own sentence (MealPlan.tsx, GroceryList.tsx). */
const ALLERGEN_FILTER_LIMIT = 'Ingredients are filtered, not verified. Check labels if you have an allergy.'

/** "Nut-free filter on. Ingredients are filtered, not verified. ..." — what was done, never a promise about every meal. */
export function allergenFilterReceipt(labels: readonly string[]): string {
  const names = labels.length <= 1 ? (labels[0] ?? '') : `${labels.slice(0, -1).join(', ')} and ${labels[labels.length - 1]}`
  return `${names} filter${labels.length === 1 ? '' : 's'} on. ${ALLERGEN_FILTER_LIMIT}`
}

/**
 * A NEAR-COPY ASKED FOR A PLAN (3 Nov 2026, her ruling "Searchable, log-only"). One sentence, the app's, for every
 * route that refuses one (the coach's swap card, its executor, an addition): what it is, that it is logged rather than
 * planned, and the lift that IS planned, so the next step is obvious.
 */
/**
 * A MACHINE VERSION ON A PICKER ROW (4 Nov 2026, her ruling "Machines swappable only"): which machine it is a version
 * of, and that its weight is worked out the same way, so a starting number on an unfamiliar machine is not a surprise.
 */
export function machineVersionLine(entry: { parent?: string; log_only?: boolean }): string | null {
  return entry.parent && !entry.log_only ? `A version of ${entry.parent}, priced like it.` : null
}

export function logOnlyRefusal(entry: { name: string; parent?: string }): string {
  return entry.parent
    ? `${entry.name} is one to log, not to plan: it's a version of ${entry.parent}, which is the one that goes in a plan.`
    : `${entry.name} is one to log, not to plan.`
}

/**
 * A LIFT AT SETUP (Ashley, 11 Nov 2026: "not clear to the user what it means. Did it want my 1 rep max or a couple in
 * reserve etc. Also which exercises exactly", then his ruling "Weight and reps"). Setup asks for a recent hard set and
 * the app works out the plan's own number: the weight for about 10 reps with 2 in reserve (working-weight.ts, which
 * the prescriber reads too). Every sentence about it is here, so setup, its summary, Profile and the checks say one
 * thing. `test:working-weight-words` feeds the reps and the reserve these sentences NAME to the prescriber and checks
 * the number stored is the number prescribed.
 */
/** The three lifts, by the name on the bar. */
export const WORKING_WEIGHT_LIFTS = {
  knownSquatKg: 'Barbell back squat',
  knownBenchKg: 'Barbell bench press',
  knownDeadliftKg: 'Barbell deadlift',
} as const
/** The line over the three lifts in setup. */
export function liftSetsAsk(): string {
  return "For each lift, a recent hard set: the weight, and how many reps you got. A one-rep max counts, put 1 rep. I'll work out your starting weights from them. Leave a lift empty if you're not sure of it."
}
/**
 * The app's answer when the setup coach would have parked a question about training safely with a health condition,
 * medication or pregnancy (his ruling 14 Nov 2026, "A"): never "later", always the GP now. No advice of its own: a CSCS
 * does not assess a condition, and the app's one rule for this is to send it to someone who can.
 */
export function setupHealthQuestionLine(about: string): string {
  return `Good to ask now rather than later. With ${about}, check with your GP before you start a new exercise plan: they know your health and anything you take. I've noted it.`
}

/**
 * Said by the app when a change to Beginner sets aside lift numbers already given (Sal/Margaret, 14 Nov 2026; his
 * ruling "a beginner won't know their numbers"): they are dropped, never saved, and he is told so in one line.
 */
export function beginnerLiftsSetAside(): string {
  return "As a beginner, your first week finds your starting weights, so I've left out the lift numbers you gave."
}
/** One lift's own question, for a change from the summary and for the setup coach. */
export function liftSetQuestion(lift: string): string {
  return `What's a recent hard set on the ${lift}: the weight, and how many reps?`
}
/** What is kept for a lift, said with what it means: "83 kg for about 10 reps". */
export function liftAsStored(kg: number | string): string {
  return `${kg} kg for about ${KNOWN_WEIGHT_REFERENCE_REPS} reps`
}
/** The line under the three lifts on Profile, where the kept number is shown and changed. */
export function workingWeightProfileNote(): string {
  return `Each is the weight you'd lift for about ${KNOWN_WEIGHT_REFERENCE_REPS} good reps with about ${KNOWN_WEIGHT_REFERENCE_IN_RESERVE} left in the tank, not a one-rep max.`
}
/** The setup coach passed a lift with no set behind it: nothing is kept and the boxes are shown. */
export function liftNeedsASet(): string {
  return 'For a lift I need a set: the weight, and the reps you got. Fill in the ones you know:'
}
/**
 * A weight typed with no set behind it, while setup is on the lifts (his setup, 13 Nov 2026: "110kg", then "Which
 * exercise did I mean?"). The app asks which lift and how many reps itself, with the boxes, instead of letting the
 * coach say "Got it" over a number nothing kept.
 */
export function liftWhichOne(weight: string, lift?: string): string {
  return lift
    ? `How many reps did you get with ${weight} on the ${lift}? Put the set in its boxes:`
    : `Which lift was ${weight} on, and how many reps did you get? Put it in that lift's boxes:`
}
/** Why a lift's two boxes cannot be saved yet, in the place it happened. */
export function liftSetProblem(kind: 'weight' | 'reps' | 'too_many' | 'unread'): string {
  if (kind === 'weight') return 'What weight was that set?'
  if (kind === 'reps') return 'How many reps did you get at that weight?'
  if (kind === 'too_many') return `Use a set of 1 to ${LIFT_SET_MAX_REPS} reps.`
  return 'Give the weight in kg, or add lb.'
}

/**
 * HOW A LIFT FELT: his ruling, 11 Nov 2026, "One tap per lift" (Too easy / About right / Too hard), asked once a
 * lift's sets are done. The three answers are his words; the question and the line under each answer are mine and
 * his to change. Each line says only what the weight rule does with that answer (progression-engine.ts), and
 * `test:lift-effort` checks every one against the rule.
 */
export const EFFORT_ASK = 'How did that feel?'
export function effortLabel(effort: 'easy' | 'right' | 'hard'): string {
  return effort === 'easy' ? 'Too easy' : effort === 'right' ? 'About right' : 'Too hard'
}
export function effortLine(effort: 'easy' | 'right' | 'hard',
  /** What Too easy does for this lift and lifter (progression-engine.ts tooEasyMove; the lead's review of batch 1, 3a). */
  easyMove: 'search' | 'step' | 'reps_first' | 'hold' = 'search'): string {
  if (effort === 'easy') {
    if (easyMove === 'hold') return 'From 28 weeks your weights hold, so it stays at this weight.'
    if (easyMove === 'step') return 'Next time goes up one step.'
    if (easyMove === 'reps_first') return 'Next time keeps this weight and adds reps first: one step is a big jump here.'
    return 'Next time starts heavier and finds your weight.'
  }
  if (effort === 'right') return 'Good. Keep this up and the weight goes up.'
  return 'Next time holds this weight.'
}

/**
 * THE EASY OUT (25 Nov 2026, his brief: "make it effortless to say nah, keep it as-is"): a message that offers
 * something carries the yes and the no as one-tap answers in the chat. A tap is his reply to the coach, so the yes
 * reaches a tool the coach already has (trim today: propose_session_shorten) and the no is simply heard.
 */
/**
 * THE ANSWERS TO "READY FOR IT?" (his words 26 Nov 2026, with a screenshot of one button under each question: "Quick
 * reply buttons dont give enough choice"). A question about today's session gets the answers a person would really
 * give, each a whole sentence because a tap is SENT as his message: he is short on time, tired, something hurts, or
 * he cannot train today. Each reaches something the coach already does: a trimmed session, a lighter one, the pain
 * questions, moving the day. THE YES IS NOT A SENTENCE, IT IS THE BUTTON THAT DOES IT: "Open today's session" sits
 * above them on every message that asks. Four, the most the chat draws under one message. One list for the phone's
 * reminder, the chat's event and the opener.
 */
// FOUR, BALANCED (his ruling 4 Dec 2026, from three options, over "lead with a yes" and "two positives"): exactly these
// four, the yes first. "Feeling good" OPENS TODAY'S SESSION (opensTodaysSession below), so the separate "Open today's
// session" button no longer sits over them; the other three are sent as his answer and the coach takes each down the
// road it already has (a lighter session, the pain questions, moving the day). Short on time is said by typing.
export const SESSION_READY_CHIPS: readonly string[] = READY_ANSWERS

/** The yes among the four. */
export const READY_YES = READY_ANSWERS[0]

/**
 * "FEELING GOOD" DOES SOMETHING (his ruling 4 Dec 2026): tapped under an unprompted message about today's session (the
 * hello, the session reminder), it opens today's session rather than starting a conversation. Anywhere else (a coach
 * reply that happened to offer the same words) it is sent as words like any other button.
 */
export function opensTodaysSession(tap: string, msg: { role: string; quickReplies?: string[]; reminder?: { shortcut: string | null } | null; opensSession?: boolean } | null | undefined): boolean {
  return !!msg && tap === READY_YES && msg.role === 'assistant' && (msg.reminder?.shortcut === 'exercise' || msg.opensSession === true)
    && (msg.quickReplies ?? []).includes(READY_YES)
}

export function coachMessageChips(key: string, d: { pattern?: { kind: string } | null } = {}): string[] {
  switch (key) {
    case 'workout_today': return [...SESSION_READY_CHIPS]
    case 'load_clash': return ["Trim today's session", 'Keep it as is']
    case 'pattern_spotted': {
      const k = d.pattern?.kind
      if (k === 'stuck_lift') return stallChips((d.pattern as { option?: OptionKey }).option, (d.pattern as { lighter?: string }).lighter)
      if (k === 'too_hard') return ['Lighten my next session', "I'm fine"]
      if (k === 'low_protein') return ['Add a protein snack', 'Leave it']
      return []
    }
    case 'missed_yesterday': return ['Move it', 'Let it go']
    // The review's easy out (25 Nov 2026): the yes to its one change, else a look back at the week.
    case 'week_review': {
      const k = d.pattern?.kind
      if (k === 'stuck_lift') return stallChips((d.pattern as { option?: OptionKey }).option, (d.pattern as { lighter?: string }).lighter)
      if (k === 'too_hard') return ['Lighten my next session', "I'm fine"]
      if (k === 'low_protein') return ['Add a protein snack', 'Leave it']
      return ['Look back at my week', 'All good']
    }
    default: return []
  }
}

/** The receipt title when the different kind went on AFTER a started session (fix 8): nothing was swapped. */
export const SESSION_KIND_BLOCK_ADDED = 'Block added'

/** The receipt title for a different kind of session on a LATER day this week (fix 8 (5)): "Thursday swapped". */
export const sessionKindOtherDayDone = (day: string): string => `${day} swapped`

// ---------------------------------------------------------------------------
// THE CALIBRATION RAMP'S WORDS (Builder B5g, 12 Dec 2026; calibration-ramp.ts). ALL IN ONE PLACE, the lead's ruling, so a
// change after he sees the screens is one edit. His band: plain and short, no new claims, never "max" and never "close
// to failure". The aim is "about": the ramp finds the weight, the number is where it expects to land.
// ---------------------------------------------------------------------------

/** The cue under a main lift carrying the first session's ramp (the build-up rows above it are the ramp). */
export function rampCueText(aimLabel: string, reps: string, kind: 'first' | 'block' | 'light', shortSession: boolean, fromBar = false, rows = 2): string {
  // THE LIGHT RAMP (a beginner, a novice's squat or deadlift) names no reps left: novices misjudge them, so the build-up is
  // practice and the weight shown is the testing week's own, lighter one.
  if (kind === 'light') {
    const start = `about ${aimLabel.replace(/^~/, '')} for ${reps} reps`
    // A short session keeps its usual build-up, and an aim AT the empty bar has no build-up rows to name at all.
    return shortSession || rows === 0
      ? `Set 1 finds your weight: start at ${start}, and stop early if it feels heavy. Then tell us how it felt.`
      : `Build up to set 1 at ${start}: ${fromBar ? 'the empty bar' : 'a light set'}${rows >= 2 ? ', then one step between' : ' first'}. Stop the build-up early if it feels heavy, then tell us how set 1 felt.`
  }
  const aim = `about ${aimLabel.replace(/^~/, '')} for ${reps} reps, 2 or 3 left in the tank`
  if (shortSession) return `Set 1 finds your weight: aim for ${aim}. Then tell us how it felt and we'll set the next one.`
  return kind === 'first'
    ? `Build up to ${aim}. That's set 1: tell us how it felt and we'll set the rest.`
    : `New block: build up to ${aim}. How set 1 feels sets this block's weights.`
}

/** The "Why this weight" line on a main lift priced at the estimate for its ramp (load-prescription basis). */
export const RAMP_PRICE_BASIS = 'Where we expect you to land: build up to it, and how set 1 feels sets your weights from here.'

// ---------------------------------------------------------------------------
// THE READINESS CHECK-IN (his ruling 15 Dec 2026, "When signs look off"; readiness.ts, readiness-controller.ts).
// EVERY SENTENCE HERE IS NEW WORDING FOR HIS REVIEW (wording is his). The Exercise card and the coach's card say these.
// ---------------------------------------------------------------------------
export const READINESS_WORDS = {
  title: 'Quick check before you start',
  /** Why it is asked today: the signs, in his terms (one line, first). */
  why: {
    short_sleep: "you've had a run of short nights",
    resting_hr: 'your resting heart rate has been up for three mornings',
    missed_or_hard: 'your last few sessions were missed or felt like a 9 or 10',
    reps_falling: 'your reps have dropped on a main lift',
  },
  intro: (reasons: string[]) => `I noticed ${reasons.join(' and ')}. Ten seconds: how are you today?`,
  questions: {
    sleep: { label: 'Sleep', options: { good: 'Good', ok: 'OK', poor: 'Poor' } },
    energy: { label: 'Energy', options: { good: 'Good', ok: 'OK', low: 'Low' } },
    soreness: { label: 'Soreness', options: { none: 'None', some: 'Some', very: 'Very sore' } },
    stress: { label: 'Stress', options: { low: 'Low', some: 'Some', high: 'High' } },
  },
  hurts: 'Something hurts',
  skip: 'Skip',
  done: 'Done',
  /** The offer: what the answers said, then the change, then the two buttons. */
  offerSaw: 'Your answers say today is a lower day.',
  /** The chat's card: he said it in words, not taps. */
  offerSawChat: "From what you've said, today is a lower day.",
  offerChange: "I'd keep your main lift at its weight and make the rest of today lighter: fewer sets, same weights, stopping with 3 reps in the tank. Only today changes.",
  offerVerb: 'make today lighter',
  yes: 'Lighter session',
  no: 'Train as planned',
  effortLine: 'Every working set stops at about RPE 7 (3 reps in the tank).',
  planned: 'Train as planned. Warm up well and judge your first working set: if it feels heavy, keep the weight and stop a rep earlier.',
  plannedFresh: "You're good to go: train as planned.",
  applied: "Today's session is lighter: your main lift is kept, fewer sets on the rest, same weights.",
  declined: 'Training as planned today.',
  hurtsQuestion: 'Before anything changes: is it a niggle today, something that has been there a while, or sharp, one-sided or getting worse?',
  nothingToLighten: "Today's session is already as light as it goes, so there's nothing to take off. Keep the weights and stop with 3 reps in the tank.",
  quiet: "Not now: nothing about today's session is offered while your plan is paused, while you're pregnant, for two days after you've told me something worrying, or in your testing week.",
  noSession: "There's no session on your plan today, so there's nothing to make lighter.",
  started: "You've already started today's session, so it stays as it is. Stop each set with 3 reps in the tank if you're flat.",
  stale: "Today's session has changed since that was worked out, so nothing was changed. Ask again to see it for today.",
  couldNotCheck: "Couldn't check today's session right now. Try again in a moment.",
  failed: "That didn't save, so nothing has changed. Try again in a moment.",
  undone: "Today's session is back to the full plan.",
  undoTooLate: 'Undo only lasts 10 minutes, so nothing was changed.',
  noUndo: "There's nothing to undo.",
  trainedSince: "You've logged sets in today's session since, so it stays lighter.",
  /** Phase 1's card (smarter blocks) has an offer up: one change at a time. */
  otherOffer: "There's already a change to your plan waiting on Exercise. Answer that one first.",
  /** The long-break restart card is up (layoff.ts): it outranks a lighter day. */
  restartOffered: "You've been away a while, so Exercise is offering a fresh start from week 1. Answer that one first.",
  /** The first session back after a break is eased already (layoff.ts). */
  backFromBreak: "Your first session back after a break is eased already, so there's nothing more to take off today.",
} as const

// ---------------------------------------------------------------------------
// WORKOUT TYPES (phase 3, 15 Dec 2026; docs/plans/workout-types.md). Every sentence a person reads about circuits,
// HIIT, classes and jump training. Ashley's band: flagged for his review in the builder's report.
// ---------------------------------------------------------------------------
export const WORKOUT_TYPE_WORDS = {
  /** The four taps, on setup, Profile and the coach's card. */
  labels: { circuits: 'Circuits', hiit: 'HIIT', classes: 'Classes', jumps: 'Jump training' } as Record<'circuits' | 'hiit' | 'classes' | 'jumps', string>,
  question: 'Any training you enjoy?',
  why: "I'll build what you pick into your plan, as long as it fits your goal and keeps you safe.",
  profileRow: 'Training you enjoy',
  /** The setup chips' second line. */
  optionDescription: {
    circuits: 'Stations, one after another',
    hiit: 'Short, hard intervals: EMOM, AMRAP, Tabata',
    classes: 'A class-style session in your week',
    jumps: 'Jumps before your leg lifts, once it is safe',
  } as Record<'circuits' | 'hiit' | 'classes' | 'jumps', string>,
  profileNone: 'None picked',
  /** The format names the day's card shows. */
  formatName: { emom: 'EMOM', amrap: 'AMRAP', tabata: 'Tabata', circuit: 'Circuit', class: 'Class-style circuit' } as Record<'emom' | 'amrap' | 'tabata' | 'circuit' | 'class', string>,
  /** What each format asks, one line under the stations. */
  how: {
    emom: (minutes: number, reps: number) => `Every minute for ${minutes} minutes: ${reps} reps of the next move, then rest until the minute is up.`,
    amrap: (minutes: number) => `As many rounds as you can in ${minutes} minutes at a pace you can keep. Note your rounds to beat next week.`,
    tabata: (blocks: number) => `${blocks} ${blocks === 1 ? 'block' : 'blocks'} of 8 rounds: 20 seconds hard, 10 seconds off, a minute between blocks. Hard, never all-out.`,
    circuit: (rounds: number, work: number, rest: number) => `${rounds} ${rounds === 1 ? 'round' : 'rounds'} of every station: ${work} seconds on, ${rest} seconds to move to the next.`,
    class: (blocks: number, rounds: number, work: number, rest: number) => `A warm-up, then ${blocks} ${blocks === 1 ? 'block' : 'blocks'} of 4 stations, ${rounds} rounds each: ${work} seconds on, ${rest} seconds off. A cool-down to finish.`,
  },
  /** Why this session is what it is (the card's reason line). */
  reason: {
    hiit: 'Your conditioning as HIIT, because you enjoy it.',
    circuits: 'Your conditioning as a circuit, because you enjoy circuits.',
    classes: 'A class-style session, because you enjoy classes.',
    classStyleCircuit: 'Your conditioning as a class-style circuit, because you enjoy classes.',
  },
  /** The budget eased it: same stations, easy effort (hard-days.ts). */
  /** A class day's stations, on its card (its activity line is only its name). */
  stations: (names: string[]) => `Stations: ${names.join(', ')}.`,
  easedHow: 'The same stations at an easy pace you could talk at: 30 seconds on, 30 seconds off.',
  /** The jump block on a leg day. */
  jumpNote: (contacts: number) => `Jump training: ${contacts} jumps in sets of 5, fresh, before your main lift. Land softly and step down from the box. Rest until you feel springy again.`,
  /** Why jump training is held back (the coach's facts and Profile's line). One sentence each, first that applies. */
  jumpsHeld: {
    level: 'Jump training starts once you reach intermediate level: box and broad jumps need landings you have practised, and your plan has no easier jump to give you.',
    testing_week: 'No jump training in your testing week.',
    age: 'Jump training is left out from 65 (and for a beginner from 60): the landings are the risk, and the app cannot check them.',
    pregnant: 'No jump training while you are pregnant.',
    joint: 'No jump training while your knees, ankles, hips or lower back are on your injuries list.',
    health: 'No jump training with a health condition on your profile.',
    not_known: "Jump training waits until I know your level and injuries.",
    body_mass: 'Jump training is left out for now: landings put several times your body weight through your knees.',
    short_session: 'No room for jump training in a 20-30 minute session: your main lift comes first.',
    no_leg_day: 'Jump training goes on your leg days, and this plan has none.',
  } as Record<string, string>,
  /** The rebuild offer when the picks change (Profile, plan-invalidation.ts) and the coach's card (the same words). */
  offerTitle: (names: string[]) => names.length > 0 ? `Build ${listWords(names)} into your plan?` : 'Take them out of your plan?',
  offerDetail: (names: string[]) => names.length > 0
    ? `I can rebuild your plan from this week with ${listWords(names)} in it, inside your goal and your safety rules. Everything you have already logged stays exactly as it is.`
    : 'I can rebuild your plan from this week without them: your conditioning goes back to its usual sessions. Everything you have already logged stays exactly as it is.',
  /** A class day whose stations your rules now rule out (an injury, pregnancy, kit): easy cardio in its place (P3b). */
  formatReverted: (minutes: number) => `${minutes} minutes of easy cardio at a pace you could hold a conversation at. The stations no longer suit your plan, so this replaces them.`,
  classReverted: (minutes: number) => `${minutes} minutes of easy cardio at a pace you could hold a conversation at. The class-style stations no longer suit your plan, so this replaces them.`,
  /** A lighter or shorter day keeps his format, shorter and easier (P3b). */
  lighterFormat: 'Shorter and easier today: fewer rounds, and keep it to RPE 7.',
  /** Setup's insert could not save his picks (the column's migration not run yet): said, never silent (P3b). */
  picksNotSaved: "Your plan is saved, but the training you enjoy didn't save with it. Pick it again on Profile, under Training, once the app has updated.",
  /** Profile's button under the taps: the picks are saved together (one rebuild offer). */
  savePicks: 'Save',
  /** The class-style day's own label on the strip. */
  classDayFocus: 'Class-style session',
} as const

function listWords(names: string[]): string {
  return names.length <= 1 ? (names[0] ?? '') : `${names.slice(0, -1).join(', ')} and ${names[names.length - 1]}`
}
/** The picks as words for a sentence ("circuits, HIIT and jump training"). */
export function enjoyedTrainingNames(picks: readonly ('circuits' | 'hiit' | 'classes' | 'jumps')[]): string[] {
  return picks.map(t => (t === 'hiit' ? 'HIIT' : t === 'jumps' ? 'jump training' : WORKOUT_TYPE_WORDS.labels[t].toLowerCase()))
}
export const enjoyedTrainingOfferTitle = (picks: readonly ('circuits' | 'hiit' | 'classes' | 'jumps')[]) => WORKOUT_TYPE_WORDS.offerTitle(enjoyedTrainingNames(picks))
export const enjoyedTrainingOfferDetail = (picks: readonly ('circuits' | 'hiit' | 'classes' | 'jumps')[]) => WORKOUT_TYPE_WORDS.offerDetail(enjoyedTrainingNames(picks))

// ---------------------------------------------------------------------------
// THE WORKOUT DESIGNER'S WORDS (his request 18 Dec 2026; workout-designer.ts). Every sentence a designed workout's card
// can carry, in one place, listed for Ashley's sign-off in BACKLOG (his band: what the app says).
// ---------------------------------------------------------------------------
export const DESIGNER_WORDS = {
  warmUp: 'Warm-up: march, arm circles, leg swings',
  finisher: (name: string, on: number, off: number, rounds: number) => `${name}: ${on} seconds on, ${off} off, ${rounds} rounds, to finish. Skip it if you're short on time.`,
  fixedWeight: "Your weights stay the same, so the reps do the work: when every set reaches the top of its range, slow the lowering to 3 seconds.",
  cautionEffort: 'Keep every move at a comfortable effort, about 3 reps or a few breaths short of your limit (RPE 7).',
  circuitEffort: 'Go hard but even: a pace you can keep for every round.',
  circuitShape: (stations: number, rounds: number, work: number, rest: number) => `${stations} stations, ${rounds} ${rounds === 1 ? 'round' : 'rounds'}: ${work} seconds on, ${rest} off, straight through.`,
  intervalsShape: (rounds: number, work: number, rest: number, moves: number) => `${rounds} ${rounds === 1 ? 'round' : 'rounds'} of ${work} seconds on, ${rest} off${moves > 1 ? ', taking the moves in turn' : ''}.`,
  roundsFit: (rounds: number, minutes: number) => `${rounds} ${rounds === 1 ? 'round fits' : 'rounds fit'} your ${minutes} minutes.`,
  shortBlock: (stations: number, rounds: number) => `A quick warm-up, then ${stations} moves, 30 seconds each with 30 off, ${rounds} ${rounds === 1 ? 'time' : 'times'} through.`,
  leftOut: (name: string, why: string | null) => why ? `${name} is left out: ${why.replace(/,? so I won't (?:swap|put) it in\.?.*$/, '.').replace(/\.\.$/, '.')}` : `${name} is left out: I can't find it in the exercise list.`,
  olderJump: (name: string) => `${name} has a jump with a landing, which your plan leaves out from 65, so I won't put it in.`,
  unplacedImpact: (name: string) => `${name} is a jumping move, and with an injury I can't place I leave those out, so I won't put it in.`,
  repeat: (days: string, weeks: number) => `Every ${days} for the next ${weeks} weeks. Each one can be moved or taken off on its own.`,
  repeatSkipped: (n: number) => `${n === 1 ? 'One day already trained is' : `${n} days already trained are`} left as they are.`,
  repeatAsk: (n: number) => `${n === 1 ? 'One of those days has' : `${n} of those days have`} a plan session.`,
  start: (stations: number, rounds: number) => `Start · ${stations} × ${rounds}`,
  repeatInstead: "Instead of the plan's session on those days",
}
