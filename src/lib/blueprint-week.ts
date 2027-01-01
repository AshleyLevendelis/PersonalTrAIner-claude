// ONE PERSON'S WEEK FROM THE SESSION BLUEPRINTS (docs/plans/session-blueprints/). The data is session-blueprints.ts; this
// file only resolves it: the first name on a slot's list the person can do, the written dose, and the lowest places dropped
// until the day fits. NOTHING IS SCORED and nothing fills a gap except a slot's own orElse or stand-in; every place left
// out is returned with its reason.
//
// WHAT THE PERSON CAN DO IS THE ENGINE'S ANSWER, NEVER A COPY: kit, injuries, pregnancy, health, age, level, block and bans
// all come from getConstrainedPool. Style is skipped (a preference, and 29 of the listed names lack a style tag).
//
// NOT CALLED BY THE APP: step 1 of build-plan.md. scripts/print-blueprint-week.ts and test:session-blueprints use it.
import type { SessionDuration, UserProfile, WorkoutSplit } from './types'
import { DESIGNER_STATIONS, getExerciseEntry, isContraindicatedFor, type ExerciseEntry } from './exercise-db'
import { carriesExternalLoad, daysDroppedForRecovery, getConstrainedPool, getFlaggedJoints, isEquipmentAllowed, sessionSetCap, withRestDay } from './exercise-plan'
import { liftingDaysFor, runningGoalOf } from './running'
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
import { BODY_LIFT_OF_BAR, estimatedMaxOfBodyweight } from './load-prescription'
import { provenMovesOf } from './training-base'
import {
  BODY_MOVES, CARDIO, CHOSEN_SPLITS, CLOCK, DAY_TYPES, DELTS, EACH_SIDE, EFFORT, HOLD, MOST_PLACES_FIGHTER, MOST_PLACES_LEARNER, MUST_BE_TICKED, REP_FLOOR_FROM_60,
  REPS, REST, SETS, SLOTS, SPLITS, UNLOADED_REPS, VERSION_OF_GOAL, WARMUP_EXTRAS, WARMUPS, WINDOWS,
  type DayTypeId, type Goal, type Kit, type Level, type Place, type SlotId, type SplitDay,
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
}
export interface BlueprintDay {
  day: string
  type: DayTypeId
  title: string
  warmup: { minutes: number; items: string[]; buildUps: number }
  rows: BlueprintRow[]
  /** Cardio written inside this session. */
  cardio?: { minutes: number; text: string }
  minutes: { warmup: number; buildUps: number; work: number; rests: number; setup: number; cardio: number; total: number; min: number; max: number }
  /** Said when the day is shorter or longer than the time asked for. */
  timeNote?: string
}
export interface BlueprintWeek {
  covered: true
  block: number
  days: BlueprintDay[]
  /** Cardio on days of its own, and the steps: every week says it. */
  cardio: { days: string[]; text: string }[]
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
}

const WEEK = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday']
const KIT: Record<string, Kit> = { full_gym: 'gym', home_gym: 'home', minimalist: 'dumbbell', bodyweight: 'body' }

interface Ctx { withPush: boolean; sport: boolean; twoDays: boolean }

interface Who {
  profile: UserProfile
  block: number
  level: Level
  goal: Goal
  window: SessionDuration
  kit: Kit
  /** A beginner, or a beginner or novice from 60: the learner's sheet. */
  learner: boolean
  older: boolean
  supported: boolean
  lowRecovery: boolean
  bans: string[]
  pool: Map<string, ExerciseEntry>
  /** Block 1's pool, so a main lift is picked once for the plan. */
  firstPool: Map<string, ExerciseEntry>
}

/** Nothing said about a home kit: only dumbbells, a bench and bands are certain. */
const unsaid = (e: ExerciseEntry) => (e.equipment_alternatives || e.name === 'Goblet Squats' ? e.equipment.every(k => MUST_BE_TICKED.has(k)) : e.equipment.some(k => MUST_BE_TICKED.has(k)))

