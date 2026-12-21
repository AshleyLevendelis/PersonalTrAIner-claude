// ---------------------------------------------------------------------------
// THE FIRST-SESSION CALIBRATION RAMP (Builder B5g, 12 Dec 2026; the coaching rulebook's T8 and Decision 1's printed-plan
// half, approved by his 11 Dec "yes, go ahead with all six changes"; docs/plans/b5-batch2.md section D. CSCS, mine).
//
// WHAT IT REPLACES. The testing week priced every unknown lift at 0.55-0.85 of the standards estimate and let the
// "How was set N?" answer climb from there: one week at a discount, not a test. For each day's MAIN lift (one per
// movement pattern), the build-up before the working sets is now a calibration ramp: 8 light reps, then about 20-25%
// steps with the reps falling, to a TARGET set of the day's reps with 2 or 3 left in the tank. Set 1 of the working sets
// IS the target set (the existing "How was set 1?" is asked there); the printed weight beside it is shown as "aim for about
// X". Accessories keep the testing week as it was: a ramp per accessory would cost the session.
//
// THE TARGET IS THE TESTING WEEK'S PRICE, NOT THE ESTIMATE (Builder D1, 21 Dec 2026; CSCS, mine; it REPLACES "priced at
// the estimate itself, no testing-week discount"). His live report: an 86 kg man who ticked Advanced was asked to build up
// to Deadlifts 152.5 kg x 8-10 with 2-3 in reserve (an implied max of 2.5x body weight) in a session the app had never
// seen him lift. An unverified target set is aimed where most people giving his answers can land it, not at the middle
// of the table: the testing week's discount (0.85 intermediate/advanced, 0.70 novice) on an estimate that reads Advanced
// as Intermediate (load-prescription.ts pricedLevel). The build-up and set 1's answer take it up from there in the same
// session, and the later blocks are priced from what he lifts (item 4, unchanged).
//
// AT EACH BLOCK START (and so on a new close variation, which only ever starts at a block start: main-lift-variation.ts)
// the main lift's first session is a SHORT ramp (two rungs) to the target set from the carried estimate, and its answer
// re-anchors the block. HIS RULING 12 Dec 2026, "Go with the build-up in the session": it REPLACES the block-start offer
// ("last block you did ..., use it?", his 10 Oct "Offer it") for main lifts, the only lifts it was ever made for
// (isMainLiftSlot); a main lift the ramp excludes keeps the offer.
//
// A 20-30 MINUTE SESSION adds no rungs: its usual build-up stands and the first working set is the calibration.
//
// NEVER (the lead's hard list, 12 Dec 2026): a deload; a first session back from a break the layoff rules ease; a lift
// loading a flagged joint; a lift whose weight he gave at setup; and any lifter catch-up is barred for on that lift
// (catchUpBarred: "Other", PREGNANCY AT ANY STAGE, a level or injuries list not known); a beginner and a novice's spinal
// lift get the LIGHT ramp instead (below).
// Pregnancy from 28 weeks, and pregnant with no due date read as late, are inside "pregnancy at any stage": a separate
// late-pregnancy input was measured equivalent by mutation (it could never decide anything) and taken out. Those keep
// the testing week's discount and its probe: the conservative side. Decided here, once, for generation and the card.
//
// THE MAX IS READ FROM THE LOG, NEVER STORED (item 3): `setEstimatedMaxKg` (calibration-anchor.ts) is the one Epley-with-
// reserve every testing-week read uses; `calibratedMaxKg` takes the best of a lift's working sets on its ramp session.
// ---------------------------------------------------------------------------
import type { ExerciseEntry } from './exercise-db'
import type { Exercise, ExerciseSetLog } from './types'
import { rampCueText } from './coach-voice'
import { formatRampSets } from './session-derive'
import { catchUpBarred } from './progression-engine'
import { repsLookImpossible } from './set-plausibility'
import { effortFromRpe } from './lift-effort'
import type { LifterContext } from './lifter-context'

/**
 * Which ramp a slot carries: the plan's first session ('first'), a block start's short one ('block'), or the LIGHT ramp
 * of a beginner or a novice's spinal lift on the testing week ('light': the lead's ruling below).
 */
export type CalibrationRampKind = 'first' | 'block' | 'light'

export interface RampRung { load_percent: number; reps: number }

/** The first session's ladder: 8 light, then the reps falling as the weight climbs, to the target set (set 1). */
export const FIRST_RAMP: readonly RampRung[] = [{ load_percent: 40, reps: 8 }, { load_percent: 60, reps: 5 }, { load_percent: 80, reps: 3 }]
/** A block start's ladder: two rungs from the carried estimate, the lifter already knows the lift. */
export const BLOCK_RAMP: readonly RampRung[] = [{ load_percent: 50, reps: 5 }, { load_percent: 75, reps: 3 }]

