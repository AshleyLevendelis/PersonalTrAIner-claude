import { assistanceGuidance, categorize, DELOAD_LOAD_FRACTION, formatLoad, getEquipmentFloorKg, isPerSideLoad, labelModeForEntry, loadingMode, plateStepKg, roundToPlate, variantPriceFraction } from './load-prescription'
import { isPregnant, lateExerciseSwapsApply, lateInPregnancy } from './health-conditions'
import { getExerciseEntry, type ExerciseEntry } from './exercise-db'
import { getActiveMesocycleWeek } from './calculations'
import { setDumbbellRack } from './dumbbell-rack'
import { planWeekStartDate } from './plan-week'
import { planDayDate } from './plan-guard'
import { warmupAsDrawn } from './session-derive'
import { clearOrphanedSupersetLabels } from './superset-labels'
import { getAppNow, getLocalDateString } from './dev-clock'
import type { Exercise, MesocycleWeek, UserProfile, WorkoutDay } from './types'
import { settleFormatsAndJumps } from './workout-types'

/** A row's working sets: no warm-up drill, no cardio, and nothing she added herself (hers to add). */
const setsOf = (e: Exercise, findEntry: (name: string) => ExerciseEntry | undefined): number => {
  const x = findEntry(e.name)
  return x && x.mechanics_tier !== 'primer' && x.mechanics_tier !== 'cardio' && !e.added_by_person ? e.sets ?? 0 : 0
}
export const weekSets = (days: readonly WorkoutDay[], findEntry: (name: string) => ExerciseEntry | undefined = getExerciseEntry): number =>
  days.reduce((n, d) => n + d.exercises.reduce((a, e) => a + setsOf(e, findEntry), 0), 0)

const GROUP: Record<string, string> = { horizontal_push: 'chest', isolation_chest: 'chest', horizontal_pull: 'pull', vertical_pull: 'pull', hip_hinge: 'hinge', knee_dominant: 'squat', single_leg: 'squat' }

/**
 * THE WEEK HOLDS NO MORE SETS THAN `most`, in place: one set at a time off the row with the most, small moves and trunk work before
 * the lifts and the day's main lift last. Never under two (one for a small move in a lighter week), and no exercise leaves the week.
 */
export function capWeekSets(days: WorkoutDay[], most: number, writable: (day: WorkoutDay) => boolean = () => true, findEntry: (name: string) => ExerciseEntry | undefined = getExerciseEntry, lighterWeek = false,
  /** Rows that keep every set they have. */
  keeps: (e: Exercise) => boolean = () => false): void {
  const rank = (e: Exercise) => (e.tier === 'tier_1_primary' || e.in_main_place ? 2 : findEntry(e.name)?.mechanics_tier === 'tier3_isolation' ? 0 : 1)
  const groupOf = (e: Exercise) => GROUP[findEntry(e.name)?.movement_pattern ?? '']
  for (let over = weekSets(days, findEntry) - most; over > 0; over--) {
    // (Never the week's last four sets of chest, pulling, hinging or squatting while anything else can give.)
    const held = new Map<string, number>()
    for (const e of days.flatMap(d => d.exercises)) { const g = groupOf(e); if (g) held.set(g, (held.get(g) ?? 0) + setsOf(e, findEntry)) }
    const last = (e: Exercise) => { const g = groupOf(e); return g != null && held.get(g)! <= 4 ? 1 : 0 }
    const rows = days.filter(writable).flatMap(d => d.exercises).filter(e => !keeps(e) && setsOf(e, findEntry) > (lighterWeek && rank(e) === 0 ? 1 : 2))
      .sort((a, b) => last(a) - last(b) || b.sets - a.sets || rank(a) - rank(b))
    const row = rows.find(e => e.sets > 3 && !last(e)) ?? rows.sort((a, b) => last(a) - last(b) || rank(a) - rank(b) || b.sets - a.sets)[0]
    if (!row) return
    row.sets--
    if (row.per_set_load && row.per_set_load.length > row.sets) row.per_set_load = row.per_set_load.slice(-row.sets).map((s, i) => ({ ...s, set_number: i + 1 }))
  }
}

