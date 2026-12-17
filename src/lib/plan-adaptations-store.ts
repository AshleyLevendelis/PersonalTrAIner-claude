// ---------------------------------------------------------------------------
// I/O layer for plan_adaptations (mirrors pending-actions-store.ts's
// conventions). The shared time-bounded storage/revert mechanism both the
// injury and equipment adaptation features reuse — neither writes
// fitness_profiles.injuries or a user_facts ban row; see the migration's own
// doc comment for why a third store was needed here.
//
// Reversion is a check-on-load sweep, not a real timer — no scheduled-job
// infra exists in this codebase (pending-actions-store.ts's own
// expireOldPendingActions comment). Callers invoke
// checkAndRevertExpiredAdaptations once per mesocycle load (App.tsx).
// ---------------------------------------------------------------------------

import { latePregnancyHold, holdLatePregnancyWeeks } from './late-pregnancy-hold'
import { supabase } from './supabase'
import { getAppNow, getLocalDateString } from './dev-clock'
import { planDayDate } from './plan-guard'
import { standingExclusionsKnown } from './standing-exclusions'
import { constraintProfile, effectiveConstraints } from './effective-constraints'
import { saveMesocycleWeek, isNetworkFailure } from './mesocycle-persistence'
import { isConnectionFailure } from './connection-error'
import { isChunkLoadError } from './chunk-reload'
import type { MesocycleWeek, UserProfile } from './types'
import { revertAdaptationChanges, adaptationConflictTest, type AdaptationRecord } from './plan-adaptations'
import type { DayGuard } from './plan-guard'

export type PlanAdaptationKind = 'injury' | 'equipment'
export type PlanAdaptationStatus = 'active' | 'ended_early' | 'expired'

export interface PlanAdaptationRow {
  id: string
  profile_id: string
  kind: PlanAdaptationKind
  status: PlanAdaptationStatus
  injury_code: string | null
  equipment_override: string | null
  severity: string | null
  reason: string | null
  affected_week_numbers: number[]
  /**
   * What ending this adaptation must put back. An `AdaptationRecord` (each
   * changed day and slot) since 9 Oct 2026; whole weeks on older rows. A JSON
   * column, so the new shape needed no migration. Read by
   * `revertAdaptationChanges`, which understands both.
   */
  pre_image: AdaptationRecord | MesocycleWeek[]
  pending_action_id: string | null
  starts_at: string
  expires_at: string
  ended_at: string | null
  created_at: string
}

export interface CreatePlanAdaptationInput {
  profileId: string
  kind: PlanAdaptationKind
  injuryCode?: string | null
  equipmentOverride?: string | null
  severity?: string | null
  reason?: string | null
  /** The weeks touched — kept so older readers of the row still make sense of it. */
  affectedWeekNumbers: number[]
  /** Each day and slot this adaptation changed. See `AdaptationRecord`. */
  record: AdaptationRecord
  pendingActionId?: string | null
  durationDays: number
}

export async function createPlanAdaptation(input: CreatePlanAdaptationInput): Promise<PlanAdaptationRow> {
  // THE APP'S CLOCK (QA walk Q2, 11 Dec 2026): every reader asks isAdaptationActive at getAppNow, so the end is set on
  // the same clock. On the phone's raw one, a knee niggle on 16 Sep (the dev clock) read "Easing off your knees until
  // 18 Dec" and ran for three months.
  const startsAt = getAppNow(input.profileId)
  const expiresAt = new Date(startsAt.getTime() + input.durationDays * 24 * 60 * 60 * 1000)
  const { data, error } = await supabase
    .from('plan_adaptations')
    .insert({
      profile_id: input.profileId,
      kind: input.kind,
      status: 'active',
      injury_code: input.injuryCode ?? null,
      equipment_override: input.equipmentOverride ?? null,
      severity: input.severity ?? null,
      reason: input.reason ?? null,
      affected_week_numbers: input.affectedWeekNumbers,
      pre_image: input.record,
      pending_action_id: input.pendingActionId ?? null,
      starts_at: startsAt.toISOString(),
      expires_at: expiresAt.toISOString(),
    })
    .select()
    .single()
  if (error) throw error
  // No row back is no row saved: the caller puts the eased weeks back (B6 review, 1b), never a start with nothing to end.
  if (!data) throw new Error('The ease-off was not saved')
  return data as PlanAdaptationRow
}

