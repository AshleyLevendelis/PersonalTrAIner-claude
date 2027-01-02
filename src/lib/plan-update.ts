// ---------------------------------------------------------------------------
// "UPDATE MY PLAN TO THE LATEST VERSION" (his words, 11 Dec 2026: "yes add the update my plan button").
//
// The plan engine keeps improving (fewer exercises at three sets, a warm-up sized to the session, shorter weeks on low
// recovery). A saved plan keeps the shape it was BUILT with. This gives the rest of his plan today's SHAPE and keeps:
//   - his place: the same week, block, phase, deload and testing-week flags, and start date (no week 1, no new testing
//     week). The one rebuild road keeps week identity; a fresh week is matched to his by its deload flag; the flags are
//     then put back from his plan, so only content changes (the lead's review, R5);
//   - WHICH LIFTS (his 16 Nov "same exercises all block; main lifts for the whole plan", R2): his main lift stays on
//     every day ahead, and every accessory his plan has for that week stays where the new shape still has a slot for
//     its movement; a NEW one comes in only where none of his fits, and the card names it. His plan already holds each
//     block's accessories, so they still change at a new block exactly as his plan had them;
//   - every day before today, every day trained, a session in progress, a session moved and still owed (the road's
//     guards), a session HE added and a cardio session HE put on a day; his bans, swaps that still fit, temporary
//     injury or kit changes, and weights the plan had already moved up to. Today's card prices a lift he keeps off his
//     own LOG, so progression continues from what he lifted.
//
// NO SECOND REBUILD: rebuildFromCurrentWeek, seeded, so the card is read off a TRIAL of what Apply runs. ONE CONTROLLER
// for every surface (the meal-refit pattern). NOTHING ON "COULD NOT CHECK" (R3): a failed read of what is trained, moved
// or eased off means no offer and no write. "Up to date" is decided by VERSION (plan-version.ts), never by a diff.
// ---------------------------------------------------------------------------

import type { Exercise, MesocycleWeek, UserProfile, WorkoutDay } from './types'
import { getExerciseEntry } from './exercise-db'
import { DELOAD_LOAD_FRACTION, prescribeAddedLoad, prescribeLoad } from './load-prescription'
import { phaseOfLabel } from './periodization'
import { lowerTo } from './no-rise-on-rebuild'
import { oldBelt, oldGuess, provenAt, provenLoad, repricedName } from './repriced-lifts'
import { rebuildFromCurrentWeek } from './plan-invalidation'
import { describeRebuild } from './rebuild-card'
import { cardioLabel } from './why-cardio'
import { buildOwedGuard, planDayDate, shortDate, weekdayIndex } from './plan-guard'
import { fingerprintWeeks, undoStillFits } from './offer-still-holds'
import { sheetPlan } from './blueprint-edit'
import { BLUEPRINTS_IN_BUILD } from './plan-source'
import { keepAfterRebuild, keepHisLifts, shapeOf, earnedMainKg, profileForWeeks } from './keep-his-lifts'
import {
  PLAN_ENGINE_VERSION, OLD_GENERATOR_VERSION, latestVersionFor, inTestingWeek, landingStillUndoable, planIsOlder, stampEngineVersion, pendingSafetyFix, safetyFixToApply,
  rememberSafetyUndone, rememberSafetyChecked, safetyFixSettled, SAFETY_FIX_REACH, type PlanAhead, type PlanUpdateController, type PlanUpdateLive,
} from './plan-version'

export { PLAN_ENGINE_VERSION, PLAN_UPDATE_UNDO_MS, dayEngineVersion, stampEngineVersion, planIsOlder, type PlanUpdateLanding, type PlanUpdateController } from './plan-version'

// ---------------------------------------------------------------------------
// THE WORDS. Every number on the card is read off the trial.
// ---------------------------------------------------------------------------

export const PLAN_UPDATE_WORDS = {
  rowLabel: 'Update my plan',
  rowDetail: 'Rebuild the rest of your plan with the latest version. You keep your place, your logs and your weights.',
  line: 'Your plan can be updated to the latest version.',
  lineButton: 'See what changes',
  lead: 'Update your plan to the latest version?',
  why: "Your plan was built with an older version of the app's programming. This rebuilds the rest of it with the latest version.",
  position: (week: number, total: number) => `You stay in week ${week} of ${total}, on the same start date: no restart and no new testing week.`,
  stays: "Your logged sets, weights and swaps stay. Days you've trained aren't touched.",
  // THE CARD IN TWO LINES (his live report, 20 Dec 2026: the day-by-day list was a wall of text on a phone). His 17 Nov
  // "One line, numbers on tap": what changes overall and the counts on the card, every day's detail behind Details.
  summary: (exercises: [number, number] | null, minutes: [number, number] | null) => {
    const ex = exercises && exercises[0] !== exercises[1] ? `${exercises[0]} to ${exercises[1]} exercises` : null
    const min = minutes && minutes[0] !== minutes[1] ? `about ${minutes[0]} to ${minutes[1]} min` : null
    return ex || min ? `Your sessions ahead go from ${[ex, min].filter(Boolean).join(', ')}, on average.` : 'Your sessions ahead get the latest session shape.'
  },
  counts: (changed: number, kept: number, added: number) =>
    [`${changed} ${changed === 1 ? 'session changes' : 'sessions change'}`, `${kept} ${kept === 1 ? 'stays' : 'stay'} the same`, ...(added > 0 ? [`${added} new ${added === 1 ? 'exercise' : 'exercises'}`] : [])].join(' · '),
  details: 'Details',
  hideDetails: 'Hide details',
  sameLifts: 'Your main lifts and your other exercises stay as your plan has them, block by block, wherever the new sessions have room for them.',
  newSessions: BLUEPRINTS_IN_BUILD ? 'Each session ahead is written as a whole, so most exercises are new. Exercises you swapped in or added come with you, and anything you said never again to stays out.' : '',
  upToDate: 'Your plan is already up to date.',
  paused: "Your plan is paused, so there's nothing to update until it's running again.",
  testingWeek: 'This is your testing week, finding your weights. The update is offered once it is done.',
  couldNotCheck: "Couldn't check your plan right now. Try again in a moment.",
  stale: 'That was worked out on an earlier day, so nothing was changed. Ask again to see it for today.',
  apply: 'Apply',
  notNow: 'Not now',
  applied: 'Your plan is updated to the latest version.',
  undone: 'Your plan is back as it was before the update.',
  failed: "Your plan couldn't be updated just now, so nothing has changed. Try again in a moment.",
  trainedSince: "You've trained on the updated plan since, so it stays as it is.",
  noPlan: "There's no plan to update yet.",
  noWeeksLeft: 'There are no weeks left in this plan to update.',
} as const