/**
 * THE LIGHT RAMP (the lead's ruling, CSCS, 12 Dec 2026): a beginner, or a novice on a spinal lift (squat, deadlift), gets
 * two light rungs, the empty bar where the lift is a barbell lift (0% reads as the implement's floor on the card), then one
 * step between, and "stop the build-up early if it feels heavy". Their aim stays the testing week's DISCOUNTED price and
 * their later blocks are never priced from the ramp (item 4 does not apply; his 3 Dec clamp stays); their answer moves the
 * next set and next week as the probe always has. Basis: novices misjudge reps in reserve by 2-4, so for them the ramp is
 * motor practice, not an estimate of a max, and the load stays on the conservative anchor.
 */
const LIGHT_RAMP_BARBELL: readonly RampRung[] = [{ load_percent: 0, reps: 8 }, { load_percent: 60, reps: 5 }]
const LIGHT_RAMP: readonly RampRung[] = [{ load_percent: 40, reps: 8 }, { load_percent: 60, reps: 5 }]

/** From this age the ramp is the light one (the testing week's own from-60 cap, load-prescription.ts MUST 4). */
const OLDER_RAMP_AGE = 60

/** Reps left in the tank the target set aims at, and the later weeks are priced at (a loading week's RPE 8). */
const RAMP_TARGET_RIR = 2

export type RampExclusion =
  | 'deload' | 'layoff' | 'flagged_joint' | 'known_lift' | 'barred' | 'not_main' | 'not_loaded'

export interface RampContext {
  entry: ExerciseEntry | undefined
  /** The day's main lift for its movement pattern (mainLiftSlots). */
  isMain: boolean
  /** A loaded lift with a printed weight. */
  loaded: boolean
  isDeload: boolean
  /** The layoff rules ease today (first session back). Generation passes false. */
  layoffEases: boolean
  /** He gave this lift's weight at setup (hasKnownWorkingWeight). */
  knownLift: boolean
  /** Who is lifting (lifterContextOf); null is not known. */
  lifter: LifterContext | null
}

/**
 * Why a slot gets no calibration ramp, 'light' when it gets only the light one, or null when it gets the full ramp. The
 * order is the reading order; the first that holds wins.
 */
export function rampExclusion(ctx: RampContext): RampExclusion | 'light' | null {
  if (!ctx.isMain) return 'not_main'
  if (!ctx.entry || !ctx.loaded) return 'not_loaded'
  if (ctx.isDeload) return 'deload'
  if (ctx.layoffEases) return 'layoff'
  if (ctx.knownLift) return 'known_lift'
  // A flagged joint is barred too; named on its own because it is the reason he would be given.
  const joints = ctx.lifter?.flaggedJoints
  if (joints && (ctx.entry.loads_joints ?? []).some(j => joints.includes(j))) return 'flagged_joint'
  // NO RAMP AT ALL where the lifter is not known or the body says hold back: no profile, a level or injuries list not read,
  // "Other", pregnancy at any stage (28 weeks and the no-due-date case are inside it).
  const l = ctx.lifter
  if (!l || !l.experience || l.flaggedJoints == null || l.otherInjury || l.pregnant) return 'barred'
  // What is left of catch-up's bar is a beginner, or a novice's spinal lift: the light ramp.
  if (catchUpBarred(ctx.entry.name, l)) return 'light'
  // FROM 60, OR AN AGE NOT KNOWN: the light ramp (the lead's review of 3d32785, M3, CSCS): the full ramp is priced at the
  // undiscounted estimate, which drops the testing week's from-60 cap (0.70, MUST 4). An older lifter, or one whose age
  // the app does not know, aims at the discounted testing price and never prices later blocks, as a beginner does.
  if (l.age == null || !(l.age > 0) || l.age >= OLDER_RAMP_AGE) return 'light'
  return null
}

/**
 * The rungs before the target set, or null to keep the usual build-up (a 20-30 minute session: its first working set is
 * the calibration, rule 6).
 */
export function calibrationRampScheme(kind: CalibrationRampKind, shortSession: boolean, barbell = false): RampRung[] | null {
  if (shortSession) return null
  const ladder = kind === 'first' ? FIRST_RAMP : kind === 'block' ? BLOCK_RAMP : barbell ? LIGHT_RAMP_BARBELL : LIGHT_RAMP
  return ladder.map(r => ({ ...r }))
}

/**
 * The main lift of each movement pattern on a day: the first tier-1 lift of the pattern, in session order. Indexes into
 * the day's exercises. A day with no tier-1 lift has none (the testing week's probe still runs on its rows).
 */
