import { onSheet, pricedFor, sheetLead, sheetPick } from './blueprint-edit'
import { latePregnancyHold, holdLatePregnancyWeeks } from './late-pregnancy-hold'
import { isExternallyLoaded } from './load-prescription'
import { getExerciseEntry, dayLiftPatterns, NEAREST_PATTERN_FALLBACK, type ExerciseEntry } from './exercise-db'
import { forWeek } from './edit-week'
import type { MesocycleWeek, Exercise, UserProfile } from './types'
import { getReplacementCandidates, sameMovementFirst, buildReplacementSlot, calibrates, isMainLiftSlot, healthDoseOnWeek } from './mesocycle-edit'
import { withCompoundPlaced, mapMovementPattern, heldBackNow } from './exercise-plan'
import { settleWeek } from './settle-week'
import { clearOrphanedSupersetLabels } from './superset-labels'
import { dayAnchorExercise } from './session-derive'

// ---------------------------------------------------------------------------
// A DIFFERENT SESSION TODAY — everything but the lift carrying your progression.
//
// Ashley's ruling, 16 Sep 2026, from three options: **keep the main lift and
// rebuild around it**, over asking each time and over rebuilding the whole
// session. You still do today's main lift at the weight and sets already
// prescribed; everything else changes.
//
// TWO REASONS, both of which generalise beyond this file:
//   - It matches the 13 Sep ruling for SHORTENING a session (protect the main
//     lift, drop accessories), so the app holds one position on the main lift
//     rather than two.
//   - If the main lift is the thing you want gone, swapping it on its own
//     already works from both surfaces. Refusing to touch it here costs
//     nothing that is not one tap away.
//
// THIS IS THE SWAP PATH, ONCE PER SLOT — and that is the whole design. Every
// thing that makes a swap safe is inherited rather than reimplemented:
// getReplacementCandidates has already applied equipment, injury and exclusion
// filtering; recomputeLoad prices the slot off logged history, or honestly
// says "find your working weight" when there is none; applyReplacement carries
// the unit and ramp rules that cost two separate bugs to learn; and settleWeek
// re-runs set hierarchy, one-weight, load coherence, the warm-up and the
// week-level balance pass. A rebuild is not a new kind of change to the plan.
// It is several of the change the app already makes.
//
// WHAT IT DOES NOT DO, stated here because the note that said this was MISSING
// gave a reason that is wrong: it does NOT regenerate the day. The cheap route
// — regenerate the week and keep one day — picks that day without knowing what
// the rest of the week now holds, and can hand you the same exercise twice.
// This walks the day it was given and never leaves it.
// ---------------------------------------------------------------------------

export interface SessionRebuildResult {
  mesocycle: MesocycleWeek[]
  changed: boolean
  /** Why nothing happened, in words a person can read. Empty when `changed`. */
  refusal?: string
  /** Every slot that actually changed, in the order they sit in the session. */
  replaced: { from: string; to: string }[]
  /**
   * Slots it could not change, and why.
   *
   * NEVER SILENT. A rebuild that quietly leaves three exercises alone and says
   * "done" is the shape of defect this codebase keeps finding — the app
   * knowing something and the screen saying nothing. A kept slot is named so
   * the card can say "these stayed, there was nothing else that fits".
   */
  kept: { name: string; reason: string }[]
  /** The main lift left untouched, so the card can say so by name. */
  mainLift: string | null
}

export interface RebuildSessionParams {
  mesocycle: MesocycleWeek[]
  profile: UserProfile
  weekNumber: number
  dayName: string
  /** The compiled exercise-exclusion list — bans and dislikes, already resolved. */
  exclusions: string[]
  /**
   * The plan's start as every screen reads it. REQUIRED (the lead's third review, F1): the late-pregnancy hold dates
   * every week from it; with none the hold changes nothing rather than guess.
   */
  planCreatedAt: string | null | undefined
}