/**
 * STARTING AN EASE-OFF IS ALL OR NOTHING (B6 review, 1b): the eased weeks are saved first, so a row that then fails to
 * save would leave the plan eased with nothing to end it, its stand-ins permanent. Here the row is written and, when it
 * cannot be, the weeks it changed are saved back as they were. `putBack` false means the put-back failed too: the
 * caller re-reads the stored plan, so the screen shows what is really there. One road for the exercise row and the coach.
 */
export async function recordEaseOffOrPutBack(
  input: CreatePlanAdaptationInput,
  before: MesocycleWeek[],
  after: MesocycleWeek[],
): Promise<{ row: PlanAdaptationRow } | { row: null; putBack: boolean }> {
  try {
    return { row: await createPlanAdaptation(input) }
  } catch (err) {
    console.error('Recording an ease-off failed; putting its weeks back:', err)
    // The weeks the executor saved: the ones it handed back as new objects (pending-action-executor.ts changedWeeks).
    const changed = before.filter(w => { const now = after.find(a => a.week_number === w.week_number); return !!now && now !== w })
    try {
      // Weeks already stored, put back: never waits on his unread never-again list (P3f).
      await Promise.all(changed.map(w => saveMesocycleWeek(input.profileId, w, { addsHardStop: true })))
      return { row: null, putBack: true }
    } catch (putBackErr) {
      console.error('Putting the eased weeks back failed too:', putBackErr)
      return { row: null, putBack: false }
    }
  }
}

export async function getActiveAdaptations(profileId: string): Promise<PlanAdaptationRow[]> {
  return (await getActiveAdaptationsChecked(profileId)).rows
}

/** The same read, saying whether it failed: the plan update never rebuilds without a running ease-off it could not read. */
export async function getActiveAdaptationsChecked(profileId: string): Promise<{ rows: PlanAdaptationRow[]; failed: boolean }> {
  const { data, error } = await supabase
    .from('plan_adaptations')
    .select('*')
    .eq('profile_id', profileId)
    .eq('status', 'active')
  if (error || !data) return { rows: [], failed: true }
  return { rows: data as PlanAdaptationRow[], failed: false }
}

/**
 * EVERY EASE-OFF HE HAS HAD, running or ended, saying whether the read failed (Builder B7, 14 Dec 2026, item 8): a block
 * ramp logged by another road is judged on ITS day, and an ease-off that has ended since still covered that day.
 */
export async function getAllAdaptationsChecked(profileId: string): Promise<{ rows: PlanAdaptationRow[]; failed: boolean }> {
  const { data, error } = await supabase
    .from('plan_adaptations')
    .select('*')
    .eq('profile_id', profileId)
  if (error || !data) return { rows: [], failed: true }
  return { rows: data as PlanAdaptationRow[], failed: false }
}

/**
 * The live plan an adaptation is being ended against: what it holds NOW, which
 * days are already trained, and whose plan it is. Required, because ending is
 * a change to the plan like any other and obeys the same day guard.
 */
export interface LivePlan {
  mesocycle: MesocycleWeek[]
  isProtected: DayGuard
  profile: UserProfile
  /** Everything the person has banned — never put back by an ending. */
  exclusions: string[]
  /** The plan's start, so her pregnancy weeks are read on real dates (absent: the safe side, late throughout). */
  planCreatedAt?: string
  /** A read the plan context rests on failed (PlanEditContext.readFailed): an ending refuses, never guesses (#3). */
  readFailed?: boolean
  /**
   * The adaptations running, as loaded with the context: the OTHER ease-offs still apply to the weeks they reach, so a
   * lift ending this one puts back must pass them too (#3). Absent: none other.
   */
  adaptations?: PlanAdaptationRow[]
}

