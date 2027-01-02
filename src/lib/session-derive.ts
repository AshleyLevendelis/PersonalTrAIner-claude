// ---------------------------------------------------------------------------
// Pure derivations shared by useActiveSession and (from P2 onward) the
// today-first session UI. Nothing here reads localStorage or Supabase — every
// function takes its inputs explicitly so it can be unit-tested without a
// store and reused identically by the hook and by test:session-derive.
//
// LAYOUT-DESIGN.md §5.2 designates `setsFor` as the SOLE source for
// checkmarks, counts, isComplete, progress, and off-plan detection — no
// component may filter `logs` itself. This file is where that filter lives.
// ---------------------------------------------------------------------------

import { saidSet } from './circuit-sets'
import { getExerciseEntry } from './exercise-db'
import { anchorDifficultyBump } from './movement-difficulty'
import { isMalformedZeroWeight, SESSION_ROW_DEFAULT_MINUTES } from './set-log-store'
import { loadingMode, roundToPlate, getEquipmentFloorKg, isUnverifiedLoadSource, labelModeForEntry, plateStepKg, kgWords } from './load-prescription'
import type { Exercise, ExerciseSetLog, WorkoutDay } from './types'
import type { WarmupItem } from './warmup'

/**
 * The rows that count as "this exercise's logged sets" for every derived
 * fact on the session view. Matches on `exercise_id` when the row has one
 * (every row written through set-log-store does); falls back to name only
 * for pre-C0 legacy rows. Excludes warm-up rows (ramp ticks are UI-only and
 * never written here, but a dev-seeded or chat-logged warmup row must not
 * inflate a completion count) and malformed zero-weight rows (a save that
 * failed validation but slipped through before the guard existed).
 */
export function filterLoggableSets(
  logs: ExerciseSetLog[],
  exerciseId: string,
  exerciseName?: string,
): ExerciseSetLog[] {
  return logs.filter(l => {
    const matches = l.exercise_id ? l.exercise_id === exerciseId : l.exercise_name === exerciseName
    if (!matches) return false
    if (l.is_warmup) return false
    // DROPS ARE NOT SETS, and this function is named by LAYOUT-DESIGN §5.2 as
    // the sole source for every checkmark, count, progress line and completion
    // state. A drop is a continuation of the set above it — letting one in
    // here would turn "3 working sets" into 5 on every one of those surfaces,
    // which is the exact outcome Ashley's 19 Sep ruling chose the drop_index
    // column to avoid. Volume asks a different question and has its own
    // reader, `setsCountingTowardVolume`, below.
    if (isDropRow(l)) return false
    // A CIRCUIT'S SETS ARE ITS SCORE'S (22 Dec 2026): three light stations ticked the plan's press "3/3, done" on Exercise
    // while Home, which already left them out, said "0 of 20 sets". One rule here, so every count and tick agree.
    if (l.circuit) return false
    // HIS OWN WORKOUT'S SETS ARE ITS OWN (23 Dec 2026, own-day.ts): a hotel workout's squats ticked the plan's.
    if (l.own) return false
    if (isMalformedZeroWeight(l)) return false
    return true
  })
}

/** 0 and absent are the same thing: a row that is a set rather than a drop. */
export function isDropRow(l: Pick<ExerciseSetLog, 'drop_index'>): boolean {
  return (l.drop_index ?? 0) > 0
}

/**
 * The drops hanging off one exercise — same identity match and same malformed
 * guard as its two siblings. Pass `parentSetNumber` for the drops of one set.
 */
export function filterDropSets(
  logs: ExerciseSetLog[],
  exerciseId: string,
  exerciseName?: string,
  parentSetNumber?: number,
): ExerciseSetLog[] {
  return logs.filter(l => {
    const matches = l.exercise_id ? l.exercise_id === exerciseId : l.exercise_name === exerciseName
    if (!matches) return false
    if (l.is_warmup) return false
    if (!isDropRow(l)) return false
    if (parentSetNumber !== undefined && l.set_number !== parentSetNumber) return false
    if (isMalformedZeroWeight(l)) return false
    return true
  })
}

/**
 * Every row whose work counts as working volume: the sets AND their drops.
 *
 * The one place the two are added together, so "how many sets" and "how much
 * work" can never drift into meaning the same thing. Deliberately NOT a flag
 * on filterLoggableSets, for the reason its own doc gives about its sibling:
 * the function every count depends on should not carry a switch that changes
 * what a count means.
 */
export function setsCountingTowardVolume(
  logs: ExerciseSetLog[],
  exerciseId: string,
  exerciseName?: string,
): ExerciseSetLog[] {
  return [
    ...filterLoggableSets(logs, exerciseId, exerciseName),
    ...filterDropSets(logs, exerciseId, exerciseName),
  ]
}

// ---------------------------------------------------------------------------
// A SET'S IDENTITY IS A KIND AND A NUMBER, NOT A NUMBER
//
// Ashley, 17 Sep 2026, ruling from three options after standing in a gym with
// three boxes for five sets: "A box for every set, labelled — Warm-up 1, 2, 3
// then Set 1, 2, 3 — each with its own box. Warm-up boxes are marked as
// warm-ups so they never count toward your weight going up." This reverses her
// 7 Sep ruling ("tick them off, don't record them"), which was made about a
// strip of chips before anyone had watched a real lifter run out of rows.
//
// TWO NAMESPACES, NOT ONE CONTINUOUS RUN, and that is forced by four
// mechanisms that already exist rather than chosen for tidiness: the database
// unique constraint includes is_warmup, `naturalKey` already spells the kind
// 'w'/'s' (set-log-store.ts:175-177), getLastSessionSets dedupes on
// `${set_number}|${is_warmup}`, and dedupeAndRenumberSets groups on
// `${exerciseId}|${isWarmup}`. So warm-up 1 and working 1 are already distinct
// rows everywhere it matters — no migration, no renumbering.
//
// WHICH IS EXACTLY WHY THE SCREEN MUST CARRY THE KIND TOO. The moment both can
// exist, every place the UI uses a BARE set number as an identity becomes a
// collision: the typed-value map, the row error, the armed delete, the PR
// badge, the weight input's DOM id, and `deleteSet` itself — whose four
// callers all omit the kind and default it to false, so deleting a warm-up row
// would tombstone the WORKING set of the same number. One pair, threaded
// through, closes all of them at once instead of six separate guards.
// ---------------------------------------------------------------------------

export type SetKind = 'warmup' | 'working'
/**
 * A row's identity. `dropIndex` absent or 0 is the set itself; 1, 2, ... are
 * the drops hanging off it.
 *
 * A DROP IS NOT A THIRD KIND, and that is the point. It is a working set's
 * continuation, so it belongs on the working namespace with an extra
 * coordinate rather than beside 'warmup' — which is also what stops the
 * database's own key (set_number + is_warmup + drop_index) and the screen's
 * key from disagreeing about what a row is.
 */
