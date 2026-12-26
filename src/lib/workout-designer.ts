// ---------------------------------------------------------------------------
// ANY WORKOUT FROM THE CHAT, DESIGNED BY THE APP (his request 18 Dec 2026, "The chat should be able to generate all
// kinds of workouts ... Shouldn't just be gym exercises"; docs/plans/workout-designer.md).
//
// ONE designer. The coach sends the constraints (his kit for this workout, his minutes, the shape he asked for) and the
// app chooses the moves; a list from the model is used only when HE named the exercises. The no-kit home workout
// (no-kit-session.ts) is its kit-is-nothing, shape-is-strength case.
//
// CSCS basis (the lead's calls, recorded in BACKLOG 18 Dec 2026):
//   - KIT HE STATES IS A HARD FILTER, FOR THIS WORKOUT ONLY: a move goes in only when everything it needs is in his
//     list (or it needs nothing). A weight he states ("10 kg dumbbells") is fixed: no number past it is ever printed,
//     and the card says to add a rep or two when the sets feel easy (nothing slows a lift the plan does not). Never written to Profile's kit list.
//   - MINUTES ARE A CEILING, the warm-up inside them: the card's "About N minutes" is worked out from the design and is
//     never over what he said. Under 15 minutes is designed, never rounded up: a 3-minute warm-up and a short block.
//   - A CIRCUIT is built from stations: 40 s work / 20 s rest at novice and up, 30 / 30 for a beginner or under the
//     health caution, straight through on the round timer, as many rounds as fit after a 5-minute warm-up, and the stations placed
//     so no two in a row load the same area (legs, upper body, cardio, trunk). A machine he names is a station at an
//     effort word, never a heart rate.
//   - EVERY MOVE PASSES THE HARD STOPS (designerStop): his injuries, a running ease-off, the pregnancy rules, his
//     never-again list (swapHardStop); from 65 no jump with a real landing; an injury the app cannot place ("Other") or
//     a list it could not read takes the cautious reading, no impact; the health caution (a condition, or a list not
//     read) caps effort at RPE 7 with no max-effort finisher. A blocked move takes the next on its list.
// Pure: the caller hands in his level, the day it stands in for, the kit allowance and the stop.
// ---------------------------------------------------------------------------
import { getExerciseEntry, type ExerciseEntry } from './exercise-db'
import type { OwnWorkoutItemArg } from './own-workout-offer'
import { designNoKitSession, type Level, type NoKitSession } from './no-kit-session'
import { saysAtHome, saysNoGym, type KitPiece, type KitSaid } from './offer-rules'
import { equipmentTierFor, kitItemsFor, type KitItem } from './kit-list'
import { estimateSlotsSeconds } from './session-duration'
import { healthCautionApplies } from './health-conditions'
import { knownLevelOf } from './training-level'
import { DESIGNER_WORDS as W } from './designer-words'
import type { UserProfile } from './types'

export type DesignFormat = 'strength' | 'circuit' | 'intervals' | 'amrap' | 'emom' | 'fortime'
/** The three scored shapes (circuit scoring, 19 Dec 2026): each ends on a score (circuit-score.ts). */
const SCORED_FORMATS = ['amrap', 'emom', 'fortime'] as const
export type ScoredFormat = typeof SCORED_FORMATS[number]
const isScoredFormat = (f: string | null | undefined): f is ScoredFormat => (SCORED_FORMATS as readonly string[]).includes(f ?? '')

/** The equipment strings each piece he names allows (the catalogue's own words). */
const PIECE_KIT: Record<KitPiece, string[]> = {
  dumbbells: ['dumbbells', 'dumbbell'], kettlebell: ['kettlebell'], bands: ['resistance band'], rope: ['jump rope'],
  barbell: ['barbell', 'EZ bar'], rack: ['squat rack'], bench: ['bench', 'incline bench'], pullup_bar: ['pull-up bar'],
  elliptical: ['elliptical machine'], assault_bike: ['air bike'], treadmill: ['treadmill'], rower: ['rowing machine'], bike: ['stationary bike'],
}
/** What the machines he can name are called as stations. */
const MACHINE: Partial<Record<KitPiece, string>> = {
  elliptical: 'Elliptical', assault_bike: 'Assault Bike', treadmill: 'Treadmill Intervals', rower: 'Rowing Machine', bike: 'Cycling Intervals', rope: 'Jump Rope',
}

/** A kit allowance from the pieces he named: bodyweight always, and each piece's equipment. */
export function kitAllowance(pieces: readonly KitPiece[]): (eq: string) => boolean {
  const ok = new Set<string>(['bodyweight', ...pieces.flatMap(p => PIECE_KIT[p])])
  return eq => ok.has(eq)
}

/** Every move it needs is allowed (or one of its alternatives is, where the catalogue says either will do). */
export function kitFits(entry: ExerciseEntry, allows: (eq: string) => boolean): boolean {
  return entry.equipment_alternatives ? entry.equipment.some(allows) : entry.equipment.every(allows)
}

const LEVEL_RANK: Record<Level, number> = { beginner: 0, novice: 1, intermediate: 2, advanced: 3 }

export { designerStop, designerStopParts, ownWorkoutHardStop } from './designer-stops'
import { designerStop } from './designer-stops'

/** The design's inputs, as the caller resolves them from his words and profile. */
export interface DesignInput {
  planned: { focus: string; exercises: readonly string[] } | null
  /** His minutes (a ceiling); none said, his usual length. */
  minutes: number
  level: Level
  /** The kit for THIS workout: what he named, else his Profile kit. Bodyweight is always allowed. */
  allows: (eq: string) => boolean
  /** The pieces he named (machines and a rope become stations); empty when he named none. */
  pieces: readonly KitPiece[]
  /** A fixed weight he named, per piece. */
  kg: KitSaid['kg']
  format: DesignFormat
  stations?: number | null
  rounds?: number | null
  workSeconds?: number | null
  restSeconds?: number | null
  /** A condition ticked or a health list not read: RPE 7, no max-effort finisher, gentler intervals. */
  caution: boolean
  stop: (entry: ExerciseEntry) => string | null
  /** The most the plan allows for a lift with his kit (plannedWeightCeiling), or null when it cannot be priced. */
  ceilingKg?: (name: string) => number | null
  /** The pieces are his Profile kit at home (H7), not words of his: one the design does not use is never said. */
  piecesFromProfile?: boolean
  /** An AMRAP's or EMOM's minutes, or a For Time cap, as he said them with the format (the block; the warm-up on top). */
  blockMinutes?: number | null
  /** AWAY FROM A GYM AND NO JUMPING ASKED FOR (QUIET_CARDIO): the no-kit cardio stations lead with the ones that never land. */
  quiet?: boolean
}

export interface DesignedCircuit {
  stations: string[]
  rounds: number
  workSeconds: number
  restSeconds: number
  /** Between rounds. */
  roundRestSeconds: number
  /** AN AMRAP, EMOM OR FOR TIME (circuit scoring): its format, each station's target ("12 reps", "10 kcal"), and its
   *  length: the AMRAP's or EMOM's minutes, or the For Time cap. Absent on a rounds circuit or intervals. */
  scored?: { format: ScoredFormat; targets: string[]; blockMinutes: number }
}

