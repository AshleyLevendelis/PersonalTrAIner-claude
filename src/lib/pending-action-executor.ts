// ---------------------------------------------------------------------------
// VISION-ARCHITECTURE.md §2.2/§2.5 — executes a CLAIMED pending_actions row
// against the real edit layers. Mirrors, rather than reuses, App.tsx's
// handleSwapExercise/handleBanExercise persistence branches: those are
// closures over App.tsx's setMesocycle state setter, which this module
// (called from ChatAssistant, a sibling of App.tsx) has no access to — the
// caller supplies the current mesocycle and receives the updated one back,
// same shape as swapExerciseInMesocycle's own pure contract.
//
// Every function here is called ONLY after claimPendingAction has already
// won the confirm-exactly-once race (§2.5) — this module does not itself
// guard against double-execution, that's the claim's job.
// ---------------------------------------------------------------------------

import { lighterTypesDay } from './training-format'
import { isWorkoutType } from './enjoyed-training'
import { plansWithinHardDayBudget } from './hard-days'
import { didNotSave, DAY_MOVE, EASE_OFF_HALF_SAVED, enjoyedTrainingNames } from './coach-voice'
import { adjustDayVolumeAdvised, describeVolumeChange, isVolumeAdjustable, type VolumeDirection } from './volume-adjust'
import { rebuildFromCurrentWeek, rebuiltLine, rebuildKeepsLifts, rebuildLoadCarries } from './plan-invalidation'
import { updateProfileField } from './profile-store'
import { isMissingColumnError } from './missing-column'
import { isRunningGoal, runningGoalLabel, raceDateWords } from './running'
import type { MesocycleWeek, UserProfile, WorkoutDay, EquipmentAccess, TrainingStyle, FitnessGoal, ConcurrentActivity, SessionDuration } from './types'
import { describeActivity, activityCountsAsLoad } from './concurrent-activity'
import { swapExerciseInMesocycle, type SwapScope } from './mesocycle-edit'
import { removeExerciseFromSession, removeAddedSession, moveExerciseInSession, addExerciseToSession, peerProgrammingFor } from './session-edit'
import { settleWeek } from './settle-week'
import { rebuildDayAroundMainLift } from './session-rebuild'
import type { SessionKindOffer } from './session-kind'
import { shortenOrFloor } from './exercise-plan'
import { saveMesocycle, saveMesocycleWeek, saveScopedEdit, weeksTouchedByScope, restoreMesocycle } from './mesocycle-persistence'
import { addStandingExclusions, planSaveFailureText, BansUnreadError } from './standing-exclusions'
import { getExerciseEntry } from './exercise-db'
import { swapPoolMeal, clearMealPick, getMealPicksForDate, getMealPicksForDates, setMealPick, USER_REQUESTED_TAG, type MealSlotName } from './meal-store'
import { supabase } from './supabase'
import { setSessionMove, setDeliberateRest, setMarkedMissed, setSwappedForActivity } from './daily-tracking'
import { saveCardioLog, deleteCardioLogsMatching } from './cardio-log-store'
import { cardioReadback } from './cardio-effort'
import { alsoDoingIsLoggable, type AlsoDoing } from './session-move'
import type { MealAdditionPayload } from './meal-addition'
import { takeOffEaten, putBackEaten, logCorrected, undoEatenCorrection } from './eaten-correction'
import type { MealMovePayload } from './meal-move'
import type { MealDayMovePayload, MealDayMoveLeg } from './meal-day-move'
import { STYLE_OPTIONS, DURATION_OPTIONS, GOAL_OPTIONS } from './onboarding-slots'
import { substituteForInjury, substituteForEquipment, rebuildForInjury, dayChangesBetween, withFormatsLeft, type AdaptationRecord, type PlanEditContext } from './plan-adaptations'
import { planDaysInWindow, type PlanDayOnDate } from './plan-guard'
import type { PendingActionReceipt } from './pending-actions-store'
import { wontText } from './fact-display'
import { blockShape } from './timer-engine'

/**
 * THE PLAN TO DRAW AFTER A CONFIRM: the one that was SAVED, never the one that was attempted (27 Oct 2026).
 *
 * Nine executors hand back the edited plan whether or not the save landed, and the chat drew it: the receipt said
 * "didn't save" over a screen showing the change, a reload quietly put it back, and the next edit of that week could
 * save it without anyone choosing it. A multi-week change can also land some weeks and not others, so neither the
 * attempt nor the pre-image is then the truth: the stored plan is read back. If that read fails too (the connection
 * is gone), the plan as it was before the change is the last one known to be saved.
 */
export async function planAsSaved(
  profileId: string | undefined,
  result: { mesocycle: MesocycleWeek[]; preImage?: MesocycleWeek[]; receipt: { failed: unknown[] } },
  before: MesocycleWeek[],
): Promise<MesocycleWeek[]> {
  return (await planAsSavedRead(profileId, result, before)).weeks
}

/**
 * planAsSaved, and whether what it hands back IS the stored plan (B6 fifth review): a half-saved change says "your plan
 * now shows what was saved" only when the read-back landed; a failed read draws the plan from before.
 */
export async function planAsSavedRead(
  profileId: string | undefined,
  result: { mesocycle: MesocycleWeek[]; preImage?: MesocycleWeek[]; receipt: { failed: unknown[] } },
  before: MesocycleWeek[],
): Promise<{ weeks: MesocycleWeek[]; readBack: boolean }> {
  if (result.receipt.failed.length === 0) return { weeks: result.mesocycle, readBack: true }
  const stored = profileId ? await restoreMesocycle(profileId).catch(() => null) : null
  return stored ? { weeks: stored.weeks, readBack: true } : { weeks: result.preImage ?? before, readBack: false }
}

export interface ExerciseSwapPayload {
  weekNumber: number
  dayName: string
  /**
   * The weekday this session is SHOWN on, when it is not the plan row's own
   * name — Monday's session moved to Friday is `dayName: 'Monday'`,
   * `sayDay: 'Friday'`. Never a key; only ever read to word a receipt.
   */
  sayDay?: string
  /** The date the session is on, when the coach named a day other than today (device test B1): the receipt names it. */
  date?: string
  exIndex: number
  oldExerciseName: string
  newExerciseName: string
  /** Card copy always says "today" / "rest of block" — never "permanent" (LAYOUT-DESIGN.md D3) — but the value passed to swapExerciseInMesocycle is the real SwapScope string literal. */
  scope: SwapScope
}

export interface ExerciseSwapResult {
  mesocycle: MesocycleWeek[]
  preImage: MesocycleWeek[]
  receipt: PendingActionReceipt
}

/**
 * Mirrors App.tsx's handleSwapExercise exactly: 'today' persists one week
 * via saveMesocycleWeek, any other scope persists every touched week in the
 * current block via Promise.all. preImage is captured BEFORE the swap runs
 * — swapExerciseInMesocycle is pure (returns a new array, never mutates its
 * input), so the caller's own `mesocycle` reference IS the pre-image; no
 * structuredClone needed.
 */
export async function executeExerciseSwap(
  profile: UserProfile,
  mesocycle: MesocycleWeek[],
  payload: ExerciseSwapPayload,
  /** The hard stops, checked again at confirm (advise-then-allow fix 17): the profile carrying his injuries and any
   *  ease-off, and his never-again list. The card checked them; they may have changed while it sat. */
  stops?: { profile: UserProfile; exclusions: string[]; latestDate: string },
  /** The plan's start as every screen reads it: the late-pregnancy hold dates its weeks from it (the lead's R1). */
  planCreatedAt?: string | null,
): Promise<ExerciseSwapResult> {
  const preImage = mesocycle
  // A near-copy is found by its name only once its table is loaded (it is fetched on its own, after first paint).
  await (await import('./near-copies-loader')).ensureNearCopies()
  const newExercise = getExerciseEntry(payload.newExerciseName)
  if (stops && newExercise) {
    const { swapHardStop } = await import('./swap-advice')
    const stop = swapHardStop(newExercise, stops.profile, stops.exclusions, stops.latestDate)
    if (stop) return { mesocycle, preImage, receipt: { landed: [], failed: [{ op: 'propose_exercise_swap', error: stop }] } }
  }
  if (!newExercise) {
    return {
      mesocycle,
      preImage,
      receipt: { landed: [], failed: [{ op: 'propose_exercise_swap', error: `"${payload.newExerciseName}" is no longer a recognized exercise` }] },
    }
  }
  // A NEAR-COPY HE PICKED GOES IN (his ruling 28 Nov 2026, "Yes, with a note"), priced from the lift it is a version of.

  const updatedMesocycle = await swapExerciseInMesocycle({
    mesocycle,
    profile,
    planCreatedAt,
    currentWeekNumber: payload.weekNumber,
    dayName: payload.dayName,
    exIndex: payload.exIndex,
    newExercise,
    scope: payload.scope,
  })

  if (!profile.id) {
    return { mesocycle: updatedMesocycle, preImage, receipt: { landed: [], failed: [{ op: 'save', error: 'No profile to save against' }] } }
  }

  try {
    // ONE SAVER. This inlined the scope branch that saveScopedEdit exists to
    // own — a byte-for-byte copy of it, under a comment promising it "mirrors
    // handleSwapExercise exactly", which is a promise nothing checked. The
    // other three executors in this file already call the shared one. No
    // behaviour changes here; what goes is the second copy that could drift.
    await saveScopedEdit(profile.id, updatedMesocycle, payload.weekNumber, payload.scope)
  } catch (err) {
    console.error('executeExerciseSwap: persisting swap failed', err)
    return {
      mesocycle: updatedMesocycle,
      preImage,
      receipt: { landed: [], failed: [{ op: 'save', error: planSaveFailureText(err, didNotSave('The swap')) }] },
    }
  }

  return {
    mesocycle: updatedMesocycle,
    preImage,
    receipt: { landed: [`${payload.oldExerciseName} → ${payload.newExerciseName}`], failed: [] },
  }
}

export interface ExerciseRemovePayload {
  weekNumber: number
  dayName: string
  /**
   * The weekday this session is SHOWN on, when it is not the plan row's own
   * name — Monday's session moved to Friday is `dayName: 'Monday'`,
   * `sayDay: 'Friday'`. Never a key; only ever read to word a receipt.
   */
  sayDay?: string
  exIndex: number
  exerciseName: string
  scope: SwapScope
  /**
   * THE WHOLE SESSION HE ADDED goes (his live report, 5 Dec 2026): the day back as the plan had it, and a rest he
   * declared over it cleared, since the plan never asked for anything that day. Absent for an ordinary removal.
   */
  wholeAddedSession?: { date: string; restChosen: boolean; working?: number }
}

export interface ExerciseAddPayload {
  weekNumber: number
  dayName: string
  /**
   * The weekday this session is SHOWN on, when it is not the plan row's own
   * name — Monday's session moved to Friday is `dayName: 'Monday'`,
   * `sayDay: 'Friday'`. Never a key; only ever read to word a receipt.
   */
  sayDay?: string
  exerciseName: string
  scope: SwapScope
}

/**
 * A ban is the widest edit in the app: every week of every block, and a slot
 * can vanish entirely where no substitute exists. There is no weekNumber and no
 * scope, deliberately — those would imply it could be narrower, and it cannot.
 */
export interface ExerciseBanPayload {
  exerciseName: string
  /** Sessions the ban will touch, counted when the card was built — for the receipt. */
  sessionsAffected: number
}

export interface ExerciseReorderPayload {
  weekNumber: number
  dayName: string
  /**
   * The weekday this session is SHOWN on, when it is not the plan row's own
   * name — Monday's session moved to Friday is `dayName: 'Monday'`,
   * `sayDay: 'Friday'`. Never a key; only ever read to word a receipt.
   */
  sayDay?: string
  fromIndex: number
  toIndex: number
  exerciseName: string
  /** What it ends up next to, for the receipt — resolved by the caller. */
  neighbourName?: string
  /**
   * Which side of the neighbour they ASKED for. Not derivable from the
   * indexes: moving an exercise DOWN the list to sit before something has
   * toIndex > fromIndex, so reading the direction off the arithmetic told a
   * person who said "before the bench press" that it now sits after it.
   */
  placement?: 'before' | 'after'
  scope: SwapScope
}

export interface SessionEditExecResult {
  mesocycle: MesocycleWeek[]
  preImage: MesocycleWeek[]
  receipt: PendingActionReceipt
}

/**
 * Take one exercise out of a session. The pure decision is session-edit's; this
 * shell persists it and writes the receipt. Its refusals (a session that would
 * fall below the floor, a slot that has rotated away) come back as a FAILED
 * receipt rather than a thrown error, so the card says why.
 */
export async function executeExerciseRemove(
  profile: UserProfile,
  mesocycle: MesocycleWeek[],
  payload: ExerciseRemovePayload,
): Promise<SessionEditExecResult> {
  const preImage = mesocycle
  const whole = payload.wholeAddedSession
  const result = whole
    ? removeAddedSession({ mesocycle, weekNumber: payload.weekNumber, dayName: payload.dayName, scope: payload.scope })
    : removeExerciseFromSession({
      mesocycle, profile,
      weekNumber: payload.weekNumber, dayName: payload.dayName,
      exIndex: payload.exIndex, scope: payload.scope,
    })
  if (!result.changed) {
    return { mesocycle, preImage, receipt: { landed: [], failed: [{ op: 'propose_exercise_remove', error: result.refusal ?? "That couldn't be removed" }] } }
  }
  if (!profile.id) {
    return { mesocycle: result.mesocycle, preImage, receipt: { landed: [], failed: [{ op: 'save', error: 'No profile to save against' }] } }
  }
  try {
    await saveScopedEdit(profile.id, result.mesocycle, payload.weekNumber, payload.scope)
  } catch (err) {
    console.error('executeExerciseRemove: persisting failed', err)
    return { mesocycle: result.mesocycle, preImage, receipt: { landed: [], failed: [{ op: 'save', error: planSaveFailureText(err, didNotSave('That')) }] } }
  }
  // A rest he declared over a day the plan rests is cleared with the session (it is a plan rest day again).
  if (whole?.restChosen) await setDeliberateRest(profile.id, whole.date, false)
  return {
    mesocycle: result.mesocycle, preImage,
    receipt: { landed: [whole ? `${payload.dayName}: the ${payload.exerciseName} session you added removed, back to a rest day` : `${payload.dayName}: ${payload.exerciseName} removed`], failed: [] },
  }
}

/**
 * Put one exercise INTO a session. The pure decision is session-edit's; this
 * shell resolves the movement, prices it and persists.
 *
 * THE RESOLUTION IS THE SAFETY STEP AND IT HAPPENS HERE, NOT IN THE MODEL.
 * The coach sends a NAME in the user's words; `getConstrainedPool` is what
 * decides whether that name is something this person can be prescribed, with
 * their equipment and their injuries. A movement that is not in the pool is
 * refused — so a hallucinated exercise, or a real one this profile is
 * filtered out of, fails closed instead of entering the plan.
 *
 * Pricing happens here rather than in the card for the reason recorded on the
 * swap path: the builder is synchronous, and previewing a number that confirm
 * supersedes anyway would duplicate real logic to be approximately wrong.
 */
export async function executeExerciseAdd(
  profile: UserProfile,
  mesocycle: MesocycleWeek[],
  payload: ExerciseAddPayload,
  /** The bans, passed in rather than read off the profile — the same way the
   *  injury and equipment executors take theirs, because the live list is the
   *  one the chat surface holds, not a stale copy on the profile row. */
  exclusions: string[],
  /** The last day the addition reaches, for the from-28-weeks rules. REQUIRED (the lead's review, 28 Nov 2026): a
   *  default of today let the rules be judged too early, and a far-future default fired them at 12 weeks. */
  latestDate: string,
  /** The plan's start as every screen reads it: the late-pregnancy hold dates the added-to week from it (the lead's R4). */
  planCreatedAt: string | null | undefined,
): Promise<SessionEditExecResult> {
  const preImage = mesocycle
  const fail = (error: string): SessionEditExecResult =>
    ({ mesocycle, preImage, receipt: { landed: [], failed: [{ op: 'propose_exercise_add', error }] } })

  const { mapTier } = await import('./exercise-plan')
  const { resolveAdditionAnywhere } = await import('./exercise-add-candidates')
  // RE-RESOLVED AT CONFIRM, not trusted from the payload. The card may have
  // been sitting for a while, and equipment or injuries can have changed under
  // it — the same reason every other confirm re-runs its edit rather than
  // replaying a stored diff.
  // The card's own lookup (28 Nov 2026): anything in the catalogue, the hard stops (injury, pregnancy, never-again)
  // checked again here because they may have changed since the card was made.
  // A machine version or a near-copy (his "Yes, with a note") is outside the catalogue the lookup searches: found by
  // its exact name (the card named it), and that name wins, as on the card.
  await (await import('./near-copies-loader')).ensureNearCopies()
  const byName = getExerciseEntry(payload.exerciseName)
  const looked = byName?.log_only ? null : resolveAdditionAnywhere(payload.exerciseName, profile, exclusions, latestDate)
  const found = looked ?? (byName ? { entry: byName, warnings: [] } : null)
  if (!found) return fail(`I couldn't find ${payload.exerciseName} in the exercise list.`)
  if ('stop' in found) return fail(found.stop)
  const entry = found.entry
  // ONE HARD-STOP RULE (swap-advice.ts), at the last day the addition reaches.
  const { swapHardStop } = await import('./swap-advice')
  const stop = swapHardStop(entry, profile, exclusions, latestDate)
  if (stop) return fail(stop.replace("so I won't swap it in", "so I won't put it in").replace('and I can swap it in', 'and I can add it'))

  const week = mesocycle.find(w => w.week_number === payload.weekNumber)
  const day = week?.days.find(d => d.day === payload.dayName)
  if (!day) return fail("I couldn't find that day on your plan.")

  const programming = peerProgrammingFor(day.exercises, mapTier(entry.mechanics_tier))
  if (!programming) return fail(`${payload.dayName} is a rest day. Make it a training day first, then add to it.`)

  // Priced as the screen prices it, by the one function both call (docs/plans/added-lift-price.md).
  const { priceAddedLift } = await import('./mesocycle-edit')
  const { latePregnancyHold } = await import('./late-pregnancy-hold')
  const load = await priceAddedLift(entry, profile, programming, week, mesocycle, latePregnancyHold(profile, mesocycle, planCreatedAt))

  const result = addExerciseToSession({
    mesocycle, profile,
    weekNumber: payload.weekNumber, dayName: payload.dayName,
    entry, load, scope: payload.scope,
  })
  if (!result.changed) return fail(result.refusal ?? "That couldn't be added")
  if (!profile.id) {
    return { mesocycle: result.mesocycle, preImage, receipt: { landed: [], failed: [{ op: 'save', error: 'No profile to save against' }] } }
  }
  try {
    await saveScopedEdit(profile.id, result.mesocycle, payload.weekNumber, payload.scope)
  } catch (err) {
    console.error('executeExerciseAdd: persisting failed', err)
    return { mesocycle: result.mesocycle, preImage, receipt: { landed: [], failed: [{ op: 'save', error: planSaveFailureText(err, didNotSave('That')) }] } }
  }
  return {
    mesocycle: result.mesocycle, preImage,
    receipt: { landed: [`${payload.dayName}: ${entry.name} added`], failed: [] },
  }
}

