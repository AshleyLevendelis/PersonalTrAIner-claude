// ---------------------------------------------------------------------------
// FAT LOSS STALLING: THE APP'S READING AND ITS ONE NEXT STEP (11 Dec 2026; the coaching rulebook's rank 10, N2, N18,
// C10 and the Part 4.5 tree; CSCS and population-level nutrition, delegated to us, basis in BACKLOG).
//
// ONE function decides, for the screen's one-line offer on Nutrition AND the coach (App hands both the same reading,
// the meal-refit pattern), so they cannot disagree:
//
//   THE TREND. Two 7-day averages of the weigh-ins the targets trust (weigh-in-check.ts): the last seven days, and the
//   seven days ending two weeks earlier. Each needs readings on at least 3 different days (his 14 Nov 2026 "Need a week
//   of readings", the same rule that lets a target move). Two weeks apart, so the weekly rate is half the change.
//     stalled    losing under 0.25% of body weight a week (N2: off the 0.5% aim by more than 0.25%);
//     too fast   losing over 1% a week (N3's ceiling), once the first fortnight of water is past;
//     else       on track, and nothing is said.
//
//   THE TREE, in order (N18; never more than one step, never "do more cardio"):
//     a. the log first: food on at least 5 of 7 days in each week, and the weekends (at most one of the four weekend
//        days missing). Short of that, the step is to log, and nothing is offered to change;
//     b. one small change: trim 100-150 kcal a day, or 1,000-2,000 more steps a day (C10: 1,500 above his own 14-day
//        average where the app has one), never both, never below the floors (macro-calculator.ts);
//     c. after a small change has been tried, with 8+ weeks of dieting: a two-week maintenance break, OFFERED (the
//        rulebook calls it contested: offer, never impose).
//     too fast: add 150 kcal a day back. Adding food is never gated on the log.
//
//   ONE CHANGE AT A TIME. After any change (or a break) the tree waits until both weeks it compares lie after it:
//   20 days. So a trim is never followed by another inside two weeks.
//
//   SILENT, with no reading and no number at all: not a fat-loss goal; pregnant; under 18; a BMI under 20 (Part 4.5
//   step 7: already lean, the deficit is not pushed); a plan pause; the 48 hours after a red flag; and when what he has
//   logged averages under his floor (eating very little is not something a trim answers). The coach's server adds its
//   own per-turn silence (medical-scope.ts and the voice pass's protected words) and never sees this reading on such a
//   turn. NEW REFERRAL WORDING IS NOT WRITTEN HERE: that band is Ashley's.
// ---------------------------------------------------------------------------

import type { EatenDay } from './meal-store'
import type { UserProfile } from './types'
import { addDays } from './session-move'
import { shortDateOf } from './day-labels'
import { getLocalDateString } from './dev-clock'
import { readCalorieAdjustment, onMaintenanceBreak, type CalorieAdjustment } from './calorie-adjustment'
import { fatLossTarget, staticTDEEFor, resolveBodyMetrics, computeBMR, getStaticDailyMacros, MIN_INTAKE_KCAL } from './macro-calculator'
import { nutritionGoalOf } from './health-conditions'
import { STEP_TARGET_MAX } from './steps-target'

/** Losing less than this share of body weight a week, over two weeks, is a stall (N2: 0.25% off the 0.5% aim). */
export const STALL_RATE_PER_WEEK = 0.0025
/** Losing more than this share a week is too fast (N3's ceiling). */
export const TOO_FAST_RATE_PER_WEEK = 0.01
/** Readings on at least this many days in each week (the targets' own "Need a week of readings"). */
const WEIGH_IN_DAYS_PER_WEEK = 3
/** Food logged on at least this many of seven days in each week (N2's logging gate). */
export const FOOD_DAYS_PER_WEEK = 5
/** The trim (N18: 100-150 kcal a day); less room than TRIM_MIN under the floors and no trim is offered. */
const TRIM_KCAL = 150
const TRIM_MIN_KCAL = 100
/** Steps above his own average (C10: +1,000 to +2,000). */
const STEPS_ADDED = 1500
/** A maintenance break: two weeks (N18), offered after this many weeks of dieting. */
const BREAK_DAYS = 14
const BREAK_AFTER_WEEKS = 8
/** After a change, the reading waits until both compared weeks lie after it. */
const WAIT_DAYS_AFTER_CHANGE = 20
/** Too fast is read only once the first two weeks (mostly water) are past. */
const TOO_FAST_AFTER_DAYS = 14
/** Already lean: the tree goes quiet (Part 4.5, step 7). */
const LEAN_BMI = 20
/** An option must move the calories he sees by at least this much, or it is not offered (the lead's review). */
const MIN_SEEN_MOVE = 100
/** The macro split's rounding: a day eaten at the floor figure he sees is not under the floor. */
const FLOOR_ROUNDING_KCAL = 25
/** A day counts as logged at half its target or more (weekly-average.ts's rule). */
const COUNTED_DAY_SHARE = 0.5