function poolOf(profile: UserProfile, block: number, bans: string[], late: boolean): Map<string, ExerciseEntry> {
  const guess = profile.equipment_access === 'home_gym' || profile.equipment_access === 'minimalist' ? !kitOf(profile) : false
  // The bike and the treadmill are catalogued for the workout designer only, so they pass the same kit, joint and ban questions here.
  const flagged = getFlaggedJoints(profile.injuries ?? [])
  const machines = DESIGNER_STATIONS.filter(e => isEquipmentAllowed(e, profile) && !isContraindicatedFor(e, flagged) && !bans.includes(e.name))
  return new Map([...getConstrainedPool({ ...profile, plan_week: { block, late } }, bans, { skipStyle: true, block }), ...machines]
    .filter(e => !(guess && unsaid(e)) && canDo(profile, e.name)).map(e => [e.name, e]))
}

/** Is the person strong enough for this body-weight move, by the engine's own estimate? One he has logged is his. */
function canDo(profile: UserProfile, name: string): boolean {
  const ask = BODY_MOVES[name]
  if (!ask || provenMovesOf(profile).includes(name)) return true
  const has = ask.lift === 'push' ? estimatedMaxOfBodyweight('bench', profile)
    : estimatedMaxOfBodyweight('row', profile) * BODY_LIFT_OF_BAR[profile.gender === 'female' ? 'female' : 'male']
  return has >= ask.needs
}

// ------------------------------------------------------------------------------------------------------ picking a name

/** A slot's names in the order this person meets them: the list for the kit, the lead's or the supported names first. */
function orderedNames(w: Who, slot: SlotId, place: Place, paired: boolean): string[] {
  const s = SLOTS[slot]
  const list = [
    ...(w.supported && s.supported ? s.supported : []),
    ...(place.tier === 1 && !w.supported ? s.lead?.[w.kit] ?? [] : []),
    ...(paired && !w.supported ? s.paired ?? [] : []),
    ...s.names[w.kit],
  ]
  // 'start' brings a name to the front even where the kit's own list leads with another.
  return [...new Set(place.start && !w.supported ? [place.start, ...list] : list)]
}

interface Week {
  used: Map<string, SlotId>
  /** The first name each slot was given this week. */
  leads: Map<SlotId, string>
  /** The lead lift of each day, chosen before any day is filled: no accessory takes a later day's main lift. */
  mains: Map<string, string>
}