const NOTHING = (mesocycle: MesocycleWeek[], refusal: string): SessionRebuildResult =>
  ({ mesocycle, changed: false, refusal, replaced: [], kept: [], mainLift: null })

/**
 * Every exercise name this rebuild must not produce — what is on the day
 * already, and what appears anywhere else in the same week.
 *
 * READ OFF THE MESOCYCLE, which is the point. CLAUDE.md recorded the cross-day
 * dedupe set as a reason this feature could not be built, on the grounds that
 * it lives inside generation. The set generation uses does; this one is simply
 * what the week currently holds, and the week is right here.
 */
function namesInPlay(week: MesocycleWeek, dayName: string): Set<string> {
  const taken = new Set<string>()
  for (const d of week.days) for (const e of d.exercises) taken.add(e.name)
  const day = week.days.find(x => x.day === dayName)
  for (const e of day?.exercises ?? []) taken.add(e.name)
  return taken
}

/** Does `to` do the job `from` did: the same movement, the same side of push, pull, squat or hinge, or its nearest relation for small work? */
function sameJob(from: ExerciseEntry | undefined, to: ExerciseEntry): boolean {
  if (!from || from.movement_pattern === to.movement_pattern) return true
  const kind = mapMovementPattern(from.movement_pattern)
  if (kind !== 'isolation') return mapMovementPattern(to.movement_pattern) === kind
  return (NEAREST_PATTERN_FALLBACK[from.movement_pattern] ?? []).includes(to.movement_pattern)
}

/**
 * Rebuild today's session around the lift that carries its progression.
 *
 * TODAY ONLY. This is a today-verb like shortening, and the caller saves it
 * with scope 'today'. Nothing here reaches the rest of the block.
 */
