// ONE PERSON'S WEEK FROM THE SESSION BLUEPRINTS (docs/plans/session-blueprints/). The data is session-blueprints.ts; this
// file only resolves it: the first name on a slot's list the person can do, the written dose, and the lowest places dropped
// until the day fits. NOTHING IS SCORED and nothing fills a gap except a slot's own orElse or stand-in; every place left
// out is returned with its reason.
//
// WHAT THE PERSON CAN DO IS THE ENGINE'S ANSWER, NEVER A COPY: kit, injuries, pregnancy, health, age, level, block and bans
// all come from getConstrainedPool. Style is skipped (a preference, and 29 of the listed names lack a style tag).
//
// blueprint-plan.ts turns these weeks into the app's own days, behind the switch in plan-source.ts.
import type { Exercise, SessionDuration, UserProfile, WorkoutDay, WorkoutSplit } from './types'
import { estimateRequiredDaySeconds } from './session-duration'
import { DESIGNER_STATIONS, getExerciseEntry, isContraindicatedFor, isIndicatedFor, type ExerciseEntry } from './exercise-db'
import { carriesExternalLoad, daysDroppedForRecovery, getConstrainedPool, getFlaggedJoints, isEquipmentAllowed, knownWorkingWeightsFor, sessionSetCap, soreBackTrunkOut, withRestDay } from './exercise-plan'
import { chooseRunningDays, liftingDaysFor, runningGoalOf } from './running'
import { isStartingOut } from './starting-out'
import { enjoyedTrainingOf } from './enjoyed-training'
import { effectiveRecoveryCapacity } from './concurrent-activity'
import { dayIndex, hardSportDays, placeLegDaysForHardSport } from './hard-days'
import { healthCautionApplies, healthSetCeiling, isPregnant, lateExerciseSwapsApply, lateInPregnancy, LATE_PREGNANCY_SET_RPE_CEILING } from './health-conditions'
import { healthRepFloor } from './health-training'
import { withStandingExclusions } from './standing-exclusions'
import { knownLevelOf } from './training-level'
import { stepsTargetFor } from './steps-target'
import { equipmentTierFor, kitOf } from './kit-list'
import { BODY_LIFT_OF_BAR, categorize, estimatedMaxOfBodyweight, getEquipmentFloorKg, isExternallyLoaded, isolationTargetBelowFloor, loadingMode, prescribeLoad } from './load-prescription'
import { provenMovesOf } from './training-base'
import { RAISED_PIKE } from './first-block'
import {
  EASIER_PUSH_UPS, FIELD_SPORT, LIGHT, UNKIND, BAND_HARDER, BODY_MOVES, CARDIO, CHOSEN_SPLITS, CLOCK, DAY_TYPES, DELTS, EACH_SIDE, EASIER_START, EFFORT, HARDER, HOLD, LAST_SET, MOST_PLACES_FIGHTER, MOST_PLACES_LEARNER, MUST_BE_TICKED, REP_FLOOR_FROM_60,
  LEARNER_SIX, NOVICE_SIX, REPS, REST, RUNNER_SPLITS, SETS, SLOTS, SPLITS, THIRD_BLOCK_SET, UNLOADED_REPS, VERSION_OF_GOAL, WARMUP_EXTRAS, WARMUPS, WINDOWS,
  type DayTypeId, type Goal, type Kit, type Level, type Place, type Slot, type SlotId, type SplitDay,
} from './session-blueprints'

/** Why a place on the day type is not on the day. */
export type LeftOutWhy = 'injury' | 'pregnancy' | 'health' | 'banned' | 'kit' | 'level' | 'no_other_name' | 'time' | 'sets' | 'recovery' | 'sport'
export interface LeftOut { day: string; slot: SlotId; why: LeftOutWhy; words: string }

export interface BlueprintRow {
  slot: SlotId
  /** The slot the place was written for, when another stood in. */
  for?: SlotId
  name: string
  tier: 1 | 2 | 3
  essential: boolean
  sets: number
  /** "8-10", or "30 s" for a hold or a carry. */
  reps: string
  eachSide: boolean
  rest: number
  /** Reps left in the tank, or the words for a hold, a carry or a power move. */
  effort: string
  /** "A1", "A2"... */
  pair?: string
  /** Which place of its day type it fills, from 0. */
  at: number
  /** What makes a move with no weight to add harder than it was last block: the card shows it where a weight would be. */
  cue?: string
  /** What the same place would hold if this could not be done today. */
  next?: string
}
/** Cardio as a session the app can start and log. */
export interface BlueprintCardio { activity: string; minutes: number; effort: number; rounds?: { rounds: number; work: number; rest: number }; text: string }
export interface BlueprintDay {
  day: string
  type: DayTypeId
  title: string
  warmup: { minutes: number; items: string[]; buildUps: number }
  rows: BlueprintRow[]
  /** Cardio written inside this session. */
  cardio?: BlueprintCardio
  minutes: { warmup: number; buildUps: number; work: number; rests: number; setup: number; cardio: number; total: number; min: number; max: number }
  /** Said when the day is shorter or longer than the time asked for. */
  timeNote?: string
}
export interface BlueprintWeek {
  covered: true
  block: number
  days: BlueprintDay[]
  /** Cardio outside the gym hour, and the steps: every week says it. On a rest day it is always optional (the owner's rule). */
  cardio: (Partial<BlueprintCardio> & { days: string[]; on: 'rest day' | 'training day' | 'own day'; text: string; /** Part of the plan, and not an optional extra (RecommendedCardio.in_plan). */ inPlan?: true })[]
  steps: number
  leftOut: LeftOut[]
  /** Working sets a week by muscle, a half counted as 0.5. */
  sets: Record<string, number>
  notes: string[]
}
/** The sheet does not write this week: the old engine keeps it, and says why. */
export interface NotCovered { covered: false; why: string }

export interface BlueprintOptions {
  /** His never-again bans. */
  exclusions?: readonly string[]
  /** The week's date, for a due date. Absent while pregnant: the later stage is assumed (the safe side). */
  date?: string
  /** Whether each block reaches 28 weeks, when the caller knows the plan's dates. */
  lateBlocks?: readonly boolean[]
}

const WEEK = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday']
const KIT: Record<string, Kit> = { full_gym: 'gym', home_gym: 'home', minimalist: 'dumbbell', bodyweight: 'body' }

interface Ctx { withPush: boolean; sport: boolean; twoDays: boolean; field: boolean }


interface Who {
  profile: UserProfile
  block: number
  level: Level
  goal: Goal
  /** What the week's small work is for: the goal, or everyday strength for a beginner who asked for a functional style. */
  aim: Goal
  window: SessionDuration
  kit: Kit
  /** A beginner, or a beginner or novice from 60: the learner's sheet. */
  learner: boolean
  older: boolean
  supported: boolean
  lowRecovery: boolean
  /** A novice from 50. */
  steady: boolean
  pregnant: boolean
  /** Every loaded hinge is out (a sore lower back or hip): the legs and a hip thrust lead its days. */
  noHinge: boolean
  /** The week's one lift that peaks in the third block. */
  peak?: string
  /** This person's own fixed choice between equal names. */
  own: number
  bans: string[]
  pool: Map<string, ExerciseEntry>
  /** Block 1's pool, so a main lift is picked once for the plan. */
  firstPool: Map<string, ExerciseEntry>
}

/** Nothing said about a home kit: only dumbbells, a bench and bands are certain. */
const unsaid = (e: ExerciseEntry) => (e.equipment_alternatives || e.name === 'Goblet Squats' ? e.equipment.every(k => MUST_BE_TICKED.has(k)) : e.equipment.some(k => MUST_BE_TICKED.has(k)))

/** Every hip thrust and bridge: never while pregnant, whatever the week. */
const onTheLap = /* @__PURE__ */ new Set([...Object.values(SLOTS.THRUST.names).flat(), ...SLOTS.THRUST.supported!])

function poolOf(profile: UserProfile, block: number, bans: string[], late: boolean): Map<string, ExerciseEntry> {
  const guess = profile.equipment_access === 'home_gym' || profile.equipment_access === 'minimalist' ? !kitOf(profile) : false
  // The bike and the treadmill are catalogued for the workout designer only, so they pass the same kit, joint and ban questions here.
  const flagged = getFlaggedJoints(profile.injuries ?? [])
  const machines = [...DESIGNER_STATIONS, getExerciseEntry(BARBELL_HINGE)!].filter(e => isEquipmentAllowed(e, profile) && !isContraindicatedFor(e, flagged) && !bans.includes(e.name))
  const allowed = getConstrainedPool({ ...profile, plan_week: { block, late } }, bans, { skipStyle: true, block, sheet: true })
  // (The bar's version goes wherever the dumbbells' may, and nowhere else. The pike push-up with the hands raised goes wherever the full one may: the engine's
  // pool drops it beside any other press, and a 47 kg novice was sent to the full one.)
  const raised = allowed.some(x => x.name === 'Pike Push-Ups') && !allowed.some(x => x.name === RAISED_PIKE) && !bans.includes(RAISED_PIKE) ? [getExerciseEntry(RAISED_PIKE)!] : []
  return new Map([...allowed, ...raised, ...machines.filter(e => e.name !== BARBELL_HINGE || allowed.some(x => x.name === e.parent || x.name === 'Romanian Deadlifts'))]
    // (One bell pressed off the floor is for a sore shoulder with no dumbbells: a pair does the same job with more to choose from.)
    .filter(e => !(e.name === 'Kettlebell Floor Press' && allowed.some(x => x.name === 'Dumbbell Floor Press')) && !(guess && unsaid(e)) && !(isPregnant(profile) && onTheLap.has(e.name)) && canDo(profile, e.name) && !barIsAllOfIt(e, profile)
      // (A sore back braces: no loaded twist, hanging leg raise or ab wheel, unless his own sets stand behind it.)
      && !(soreBackTrunkOut(e, flagged) && !provenMovesOf(profile).includes(e.name))
      && !(EASIER_PUSH_UPS.has(e.name) && allowed.some(x => x.name === 'Push-Ups') && SLOTS['H-PRESS'].from![knownLevelOf(profile) ?? 'beginner'][profile.gender === 'female' ? 1 : 0] >= 3 && (profile.age ?? 0) < 50)).map(e => [e.name, e]))
}

/** Kept beside the catalogue (exercise-db.ts), so only this sheet prescribes it. */
const BARBELL_HINGE = 'Barbell Romanian Deadlift (RDL)'

/** Nothing in the hands. */
const unloaded = (name: string) => { const e = getExerciseEntry(name); return !!e && !carriesExternalLoad(e) }
/** A novice from 50 whose single-leg work began with nothing in the hands: the second block is the first with a weight. */
const firstLoaded = (w: Who, row: { slot: SlotId; name: string }) => w.steady && row.slot === 'SINGLE-LEG' && w.block === 2 && !unloaded(row.name) && unloaded(SLOTS[row.slot].steady?.find(n => w.firstPool.has(n)) ?? row.name)

/** The reps of a body-weight move with two left that the person's own strength allows, by the engine's estimate; null where it is not asked. */
export function bodyReps(profile: UserProfile, name: string): number | null {
  const ask = BODY_MOVES[name]
  if (!ask) return null
  const has = estimatedMaxOfBodyweight('row', profile) * BODY_LIFT_OF_BAR[profile.gender === 'female' ? 'female' : 'male']
  return ask.reps + Math.floor((has - ask.needs) / ask.perRep + 1e-9)
}
/** An empty bar that is already all somebody could lift is no version of the lift for them: the dumbbell, cable or machine is next on the list. */
function barIsAllOfIt(e: ExerciseEntry, profile: UserProfile): boolean {
  const mode = isExternallyLoaded(e) ? loadingMode(e) : null
  if ((mode !== 'barbell' && mode !== 'ez_bar') || provenMovesOf(profile).includes(e.name)) return false
  return isolationTargetBelowFloor(e, profile) || (categorize(e) != null && prescribeLoad(e, profile, { targetRpeLabel: 'RPE 8', repRangeLabel: '8-10', quietTableCeiling: true, knownWorkingWeights: knownWorkingWeightsFor(profile) }).hold === 'floor')
}
/** No set starts under this: a health tick or a pregnancy's own floor, and six from 60. */
const repFloorOf = (profile: UserProfile) => Math.max(healthRepFloor(profile), (profile.age ?? 0) >= 60 ? REP_FLOOR_FROM_60 : 0)
/** A strong band takes about a third of somebody's weight off a pull-up: under that it is a band pulldown's job. */
const BAND_HELPS_FROM = 0.9
/** One he has logged is his. */
const canDo = (profile: UserProfile, name: string): boolean => name === 'Band-Assisted Pull-Up' ? estimatedMaxOfBodyweight('row', profile) * BODY_LIFT_OF_BAR[profile.gender === 'female' ? 'female' : 'male'] >= BAND_HELPS_FROM : provenMovesOf(profile).includes(name) || (bodyReps(profile, name) ?? Infinity) >= Math.max(BODY_MOVES[name]?.reps ?? 0, repFloorOf(profile) + 2)
/** A range brought down to the reps they have: never asked for more than their own strength says. */
function withinReach(w: Who, name: string, range: string): string {
  const most = provenMovesOf(w.profile).includes(name) ? null : bodyReps(w.profile, name)
  const [lo, hi] = range.split('-').map(Number)
  return most == null || hi <= most ? range : `${Math.min(lo, Math.max(most - 2, 4, repFloorOf(w.profile)))}-${Math.max(most, repFloorOf(w.profile) + 1)}`
}