export interface DesignedWorkout extends NoKitSession {
  format: DesignFormat
  circuit: DesignedCircuit | null
  /** Stations or moves left out, each with its reason (a named machine his injuries keep out). */
  leftOut: string[]
}

type Slot = 'push' | 'vpush' | 'pull' | 'squat' | 'hinge' | 'core'
type Area = 'lower' | 'upper' | 'cardio' | 'core'
const AREA: Record<Slot, Area> = { push: 'upper', vpush: 'upper', pull: 'upper', squat: 'lower', hinge: 'lower', core: 'core' }

/** Each slot's moves with kit, the best first; the bodyweight ones close every list, so a move is always found. */
const KIT_MOVES: Record<Slot, string[]> = {
  push: ['Barbell Bench Press', 'Dumbbell Bench Press', 'Dumbbell Floor Press', 'Push-Ups', 'Incline Push-Ups', 'Knee Push-Ups', 'Wall Push-Ups'],
  vpush: ['Overhead Press', 'Dumbbell Shoulder Press', 'Single-Arm Kettlebell Press', 'Band Shoulder Press', 'Pike Push-Ups', 'Pike Push-Ups (Hands Raised)', 'Incline Push-Ups'],
  pull: ['Pull-Ups', 'Barbell Rows', 'Dumbbell Rows', 'Bent-Over Dumbbell Row', 'Single-Arm Kettlebell Row', 'Band Lat Pulldown', 'Kneeling Band Lat Pulldown', 'Towel Row', 'Table Row', 'Prone Y-T Raises'],
  squat: ['Barbell Squats', 'Goblet Squats', 'Dumbbell Front Squat', 'Dumbbell Reverse Lunge', 'Split Squat (Bodyweight)', 'Air Squat', 'Box Squat (Bodyweight)'],
  hinge: ['Romanian Deadlifts', 'Kettlebell Deadlift', 'Dumbbell Hip Thrust', 'Single-Leg Dumbbell RDL', 'Single-Leg Glute Bridge', 'Glute Bridge'],
  core: ['Pallof Press', 'Dumbbell Woodchop', 'Plank', 'Dead Bug', 'Side Plank', 'Bird Dog'],
}
/** Cardio stations with no kit: the low-impact ones close the list, so the impact stops (pregnancy, 65, "Other") leave one. */
const BODY_CARDIO = ['High Knees', 'Mountain Climbers', 'Shadow Boxing', 'Lateral Step Touches', 'Bodyweight Squat Marches', 'Step-Ups (Bodyweight)']
/**
 * THE SAME STATIONS, QUIET FIRST (his live report, 21 Dec 2026, a hotel circuit with High Knees; CSCS, mine). Away from a
 * gym (a hotel room, a flat: someone below, a thin floor over concrete) a no-kit circuit's cardio leads with moves that
 * never leave the floor: shadow boxing, then mountain climbers (no landing; the wrist stop takes them out where it must),
 * step touches and squat marches. The heart rate a 40-second station reaches is set by effort, not by the jump, so the
 * conditioning is the same; what changes is the noise and the landing force on an unknown floor. High Knees and step-ups
 * stay last, for when nothing quieter passes his stops. Jumping he asked for ("jumping", "plyo", "burpees") keeps the order.
 */
const QUIET_CARDIO = ['Shadow Boxing', 'Mountain Climbers', 'Lateral Step Touches', 'Bodyweight Squat Marches', 'High Knees', 'Step-Ups (Bodyweight)']
const bodyCardio = (input: Pick<DesignInput, 'quiet'>) => (input.quiet ? QUIET_CARDIO : BODY_CARDIO)

/** He asked for jumping in his own words: the quiet order does not apply. */
export function asksForJumps(said: string | null | undefined): boolean {
  return /\b(?:jump\w*|plyo\w*|burpees?|skipping|high knees|star jumps?)\b/i.test(String(said ?? ''))
}

/**
 * THE WEIGHT HE HAS FOR THIS MOVE (the lead's review, M2: a goblet squat takes a dumbbell or a kettlebell, and the old
 * reader always said dumbbells, so a stated kettlebell weight skipped the ceiling). The pieces he named that the move can
 * use, each with its stated weight; the first whose weight the plan's ceiling for the move allows (or that has no stated
 * weight) is the one it is done with. `ok` false: every weight he has for it is over the ceiling.
 */
function loadFor(e: ExerciseEntry, input: Pick<DesignInput, 'pieces' | 'kg' | 'ceilingKg'>): { ok: boolean; kg?: number } {
  const usable = (['dumbbells', 'kettlebell'] as const).filter(p => input.pieces.includes(p) && PIECE_KIT[p].some(q => e.equipment.includes(q)))
  if (usable.length === 0) return { ok: true }
  const ceiling = input.ceilingKg ? input.ceilingKg(e.name) : null
  for (const p of usable) {
    const kg = input.kg[p]
    if (kg == null) return { ok: true }
    if (ceiling == null || kg <= ceiling) return { ok: true, kg }
  }
  return { ok: false }
}

/** Does this move use the piece (its equipment is the piece's)? */
const usesPiece = (e: ExerciseEntry, piece: KitPiece) => PIECE_KIT[piece].some(q => e.equipment.includes(q))

/**
 * THE ONE DESIGNER. No kit and no shape is the no-kit home workout as it was (no-kit-session.ts); everything else is
 * designed here from the same rules.
 */
export function designWorkout(input: DesignInput): DesignedWorkout {
  const minutes = Math.max(5, Math.min(120, Math.round(input.minutes)))
  const lvl = input.level
  const allowed = (name: string): ExerciseEntry | null => {
    const e = getExerciseEntry(name)
    if (!e || input.stop(e) || !kitFits(e, input.allows)) return null
    const min = e.capability_requirement?.minExperience as Level | undefined
    if (min && LEVEL_RANK[min] > LEVEL_RANK[lvl]) return null
    // A weight he named is fixed: a lift it is too heavy for (over the plan's own ceiling for it) is passed over.
    if (!loadFor(e, input).ok) return null
    return e
  }
  const noKit = input.pieces.length === 0
  let out: DesignedWorkout
  if (isScoredFormat(input.format)) out = scoredCircuit(input, minutes, allowed, input.format)
  else if (minutes < 15) out = shortBlock(input, minutes, allowed)
  else if (input.format === 'strength' && noKit) {
    const s = designNoKitSession({ planned: input.planned, minutes, level: lvl, quiet: !!input.quiet, stop: e => (input.stop(e) || !kitFits(e, input.allows) ? 'out' : null) })
    // THE APP'S OWN CLOCK (M10): the no-kit design is re-priced on the same rest rules as every designed strength
    // workout and trimmed to his minutes the same way.
    // Its finisher's rest is no-kit-session's own table (20 on 40 off for a beginner, 40 on 20 off advanced, else 30 / 30).
    const offFor = lvl === 'beginner' ? 40 : lvl === 'advanced' ? 20 : 30
    const items = s.items.map(i => (isFinisher(i) && i.rest_seconds == null ? { ...i, rest_seconds: offFor } : i))
    out = withCaution(fitStrength({ ...s, items, format: 'strength', circuit: null, leftOut: [] }, minutes, lvl, null), input.caution, minutes)
  } else if (input.format === 'strength') out = withCaution(strength(input, minutes, allowed), input.caution, minutes)
  else out = circuit(input, minutes, allowed)
  const said = withKitWords(out, input, allowed)
  // UNDER 5 MINUTES IS SAID, never quietly his usual length (the lead's second review, L4).
  return input.minutes < 5 ? { ...said, notes: [W.shortestIsFive(Math.max(1, Math.round(input.minutes))), ...said.notes] } : said
}

