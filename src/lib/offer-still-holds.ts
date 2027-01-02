// ---------------------------------------------------------------------------
// AN OFFER IS CHECKED AGAINST THE DAY AT THE TAP, AND AN UNDO AGAINST THE PLAN (27-29 Oct 2026, her "fix them").
//
// Found by the workout-scenario testing (BACKLOG, 27 Oct). Two holes, one shape: the coach's card was built from the
// day as it stood when she asked, and nothing looked again.
//
//   1. AT THE TAP. Offered "take Friday off", she then moved Monday's session onto Friday on the screen, or logged
//      Friday's sets, and tapped Apply: the card wrote what it had said ten minutes earlier over what the day was now.
//      claimPendingAction always had a slot for this check; the chat passed `async () => true`. Now the day is read
//      again (its moves, its flags, its logged sets) and the plan's slot is looked at again, and a card that no
//      longer describes the day turns "stale": "This changed since I proposed it — ask me again if you still want
//      it." The card's existing words; nothing is written.
//   2. AT UNDO. Undo puts the plan back as it was before the card, whole weeks of it. After a LATER change to the same
//      weeks, that wiped the later change: the newer card still said "Swapped" over a plan that no longer had it. Now
//      the weeks the card wrote are fingerprinted when it lands, and Undo goes ahead only while they still read the
//      same. Her 30 Sep rule for the meal day-swap's Undo, applied to the plan: put back only what is still as it
//      was left, else say so and touch nothing. A moved session or an activity swap is undone only while the day
//      still holds what that card wrote (a later move of the same session rewrites its record).
//
// Pure apart from the two reads the day check needs, so a gate can ask it with a fake database.
// ---------------------------------------------------------------------------
import { planIsOlder } from './plan-version'
import type { MesocycleWeek, WorkoutDay } from './types'
import { addDays, resolveMoveTarget, sessionForDate, planDayChange, markedDay, type DayMark } from './session-move'
import { dayHasSession } from './day-verbs'
import { dayChangeStands, getSessionMovesInRange, getWeeklyDashboard, type DayChangeRows } from './daily-tracking'
import { supabase } from './supabase'
import { readBorrowedDay } from './borrowed-day'
import { workingSetCount } from './session-delete-words'
import { canonical } from './canonical'

// A plan week as text that reads the same however it was built (in memory or read back), keys in order: canonical.ts.

/** One short fingerprint per week number: what a week holds, not where it came from. */
export function fingerprintWeeks(weeks: MesocycleWeek[]): Record<string, string> {
  const out: Record<string, string> = {}
  for (const w of weeks) {
    const text = canonical(w.days)
    let h = 2166136261
    for (let i = 0; i < text.length; i++) { h ^= text.charCodeAt(i); h = Math.imul(h, 16777619) }
    out[String(w.week_number)] = (h >>> 0).toString(36) + ':' + text.length
  }
  return out
}

/**
 * The weeks an Undo of this card writes back, from what the card did: one week for a today-only change, every week
 * for a rest-of-block one (the undo resaves the whole plan), the run from its first week for the block-wide kinds.
 * Null for a kind whose undo writes no plan week or guards itself.
 */
export function weeksUndoWrites(kind: string, payload: Record<string, unknown>, scope: string | undefined, preImage: MesocycleWeek[]): number[] | null {
  const all = preImage.map(w => w.week_number)
  const week = Number(payload.weekNumber)
  switch (kind) {
    case 'propose_exercise_swap':
    case 'propose_exercise_add':
    case 'propose_exercise_remove':
    case 'propose_exercise_reorder':
    case 'propose_cardio_session':
      return (scope ?? payload.scope) === 'today' ? [week] : all
    case 'propose_session_rebuild':
    case 'propose_session_shorten':
      return [week]
    case 'propose_volume_change': {
      const from = Math.min(...((payload.weekNumbers as number[] | undefined) ?? [week]))
      return all.filter(n => n >= from)
    }
    case 'propose_schedule_change':
    case 'propose_style_change':
    case 'propose_goal_change':
    case 'propose_running_goal':
    case 'propose_session_length':
    case 'propose_cardio_days':
    case 'propose_enjoyed_training':
    case 'propose_concurrent_activity': {
      const from = Number(payload.fromWeek)
      return all.filter(n => n >= from)
    }
    default:
      return null
  }
}