// ------------------------------------------------------------------------------------------------------ picking a name

/** Something a plate, a pin or a heavier pair makes harder (a low step-up and a pull-up take a weight too). */
const loadable = (name: string) => { const e = getExerciseEntry(name); return !!e && ((carriesExternalLoad(e) && !isBand(e)) || name === 'Low Box Step-Up' || !!BODY_MOVES[name]) }
/** Every name a slot has for this person. */
const everyName = (w: Who, slot: SlotId) => { const s = SLOTS[slot]; return [...(w.supported ? s.supported ?? [] : []), ...(s.lead?.[w.kit] ?? []), ...s.names[w.kit], ...secondChoices(slot)].filter(n => w.pool.has(n)) }
const canLoad = (w: Who, slot: SlotId) => everyName(w, slot).some(n => loadable(n) && !(w.kit === 'body' && n === 'Low Box Step-Up'))
/** ...and one fit to lead a day, not a second choice. */
const canLead = (w: Who, slot: SlotId) => orderedNames(w, slot, { slot, tier: 1 }, false).some(n => w.pool.has(n) && loadable(n) && n !== 'Dumbbell Pullover')
  || (slot === 'SINGLE-LEG' && w.pool.has('Low Box Step-Up'))

/** The ladder that goes with a small piece of kit they have (Slot.ladderWith). */
const kitLadder = (w: Who, slot: SlotId) => SLOTS[slot].ladderWith?.find(l => l.steps.some(x => { const n = x.split(': ')[0]; return w.pool.has(n) && getExerciseEntry(n)!.equipment.includes(l.kit) }))

/**
 * WHERE THIS PERSON STANDS ON A SLOT'S LADDER IN THIS BLOCK: one step harder than the last, from the step their level begins on. One lower from 50, and a
 * step every second block for a learner from 60. While pregnant nobody moves up. `past`: blocks spent at the top of it, where the reps climb instead.
 */
function rungOf(w: Who, slot: SlotId): { name: string; cue?: string; past: number } | null {
  const s = SLOTS[slot], kit = kitLadder(w, slot)
  const ladder = kit?.steps ?? s.ladder, start = kit?.from ?? s.from
  if (!ladder || !start) return null
  const rungs = ladder.map((x, i) => { const [name, cue] = x.split(': '); return { name, cue, i } }).filter(x => w.pool.has(x.name))
  if (rungs.length === 0) return null
  const from = start[w.level][w.profile.gender === 'female' ? 1 : 0] - ((w.profile.age ?? 0) >= 50 ? 1 : 0), moved = w.pregnant ? 0 : w.older ? (w.block - 1) >> 1 : w.block - 1
  const at = Math.max(0, rungs.filter(x => x.i <= from).length - 1) + moved
  return { ...rungs[Math.min(at, rungs.length - 1)], past: Math.max(0, at - rungs.length + 1) }
}

/** A slot's names in the order this person meets them: the list for the kit, the lead's or the supported names first. */
function orderedNames(w: Who, slot: SlotId, place: Place, paired: boolean): string[] {
  const s = SLOTS[slot]
  const list = [
    ...(w.supported && s.supported ? s.supported : w.steady && s.steady ? s.steady : []),
    ...(place.tier === 1 && !w.supported ? s.lead?.[w.kit] ?? [] : []),
    ...(paired && !w.supported ? s.paired ?? [] : []),
    ...s.names[w.kit],
    ...(w.profile.injuries ?? []).flatMap(j => s.sore?.[j] ?? []),
  ]
  // 'start' brings a name to the front even where the kit's own list leads with another.
  return [...new Set(place.start && (!w.supported || place.only?.kits) ? [place.start, ...list] : list)]
}

/** The names after the list, best first. */
const secondChoices = (slot: SlotId): readonly string[] => [...(SLOTS[slot].orElse ?? []), ...(SLOTS[slot].last ?? [])]

interface Week {
  used: Map<string, SlotId>
  /** The first name each slot was given this week. */
  leads: Map<SlotId, string>
  /** The lead lift of each day, chosen before any day is filled: no accessory takes a later day's main lift. */
  mains: Map<string, string>
  /** The days each name is on. */
  on: Map<string, Set<string>>
  /** What each place held in the block before (none in the first), and what it holds in this one. */
  before?: Names
  now: Names
}
type Names = Map<string, Map<PlaceKey, { slot: SlotId; name: string }>>
const onDay = (week: Week, name: string, day: string) => { if (!week.on.has(name)) week.on.set(name, new Set()); week.on.get(name)!.add(day) }
/** The same leg lift on two days of a week is practice; on a third it is the only thing the week has to say. */
const MOST_DAYS = 2
const spentOn = (week: Week, name: string, day: string) => [...(week.on.get(name) ?? [])].filter(d => d !== day).length >= MOST_DAYS

/** Names this person can do in this place: in the pool, and (in the shortest session) not one side at a time where the list has another. */
const fitFor = (w: Who, place: Place, list: readonly string[]): string[] => list.filter(n => w.pool.has(n) && !((n === 'Hanging Leg Raises' || n === 'Towel Curl Hold') && healthCautionApplies(w.profile))
  && !(w.window === '20-30' && place.tier === 3 && EACH_SIDE.has(n) && !list.every(x => EACH_SIDE.has(x))))
const unkind = (w: Who, name: string) => (w.profile.injuries ?? []).some(j => UNKIND[j]?.includes(name))

function pick(w: Who, week: Week, day: Set<string>, date: string, slot: SlotId, place: Place, paired: boolean): { name: string } | { why: LeftOutWhy } {
  const free = (n: string) => !day.has(n)
  const theirs = (n: string) => week.used.get(n) === undefined || week.used.get(n) === slot
  const ordered = orderedNames(w, slot, place, paired)
  const lists = [ordered, SLOTS[slot].orElse ?? []]
  // NOTHING WITH A WEIGHT FOR IT: the ladder, whatever the kit. The same move on two days of a week is practice, and the next block's is harder.
  const rung = place.slot === slot && place.start && w.pool.has(place.start) && free(place.start) && !kitLadder(w, slot) ? null : rungOf(w, slot)
  if (rung && free(rung.name) && !canLoad(w, slot)) return { name: rung.name }
  const mostly = SLOTS[slot].trains.whole !== 'trunk' && slot !== 'V-PULL' && !(w.steady && slot === 'SINGLE-LEG')
  // (A weight before none, over both lists, even the same lift twice in a week: a second pair of names is no reason to train a lift with nothing.)
  for (const loaded of mostly ? [true, false] : [null]) for (const [i, list] of lists.entries()) {
    // (In the shortest session a small lift is done with both sides at once: one side at a time is twice the clock, and the place would go.)
    let can = fitFor(w, place, list).filter(n => loaded === null || loadable(n) === loaded)
    const kind = can.filter(n => !unkind(w, n))
    if (kind.length) can = kind
    else if (can.length && loaded && i === 0) continue
    if (loaded && SLOTS[slot].legs) { const fresh = can.filter(n => !spentOn(week, n, date)); if (fresh.length || (place.tier > 1 && !place.same && can.length)) can = fresh; else if (i === 0 && can.length && fitFor(w, place, lists[1]).some(n => loadable(n) && !spentOn(week, n, date))) continue }
    if (can.length === 0) continue
    let from: string[] = []
    if (place.tier === 1 || (place.tier === 2 && !w.learner && !(w.steady && slot === 'SINGLE-LEG'))) {
      // A BIG LIFT is chosen once, from what block 1 allows, and stays for the plan.
      const first = list.filter(n => w.firstPool.has(n) && can.includes(n))
      if (first.length) { can = [...first, ...can]; from = first }
    }
    if (place.tier > 1 && i === 0 && !w.learner && !place.same) {
      // A BIGGER LIFT STAYS FOR THE PLAN, as the main lifts do: a press or a row nobody repeats for three blocks cannot be seen to get stronger, and the last block is where it should. So do
      // the small ones, but for one a day at a new block (keptName, below). A learner keeps them all: practice is the point. (What is done with nothing in the hands has its ladder, and turns here.)
      const k = w.steady && slot === 'SINGLE-LEG' && unloaded(can[0]) && !loadable(can[0]) ? Math.min(1, w.block - 1) : place.tier === 2 || w.pregnant ? 0 : w.level === 'novice' ? (w.block - 1) >> 1 : w.block - 1
      const same = mostly || slot === 'SINGLE-LEG' ? can : can.filter(n => loadable(n) === loadable(can[0])), turn = (k + (SLOTS[slot].equals && w.kit === 'gym' && !place.start ? w.own : 0)) % same.length
      can = [...same.slice(turn), ...same.slice(0, turn), ...can.filter(n => !same.includes(n))]
    }
    const keep = (place.same || w.learner) && !place.vary
    // A learner's practice set of the week's squat is the same squat, never a new one.
    if (place.same && week.leads.has(slot) && can.includes(week.leads.get(slot)!) && free(week.leads.get(slot)!)) return { name: week.leads.get(slot)! }
    // A name of another slot's only when that is all there is, and never a day's main lift: the same press twice a week beats a day that loses one.
    const name = [from, can].map(of => (keep ? undefined : of.find(n => free(n) && !week.used.has(n))) ?? of.find(n => free(n) && theirs(n))).find(Boolean) ?? can.find(n => free(n) && ![...week.mains.values()].includes(n))
      // (A big leg lift with a weight is better done twice in a week than swapped for one with nothing in the hands.)
      ?? (SLOTS[slot].legs && loaded ? can.find(n => free(n) && !unloaded(n)) : undefined)
    if (name) return { name }
  }
  const last = fitFor(w, place, SLOTS[slot].last ?? []).find(free)
  if (last) return { name: last }
  const names = [...ordered, ...secondChoices(slot)]
  return { why: names.some(n => w.pool.has(n)) ? 'no_other_name' : whyNone(w, names) }
}

/** Trunk work has no weight to climb and no ladder: its holds get longer, and it stays and moves on with the small lifts. */
const stillTrunk = (slot: SlotId) => slot === 'TRUNK' || slot === 'ANTI-ROTATION'
/**
 * AT A NEW BLOCK ONE SMALL LIFT OF THE DAY MOVES ON, AND THE REST STAY (3 Jan 2027; it is how the owner's "accessories change at a new block" is kept): three blind
 * markers in a row called a day whose curls, raises and flyes all changed every month careless, and nobody can see a curl go up that is there for three weeks. A different place each
 * block, to the next name on its own list that is nowhere else in the week, at the same sets and reps. A novice's moves once, at the third block.
 */