/**
 * WHAT HE NAMED AND WHAT IT BECAME (the lead's review, M1 and M3). A weight he named is read back on the card, so a
 * misread is seen before Apply; a piece he named that the design does not use is said, with why, never a bodyweight
 * design under his kit's title; and the fixed-weight line only where a weight is printed.
 */
function withKitWords(w: DesignedWorkout, input: DesignInput, allowed: (n: string) => ExerciseEntry | null): DesignedWorkout {
  const used = (p: KitPiece) => w.items.some(i => { const e = getExerciseEntry(i.exercise ?? i.cardio ?? ''); return !!e && usesPiece(e, p) })
  const notes = w.notes.filter(n => n !== W.fixedWeight)
  const unused: string[] = []
  for (const p of input.piecesFromProfile ? [] : input.pieces) {
    if (MACHINE[p] && p !== 'rope') continue // a machine he named is a station, or already said to be left out
    if (used(p)) continue
    unused.push(W.kitUnused(PIECE_WORD[p], PIECE_PLURAL.has(p), unusedWhy(p, input, allowed)))
  }
  const weighed = w.items.some(i => i.weight_kg != null)
  const read = (['dumbbells', 'kettlebell'] as const).filter(p => input.kg[p] != null).map(p => `${input.kg[p]} kg ${PIECE_PLURAL.has(p) ? PIECE_WORD[p] : PIECE_WORD[p]}`)
  const usedPieces = input.pieces.filter(p => !MACHINE[p] && used(p))
  // HIS KIT'S NAME ONLY FOR THE KIT IN IT: a strength design is named for the pieces it uses.
  const focus = input.planned?.focus?.trim()
  const label = kitLabel(usedPieces)
  const name = w.format === 'strength' && input.pieces.length > 0 ? (focus ? `${focus}, ${label}` : `${cap(label)} workout`) : w.name
  return {
    ...w, name,
    notes: [
      ...(read.length > 0 ? [W.kitRead(read)] : []),
      ...notes,
      ...unused,
      ...(weighed ? [W.fixedWeight] : []),
    ],
  }
}

const PIECE_WORD: Record<KitPiece, string> = {
  dumbbells: 'dumbbells', kettlebell: 'kettlebell', bands: 'bands', rope: 'skipping rope', barbell: 'barbell', rack: 'rack', bench: 'bench', pullup_bar: 'pull-up bar',
  elliptical: 'elliptical', assault_bike: 'assault bike', treadmill: 'treadmill', rower: 'rower', bike: 'bike',
}
const PIECE_PLURAL = new Set<KitPiece>(['dumbbells', 'bands'])

/** Why a piece he named is not in the design, in the app's words. */
function unusedWhy(p: KitPiece, input: DesignInput, allowed: (n: string) => ExerciseEntry | null): string {
  const pool = [...new Set([...Object.values(KIT_MOVES).flat(), ...BODY_CARDIO, ...Object.values(MACHINE)])]
    .map(n => getExerciseEntry(n)).filter((e): e is ExerciseEntry => !!e && usesPiece(e, p))
  const plural = PIECE_PLURAL.has(p)
  if (pool.some(e => kitFits(e, input.allows) && !input.stop(e) && !loadFor(e, input).ok)) {
    const kg = p === 'dumbbells' || p === 'kettlebell' ? input.kg[p] : undefined
    return W.unusedTooHeavy(kg ?? null, plural)
  }
  if (pool.length > 0 && pool.every(e => !kitFits(e, input.allows) || !!input.stop(e) || !allowed(e.name)) && pool.some(e => kitFits(e, input.allows) && !!input.stop(e))) return W.unusedStopped(plural)
  if (pool.length > 0 && pool.every(e => !kitFits(e, input.allows))) return W.unusedNeedsMore(p === 'bench' ? 'weights' : 'a barbell')
  if (pool.some(e => kitFits(e, input.allows) && !input.stop(e) && !allowed(e.name))) return W.unusedLevel(plural)
  return W.unusedNotNeeded(plural)
}

/** Under the health caution: no max-effort finisher, and the effort cap said once. The time is the design's own. */
function withCaution(w: DesignedWorkout, caution: boolean, minutes: number): DesignedWorkout {
  if (!caution) return w
  const finisher = w.items.find(isFinisher)
  const items = finisher ? w.items.filter(i => i !== finisher) : w.items
  void minutes
  return { ...w, items, minutes: Math.round(priceStrength(items)), notes: [...w.notes.filter(n => !finisher || !n.startsWith(`${finisher.exercise}:`)), W.cautionEffort] }
}

const isFinisher = (i: OwnWorkoutItemArg) => !!i.exercise && /^\d+s$/.test(String(i.reps ?? '')) && getExerciseEntry(i.exercise)?.mechanics_tier === 'cardio'

/**
 * THE REST A DESIGNED SET GETS, by the app's own rules (the lead's review, M10: about 1.5 minutes a set was kinder than
 * the plan's own rests). CSCS, the lead's, read off REST_FLOOR_BY_TIER and the style tables: the main lift (the first
 * strength move) rests 2 minutes when it is a loaded compound at 12 reps or fewer; a loaded compound otherwise 75 s; an
 * accessory, a bodyweight move or trunk work 60 s. A timed cardio finisher is its own rounds.
 */
function designedRestSeconds(e: ExerciseEntry | undefined, isMain: boolean, reps: string): number {
  if (!e) return 60
  const loaded = e.equipment.some(q => q !== 'bodyweight')
  const compound = e.mechanics_tier === 'tier1_compound' || e.mechanics_tier === 'tier2_compound'
  const top = Number((/(\d+)(?!.*\d)/.exec(reps.replace(/\s*each side$/, '')) ?? [])[1] ?? 0)
  if (isMain && loaded && compound && top > 0 && top <= 12) return 120
  if (loaded && compound) return 75
  return 60
}
/** A barbell main lift is built up to: two build-up sets, 75 s each with their rest (the session's own price). */
const BUILD_UP_SECONDS = 2 * 75

/**
 * The time a strength design takes, ON THE APP'S OWN CLOCK (session-duration.ts estimateSlotsSeconds: each set's reps at
 * the app's pace plus its rest, and getting into each exercise): the warm-up its minutes, a barbell main lift's build-up,
 * a timed finisher its rounds on and off.
 */
function priceStrength(items: readonly OwnWorkoutItemArg[]): number {
  let seconds = (items[0]?.cardio ? items[0].minutes ?? 4 : 0) * 60
  const lifts = items.filter(i => !!i.exercise)
  for (const i of lifts) {
    const e = getExerciseEntry(i.exercise!)
    if (isFinisher(i)) { const on = Number(/^(\d+)s$/.exec(String(i.reps))?.[1] ?? 30); seconds += (i.sets ?? 0) * (on + (i.rest_seconds ?? 30)); continue }
    // EACH SIDE IS TWICE THE WORK: "10-15 each side" is 20-30 reps of time.
    const r = String(i.reps ?? '10')
    const side = /\s*each side$/.test(r)
    const reps = side ? r.replace(/\s*each side$/, '').replace(/\d+/g, n => String(Number(n) * 2)) : r
    seconds += estimateSlotsSeconds([{ entry: e, sets: i.sets ?? 3, reps, restSeconds: i.rest_seconds ?? 60 }])
    if (i === lifts[0] && e?.equipment.includes('barbell')) seconds += BUILD_UP_SECONDS
  }
  return seconds / 60
}