/**
 * After an Apply that reported nothing saved: does the SAVED plan read exactly as the plan did before the tap? A
 * rest-of-block change is several writes, and one that half saved is not "nothing changed". No saved plan at all is
 * the plan the app is still drawing from the profile, so nothing was written. A saved week the plan-before never
 * held is a change.
 */
export function planReadsAsBefore(before: MesocycleWeek[], saved: MesocycleWeek[] | null): boolean {
  if (!saved) return true
  const was = fingerprintWeeks(before)
  const now = fingerprintWeeks(saved)
  return Object.keys(now).every(n => was[n] === now[n])
}

/**
 * Has an Undo already put these weeks back? Every week it writes reads as the plan BEFORE the card. A cardio-days Undo
 * that stopped half way (weeks back, the count's save failed) is finished on a retry rather than refused.
 */
export function weeksAlreadyBack(preImage: MesocycleWeek[], live: MesocycleWeek[], weeks: number[] | null): boolean {
  if (!weeks) return false
  const was = fingerprintWeeks(preImage)
  const now = fingerprintWeeks(live)
  return weeks.every(n => was[String(n)] === undefined || now[String(n)] === was[String(n)])
}

/** Does the plan still read, in every week the Undo would write, as this card left it? No record means no check. */
export function undoStillFits(planAfter: Record<string, string> | undefined, live: MesocycleWeek[], weeks: number[] | null): boolean {
  if (!planAfter || !weeks) return true
  const now = fingerprintWeeks(live)
  return weeks.every(n => planAfter[String(n)] === undefined || now[String(n)] === planAfter[String(n)])
}

export interface OfferCheckContext {
  profileId: string
  today: string
  /** The plan week a date falls in, as Home and the strip read it. */
  planForDate: (date: string) => WorkoutDay[]
  weekOf: (date: string) => number
  /** The live plan, for the cards that point at a slot in it. */
  mesocycle: MesocycleWeek[]
  /** Today's meals logged as eaten; null when the day cannot be read (which answers "holds", as below). */
  loggedMealSlotsToday?: () => Promise<string[] | null>
  /** The profile as the app holds it NOW (the water target and Profile answers the chat's cards change). */
  liveProfile?: Record<string, unknown>
  /** Today's logged sets as the session holds them now. */
  setLogsToday?: readonly { exercise_id?: string | null; set_number: number; is_warmup?: boolean | null; drop_index?: number | null }[]
  /** Today's meal events and water entries as stored now; null when they cannot be read. */
  mealEventsToday?: () => Promise<{ clientId: string; eventType: string }[] | null>
  waterRowsToday?: () => Promise<{ id: string }[] | null>
}

/**
 * Does the card still describe the day, at the moment she taps Apply? Kinds that touch no day or slot always hold.
 * A read that fails answers "holds": the write behind it will fail honestly on the same dead connection.
 */