export interface SetRef { kind: SetKind; setNumber: number; dropIndex?: number }

/** 'w2' / 's2' / 's3.1' — the same discriminator set-log-store's naturalKey spells, so the screen and the store never disagree about what a row is. */
export function rowKey(ref: SetRef): string {
  const base = `${ref.kind === 'warmup' ? 'w' : 's'}${ref.setNumber}`
  return ref.dropIndex ? `${base}.${ref.dropIndex}` : base
}

/**
 * The short prefix in the row's first column: 'R2' for a ramp step, '3' for a
 * working set, '3·1' for its first drop.
 *
 * 'R', not 'W', since 19 Sep 2026 — the handoff's label for the ramp group,
 * whose header ("RAMP UP · not counted") now carries the meaning the longer
 * word used to. `setLabelLong` below is unchanged and still says "Warm-up",
 * which is the half a screen reader hears.
 */
export function setLabel(ref: SetRef): string {
  if (ref.kind === 'warmup') return `R${ref.setNumber}`
  return ref.dropIndex ? `${ref.setNumber}\u00b7${ref.dropIndex}` : `${ref.setNumber}`
}

/**
 * The full words, for anything read aloud or read back — a receipt or an
 * aria-label must not say "R1".
 *
 * THIS IS WHAT KEEPS TWO ROWS FROM SHARING ONE SPOKEN NAME, the standing rule
 * written after a tick button said "Save set 2" on both a warm-up row and a
 * working row. Shortening the VISIBLE label to R2 does not shorten this one.
 */
export function setLabelLong(ref: SetRef): string {
  if (ref.kind === 'warmup') return `Warm-up ${ref.setNumber}`
  return ref.dropIndex ? `Set ${ref.setNumber}, drop ${ref.dropIndex}` : saidSet(ref.setNumber)
}

/**
 * The build-up rows for one exercise — the mirror of filterLoggableSets, with
 * the same identity match and the same malformed-row guard.
 *
 * DELIBERATELY NOT A PARAMETER ON ITS SIBLING. `filterLoggableSets` is named by
 * LAYOUT-DESIGN §5.2 as the sole source for every checkmark, count, progress
 * line and completion state in the app; giving it a `kind` argument puts a
 * footgun on the one function whose whole job is to be the thing nobody has to
 * think about.
 */
export function filterWarmupSets(
  logs: ExerciseSetLog[],
  exerciseId: string,
  exerciseName?: string,
): ExerciseSetLog[] {
  return logs.filter(l => {
    const matches = l.exercise_id ? l.exercise_id === exerciseId : l.exercise_name === exerciseName
    if (!matches) return false
    if (!l.is_warmup) return false
    if (isMalformedZeroWeight(l)) return false
    return true
  })
}

/**
 * Does this session carry an explicit build-up marking at all?
 *
 * The bridge between the old data and the new. Every session logged before
 * this shipped has `is_warmup` false on every row, because nothing could set
 * it — so the progression engine has to INFER which rows were build-up, and
 * `workingSetsOf` does. From the moment a session carries one real warm-up
 * row, the app KNOWS, and guessing would be strictly worse than reading. This
 * is what lets the inference retire by itself rather than living for ever.
 */
export function sessionDeclaresWarmups(logs: ExerciseSetLog[]): boolean {
  return logs.some(l => l.is_warmup === true)
}

// ---------------------------------------------------------------------------
// Warm-up shape normalization (cleanup round, defect 1) — a profile whose
// mesocycle_weeks row predates a WarmupBlock field addition (e.g. `ramp_ups`,
// added by the ramp-up-visibility fix) still has that JSON sitting in the
// live DB exactly as it was written; nothing rewrites it on read. Both
// WarmupSection.tsx and its legacy twin in ExercisePlan.tsx used to assume
// `general`/`mobility` were always arrays and `total_seconds` always a
// number — true for anything generated by the current buildWarmup, false for
// older or hand-edited rows. Centralized here so both call sites degrade
// identically instead of drifting.
// ---------------------------------------------------------------------------

export interface NormalizedWarmup {
  general: WarmupItem[]
  mobility: WarmupItem[]
  /** Count of ramped compounds (buildWarmup's ramp_ups, one per qualifying heavy lift) — their set time is already folded into totalMinutes via rampSeconds, so the displayed move count must include them too or the chip undercounts what it's timing. */
  rampCount: number
  totalMinutes: number
  coachNote?: string
}

/**
 * The closed section's badge. Without today-only drills it is the plan's own
 * warm-up, the same on every screen: "4 moves · ~6 min". With them, the plan's
 * part and today's part are said apart, so the number matches the programme
 * view's and the difference is explained: "4 moves + 3 for today · ~6 + 4 min".
 */
export function warmupBadgeText(planMoves: number, planMinutes: number, todayMoves: number, todayMinutes: number): string {
  const moves = (n: number) => `${n} ${n === 1 ? 'move' : 'moves'}`
  return todayMoves > 0
    ? `${moves(planMoves)} + ${todayMoves} for today · ~${planMinutes} + ${todayMinutes} min`
    : `${moves(planMoves)} · ~${planMinutes} min`
}

/**
 * THE WARM-UP AS THE CARD DRAWS IT (the lead's review of 3d32785, L3): the stored block counts the plan's build-up sets,
 * and the card draws fewer or more (a calibration ramp stood down, a rung rounded away, a typed set 1 re-working the
 * ladder). Given the build-up rows each lift actually draws, the block's list and minutes follow (75 s a set, the same
 * price as the plan's); a lift drawing none leaves the list. Same object when nothing differs.
 */
export function warmupAsDrawn(warmup: WorkoutDay['warmup'] | null | undefined, drawn: ReadonlyMap<string, number>): WorkoutDay['warmup'] | null | undefined {
  if (!warmup || !Array.isArray(warmup.ramp_ups) || drawn.size === 0) return warmup
  let delta = 0
  const ramp_ups = warmup.ramp_ups.flatMap(r => {
    const n = drawn.get(r.exercise)
    if (n == null || n === r.sets.length) return [r]
    delta += (n - r.sets.length) * WARMUP_RAMP_SET_SECONDS
    return n === 0 ? [] : [{ ...r, sets: r.sets.slice(0, n) }]
  })
  return delta === 0 && ramp_ups.length === warmup.ramp_ups.length ? warmup : { ...warmup, ramp_ups, total_seconds: Math.max(0, (warmup.total_seconds ?? 0) + delta) }
}
const WARMUP_RAMP_SET_SECONDS = 75