export type FatLossOptionKind = 'trim' | 'steps' | 'break' | 'add_back'
export interface FatLossOption {
  kind: FatLossOptionKind
  /** trim and add_back: kcal a day (always positive). */
  kcal?: number
  /** steps: the daily step target it sets. */
  stepTarget?: number
  /** break: the dates, inclusive. */
  breakFrom?: string
  breakUntil?: string
  /** The day's calorie figure he SEES once it is applied (after the macro split): every line and card quotes it. */
  targetAfter?: number
}

export type FatLossStep = 'logging' | 'small_change' | 'maintenance_break' | 'too_fast'

export interface FatLossReading {
  today: string
  /** The two 7-day averages, kg. */
  earlierAvgKg: number
  recentAvgKg: number
  /** Weight lost a week as a share of body weight (negative: gaining). */
  ratePerWeek: number
  step: FatLossStep
  /** What can be applied, in the tree's order; empty for the logging step. */
  options: FatLossOption[]
  /** The log over the last 14 finished days. */
  logging: { daysLogged: number; weekA: number; weekB: number; weekendDaysMissing: number }
  /** His own average steps over the last 14 days, when the app has 7 or more days of them. */
  stepsBaseline: number | null
  /** The step target the app measures him against now. */
  stepTarget: number
  /** The day's calorie figure he SEES now (after the macro split), the one every line quotes. */
  targetKcal: number
  /** Upkeep now (the break's target, as seen). */
  upkeepKcal: number
  /** Weeks since he started (the dieting span a break waits for). */
  dietingWeeks: number | null
}

export interface FatLossInputs {
  profile: UserProfile
  today: string
  /** Trusted weigh-ins (weigh-in-check.ts), any order; the last 21 days are read. */
  weighIns: readonly { date: string; kg: number }[]
  /** Food per date for the 14 finished days before today; null when the read failed (no reading is given then). */
  eaten: Record<string, EatenDay> | null
  /** Step counts per date for the last 14 days (empty when none); null when the read FAILED (no steps option then). */
  steps: readonly { date: string; steps: number }[] | null
  /** The step target he is measured against now (steps-target.ts). */
  stepTarget: number
  /** The body weight the target is worked out from now (the trusted anchor). */
  weightKg: number
  /** A red flag's quiet, or the 48 hours after a health or eating-very-little chat turn, is running. */
  quiet?: boolean
}

const mean = (xs: readonly number[]) => xs.reduce((a, b) => a + b, 0) / xs.length
const weekday = (date: string) => { const [y, m, d] = date.split('-').map(Number); return new Date(y, m - 1, d).getDay() }

/** The days from `from` to `to`, inclusive, walked as dates. */
function daysBetween(from: string, to: string): string[] {
  const out: string[] = []
  for (let d = from; d <= to && out.length < 400; d = addDays(d, 1)) out.push(d)
  return out
}

/** Whole days from a to b (b later), as calendar dates. */
function dayGap(a: string, b: string): number {
  const [ay, am, ad] = a.split('-').map(Number), [by, bm, bd] = b.split('-').map(Number)
  return Math.round((Date.UTC(by, bm - 1, bd) - Date.UTC(ay, am - 1, ad)) / 86400000)
}

