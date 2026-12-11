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

import type { Exercise, MesocycleWeek, WorkoutDay } from './types'
import { rebuildFromCurrentWeek } from './plan-invalidation'
import { describeRebuild } from './rebuild-card'
import { dayLengthParts, isMovementPrepRow } from './session-duration'
import { buildOwedGuard, planDayDate, shortDate, weekdayIndex } from './plan-guard'
import { fingerprintWeeks, undoStillFits } from './offer-still-holds'
import { buildReplacementSlot, isMainLiftSlot, calibrates } from './mesocycle-edit'
import { getConstrainedPool } from './exercise-plan'
import { getExerciseEntry } from './exercise-db'
import { settleWeek } from './settle-week'
import { constraintProfile } from './effective-constraints'
import { patchBlockFromLiftedKg } from './beat-target-offer'
import {
  PLAN_ENGINE_VERSION, inTestingWeek, landingStillUndoable, planIsOlder, stampEngineVersion,
  type PlanAhead, type PlanUpdateController, type PlanUpdateLive,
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
  sameLifts: 'Your main lifts and your other exercises stay as your plan has them, block by block, wherever the new sessions have room for them.',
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
      /** What changes, read off the trial. */
      lines: string[]
      stays: string
    }

export type PlanUpdateOutcome = { ok: true; text: string } | { ok: false; text: string; stale?: boolean }

const plural = (n: number, one: string) => `${n} ${one}${n === 1 ? '' : 's'}`
const lower = (s: string) => s.toLowerCase()

/** A day as he sees it: the version stamp is bookkeeping, never a change. */
const seen = (d: WorkoutDay | undefined | null): string => {
  if (!d) return 'null'
  const { engine_version: _v, ...rest } = d
  return JSON.stringify(rest)
}
const withoutStamps = (weeks: MesocycleWeek[]): MesocycleWeek[] =>
  weeks.map(w => ({ ...w, days: w.days.map(d => { const { engine_version: _v, ...rest } = d; return rest }) }))

// ---------------------------------------------------------------------------
// THE CARD'S DAY LINES: the shape, and every activity change (R4).
// ---------------------------------------------------------------------------

interface DayShape { exercises: number; sets: number[]; warmupMin: number; minutes: number }

function shapeOf(day: WorkoutDay | undefined): DayShape | null {
  if (!day || day.exercises.length === 0) return null
  const working = day.exercises.filter(e => !isMovementPrepRow(e))
  return {
    exercises: working.length,
    sets: working.map(e => e.sets),
    warmupMin: Math.round((day.warmup?.total_seconds ?? 0) / 60),
    minutes: dayLengthParts(day).workMinutes,
  }
}

function setsPhrase(sets: number[]): string {
  if (sets.length === 0) return ''
  const lo = Math.min(...sets)
  const hi = Math.max(...sets)
  return lo === hi ? `${plural(lo, 'set')} each` : `${lo}-${hi} sets each`
}

const activityOf = (d: WorkoutDay | undefined): string | null => {
  if (!d) return null
  if (d.plannedActivity) return `${d.plannedActivity.activity}, ${d.plannedActivity.duration} min`
  return null
}
const cardioOf = (d: WorkoutDay | undefined): string | null => {
  const c = d?.recommendedCardio
  return c && !c.is_filler ? `${c.activity}, ${c.duration} min` : null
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
    if (!a && aAct && (b || bAct !== aAct)) parts.push(`becomes a cardio day (${aAct})${bAct ? `, was ${bAct}` : ''}`)
    else if (!a && !aAct && (b || bAct)) parts.push(`becomes a rest day${bAct ? ` (the ${bAct} session is removed)` : ''}`)
    else if (a && !b) parts.push(`a new session, ${plural(a.exercises, 'exercise')}, ${setsPhrase(a.sets)}`)
    else if (a && b) {
      parts.push(a.exercises === b.exercises ? `${plural(a.exercises, 'exercise')}, ${setsPhrase(a.sets)}` : `${plural(b.exercises, 'exercise')} to ${a.exercises}, ${setsPhrase(a.sets)}`)
      if (a.warmupMin !== b.warmupMin && (a.warmupMin > 0 || b.warmupMin > 0)) parts.push(`warm-up ${b.warmupMin} to ${a.warmupMin} min`)
      if (a.minutes !== b.minutes) parts.push(`about ${b.minutes} to ${a.minutes} min`)
    }
    const bC = cardioOf(bDay)
    const aC = cardioOf(aDay)
    if (bC && !aC) parts.push(`the cardio (${bC}) is removed`)
    else if (aC && !bC) parts.push(`adds cardio (${aC})`)
    else if (aC && bC && aC !== bC) parts.push(`cardio ${bC} to ${aC}`)
    if (parts.length === 0) parts.push('new exercises')
    lines.push(`${when}: ${parts.join('; ')}`)
  }
  return lines.length > 0 ? [`Week ${first.week_number}, day by day: ${lines.join('. ')}.`] : []
}