export type PlanUpdateTrial =
  | { kind: 'up_to_date'; text: string }
  | { kind: 'not_now'; reason: 'paused' | 'testing_week'; text: string }
  | { kind: 'no_weeks'; text: string }
  | { kind: 'error'; text: string }
  | {
      kind: 'offer'
      seedKey: string
      fromWeek: number
      fromDate: string
      lead: string
      why: string
      position: string
      /** What changes overall, in one sentence, read off the trial. */
      summary: string
      /** "12 sessions change · 3 stay the same · 2 new exercises", read off the trial. */
      counts: string
      /** What changes, day by day: behind Details on the screen, behind the card's details in the chat. */
      lines: string[]
      stays: string
    }

export type PlanUpdateOutcome = { ok: true; text: string } | { ok: false; text: string; stale?: boolean }

const plural = (n: number, one: string) => `${n} ${one}${n === 1 ? '' : 's'}`
/** The main lift's earned weight at new reps: one rule with every rebuild's (keep-his-lifts.ts). */
export { earnedMainKg }

/** A day as he sees it: the version stamp is bookkeeping, never a change. */
const seen = (d: WorkoutDay | undefined | null): string => {
  if (!d) return 'null'
  const { engine_version: _v, ...rest } = d
  // (Nor is a weight's own "kept level with the lifts beside it" mark, which no screen draws: the weight itself is what he sees.)
  return JSON.stringify({ ...rest, exercises: rest.exercises.map(e => (e.load_hold === 'coherence' ? { ...e, load_hold: undefined } : e)) })
}
const withoutStamps = (weeks: MesocycleWeek[]): MesocycleWeek[] =>
  weeks.map(w => ({ ...w, days: w.days.map(d => { const { engine_version: _v, ...rest } = d; return rest }) }))

// ---------------------------------------------------------------------------
// THE CARD'S DAY LINES: the shape, and every activity change (R4).
// ---------------------------------------------------------------------------

function setsPhrase(sets: number[]): string {
  if (sets.length === 0) return ''
  const lo = Math.min(...sets)
  const hi = Math.max(...sets)
  return lo === hi ? `${plural(lo, 'set')} each` : `${lo}-${hi} sets each`
}

/**
 * A CARDIO SESSION BY ITS NAME (his live report, 20 Dec 2026): "cardio Zone 2 Aerobic Base (walking, cycling, swimming) —
 * conversational pace, ~60-70% max HR, 39 min to Easy Aerobic Base (...) — conversational pace: you can talk in full
 * sentences, 39 min". The name before the dash, no bracket, and never a zone or heart-rate word (nothing is prescribed by
 * heart rate: plans saved before 5 Dec 2026 still carry them).
 */
export function cardioShortName(activity: string): string {
  const name = cardioLabel(activity).replace(/\s*\([^)]*\)/g, '').replace(/\bzone\s*\d\b\s*/gi, '').replace(/\s+/g, ' ').trim()
  return name ? name.charAt(0).toUpperCase() + name.slice(1) : activity.trim()
}
type Cardio = { name: string; min: number }
const said = (c: Cardio) => `${c.name}, ${c.min} min`
const activityOf = (d: WorkoutDay | undefined): Cardio | null =>
  d?.plannedActivity ? { name: cardioShortName(d.plannedActivity.activity), min: d.plannedActivity.duration } : null
const cardioOf = (d: WorkoutDay | undefined): Cardio | null => {
  const c = d?.recommendedCardio
  return c && !c.is_filler ? { name: cardioShortName(c.activity), min: c.duration } : null
}
const sameCardio = (a: Cardio | null, b: Cardio | null) => (a && b ? a.name === b.name && a.min === b.min : a === b)
/** One cardio change, by name: a new name says the new name; the same name says the minutes. */
function cardioChange(b: Cardio, a: Cardio): string | null {
  if (a.name !== b.name) return `cardio becomes ${said(a)}`
  if (a.min !== b.min) return `${a.name} ${b.min} to ${a.min} min`
  return null
}

/**
 * One sentence per day of the first week the update changes, in date order: "Thu 17 Sep: 10 exercises to 6, 3 sets
 * each; warm-up 13 to 11 min; about 79 to 49 min", "Sat 19 Sep: becomes a cardio day (Walk, 30 min)", "Wed: the
 * after-lifting cardio (Bike, 20 min) is removed". A day whose shape did not move but whose content did says what did.
 */