/** Why there is no reading at all, or null when one may be given. Exported so the gate can hold each on its own. */
export function silenceReason(i: FatLossInputs): string | null {
  const p = i.profile
  // Pregnant reads as maintenance here (health-conditions.ts nutritionGoalOf), so it is silent as "not a fat-loss goal".
  if (nutritionGoalOf(p) !== 'fat_loss') return 'not a fat-loss goal'
  const m = resolveBodyMetrics({ ...p, weight_kg: i.weightKg })
  if (!m) return 'no body details'
  // No activity level, no upkeep: no figure to change (the lead's review, 11 Dec 2026).
  if (!Number.isFinite(staticTDEEFor(p, m))) return 'no upkeep'
  if (m.age < 18) return 'under 18'
  if (m.weightKg / (m.heightCm / 100) ** 2 < LEAN_BMI) return 'already lean'
  if (p.plan_paused_since) return 'plan paused'
  if (i.quiet) return 'quiet'
  if (i.eaten) {
    const logged = Object.values(i.eaten).filter(e => e && e.kcal > 0)
    const floor = Math.max(computeBMR(m), MIN_INTAKE_KCAL[m.gender])
    // Rounding slack: the figure he sees can sit a few kcal under the floor once the macro split rounds its grams, and
    // eating exactly that is not eating under it.
    if (logged.length >= 3 && mean(logged.map(e => e.kcal)) < floor - FLOOR_ROUNDING_KCAL) return 'eating under the floor'
  }
  return null
}

/** A 7-day average from readings on 3+ days, or null. */
function weekAverage(weighIns: FatLossInputs['weighIns'], from: string, to: string): number | null {
  const inside = weighIns.filter(w => w.date >= from && w.date <= to && w.kg > 0)
  if (new Set(inside.map(w => w.date)).size < WEIGH_IN_DAYS_PER_WEEK) return null
  return mean(inside.map(w => w.kg))
}

/**
 * THE READING, or null when there is nothing to say (silent, not enough weigh-ins, waiting after a change, or on
 * track). The one function the screen and the coach read.
 */
