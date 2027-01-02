// ---------------------------------------------------------------------------
// Pure substitution logic for time-bounded plan adaptations (injury +
// equipment/travel) — no I/O, mirrors mesocycle-edit.ts's own contract
// exactly and reuses its helpers (clearOrphanedSupersetLabels,
// applyReplacement, recomputeLoad, getReplacementCandidates, isMainLiftSlot)
// rather than re-deriving any of them. Bounded by an explicit list of PLAN
// DAYS worked out from dates (plan-guard.ts), never a week range: a week was
// the smallest thing this could address until 9 Oct 2026, which is how a
// 14-day change rewrote four days already trained and missed its last three.
// ---------------------------------------------------------------------------

import { sheetChoices, sheetPick, sheetPlan, withPairsBack } from './blueprint-edit'
import { fromHim, lowerTo } from './no-rise-on-rebuild'
import { setDumbbellRack } from './dumbbell-rack'
import { BLUEPRINTS_IN_BUILD, fromSource, planSource } from './plan-source'
import { gpHoldState, waitsForGp } from './gp-hold'
import { isHeldWeek, walksOnly } from './gp-walks'
import { withinHardDayBudget } from './hard-days'
import { latePregnancyHold, holdLatePregnancyWeeks, type LatePregnancyHold } from './late-pregnancy-hold'
import { REBUILD_READ_FAILED } from './rebuild-guards'
import { runningStartWeek } from './running'
import { withTrainingBase } from './training-base'
import type { MesocycleWeek, Exercise, UserProfile, EquipmentAccess, WorkoutDay } from './types'
import type { PlanAdaptationRow } from './plan-adaptations-store'
import { getExerciseEntry, isContraindicatedFor, dayLiftPatterns } from './exercise-db'
import { capWrittenDays, reconcilePerSetLoads, sessionSetCap, getFlaggedJoints, soreBackTrunkOut, isEquipmentAllowed, isLegPattern, isLegDay, mapTier, withCompoundPlaced, withLaterCompoundsPlaced } from './exercise-plan'
import {
  healthDoseOnWeek,
  pickAutomaticReplacement,
  pickDaysOwnWork,
  buildReplacementSlot,
  calibrates,
  clearOrphanedSupersetLabels,
  isMainLiftSlot,
  getReplacementCandidates,
  type AutomaticPick,
} from './mesocycle-edit'
import { forWeek } from './edit-week'
import { settleWeek, settleWeekTypes, settlePlanTypes } from './settle-week'
import { openingRuledOut } from './warmup'
import {
  comparePlanDays, planWeeksOnDate, weekdayIndex, NOTHING_TRAINED, planDayDate,
  type DayGuard, type PlanCalendar, type PlanDayOnDate, type PlanDayRef,
  buildOwedGuard,
} from './plan-guard'
import { addDays } from './session-move'
import { constraintProfile, NO_ACTIVE_ADAPTATIONS, type EffectiveConstraints } from './effective-constraints'
import { travelProfile } from './kit-list'
import { canonical } from './canonical'

/**
 * WHAT EVERY PATH THAT REPLACES DAYS OF A LIVE PLAN MUST KNOW, and is not
 * allowed to run without: which days have already been trained, what the
 * person is temporarily working around, and what today is.
 *
 * REQUIRED on purpose, never defaulted. Until 9 Oct 2026 an adaptation and
 * every rebuild offer took week numbers and nothing else, so each of them
 * rewrote the days of the current week the person had already trained, and
 * none of them knew another adaptation was running. A parameter that can be
 * left out is how that happens again; the compiler now refuses the call.
 * Loaded by `loadPlanEditContext` (plan-edit-context.ts).
 */
export interface PlanEditContext {
  /** True for a plan row already trained. Nothing rewrites one. */
  isProtected: DayGuard
  /** Temporary injuries and kit laid over the profile when a pool is built. */
  constraints: EffectiveConstraints
  /** Today on the app's clock, the plan's start, and any moved sessions. */
  calendar: PlanCalendar
  /** The day the last active temporary change (injury or kit) ends (YYYY-MM-DD), or null. */
  constrainedUntil: string | null
  /**
   * The first date a rebuild may change (YYYY-MM-DD) — "from next week" (run 5, H28, 11 Oct 2026). Every row
   * before it is left as it is, trained or not. Absent: from today.
   */
  fromDate?: string
  /**
   * HIS EARNED WEIGHTS MAY CARRY (the lead's ruling K1, 11 Dec 2026): true only for a rebuild whose cause is not about
   * load (a change of days or session length, the plan update). Absent: the fresh rebuild's weights, the safe side.
   */
  loadCarries?: boolean
  /** "Update my plan" (plan-update.ts): made by the app's generator of today, not the one the saved plan came from. */
  latest?: boolean
  /** A read this context rests on failed (plan-edit-context.ts). Every rebuild road refuses on it (R3). */
  readFailed?: boolean
  /** Weeks of the last six with training or cardio logged (training-base.ts). Absent is not known: no base. */
  trainingBaseWeeks?: number
  /** This context read again, as things stand now (plan-edit-context.ts). Absent on one a test made. */
  again?: (profile: UserProfile, mesocycle: MesocycleWeek[]) => Promise<PlanEditContext & { adaptations?: PlanAdaptationRow[] }>
}
/** For an app write that is worked out some time after its context was read: what is trained, moved and eased off NOW. */
export const contextNow = async <C extends Pick<PlanEditContext, 'again'>>(context: C, profile: UserProfile, mesocycle: MesocycleWeek[]): Promise<C> =>
  (context.again ? { ...context, ...await context.again(profile, mesocycle) } : context)

/**
 * For gates, and for a plan nobody has trained on. A live plan loads the real
 * one; `test:adaptations-respect-trained` fails if `src/` names this outside
 * this file.
 */
export function untrainedPlanContext(calendar: PlanCalendar): PlanEditContext {
  return { isProtected: NOTHING_TRAINED, constraints: NO_ACTIVE_ADAPTATIONS, calendar, constrainedUntil: null }
}

export interface TouchedSlot {
  weekNumber: number
  dayName: string
  /** Where the slot sat in the session before the change. */
  position: number
  before: string
  after: string | null
  /** Why this row is not a like-for-like swap, when it is not. Printed on the card. */
  note?: string
}

/** One day an adaptation changed: exactly what it was, and what was left on it. */
export interface AdaptationDayChange {
  weekNumber: number
  dayName: string
  /** The day as it stood before, whole. */
  was: WorkoutDay
  /** The exercise names the adaptation left on the day, in order. */
  became: string[]
  /** Each slot it changed. Empty when the day was rebuilt whole. */
  slots: { position: number; was: Exercise; became: string | null }[]
  /**
   * EACH FORMAT FIELD AS THE ADAPTATION LEFT IT (P3e item 2): its fingerprint, null where the field was empty. Ending the
   * adaptation puts a format back only into a field still as it was left; one changed since (a lighter session, the
   * readiness check-in, his own edit) is his and stays, or its Undo breaks. Absent on records stored before 16 Dec 2026.
   */
  formatLeft?: { recommendedCardio: string | null; plannedActivity: string | null }
  /**
   * SETS IT TOOK OFF EXERCISES THAT STAYED (27 Dec 2026), as they were and as it left them: ending it gives them back wherever a row still
   * holds what it was left with. Absent on older records, and where nothing changed.
   */
  sets?: { name: string; was: number; left: number }[]
  /** The most sets a day could hold before it, null for no cap: a lower one by the time it ends (a new injury) holds the day it gives back. */
  setCapBefore?: number | null
}

/** A format field's fingerprint: the whole field, keys sorted (canonical.ts), so it reads the same after a jsonb round trip
 *  (P3f: JSON.stringify's key order did not survive one, and every ending then kept the stand-in). */
function formatPrint(field: WorkoutDay['recommendedCardio'] | WorkoutDay['plannedActivity'] | undefined): string | null {
  return field ? canonical(field) : null
}

/** The record's changes, each with its format fields as the FINAL plan holds them (after every pass the road ran), for
 *  the days whose day before held a format. Call on the plan the road saves. */
export function withFormatsLeft(changes: AdaptationDayChange[], after: MesocycleWeek[]): AdaptationDayChange[] {
  return changes.map(c => {
    if (!c.was.recommendedCardio?.format && !c.was.plannedActivity?.format) return c
    const day = after.find(w => w.week_number === c.weekNumber)?.days.find(d => d.day === c.dayName)
    if (!day) return c
    return { ...c, formatLeft: { recommendedCardio: formatPrint(day.recommendedCardio), plannedActivity: formatPrint(day.plannedActivity) } }
  })
}

/**
 * What is stored with an adaptation (`plan_adaptations.pre_image`) so that
 * ending it puts back what IT changed and nothing else. Before 9 Oct 2026 the
 * column held whole weeks, and ending wrote them back over anything the
 * person had done to those weeks since. `revertAdaptationChanges` reads both.
 */
export interface AdaptationRecord {
  version: 2
  /** Every plan row the adaptation covers, with its date. */
  days: PlanDayOnDate[]
  changes: AdaptationDayChange[]
}

export function isAdaptationRecord(value: unknown): value is AdaptationRecord {
  return !!value && !Array.isArray(value) && (value as { version?: unknown }).version === 2
}

export interface SubstitutionResult {
  mesocycle: MesocycleWeek[]
  /** Sorted by week, weekday, then position — the one order the card and the receipt both print. */
  touchedSlots: TouchedSlot[]
  /**
   * Movement patterns that lost a slot with nothing to put in its place — the
   * signal `assessAdaptation` reads to say a rebuild would serve better than
   * a patch. Unchanged in meaning: every dropped slot counts, including an
   * isolation slot left out rather than filled with unrelated work.
   */
  droppedPatterns: string[]
  /** What ending this change would need to put back. */
  changes: AdaptationDayChange[]
}