/**
 * BAN ONE EXERCISE, EVERYWHERE — the coach's half of the button on the exercise
 * row, wired 14 Sep 2026 on Ashley's instruction.
 *
 * It was the LAST thing a screen could do that chat could not, and it was left
 * out on purpose: `ban_exercise` was declared to the model, then declined by
 * the handler with "use the ban button on the exercise itself". That decline
 * was itself a safety fix — before it, whatever the model sent was echoed back
 * as if it had happened.
 *
 * THE SAME TWO WRITES THE SCREEN MAKES, in the same order, because a ban that
 * rewrote the plan without recording the preference would come back at the next
 * regeneration:
 *   1. a user_facts row (an independent INSERT, so two bans cannot clobber each
 *      other the way a shared array column did), then
 *   2. the rebuilt mesocycle, every week, saved whole.
 * If the fact lands and the plan save fails, the ban is still real and the
 * receipt says exactly that rather than the generic "didn't save" — the same
 * distinction App.tsx draws, for the same reason: otherwise someone re-taps a
 * thing that already worked.
 */
export async function executeExerciseBan(
  profile: UserProfile,
  mesocycle: MesocycleWeek[],
  payload: ExerciseBanPayload,
  /** The live ban list, passed in rather than read off the profile — as the add,
   *  injury and equipment executors all take theirs. */
  exclusions: string[] = [],
  /** Preserved so a ban does not rewind live-week detection to week 1. */
  planCreatedAt?: string,
): Promise<SessionEditExecResult> {
  const preImage = mesocycle
  const fail = (error: string): SessionEditExecResult =>
    ({ mesocycle, preImage, receipt: { landed: [], failed: [{ op: 'propose_exercise_ban', error }] } })

  const name = payload.exerciseName
  if (!profile.id) return fail('No profile to save against')
  if (exclusions.some(e => e.toLowerCase() === name.toLowerCase())) {
    return fail(`${name} is already on your never-again list.`)
  }
  if (mesocycle.length === 0) return fail("Your plan hasn't loaded yet — give it a moment and ask me again.")

  const { createFact } = await import('./memory-store')
  try {
    await createFact({
      profileId: profile.id,
      kind: 'exercise_preference',
      source: 'chat',
      rawPhrase: name,
      displayText: wontText('exercise_preference', name),
      polarity: 'dislike',
      hardness: 'hard',
      resolvedRefs: [name],
    })
    // THE BAN IS HIS FROM THIS MOMENT on every road (P3e item 1), not from the app's next read of his memory.
    addStandingExclusions([name])
  } catch (err) {
    console.error('executeExerciseBan: recording the ban failed', err)
    return fail(`Couldn't save that — ${name} hasn't been removed. Check your connection and try again.`)
  }

  const updated = [...new Set([...exclusions, name])]
  const { banExerciseFromMesocycle } = await import('./mesocycle-edit')
  // Sessions already trained keep it (M35): the same guard the screen's ban loads.
  const { loadPlanEditContext } = await import('./plan-edit-context')
  const isProtected = (await loadPlanEditContext(profile, mesocycle, planCreatedAt ?? profile.created_at)).banGuard(name)
  const next = await banExerciseFromMesocycle({ mesocycle, profile, bannedName: name, exclusions: updated, isProtected, planCreatedAt: planCreatedAt ?? profile.created_at })

  try {
    // A BAN ADDS A HARD STOP (P3f): its plan rewrite never waits on the rest of his list being read; the open-time settle
    // brings any other ban in once it is.
    await saveMesocycle(profile.id, next, planCreatedAt ?? profile.created_at, { addsHardStop: true })
  } catch (err) {
    console.error('executeExerciseBan: persisting failed', err)
    // THE FACT LANDED, so the ban is real and survives — only this plan's
    // rewrite failed. Say that, not "didn't save".
    return {
      mesocycle: next, preImage,
      receipt: { landed: [`${name} won't be picked again`], failed: [{ op: 'save', error: `${name} won't be picked again, but this plan couldn't be updated — reopen the app to retry.` }] },
    }
  }
  return {
    mesocycle: next, preImage,
    receipt: { landed: [`${name} removed from ${payload.sessionsAffected} session${payload.sessionsAffected === 1 ? '' : 's'}, and never picked again`], failed: [] },
  }
}

/** Move one exercise earlier or later in its session. Superset partners travel together. */
export async function executeExerciseReorder(
  profile: UserProfile,
  mesocycle: MesocycleWeek[],
  payload: ExerciseReorderPayload,
): Promise<SessionEditExecResult> {
  const preImage = mesocycle
  const result = moveExerciseInSession({
    mesocycle, profile,
    weekNumber: payload.weekNumber, dayName: payload.dayName,
    fromIndex: payload.fromIndex, toIndex: payload.toIndex, scope: payload.scope,
  })
  if (!result.changed) {
    return { mesocycle, preImage, receipt: { landed: [], failed: [{ op: 'propose_exercise_reorder', error: result.refusal ?? "That couldn't be moved" }] } }
  }
  if (!profile.id) {
    return { mesocycle: result.mesocycle, preImage, receipt: { landed: [], failed: [{ op: 'save', error: 'No profile to save against' }] } }
  }
  try {
    await saveScopedEdit(profile.id, result.mesocycle, payload.weekNumber, payload.scope)
  } catch (err) {
    console.error('executeExerciseReorder: persisting failed', err)
    return { mesocycle: result.mesocycle, preImage, receipt: { landed: [], failed: [{ op: 'save', error: planSaveFailureText(err, didNotSave('That')) }] } }
  }
  const where = payload.neighbourName ? ` — now ${payload.placement ?? 'next to'} ${payload.neighbourName}` : ''
  return {
    mesocycle: result.mesocycle, preImage,
    receipt: { landed: [`${payload.dayName}: ${payload.exerciseName} moved${where}`], failed: [] },
  }
}

/**
 * Undo for both, and for the same reason the swap's undo is shaped this way:
 * restore the pre-image through the SAME persistence branch the forward write
 * used, or a 'permanent' edit leaves the block's later weeks holding the new
 * shape while week one goes back.
 */
export async function undoSessionEdit(
  profileId: string,
  preImage: MesocycleWeek[],
  weekNumber: number,
  scope: SwapScope,
  mesocycleCreatedAt: string,
): Promise<void> {
  if (scope === 'today') {
    const week = preImage.find(w => w.week_number === weekNumber)
    if (week) await saveMesocycleWeek(profileId, week)
  } else {
    await saveMesocycle(profileId, preImage, mesocycleCreatedAt)
  }
}

/** Restores a swap's pre-image exactly, replicating the same persistence branch the forward write used. */
export async function undoExerciseSwap(
  profileId: string,
  preImage: MesocycleWeek[],
  weekNumber: number,
  scope: SwapScope,
  mesocycleCreatedAt: string,
): Promise<void> {
  if (scope === 'today') {
    const week = preImage.find(w => w.week_number === weekNumber)
    if (week) await saveMesocycleWeek(profileId, week)
  } else {
    await saveMesocycle(profileId, preImage, mesocycleCreatedAt)
  }
}

/**
 * Restores a whole run of weeks from a pre-image — the undo behind
 * propose_volume_change and propose_schedule_change.
 *
 * Both write several weeks at once, so the swap's two-shape undo (one week
 * for 'today', the whole plan for 'permanent') doesn't fit. Deliberately
 * writes ONLY weeks at or beyond fromWeek: the pre-image holds the earlier
 * weeks too, and re-saving those would overwrite logged history with a copy
 * of itself for no reason — a write that can only do harm if anything moved.
 */
export async function undoWeekRangeChange(
  profileId: string,
  preImage: MesocycleWeek[],
  fromWeek: number,
): Promise<void> {
  for (const week of preImage) {
    if (week.week_number < fromWeek) continue
    await saveMesocycleWeek(profileId, week)
  }
}

export interface MealSwapPayload {
  slot: MealSlotName
  currentName?: string
  chooseName?: string
  /** An upcoming day from the strip; absent means today. The pick lands on this date and no other. */
  date?: string
}

export interface MealSwapResult {
  appliedName: string | null
  appliedMacros: { calories: number; protein: number; carbs: number; fat: number } | null
  receipt: PendingActionReceipt
}

/** swapPoolMeal is already the pure "choose an option" function (fix 5) — this just adds the honest failure surfacing a proposal's terminal state requires. */
export async function executeMealSwap(profileId: string, payload: MealSwapPayload): Promise<MealSwapResult> {
  const applied = await swapPoolMeal(profileId, payload.slot, payload.currentName, payload.chooseName)
  if (!applied) {
    return {
      appliedName: null,
      appliedMacros: null,
      receipt: { landed: [], failed: [{ op: 'propose_meal_swap', error: 'No other option is available in this slot' }] },
    }
  }
  return {
    appliedName: applied.name,
    appliedMacros: applied.macros,
    receipt: { landed: [`${payload.slot}: → ${applied.name}`], failed: [] },
  }
}

/**
 * Adds a VERIFIED meal option to a slot's pool.
 *
 * The payload carries the option verifyProposal already accepted (see
 * meal-addition.ts) — nothing is re-derived here and the model's own ingredient
 * quantities never reach the database. What was shown on the card is what gets
 * written.
 *
 * Deliberately NOT persistPools: that function deletes the slot's existing pool
 * before inserting, which is right for a regenerate and catastrophic for an
 * add — asking for one curry would silently delete the other four dinners.
 *
 * This owns the POOL write only. Making the meal that day's pick is the
 * caller's job, through the same onMealSwapApplied path a confirmed swap uses
 * — the one already proven to make a pick actually render. Two writers of the
 * same pick is how the swap receipt started claiming things the Nutrition tab
 * never showed. `poolIndex` comes back so the caller can undo this half if the
 * pick doesn't land.
 */
export async function executeMealAddition(
  profileId: string,
  payload: MealAdditionPayload,
): Promise<{ receipt: PendingActionReceipt; poolIndex: number | null }> {
  const { slot, option } = payload

  const { data: existing, error: readError } = await supabase
    .from('meal_plan_slots')
    .select('pool_index')
    .eq('profile_id', profileId)
    .eq('slot', slot)
    .order('pool_index', { ascending: false })
    .limit(1)

  if (readError) {
    return { receipt: { landed: [], failed: [{ op: 'propose_meal_addition', error: "Couldn't read your current meal options" }] }, poolIndex: null }
  }

  const nextIndex = (existing?.[0]?.pool_index ?? -1) + 1

  const { error: insertError } = await supabase.from('meal_plan_slots').insert({
    profile_id: profileId,
    slot,
    pool_index: nextIndex,
    name: option.name,
    ingredients: option.ingredients,
    macros: { kcal: option.macros.calories, protein: option.macros.protein, carbs: option.macros.carbs, fat: option.macros.fat },
    // Tagged as the user's own request so a later regeneration keeps it —
    // see USER_REQUESTED_TAG and Ashley's ruling in meal-store.ts.
    tags: [...(option.tags ?? []), USER_REQUESTED_TAG],
  })
  if (insertError) {
    return { receipt: { landed: [], failed: [{ op: 'propose_meal_addition', error: "Couldn't save the meal to your plan" }] }, poolIndex: null }
  }

  return { receipt: { landed: [`${slot}: + ${option.name}`], failed: [] }, poolIndex: nextIndex }
}

/**
 * A VERIFIED MEAL BECOMES THE SLOT'S MEAL — pool write, then pick, and the
 * pool write rolled back if the pick doesn't land.
 *
 * Lifted out of ChatAssistant so the Nutrition screen can run the identical
 * sequence rather than growing a second copy of it. The same reason
 * verifyProposal has one caller in meal-food-edit: an edit made by tapping a
 * row and the same edit made by asking the coach have to leave the plan in
 * the same state, and two implementations of "and then it becomes the meal"
 * is exactly how they stop doing that.
 *
 * `pick` is the caller's half, because who owns the on-screen state differs:
 * the chat routes today through the same callback a confirmed swap uses, the
 * screen through its own. It returns false if the pick failed.
 */
export async function applyMealOptionToSlot(
  profileId: string,
  payload: MealAdditionPayload,
  pick: (payload: MealAdditionPayload) => Promise<boolean>,
): Promise<{ receipt: PendingActionReceipt; poolIndex: number | null }> {
  // A CORRECTION OF A MEAL ALREADY EATEN reaches the eaten record too (eaten-correction.ts): the old entry comes off
  // first, so a change that cannot finish never leaves the meal counted twice or under the old numbers.
  const tookOff = await takeOffEaten(profileId, payload)
  if (tookOff === false) return { receipt: { landed: [], failed: [{ op: 'save', error: didNotSave('That change') }] }, poolIndex: null }

  const result = await executeMealAddition(profileId, payload)
  if (result.receipt.failed.length > 0) { putBackEaten(profileId, payload, tookOff); return result }

  const picked = await pick(payload)
  if (picked) { logCorrected(profileId, payload, tookOff); return result }

  // Roll the pool write back rather than leaving a meal in the plan that the
  // receipt is about to say couldn't be added. The exact pool_index came back
  // from the insert, so this removes the row it wrote and never a same-named
  // meal that was already there.
  await undoMealAddition(profileId, payload, result.poolIndex)
  putBackEaten(profileId, payload, tookOff)
  return { receipt: { landed: [], failed: [{ op: 'save', error: didNotSave('The meal') }] }, poolIndex: null }
}

/**
 * WHAT AN EDIT MADE ON THE NUTRITION SCREEN NEEDS TO BE PUT BACK (2 Nov 2026, the UX pass: every change offers Undo).
 * The exact pool row the edit wrote, and the pick the slot had before it (null when the slot showed the plan's own
 * choice), so Undo returns the slot to what she was looking at, not merely to the plan's default.
 */
export interface MealEditUndo {
  payload: MealAdditionPayload
  poolIndex: number | null
  previous: string | null
}

/** Puts a screen edit back: the row it wrote is removed, then the slot's earlier pick restored (or cleared). */
export async function undoMealEdit(
  profileId: string,
  undo: MealEditUndo,
  pick: (slot: MealAdditionPayload['slot'], name: string) => Promise<boolean>,
): Promise<boolean> {
  // What was logged as eaten goes back first (eaten-correction.ts); a correction of no eaten meal has nothing here.
  if (!(await undoEatenCorrection(profileId, undo.payload))) return false
  const removed = await undoMealAddition(profileId, undo.payload, undo.poolIndex)
  if (!removed) return false
  return pick(undo.payload.slot, undo.previous ?? '')
}

/**
 * Removes an added option from the pool and clears the pick it set — both
 * halves. This is the undo, and also the rollback when the pool write lands
 * but the pick doesn't: a meal left in the pool after a receipt said
 * "Couldn't add it" is the same kind of quiet disagreement between what the
 * app claims and what it stored that this framework exists to prevent.
 *
 * ONE ROW, NOT EVERY ROW WITH THAT NAME. Until 5 Sep 2026 this deleted on
 * (profile, slot, name), and nothing makes a name unique within a slot: ask
 * the coach for a chicken curry when the generator had already put a chicken
 * curry in your dinners, tap Undo, and BOTH disappear — the one you added and
 * the one that was always there. `pool_index` is the actual identity of a pool
 * entry, so undo uses it: the exact index when the caller still has it (the
 * rollback path, which just received it from executeMealAddition), and
 * otherwise the highest-indexed row of that name, which is the one an append
 * created.
 *
 * Returns false if the pool row is still there afterwards, so the caller can
 * leave the Undo button up rather than clearing it over a delete that didn't
 * happen — the same choice the meal-swap undo above it makes.
 */
export async function undoMealAddition(
  profileId: string,
  payload: MealAdditionPayload,
  poolIndex?: number | null,
): Promise<boolean> {
  const { slot, date, option } = payload

  let targetIndex = poolIndex ?? null
  if (targetIndex === null) {
    const { data, error } = await supabase
      .from('meal_plan_slots')
      .select('pool_index')
      .eq('profile_id', profileId)
      .eq('slot', slot)
      .eq('name', option.name)
      .order('pool_index', { ascending: false })
      .limit(1)
    if (error) return false
    // Already gone (a second Undo tap, or the pool was regenerated under it).
    // Nothing to remove is not a failure — fall through and clear the pick.
    targetIndex = data?.[0]?.pool_index ?? null
  }

  if (targetIndex !== null) {
    const { error } = await supabase
      .from('meal_plan_slots')
      .delete()
      .eq('profile_id', profileId)
      .eq('slot', slot)
      .eq('pool_index', targetIndex)
      // Belt as well as braces: an index that no longer holds the meal we
      // added is somebody else's row, and deleting it would be the same
      // mistake in a different column.
      .eq('name', option.name)
    if (error) return false
  }

  const picks = await getMealPicksForDate(profileId, date)
  if (picks[slot] === option.name) await clearMealPick(profileId, date, slot)
  return true
}

/**
 * TWO MEALS TRADE PLACES — Ashley's ruling, 14 Sep 2026, on what happens to
 * the slot a moved meal leaves: "they swap places".
 *
 * BOTH LEGS OR NEITHER. A swap that lands one half is a day with the same
 * meal in two slots and the other meal gone — strictly worse than not moving
 * at all, and invisible until she looks at her own plan. So each leg goes
 * through `applyMealOptionToSlot` (pool write, then pick, with the pool write
 * rolled back if the pick fails), and if the SECOND leg fails, the first is
 * undone too.
 *
 * No new writer. The same two functions the swap, the addition and the food
 * edits already use — for the same reason those share them: an edit made by
 * tapping a row and the same edit made by asking the coach have to leave the
 * plan in the same state.
 */