/** Returns null when there is genuinely nothing renderable — callers should render nothing, exactly like the old `!warmup` guard. */
export function normalizeWarmup(warmup: WorkoutDay['warmup'] | null | undefined): NormalizedWarmup | null {
  if (!warmup || typeof warmup !== 'object') return null
  const general = Array.isArray(warmup.general) ? warmup.general : []
  const mobility = Array.isArray(warmup.mobility) ? warmup.mobility : []
  const rampCount = Array.isArray(warmup.ramp_ups) ? warmup.ramp_ups.length : 0
  const coachNote = typeof warmup.coach_note === 'string' && warmup.coach_note.length > 0 ? warmup.coach_note : undefined
  if (general.length === 0 && mobility.length === 0 && rampCount === 0 && !coachNote) return null
  const totalSeconds = typeof warmup.total_seconds === 'number' && Number.isFinite(warmup.total_seconds) ? warmup.total_seconds : 0
  return { general, mobility, rampCount, totalMinutes: Math.round(totalSeconds / 60), coachNote }
}

// ---------------------------------------------------------------------------
// Ramp display (LAYOUT-DESIGN.md §1.5/§1.6/§7.5) — moved from ExercisePlan.tsx
// so both the legacy stand-in and the new SetGrid/RampStrip can share the
// exact same logic. Three shapes now instead of one nullable array: the
// original kg list, a rep-only variant for bodyweight compounds (the
// percentage block this replaces used to be the only surface for these —
// deleting it without this branch would silently drop the ramp), and a
// stale-name fallback so a mid-rotation exercise never renders nothing.
// ---------------------------------------------------------------------------

export type RampDisplay =
  | { kind: 'kg'; sets: { setNumber: number; kg: number; reps: number; percent: number }[] }
  | { kind: 'bodyweight'; sets: { setNumber: number; reps: number }[] }
  | { kind: 'stale' }

/**
 * Percent-based (RampSet.load_percent is relative to THIS week's
 * suggested_load_kg, not a stored absolute), so this recomputes fresh every
 * call rather than trusting a cached kg value — correct automatically as
 * suggested_load_kg changes week to week. Every kg step is floored at the
 * equipment's real loadable minimum so "0% of working weight" never
 * displays as an unsafe 0kg.
 */
/**
 * The two counters the progress track draws, from ONE derivation.
 *
 * Ashley's handoff, 19 Sep 2026: a continuous row of segments — N violet for
 * the ramp, a gap, M mint for the working sets — with "RAMP n/N" and
 * "WORKING n/M" beneath it. The header inside each group states the same
 * numbers, so they are computed here once and read twice rather than counted
 * in two places that can disagree. Same reason the meal refit computes its
 * verdict once and hands the object to both surfaces.
 *
 * TOTALS ARE THE LARGER OF PRESCRIBED AND DONE. A lifter who adds a fourth
 * working set has done 4 of 4, not 4 of 3 — a track that overflows its own
 * width is the app telling someone their extra effort was a mistake.
 */
export interface SetProgress {
  rampDone: number
  rampTotal: number
  workingDone: number
  workingTotal: number
}

export function setProgress(
  logs: ExerciseSetLog[],
  exerciseId: string,
  exerciseName: string | undefined,
  prescribedRamp: number,
  prescribedWorking: number,
): SetProgress {
  const rampDone = filterWarmupSets(logs, exerciseId, exerciseName).length
  // Drops are excluded here because filterLoggableSets excludes them: the
  // track counts SETS, and a drop is part of the set above it.
  const workingDone = filterLoggableSets(logs, exerciseId, exerciseName).length
  return {
    rampDone,
    rampTotal: Math.max(prescribedRamp, rampDone),
    workingDone,
    workingTotal: Math.max(prescribedWorking, workingDone),
  }
}

export function formatRampSets(ex: Exercise): RampDisplay | null {
  if (!ex.ramp_up) return null
  if (ex.ramp_up.exercise !== ex.name) return { kind: 'stale' }
  if (!Array.isArray(ex.ramp_up.sets) || ex.ramp_up.sets.length === 0) return null
  const entry = getExerciseEntry(ex.name)
  if (!entry) return null
  if (ex.suggested_load_kg == null) {
    return { kind: 'bodyweight', sets: ex.ramp_up.sets.map(s => ({ setNumber: s.set_number, reps: s.reps })) }
  }
  const mode = loadingMode(entry)
  const floor = getEquipmentFloorKg(entry)
  const steps = ex.ramp_up.sets.map(s => ({
    kg: roundToPlate(Math.max((ex.suggested_load_kg! * s.load_percent) / 100, floor), mode),
    reps: s.reps,
    percent: s.load_percent,
  }))
  const sets = climbingSteps(steps, ex.suggested_load_kg).map((s, i) => ({ setNumber: i + 1, ...s }))
  return sets.length > 0 ? { kind: 'kg', sets } : null
}

/**
 * THE BUILD-UP FOLLOWS THE WEIGHT HE IS ACTUALLY ABOUT TO LIFT (30 Nov 2026, his bench: printed 52.5 kg, ladder
 * 20 -> 47.5, and he took Set 1 at 60, then 80, 90, 95). The ladder was fixed to the printed number, so a heavier set 1
 * was approached from a ramp that stopped 12.5 kg short. CSCS, mine: a specific warm-up climbs toward the first working
 * weight in the same percentages (warmup.ts RAMP_SCHEMES), so when he TYPES or LOGS a set 1 weight, the build-up is
 * worked out again toward it: each row its own percentage, rounded to a real step, never under the implement's floor,
 * a step under the working weight, and kept only if it is heavier than the row before (the 18 Nov rule, climbingSteps),
 * renumbered from 1. When even one row cannot sit a step under it (a working weight at the empty bar), the build-up is
 * the printed rows lighter than it, the same rule. Null only with no percentages or no weight.
 */
export function rampToward<T extends { setNumber: number; kg?: number; reps: number; percent?: number }>(
  sets: readonly T[] | undefined,
  workingKg: number | null | undefined,
  exerciseName: string,
): T[] | null {
  if (!sets || sets.length === 0 || !(workingKg != null && workingKg > 0)) return null
  if (sets.some(s => s.percent == null || s.kg == null)) return null
  const entry = getExerciseEntry(exerciseName)
  if (!entry) return null
  const mode = loadingMode(entry)
  const floor = getEquipmentFloorKg(entry)
  const ceiling = Math.round((workingKg - plateStepKg(mode, workingKg, true)) * 100) / 100
  const steps = ceiling < floor
    ? sets.map(s => ({ ...s }))
    : sets.map(s => ({ ...s, kg: Math.min(roundToPlate(Math.max((workingKg * (s.percent as number)) / 100, floor), mode), ceiling) }))
  return climbingSteps(steps as (T & { kg: number })[], workingKg).map((s, i) => ({ ...s, setNumber: i + 1 }))
}

/**
 * SET 1'S WEIGHT AS HE HAS SAID IT (30 Nov 2026, the lead's review M5): logged, else typed (held or drafted). Never the
 * printed number. Null until he has said one. SetGrid and the watch (watch-ramp.ts) both read it here, so the watch's
 * build-up is the one the phone will save (1 Dec 2026, the lead's review M1).
 */