const ROW_NOTES = {
  off_style: 'Outside your usual style. Nothing in your style fits this slot right now.',
  nearest: 'The closest movement that fits.',
  dropped_isolation: 'Nothing related fits, so this one is left out rather than filled with different work.',
} as const

/**
 * Keeps every day that must not change exactly as it was (the same object),
 * and takes the rest from `next`. Used after anything that works on a whole
 * week, so "protected" is a property of the result and not of each step.
 */
function keepDays(original: MesocycleWeek, next: MesocycleWeek, mayChange: (dayName: string) => boolean): MesocycleWeek {
  const names = [...new Set([...original.days.map(d => d.day), ...next.days.map(d => d.day)])]
    .sort((a, b) => weekdayIndex(a) - weekdayIndex(b))
  const days: WorkoutDay[] = []
  for (const name of names) {
    const before = original.days.find(d => d.day === name)
    const after = next.days.find(d => d.day === name)
    const chosen = mayChange(name) ? after : before
    if (chosen) days.push(chosen)
  }
  return { ...next, days }
}

async function substituteSlots(
  mesocycle: MesocycleWeek[],
  profile: UserProfile,
  targetDays: PlanDayRef[],
  exclusions: string[],
  conflicts: (slot: Exercise) => boolean,
  candidateProfile: UserProfile,
  context: PlanEditContext,
): Promise<SubstitutionResult> {
  // RULE 1, at the one place slots are replaced: a day already trained is not
  // a target, whoever asked.
  const targets = new Set(
    targetDays.filter(d => !context.isProtected(d.weekNumber, d.dayName)).map(d => `${d.weekNumber}|${d.dayName}`),
  )
  const touchedSlots: TouchedSlot[] = []
  const droppedPatterns: string[] = []
  const changes: AdaptationDayChange[] = []
  // From 28 weeks pregnant the weights hold (late-pregnancy-hold.ts): weeks dated from the plan start, the pass at the end.
  const hold = latePregnancyHold(profile, mesocycle, context.calendar.planCreatedAt)

  const weeks = await Promise.all(mesocycle.map(async week => {
    const isTarget = (dayName: string) => targets.has(`${week.week_number}|${dayName}`)
    if (!week.days.some(d => isTarget(d.day))) return week
    // The versions he does by this block, and what her weeks rule out (edit-week.ts).
    const inWeek = forWeek(candidateProfile, week, context.calendar.planCreatedAt)

    // DAYS IN ORDER WITHIN A WEEK, SLOTS IN ORDER WITHIN A DAY. Both orders
    // carry information the next pick reads: a slot must not take a movement
    // already on its day (measured before this was sequential: 28 duplicate
    // placements for a shoulder injury), and a day should not take the
    // substitute the previous leg day just took when a fresh one exists.
    const usedThisWeek = new Set<string>()
    const changedDays: string[] = []
    const days: WorkoutDay[] = []
    for (const day of week.days) {
      if (!isTarget(day.day)) { days.push(day); continue }
      const onDay = new Set(day.exercises.filter(e => !conflicts(e)).map(e => e.name))
      const exercises: (Exercise | null)[] = []
      const slots: AdaptationDayChange['slots'] = []

      for (const [position, slot] of day.exercises.entries()) {
        if (!conflicts(slot)) { exercises.push(slot); continue }
        // A JUMP BLOCK IS NEVER REPLACED (P3b, the lead's review item 2): jumps done or none. One the eased area rules out
        // goes, and the day keeps the rest of its warm-up and lifting.
        if (slot.jump_block) {
          touchedSlots.push({ weekNumber: week.week_number, dayName: day.day, position, before: slot.name, after: null })
          slots.push({ position, was: slot, became: null })
          exercises.push(null)
          continue
        }
        const entry = getExerciseEntry(slot.name)
        if (!entry) { exercises.push(slot); continue }

        // A NON-LEG DAY KEEPS ITS OWN WORK (Ashley, 20 Oct 2026, "Work for that day instead"). A leg movement knocked
        // out of a day whose own work is not legs is replaced by that day's own kind of work, never by another leg
        // move: the knee ease-off had put a Spanish squat and a heavy swing on a shoulders day (live test, 19 Oct). A
        // leg day still gets a knee-friendly leg move through the ordinary pick below.
        // (A place on a day from the session sheet: its own next name, or nothing.)
        const place = sheetPick(slot, day, inWeek, exclusions, new Set([...usedThisWeek, ...week.days.flatMap(d => d.exercises.map(e => e.name))]), onDay)
        const pick: AutomaticPick | null = place !== undefined ? (place && { exercise: place, kind: 'same', note: '' }) : (isLegPattern(entry.movement_pattern) && !isLegDay(day.focus)
          ? pickDaysOwnWork(day.focus, entry, inWeek, exclusions, onDay, usedThisWeek)
          : pickAutomaticReplacement(slot.name, inWeek, exclusions, onDay, usedThisWeek, dayLiftPatterns(day.exercises.map(e => e.name))))
        // (A trunk move that only gives way, never one the joint rules out, stays where nothing replaces it. On the sheet the place is left empty: its twist is a fast one.)
        if (!pick && place === undefined && soreBackTrunkOut(entry, getFlaggedJoints(candidateProfile.injuries ?? [])) && !isContraindicatedFor(entry, getFlaggedJoints(candidateProfile.injuries ?? []))) { exercises.push(slot); continue }
        if (!pick) {
          // Dropping is the honest outcome — a session listing the same lift
          // twice, or a squat where a kickback was, is not an extra exercise.
          const isolation = entry.mechanics_tier === 'tier3_isolation' || entry.movement_pattern.startsWith('isolation_')
          touchedSlots.push({
            weekNumber: week.week_number, dayName: day.day, position, before: slot.name, after: null,
            note: isolation ? ROW_NOTES.dropped_isolation : undefined,
          })
          droppedPatterns.push(slot.movement_pattern ?? entry.movement_pattern)
          slots.push({ position, was: slot, became: null })
          exercises.push(null)
          continue
        }

        onDay.add(pick.exercise.name)
        usedThisWeek.add(pick.exercise.name)
        const replaced = await buildReplacementSlot(slot, pick.exercise, profile, week, isMainLiftSlot(slot), calibrates(mesocycle), undefined, hold)
        touchedSlots.push({
          weekNumber: week.week_number, dayName: day.day, position, before: slot.name, after: pick.exercise.name,
          note: pick.kind === 'off_style' ? ROW_NOTES.off_style
            : pick.kind === 'nearest' ? ROW_NOTES.nearest
            : pick.kind === 'cross' ? (pick.note || undefined)
            : undefined,
        })
        slots.push({ position, was: slot, became: pick.exercise.name })
        exercises.push(replaced)
      }

      if (slots.length === 0) {
        // HIS FORMATS TOO (P3b): a station the eased area rules out (or a jump block the joint now holds back) changes the
        // day even where no lift conflicts. The settle below does the work on the candidate profile.
        const typed = settleWeekTypes({ ...week, days: [day] }, candidateProfile, exclusions).days[0]
        // (...and so does an opening with a jump in it: the settle builds the warm-up again without one.)
        if (typed === day && !openingRuledOut(day, candidateProfile)) { days.push(day); continue }
        changedDays.push(day.day)
        days.push(typed)
        changes.push({ weekNumber: week.week_number, dayName: day.day, was: day, became: [], slots })
        continue
      }
      changedDays.push(day.day)
      // A compound that took an isolation slot goes in with the compounds (withCompoundPlaced; the lead's review S6,
      // 30 Nov 2026). The put-back finds a stand-in by NAME, so moving it changes nothing the put-back reads.
      let kept = clearOrphanedSupersetLabels(exercises.filter((e): e is Exercise => e !== null))
      // (A day from the session sheet keeps its places.)
      for (const sl of slots) if (sl.became && !day.day_type) kept = withCompoundPlaced(kept, kept.findIndex(e => e.name === sl.became), sl.was.name)
      for (const sl of slots) if (sl.became && !day.day_type) kept = withLaterCompoundsPlaced(kept, sl.became, sl.was.name)
      days.push({ ...day, exercises: kept })
      changes.push({ weekNumber: week.week_number, dayName: day.day, was: day, became: [], slots })
    }
    if (changedDays.length === 0) return week

    // THE SHARED TAIL (CLAUDE.md rule 3, "adjustment keeps the bar"): warm-up
    // rebuilt for the exercises now on the day, set hierarchy, one weight per
    // lift. Swap, ban, move and volume changes have ended here since 13 Sep
    // 2026; adaptations did not. Settled against the CANDIDATE profile, so the
    // warm-up it builds respects the area being eased off.
    let settled: MesocycleWeek = { ...week, days }
    for (const dayName of changedDays) settled = settleWeek(settled, dayName, candidateProfile, { mayChange: name => changedDays.includes(name) }).week
    settled = await healthDoseOnWeek(settled, d => changedDays.includes(d), profile, calibrates(mesocycle), hold, mesocycle)
    // ...and its week-level passes are not allowed to reach a day this change
    // was not aimed at: a trained day, or one outside the window.
    const result = keepDays({ ...week, days }, settled, name => changedDays.includes(name))
    for (const change of changes) {
      if (change.weekNumber !== week.week_number) continue
      change.became = result.days.find(d => d.day === change.dayName)?.exercises.map(e => e.name) ?? []
    }
    return result
  }))

  touchedSlots.sort(comparePlanDays)
  changes.sort(comparePlanDays)
  return { mesocycle: holdLatePregnancyWeeks(weeks, profile, hold, context.isProtected), touchedSlots, droppedPatterns, changes }
}

export interface SubstituteForInjuryParams {
  mesocycle: MesocycleWeek[]
  profile: UserProfile
  injuryCode: string
  /** The plan rows to change — from `planDaysInWindow`, never a week range. */
  targetDays: PlanDayRef[]
  exclusions: string[]
  context: PlanEditContext
}