function movesOn(w: Who, week: Week, day: string, places: readonly Place[], keyOf: (x: Place) => PlaceKey): { key: PlaceKey; name: string } | null {
  const was = week.before?.get(day)
  if (!was || w.learner || w.pregnant || (w.level === 'novice' && w.block !== 3)) return null
  const held = new Set([...week.before!.values()].flatMap(m => [...m.values()].map(x => x.name)))
  const could = places.flatMap(place => {
    const at = was.get(keyOf(place))
    if (!at || place.tier !== 3 || place.same || at.slot !== place.slot || !(loadable(at.name) || stillTrunk(at.slot))) return []
    const list = fitFor(w, place, orderedNames(w, place.slot, { ...place, start: undefined }, !!place.pair)).filter(n => (loadable(n) || stillTrunk(place.slot)) && !unkind(w, n)), i = list.indexOf(at.name)
    const next = [...list.slice(i + 1), ...list.slice(0, Math.max(0, i))].find(n => !held.has(n) && !week.used.has(n))
    return next ? [{ key: keyOf(place), name: next }] : []
  })
  return could.length ? could[(w.level === 'novice' ? 0 : w.block - 2) % could.length] : null
}

/** Which hard stop emptied the list: ask the engine's own filter again with one answer changed at a time. */
function whyNone(w: Who, names: string[]): LeftOutWhy {
  const opens = (over: Partial<UserProfile>, bans = w.bans) => {
    const late = (w.profile.plan_week?.late ?? false) && !('health_conditions' in over)
    const pool = poolOf({ ...w.profile, ...over }, w.block - 1, bans, late)
    return names.some(n => pool.has(n))
  }
  if (w.bans.length && opens({}, [])) return 'banned'
  if (w.profile.injuries?.length && opens({ injuries: [] })) return 'injury'
  if (isPregnant(w.profile) && opens({ health_conditions: [] })) return 'pregnancy'
  if (healthCautionApplies(w.profile) && opens({ health_conditions: [] })) return 'health'
  if (w.kit !== 'gym' && opens({ equipment_access: 'full_gym', kit_statements: undefined })) return 'kit'
  if (w.profile.injuries?.length && opens({ injuries: [], equipment_access: 'full_gym', kit_statements: undefined })) return 'injury'
  return opens({ training_experience: 'advanced', age: 30 }) ? 'level' : 'kit'
}

const WHY_WORDS: Record<LeftOutWhy, string> = {
  injury: 'every exercise for it loads a joint on the injuries list', pregnancy: 'every exercise for it is out during pregnancy', health: 'every exercise for it is out with the health tick',
  banned: 'every exercise for it is banned', kit: 'nothing for it with this kit', level: 'nothing for it at this level yet', no_other_name: 'its exercises are already in the week',
  time: 'no room in the time asked for', sets: 'the day is at its most working sets', recovery: 'low recovery trains fewer places', sport: 'the sport already trains it',
}

// ------------------------------------------------------------------------------------------------------------- the dose

const TIMED = (e: ExerciseEntry | undefined) => !!e && e.prescription_type !== 'reps'
/** What makes this move harder this block, where no weight can. */
const cueOf = (w: Who, slot: SlotId, name: string): string | undefined => {
  const e = getExerciseEntry(name)
  if (!e || (carriesExternalLoad(e) && !isBand(e)) || BODY_MOVES[name]) return undefined
  const rung = canLoad(w, slot) ? null : rungOf(w, slot)
  return rung?.name === name && !isBand(e) ? rung.cue ?? (rung.past > 0 ? HARDER[name] : undefined) : (w.block >= 3 && !w.pregnant && !isBand(e) ? HARDER[name] : w.block >= 2 && isBand(e) && !w.pregnant ? BAND_HARDER : undefined)
}
function isBand(e: ExerciseEntry): boolean { return e.equipment.includes('resistance band') && e.equipment.every(x => x === 'resistance band' || x === 'pull-up bar') }
/** What a move with no weight to add says where its weight would be: what makes it harder than last block, or what it is done with. */
export const unloadedWords = (e: ExerciseEntry, cue?: string): string => cue ?? (isBand(e) ? 'Band' : 'Bodyweight')
/** A lift heavy enough for the lead's low reps and long rest: a bar, or a pull-up. A pair of dumbbells or a pin leads at the middle range. */
const isHeavy = (e: ExerciseEntry | undefined) => !!e && (BODY_MOVES[e.name]?.lift === 'pull' || (isExternallyLoaded(e) && loadingMode(e) === 'barbell'))

function setsOf(w: Who, place: Place): number {
  const [t1, t2, t3] = SETS[w.goal][w.learner || ((w.profile.age ?? 0) >= 60 && w.window === '20-30') ? 'beginner' : w.level][w.window].split('').map(Number)
  if (place.sets === 'lead') return t1
  if (typeof place.sets === 'number') return place.sets
  if (place.slot === 'BALANCE') return HOLD.balanceSets
  if (place.late && w.block >= 3) return place.late
  // (Low recovery: two sets of every small lift, so each muscle is still trained and the week comes to about three quarters. Whole places had gone instead: no triceps, no side delts, no calves.)
  const base = place.tier === 1 ? t1 : place.tier === 2 ? t2 : w.lowRecovery ? Math.min(2, t3) : t3
  const min = WINDOWS[w.window].min
  if (base >= 4) return base
  const plus = place.more === 'muscle' ? w.goal === 'hypertrophy' && w.level !== 'beginner' && min >= 45
    : place.more === 'recovery' ? min >= 60 && !w.lowRecovery && (w.level === 'advanced' || (w.level === 'intermediate' && effectiveRecoveryCapacity(w.profile) === 'high')) : false
  return base + (plus ? 1 : 0)
}

function repsOf(w: Who, row: { slot: SlotId; name: string }, tier: 1 | 2 | 3): string {
  const entry = getExerciseEntry(row.name)
  if (row.slot === 'POWER') return row.name === 'Kettlebell Swings' ? '10' : '5'
  if (row.slot === 'JUMP') return '3'
  if (row.slot === 'ROTATION') return w.block < 3 ? '6' : '8'
  if (TIMED(entry)) return `${row.slot === 'BALANCE' ? HOLD.balance[w.block - 1] : row.slot === 'CARRY' && entry?.movement_pattern === 'carry' ? (w.older ? HOLD.carryOlder : HOLD.carry)[w.block - 1] : row.slot === 'TRUNK' || row.slot === 'ANTI-ROTATION' ? HOLD.trunk[w.block - 1] : HOLD.wall[w.block - 1]} s`
  const floor = repFloorOf(w.profile)
  if (entry && (!carriesExternalLoad(entry) || isBand(entry)) && !BODY_MOVES[row.name]) {
    const x = UNLOADED_REPS, upper = SLOTS[row.slot].trains.whole, rung = canLoad(w, row.slot) ? null : rungOf(w, row.slot)
    // (Off a ladder the reps climb a block and start again where the move gets harder; a band gets stronger every block.)
    const up = (isBand(entry) ? 0 : rung?.name === row.name ? rung.past : w.pregnant ? 0 : HARDER[row.name] ? (w.block - 1) % 2 : w.block - 1) * x.past
    const range = isBand(entry) ? x.band : tier === 3 ? x.small : SLOTS[row.slot].legs ? (EACH_SIDE.has(row.name) ? x.oneLeg : x.legs) : w.learner ? x.oneLeg : upper === 'front delts' ? x.overhead : upper === 'chest' ? x.press : x.row
    const [lo, hi] = range.split('-').map(n => Math.min(up > x.past ? 20 : x.most, Number(n) + up))
    return `${Math.max(Math.min(lo, hi - 2), floor)}-${Math.max(hi, floor + 2)}`
  }
  const sore = !!SLOTS[row.slot].legs && ['knees', 'lower_back', 'hips'].some(x => (w.profile.injuries ?? []).includes(x as never))
  // HOW HEAVY THE DAY'S FIRST LIFT IS, BY STYLE. Functional: fives to eights on a bar, sixes to tens on dumbbells. Hybrid: sixes to tens, on a bar where size is the goal. Bodybuilding: eights to twelves like the rest.
  const style = w.profile.training_style ?? 'hybrid', bar = isHeavy(entry) && w.level !== 'novice'
  const heavy = tier !== 1 || w.learner || w.steady || w.goal === 'conditioning' ? null : style === 'functional' ? (bar ? 'strong' as const : 'firm' as const) : style === 'hybrid' && (bar || w.goal === 'functional') ? 'firm' as const : null
  const kind = LIGHT.has(row.slot) ? 'light' : tier === 3 ? 'small' : BODY_MOVES[row.name] ? 'pull' : sore ? 'soreLegs' : w.learner ? 'learner' : tier === 1 && w.goal === 'conditioning' && w.level === 'advanced' && isHeavy(entry) ? 'sport' : heavy ?? 'big'
  const range = REPS[kind][w.block - 1]
  const [lo, hi] = range.split('-').map(Number)
  return withinReach(w, row.name, lo < floor ? `${floor}-${Math.max(hi, floor + 2)}` : range)
}

/** Reps left: the written number, or more where a health tick or late pregnancy caps the effort (the engine's own ceiling). */
function effortOf(w: Who, row: { slot: SlotId; name: string }, tier: 1 | 2 | 3, place: Place, late: boolean): string {
  const entry = getExerciseEntry(row.name)
  if (row.slot === 'BALANCE') return 'steady, not a struggle'
  if (row.slot === 'POWER' || row.slot === 'JUMP' || row.slot === 'ROTATION') return 'fast, stop when it slows'
  if (TIMED(entry)) return 'stop with 10 s in hand'
  const key: keyof typeof EFFORT = w.level === 'beginner' ? 'beginner' : w.learner || w.steady ? 'older' : w.level !== 'novice' && (w.goal === 'functional' || w.goal === 'conditioning') ? 'performance' : w.level === 'advanced' && w.goal === 'hypertrophy' && effectiveRecoveryCapacity(w.profile) === 'high' ? 'peak' : w.level
  const built = EFFORT[key][tier < 3 ? 0 : 1][w.block - 1], easier = w.block === 1 && w.goal === 'fat_loss'
  // (A split squat with nothing in the hands is practice for somebody from 50, and is called that.)
  const practice = (w.steady && SLOTS[row.slot].legs && !!entry && !carriesExternalLoad(entry))
  // (The first block that puts a weight in the hands for a lift on one leg is light: the balance is new, not the legs.)
  const said = place.easy ?? (practice || firstLoaded(w, row) ? '4' : easier ? EASIER_START[built] ?? built : built)
  const ceiling = Math.min(healthSetCeiling(w.profile, tier < 3) ?? 10, late ? LATE_PREGNANCY_SET_RPE_CEILING : 10)
  return parseInt(said, 10) < 10 - ceiling ? String(10 - ceiling) : said === LAST_SET && (ceiling < 9 || (/_compound$/.test(entry?.mechanics_tier ?? '') && row.slot !== 'TRUNK')) ? '2' : said
}

function restOf(w: Who, row: { slot: SlotId; name: string }, tier: 1 | 2 | 3, half: 1 | 2 | 0, tight = false): number {
  const min = WINDOWS[w.window].min
  // (Somebody training for conditioning in half an hour with no kit: pairs on a short rest are the conditioning.)
  if (half && w.goal === 'conditioning' && w.kit === 'body' && min < 30) return 30
  if (half) return min < 30 ? REST.quickPair : tier === 2 && min >= 45 && !tight ? REST.bigPair : REST.pair
  if (row.slot === 'BALANCE') return REST.balance
  if (row.slot === 'CARRY') return REST.carry
  if (row.slot === 'POWER' || row.slot === 'JUMP' || row.slot === 'ROTATION') return REST.power
  const e = getExerciseEntry(row.name)
  if (e && (!carriesExternalLoad(e) || isBand(e)) && !BODY_MOVES[row.name] && !TIMED(e)) return tier === 3 ? REST.delts : SLOTS[row.slot].legs ? REST.unloadedLegs : REST.unloaded
  const t = w.learner ? (min < 30 || (w.level === 'beginner' && min < 45) ? REST.learnerShort : REST.learner) : min < 30 ? REST.quick : min < 45 ? REST.short : min < 60 ? REST.standard : REST.long
  if (e && TIMED(e) && tier < 3) return REST.unloadedLegs
  const mode = ((e = getExerciseEntry(row.name)) => e && isExternallyLoaded(e) ? loadingMode(e) : null)()
  if (tier === 1 && mode !== 'dumbbell' && mode !== 'single_implement') return t.t1
  if (tier === 2 && row.slot === 'HINGE' && min >= 60 && !w.learner) return REST.hinge
  if (tier <= 2 || SLOTS[row.slot].legs) return SLOTS[row.slot].legs ? t.legs2 : t.upper2
  return DELTS.has(row.slot) ? (min >= 60 ? REST.standard.t3 : REST.delts) : row.slot === 'CURL' && min >= 30 && !(w.level === 'beginner' && min < 45) ? REST.curl : t.t3
}