// ---------------------------------------------------------------------------
// FROM 28 WEEKS PREGNANT THE WEIGHTS HOLD (his "yes fix all four", 21 Nov 2026), ON EVERY ROAD (the lead's second review
// of batch 1, R1-R4, 12 Dec 2026). ONE answer to "is this week late" (its date from the PLAN START), ONE pass over the
// finished weeks (generation runs its core week by week; every road that writes a replacement runs it over the whole
// plan), and the logged lift's anchor read through the card's own readers (todays-card-weights.ts liftedHoldAnchorKg).
// ---------------------------------------------------------------------------

/**
 * Sets a working load to `targetKg`, rounded to what the implement loads, every per-set row with it. Generation's
 * coherence clamp and rep-target floor use it too (it lived in exercise-plan.ts): it never invents a number, both
 * callers pass one already justified.
 */
export function rebuildLoadForExercise(ex: Exercise, entry: ExerciseEntry, targetKg: number): void {
  const mode = loadingMode(entry)
  const rounded = roundToPlate(targetKg, mode)
  // Shared with prescribeLoad's own label logic, so a clamped one-sided carry still reads "(single side)".
  const display = formatLoad(rounded, labelModeForEntry(entry))
  ex.suggested_load_kg = rounded
  ex.suggested_load = display
  if (ex.per_set_load && ex.per_set_load.length > 0) {
    ex.per_set_load = ex.per_set_load.map(s => ({ ...s, load_kg: rounded, display }))
  }
}

/**
 * ONE WEEK OF THE HOLD, in place: a lift is clamped to its held number (the reference only ever coming DOWN from 28
 * weeks), one first seen after 28 weeks holds at its first, and a deload from 28 weeks is at most the deload fraction of
 * the held number (never recorded as the new hold). Weeks before 28 only record.
 *
 * WHAT A WEEK RECORDS IS THE LIFT'S HEAVIEST NUMBER THAT WEEK (the lead's third review, 12 Dec 2026): a light day of a
 * lift (Bench 12-15 on Thursday) must not pull its heavy day (Bench 6-8 on Monday) down, which the old per-slot minimum
 * did. Per lift, not per day or rep range: a lift that moves day at a new block, or whose range climbs week to week (a
 * novice's 11-13, 13-15, 15-17), keeps its reference, so from 28 weeks it never goes back up by changing either.
 *
 * NEVER AN ANCHOR, NEVER A TARGET (F2/F3): a weight she set herself (`weight_set_by_user`) is hers, as generation's
 * coherence clamps treat it, so it neither sets the hold nor is clamped by it; and a calibration (testing) week's
 * find-your-weight price is a starting guess, not a loading number, so it records nothing (the testing week's own rewrite
 * of the block, calibration-anchor.ts, stays). `writable(day)` false: the day is read for the hold but never changed (a
 * day trained or in progress, a week before the live one: each road's own rules).
 */