export function describeShapeChanges(before: MesocycleWeek[], after: MesocycleWeek[], planCreatedAt: string | undefined): string[] {
  const first = after.find(w => { const b = before.find(x => x.week_number === w.week_number); return b && w.days.some(d => seen(d) !== seen(b.days.find(x => x.day === d.day))) || (b?.days.some(d => !w.days.some(x => x.day === d.day)) ?? false) })
  if (!first) return []
  const was = before.find(w => w.week_number === first.week_number)
  const dateOf = (day: string) => planDayDate(planCreatedAt, first.week_number, day) ?? ''
  const names = [...new Set([...(was?.days ?? []).map(d => d.day), ...first.days.map(d => d.day)])]
    .sort((a, b) => (dateOf(a) && dateOf(b) ? dateOf(a).localeCompare(dateOf(b)) : weekdayIndex(a) - weekdayIndex(b)))
  const lines: string[] = []
  for (const day of names) {
    const bDay = was?.days.find(d => d.day === day)
    const aDay = first.days.find(d => d.day === day)
    if (seen(bDay) === seen(aDay)) continue
    const date = dateOf(day)
    const when = date ? shortDate(date) : day.slice(0, 3)
    const b = shapeOf(bDay)
    const a = shapeOf(aDay)
    const parts: string[] = []
    const bAct = activityOf(bDay)
    const aAct = activityOf(aDay)
    if (!a && aAct && b) parts.push(`becomes a cardio day (${said(aAct)})`)
    else if (!a && aAct && !bAct) parts.push(`becomes a cardio day (${said(aAct)})`)
    else if (!a && aAct && bAct && !sameCardio(aAct, bAct)) { const c = cardioChange(bAct, aAct); if (c) parts.push(c) }
    else if (!a && !aAct && (b || bAct)) parts.push(`becomes a rest day${bAct ? ` (the ${bAct.name} session is removed)` : ''}`)
    else if (a && !b) parts.push(`a new session, ${plural(a.exercises, 'exercise')}, ${setsPhrase(a.sets)}`)
    else if (a && b) {
      parts.push(a.exercises === b.exercises ? `${plural(a.exercises, 'exercise')}, ${setsPhrase(a.sets)}` : `${plural(b.exercises, 'exercise')} to ${a.exercises}, ${setsPhrase(a.sets)}`)
      if (a.warmupMin !== b.warmupMin && (a.warmupMin > 0 || b.warmupMin > 0)) parts.push(`warm-up ${b.warmupMin} to ${a.warmupMin} min`)
      if (a.minutes !== b.minutes) parts.push(`about ${b.minutes} to ${a.minutes} min`)
    }
    const bC = cardioOf(bDay)
    const aC = cardioOf(aDay)
    if (bC && !aC) parts.push(`the cardio (${bC.name}) is removed`)
    else if (aC && !bC) parts.push(`adds cardio (${said(aC)})`)
    else if (aC && bC && !sameCardio(aC, bC)) { const c = cardioChange(bC, aC); if (c) parts.push(c) }
    if (parts.length === 0) parts.push(a || b ? 'new exercises' : 'the cardio is reworded')
    lines.push(`${when}: ${parts.join('; ')}`)
  }
  return lines.length > 0 ? [`Week ${first.week_number}, day by day: ${lines.join('. ')}.`] : []
}

// ---------------------------------------------------------------------------
// SAME LIFTS (R2, his 16 Nov ruling). The road builds the new shape; this puts his lifts back into it.
// ---------------------------------------------------------------------------


// ---------------------------------------------------------------------------
// THE BUILD: the road, then the update's own rules, then the card.
// ---------------------------------------------------------------------------

/** A fresh week stands in for his only with the same deload flag (R5): his place is kept, only content changes. */
function matchDeload(original: MesocycleWeek, fresh: MesocycleWeek[], index: number): MesocycleWeek | undefined {
  const same = (w: MesocycleWeek | undefined) => !!w && !!w.is_deload === !!original.is_deload && !!w.isCalibrationWeek === !!original.isCalibrationWeek
  if (same(fresh[index])) return fresh[index]
  for (let d = 1; d < fresh.length; d++) {
    for (const j of [index - d, index + d]) if (j >= 0 && j < fresh.length && same(fresh[j])) return fresh[j]
  }
  return fresh[index]
}

/** A session HE placed: one he added to a day, or a cardio session he (or the coach, on his yes) put there. */
const placedByHim = (d: WorkoutDay | undefined): boolean => !!d && (!!d.added_session || !!d.plannedActivity?.placed_by_person)

interface Built {
  next: MesocycleWeek[]
  changed: { weekNumber: number; dayName: string }[]
  lines: string[]
  summary: string
  counts: string
  /** The weeks ahead are the session sheet's. */
  sheet: boolean
}

const median = (xs: number[]): number => { const s = [...xs].sort((a, b) => a - b); return s.length === 0 ? 0 : s.length % 2 ? s[(s.length - 1) / 2] : Math.round((s[s.length / 2 - 1] + s[s.length / 2]) / 2) }

/**
 * THE CARD'S TWO LINES, read off the same trial as its details: the typical session ahead before and after (the median
 * of the lifting days that change), and how many sessions ahead change, stay as they are, and how many new exercises
 * come in. A session ahead is a day from today with lifting or a cardio session on it.
 */
export function summariseUpdate(before: MesocycleWeek[], after: MesocycleWeek[], ahead: { liveWeek: number; today: string; planCreatedAt: string | undefined }, newExercises: number): { summary: string; counts: string } {
  const exB: number[] = [], exA: number[] = [], minB: number[] = [], minA: number[] = []
  let changed = 0, kept = 0
  for (const w of after) {
    if (w.week_number < ahead.liveWeek) continue
    const was = before.find(x => x.week_number === w.week_number)
    for (const d of w.days) {
      const date = planDayDate(ahead.planCreatedAt, w.week_number, d.day)
      if (date && date < ahead.today) continue
      const a = shapeOf(d)
      if (!a && !activityOf(d)) continue
      const bDay = was?.days.find(x => x.day === d.day)
      if (seen(bDay) === seen(d)) { kept++; continue }
      changed++
      const b = shapeOf(bDay)
      if (a && b) { exB.push(b.exercises); exA.push(a.exercises); minB.push(b.minutes); minA.push(a.minutes) }
    }
  }
  return {
    summary: PLAN_UPDATE_WORDS.summary(exB.length ? [median(exB), median(exA)] : null, minB.length ? [median(minB), median(minA)] : null),
    counts: PLAN_UPDATE_WORDS.counts(changed, kept, newExercises),
  }
}

/** The exercises the days ahead hold that his plan held nowhere, each once a day. */
function newNames(before: readonly MesocycleWeek[], after: readonly MesocycleWeek[], regenerated: (weekNumber: number, dayName: string) => boolean): { name: string; day: string; replaces?: string }[] {
  const had = new Set(before.flatMap(w => w.days.flatMap(d => d.exercises.map(e => e.name))))
  return after.flatMap(w => w.days.filter(d => regenerated(w.week_number, d.day)).flatMap(d => d.exercises.filter(e => !had.has(e.name)).map(e => ({ name: e.name, day: d.day }))))
}