function pick(w: Who, week: Week, day: Set<string>, slot: SlotId, place: Place, paired: boolean): { name: string } | { why: LeftOutWhy } {
  const free = (n: string) => !day.has(n)
  const theirs = (n: string) => week.used.get(n) === undefined || week.used.get(n) === slot
  const ordered = orderedNames(w, slot, place, paired)
  const lists = [ordered, SLOTS[slot].orElse ?? []]
  for (const [i, list] of lists.entries()) {
    let can = list.filter(n => w.pool.has(n))
    if (can.length === 0) continue
    if (place.tier === 1) {
      // A main lift is chosen once, from what block 1 allows, and stays for the plan.
      const first = list.filter(n => w.firstPool.has(n) && w.pool.has(n))
      if (first.length) can = [...first, ...can]
    } else if (i === 0 && !w.learner && w.block > 1) {
      // Accessories move on one name a block, inside their own slot's list. A learner keeps them: practice is the point.
      const k = (w.block - 1) % can.length
      can = [...can.slice(k), ...can.slice(0, k)]
    }
    const keep = place.same || w.learner
    // A learner's practice set of the week's squat is the same squat, never a new one.
    if (place.same && week.leads.has(slot) && can.includes(week.leads.get(slot)!) && free(week.leads.get(slot)!)) return { name: week.leads.get(slot)! }
    const name = (keep ? undefined : can.find(n => free(n) && !week.used.has(n))) ?? can.find(n => free(n) && theirs(n))
    if (name) return { name }
  }
  const names = [...ordered, ...(SLOTS[slot].orElse ?? [])]
  return { why: names.some(n => w.pool.has(n)) ? 'no_other_name' : whyNone(w, names) }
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

function setsOf(w: Who, place: Place): number {
  const [t1, t2, t3] = SETS[w.goal][w.learner || ((w.profile.age ?? 0) >= 60 && w.window === '20-30') ? 'beginner' : w.level][w.window].split('').map(Number)
  if (place.sets === 'lead') return t1
  if (typeof place.sets === 'number') return place.sets
  if (place.slot === 'BALANCE') return HOLD.balanceSets
  const base = place.tier === 1 ? t1 : place.tier === 2 ? t2 : t3
  const min = WINDOWS[w.window].min
  if (base >= 4) return base
  const plus = place.more === 'muscle' ? w.goal === 'hypertrophy' && w.level !== 'beginner' && min >= 45
    : place.more === 'recovery' ? min >= 60 && !w.lowRecovery && (w.level === 'advanced' || (w.level === 'intermediate' && effectiveRecoveryCapacity(w.profile) === 'high')) : false
  return base + (plus || (place.more === 'long' && min >= 60 && w.level !== 'beginner' && !w.lowRecovery) ? 1 : 0)
}

function repsOf(w: Who, row: { slot: SlotId; name: string }, tier: 1 | 2 | 3): string {
  const entry = getExerciseEntry(row.name)
  if (row.slot === 'POWER') return '5'
  if (row.slot === 'ROTATION') return '6'
  if (TIMED(entry)) return `${row.slot === 'BALANCE' ? HOLD.balance : row.slot === 'CARRY' && entry?.movement_pattern === 'carry' ? (w.older ? HOLD.carryOlder : HOLD.carry) : row.slot === 'TRUNK' || row.slot === 'ANTI-ROTATION' ? HOLD.trunk : HOLD.wall} s`
  const family = w.learner ? REPS.learner
    : w.goal === 'functional' ? (w.level === 'novice' ? { ...REPS.functional, t1: REPS.novice.t1 } : REPS.functional)
      : w.goal === 'conditioning' ? (w.level === 'novice' ? { ...REPS.conditioning, t1: REPS.novice.t1 } : REPS.conditioning)
        : w.level === 'novice' ? REPS.novice : REPS.muscle
  const fixed = !!entry && (!carriesExternalLoad(entry) || entry.equipment.every(e => e === 'resistance band'))
  if (fixed && tier < 3 && BODY_MOVES[row.name]?.lift !== 'pull') return SLOTS[row.slot].legs ? (EACH_SIDE.has(row.name) ? UNLOADED_REPS.oneLeg : UNLOADED_REPS.legs) : UNLOADED_REPS.upper
  const range = (DELTS.has(row.slot) ? family.delts : tier === 1 && !SLOTS[row.slot].leadReps ? family.t1 : tier < 3 ? family.t2 : family.t3)[w.block - 1]
  const floor = Math.max(healthRepFloor(w.profile), (w.profile.age ?? 0) >= 60 ? REP_FLOOR_FROM_60 : 0)
  const [lo, hi] = range.split('-').map(Number)
  return lo < floor ? `${floor}-${Math.max(hi, floor + 2)}` : range
}

/** Reps left: the written number, or more where a health tick or late pregnancy caps the effort (the engine's own ceiling). */
function effortOf(w: Who, row: { slot: SlotId; name: string }, tier: 1 | 2 | 3, place: Place, late: boolean): string {
  const entry = getExerciseEntry(row.name)
  if (row.slot === 'BALANCE') return 'steady, not a struggle'
  if (row.slot === 'POWER') return 'stop while every rep is fast'
  if (row.slot === 'ROTATION') return '2, every rep fast'
  if (TIMED(entry)) return 'stop with 10 s in hand'
  const key = w.level === 'beginner' ? 'beginner' : w.learner ? 'older' : w.level !== 'novice' && (w.goal === 'functional' || w.goal === 'conditioning') ? 'performance' : w.level
  const said = place.easy ?? EFFORT[key][tier - 1]
  const ceiling = Math.min(healthSetCeiling(w.profile, tier < 3) ?? 10, late ? LATE_PREGNANCY_SET_RPE_CEILING : 10)
  return parseInt(said, 10) < 10 - ceiling ? String(10 - ceiling) : said
}

function restOf(w: Who, row: { slot: SlotId }, tier: 1 | 2 | 3, half: 1 | 2 | 0): number {
  const min = WINDOWS[w.window].min
  if (half) return tier === 2 ? (min < 30 ? REST.bigPairShort : REST.bigPair)[half - 1] : (min >= 60 ? REST.smallPairLong : REST.smallPair)[half - 1]
  if (row.slot === 'BALANCE') return REST.balance
  if (row.slot === 'CARRY') return REST.carry
  if (row.slot === 'POWER' || row.slot === 'ROTATION') return REST.power
  const t = w.learner ? (min < 30 || (w.level === 'beginner' && min < 45) ? REST.learnerShort : REST.learner) : min < 45 ? REST.short : min < 60 ? REST.standard : REST.long
  if (tier === 1) return t.t1
  if (tier === 2 && row.slot === 'HINGE' && min >= 60 && !w.learner) return REST.hinge
  if (tier === 2) return SLOTS[row.slot].legs ? t.legs2 : t.upper2
  return DELTS.has(row.slot) ? REST.delts : row.slot === 'CURL' && min >= 30 && !(w.level === 'beginner' && min < 45) ? REST.curl : t.t3
}

// -------------------------------------------------------------------------------------------------------- one day

interface Draft { place: Place; slot: SlotId; name: string }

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
    const tier = d.place.tier
    return {
      slot: d.slot, ...(d.slot !== d.place.slot ? { for: d.place.slot } : {}), name: d.name, tier, essential: !!d.place.must,
      sets: setsOf(w, d.place), reps: repsOf(w, d, tier), eachSide: EACH_SIDE.has(d.name), rest: restOf(w, d, tier, half as 0 | 1 | 2),
      effort: effortOf(w, d, tier, d.place, late), ...(pair ? { pair: `${letters.get(pair)}${half}` } : {}),
    }
  })
}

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
  return (!o.goals || o.goals.includes(w.goal)) && (!o.levels || o.levels.includes(w.level)) && (!o.windows || o.windows.includes(w.window))
    && (!o.notWindows || !o.notWindows.includes(w.window)) && (!o.style || (w.profile.training_style ?? 'hybrid') === o.style) && (o.push === undefined || o.push === ctx.withPush) && (!o.days || (o.days === 'two') === ctx.twoDays) && (!o.lead || o.lead === lead)
}