export function holdLatePregnancyWeek(
  days: WorkoutDay[],
  isDeload: boolean,
  weekLate: boolean,
  heldByLift: Map<string, number>,
  findEntry: (name: string) => ExerciseEntry | undefined = getExerciseEntry,
  isCalibration = false,
  writable: (day: WorkoutDay) => boolean = () => true,
  /** Her help does not come off this week (helpHolds): from 28 weeks, or with no due date to count from. */
  helpHeld: boolean = weekLate,
  /** Does the week's work hold too? Only where the road builds the week (generation, a rebuild): an edit never takes sets off a day. */
  holdSets = true,
): void {
  holdHelp(days, helpHeld, heldByLift, writable)
  // ...AND SO DOES THE WORK (26 Dec 2026, the coaches' re-mark; CSCS): the blocks' own pattern took a week from 47 sets to 61 in the week
  // she reached 28. From there a week holds no more than her last loading weeks did. IT STOPS A RISE, IT NEVER CUTS (the same day, the last
  // review): held to the one week before, a novice whose third block is a light one (24 sets for 36) was left on two sets of everything
  // to the end. So a light week, block or deload is not what she is held to (see weekSetsCeiling). ONLY A WEEK THE ROAD BUILT: a just-today swap of
  // one plank had its whole day cut to fit a week saved before this rule. A day the road may not write keeps its share.
  if (!isDeload && holdSets) {
    const most = weekLate ? weekSetsCeiling(heldByLift) : null, all = weekSets(days, findEntry), hers = weekSets(days.filter(d => !writable(d)), findEntry)
    if (most != null && all > most) capWeekSets(days, hers + Math.round((all - hers) * most / all), writable, findEntry)
    const now = weekSets(days, findEntry), light = isLightWeek(days, findEntry)
    if (!weekLate) { if (!light || heldByLift.get(WEEK_SETS + 0) == null) for (let i = WEEKS_KEPT - 1; i >= 0; i--) { const v = i === 0 ? now : heldByLift.get(WEEK_SETS + (i - 1)); if (v != null) heldByLift.set(WEEK_SETS + i, v) } }
    // (A week she made shorter herself is no measure of the next.)
    else if (most == null || (now < most && !light && now >= most * PART_WEEK && !days.some(d => d.shortened_to_minutes != null || d.lightened_today || d.kind_today))) heldByLift.set(WEEK_SETS, now)
    else heldByLift.set(WEEK_SETS, most)
  }
  if (isCalibration) return
  const heaviestThisWeek = new Map<string, number>(), printed = new Map<string, number>()
  const weekNo = (heldByLift.get(WEEKS_READ) ?? 0) + 1
  for (const d of days) {
    const canWrite = writable(d)
    for (const ex of d.exercises) {
      const entry = findEntry(ex.name)
      if (!entry || ex.suggested_load_kg == null || entry.mechanics_tier === 'primer' || ex.weight_set_by_user) continue
      // A NEW BLOCK'S VERSION OF A LIFT IS THE SAME LIFT HERE (26 Dec 2026): held by name alone, a deadlift held at 40 kg came back at
      // 50 as the trap bar. One the last week of its kind did not hold takes the LIGHTER of that week's number and its own from an
      // earlier block (asked of its own alone, a trap bar from before 28 weeks came back at 75 kg over a deadlift held at 65).
      // (And never over what the plan last PRINTED for it, a find-your-weight guess before 28 weeks included, 28 Dec 2026: a hip thrust put
      // back at week 6 at 32.5 kg had returned at its week 5 number, 35, in the block past 28.)
      const read = heldByLift.get(ex.name), shown = heldByLift.get(PRINTED + ex.name)
      const own = weekLate && read != null && shown != null ? Math.min(read, shown) : read, kind = weekLate ? heldForItsKind(ex.name, entry, heldByLift, findEntry, own != null) : undefined
      const held = own != null && kind != null ? Math.min(own, kind) : own ?? kind
      if (isDeload) {
        if (canWrite && weekLate && held != null && ex.suggested_load_kg > held * DELOAD_LOAD_FRACTION) {
          rebuildLoadForExercise(ex, entry, Math.max(getEquipmentFloorKg(entry), held * DELOAD_LOAD_FRACTION))
        }
        continue
      }
      if (canWrite && weekLate && held != null && ex.suggested_load_kg > held) rebuildLoadForExercise(ex, entry, held)
      // A FIND-YOUR-WEIGHT PRICE (a never-logged lift at the testing week's price, mesocycle-edit.ts) is a starting guess, so BEFORE 28
      // weeks it is held to a reference that exists and never becomes one (B5e, F2). FROM 28 WEEKS WHAT WAS PRINTED IS THE HOLD, a
      // guess or not (26 Dec 2026; it widens B5f, which kept that to a lift with no number of its own): a pregnancy ticked at week 7
      // printed a 30 kg squat at that price for a block and 40 the week after it, at 30 weeks. Her own log still sets the card.
      printed.set(ex.name, Math.max(printed.get(ex.name) ?? 0, ex.suggested_load_kg))
      if (ex.find_weight_price && !weekLate) continue
      heaviestThisWeek.set(ex.name, Math.max(heaviestThisWeek.get(ex.name) ?? 0, ex.suggested_load_kg))
    }
  }
  for (const [name, kg] of heaviestThisWeek) {
    const held = heldByLift.get(name)
    heldByLift.set(name, weekLate && held != null ? Math.min(held, kg) : kg)
  }
  for (const [name, kg] of printed) { heldByLift.set(SEEN + name, weekNo); heldByLift.set(PRINTED + name, kg) }
  if (!isDeload) heldByLift.set(WEEKS_READ, weekNo)
}