/**
 * THE PROFILE A WEEK IS BUILT AGAINST WHILE THIS ONE ENDS (the lead's #3, 12 Dec 2026): his profile with every OTHER
 * running ease-off that reaches that week (the same constraint profile the rebuild road uses), never this one's.
 */
export function weekProfileWithout(live: LivePlan, endingId: string, today: string): (weekNumber: number) => UserProfile {
  const others = (live.adaptations ?? []).filter(a => a.id !== endingId)
  const cache = new Map<number, UserProfile>()
  return weekNumber => {
    if (others.length === 0) return live.profile
    let p = cache.get(weekNumber)
    if (!p) {
      const week = live.mesocycle.find(w => w.week_number === weekNumber)
      const dates = (week?.days ?? []).map(d => planDayDate(live.planCreatedAt, weekNumber, d.day)).filter((d): d is string => !!d).filter(d => d >= today).sort()
      // A running ease-off reaches this week when it is still running on any day of it from today.
      const reaches = dates.map(d => constraintProfile(live.profile, effectiveConstraints(live.profile, others, new Date(`${d}T12:00:00`)))).find(x => x !== live.profile)
      p = reaches ?? live.profile
      cache.set(weekNumber, p)
    }
    return p
  }
}

/**
 * Ends an adaptation: puts back what IT changed, on days not yet trained, and
 * keeps anything the person has done to those days since. Shared by the
 * automatic expiry sweep and "End now". See `revertAdaptationChanges` for the
 * rule; this is only the plan-then-claim-then-write around it.
 *
 * The conditional update (`.eq('status', 'active')`) runs after the plan is worked
 * out (nothing that can throw comes between it and the save) and its result
 * is checked before any mesocycle write happens — two concurrent callers
 * (e.g. React StrictMode's dev-only double-invoke, or two open tabs) can
 * both SELECT the same row while it's still 'active'; only the update that
 * actually flips the row wins, and the loser returns null and writes
 * nothing, rather than both racing to write and both surfacing a duplicate
 * reversion message.
 *
 * AND IT PUTS THE ROW BACK IF THE RESTORE FAILS. Claiming first is what makes
 * the race safe, but it also means the row is already closed while the weeks
 * that undo the adaptation are still being written — and until 5 Sep 2026 a
 * failure there was permanent: the adaptation was marked expired, nothing
 * would ever sweep it again, and the trainee kept a plan reduced around an
 * injury they had recovered from, with no surface anywhere that could put it
 * back. Reopening costs one write on a path that only runs when something has
 * already gone wrong, and turns permanent loss into "the next load retries".
 */