// ---------------------------------------------------------------------------
// SAME LIFTS (R2, his 16 Nov ruling). The road builds the new shape; this puts his lifts back into it.
// ---------------------------------------------------------------------------

interface LiftNote { week: number; day: string; name: string; replaces?: string }

/** The top of a rep range ("6-8" -> 8, "10" -> 10), or null for a hold or anything not a count. */
const repsTop = (reps: string | undefined): number | null => {
  const nums = (reps ?? '').match(/\d+/g)
  return nums && !/s\b|sec|min/i.test(reps ?? '') ? Number(nums[nums.length - 1]) : null
}

/**
 * HIS MAIN LIFT'S WEIGHT, AT THE NEW REPS (the lead's ruling, 11 Dec 2026: the main lift's weights continue from his log
 * and earned plan weights; the new shape never lowers them). The same reps: his weight. Other reps: the same effort,
 * converted through an estimated max (Epley), so 100 kg x 5 does not become 100 kg x 8. Null when it cannot be said.
 */
export function earnedMainKg(his: { suggested_load_kg?: number | null; reps?: string }, newReps: string | undefined): number | null {
  if (his.suggested_load_kg == null || his.suggested_load_kg <= 0) return null
  if ((his.reps ?? '') === (newReps ?? '')) return his.suggested_load_kg
  const from = repsTop(his.reps)
  const to = repsTop(newReps)
  if (from == null || to == null) return null
  return (his.suggested_load_kg * (1 + from / 30)) / (1 + to / 30)
}

/** The day of his plan this fresh day stands for: the same focus in the same week (a session may move), else the same weekday. */
function hisDay(original: MesocycleWeek, fresh: WorkoutDay): WorkoutDay | undefined {
  const sameName = original.days.find(d => d.day === fresh.day)
  if (sameName && lower(sameName.focus) === lower(fresh.focus)) return sameName
  return original.days.find(d => d.exercises.length > 0 && lower(d.focus) === lower(fresh.focus)) ?? sameName
}

/**
 * The same session: the same exercises, total working sets within one, the warm-up within a minute and the length within
 * three. A rebuild draws its warm-up drill and its set split again from a fresh seed; neither is a new version of the
 * session, and a change that is only that must not reshuffle his day (the lead's "no card that does nothing").
 */
function sameSession(a: WorkoutDay, b: WorkoutDay): boolean {
  const working = (d: WorkoutDay) => d.exercises.filter(e => !isMovementPrepRow(e))
  const key = (d: WorkoutDay) => working(d).map(e => lower(e.name)).sort().join('|')
  const sets = (d: WorkoutDay) => working(d).reduce((n, e) => n + e.sets, 0)
  const sa = shapeOf(a)
  const sb = shapeOf(b)
  return key(a) === key(b) && Math.abs(sets(a) - sets(b)) <= 1 && !!sa && !!sb
    && Math.abs(sa.warmupMin - sb.warmupMin) <= 1 && Math.abs(sa.minutes - sb.minutes) <= 3
    && JSON.stringify(a.plannedActivity ?? null) === JSON.stringify(b.plannedActivity ?? null)
    && JSON.stringify(a.recommendedCardio ?? null) === JSON.stringify(b.recommendedCardio ?? null)
}