export function set1SaidKg(logged: { weight_kg: unknown; is_bodyweight?: boolean | null } | undefined, held: { weight?: string; isBodyweight?: boolean } | undefined): number | null {
  if (logged) return !logged.is_bodyweight && Number(logged.weight_kg) > 0 ? Number(logged.weight_kg) : null
  const typed = parseFloat(held?.weight ?? '')
  return !held?.isBodyweight && Number.isFinite(typed) && typed > 0 ? typed : null
}

/** The build-up the phone draws: worked out again toward the weight he said for Set 1 (rampToward), else the printed one. */
export function liveRamp<T extends { setNumber: number; kg?: number; reps: number; percent?: number }>(
  sets: T[] | undefined, saidKg: number | null, printedKg: number | null | undefined, exerciseName: string,
): T[] | undefined {
  return saidKg != null && saidKg !== printedKg ? (rampToward(sets, saidKg, exerciseName) ?? sets) : sets
}

/** The warm-up rows' numbers the phone draws: the live ladder's, any logged, any he added; in order, once each. */
export const warmupRowNumbersOf = (prescribed: readonly number[], logged: readonly number[], extra: readonly number[]): number[] =>
  Array.from(new Set([...prescribed, ...logged, ...extra])).sort((a, b) => a - b)

/**
 * A WARM-UP TICK AT OR OVER SET 1'S WEIGHT IS REFUSED (30 Nov 2026; narrowed by the lead's review M5): only against a
 * set 1 weight he has TYPED or LOGGED (never the printed number, which a heavier lifter warms up past), never in the
 * testing week (its set 1 is a deliberately light probe), never on bodyweight. At that weight it is a working set
 * (CSCS), and a build-up row would hide it from every count.
 */
export function warmupTickRefused(t: { warm: boolean; isBodyweight: boolean; kg: number; set1SaidKg: number | null; testingWeek: boolean }): boolean {
  return t.warm && !t.isBodyweight && !t.testingWeek && t.set1SaidKg != null && t.kg >= t.set1SaidKg
}

/**
 * A BUILD-UP SET EARNS ITS ROW ONLY IF IT IS A STEP (18 Nov 2026, phone walk; CSCS).
 *
 * The ladder is percentages of the working weight, floored at the lightest thing the implement goes to. On a light
 * lift two steps round to the same weight: a 37.5 kg Front Squat was given "20 kg x 10, 20 kg x 5, 27.5 x 3, 32.5 x 2",
 * and a beginner squatting the empty bar was given two "warm-up" sets with the same empty bar before three working sets
 * with it. A specific warm-up is progressively heavier sets of the lift: a set at the weight just done, or at the
 * working weight itself, prepares nothing and costs time. Kept: each step lighter than the working weight and heavier
 * than the one before it (the first of two equal steps, which is the one with more reps). None left means no build-up.
 */
export function climbingSteps<T extends { kg: number }>(steps: T[], workingKg: number): T[] {
  const kept: T[] = []
  for (const s of steps) {
    if (s.kg >= workingKg) continue
    if (kept.length > 0 && s.kg <= kept[kept.length - 1].kg) continue
    kept.push(s)
  }
  return kept
}

// ---------------------------------------------------------------------------
// Superset grouping (§3.4) — partitions a day's exercise list into singles
// and fused superset groups, preserving each member's ORIGINAL array index.
// mesocycle-edit's swapExerciseInMesocycle addresses exercises positionally
// (currentWeekNumber, dayName, exIndex) — grouping must never lose that.
// ---------------------------------------------------------------------------

export type ExerciseGroup =
  | { kind: 'single'; ex: Exercise; exIndex: number }
  | { kind: 'superset'; label: string; members: { ex: Exercise; exIndex: number }[] }

export function groupExercises(exercises: Exercise[]): ExerciseGroup[] {
  const groups: ExerciseGroup[] = []
  const consumed = new Set<number>()

  exercises.forEach((ex, exIndex) => {
    if (consumed.has(exIndex)) return

    if (!ex.superset_label) {
      groups.push({ kind: 'single', ex, exIndex })
      consumed.add(exIndex)
      return
    }

    // superset_label is 'A1'/'A2'-shaped (exercise-plan.ts) — the leading
    // letter identifies the pair; the trailing digit orders them.
    const letter = ex.superset_label[0]
    const members: { ex: Exercise; exIndex: number }[] = []
    exercises.forEach((candidate, candidateIndex) => {
      if (consumed.has(candidateIndex)) return
      if (candidate.superset_label?.[0] === letter) {
        members.push({ ex: candidate, exIndex: candidateIndex })
        consumed.add(candidateIndex)
      }
    })
    members.sort((a, b) => (a.ex.superset_label ?? '').localeCompare(b.ex.superset_label ?? ''))

    if (members.length >= 2) {
      groups.push({ kind: 'superset', label: letter, members })
    } else if (members.length === 1) {
      // An orphaned single-member label — clearOrphanedSupersetLabels
      // (mesocycle-edit.ts) normally strips this after a swap breaks a
      // pair, but render defensively as a single rather than a one-member
      // "superset" if it's ever seen mid-transition.
      groups.push({ kind: 'single', ex: members[0].ex, exIndex: members[0].exIndex })
    }
  })

  return groups
}

// ---------------------------------------------------------------------------
// THE DAY'S ANCHOR — which exercise is "the main lift" when nothing is tier-1.
//
// 96 of 256 generated days contain no tier_1_primary exercise at all, and the
// split is not subtle: full_gym 0, home_gym 0, minimalist 48 of 64, bodyweight
// 48 of 64. The cause is arithmetic in the catalogue — only 8 of 145 entries
// are tier1_compound and SIX OF THE EIGHT NEED A BARBELL. Without one, the
// only tier-1s reachable are Pull-Ups and Chin-Ups, so a home trainee's pull
// day has a main lift and every squat, press and hinge day has none.
//
// That is behaviour, not decoration: MAIN_LIFT_REST_FLOOR_SECONDS keys on
// tier1_compound, so on those days nothing receives the 60-second floor. The
// round that shipped the floor was called "the day's hardest lift keeps its
// rest"; on 37.5% of days there was nothing for the rule to point at.
//
// ONE DEFINITION, TWO CONSUMERS. The engine needs it to floor the rest; the
// screens need it to print MAIN LIFT. Both read this. It lives here because
// session-derive already owns groupExercises and already imports exercise-db,
// and the engine imports nothing from here — the dependency runs one way.
// ---------------------------------------------------------------------------

/** tier1 beats tier2 beats tier3. Primers and anything unrecognised score 0. */
const ANCHOR_RANK: Record<string, number> = {
  tier1_compound: 3,
  tier2_compound: 2,
  tier3_isolation: 1,
}

/**
 * How "main lift"-ish a movement is, from its mechanics tier alone.
 *
 * Exported because the ENGINE has to rank the same way while it is still
 * holding ExerciseEntry objects (stageTimeCap works on entries, before a day
 * of Exercise rows exists), and the screens rank Exercise rows. Two rankings
 * that agree by coincidence is how the "Main lift" label and the 60-second
 * rest floor would end up on different exercises.
 */