/** The places of a day type that this person's day has, in order. */
function placesOf(w: Who, type: DayTypeId, ctx: Ctx, out: (slot: SlotId, why: LeftOutWhy) => void = () => {}): Place[] {
  const places: Place[] = []
  for (const raw of DAY_TYPES[type].places) {
    if (!applies(w, raw, ctx, places.find(x => x.tier === 1)?.slot)) continue
    if (raw.tier === 1 && places.some(x => x.tier === 1)) continue
    // A HARD SPORT TRAINS THE LEGS TOO: about a third of the gym's leg sets go, the second quad work and the calves.
    if (ctx.sport && !raw.must && (raw.slot === 'QUAD-2' || raw.slot === 'QUAD-ISO' || raw.slot === 'CALF')) { out(raw.slot, 'sport'); continue }
    places.push(raw)
  }
  if ((w.profile.age ?? 0) >= 60 && places.length && !places.some(x => x.slot === 'BALANCE')) places.push({ slot: 'BALANCE', tier: 3, must: true })
  return places
}

function buildDay(w: Who, week: Week, day: string, type: DayTypeId, ctx: Ctx & { late: boolean; fighter: boolean; cardio?: { minutes: number; least?: number; text: string } }, leftOut: LeftOut[]): BlueprintDay {
  const spec = DAY_TYPES[type]
  const out = (slot: SlotId, why: LeftOutWhy) => leftOut.push({ day, slot, why, words: WHY_WORDS[why] })
  const places = placesOf(w, type, ctx, out)

  // 1. A name for every place, in the order trained.
  const today = new Set<string>()
  let drafts: Draft[] = []
  const take = (place: Place, slot: SlotId, name: string) => { today.add(name); drafts.push({ place, slot, name }) }
  for (const place of places) {
    const paired = !!place.pair && !w.learner
    const main = place.tier === 1 ? week.mains.get(day) : undefined
    const got = main ? { name: main } : pick(w, week, today, place.slot, place, paired)
    if ('name' in got) { take(place, place.slot, got.name); continue }
    let stood = false
    for (const [i, slot] of (SLOTS[place.slot].standIn ?? []).entries()) {
      // Once on a day: a lower day that already has its curl does not get a second one.
      if (i > 0 && (places.some(x => x.slot === slot) || drafts.some(d => d.slot === slot))) continue
      if (i === 0 && slot !== 'ROW' && places.some(x => x !== place && x.slot === slot)) continue
      const other: Place = i === 0 ? { ...place, slot, start: undefined } : { slot, tier: 3, must: WINDOWS[w.window].min >= 30 ? place.must : undefined }
      const alt = pick(w, week, today, slot, other, paired)
      if ('name' in alt) { take({ ...other, slot: place.slot }, slot, alt.name); stood = true }
    }
    out(place.slot, got.why)
    const names = drafts.filter(d => d.place.slot === place.slot && d.slot !== place.slot).map(d => SLOTS[d.slot].word.toLowerCase())
    if (stood) leftOut[leftOut.length - 1].words += `, so ${names.join(' and ')} ${names.length > 1 ? 'take' : 'takes'} its place`
  }

  // 2. Fit it: the most places for the window, the set cap, then the clock. The lowest non-essential place goes, whole.
  const win = WINDOWS[w.window]
  const drop = (why: LeftOutWhy): boolean => {
    for (let i = drafts.length - 1; i >= 0; i--) if (!drafts[i].place.must) { out(drafts[i].slot, why); today.delete(drafts[i].name); drafts = drafts.filter((_, k) => k !== i); return true }
    return false
  }
  const most = () => {
    const pairs = new Set(rowsOf(w, drafts, ctx.late).flatMap(r => (r.pair ? [r.pair[0]] : []))).size
    return Math.min(pairs >= 3 ? win.pairs3 : win.places, w.learner ? MOST_PLACES_LEARNER : 99, ctx.fighter ? MOST_PLACES_FIGHTER : 99)
  }
  while (drafts.length > most() && drop('time'));
  // (Three quarters of the places for low recovery, never under four: a 20-30 minute day is already the least worth doing.)
  if (w.lowRecovery) { const keep = Math.max(4, Math.round(drafts.length * 0.75)); while (drafts.length > keep && drop('recovery')); }
  const cap = sessionSetCap(w.profile, w.level)
  const working = () => rowsOf(w, drafts, ctx.late).reduce((n, r) => n + (r.slot === 'BALANCE' ? 0 : r.sets), 0)
  while (cap != null && working() > cap && drop('sets'));

  const warm = Math.max(win.warmup + (spec.legsLead && win.min >= 60 ? 1 : 0), w.older && win.min >= 30 ? CLOCK.olderWarmup : 0)
  let cardio = ctx.cardio ? { minutes: ctx.cardio.minutes, text: ctx.cardio.text } : undefined
  const time = () => clock(w, rowsOf(w, drafts, ctx.late), warm, buildUpsOf(w, drafts), cardio?.minutes ?? 0)
  for (;;) {
    if (time().total <= win.aim) break
    if (cardio && ctx.cardio?.least && cardio.minutes > ctx.cardio.least) { cardio = { ...cardio, minutes: cardio.minutes - 1 }; continue }
    if (!drop('time')) break
  }
  // Unpaired trunk work, then a carry, then balance finish the day, so nothing that needs a fresh trunk or grip comes after them.
  const mate = (d: Draft) => (d.place.pair ? drafts.find(o => o !== d && o.place.pair === d.place.pair) : undefined)
  const alone = (d: Draft) => (d.slot === 'BALANCE' ? 3 : d.slot === 'CARRY' ? 2 : (d.slot === 'TRUNK' || d.slot === 'ANTI-ROTATION') && !mate(d) ? 1 : 0)
  const finish = (d: Draft) => Math.max(alone(d), mate(d) ? alone(mate(d)!) : 0)
  drafts = drafts.map((d, i) => ({ d, i })).sort((x, y) => finish(x.d) - finish(y.d) || x.i - y.i).map(x => x.d)
  for (const d of drafts) if (!week.used.has(d.name)) week.used.set(d.name, d.slot)
  for (const d of drafts) if (!week.leads.has(d.slot)) week.leads.set(d.slot, d.name)

  const rows = rowsOf(w, drafts, ctx.late), minutes = time()
  const timeNote = rows.length === 0 ? undefined
    : minutes.total > win.aim + 2 ? `The lifts this day cannot do without take about ${minutes.total} minutes on their own.`
    : minutes.total >= win.min ? undefined
    : w.lowRecovery ? 'Shorter on purpose: low recovery trains about three quarters of the work.'
      : w.level === 'beginner' ? 'Shorter on purpose: a beginner has had enough by here, and more sets would not add anything.'
        : leftOut.some(l => l.day === day && l.why !== 'time') ? 'Shorter than the time asked for: some of the day has no exercise for this kit or these injuries, and nothing is put in to fill it.'
          : 'Shorter than the time asked for: the work is done, and nothing is put in to fill the rest.'
  const lifts = rows.filter(r => r.tier < 3).map(r => SLOTS[r.slot].word)
  return { day, type, title: spec.named ? `${spec.title} (${[...new Set(lifts)].slice(0, 3).join(', ')})` : spec.title, warmup: warmupOf(w, spec, rows, warm, buildUpsOf(w, drafts)), rows, ...(cardio ? { cardio } : {}), minutes, ...(timeNote ? { timeNote } : {}) }
}