export async function rebuildDayAroundMainLift(params: RebuildSessionParams): Promise<SessionRebuildResult> {
  const { mesocycle, weekNumber, dayName, exclusions, planCreatedAt } = params, profile = pricedFor(params.profile, mesocycle)
  const hold = latePregnancyHold(profile, mesocycle, planCreatedAt)
  const week = mesocycle.find(w => w.week_number === weekNumber)
  const day = week?.days.find(d => d.day === dayName)

  if (!week || !day) return NOTHING(mesocycle, "I couldn't find that day on your plan.")
  if (day.exercises.length === 0) return NOTHING(mesocycle, `${dayName} is a rest day — there's no session to rebuild.`)

  // THE MAIN LIFT ON A DAY WITH NO TIER-1 SLOT (25 Nov 2026, found by the main-lift trace): read by slot tier alone, a
  // bodyweight or limited-kit day had no main lift, so "keep the main lift and rebuild around it" (his 16 Sep ruling)
  // kept nothing and rebuilt the lift the day is labelled with. With no tier-1 slot, the day's labelled main lift
  // (dayAnchorExercise, the hardest standalone compound, the one the plan keeps for the whole block) is kept.
  const anchor = onSheet(day) ? sheetLead(day) : day.exercises.some(isMainLiftSlot) ? undefined : dayAnchorExercise(day.exercises)
  const isKeptMain = (e: Exercise) => isMainLiftSlot(e) || e === anchor
  const mainLift = day.exercises.find(isKeptMain) ?? null
  const rebuildable = day.exercises.filter(e => !isKeptMain(e))
  if (rebuildable.length === 0) {
    return NOTHING(mesocycle, mainLift
      ? `${dayName} is just ${mainLift.name} — that's the lift I keep, so there's nothing else to change.`
      : `There's nothing on ${dayName} I can rebuild.`)
  }

  const taken = namesInPlay(week, dayName)
  // The versions he does by this block, and what her weeks rule out (edit-week.ts).
  const inWeek = forWeek(profile, week, planCreatedAt)
  const replaced: SessionRebuildResult['replaced'] = []
  const kept: SessionRebuildResult['kept'] = []
  const next: Exercise[] = []

  for (const slot of day.exercises) {
    // THE MAIN LIFT IS NOT CONSIDERED, not merely ranked last. Ashley's ruling
    // is about the progression thread, and the only version of "untouched"
    // that stays true is not looking at it.
    if (isKeptMain(slot)) { next.push(slot); continue }

    // (A place on a day from the session sheet takes its own next name; one with no other name is kept, as any row with no other is.)
    const place = sheetPick(slot, day, inWeek, exclusions, taken, taken)
    const candidates = place ? [{ exercise: place, note: '', offStyle: false }] : place === null ? [] : getReplacementCandidates(slot.name, inWeek, exclusions, undefined, dayLiftPatterns(day.exercises.map(e => e.name)))
    // A LOADED LIFT IS NOT REBUILT INTO AN UNLOADED ONE (his 10 Sep ruling; QA, 14 Nov 2026: Leg Extensions became a band
    // knee drill on a full-gym plan, because the one loaded option was already in the week and the list fell through).
    // The swap sheet only OFFERS the unloaded ones; a rebuild picks, so it keeps the lift instead (mine, CSCS: the same
    // lift again beats a rehab drill in a strength slot).
    const outgoing = getExerciseEntry(slot.name)
    const mustBeLoaded = !!outgoing && isExternallyLoaded(outgoing)
    // THE SAME KIND OF WORK, OR THE LIFT STAYS (25 Dec 2026, the lead's CSCS decision): a different session is other
    // exercises for the same job. Taking the first name on the list had given a 130 kg beginner a glute bridge for his only
    // row, on every day he asked.
    const pick = place ? candidates[0] : sameMovementFirst(slot.name, candidates, inWeek).find(c => !taken.has(c.exercise.name) && (!mustBeLoaded || isExternallyLoaded(c.exercise)) && sameJob(outgoing, c.exercise)
      // (Nor a version he cannot do yet, which the list offers last, for someone choosing: the lift he has is the better one.)
      && !heldBackNow(c.exercise, inWeek))
    if (!pick) {
      kept.push({ name: slot.name, reason: mustBeLoaded && candidates.some(c => !taken.has(c.exercise.name))
        ? 'the only other options carry no weight, and this one does'
        : 'nothing else fits that slot with your equipment and injuries' })
      next.push(slot)
      continue
    }

    // isMainLiftReset false, always: a main lift never reaches this branch, so
    // passing true here could only ever mis-price an accessory as a new lift.
    next.push(await buildReplacementSlot(slot, pick.exercise, profile, week, false, calibrates(mesocycle), undefined, hold))
    // The incoming name is claimed, and the outgoing one stays claimed too —
    // a later slot must not re-introduce the exercise this rebuild just took
    // out, which would read as the app changing nothing.
    taken.add(pick.exercise.name)
    replaced.push({ from: slot.name, to: pick.exercise.name })
  }

  if (replaced.length === 0) {
    return { ...NOTHING(mesocycle, `I couldn't find anything different for ${dayName} that works with your equipment and injuries.`), kept, mainLift: mainLift?.name ?? null }
  }

  // A compound rebuilt into an isolation slot goes in with the compounds (withCompoundPlaced, 30 Nov 2026).
  let rebuilt = clearOrphanedSupersetLabels(next)
  for (const r of replaced) rebuilt = withCompoundPlaced(rebuilt, rebuilt.findIndex(e => e.name === r.to), r.from)
  const days = week.days.map(d => (d.day === dayName ? { ...d, exercises: rebuilt } : d))
  const settled = await healthDoseOnWeek(settleWeek({ ...week, days }, dayName, profile).week, d => d === dayName, profile, calibrates(mesocycle), hold, mesocycle)

  return {
    mesocycle: holdLatePregnancyWeeks(mesocycle.map(w => (w.week_number === weekNumber ? settled : w)), profile, hold,
      // Only the day rebuilt is rewritten; every other day stays as it was.
      (w, d) => !(w === weekNumber && d === dayName)),
    changed: true,
    replaced,
    kept,
    mainLift: mainLift?.name ?? null,
  }
}
