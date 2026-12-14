import { withinHardDayBudget } from './hard-days'
import { getSessionMaximumSeconds } from './session-duration'
import type { Exercise, MesocycleWeek, UserProfile } from './types'
import {
  enforceSetHierarchy,
  settleWeekLoads,
  settleWeekBalance,
  keepRebuiltWarmupWithinMax,
  type BalanceSettlement,
} from './exercise-plan'
import { rebuildWarmup } from './warmup'

// ---------------------------------------------------------------------------
// WHAT MUST HOLD AFTER ANY EDIT — one tail, every path.
//
// Ashley's first promise is one sentence and it contains a conjunction:
// plans "which can be adjusted to fit the user's needs WHILE STILL AIMING TO
// KEEP THE QUALITY". Adjustment and quality are one thing, not two. A change
// path that skips the checks generation runs is a defect, not a shortcut —
// CLAUDE.md's rule 3.
//
// This lived inside session-edit.ts and exactly one caller used it. Measured
// 13 Sep 2026, the other in-place edits ran:
//
//   swap                 nothing — and applyReplacement CLEARS the lift's ramp
//                        (mesocycle-edit.ts:243) with nothing to rebuild it, so
//                        a swapped day shipped ramp-less until the next full
//                        regeneration. Named as the next job in BACKLOG's
//                        11 Sep entry and left open since.
//   ban                  nothing
//   move within a day    the warm-up only — despite the must-have list saying
//                        it re-ran the three coherence passes
//   volume up/down       nothing, while changing the very set counts
//                        enforceSetHierarchy exists to police
//
// So it moved here and they all call it. One tail means one order, and the
// order is generation's own.
//
// WHY A DAY NAME AND A WHOLE WEEK. Two of the passes are WEEK rules, not day
// rules — one weight per prescription spans the week, and load coherence's
// fourth clamp does too. The day name says which day changed shape; the week
// is what the rules actually read.
// ---------------------------------------------------------------------------

/**
 * THE SHARED TAIL. Everything that must hold after a day's exercise list
 * changes shape, applied to one week in the order generation applies it
 * (exercise-plan.ts:6904 / :6908 / :6909).
 *
 * The warm-up rebuild is the part a swap never got: buildWarmup derives the
 * session's preparation FROM its exercises, and nothing re-derived it after an
 * edit, so a day whose squat was swapped out kept ramping for a squat.
 * Removing an exercise makes that worse — an orphan ramp for a lift that is no
 * longer there. Rebuilt here, and each surviving exercise's own `ramp_up`
 * re-stamped from it.
 */
export interface SettledWeek {
  week: MesocycleWeek
  /**
   * What the week-level balance pass moved on OTHER days, so the confirm card
   * can say it before the tap. Ashley's ruling, 13 Sep 2026: a change to one
   * day may touch another day to keep the week balanced, and the app says so.
   */
  balance: BalanceSettlement & {
    /** The app's hard sessions on other days eased to keep the week inside its hard-day budget (B5f). */
    eased: { day: string; activity: string }[]
  }
}

export { rebuildWarmup }