/**
 * HIS MINUTES, FILLED AND NEVER PASSED (M10). Each lift takes its rest by the rules above; then, over his minutes, what a
 * coach cuts first goes first (the finisher, a set off the trunk work, a set off the last strength moves down to 2, the
 * last strength move while three remain); under them by more than a set's worth, a set is added to the strength moves
 * (main first, up to 4) and then a move from the slots not yet used, so 45-60 minute asks fill toward their time.
 */
function fitStrength(w: DesignedWorkout, minutes: number, lvl: Level, extra: ((taken: Set<string>) => OwnWorkoutItemArg | null) | null, keepFinisher = false): DesignedWorkout {
  const items = w.items.map(i => ({ ...i }))
  const setRests = () => {
    const strengthIdx = items.findIndex(i => !!i.exercise && !isFinisher(i))
    items.forEach((i, k) => { if (i.exercise && !isFinisher(i)) i.rest_seconds = designedRestSeconds(getExerciseEntry(i.exercise), k === strengthIdx, String(i.reps ?? '')) })
  }
  setRests()
  const notes = [...w.notes]
  const strengthItems = () => items.filter(i => !!i.exercise && !isFinisher(i))
  const coreName = (i: OwnWorkoutItemArg) => getExerciseEntry(i.exercise ?? '')?.movement_pattern
  const isTrunk = (i: OwnWorkoutItemArg) => /core|anti|rotation/.test(coreName(i) ?? '') || ['Plank', 'Dead Bug', 'Side Plank', 'Bird Dog', 'Pallof Press', 'Dumbbell Woodchop'].includes(i.exercise ?? '')
  // FILL: only with a real gap (more than about a set and a half), and never past his minutes.
  // CSCS (the lead's): the main lift up to 4 sets (3 for a beginner), an accessory up to 3; past that, another move.
  const maxSets = (i: OwnWorkoutItemArg) => (lvl !== 'beginner' && i === strengthItems()[0] ? 4 : 3)
  const tryAdd = (change: () => () => void): boolean => {
    const undo = change()
    if (priceStrength(items) <= minutes) return true
    undo()
    return false
  }
  if (!(lvl === 'beginner' && minutes <= 20)) {
    for (let guard = 0; guard < 20 && priceStrength(items) < minutes - 3; guard++) {
      const lifts = strengthItems().filter(i => !isTrunk(i))
      const grow = lifts.find(i => (i.sets ?? 3) < maxSets(i))
      if (grow && tryAdd(() => { grow.sets = (grow.sets ?? 3) + 1; return () => { grow.sets = (grow.sets ?? 3) - 1 } })) continue
      const taken = new Set(items.map(i => i.exercise ?? ''))
      const next = extra ? extra(taken) : null
      if (next) {
        const at = items.findIndex(i => isTrunk(i) || isFinisher(i))
        const pos = at < 0 ? items.length : at
        if (tryAdd(() => { items.splice(pos, 0, next); setRests(); return () => { items.splice(pos, 1) } })) continue
      }
      break
    }
  }
  // TRIM: what a coach cuts first. The finisher first, unless it is the kit he brought (a rope he named is why he named
  // it): then a set off the trunk work and the strength moves go before it.
  const finisher = items.find(isFinisher)
  const dropFinisher = () => {
    if (!(finisher && items.includes(finisher) && priceStrength(items) > minutes)) return
    items.splice(items.indexOf(finisher), 1)
    for (let k = notes.length - 1; k >= 0; k--) if (notes[k].startsWith(`${finisher.exercise}:`)) notes.splice(k, 1)
  }
  if (!keepFinisher) dropFinisher()
  for (const i of items.filter(isTrunk)) if (priceStrength(items) > minutes && (i.sets ?? 2) > 1) i.sets = 1
  for (let k = items.length - 1; k > 0 && priceStrength(items) > minutes; k--) if (items[k].exercise && !isTrunk(items[k]) && !isFinisher(items[k]) && (items[k].sets ?? 3) > 2) items[k].sets = (items[k].sets ?? 3) - 1
  for (let k = items.length - 1; k > 0 && priceStrength(items) > minutes; k--) if (items[k].exercise && !isTrunk(items[k]) && !isFinisher(items[k]) && (items[k].sets ?? 3) > 2) items[k].sets = 2
  dropFinisher()
  // The last strength move goes while three remain; then the trunk work.
  while (priceStrength(items) > minutes && strengthItems().filter(i => !isTrunk(i)).length > 2) {
    const last = [...items].reverse().find(i => !!i.exercise && !isTrunk(i) && !isFinisher(i))!
    items.splice(items.indexOf(last), 1)
  }
  while (priceStrength(items) > minutes && items.some(isTrunk)) items.splice(items.findIndex(isTrunk), 1)
  setRests()
  const real = priceStrength(items)
  return { ...w, items, notes: [...notes, ...(real > minutes ? [W.overTime(Math.ceil(real), minutes)] : [])], minutes: Math.ceil(real - 1e-9) }
}

function doseFor(e: ExerciseEntry, lvl: Level, kg: number | undefined): { reps: string; weight_kg?: number } {
  if (e.prescription_type === 'time') return { reps: lvl === 'beginner' ? '30s' : '45s' }
  const bands = e.equipment.includes('resistance band') && !e.equipment.some(q => q !== 'resistance band' && q !== 'bodyweight')
  const side = e.unilateral ? ' each side' : ''
  if (kg != null) return { reps: `10-15${side}`, weight_kg: kg }
  if (bands) return { reps: `12-20${side}` }
  if (e.equipment.every(q => q === 'bodyweight')) return { reps: `${lvl === 'beginner' ? '8-12' : '10-15'}${side}` }
  return { reps: `${lvl === 'beginner' ? '10-12' : '8-12'}${side}` }
}