async function revertAdaptation(profileId: string, row: PlanAdaptationRow, status: 'expired' | 'ended_early', live: LivePlan): Promise<MesocycleWeek[] | null> {
  // A FAILED READ REFUSES (the lead's #3, as every rebuild road, R3): what he has trained cannot be told, so nothing is
  // claimed or written; the next load retries an expiry, and "End now" says it did not end.
  if (live.readFailed) return null
  // THE PLAN IS WORKED OUT BEFORE THE ROW IS CLAIMED (B6, 13 Dec 2026): every step below that can throw (a lazy import,
  // the catalogue's near-copies, re-pricing, the stand-ins, the pregnancy hold) used to run AFTER the claim, outside the
  // try that reopens it, so a throw there left the row ended with the swaps never undone while "End now" said "That
  // didn't end just now". Only the claim and the save remain after it, and a save that fails reopens the row.
  const { bringBackStandIns, hardStops } = await import('./keep-his-lifts')
  const { calibrates, buildReplacementSlot, isMainLiftSlot } = await import('./mesocycle-edit')
  const { getExerciseEntry } = await import('./exercise-db')
  const { settleWeek } = await import('./settle-week')
  const { ensureNearCopies } = await import('./near-copies-loader')
  await ensureNearCopies()
  const weekProfile = weekProfileWithout(live, row.id, getLocalDateString(getAppNow(profileId)))
  const stops = hardStops(live.mesocycle, { exclusions: live.exclusions, planCreatedAt: live.planCreatedAt })
  // IDENTITY THROUGH THE KEEP RULES (the lead's #3, 12 Dec 2026): his lifts come back by name only where they pass his
  // hard stops for that week's profile (the other ease-offs still running), and each is priced afresh: an ending is not
  // a load-neutral cause (K1), so the stored row's old weights, reps and rest never return.
  const reverted = revertAdaptationChanges(
    live.mesocycle, row.pre_image, row.affected_week_numbers ?? [], live.isProtected, live.profile,
    adaptationConflictTest(row.kind, row.injury_code, row.equipment_override), live.exclusions,
    (weekNumber, name) => stops(weekProfile(weekNumber), weekNumber, name),
  )
  const planCalibrates = calibrates(reverted.mesocycle)
  // From 28 weeks pregnant the weights hold (late-pregnancy-hold.ts): weeks dated from the plan start, the pass at the end.
  const hold = latePregnancyHold(live.profile, reverted.mesocycle, live.planCreatedAt)
  let priced = reverted.mesocycle
  const settle = new Map<number, Set<string>>()
  for (const r of reverted.restored) {
    const week = priced.find(w => w.week_number === r.weekNumber)
    const day = week?.days.find(d => d.day === r.dayName)
    const i = day ? day.exercises.findIndex(e => e.name === r.name) : -1
    const entry = getExerciseEntry(r.name)
    if (!week || !day || i < 0 || !entry) continue
    const slot = day.exercises[i]
    // A lift put back that was ITSELF standing in (her pregnancy weeks, a rebuild's stand-in) stays one (B6 third review,
    // B): its record comes with it, so his own lift returns when that reason ends too.
    const built0 = await buildReplacementSlot(slot, entry, weekProfile(r.weekNumber), week, isMainLiftSlot(slot), planCalibrates, undefined, hold)
    const built = slot.stands_in_for ? { ...built0, stands_in_for: slot.stands_in_for } : built0
    priced = priced.map(w => (w.week_number !== r.weekNumber ? w : { ...w, days: w.days.map(d => (d.day !== r.dayName ? d : { ...d, exercises: d.exercises.map((e, j) => (j === i ? built : e)) })) }))
    // A day put back exactly keeps its own order and warm-up; any other day goes through the tail every edit runs.
    if (reverted.exact.some(x => x.weekNumber === r.weekNumber && x.dayName === r.dayName)) continue
    if (!settle.has(r.weekNumber)) settle.set(r.weekNumber, new Set())
    settle.get(r.weekNumber)!.add(r.dayName)
  }
  for (const [weekNumber, days] of settle) {
    priced = priced.map(w => {
      if (w.week_number !== weekNumber) return w
      let settled = w
      for (const dayName of days) settled = settleWeek(settled, dayName, weekProfile(weekNumber), { weekBalance: false }).week
      return settled
    })
  }
  // A STAND-IN WHOSE REASON HAS ENDED GOES (the lead's ruling K3): the record puts back what this change did; a lift a
  // later rebuild carried forward as a stand-in for his (Exercise.stands_in_for) comes back here too, on every day not
  // trained, once his lift passes every hard stop again, for THAT week's profile (#3: the other ease-offs still apply).
  const changedWeeks = new Set(reverted.changedWeeks)
  const weeks: MesocycleWeek[] = []
  for (const w of priced) {
    const r = await bringBackStandIns(w, dayName => !live.isProtected(w.week_number, dayName), weekProfile(w.week_number), priced, { exclusions: live.exclusions, planCreatedAt: live.planCreatedAt }, planCalibrates)
    if (r.back.length > 0) changedWeeks.add(w.week_number)
    weeks.push(r.week)
  }
  const heldWeeks = holdLatePregnancyWeeks(weeks, live.profile, hold, live.isProtected)
  heldWeeks.forEach((w, i) => { if (w !== weeks[i]) changedWeeks.add(w.week_number) })
  const outcome = { ...reverted, mesocycle: heldWeeks, changedWeeks: [...changedWeeks] }

  // NOT CLAIMED WHILE HIS NEVER-AGAIN LIST IS UNREAD (P3f): the weeks it puts back would be refused at the save, so the
  // row would be closed, refused, and reopened. It stays active; the next sweep, once the list is read, ends it.
  if (!standingExclusionsKnown()) return null
  const { data: updated } = await supabase
    .from('plan_adaptations')
    .update({ status, ended_at: new Date().toISOString() })
    .eq('id', row.id)
    .eq('status', 'active') // never double-revert a row another caller already resolved
    .select('id')
  if (!updated || updated.length === 0) return null
  try {
    await Promise.all(
      outcome.mesocycle
        .filter(week => outcome.changedWeeks.includes(week.week_number))
        .map(week => saveMesocycleWeek(profileId, week))
    )
  } catch (err) {
    console.error('Reverting an adaptation failed to restore the plan; reopening it so the next sweep retries:', err)
    // Best effort by necessity — if this write fails too the row stays
    // closed, which is the old behaviour and no worse. Not awaited into the
    // caller's result: either way this reversion did not happen, and saying
    // so is what stops the UI announcing one.
    const { error: reopenError } = await supabase
      .from('plan_adaptations')
      .update({ status: 'active', ended_at: null })
      .eq('id', row.id)
      .eq('status', status)
    if (reopenError) console.error('Reopening the adaptation failed too; it stays ended until put back by hand:', reopenError)
    return null
  }
  return outcome.mesocycle
}