export function readFatLossTrend(i: FatLossInputs): FatLossReading | null {
  if (silenceReason(i)) return null
  const p = i.profile
  const adj = readCalorieAdjustment(p.calorie_adjustment)
  if (onMaintenanceBreak(adj, i.today)) return null
  // ONE CHANGE AT A TIME: both compared weeks must lie after the last change, and after a break's last day.
  const sinceChange = [adj?.last?.on ?? null, adj?.breakUntil ? addDays(adj.breakUntil, 1) : null].filter((d): d is string => !!d && d <= i.today)
  const latestChange = sinceChange.sort().pop() ?? null
  if (latestChange && dayGap(latestChange, i.today) < WAIT_DAYS_AFTER_CHANGE) return null

  const recentAvg = weekAverage(i.weighIns, addDays(i.today, -6), i.today)
  const earlierAvg = weekAverage(i.weighIns, addDays(i.today, -20), addDays(i.today, -14))
  if (recentAvg == null || earlierAvg == null) return null
  const ratePerWeek = (earlierAvg - recentAvg) / earlierAvg / 2

  const m = resolveBodyMetrics({ ...p, weight_kg: i.weightKg })!
  const upkeep = staticTDEEFor(p, m)
  const trimNow = adj?.trimKcal ?? 0
  // THE FIGURE HE SEES (the lead's review, 11 Dec 2026): the day's calories after the macro split, its carb and fat
  // floors included, read through the same function the screen reads. An option is offered only when it moves this
  // figure by MIN_SEEN_MOVE or more, and every line quotes it.
  const seen = (adjustment: unknown): number => getStaticDailyMacros({ ...p, weight_kg: i.weightKg, calorie_adjustment: adjustment as CalorieAdjustment | null }, { today: i.today })?.calories ?? NaN
  const targetNow = seen(adj)
  if (!Number.isFinite(targetNow)) return null
  const after = (o: FatLossOption): number => seen(applyFatLossOption(o, adj, null, i.today).adjustment)
  // "Dieting since": the date fat loss began (stored when the goal became fat loss), else the account's start as a
  // LOCAL date (a UTC slice is a day off either side of midnight in some zones).
  const createdAt = typeof p.created_at === 'string' ? new Date(p.created_at) : null
  const sinceOn = adj?.since ?? (createdAt && !isNaN(createdAt.getTime()) ? getLocalDateString(createdAt) : null)
  const dietingDays = sinceOn && /^\d{4}-\d{2}-\d{2}$/.test(sinceOn) ? dayGap(sinceOn, i.today) : null

  // The log over the 14 finished days before today, against the target he sees.
  const days = daysBetween(addDays(i.today, -14), addDays(i.today, -1))
  const counted = (d: string) => { const e = i.eaten?.[d]; return !!e && e.kcal > 0 && e.kcal >= targetNow * COUNTED_DAY_SHARE }
  const weekA = days.slice(0, 7).filter(counted).length
  const weekB = days.slice(7).filter(counted).length
  const weekendDaysMissing = days.filter(d => { const wd = weekday(d); return (wd === 0 || wd === 6) && !counted(d) }).length
  const logging = { daysLogged: weekA + weekB, weekA, weekB, weekendDaysMissing }

  const stepsSeen = (i.steps ?? []).filter(s => s.steps > 0 && s.date >= addDays(i.today, -14) && s.date <= addDays(i.today, -1))
  const stepsBaseline = new Set(stepsSeen.map(s => s.date)).size >= 7 ? Math.round(mean(stepsSeen.map(s => s.steps))) : null

  const base = { today: i.today, earlierAvgKg: Math.round(earlierAvg * 10) / 10, recentAvgKg: Math.round(recentAvg * 10) / 10, ratePerWeek: Math.round(ratePerWeek * 10000) / 10000, logging, stepsBaseline, stepTarget: i.stepTarget, targetKcal: targetNow, upkeepKcal: upkeep, dietingWeeks: dietingDays == null ? null : Math.floor(dietingDays / 7) }

  if (ratePerWeek > TOO_FAST_RATE_PER_WEEK) {
    // Too fast only once the first fortnight (mostly water) is behind the earlier week, and only when adding back
    // really raises what he sees.
    if (dietingDays == null || dietingDays - 20 < TOO_FAST_AFTER_DAYS) return null
    const back: FatLossOption = { kind: 'add_back', kcal: TRIM_KCAL }
    const raised = after(back)
    if (!(raised - targetNow >= MIN_SEEN_MOVE)) return null
    return { ...base, step: 'too_fast', options: [{ ...back, targetAfter: raised }] }
  }
  if (ratePerWeek >= STALL_RATE_PER_WEEK) return null

  // a. THE LOG FIRST.
  if (i.eaten == null) return null
  if (weekA < FOOD_DAYS_PER_WEEK || weekB < FOOD_DAYS_PER_WEEK || weekendDaysMissing > 1) return { ...base, step: 'logging', options: [] }

  // c. A MAINTENANCE BREAK, once a small change has been tried and the diet has run 8+ weeks (never twice in a row).
  const triedSmall = (adj?.changes ?? 0) >= 1 && adj?.last && (adj.last.kind === 'trim' || adj.last.kind === 'steps')
  if (triedSmall && base.dietingWeeks != null && base.dietingWeeks >= BREAK_AFTER_WEEKS) {
    const pause: FatLossOption = { kind: 'break', breakFrom: i.today, breakUntil: addDays(i.today, BREAK_DAYS - 1) }
    const atUpkeep = after(pause)
    if (atUpkeep - targetNow >= MIN_SEEN_MOVE) return { ...base, upkeepKcal: atUpkeep, step: 'maintenance_break', options: [{ ...pause, targetAfter: atUpkeep }] }
  }

  // b. ONE SMALL CHANGE: a trim where the floors leave room, or more steps; never both.
  const options: FatLossOption[] = []
  const floorTarget = fatLossTarget(upkeep, m, { trimKcal: trimNow + 10_000 }).target
  const room = fatLossTarget(upkeep, m, { trimKcal: trimNow }).target - floorTarget
  if (room >= TRIM_MIN_KCAL) {
    const trim: FatLossOption = { kind: 'trim', kcal: Math.min(TRIM_KCAL, Math.floor(room / 10) * 10) }
    const lowered = after(trim)
    if (targetNow - lowered >= MIN_SEEN_MOVE) options.push({ ...trim, targetAfter: lowered })
  }
  // C10: 1,500 above his own 14-day average; with no average, above the target he has. Offered only when it RAISES
  // the target (an average well under his target is a gap to close, not a new aim to set), and never when the steps
  // could not be read (that is not "no steps").
  if (i.steps != null) {
    const aim = (stepsBaseline ?? i.stepTarget) + STEPS_ADDED
    const stepTarget = Math.min(STEP_TARGET_MAX, Math.round(aim / 500) * 500)
    if (stepTarget > i.stepTarget) options.push({ kind: 'steps', stepTarget, targetAfter: targetNow })
  }
  if (options.length === 0) return null
  return { ...base, step: 'small_change', options }
}