function strength(input: DesignInput, minutes: number, allowed: (n: string) => ExerciseEntry | null): DesignedWorkout {
  const lvl = input.level
  const SLOT_OF: Record<string, Slot> = {
    horizontal_push: 'push', vertical_push: 'vpush', isolation_tricep: 'push', isolation_chest: 'push', horizontal_pull: 'pull',
    vertical_pull: 'pull', isolation_bicep: 'pull', knee_dominant: 'squat', single_leg: 'squat', isolation_quad: 'squat',
    hip_hinge: 'hinge', isolation_hamstring: 'hinge', isolation_glute: 'hinge',
  }
  const fromPlan: Slot[] = []
  for (const n of input.planned?.exercises ?? []) {
    const e = getExerciseEntry(n)
    const s = e ? SLOT_OF[e.movement_pattern] : undefined
    if (s && !fromPlan.includes(s)) fromPlan.push(s)
  }
  const slots: Slot[] = fromPlan.length > 0 ? fromPlan : ['squat', 'push', 'hinge', 'pull']
  const count = minutes <= 20 ? 2 : minutes < 40 ? 3 : 4
  const want = slots.slice(0, count)
  while (want.length < count) want.push(slots[want.length % Math.min(2, slots.length)])
  const taken = new Set<string>()
  const sets = lvl === 'beginner' && minutes <= 20 ? 2 : 3
  const items: OwnWorkoutItemArg[] = [{ cardio: W.warmUp, minutes: minutes <= 20 ? 3 : 4 }]
  // ONE OF EACH MOVEMENT (a band pulldown and its kneeling twin are one exercise twice): a slot repeated takes a different
  // substitution group where the kit has one, else (only below three strength moves) the next on the list.
  const groups = new Set<string>()
  const pick = (slot: Slot) => {
    const ok = KIT_MOVES[slot].map(allowed).filter((e): e is ExerciseEntry => !!e && !taken.has(e.name))
    // The same movement twice only to reach three strength moves; past that, one fewer move is the better session.
    const e = ok.find(x => !groups.has(x.substitution_group)) ?? (items.length - 1 < 3 ? ok[0] ?? null : null)
    if (e) groups.add(e.substitution_group)
    return e
  }
  for (const slot of want) {
    const e = pick(slot)
    if (!e) continue
    taken.add(e.name)
    items.push({ exercise: e.name, sets, ...doseFor(e, lvl, loadFor(e, input).kg) })
  }
  const core = pick('core')
  if (core) { taken.add(core.name); items.push({ exercise: core.name, sets: 2, ...doseFor(core, lvl, undefined) }) }
  const notes: string[] = []
  // A FINISHER FROM HIS OWN KIT (a rope or a machine he named), as intervals, only with room and never under the caution.
  const finisherName = minutes >= 25 && !input.caution ? [...input.pieces.map(p => MACHINE[p]).filter((n): n is string => !!n), ...bodyCardio(input)].find(n => !!allowed(n)) : undefined
  if (finisherName) {
    const f = lvl === 'beginner' ? { rounds: 3, on: 20, off: 40 } : lvl === 'advanced' ? { rounds: 5, on: 40, off: 20 } : { rounds: 4, on: 30, off: 30 }
    items.push({ exercise: finisherName, sets: f.rounds, reps: `${f.on}s`, rest_seconds: f.off })
    notes.push(W.finisher(finisherName, f.on, f.off, f.rounds))
  }
  // MORE WORK FOR A LONGER ASK: the slots not yet used, in a coach's order (a second push, a second pull, the other leg
  // pattern), one move each, never the same movement twice.
  const extra = (have: Set<string>): OwnWorkoutItemArg | null => {
    for (const slot of [...new Set<Slot>([...want, 'vpush', 'pull', 'hinge', 'squat', 'push'])]) {
      const e = KIT_MOVES[slot].map(allowed).find(x => !!x && !have.has(x.name) && !groups.has(x.substitution_group))
      if (e) { groups.add(e.substitution_group); return { exercise: e.name, sets, ...doseFor(e, lvl, loadFor(e, input).kg) } }
    }
    return null
  }
  const label = kitLabel(input.pieces)
  const focus = input.planned?.focus?.trim()
  const hisKit = !!finisherName && input.pieces.some(p => MACHINE[p] === finisherName)
  return fitStrength({ name: focus ? `${focus}, ${label}` : `${cap(label)} workout`, items, notes, minutes, format: 'strength', circuit: null, leftOut: [] }, minutes, lvl, extra, hisKit)
}

function kitLabel(pieces: readonly KitPiece[]): string {
  const words: Partial<Record<KitPiece, string>> = { dumbbells: 'dumbbell', kettlebell: 'kettlebell', bands: 'band', rope: 'rope', barbell: 'barbell' }
  const named = [...new Set(pieces.map(p => words[p]).filter(Boolean))] as string[]
  return named.length === 0 ? 'no kit' : named.length === 1 ? named[0] : `${named.slice(0, -1).join(', ')} and ${named[named.length - 1]}`
}
const cap = (s: string) => s.replace(/^\w/, c => c.toUpperCase())

/** Places stations so no two in a row load the same area (greedy: the area with most left that differs from the last). */
export function arrangeStations<T extends { area: Area }>(list: readonly T[]): T[] {
  const left = [...list]
  const out: T[] = []
  while (left.length > 0) {
    const last = out[out.length - 1]?.area
    const counts = new Map<Area, number>()
    for (const s of left) counts.set(s.area, (counts.get(s.area) ?? 0) + 1)
    const options = left.map((s, k) => ({ s, k })).filter(o => o.s.area !== last)
    const pickFrom = options.length > 0 ? options : left.map((s, k) => ({ s, k }))
    pickFrom.sort((a, b) => (counts.get(b.s.area) ?? 0) - (counts.get(a.s.area) ?? 0) || a.k - b.k)
    out.push(pickFrom[0].s)
    left.splice(pickFrom[0].k, 1)
  }
  return out
}

/**
 * A MOVE FOR A TIMED STATION (CSCS, the lead's): quick to set up and safe to take close to tiring inside 40 seconds. A
 * barbell lift (racking, a spotter, plates) and a pull-up to the clock (the grip fails first, and the reps go to failure)
 * are not; they belong in a strength workout.
 */
export function circuitSafe(e: ExerciseEntry): boolean {
  return !e.equipment.some(q => q === 'barbell' || q === 'EZ bar' || q === 'squat rack') && e.movement_pattern !== 'vertical_pull' || e.equipment.includes('resistance band')
}

/** Minutes a circuit takes: warm-up, the work and rest of every station, a rest between rounds. */
export function circuitMinutes(warmUp: number, c: Pick<DesignedCircuit, 'stations' | 'rounds' | 'workSeconds' | 'restSeconds' | 'roundRestSeconds'>): number {
  const perRound = c.stations.length * (c.workSeconds + c.restSeconds)
  return warmUp + (c.rounds * perRound + Math.max(0, c.rounds - 1) * c.roundRestSeconds) / 60
}

/**
 * A TIMED CIRCUIT'S TITLE IS THE TIME IT TAKES (his live report, 21 Dec 2026: "37-minute circuit", a raw sum of his usual
 * session length, on a circuit that runs 35). The design's real minutes, warm-up included, which never pass his: his own
 * round figure when the design fills it (within 2 minutes, so a 30-minute ask that runs 29 still reads "30-minute"), else
 * the real one rounded down to a whole 5 ("35-minute circuit" for a 35-minute design in 37: an odd figure like 37 is a
 * budget, never a time anyone asked for). Over his minutes (one round of
 * his seconds is longer) it is the real time, never his.
 */
export function circuitTitle(kind: 'circuit' | 'intervals' | 'workout', asked: number, real: number): string {
  const realUp = Math.ceil(real - 1e-9)
  const m = realUp > asked ? realUp : asked % 5 === 0 && asked - real <= 2 ? asked : Math.max(5, Math.floor(real / 5) * 5)
  return `${m}-minute ${kind}`
}

/**
 * THE NAME ON THE CARD: the coach's when it gave one, unless it states minutes the design does not take ("37-minute
 * circuit" over a 35-minute design); then the design's own, which reads its real time.
 */
export function designedName(coachName: unknown, design: Pick<DesignedWorkout, 'name' | 'minutes'>): string {
  const n = typeof coachName === 'string' ? coachName.trim() : ''
  if (!n) return design.name
  const m = /(\d+)\s*-?\s*(?:min\b|mins\b|minutes?\b|minute\b)/i.exec(n)
  const own = /^(\d+)-minute/.exec(design.name)
  return m && Number(m[1]) !== (own ? Number(own[1]) : design.minutes) ? design.name : n
}