export async function offerStillHolds(kind: string, payload: Record<string, unknown>, ctx: OfferCheckContext): Promise<boolean> {
  const slot = (dayName: unknown, weekNumber: unknown) => ctx.mesocycle.find(w => w.week_number === Number(weekNumber))?.days.find(d => d.day === dayName)
  switch (kind) {
    // A MEAL ALREADY EATEN IS NOT SWAPPED (8 Nov 2026, QA round 3): an offer to swap tonight's dinner, tapped after
    // the dinner was logged as eaten, wrote a pick, said "Swapped" and changed nothing on Nutrition, which shows what
    // was eaten. The day swap already refused it; the meal swap now turns stale the same way. Today only: a pick on
    // another day is never eaten yet.
    case 'propose_meal_swap': {
      const date = typeof payload.date === 'string' && payload.date ? payload.date : ctx.today
      if (date !== ctx.today || !ctx.loggedMealSlotsToday) return true
      const eaten = await ctx.loggedMealSlotsToday().catch(() => null)
      return !eaten || !eaten.includes(String(payload.slot))
    }
    case 'propose_exercise_swap':
      return slot(payload.dayName, payload.weekNumber)?.exercises[Number(payload.exIndex)]?.name === payload.oldExerciseName
    case 'propose_exercise_remove':
      return slot(payload.dayName, payload.weekNumber)?.exercises[Number(payload.exIndex)]?.name === payload.exerciseName
    case 'propose_exercise_reorder':
      return slot(payload.dayName, payload.weekNumber)?.exercises[Number(payload.fromIndex)]?.name === payload.exerciseName
    // A WORKOUT OF HIS OWN THAT MAY GO "INSTEAD OF TOMORROW'S <session>" (Builder E15): the day it would swap is checked
    // as the "I'm doing X instead" card checks its day (still a session there, nothing trained on it, not swapped yet).
    case 'propose_own_workout': {
      const replaces = payload.replaces as { date?: unknown } | undefined
      return replaces && typeof replaces.date === 'string' ? offerStillHolds('propose_session_activity_swap', { date: replaces.date }, ctx) : true
    }
    // AN UPDATE TO THE LATEST VERSION (plan-update.ts, the lead's review R6): only on the day it was worked out, and only
    // while the plan is still older (another update, a restart or a new plan since makes the card stale).
    case 'propose_plan_update':
      return payload.fromDate === ctx.today && planIsOlder(ctx.mesocycle, {
        liveWeek: Number(payload.fromWeek), today: ctx.today,
        planCreatedAt: typeof payload.planCreatedAt === 'string' ? payload.planCreatedAt : undefined,
      })
    // SMARTER BLOCKS (smart-blocks-controller.ts): only on the day it was worked out; the controller re-works the offer
    // at the tap and refuses one that is no longer the same. The key is scope:date:plan print (scopeOfKey): its DATE is read.
    case 'propose_block_decision':
      return typeof payload.key === 'string' && /:(\d{4}-\d{2}-\d{2})(?::p[0-9a-z]+)?$/.exec(payload.key)?.[1] === ctx.today
    // THE READINESS CHECK-IN (readiness-controller.ts): only on the day it was worked out (readiness:DATE:week:day:print);
    // the controller re-builds today's lighter session at the tap and refuses one whose day has changed since.
    case 'propose_readiness_lighter':
      return typeof payload.key === 'string' && /^readiness:(\d{4}-\d{2}-\d{2}):/.exec(payload.key)?.[1] === ctx.today
    // THE TRAINING HE ENJOYS (P3b, the lead's review item 7): the card was worked out from his picks as they stood; a
    // change on Profile since (or another card) makes it describe a rebuild that is no longer the one Apply would run.
    case 'propose_enjoyed_training': {
      if (!ctx.liveProfile || !Array.isArray(payload.before)) return true
      const key = (xs: unknown) => (Array.isArray(xs) ? [...xs].map(String).sort().join(',') : '')
      return key(ctx.liveProfile.enjoyed_training) === key(payload.before)
    }
    // A SESSION BORROWED ONTO TODAY (28 Nov 2026): only while it is still that day and nothing was borrowed since.
    case 'propose_train_today':
      return payload.date === ctx.today && !readBorrowedDay(ctx.profileId, String(payload.date))
    // A WHOLE SESSION DELETED (29 Nov 2026, the lead's review of round 6): the card named its set count; a set logged
    // since makes the card wrong about what Apply would take, so it turns stale rather than deleting more than it said.
    case 'propose_session_delete': {
      const { data, error } = await supabase.from('exercise_set_logs').select('*').eq('session_id', String(payload.sessionId))
      if (error) return true
      return workingSetCount((data ?? []) as Record<string, unknown>[]) === Number(payload.working)
    }
    // THE BATCH 2 CARDS, CHECKED AT THE TAP (the lead's review, 5 Dec 2026), in their own file so the first screen
    // never downloads them (test:bundle): loaded only when one of these cards is tapped.
    case 'propose_water_target':
    case 'propose_profile_answer':
    case 'propose_set_delete':
    case 'propose_log_remove':
      return (await import('./offer-still-holds-batch2')).batch2OfferStillHolds(kind, payload, ctx)
    case 'propose_rest_day':
    case 'propose_missed_session':
    case 'propose_session_activity_swap':
    case 'propose_session_move':
      break
    default:
      return true
  }

  const date = String(kind === 'propose_session_move' ? payload.fromDate : payload.date)
  let moves: Awaited<ReturnType<typeof getSessionMovesInRange>>
  let worked = 0
  let flags: { marked_missed?: boolean | null; deliberate_rest?: boolean | null; swapped_for_activity?: string | null } | null = null
  try {
    moves = await getSessionMovesInRange(ctx.profileId, addDays(date, -7), addDays(date, 14))
  } catch { return true }
  const dayRows = async (d: string) => {
    try {
      const rows = await getWeeklyDashboard(ctx.profileId, d, d)
      return rows.find(r => r.date === d) ?? null
    } catch { return null }
  }

  if (kind === 'propose_session_move') {
    // WHERE THE SESSION SITS NOW: a session already moved once is moved again from the day it sits on, and the card
    // recorded its ORIGINAL day (a re-move rewrites the original record).
    const sitting = moves.find(m => m.fromDate === date)?.toDate ?? date
    // A CARD THAT WRITES ITS OWN ROWS (31 Dec 2026, any day; compared as `canonical`, since the saved offer comes back
    // from the database with its keys re-ordered and every such move read as "changed", his report 2 Jan 2027): planned again now, it must come to the same rows, and no
    // day it touches may have been trained since.
    if (Array.isArray(payload.writes)) {
      const from = String(payload.sitsOn ?? sitting)
      const trained = new Set<string>(), marks = new Map<string, DayMark | null>()
      for (const d of [from, String(payload.toDate)]) {
        const r = await dayRows(d)
        if ((r?.workingLogs.length ?? 0) > 0) trained.add(d)
        marks.set(d, markedDay({ date: d, swappedForActivity: r?.session?.swapped_for_activity ?? null, markedMissed: !!r?.session?.marked_missed, state: r?.session?.deliberate_rest ? 'rest_chosen' : '' }))
      }
      const again = planDayChange({ fromDate: from, toDate: String(payload.toDate), todayDate: ctx.today, planFor: ctx.planForDate, weekOf: ctx.weekOf, existing: moves, trainedOn: d => trained.has(d), markOn: d => marks.get(d) ?? null })
      return again.ok && canonical([again.writes, again.clears?.date ?? null]) === canonical([payload.writes, (payload.clears as DayMark | null)?.date ?? null])
    }
    const toDate = String(payload.toDate)
    if (sitting === toDate) return false
    const there = await dayRows(sitting)
    if ((there?.workingLogs.length ?? 0) > 0) return false
    const r = resolveMoveTarget({ fromDate: sitting, requestedDate: toDate, todayDate: ctx.today, plan: ctx.planForDate(sitting), weekOf: ctx.weekOf, existing: moves })
    return r.ok && r.date === toDate && (r.remapFrom ?? sitting) === date
  }

  const day = await dayRows(date)
  worked = day?.workingLogs.length ?? 0
  flags = day?.session ?? null
  const resolved = sessionForDate({ date, plan: ctx.planForDate(date), moves })
  // (A day its session was moved away from resolves to no session at all, so this also refuses that.)
  if (!dayHasSession(resolved.day)) return false
  // A day trained on is not one to mark missed, rest, or swap for something else: the strip ranks logged work first.
  if (worked > 0) return false
  if (kind === 'propose_rest_day') return !flags?.deliberate_rest
  if (kind === 'propose_session_activity_swap') return !flags?.swapped_for_activity
  return true
}

/**
 * A DAY CARD IS UNDONE ONLY WHILE THE DAY STILL HOLDS WHAT IT WROTE. A session moved A to B and then moved again to C
 * has ONE record on A (the re-move rewrites it), so undoing the first card cleared the second move too. True when the
 * day reads as the card left it, false when it was changed since, null when the day could not be read.
 */
export async function dayStillAsWritten(kind: string, payload: Record<string, unknown>, profileId: string): Promise<boolean | null> {
  if (kind !== 'propose_session_move' && kind !== 'propose_session_activity_swap') return true
  const date = String(kind === 'propose_session_move' ? payload.fromDate : payload.date)
  if (kind === 'propose_session_move' && Array.isArray(payload.writes)) return dayChangeStands(profileId, payload as unknown as DayChangeRows)
  const { data, error } = await supabase.from('workout_sessions').select('*').eq('profile_id', profileId).eq('date', date).maybeSingle()
  if (error) return null
  const row = data as { moved_to_date?: string | null; swapped_for_activity?: string | null } | null
  return kind === 'propose_session_move'
    ? row?.moved_to_date === payload.toDate
    : row?.swapped_for_activity === payload.activityName
}