// -------------------------------------------------------------------------------------------------------- one day

/** Minutes over the time asked for that a set off a pair can answer; past that a place goes. */
const TRIM_FOR = 8
/** Trunk work, carries, balance and fast work are at their dose: more of them is no better. Nor a row or a pulldown: the week's pulling is already in step with its pressing. */
const NO_MORE_SETS: ReadonlySet<SlotId> = new Set<SlotId>(['ROW', 'V-PULL', 'LAT-ISO', 'TRUNK', 'ANTI-ROTATION', 'ROTATION', 'CARRY', 'BALANCE', 'POWER', 'JUMP'])

/** A place on a day, or what stands in for it: how a place left out of one block is left out of all. */
type PlaceKey = string
const PRESSES: readonly SlotId[] = ['H-PRESS', 'INCLINE', 'V-PRESS', 'ONE-ARM PRESS'], PULLS: readonly SlotId[] = ['ROW', 'V-PULL', 'LAT-ISO']
interface Draft { place: Place; key: PlaceKey; slot: SlotId; name: string; /** One more set than written (the third block). */ extra?: number; /** Its pair rests a minute rather than longer, for the clock. */ tight?: true; next?: string }

const big = (r: { slot: SlotId; tier: number }) => r.tier === 1 || (r.tier === 2 && !!SLOTS[r.slot].legs)
const topRep = (reps: string) => Number(reps.replace(' s', '').split('-').pop())

/** Build-up sets: two or three before the lead lift, and one before the day's second heavy press. */
function buildUpsOf(w: Who, drafts: readonly Draft[]): number {
  const lead = drafts.find(d => d.place.tier === 1)
  const min = WINDOWS[w.window].min
  if (!lead) return drafts.length ? 1 : 0
  if (w.level === 'beginner') return 1
  if (w.learner || min < 30) return 2
  const second = drafts.some(d => d !== lead && d.place.tier === 2 && (d.slot === 'H-PRESS' || d.slot === 'INCLINE'))
  return (min >= 60 ? 3 : 2) + (second && min >= 45 ? 1 : 0)
}

function rowsOf(w: Who, drafts: readonly Draft[], late: boolean): BlueprintRow[] {
  const letters = new Map<string, string>()
  const pairOf = (d: Draft) => (d.place.pair && drafts.filter(o => o.place.pair === d.place.pair).length === 2 && !(w.learner && d.place.tier < 3) ? d.place.pair : null)
  return drafts.map((d, i) => {
    const pair = pairOf(d)
    if (pair && !letters.has(pair)) letters.set(pair, 'ABC'[letters.size])
    const half = pair ? (drafts.slice(0, i).some(o => o.place.pair === pair) ? 2 : 1) : 0
    const tier = d.place.tier, cue = cueOf(w, d.slot, d.name), was = d.place.was ?? d.place.slot
    return {
      slot: d.slot, ...(d.slot !== was ? { for: was } : {}), name: d.name, at: parseInt(d.key, 10), tier, essential: !!d.place.must,
      sets: setsOf(w, d.place) + (d.extra ?? 0), reps: repsOf(w, d, tier), eachSide: EACH_SIDE.has(d.name), rest: restOf(w, d, tier, half as 0 | 1 | 2, d.tight),
      effort: effortOf(w, d, tier, d.place, late), ...(cue ? { cue } : {}), ...(pair ? { pair: `${letters.get(pair)}${half}` } : {}), ...(d.next ? { next: d.next } : {}),
    }
  })
}

/** A hold is in seconds, a carry in metres (30 s is about 30 m), everything else in reps: the units the app logs each in. */
export function unitsOf(r: BlueprintRow): string {
  const s = /^(\d+) s$/.exec(r.reps)
  return !s ? r.reps : getExerciseEntry(r.name)?.prescription_type === 'distance_load' ? `${s[1]}m` : `${s[1]}s`
}

/** The same day on the app's clock, the one the card shows, with the least build-up it will have. */
function appMinutes(rows: readonly BlueprintRow[], warmup: readonly string[], cardio: number): number {
  const exercises = rows.map(r => ({ name: r.name, sets: r.sets, reps: unitsOf(r), rest: `${r.rest}s`, ...(r.pair ? { superset_label: r.pair } : {}) })) as Exercise[]
  const total_seconds = warmup.reduce((n, t) => n + (Number(/^(\d+) min/.exec(t)?.[1] ?? 0) * 60 || 40), 0) + RAMP_SET_SECONDS
  return estimateRequiredDaySeconds({ day: '', focus: '', exercises, warmup: { general: [], mobility: [], ramp_ups: [], total_seconds, coach_note: '' } } as WorkoutDay) / 60 + cardio
}
/** What the app counts for a build-up set with its rest. */
export const RAMP_SET_SECONDS = 75

/** The sheet's own clock. */
function clock(w: Who, rows: readonly BlueprintRow[], warmup: number, buildUps: number, cardio: number): BlueprintDay['minutes'] {
  const sec = (f: (r: BlueprintRow) => number) => rows.reduce((n, r) => n + f(r), 0) / 60
  const work = sec(r => r.sets * topRep(r.reps) * (r.reps.endsWith(' s') ? 1 : CLOCK.perRep) * (r.eachSide ? 2 : 1))
  const rests = sec(r => r.sets * r.rest), setup = sec(r => (big(r) ? CLOCK.setupBig : CLOCK.setupSmall)), built = (buildUps * CLOCK.buildUp) / 60
  const r1 = (n: number) => Math.round(n * 10) / 10
  const { min, aim } = WINDOWS[w.window]
  return { warmup, buildUps: r1(built), work: r1(work), rests: r1(rests), setup: r1(setup), cardio, total: Math.round(warmup + built + work + rests + setup + cardio), min, max: aim }
}

function applies(w: Who, place: Place, ctx: Ctx, lead: SlotId | undefined): boolean {
  const o = place.only
  if (!o) return true
  return (!o.goals || o.goals.includes(w.aim)) && (!o.levels || o.levels.includes(w.level)) && (!o.windows || o.windows.includes(w.window))
    && (!o.notWindows || !o.notWindows.includes(w.window)) && (!o.styles || o.styles.includes(w.profile.training_style ?? 'hybrid')) && (!o.kits || o.kits.includes(w.kit)) && (o.push === undefined || o.push === ctx.withPush) && (!o.days || (o.days === 'two') === ctx.twoDays) && (o.field === undefined || o.field === ctx.field) && (!o.lead || o.lead === lead)
}

/** The places of a day type that this person's day has, in order. */
function placesOf(w: Who, type: DayTypeId, ctx: Ctx, out: (slot: SlotId, why: LeftOutWhy) => void = () => {}): Place[] {
  const places: Place[] = []
  for (const raw of DAY_TYPES[type].places) {
    if (!applies(w, raw, ctx, places.find(x => x.tier === 1)?.slot)) continue
    if (raw.tier === 1 && places.some(x => x.tier === 1)) continue
    // A HARD SPORT TRAINS THE LEGS TOO: about a third of the gym's leg sets go, the second quad work and the calves.
    if (ctx.sport && !raw.must && (raw.slot === 'QUAD-2' || raw.slot === 'QUAD-ISO' || raw.slot === 'CALF' || raw.slot === 'JUMP')) { out(raw.slot, 'sport'); continue }
    places.push(raw)
  }
  const swap = (from: Place, over: Partial<Place>) => { const i = places.indexOf(from); places[i] = { ...from, start: undefined, key: from.key ?? String(DAY_TYPES[type].places.indexOf(from)), ...over } }
  const gone = (x: Place) => places.splice(places.indexOf(x), 1), at = (slot: SlotId, tier?: number) => places.find(x => x.slot === slot && (!tier || x.tier === tier))
  // (Low recovery's fewer places, from 45 minutes: the arms before a second pull, which Upper B has.)
  if (w.lowRecovery && type === 'Upper A' && WINDOWS[w.window].min >= 45) { const pull = at('V-PULL'); if (pull) gone(pull) }
  // NO LOADED HINGE (a sore lower back or hip): a hip thrust leads that day, and one day a week only. A second hinge leaves its sets to the day's curl, and the third
  // full-body day is led by the legs, so the back, the chest and the shoulders keep their sets.
  if (w.noHinge) {
    const lead = at('HINGE', 1), second = at('HINGE', 2), thrust = at('THRUST', 1)
    if (lead || second) out('HINGE', 'injury')
    const curl = at('CURL'), iso = at('QUAD-ISO')
    if (curl && !curl.sets && WINDOWS[w.window].min >= 45) swap(curl, { sets: 4, pair: undefined }); if (iso) gone(iso)
    if (lead) { const other = at('THRUST'); if (other) gone(other); swap(lead, { slot: 'THRUST', was: 'HINGE' }) }
    if (second) { if (/^Lower A/.test(type)) gone(second); else swap(second, { slot: 'THRUST', was: 'HINGE' }) }
    if (thrust && /^C /.test(type)) { for (const slot of ['SQUAT', 'QUAD-2'] as const) { const twin = at(slot); if (twin) gone(twin) } swap(thrust, { slot: canLoad(w, 'SQUAT') ? 'SQUAT' : 'SINGLE-LEG', vary: true }) }
  }
  // (The hinge itself is still taught, with nothing in the hands: everyday strength needs it.)
  if (w.noHinge && w.goal === 'functional' && /^B /.test(type) && !at('HINGE') && canDo(w.profile, 'Single-Leg RDL (Bodyweight)') && w.firstPool.has('Single-Leg RDL (Bodyweight)')) places.splice(1, 0, { slot: 'HINGE', tier: 3, sets: 2, must: true, key: '0 taught' })
  // PREGNANT: nothing heavy on the lap or the stomach, and no lying back under it, so no hip thrust at any stage. The legs lead that day, seated or held in front.
  if (w.pregnant) for (const x of places.filter(p => p.slot === 'THRUST')) {
    if (x.tier > 1) { if (SLOTS['GLUTE-ISO'].names[w.kit].some(n => w.pool.has(n))) swap(x, { slot: 'GLUTE-ISO', tier: 3, sets: 2 }); else gone(x); continue }
    for (const twin of places.filter(p => p !== x && (p.slot === 'SQUAT' || p.slot === 'QUAD-2'))) gone(twin)
    swap(x, { slot: 'SQUAT', start: w.kit === 'gym' ? 'Leg Press' : 'Goblet Squats', vary: true })
  }
  // A GOBLET SQUAT RUNS OUT OF HANDS LONG BEFORE THE LEGS: past a novice with dumbbells and no bar, a split squat leads and the goblet squat follows it.
  const squat = at('SQUAT', 1)
  if (squat && (w.kit === 'home' || w.kit === 'dumbbell') && (w.level === 'intermediate' || w.level === 'advanced') && !w.pool.has('Barbell Squats') && canLoad(w, 'SINGLE-LEG') && !w.supported) {
    const other = at('QUAD-2') ?? at('SINGLE-LEG')
    if (other) swap(other, { slot: 'SQUAT', was: other.slot, tier: 2 })
    swap(squat, { slot: 'SINGLE-LEG', was: 'SQUAT' })
  }
  // NOTHING UNLOADED LEADS A DAY THAT HOLDS A LOADED LIFT (a band pulldown at home, a floor bridge): the two change places.
  const lead = places.find(x => x.tier === 1), loads = (x: Place) => canLead(w, x.slot)
  if (lead && w.kit !== 'body' && !loads(lead)) {
    const better = places.find(x => x !== lead && x.tier === 2 && x.must && SLOTS[x.slot].trains.whole === SLOTS[lead.slot].trains.whole && loads(x)) ?? places.find(x => x !== lead && x.tier === 2 && x.must && !!SLOTS[x.slot].legs === !!SLOTS[lead.slot].legs && loads(x))
      // (Nothing loaded all day: a push-up or a row off a table leads before a band does.)
      ?? (everyName(w, lead.slot).every(n => isBand(getExerciseEntry(n)!)) ? places.find(x => x !== lead && x.tier === 2 && x.must && everyName(w, x.slot).some(n => !isBand(getExerciseEntry(n)!))) : undefined)
    if (better) { const a = { slot: lead.slot, was: lead.was }, b = { slot: better.slot, start: better.start, was: better.was }; swap(better, a); swap(lead, b) }
  }
  // (Balance from 60 on every day, and from 50 once a week where the goal is everyday strength.)
  if (((w.profile.age ?? 0) >= 60 || (w.steady && w.goal === 'functional' && /^A /.test(type))) && places.length && !places.some(x => x.slot === 'BALANCE')) places.push({ slot: 'BALANCE', tier: 3, must: true })
  return places
}