/**
 * THE STATIONS OF A CIRCUIT (shared by rounds, intervals, AMRAP, EMOM and For Time): the machines (and a rope) he named,
 * each held to the stops, then moves from his kit in a coach's order, quick to set up and safe to the clock.
 */
function stationList(input: DesignInput, allowed: (n: string) => ExerciseEntry | null, minutes: number, count?: number): { list: { name: string; area: Area }[]; leftOut: string[] } {
  const leftOut: string[] = []
  const taken = new Set<string>()
  // THE MACHINES (and a rope) HE NAMED ARE STATIONS, each held to the stops; one his body rules out is said, never hidden.
  const cardio: { name: string; area: Area }[] = []
  for (const p of input.pieces) {
    const name = MACHINE[p]
    if (!name) continue
    // A TREADMILL STATION IN A CIRCUIT IS THE STEADY ONE (CSCS, the lead's): moving on every 40 seconds means stepping off
    // a running belt, which is where a treadmill trips people. Sprints are for an intervals workout, where he stays on it,
    // and never under the caution or where his body rules them out.
    const choice = p === 'treadmill' && (input.format !== 'intervals' || input.caution || !allowed(name)) ? 'Treadmill (Steady)' : name
    const e = getExerciseEntry(choice)
    const why = e ? input.stop(e) : null
    if (!e || why) { leftOut.push(W.leftOut(choice, why)); continue }
    if (!taken.has(e.name)) { taken.add(e.name); cardio.push({ name: e.name, area: 'cardio' }) }
  }
  let stationCount = count ?? input.stations ?? (input.format === 'intervals' ? Math.max(1, Math.min(2, cardio.length || 2)) : minutes >= 40 ? 6 : 5)
  if (input.format !== 'intervals' && count == null && !input.stations && cardio.length > Math.ceil(stationCount / 2)) stationCount = Math.min(10, 2 * cardio.length - 1)
  const list: { name: string; area: Area }[] = cardio.slice(0, stationCount)
  if (input.format === 'intervals') {
    for (const n of bodyCardio(input)) { if (list.length >= stationCount) break; const e = allowed(n); if (e && !taken.has(e.name)) { taken.add(e.name); list.push({ name: e.name, area: 'cardio' }) } }
  } else {
    const order: Slot[] = ['squat', 'push', 'core', 'pull', 'hinge', 'vpush']
    // One body-only cardio station in a circuit of five or more when he named no machine (the circuit's conditioning).
    if (cardio.length === 0 && stationCount >= 5) { const c = bodyCardio(input).map(allowed).find(e => !!e); if (c) { taken.add(c.name); list.push({ name: c.name, area: 'cardio' }) } }
    for (let k = 0; list.length < stationCount && k < order.length * 2; k++) {
      const slot = order[k % order.length]
      const e = KIT_MOVES[slot].map(allowed).find(x => !!x && !taken.has(x.name) && circuitSafe(x))
      if (e) { taken.add(e.name); list.push({ name: e.name, area: AREA[slot] }) }
    }
  }
  return { list, leftOut }
}

function circuit(input: DesignInput, minutes: number, allowed: (n: string) => ExerciseEntry | null): DesignedWorkout {
  const lvl = input.level
  const gentle = lvl === 'beginner' || input.caution
  const workSeconds = input.workSeconds ?? (input.format === 'intervals' ? (gentle ? 20 : lvl === 'advanced' ? 40 : 30) : gentle ? 30 : 40)
  const restSeconds = input.restSeconds ?? (input.format === 'intervals' ? (gentle ? 40 : lvl === 'advanced' ? 20 : 30) : gentle ? 30 : 20)
  // ONE CLOCK FOR THE CARD AND THE ROUND TIMER: the timer runs every station as work and rest, so no extra rest between
  // rounds is promised that the timer would not give (the 20-30 s between stations is the transition).
  const roundRestSeconds = 0
  const warmUp = 5
  const { list, leftOut } = stationList(input, allowed, minutes)
  let stations = arrangeStations(list).map(s => s.name)
  // AS MANY ROUNDS AS FIT HIS MINUTES; with a count he named, never more than fit (the minutes win).
  const fit = (n: number) => circuitMinutes(warmUp, { stations: stations.slice(0, n), rounds: 1, workSeconds, restSeconds, roundRestSeconds })
  while (stations.length > 2 && fit(stations.length) > minutes) stations = stations.slice(0, -1)
  const perRound = (stations.length * (workSeconds + restSeconds) + roundRestSeconds) / 60
  const most = Math.max(1, Math.floor((minutes - warmUp + roundRestSeconds / 60) / perRound))
  const rounds = Math.max(1, Math.min(most, input.rounds ?? most, 10))
  const c: DesignedCircuit = { stations, rounds, workSeconds, restSeconds, roundRestSeconds }
  const items: OwnWorkoutItemArg[] = [{ cardio: W.warmUp, minutes: warmUp }]
  for (const s of stations) {
    const e = getExerciseEntry(s)!
    if (e.mechanics_tier === 'cardio' && e.equipment.some(q => q !== 'bodyweight')) items.push({ cardio: s, minutes: Math.max(1, Math.round(rounds * workSeconds / 60)) })
    else {
      const kg = loadFor(e, input).kg
      items.push({ exercise: s, sets: rounds, reps: `${workSeconds}s`, ...(kg != null ? { weight_kg: kg } : {}) })
    }
  }
  // THE REAL TIME, NEVER CLAMPED (the lead's review, M4): the design is fitted to his minutes above; where even one round
  // of two stations at the seconds he named is longer, the card says the real time instead of printing his.
  const real = circuitMinutes(warmUp, c)
  const notes = [
    input.format === 'intervals' ? W.intervalsShape(rounds, workSeconds, restSeconds, stations.length) : W.circuitShape(stations.length, rounds, workSeconds, restSeconds),
    input.caution ? W.cautionEffort : W.circuitEffort,
    W.warmUpFirst,
    ...(input.rounds != null && input.rounds > rounds ? [W.roundsFit(rounds, minutes)] : []),
    ...(real > minutes + 1e-9 ? [W.overTime(Math.ceil(real - 1e-9), minutes)] : []),
    ...leftOut,
  ]
  const name = circuitTitle(input.format === 'intervals' ? 'intervals' : 'circuit', minutes, real)
  return { name, items, notes, minutes: Math.ceil(real - 1e-9), format: input.format, circuit: c, leftOut }
}

/**
 * A STATION'S TARGET IN AN AMRAP, EMOM OR FOR TIME (circuit scoring, 19 Dec 2026; CSCS, the lead's). Each station is sized
 * to a length of work: about 30 seconds in an AMRAP or For Time round (25 for a beginner or under the health caution), and
 * in an EMOM about 40 seconds (30), so the rest of the minute is rest. Reps from a working pace: 3 s a rep with a weight,
 * 2.5 s bodyweight, 1.5 s for a bodyweight cardio move; a timed hold is its seconds; a machine is calories or metres in an
 * AMRAP or For Time and its seconds in an EMOM. One-sided moves are each side. Reps stay 5-20 (10-40 for a cardio move).
 */