export interface RevertResult {
  /** The whole plan after the ending(s), or null when nothing ended. */
  mesocycle: MesocycleWeek[] | null
  messages: string[]
}

/**
 * Check-on-load sweep — call once per mesocycle load (App.tsx). Ends every
 * adaptation whose expires_at has passed and returns the plan as it now
 * stands, with a human message per ended adaptation for the caller to surface
 * (never model prose — client-authored, matching the existing receipt
 * convention). Adaptations are ended one after another against the running
 * result, so two that overlap cannot overwrite each other's ending.
 */
export async function checkAndRevertExpiredAdaptations(profileId: string, live: LivePlan): Promise<RevertResult> {
  const { data, error } = await supabase
    .from('plan_adaptations')
    .select('*')
    .eq('profile_id', profileId)
    .eq('status', 'active')
    .lt('expires_at', getAppNow(profileId).toISOString())
  if (error || !data || data.length === 0) return { mesocycle: null, messages: [] }

  const messages: string[] = []
  let current: MesocycleWeek[] | null = null
  for (const row of data as PlanAdaptationRow[]) {
    // One ending that throws while it is being worked out leaves ITS row active (it was never claimed) and the others
    // still end, so the weeks already saved for an earlier row still reach the screen (B6, 13 Dec 2026).
    let restored: MesocycleWeek[] | null = null
    try {
      restored = await revertAdaptation(profileId, row, 'expired', { ...live, mesocycle: current ?? live.mesocycle })
    } catch (err) {
      // NEVER SILENTLY PAST ITS WINDOW (B6 review, 1c; CSCS, BACKLOG has the basis): a throw that comes back every load
      // would keep the ease-off running for ever, its stand-ins in the plan and End unable to reach it. After
      // EASE_OFF_END_ATTEMPTS failed loads the row ends without the automatic put-back, and one line says so and names
      // the rebuild that puts the plan back (a rebuild drops a stand-in whose reason has ended).
      // A DROPPED CONNECTION IS NOT A BROKEN ENDING (B6 second review, 3): a part of the app that could not be fetched,
      // or a read that never reached the server, is retried on the next load and never counts toward giving up.
      if (passingFailure(err)) { console.error('Working out an ease-off ending failed on the connection; the next load retries:', err); continue }
      const attempts = noteEndingFailure(row.id)
      console.error(`Working out an ease-off ending failed (attempt ${attempts} of ${EASE_OFF_END_ATTEMPTS}):`, err)
      if (attempts < EASE_OFF_END_ATTEMPTS) continue
      const { data: claimed } = await supabase
        .from('plan_adaptations')
        .update({ status: 'expired', ended_at: getAppNow(profileId).toISOString() })
        .eq('id', row.id)
        .eq('status', 'active')
        .select('id')
      // Ended elsewhere (another phone, End now): its count goes too.
      if (!claimed || claimed.length === 0) { forgetEndingFailures(row.id); continue }
      forgetEndingFailures(row.id)
      messages.push(describeUnrestoredEnding(row))
      continue
    }
    // Ended by another caller (or the read refused): a row no longer running keeps no count; a running one keeps its own.
    if (!restored) { if (!live.readFailed) forgetEndingFailures(row.id); continue }
    forgetEndingFailures(row.id)
    current = restored
    messages.push(describeReversion(row))
  }
  return { mesocycle: current, messages }
}

