// ---------------------------------------------------------------------------
// Bring an existing plan back under a ceiling the trainee already stated.
//
// WHY A PLAN CAN BE OVER ITS OWN CEILING AT ALL. App.tsx's restoreSession
// rebuilt the profile column by column and never named max_dumbbell_kg,
// max_single_implement_kg or max_improvised_kg — so a stated ceiling was
// written to Postgres correctly and read back as undefined on every reload.
// Every plan generated after someone answered "my dumbbells go to 24kg" was
// generated as though they never had.
//
// Restoring those columns fixes the NEXT plan. It does nothing for the
// sixteen weeks someone is already in the middle of, which is why this
// exists — Ashley's ruling when the choice was put to her: "rebuild the plan
// against it", over waiting for the next generation (a trainee keeps getting
// weights they cannot load for up to sixteen weeks) and over a confirm card
// (nothing moves without a yes, but it is another card on open).
//
// DETECTED BY THE VIOLATION, NOT BY A MARKER. There is no flag saying "this
// plan was built while the ceiling was invisible", and adding one would only
// be true going forward. What is checkable is the thing that actually
// matters: is any prescribed load above what this person said they own. That
// is self-correcting — it fires exactly when there is something to fix, and
// stays quiet once there isn't, so it is safe to run on every load.
//
// No new rebuild path. rebuildAgainstProfile already takes the profile, and
// the profile now carries the ceiling, so the ceiling applies simply by
// rebuilding — the same route rebuildForWeightBasis takes for a weight that
// became known late.
// ---------------------------------------------------------------------------

import { statedCeilingKg, prescribeLoad } from './load-prescription'
import { getExerciseEntry } from './exercise-db'
import { deloadUnderCeilingKg, deloadPulledByCeilingKg } from './weight-ceiling'
import { phaseOfLabel } from './periodization'
import { contextNow, rebuildAgainstProfile, type PlanEditContext } from './plan-adaptations'
import { writeForApp } from './plan-live'
import './mesocycle-persistence' // (what a plan write is sent through)
import type { MesocycleWeek, UserProfile } from './types'

export interface CeilingViolation {
  weekNumber: number
  day: string
  exercise: string
  prescribedKg: number
  ceilingKg: number
}

export interface CeilingReconcileResult {
  mesocycle?: MesocycleWeek[]
  messages: string[]
  violations: CeilingViolation[]
}

/**
 * Every prescribed load above what this trainee said they can actually load.
 *
 * Exported for the gate and for the message — the count is what tells someone
 * this was worth doing, and a rebuild that reports "3 lifts" when it changed
 * 30 would be its own small lie.
 */
export function findCeilingViolations(
  mesocycle: MesocycleWeek[],
  profile: UserProfile,
  fromWeek: number,
  /**
   * ONLY ROWS THE REBUILD CAN CHANGE (the lead's #8, 12 Dec 2026): a day before today, trained or closed is the record
   * and stays as it is, so it is never counted, or the sweep would find it again on every open and say so every time.
   */
  mayChange: (weekNumber: number, dayName: string) => boolean = () => true,
): CeilingViolation[] {
  const out: CeilingViolation[] = []
  for (const week of mesocycle) {
    // Past weeks are history. Rewriting a load someone already trained
    // against would change what their own logs are measured against.
    if (week.week_number < fromWeek) continue
    for (const day of week.days) {
      if (!mayChange(week.week_number, day.day)) continue
      for (const ex of day.exercises ?? []) {
        if (ex.suggested_load_kg == null) continue
        const entry = getExerciseEntry(ex.name)
        if (!entry) continue
        const ceiling = statedCeilingKg(entry, profile)
        if (ceiling == null || ex.suggested_load_kg <= ceiling) continue
        out.push({
          weekNumber: week.week_number,
          day: day.day,
          exercise: ex.name,
          prescribedKg: ex.suggested_load_kg,
          ceilingKg: ceiling,
        })
      }
    }
  }
  return out
}

/**
 * Check-on-load sweep, same convention as block-consistency's
 * checkForConsistencyHold: returns the patched weeks and a message for the
 * dashboard's adaptation banner, and persists what it changed.
 *
 * Idempotent by construction — after a rebuild there are no violations left,
 * so the next load finds nothing and says nothing.
 */