export function settleWeek(
  week: MesocycleWeek,
  dayName: string,
  profile: UserProfile,
  opts: {
    weekBalance?: boolean
    /** The days whose app-added hard work this edit may ease (from today on, not trained, not in progress). Absent:
     *  none (B5f). */
    mayChange?: (dayName: string) => boolean
    /** THE WEEK AS IT WAS BEFORE THE EDIT, given only by the rebuild road (keep-his-lifts, g2): a day that fitted the
     *  session's time there is kept within it after its warm-up is rebuilt (filler first, then the warm-up; a rehab drill
     *  is never cut, work is never shed). Absent on every other edit, so an addition is never shortened (his 13 Sep "say it is longer"). */
    warmupFitAgainst?: MesocycleWeek
  } = {},
): SettledWeek {
  // EVERY DAY IS COPIED FIRST, INCLUDING THE ONES NOT BEING EDITED.
  //
  // The three passes below mutate in place — that is their contract, and it is
  // how generation uses them. Handing them the caller's own day objects makes
  // this function write through to the plan it was given, which is a quiet
  // disaster on the path that matters most: every confirm card runs the real
  // edit as a TRIAL against the live plan to work out what to say. A trial
  // that mutates its subject corrupts the plan before the person has tapped
  // anything, and makes the before/after diff compare an object with itself,
  // so the card then says nothing was affected.
  //
  // FOUND 13 Sep 2026 by a check that would not go green: the balancing
  // reported no changes on days it had visibly changed. The sharing itself
  // pre-dates today — one-weight-per-prescription and load coherence have
  // always mutated through — but they only write when they find something
  // wrong, so on a healthy plan it almost never showed. The week-level balance
  // pass touches other days as a matter of routine, which is what made it
  // visible.
  const days = week.days.map(d => ({
    ...d,
    exercises: (d.day === dayName
      ? enforceSetHierarchy(clearOrphanedSupersetLabels(d.exercises))
      : d.exercises
    ).map(e => ({ ...e })),
  }))

  // Both of these take the whole week and mutate in place — the week's other
  // days are part of what they check (one weight per prescription is a WEEK
  // rule, and load coherence's fourth clamp spans the week too).
  settleWeekLoads(days)

  const settled: MesocycleWeek = {
    ...week,
    days: days.map(d => {
      if (d.day !== dayName) return d
      const rebuilt = rebuildWarmup(d, profile)
      const before = opts.warmupFitAgainst?.days.find(x => x.day === dayName)
      return before ? keepRebuiltWarmupWithinMax(before, rebuilt, getSessionMaximumSeconds(profile.session_duration_preference || '45-60'), profile.injuries ?? []) : rebuilt
    }),
  }

  // LAST, exactly as generation runs it — after the day's own passes and after
  // the warm-up exists, because the safety trim inside it prices the session
  // including its warm-up. It is also the only pass here that may change a day
  // OTHER than the one edited, which is why it returns what it did.
  //
  // NOT ON A REORDER (1 Nov 2026, whole-app test #4). Order carries no volume, so a move cannot make a week less
  // balanced than it was, and running the pass anyway rebalanced whatever it found already outside its band: on
  // 420 of 4,816 one-place moves across a 144-plan grid a set count changed, usually on ANOTHER day, with nothing
  // said, and moving the exercise back did not put it back. Every other edit still gets the pass and its sentence.
  // THE WEEK'S HARD DAYS, after an edit that may touch other days (B5e, the lead's review F6; hard-days.ts): a swap or a
  // removal can make a heavy leg day next to the app's hard cardio, so the app's added hard work is eased where the week
  // now breaks the budget (never his lifting, his sport, or a session he placed).
  // B5f (the lead's review, 12 Dec 2026): NEVER on an edit that moves no other day (weekBalance false: an addition, a
  // reorder, a today-only swap; his 7 Nov "an addition moves no other day"), and ONLY on the days the caller names as
  // open (`mayChange`: from today on, not trained, not in progress). A caller that cannot say which days are open eases
  // NOTHING (fails safe: a trained day or the session he is in is never rewritten). What it eases is returned in
  // `balance.eased` and said on the card by describeEditImpact, before the tap (his 13 Sep "stated, never silent").
  if (opts.weekBalance === false) return { week: settled, balance: { changes: [], skipped: null, eased: [] } }
  const balance = settleWeekBalance(settled, profile)
  const open = opts.mayChange ?? (() => false)
  const budgeted = withinHardDayBudget(settled.days, profile.concurrent_activities, !!settled.is_deload, open)
  if (budgeted.every((d, i) => d === settled.days[i])) return { week: settled, balance: { ...balance, eased: [] } }
  const eased = settled.days.filter((d, i) => d !== budgeted[i]).map(d => ({ day: d.day, activity: (d.plannedActivity ?? d.recommendedCardio)?.activity ?? 'cardio' }))
  return { week: { ...settled, days: budgeted }, balance: { ...balance, eased } }
}

/** A superset pair with one side removed/changed is no longer a pair — clears the label on whichever side is now alone rather than leaving it pointing at a partner that no longer matches. */
export function clearOrphanedSupersetLabels(exercises: Exercise[]): Exercise[] {
  const letterCounts = new Map<string, number>()
  for (const ex of exercises) {
    if (!ex.superset_label) continue
    const letter = ex.superset_label[0]
    letterCounts.set(letter, (letterCounts.get(letter) ?? 0) + 1)
  }
  return exercises.map(ex => {
    if (!ex.superset_label) return ex
    const letter = ex.superset_label[0]
    if ((letterCounts.get(letter) ?? 0) < 2) return { ...ex, superset_label: undefined, rest: ex.rest === 'alternate' ? '60s' : ex.rest }
    return ex
  })
}