/**
 * "End now" — the coach has always said "tell me anytime to end it early",
 * and until 9 Oct 2026 nothing called this. Profile's line, the Exercise tab's
 * line and the coach's "recovered" card all do now.
 */
export async function endAdaptationEarly(profileId: string, adaptationId: string, live: LivePlan): Promise<RevertResult> {
  const { data } = await supabase.from('plan_adaptations').select('*').eq('id', adaptationId).eq('profile_id', profileId).maybeSingle()
  if (!data || data.status !== 'active') { if (data) forgetEndingFailures(adaptationId); return { mesocycle: null, messages: [] } }
  const row = data as PlanAdaptationRow
  const restored = await revertAdaptation(profileId, row, 'ended_early', live)
  if (!restored) return { mesocycle: null, messages: [] }
  forgetEndingFailures(row.id)
  return { mesocycle: restored, messages: [describeReversion(row)] }
}

/** A failure that says nothing about the ease-off itself: no connection, or a part of the app not fetched. */
function passingFailure(err: unknown): boolean {
  return isChunkLoadError(err) || isConnectionFailure(err) || isNetworkFailure(err)
}

/** How many loads an expired ease-off's ending may fail before it ends without the automatic put-back (B6 review, 1c). */
const EASE_OFF_END_ATTEMPTS = 3
const ENDING_FAILURES_KEY = 'fitplan_easeoff_end_failures'
const endingFailuresInMemory: Record<string, number> = {}
function readEndingFailures(): Record<string, number> {
  try {
    const raw = typeof localStorage !== 'undefined' ? localStorage.getItem(ENDING_FAILURES_KEY) : null
    if (raw) return JSON.parse(raw) as Record<string, number>
  } catch { /* fall through to this run's own count */ }
  return { ...endingFailuresInMemory }
}
function writeEndingFailures(all: Record<string, number>): void {
  for (const k of Object.keys(endingFailuresInMemory)) delete endingFailuresInMemory[k]
  Object.assign(endingFailuresInMemory, all)
  try { if (typeof localStorage !== 'undefined') localStorage.setItem(ENDING_FAILURES_KEY, JSON.stringify(all)) } catch { /* kept in memory */ }
}
function noteEndingFailure(id: string): number {
  const all = readEndingFailures()
  all[id] = (all[id] ?? 0) + 1
  writeEndingFailures(all)
  return all[id]
}
function forgetEndingFailures(id: string): void {
  const all = readEndingFailures()
  if (!(id in all)) return
  delete all[id]
  writeEndingFailures(all)
}

function describeUnrestoredEnding(row: PlanAdaptationRow): string {
  const what = row.kind === 'injury' ? `easing off your ${row.injury_code?.replace('_', ' ')}` : 'your equipment change'
  return `The time for ${what} is up, but your plan couldn't be put back on its own. Profile, Training, Update my plan rebuilds it with your usual exercises.`
}

function describeReversion(row: PlanAdaptationRow): string {
  if (row.kind === 'injury') return `Your adaptation for your ${row.injury_code?.replace('_', ' ')} ended — the usual exercises are back in the mix.`
  return `Your equipment adaptation ended — your plan is back to normal.`
}