/**
 * For each slot on the given days whose exercise loads a joint flagged by
 * injuryCode, finds a same-constraint-pool replacement that doesn't — the
 * candidate pool is filtered against a LOCAL profile clone with injuryCode
 * added to `injuries` (never written to the real profile, so
 * test:injury-separation's guarantees hold: this function never touches
 * fitness_profiles.injuries), on top of anything else the person is
 * temporarily working around. No candidate -> the slot is dropped rather than
 * leaving the injury-conflicting exercise in place.
 */
export async function substituteForInjury(params: SubstituteForInjuryParams): Promise<SubstitutionResult> {
  const { mesocycle, profile, injuryCode, targetDays, exclusions, context } = params
  setDumbbellRack(profile)
  const flaggedJoints = getFlaggedJoints([injuryCode])
  const base = constraintProfile(profile, context.constraints)
  const candidateProfile: UserProfile = base.injuries.includes(injuryCode) ? base : { ...base, injuries: [...base.injuries, injuryCode] }

  const conflicts = (slot: Exercise): boolean => {
    const entry = getExerciseEntry(slot.name)
    if (!entry) return false
    // Contraindication, not participation — a rehab movement for the injured
    // joint must NOT be substituted away. See exercise-db.ts's three-state tag.
    // ...AND A TWIST OR A HANGING LEG RAISE ON A SORE BACK gives way to a brace while it eases (26 Dec 2026, exercise-plan.ts soreBackTrunkOut).
    return isContraindicatedFor(entry, flaggedJoints) || soreBackTrunkOut(entry, flaggedJoints)
  }

  const eased = await substituteSlots(mesocycle, profile, targetDays, exclusions, conflicts, candidateProfile, context)
  return withinSetCap(eased, base, candidateProfile)
}

const capOf = (p: UserProfile): number | null => sessionSetCap(p, p.training_experience || 'novice')
/**
 * THE DAYS IT WROTE, INSIDE THE SET CAP THE SORE AREA BRINGS (the lead's CSCS ruling, 27 Dec 2026), and the record of every set that went
 * with them, so ending it is the plan's own day again. Only days it changed: a trained or running day never was one.
 */
function withinSetCap(eased: SubstitutionResult, before: UserProfile, candidate: UserProfile): SubstitutionResult {
  const wrote = new Set(eased.changes.map(c => `${c.weekNumber}|${c.dayName}`))
  if (wrote.size === 0) return eased
  const mesocycle = capWrittenDays(eased.mesocycle, candidate, (n, day) => wrote.has(`${n}|${day}`))
  const touchedSlots = [...eased.touchedSlots]
  const changes = eased.changes.map(c => {
    const read = (weeks: MesocycleWeek[]) => weeks.find(w => w.week_number === c.weekNumber)!.days.find(d => d.day === c.dayName)!.exercises
    const now = read(mesocycle), names = now.map(e => e.name), slots = [...c.slots]
    for (const gone of read(eased.mesocycle).filter(e => !names.includes(e.name))) {
      const at = slots.findIndex(s => s.became === gone.name), position = c.was.exercises.findIndex(e => e.name === gone.name)
      if (at >= 0) {
        slots[at] = { ...slots[at], became: null }
        const said = touchedSlots.findIndex(t => t.weekNumber === c.weekNumber && t.dayName === c.dayName && t.after === gone.name)
        if (said >= 0) touchedSlots[said] = { ...touchedSlots[said], after: null, note: undefined }
      } else if (position >= 0) {
        slots.push({ position, was: c.was.exercises[position], became: null })
        touchedSlots.push({ weekNumber: c.weekNumber, dayName: c.dayName, position, before: gone.name, after: null })
      }
    }
    const sets = c.was.exercises.flatMap(w => { const e = now.find(x => x.name === w.name); return e && e.sets !== w.sets ? [{ name: w.name, was: w.sets, left: e.sets }] : [] })
    return { ...c, became: names, slots, ...(sets.length > 0 ? { sets } : {}), setCapBefore: capOf(before) }
  })
  touchedSlots.sort(comparePlanDays)
  return { ...eased, mesocycle, touchedSlots, changes }
}

/**
 * The day's exercises with the sets this change took off given back, each only where the row still holds what it was left with (his own
 * change since stays his).
 */
function withSetsBack(exercises: Exercise[], change: AdaptationDayChange): Exercise[] {
  if (!change.sets?.length) return exercises
  return exercises.map(e => {
    const was = change.sets!.find(s => s.name === e.name)
    if (!was || e.sets !== was.left || e.sets_by_person) return e
    const own = change.was.exercises.find(x => x.name === e.name)
    // (Its set-by-set weights too, where the weight is still the one they were written for.)
    return { ...e, sets: was.was, ...(own?.per_set_load && own.suggested_load_kg === e.suggested_load_kg && own.reps === e.reps ? { per_set_load: own.per_set_load } : {}) }
  })
}

/** A whole-day change (a rebuild) as the record an adaptation stores. */
export function dayChangesBetween(before: MesocycleWeek[], after: MesocycleWeek[]): AdaptationDayChange[] {
  const changes: AdaptationDayChange[] = []
  for (const week of before) {
    const next = after.find(w => w.week_number === week.week_number)
    if (!next || next === week) continue
    for (const day of week.days) {
      const now = next.days.find(d => d.day === day.day)
      if (now === day) continue
      changes.push({ weekNumber: week.week_number, dayName: day.day, was: day, became: now?.exercises.map(e => e.name) ?? [], slots: [] })
    }
  }
  return changes.sort(comparePlanDays)
}

/** What ending an adaptation did, for the caller to save and to say. */
export interface RevertOutcome {
  mesocycle: MesocycleWeek[]
  changedWeeks: number[]
  /** Days put back exactly as they were. */
  restoredDays: number
  /** Days where the person's own later edit was kept. */
  keptEdits: number
  /**
   * WHAT WAS PUT BACK, by name (the lead's #3, 12 Dec 2026): the ending restores IDENTITY, so the caller prices each of
   * these afresh (an ending is not a load-neutral cause, K1); the stored row's old weights, reps and rest never return.
   */
  restored: { weekNumber: number; dayName: string; name: string }[]
  /** Days put back exactly as they were laid out: the caller prices them afresh and leaves their order and warm-up. */
  exact: { weekNumber: number; dayName: string }[]
}

/**
 * RULE 4 — ENDING PUTS BACK WHAT THE ADAPTATION CHANGED, AND ONLY THAT.
 *
 * A day nobody has touched since goes back exactly as it was. On a day the
 * person has edited since, each slot is put back only if it still holds what
 * the adaptation put there; a slot they have swapped, banned or removed keeps
 * their edit. A day already trained is never touched: what was logged was
 * logged against what the day showed.
 *
 * This is the plan's owner question 4, built as its recommended answer (B) and
 * recorded as decided unprompted and reversible.
 *
 * `stored` is either the record (written since 9 Oct 2026) or the whole weeks
 * older rows hold. For the old shape there is no list of what the adaptation
 * changed, so it is worked out: a slot is put back only where the exercise it
 * held is one this adaptation would have removed (`wouldHaveRemoved`), is not
 * already on the day, and is not something the person has since banned.
 */