export function anchorRank(mechanicsTier: string | undefined): number {
  return ANCHOR_RANK[String(mechanicsTier)] ?? 0
}

/**
 * The full ordering the anchor is chosen on: tier first, then difficulty
 * within it.
 *
 * Tier is multiplied by 10 so it always dominates — a tier-2 movement can
 * never outrank a tier-1 however hard it is, because tier still decides sets,
 * reps and rest and the anchor must not disagree with the prescription. The
 * bump only orders movements the catalogue currently calls equal, which is
 * the entire defect: Pistol Squat Progression and Air Squat are both
 * tier2_compound, so the anchor used to break that tie on list position.
 */
export function anchorScore(mechanicsTier: string | undefined, name: string): number {
  const rank = anchorRank(mechanicsTier)
  return rank === 0 ? 0 : rank * 10 + anchorDifficultyBump(name)
}

/**
 * The day's hardest STANDALONE movement, or undefined when the day already
 * has a real tier-1 (the existing path owns those and promotion must not
 * touch them) or when nothing qualifies.
 *
 * SUPERSET MEMBERS ARE EXCLUDED, and this is the load-bearing exclusion. A
 * promoted anchor earns a 60-second rest floor; a superset prints "alternate
 * — no rest between" directly underneath it. Promoting a paired movement
 * would have the app contradict itself inside one card. 128 of the days
 * measured had their hardest movement inside a superset, and every one of
 * them keeps no main lift rather than getting a contradictory one — the
 * conservative direction on purpose.
 *
 * Cardio and finishers are excluded because they are not the session's work,
 * and primers because a warm-up movement is never the point of the day.
 */
/**
 * Whether a catalogue movement can be a day's main lift: counted in reps, never timed or carried, and NEVER A REHAB
 * DRILL (15 Nov 2026, CSCS; Marcus, after knee surgery, had "Step-Down (Eccentric)" labelled MAIN LIFT once his knee
 * flag had removed the loaded leg work). A movement tagged as indicated for a joint is the physio-style work for that
 * joint: done for control, not progressed by load, and not the point of the day. No main lift beats a wrong one.
 */
export function canAnchor(entry: { prescription_type?: string; indicated_joints?: readonly string[] }): boolean {
  if ((entry.indicated_joints?.length ?? 0) > 0) return false
  return (entry.prescription_type ?? 'reps') === 'reps'
}

export function dayAnchorExercise(exercises: Exercise[]): Exercise | undefined {
  // A day with a genuine tier-1 needs no promotion — say so by returning
  // undefined rather than handing back the tier-1 itself, so a caller can
  // never confuse "promoted" with "was always the main lift".
  if (exercises.some(ex => getExerciseEntry(ex.name)?.mechanics_tier === 'tier1_compound')) return undefined

  let best: Exercise | undefined
  let bestRank = 0
  for (const group of groupExercises(exercises)) {
    if (group.kind !== 'single') continue
    const ex = group.ex
    const entry = getExerciseEntry(ex.name)
    if (!entry || entry.mechanics_tier === 'primer') continue
    if (ex.prescription_type === 'steady_state' || ex.tier === 'tier_4_finisher') continue
    // NEVER A HOLD, A CARRY OR AN INTERVAL (runs 3-4, M38, decided as a CSCS
    // coach): swapping a main lift away left a plank or a wall sit as the
    // best-ranked thing on the day, labelled MAIN LIFT. The main lift is the
    // movement progressed by load and reps; no main lift is better than a
    // wrong one. The engine's rest floor uses canAnchor too.
    if (!canAnchor(entry)) continue
    // NEVER TRUNK WORK OR A CARRY (25 Nov 2026, CSCS, mine): a "Conditioning & Core" day had a Russian Twist or a cable
    // woodchop labelled MAIN LIFT, given the main-lift rest floor, and rotated away at the next block, because the
    // block rotation (classifyRotationTiers) never counted core or carry work as a main lift. The two now agree: trunk
    // work is not the day's progressed lift, and such a day has no main lift. measure:main-lift-kept.
    if (entry.movement_pattern === 'core' || entry.movement_pattern === 'carry') continue
    // Tier THEN difficulty. Before this carried the difficulty half, a day
    // holding both a Pistol Squat and an Air Squat picked whichever the
    // generator happened to list first — they are the same tier, and the
    // catalogue has no other way to tell them apart.
    const rank = anchorScore(entry.mechanics_tier, ex.name)
    // Strictly greater: genuine ties still go to the earlier exercise, which
    // is the order the generator already put them in.
    if (rank > bestRank) { bestRank = rank; best = ex }
  }
  return best
}

/**
 * Which GROUP index carries the "Main lift" label — the real tier-1 if the
 * day has one, otherwise the promoted anchor. -1 when neither exists.
 *
 * Shared because TodayPanel and PeekPanel each had their own copy of the
 * tier-1 findIndex. That duplication is exactly the shape that let the
 * superset chrome drift between those two screens until a screenshot caught
 * it; one definition means the promotion cannot land on one screen only.
 */
/**
 * WHAT IS PRESCRIBED, as the row says it: "3 × 8", "6 × 45s", and one steady block as minutes ("20 min", never
 * "1 × 1200s": QA walk, 10 Nov 2026).
 */
export function prescribedDose(ex: { sets: number; reps: string; prescription_type?: string }): string {
  if (ex.prescription_type === 'steady_state' && ex.sets === 1) {
    const m = /^(\d+)\s*s$/.exec(String(ex.reps).trim())
    if (m && Number(m[1]) >= 60 && Number(m[1]) % 60 === 0) return `${Number(m[1]) / 60} min`
  }
  return `${ex.sets} × ${ex.reps}`
}

/**
 * A DAY OF CONDITIONING: its work is intervals and steady efforts, with no strength lift (no tier-1 or tier-2 work).
 * A "Cardio" day chosen for today is one (QA walk, 10 Nov 2026: its trunk work was labelled MAIN LIFT and every
 * interval block FINISHER). On such a day nothing is the main lift and its blocks are the conditioning itself, not a
 * finisher after it.
 */
export function isConditioningDay(exercises: Exercise[]): boolean {
  const work = exercises.filter(ex => ex.tier !== 'tier_0_primer')
  if (!work.some(ex => ex.tier === 'tier_4_finisher')) return false
  return !work.some(ex => ex.tier === 'tier_1_primary' || ex.tier === 'tier_2_secondary')
}

export function mainLiftGroupIndex(groups: ExerciseGroup[], exercises: Exercise[]): number {
  if (isConditioningDay(exercises)) return -1
  const real = groups.findIndex(g => g.kind === 'single' && g.ex.tier === 'tier_1_primary')
  if (real !== -1) return real
  const anchor = dayAnchorExercise(exercises)
  if (!anchor) return -1
  return groups.findIndex(g => g.kind === 'single' && g.ex === anchor)
}