export async function reconcileToStatedCeilings(
  profileId: string,
  mesocycle: MesocycleWeek[],
  profile: UserProfile,
  exclusions: string[],
  currentWeek: number,
  /** Which days are already trained — a rebuild never rewrites one. */
  context: PlanEditContext,
): Promise<CeilingReconcileResult> {
  // Said only once it is saved, and worked out again if he changed the plan meanwhile (plan-live.ts).
  const r = await writeForApp(profileId, mesocycle, { profile, exclusions }, async (plan, who) => {
    // (What is trained is read again for a plan that has something to put right: a set may have been logged since it was read.)
    if (findCeilingViolations(plan, who.profile, currentWeek).length === 0) return null
    const done = await underCeilings(profileId, plan, who.profile, who.exclusions, currentWeek, await contextNow(context, who.profile, plan))
    return done.mesocycle ? { next: done.mesocycle, value: done } : null
  })
  return r.landed ? { ...r.value, mesocycle: r.plan } : { messages: [], violations: [] }
}
async function underCeilings(profileId: string, mesocycle: MesocycleWeek[], profile: UserProfile, exclusions: string[], currentWeek: number, context: PlanEditContext): Promise<CeilingReconcileResult> {
  // A failed read refuses, as every rebuild road does (R3), and QUIETLY: the start-up chain goes on to its next check.
  if (context.readFailed) return { messages: [], violations: [] }
  const mayChange = (weekNumber: number, dayName: string) => !context.isProtected(weekNumber, dayName)
  const violations = findCeilingViolations(mesocycle, profile, currentWeek, mayChange)
  if (violations.length === 0) return { messages: [], violations: [] }

  const weekNumbers = [...new Set(violations.map(v => v.weekNumber))].sort((a, b) => a - b)
  // Seeded on the ceilings themselves, so the same plan and the same stated
  // numbers always produce the same rebuild — the convention
  // rebuildForWeightBasis follows and for the same reason.
  const seedKey = `stated-ceiling:${profileId}:${profile.max_dumbbell_kg ?? '-'}:${profile.max_single_implement_kg ?? '-'}:${profile.max_improvised_kg ?? '-'}`
  // A STATED LIMIT RE-PRICES, it does not re-pick: his lifts stay wherever they still fit (keep-his-lifts.ts).
  const fresh = await rebuildAgainstProfile(profile, exclusions, mesocycle, weekNumbers, context, seedKey)
  const { keepAfterRebuild, profileForWeeks } = await import('./keep-his-lifts')
  const kept = await keepAfterRebuild(mesocycle, fresh, { liveWeek: weekNumbers[0], exclusions, profileFor: profileForWeeks(profile, context, fresh, context.calendar.planCreatedAt, context.calendar.today), planCreatedAt: context.calendar.planCreatedAt, loadCarries: false })
  // A ROW THE ROAD KEPT AS IT WAS (a session he moved, still owed, or one he placed himself) is re-priced too, through
  // prescribeLoad (buildReplacementSlot, where every clamp lives), so nothing it can change is left over the limit.
  const rebuilt = await repriceOverCeiling(kept, profile, currentWeek, mayChange, context.calendar.planCreatedAt)

  // NO LOOP, AND A TRUE MESSAGE (#8): every row it counted is one it may change, and the re-price above brings each one
  // under (measured: 179 of 179 at a 1 kg limit), so a second open finds nothing and the message counts what it did.
  // EVERY WEEK THE ROAD CHANGED IS SAVED (B5e, the lead's review F3): the 28-week hold's pass at the end can change a
  // week with no row over the limit (a later week held to a re-priced one), and saving only the weeks with a violation
  // left those changes on screen and never in the store, so the next open read the old numbers back.

  // SAY WHY. Weights changing on open with no explanation is the app moving
  // numbers under someone. Names the trainee's own number back to them, so it
  // reads as the app finally listening rather than deciding something.
  const lifts = new Set(violations.map(v => v.exercise))
  const liftWord = lifts.size === 1 ? [...lifts][0] : `${lifts.size} lifts`
  const heaviest = Math.max(...violations.map(v => v.ceilingKg))
  const messages = [
    `You told me your heaviest is ${heaviest}kg, and your plan had ${liftWord} above that — I've brought ${lifts.size === 1 ? 'it' : 'them'} back down to what you've actually got.`,
  ]

  return { mesocycle: rebuilt, messages, violations }
}

/** The weeks of `after` that differ from the same week in `before` (by content: a road may hand back a new object for
 *  a week it did not change). */
export function weeksChangedBy(before: MesocycleWeek[], after: MesocycleWeek[]): MesocycleWeek[] {
  return after.filter(w => { const was = before.find(o => o.week_number === w.week_number); return !was || JSON.stringify(was) !== JSON.stringify(w) })
}