/** The key the week's working sets are held under, beside the lifts' names; with a number, the loading weeks before 28, latest first. */
const WEEK_SETS = 'sets|week'
/** A block's loading weeks. Under PART_WEEK of what she is held to, a week was cut short, not planned. */
const WEEKS_KEPT = 3, PART_WEEK = 0.6
/** A light block does two sets of most things (under two and a half on average); fewer exercises at three sets is an ordinary week. */
const isLightWeek = (days: readonly WorkoutDay[], findEntry: (name: string) => ExerciseEntry | undefined): boolean => {
  const rows = days.flatMap(d => d.exercises).map(e => setsOf(e, findEntry)).filter(n => n > 0)
  return rows.length > 0 && rows.reduce((a, n) => a + n, 0) / rows.length < 2.5
}

/**
 * THE MOST SETS A WEEK FROM 28 WEEKS MAY HOLD: the most of her last three loading weeks before it, light ones aside, then it comes
 * down with her weeks, a light one aside again. Null before any loading week was read.
 */
function weekSetsCeiling(heldByLift: ReadonlyMap<string, number>): number | null {
  const held = heldByLift.get(WEEK_SETS)
  if (held != null) return held
  return Math.max(...Array.from({ length: WEEKS_KEPT }, (_, i) => heldByLift.get(WEEK_SETS + i) ?? 0)) || null
}
/** How many loading weeks were read, the last of them that held each lift, and what it printed there. */
const WEEKS_READ = 'weeks|read', SEEN = 'seen|', PRINTED = 'printed|'

/**
 * WHAT HER MOVEMENT IS HELD AT NOW, for a lift the last week of it did not hold: the other version of the same lift (a deadlift, a sumo
 * or a trap bar; a back or a front squat: the same category, implement and hands, priced within a quarter) as that week printed it. Its
 * share where this one is lighter, never above that lift's own number. Undefined where that week held this very lift, whose own
 * number then rules: a light front squat never lowers her squat. A lift she has NOT met, with no such version, takes the
 * heaviest she was held at of its kind; one she has met keeps its own (`met`): a hip thrust is not held to a one-leg hinge.
 */
function heldForItsKind(name: string, entry: ExerciseEntry, heldByLift: ReadonlyMap<string, number>, findEntry: (name: string) => ExerciseEntry | undefined, met: boolean): number | undefined {
  const category = categorize(entry), sides = (e: ExerciseEntry) => (isPerSideLoad(e) ? 2 : 1), mine = variantPriceFraction(entry)
  if (!category) return undefined
  const inKind = (e: ExerciseEntry | undefined): e is ExerciseEntry => !!e && categorize(e) === category && e.movement_pattern === entry.movement_pattern
  const heaviest = (of: readonly (readonly [ExerciseEntry, number])[]) => Math.max(...of.map(([e, kg]) => kg * sides(e) * Math.min(1, mine / variantPriceFraction(e)) / sides(entry)))
  const versions = [...heldByLift].filter(([k]) => k.startsWith(SEEN)).map(([k, week]) => ({ e: findEntry(k.slice(SEEN.length)), week, kg: heldByLift.get(PRINTED + k.slice(SEEN.length)) ?? 0 }))
    .filter((v): v is { e: ExerciseEntry; week: number; kg: number } => { const e = v.e; if (!inKind(e)) return false; const f = variantPriceFraction(e) / mine; return sides(e) === sides(entry) && loadingMode(e) === loadingMode(entry) && f >= 0.75 && f <= 1 / 0.75 })
  const last = Math.max(0, ...versions.map(v => v.week)), now = versions.filter(v => v.week === last)
  let most: number
  if (now.length > 0) {
    if (now.some(v => v.e.name === name)) return undefined
    most = heaviest(now.map(v => [v.e, v.kg] as const))
  } else {
    const kin = met ? [] : [...heldByLift].map(([k, kg]) => [k === name ? undefined : findEntry(k), kg] as const).filter((v): v is readonly [ExerciseEntry, number] => inKind(v[0]))
    if (kin.length === 0) return undefined
    most = heaviest(kin)
  }
  const mode = loadingMode(entry), at = roundToPlate(most, mode)
  return Math.max(getEquipmentFloorKg(entry), at > most + 0.01 ? at - plateStepKg(mode, at, true) : at)
}