function warmupOf(w: Who, spec: (typeof DAY_TYPES)[DayTypeId], rows: readonly BlueprintRow[], minutes: number, buildUps: number): BlueprintDay['warmup'] {
  const x = WARMUP_EXTRAS, list = WARMUPS[spec.warmup]
  const can = (n: string) => w.pool.has(n)
  const careful = w.older || w.supported && w.level !== 'beginner'
  const pulse = [...(careful ? x.olderPulse : []), ...list.pulse].find(can) ?? x.noMachine
  const gentle = (n: string) => (w.level === 'beginner' ? x.beginner[n] ?? n : n)
  let drills = [...new Set([...(careful ? [x.olderDrill] : []), ...list.drills].map(gentle))].filter(n => can(n) && !rows.some(r => r.name === n)).slice(0, minutes <= 4 ? 2 : 3)
  if (spec.named && can(x.fullBody) && !drills.includes(x.fullBody)) drills = [...drills.slice(0, -1), x.fullBody]
  const dose = (n: string) => `${n} x ${n === x.olderDrill ? '6 each side' : n === 'Leg Swings' ? '10 each side' : n === x.fullBody ? '15' : '10'}`
  return { minutes, items: [`${minutes <= 5 ? 2 : w.older ? 4 : 3} min easy ${pulse}`, ...drills.map(dose)], buildUps }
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
  const easy = left.length > 1 ? best(left, d => (hard(upcoming(d, -1)) && hard(upcoming(d, 1)) ? 4 : 0) + (hard(d) ? 3 : 0) + (upcoming(d, -1) === legs ? 2 : 0)) : null
  const power = left.find(d => d !== easy)
  return days.map(d => (d === legs ? 'Hard Gym' : d === power ? 'Upper and Power' : d === easy ? 'Easy Day' : 'Easy Aerobic'))
}