function buildDay(w: Who, week: Week, day: string, type: DayTypeId, ctx: Ctx & { late: boolean; fighter: boolean; cardio?: BlueprintCardio & { least?: number } }, leftOut: LeftOut[], gone: Map<PlaceKey, LeftOutWhy>, more: Map<PlaceKey, number>): BlueprintDay {
  const spec = DAY_TYPES[type], keyOf = (x: Place): PlaceKey => x.key ?? String(spec.places.indexOf(x))
  const out = (slot: SlotId, why: LeftOutWhy) => leftOut.push({ day, slot, why, words: WHY_WORDS[why] })
  // A place one block had no room for is not in the day in any block: the day keeps its shape for the whole plan.
  const places = placesOf(w, type, ctx, out).filter(x => { const why = gone.get(keyOf(x)); if (why) out(x.slot, why); return !why })

  // 1. A name for every place, in the order trained.
  const today = new Set<string>()
  let drafts: Draft[] = []
  const take = (place: Place, key: PlaceKey, slot: SlotId, name: string) => {
    const next = [...orderedNames(w, slot, place, !!place.pair && !w.learner), ...secondChoices(slot)].find(n => n !== name && w.pool.has(n) && !today.has(n))
    today.add(name); drafts.push({ place, key, slot, name, ...(next ? { next } : {}) })
  }
  const moving = movesOn(w, week, day, places, keyOf)
  for (const place of places) {
    const paired = !!place.pair && !w.learner
    // (A ladder's move gets harder a block at a time, and a weight comes before none as soon as there is one: those are read afresh below.)
    const was = week.before?.get(day)?.get(keyOf(place)), stays = was && (moving?.key === keyOf(place) ? moving.name : was.name)
    if (was && was.slot === place.slot && place.tier === 3 && (loadable(was.name) || stillTrunk(was.slot)) && w.pool.has(stays!) && !today.has(stays!) && !spentOn(week, stays!, day)) { take(place, keyOf(place), place.slot, stays!); continue }
    const led = place.tier === 1 ? week.mains.get(day) : undefined, main = led && (week.used.get(led) === place.slot || everyName(w, place.slot).includes(led)) ? led : undefined
    const got = main ? { name: main } : pick(w, week, today, day, place.slot, place, paired)
    // (Nothing with a weight here, and the slot behind it has: that one, past a beginner. A day's lead has been chosen already.)
    const behind = 'name' in got && !main && w.level !== 'beginner' && w.kit !== 'body' && !loadable(got.name) && place.slot !== 'V-PULL' && place.slot !== 'ROW' && !(w.steady && place.slot === 'SINGLE-LEG') ? SLOTS[place.slot].standIn?.[0] : undefined
    const weighted = behind && !places.some(x => x !== place && x.slot === behind) && canLoad(w, behind) ? pick(w, week, today, day, behind, { ...place, slot: behind, start: undefined }, paired) : undefined
    if (weighted && 'name' in weighted && loadable(weighted.name)) { take(place, keyOf(place), behind!, weighted.name); continue }
    if ('name' in got) { take(place, keyOf(place), place.slot, got.name); continue }
    let stood = false
    for (const [i, slot] of (SLOTS[place.slot].standIn ?? []).entries()) {
      // Once on a day: a lower day that already has its curl does not get a second one.
      if (i > 0 && (places.some(x => x.slot === slot) || drafts.some(d => d.slot === slot))) continue
      if (i > 1 && drafts.some(d => d.place.slot === place.slot && d.slot === SLOTS[place.slot].standIn![i - 1])) continue
      if (i === 0 && slot !== 'ROW' && places.some(x => x !== place && x.slot === slot)) continue
      const key = `${keyOf(place)} ${slot}`
      if (gone.has(key)) { out(slot, gone.get(key)!); continue }
      const other: Place = i === 0 ? { ...place, slot, start: undefined } : { slot, tier: 3, must: WINDOWS[w.window].min >= 30 && !w.lowRecovery ? place.must : undefined }
      const alt = i === 0 && led && week.used.get(led) === slot ? { name: led } : was?.slot === slot && place.tier === 3 && w.pool.has(was.name) && !today.has(was.name) ? { name: was.name } : pick(w, week, today, day, slot, other, paired)
      if ('name' in alt) { take({ ...other, slot: place.slot }, key, slot, alt.name); stood = true }
    }
    out(place.slot, got.why)
    const names = drafts.filter(d => d.place.slot === place.slot && d.slot !== place.slot).map(d => SLOTS[d.slot].word.toLowerCase())
    if (stood) leftOut[leftOut.length - 1].words += `, so ${names.join(' and ')} ${names.length > 1 ? 'take' : 'takes'} its place`
  }

  // (Where a push-up had to stand in for an overhead press, the day's trunk hold is the first to go if the clock is short: a push-up is held by the trunk too.)
  if (drafts.some(d => d.slot === 'H-PRESS' && (d.place.slot === 'V-PRESS' || d.place.slot === 'ONE-ARM PRESS'))) drafts = drafts.map(d => (d.slot === 'ANTI-ROTATION' ? { ...d, place: { ...d.place, must: undefined } } : d))

  // 2. Fit it: the most places for the window, the set cap, then the clock. The lowest non-essential place goes, whole.
  const win = WINDOWS[w.window]
  const drop = (why: LeftOutWhy): boolean => {
    // (Under 45 minutes the clock wins: the last small lift goes too, never under three places.)
    const spare = (d: Draft) => !d.place.must, small = (d: Draft) => why === 'time' && win.min < 45 && drafts.length > 3 && d.place.tier === 3 && d.slot !== 'BALANCE' && !((d.slot === 'TRUNK' || d.slot === 'ANTI-ROTATION') && w.goal === 'fat_loss'), can = drafts.some(spare) ? spare : small
    for (let i = drafts.length - 1; i >= 0; i--) if (can(drafts[i])) { out(drafts[i].slot, why); gone.set(drafts[i].key, why); today.delete(drafts[i].name); drafts = drafts.filter((_, k) => k !== i); return true }
    return false
  }
  const most = () => {
    const pairs = new Set(rowsOf(w, drafts, ctx.late).flatMap(r => (r.pair ? [r.pair[0]] : []))).size
    return Math.min(pairs >= 3 ? win.pairs3 : win.places, w.learner ? MOST_PLACES_LEARNER : 99, ctx.fighter ? MOST_PLACES_FIGHTER : 99)
  }
  // (A few jumps before a heavy squat are part of getting ready for it, not a place.)
  while (drafts.filter(d => !(ctx.fighter && d.slot === 'JUMP')).length > most() && drop('time'));
  // (Three quarters of the places for low recovery, never under four: a 20-30 minute day is already the least worth doing; nor under five from 45 minutes, which is what three quarters of a full day's sets come to.)
  // (Not for a fighter whose recovery is low only because of the classes: their three days are written for that already.)
  if (w.lowRecovery && !(ctx.fighter && w.profile.recovery_capacity !== 'low')) { const keep = win.min >= 45 ? 7 : win.min >= 30 ? 5 : 4; while (drafts.length > keep && drop('recovery')); }
  const cap = sessionSetCap(w.profile, w.level)
  const working = () => rowsOf(w, drafts, ctx.late).reduce((n, r) => n + (r.slot === 'BALANCE' ? 0 : r.sets), 0)
  while (cap != null && working() > cap && drop('sets'));

  const warm = Math.max(win.warmup + (spec.legsLead && win.min >= 60 ? 1 : 0), w.older && win.min >= 30 ? CLOCK.olderWarmup : 0) + (w.pregnant ? CLOCK.pelvicFloor : 0)
  let cardio: BlueprintCardio | undefined = ctx.cardio ? (({ least: _l, ...c }) => c)(ctx.cardio) : undefined
  const time = () => clock(w, rowsOf(w, drafts, ctx.late), warm, buildUpsOf(w, drafts), cardio?.minutes ?? 0)
  // (A later block's names may be a minute or two slower, one side at a time: that never costs a place.)
  const room = win.aim + (w.block > 1 ? 2 : 0)
  // A few minutes over, and a pair gives a set off both halves before a place goes: small lifts first, never under two, and the same in every block.
  const mated = (d: Draft) => !!d.place.pair && drafts.some(o => o !== d && o.place.pair === d.place.pair)
  for (const d of drafts) { if (more.get(d.key) === -1 && (mated(d) || win.min < 45)) d.extra = -1; if (more.has(`${d.key} rest`)) d.tight = true }
  const trim = (): boolean => {
    const big = w.learner || win.min < 45 ? [] : drafts.filter(o => o.place.tier === 2 && o.place.pair && !o.tight && drafts.some(x => x !== o && x.place.pair === o.place.pair))
    for (const o of big) { o.tight = true; more.set(`${o.key} rest`, -1) }
    if (big.length) return true
    for (const tier of [3, 2] as const) for (const d of [...drafts].reverse()) {
      const both = drafts.filter(o => d.place.pair && o.place.pair === d.place.pair)
      // (The press and the pull keep their third set while there is small work to give up instead: two sets of a bench beside three of a calf raise is the wrong way round.)
      if (tier === 2 && drafts.some(o => !o.place.must)) return false
      if (d.place.tier !== tier || both.length !== 2 || (w.learner && tier < 3) || both.some(o => o.extra || setsOf(w, o.place) < 3)) continue
      for (const o of both) { o.extra = -1; more.set(o.key, -1) }
      return true
    }
    return false
  }
  for (;;) {
    if (time().total <= room) break
    if (time().total <= room + TRIM_FOR && trim()) continue
    if (cardio && ctx.cardio?.least && cardio.minutes > ctx.cardio.least) { cardio = { ...cardio, minutes: cardio.minutes - 1 }; continue }
    // (The sport week's hard day keeps five lifts: past that its rounds are a session of their own, later the same day.)
    if (ctx.fighter && cardio && ctx.cardio?.rounds && drafts.filter(d => d.slot !== 'JUMP').length <= 5) { cardio = undefined; continue }
    // (The lifts a day cannot do without, and its cardio, do not always fit one hour: the cardio is then a session of its own.)
    // (...and where three lifts are all there is, the one done a side at a time gives up its third set.)
    const long = win.min < 45 ? [...drafts].reverse().find(d => d.place.tier > 1 && !d.extra && !mated(d) && EACH_SIDE.has(d.name) && setsOf(w, d.place) > 2) : undefined
    if (long && !drafts.some(d => !d.place.must)) { long.extra = -1; more.set(long.key, -1); continue }
    if (!drop('time')) { if (cardio && ctx.cardio?.rounds) { cardio = undefined; continue } break }
  }
  // (The sets a day short of its time was given, below: the same in every block, and in none where one block has no room for them.)
  for (const d of drafts) if (more.get(d.key) === 1) d.extra = 1
  const overCap = () => cap != null && working() > cap
  for (const d of [...drafts].reverse()) if (d.extra === 1 && (time().total > room || overCap())) for (const o of drafts) if (o === d || (d.place.pair && o.place.pair === d.place.pair)) { delete o.extra; more.set(o.key, 0) }
  // The third block's extra set on the week's one peak lift, only where the day has the time for it.
  const lead = drafts.find(d => d.place.tier === 1)
  if (lead && lead.name === w.peak && setsOf(w, lead.place) < 5) {
    lead.extra = THIRD_BLOCK_SET.sets
    if (time().total > win.aim || (cap != null && working() > cap)) delete lead.extra
  }
  // A DAY SHORT OF THE TIME ASKED FOR, on the clock he sees, gets one more set on its lifts: small ones from the top, then the rest, each once and never past
  // four, a pair together. Work from the sheet and never filler, so not for a beginner (the set cap), low recovery, or a window of 90 minutes, where the day is done before the clock is.
  const short = () => appMinutes(rowsOf(w, drafts, ctx.late), warmupOf(w, spec, rowsOf(w, drafts, ctx.late), warm, 1).items, cardio?.minutes ?? 0) < win.min + 0.5
  // (Everyday strength: the bigger lifts first. Four light sets of a dumbbell curl are not what makes anybody strong.)
  if (!w.learner && !w.lowRecovery && win.min <= 60 && !ctx.fighter) for (const tier of / perform$/.test(type) ? [2, 3] as const : [3, 2] as const) for (const d of drafts) {
    if (d.place.tier !== tier || d.extra || d === lead || more.has(d.key) || NO_MORE_SETS.has(d.slot) || setsOf(w, d.place) >= 4 || !short()) continue
    const both = drafts.filter(o => o === d || (d.place.pair && o.place.pair === d.place.pair))
    if (both.some(o => NO_MORE_SETS.has(o.slot))) continue
    // (Never a press past the day's pulling: the week's rows and pulldowns are written level with it.)
    const has = (slots: readonly SlotId[]) => rowsOf(w, drafts, ctx.late).filter(r => slots.includes(r.slot)).reduce((n, r) => n + r.sets, 0)
    if (both.some(o => PRESSES.includes(o.slot)) && has(PULLS) > 0 && has(PRESSES) >= has(PULLS)) continue
    for (const o of both) { o.extra = 1; more.set(o.key, 1) }
    if (time().total > room || overCap()) for (const o of both) { delete o.extra; more.set(o.key, 0) }
  }
  // MUSCLE GAIN GROWS: a small lift on two sets takes a third from the second block, a pair together, where every later block has the time and the cap for it.
  if (w.goal === 'hypertrophy' && !w.lowRecovery && w.block > 1) for (const d of drafts) {
    const both = drafts.filter(o => o === d || (d.place.pair && o.place.pair === d.place.pair))
    if (d.place.tier !== 3 || both.some(o => o.extra || NO_MORE_SETS.has(o.slot) || setsOf(w, o.place) !== 2 || more.get(`${o.key} grow`) === 0)) continue
    for (const o of both) o.extra = 1
    if (time().total > win.aim || overCap()) for (const o of both) { delete o.extra; more.set(`${o.key} grow`, 0) }
  }
  // Balance opens the day, in the warm-up and on fresh legs. Unpaired trunk work, then a carry, finish it, so nothing that needs a fresh trunk or grip comes after them.
  const mate = (d: Draft) => (d.place.pair ? drafts.find(o => o !== d && o.place.pair === d.place.pair) : undefined)
  const alone = (d: Draft) => (d.slot === 'BALANCE' ? -1 : d.slot === 'CARRY' ? 2 : (d.slot === 'TRUNK' || d.slot === 'ANTI-ROTATION') && !mate(d) ? 1 : 0)
  const finish = (d: Draft) => (mate(d) ? Math.max(alone(d), alone(mate(d)!)) : alone(d))
  drafts = drafts.map((d, i) => ({ d, i })).sort((x, y) => finish(x.d) - finish(y.d) || x.i - y.i).map(x => x.d)
  for (const d of drafts) { if (!week.used.has(d.name)) week.used.set(d.name, d.slot); onDay(week, d.name, day) }
  week.now.set(day, new Map(drafts.map(d => [d.key.split(' ')[0], { slot: d.slot, name: d.name }])))
  for (const d of drafts) if (!week.leads.has(d.slot)) week.leads.set(d.slot, d.name)

  const rows = rowsOf(w, drafts, ctx.late), minutes = time()
  const timeNote = rows.length === 0 ? undefined
    : minutes.total > win.aim + 2 ? `The lifts this day cannot do without take about ${minutes.total} minutes on their own.`
    : minutes.total >= win.min ? undefined
    : w.lowRecovery ? 'Shorter on purpose: low recovery trains about three quarters of the work.'
      : w.level === 'beginner' ? 'Shorter on purpose: a beginner has had enough by here, and more sets would not add anything.'
        : leftOut.some(l => l.day === day && l.why !== 'time') ? 'Shorter than the time asked for: some of the day has no exercise for this kit or these injuries, and nothing is put in to fill it.'
          : 'Shorter than the time asked for: the work is done, and nothing is put in to fill the rest.'
  const lifts = rows.filter(r => r.tier < 3).map(r => SLOTS[r.slot].words?.[r.name] ?? SLOTS[r.slot].word)
  return { day, type, title: spec.named ? `${spec.title} (${[...new Set(lifts)].slice(0, 3).join(', ')})` : spec.title, warmup: warmupOf(w, spec, rows, warm, buildUpsOf(w, drafts), dayIndex(day)), rows, ...(cardio ? { cardio } : {}), minutes, ...(timeNote ? { timeNote } : {}) }
}