// ---------------------------------------------------------------------------
// APPLYING ONE, AND PUTTING IT BACK. A pure "what to write" so the screen's buttons and the coach's Apply write the same.
// ---------------------------------------------------------------------------

export interface FatLossWrite {
  /** The new stored adjustment. */
  adjustment: CalorieAdjustment
  /** The daily step target to set (steps only). */
  stepTarget?: number
}

/** What applying `option` writes, from the stored adjustment and the step target as stored (null: worked out). */
export function applyFatLossOption(option: FatLossOption, stored: unknown, storedStepTarget: number | null, today: string): FatLossWrite {
  const prev = readCalorieAdjustment(stored) ?? { trimKcal: 0, changes: 0 }
  const next: CalorieAdjustment = { ...prev, changes: (prev.changes ?? 0) + 1, last: { kind: option.kind, on: today } }
  if (option.kind === 'trim') next.trimKcal = prev.trimKcal + (option.kcal ?? 0)
  if (option.kind === 'add_back') next.trimKcal = prev.trimKcal - (option.kcal ?? 0)
  if (option.kind === 'break') { next.breakFrom = option.breakFrom ?? today; next.breakUntil = option.breakUntil ?? addDays(today, BREAK_DAYS - 1) }
  if (option.kind === 'steps') {
    next.last = { kind: 'steps', on: today, stepTarget: option.stepTarget ?? null, previousStepTarget: storedStepTarget }
    return { adjustment: next, stepTarget: option.stepTarget }
  }
  return { adjustment: next }
}

// ---------------------------------------------------------------------------
// WORDS. The screen's line and the coach's facts say the same reading. Never cardio, never a number below the floors
// (there is none to say), never "you must not be logging properly" (Part 4.5's NEVER SAY).
// ---------------------------------------------------------------------------

const kcal = (n: number) => Math.round(n).toLocaleString('en-GB')
const steps = (n: number) => Math.round(n).toLocaleString('en-GB')
const pctWeek = (r: number) => `${(Math.round(Math.abs(r) * 1000) / 10).toFixed(1)}%`
const dayName = (date: string) => { const [y, m, d] = date.split('-').map(Number); return shortDateOf(new Date(y, m - 1, d)) }

/** How much an option moves the figure he sees (0 for steps, which leave calories alone). */
function seenMove(r: FatLossReading, o: FatLossOption): number {
  return Math.abs(Math.round((o.targetAfter ?? r.targetKcal) - r.targetKcal))
}

/** The button words for an option (with "Show numbers" off, no calorie figure: his 13 Nov 2026 starter tier). */
export function optionLabel(o: FatLossOption, numbers = true, r?: FatLossReading): string {
  const n = r ? seenMove(r, o) : (o.kcal ?? 0)
  if (o.kind === 'trim') return numbers ? `Trim ${n} kcal` : 'A little less food'
  if (o.kind === 'add_back') return numbers ? `Add ${n} kcal back` : 'A little more food'
  if (o.kind === 'steps') return `Aim for ${steps(o.stepTarget ?? 0)} steps`
  return 'Take the break'
}

/** "has held at about 84.2 kg", or "has gone up to about 85.1 kg" when it rose (never "held" for a gain). */
function trendWords(r: FatLossReading): string {
  return r.ratePerWeek < 0
    ? `Your 7-day average weight has gone up to about ${r.recentAvgKg} kg over two weeks.`
    : `Your 7-day average weight has held at about ${r.recentAvgKg} kg for two weeks.`
}