export function revertAdaptationChanges(
  mesocycle: MesocycleWeek[],
  stored: AdaptationRecord | MesocycleWeek[],
  affectedWeekNumbers: number[],
  isProtected: DayGuard,
  profile: UserProfile,
  wouldHaveRemoved: (slot: Exercise) => boolean,
  exclusions: string[] = [],
  /**
   * HIS HARD STOPS FOR THE WEEK (the lead's #3): a lift is put back only where it passes them for the profile that week
   * is built against (keep-his-lifts.ts hardStops, the other ease-offs still running). Absent: every lift passes (the
   * old shape, for a caller that has no plan context).
   */
  allowed: (weekNumber: number, name: string) => boolean = () => true,
  /**
   * THE PROFILE EACH WEEK IS SETTLED AGAINST (P3g, the lead's review 3a): the one `allowed` reads (the other ease-offs
   * still running), so a restored format's stations are held to the same hard stops as the lifts put back. Absent: `profile`.
   */
  profileFor: (weekNumber: number) => UserProfile = () => profile,
): RevertOutcome {
  const banned = new Set(exclusions.map(e => e.toLowerCase()))
  const changes: AdaptationDayChange[] = isAdaptationRecord(stored)
    ? stored.changes
    : (Array.isArray(stored) ? stored : [])
        .filter(week => affectedWeekNumbers.includes(week.week_number))
        .flatMap(week => week.days.map(day => ({
          weekNumber: week.week_number, dayName: day.day, was: day, became: [] as string[],
          slots: day.exercises
            .map((was, position) => ({ position, was, became: null as string | null }))
            .filter(s => wouldHaveRemoved(s.was)),
        })))
        .filter(c => c.slots.length > 0)
  const legacy = !isAdaptationRecord(stored)

  let restoredDays = 0
  let keptEdits = 0
  const changedWeeks = new Set<number>()
  const restored: RevertOutcome['restored'] = []
  const exact: RevertOutcome['exact'] = []
  const next = mesocycle.map(week => {
    const mine = changes.filter(c => c.weekNumber === week.week_number && !isProtected(c.weekNumber, c.dayName))
    if (mine.length === 0) return week
    let working = week
    const settle: string[] = []
    /** The day given back, inside a set cap that came down while the change ran (another sore area, still there). Never for one it always had. */
    const heldAgain = (change: AdaptationDayChange): void => {
      const now = capOf(profileFor(week.week_number))
      const days = working.days.map(d => (d.day === change.dayName ? { ...d, exercises: d.exercises.map(e => ({ ...e })) } : d))
      reconcilePerSetLoads(days.filter(d => d.day === change.dayName))
      working = { ...working, days }
      if (change.setCapBefore === undefined || now == null || (change.setCapBefore != null && now >= change.setCapBefore)) return
      working = capWrittenDays([working], profileFor(week.week_number), (_, day) => day === change.dayName)[0]
    }
    for (const change of mine) {
      let day = working.days.find(d => d.day === change.dayName)
      if (!day) { keptEdits++; continue }
      // HIS FORMAT COMES BACK TOO (P3d, the lead's re-review item G): a circuit, EMOM or class whose stations the ease-off
      // replaced or reverted goes back to the stations it had, the settle below holding every station to his hard stops
      // as they are now (a station still ruled out is replaced from its ladder again). On a class day (no exercises, no
      // slots) this is the only thing the ending has to put back.
      const formatBack0 = withFormatBack(day, change.was, change.formatLeft)
      if (formatBack0) {
        // A LIGHTER DAY'S UNDO TARGET POINTED AT HIS FORMAT (P3g, the lead's review 3b) is held to his hard stops now, as
        // the week's profile reads them, so the Undo can never write back a station barred since the lighter session.
        const lfNow = formatBack0.lightened_from
        const formatBack: WorkoutDay = lfNow && lfNow !== day.lightened_from
          ? { ...formatBack0, lightened_from: { ...lfNow, planned: settleWeekTypes({ ...working, days: [lfNow.planned] }, profileFor(week.week_number), exclusions).days[0] } }
          : formatBack0
        // Only a field actually put back counts as a restore; a repointed Undo target alone does not (the review's low item).
        const putBack = (['recommendedCardio', 'plannedActivity'] as const).some(k => formatBack[k] !== day![k])
        day = formatBack
        working = { ...working, days: working.days.map(d => (d.day === change.dayName ? formatBack : d)) }
        if (!settle.includes(change.dayName)) settle.push(change.dayName)
        changedWeeks.add(week.week_number)
        if (day.exercises.length === 0) { if (putBack) restoredDays++; continue }
      }
      const names = day.exercises.map(e => e.name)
      // A day nobody edited goes back whole, EXCEPT one whose old version holds something banned since: a knee
      // ease-off swaps the reverse lunge out, she bans the lunge, and putting the old day back whole brought it
      // back (found 3 Nov 2026; the ban guard below sat only on the slot-by-slot path). That day goes slot by
      // slot instead, where a banned slot keeps its stand-in.
      // NEVER THE STORED DAY WHOLE (the lead's #3, 12 Dec 2026): its weights, reps and rest are from before the ease-off,
      // and a ceiling, a hold or a cap set since would be undone. Every day goes slot by slot, his lifts back by name
      // where they pass his hard stops this week, priced afresh by the caller; an untouched day put back in full still
      // counts as restored.
      const untouched = !legacy && names.length === change.became.length && names.every((n, i) => n === change.became[i])
      // A DAY NOBODY TOUCHED SINCE comes back as it was laid out (its exercises, in their order, the warm-up included),
      // by name: a lift still on the day keeps its row as it now stands; one the ease-off took off comes back where it
      // passes his hard stops (priced afresh by the caller); one that does not keeps the row now in its place, if any.
      if (untouched) {
        const current = new Map(day.exercises.map(e => [e.name, e]))
        const out: Exercise[] = []
        let all = true
        const back: string[] = []
        for (const wasEx of change.was.exercises) {
          const still = current.get(wasEx.name)
          if (still) { out.push(still); current.delete(wasEx.name); continue }
          // What the ease-off put in its place, if anything.
          const standInName = change.slots.find(sl => sl.was.name === wasEx.name)?.became ?? null
          const standIn = standInName ? current.get(standInName) : undefined
          if (!banned.has(wasEx.name.toLowerCase()) && allowed(week.week_number, wasEx.name)) {
            out.push(wasEx); back.push(wasEx.name)
            if (standIn) current.delete(standInName!)
            continue
          }
          all = false
          if (standIn) { out.push(standIn); current.delete(standInName!) }
        }
        // What the ease-off ADDED (a rehab drill, a stand-in it did not record per slot) goes once every lift of his is back:
        // the day is then his day again. While one of his is still ruled out, they stay with it, and the day is settled.
        if (!all) for (const left of current.values()) out.push(left)
        const whole = withSetsBack(out, change)
        if (back.length === 0 && all && whole.every((e, i) => e === out[i])) continue
        working = { ...working, days: working.days.map(d => (d.day === change.dayName ? { ...d, exercises: clearOrphanedSupersetLabels(withPairsBack(whole, change.was)) } : d)) }
        heldAgain(change)
        for (const name of back) restored.push({ weekNumber: week.week_number, dayName: change.dayName, name })
        changedWeeks.add(week.week_number)
        if (all) { restoredDays++; exact.push({ weekNumber: week.week_number, dayName: change.dayName }) }
        else { keptEdits++; settle.push(change.dayName) }
        continue
      }
      if (change.slots.length === 0) { keptEdits++; continue }
      const exercises = withSetsBack([...day.exercises], change), setsBack = exercises.some((e, i) => e !== day!.exercises[i])
      let put = 0
      for (const slot of change.slots) {
        if (exercises.some(e => e.name === slot.was.name)) continue
        if (banned.has(slot.was.name.toLowerCase())) continue
        if (!allowed(week.week_number, slot.was.name)) continue
        if (legacy) {
          // No record of what replaced it. Put it back in its old place only
          // when that place now holds something that was not there before.
          const before = new Set(change.was.exercises.map(e => e.name))
          const at = exercises[slot.position]
          if (at && !before.has(at.name)) { exercises[slot.position] = slot.was; put++ }
          else if (!at || exercises.length < change.was.exercises.length) { exercises.splice(Math.min(slot.position, exercises.length), 0, slot.was); put++ }
          continue
        }
        if (slot.became === null) {
          exercises.splice(Math.min(slot.position, exercises.length), 0, slot.was)
          put++
          continue
        }
        const at = exercises.findIndex(e => e.name === slot.became)
        if (at !== -1) { exercises[at] = slot.was; put++ }
      }
      if (put < change.slots.length) keptEdits++
      if (put === 0 && !setsBack) continue
      for (const slot of change.slots) if (exercises.includes(slot.was)) restored.push({ weekNumber: week.week_number, dayName: change.dayName, name: slot.was.name })
      working = { ...working, days: working.days.map(d => (d.day === change.dayName ? { ...d, exercises: clearOrphanedSupersetLabels(withPairsBack(exercises, change.was)) } : d)) }
      heldAgain(change)
      settle.push(change.dayName)
      changedWeeks.add(week.week_number)
    }
    if (settle.length === 0) return working
    let settled = working
    for (const dayName of settle) settled = settleWeek(settled, dayName, profileFor(week.week_number), { exclusions, mayChange: name => settle.includes(name) }).week
    return keepDays(working, settled, name => settle.includes(name))
  })
  return { mesocycle: next, changedWeeks: [...changedWeeks].sort((a, b) => a - b), restoredDays, keptEdits, restored, exact }
}

/**
 * The day with the format it had before the adaptation (recommendedCardio and plannedActivity), where an ease-off changed
 * it: replaced stations, or reverted to plain cardio. Null when nothing differs, when the day before held no format, or
 * when the day now holds a different kind of format (his own later change is kept).
 * NEVER OVER A CHANGE MADE SINCE (P3e item 2): a field no longer as the adaptation left it (`left`, its fingerprint) is
 * kept as it is, the lighter-today Undo pattern. A record from before the fingerprint keeps a day marked lighter since.
 */
function withFormatBack(day: WorkoutDay, was: WorkoutDay, left?: AdaptationDayChange['formatLeft']): WorkoutDay | null {
  if (!left && (day.lightened_from || day.lightened_today)) return null
  let out: WorkoutDay | null = null
  for (const key of ['recommendedCardio', 'plannedActivity'] as const) {
    const before = was[key]
    const now = (out ?? day)[key]
    if (!before?.format) continue
    if (canonical(now ?? null) === canonical(before)) continue
    if (left) {
      // THE EASE-OFF'S OWN WRITE (P3f): the field as it left it comes back. Changed since, it is his only where a road of
      // his marked the day (a lighter session, the readiness check-in: their Undo needs the field as they left it) or
      // he placed the session himself; then the field stays, and the lighter day's Undo is pointed at the format he
      // had, so it can never bring the ended ease-off's stand-in back. Changed by anything else (an automatic pass: the
      // hard-day budget's easing, which rewrites the format's kind and sets `eased`), it is not his: unsure, so it
      // comes back and the settle the caller runs holds it to his hard stops and the budget again.
      if (formatPrint(now) !== left[key]) {
        // A FIELD HE EMPTIED is his too (P3g, the lead's review 1a): train-on-a-day clears recommendedCardio and places his
        // session; putting the ease-off's old format back beside it would be two prescriptions on one day.
        const his = !!(now == null || day.lightened_from || day.lightened_today || now?.format?.lightened || (now as { placed_by_person?: boolean } | undefined)?.placed_by_person)
        if (his) {
          const planned: WorkoutDay | undefined = (out ?? day).lightened_from?.planned
          if (planned && formatPrint(planned[key]) === left[key]) {
            const lf: NonNullable<WorkoutDay['lightened_from']> = (out ?? day).lightened_from!
            out = { ...(out ?? day), lightened_from: { ...lf, planned: { ...planned, [key]: before } } }
          }
          continue
        }
      }
      out = { ...(out ?? day), [key]: before }
      continue
    }
    if (now?.format && (now.format.type !== before.format.type || now.format.kind !== before.format.kind)) continue
    out = { ...(out ?? day), [key]: before }
  }
  return out
}

/** The "would this adaptation have removed that exercise" test, for an old stored row. */
export function adaptationConflictTest(kind: 'injury' | 'equipment', injuryCode: string | null, equipmentTier: string | null): (slot: Exercise) => boolean {
  if (kind === 'injury' && injuryCode) {
    const joints = getFlaggedJoints([injuryCode])
    return slot => { const entry = getExerciseEntry(slot.name); return !!entry && isContraindicatedFor(entry, joints) }
  }
  if (kind === 'equipment' && equipmentTier) {
    return slot => { const entry = getExerciseEntry(slot.name); return !!entry && !isEquipmentAllowed(entry, equipmentTier as EquipmentAccess) }
  }
  return () => false
}