export async function executeMealMove(
  profileId: string,
  payload: MealMovePayload,
  pick: (payload: MealAdditionPayload) => Promise<boolean>,
): Promise<PendingActionReceipt> {
  const landed: string[] = []
  const done: { payload: MealAdditionPayload; poolIndex: number | null }[] = []

  for (const leg of payload.legs) {
    const result = await applyMealOptionToSlot(profileId, leg.payload, pick)
    if (result.receipt.failed.length > 0) {
      // Undo whatever already landed, so the plan is exactly as it was.
      for (const prior of done) await undoMealAddition(profileId, prior.payload, prior.poolIndex)
      return {
        landed: [],
        failed: [{
          op: 'propose_meal_move',
          error: done.length > 0
            ? "The swap didn't save, so nothing moved — your meals are as they were"
            : didNotSave('The move'),
        }],
      }
    }
    done.push({ payload: leg.payload, poolIndex: result.poolIndex })
    landed.push(`${leg.slot}: ${leg.originalName} (${leg.afterKcal} kcal)`)
  }

  return { landed, failed: [] }
}

/**
 * PUTS A MOVE BETWEEN TWO MEALS BACK (the chat walk, 18 Nov 2026, C11: the screen's Move sheet had an Undo since 2 Nov
 * and the coach's receipt had none, "moving it back is one more move"). Each leg's resized copy is taken out of the
 * meal's options and that meal's earlier pick put back (none: the day's own choice), last leg first. ONE function for
 * the sheet and the coach, so the two cannot leave the day in different states. False the moment a step does not
 * save: an Undo is a write.
 */
export async function undoMealMove(
  profileId: string,
  payload: MealMovePayload,
  previous: Partial<Record<string, string | null>>,
  pick: (slot: MealAdditionPayload['slot'], name: string) => Promise<boolean>,
): Promise<boolean> {
  for (const leg of [...payload.legs].reverse()) {
    if (!(await undoMealEdit(profileId, { payload: leg.payload, poolIndex: null, previous: previous[leg.slot] ?? null }, pick))) return false
  }
  return true
}

/**
 * IS THE DAY STILL AS THE MOVE LEFT IT? Every meal the move wrote must still hold the dish it put there. His 29 Oct
 * rule for the plan, applied to this: an Undo puts back only what is still as the card left it, so a meal he has
 * swapped again since is never overwritten by an old Undo.
 */
export function mealMoveStillHolds(picksNow: Partial<Record<string, string>>, payload: MealMovePayload): boolean {
  return payload.legs.length > 0 && payload.legs.every(leg => picksNow[leg.slot] === leg.payload.option.name)
}

/** What the swap and its undo need from the screen: showing saved picks, and re-reading the options. */
export interface MealDayMoveDeps {
  /** Puts saved picks on screen (state only, no write). `name: null` clears the pick. */
  show: (updates: { date: string; slot: MealSlotName; name: string | null }[]) => void
  /**
   * Re-reads the pool after a resized copy was added or taken away. A pick
   * names an option, so the screen has to know the option before it can show
   * the pick; called before `show`. Absent where the swap adds nothing.
   */
  reloadPools?: () => Promise<void>
  /**
   * Whose write this is, for the receipt: the calorie move between two meals (20 Oct 2026) writes the same two picks
   * and copies through this function, and its failure must not say "the swap". Absent: the day swap's own words.
   */
  words?: { op: string; saveFailed: string; halfSaved: string }
}

const dayMoveFailed = (error: string, op = 'propose_meal_day_move'): PendingActionReceipt => ({ landed: [], failed: [{ op, error }] })

/**
 * TWO DAYS TRADE A MEAL — Ashley's ruling, 29 Sep 2026: "they swap places",
 * across days. Two picks, BOTH OR NEITHER: a swap that lands one half is the
 * same dish on two days and the other one gone, which is worse than not
 * moving anything, and she would find out by looking at her own week.
 *
 * Writes go to the database first, both of them; `show` then puts them on
 * screen. Showing after the first write would leave the screen serving the
 * same dish on two days for as long as the second takes, and a rollback would
 * have to unshow it. A leg that fails puts back every leg already written,
 * and if a put-back itself fails the receipt says the swap is half saved and
 * names it, rather than "nothing has changed".
 *
 * TWO DIFFERENT MEALS (30 Sep 2026): each leg then also carries the other
 * meal, resized to its slot, which is added to that slot's options first (the
 * write the slot move makes) and taken away again if the swap does not land.
 * The pick is the one every swap, addition and edit already makes
 * (`setMealPick`), which also refuses a past date.
 */
export async function executeMealDayMove(
  profileId: string,
  payload: MealDayMovePayload,
  deps: MealDayMoveDeps,
): Promise<PendingActionReceipt> {
  const written: { leg: MealDayMoveLeg; poolIndex: number | null }[] = []
  const additionOf = (leg: MealDayMoveLeg): MealAdditionPayload | null =>
    leg.option ? { slot: leg.slot, date: leg.date, option: leg.option } : null

  /** Puts every written leg back to what it was; returns the ones that would not go. */
  const putBack = async (): Promise<MealDayMoveLeg[]> => {
    const stuck: MealDayMoveLeg[] = []
    for (const w of [...written].reverse()) {
      try {
        const back = w.leg.previous
          ? (await setMealPick(profileId, w.leg.date, w.leg.slot, w.leg.previous), true)
          : await clearMealPick(profileId, w.leg.date, w.leg.slot)
        if (!back) { stuck.push(w.leg); continue }
        // The copy goes only once no pick names it.
        const added = additionOf(w.leg)
        if (added) await undoMealAddition(profileId, added, w.poolIndex)
      } catch {
        stuck.push(w.leg)
      }
    }
    return stuck
  }

  for (const leg of payload.legs) {
    let poolIndex: number | null = null
    const added = additionOf(leg)
    try {
      if (added) {
        const result = await executeMealAddition(profileId, added)
        if (result.receipt.failed.length > 0) throw new Error('the resized meal did not save')
        poolIndex = result.poolIndex
      }
      await setMealPick(profileId, leg.date, leg.slot, leg.name)
      written.push({ leg, poolIndex })
    } catch (err) {
      console.error('executeMealDayMove: a write did not save — putting back what did', err)
      // This leg's own copy may be in the pool without its pick.
      if (added && poolIndex !== null) await undoMealAddition(profileId, added, poolIndex).catch(() => false)
      // Every leg already written goes back to what it was. A leg that will
      // not go back is left standing, SHOWN (the screen must match the store)
      // and named in the receipt as the half that landed.
      const stuck = await putBack()
      if (stuck.length === 0) return dayMoveFailed(deps.words?.saveFailed ?? DAY_MOVE.why.saveFailed, deps.words?.op)
      if (payload.legs.some(l => l.option)) await deps.reloadPools?.()
      deps.show(stuck.map(l => ({ date: l.date, slot: l.slot, name: l.name })))
      return {
        landed: stuck.map(l => `${l.date} ${l.slot}: ${l.name}`),
        failed: [{ op: deps.words?.op ?? 'propose_meal_day_move', error: deps.words?.halfSaved ?? DAY_MOVE.why.halfSaved }],
      }
    }
  }
  // Only a swap that added options has anything to re-read; the pick alone
  // resolves against the options the screen already holds.
  if (payload.legs.some(l => l.option)) await deps.reloadPools?.()
  deps.show(payload.legs.map(l => ({ date: l.date, slot: l.slot, name: l.name })))
  return { landed: payload.legs.map(l => `${l.date} ${l.slot}: ${l.name}`), failed: [] }
}

/**
 * PUTTING A DAY SWAP BACK (30 Sep 2026). The swap writes its own record, the
 * payload: each leg names what it wrote and what was there before, so no
 * second record is needed.
 *
 * ONLY WHEN BOTH DAYS STILL HOLD WHAT THE SWAP WROTE. An undo that restored a
 * pick on a day she has swapped again since would overwrite her later choice
 * with an earlier one; it says so and leaves both alone. A meal of today's
 * that she has logged since is left alone too, for the reason the swap
 * refuses to move one. Both picks or neither, and a resized copy is taken out
 * of the options only once no pick names it.
 */
export async function undoMealDayMove(
  profileId: string,
  payload: MealDayMovePayload,
  deps: MealDayMoveDeps & { today: string; loggedTodaySlots: MealSlotName[] | null },
): Promise<PendingActionReceipt> {
  for (const leg of payload.legs) {
    if (leg.date !== deps.today) continue
    if (deps.loggedTodaySlots === null) return dayMoveFailed(DAY_MOVE.undo.ledgerUnreadable)
    if (deps.loggedTodaySlots.includes(leg.slot)) return dayMoveFailed(DAY_MOVE.undo.eaten(leg.slot))
  }
  let held: Record<string, Partial<Record<MealSlotName, string>>>
  try {
    held = await getMealPicksForDates(profileId, payload.legs.map(l => l.date))
  } catch {
    return dayMoveFailed(DAY_MOVE.undo.saveFailed)
  }
  for (const leg of payload.legs) {
    if (held[leg.date]?.[leg.slot] !== leg.name) return dayMoveFailed(DAY_MOVE.undo.changed)
  }

  const restored: MealDayMoveLeg[] = []
  for (const leg of payload.legs) {
    try {
      const ok = leg.previous
        ? (await setMealPick(profileId, leg.date, leg.slot, leg.previous), true)
        : await clearMealPick(profileId, leg.date, leg.slot)
      if (!ok) throw new Error('the pick would not clear')
      restored.push(leg)
    } catch (err) {
      console.error('undoMealDayMove: a pick did not go back — putting the swap back', err)
      // Whatever was put back is swapped again, so the two days agree with
      // each other; one that will not swap again is shown as it now stands.
      const notSwappedAgain: MealDayMoveLeg[] = []
      for (const prior of restored) {
        try { await setMealPick(profileId, prior.date, prior.slot, prior.name) } catch { notSwappedAgain.push(prior) }
      }
      if (notSwappedAgain.length === 0) return dayMoveFailed(DAY_MOVE.undo.saveFailed)
      deps.show(notSwappedAgain.map(l => ({ date: l.date, slot: l.slot, name: l.previous })))
      return { landed: notSwappedAgain.map(l => `${l.date} ${l.slot}: ${l.previous ?? 'nothing picked'}`), failed: [{ op: 'propose_meal_day_move', error: DAY_MOVE.undo.halfSaved }] }
    }
  }
  for (const leg of payload.legs) {
    const added = leg.option ? { slot: leg.slot, date: leg.date, option: leg.option } : null
    // A copy that will not go leaves an option nobody asked for, which does no
    // harm before the strip ends; the meals are back, which is what she asked.
    if (added) await undoMealAddition(profileId, added).catch(() => false)
  }
  if (payload.legs.some(l => l.option)) await deps.reloadPools?.()
  deps.show(payload.legs.map(l => ({ date: l.date, slot: l.slot, name: l.previous })))
  return { landed: payload.legs.map(l => `${l.date} ${l.slot}: ${l.previous ?? 'as it was'}`), failed: [] }
}

export interface InjuryAdaptationPayload {
  injuryCode: string
  durationDays: number
  /** The weeks the window reaches — kept for the stored row; the DAYS are worked out from dates at confirm time. */
  weekNumbers: number[]
  /** The day the card was made (YYYY-MM-DD). The window is these `durationDays` dates, whenever it is confirmed. */
  startDate?: string
  exclusions: string[]
  reason?: string
  /** See InjuryAdaptationMode. A time-bounded rebuild is exactly as temporary as the adaptation. */
  mode?: InjuryAdaptationMode
}

export interface EquipmentAdaptationPayload {
  equipmentTier: EquipmentAccess
  durationDays: number
  weekNumbers: number[]
  /** See InjuryAdaptationPayload.startDate. */
  startDate?: string
  exclusions: string[]
  reason?: string
}

export interface AdaptationResult {
  mesocycle: MesocycleWeek[]
  preImage: MesocycleWeek[]
  receipt: PendingActionReceipt
}

export interface PlanAdaptationResult extends AdaptationResult {
  /** Each day and slot that changed — what `createPlanAdaptation` stores so ending it puts back only this. */
  record: AdaptationRecord
}

/**
 * The plan rows a time-bounded change covers: the `durationDays` dates from
 * the day the card was made. ONE function for the injury and the kit
 * executors, and the same `planDaysInWindow` the cards and the exercise row
 * call, so what was shown and what is applied cannot be two calculations.
 */
function windowDays(mesocycle: MesocycleWeek[], context: PlanEditContext, durationDays: number, startDate?: string): PlanDayOnDate[] {
  const calendar = startDate && startDate <= context.calendar.today ? { ...context.calendar, today: startDate } : context.calendar
  return planDaysInWindow(mesocycle, calendar, durationDays)
}

/** The weeks whose content actually differs — the only ones worth a write. */
function changedWeeks(before: MesocycleWeek[], after: MesocycleWeek[]): MesocycleWeek[] {
  return after.filter(w => before.find(b => b.week_number === w.week_number) !== w)
}

/**
 * Re-runs substituteForInjury at confirm time (the diff shown pre-confirm
 * could be stale if the plan changed between propose and confirm — same
 * "recomputed when applied" reasoning executeExerciseSwap already follows)
 * and persists every touched week via saveMesocycleWeek. Does NOT create
 * the plan_adaptations row itself — that's the caller's job (ChatAssistant),
 * since it needs the pending_actions row id this function has no access to.
 *
 * `context` is read at confirm time too: a session finished between the card
 * and the tap is trained, and is not touched.
 */
export async function executeInjuryAdaptation(
  profile: UserProfile,
  mesocycle: MesocycleWeek[],
  payload: InjuryAdaptationPayload,
  context: PlanEditContext,
): Promise<PlanAdaptationResult> {
  const preImage = mesocycle
  const targetDays = windowDays(mesocycle, context, payload.durationDays, payload.startDate)
  // Same substitute-vs-rebuild choice as executeLastingInjury. A niggle in a
  // joint that rules out whole patterns still can't be adapted slot by slot,
  // and gutting the plan for two weeks is no better than gutting it forever.
  const rebuilding = payload.mode === 'rebuild'
  const substitution = rebuilding ? null : await substituteForInjury({
    mesocycle, profile, injuryCode: payload.injuryCode, targetDays, exclusions: payload.exclusions, context,
  })
  const next = rebuilding
    ? await rebuildForInjury({ profile, injuryCode: payload.injuryCode, exclusions: payload.exclusions, mesocycle, targetDays, context })
    : markEaseOffStandIns(mesocycle, substitution!.mesocycle, substitution!.touchedSlots, 'injury')
  const record: AdaptationRecord = {
    version: 2,
    days: targetDays,
    changes: withFormatsLeft(substitution ? substitution.changes : dayChangesBetween(mesocycle, next), next),
  }
  const result = { mesocycle: next, touchedSlots: substitution?.touchedSlots ?? [] }

  if (!profile.id) {
    return { mesocycle: result.mesocycle, preImage, record, receipt: { landed: [], failed: [{ op: 'save', error: 'No profile to save against' }] } }
  }

  const savedInjury = await saveEaseOffWeeks(profile.id, mesocycle, result.mesocycle, 'executeInjuryAdaptation', { addsHardStop: true })
  if (savedInjury !== 'saved') {
    return { mesocycle: result.mesocycle, preImage, record, receipt: { landed: [], failed: [{ op: 'save', error: savedInjury === 'stuck' ? EASE_OFF_HALF_SAVED : didNotSave('The adaptation') }] } }
  }

  return {
    mesocycle: result.mesocycle,
    preImage,
    record,
    receipt: {
      landed: rebuilding
        ? [`Rebuilt ${record.changes.length} session${record.changes.length === 1 ? '' : 's'} around your ${payload.injuryCode.replace('_', ' ')}`]
        : result.touchedSlots.map(s => `${s.dayName}: ${s.before} → ${s.after ?? '(removed)'}`),
      failed: [],
    },
  }
}

/**
 * Which strategy the confirmed action applies. 'substitute' swaps the
 * conflicting slots one by one (correct when an injury removes SOME
 * exercises). 'rebuild' regenerates the affected weeks around the injury
 * (correct when it removes whole movement patterns, where pointwise
 * substitution has no candidate for any of them and would simply delete a
 * quarter of the programme). Chosen at propose time by assessAdaptation so
 * the card the user confirms describes what will actually happen.
 */
export type InjuryAdaptationMode = 'substitute' | 'rebuild'

export interface LastingInjuryPayload {
  injuryCode: string
  weekNumbers: number[]
  exclusions: string[]
  reason?: string
  mode?: InjuryAdaptationMode
}

/**
 * The one legitimate chat-driven writer of fitness_profiles.injuries —
 * everywhere else in this file (substituteForInjury included) deliberately
 * never touches that column, see plan-adaptations.ts's own doc comment and
 * test-injury-exclusion-separation.ts. This function is new, narrow, and
 * additive to that set, not a change to any existing writer's contract.
 *
 * Two independent effects, same as the Profile screen's own manual-add path
 * would eventually produce together: (1) substitutes every remaining week
 * of the CURRENT mesocycle (payload.weekNumbers — the caller computes this
 * as "from today's week to the end of the program," not a bounded window,
 * since a lasting injury has no end date to bound it by), and (2) appends
 * injuryCode to the real profile.injuries (deduped) so any FUTURE/
 * regenerated plan is aware of it too — closing the exact gap that made a
 * chat-reported lasting injury invisible to regeneration. No plan_adaptations
 * row: there's nothing time-bounded here to expire.
 */