/**
 * LESS HELP ON AN ASSISTED LIFT IS MORE WEIGHT (22 Dec 2026, a hard stop): the plan took 5 kg of help off a week through
 * week 28 and on to a full pull-up at 33. While her help holds it is never under the last week's that held the lift, testing
 * week and deload included. One pass with the weights above, so generation, a new block and every edit road keep it.
 */
function holdHelp(days: WorkoutDay[], held: boolean, heldByLift: Map<string, number>, writable: (day: WorkoutDay) => boolean): void {
  const thisWeek = new Map<string, number>()
  for (const d of days) for (const ex of d.exercises) {
    if (ex.suggested_assistance_kg == null) continue
    const key = `help|${ex.name}`, was = heldByLift.get(key)
    if (held && writable(d) && was != null && was > ex.suggested_assistance_kg) {
      ex.suggested_assistance_kg = was
      ex.assistance_ready_to_graduate = false
      ex.load_guidance = assistanceGuidance({ assistance_kg: was, display: `${was}kg assist`, ready_to_graduate: false })
    }
    thisWeek.set(key, Math.max(thisWeek.get(key) ?? 0, ex.suggested_assistance_kg))
  }
  for (const [key, kg] of thisWeek) heldByLift.set(key, kg)
}

/** Does her help on an assisted lift hold on this date: pregnant, and from 28 weeks or with no due date to count from. */
export function helpHolds(profile: Parameters<typeof lateExerciseSwapsApply>[0], date: string | null | undefined): boolean {
  return date != null ? lateExerciseSwapsApply(profile, date) : isPregnant(profile)
}

/**
 * IS PLAN WEEK `n` FROM 28 WEEKS PREGNANT, read on the date it begins (the plan's start plus whole weeks,
 * planWeekStartDate). The ONE question: generation asks it of the start it builds from (snapPlanStart), every edit of
 * the plan's own start. No start to read: false, never a guess.
 */
export function planWeekIsLate(profile: UserProfile, planStart: string | null | undefined, weekNumber: number): boolean {
  const date = planWeekStartDate(planStart, weekNumber)
  return date != null && lateInPregnancy(profile, date)
}

/**
 * DOES THIS BLOCK TAKE THE LATE-PREGNANCY SWAPS? (27 Dec 2026: one answer for generation and for pregnancyBans.) Judged by the block's
 * LAST TRAINING DAY: generation asked the Monday of its last week, so a block that reached 28 weeks on the Wednesday was
 * written with push-ups and split stances every edit road then refused. No date to read, the safe side: yes.
 */
export function blockTakesLateSwaps(profile: UserProfile, planStart: string | null | undefined, days: readonly { weekNumber: number; dayName: string }[]): boolean {
  if (!isPregnant(profile)) return false
  const dates = days.map(d => planDayDate(planStart ?? undefined, d.weekNumber, d.dayName)).filter((d): d is string => !!d).sort()
  return dates.length === 0 || lateExerciseSwapsApply(profile, dates[dates.length - 1])
}

/** Where a road prices a week: the plan's start (its weeks' dates), today, and the plan around it (for the lifted anchor). */
export interface LatePregnancyHold {
  planCreatedAt: string
  today: string
  /** Today's plan week: a week before it is never rewritten by the pass. */
  liveWeek: number
  mesocycle: MesocycleWeek[]
  liveWeekPlan: WorkoutDay[]
}

/**
 * The hold's context for an edit of this plan, or null when she is not pregnant or the plan's start is not in hand.
 * `planCreatedAt` is the plan's start as every screen reads it (App: the mesocycle's own stamp, snapped, else the
 * profile's). REQUIRED on every road (the lead's third review, F1): without it every earlier week was dated as today, so
 * at 30 weeks and plan week 10 a "rebuild today" held the whole week at the testing week's prices. No start, no change.
 */
export function latePregnancyHold(
  profile: UserProfile,
  mesocycle: MesocycleWeek[],
  planCreatedAt: string | null | undefined,
): LatePregnancyHold | null {
  if (!isPregnant(profile) || !planCreatedAt || planWeekStartDate(planCreatedAt, 1) == null) return null
  const now = getAppNow(profile.id)
  const today = getLocalDateString(now)
  const liveWeek = getActiveMesocycleWeek(planCreatedAt, now, mesocycle.length || 1)
  const liveWeekPlan = mesocycle.find(w => w.week_number === liveWeek)?.days ?? []
  return { planCreatedAt, today, liveWeek, mesocycle, liveWeekPlan }
}