function warmupOf(w: Who, spec: (typeof DAY_TYPES)[DayTypeId], rows: readonly BlueprintRow[], minutes: number, buildUps: number, nth = 0): BlueprintDay['warmup'] {
  const x = WARMUP_EXTRAS, list = WARMUPS[spec.warmup]
  const can = (n: string) => w.pool.has(n), unkind = (n: string) => (w.profile.injuries ?? []).some(j => UNKIND[j]?.includes(n))
  const careful = w.older || w.supported && w.level !== 'beginner'
  const pulse = [...(careful ? x.olderPulse : []), ...list.pulse].find(can) ?? x.noMachine
  const gentle = (n: string) => (w.level === 'beginner' ? x.beginner[n] ?? n : n)
  let drills = [...new Set([...(careful ? [x.olderDrill] : []), ...list.drills].map(gentle))].filter(n => can(n) && !unkind(n) && !rows.some(r => r.name === n)).slice(0, minutes <= 4 ? 2 : 3)
  if (spec.named && can(x.fullBody) && !drills.includes(x.fullBody)) drills = [...drills.slice(0, -1), x.fullBody]
  // REHAB FOR EVERY JOINT ON THE INJURIES LIST, EVERY SESSION (the owner's ruling; a knee's on leg days only, 2 Nov 2026): one small drill each, the gentlest the
  // catalogue marks for that joint, a different one on the next day where there is one. Prep, never a working set.
  const joints = (w.profile.injuries ?? []).map(j => [...getFlaggedJoints([j])]).filter(j => j.length && (!j.includes('knee') || !!spec.legsLead))
  const rehab = joints.flatMap(j => {
    const all = [...w.pool.values()].filter(e => isIndicatedFor(e, new Set(j)) && !unkind(e.name) && e.mechanics_tier !== 'tier2_compound' && !rows.some(r => r.name === e.name) && !drills.includes(e.name))
    const first = all.filter(e => e.mechanics_tier === 'primer'), quad = j.includes('knee') ? all.filter(e => e.movement_pattern === 'isolation_quad') : [], from = quad.length ? quad : first.length ? first : all
    const least = Math.min(...from.map(e => e.avg_duration_seconds)), gentle = from.filter(e => e.avg_duration_seconds <= least * 1.25)
    return gentle.length ? [gentle[(nth + w.block) % gentle.length].name] : []
  })
  const dose = (n: string) => rehab.includes(n) ? `${n} x ${TIMED(getExerciseEntry(n)) ? '30 s' : EACH_SIDE.has(n) || getExerciseEntry(n)?.unilateral ? '12 each side' : '15'}` : `${n} x ${n === x.olderDrill ? '6 each side' : n === 'Leg Swings' ? '10 each side' : n === x.fullBody ? '15' : '10'}`
  return { minutes, items: [`${minutes <= 5 ? 2 : w.older ? 4 : 3} min easy ${pulse}`, ...(rehab.length > 1 ? [...drills.slice(0, 1), ...drills.slice(1).slice(-1)] : drills).map(dose), ...[...new Set(rehab)].map(dose)], buildUps }
}

// ------------------------------------------------------------------------------------------------------------ the week

const notCovered = (why: string): NotCovered => ({ covered: false, why })
const upcoming = (d: string, n: number) => WEEK[(dayIndex(d) + n + 7) % 7]

/** The three gym days of a hard-sport week: all the hard work on one day, the easy day where it is needed most. */
function sportDays(days: readonly string[], sport: ReadonlySet<number>): DayTypeId[] {
  const hard = (d: string) => sport.has(dayIndex(d))
  const restAfter = (d: string) => { let n = 0; while (n < 7 && !days.includes(upcoming(d, n + 1)) && !hard(upcoming(d, n + 1))) n++; return n }
  const best = (list: readonly string[], score: (d: string) => number) => [...list].sort((a, b) => score(b) - score(a) || days.indexOf(a) - days.indexOf(b))[0]
  const onClass = days.filter(hard), after = days.filter(d => hard(upcoming(d, -1)))
  const legs = best(onClass.length ? onClass : after.length ? after : days, restAfter)
  const left = days.filter(d => d !== legs)
  // The easy day: between two hard nights, else the day before one, else the day after the hard gym day.
  const easy = left.length > 1 ? best(left, d => (hard(upcoming(d, -1)) && hard(upcoming(d, 1)) ? 4 : 0) + (hard(d) ? 3 : hard(upcoming(d, 1)) ? 2.5 : 0) + (upcoming(d, -1) === legs ? 2 : 0)) : null
  const power = left.find(d => d !== easy)
  return days.map(d => (d === legs ? 'Hard Gym' : d === power ? 'Upper and Power' : d === easy ? 'Easy Day' : 'Easy Aerobic'))
}

function typeOf(w: Who, day: SplitDay): DayTypeId {
  const version = w.profile.training_style === 'functional' ? 'perform' : VERSION_OF_GOAL[w.goal]
  if (day === 'A' || day === 'A2' || day === 'B' || day === 'C') return `${day} ${w.learner ? (w.older ? 'older' : 'learner') : w.kit === 'body' ? (w.goal === 'conditioning' && w.window === '20-30' ? 'circuit' : 'body') : version}` as DayTypeId
  const perform = version === 'perform'
  const map: Record<Exclude<SplitDay, 'A' | 'A2' | 'B' | 'C'>, DayTypeId> = {
    UA: perform ? 'Upper A perform' : 'Upper A', UB: perform ? 'Upper B perform' : 'Upper B', LA: perform ? 'Lower A perform' : 'Lower A', LB: perform ? 'Lower B perform' : 'Lower B',
    PUSH: 'Push', PUSH2: 'Push 2', PULL: 'Pull', PULL2: 'Pull 2', ARMS: 'Arms', RA: 'Run A', RB: 'Run B', R1: 'Run One', EASY: perform && !w.learner && !w.lowRecovery && !w.pregnant ? 'Goal Cardio' : 'Easy Aerobic', GOAL: 'Goal Cardio',
  }
  return map[day]
}

/**
 * THE PLAN: a loading week of each of the four blocks. Same person, same plan, every time. A place that one block has no room for is
 * left out of all four, so a day keeps its shape and only the names, the reps and the weights move.
 */