export function mainLiftSlots(exercises: readonly { tier?: string; movement_pattern?: string; name: string }[]): number[] {
  const seen = new Set<string>()
  const out: number[] = []
  exercises.forEach((ex, i) => {
    if (ex.tier !== 'tier_1_primary') return
    const pattern = ex.movement_pattern ?? ex.name
    if (seen.has(pattern)) return
    seen.add(pattern)
    out.push(i)
  })
  return out
}

/**
 * ONE SET'S ESTIMATED MAX, the one function every testing-week and ramp read uses (item 3: computed from the logged set
 * and its answer, never stored): Epley with the reps he had left. The answer to "How was set N?" is kept on the set as an
 * effort (PROBE_RPE): 10 minus it is the reserve. No answer is read as taken to the limit, the app's standing safe read.
 */
export function setEstimatedMaxKg(s: Pick<ExerciseSetLog, 'weight_kg' | 'reps_completed' | 'rpe'>): number {
  const reserve = s.rpe != null && Number.isFinite(Number(s.rpe)) ? Math.max(0, 10 - Number(s.rpe)) : 0
  return Number(s.weight_kg) * (1 + (s.reps_completed + reserve) / 30)
}

/** A rep range ("8-10", "6") or null: a time or a distance ("30s", "400m") is not one. */
const range = (label: string | null | undefined): [number, number] | null => {
  const m = /^\s*(\d+)\s*(?:-\s*(\d+))?\s*$/.exec(label ?? '')
  if (!m) return null
  const a = Number(m[1]), b = Number(m[2] ?? m[1])
  return a > 0 && b > 0 ? [Math.min(a, b), Math.max(a, b)] : null
}

/**
 * ONE EVIDENCE READER FOR A TESTED SESSION (the lead's review of 3d32785, H1, CSCS, 12 Dec 2026): the testing week's read
 * for the week after it (calibration-anchor.ts testingWeekEvidence) and the ramp's read for the blocks after it
 * (calibratedMaxKg) take their sets from here, so the same log can never give two answers. The rules, all failing safe:
 *  - only working sets with a weight and reps count: warm-ups, bodyweight rows and DROP SETS (a lighter set straight after
 *    its parent, not a test of anything) are left out;
 *  - reps no lifter does for a set (repsLookImpossible: past 3x the range's top, or past the loaded ceiling) are left out,
 *    and so is a confirmed outlier, which is stored as typed and still reads impossible ("Ask once, then save": a confirmed
 *    outlier never raises the weights);
 *  - an UNTYPED TICK (no answer, reps at exactly the range's top: the app's own number, L4) is "done as prescribed": it
 *    supports its own weight and is never extrapolated through Epley;
 *  - the weight the sets can raise is capped at 1.1x the heaviest weight lifted, 1.2x when he answered "How was set 1?"
 *    and called nothing Hard (the find-your-weight search's one-session ceiling).
 */
export interface TestedSets {
  /** The sets that count, after every rule above. */
  sets: ExerciseSetLog[]
  heaviestKg: number
  /** The sets whose reps are his own count (not an untyped tick). */
  counted: ExerciseSetLog[]
  /** The heaviest untyped tick's weight (0 with none). */
  tickKg: number
  /** The best Epley-with-reserve over the counted sets, or null with none. */
  e1rmKg: number | null
  /** Some set carries his answer. */
  answered: boolean
  /** The most any later weight may be: the heaviest lifted x 1.1, or x 1.2 answered with nothing Hard. */
  capKg: number
}
export function readTestedSets(all: readonly ExerciseSetLog[], thisRepsLabel: string | null | undefined): TestedSets | null {
  const r = range(thisRepsLabel)
  const top1 = r?.[1] ?? null
  const sets = all.filter(s => !s.is_warmup && !s.is_bodyweight && (Number(s.drop_index) || 0) === 0
    && Number(s.weight_kg) > 0 && s.reps_completed > 0 && !repsLookImpossible(s.reps_completed, top1, true))
  if (sets.length === 0) return null
  const heaviestKg = Math.max(...sets.map(s => Number(s.weight_kg)))
  const typed = (s: ExerciseSetLog) => s.rpe != null && Number.isFinite(Number(s.rpe))
  const tick = (s: ExerciseSetLog) => top1 != null && s.reps_completed === top1 && !typed(s)
  const counted = sets.filter(s => !tick(s))
  const tickKg = sets.filter(tick).reduce((m, s) => Math.max(m, Number(s.weight_kg)), 0)
  const e1rmKg = counted.length ? Math.max(...counted.map(setEstimatedMaxKg)) : null
  const answered = sets.some(typed)
  const rpeRaised = answered && !sets.some(s => effortFromRpe(s.rpe) === 'hard')
  return { sets, heaviestKg, counted, tickKg, e1rmKg, answered, capKg: heaviestKg * (rpeRaised ? 1.2 : 1.1) }
}