// ---------------------------------------------------------------------------
// Calibration cue anchor (§1.6.4) — resolves to exactly one exercise row per
// calibration-week day, with a three-step fallback so a known_weight or
// all-bodyweight day still gets the instruction instead of it silently
// disappearing.
// ---------------------------------------------------------------------------

export function resolveCalibrationAnchorIndex(exercises: Exercise[]): number | null {
  if (exercises.length === 0) return null
  const estimateIdx = exercises.findIndex(
    ex => ex.suggested_load_kg != null && isUnverifiedLoadSource(ex.load_source)
  )
  if (estimateIdx !== -1) return estimateIdx
  const anyLoadedIdx = exercises.findIndex(ex => ex.suggested_load_kg != null)
  if (anyLoadedIdx !== -1) return anyLoadedIdx
  return 0
}

// ---------------------------------------------------------------------------
// Set-row numbering (§3.3) — never renumber. The rendered row list is the
// prescribed baseline plus whatever has actually been logged or explicitly
// added, minus anything explicitly removed. `removedSetNumbers` is not
// populated by anything in P2 (the inline today-view grid has no "Remove
// this set" affordance yet — that lands with P3's active mode); the
// parameter exists now so the function's contract already matches what P3
// needs, rather than changing shape later.
// ---------------------------------------------------------------------------

export function computeSetRowNumbers(
  prescribedSets: number,
  loggedSetNumbers: number[],
  extraSetNumbers: number[],
  removedSetNumbers: number[] = [],
): number[] {
  const removed = new Set(removedSetNumbers)
  const rows = new Set<number>()
  for (let i = 1; i <= prescribedSets; i++) {
    if (!removed.has(i)) rows.add(i)
  }
  for (const n of loggedSetNumbers) {
    if (!removed.has(n)) rows.add(n)
  }
  for (const n of extraSetNumbers) {
    if (!removed.has(n)) rows.add(n)
  }
  return Array.from(rows).sort((a, b) => a - b)
}

/**
 * The next number `+ Add set` appends — always past the highest number
 * EVER used for this exercise today, including removed ones, so a removed
 * set's number is never reissued to a different set (the store's
 * natural-key upsert would silently merge them).
 */
export function nextExtraSetNumber(
  prescribedSets: number,
  loggedSetNumbers: number[],
  extraSetNumbers: number[],
): number {
  const everUsed = [
    ...Array.from({ length: prescribedSets }, (_, i) => i + 1),
    ...loggedSetNumbers,
    ...extraSetNumbers,
  ]
  return (everUsed.length > 0 ? Math.max(...everUsed) : prescribedSets) + 1
}

// ---------------------------------------------------------------------------
// Off-plan work union (§1.7 H) — the union of user-declared names and
// detected off-plan logs (chat-logged, swapped-away work). Detected entries
// have no remove affordance; declared entries with zero logged sets can be
// removed by the caller.
// ---------------------------------------------------------------------------

export interface OffPlanWorkItem {
  exerciseId: string
  name: string
  source: 'declared' | 'logged'
}

export function computeOffPlanWork(
  declaredNames: string[],
  logs: ExerciseSetLog[],
  plannedIds: Set<string>,
  getExerciseId: (name: string) => string,
): OffPlanWorkItem[] {
  const byId = new Map<string, OffPlanWorkItem>()
  for (const name of declaredNames) {
    const id = getExerciseId(name)
    byId.set(id, { exerciseId: id, name, source: 'declared' })
  }
  for (const log of logs) {
    // A BUILD-UP IS NOT "ADDITIONAL WORK". Its sibling at the bottom of this
    // file has skipped warm-ups since it was written; this loop never did,
    // because until 17 Sep 2026 no warm-up row could exist. Without it, a
    // build-up logged against an exercise that was later swapped out raises an
    // "Additional work" card for a lift nobody did a working set of.
    if (log.is_warmup || log.circuit || log.own) continue // a circuit's sets show with its score, his own workout's in it
    const id = log.exercise_id ?? getExerciseId(log.exercise_name)
    if (plannedIds.has(id)) continue
    if (!byId.has(id)) byId.set(id, { exerciseId: id, name: log.exercise_name, source: 'logged' })
  }
  return Array.from(byId.values())
}

// ---------------------------------------------------------------------------
// Completed-set summary text (moved from ExerciseRow.tsx, unchanged) — Part
// 3's exercise-history view needs the identical "30kg × 11, 11, 10"
// formatting for a past session's sets; duplicating it there would be
// exactly the forked-logic pattern this file exists to prevent.
// ---------------------------------------------------------------------------

/** "30kg × 11, 11, 10" for a flat-weight exercise; groups consecutive
 * same-weight sets (ramps) into "25kg × 12 · 30kg × 8"-style segments;
 * "Bodyweight × 11, 11, 10" when nothing was loaded. Accepts anything
 * structurally shaped like the fields it reads, so a history-view row that
 * isn't a full ExerciseSetLog can still be formatted without a cast. */
export function formatCompletedSummary(
  sets: { set_number: number; weight_kg: number; reps_completed: number; is_bodyweight: boolean; unit?: 'reps' | 'seconds' | 'meters' | null; added_load_kg?: number | null; exercise_name?: string }[],
  /** The lift, for its unit ("per hand"), where the rows do not name it themselves. */
  exerciseName?: string,
): string {
  const ordered = [...sets].sort((a, b) => a.set_number - b.set_number)
  // A HOLD'S SECONDS AND A CARRY'S METRES CARRY THEIR UNIT (QA walk Q3, 11 Dec 2026): the set row stores both in the
  // reps box, and Session history read a 30-second Side Plank as "30, 30, 30" and a 40 m carry as "24kg×40". A number
  // never reaches a screen without its unit.
  const amount = (s: (typeof ordered)[number]) => s.unit === 'seconds' ? `${s.reps_completed}s` : s.unit === 'meters' ? `${s.reps_completed} m` : `${s.reps_completed}`
  // THE BELT IS SAID (22 Dec 2026): a set at +10 kg read "Bodyweight × 9", so months of added weight looked like none.
  const beltOf = (s: (typeof ordered)[number]) => (s.is_bodyweight && Number(s.added_load_kg ?? 0) > 0 ? Number(s.added_load_kg) : 0)
  const loadOf = (s: (typeof ordered)[number]) => beltOf(s) > 0 ? `Bodyweight +${beltOf(s)}kg`
    : s.is_bodyweight ? 'Bodyweight' : kgWords(s.exercise_name ?? exerciseName, s.weight_kg)
  const groups: { load: string; amounts: string[] }[] = []
  for (const s of ordered) {
    const last = groups[groups.length - 1]
    if (last && last.load === loadOf(s)) last.amounts.push(amount(s))
    else groups.push({ load: loadOf(s), amounts: [amount(s)] })
  }
  return groups.map(g => `${g.load} × ${g.amounts.join(', ')}`).join(' · ')
}