export function blueprintBlocks(chosen: UserProfile, options: BlueprintOptions = {}): BlueprintWeek[] | NotCovered {
  const gone = new Map<string, Map<PlaceKey, LeftOutWhy>>(), more = new Map<string, Map<PlaceKey, number>>(), pools = new Map<string, Map<string, ExerciseEntry>>(), names = new Map<number, Names>()
  for (;;) {
    const size = () => [...gone.values()].reduce((n, m) => n + m.size, 0) + [...more.values()].reduce((n, m) => n + [...m.values()].reduce((a, v) => a + (v === 1 ? 1 : v ? 1e6 : 1000), 0), 0), before = size(), weeks: BlueprintWeek[] = []
    for (const block of [1, 2, 3, 4]) { const w = weekOf(chosen, block, options, gone, more, pools, names); if (!w.covered) return w; weeks.push(w) }
    if (size() === before) return weeks
  }
}
/** One block's loading week (1 to 4). */
export function blueprintWeek(chosen: UserProfile, block = 1, options: BlueprintOptions = {}): BlueprintWeek | NotCovered {
  const plan = blueprintBlocks(chosen, options)
  return Array.isArray(plan) ? plan[Math.min(4, Math.max(1, Math.round(block))) - 1] : plan
}
/** The person as the sheet reads them in one block. */
function whoOf(chosen: UserProfile, b: number, bans: string[], late: boolean, pools: Map<string, Map<string, ExerciseEntry>> = new Map()): Who {
  const profile = withRestDay(chosen, bans), level: Level = knownLevelOf(profile) ?? 'beginner'
  const older = (profile.age ?? 0) >= 60 && (level === 'beginner' || level === 'novice')
  const window: SessionDuration = WINDOWS[profile.session_duration_preference] ? profile.session_duration_preference : '45-60'
  const poolFor = (q: UserProfile, block: number) => { const key = `${block}|${late}`; const was = pools.get(key); if (was) return was; const made = poolOf(q, block, bans, late); pools.set(key, made); return made }
  const p: UserProfile = { ...profile, sheet_prices: true, plan_week: { block: b - 1, late } }
  // (Dumbbells and a bench with no bar are the sheet's home kit; the engine's own word for them is its dumbbell one, and a bench owner was pressed on the floor.)
  const tier = KIT[equipmentTierFor(profile) ?? 'full_gym'] ?? 'gym', owns = kitOf(profile)?.items, kit: Kit = tier === 'dumbbell' && owns?.has('dumbbells') && (owns.has('bench') || owns.has('incline_bench')) ? 'home' : tier, pool = poolFor(p, b - 1), firstPool = poolFor(p, 0), everyHinge = [...SLOTS.HINGE.names[kit], ...(level === 'beginner' || older ? SLOTS.HINGE.supported! : []), ...(level === 'beginner' || older ? [] : SLOTS.HINGE.lead?.[kit] ?? [])]
  const goal = (profile.fitness_goal ?? 'hypertrophy') as Goal
  return {
    profile: p, block: b, level, goal, aim: goal === 'hypertrophy' && profile.training_style === 'functional' && (level === 'beginner' || older) ? 'functional' : goal, window, kit,
    pregnant: isPregnant(profile), noHinge: !everyHinge.some(n => firstPool.has(n)), learner: level === 'beginner' || older, older, supported: level === 'beginner' || older || (profile.injuries ?? []).includes('lower_back'),
    lowRecovery: effectiveRecoveryCapacity(profile) === 'low', bans, pool, firstPool,
    steady: level === 'novice' && (profile.age ?? 0) >= 50, own: [...`${profile.id ?? ''}|${profile.gender ?? ''}|${profile.height_cm ?? ''}`].reduce((n, c) => (n * 31 + c.charCodeAt(0)) >>> 0, 7),
  }
}

// --------------------------------------------------------------------------------------- one place, for a change to a saved plan

/** A place of a saved plan: its slot, its tier and the sets it has. */
export interface SavedPlace { slot: SlotId; tier: 1 | 2 | 3; sets: number; pair?: string; /** The day's sheet, where the caller knows it. */ type?: string; /** The sheet's block, likewise. */ block?: number }
/** What a place may hold, best first: its own list for this person in this block, then its second choices, then what stands in for it. Every name is one the engine's own filter allows. */
export function namesForPlace(chosen: UserProfile, place: SavedPlace, bans: readonly string[] = []): string[] {
  const w = whoOf(chosen, place.block ?? Math.min(4, (chosen.plan_week?.block ?? 0) + 1), withStandingExclusions([...bans]), chosen.plan_week?.late ?? isPregnant(chosen))
  const written = DAY_TYPES[place.type as DayTypeId]?.places.find(x => x.slot === place.slot && x.tier === place.tier) ?? { slot: place.slot, tier: place.tier }
  const list = (slot: SlotId) => [...(canLoad(w, slot) ? [] : [rungOf(w, slot)?.name ?? '']), ...orderedNames(w, slot, slot === place.slot ? written : { slot, tier: place.tier }, !!place.pair && !w.learner), ...secondChoices(slot)]
  return [...new Set([place.slot, ...(SLOTS[place.slot].standIn ?? []).slice(0, 1)].flatMap(list))].filter(n => w.pool.has(n))
}
/** The dose a name takes in a place: the reps, rest and effort the sheet writes for it, at the sets the place has. */
export function rowForPlace(chosen: UserProfile, block: number, place: SavedPlace, name: string): BlueprintRow {
  const late = chosen.plan_week?.late ?? false, w = whoOf(chosen, block, [], late), written = DAY_TYPES[place.type as DayTypeId]?.places.find(x => x.slot === place.slot && x.tier === place.tier)
  if (place.sets === 5 && place.tier === 1) w.peak = name
  return { ...rowsOf(w, [{ place: { ...written, slot: place.slot, tier: place.tier, pair: undefined, sets: place.sets }, key: '', slot: place.slot, name }], late)[0], sets: place.sets }
}