/** The one line on Nutrition. Every calorie figure is the one he sees. */
export function fatLossLine(r: FatLossReading): string {
  const flat = trendWords(r)
  if (r.step === 'logging') {
    const weekend = weekendWords(r.logging.weekendDaysMissing)
    return `${flat} Before changing anything, the log needs the whole picture: ${r.logging.daysLogged} of the last 14 days are logged${weekend}. Log every day this week, weekends, drinks and meals out included, and I'll look again.`
  }
  if (r.step === 'too_fast') {
    const back = r.options[0]
    return `You're losing about ${pctWeek(r.ratePerWeek)} of your weight a week, faster than the 1% that protects your muscle. Add ${seenMove(r, back)} kcal a day back (to ${kcal(back.targetAfter ?? r.targetKcal)})?`
  }
  if (r.step === 'maintenance_break') {
    return `${flat} After ${r.dietingWeeks} weeks of dieting and one small change already, the next step is two weeks at maintenance (${kcal(r.upkeepKcal)} kcal a day), then back to ${kcal(r.targetKcal)}. Want the break?`
  }
  const trim = r.options.find(o => o.kind === 'trim')
  const walk = r.options.find(o => o.kind === 'steps')
  const parts: string[] = []
  if (trim) parts.push(`trim ${seenMove(r, trim)} kcal a day (to ${kcal(trim.targetAfter ?? r.targetKcal)})`)
  if (walk) parts.push(`aim for ${steps(walk.stepTarget ?? 0)} steps a day${r.stepsBaseline != null ? ` (your average is ${steps(r.stepsBaseline)})` : ''}`)
  return `${flat} Your log is solid, so one small change: ${parts.join(', or ')}. Which suits you?`
}

/** The same line with no calorie or weight figure, for "Show numbers" off (useShowNumbers). Steps are not food figures. */
export function fatLossPlainLine(r: FatLossReading): string {
  const flat = r.ratePerWeek < 0 ? 'Your weight has gone up over two weeks.' : 'Your weight has held steady for two weeks.'
  if (r.step === 'logging') return `${flat} Before changing anything, log every day this week, weekends, drinks and meals out included, and I'll look again.`
  if (r.step === 'too_fast') return "You're losing weight faster than the pace that protects your muscle. Add a little more food each day?"
  if (r.step === 'maintenance_break') return `${flat} Even after one change, so the next step is two weeks eating at maintenance, then back to your usual target. Want the break?`
  const walk = r.options.find(o => o.kind === 'steps')
  const parts = [r.options.some(o => o.kind === 'trim') ? 'a little less food each day' : null, walk ? `aim for ${steps(walk.stepTarget ?? 0)} steps a day` : null].filter(Boolean)
  return `${flat} Your log is solid, so one small change: ${parts.join(', or ')}. Which suits you?`
}

/**
 * The read-back after it is applied (with an Undo beside it): the figures he sees before and after. With "Show
 * numbers" off, no calorie figure at all.
 */
export function fatLossDoneLine(o: FatLossOption, before: number, after: number, numbers = true): string {
  const moved = Math.abs(Math.round(after - before))
  if (o.kind === 'steps') return `Done: your step target is ${steps(o.stepTarget ?? 0)} a day. Your calories stay as they are.`
  if (!numbers) {
    if (o.kind === 'trim') return "Done: a little less food each day from today. I'll check the trend again in about three weeks."
    if (o.kind === 'add_back') return 'Done: a little more food each day from today.'
    return `Done: you're eating at maintenance until ${dayName(o.breakUntil ?? '')}, then back to your usual target.`
  }
  if (o.kind === 'trim') return `Done: ${kcal(after)} kcal a day from today, ${moved} less. I'll check the trend again in about three weeks.`
  if (o.kind === 'add_back') return `Done: ${kcal(after)} kcal a day from today, ${moved} more.`
  return `Done: maintenance (${kcal(after)} kcal a day) until ${dayName(o.breakUntil ?? '')}, then back to your usual target.`
}