export async function executeLastingInjury(
  profile: UserProfile,
  mesocycle: MesocycleWeek[],
  payload: LastingInjuryPayload,
  context: PlanEditContext,
): Promise<PlanAdaptationResult> {
  const preImage = mesocycle
  // From today to the end of the plan, by date — never the whole live week,
  // which holds the days already trained.
  const targetDays = planDaysInWindow(mesocycle, context.calendar)

  // Rebuild path — the injury removes whole movement patterns, so there is
  // nothing to substitute INTO and swapping slot by slot would just delete
  // them. Regenerates the affected days around the injury instead. See
  // assessAdaptation / rebuildForInjury.
  const rebuilding = payload.mode === 'rebuild'
  const substitution = rebuilding
    ? null
    : await substituteForInjury({
        mesocycle, profile, injuryCode: payload.injuryCode, targetDays, exclusions: payload.exclusions, context,
      })
  const nextMesocycle = rebuilding
    ? await rebuildForInjury({ profile, injuryCode: payload.injuryCode, exclusions: payload.exclusions, mesocycle, targetDays, context })
    : substitution!.mesocycle
  const touchedSlots = substitution?.touchedSlots ?? []
  const record: AdaptationRecord = {
    version: 2, days: targetDays,
    changes: withFormatsLeft(substitution ? substitution.changes : dayChangesBetween(mesocycle, nextMesocycle), nextMesocycle),
  }

  if (!profile.id) {
    return { mesocycle: nextMesocycle, preImage, record, receipt: { landed: [], failed: [{ op: 'save', error: 'No profile to save against' }] } }
  }

  try {
    // A LASTING INJURY ADDS A HARD STOP (P3f): it saves with the stops it has; his bans reach it at the open-time settle.
    await Promise.all(changedWeeks(mesocycle, nextMesocycle).map(w => saveMesocycleWeek(profile.id!, w, { addsHardStop: true })))
    if (!profile.injuries.includes(payload.injuryCode)) {
      await updateProfileField(profile.id, { injuries: [...profile.injuries, payload.injuryCode] })
    }
  } catch (err) {
    console.error('executeLastingInjury: persisting failed', err)
    return { mesocycle: nextMesocycle, preImage, record, receipt: { landed: [], failed: [{ op: 'save', error: planSaveFailureText(err, didNotSave('That')) }] } }
  }

  const rebuiltWeeks = new Set(record.changes.map(c => c.weekNumber)).size
  return {
    mesocycle: nextMesocycle,
    preImage,
    record,
    receipt: {
      landed: [
        ...(rebuilding
          ? [`Rebuilt ${rebuiltWeeks} week${rebuiltWeeks === 1 ? '' : 's'} around your ${payload.injuryCode.replace('_', ' ')}`]
          : touchedSlots.map(s => `${s.dayName}: ${s.before} → ${s.after ?? '(removed)'}`)),
        `Injuries: added ${payload.injuryCode.replace('_', ' ')}`,
      ],
      failed: [],
    },
  }
}

export interface InjuryRecoveredPayload {
  injuryCode: string
  /**
   * Set when "it's cleared" is about a TEMPORARY change still running rather
   * than an injury on the profile: confirming ends that adaptation early. No
   * profile write happens on this branch — there is nothing on the profile.
   */
  endAdaptationId?: string
  /** On the injuries list AND being eased off: confirm takes it off the list and ends the temporary change too. */
  alsoEndAdaptationId?: string
}

export interface InjuryRecoveredResult {
  receipt: PendingActionReceipt
}

/**
 * The inverse of executeLastingInjury — removes injuryCode from
 * fitness_profiles.injuries. Deliberately does NOT touch the mesocycle:
 * whatever was already substituted out stays substituted (see this
 * feature's own chat-facing copy, propose_injury_recovered's tool
 * description, and buildInjuryRecoveredProposal's card wording — all three
 * say this explicitly so it's never a surprise). Only future/regenerated
 * plans stop avoiding this area.
 */
export async function executeInjuryRecovered(
  profile: UserProfile,
  payload: InjuryRecoveredPayload,
): Promise<InjuryRecoveredResult> {
  if (!profile.id) {
    return { receipt: { landed: [], failed: [{ op: 'save', error: 'No profile to save against' }] } }
  }
  try {
    await updateProfileField(profile.id, { injuries: profile.injuries.filter(i => i !== payload.injuryCode) })
  } catch (err) {
    console.error('executeInjuryRecovered: persisting failed', err)
    return { receipt: { landed: [], failed: [{ op: 'save', error: planSaveFailureText(err, didNotSave('That')) }] } }
  }
  return { receipt: { landed: [`Injuries: removed ${payload.injuryCode.replace('_', ' ')}`], failed: [] } }
}

/**
 * AN INJURY CLEARED BY THE COACH BRINGS HIS LIFTS BACK, REBUILD OR NOT (the lead's #12, 12 Dec 2026): every lift that
 * stood in for one of his, on the days from today nobody has trained, goes back once his passes every hard stop for the
 * profile after the change (keep-his-lifts.ts bringBackOnPlan, the one function every road uses). The weeks that change
 * are saved; a save that fails keeps the plan as it was and says so. Returns the plan to show.
 */
export async function bringStandInsBack(
  profileAfter: UserProfile,
  mesocycle: MesocycleWeek[],
  context: PlanEditContext,
  exclusions: string[],
): Promise<{ mesocycle: MesocycleWeek[]; back: number; failed: boolean; why?: 'read' | 'refused' | 'stuck'; unread?: boolean }> {
  // A FAILED READ IS SAID (B6 fourth review, 2): with stand-ins on the plan, a read that failed is "couldn't put them
  // back", never "nothing stood in". With none, there was nothing to put back. Only a stand-in on a day still to come
  // counts (B6 fifth review): one on a trained or past day is never brought back, so it is nothing to apologise for.
  if (context.readFailed) {
    const anyStandIn = mesocycle.some(w => w.days.some(d => !context.isProtected(w.week_number, d.day) && d.exercises.some(e => e.stands_in_for)))
    return { mesocycle, back: 0, failed: anyStandIn, ...(anyStandIn ? { why: 'read' as const } : {}) }
  }
  const { bringBackOnPlan } = await import('./keep-his-lifts')
  const r = await bringBackOnPlan(mesocycle, profileAfter, context, exclusions)
  if (r.back.length === 0 || !profileAfter.id) return { mesocycle, back: 0, failed: false }
  // ALL OR NOTHING (B6 third review, C), the ease-off's own save: a week refused puts back the ones that landed. When the
  // put-back is refused too, the stored plan is read back, so the screen shows what is really there.
  const saved = await saveEaseOffWeeks(profileAfter.id, mesocycle, r.mesocycle, 'bringStandInsBack')
  if (saved === 'saved') return { mesocycle: r.mesocycle, back: r.back.length, failed: false }
  const stored = saved === 'stuck' ? await restoreMesocycle(profileAfter.id).catch(() => null) : null
  // STUCK IS NOT REFUSED (B6 fourth review, 3): some weeks kept his lifts back and could not be taken off again.
  // A READ-BACK THAT FAILED TOO (B6 fifth review): the plan drawn is the one from before, and the words say so.
  return { mesocycle: stored?.weeks ?? mesocycle, back: 0, failed: true, why: saved === 'unread' ? 'refused' : saved, ...(saved === 'stuck' && !stored ? { unread: true } : {}) }
}

/**
 * AN EASE-OFF'S SWAP IS A STAND-IN (B6 second review, 2; the lead's ruling K3 applied to ease-offs): each lift it put in
 * remembers whose place it took and why, so every road that rebuilds or keeps his lifts (Update my plan, a change of
 * days, an ending) brings his lift back once the ease-off no longer rules it out, as it already does for a rebuild's
 * stand-ins. Without it an ease-off whose ending could not be worked out left its swaps for good: a rebuild read the
 * swapped-in lift as his. While the ease-off runs every road checks against the profile with it applied, so nothing
 * comes back early. A slot already standing in keeps its first reason (his own lift is the one to come back).
 */
export function markEaseOffStandIns(before: readonly MesocycleWeek[], mesocycle: MesocycleWeek[], touched: readonly { weekNumber: number; dayName: string; before: string; after: string | null }[], reason: 'injury' | 'kit'): MesocycleWeek[] {
  const swaps = touched.filter(t => t.after)
  if (swaps.length === 0) return mesocycle
  // HIS ROW AS IT WAS (B6 third review, A and B): its role in the session, and, when it was itself standing in (her
  // pregnancy weeks, a rebuild's stand-in), the lift IT stood in for, which is the one to come back (the chain is
  // followed as the keep pass does).
  const hisRow = (t: { weekNumber: number; dayName: string; before: string }) => before.find(w => w.week_number === t.weekNumber)?.days.find(d => d.day === t.dayName)?.exercises.find(e => e.name === t.before)
  return mesocycle.map(w => {
    const here = swaps.filter(t => t.weekNumber === w.week_number)
    if (here.length === 0) return w
    return {
      ...w,
      days: w.days.map(d => {
        const mine = here.filter(t => t.dayName === d.day)
        if (mine.length === 0) return d
        return { ...d, exercises: d.exercises.map(e => {
          const t = mine.find(x => x.after === e.name)
          if (!t || e.stands_in_for) return e
          const his = hisRow(t)
          const slot = his?.stands_in_for?.slot ?? (his ? { movement_pattern: his.movement_pattern, tier: his.tier } : undefined)
          return { ...e, stands_in_for: { name: his?.stands_in_for?.name ?? t.before, reason, ...(slot ? { slot } : {}) } }
        }) }
      }),
    }
  })
}

/**
 * AN EASE-OFF'S WEEKS LAND TOGETHER OR NOT AT ALL (B6 second review, 1). A seven-day ease-off can reach two plan weeks;
 * with each saved on its own, one could land and the other be refused, and the caller (rightly) makes no row for a
 * failed save: the week that landed stayed eased with nothing to end it, its stand-ins permanent. So every week is
 * tried, and when any is refused the ones that landed are saved back as they were. False: the ease-off did not start.
 * If the put-back is refused too, the caller re-reads the stored plan (planAsSaved), so the screen shows what is there.
 */
export async function saveEaseOffWeeks(profileId: string, before: MesocycleWeek[], after: MesocycleWeek[], who: string,
  /** The road ADDS a hard stop (an injury ease-off): it never waits on his unread never-again list (P3f). */
  options: { addsHardStop?: boolean } = {}): Promise<'saved' | 'refused' | 'stuck' | 'unread'> {
  const weeks = changedWeeks(before, after)
  const saved = await Promise.allSettled(weeks.map(w => saveMesocycleWeek(profileId, w, { addsHardStop: options.addsHardStop })))
  if (saved.every(r => r.status === 'fulfilled')) return 'saved'
  // REFUSED WHOLE BECAUSE HIS SETTINGS ARE UNREAD (P3f): the guard refuses before anything is written, so nothing
  // landed and there is nothing to put back; the screen says the app's own sentence.
  if (saved.every(r => r.status === 'rejected' && r.reason instanceof BansUnreadError)) return 'unread'
  console.error(`${who}: persisting failed`, saved.find(r => r.status === 'rejected'))
  const landed = weeks.filter((_, i) => saved[i].status === 'fulfilled')
  const putBack = await Promise.allSettled(landed.map(w => {
    const was = before.find(b => b.week_number === w.week_number)
    // A put-back restores weeks already stored, so it never waits on his unread list (P3f): a refusal here would leave
    // the plan eased with nothing to end it.
    return was ? saveMesocycleWeek(profileId, was, { addsHardStop: true }) : Promise.resolve()
  }))
  // A REFUSED PUT-BACK IS SAID (B6 third review, D): weeks that landed are still eased, with no row to end them.
  if (putBack.some(r => r.status === 'rejected')) { console.error(`${who}: putting the weeks that landed back failed too`); return 'stuck' }
  return 'refused'
}

/** Mirrors executeInjuryAdaptation exactly, for the equipment/travel adaptation. */
export async function executeEquipmentAdaptation(
  profile: UserProfile,
  mesocycle: MesocycleWeek[],
  payload: EquipmentAdaptationPayload,
  context: PlanEditContext,
): Promise<PlanAdaptationResult> {
  const preImage = mesocycle
  const targetDays = windowDays(mesocycle, context, payload.durationDays, payload.startDate)
  const substituted = await substituteForEquipment({
    mesocycle, profile, equipmentTier: payload.equipmentTier, targetDays, exclusions: payload.exclusions, context,
  })
  const result = { ...substituted, mesocycle: markEaseOffStandIns(mesocycle, substituted.mesocycle, substituted.touchedSlots, 'kit') }
  const record: AdaptationRecord = { version: 2, days: targetDays, changes: withFormatsLeft(result.changes, result.mesocycle) }

  if (!profile.id) {
    return { mesocycle: result.mesocycle, preImage, record, receipt: { landed: [], failed: [{ op: 'save', error: 'No profile to save against' }] } }
  }

  const savedKit = await saveEaseOffWeeks(profile.id, mesocycle, result.mesocycle, 'executeEquipmentAdaptation')
  if (savedKit !== 'saved') {
    return { mesocycle: result.mesocycle, preImage, record, receipt: { landed: [], failed: [{ op: 'save', error: savedKit === 'stuck' ? EASE_OFF_HALF_SAVED : planSaveFailureText(savedKit === 'unread' ? new BansUnreadError() : null, didNotSave('The adaptation')) }] } }
  }

  return {
    mesocycle: result.mesocycle,
    preImage,
    record,
    receipt: { landed: result.touchedSlots.map(s => `${s.dayName}: ${s.before} → ${s.after ?? '(removed)'}`), failed: [] },
  }
}

// ---------------------------------------------------------------------------
// VOLUME AND SCHEDULE — audit §2.4.
//
// Both of these rode a tool that was declared and then declined on every call
// since it was written. They are on the pending-action rail now for the same
// reason the swaps are: propose -> confirm -> execute -> receipt, with an
// atomic claim so a double tap cannot apply twice and a pre_image so it can be
// undone. The original versions executed directly, chose their own magnitude,
// and could not be reversed.
// ---------------------------------------------------------------------------

export interface VolumeChangePayload {
  dayName: string
  /**
   * The weekday this session is SHOWN on, when it is not the plan row's own
   * name — Monday's session moved to Friday is `dayName: 'Monday'`,
   * `sayDay: 'Friday'`. Never a key; only ever read to word a receipt.
   */
  sayDay?: string
  direction: VolumeDirection
  weekNumbers: number[]
  reason?: string
  /** 'today' is one session (a deload week included, under the set floor allowed, with the reason said); absent or
   *  'ongoing' is the lasting change, which leaves deload weeks alone and stops at the floor (fix 7). */
  scope?: 'today' | 'ongoing'
}

/**
 * ONE STEP FOR ONE WEEK'S DAY, read by the card and by confirm (advise, then allow, fix 7 of
 * docs/plans/advise-then-allow.md). A one-day change goes through in a deload week and under the plan's set floor, with
 * `advice` saying why; a lasting change skips a deload week and stops at the floor, as it always did (the coaching
 * basis is volume-adjust.ts's, on the why-sheet there). Returns null for a week the change does not reach.
 */
export function volumeStepForWeek(
  week: MesocycleWeek,
  day: WorkoutDay,
  direction: VolumeDirection,
  profile: UserProfile,
  scope: 'today' | 'ongoing',
  sayDay: string,
): ReturnType<typeof adjustDayVolumeAdvised> | null {
  if (scope !== 'today' && !isVolumeAdjustable(week)) return null
  const advised = adjustDayVolumeAdvised(day, direction, profile, { deload: scope === 'today' && !!week.is_deload, sayDay, scope })
  // A LIGHTER TODAY drops his jump block and takes his format shorter and easier, as the screen's does (P3b, item 4).
  if (direction !== 'lighter' || scope !== 'today' || !advised.result.changed) return advised
  return { ...advised, result: { ...advised.result, day: lighterTypesDay(advised.result.day) } }
}

/**
 * Steps a day's volume, in every week from the live one forward.
 *
 * RE-COMPUTED AT CONFIRM, not applied from the diff shown at propose time —
 * the same reasoning executeExerciseSwap already follows. The plan can change
 * between the two, and applying a stale diff would write numbers that were
 * true when the coach spoke and are not now.
 *
 * DELOAD WEEKS ARE SKIPPED by a lasting change. A recovery week is already reduced on purpose; a one-day change (scope
 * 'today') reaches it, with the reason on the card (volumeStepForWeek).
 */
export async function executeVolumeChange(
  profile: UserProfile,
  mesocycle: MesocycleWeek[],
  payload: VolumeChangePayload,
): Promise<AdaptationResult> {
  const preImage = mesocycle
  const landed: string[] = []
  const failed: { op: string; error: string }[] = []

  const next = mesocycle.map(week => {
    if (!payload.weekNumbers.includes(week.week_number)) return week
    const scope = payload.scope === 'today' ? 'today' : 'ongoing'
    if (scope !== 'today' && !isVolumeAdjustable(week)) return week
    let touched: string | null = null
    const days = (week.days ?? []).map(day => {
      if (day.day.toLowerCase() !== payload.dayName.toLowerCase()) return day
      const step = volumeStepForWeek(week, day, payload.direction, profile, scope, payload.sayDay ?? day.day)
      if (!step) return day
      const result = step.result
      if (result.changed) {
        landed.push(`Week ${week.week_number}: ${describeVolumeChange(result, day.day)}`)
        touched = day.day
      }
      return result.day
    })
    // THE SHARED TAIL, 13 Sep 2026. This path changes SET COUNTS and re-ran
    // nothing — while enforceSetHierarchy exists precisely to stop an accessory
    // out-setting its day's main lift, and the week balance pass exists to stop
    // the week's pushing and pulling drifting apart. Both are exactly what
    // adding a set to every eligible exercise on one day can break.
    if (!touched) return { ...week, days }
    return settleWeek({ ...week, days }, touched, profile).week
  })

  if (landed.length === 0) {
    failed.push({ op: 'volume', error: 'Every exercise on that day is already at its limit — nothing moved.' })
  }

  let savedWeeks = 0
  for (const week of next) {
    if (!payload.weekNumbers.includes(week.week_number)) continue
    try { if (profile.id) await saveMesocycleWeek(profile.id, week); savedWeeks++ }
    catch (err) { failed.push({ op: 'save', error: planSaveFailureText(err, `Week ${week.week_number} didn't save`) }) }
  }

  // NOTHING LANDED IF NO WEEK SAVED (chat walk C4, 19 Nov 2026): the lines above describe the change, and with every
  // save refused there is no change to describe. A receipt that listed them read as "partly done" over an untouched plan.
  const nothingSaved = savedWeeks === 0 && failed.some(f => f.op === 'save')
  return {
    mesocycle: nothingSaved ? mesocycle : next,
    preImage,
    receipt: { landed: nothingSaved ? [] : landed, failed },
  }
}

export interface SessionShortenPayload {
  weekNumber: number
  dayName: string
  /**
   * The weekday this session is SHOWN on, when it is not the plan row's own
   * name — Monday's session moved to Friday is `dayName: 'Monday'`,
   * `sayDay: 'Friday'`. Never a key; only ever read to word a receipt.
   */
  sayDay?: string
  minutes: number
  reason?: string
}