/**
 * How much of the plan a pointwise substitution would destroy.
 *
 * Pointwise substitution assumes the injury removes SOME exercises. When it
 * removes whole movement patterns — a shoulder injury eliminates every
 * horizontal push, vertical push and vertical pull in the pool — there is no
 * same-pattern candidate for any of those slots by construction, so every one
 * of them gets dropped and the user is left with a hollow plan. Measured on a
 * real full_gym profile: 146 of ~190 slots removed, none substituted.
 *
 * A coach in that situation doesn't delete two thirds of the programme and
 * hand back the remains — they rebuild the week around what the person CAN
 * train. This is the signal for that.
 */
export interface AdaptationViability {
  /** Slots that would be changed at all. */
  touched: number
  /** Slots that would be dropped with no replacement. */
  dropped: number
  /** Movement patterns with no surviving candidate anywhere in the pool. */
  wipedPatterns: string[]
  /** Dropped slots as a fraction of the ENTIRE programme — what the user actually loses. */
  planLossRatio: number
  /** True when dropping is doing most of the work — rebuild instead. */
  shouldRebuild: boolean
}

/**
 * How much of the WHOLE plan the substitution would delete.
 *
 * Measuring against slots-touched was the obvious first cut and it's wrong:
 * a neck injury touches 16 slots and drops all 16, scoring a perfect 1.0,
 * but that's under 4% of a 432-slot programme — rebuilding the entire
 * mesocycle over it would destroy the user's plan to fix a rounding error.
 * A shoulder injury drops 96 of 432 (22%), which genuinely is the plan no
 * longer being the plan. The denominator has to be the whole programme,
 * because that's what the user actually loses.
 */
export const REBUILD_PLAN_LOSS_RATIO = 0.15

export function assessAdaptation(result: SubstitutionResult, totalSlots: number): AdaptationViability {
  const touched = result.touchedSlots.length
  const dropped = result.touchedSlots.filter(s => s.after === null).length
  const wipedPatterns = [...new Set(result.droppedPatterns)]
  return {
    touched,
    dropped,
    wipedPatterns,
    planLossRatio: totalSlots > 0 ? dropped / totalSlots : 0,
    // The ratio alone misses the exact case this function's own doc comment
    // describes: a wiped pattern means there is no same-pattern candidate
    // for those slots BY CONSTRUCTION, no matter how few slots that turns
    // out to be in raw count terms. A shoulder injury that wipes 'pull'
    // entirely, but only touches a small enough share of a large programme
    // to stay under the ratio threshold, still leaves the user with zero
    // pulling work — pointwise substitution can't fix that, only a rebuild
    // (which can re-plan the week's tracks around what's actually left) can.
    shouldRebuild: totalSlots > 0 && (dropped / totalSlots >= REBUILD_PLAN_LOSS_RATIO || wipedPatterns.length > 0),
  }
}

/** Total loaded+unloaded exercise slots in a mesocycle — the denominator for assessAdaptation. */
export function countSlots(mesocycle: MesocycleWeek[]): number {
  return mesocycle.reduce((n, w) => n + w.days.reduce((m, d) => m + d.exercises.length, 0), 0)
}

export interface RebuildForInjuryParams {
  profile: UserProfile
  injuryCode: string
  exclusions: string[]
  /** Preserved from the outgoing mesocycle so week numbering/labels/blocks stay stable for anything referencing them. */
  mesocycle: MesocycleWeek[]
  /**
   * Only these plan rows are replaced; everything else is returned untouched.
   * A time-bounded adaptation passes its window, so the rebuild is exactly as
   * temporary as the adaptation is; a lasting injury passes every row from
   * today to the end of the plan.
   */
  targetDays: PlanDayRef[]
  context: PlanEditContext
}

/**
 * Regenerates the programme with the injury applied, instead of subtracting
 * from the existing one. Reuses the normal generation pipeline against a
 * profile clone carrying the injury, so the result is a coherent, balanced
 * week built for someone with that injury — including any movements marked
 * INDICATED for it (see exercise-db.ts's three-state joint tags), which is
 * why the rebuild can produce genuinely rehabilitative work rather than just
 * an absence of the dangerous stuff.
 *
 * The profile clone is local and never written back: the caller owns whether
 * fitness_profiles.injuries changes (executeLastingInjury does; the
 * time-bounded adaptation deliberately doesn't), and this function must not
 * quietly make that decision for it — the same separation
 * test:injury-separation protects.
 */
export async function rebuildForInjury(params: RebuildForInjuryParams): Promise<MesocycleWeek[]> {
  const { profile, injuryCode, exclusions, mesocycle, targetDays, context } = params
  const injuredProfile: UserProfile = {
    ...profile,
    injuries: profile.injuries.includes(injuryCode) ? profile.injuries : [...profile.injuries, injuryCode],
  }
  const wanted = new Set(targetDays.map(d => `${d.weekNumber}|${d.dayName}`))
  const weekNumbers = [...new Set(targetDays.map(d => d.weekNumber))]
  // A day outside the window is as untouchable to this rebuild as a trained one.
  // AN INJURY IS NOT ABOUT LOAD FOR A LIFT THAT DOES NOT LOAD THAT JOINT (K1, widened): his earned weights carry, and
  // loadRuleApplies holds back every lift that loads the injured joint.
  const windowed: PlanEditContext = {
    ...context,
    isProtected: (weekNumber, dayName) => context.isProtected(weekNumber, dayName) || !wanted.has(`${weekNumber}|${dayName}`),
    loadCarries: true,
  }
  const fresh = await rebuildAgainstProfile(injuredProfile, exclusions, mesocycle, weekNumbers, windowed)
  // ONLY WHAT LOADS THAT JOINT CHANGES (keep-his-lifts.ts; the lead's CSCS ruling, 11 Dec 2026): the fresh plan gives
  // the shape and the rehab drill, his lifts go back in wherever they still suit the injured profile.
  const { keepAfterRebuild, profileForWeeks } = await import('./keep-his-lifts')
  return keepAfterRebuild(mesocycle, fresh, { liveWeek: weekNumbers.length > 0 ? Math.min(...weekNumbers) : 1, exclusions, profileFor: profileForWeeks(injuredProfile, windowed, fresh, context.calendar.planCreatedAt, context.calendar.today), planCreatedAt: context.calendar.planCreatedAt, loadCarries: true })
}

/**
 * The shared half of every "regenerate rather than subtract" rebuild: run the
 * normal generation pipeline against a LOCAL profile clone and splice the
 * result into the live mesocycle, preserving week identity.
 *
 * Extracted when the weight-basis rebuild arrived, because it is the same
 * operation with a different clone — and the identity-preservation below is
 * the part that must not be re-derived per caller. Anything holding a week
 * reference (logged sets, an active session, the week strip, the load-
 * suggestion rows keyed by block_number) resolves through week_number and
 * block_number; a rebuild that renumbered them would orphan all of it while
 * looking perfectly correct in isolation.
 *
 * The clone is never written back. Whether the underlying profile row
 * changes is the CALLER's decision every time — executeLastingInjury writes
 * injuries, the time-bounded adaptation deliberately doesn't, and the
 * weight-basis rebuild must not touch weight_kg at all (it is formally the
 * immutable onboarding weight). The same separation
 * test:plan-adaptations-separation and test:injury-separation protect.
 *
 * THE SPLICE IS PER DAY, AND A TRAINED DAY IS NEVER SPLICED (9 Oct 2026).
 * It used to replace whole weeks, so "rebuild from this week onwards" — every
 * rebuild offer on Profile, the coach's own, the weight-basis and ceiling
 * rebuilds — rewrote the days of the current week already trained. One guard
 * here covers every caller, which is why `context` is not optional.
 *
 * AND IT KNOWS WHAT IS BEING EASED OFF. While a temporary injury change is
 * running, the weeks it reaches are generated against the profile WITH that
 * area flagged; weeks after it ends are generated against the profile alone.
 * Whole weeks, because generation balances a week as a unit: the days of the
 * adaptation's last week that fall after it ends stay cautious a few days
 * longer than asked. That is the safe direction, and it is stated here rather
 * than hidden.
 */