/** What a ramp session proves for the blocks after it: the max to price from, and the heaviest any later week may be. */
export interface RampEvidence { maxKg: number; ceilingKg: number }

/**
 * The estimated max a ramp session's sets support, read by the one reader above (H1). Typed sets: the best Epley-with-
 * reserve, no more than the 1.1x/1.2x cap would be at the session's own reps with the loading weeks' 2 in reserve; every
 * later week then stays at or under the cap itself. Ticks only: done as prescribed, so the max is the one his tick was
 * at RPE 8 for the range's top, and no later week goes past the tick's own weight (never extrapolated). Null with nothing
 * that counts.
 */
export function calibratedMaxKg(sets: readonly ExerciseSetLog[], thisRepsLabel: string | null | undefined): RampEvidence | null {
  const t = readTestedSets(sets, thisRepsLabel)
  if (!t) return null
  const top1 = range(thisRepsLabel)?.[1] ?? null
  const atTested = (kg: number) => (top1 == null ? kg : kg * (1 + (top1 + RAMP_TARGET_RIR) / 30))
  if (t.e1rmKg != null) return { maxKg: Math.min(t.e1rmKg, atTested(t.capKg)), ceilingKg: t.capKg }
  if (t.tickKg > 0 && top1 != null) return { maxKg: atTested(t.tickKg), ceilingKg: t.tickKg }
  return null
}

/** Reps a week's effort label leaves in the tank: RPE 8 is 2. Read off the label's LOWER number (more in reserve). */
export function reserveFromIntensity(label: string | null | undefined): number {
  const n = (label ?? '').match(/\d+(?:\.\d+)?/g)?.map(Number).filter(x => x > 0 && x <= 10) ?? []
  if (n.length === 0) return RAMP_TARGET_RIR
  return Math.max(0, 10 - Math.min(...n))
}

/** The weight an estimated max asks for at a week's reps (the range's top) with its reserve. Unrounded. */
export function priceFromMaxKg(maxKg: number, repsLabel: string | null | undefined, reserve: number = RAMP_TARGET_RIR): number | null {
  const r = range(repsLabel)
  if (!r || !(maxKg > 0)) return null
  const top = r[1]
  return maxKg / (1 + (top + reserve) / 30)
}

/** True when the row's build-up is not the ramp's own rungs: a 20-30 minute session kept its usual build-up (rule 6). */
export function rampIsShort(ex: Pick<Exercise, 'calibration_ramp' | 'ramp_up'>): boolean {
  if (!ex.calibration_ramp) return false
  const have = (ex.ramp_up?.sets ?? []).map(r => r.load_percent).join(',')
  const wants = ex.calibration_ramp === 'first' ? [FIRST_RAMP] : ex.calibration_ramp === 'block' ? [BLOCK_RAMP] : [LIGHT_RAMP_BARBELL, LIGHT_RAMP]
  return !wants.some(w => w.map(r => r.load_percent).join(',') === have)
}

/**
 * The ramp's cue for a row as the card shows it, or null: no ramp, no printed weight, or a weight held at the heaviest he
 * has told us he owns (the testing week's own stated-limit cue says what to do there: reps, not weight).
 */
export function rampCueFor(
  ex: Pick<Exercise, 'name' | 'calibration_ramp' | 'ramp_up' | 'suggested_load' | 'suggested_load_kg' | 'reps' | 'load_hold'>,
  /** The build-up rows the grid DRAWS right now (SetGrid, after a typed set 1 re-works them; L3). Absent: the printed ones. */
  onScreen?: { rows: number; fromBar: boolean } | null,
): string | null {
  if (!ex.calibration_ramp || ex.suggested_load_kg == null || ex.load_hold === 'stated_limit') return null
  // The empty bar is the light ramp's first rung where its first rung is 0% (the implement's floor). And the words name
  // only the rows the card DRAWS (formatRampSets, the card's own reader): at a light aim the middle rung can land under the
  // bar and drop out, and "then one step between" over a single bar row would describe a set that is not there.
  const drawn = formatRampSets(ex as Exercise)
  // None drawn (the aim IS the empty bar): no build-up rows at all.
  const printedRows = drawn && drawn.kind === 'kg' ? drawn.sets.length : drawn == null && ex.suggested_load_kg != null ? 0 : (ex.ramp_up?.sets?.length ?? 0)
  const fromBar = onScreen ? onScreen.fromBar : ex.ramp_up?.sets?.[0]?.load_percent === 0
  const rows = onScreen ? onScreen.rows : printedRows
  return rampCueText(ex.suggested_load ?? `${ex.suggested_load_kg}kg`, ex.reps ?? '', ex.calibration_ramp, rampIsShort(ex), fromBar, rows)
}