/**
 * "I'VE ONLY GOT 25 MINUTES TODAY", from the coach — 13 Sep 2026.
 *
 * The mirror of TodayPanel's shortenToday, and deliberately the same three
 * steps in the same order: shortenDayTo (which protects the main lift and
 * drops the accessory tail — Ashley's ruling), then settleWeek so a shortened
 * day gets the same tail every other edit does, then ONE week row written.
 *
 * SCOPE IS NOT A PARAMETER HERE. Shortening is today-only by definition — the
 * whole point is that next week's session is the full one — so this writes the
 * live week and nothing else, and there is no way for a caller to widen it.
 */
export async function executeSessionShorten(
  profile: UserProfile,
  mesocycle: MesocycleWeek[],
  payload: SessionShortenPayload,
): Promise<AdaptationResult> {
  const preImage = mesocycle
  const landed: string[] = []
  const failed: { op: string; error: string }[] = []

  const week = mesocycle.find(w => w.week_number === payload.weekNumber)
  if (!week) {
    return { mesocycle, preImage, receipt: { landed, failed: [{ op: 'shorten', error: "I can't see that week on your plan just now." }] } }
  }

  const result = shortenOrFloor(week, payload.dayName, profile, payload.minutes)
  if (!result.changed) {
    return { mesocycle, preImage, receipt: { landed, failed: [{ op: 'shorten', error: result.refusal ?? "I couldn't shorten that one." }] } }
  }

  const settled = settleWeek(result.week, payload.dayName, profile)
  const next = mesocycle.map(w => (w.week_number === payload.weekNumber ? settled.week : w))

  // The optional filler is named first because it went first — a receipt
  // that lists only exercises reads as "nothing came off" when the padding
  // was the whole change.
  const fillerPart = result.fillerMinutesRemoved > 0 ? ` — ${result.fillerMinutesRemoved} min of optional mobility came off first` : ''
  landed.push(
    `${payload.dayName}: about ${result.achievedMinutes} min` + fillerPart +
    (result.droppedExercises.length > 0 ? `${fillerPart ? ', then' : ' —'} out came ${result.droppedExercises.join(', ')}` : '') +
    (result.setsRemoved > 0 ? `${result.droppedExercises.length > 0 ? ', and' : fillerPart ? ', then' : ' —'} ${result.setsRemoved} set${result.setsRemoved === 1 ? '' : 's'} off what stayed` : ''),
  )

  try { if (profile.id) await saveMesocycleWeek(profile.id, settled.week) }
  catch (err) { failed.push({ op: 'save', error: planSaveFailureText(err, didNotSave('That')) }) }

  // ONE WEEK, ONE WRITE: if it did not save, nothing landed (see executeVolumeChange).
  if (failed.length > 0) return { mesocycle, preImage, receipt: { landed: [], failed } }
  return { mesocycle: next, preImage, receipt: { landed, failed } }
}

export interface SessionRebuildPayload {
  weekNumber: number
  dayName: string
  /**
   * The weekday this session is SHOWN on, when it is not the plan row's own
   * name — Monday's session moved to Friday is `dayName: 'Monday'`,
   * `sayDay: 'Friday'`. Never a key; only ever read to word a receipt.
   */
  sayDay?: string
  /** The compiled exclusion list, resolved by the caller that has it. */
  exclusions: string[]
  reason?: string
}

/**
 * "GIVE ME A DIFFERENT SESSION TODAY", from the coach — 16 Sep 2026.
 *
 * The mirror of TodayPanel's rebuildToday, and deliberately the same steps in
 * the same order. Ashley's ruling: the main lift is kept exactly as it is and
 * everything else is rebuilt around it.
 *
 * UNLIKE executeSessionShorten ABOVE, this does NOT call settleWeek itself —
 * rebuildDayAroundMainLift runs it internally, because a rebuild has to settle
 * between the replacements and the result rather than after. Calling it twice
 * would be harmless and misleading; calling it here and not there would be a
 * second place to keep in step.
 *
 * WHAT IT COULD NOT DO IS IN THE RECEIPT. A rebuild that quietly kept three
 * slots and reported success is the defect this file's own §6 exists to stop.
 */
export async function executeSessionRebuild(
  profile: UserProfile,
  mesocycle: MesocycleWeek[],
  payload: SessionRebuildPayload,
  /** The plan's start as every screen reads it: the late-pregnancy hold dates its weeks from it (F1). */
  planCreatedAt: string | null | undefined,
): Promise<AdaptationResult> {
  const preImage = mesocycle
  const landed: string[] = []
  const failed: { op: string; error: string }[] = []

  const result = await rebuildDayAroundMainLift({
    mesocycle,
    profile,
    weekNumber: payload.weekNumber,
    dayName: payload.dayName,
    exclusions: payload.exclusions,
    planCreatedAt,
  })
  if (!result.changed) {
    return { mesocycle, preImage, receipt: { landed, failed: [{ op: 'rebuild', error: result.refusal ?? "I couldn't rebuild that one." }] } }
  }

  landed.push(
    `${payload.dayName}: ${result.replaced.length} exercise${result.replaced.length === 1 ? '' : 's'} changed` +
    (result.mainLift ? `, ${result.mainLift} untouched` : '') +
    (result.kept.length > 0 ? ` — ${result.kept.map(k => k.name).join(', ')} stayed, nothing else fits ${result.kept.length === 1 ? 'that slot' : 'those slots'}` : ''),
  )

  const settledWeek = result.mesocycle.find(w => w.week_number === payload.weekNumber)
  try { if (profile.id && settledWeek) await saveMesocycleWeek(profile.id, settledWeek) }
  catch (err) { failed.push({ op: 'save', error: planSaveFailureText(err, didNotSave('That')) }) }

  // ONE WEEK, ONE WRITE: if it did not save, nothing landed (see executeVolumeChange).
  if (failed.length > 0) return { mesocycle, preImage, receipt: { landed: [], failed } }
  return { mesocycle: result.mesocycle, preImage, receipt: { landed, failed } }
}

export interface SessionKindTodayPayload {
  weekNumber: number
  dayName: string
  /** The date the card is for, when it is a LATER day this week (fix 8 (5)); absent: today. */
  date?: string
  /** The weekday shown, when it is not the plan row's own name. Only ever read to word a receipt. */
  sayDay?: string
  /** The offer the card showed — the confirm writes exactly this week, or nothing. */
  offer: SessionKindOffer
  reason?: string
}

/**
 * "LET'S DO A CARDIO WORKOUT TODAY", from the coach — Ashley's ruling, 20 Oct
 * 2026: "Drop it, today only." The mirror of TodayPanel's kindConfirm, through
 * the same confirmSessionKindToday: the week the card listed is written, or,
 * when today has changed since the card was built, nothing is.
 */
export async function executeSessionKindToday(
  profile: UserProfile,
  mesocycle: MesocycleWeek[],
  payload: SessionKindTodayPayload,
  /** Working sets logged on the day NOW: a card built before the session started never redraws it (fix 8). */
  loggedSetsNow = 0,
): Promise<AdaptationResult> {
  const preImage = mesocycle
  // A STARTED SESSION IS NEVER REDRAWN (fix 8): a card offering to REPLACE the day, tapped after sets were logged,
  // writes nothing and says the better option; asked again, the app offers the block added after it instead.
  if (!payload.offer.added && loggedSetsNow > 0) {
    const kind = payload.offer.label.toLowerCase()
    return { mesocycle, preImage, receipt: { landed: [], failed: [{ op: 'session_kind', error: `You've started that session since I offered this, so I've left it as it is. Ask me again and I'll add the ${kind} work as a block after it.` }] } }
  }
  // Fetched when used: this file is in the first download (TodayPanel imports
  // it), and the builder need not be (test:bundle, 20 Oct 2026).
  const { confirmSessionKindToday } = await import('./session-kind')
  // A REST DAY HAS NO ROW: the empty one the card was built on (fix 8 (5)), so the confirm compares like with like.
  const withRow = mesocycle.map(w => w.week_number !== payload.weekNumber || w.days.some(d => d.day === payload.dayName) || !payload.offer.week.days.some(d => d.day === payload.dayName) ? w : { ...w, days: [...w.days, emptyRestRow(payload.dayName)] })
  const done = confirmSessionKindToday(withRow, payload.offer)
  if (!done.ok) return { mesocycle, preImage, receipt: { landed: [], failed: [{ op: 'session_kind', error: done.refusal }] } }
  // THE RECEIPT SAYS WHICH (fix 8): an added block is on top of the session, not in place of it.
  const landed = [payload.offer.added
    ? `${payload.dayName}: ${payload.offer.label} block added after the session, ${payload.offer.session.length} exercises, about ${payload.offer.minutes} min`
    : `${payload.dayName}: ${payload.offer.label} session, ${payload.offer.session.length} exercises, about ${payload.offer.minutes} min`]
  const failed: { op: string; error: string }[] = []
  const week = done.mesocycle.find(w => w.week_number === payload.weekNumber)
  try { if (profile.id && week) await saveMesocycleWeek(profile.id, week) }
  catch (err) { failed.push({ op: 'save', error: planSaveFailureText(err, didNotSave('That')) }) }
  return { mesocycle: failed.length > 0 ? mesocycle : done.mesocycle, preImage, receipt: { landed: failed.length > 0 ? [] : landed, failed } }
}

/**
 * PUT THE PLANNED SESSION BACK, from the coach's Undo — the same
 * undoSessionKindToday the Exercise tab's button uses, so it is refused the
 * same way once working sets are logged against the new session.
 */
export async function undoSessionKindTodayWrite(
  profileId: string,
  mesocycle: MesocycleWeek[],
  weekNumber: number,
  dayName: string,
  loggedSets: number,
  /** The exercises with working sets logged on the day: an ADDED block comes off while none of it is logged (fix 8). */
  loggedNames?: string[],
  /** The plan before the card (its pre-image): a rest day with NO row then gets no row back, never an empty one. */
  before?: MesocycleWeek[] | null,
): Promise<{ ok: true; mesocycle: MesocycleWeek[] } | { ok: false; refusal: string }> {
  const { undoSessionKindToday } = await import('./session-kind')
  const undone = undoSessionKindToday(mesocycle, weekNumber, dayName, loggedSets, loggedNames)
  if (!undone.ok) return undone
  // A LATER REST DAY'S CARD (fix 8 (5)) was built on an empty row; the put-back removes it again when the plan had none.
  const hadNoRow = !!before && !before.find(w => w.week_number === weekNumber)?.days.some(d => d.day === dayName)
  const back = { ...undone, mesocycle: hadNoRow ? undone.mesocycle.map(w => w.week_number !== weekNumber ? w : { ...w, days: w.days.filter(d => d.day !== dayName || d.exercises.length > 0 || !!d.plannedActivity) }) : undone.mesocycle }
  const week = back.mesocycle.find(w => w.week_number === weekNumber)
  if (week && profileId) await saveMesocycleWeek(profileId, week)
  return { ok: true, mesocycle: back.mesocycle }
}

export interface CardioSessionPayload {
  weekNumber: number
  dayName: string
  activity: string
  minutes: number
  targetRpe: number
  reason?: string
  /** The rounds, when the session is intervals: started on the round timer from the day's card (planned-rounds.ts). */
  rounds?: { rounds: number; workSeconds: number; restSeconds: number } | null
  /** 'today' writes the live week only; 'permanent' carries it to the rest of the block. */
  scope: 'today' | 'permanent'
  /** More sessions on other free days, written with this one in one tap (the app's conditioning week, 5 Dec 2026). */
  also?: Array<Pick<CardioSessionPayload, 'dayName' | 'activity' | 'minutes' | 'targetRpe' | 'reason' | 'rounds'>>
  /** The sessions are the APP's suggestion he said yes to (the conditioning week's "Add these to my plan"): the hard-day
   *  budget may ease them in a later week, as it does the app's own (B5e F6). */
  appSuggested?: boolean
}

/**
 * THE ROW A REST DAY WOULD HAVE IF THE PLAN KEPT ONE. A plan keeps rows for its training days, and for the odd rest
 * day carrying optional cardio; an ordinary rest day has none. Putting a session ON such a day (the chat walk of
 * 18 Nov 2026: "put a run on Saturday" was answered "I couldn't find Saturday on your plan") starts from this, on the
 * card and in the write, so the two agree about what the day was.
 */
const WEEKDAY_NAMES = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday']
export function emptyRestRow(dayName: string): MesocycleWeek['days'][number] {
  return { day: dayName, focus: 'Rest', exercises: [] }
}

/**
 * PUTS A CARDIO SESSION ON A DAY, as part of the plan.
 *
 * Ashley, 15 Sep 2026: *"I want when it adds a session like a cardio session
 * that it's actually a useful card like other workouts not empty."*
 *
 * It writes a `PlannedActivity`, which is the shape three screens learned to
 * render earlier the same day — the card on Today, the week list, tomorrow's
 * preview. That ordering was the point: a card that cannot be rendered must
 * not be offered, and before that fix this would have produced exactly the
 * blank "log a walk or other activity" box she reported.
 *
 * IT REFUSES A DAY THAT ALREADY HAS LIFTING ON IT. `plannedActivity` means
 * "this activity is the WHOLE day" (types.ts says so), so writing one onto a
 * day holding exercises would make "is this the session or an extra?"
 * unanswerable from the data — and the screens, which lead with the
 * prescription, would hide the lifting behind it. Adding cardio AFTER a lift
 * is what `recommendedCardio` already means and is a different request.
 */
export async function executeCardioSession(
  profile: UserProfile,
  mesocycle: MesocycleWeek[],
  payload: CardioSessionPayload,
): Promise<AdaptationResult> {
  const preImage = mesocycle
  const landed: string[] = []
  const failed: { op: string; error: string }[] = []

  const week = mesocycle.find(w => w.week_number === payload.weekNumber)
  if (!week) {
    return { mesocycle, preImage, receipt: { landed, failed: [{ op: 'add', error: "I can't see that week on your plan just now." }] } }
  }
  // EVERY SESSION OF THE TAP (one, or the conditioning week's several), each on its own free day.
  const all = [payload, ...(payload.also ?? []).map(a => ({ ...payload, ...a, also: undefined }))]
  // THE SAME ANSWER THE SAVER USES, asked rather than re-derived (test:silent-writes §6).
  const touched = new Set(weeksTouchedByScope(mesocycle, payload.weekNumber, payload.scope).map(w => w.week_number))
  let next = mesocycle
  for (const one of all) {
    // A REST DAY USUALLY HAS NO ROW (see emptyRestRow): the row is made here, in each week this writes. Only for a real
    // weekday: a name that is not one is still refused rather than invented.
    const known = week.days.find(d => d.day === one.dayName)
    if (!known && !WEEKDAY_NAMES.includes(one.dayName)) {
      return { mesocycle, preImage, receipt: { landed: [], failed: [{ op: 'add', error: `I couldn't find ${one.dayName} on your plan.` }] } }
    }
    const day = known ?? emptyRestRow(one.dayName)
    if (day.exercises.length > 0) {
      return {
        mesocycle,
        preImage,
        // ALL OR NOTHING: a day that cannot take its session leaves the whole tap unwritten, and says which day.
        receipt: { landed: [], failed: [{ op: 'add', error: `${one.dayName} already has a session on it.` }] },
      }
    }

    const withActivity = (w: MesocycleWeek): MesocycleWeek => ({
      ...w,
      // A LATER WEEK WHERE THIS DAY TRAINS IS LEFT ALONE: the activity is the whole day, and writing it over a session
      // there would hide the lifting behind it, the thing this refuses for the week he asked about.
      days: (w.days.some(d => d.day === one.dayName) ? w.days : [...w.days, emptyRestRow(one.dayName)]).map(d => d.day !== one.dayName || d.exercises.length > 0 ? d : {
        ...d,
        focus: one.activity,
        is_scheduled: true,
        // THE SUGGESTION GOES WHEN THE PRESCRIPTION ARRIVES. recommendedCardio
        // is an add-on the generator offers for an empty day; once the day HAS a
        // session, leaving it would be two prescriptions on one day and no way
        // to tell which is which.
        recommendedCardio: undefined,
        mobilityFiller: undefined,
        plannedActivity: {
          placed_by_person: true,
          ...(payload.appSuggested ? { app_suggested: true } : {}),
          activity: one.activity,
          duration: one.minutes,
          targetRpe: one.targetRpe,
          ...(one.reason ? { reason: one.reason } : {}),
          ...(one.rounds ? { rounds: { rounds: one.rounds.rounds, workSeconds: one.rounds.workSeconds, restSeconds: one.rounds.restSeconds } } : {}),
        },
      }),
    })
    next = next.map(w => (touched.has(w.week_number) ? withActivity(w) : w))
    landed.push(`${one.dayName}: ${one.activity}, ${one.minutes} min at RPE ${one.targetRpe}${one.rounds ? `, ${blockShape({ ...one.rounds })}` : ''}`)
  }

  // THE WEEK'S HARD DAYS, AFTER THE PLACEMENT (B5e, the lead's review F6; hard-days.ts): at most three, never two in a
  // row, the app's added hard work eased where it breaks that, never a session he placed himself nor his sport. In the
  // week he asked about only the days this tap wrote may change (a day already done this week is never rewritten).
  // B5f (the lead's review, 12 Dec 2026): a session HE places eases nothing, in any week. It is his (counted, never eased)
  // and the card says only what he placed, so easing the app's neighbouring conditioning in the later weeks of the block
  // would be a change nobody stated. Only the app's own suggestion, once he says yes, is fitted to the budget.
  const wrote = new Set(all.map(o => o.dayName))
  if (payload.appSuggested) next = plansWithinHardDayBudget(next, profile.concurrent_activities, touched, (wn, d) => wn !== payload.weekNumber || wrote.has(d))

  if (!profile.id) {
    return { mesocycle: next, preImage, receipt: { landed: [], failed: [{ op: 'save', error: 'No profile to save against' }] } }
  }
  try {
    await saveScopedEdit(profile.id, next, payload.weekNumber, payload.scope)
  } catch (err) {
    console.error('executeCardioSession: persisting failed', err)
    return { mesocycle: next, preImage, receipt: { landed: [], failed: [{ op: 'save', error: planSaveFailureText(err, didNotSave('That session')) }] } }
  }

  return { mesocycle: next, preImage, receipt: { landed, failed } }
}