/** Is plan week `n` from 28 weeks pregnant? The one question every road asks. */
export function weekIsLate(profile: UserProfile, hold: LatePregnancyHold | null, weekNumber: number): boolean {
  return hold != null && planWeekIsLate(profile, hold.planCreatedAt, weekNumber)
}

/**
 * THE PASS OVER THE FINISHED WEEKS (R3): every road that writes a replacement (swap, ban, ease-off, rebuild, ceiling
 * change, session rebuild, session kind) ends here, so no road can price a late week above the loading week before it,
 * whatever order it built its weeks in. Returns a copy; weeks it does not change keep their identity.
 *
 * IT CHANGES ONLY WHAT ITS ROAD MAY CHANGE (the lead's third review): a week before today's is read (its loading numbers
 * set the hold) and never rewritten, and `isProtected(week, day)` (the road's own rule: a day trained, a session in
 * progress, a date before the one asked for) leaves that day as it was.
 */
export function holdLatePregnancyWeeks(
  mesocycle: MesocycleWeek[],
  profile: UserProfile,
  hold: LatePregnancyHold | null,
  isProtected: (weekNumber: number, dayName: string) => boolean = () => false,
  /** The road BUILT the weeks it may write (a rebuild), so their work holds too. An edit of one move leaves every other set alone. */
  builtTheWeeks = false,
): MesocycleWeek[] {
  setDumbbellRack(profile)
  if (!hold) return mesocycle
  const heldByLift = new Map<string, number>()
  const byNumber = new Map<number, MesocycleWeek>()
  for (const week of [...mesocycle].sort((a, b) => a.week_number - b.week_number)) {
    const days = week.days.map(d => ({ ...d, exercises: d.exercises.map(e => ({ ...e })) }))
    const before = JSON.stringify(days)
    const pastWeek = week.week_number < hold.liveWeek
    holdLatePregnancyWeek(days, week.is_deload === true, weekIsLate(profile, hold, week.week_number), heldByLift, getExerciseEntry,
      week.isCalibrationWeek === true, d => !pastWeek && !isProtected(week.week_number, d.day), helpHolds(profile, planWeekStartDate(hold.planCreatedAt, week.week_number)), builtTheWeeks)
    // HIS FORMATS AND JUMP BLOCKS (P3b, the lead's review item 2): no jump block while pregnant, and no station off the
    // pregnancy lists (late list included, from the start), on the days this pass may write.
    const typed = settleFormatsAndJumps(days, profile, { blockIndex: Math.max(0, (week.block_number ?? 1) - 1), isCalibrationWeek: week.isCalibrationWeek === true, isDeload: week.is_deload === true },
      name => !pastWeek && !isProtected(week.week_number, name))
    byNumber.set(week.week_number, JSON.stringify(typed) === before ? week : { ...week, days: typed })
  }
  return mesocycle.map(w => byNumber.get(w.week_number) ?? w)
}

/** A block's weeks were settled again after they were read (block-volume.ts): what they are held to is what they ship with. */
export function recountWeekSetsHeld(heldByLift: Map<string, number>, before: readonly number[], after: readonly number[]): void {
  for (const key of [WEEK_SETS, ...Array.from({ length: WEEKS_KEPT }, (_, i) => WEEK_SETS + i)]) {
    const v = heldByLift.get(key), i = v == null ? -1 : before.lastIndexOf(v)
    if (i >= 0 && after[i] < v!) heldByLift.set(key, after[i])
  }
}