const MACHINE_TARGET: Record<string, { unit: 'kcal' | 'm' | 'skips'; full: number; gentle: number }> = {
  'Assault Bike': { unit: 'kcal', full: 10, gentle: 6 }, 'Cycling Intervals': { unit: 'kcal', full: 10, gentle: 6 },
  Elliptical: { unit: 'kcal', full: 10, gentle: 6 }, 'Rowing Machine': { unit: 'm', full: 250, gentle: 150 },
  'Treadmill (Steady)': { unit: 'm', full: 300, gentle: 200 }, 'Treadmill Intervals': { unit: 'm', full: 300, gentle: 200 },
  'Jump Rope': { unit: 'skips', full: 50, gentle: 30 },
}
function stationTarget(e: ExerciseEntry, format: ScoredFormat, gentle: boolean): { target: string; seconds: number } {
  const seconds = format === 'emom' ? (gentle ? 30 : 40) : gentle ? 25 : 30
  const machine = MACHINE_TARGET[e.name]
  const isMachine = e.mechanics_tier === 'cardio' && e.equipment.some(q => q !== 'bodyweight')
  if (isMachine || machine) {
    if (format === 'emom' || !machine) return { target: `${seconds} s`, seconds }
    const n = gentle ? machine.gentle : machine.full
    return { target: machine.unit === 'm' ? `${n} m` : `${n} ${machine.unit}`, seconds: machine.unit === 'm' ? Math.round(n / 5) : seconds }
  }
  if (e.prescription_type === 'time') return { target: `${seconds} s`, seconds }
  const cardioMove = e.mechanics_tier === 'cardio'
  const loaded = e.equipment.some(q => q !== 'bodyweight')
  const pace = cardioMove ? 1.5 : loaded ? 3 : 2.5
  let reps = Math.round(seconds / pace)
  reps = cardioMove ? Math.max(10, Math.min(40, reps)) : Math.max(5, Math.min(20, reps))
  if (e.unilateral) return { target: `${Math.max(4, Math.round(reps / 2))} each side`, seconds }
  return { target: `${reps} reps`, seconds }
}

/** The time a scored round takes at the targets: each station's seconds and 10 s to move to the next. */
const ROUND_MOVE_SECONDS = 10

/**
 * AN AMRAP, EMOM OR FOR TIME (circuit scoring, 19 Dec 2026; CSCS, the lead's):
 *   - AMRAP N minutes: 4 stations (5 from 20 minutes), as many rounds as he can; a beginner or the health caution rests
 *     30 seconds after each round.
 *   - EMOM N minutes: one station a minute in turn (3 stations, 4 from 12 minutes), its reps sized to about 40 seconds
 *     (30 gentle), the minutes a whole number of turns.
 *   - For Time: N rounds as fast as he can, ALWAYS with a cap (his minutes less the warm-up); the rounds sized so the
 *     expected time is about 80% of the cap (70% gentle), or his rounds where they fit.
 * The warm-up is 5 minutes (3 under 15); the block is 4-30 minutes. Every move passes the designer's stops.
 */
function scoredCircuit(input: DesignInput, minutes: number, allowed: (n: string) => ExerciseEntry | null, format: ScoredFormat): DesignedWorkout {
  const lvl = input.level
  const gentle = lvl === 'beginner' || input.caution
  const warmUp = minutes < 15 ? 3 : 5
  const room = Math.max(4, Math.min(30, input.blockMinutes ?? Math.floor(minutes - warmUp)))
  const defaultCount = format === 'emom' ? (room >= 12 ? 4 : 3) : format === 'amrap' && room >= 20 ? 5 : 4
  const count = Math.max(2, Math.min(input.stations ?? defaultCount, format === 'emom' ? 5 : 8))
  const { list, leftOut } = stationList({ ...input, format: 'circuit' }, allowed, minutes, count)
  const stations = arrangeStations(list).map(st => st.name).slice(0, count)
  const sized = stations.map(n => stationTarget(getExerciseEntry(n)!, format, gentle))
  const targets = sized.map(x => x.target)
  const roundSeconds = sized.reduce((t, x) => t + x.seconds + ROUND_MOVE_SECONDS, 0)
  let blockMinutes = room
  let rounds = 1
  const notes: string[] = []
  if (format === 'emom') {
    blockMinutes = Math.max(stations.length, Math.floor(room / Math.max(1, stations.length)) * Math.max(1, stations.length))
    rounds = blockMinutes
    notes.push(W.emomShape(stations.length, blockMinutes, sized[0]?.seconds ?? 40))
  } else if (format === 'amrap') {
    notes.push(W.amrapShape(stations.length, blockMinutes))
    if (gentle) notes.push(W.amrapRest)
  } else {
    const aim = blockMinutes * 60 * (gentle ? 0.7 : 0.8)
    const fit = Math.max(1, Math.min(10, Math.floor(aim / Math.max(1, roundSeconds))))
    rounds = input.rounds != null ? Math.max(1, Math.min(input.rounds, Math.max(1, Math.floor((blockMinutes * 60) / Math.max(1, roundSeconds))), 10)) : fit
    notes.push(W.forTimeShape(rounds, stations.length, blockMinutes))
    if (input.rounds != null && input.rounds > rounds) notes.push(W.roundsFitCap(rounds, blockMinutes))
    if (gentle) notes.push(W.forTimePace)
  }
  // A BEGINNER'S FOR TIME IS A PACE, NOT A RACE: its pace line stands in for "go hard".
  const effort = input.caution ? [W.cautionEffort] : gentle && format === 'fortime' ? [] : [W.circuitEffort]
  notes.push(...effort, W.warmUpFirstScored, W.scoreAtEnd, ...leftOut)
  const items: OwnWorkoutItemArg[] = [{ cardio: W.warmUp, minutes: warmUp }]
  stations.forEach((n, k) => {
    const e = getExerciseEntry(n)!
    const sets = format === 'fortime' ? rounds : format === 'emom' ? Math.max(1, Math.round(blockMinutes / stations.length)) : 1
    if (e.mechanics_tier === 'cardio' && e.equipment.some(q => q !== 'bodyweight')) items.push({ cardio: n, minutes: Math.max(1, Math.round((sets * sized[k].seconds) / 60)) })
    else {
      const kg = loadFor(e, input).kg
      items.push({ exercise: n, sets, reps: targets[k].replace(/ reps$/, ''), ...(kg != null ? { weight_kg: kg } : {}) })
    }
  })
  const c: DesignedCircuit = {
    stations, rounds, workSeconds: format === 'emom' ? 60 : blockMinutes * 60, restSeconds: 0, roundRestSeconds: 0,
    scored: { format, targets, blockMinutes },
  }
  const name = format === 'amrap' ? `${blockMinutes}-minute AMRAP` : format === 'emom' ? `${blockMinutes}-minute EMOM` : `${rounds} ${rounds === 1 ? 'round' : 'rounds'} for time`
  return { name, items, notes, minutes: warmUp + blockMinutes, format, circuit: c, leftOut }
}

/**
 * UNDER 15 MINUTES IS DESIGNED, NEVER ROUNDED UP (the lead's review, 18 Dec 2026; CSCS, the lead's): a 3-minute warm-up,
 * then a short block of two or three stations (legs, upper body, then cardio or trunk) at 30 / 30, as many rounds as fit,
 * no rest between rounds. Five minutes is the warm-up and one round of two.
 */