function typeOf(w: Who, day: SplitDay): DayTypeId {
  const version = VERSION_OF_GOAL[w.goal]
  if (day === 'A' || day === 'A2' || day === 'B' || day === 'C') return `${day} ${w.learner ? (w.older ? 'older' : 'learner') : version}` as DayTypeId
  const perform = version === 'perform'
  const map: Record<Exclude<SplitDay, 'A' | 'A2' | 'B' | 'C'>, DayTypeId> = {
    UA: perform ? 'Upper A perform' : 'Upper A', UB: perform ? 'Upper B perform' : 'Upper B', LA: perform ? 'Lower A perform' : 'Lower A', LB: perform ? 'Lower B perform' : 'Lower B',
    PUSH: 'Push', PUSH2: 'Push 2', PULL: 'Pull', PULL2: 'Pull 2', EASY: 'Easy Aerobic', GOAL: 'Goal Cardio',
  }
  return map[day]
}

/**
 * THE WEEK, for a loading week of this block (1 to 4). Same person, same block: the same week, every time.
 */
export function blueprintWeek(chosen: UserProfile, block = 1, options: BlueprintOptions = {}): BlueprintWeek | NotCovered {
  const bans = withStandingExclusions([...(options.exclusions ?? [])])
  const picked = (chosen.training_days ?? []).filter(d => d.available).length
  if (runningGoalOf(chosen)) return notCovered('A running plan is not written in the blueprints yet.')
  if (isStartingOut(chosen)) return notCovered('The walking pathway is not written in the blueprints yet.')
  if (enjoyedTrainingOf(chosen).length) return notCovered('Circuits, classes and jump training are not written in the blueprints yet.')
  if (picked < 2 || picked > 6) return notCovered(`A week of ${picked} days is not written in the blueprints yet.`)

  const profile = withRestDay(chosen, bans)
  const late = profile.plan_week?.late ?? (isPregnant(profile) && (!options.date || lateExerciseSwapsApply(profile, options.date)))
  const lateEffort = !!options.date && lateInPregnancy(profile, options.date)
  const level: Level = knownLevelOf(profile) ?? 'beginner'
  const older = (profile.age ?? 0) >= 60 && (level === 'beginner' || level === 'novice')
  const window: SessionDuration = WINDOWS[profile.session_duration_preference] ? profile.session_duration_preference : '45-60'
  const b = Math.min(4, Math.max(1, Math.round(block)))
  const p: UserProfile = { ...profile, plan_week: { block: b - 1, late } }
  const w: Who = {
    profile: p, block: b, level, goal: (profile.fitness_goal ?? 'hypertrophy') as Goal, window, kit: KIT[equipmentTierFor(profile) ?? 'full_gym'] ?? 'gym',
    learner: level === 'beginner' || older, older, supported: level === 'beginner' || older || (profile.injuries ?? []).includes('lower_back'),
    lowRecovery: effectiveRecoveryCapacity(profile) === 'low', bans, pool: poolOf(p, b - 1, bans, late), firstPool: poolOf(p, 0, bans, late),
  }

  // The days: the engine's own answer to which of them lift.
  const available = profile.training_days.filter(d => d.available).map(d => d.day).sort((x, y) => dayIndex(x) - dayIndex(y))
  const lifting = liftingDaysFor(profile, false, false)
  const dropped = new Set(daysDroppedForRecovery(profile, bans))
  const ownCardio = lifting ? available.filter(d => !lifting.has(d)) : []
  const days = available.filter(d => !ownCardio.includes(d) && !dropped.has(d))
  if (days.length < 2) return notCovered(`A week with ${days.length} lifting day is not written in the blueprints yet.`)

  const sport = hardSportDays(profile.concurrent_activities)
  const fighter = sport.size > 0 && (w.goal === 'conditioning' || profile.training_style === 'combat')
  const pref = profile.workout_split_preference ?? 'ai_recommendation'
  const said = pref === 'ai_recommendation' ? null : CHOSEN_SPLITS[pref as WorkoutSplit]?.[days.length]
  if (pref !== 'ai_recommendation' && !said) return notCovered(`The split on the profile (${pref.replace('_', ' ')}) is not written in the blueprints for ${days.length} days.`)
  const n = days.length as 2 | 3 | 4 | 5 | 6
  const family = w.learner ? 'learner' : w.goal === 'hypertrophy' && (level === 'intermediate' || level === 'advanced') ? 'muscle' : 'everyone'
  const split = said ?? SPLITS[family][n]
  let types: DayTypeId[] = fighter && !said ? sportDays(days, sport) : split.map(d => typeOf(w, d))
  // Hard days hard: with a hard sport outside the sport week, the leg days go on or after the class days (the engine's own placing).
  if (!fighter && sport.size > 0) types = placeLegDaysForHardSport(days, types, profile.concurrent_activities, t => /^Lower/.test(t))

  // Cardio: what goes inside a session, then what has a day of its own.
  const loves = profile.conditioning_preference === 'love', hates = profile.conditioning_preference === 'avoid'
  const machine = (names: readonly string[]) => names.find(x => w.pool.has(x))
  const easyOn = machine(CARDIO.easyMachines)
  const allowsHard = !healthCautionApplies(profile) && !(w.learner) && !w.lowRecovery
  const hybridPiece = w.goal === 'hypertrophy' && (profile.training_style ?? 'hybrid') === 'hybrid' && !w.learner && level !== 'novice' && !hates && allowsHard && WINDOWS[window].min >= 60 && sport.size === 0
  const insideFor = (type: DayTypeId): { minutes: number; least?: number; text: string } | undefined => {
    if (type === 'Hard Gym') { const on = machine(CARDIO.roundMachines); const r = CARDIO.rounds[b - 1]; return allowsHard && on && WINDOWS[window].min >= 45 ? { minutes: r.rounds * 4 + 1, text: `${r.rounds} ${CARDIO.roundsText} (effort ${r.effort} out of 10), on the ${on}` } : undefined }
    if (type === 'Upper and Power') return WINDOWS[window].min >= 45 ? { minutes: CARDIO.afterPower, text: `${easyOn ? `Easy on the ${easyOn}` : 'An easy walk'}, ${CARDIO.talk}` } : undefined
    if (type === 'Easy Day') return { minutes: Math.min(CARDIO.easyDay, Math.round(WINDOWS[window].min / 2)), text: `${easyOn ? `Easy on the ${easyOn}` : 'An easy walk outdoors'}, ${CARDIO.talk}` }
    if (type === 'Lower B' && hybridPiece) { const on = machine(['Rowing Machine', ...CARDIO.roundMachines]); return on ? { minutes: CARDIO.hybrid.minutes, text: `${CARDIO.hybrid.text}, on the ${on}` } : undefined }
    if (w.older && w.goal !== 'hypertrophy' && WINDOWS[window].min >= 45) return { minutes: CARDIO.older[0], least: CARDIO.older[1], text: `Walking${w.pool.has('Treadmill (Steady)') ? ' on the Treadmill (Steady)' : ''}, ${CARDIO.talk}` }
    return undefined
  }

  const leftOut: LeftOut[] = [], week: Week = { used: new Map(), leads: new Map(), mains: new Map() }
  const ctx: Ctx = { withPush: types.includes('Push'), sport: sport.size > 0 && !fighter, twoDays: types.filter(t => DAY_TYPES[t].places.length > 0).length === 2 }
  days.forEach((day, i) => {
    const lead = placesOf(w, types[i], ctx).find(x => x.tier === 1)
    const got = lead ? pick(w, week, new Set(), lead.slot, lead, false) : null
    if (lead && got && 'name' in got) { week.mains.set(day, got.name); week.used.set(got.name, lead.slot); if (!week.leads.has(lead.slot)) week.leads.set(lead.slot, got.name) }
  })
  const built: BlueprintDay[] = []
  const cardio: BlueprintWeek['cardio'] = []
  const easyOwn: string[] = [], goalOwn: string[] = []
  days.forEach((day, i) => {
    if (types[i] === 'Easy Aerobic') { easyOwn.push(day); return }
    if (types[i] === 'Goal Cardio') { goalOwn.push(day); return }
    built.push(buildDay(w, week, day, types[i], { ...ctx, late, fighter, cardio: insideFor(types[i]) }, leftOut))
  })
  easyOwn.push(...ownCardio)

  // Days off for the easy sessions: spread round the week, never a hard sport night, the day before a leg day last.
  const off = WEEK.filter(d => !available.includes(d) && !sport.has(dayIndex(d)))
  const want = (w.goal === 'hypertrophy' && hates) || fighter ? 0 : CARDIO.easy[w.goal].days
  const beforeLegs = (d: string) => built.some(x => x.day === upcoming(d, 1) && DAY_TYPES[x.type].legsLead)
  const gap = (x: string, y: string) => { const g = Math.abs(dayIndex(x) - dayIndex(y)); return Math.min(g, 7 - g) }
  const named = [...easyOwn]
  const nextOff = () => off.filter(d => !named.includes(d)).sort((x, y) => Math.min(2, ...named.map(n => gap(y, n))) - Math.min(2, ...named.map(n => gap(x, n))) || Number(beforeLegs(x)) - Number(beforeLegs(y)) || dayIndex(x) - dayIndex(y))[0]
  while (named.length < want && nextOff()) named.push(nextOff())
  let intervalDay = goalOwn[0]
  const wantsIntervals = allowsHard && !hates && !fighter && sport.size === 0 && (w.goal === 'conditioning' || (w.goal === 'fat_loss' && loves && level !== 'novice'))
  if (!intervalDay && wantsIntervals) intervalDay = (w.goal === 'conditioning' ? nextOff() : undefined) ?? (named.pop() as string)
  const minutesSaid = (w.older ? CARDIO.olderWalk : CARDIO.easy[w.goal].minutes)[b - 1]
  const where = w.level === 'beginner' || w.older || !easyOn ? CARDIO.outdoors : `easy on the ${easyOn}, or ${CARDIO.outdoors}`
  if (intervalDay && wantsIntervals) { const on = machine(CARDIO.roundMachines); cardio.push({ days: [intervalDay], text: `${CARDIO.intervals.minutes} minutes${on ? ` on the ${on}` : ''}: ${CARDIO.intervals.text}.` }) }
  else if (goalOwn.length) named.push(...goalOwn)
  if (named.length) cardio.push({ days: [...new Set(named)].sort((x, y) => dayIndex(x) - dayIndex(y)), text: `${minutesSaid} minutes: ${where}, ${CARDIO.talk}. Logged like the lifting.` })
  if (fighter) cardio.push({ days: [...off], text: 'Rest, or a 20-30 minute easy walk. The classes and the hard gym day are the week\'s hard work.' })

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