export interface ScheduleChangePayload {
  /** The days the user will train, replacing whatever was there. */
  trainingDays: string[]
  fromWeek: number
  /** The first date the change may touch (her "from next week"); absent means from today. Run 5, H28. */
  fromDate?: string
  /** Makes the confirmed rebuild the same plan the card was read off. */
  seedKey?: string
  reason?: string
}

/**
 * Changes which days are training days, then rebuilds from the live week.
 *
 * REUSES rebuildFromCurrentWeek — the same path the Profile screen's rebuild
 * offer takes, which is already gated. Nothing new about how a plan is
 * generated; this is only a new way to ask for one. Past weeks are untouched,
 * because they hold work somebody actually did.
 */
export async function executeScheduleChange(
  profile: UserProfile,
  mesocycle: MesocycleWeek[],
  exclusions: string[],
  payload: ScheduleChangePayload,
  /** Which days are already trained — the rebuild leaves them alone. */
  context: PlanEditContext,
): Promise<AdaptationResult> {
  const preImage = mesocycle
  const wanted = new Set(payload.trainingDays.map(d => d.toLowerCase()))
  const updated: UserProfile = {
    ...profile,
    training_days: (profile.training_days ?? []).map(d => ({ ...d, available: wanted.has(d.day.toLowerCase()) })),
  }

  const rebuild = await rebuildFromCurrentWeek(updated, exclusions, mesocycle, payload.fromWeek, context, { fromDate: payload.fromDate, seedKey: payload.seedKey, loadCarries: rebuildLoadCarries('training_days') })
  if (!rebuild.ok || !rebuild.mesocycle) {
    return {
      mesocycle,
      preImage,
      receipt: { landed: [], failed: [{ op: 'rebuild', error: rebuild.error ?? 'The plan could not be rebuilt.' }] },
    }
  }

  const failed: { op: string; error: string }[] = []
  if (profile.id) {
    try { await updateProfileField(profile.id, { training_days: updated.training_days }) }
    catch { failed.push({ op: 'save', error: "The new days didn't save" }) }
    for (const week of rebuild.mesocycle) {
      if (week.week_number < payload.fromWeek) continue
      try { await saveMesocycleWeek(profile.id, week) }
      catch (err) { failed.push({ op: 'save', error: planSaveFailureText(err, `Week ${week.week_number} didn't save`) }) }
    }
  }

  return {
    mesocycle: rebuild.mesocycle,
    preImage,
    receipt: {
      landed: failed.length === 0
        ? [`Training days: ${payload.trainingDays.join(', ')}`,
           rebuiltLine(rebuild, payload.fromWeek)]
        : [],
      failed,
    },
  }
}

// ---------------------------------------------------------------------------
// CHANGING HOW THEY TRAIN — 5 Sep 2026.
//
// The first of the ten Profile settings the coach could not touch (VISION:
// "Settings and chat are equal paths"), and the one that reshapes the whole
// programme: exercise-plan.ts reads training_style for the pool's style
// filter, the base rep range per tier, and STYLE_CONFIGS. Built as
// executeScheduleChange with the field swapped, because it is the same
// operation — a lasting profile change the plan has to follow, from the live
// week forward, past weeks untouched — and the same generation path
// Settings' rebuild offer already takes. Nothing new about how a plan is
// built; only a new way to ask for one.
// ---------------------------------------------------------------------------

export interface StyleChangePayload {
  /** The style they will train in from now on, replacing whatever was there. */
  trainingStyle: TrainingStyle
  fromWeek: number
  /** The first date the change may touch (her "from next week"); absent means from today. Run 5, H28. */
  fromDate?: string
  /** Makes the confirmed rebuild the same plan the card was read off. */
  seedKey?: string
  reason?: string
}

export async function executeStyleChange(
  profile: UserProfile,
  mesocycle: MesocycleWeek[],
  exclusions: string[],
  payload: StyleChangePayload,
  /** Which days are already trained — the rebuild leaves them alone. */
  context: PlanEditContext,
): Promise<AdaptationResult> {
  const preImage = mesocycle
  const updated: UserProfile = { ...profile, training_style: payload.trainingStyle }

  const rebuild = await rebuildFromCurrentWeek(updated, exclusions, mesocycle, payload.fromWeek, context, { fromDate: payload.fromDate, seedKey: payload.seedKey, keep: rebuildKeepsLifts('training_style'), loadCarries: rebuildLoadCarries('training_style') })
  if (!rebuild.ok || !rebuild.mesocycle) {
    return {
      mesocycle,
      preImage,
      receipt: { landed: [], failed: [{ op: 'rebuild', error: rebuild.error ?? 'The plan could not be rebuilt.' }] },
    }
  }

  // Rebuild first, write second — the field only changes once there is a
  // plan that matches it. Writing the style and then failing the rebuild
  // would recreate the exact divergence this tool exists to close.
  const failed: { op: string; error: string }[] = []
  if (profile.id) {
    try { await updateProfileField(profile.id, { training_style: payload.trainingStyle }) }
    catch { failed.push({ op: 'save', error: "The new style didn't save" }) }
    for (const week of rebuild.mesocycle) {
      if (week.week_number < payload.fromWeek) continue
      try { await saveMesocycleWeek(profile.id, week) }
      catch (err) { failed.push({ op: 'save', error: planSaveFailureText(err, `Week ${week.week_number} didn't save`) }) }
    }
  }

  return {
    mesocycle: rebuild.mesocycle,
    preImage,
    receipt: {
      landed: failed.length === 0
        ? [`Training style: ${STYLE_OPTIONS.find(o => o.value === payload.trainingStyle)?.label ?? payload.trainingStyle}`,
           rebuiltLine(rebuild, payload.fromWeek)]
        : [],
      failed,
    },
  }
}

// ---------------------------------------------------------------------------
// HOW LONG SESSIONS ARE, FROM NOW ON — 16 Sep 2026.
//
// The lasting twin of executeSessionShorten, which is TODAY only. Deliberately
// the same shape as executeStyleChange rather than a new one: both are a
// lasting profile-column change that invalidates the plan, and holding them in
// one shape is what stops the two answering differently.
//
// ASHLEY'S RULING, from three options: rebuild the rest of the block around
// the new length. Over trimming what is already there — a 60-minute session
// with its end chopped off is not a session designed for 45 — and over waiting
// for the next block, which leaves weeks of sessions that do not fit.
// ---------------------------------------------------------------------------
// GOAL CHANGE — the LAST setup answer that existed on neither surface, added
// 17 Sep 2026. Built in the same shape as executeStyleChange rather than a
// new one, for the reason that shape exists: both are a lasting profile-column
// change that invalidates the plan, and holding them in one shape is what
// stops the two answering differently.
//
// ASHLEY'S RULING, 17 Sep 2026, from three options: training AND food, from
// this week. Over asking about food as a second question — somebody training
// for muscle while still eating a fat-loss deficit is the worst of both — and
// over finishing the current block first, which can mean three weeks of work
// they have already said they do not want.
//
// THE FOOD HALF IS NOT IN THIS FUNCTION, AND THAT IS NOT AN OMISSION.
// The calorie and macro targets are DERIVED from fitness_goal every time
// computeTargets runs (macro-calculator reads it for the deficit, the carb
// prescription and the label), and App owns a macro effect keyed on that
// field. So writing the goal below IS the food change: the targets move on
// the next render, with the notice that effect now carries. Recomputing them
// here would be a second, divergent copy of a number the app already derives.
// Rebuilding the MEALS around the new targets is the caller's, because it
// costs an edge call — the screen does it on the rebuild confirm, and so does
// the coach's confirm branch.
// ---------------------------------------------------------------------------

export interface GoalChangePayload {
  /** What they are training for from now on, replacing whatever was there. */
  fitnessGoal: FitnessGoal
  fromWeek: number
  /** The first date the change may touch (her "from next week"); absent means from today. Run 5, H28. */
  fromDate?: string
  /** Makes the confirmed rebuild the same plan the card was read off. */
  seedKey?: string
  reason?: string
}

export async function executeGoalChange(
  profile: UserProfile,
  mesocycle: MesocycleWeek[],
  exclusions: string[],
  payload: GoalChangePayload,
  /** Which days are already trained — the rebuild leaves them alone. */
  context: PlanEditContext,
): Promise<AdaptationResult> {
  const preImage = mesocycle
  const updated: UserProfile = { ...profile, fitness_goal: payload.fitnessGoal }

  const rebuild = await rebuildFromCurrentWeek(updated, exclusions, mesocycle, payload.fromWeek, context, { fromDate: payload.fromDate, seedKey: payload.seedKey, keep: rebuildKeepsLifts('fitness_goal'), loadCarries: rebuildLoadCarries('fitness_goal') })
  if (!rebuild.ok || !rebuild.mesocycle) {
    return {
      mesocycle,
      preImage,
      receipt: { landed: [], failed: [{ op: 'rebuild', error: rebuild.error ?? 'The plan could not be rebuilt.' }] },
    }
  }

  // Rebuild first, write second — the same order executeStyleChange holds, and
  // it matters more here. Writing the goal and then failing the rebuild would
  // leave someone labelled for a goal, eating for it (the targets follow the
  // field immediately), and training the old plan. That is a worse state than
  // the one before they asked.
  const failed: { op: string; error: string }[] = []
  if (profile.id) {
    try { await updateProfileField(profile.id, { fitness_goal: payload.fitnessGoal }) }
    catch { failed.push({ op: 'save', error: "The new goal didn't save" }) }
    for (const week of rebuild.mesocycle) {
      if (week.week_number < payload.fromWeek) continue
      try { await saveMesocycleWeek(profile.id, week) }
      catch (err) { failed.push({ op: 'save', error: planSaveFailureText(err, `Week ${week.week_number} didn't save`) }) }
    }
  }

  return {
    mesocycle: rebuild.mesocycle,
    preImage,
    receipt: {
      landed: failed.length === 0
        ? [`Goal: ${GOAL_OPTIONS.find(o => o.value === payload.fitnessGoal)?.label ?? payload.fitnessGoal}`,
           rebuiltLine(rebuild, payload.fromWeek)]
        : [],
      failed,
    },
  }
}

// ---------------------------------------------------------------------------

export interface RunningGoalPayload {
  /** The running goal from now on, or null to take running out of the plan. */
  runningGoal: string | null
  /** A race date he told the coach (his ruling of 13 Nov 2026: the coach only asks it), or null. */
  raceDate: string | null
  /** The longest he says he runs non-stop now, in minutes, or null. */
  baseMinutes: number | null
  fromWeek: number
  fromDate?: string
  seedKey?: string
  reason?: string
}

/**
 * A RUNNING GOAL SET OR CHANGED BY THE COACH (his 13 Nov 2026 strategy, slice 6): the same road as the session length.
 * Rebuild first, write second, so a failed rebuild never leaves a profile saying "5 km" over a plan with no runs.
 */
export async function executeRunningGoal(
  profile: UserProfile,
  mesocycle: MesocycleWeek[],
  exclusions: string[],
  payload: RunningGoalPayload,
  context: PlanEditContext,
): Promise<AdaptationResult> {
  const preImage = mesocycle
  const fields = { running_goal: payload.runningGoal, running_race_date: payload.raceDate, running_base_minutes: payload.baseMinutes }
  const updated: UserProfile = { ...profile, ...fields }
  const rebuild = await rebuildFromCurrentWeek(updated, exclusions, mesocycle, payload.fromWeek, context, { fromDate: payload.fromDate, seedKey: payload.seedKey })
  if (!rebuild.ok || !rebuild.mesocycle) {
    return { mesocycle, preImage, receipt: { landed: [], failed: [{ op: 'rebuild', error: rebuild.error ?? 'The plan could not be rebuilt.' }] } }
  }
  const failed: { op: string; error: string }[] = []
  if (profile.id) {
    try { await updateProfileField(profile.id, fields) }
    catch (e) {
      failed.push({ op: 'save', error: isMissingColumnError(e as { code?: string; message?: string }, 'running_goal') || isMissingColumnError(e as { code?: string; message?: string }, 'running_race_date') || isMissingColumnError(e as { code?: string; message?: string }, 'running_base_minutes')
        ? "Running goals aren't switched on yet, so nothing was changed"
        : "The running goal didn't save" })
    }
    if (failed.length === 0) {
      for (const week of rebuild.mesocycle) {
        if (week.week_number < payload.fromWeek) continue
        try { await saveMesocycleWeek(profile.id, week) }
        catch (err) { failed.push({ op: 'save', error: planSaveFailureText(err, `Week ${week.week_number} didn't save`) }) }
      }
    }
  }
  const goal = isRunningGoal(payload.runningGoal) ? payload.runningGoal : null
  return {
    mesocycle: failed.length === 0 ? rebuild.mesocycle : mesocycle,
    preImage,
    receipt: {
      landed: failed.length === 0
        ? [`Running goal: ${goal ? runningGoalLabel(goal) : 'none'}`,
           ...(goal && payload.raceDate ? [`Race day: ${raceDateWords(payload.raceDate)}`] : []),
           rebuiltLine(rebuild, payload.fromWeek)]
        : [],
      failed,
    },
  }
}

// CARDIO DAYS A WEEK, BY CHAT (28 Nov 2026, the lead's review of item 1, MUST 3-4): the coach's rebuild road, the same
// as the running goal's. The card was read off a seeded trial (finishRebuildCard); this runs that seed. REBUILD FIRST,
// WRITE SECOND: a rebuild that fails writes nothing. Once the count is saved, a week that fails to save leaves a
// half-saved plan, and the receipt says exactly that (the count landed, which weeks did not), never "nothing changed".
/** The coach's "training you enjoy" card (coach-routes/enjoyed-training.ts): his picks after the change. */
export interface EnjoyedTrainingPayload {
  picks: string[]
  fromWeek: number
  fromDate?: string
  seedKey?: string
}

/**
 * THE TRAINING HE ENJOYS, FROM THE COACH'S CARD (his ruling 15 Dec 2026): the cardio days' road exactly. The rebuild
 * first, from the seed the card was read from; the picks saved; the weeks written; the true state said.
 */
export async function executeEnjoyedTraining(
  profile: UserProfile,
  mesocycle: MesocycleWeek[],
  exclusions: string[],
  payload: EnjoyedTrainingPayload,
  context: PlanEditContext,
): Promise<AdaptationResult> {
  const preImage = mesocycle
  const updated: UserProfile = { ...profile, enjoyed_training: payload.picks }
  const rebuild = await rebuildFromCurrentWeek(updated, exclusions, mesocycle, payload.fromWeek, context, { fromDate: payload.fromDate, seedKey: payload.seedKey })
  if (!rebuild.ok || !rebuild.mesocycle) {
    return { mesocycle, preImage, receipt: { landed: [], failed: [{ op: 'rebuild', error: rebuild.error ?? 'The plan could not be rebuilt, so nothing was changed.' }] } }
  }
  const failed: { op: string; error: string }[] = []
  let saved = false
  if (profile.id) {
    try { await updateProfileField(profile.id, { enjoyed_training: payload.picks }); saved = true }
    catch (e) {
      failed.push({ op: 'save', error: isMissingColumnError(e as { code?: string; message?: string }, 'enjoyed_training')
        ? "Training you enjoy isn't switched on yet, so nothing was changed"
        : "Your picks didn't save, so nothing was changed" })
    }
    if (failed.length === 0) {
      for (const week of rebuild.mesocycle) {
        if (week.week_number < payload.fromWeek) continue
        try { await saveMesocycleWeek(profile.id, week) }
        catch (err) { failed.push({ op: 'save', error: planSaveFailureText(err, `Week ${week.week_number} didn't save`) }) }
      }
    }
  }
  const named = payload.picks.length ? enjoyedTrainingNames(payload.picks.filter(isWorkoutType)).join(', ') : 'none'
  if (saved && failed.length > 0) failed.unshift({ op: 'save', error: `Training you enjoy is saved, but not every week of your plan was rebuilt. Undo puts it all back, or ask me again to finish it` })
  return {
    mesocycle: failed.length === 0 ? rebuild.mesocycle : mesocycle,
    preImage,
    receipt: {
      landed: !saved ? [] : failed.length === 0 ? [`Training you enjoy: ${named}`, rebuiltLine(rebuild, payload.fromWeek)] : [`Training you enjoy: ${named}`],
      failed,
    },
  }
}

export interface CardioDaysPayload {
  cardioDays: 0 | 1 | 2 | 3
  fromWeek: number
  fromDate?: string
  seedKey?: string
}

export async function executeCardioDays(
  profile: UserProfile,
  mesocycle: MesocycleWeek[],
  exclusions: string[],
  payload: CardioDaysPayload,
  context: PlanEditContext,
): Promise<AdaptationResult> {
  const preImage = mesocycle
  const updated: UserProfile = { ...profile, cardio_days_per_week: payload.cardioDays }
  const rebuild = await rebuildFromCurrentWeek(updated, exclusions, mesocycle, payload.fromWeek, context, { fromDate: payload.fromDate, seedKey: payload.seedKey })
  if (!rebuild.ok || !rebuild.mesocycle) {
    return { mesocycle, preImage, receipt: { landed: [], failed: [{ op: 'rebuild', error: rebuild.error ?? 'The plan could not be rebuilt, so nothing was changed.' }] } }
  }
  const failed: { op: string; error: string }[] = []
  let countSaved = false
  if (profile.id) {
    try { await updateProfileField(profile.id, { cardio_days_per_week: payload.cardioDays }); countSaved = true }
    catch (e) {
      failed.push({ op: 'save', error: isMissingColumnError(e as { code?: string; message?: string }, 'cardio_days_per_week')
        ? "Cardio days aren't switched on yet, so nothing was changed"
        : "The cardio days didn't save, so nothing was changed" })
    }
    if (failed.length === 0) {
      for (const week of rebuild.mesocycle) {
        if (week.week_number < payload.fromWeek) continue
        try { await saveMesocycleWeek(profile.id, week) }
        catch (err) { failed.push({ op: 'save', error: planSaveFailureText(err, `Week ${week.week_number} didn't save`) }) }
      }
    }
  }
  // THE TRUE STATE, said (MUST 4): the count saved and a week did not is a half-saved plan. The count is LANDED (the
  // caller updates the app's profile from it, and Undo stays offered to put everything back), the weeks that failed are
  // failed, and one line says what that means for him.
  if (countSaved && failed.length > 0) failed.unshift({ op: 'save', error: `Cardio days a week is saved as ${payload.cardioDays}, but not every week of your plan was rebuilt. Undo puts it all back, or ask me again to finish it` })
  return {
    mesocycle: failed.length === 0 ? rebuild.mesocycle : mesocycle,
    preImage,
    receipt: {
      landed: !countSaved ? [] : failed.length === 0 ? [`Cardio days a week: ${payload.cardioDays}`, rebuiltLine(rebuild, payload.fromWeek)] : [`Cardio days a week: ${payload.cardioDays}`],
      failed,
    },
  }
}