/**
 * WHAT WAS DONE ON A DAY, exercise by exercise, in the order it was done —
 * for a past day opened from the week strip (run 5, M47), which showed only
 * what the plan had. Working sets only: build-ups and drops are not "what you
 * did" in the sense the plan's sets are, and every count in the app leaves
 * them out the same way.
 */
export function whatYouDid(logs: ExerciseSetLog[]): { name: string; line: string }[] {
  const byName = new Map<string, ExerciseSetLog[]>()
  const ordered = [...logs]
    .filter(l => !l.is_warmup && !l.circuit && !((l.drop_index ?? 0) > 0))
    .sort((a, b) => String(a.completed_at ?? '').localeCompare(String(b.completed_at ?? '')))
  for (const l of ordered) {
    if (!byName.has(l.exercise_name)) byName.set(l.exercise_name, [])
    byName.get(l.exercise_name)!.push(l)
  }
  return [...byName.entries()].map(([name, sets]) => ({ name, line: formatCompletedSummary(sets) }))
}

// ---------------------------------------------------------------------------
// Session summary (Part 1: explicit start/finish) — duration/volume/
// sets-vs-prescribed for one finished session. Pure: takes the day's planned
// exercises and the raw logs, no store/Supabase reads.
// ---------------------------------------------------------------------------

export interface SessionExerciseSummary {
  exerciseId: string
  exerciseName: string
  setsCompleted: number
  setsPrescribed: number
  volumeKg: number
}

export interface SessionSummary {
  /** TRAINING TIME in whole minutes — see trainingMinutes. Not the time the screen was open. */
  durationMinutes: number
  totalVolumeKg: number
  /** PLANNED sets done — never more than setsPrescribed. */
  setsCompleted: number
  setsPrescribed: number
  /** Sets beyond the plan: extra rows on a planned exercise, and anything off-plan. */
  extraSets: number
  exercises: SessionExerciseSummary[]
  /**
   * The day's movement prep he did not finish (his report 27 Nov 2026: "I didn't log Prone Y-T Raises but the app said
   * I logged 14/14 sets"). Prep is never a working set (7 Nov 2026), so it stays out of the fraction; the card names it
   * instead, so a full fraction never reads as everything done. Absent on a card saved before this.
   */
  prepNotLogged?: string[]
}

/**
 * VOLUME IS THE LOAD MOVED — decided as a CSCS, 9 Oct 2026 (L15).
 *
 * Volume load is sets x reps x the load lifted. The app asks for a dumbbell
 * pair "per hand" (Ashley's wording, and the right thing to type), and volume
 * multiplied that typed number by the reps — so 30 kg in each hand counted as
 * 30, and a dumbbell day read as half the work of a barbell day doing the
 * same job. Her ruling settled what the number is CALLED; it said nothing
 * about volume, and the engine already doubles a per-hand load back wherever
 * it compares total work (load-prescription's estimateEffectiveTotalKg).
 *
 * Doubled only where two implements really move together (the catalogue's
 * per-hand lifts). One side at a time is counted as logged. A name the
 * catalogue does not know is counted as logged too — never doubled on a guess.
 *
 * NOT for personal bests or progression: those compare a hand with a hand.
 */
export function setVolumeKg(log: Pick<ExerciseSetLog, 'exercise_name' | 'weight_kg' | 'reps_completed'>): number {
  const entry = getExerciseEntry(log.exercise_name)
  // A CARRY'S METRES AND A HOLD'S SECONDS ARE NOT REPS (QA walk, 11 Dec 2026, CSCS): the set row stores a carry's
  // distance and a hold's time in reps_completed, so a 24 kg Suitcase Carry for 40 m twice added 1,920 kg to the
  // session's volume. Volume load is reps x load; work prescribed by distance or time has no reps and adds nothing.
  if (entry != null && entry.prescription_type !== 'reps') return 0
  const both = entry != null && labelModeForEntry(entry) === 'per_hand'
  return Number(log.weight_kg) * log.reps_completed * (both ? 2 : 1)
}

/** No single gap in a session counts for more than this toward its training time. */
export const TRAINING_GAP_CAP_MS = 10 * 60 * 1000

/**
 * A SUMMARY SAVED AT FINISH, WITH ITS SETS READ AGAIN AS THEY STAND NOW (the Exercise walk, 19 Nov 2026).
 *
 * His ruling of 8 Nov 2026, "Add to it": a set logged after Finish is added to the finished day, and its count goes up
 * everywhere. The summary was the one place that did not follow: it is a card saved at the moment of finishing, so
 * after one more set the day's bar read "2 of 18" beside a summary still saying "1/18 planned sets". Every count and
 * the volume are worked out again from the sets as they are; the TIME stays the time of the session he finished,
 * because a set added an hour later did not make the session an hour longer.
 */
export function summaryAsItStands(
  saved: SessionSummary,
  logs: ExerciseSetLog[],
  plannedExercises: { id?: string; name: string; sets: number }[],
  prep: { id?: string; name: string; sets?: number }[] = [],
): SessionSummary {
  return { ...computeSessionSummary(logs, plannedExercises, '', '', prep), durationMinutes: saved.durationMinutes }
}

/**
 * HOW LONG A SESSION WAS — training time, decided as a CSCS, 9 Oct 2026 (L29).
 *
 * It was the wall clock from start to the Finish tap, so the tester's session
 * read 80 minutes with a ten-minute connection outage and a wander round the
 * app inside it, and finishing next morning would have made it a day long.
 *
 * THE RULE: from the session's start (the Start tap, or the first set when
 * there was none) to its LAST SET, adding up the gaps between one logged set
 * and the next — and no single gap counts for more than ten minutes. The
 * longest rest the plan prescribes is five; a set and a change of kit on top
 * of that fits inside ten. Longer than that is an interruption, not training.
 * Time after the last set (the cool-down, the cardio, forgetting to tap
 * Finish) is not lifting time; cardio has its own line.
 *
 * At least one minute once a set exists. With no set times at all — a session
 * the app has no timestamps for — it is the clock, start to finish, as it
 * always was. Earlier durations are not comparable with these.
 */
export function trainingMinutes(startedAtIso: string, setTimesIso: (string | null | undefined)[], finishedAtIso: string): number {
  const start = new Date(startedAtIso).getTime()
  const times = setTimesIso
    .map(t => (t ? new Date(t).getTime() : NaN))
    .filter(t => !isNaN(t))
    .sort((a, b) => a - b)
  if (times.length === 0) {
    return Math.max(0, Math.round((new Date(finishedAtIso).getTime() - start) / 60000))
  }
  let total = 0
  let previous = Math.min(start, times[0])
  for (const t of times) {
    total += Math.min(Math.max(0, t - previous), TRAINING_GAP_CAP_MS)
    previous = Math.max(previous, t)
  }
  return Math.max(1, Math.round(total / 60000))
}