async function build(live: PlanUpdateLive, context: Awaited<ReturnType<PlanUpdateLive['loadContext']>>, seedKey: string, latest = true): Promise<Built | { error: 'no_weeks' | 'failed' }> {
  const plan = live.mesocycle
  if (!plan.some(w => w.week_number >= live.liveWeek)) return { error: 'no_weeks' }
  const result = await rebuildFromCurrentWeek(live.profile, live.exclusions, plan, live.liveWeek, context, { fromDate: live.today, seedKey, pickFreshWeek: matchDeload, keep: false, loadCarries: true, latest })
  if (!result.ok || !result.mesocycle) return { error: 'failed' }
  const ahead: PlanAhead = { liveWeek: live.liveWeek, planCreatedAt: live.planCreatedAt, today: live.today }
  // WHAT THE ROAD REGENERATED: a day it kept is the same object; a session he placed is put back and counts as kept.
  const regen = new Set<string>()
  let next = result.mesocycle.map(w => {
    const original = plan.find(x => x.week_number === w.week_number)
    if (!original || w === original) return w
    const days = w.days.map(d => {
      const was = original.days.find(x => x.day === d.day)
      if (d === was) return d
      // HIS PLACED SESSION is kept by the road itself (plan-adaptations), changed only where a hard stop replaced a move
      // (K2): that day is the road's, never redrawn and never put back over the replacement.
      if (placedByHim(was)) return d
      regen.add(`${w.week_number}|${d.day}`)
      return d
    })
    const kept = original.days.filter(d => placedByHim(d) && !days.some(x => x.day === d.day))
    // HIS PLACE: only content changes (R5).
    return {
      ...w, days: [...days, ...kept].sort((a, b) => weekdayIndex(a.day) - weekdayIndex(b.day)),
      is_deload: original.is_deload, isCalibrationWeek: original.isCalibrationWeek, week_in_block: original.week_in_block,
    }
  })
  const regenerated = (weekNumber: number, dayName: string) => regen.has(`${weekNumber}|${dayName}`)
  // A RUNNING EASE-OFF REACHES HIS LIFTS TOO: in the weeks it covers, one of his is carried back only if it suits the
  // profile with that area flagged. ONE DEFINITION (B6 fourth review, 1): the road's own profileForWeeks, which reads a
  // week it cannot date (no plan start) as eased, never as free.
  const profileFor = profileForWeeks(live.profile, context, next, live.planCreatedAt, live.today)
  const keeping = { liveWeek: live.liveWeek, exclusions: live.exclusions, planCreatedAt: live.planCreatedAt, profileFor, loadCarries: true }
  // A PLAN FROM THE SESSION SHEET (session blueprints, 1 Jan 2027) IS THE SHEET'S: whole sessions written to fit together, so his old lifts are not laid
  // back over them. His swaps, additions and bans, and every weight that is his, were put back by the road (carryHerChoices, keepAfterRebuild).
  const sheet = BLUEPRINTS_IN_BUILD && sheetPlan(next.slice(-1))
  const { weeks, arrived } = sheet ? { weeks: await keepAfterRebuild(plan, next, keeping), arrived: newNames(plan, next, regenerated) } : await keepHisLifts(plan, next, regenerated, keeping)
  const { settleRebuiltVolume } = await import('./exercise-plan')
  next = stampEngineVersion(settleRebuiltVolume(weeks, live.profile, live.exclusions, { fromWeek: live.liveWeek, fresh: next, planCreatedAt: live.planCreatedAt, mayWrite: regenerated, profileFor }), ahead, regenerated)

  const changed: Built['changed'] = []
  for (const w of next) {
    const b = plan.find(x => x.week_number === w.week_number)
    for (const name of new Set([...(b?.days ?? []).map(d => d.day), ...w.days.map(d => d.day)])) {
      if (seen(b?.days.find(d => d.day === name)) !== seen(w.days.find(d => d.day === name))) changed.push({ weekNumber: w.week_number, dayName: name })
    }
  }

  const start = { fromWeek: live.liveWeek, fromDate: live.today, said: 'from today' }
  const general = describeRebuild(withoutStamps(plan), withoutStamps(next), { start, planCreatedAt: live.planCreatedAt, moves: context.calendar.moves, today: live.today })
  const shape = describeShapeChanges(plan, next, live.planCreatedAt)
  // describeRebuild's week line stays where it says what the shape line does not: a day whose session changed.
  const weekLine = general.find(l => /^Week \d+: /.test(l))
  const focusMoves = weekLine ? weekLine.replace(/^Week \d+: /, '').replace(/\.$/, '').split('; ').filter(s => /\(was /.test(s)) : []
  const firstArrivals = arrived.filter((a, i) => arrived.findIndex(x => x.name === a.name && x.day === a.day) === i)
  const lines = [
    ...(general[0] ? [general[0]] : []),
    ...shape,
    ...(focusMoves.length > 0 ? [`Sessions that move: ${focusMoves.join('; ')}.`] : []),
    sheet ? PLAN_UPDATE_WORDS.newSessions : PLAN_UPDATE_WORDS.sameLifts,
    ...(firstArrivals.length > 0 ? [`${sheet ? 'New' : 'New, where none of yours fits'}: ${firstArrivals.slice(0, 4).map(a => `${a.name} on ${a.day.slice(0, 3)}${a.replaces ? ` (${a.replaces} no longer suits you)` : ''}`).join('; ')}${firstArrivals.length > 4 ? ` and ${firstArrivals.length - 4} more` : ''}.`] : []),
    ...general.slice(1).filter(l => !/^Week \d+: /.test(l) && !/^New in your plan: /.test(l) && !/^Leaves your plan: /.test(l)),
  ]
  const { summary, counts } = summariseUpdate(plan, next, { liveWeek: live.liveWeek, today: live.today, planCreatedAt: live.planCreatedAt }, new Set(arrived.map(a => a.name)).size)
  return { next, changed, lines: changed.length > 0 ? lines : [], summary, counts, sheet }
}

// ---------------------------------------------------------------------------
// A SILENT SAFETY FIX CARRIES THE PRESCRIPTION ONLY (the lead's decision, 21 Dec 2026, CSCS and his "nothing changes
// silently"). The update road rebuilds the whole session shape and re-draws what its seed decides (the warm-up drill, a
// spare accessory slot), so applying it silently changed far more than the safety part. A silent fix takes the road's
// TRIAL and carries onto HIS plan only the weight (and sets and reps, for a version that needs them) of a slot whose
// exercise is the same in both, in the weeks the fix lives in, never heavier; every exercise, its order and every warm-up
// drill stay exactly as his plan has them.
// ---------------------------------------------------------------------------

/**
 * The weight of a slot, as numbers and as the card prints them. NOTHING ELSE: the rebuild prices a lift by its own road
 * (a kept main lift can come back as "New lift — find your working weight" with no build-up), so its words, its build-up
 * and how it was priced are the rebuild's, not the fix's. Measured on his kind of plan: D1 moved exactly these three
 * (suggested_load_kg, suggested_load, per_set_load) and nothing else of a slot.
 */
const WEIGHT_FIELDS = ['suggested_load_kg', 'suggested_load', 'per_set_load', 'suggested_added_load_kg', 'suggested_assistance_kg'] as const satisfies readonly (keyof Exercise)[]
const VOLUME_FIELDS = ['sets', 'reps'] as const satisfies readonly (keyof Exercise)[]

/** A weight that is HIS, never the app's guess: one he set, or one read from what he lifted. A safety fix leaves it. */
const weightIsHis = (e: Exercise): boolean => !!e.weight_set_by_user || !!e.load_from_log || e.load_source === 'log_forecast'
/** A SILENT FIX NEVER MAKES A SLOT HARDER: no heavier weight, no heavier belt, no less assistance (a raise is an offer). */
const harder = (from: Exercise, to: Exercise): boolean =>
  (to.suggested_load_kg ?? 0) > (from.suggested_load_kg ?? 0)
  || (to.suggested_added_load_kg ?? 0) > (from.suggested_added_load_kg ?? 0)
  || (from.suggested_assistance_kg != null && (to.suggested_assistance_kg ?? 0) < from.suggested_assistance_kg)

/**
 * His plan, with the prescription of each slot carried from the rebuilt plan where the exercise is the same (by name,
 * the n-th of that name on the day), on the days `mayCarry` allows. Nothing else of his plan moves. The days whose
 * prescription changed are listed (an Undo and the "trained since" check read them).
 */
export function carryPrescription(
  his: MesocycleWeek[], rebuilt: MesocycleWeek[], mayCarry: (weekNumber: number, dayName: string) => boolean, withVolume: boolean, settled?: ReadonlySet<Exercise>,
): { weeks: MesocycleWeek[]; changed: { weekNumber: number; dayName: string }[] } {
  const fields: readonly (keyof Exercise)[] = withVolume ? [...WEIGHT_FIELDS, ...VOLUME_FIELDS] : WEIGHT_FIELDS
  const changed: { weekNumber: number; dayName: string }[] = []
  const weeks = his.map(w => {
    const r = rebuilt.find(x => x.week_number === w.week_number)
    if (!r) return w
    let weekTouched = false
    const days = w.days.map(d => {
      if (!mayCarry(w.week_number, d.day) || placedByHim(d)) return d
      const rd = r.days.find(x => x.day === d.day)
      if (!rd) return d
      let dayTouched = false
      const seenCount = new Map<string, number>()
      const exercises = d.exercises.map(e => {
        const key = e.name.trim().toLowerCase()
        const n = seenCount.get(key) ?? 0
        seenCount.set(key, n + 1)
        const twin = rd.exercises.filter(x => x.name.trim().toLowerCase() === key)[n]
        if (!twin || weightIsHis(e) || settled?.has(e) || harder(e, twin)) return e
        const next: Exercise = { ...e }
        // A field the rebuild leaves unset is not a change (its road drops some it does not use): his stays.
        for (const f of fields) if (twin[f] !== undefined) (next as unknown as Record<string, unknown>)[f] = twin[f]
        if (JSON.stringify(next) === JSON.stringify(e)) return e
        dayTouched = true
        return next
      })
      if (!dayTouched) return d
      changed.push({ weekNumber: w.week_number, dayName: d.day })
      weekTouched = true
      return { ...d, exercises }
    })
    return weekTouched ? { ...w, days } : w
  })
  return { weeks, changed }
}

/** What version 9 can lighten, in its sentence's order, and that sentence naming only the ones that changed in this plan. */
export const REPRICED_KINDS = ['hack squat', 'belt squat', 'good morning', 'weight-belt'] as const
export type RepricedKind = (typeof REPRICED_KINDS)[number]
export function repricedLine(changed: ReadonlySet<RepricedKind>): string {
  const names = REPRICED_KINDS.filter(k => changed.has(k))
  return `Your ${names.length > 1 ? `${names.slice(0, -1).join(', ')} and ${names[names.length - 1]}` : names[0]} weights were made lighter to keep you safe.`
}

/**
 * VERSION 9'S CARRY (26 Dec 2026): the hack squat, belt squat, good morning and weight belt the older engine priced far too high, in every
 * week ahead, only ever lighter, and nothing else of his plan. A lift is taken A BLOCK AT A TIME, where one of his figures there is the
 * old guess, no set of his behind it (oldGuess, oldBelt: the row's "from your log" mark is not asked, older rebuilds put it on
 * weights nobody lifted):
 *   - each loading week takes the rebuilt plan's weight, read across to HIS reps, which stay; where that block now holds another
 *     exercise, today's own price for the lift. Never under what he has lifted, at the reps that row asks;
 *   - a deload comes down by the share the loading week before it did, so it stays the same step down (6's trap: the rebuild
 *     re-prices a deload on its own, and carrying that one put it at 44% of the week before);
 *   - a belt takes what today's plan gives him for his own reps, or comes off.
 * A weight he set or one forecast from his log makes that lift his FOR THE BLOCK (27 Dec 2026, the review: only the first week carries the
 * mark, so the 140 he chose stayed and the weeks built on it fell to 82.5). One his sets stand behind stays; so does a
 * dumbbell held on a step-up, which is no belt.
 */
export function carryRepriced(
  his: MesocycleWeek[], rebuilt: MesocycleWeek[], mayCarry: (weekNumber: number, dayName: string) => boolean, profile: UserProfile,
): { weeks: MesocycleWeek[]; changed: { weekNumber: number; dayName: string }[]; kinds: Set<RepricedKind>; rows: ReadonlySet<Exercise> } {
  interface Row { week: MesocycleWeek; day: WorkoutDay; e: Exercise; kind: RepricedKind; twin?: Exercise }
  const lower = (s: string) => s.trim().toLowerCase(), mine = (e: Exercise) => !!e.weight_set_by_user || e.load_source === 'log_forecast'
  const lift = (w: MesocycleWeek, e: Exercise) => `${w.block_number ?? 0}|${lower(e.name)}`
  const hisOwn = new Set(his.flatMap(w => w.days.flatMap(d => d.exercises.filter(mine).map(e => lift(w, e)))))
  const groups = new Map<string, Row[]>()
  for (const week of his) for (const day of week.days) {
    if (!mayCarry(week.week_number, day.day) || placedByHim(day)) continue
    for (const e of day.exercises) {
      const entry = getExerciseEntry(e.name)
      if (!entry || hisOwn.has(lift(week, e))) continue
      const belt = (e.suggested_added_load_kg ?? 0) > 0 && !LEGS.has(entry.movement_pattern), name = repricedName(entry)
      const kind = belt ? 'weight-belt' as const : name === 'Hack Squat' ? 'hack squat' as const : name === 'Belt Squat' ? 'belt squat' as const : name ? 'good morning' as const : null
      if (!kind || (!belt && !(e.suggested_load_kg! > 0))) continue
      const at = rebuilt.find(w => w.week_number === week.week_number), same = (d: WorkoutDay | undefined) => d?.exercises.find(x => lower(x.name) === lower(e.name))
      const twin = same(at?.days.find(d => d.day === day.day)) ?? at?.days.map(same).find(x => x)
      const key = `${week.block_number ?? 0}|${kind}|${lower(e.name)}`
      groups.set(key, [...(groups.get(key) ?? []), { week, day, e, kind, twin }])
    }
  }
  const next = new Map<Exercise, Exercise>(), kinds = new Set<RepricedKind>()
  const put = (r: Row, to: Exercise | null) => { if (to) { next.set(r.e, to); kinds.add(r.kind) } }
  for (const rows of groups.values()) {
    if (rows[0].kind === 'weight-belt') {
      for (const r of rows) {
        const phase = phaseOfLabel(r.week.phase_label), entry = getExerciseEntry(r.e.name)!
        const today = phase ? prescribeAddedLoad(entry, profile, { repRangeLabel: r.e.reps, phase, isDeload: !!r.week.is_deload, isCalibrationWeek: r.week.isCalibrationWeek }) : null
        if (!oldBelt(r.e, { suggested_added_load_kg: today?.added_kg }, profile)) continue
        put(r, { ...r.e, suggested_added_load_kg: today?.added_kg ?? null, load_guidance: today?.basis })
      }
      continue
    }
    const entry = getExerciseEntry(rows[0].e.name)!
    // (With only the deload left ahead, it is judged on the loading weight it came from.)
    const onlyDeload = rows.every(r => r.week.is_deload)
    if (!rows.some(r => !!r.week.is_deload === onlyDeload && oldGuess(entry, profile, r.e.suggested_load_kg! / (onlyDeload ? DELOAD_LOAD_FRACTION : 1), r.e))) continue
    /** The heaviest of these weeks his sets stand behind: the ones after it are not dropped under it. */
    const held = Math.max(0, ...rows.filter(r => !r.week.is_deload && provenLoad(profile, entry.name, r.e.suggested_load_kg!, r.e.reps)).map(r => r.e.suggested_load_kg!))
    /** What the rebuilt plan says at his own reps, never over his figure nor under what his sets have shown. */
    const priced = (r: Row): number | null => {
      const was = r.e.suggested_load_kg!
      const kg = r.twin ? earnedMainKg(r.twin, r.e.reps) : r.week.is_deload ? null : prescribeLoad(entry, profile, { targetRpeLabel: r.e.intensity || 'RPE 8', repRangeLabel: r.e.reps }).starting_weight_kg
      return !kg ? null : Math.min(was, Math.max(kg, provenAt(profile, entry.name, r.e.reps), held))
    }
    const loading = rows.filter(r => !r.week.is_deload), shares = loading.flatMap(r => { const kg = priced(r); return kg == null ? [] : [kg / r.e.suggested_load_kg!] })
    const share = shares.length > 0 ? Math.min(...shares) : null
    let last: number | null = null
    for (const r of rows) {
      const was = r.e.suggested_load_kg!
      const kg: number | null = r.week.is_deload ? (last != null ? was * last : loading.length > 0 ? (share == null ? null : was * share) : priced(r)) : priced(r) ?? (share == null ? null : was * share)
      const to: Exercise | null = kg == null ? null : lowerTo(r.e, kg)
      if (!r.week.is_deload) last = to ? to.suggested_load_kg! / was : 1
      if (to) put(r, { ...r.e, suggested_load_kg: to.suggested_load_kg, suggested_load: to.suggested_load, ...(to.per_set_load ? { per_set_load: to.per_set_load } : {}), load_from_log: undefined, load_source: r.twin?.load_source ?? 'estimate' })
    }
  }
  const changed: { weekNumber: number; dayName: string }[] = []
  const weeks = his.map(w => {
    if (!w.days.some(d => d.exercises.some(e => next.has(e)))) return w
    return { ...w, days: w.days.map(d => {
      if (!d.exercises.some(e => next.has(e))) return d
      changed.push({ weekNumber: w.week_number, dayName: d.day })
      return { ...d, exercises: d.exercises.map(e => next.get(e) ?? e) }
    }) }
  })
  return { weeks, changed, kinds, rows: new Set(next.values()) }
}
const LEGS: ReadonlySet<string> = new Set(['single_leg', 'knee_dominant', 'hip_hinge'])

// ---------------------------------------------------------------------------
// THE CONTROLLER: one trial, one confirm, one undo, for every surface.
// ---------------------------------------------------------------------------

/** The seed of the trial and the Apply: the same plan on the card and in the plan, for this person, version and day. */
function seedFor(profileId: string | undefined, today: string): string {
  return `plan-update:${profileId ?? 'anon'}:v${PLAN_ENGINE_VERSION}:${today}`
}
const seedDay = (seedKey: string): string | null => /:(\d{4}-\d{2}-\d{2})$/.exec(seedKey)?.[1] ?? null

/** The day's trial is worked out once per plan as it stands (R6): a new plan, a new day or new bans work it out again. */
const trialKey = (live: PlanUpdateLive) => `${live.today}|${live.liveWeek}|${live.exclusions.join(',')}|${JSON.stringify(fingerprintWeeks(live.mesocycle))}`

export function makePlanUpdateController(live: PlanUpdateLive): PlanUpdateController {
  const now = live.now ?? (() => Date.now())
  const ahead: PlanAhead = { liveWeek: live.liveWeek, planCreatedAt: live.planCreatedAt, today: live.today }

  const gate = (): Exclude<PlanUpdateTrial, { kind: 'offer' }> | null => {
    if (live.mesocycle.length === 0) return { kind: 'error', text: PLAN_UPDATE_WORDS.noPlan }
    if (live.paused) return { kind: 'not_now', reason: 'paused', text: PLAN_UPDATE_WORDS.paused }
    if (inTestingWeek(live.mesocycle, live.liveWeek)) return { kind: 'not_now', reason: 'testing_week', text: PLAN_UPDATE_WORDS.testingWeek }
    if (!live.mesocycle.some(w => w.week_number >= live.liveWeek)) return { kind: 'no_weeks', text: PLAN_UPDATE_WORDS.noWeeksLeft }
    if (!planIsOlder(live.mesocycle, ahead, undefined, latestVersionFor(live.profile))) return { kind: 'up_to_date', text: PLAN_UPDATE_WORDS.upToDate }
    return null
  }
  // A day the update may change: not trained, not a session moved and still owed (the road's own two guards).
  const changeable = (context: Awaited<ReturnType<PlanUpdateLive['loadContext']>>) => {
    const owed = buildOwedGuard(live.mesocycle, context.calendar)
    return (weekNumber: number, dayName: string) => !context.isProtected(weekNumber, dayName) && !owed(weekNumber, dayName)
  }

  return {
    outdated: gate() === null && safetyFixToApply(live) == null,
    safetyFix: safetyFixToApply(live),
    /**
     * A SAFETY FIX, APPLIED ON ITS OWN (his ruling 21 Dec 2026), CARRYING THE PRESCRIPTION ONLY (the lead's decision, the
     * same day): a trial of the update road, under the same guards, in the testing week too, never while paused or
     * undone here; onto his plan goes only the weight (sets and reps where the version needs them) of a slot whose
     * exercise is the same in both. Nothing written on a failed read or save (asked again on the next open). Nothing to
     * carry: nothing written, nothing said, and not tried again for this plan on this phone. The version stamps stay as
     * they were: the rest of the new version is still the "Update my plan" offer's.
     */
    async applySafetyFix() {
      if (safetyFixToApply(live) == null) return null
      try {
        const context = await live.loadContext()
        if (context.readFailed) return null
        const mayChange = changeable(context)
        const v = pendingSafetyFix(live.mesocycle, ahead, mayChange)
        if (v == null) return null
        // WHERE THE FIX LIVES, AND WHAT IT CARRIES (plan-version.ts SAFETY_FIX_REACH): every version the plan is missing.
        // (One he undid, or already had, is not carried again because a newer one is missing too.)
        const missing = Object.keys(SAFETY_FIX_REACH).map(Number).filter(x => x <= v && pendingSafetyFix(live.mesocycle, ahead, mayChange, [x]) === x && !safetyFixSettled(live.profile.id, x, live.planCreatedAt))
        const reach = missing.map(x => SAFETY_FIX_REACH[x])
        const anywhere = reach.some(r => r.weeks === 'all')
        const dayAhead = (weekNumber: number, dayName: string, everyWeek = anywhere) => {
          if (weekNumber < live.liveWeek) return false
          if (!everyWeek && !live.mesocycle.find(w => w.week_number === weekNumber)?.isCalibrationWeek) return false
          const date = planDayDate(live.planCreatedAt, weekNumber, dayName)
          return (date == null || date >= live.today) && mayChange(weekNumber, dayName)
        }
        // NOWHERE LEFT FOR IT (the testing week trained or behind him): no rebuild, nothing written, not tried again.
        if (!live.mesocycle.some(w => w.days.some(d => (d.exercises.length > 0) && dayAhead(w.week_number, d.day)))) {
          rememberSafetyChecked(live.profile.id, v, live.planCreatedAt)
          return null
        }
        // (Worked out the way his plan was made: a safety fix never brings a new kind of plan with it.)
        const built = await build(live, context, seedFor(live.profile.id, live.today), false)
        if ('error' in built) return null
        // EACH VERSION CARRIES ITS OWN PART, the newest first, every one only ever lighter, and only those that moved something are said.
        let weeks = live.mesocycle
        // (A row 9 has priced is settled: 6 would take one he had lifted down again.)
        let settled: ReadonlySet<Exercise> | undefined
        const said: string[] = [], touched = new Map<string, { weekNumber: number; dayName: string }>()
        for (const r of [...reach].reverse()) {
          const inReach = (weekNumber: number, dayName: string) => dayAhead(weekNumber, dayName, r.weeks === 'all')
          const one = r.only === 'repriced' ? carryRepriced(weeks, built.next, inReach, live.profile) : carryPrescription(weeks, built.next, inReach, r.setsAndReps, settled)
          if (one.changed.length === 0) continue
          weeks = one.weeks
          if ('rows' in one) settled = one.rows as ReadonlySet<Exercise>
          for (const c of one.changed) touched.set(`${c.weekNumber}|${c.dayName}`, c)
          said.unshift('kinds' in one ? repricedLine(one.kinds as Set<RepricedKind>) : r.line)
        }
        const carried = { weeks, changed: weeks.flatMap(w => w.days.flatMap(d => touched.get(`${w.week_number}|${d.day}`) ?? [])) }
        if (carried.changed.length === 0) { rememberSafetyChecked(live.profile.id, v, live.planCreatedAt); return null }
        await live.save(carried.weeks, true)
        rememberSafetyChecked(live.profile.id, v, live.planCreatedAt)
        live.memory.trial = undefined
        // THE LINE NAMES THE FIX (his ruling 21 Dec 2026, "Name the fix"): each version's own sentence.
        const text = said.join(' ')
        live.memory.landing = {
          previous: live.mesocycle,
          after: fingerprintWeeks(carried.weeks),
          weeks: carried.weeks.filter(w => w.week_number >= live.liveWeek).map(w => w.week_number),
          changedDays: carried.changed,
          text,
          at: now(),
          safety: v,
        }
        live.show(carried.weeks)
        return { ok: true, text }
      } catch (err) {
        console.error('Applying a safety fix to the plan failed (asked again on the next open):', err)
        return null
      }
    },
    async plan() {
      const blocked = gate()
      if (blocked) return blocked
      const key = trialKey(live)
      if (live.memory.trial?.key === key) return live.memory.trial.result
      try {
        const context = await live.loadContext()
        if (context.readFailed) return { kind: 'error', text: PLAN_UPDATE_WORDS.couldNotCheck }
        // UP TO DATE BY VERSION: the older days must be ones the update may change (not trained, not owed).
        if (!planIsOlder(live.mesocycle, ahead, changeable(context), latestVersionFor(live.profile))) {
          const r: PlanUpdateTrial = { kind: 'up_to_date', text: PLAN_UPDATE_WORDS.upToDate }
          live.memory.trial = { key, result: r }
          return r
        }
        const seedKey = seedFor(live.profile.id, live.today)
        const built = await build(live, context, seedKey)
        if ('error' in built) return built.error === 'no_weeks' ? { kind: 'no_weeks', text: PLAN_UPDATE_WORDS.noWeeksLeft } : { kind: 'error', text: PLAN_UPDATE_WORDS.failed }
        // NOTHING HE WOULD SEE CHANGES (the lead's ruling, 11 Dec 2026): no card that does nothing. The days ahead are
        // marked current quietly (bookkeeping, not a change to his plan), so the trial does not run again every day.
        // (Nor one where the sheet turns out not to write his week, and the old generator has nothing newer for him either.)
        if (built.lines.length === 0 || (!built.sheet && !planIsOlder(live.mesocycle, ahead, changeable(context), OLD_GENERATOR_VERSION))) {
          const his = stampEngineVersion(live.mesocycle, { liveWeek: live.liveWeek, planCreatedAt: live.planCreatedAt, today: live.today }, undefined, PLAN_ENGINE_VERSION)
          const r: PlanUpdateTrial = { kind: 'up_to_date', text: PLAN_UPDATE_WORDS.upToDate }
          live.memory.trial = { key, result: r }
          try { await live.save(his, true); live.show(his) } catch (err) { console.error('Marking the plan current did not save (it is asked again tomorrow):', err) }
          return r
        }
        const r: PlanUpdateTrial = {
          kind: 'offer', seedKey, fromWeek: live.liveWeek, fromDate: live.today,
          lead: PLAN_UPDATE_WORDS.lead, why: PLAN_UPDATE_WORDS.why,
          position: PLAN_UPDATE_WORDS.position(live.liveWeek, live.mesocycle.length),
          summary: built.summary,
          counts: built.counts,
          lines: built.lines,
          stays: PLAN_UPDATE_WORDS.stays,
        }
        live.memory.trial = { key, result: r }
        return r
      } catch (err) {
        console.error('Plan update trial failed:', err)
        return { kind: 'error', text: PLAN_UPDATE_WORDS.failed }
      }
    },
    async confirm(seedKey) {
      // A TRIAL FROM ANOTHER DAY IS NOT APPLIED (R6): the plan has moved on under it.
      if (seedDay(seedKey) !== live.today) return { ok: false, stale: true, text: PLAN_UPDATE_WORDS.stale }
      const blocked = gate()
      if (blocked) return { ok: false, text: blocked.text }
      try {
        const context = await live.loadContext()
        if (context.readFailed) return { ok: false, text: PLAN_UPDATE_WORDS.couldNotCheck }
        if (!planIsOlder(live.mesocycle, ahead, changeable(context), latestVersionFor(live.profile))) return { ok: false, text: PLAN_UPDATE_WORDS.upToDate }
        const built = await build(live, context, seedKey)
        if ('error' in built) return { ok: false, text: built.error === 'no_weeks' ? PLAN_UPDATE_WORDS.noWeeksLeft : PLAN_UPDATE_WORDS.failed }
        try {
          await live.save(built.next)
        } catch (err) {
          console.error('Saving the updated plan failed:', err)
          return { ok: false, text: PLAN_UPDATE_WORDS.failed }
        }
        live.memory.landing = {
          previous: live.mesocycle,
          after: fingerprintWeeks(built.next),
          weeks: built.next.filter(w => w.week_number >= live.liveWeek).map(w => w.week_number),
          changedDays: built.changed,
          text: PLAN_UPDATE_WORDS.applied,
          at: now(),
        }
        live.memory.trial = undefined
        live.show(built.next)
        return { ok: true, text: PLAN_UPDATE_WORDS.applied }
      } catch (err) {
        console.error('Plan update failed:', err)
        return { ok: false, text: PLAN_UPDATE_WORDS.failed }
      }
    },
    canUndo: () => landingStillUndoable(live.memory, now()),
    lastApplied: () => (landingStillUndoable(live.memory, now()) ? live.memory.landing!.text : null),
    async undo() {
      const l = live.memory.landing
      if (!l) return { ok: false, text: "There's no update to undo." }
      if (now() - l.at > 10 * 60 * 1000) return { ok: false, text: 'Undo only lasts 10 minutes, so nothing was changed.' }
      if (!undoStillFits(l.after, live.mesocycle, l.weeks)) return { ok: false, text: "It's been changed again since, so nothing was changed. Undo the newer change first." }
      try {
        const context = await live.loadContext()
        if (context.readFailed) return { ok: false, text: PLAN_UPDATE_WORDS.couldNotCheck }
        if (l.changedDays.some(d => context.isProtected(d.weekNumber, d.dayName))) return { ok: false, text: PLAN_UPDATE_WORDS.trainedSince }
        await live.save(l.previous)
      } catch (err) {
        console.error('Putting the plan back failed:', err)
        return { ok: false, text: "That didn't undo, so nothing was changed. Try again in a moment." }
      }
      live.memory.landing = null
      live.memory.trial = undefined
      // A SAFETY FIX HE UNDID is not applied again on its own; it stays an update he can ask for.
      if (l.safety != null) rememberSafetyUndone(live.profile.id, l.safety)
      live.show(l.previous)
      return { ok: true, text: PLAN_UPDATE_WORDS.undone }
    },
  }
}