function weekOf(chosen: UserProfile, b: number, options: BlueprintOptions, gone: Map<string, Map<PlaceKey, LeftOutWhy>>, more: Map<string, Map<PlaceKey, number>>, pools: Map<string, Map<string, ExerciseEntry>>, names: Map<number, Names>): BlueprintWeek | NotCovered {
  const bans = withStandingExclusions([...(options.exclusions ?? [])])
  const picked = (chosen.training_days ?? []).filter(d => d.available).length
  const runs = runningGoalOf(chosen)
  if (isStartingOut(chosen)) return notCovered('The walking pathway is not written in the blueprints yet.')
  if (enjoyedTrainingOf(chosen).length) return notCovered('Circuits, classes and jump training are not written in the blueprints yet.')
  if (picked < 2 || picked > 6) return notCovered(`A week of ${picked} days is not written in the blueprints yet.`)

  const late = options.lateBlocks?.[b - 1] ?? chosen.plan_week?.late ?? (isPregnant(chosen) && (!options.date || lateExerciseSwapsApply(chosen, options.date)))
  const lateEffort = !!options.date && lateInPregnancy(chosen, options.date)
  const w = whoOf(chosen, b, bans, late, pools), { level, window } = w, profile = withRestDay(chosen, bans)

  // The days: the engine's own answer to which of them lift.
  const available = profile.training_days.filter(d => d.available).map(d => d.day).sort((x, y) => dayIndex(x) - dayIndex(y))
  const lifting = liftingDaysFor(profile, false, false)
  const dropped = new Set(daysDroppedForRecovery(profile, bans))
  const ownCardio = lifting && !runs ? available.filter(d => !lifting.has(d)) : []
  const days = available.filter(d => !(lifting && !lifting.has(d)) && !dropped.has(d))
  if (days.length < (runs ? 1 : 2)) return notCovered(`A week with ${days.length} lifting day is not written in the blueprints yet.`)

  const sport = hardSportDays(profile.concurrent_activities)
  const fighter = !runs && sport.size > 0 && (w.goal === 'conditioning' || profile.training_style === 'combat')
  const pref = profile.workout_split_preference ?? 'ai_recommendation'
  const chose = pref === 'ai_recommendation' ? null : CHOSEN_SPLITS[pref as WorkoutSplit]?.[days.length]
  if (pref !== 'ai_recommendation' && !chose) return notCovered(`The split on the profile (${pref.replace('_', ' ')}) is not written in the blueprints for ${days.length} days.`)
  const n = days.length as 2 | 3 | 4 | 5 | 6
  const family = w.older || (w.kit === 'body' && w.learner) ? 'body' : w.goal === 'hypertrophy' && (level === 'intermediate' || level === 'advanced') ? 'muscle' : 'everyone'
  const eager = w.goal === 'hypertrophy' && !w.lowRecovery && !w.older && sport.size === 0
  const split = chose ?? (runs ? RUNNER_SPLITS[Math.min(3, n)] : w.kit === 'body' ? SPLITS.body[n]
    : eager && level === 'novice' && n >= 5 ? (n === 6 ? NOVICE_SIX : SPLITS.muscle[5]) : eager && n === 6 && level === 'beginner' && effectiveRecoveryCapacity(profile) === 'high' ? LEARNER_SIX : SPLITS[family][n])
  let types: DayTypeId[] = fighter && !chose ? sportDays(days, sport) : split.map(d => typeOf(w, d))
  // Hard days hard: with a hard sport outside the sport week, the leg days go on or after the class days (the engine's own placing).
  if (!fighter && sport.size > 0) types = placeLegDaysForHardSport(days, types, profile.concurrent_activities, t => /^Lower/.test(t))

  const ctx: Ctx = { withPush: types.includes('Push'), sport: sport.size > 0 && !fighter, twoDays: types.filter(t => DAY_TYPES[t].places.length > 0).length === 2,
    field: fighter && (profile.concurrent_activities ?? []).some(a => FIELD_SPORT.test(a.name) && hardSportDays([a]).size > 0) }
  const lastLegs = types.reduce((n, t, i) => (DAY_TYPES[t].legsLead ? i : n), -1)

  // CARDIO. What goes inside a session, then what has an hour of its own.
  const loves = profile.conditioning_preference === 'love', hates = profile.conditioning_preference === 'avoid', min = WINDOWS[window].min
  const machine = (names: readonly string[]) => names.find(x => w.pool.has(x))
  const easyOn = machine(CARDIO.easyMachines)
  const allowsHard = !healthCautionApplies(profile) && !w.learner && !w.lowRecovery
  // (Running is out for a knee or an ankle, in a pregnancy and with a health tick: the machines then.)
  const runsIt = ctx.field && !isPregnant(profile) && !healthCautionApplies(profile) && !isContraindicatedFor(getExerciseEntry('Treadmill Intervals')!, getFlaggedJoints(profile.injuries ?? []))
  const secs = (n: number) => (n % 60 === 0 ? `${n / 60} minute${n > 60 ? 's' : ''}` : `${n} s`)
  const easy = (minutes: number, on: string | null = easyOn ?? null): BlueprintCardio => ({ activity: on ? `Easy ${on}` : 'Easy walk', minutes, effort: 4, text: `${on ? `Easy on the ${on}` : 'An easy walk'}, ${CARDIO.talk}` })
  const inRounds = (names: readonly string[], x: { rounds: number; work: number; rest: number; effort: number; easyEnds: number }, rounds = x.rounds, ends = x.easyEnds): BlueprintCardio | undefined => {
    const on = runsIt ? 'Running' : machine(names)
    return on ? { activity: `${on} rounds`, minutes: Math.ceil((rounds * (x.work + x.rest)) / 60) + 2 * ends, effort: x.effort, rounds: { rounds, work: x.work, rest: x.rest },
      text: `${runsIt ? 'Running, on grass or a treadmill' : `On the ${on}`}: ${secs(ends * 60)} easy, ${rounds} rounds of ${secs(x.work)} ${x.effort >= 8 ? 'hard' : CARDIO.piece.text} (effort ${x.effort} out of 10) with ${secs(x.rest)} easy between, then ${secs(ends * 60)} easy` } : undefined
  }
  /** The plan's one harder piece when no sport gives it: after the last leg day, so the hard days stay hard and the easy ones easy. */
  // (Never for muscle gain: rounds bolted onto a leg day take from the legs. Theirs is the steps and an easy session.)
  const wantsPiece = allowsHard && !runs && !hates && !fighter && sport.size === 0 && !types.includes('Goal Cardio') && (w.goal === 'conditioning' || w.goal === 'fat_loss')
  const loved = wantsPiece && loves
  // (Never a rower straight after a hinge: the back has done its work, and the rounds would be done on what is left of it.)
  const afterHinge = lastLegs >= 0 && placesOf(w, types[lastLegs], ctx).find(x => x.tier === 1)?.slot === 'HINGE', strong = afterHinge ? [...CARDIO.roundMachines].sort((x, y) => Number(x === 'Rowing Machine') - Number(y === 'Rowing Machine')) : ['Rowing Machine', ...CARDIO.roundMachines]
  const piece = !wantsPiece ? undefined : loved && w.goal === 'fat_loss' ? inRounds(strong, CARDIO.loved) : w.goal === 'conditioning' ? inRounds(CARDIO.roundMachines, CARDIO.intervals, undefined, loved || min >= 60 ? CARDIO.intervals.easyEnds : 2)
    : inRounds(strong, CARDIO.piece, min >= 60 ? undefined : CARDIO.piece.short, min >= 60 ? undefined : 1)
  const insideFor = (type: DayTypeId, i: number): (BlueprintCardio & { least?: number }) | undefined => {
    if (type === 'Hard Gym') return allowsHard && min >= 45 ? runsIt ? inRounds([], { ...CARDIO.field, rounds: CARDIO.field.rounds[b - 1] }) : inRounds(CARDIO.roundMachines, { ...CARDIO.round, ...CARDIO.rounds[b - 1] }) : undefined
    if (type === 'Upper and Power') return min >= 45 ? easy(CARDIO.afterPower) : undefined
    if (type === 'Easy Day') return easy(ctx.field ? CARDIO.field.easyDay : Math.min(CARDIO.easyDay, Math.round(min / 2)))
    if (i === lastLegs && piece && !loved && min >= (w.goal === 'conditioning' ? 45 : 30)) return piece
    if (w.goal === 'conditioning' && !fighter && !runs && allowsHard) return inRounds(CARDIO.roundMachines, CARDIO.finisher)
    return undefined
  }

  const leftOut: LeftOut[] = [], week: Week = { used: new Map(), leads: new Map(), mains: new Map(), on: new Map(), before: b > 1 ? names.get(b - 1) : undefined, now: new Map() }
  names.set(b, week.now)
  // (A big lift is the same one for the whole plan: chosen here off block 1, and a block's own variation of it is gone, 2 Jan 2027: a squat that became a front squat and came back was no heavier.)
  days.forEach((day, i) => {
    const places = placesOf(w, types[i], ctx), lead = places.find(x => x.tier === 1), stand = lead ? SLOTS[lead.slot].standIn?.[0] : undefined
    // (A lead with nothing left, a hinge for a sore back, is led by what stands in for it: that stays for the plan too.)
    for (const slot of lead ? [lead.slot, ...(stand && !places.some(x => x !== lead && x.slot === stand) ? [stand] : [])] : []) {
      const got = pick(w, week, new Set(), day, slot, slot === lead!.slot ? lead! : { ...lead!, slot, start: undefined }, false)
      if (!('name' in got)) continue
      week.used.set(got.name, slot); if (!week.leads.has(slot)) week.leads.set(slot, got.name)
      week.mains.set(day, got.name); onDay(week, got.name, day); return
    }
  })
  if (b === 3 && !w.learner && !fighter && !w.lowRecovery && w.goal === 'hypertrophy' && (level === 'intermediate' || level === 'advanced'))
    w.peak = days.map(d => week.mains.get(d)).find(n => n && isHeavy(getExerciseEntry(n)) && BODY_MOVES[n] == null)
  const built: BlueprintDay[] = []
  const cardio: BlueprintWeek['cardio'] = []
  const own: string[] = [...ownCardio], goalOwn: string[] = []
  days.forEach((day, i) => {
    if (types[i] === 'Easy Aerobic') { own.push(day); return }
    if (types[i] === 'Goal Cardio') { goalOwn.push(day); return }
    if (!gone.has(day)) { gone.set(day, new Map()); more.set(day, new Map()) }
    built.push(buildDay(w, week, day, types[i], { ...ctx, late: lateEffort || late, fighter, cardio: insideFor(types[i], i) }, leftOut, gone.get(day)!, more.get(day)!))
  })

  // THE EASY SESSIONS. A day they chose to train is a session; a day off is only ever optional, and anybody low on recovery gets none there (the owner's
  // ruling of 14 November): theirs is a walk at another time on a training day. A beginner gets two optional walks there (the owner, 1 January 2027).
  const minutesSaid = (w.older ? CARDIO.olderWalk : CARDIO.easy[w.goal].minutes)[b - 1], minutes = Number(minutesSaid.split('-').pop())
  const outdoors = w.level === 'beginner' || w.older || !easyOn
  const said = (on: string) => `${minutesSaid} minutes${on}: ${runsIt ? 'an easy jog on grass' : outdoors ? CARDIO.outdoors : `easy on the ${easyOn}, or ${CARDIO.outdoors}`}, ${CARDIO.talk}. Logged like the lifting.`
  const aSession = (): BlueprintCardio => ({ ...easy(minutes, outdoors ? null : easyOn), ...(runsIt ? { activity: 'Easy jog' } : {}), text: '' })
  const roomOn = (d: BlueprintDay) => (d.cardio ? 0 : Math.floor(d.minutes.max - Math.max(d.minutes.total, appMinutes(d.rows, d.warmup.items, 0)))), roomFor = (d: BlueprintDay) => roomOn(d) >= CARDIO.walkAfter.least
  const tempo = fighter && !runsIt && own.length && allowsHard ? inRounds(CARDIO.roundMachines, CARDIO.tempo) : undefined
  const intervals = goalOwn.length && allowsHard && (w.goal === 'conditioning' || w.goal === 'functional') ? inRounds(CARDIO.roundMachines, CARDIO.intervals) : undefined
  if (intervals) cardio.push({ ...intervals, days: goalOwn, on: 'own day', text: `${intervals.minutes} minutes. ${intervals.text}.` }); else own.push(...goalOwn)
  if (tempo) cardio.push({ ...tempo, days: own.sort((x, y) => dayIndex(x) - dayIndex(y)), on: 'own day', text: `${tempo.minutes} minutes. ${tempo.text}.` })
  else if (own.length) cardio.push({ ...aSession(), days: own.sort((x, y) => dayIndex(x) - dayIndex(y)), on: 'own day', text: said('') })
  if (runs) {
    // THE RUNS ARE THE WEEK'S CARDIO, written by running.ts after this. Two a week leave room for one easy hour on wheels, never another run: a new runner's shins set
    // the limit, not the lungs. Optional, as everything on a day off is, and one day off is always left empty.
    const on = chooseRunningDays(available, runs).runDays, off = WEEK.filter(d => !available.includes(d) && !sport.has(dayIndex(d)))
    cardio.push({ days: on.map(r => r.day), on: 'own day', text: 'The runs: one long and easy, the rest shorter. Minutes and effort only.' })
    const ride = off.filter(d => !on.some(r => r.role === 'long' && upcoming(d, 1) === r.day))[0]
    if (ride && easyOn && on.length < 3 && off.length > 1 && !w.lowRecovery && w.level !== 'beginner') cardio.push({ ...easy(minutes), days: [ride], on: 'rest day', text: `Optional. ${minutesSaid} minutes easy on the ${easyOn}, never a third run. ${CARDIO.talk}.` })
  }
  // (Nothing new while pregnant: theirs stays as it was, an offer.)
  const inPlan = w.goal === 'fat_loss' && !runs && !fighter && !w.pregnant
  const want = runs ? 0 : ((w.goal === 'hypertrophy' && hates) || fighter ? 0 : CARDIO.easy[w.goal].days) - own.length
  const walks = w.level === 'beginner' && !w.lowRecovery && !inPlan, inside = (walks && w.goal !== 'hypertrophy') || w.lowRecovery || w.goal === 'fat_loss'
  const beforeLegs = (d: string) => built.some(x => x.day === upcoming(d, 1) && DAY_TYPES[x.type].legsLead)
  const apart = (x: string, y: string) => { const g = Math.abs(dayIndex(x) - dayIndex(y)); return Math.min(g, 7 - g) }
  if (fighter) {
    const off = WEEK.filter(d => !available.includes(d) && !sport.has(dayIndex(d)))
    cardio.push({ days: off, on: 'rest day', text: 'Rest, or an easy half hour. The classes and the hard gym day are the week\'s hard work.' })
    if (off.length && !w.lowRecovery && w.level !== 'beginner') cardio.push({ ...aSession(), days: off.slice(-1), on: 'rest day', text: `Optional. ${said('')}` })
  } else if (inside) {
    // (After the lifting only where the time asked for has room for it: never more time on a lifting day than they said. A hard class is that day's cardio.)
    let left = minutes * want
    for (const d of min >= 30 && want > 0 ? built.filter(d => roomFor(d) && !sport.has(dayIndex(d.day))).sort((x, y) => x.minutes.total - y.minutes.total) : []) {
      if (left <= 0) break
      const walk = Math.min(CARDIO.walkAfter.most, roomOn(d))
      d.cardio = outdoors ? { ...easy(walk, null), text: `An easy walk to finish, ${CARDIO.talk}` } : easy(walk)
      d.minutes = { ...d.minutes, cardio: walk, total: d.minutes.total + walk }; delete d.timeNote; left -= walk
    }
    for (const d of built) if (d.timeNote && sport.has(dayIndex(d.day)) && !/^Shorter on purpose/.test(d.timeNote)) d.timeNote = 'Shorter on purpose: your class that day is the rest of the work.'
  }
  if (want > 0 && !fighter && !walks && !inPlan && !w.lowRecovery) {
    // Spread round the week, never a hard sport night, the day before a leg day last.
    const off = WEEK.filter(d => !available.includes(d) && !sport.has(dayIndex(d)))
    const named: string[] = []
    const nextOff = () => off.filter(d => !named.includes(d)).sort((x, y) => Math.min(2, ...[...own, ...named].map(n => apart(y, n))) - Math.min(2, ...[...own, ...named].map(n => apart(x, n))) || Number(beforeLegs(x)) - Number(beforeLegs(y)) || dayIndex(x) - dayIndex(y))[0]
    while (named.length < want && nextOff()) named.push(nextOff())
    if (named.length) cardio.push({ ...aSession(), days: named.sort((x, y) => dayIndex(x) - dayIndex(y)), on: 'rest day', text: `Optional. ${said('')}` })
  }
  if (walks || (inPlan && want > 0)) {
    // TWO EASY SESSIONS ON REST DAYS, part of the plan for fat loss and a learner's two optional walks on the rest (one where recovery is low, or a class is already the other): never on two
    // days running, one rest day left empty, a class night never, the day before a leg day last.
    const free = WEEK.filter(d => !available.includes(d) && !sport.has(dayIndex(d))), score = (ds: string[]) => ds.filter(beforeLegs).length
    const pairs = free.length > 2 && (walks || (want > 1 && !w.lowRecovery)) ? free.flatMap((x, i) => free.slice(i + 1).filter(y => apart(x, y) > 1).map(y => [x, y])) : []
    const named = (pairs.length ? pairs : free.length > 1 ? free.map(x => [x]) : []).sort((x, y) => score(x) - score(y))[0]
    const gentle = (profile.age ?? 0) >= 60 || healthCautionApplies(profile) || w.lowRecovery ? CARDIO.inPlanSlower : CARDIO.inPlan
    const long = CARDIO.beginnerWalk[b - 1], on = outdoors ? CARDIO.outdoors : `easy on the ${easyOn}, or ${CARDIO.outdoors}`
    if (named && inPlan) cardio.push({ ...aSession(), minutes: gentle[b - 1], days: named, on: 'rest day', inPlan: true, text: `${gentle[b - 1]} minutes: ${on}, ${CARDIO.talk}.` })
    else if (named) cardio.push({ ...easy(Number(long.split('-').pop()), null), days: named, on: 'rest day', text: `Optional. ${long} minutes: ${CARDIO.outdoors}, ${CARDIO.talk}. Skip it and nothing is missed.` })
  }
  const hardDay = built.find(d => d.type === 'Hard Gym' && !d.cardio), rounds = hardDay ? insideFor('Hard Gym', 0) : undefined
  if (hardDay && rounds) cardio.push({ ...rounds, days: [hardDay.day], on: 'training day', text: `${rounds.minutes} minutes, at another time of the day. ${rounds.text}.` })
  if (piece && lastLegs >= 0 && !built.some(d => d.day === days[lastLegs] && d.cardio)) cardio.push({ ...piece, days: [days[lastLegs]], on: 'training day', text: `${piece.minutes} minutes, at another time of the day. ${piece.text}.` })

  const sets: Record<string, number> = {}
  for (const r of built.flatMap(d => d.rows)) {
    const t = SLOTS[r.slot].trains
    if (t.whole) sets[t.whole] = (sets[t.whole] ?? 0) + r.sets
    for (const m of t.half ?? []) sets[m] = (sets[m] ?? 0) + r.sets / 2
  }
  const notes: string[] = []
  if (fighter && !days.some(d => sport.has(dayIndex(d)))) notes.push('A better week, if it can be done: lift on the class days, earlier, with the class later, so the days between are easy.')
  if (dropped.size) notes.push(`Low recovery: ${[...dropped].join(' and ')} ${dropped.size > 1 ? 'are' : 'is'} a rest day.`)
  if ((profile.injuries ?? []).includes('lower_back')) notes.push('Leg press and squats: only as deep as the lower back stays flat.')
  return { covered: true, block: b, days: built, cardio, steps: stepsTargetFor(profile), leftOut, sets, notes }
}