export interface SessionLengthPayload {
  /** The band their sessions run to from now on, replacing whatever was set. */
  sessionDuration: SessionDuration
  fromWeek: number
  /** The first date the change may touch (her "from next week"); absent means from today. Run 5, H28. */
  fromDate?: string
  /** Makes the confirmed rebuild the same plan the card was read off. */
  seedKey?: string
  reason?: string
}

export async function executeSessionLength(
  profile: UserProfile,
  mesocycle: MesocycleWeek[],
  exclusions: string[],
  payload: SessionLengthPayload,
  /** Which days are already trained — the rebuild leaves them alone. */
  context: PlanEditContext,
): Promise<AdaptationResult> {
  const preImage = mesocycle
  const updated: UserProfile = { ...profile, session_duration_preference: payload.sessionDuration }

  const rebuild = await rebuildFromCurrentWeek(updated, exclusions, mesocycle, payload.fromWeek, context, { fromDate: payload.fromDate, seedKey: payload.seedKey, loadCarries: rebuildLoadCarries('session_duration_preference') })
  if (!rebuild.ok || !rebuild.mesocycle) {
    return {
      mesocycle,
      preImage,
      receipt: { landed: [], failed: [{ op: 'rebuild', error: rebuild.error ?? 'The plan could not be rebuilt.' }] },
    }
  }

  // REBUILD FIRST, WRITE SECOND — the same order as the style change, for the
  // same reason: writing the new length and then failing the rebuild would
  // leave the profile saying 45 minutes while every session on screen still
  // ran to 60. That divergence is the exact thing this tool exists to close,
  // so the failure path must not recreate it.
  const failed: { op: string; error: string }[] = []
  if (profile.id) {
    try { await updateProfileField(profile.id, { session_duration_preference: payload.sessionDuration }) }
    catch { failed.push({ op: 'save', error: "The new session length didn't save" }) }
    for (const week of rebuild.mesocycle) {
      if (week.week_number < payload.fromWeek) continue
      try { await saveMesocycleWeek(profile.id, week) }
      catch (err) { failed.push({ op: 'save', error: planSaveFailureText(err, `Week ${week.week_number} didn't save`) }) }
    }
  }

  return {
    mesocycle: rebuild.mesocycle,
    preImage,
    receipt: {
      landed: failed.length === 0
        ? [`Sessions: ${DURATION_OPTIONS.find(o => o.value === payload.sessionDuration)?.label ?? payload.sessionDuration}`,
           rebuiltLine(rebuild, payload.fromWeek)]
        : [],
      failed,
    },
  }
}

// ---------------------------------------------------------------------------
// RESTING A PRESCRIBED DAY — 31 Aug 2026.
//
// The plainer half of the swap this file already executes. "I'm doing Muay
// Thai instead" had a tool; "rest day today" did not, so the coach answered
// it with a sentence and no write, and the day showed as missed the next
// morning. Ashley's ruling: record it, but confirm first — so it rides the
// same propose -> confirm -> execute -> receipt rail as every other change
// rather than writing the moment the model decides it heard one.
// ---------------------------------------------------------------------------

export interface RestDayPayload {
  /** ISO date of the day being rested. */
  date: string
  /** The day's name, for the receipt — resolved by the caller, not re-derived here. */
  dayName: string
  /** What the session would have been, for the receipt. */
  sessionFocus?: string
  reason?: string
}

export interface RestDayResult {
  receipt: PendingActionReceipt
}

export async function executeRestDay(
  profile: UserProfile,
  payload: RestDayPayload,
): Promise<RestDayResult> {
  if (!profile.id) {
    return { receipt: { landed: [], failed: [{ op: 'save', error: 'No profile to save against' }] } }
  }
  const ok = await setDeliberateRest(profile.id, payload.date, true)
  if (!ok) {
    return { receipt: { landed: [], failed: [{ op: 'save', error: "Couldn't mark that day — try again in a moment" }] } }
  }
  return {
    receipt: {
      landed: [`${payload.dayName}: resting${payload.sessionFocus ? ` instead of ${payload.sessionFocus}` : ''}`],
      failed: [],
    },
  }
}

/** Clears the flag. The day goes back to whatever it was — due, or missed. */
export async function undoRestDay(profileId: string, payload: RestDayPayload): Promise<boolean> {
  return setDeliberateRest(profileId, payload.date, false)
}

// ---------------------------------------------------------------------------
// "I'M DOING MUAY THAI INSTEAD" — now on the same rail as the other three.
//
// This was the FIRST of the four day-verbs to exist (25 Aug 2026) and the last
// to ask. It was built to stop the coach SAYING a day was marked when nothing
// could mark it, and it fixed that by writing immediately, server-side. Six
// days later Ashley ruled on the rest-day version — "record it, but confirm
// first" — and every day-verb built afterwards proposed. This one never came
// back for it, so on 15 Sep 2026 the coach changed her record with no card and
// no tap, and she reported it as the chat lying to her.
//
// THE WRITES ARE THE SCREEN'S, NOT A SECOND COPY. setSwappedForActivity and
// saveCardioLog are exactly what WhatHappenedSheet's "I did something else
// instead" calls, so the coach and the day menu leave identical rows — and
// swapped_for_activity keeps the single client writer test:what-happened §3
// pins.
// ---------------------------------------------------------------------------

export interface SwapForActivityPayload {
  /** ISO date of the day being swapped. */
  date: string
  /** The day's name, for the receipt — resolved by the caller, not re-derived here. */
  dayName: string
  /** What they are doing instead, in their own words. */
  activityName: string
  /** What the session would have been, for the receipt. */
  sessionFocus?: string
  /** Only ever a figure they actually said; null when they did not. */
  durationMinutes?: number | null
  intensityRpe?: number | null
  /** Still to come, so there is nothing to log yet — the day is marked either way. */
  activityPlanned?: boolean
}

export interface SwapForActivityResult {
  receipt: PendingActionReceipt
}

export async function executeSwapForActivity(
  profile: UserProfile,
  payload: SwapForActivityPayload,
): Promise<SwapForActivityResult> {
  if (!profile.id) {
    return { receipt: { landed: [], failed: [{ op: 'save', error: 'No profile to save against' }] } }
  }
  const ok = await setSwappedForActivity(profile.id, payload.date, payload.activityName)
  if (!ok) {
    return { receipt: { landed: [], failed: [{ op: 'save', error: "Couldn't swap that day — try again in a moment" }] } }
  }
  const landed = [`${payload.dayName}: ${payload.activityName}${payload.sessionFocus ? ` instead of ${payload.sessionFocus}` : ''}`]
  // THE DAY IS MARKED EITHER WAY; THE ACTIVITY IS LOGGED ONLY WHEN THERE IS
  // SOMETHING TRUE TO LOG. A class that has not happened yet has no duration
  // to record, and a duration nobody stated is a number the app invented —
  // both were live defects on the write path (8 Sep 2026, two rows for one
  // evening and a guessed 60 minutes for a class still hours away).
  const minutes = payload.durationMinutes
  if (!payload.activityPlanned && typeof minutes === 'number' && minutes > 0) {
    saveCardioLog({
      userId: profile.id,
      date: payload.date,
      activityName: payload.activityName,
      durationMinutes: Math.round(minutes),
      intensityRpe: payload.intensityRpe ?? 6,
      notes: 'Swapped in place of the prescribed lifting session',
    })
    landed.push(`${payload.activityName}: ${Math.round(minutes)} min logged`)
  }
  return { receipt: { landed, failed: [] } }
}

/** Clears the swap. The day goes back to whatever it was — due, or missed. */
export async function undoSwapForActivity(profileId: string, payload: SwapForActivityPayload): Promise<boolean> {
  return setSwappedForActivity(profileId, payload.date, null)
}

// ---------------------------------------------------------------------------
// A WORKOUT MADE OF TIMER BLOCKS, from the coach — Ashley's ruling A, 8 Oct
// 2026 (docs/plans/timer-circuit-log.md). The SAME rows the screen writes:
// one cardio log per block under its own name, and, when it replaced the day's
// session, the same day swap the screen's offer makes, named for the blocks.
// The effort is one she stated (the server refuses to build the card without
// one), never a default.
// ---------------------------------------------------------------------------

export interface CircuitBlockPayload {
  activityName: string
  rounds: number
  workSeconds: number
  restSeconds: number
  /** Work plus the rests between rounds, whole minutes, at least 1. */
  durationMinutes: number
  /** "5 × 3 min" — the block's note, and how the coach's Undo finds it again. */
  shape: string
}

export interface CircuitLogPayload {
  date: string
  dayName: string
  blocks: CircuitBlockPayload[]
  intensityRpe: number
  /** The day's swap name when the circuit replaced its session; null when it did not. */
  swapName: string | null
  sessionFocus?: string | null
}

export async function executeCircuitLog(
  profile: UserProfile,
  payload: CircuitLogPayload,
): Promise<{ receipt: PendingActionReceipt }> {
  if (!profile.id) {
    return { receipt: { landed: [], failed: [{ op: 'save', error: 'No profile to save against' }] } }
  }
  const landed: string[] = []
  const failed: PendingActionReceipt['failed'] = []
  for (const b of payload.blocks) {
    const view = saveCardioLog({
      userId: profile.id,
      date: payload.date,
      activityName: b.activityName,
      durationMinutes: b.durationMinutes,
      intensityRpe: payload.intensityRpe,
      notes: b.shape,
    })
    if (view) landed.push(`${b.activityName}: ${b.shape}`)
    else failed.push({ op: 'save', error: `Couldn't log ${b.activityName}` })
  }
  if (payload.swapName && failed.length === 0) {
    const ok = await setSwappedForActivity(profile.id, payload.date, payload.swapName)
    if (ok) landed.push(`${payload.dayName}: counted as your workout${payload.sessionFocus ? ` instead of ${payload.sessionFocus}` : ''}`)
    else failed.push({ op: 'save', error: `Couldn't count it as ${payload.dayName}'s workout` })
  }
  return { receipt: { landed, failed } }
}

/** Takes the blocks off the day, and the swap with them when the card made one. */
export async function undoCircuitLog(profileId: string, payload: CircuitLogPayload): Promise<boolean> {
  const ok = await deleteCardioLogsMatching(profileId, payload.date, payload.blocks.map(b => ({ activityName: b.activityName, notes: b.shape })))
  // Both halves or it says so: a swap left on the day is not "undone" (27 Oct 2026).
  const cleared = payload.swapName ? await setSwappedForActivity(profileId, payload.date, null) : true
  return ok && cleared
}

/**
 * ONE CARDIO ACTIVITY SHE ALREADY DID, LOGGED AS EXTRA (Sam live test, 20 Oct 2026). The coach's half of Exercise →
 * Add unplanned work: the same one cardio row (her activity, minutes, effort and, when she gave it, distance), and
 * the lift stays on the plan. When the card offered it and she chose "Count it as today's workout", the same day
 * swap the screen's "Count it as today's workout" makes, named for the activity.
 */
export interface CardioLogPayload {
  date: string
  dayName: string
  activityName: string
  durationMinutes: number
  intensityRpe: number
  distanceKm: number | null
  /** The day's lifting session when it was still due with nothing logged, so the card could offer to count it. */
  countableFocus: string | null
}

export async function executeCardioLog(
  profile: UserProfile,
  payload: CardioLogPayload,
  countAsWorkout: boolean,
): Promise<{ receipt: PendingActionReceipt; counted: boolean }> {
  if (!profile.id) return { receipt: { landed: [], failed: [{ op: 'save', error: 'No profile to save against' }] }, counted: false }
  const view = saveCardioLog({
    userId: profile.id,
    date: payload.date,
    activityName: payload.activityName,
    durationMinutes: payload.durationMinutes,
    intensityRpe: payload.intensityRpe,
    distanceKm: payload.distanceKm,
    notes: null,
  })
  if (!view) return { receipt: { landed: [], failed: [{ op: 'save', error: `Couldn't log the ${payload.activityName.toLowerCase()}` }] }, counted: false }
  const landed = [`${payload.activityName}: ${cardioReadback({ activity: payload.activityName, minutes: payload.durationMinutes, rpe: payload.intensityRpe, distanceKm: payload.distanceKm }).replace(`${payload.activityName} · `, '')}`]
  const failed: PendingActionReceipt['failed'] = []
  let counted = false
  if (countAsWorkout && payload.countableFocus) {
    counted = await setSwappedForActivity(profile.id, payload.date, payload.activityName)
    if (counted) landed.push(`${payload.dayName}: counted as your workout instead of ${payload.countableFocus}`)
    else failed.push({ op: 'save', error: `Couldn't count it as ${payload.dayName}'s workout` })
  }
  return { receipt: { landed, failed }, counted }
}

/**
 * Takes the activity off the day, and the swap with it when "Count it as today's workout" made one: the day is read,
 * and a swap is cleared only when it names this activity (a swap made some other way is not this card's to undo).
 */
export async function undoCardioLog(profileId: string, payload: CardioLogPayload): Promise<boolean> {
  const ok = await deleteCardioLogsMatching(profileId, payload.date, [{ activityName: payload.activityName, notes: null }])
  if (payload.countableFocus) {
    const { data } = await supabase.from('workout_sessions').select('*').eq('profile_id', profileId).eq('date', payload.date).maybeSingle()
    if ((data as { swapped_for_activity?: string | null } | null)?.swapped_for_activity === payload.activityName) {
      if (!(await setSwappedForActivity(profileId, payload.date, null))) return false
    }
  }
  return ok
}

export interface MissedSessionPayload {
  /** ISO date of the day that was missed. */
  date: string
  /** The day's name, for the receipt — resolved by the caller, not re-derived here. */
  dayName: string
  /** What the session would have been, for the receipt. */
  sessionFocus?: string
  reason?: string
}

export interface MissedSessionResult {
  receipt: PendingActionReceipt
}

/**
 * "I missed it", confirmed. Its own executor and its own column — never a
 * rest-day write in disguise. Ashley's ruling, 10 Sep 2026: a missed day
 * stays missed on the record, so the week keeps counting it; the only thing
 * this changes is that the app now KNOWS rather than infers.
 */
export async function executeMissedSession(
  profile: UserProfile,
  payload: MissedSessionPayload,
): Promise<MissedSessionResult> {
  if (!profile.id) {
    return { receipt: { landed: [], failed: [{ op: 'save', error: 'No profile to save against' }] } }
  }
  const ok = await setMarkedMissed(profile.id, payload.date, true)
  if (!ok) {
    return { receipt: { landed: [], failed: [{ op: 'save', error: "Couldn't mark that day — try again in a moment" }] } }
  }
  return {
    receipt: {
      landed: [`${payload.dayName}: missed${payload.sessionFocus ? ` — ${payload.sessionFocus}` : ''}`],
      failed: [],
    },
  }
}

export async function undoMissedSession(profileId: string, payload: MissedSessionPayload): Promise<boolean> {
  return setMarkedMissed(profileId, payload.date, false)
}

export interface SessionMovePayload {
  /** ISO date of the day the session was prescribed for. */
  fromDate: string
  /** ISO date it is being run on instead. */
  toDate: string
  /** Both day names, resolved by the caller against the live plan — not re-derived here. */
  fromDayName: string
  toDayName: string
  /** What the session is, for the receipt. */
  sessionFocus?: string
  /**
   * Set when the day they NAMED was already taken and this is the next free
   * one. The card says so; the receipt repeats it, because a move that landed
   * two days from where she asked is exactly the thing she should not have to
   * discover later.
   */
  requestedDayName?: string
  /** Why that day could not be used, so the receipt says the same as the card (QA, 14 Nov 2026). */
  requestedWhyNot?: 'busy' | 'gone' | 'other_week' | 'moved_in'
  reason?: string
  /**
   * What they did INSTEAD on the day the session left, when the same message
   * said so ("Muay Thai tonight"). Recorded on confirm only when it has
   * happened and they said how long — see alsoDoingIsLoggable; a class that
   * is still to come marks nothing, and the coach asks afterwards.
   */
  alsoDoing?: AlsoDoing
}

export async function executeSessionMove(
  profile: UserProfile,
  payload: SessionMovePayload,
): Promise<RestDayResult> {
  if (!profile.id) {
    return { receipt: { landed: [], failed: [{ op: 'save', error: 'No profile to save against' }] } }
  }
  const ok = await setSessionMove(profile.id, payload.fromDate, payload.toDate)
  if (!ok) {
    return { receipt: { landed: [], failed: [{ op: 'save', error: "Couldn't move that session — try again in a moment" }] } }
  }
  const landed = [
    `${payload.fromDayName}${payload.sessionFocus ? `'s ${payload.sessionFocus}` : ''} moved to ${payload.toDayName}`
    + (payload.requestedDayName
      ? (payload.requestedWhyNot === 'gone' ? ` (${payload.requestedDayName} had already gone)`
        : payload.requestedWhyNot === 'other_week' ? ` (${payload.requestedDayName} is in a different training week)`
        : payload.requestedWhyNot === 'moved_in' ? ` (${payload.requestedDayName} already had another day's session moved onto it)`
        : ` (${payload.requestedDayName} already had a session on it)`)
      : ''),
  ]
  const failed: { op: string; error: string }[] = []
  // THE PASSENGER, through the client's own cardio path — clientId dedupe,
  // the offline queue, the plausibility bound — never a bare insert. Only
  // when it has happened and they said how long: a duration the model
  // guessed never reaches here (the server drops it), and a class still to
  // come is not a log entry.
  if (payload.alsoDoing && alsoDoingIsLoggable(payload.alsoDoing)) {
    const a = payload.alsoDoing
    const view = saveCardioLog({
      userId: profile.id,
      date: payload.fromDate,
      activityName: a.activity,
      durationMinutes: a.durationMinutes as number,
      intensityRpe: 6,
      notes: 'Done instead of the moved session',
    })
    if (view) landed.push(`${a.activity} logged for ${payload.fromDayName}: ${a.durationMinutes} min`)
    else failed.push({ op: 'log activity', error: `Couldn't log the ${a.activity} — the duration didn't look right` })
  }
  return { receipt: { landed, failed } }
}