/** His main lift in this week never comes back lighter than he had earned (never a deload: the generator sets those). */
function floorMainLift(w: MesocycleWeek, dayName: string, i: number, his: Exercise, profile: PlanUpdateLive['profile']): MesocycleWeek {
  if (w.is_deload) return w
  const slot = w.days.find(d => d.day === dayName)?.exercises[i]
  if (!slot) return w
  const floor = earnedMainKg(his, slot.reps)
  if (floor == null || (slot.suggested_load_kg != null && slot.suggested_load_kg >= floor)) return w
  const r = patchBlockFromLiftedKg([w], profile, { blockNumber: w.block_number ?? 1, dayName, exIndex: i, exerciseName: slot.name, liftedKg: floor, fromWeekInBlock: w.week_in_block ?? 1 })
  return r.patched ? r.next[0] : w
}

async function keepHisLifts(
  plan: MesocycleWeek[],
  next: MesocycleWeek[],
  regenerated: (weekNumber: number, dayName: string) => boolean,
  live: PlanUpdateLive,
  profileFor: (weekNumber: number) => PlanUpdateLive['profile'],
): Promise<{ weeks: MesocycleWeek[]; arrived: LiftNote[] }> {
  const liveBlock = plan.find(w => w.week_number === live.liveWeek)?.block_number ?? null
  const banned = new Set(live.exclusions.map(lower))
  const planCalibrates = calibrates(plan)
  const arrived: LiftNote[] = []
  const out: MesocycleWeek[] = []
  // STILL HIS TO DO: the pool every plan is built from (kit, injuries, skill, bans; style relaxed, as the swap list
  // does), for the profile that week is built against. His lift was right for him; this asks whether it still is.
  const pools = new Map<PlanUpdateLive['profile'], Set<string>>()
  const stillSuits = (profile: PlanUpdateLive['profile'], name: string) => {
    let pool = pools.get(profile)
    if (!pool) { pool = new Set(getConstrainedPool(profile, live.exclusions, { skipStyle: true }).map(e => lower(e.name))); pools.set(profile, pool) }
    return pool.has(lower(name))
  }
  for (const week of next) {
    const original = plan.find(w => w.week_number === week.week_number)
    if (!original || week.week_number < live.liveWeek) { out.push(week); continue }
    // EVERY WEEK KEEPS HIS PLAN'S OWN ROTATION: his saved plan already holds each block's accessories (they change at a
    // new block, his 16 Nov ruling), so each week takes his lifts for THAT week. Only the shape is new.
    const thisBlock = liveBlock != null
    const profile = profileFor(week.week_number)
    let w = week
    const touched = new Set<string>()
    for (const day of week.days) {
      if (!regenerated(week.week_number, day.day) || day.exercises.length === 0) continue
      const his = hisDay(original, day)
      if (!his || his.exercises.length === 0) continue
      const used = new Set<string>()
      for (let i = 0; i < day.exercises.length; i++) {
        const current = w.days.find(d => d.day === day.day)!
        const slot = current.exercises[i]
        if (isMovementPrepRow(slot)) continue
        const main = isMainLiftSlot(slot)
        if (!main && !thisBlock) continue
        // His lift for this slot: his main lift for the main slot; otherwise the first of his not yet placed with the
        // same movement, then the same tier. A slot already holding one of his keeps it.
        const mine = his.exercises.filter(e => !isMovementPrepRow(e) && !used.has(lower(e.name)) && isMainLiftSlot(e) === main)
        const already = mine.find(e => lower(e.name) === lower(slot.name))
        const pick = already
          ?? (main ? mine[0] : mine.find(e => e.movement_pattern && e.movement_pattern === slot.movement_pattern) ?? mine.find(e => e.tier && e.tier === slot.tier))
        if (!pick) { if (thisBlock && !main && !his.exercises.some(e => lower(e.name) === lower(slot.name))) arrived.push({ week: week.week_number, day: day.day, name: slot.name }); continue }
        used.add(lower(pick.name))
        if (lower(pick.name) === lower(slot.name)) {
          if (main) w = floorMainLift(w, day.day, i, pick, profile)
          continue
        }
        const entry = getExerciseEntry(pick.name)
        const allowed = entry && !banned.has(lower(pick.name)) && stillSuits(profile, pick.name)
        if (!allowed || !entry) {
          // Banned, or no longer right for him (an injury, his kit): the new one stays, and the card says it is new.
          if (thisBlock || main) arrived.push({ week: week.week_number, day: day.day, name: slot.name, replaces: pick.name })
          continue
        }
        const built = await buildReplacementSlot(slot, entry, profile, w, main, planCalibrates)
        const replaced: Exercise = { ...built, ...(pick.swapped_for ? { swapped_for: pick.swapped_for } : {}) }
        w = { ...w, days: w.days.map(d => (d.day === day.day ? { ...d, exercises: d.exercises.map((e, j) => (j === i ? replaced : e)) } : d)) }
        // A WEIGHT THE PLAN HAD MOVED UP TO comes with the lift, at the same reps and never into a deload (as the road
        // carries one for a lift it kept by name).
        if (!w.is_deload && pick.suggested_load_kg != null && pick.reps === replaced.reps && replaced.suggested_load_kg != null && pick.suggested_load_kg > replaced.suggested_load_kg) {
          const r = patchBlockFromLiftedKg([w], profile, { blockNumber: w.block_number ?? 1, dayName: day.day, exIndex: i, exerciseName: replaced.name, liftedKg: pick.suggested_load_kg, fromWeekInBlock: w.week_in_block ?? 1 })
          if (r.patched) w = r.next[0]
        }
        if (main) w = floorMainLift(w, day.day, i, pick, profile)
        touched.add(day.day)
      }
    }
    for (const dayName of touched) w = settleWeek(w, dayName, profileFor(week.week_number)).week
    // The tail works on the whole week: a day the road kept is put back exactly as it was. AND A DAY WHOSE SHAPE DID NOT
    // CHANGE, holding his exercises, is HIS DAY exactly (his reps, weights and order): a new version that changes nothing
    // about a session must not reshuffle it.
    w = { ...w, days: w.days.map(d => {
      if (!regenerated(week.week_number, d.day)) return week.days.find(x => x.day === d.day) ?? d
      const his = hisDay(original, d)
      return his && his.day === d.day && sameSession(his, d) ? { ...his, engine_version: d.engine_version } : d
    }) }
    out.push(w)
  }
  return { weeks: out, arrived }
}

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
}