export async function rebuildAgainstProfile(
  given: UserProfile,
  exclusions: string[],
  mesocycle: MesocycleWeek[],
  weekNumbers: number[] | undefined,
  context: PlanEditContext,
  /**
   * Makes generation REPRODUCIBLE for callers that run it twice and must get
   * the same answer both times — see rebuildForWeightBasis, which previews a
   * rebuild to show the trainee what they would be agreeing to and then runs
   * it again when they agree.
   *
   * Without this the two runs disagree: exercise selection shuffles, so the
   * preview could name a lift ("this would take Barbell Squats from 32.5kg to
   * 67.5kg") that the applied rebuild does not even contain. A flaky assertion
   * in test:weight-basis is what surfaced it — the check passed or failed by
   * luck depending on what Math.random happened to return.
   *
   * Omitted by the injury rebuild, which generates once and applies it, so it
   * has no second run to agree with and keeps its existing variety.
   */
  seedKey?: string,
  /**
   * WHICH FRESH WEEK STANDS IN FOR AN ORIGINAL ONE. Default: the same index, as every rebuild always has. The plan
   * update (plan-update.ts) passes a matcher that keeps a deload a deload when the fresh plan's weeks fall differently
   * (his place in the plan is kept; only the content changes). Opt-in, so no other road changes.
   */
  pickFreshWeek?: (original: MesocycleWeek, fresh: MesocycleWeek[], index: number) => MesocycleWeek | undefined,
): Promise<MesocycleWeek[]> {
  // R3 (the lead, 11 Dec 2026): NEVER PLANNED ON A FAILED READ. Every rebuild road comes through here, so one refusal
  // covers them all; each caller already says a rebuild that throws did not happen.
  if (context.readFailed) throw new Error(REBUILD_READ_FAILED)
  // ...nor on health answers that could not be read (gp-hold.ts): nothing is written over what he has.
  if (gpHoldState(given) === 'not_known') throw new Error(REBUILD_READ_FAILED)
  // His logged weeks ride on the profile for every step below, generation and the kept days alike (withTrainingBase).
  const clone = withTrainingBase(given, context.trainingBaseWeeks)
  const targetWeeks = weekNumbers ? new Set(weekNumbers) : null
  const { generateExercisePlan, generateMesocycle, setRandomSource, resetRandomSource } = await import('./exercise-plan')
  const { seededRngFromKey } = await import('./seeded-random')

  // A RUNNING GOAL STARTS ITS LADDER WHERE IT JOINED THE PLAN (running.ts), never mid-ladder.
  const fromWeek = weekNumbers && weekNumbers.length > 0 ? Math.min(...weekNumbers) : 1
  const runningStart = runningStartWeek(mesocycle, fromWeek)
  // HER WEEKS ON THE PLAN'S OWN DATES (the lead's ruling K4, 11 Dec 2026; one date function since the third review, F5).
  // A rebuild keeps the plan's place, so generation is given the plan's start and dates week `n` from it
  // (planWeekStartDate), as every edit does: the from-28-weeks swaps per block, the weight hold and the lower effort are
  // each judged on the week's real date.
  // (What his log already set in this plan. The rest of what he has logged is read with the context: training-base.ts.)
  const fromHisLog = new Set(mesocycle.flatMap(w => w.days.flatMap(d => d.exercises.filter(e => e.load_source === 'log_forecast' || e.load_from_log || e.weight_set_by_user || e.climb_stopped).map(e => e.name))))
  const generate = (againstProfile: UserProfile): MesocycleWeek[] => {
    const against: UserProfile = { ...againstProfile, running_start_week: runningStart }
    // Both generate* calls are synchronous, so the seeded window never spans an
    // await and cannot leak into unrelated generation happening elsewhere.
    if (seedKey) setRandomSource(seededRngFromKey(seedKey))
    try {
      // (Made the way the saved plan was made: one from the session sheet stays on the sheet, an old one on the old generator.)
      // ("Update my plan" is the one road that makes it the way the app makes a new plan today.)
      return fromSource(context.latest ? planSource() : sheetPlan(mesocycle) ? 'blueprint' : 'scored', () => {
        const plan = generateExercisePlan(against, exclusions)
      // THE BANS GO TO THE WHOLE MESOCYCLE, not just the base week (runs 3-4,
      // M40): block rotation and weekly accessory rotation pick from their own
      // pool, which was built with no exclusions, so every rebuild let a banned
      // exercise back in from block 2. First generation (App) already passed them.
        return generateMesocycle(against, plan.plan, exclusions, undefined, context.calendar.planCreatedAt, name => fromHisLog.has(name))
      })
    } finally {
      if (seedKey) resetRandomSource()
    }
  }

  // Which weeks an active temporary change still reaches — injury AND kit (run 5, H28: the kit one was dropped
  // here, so "rebuild" quietly ended a temporary equipment change she had asked for).
  const cautiousProfile = constraintProfile(clone, context.constraints)
  const cautiousWeeks = new Set<number>()
  if (cautiousProfile !== clone && context.constrainedUntil) {
    for (let date = context.calendar.today; date <= context.constrainedUntil; date = addDays(date, 1)) {
      for (const w of planWeeksOnDate(context.calendar.planCreatedAt, date, mesocycle.length)) cautiousWeeks.add(w)
    }
  }
  const wanted = (n: number) => !targetWeeks || targetWeeks.has(n)
  const needsPlain = mesocycle.some(w => wanted(w.week_number) && !cautiousWeeks.has(w.week_number))
  const needsCautious = mesocycle.some(w => wanted(w.week_number) && cautiousWeeks.has(w.week_number))
  const plain = needsPlain ? generate(clone) : null
  const cautious = needsCautious ? generate(cautiousProfile) : null

  // Keep the outgoing week identity (numbers, labels, block boundaries) so
  // anything holding a week reference — logged sets, an active session, the
  // week strip — still resolves. Only the CONTENT is replaced, and only on
  // days nobody has trained.
  // THE DATE SHE ASKED FOR (run 5, H28): a row before it is left as it is, trained or not.
  const beforeStart = (weekNumber: number, dayName: string): boolean => {
    if (!context.fromDate) return false
    const date = planDayDate(context.calendar.planCreatedAt, weekNumber, dayName)
    return date != null && date < context.fromDate
  }
  const owed = buildOwedGuard(mesocycle, context.calendar)
  const hold = latePregnancyHold(clone, mesocycle, context.calendar.planCreatedAt)
  const standsAt = freshIndexes(mesocycle)
  // An old plan made again from the session sheet ("Update my plan").
  const newMake = BLUEPRINTS_IN_BUILD && !!context.latest && !sheetPlan(mesocycle.slice(-1)) && sheetPlan((plain ?? cautious ?? []).slice(-1))
  const rebuilt = holdLatePregnancyWeeks(await Promise.all(mesocycle.map(async (original, i) => {
    if (!wanted(original.week_number)) return original
    const cautiousWeek = cautiousWeeks.has(original.week_number)
    const freshPlan = cautiousWeek ? cautious : plain
    const week = freshPlan ? (pickFreshWeek ? pickFreshWeek(original, freshPlan, standsAt[i]) : freshPlan[standsAt[i]]) : undefined
    if (!week) return original
    // A SESSION HE PLACED (one he added, or cardio he put on a day) is his choice: kept like an owed one, never redrawn.
    const placed = (dayName: string) => { const d = original.days.find(x => x.day === dayName); return !!d && (!!d.added_session || !!d.plannedActivity?.placed_by_person) }
    const mayChange = (dayName: string) => !context.isProtected(original.week_number, dayName) && !owed(original.week_number, dayName) && !placed(dayName) && !beforeStart(original.week_number, dayName)
    // ...and both still pass every hard stop (K2): a move his new weeks, injuries, kit or bans rule out is replaced.
    const keptOpen = (dayName: string) => !context.isProtected(original.week_number, dayName) && !beforeStart(original.week_number, dayName) && (owed(original.week_number, dayName) || placed(dayName))
    const dayNames = [...new Set([...original.days.map(d => d.day), ...week.days.map(d => d.day)])]
    const weekProfile = cautiousWeek ? cautiousProfile : clone
    const stops = async (w: MesocycleWeek) => {
      if (!dayNames.some(keptOpen)) return w
      const { stopsOnKeptDays } = await import('./keep-his-lifts')
      const stopped = await stopsOnKeptDays(w, keptOpen, weekProfile, mesocycle, { exclusions, planCreatedAt: context.calendar.planCreatedAt }, calibrates(mesocycle))
      // ...and at the dose a health tick allows (25 Dec 2026): a moved session kept its 3 x 3-4 at effort 8-9.
      return healthDoseOnWeek(stopped, keptOpen, weekProfile, calibrates(mesocycle), hold, mesocycle)
    }
    if (!dayNames.some(mayChange)) return stops(original)
    const identity = {
      ...week,
      week_number: original.week_number,
      block_number: original.block_number,
      // A week that was walks while he waited for a GP has no phase words of its own to keep (gp-walks.ts).
      ...(isHeldWeek(original) ? {} : { label: original.label, phase_label: original.phase_label }),
      ...repeatIdentity(original, week),
      ...(newMake ? sheetPhase(original, week) : {}),
    }
    const spliced = keepDays(original, restoreDisplacedSessions(original, identity, mayChange), mayChange)
    // THE WEEK'S HARD DAYS ON THE SPLICED WEEK (B5e, the lead's review F6): fresh days beside his kept ones can put the
    // app's hard cardio next to a kept heavy leg day; only the days this rebuild may change are eased.
    const settled = await stops(await carryHerChoices(original, spliced, weekProfile, exclusions, mayChange, calibrates(mesocycle), context.loadCarries === true, hold, { weeks: mesocycle, planCreatedAt: context.calendar.planCreatedAt, newMake }))
    const days = withinHardDayBudget(settled.days, weekProfile.concurrent_activities, !!settled.is_deload, mayChange)
    return days.every((d, j) => d === settled.days[j]) ? settled : { ...settled, days }
  })), clone, hold, (weekNumber, day) => context.isProtected(weekNumber, day) || beforeStart(weekNumber, day), true)
  // WAITING FOR A GP (gp-hold.ts): a session he placed, moved or still owes becomes a walk too. Only a day already trained,
  // or before the date asked for, stays as it is.
  return waitsForGp(clone) ? walksOnly(rebuilt, (n, day) => !wanted(n) || context.isProtected(n, day) || beforeStart(n, day)) : rebuilt
}

const REPEATS = /This block repeats block (\d+):[^.]*\./
/**
 * WHICH WEEK OF A FRESH SIXTEEN STANDS FOR EACH WEEK OF HIS PLAN. Week by week, unless a block was repeated (smart-blocks-apply.ts) and the plan is
 * longer: then a repeated block is made again as the block it repeats (never as a second testing week), and the blocks after it keep their own. Found
 * 1 January 2027: read by position, the last four weeks of a repeated plan were written by no rebuild, so squats stayed in them after a knee went on the
 * injuries list, and every block after the repeat came back a block ahead of itself.
 */