/**
 * HOW LONG A COMPLETED SESSION RAN, AS FAR AS ANYONE KNOWS — run 5 of the live
 * test, 11 Oct 2026 (M46). History said "45m" for a session that had never
 * been timed: the column is created at 45 and three finish paths (the "I did
 * it" sheet, a retried close, an older close) wrote nothing over it.
 *
 * A stored figure that is not the placeholder is what a finish measured, and
 * stands. Otherwise the time comes from the sets, by the same training-time
 * rule the finish card uses (trainingMinutes) — but only when there is a span
 * to measure: two distinct moments among the start and the set times. Sets
 * typed in afterwards for a past day all carry one stamp, and their length is
 * unknown, which is null here and "time not recorded" on screen, never a
 * number the app made up.
 */
export function honestSessionMinutes(
  stored: number | null | undefined,
  startedAtIso: string | null | undefined,
  finishedAtIso: string | null | undefined,
  setTimesIso: (string | null | undefined)[],
): number | null {
  if (typeof stored === 'number' && stored > 0 && stored !== SESSION_ROW_DEFAULT_MINUTES) return stored
  const times = setTimesIso.map(t => (t ? new Date(t).getTime() : NaN)).filter(t => !isNaN(t)).sort((a, b) => a - b)
  if (times.length === 0) return null
  const start = startedAtIso ? new Date(startedAtIso).getTime() : NaN
  // A start AFTER the first set is a row made later (a past day logged now) and says nothing.
  const usableStart = !isNaN(start) && start <= times[0] ? start : null
  const moments = new Set([...(usableStart != null ? [usableStart] : []), ...times])
  if (moments.size < 2) return null
  const startIso = new Date(usableStart ?? times[0]).toISOString()
  const endIso = finishedAtIso ?? new Date(times[times.length - 1]).toISOString()
  return trainingMinutes(startIso, times.map(t => new Date(t).toISOString()), endIso)
}

/**
 * HOW MUCH OF THE PLAN IS DONE — for the question asked before finishing.
 * A set beyond what an exercise prescribes, or on an exercise that was never
 * planned, is not a planned set done: four sets of one lift do not stand in
 * for two missing on another.
 */
export function plannedSetProgress(
  logs: ExerciseSetLog[],
  plannedExercises: { id?: string; name: string; sets: number }[],
): { done: number; planned: number; remaining: number } {
  let done = 0
  let planned = 0
  for (const ex of plannedExercises) {
    planned += ex.sets
    done += Math.min(ex.sets, filterLoggableSets(logs, ex.id ?? ex.name, ex.name).length)
  }
  return { done, planned, remaining: Math.max(0, planned - done) }
}

/**
 * Duration, volume and sets for one finished session. Pure.
 *
 * THE FRACTION IS PLANNED OVER PLANNED (L29). It folded off-plan work into
 * the top half only — "so the totals still count it honestly" — which made
 * "7/9" out of seven planned sets and... eight, with one added: the 9 left the
 * added exercise out and the 7 did not. Planned sets done over planned sets,
 * and everything beyond the plan in `extraSets`, beside it.
 *
 * Volume is setVolumeKg, summed; a bodyweight set (weight 0) contributes 0.
 * Duration is trainingMinutes over every logged set's own time, build-ups
 * included — warming up is training.
 */
export function computeSessionSummary(
  dayLogs: ExerciseSetLog[],
  plannedExercises: { id?: string; name: string; sets: number }[],
  startedAtIso: string,
  finishedAtIso: string,
  /**
   * The day's movement prep: on the plan but not working sets, so its ticks are neither planned sets done nor
   * "+1 extra" (whole-app QA walk, 7 Nov 2026: a ticked Arm Circles set read "0/15 planned sets +1 extra").
   */
  prep: { id?: string; name: string; sets?: number }[] = [],
): SessionSummary {
  // A circuit is its own workout, and so is one of his own: none of its sets, volume or time is this session's
  // (filterLoggableSets's rule).
  const logs = dayLogs.filter(l => !l.circuit && !l.own)
  const exercises: SessionExerciseSummary[] = []
  const accountedIds = new Set<string>()
  const isPrep = (log: ExerciseSetLog) => prep.some(p =>
    log.exercise_id ? log.exercise_id === (p.id ?? p.name) : log.exercise_name === p.name)

  for (const planned of plannedExercises) {
    const exerciseId = planned.id ?? planned.name
    const loggedSets = filterLoggableSets(logs, exerciseId, planned.name)
    accountedIds.add(exerciseId)
    if (loggedSets.length === 0 && planned.sets === 0) continue
    exercises.push({
      exerciseId,
      exerciseName: planned.name,
      setsCompleted: loggedSets.length,
      setsPrescribed: planned.sets,
      volumeKg: loggedSets.reduce((sum, s) => sum + setVolumeKg(s), 0),
    })
  }

  // A LOG BELONGS TO THE PLAN BY THE SAME TEST THAT COUNTED IT ABOVE. This
  // compared `exercise_id ?? exercise_name` with the planned ids, so a row
  // with no id (older rows, and anything matched by name) was counted under
  // its planned exercise AND again as off-plan work — invisible while extras
  // were folded into one total, and "20/20 planned · +19 extra" once they
  // were shown beside it. Found by the browser driver.
  const onPlan = (log: ExerciseSetLog) => plannedExercises.some(p =>
    log.exercise_id ? log.exercise_id === (p.id ?? p.name) : log.exercise_name === p.name)
  const extraByExercise = new Map<string, ExerciseSetLog[]>()
  for (const log of logs) {
    if (log.is_warmup) continue
    const id = log.exercise_id ?? log.exercise_name
    if (accountedIds.has(id) || onPlan(log) || isPrep(log)) continue
    const list = extraByExercise.get(id) ?? []
    list.push(log)
    extraByExercise.set(id, list)
  }
  for (const [exerciseId, extraLogs] of extraByExercise) {
    exercises.push({
      exerciseId,
      exerciseName: extraLogs[0].exercise_name,
      setsCompleted: extraLogs.length,
      setsPrescribed: 0,
      volumeKg: extraLogs.reduce((sum, s) => sum + setVolumeKg(s), 0),
    })
  }

  return {
    durationMinutes: trainingMinutes(startedAtIso, logs.map(l => l.completed_at), finishedAtIso),
    totalVolumeKg: exercises.reduce((sum, e) => sum + e.volumeKg, 0),
    setsCompleted: exercises.reduce((sum, e) => sum + Math.min(e.setsCompleted, e.setsPrescribed), 0),
    setsPrescribed: exercises.reduce((sum, e) => sum + e.setsPrescribed, 0),
    extraSets: exercises.reduce((sum, e) => sum + Math.max(0, e.setsCompleted - e.setsPrescribed), 0),
    exercises,
    prepNotLogged: prep
      .filter(p => (p.sets ?? 0) > 0 && filterLoggableSets(logs, p.id ?? p.name, p.name).length < (p.sets ?? 0))
      .map(p => p.name),
  }
}