async function build(live: PlanUpdateLive, context: Awaited<ReturnType<PlanUpdateLive['loadContext']>>, seedKey: string): Promise<Built | { error: 'no_weeks' | 'failed' }> {
  const plan = live.mesocycle
  if (!plan.some(w => w.week_number >= live.liveWeek)) return { error: 'no_weeks' }
  const result = await rebuildFromCurrentWeek(live.profile, live.exclusions, plan, live.liveWeek, context, { fromDate: live.today, seedKey, pickFreshWeek: matchDeload })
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
      if (placedByHim(was)) return was!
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
  // profile with that area flagged (the profile the road built those weeks against).
  const cautious = constraintProfile(live.profile, context.constraints)
  const eased = (weekNumber: number) => cautious !== live.profile && !!context.constrainedUntil
    && (next.find(w => w.week_number === weekNumber)?.days ?? []).some(d => { const dt = planDayDate(live.planCreatedAt, weekNumber, d.day); return !!dt && dt >= live.today && dt <= context.constrainedUntil! })
  const { weeks, arrived } = await keepHisLifts(plan, next, regenerated, live, w => (eased(w) ? cautious : live.profile))
  next = stampEngineVersion(weeks, ahead, regenerated)

  const changed: Built['changed'] = []
  for (const w of next) {
    const b = plan.find(x => x.week_number === w.week_number)
    for (const name of new Set([...(b?.days ?? []).map(d => d.day), ...w.days.map(d => d.day)])) {
      if (seen(b?.days.find(d => d.day === name)) !== seen(w.days.find(d => d.day === name))) changed.push({ weekNumber: w.week_number, dayName: name })
    }
  }

  const start = { fromWeek: live.liveWeek, fromDate: live.today, said: 'from today' }
  const general = describeRebuild(plan, withoutStamps(next), { start, planCreatedAt: live.planCreatedAt, moves: context.calendar.moves, today: live.today })
  const shape = describeShapeChanges(plan, next, live.planCreatedAt)
  // describeRebuild's week line stays where it says what the shape line does not: a day whose session changed.
  const weekLine = general.find(l => /^Week \d+: /.test(l))
  const focusMoves = weekLine ? weekLine.replace(/^Week \d+: /, '').replace(/\.$/, '').split('; ').filter(s => /\(was /.test(s)) : []
  const firstArrivals = arrived.filter((a, i) => arrived.findIndex(x => x.name === a.name && x.day === a.day) === i)
  const lines = [
    ...(general[0] ? [general[0]] : []),
    ...shape,
    ...(focusMoves.length > 0 ? [`Sessions that move: ${focusMoves.join('; ')}.`] : []),
    PLAN_UPDATE_WORDS.sameLifts,
    ...(firstArrivals.length > 0 ? [`New, where none of yours fits: ${firstArrivals.slice(0, 4).map(a => `${a.name} on ${a.day.slice(0, 3)}${a.replaces ? ` (${a.replaces} no longer suits you)` : ''}`).join('; ')}${firstArrivals.length > 4 ? ` and ${firstArrivals.length - 4} more` : ''}.`] : []),
    ...general.slice(1).filter(l => !/^Week \d+: /.test(l) && !/^New in your plan: /.test(l) && !/^Leaves your plan: /.test(l)),
  ]
  return { next, changed, lines: changed.length > 0 ? lines : [] }
}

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
    if (!planIsOlder(live.mesocycle, ahead)) return { kind: 'up_to_date', text: PLAN_UPDATE_WORDS.upToDate }
    return null
  }
  // A day the update may change: not trained, not a session moved and still owed (the road's own two guards).
  const changeable = (context: Awaited<ReturnType<PlanUpdateLive['loadContext']>>) => {
    const owed = buildOwedGuard(live.mesocycle, context.calendar)
    return (weekNumber: number, dayName: string) => !context.isProtected(weekNumber, dayName) && !owed(weekNumber, dayName)
  }

  return {
    outdated: gate() === null,
    async plan() {
      const blocked = gate()
      if (blocked) return blocked
      const key = trialKey(live)
      if (live.memory.trial?.key === key) return live.memory.trial.result
      try {
        const context = await live.loadContext()
        if (context.readFailed) return { kind: 'error', text: PLAN_UPDATE_WORDS.couldNotCheck }
        // UP TO DATE BY VERSION: the older days must be ones the update may change (not trained, not owed).
        if (!planIsOlder(live.mesocycle, ahead, changeable(context))) {
          const r: PlanUpdateTrial = { kind: 'up_to_date', text: PLAN_UPDATE_WORDS.upToDate }
          live.memory.trial = { key, result: r }
          return r
        }
        const seedKey = seedFor(live.profile.id, live.today)
        const built = await build(live, context, seedKey)
        if ('error' in built) return built.error === 'no_weeks' ? { kind: 'no_weeks', text: PLAN_UPDATE_WORDS.noWeeksLeft } : { kind: 'error', text: PLAN_UPDATE_WORDS.failed }
        // NOTHING HE WOULD SEE CHANGES (the lead's ruling, 11 Dec 2026): no card that does nothing. The days ahead are
        // marked current quietly (bookkeeping, not a change to his plan), so the trial does not run again every day.
        if (built.lines.length === 0) {
          const r: PlanUpdateTrial = { kind: 'up_to_date', text: PLAN_UPDATE_WORDS.upToDate }
          live.memory.trial = { key, result: r }
          try { await live.save(built.next); live.show(built.next) } catch (err) { console.error('Marking the plan current did not save (it is asked again tomorrow):', err) }
          return r
        }
        const r: PlanUpdateTrial = {
          kind: 'offer', seedKey, fromWeek: live.liveWeek, fromDate: live.today,
          lead: PLAN_UPDATE_WORDS.lead, why: PLAN_UPDATE_WORDS.why,
          position: PLAN_UPDATE_WORDS.position(live.liveWeek, live.mesocycle.length),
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
        if (!planIsOlder(live.mesocycle, ahead, changeable(context))) return { ok: false, text: PLAN_UPDATE_WORDS.upToDate }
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
      live.show(l.previous)
      return { ok: true, text: PLAN_UPDATE_WORDS.undone }
    },
  }
}