function freshIndexes(mesocycle: readonly MesocycleWeek[]): number[] {
  const notes = (w: MesocycleWeek) => REPEATS.exec(w.coach_note ?? '')
  if (mesocycle.length <= 16 && !mesocycle.some(notes)) return mesocycle.map((_, i) => i)
  const standsFor = new Map<number, number>(), blocks = [...new Set(mesocycle.map(w => w.block_number ?? 1))].sort((a, b) => a - b)
  const repeated = new Set<number>()
  let next = 0
  for (const b of blocks) {
    const of = Number(mesocycle.filter(w => w.block_number === b).map(notes).find(x => x)?.[1] ?? NaN)
    if (standsFor.has(of)) { standsFor.set(b, standsFor.get(of)!); repeated.add(b) } else standsFor.set(b, Math.min(4, ++next))
  }
  return mesocycle.map(w => {
    const b = w.block_number ?? 1, first = mesocycle.findIndex(x => (x.block_number ?? 1) === b), at = Math.min(3, mesocycle.indexOf(w) - first)
    const week = repeated.has(b) && standsFor.get(b) === 1 ? Math.max(1, at) : at
    return (standsFor.get(b)! - 1) * 4 + week
  })
}
/** A repeated week stays one: its note, and never a testing week. */
const repeatIdentity = (original: MesocycleWeek, fresh: MesocycleWeek): Partial<MesocycleWeek> => {
  const said = REPEATS.exec(original.coach_note ?? '')?.[0]
  return said ? { coach_note: fresh.coach_note ? `${said} ${fresh.coach_note}` : said, isCalibrationWeek: false, week_in_block: original.week_in_block } : {}
}
/** The sheet's own name for the block: its sets and reps are what the name describes. */
const sheetPhase = (original: MesocycleWeek, fresh: MesocycleWeek): Partial<MesocycleWeek> =>
  ({ phase_label: fresh.phase_label, label: original.phase_label && fresh.phase_label && !isHeldWeek(original) ? original.label.replace(original.phase_label, fresh.phase_label) : fresh.label })

/**
 * WHAT A REBUILD MUST NOT FORGET (run 5, H28, 11 Oct 2026). A rebuild regenerates from the profile, and the
 * profile does not hold two things she chose after the plan was made, so they were lost on every rebuild:
 *
 *   1. A SWAP. A slot the fresh plan fills with the lift she swapped away from gets her choice back, when it is
 *      still one she can do (the swap list's own candidates for the slot: kit, injuries, bans).
 *   2. A WEIGHT THE PLAN HAD ALREADY MOVED UP TO — a calibration anchor, an accepted "beat the target" offer. Kept
 *      when the same lift sits in the same week at the same reps; never downward, never into a deload (a deload is
 *      defined by being lighter); a lift at different reps starts from its estimate, as a new prescription should.
 *   3. AN EXERCISE HE ADDED (25 Dec 2026): back on its day, marked as his (added_by_person), unless a hard stop rules it
 *      out. The keep step had treated it as one more lift to match, so 17 of 25 were dropped by the next rebuild.
 *
 * Only days the rebuild changed are touched, and each touched day goes through the same tail as any edit.
 * Basis (CSCS): progression is built on the loads already earned; resetting them is a regression nobody asked
 * for, and a substitution the trainee chose (usually for comfort, kit or a niggle) is the one they will do.
 */
async function carryHerChoices(
  original: MesocycleWeek,
  next: MesocycleWeek,
  profile: UserProfile,
  exclusions: string[],
  mayChange: (dayName: string) => boolean,
  planCalibrates: boolean,
  loadCarries: boolean,
  hold: LatePregnancyHold | null,
  plan: { weeks: readonly MesocycleWeek[]; planCreatedAt: string | undefined; /** An old plan made again from the sheet: its printed weights are the old generator's guesses, and only what is his comes over. */ newMake?: boolean },
): Promise<MesocycleWeek> {
  const { patchBlockFromLiftedKg } = await import('./beat-target-offer')
  const { loadRuleApplies, earnedMainKg, carriedMark, hardStopFor, hisOwnPick } = await import('./keep-his-lifts')
  // HIS SWAP IS JUDGED BY HIS HARD STOPS, never by what the app would pick (his 28 Nov ruling; the review of wave 1, 25 Dec
  // 2026): the first-block pool holds no floor push-up for a beginner, and a goal change dropped the one he had chosen.
  const stop = hardStopFor(plan.weeks, { exclusions, planCreatedAt: plan.planCreatedAt })
  const mayReturn = (row: Pick<Exercise, 'swapped_for' | 'added_by_person'>, name: string) => { const why = stop(profile, next.week_number, name); return why === null || hisOwnPick(row, why) }
  const lower = (n: string) => n.toLowerCase()
  const swaps = new Map<string, string>()
  const earned = new Map<string, { kg: number; reps: string; row: Exercise }>()
  for (const day of original.days) {
    for (const e of day.exercises) {
      if (e.swapped_for) swaps.set(lower(e.swapped_for), e.name)
      // (A weight the plan climbed to on its own was never earned.)
      if (e.suggested_load_kg != null && !e.climb_from && (!(BLUEPRINTS_IN_BUILD && plan.newMake) || fromHim(e))) {
        const was = earned.get(lower(e.name))
        if (!was || e.suggested_load_kg > was.kg) earned.set(lower(e.name), { kg: e.suggested_load_kg, reps: e.reps, row: e })
      }
    }
  }
  // (...and a lift of his this week did not hold: what it stood at the last time the plan had it.)
  if (BLUEPRINTS_IN_BUILD && plan.newMake) for (const w of plan.weeks) if (w.week_number < original.week_number && !w.is_deload) for (const e of w.days.flatMap(d => d.exercises)) {
    const was = earned.get(lower(e.name))
    if (e.suggested_load_kg != null && fromHim(e) && !original.days.some(d => d.exercises.some(x => lower(x.name) === lower(e.name))) && !(was && was.kg > e.suggested_load_kg)) earned.set(lower(e.name), { kg: e.suggested_load_kg, reps: e.reps, row: e })
  }
  const added = original.days.filter(d => mayChange(d.day)).flatMap(d => d.exercises.filter(e => e.added_by_person).map(row => ({ row, day: d })))
  if (swaps.size === 0 && earned.size === 0 && added.length === 0) return next
  const banned = new Set(exclusions.map(lower))
  let week = next
  const touched = new Set<string>()
  const placedOn = new Map<string, string>()
  if (BLUEPRINTS_IN_BUILD) for (const day of original.days) for (const e of day.exercises) if (e.swapped_for) placedOn.set(lower(e.name), day.day)
  const fits = (slot: Exercise, day: WorkoutDay, current: WorkoutDay): string | undefined => {
    if (!BLUEPRINTS_IN_BUILD || !slot.slot || slot.swapped_for) return undefined
    return [...swaps].filter(([from, to]) => !week.days.some(d => d.exercises.some(e => lower(e.name) === from || lower(e.name) === lower(to))))
      .map(([, to]) => to).find(to => {
        const his = getExerciseEntry(to), here = getExerciseEntry(slot.name)
        const suits = !!his && !!here && (his.substitution_group === here.substitution_group || !!sheetChoices(slot, current, profile, exclusions)?.some(x => x.name === to))
        // Another day may take it only where his own day has no place for it.
        const own = placedOn.get(lower(to)), ownDay = week.days.find(d => d.day === own && mayChange(d.day))
        return suits && (own === day.day || !ownDay?.exercises.some(e => e.slot && !e.swapped_for && getExerciseEntry(e.name)?.substitution_group === his!.substitution_group))
      })
  }
  for (const day of next.days) {
    if (!mayChange(day.day) || day === original.days.find(d => d.day === day.day)) continue
    for (let exIndex = 0; exIndex < day.exercises.length; exIndex++) {
      const current = week.days.find(d => d.day === day.day)!
      const slot = current.exercises[exIndex]
      // (A new make has its own names: a lift he chose goes where it fits, the day he had it first.)
      const herChoice = swaps.get(lower(slot.name)) ?? (BLUEPRINTS_IN_BUILD && plan.newMake ? fits(slot, day, current) : undefined)
      if (herChoice && !banned.has(lower(herChoice)) && !current.exercises.some(e => lower(e.name) === lower(herChoice))) {
        const choice = getExerciseEntry(herChoice)
        if (choice && !choice.retired && mayReturn({ swapped_for: slot.name }, herChoice)) {
          const replaced: Exercise = { ...(await buildReplacementSlot(slot, choice, profile, week, isMainLiftSlot(slot), planCalibrates, undefined, hold)), swapped_for: slot.name }
          // Placed by the one rule (withCompoundPlaced), so a rebuild replaying his swap keeps the press with the
          // compounds. It only ever moves EARLIER, so no slot after this one shifts and the loop skips none.
          const placed = withCompoundPlaced(clearOrphanedSupersetLabels(current.exercises.map((e, i) => (i === exIndex ? replaced : e))), exIndex, slot.name)
          week = { ...week, days: week.days.map(d => (d.day === day.day ? { ...d, exercises: placed } : d)) }
          touched.add(day.day)
          continue
        }
      }
      const was = earned.get(lower(slot.name))
      // K1 (the lead, 11 Dec 2026): only on a road not about load, and never where a load rule sets this lift's weight.
      // At new reps (a goal or style change) the same effort, converted through an estimated max (earnedMainKg).
      const kg = was ? earnedMainKg({ suggested_load_kg: was.kg, reps: was.reps }, slot.reps) : null
      if (loadCarries && was && kg != null && !week.is_deload && slot.suggested_load_kg != null && kg > slot.suggested_load_kg && !loadRuleApplies(week, profile, slot.name, kg)) {
        const r = patchBlockFromLiftedKg([week], profile, {
          blockNumber: week.block_number ?? 1, dayName: day.day, exIndex, exerciseName: slot.name,
          // A forecast from his log stays one, with the session it came from (carriedMark): never stamped as lifted.
          liftedKg: kg, fromWeekInBlock: week.week_in_block ?? 1, ...carriedMark(was.row),
        })
        if (r.patched || r.unmarked) week = r.next[0]
        if (r.patched) touched.add(day.day)
      } else if (BLUEPRINTS_IN_BUILD && plan.newMake && was && fromHim(was.row) && kg != null && !week.is_deload && slot.slot && slot.load_source !== 'ramp_estimate') {
        // (An old plan made again from the sheet: what his sets proved, in the sheet's own reps, speaks over the sheet's guess in both
        // directions. 62.5 kg for 6-8 came over as 62.5 for 8-12, and the card called it his build-up's.)
        const lower = lowerTo(slot, kg)
        if (lower) { week = { ...week, days: week.days.map(d => (d.day === day.day ? { ...d, exercises: d.exercises.map(e => (e === slot ? lower : e)) } : d)) }; touched.add(day.day) }
      }
    }
  }
  // HIS ADDED EXERCISES, last, so no slot above moves under the loop: his day, else the day its session moved to, else the first.
  const open = week.days.filter(d => mayChange(d.day) && d.exercises.length > 0)
  for (const { row, day } of added) {
    const to = open.find(d => d.day === day.day) ?? open.find(d => lower(d.focus) === lower(day.focus)) ?? open[0]
    const entry = getExerciseEntry(row.name)
    if (!to || !entry || !mayReturn(row, row.name)) continue
    const current = week.days.find(d => d.day === to.day)!
    const has = current.exercises.some(e => lower(e.name) === lower(row.name))
    const { stands_in_for: _s, superset_label: _l, in_main_place: _m, ...his } = row
    const back: Exercise = loadCarries && !loadRuleApplies(week, profile, row.name, row.suggested_load_kg) ? his
      : { ...(await buildReplacementSlot(his as Exercise, entry, profile, week, false, planCalibrates, undefined, hold)), added_by_person: true }
    const { insertByTier } = await import('./session-edit')
    const exercises = has ? current.exercises.map(e => (lower(e.name) === lower(row.name) ? { ...e, added_by_person: true } : e)) : insertByTier(current.exercises, back, mapTier(entry.mechanics_tier))
    week = { ...week, days: week.days.map(d => (d.day === to.day ? { ...d, exercises } : d)) }
    if (!has) touched.add(to.day)
  }
  for (const dayName of touched) week = settleWeek(week, dayName, profile, { mayChange }).week
  // THE TAIL WORKS ON THE WHOLE WEEK, so the kept days are put back after it (his report 17 Nov 2026: a rebuild card
  // said "days you've already trained stay exactly as they are" and listed today's finished session as "new
  // exercises"; settleWeek's week-wide passes had reached it). Protected is a property of the result.
  return keepDays(original, week, mayChange)
}