function shortBlock(input: DesignInput, minutes: number, allowed: (n: string) => ExerciseEntry | null): DesignedWorkout {
  const warmUp = 3
  const taken = new Set<string>()
  const pick = (names: readonly string[]) => { const e = names.map(allowed).find(x => !!x && !taken.has(x.name) && circuitSafe(x)); if (e) taken.add(e.name); return e ?? null }
  // THE SHAPE HE NAMED HOLDS AT EVERY LENGTH (the lead's review, M4: "10-minute tabata, 20 on 10 off" came back 30 / 30):
  // his seconds on and off, else 30 / 30.
  const workSeconds = input.workSeconds ?? 30
  const restSeconds = input.restSeconds ?? 30
  const want = minutes - warmUp >= 3 ? 3 : 2
  const cardioFirst = input.format === 'intervals'
  const cardioList = [...input.pieces.map(p => MACHINE[p]).filter((n): n is string => !!n), ...bodyCardio(input)]
  const picks = (cardioFirst
    ? [pick(cardioList), pick(KIT_MOVES.squat), pick([...cardioList, ...KIT_MOVES.push])]
    : [pick(KIT_MOVES.squat), pick(KIT_MOVES.push), pick([...cardioList, ...KIT_MOVES.core])]).filter((e): e is ExerciseEntry => !!e).slice(0, want)
  const stations = picks.map(e => e.name)
  const perRound = (stations.length || 1) * (workSeconds + restSeconds)
  const c: DesignedCircuit = { stations, rounds: 1, workSeconds, restSeconds, roundRestSeconds: 0 }
  c.rounds = Math.max(1, Math.min(input.rounds ?? 99, Math.floor(((minutes - warmUp) * 60) / perRound)))
  const items: OwnWorkoutItemArg[] = [{ cardio: W.warmUp, minutes: warmUp }]
  for (const e of picks) {
    const kg = loadFor(e, input).kg
    if (e.mechanics_tier === 'cardio' && e.equipment.some(q => q !== 'bodyweight')) items.push({ cardio: e.name, minutes: Math.max(1, Math.round(c.rounds * workSeconds / 60)) })
    else items.push({ exercise: e.name, sets: c.rounds, reps: `${workSeconds}s`, ...(kg != null ? { weight_kg: kg } : {}) })
  }
  const real = circuitMinutes(warmUp, c)
  return {
    name: circuitTitle(input.format === 'intervals' ? 'intervals' : 'workout', minutes, real), items, minutes: Math.ceil(real - 1e-9), format: input.format === 'intervals' ? 'intervals' : 'circuit', circuit: c, leftOut: [],
    notes: [
      W.shortBlock(stations.length, c.rounds, workSeconds, restSeconds), input.caution ? W.cautionEffort : W.circuitEffort, W.warmUpFirst,
      ...(input.rounds != null && input.rounds > c.rounds ? [W.roundsFit(c.rounds, minutes)] : []),
      ...(real > minutes + 1e-9 ? [W.overTime(Math.ceil(real - 1e-9), minutes)] : []),
    ],
  }
}

/**
 * HIS OWN KIT IS WHERE HE IS (H7, 19 Dec 2026): a trainee whose kit is at home (Profile: home gym, minimalist or
 * bodyweight) who says he is training at home is on a normal plan day with his own kit, so the design uses his Profile
 * kit, never bodyweight only. A hotel, travelling or a full-gym member at home still gets the no-gym allowance.
 */
export function homeKitHolds(profile: Parameters<typeof equipmentTierFor>[0], said: string | null | undefined): boolean {
  const tier = equipmentTierFor(profile)
  return (tier === 'home_gym' || tier === 'minimalist' || tier === 'bodyweight') && saysAtHome(said)
}

/**
 * NO GYM FOR THIS DESIGN (the chat's one reader for designForProfile's noGym): the no-kit design asked for, his words
 * saying there is no gym, or "at home" (Builder C2, 20 Dec 2026: "give me a circuit at home" on a full-gym profile was
 * designed from his gym kit). A trainee whose own kit is at home keeps it (homeKitHolds).
 */
export function designHasNoGym(design: unknown, profile: Parameters<typeof equipmentTierFor>[0], said: string | null | undefined): boolean {
  return (design === 'no_kit' || saysNoGym(said) || saysAtHome(said)) && !homeKitHolds(profile, said)
}

/** His Profile kit as the designer's pieces (a weighted bag has no piece; an incline bench is a bench). */
const ITEM_PIECE: Partial<Record<KitItem, KitPiece>> = { dumbbells: 'dumbbells', bench: 'bench', incline_bench: 'bench', barbell: 'barbell', squat_rack: 'rack', kettlebell: 'kettlebell', bands: 'bands', pull_up_bar: 'pullup_bar' }
function profilePieces(profile: UserProfile): KitPiece[] {
  return [...new Set(kitItemsFor(profile).map(i => ITEM_PIECE[i]).filter((p): p is KitPiece => !!p))]
}

/**
 * THE DESIGN FOR HIS WORDS AND PROFILE (the chat's one call): his level as the app KNOWS it (not read is the beginner
 * tier), the caution, the stop, and his kit for this workout (named, else nothing where he said there is no gym, else his
 * Profile kit).
 */
export function designForProfile(args: {
  profile: UserProfile
  exclusions: readonly string[]
  date: string
  planned: DesignInput['planned']
  minutes: number
  kit: KitSaid | null
  /** No gym where he is today, in his words: with no kit named, nothing but bodyweight. */
  noGym: boolean
  profileAllows: (eq: string) => boolean
  format: DesignFormat
  stations?: number | null
  rounds?: number | null
  workSeconds?: number | null
  restSeconds?: number | null
  ceilingKg?: (name: string) => number | null
  blockMinutes?: number | null
  /** He trains at home and said so (homeKitHolds): with no kit named, his Profile kit is this workout's kit. */
  homeKit?: boolean
  /** He asked for jumping (asksForJumps): away from a gym the cardio stations keep their usual order. */
  jumpsAsked?: boolean
}): DesignedWorkout {
  const level: Level = knownLevelOf(args.profile) ?? 'beginner'
  const named = args.kit?.pieces ?? []
  const saidKit = !!args.kit && (named.length > 0 || args.kit.none)
  const fromProfile = !saidKit && args.homeKit === true
  const pieces = fromProfile ? profilePieces(args.profile) : named
  const allows = saidKit ? kitAllowance(named) : fromProfile ? args.profileAllows : args.noGym ? kitAllowance([]) : args.profileAllows
  return designWorkout({
    piecesFromProfile: fromProfile,
    planned: args.planned, minutes: args.minutes, level, allows, pieces, kg: args.kit?.kg ?? {}, format: args.format,
    stations: args.stations, rounds: args.rounds, workSeconds: args.workSeconds, restSeconds: args.restSeconds,
    caution: healthCautionApplies(args.profile), stop: designerStop(args.profile, args.exclusions, args.date), ceilingKg: args.ceilingKg,
    blockMinutes: args.blockMinutes,
    // QUIET AWAY FROM A GYM (QUIET_CARDIO): where he said there is no gym and his own home kit is not the kit.
    quiet: args.noGym && !fromProfile && !args.jumpsAsked,
  })
}