/**
 * FROM 28 WEEKS A BLOCK NEVER HOLDS MORE SETS THAN THE WEEK SHE CAME INTO IT WITH (27 Dec 2026, the lead's CSCS ruling): each block is built
 * to its own size, so one had gone from 56 sets a week to 65 at 32 weeks. Read last, once every week is settled: each loading
 * week from 28 weeks against the loading week before it. The sets come off the small work, never a day's main lift, a
 * movement's only exercise that week, sets she chose or anything under two; a week she made shorter herself is no
 * measure. A light block is one, since that day: the weeks after it had come back up to the block before it, which is the rise. Where
 * every small row already stands at two, a whole small exercise goes, while the week is over by at least its sets: never one she
 * added, swapped in or chose the sets of, half a pair, or a day's third exercise. The lighter week then holds no more of an exercise than its block's loading weeks. In place; returns the days it changed.
 */
export function holdLateWeekSets(weeks: readonly MesocycleWeek[], profile: UserProfile, planStart: string | null | undefined, writable: (week: MesocycleWeek, day: WorkoutDay) => boolean = () => true): Map<number, Set<string>> {
  const changed = new Map<number, Set<string>>(), mark = (w: MesocycleWeek, d: WorkoutDay) => changed.set(w.week_number, (changed.get(w.week_number) ?? new Set()).add(d.day))
  if (!isPregnant(profile)) return changed
  let before: number | null = null
  const gone = new Set<string>()
  const inOrder = [...weeks].sort((a, b) => a.week_number - b.week_number)
  for (const w of inOrder) {
    if (w.is_deload || w.days.some(d => d.shortened_to_minutes != null || d.lightened_today || d.kind_today)) continue
    if (before != null && planWeekIsLate(profile, planStart, w.week_number) && weekSets(w.days) > before) {
      const was = new Map(w.days.map(d => [d.day, weekSets([d])]))
      const alone = (e: Exercise) => { const p = getExerciseEntry(e.name)?.movement_pattern; return w.days.flatMap(d => d.exercises).filter(o => setsOf(o, getExerciseEntry) > 0 && getExerciseEntry(o.name)?.movement_pattern === p).length <= 1 }
      const keeps = (e: Exercise) => e.tier === 'tier_1_primary' || !!e.in_main_place || !!e.sets_by_person || !!e.calibration_ramp || alone(e)
      capWeekSets(w.days, before, d => writable(w, d), undefined, false, keeps)
      for (let over = weekSets(w.days) - before; over >= 2; over = weekSets(w.days) - before) {
        const small = (e: Exercise) => (getExerciseEntry(e.name)?.mechanics_tier === 'tier3_isolation' ? 0 : 1)
        const goes = w.days.filter(d => writable(w, d) && d.exercises.filter(e => setsOf(e, getExerciseEntry) > 0).length > 3)
          .flatMap(d => d.exercises.map((e, i) => ({ d, e, i }))).filter(({ e }) => { const n = setsOf(e, getExerciseEntry); return n > 0 && n <= over && !keeps(e) && !e.swapped_for && !e.superset_label })
          .sort((a, b) => small(a.e) - small(b.e) || b.i - a.i)[0]
        if (!goes) break
        goes.d.exercises = goes.d.exercises.filter(e => e !== goes.e)
        gone.add(`${w.block_number}|${goes.d.day}|${goes.e.name}`)
        goes.d.warmup = warmupAsDrawn(goes.d.warmup, new Map([[goes.e.name, 0]])) ?? goes.d.warmup
      }
      for (const d of w.days) if (weekSets([d]) !== was.get(d.day)) mark(w, d)
    }
    before = weekSets(w.days)
  }
  for (const w of inOrder) if (w.is_deload) for (const d of w.days) if (writable(w, d) && d.exercises.some(e => gone.has(`${w.block_number}|${d.day}|${e.name}`))) {
    d.exercises = clearOrphanedSupersetLabels(d.exercises.filter(e => !gone.has(`${w.block_number}|${d.day}|${e.name}`)))
    mark(w, d)
  }
  for (const w of inOrder) if (w.is_deload) for (const d of w.days) for (const e of d.exercises) {
    if (e.sets_by_person || setsOf(e, getExerciseEntry) === 0 || !writable(w, d)) continue
    const held = inOrder.filter(l => l.block_number === w.block_number && changed.get(l.week_number)?.has(d.day)).flatMap(l => l.days.filter(x => x.day === d.day).flatMap(x => x.exercises.filter(o => o.name === e.name).map(o => o.sets)))
    if (held.length > 0 && e.sets > Math.min(...held)) { e.sets = Math.min(...held); mark(w, d) }
  }
  return changed
}