/**
 * A KEPT DAY CANNOT LEAVE THE WEEK HOLDING ONE SESSION TWICE AND ANOTHER NOT AT ALL (his report 17 Nov 2026: a
 * rebuild kept Tuesday's trained Pull & Hinge, the fresh week had moved Pull & Hinge to Thursday and put Upper Pull &
 * Core on Tuesday, so the week read Pull & Hinge twice and lost Upper Pull & Core). The fresh week is generated
 * without knowing which days are kept; when a kept day's session turns up again on a day that may change, and the
 * session the kept day displaced is nowhere else in the week, that day gets the displaced session instead.
 * Basis (CSCS): the week's split exists to cover every pattern once per rotation; the same session twice in a week
 * with another missing is a coverage loss, not a schedule choice. Day-level cardio stays with the day it was put on.
 */
export function restoreDisplacedSessions(original: MesocycleWeek, fresh: MesocycleWeek, mayChange: (dayName: string) => boolean): MesocycleWeek {
  let days = fresh.days
  for (const kept of original.days) {
    if (mayChange(kept.day) || kept.exercises.length === 0) continue
    const displaced = fresh.days.find(d => d.day === kept.day)
    if (!displaced || displaced.exercises.length === 0 || displaced.focus === kept.focus) continue
    const finalFoci = days.map(d => (mayChange(d.day) ? d.focus : original.days.find(o => o.day === d.day)?.focus ?? d.focus))
    if (finalFoci.includes(displaced.focus)) continue
    const twin = days.find(d => mayChange(d.day) && d.day !== kept.day && d.focus === kept.focus && d.exercises.length > 0)
    if (!twin) continue
    days = days.map(d => (d === twin ? { ...displaced, day: twin.day, recommendedCardio: twin.recommendedCardio } : d))
  }
  return days === fresh.days ? fresh : { ...fresh, days }
}

export interface RebuildForWeightBasisParams {
  profile: UserProfile
  /**
   * The weight to rebuild from — the rolling-average anchor
   * (getEffectiveTargetWeightKg), not a single raw reading. Overrides
   * profile.weight_kg on the LOCAL clone only; the profile row keeps its
   * onboarding weight, which is formally immutable (see nutrition-targets.ts).
   */
  basisWeightKg: number
  exclusions: string[]
  mesocycle: MesocycleWeek[]
  /**
   * Which weeks may be replaced. The caller passes the live week onward — a
   * past week is history and is never rewritten, however wrong its numbers
   * turned out to be.
   */
  weekNumbers: number[]
  context: PlanEditContext
}

/**
 * Rebuilds the remaining programme now that we know what this person
 * actually weighs.
 *
 * Backlog item 2b made a declined bodyweight honest: loads come from a
 * deliberately light stand-in and are labelled 'assumed_body'. The cost is
 * that nothing releases it — food targets follow later weigh-ins on their
 * own (computeTargets prefers the latest daily_metrics reading), but the
 * training side reads only profile.weight_kg and generateMesocycle runs once,
 * at onboarding. Measured before this: a 100kg man who declines is prescribed
 * 0.35x his real loads, and weighing in every day for a year would not move
 * them.
 *
 * Deliberately NOT applied on sight. Ashley's ruling was to ask first — see
 * weight-basis-offer.ts, which owns the offer, the diff the trainee is shown,
 * and the permanence of a decline. This function is only the "yes" branch.
 */
export async function rebuildForWeightBasis(params: RebuildForWeightBasisParams): Promise<MesocycleWeek[]> {
  const { profile, basisWeightKg, exclusions, mesocycle, weekNumbers, context } = params
  const reweighed: UserProfile = { ...profile, weight_kg: basisWeightKg }
  // Seeded on the two things that define this rebuild, so the preview the
  // trainee is shown and the rebuild they get on confirm are the same plan.
  // See rebuildAgainstProfile's seedKey doc comment.
  const seedKey = `weight-basis:${profile.id ?? 'anon'}:${basisWeightKg}`
  return rebuildAgainstProfile(reweighed, exclusions, mesocycle, weekNumbers, context, seedKey)
}

export interface SubstituteForEquipmentParams {
  mesocycle: MesocycleWeek[]
  profile: UserProfile
  equipmentTier: EquipmentAccess
  /** The plan rows to change — from `planDaysInWindow`, never a week range. */
  targetDays: PlanDayRef[]
  exclusions: string[]
  context: PlanEditContext
}

/**
 * For each slot on the given days whose exercise isn't fully coverable by
 * equipmentTier's allowed set, finds a same-constraint-pool replacement that
 * is — candidate pool filtered against a local profile clone with
 * equipment_access set to the travel tier, ON TOP OF anything the person is
 * temporarily easing off. Same drop-if-no-candidate fallback as
 * substituteForInjury.
 *
 * Test log H17, 9 Oct 2026: this built its pool from the saved profile with
 * only the kit changed, so a travel week proposed five minutes after "ease
 * off my knees" put Box Squat straight back.
 */
export async function substituteForEquipment(params: SubstituteForEquipmentParams): Promise<SubstitutionResult> {
  const { mesocycle, profile, equipmentTier, targetDays, exclusions, context } = params
  // A TRAVEL TIER DESCRIBES SOMEWHERE ELSE: that tier's plain set, with the
  // person's own kit list left at home (kit-list.ts `travelProfile` — which
  // also keeps a bag or bands they have said they do not have out of it). The
  // conflict test and the candidate pool read the SAME profile, so a slot is
  // never called fine by one and unfillable by the other. With no kit list
  // this is exactly the tier, as before. (Injuries being eased off come along;
  // a travel tier already running does not — this card's tier replaces it.)
  const candidateProfile: UserProfile = travelProfile(
    constraintProfile(profile, { ...context.constraints, temporaryEquipment: null }),
    equipmentTier,
  )

  const conflicts = (slot: Exercise): boolean => {
    const entry = getExerciseEntry(slot.name)
    if (!entry) return false
    return !isEquipmentAllowed(entry, candidateProfile)
  }

  return substituteSlots(mesocycle, profile, targetDays, exclusions, conflicts, candidateProfile, context)
}

export interface SubstituteForKitParams {
  mesocycle: MesocycleWeek[]
  /**
   * The profile WITH the kit the plan is being fitted to already attached
   * (`profileWithKit`) — what the person has, as of the statement being
   * applied. Nothing here reads the statement itself.
   */
  profile: UserProfile
  /** The plan rows to change — from `planDaysInWindow`: today to the end of the plan. */
  targetDays: PlanDayRef[]
  exclusions: string[]
  context: PlanEditContext
}

/**
 * FIT THE PLAN TO THE KIT THE PERSON HAS SAID THEY HAVE. docs/plans/kit-list.md.
 *
 * For each slot on the given days whose exercise needs something the kit does
 * not hold, a replacement from the pool that kit allows (with anything being
 * eased off temporarily); dropped where nothing fits, like every other
 * substitution here. A day already trained is never a target — the one guard
 * in `substituteSlots`.
 *
 * LASTING, unlike `substituteForEquipment`: this is their own kit, not a week
 * somewhere else, so it reads their list and reaches the end of the plan. The
 * pure core of kit-change.ts, which every door (Profile, the coach) calls.
 */
export async function substituteForKit(params: SubstituteForKitParams): Promise<SubstitutionResult> {
  const { mesocycle, profile, targetDays, exclusions, context } = params
  const candidateProfile: UserProfile = constraintProfile(profile, { ...context.constraints, temporaryEquipment: null })

  const conflicts = (slot: Exercise): boolean => {
    const entry = getExerciseEntry(slot.name)
    if (!entry) return false
    return !isEquipmentAllowed(entry, candidateProfile)
  }

  return substituteSlots(mesocycle, profile, targetDays, exclusions, conflicts, candidateProfile, context)
}