/**
 * Clears the move. Deliberately leaves any activity the confirm logged: the
 * move was a plan, the activity happened, and undoing a plan must not erase a
 * fact. The activity has its own Undo on the Exercise tab.
 */
export async function undoSessionMove(profileId: string, payload: SessionMovePayload): Promise<boolean> {
  return setSessionMove(profileId, payload.fromDate, null)
}

// ---------------------------------------------------------------------------
// "I ALSO DO MUAY THAI TWICE A WEEK" — a second sport, on a standing schedule.
//
// Ashley's ruling, 6 Sep 2026, choosing this over cutting volume and over
// recording it without acting: keep the gym days, put the LIGHTER sessions on
// the class days, and keep prescribed cardio off those nights. The generator
// reads `concurrent_activities` for exactly that (concurrent-activity.ts);
// this executor is what finally WRITES the field, which nothing had done since
// the column was created in July.
//
// Same rail as executeScheduleChange / executeStyleChange, for the same
// reason: a lasting profile change the plan has to follow. Rebuild first,
// write second — the field only changes once there is a plan that matches it.
// ---------------------------------------------------------------------------

export interface ConcurrentActivityPayload {
  /** The activity as validated by the client builder — days canonical, vocabulary checked. */
  activity: ConcurrentActivity
  /**
   * PASSENGERS. Her sentence carried a day change AND an activity; two confirm
   * cards for one sentence reads as the app not listening. When present these
   * are applied in the same rebuild. Absent = leave the profile's value alone.
   */
  trainingDays?: string[]
  gymTimeOfDay?: 'morning' | 'evening'
  fromWeek: number
  /** The first date the change may touch (her "from next week"); absent means from today. Run 5, H28. */
  fromDate?: string
  /** Makes the confirmed rebuild the same plan the card was read off. */
  seedKey?: string
  reason?: string
}

/**
 * The profile a second-sport change rebuilds against — one function, so the card's trial (ChatAssistant) and the
 * confirm run the same plan. Replace by name, otherwise append: telling the coach about Muay Thai a second time
 * with different days corrects it rather than duplicating it.
 */
export function profileAfterConcurrentActivity(profile: UserProfile, payload: Pick<ConcurrentActivityPayload, 'activity' | 'trainingDays' | 'gymTimeOfDay'>): UserProfile {
  const others = (profile.concurrent_activities ?? []).filter(a => a.name.toLowerCase() !== payload.activity.name.toLowerCase())
  const activities: ConcurrentActivity[] = [...others, payload.activity]
  const wanted = payload.trainingDays ? new Set(payload.trainingDays.map(d => d.toLowerCase())) : null
  return {
    ...profile,
    concurrent_activities: activities,
    training_days: wanted
      ? (profile.training_days ?? []).map(d => ({ ...d, available: wanted.has(d.day.toLowerCase()) }))
      : profile.training_days,
    preferred_time: payload.gymTimeOfDay ?? profile.preferred_time,
  }
}

export async function executeConcurrentActivity(
  profile: UserProfile,
  mesocycle: MesocycleWeek[],
  exclusions: string[],
  payload: ConcurrentActivityPayload,
  /** Which days are already trained — the rebuild leaves them alone. */
  context: PlanEditContext,
): Promise<AdaptationResult> {
  const preImage = mesocycle
  const updated = profileAfterConcurrentActivity(profile, payload)
  const activities = updated.concurrent_activities ?? []
  const wanted = payload.trainingDays ? new Set(payload.trainingDays.map(d => d.toLowerCase())) : null

  const rebuild = await rebuildFromCurrentWeek(updated, exclusions, mesocycle, payload.fromWeek, context, { fromDate: payload.fromDate, seedKey: payload.seedKey })
  if (!rebuild.ok || !rebuild.mesocycle) {
    return {
      mesocycle,
      preImage,
      receipt: { landed: [], failed: [{ op: 'rebuild', error: rebuild.error ?? 'The plan could not be rebuilt.' }] },
    }
  }

  const failed: { op: string; error: string }[] = []
  if (profile.id) {
    const patch: Partial<UserProfile> = { concurrent_activities: activities }
    if (wanted) patch.training_days = updated.training_days
    if (payload.gymTimeOfDay) patch.preferred_time = payload.gymTimeOfDay
    try { await updateProfileField(profile.id, patch) }
    catch { failed.push({ op: 'save', error: "The activity didn't save" }) }
    for (const week of rebuild.mesocycle) {
      if (week.week_number < payload.fromWeek) continue
      try { await saveMesocycleWeek(profile.id, week) }
      catch (err) { failed.push({ op: 'save', error: planSaveFailureText(err, `Week ${week.week_number} didn't save`) }) }
    }
  }

  const landed = failed.length === 0
    ? [
        `Other training: ${describeActivity(payload.activity)}`,
        ...volumeReceiptLine(profile, payload.activity),
        ...(wanted ? [`Training days: ${payload.trainingDays!.join(', ')}`] : []),
        ...(payload.gymTimeOfDay ? [`Gym sessions: ${payload.gymTimeOfDay}s`] : []),
        rebuiltLine(rebuild, payload.fromWeek),
      ]
    : []

  return { mesocycle: rebuild.mesocycle, preImage, receipt: { landed, failed } }
}

/**
 * The receipt's volume line for a second sport. Present only when the rule
 * in concurrent-activity.ts counts it as load, and honest in the one case the
 * notch has nowhere to go: someone already at low recovery keeps the
 * schedule change and nothing comes off the sets.
 */
function volumeReceiptLine(profile: UserProfile, activity: ConcurrentActivity): string[] {
  if (!activityCountsAsLoad(activity)) return []
  if (activity.keep_full_volume) return [`Lifting volume: full, as you chose, despite ${activity.name}`]
  if ((profile.recovery_capacity || 'moderate') === 'low') {
    return [`Lifting volume: already at its lowest setting — ${activity.name} changes the schedule, not the sets`]
  }
  return [`Lifting volume: one recovery notch down for ${activity.name} — revert any time from the workout card`]
}

export interface SecondSportVolumePayload {
  /** true = keep full lifting volume despite the sport(s); false = put the notch back. */
  keepFullVolume: boolean
  fromWeek: number
  /** The first date the change may touch; absent means from today. Run 5, H28. */
  fromDate?: string
  /** Makes the confirmed rebuild the same plan the card was read off. */
  seedKey?: string
}

/**
 * The workout card's one-tap toggle, Ashley's ruling of 6 Sep 2026: "a
 * simple inline button to Revert to Full Volume". Same shape as
 * executeConcurrentActivity — rebuild first, write second, forward-only — so
 * a failed rebuild writes nothing and the card can say exactly which half
 * failed. Applies to every activity the rule counts, because the card shows
 * one line for all of them; the choice lives on each activity
 * (keep_full_volume) so removing the sport removes it too.
 */
export async function executeSecondSportVolume(
  profile: UserProfile,
  mesocycle: MesocycleWeek[],
  exclusions: string[],
  payload: SecondSportVolumePayload,
  /** Which days are already trained — the rebuild leaves them alone. */
  context: PlanEditContext,
): Promise<AdaptationResult & { profilePatch: Partial<UserProfile> }> {
  const preImage = mesocycle
  const activities: ConcurrentActivity[] = (profile.concurrent_activities ?? []).map(a => {
    if (!activityCountsAsLoad(a)) return a
    if (payload.keepFullVolume) return { ...a, keep_full_volume: true }
    const { keep_full_volume: _reverted, ...rest } = a
    return rest
  })
  const names = [...new Set((profile.concurrent_activities ?? []).filter(activityCountsAsLoad).map(a => a.name))].join(' and ')
  const updated: UserProfile = { ...profile, concurrent_activities: activities }

  const rebuild = await rebuildFromCurrentWeek(updated, exclusions, mesocycle, payload.fromWeek, context, { fromDate: payload.fromDate, seedKey: payload.seedKey })
  if (!rebuild.ok || !rebuild.mesocycle) {
    return {
      mesocycle, preImage, profilePatch: {},
      receipt: { landed: [], failed: [{ op: 'rebuild', error: rebuild.error ?? 'The plan could not be rebuilt.' }] },
    }
  }

  const failed: { op: string; error: string }[] = []
  if (profile.id) {
    try { await updateProfileField(profile.id, { concurrent_activities: activities }) }
    catch { failed.push({ op: 'save', error: "That choice didn't save" }) }
    for (const week of rebuild.mesocycle) {
      if (week.week_number < payload.fromWeek) continue
      try { await saveMesocycleWeek(profile.id, week) }
      catch (err) { failed.push({ op: 'save', error: planSaveFailureText(err, `Week ${week.week_number} didn't save`) }) }
    }
  }

  const landed = failed.length === 0
    ? [
        payload.keepFullVolume
          ? `Lifting volume: full, despite ${names}`
          : `Lifting volume: one recovery notch down for ${names}`,
        rebuiltLine(rebuild, payload.fromWeek),
      ]
    : []

  return { mesocycle: rebuild.mesocycle, preImage, receipt: { landed, failed }, profilePatch: { concurrent_activities: activities } }
}

// ---------------------------------------------------------------------------
// A SESSION TOLD TO THE CHAT ABOUT AN EARLIER DAY, AND ITS UNDO (the lead's SHOULD 8, 28 Nov 2026; item 4 of the
// advise-then-allow handover). The chat writes that day's sets, marks the day done, and keeps what it wrote: the
// sets' keys, the activities' ids, and whether the day was already marked done. Undo takes back exactly that, and
// opens the day again only when this write was what closed it.
// ---------------------------------------------------------------------------

/** A past day's session row BEFORE the chat writes: null when there is none, 'unknown' when it cannot be read. */
export async function pastSessionRow(userId: string, date: string): Promise<{ id: string; done: boolean } | null | 'unknown'> {
  const { data, error } = await supabase.from('workout_sessions').select('*').eq('profile_id', userId).eq('date', date).maybeSingle()
  if (error) return 'unknown'
  const row = data as { id?: string; is_completed?: boolean } | null
  return row?.id ? { id: row.id, done: !!row.is_completed } : null
}

/** Removes a day's session row the chat made, only while it holds no sets (Undo of a past-day log, SHOULD 4). */
async function removeEmptyPastSession(userId: string, sessionId: string): Promise<boolean> {
  const { data, error } = await supabase.from('exercise_set_logs').select('*').eq('user_id', userId).eq('session_id', sessionId)
  if (error) return false
  if (((data as unknown[] | null) ?? []).length > 0) return true // sets of his own are there: the day stays
  const { error: delErr } = await supabase.from('workout_sessions').delete().eq('id', sessionId).eq('profile_id', userId)
  return !delErr
}

/** Opens a past day again (the write that closed it is being undone). Throws on a refused write, so Undo can say so. */
async function reopenPastSession(sessionId: string): Promise<void> {
  const { error } = await supabase.from('workout_sessions').update({ is_completed: false, finished_at: null }).eq('id', sessionId)
  if (error) throw error
}

/** What a past-day log keeps for its Undo (the receipt's token). */
export interface PastDayLogToken {
  date: string
  logged: { exerciseId: string; setNumber: number }[]
  cardio: string[]
  /** The session row this write marked done, and whether it was ALREADY done (then Undo leaves it done). */
  sessionId: string | null
  wasDone: boolean
  /** The write MADE the day's session row (none before): Undo removes it again once it holds no sets (SHOULD 4). */
  created?: boolean
}

/**
 * Takes a past-day log back: each set it wrote (by its key on THAT day), each activity, and the day's "done" mark only
 * when this write set it.
 */
export async function undoPastDayLog(
  userId: string,
  token: PastDayLogToken,
  deps: {
    deleteSet: (p: { userId: string; date: string; exerciseId: string; setNumber: number; isWarmup: boolean; dropIndex: number }) => void
    deleteCardioLog: (clientId: string) => Promise<unknown>
  },
): Promise<{ ok: true } | { ok: false; partial: boolean }> {
  for (const k of token.logged) deps.deleteSet({ userId, date: token.date, exerciseId: k.exerciseId, setNumber: k.setNumber, isWarmup: false, dropIndex: 0 })
  for (const id of token.cardio) { try { await deps.deleteCardioLog(id) } catch (err) { console.error('Undoing a past-day activity failed:', err) } }
  if (!token.sessionId || token.logged.length === 0) return { ok: true }
  // THE DAY BACK AS IT WAS (SHOULD 4): a row this write made goes once it is empty; a day it closed is opened again.
  // The sets are already off by here, so a failure is PARTIAL, said as such, never "Undo failed".
  try {
    if (token.created) {
      await (await import('./set-log-store')).flushPending()
      if (!(await removeEmptyPastSession(userId, token.sessionId))) return { ok: false, partial: true }
    } else if (!token.wasDone) await reopenPastSession(token.sessionId)
  } catch { return { ok: false, partial: true } }
  return { ok: true }
}

// ---------------------------------------------------------------------------
// ONE EXERCISE'S SETS, REPS OR WEIGHT, FROM THE COACH (advise, then allow, item 12; his ruling 28 Nov 2026). The
// screen's own functions (exercise-dose.ts, Builder A): the advice on the card, a hard stop (the load ceilings, the
// pregnancy rules) refused in words. Re-run at confirm against the live plan and the scope he tapped.
// ---------------------------------------------------------------------------
export interface ExerciseDosePayload {
  weekNumber: number
  dayName: string
  sayDay?: string
  exIndex: number
  exerciseName: string
  sets?: number
  reps?: { low: number; high: number } | null
  kg?: number
  /** The weight his card SHOWS now (today: the row's own number after progression and a break's easing). */
  fromKg?: number
  /** Why that number is under the plan's (back after a break), said again when he goes past it. */
  easedNote?: string | null
  scope: 'today' | 'permanent'
}

/** The dose change and the weight change, one after the other, through the screen's functions. Pure. */
export async function planExerciseDose(
  mesocycle: MesocycleWeek[],
  profile: UserProfile,
  p: ExerciseDosePayload,
  latestDate: string,
): Promise<{ ok: true; mesocycle: MesocycleWeek[]; advice: string[] } | { ok: false; refusal: string }> {
  const { changeExerciseDose, changeExerciseWeight } = await import('./exercise-dose')
  const slot = mesocycle.find(w => w.week_number === p.weekNumber)?.days.find(d => d.day === p.dayName)?.exercises[p.exIndex]
  // THE CARD NAMED ONE EXERCISE: a plan that moved under it since is never edited in the wrong slot.
  if (!slot || slot.name !== p.exerciseName) return { ok: false, refusal: `${p.dayName}'s session has changed since I offered this, so nothing was changed. Ask me again and I'll work it out from what's there now.` }
  let next = mesocycle
  const advice: string[] = []
  if (p.sets != null || p.reps) {
    const r = changeExerciseDose({ mesocycle: next, profile, weekNumber: p.weekNumber, dayName: p.dayName, exIndex: p.exIndex, sets: p.sets ?? slot.sets, reps: p.reps ?? null, scope: p.scope })
    if (!r.changed) return { ok: false, refusal: r.refusal ?? "I couldn't change that." }
    next = r.mesocycle; advice.push(...r.advice)
  }
  if (p.kg != null) {
    const r = changeExerciseWeight({ mesocycle: next, profile, weekNumber: p.weekNumber, dayName: p.dayName, exIndex: p.exIndex, kg: p.kg, scope: p.scope, fromKg: p.fromKg ?? slot.suggested_load_kg ?? p.kg, latestDate, easedNote: p.easedNote ?? null })
    if (!r.changed) return { ok: false, refusal: r.refusal ?? "I couldn't change that." }
    next = r.mesocycle; advice.push(...r.advice)
  }
  if (next === mesocycle) return { ok: false, refusal: `Tell me the sets, the reps or the weight you want for ${p.exerciseName}.` }
  return { ok: true, mesocycle: next, advice }
}

export async function executeExerciseDose(
  profile: UserProfile,
  mesocycle: MesocycleWeek[],
  payload: ExerciseDosePayload,
  latestDate: string,
): Promise<AdaptationResult> {
  const preImage = mesocycle
  const done = await planExerciseDose(mesocycle, profile, payload, latestDate)
  if (!done.ok) return { mesocycle, preImage, receipt: { landed: [], failed: [{ op: 'propose_exercise_dose', error: done.refusal }] } }
  const slot = done.mesocycle.find(w => w.week_number === payload.weekNumber)?.days.find(d => d.day === payload.dayName)?.exercises[payload.exIndex]
  const landed = [`${payload.exerciseName}: ${slot ? `${slot.sets} × ${slot.reps}${slot.suggested_load_kg != null ? ` @ ${slot.suggested_load_kg} kg` : ''}` : 'changed'}`]
  try { if (profile.id) await saveScopedEdit(profile.id, done.mesocycle, payload.weekNumber, payload.scope) }
  catch (err) { return { mesocycle, preImage, receipt: { landed: [], failed: [{ op: 'save', error: planSaveFailureText(err, didNotSave('That change')) }] } } }
  return { mesocycle: done.mesocycle, preImage, receipt: { landed, failed: [] } }
}

/**
 * HOW A LIFT FELT, ON AN EARLIER DAY'S SET (handover item 8; the lead's review MUST 3): ONLY the effort column of that
 * one row changes. Its time, weight, reps, week and day stay exactly as he logged them (an upsert of the whole set
 * rewrote them). Found by the day's session and the set's own key; false when the row cannot be found or written.
 */
export async function setPastSetEffort(userId: string, date: string, exerciseId: string, setNumber: number, rpe: number | null): Promise<boolean> {
  const { data: session, error: sErr } = await supabase.from('workout_sessions').select('*').eq('profile_id', userId).eq('date', date).maybeSingle()
  const sessionId = (session as { id?: string } | null)?.id
  if (sErr || !sessionId) return false
  const { data, error } = await supabase.from('exercise_set_logs').update({ rpe })
    .eq('session_id', sessionId).eq('user_id', userId).eq('exercise_id', exerciseId).eq('set_number', setNumber)
    .eq('is_warmup', false).eq('drop_index', 0).select('*')
  return !error && ((data as unknown[] | null)?.length ?? 0) > 0
}