/** Every row the rebuild may change that is still over his stated limit, re-priced through prescribeLoad. */
export async function repriceOverCeiling(
  weeks: MesocycleWeek[],
  profile: UserProfile,
  fromWeek: number,
  mayChange: (weekNumber: number, dayName: string) => boolean,
  planCreatedAt: string | null | undefined,
): Promise<MesocycleWeek[]> {
  const over = findCeilingViolations(weeks, profile, fromWeek, mayChange)
  if (over.length === 0) return weeks
  const { buildReplacementSlot, isMainLiftSlot, calibrates } = await import('./mesocycle-edit')
  const { latePregnancyHold, holdLatePregnancyWeeks } = await import('./late-pregnancy-hold')
  const planCalibrates = calibrates(weeks)
  // From 28 weeks pregnant the weights hold: weeks dated from the plan start, the pass at the end (late-pregnancy-hold.ts).
  const hold = latePregnancyHold(profile, weeks, planCreatedAt)
  const out: MesocycleWeek[] = []
  // A DELOAD WEEK THE ROAD MAY CHANGE is read whole: a row under the limit still comes down to its share of a clamped
  // loading week (deloadPulledByCeilingKg, the lead's review of W3, item 9).
  const deloadInReach = (week: MesocycleWeek, day: { day: string }) => !!week.is_deload && week.week_number >= fromWeek && mayChange(week.week_number, day.day)
  for (const week of weeks) {
    if (!over.some(v => v.weekNumber === week.week_number) && !week.days.some(d => deloadInReach(week, d))) { out.push(week); continue }
    const days = []
    for (const day of week.days) {
      if (!over.some(v => v.weekNumber === week.week_number && v.day === day.day) && !deloadInReach(week, day)) { days.push(day); continue }
      const exercises = []
      for (const ex of day.exercises) {
        const entry = getExerciseEntry(ex.name)
        const ceiling = entry ? statedCeilingKg(entry, profile) : null
        const isOver = entry && ceiling != null && ex.suggested_load_kg != null && ex.suggested_load_kg > ceiling
        const pulled = !isOver && entry && ceiling != null && ex.suggested_load_kg != null && deloadInReach(week, day)
          ? deloadPulledByCeilingKg(weeks, week.week_number, ex.name, ex.suggested_load_kg, ceiling) : null
        if (pulled != null) {
          const load = prescribeLoad(entry!, profile, { forceStartingWeightKg: pulled, targetRpeLabel: ex.intensity ?? '', repRangeLabel: ex.reps, sets: ex.sets, phase: phaseOfLabel(week.phase_label) ?? undefined })
          exercises.push({ ...ex, suggested_load: load.display, suggested_load_kg: load.starting_weight_kg, per_set_load: load.per_set, load_guidance: load.basis })
          continue
        }
        // A ROW OUTSIDE THE TESTING WEEK IS CLAMPED TO THE LIMIT (the lead's review, 18 Dec 2026; CSCS, the lead's): re-priced
        // through the replacement road it took the testing week's find-your-weight price and could print below the week
        // before. Clamped through prescribeLoad (rounding, units, per-set rows and every other clamp), its four fields
        // together; everything else about the row stays.
        // A DELOAD ROW keeps its fraction of the clamped loading weight (deloadUnderCeilingKg; the lead's third review),
        // never the limit itself. The week's phase goes in, so the per-set ramp a strength week prints stays.
        if (isOver && !week.isCalibrationWeek) {
          const kg = week.is_deload ? deloadUnderCeilingKg(weeks, week.week_number, ex.name, ex.suggested_load_kg!, ceiling!) : ceiling!
          const load = prescribeLoad(entry!, profile, { forceStartingWeightKg: kg, targetRpeLabel: ex.intensity ?? '', repRangeLabel: ex.reps, sets: ex.sets, phase: phaseOfLabel(week.phase_label) ?? undefined })
          exercises.push({ ...ex, suggested_load: load.display, suggested_load_kg: load.starting_weight_kg, per_set_load: load.per_set, load_guidance: load.basis })
          continue
        }
        exercises.push(isOver
          // The same lift, re-priced: what it stands in for and what he swapped it for stay with it.
          ? { ...(await buildReplacementSlot(ex, entry, profile, week, isMainLiftSlot(ex), planCalibrates, undefined, hold)), ...(ex.stands_in_for ? { stands_in_for: ex.stands_in_for } : {}), ...(ex.swapped_for ? { swapped_for: ex.swapped_for } : {}) }
          : ex)
      }
      days.push({ ...day, exercises })
    }
    out.push({ ...week, days })
  }
  return holdLatePregnancyWeeks(out, profile, hold, (weekNumber, day) => !mayChange(weekNumber, day))
}