/** For the coach (data only, sent with his turn): the reading and what the app would offer, never advice. */
export function fatLossContext(r: FatLossReading): string {
  const trend = `7-day average ${r.recentAvgKg} kg; the week ending two weeks ago ${r.earlierAvgKg} kg (${r.ratePerWeek >= 0 ? 'losing' : 'gaining'} ${pctWeek(r.ratePerWeek)} of body weight a week; the aim is about 0.5%).`
  const log = `Food logged on ${r.logging.daysLogged} of the last 14 days (${r.logging.weekA} and ${r.logging.weekB} a week); ${r.logging.weekendDaysMissing} of 4 weekend days not logged.`
  const steps = `Steps: ${r.stepsBaseline != null ? `a 14-day average of ${r.stepsBaseline.toLocaleString('en-GB')}` : 'no 14-day average'}; target ${r.stepTarget.toLocaleString('en-GB')}. Calorie target ${kcal(r.targetKcal)}.`
  const step = r.step === 'logging' ? 'THE APP\'S NEXT STEP: the log first (nothing to change until a week is logged in full, weekends and meals out included).'
    : r.step === 'too_fast' ? `THE APP'S NEXT STEP: loss is past 1% a week; it offers ${seenMove(r, r.options[0])} kcal a day back, to ${kcal(r.options[0].targetAfter ?? r.targetKcal)} (choice "more").`
    : r.step === 'maintenance_break' ? `THE APP'S NEXT STEP: a two-week maintenance break at ${kcal(r.upkeepKcal)} kcal (choice "break"), offered, never imposed.`
    : `THE APP'S NEXT STEP: one small change, his pick: ${r.options.map(o => o.kind === 'trim' ? `trim ${seenMove(r, o)} kcal a day, to ${kcal(o.targetAfter ?? r.targetKcal)} (choice "trim")` : `a step target of ${(o.stepTarget ?? 0).toLocaleString('en-GB')} (choice "steps")`).join(' or ')}.`
  return `${trend}\n${log}\n${steps}\n${step}`
}

/** "…, and 3 of the 4 weekend days aren't" when weekends are the gap; else nothing. */
function weekendWords(missing: number): string {
  return missing > 1 ? `, and ${missing} of the 4 weekend days aren't` : ''
}

/** What an Undo needs, kept on the chat's receipt as well as the screen's line: what was written and what it replaced. */
export interface FatLossUndoRecord {
  written: CalorieAdjustment
  previous: CalorieAdjustment | null
  previousStepTarget: number | null
  touchesSteps: boolean
  /** The step target this change wrote (steps only), so an Undo can tell whether he has set his own since. */
  writtenStepTarget?: number | null
  /** Whose profile the change was written to (B8b): an Undo for anyone else on screen puts nothing back. */
  forId?: string
}
/** What Apply answers, on the screen and in the chat: the read-back and what its Undo needs, or why nothing changed. */
export type FatLossApplied = { ok: true; line: string; record: FatLossUndoRecord } | { ok: false; reason: string }
export type FatLossUndone = { ok: true; note?: string } | { ok: false; reason: string }
/** Apply and Undo, made once by App and handed to Nutrition and the coach (one write path for both surfaces). */
export interface FatLossController {
  /** `offeredStep`: the step of the reading the offer came from; the apply re-reads and refuses if it moved. */
  apply: (option: FatLossOption, offeredStep?: FatLossStep) => Promise<FatLossApplied>
  undo: (record: FatLossUndoRecord) => Promise<FatLossUndone>
}

/** Before migration 20261211150000 runs nothing can be saved, and the screen says so rather than seeming to apply. */
export const FAT_LOSS_NOT_YET = "This change isn't switched on yet, so nothing was changed. Your targets are exactly as they were."

// ---------------------------------------------------------------------------
// "NOT NOW". A per-phone convenience (browser storage, wrapped: a private window simply asks again): the same step is
// not offered again for a week, and a different step (the log is now whole, so a small change) is offered at once.
// ---------------------------------------------------------------------------
const DECLINE_DAYS = 7
const declineKey = (profileId: string) => `fat_loss_declined_${profileId}`

export function declineFatLoss(profileId: string, r: FatLossReading): void {
  try { localStorage.setItem(declineKey(profileId), JSON.stringify({ step: r.step, on: r.today })) } catch { /* asked again next time */ }
}

export function isFatLossDeclined(profileId: string, r: FatLossReading): boolean {
  try {
    const raw = localStorage.getItem(declineKey(profileId))
    if (!raw) return false
    const d = JSON.parse(raw) as { step?: string; on?: string }
    return d.step === r.step && typeof d.on === 'string' && d.on <= r.today && dayGap(d.on, r.today) < DECLINE_DAYS
  } catch { return false }
}

/** The coach's card with no reading behind it: nothing is offered, and the app says when it would be. */
export const FAT_LOSS_NOTHING_TO_CHANGE = "There's nothing for me to change on your calories right now. I only adjust them from your weight trend: two weeks of weigh-ins, three or more a week, and one change at a time."
