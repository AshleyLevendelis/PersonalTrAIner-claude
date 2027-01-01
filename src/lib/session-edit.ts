// ---------------------------------------------------------------------------
// EDITING ONE SESSION'S EXERCISE LIST — add, remove, and reorder.
//
// Ashley, 11 Sep 2026, from the must-have audit: an exercise could be swapped
// or banned and nothing else. Banning rewrites every week of every block
// (mesocycle-edit.ts:353), so "not today" did not exist; neither did moving
// one earlier or later.
//
// THE TAIL MOVED OUT, 13 Sep 2026. Everything that must hold after a day's
// exercise list changes shape now lives in settle-week.ts, because this file
// was the only caller and every OTHER in-place edit — swap, ban, volume —
// re-ran none of it. See that file's header for what each edit was missing.
//
// CORRECTED AT THE SAME TIME, and worth knowing because the wrong version was
// written down here and in the must-have list: this header used to say
// enforceWeeklyPatternBalance was unreachable "because it needs the candidate
// pool and the whole generation context". It does not. Its signature is
// (days: WorkoutDay[]) => void — the same shape as the two passes already
// called here. Only balanceWeeklyStructure genuinely needs the pool and the
// trace, and it swaps exercise IDENTITIES, which would overwrite the edit
// somebody just made. The reachable half is now part of the tail.
//
// The precedent is volume-adjust.ts — the one production path that already
// mutates a session outside generation. It touches sets only, clamps through
// the generator's own bounds, and refuses rather than overrun the time cap.
// This file extends that shape; it does not invent one.
//
// Scope vocabulary is mesocycle-edit's, deliberately: 'today' patches one
// (week, day), 'permanent' the rest of THIS block. A third meaning would be a
// third thing for someone to get wrong.
// ---------------------------------------------------------------------------
import type { MesocycleWeek, Exercise, UserProfile, ExerciseTier, WorkoutDay } from './types'
import { getExerciseEntry, type ExerciseEntry } from './exercise-db'
import type { LoadPrescription } from './load-prescription'
import { settleWeek } from './settle-week'
import { applyReplacement, type SwapScope } from './mesocycle-edit'
import { mapTier, isPlacedWithCompounds, withCompoundPlaced } from './exercise-plan'
import { isMovementPrepRow } from './session-duration'

/**
 * The fewest exercises a session may be reduced to. The same floor
 * sizeBlockToRestBudget's phase B already keeps (exercise-plan.ts:5472-5493) —
 * stated once here rather than guessed at a second time.
 */
export const MIN_EXERCISES_PER_SESSION = 3

export interface SessionEditResult {
  mesocycle: MesocycleWeek[]
  /** True when the edit actually changed something. False leaves the input untouched. */
  changed: boolean
  /** Why nothing happened, in words a person can read. Empty when `changed`. */
  refusal?: string
  /** What the change costs, said before the tap when it works against the plan (advise, then allow: 28 Nov 2026). */
  note?: string
}

/** Which weeks a scope reaches — mesocycle-edit's own rule, kept identical. */
function targetWeekNumbers(mesocycle: MesocycleWeek[], weekNumber: number, scope: SwapScope): number[] {
  if (scope === 'today') return [weekNumber]
  const current = mesocycle.find(w => w.week_number === weekNumber)
  if (!current) return [weekNumber]
  return mesocycle
    .filter(w => w.block_number === current.block_number && w.week_number >= weekNumber)
    .map(w => w.week_number)
}

/**
 * THE SAME SLOT IN A LATER WEEK (QA round 2, 8 Nov 2026). The block rotates a slot through variants of one movement
 * (Dumbbell Curls in week 2, Hammer Curls in weeks 3-4), so "Whole block" removal, which checked the NAME, took the slot
 * out of this week only while saying it was gone for the block; the swap, which goes by position, did replace it. The
 * position must hold the same movement: the same name, or a variant of it (one catalogue substitution group). A
 * different movement at that index is never removed.
 */
function sameSlot(slot: Exercise, target: Exercise): boolean {
  if (slot.name === target.name) return true
  const a = getExerciseEntry(slot.name)?.substitution_group
  const b = getExerciseEntry(target.name)?.substitution_group
  return !!a && a === b
}

export interface RemoveExerciseParams {
  mesocycle: MesocycleWeek[]
  profile: UserProfile
  weekNumber: number
  dayName: string
  exIndex: number
  scope: SwapScope
}

/**
 * Take one exercise out of a session, without banning it from the plan.
 *
 * (Since 28 Nov 2026 below MIN_EXERCISES_PER_SESSION is advised in `note`, not refused; the last exercise is.) Was: a session below MIN_EXERCISES_PER_SESSION is
 * not a session. The superset partner it may orphan is repaired by
 * clearOrphanedSupersetLabels in the shared tail, which also undoes the
 * `rest: 'alternate'` that partner was carrying.
 */
export function removeExerciseFromSession(params: RemoveExerciseParams): SessionEditResult {
  const { mesocycle, profile, weekNumber, dayName, exIndex, scope } = params
  const week = mesocycle.find(w => w.week_number === weekNumber)
  const day = week?.days.find(d => d.day === dayName)
  const target = day?.exercises[exIndex]
  if (!week || !day || !target) {
    return { mesocycle, changed: false, refusal: "I couldn't find that exercise on that day." }
  }
  // ADVISE, THEN ALLOW (his ruling 28 Nov 2026): below three exercises is said, never refused. Only the LAST exercise
  // is not taken out, because a session with nothing in it is a rest day, and that is the change to offer.
  const left = day.exercises.length - 1
  // A SESSION HE ADDED (his live report, 5 Dec 2026): its last exercise takes the whole session off and puts the day
  // back exactly as it was. The refusal below is for a session the PLAN put there, never for his own addition.
  if (left < 1 && isAddedSession(day)) return removeAddedSession({ mesocycle, weekNumber, dayName, scope })
  if (left < 1) {
    return { mesocycle, changed: false, refusal: `${target.name} is the last exercise on ${dayName}. To skip the session, take ${dayName} as a rest day instead.` }
  }
  const note = left < MIN_EXERCISES_PER_SESSION
    ? `That leaves ${dayName} with ${left} exercise${left === 1 ? '' : 's'}. A short session still counts, but ${dayName} loses that work; swapping it for something easier keeps it.`
    : undefined

  const weeks = new Set(targetWeekNumbers(mesocycle, weekNumber, scope))
  let changed = false
  const next = mesocycle.map(w => {
    if (!weeks.has(w.week_number)) return w
    const d = w.days.find(x => x.day === dayName)
    // Positional, and NAME-CHECKED — a later week may have rotated this slot
    // to a different exercise, and removing whatever happens to sit at index 3
    // is not what anyone asked for.
    const slot = d?.exercises[exIndex]
    if (!d || !slot || !sameSlot(slot, target)) return w
    if (d.exercises.length - 1 < 1) return w
    changed = true
    const kept = d.exercises.filter((_, i) => i !== exIndex)
    // An added session is named for what is on it, so it follows the lift that is left.
    const trimmed = { ...d, exercises: kept, ...(isAddedSession(d) && kept[0] ? { focus: `${ADDED_SESSION_PREFIX}${kept[0].name}` } : {}) }
    return settleWeek({ ...w, days: w.days.map(x => (x.day === dayName ? trimmed : x)) }, dayName, profile).week
  })
  return changed
    ? { mesocycle: next, changed: true, ...(note ? { note } : {}) }
    : { mesocycle, changed: false, refusal: "I couldn't find that exercise on that day." }
}

// ---------------------------------------------------------------------------
// A SESSION HE ADDED, TAKEN OFF WHOLE — his live report of 5 Dec 2026: Face Pulls added to a rest Saturday could not
// be removed ("the last exercise on Saturday… take Saturday as a rest day instead"), and taking a rest day then marked
// a PLAN rest day as one he chose. The lead's ruling (advise, then allow; "a day may hold two sessions", 28 Nov 2026):
// a session he added can be taken off whole, with Undo, putting the day back exactly as it was.
// ---------------------------------------------------------------------------
import { ADDED_SESSION_PREFIX } from './day-delete-request'
export { ADDED_SESSION_PREFIX }

/** The day before a rest-day addition grew it, without the parts the addition brought. */
function priorOf(d: WorkoutDay): WorkoutDay {
  const { added_session: _a, ...rest } = d
  return JSON.parse(JSON.stringify(rest)) as WorkoutDay
}

/**
 * A session HE ADDED to a day the plan left without one: grown by addExerciseToSession on a rest day. A row saved
 * before 5 Dec 2026 carries no record of the day it grew from, so its name says it (the add path is the only writer
 * of that prefix).
 */
export function isAddedSession(day: WorkoutDay | undefined | null): boolean {
  if (!day || day.exercises.length === 0) return false
  return !!day.added_session || day.focus.startsWith(ADDED_SESSION_PREFIX)
}

/** What an exercise menu's remove item says: the last exercise of a session he added takes the session off. */
export function removeVerbFor(day: WorkoutDay | undefined | null, exIndex: number): string {
  return isAddedSession(day) && day!.exercises.length === 1 && exIndex === 0 ? 'Delete this session' : 'Take out of this session'
}

/**
 * THE QUESTION BEFORE A LOGGED SESSION HE ADDED IS DELETED (his ruling 5 Dec 2026, "You should be able to delete. Even
 * if it has been logged. Rather than undo."): asked once, naming the count, the lead's words.
 */
export function deleteAddedSessionQuestion(dayName: string, name: string, working: number): string {
  return `Delete ${dayName}'s ${name} session, ${working} set${working === 1 ? '' : 's'} logged?`
}

/** The day put back as it was before the addition: its saved self, else a plain plan rest day. */
export function restoredFromAdded(d: WorkoutDay): WorkoutDay {
  if (d.added_session?.prior) return JSON.parse(JSON.stringify(d.added_session.prior)) as WorkoutDay
  const { added_session: _a, warmup: _w, is_scheduled: _s, order_set_by_person: _o, ...rest } = d
  return { ...rest, focus: 'Rest', exercises: [] }
}

/**
 * Take a session he added off the day, whole. `scope` is the plan-edit scope: 'today' is that week's day, 'permanent'
 * every later week of the block where the same day is still his addition. A week whose row did not exist before the
 * addition loses the row again. Nothing here reads the log: the caller refuses when sets are logged (deleting logged
 * work is Session history's Delete, his 29 Nov ruling).
 */
export function removeAddedSession(params: { mesocycle: MesocycleWeek[]; weekNumber: number; dayName: string; scope: SwapScope }): SessionEditResult {
  const { mesocycle, weekNumber, dayName, scope } = params
  const day = mesocycle.find(w => w.week_number === weekNumber)?.days.find(d => d.day === dayName)
  if (!isAddedSession(day)) return { mesocycle, changed: false, refusal: `${dayName} has no session you added.` }
  const weeks = new Set(targetWeekNumbers(mesocycle, weekNumber, scope))
  let changed = false
  const next = mesocycle.map(w => {
    if (!weeks.has(w.week_number)) return w
    const d = w.days.find(x => x.day === dayName)
    if (!d || !isAddedSession(d)) return w
    changed = true
    const hadNoRow = !!d.added_session && d.added_session.prior === null
    return { ...w, days: hadNoRow ? w.days.filter(x => x.day !== dayName) : w.days.map(x => (x.day === dayName ? restoredFromAdded(x) : x)) }
  })
  return changed
    ? { mesocycle: next, changed: true, note: `${dayName} goes back to the rest day your plan had.` }
    : { mesocycle, changed: false, refusal: `${dayName} has no session you added.` }
}

/**
 * WHERE A NEW EXERCISE GOES IN THE ORDER — generation's own sequence, not the
 * end of the list. Appending blindly would put a squat after the calf raises.
 */
const TIER_RANK: Record<ExerciseTier, number> = {
  tier_0_primer: 0,
  tier_1_primary: 1,
  tier_2_secondary: 2,
  tier_3_isolation: 3,
  tier_4_finisher: 4,
}

export interface AddExerciseParams {
  mesocycle: MesocycleWeek[]
  profile: UserProfile
  weekNumber: number
  dayName: string
  /**
   * The movement to add. RESOLVED AGAINST THE CONSTRAINED POOL BY THE CALLER,
   * never by a name typed here or by the model: `getConstrainedPool` is what
   * applies equipment, injuries and bans, and an addition that skipped it
   * would be the one path into the plan that those filters do not guard.
   */
  entry: ExerciseEntry
  /**
   * What to prescribe. Computed by the caller because `recomputeLoad` is async
   * (it reaches for the progression engine) and this file is not — the same
   * split the swap dialog already makes.
   *
   * NULL MEANS "NOT PRICED YET", and it is a real case rather than a lazy
   * default. The coach's proposal builders are synchronous by a decision
   * already recorded for swap (ChatAssistant: mirroring recomputeLoad's
   * composition to preview a number that confirm supersedes anyway would
   * duplicate real logic to be approximately wrong), so the coach's card is
   * built from an UNPRICED trial and `executeExerciseAdd` prices it for real
   * at confirm. The length and the balance cost the card states do not read
   * the weight, so both are exact either way.
   *
   * Explicitly null rather than a fabricated prescription: passing a made-up
   * one through `applyReplacement` is how a peer's weight ends up under a
   * different movement's name, which is the leak its primer guard and its
   * ramp_up clearing both exist to stop.
   */
  load: LoadPrescription | null
  scope: SwapScope
}

/**
 * What an unpriced slot says instead of a weight — the same sentence the
 * reset branch of `recomputeLoad` produces, so the card and the confirmed
 * plan do not tell two different stories about a lift with no history.
 */
const UNPRICED_BASIS = 'New lift — find your working weight this session, then let it ramp from here.'

/**
 * Put one exercise INTO a session, as part of the plan.
 *
 * The last missing operation in the exercise grain. Extra work could always be
 * LOGGED (AddUnplannedWork), which is a different thing: a logged extra never
 * counts towards the week's prescribed volume, the balance passes never see
 * it, and the coach cannot plan around it.
 *
 * WHERE THE NUMBERS COME FROM — a PEER, not an invention. Sets, reps and rest
 * are taken from the nearest exercise in the same day at the same tier, so the
 * addition looks like the session it is joining AND inherits numbers that have
 * already been through this week's progression, deload and duration passes.
 * `applyReplacement` does the carrying, which also buys the primer guard, the
 * prescription-unit rule, and the clearing of ramp blocks and selection notes
 * that belong to a different movement.
 *
 * ASHLEY'S RULING, 13 Sep 2026, on what this does to the clock: adding work
 * makes the session longer, and the app SAYS the new length rather than
 * trimming something else to pay for it. So nothing here touches any other
 * exercise. The caller states the cost before the tap.
 */
export function addExerciseToSession(params: AddExerciseParams): SessionEditResult {
  const { profile, weekNumber, dayName, entry, load, scope } = params
  // A REST DAY WITH NO ROW AT ALL (fix 11: the plan stores only the days it uses) is given an empty one in each week the
  // change reaches, so it can take the exercise like any rest day.
  // Only a real weekday: a name that is no day at all is still refused below, never invented.
  const isWeekday = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'].includes(dayName)
  const hadRow = new Set(params.mesocycle.filter(w => w.days.some(d => d.day === dayName)).map(w => w.week_number))
  const mesocycle = params.mesocycle.map(w => (isWeekday && targetWeekNumbers(params.mesocycle, weekNumber, scope).includes(w.week_number) && !w.days.some(d => d.day === dayName)
    ? { ...w, days: [...w.days, { day: dayName, focus: 'Rest', exercises: [] }] }
    : w))
  const week = mesocycle.find(w => w.week_number === weekNumber)
  const day = week?.days.find(d => d.day === dayName)
  if (!week || !day) return { mesocycle: params.mesocycle, changed: false, refusal: "I couldn't find that day on your plan." }
  // A NEAR-COPY GOES IN WHEN HE PICKS IT (his ruling 28 Nov 2026, "Yes, with a note"; it reverses 3 Nov's
  // "Searchable, log-only" for adding and swapping): priced from its parent (its fields are the parent's), the card
  // naming the plan's own choice (nearCopyNote). The generator never picks one.
  // A REST DAY TAKES IT AND BECOMES A TRAINING DAY (advise, then allow, fix 9, 28 Nov 2026): it was refused ("Make it
  // a training day first"), which no screen could do. The caller says so before the tap (restDayAdditionNote); it is
  // never done silently, because he asked for it.
  if (day.exercises.some(e => e.name === entry.name)) {
    return { mesocycle: params.mesocycle, changed: false, refusal: `${entry.name} is already on ${dayName}.` }
  }

  const newTier = mapTier(entry.mechanics_tier)
  const weeks = new Set(targetWeekNumbers(mesocycle, weekNumber, scope))
  let changed = false
  const next = mesocycle.map(w => {
    if (!weeks.has(w.week_number)) return w
    const d = w.days.find(x => x.day === dayName)
    if (!d) return w
    // A later week may have rotated its accessories; adding a duplicate there
    // is not what was asked for either.
    if (d.exercises.some(e => e.name === entry.name)) return w

    // ON A REST DAY the numbers come from the SAME WEEK's own training days (CSCS, mine): sets, reps and rest are this
    // block and phase's prescription for that tier, as they would be on a day the plan built.
    const restDay = d.exercises.length === 0
    const template = peerTemplate(restDay ? w.days.flatMap(x => x.exercises) : d.exercises, newTier)
    if (!template) return w
    const priced = load ?? {
      display: 'Find your working weight',
      starting_weight_kg: null,
      per_set: null,
      basis: UNPRICED_BASIS,
    } as unknown as LoadPrescription
    // (His addition is his own: it never takes a place, a pair or the first lift's mark from the row it was dosed like.)
    const { slot: _place, in_main_place: _main, superset_label: _pair, ...dosed } = applyReplacement(template, entry, priced, profile)
    const slot: Exercise = {
      ...(template.slot ? dosed : applyReplacement(template, entry, priced, profile)),
      added_by_person: true,
      // THE PEER'S SUPERSET REST DOES NOT COME WITH IT. applyReplacement
      // clears `superset_label` but carries `rest`, and a peer that was half
      // of a pair carries `rest: 'alternate'` — which on a slot with no
      // partner is an instruction to alternate with nothing.
      // clearOrphanedSupersetLabels in the tail repairs orphaned LABELS and
      // would never see this one, because this slot has no label to orphan.
      ...(template.rest === 'alternate' ? { rest: fallbackRest(d.exercises) } : {}),
    }

    changed = true
    const exercises = insertByTier(d.exercises, slot, newTier)
    // A rest day that takes work is a training day: counted as a session, named for what is on it.
    // The day as it was is kept on the row (added_session.prior), so taking the session off puts it back EXACTLY: a
    // plan rest day stays a plan rest day, its optional cardio and its name with it (5 Dec 2026).
    const grown = restDay
      ? { ...d, exercises, focus: `${ADDED_SESSION_PREFIX}${entry.name}`, is_scheduled: true, added_session: { prior: hadRow.has(w.week_number) ? priorOf(d) : null } }
      : { ...d, exercises }
    // NO WEEK-BALANCE PASS (whole-app QA walk, 7 Nov 2026). It is the one pass that changes OTHER days, and here it
    // broke the contract above: adding one press "just today" put a set on three pulling exercises across Tuesday and
    // Friday (66 of 288 adds on a 72-plan grid), and nothing said so. The card already states what the addition does
    // to the week's balance (assessAddition's cost line); it is her extra work, not a reason to reprogram two other
    // sessions. The day's own passes (hierarchy, one weight, load coherence, warm-up) still run.
    return settleWeek({ ...w, days: w.days.map(x => (x.day === dayName ? grown : x)) }, dayName, profile, { weekBalance: false }).week
  })

  return changed
    ? { mesocycle: next, changed: true }
    : { mesocycle: params.mesocycle, changed: false, refusal: `I couldn't add ${entry.name} to ${dayName}.` }
}

/**
 * The programming a newly added exercise would inherit on this day — the peer
 * template's sets, reps and effort, read WITHOUT performing the edit.
 *
 * Exported because pricing the incoming lift is async (`recomputeLoad` reaches
 * the progression engine) and this module is not, so the caller has to price
 * it BEFORE calling `addExerciseToSession`. Both sides therefore have to agree
 * on which peer they are copying: if the caller guessed its own sets and reps,
 * the weight on the card could be computed for a set count the plan never
 * receives. One function, one answer.
 *
 * Returns null when there is no peer to copy — an empty day, which the add
 * itself refuses anyway.
 */
export function peerProgrammingFor(
  exercises: Exercise[],
  tier: ExerciseTier,
): { sets: number; reps: string; intensity: string } | null {
  const template = peerTemplate(exercises, tier)
  if (!template) return null
  return { sets: template.sets, reps: template.reps, intensity: template.intensity ?? 'RPE 7-8' }
}

/**
 * The exercise whose programming the new one should copy: same tier first,
 * then the nearest tier, and never a superset half if a plain slot exists —
 * a pair's numbers are chosen to alternate and read oddly on their own.
 */
function peerTemplate(exercises: Exercise[], tier: ExerciseTier): Exercise | null {
  const rank = TIER_RANK[tier]
  const plain = exercises.filter(e => !e.superset_label)
  const pool = plain.length > 0 ? plain : exercises
  const sameTier = pool.filter(e => e.tier === tier)
  if (sameTier.length > 0) return sameTier[sameTier.length - 1]
  // Nearest by tier distance, preferring the one BELOW (an accessory's numbers
  // under-prescribe a compound rather than over-prescribing it, which is the
  // safer way to be wrong about a movement nobody has done yet).
  return [...pool].sort((a, b) => {
    const da = Math.abs((a.tier ? TIER_RANK[a.tier] : 3) - rank)
    const db = Math.abs((b.tier ? TIER_RANK[b.tier] : 3) - rank)
    if (da !== db) return da - db
    return (b.tier ? TIER_RANK[b.tier] : 3) - (a.tier ? TIER_RANK[a.tier] : 3)
  })[0] ?? null
}

/**
 * THE REASON, SAID BEFORE AN ADDITION TURNS A REST DAY INTO A TRAINING DAY (fix 9). One sentence for the screen's card
 * and the coach's: what it costs and what stays true. CSCS, mine: one extra session in a week is recoverable; the
 * cost is the rest the plan put there, felt in the next session.
 */
export function restDayAdditionNote(dayName: string, scope: 'today' | 'permanent'): string {
  return scope === 'today'
    ? `${dayName} is a rest day, so this makes it a training day this week. That's fine if you're recovering well; the rest it replaces was there to let your next session go well.`
    : `${dayName} is a rest day, so this makes it a training day for the rest of this block: one more session each week. That's fine if you're recovering well; if your sessions start to feel heavier, take it back off.`
}

/** A plain rest for a slot that inherited a superset's 'alternate'. */
function fallbackRest(exercises: Exercise[]): string {
  const plain = exercises.find(e => e.rest && e.rest !== 'alternate')
  return plain?.rest ?? '90s'
}

/**
 * Insert in generation's tier order, and NEVER between the two halves of a
 * labelled superset — buildSupersetPairs goes out of its way to make them
 * adjacent and the scorer deducts for `superset_not_adjacent`, so landing in
 * the middle of one would break the thing the label means.
 */
export function insertByTier(exercises: Exercise[], slot: Exercise, tier: ExerciseTier): Exercise[] {
  // A COMPOUND GOES IN WITH THE COMPOUNDS, by generation's own rule (withCompoundPlaced, 30 Nov 2026): after the day's
  // last compound, before its first isolation, never ahead of the main lift. The tier scan below put an added press
  // in front of a rehab drill sitting straight after the warm-up, and so in front of the main lift too.
  const entry = getExerciseEntry(slot.name)
  if (entry && isPlacedWithCompounds(entry)) return withCompoundPlaced([...exercises, slot], exercises.length)
  const rank = TIER_RANK[tier]
  let at = exercises.length
  for (let i = 0; i < exercises.length; i++) {
    const theirs = exercises[i].tier ? TIER_RANK[exercises[i].tier!] : 3
    if (theirs > rank) { at = i; break }
  }
  // Nudge forward off a superset seam.
  while (
    at > 0 && at < exercises.length
    && exercises[at - 1].superset_label
    && exercises[at - 1].superset_label === exercises[at].superset_label
  ) at++
  return [...exercises.slice(0, at), slot, ...exercises.slice(at)]
}

export interface MoveExerciseParams {
  mesocycle: MesocycleWeek[]
  profile: UserProfile
  weekNumber: number
  dayName: string
  fromIndex: number
  toIndex: number
  scope: SwapScope
}

/**
 * Move one exercise earlier or later in its session.
 *
 * SUPERSET PARTNERS MOVE TOGETHER. A superset's two halves must stay adjacent
 * — buildSupersetPairs goes out of its way to make them so
 * (exercise-plan.ts:1002-1018) and the scorer deducts for
 * `superset_not_adjacent`. Moving one half alone would break the thing the
 * label means, so the whole pair travels.
 *
 * Nothing here re-prices anything: order carries no load.
 */
export function moveExerciseInSession(params: MoveExerciseParams): SessionEditResult {
  const { mesocycle, profile, weekNumber, dayName, fromIndex, toIndex, scope } = params
  const week = mesocycle.find(w => w.week_number === weekNumber)
  const day = week?.days.find(d => d.day === dayName)
  const target = day?.exercises[fromIndex]
  if (!week || !day || !target) {
    return { mesocycle, changed: false, refusal: "I couldn't find that exercise on that day." }
  }
  if (toIndex < 0 || toIndex >= day.exercises.length) {
    return { mesocycle, changed: false, refusal: "That would put it outside the session." }
  }
  if (toIndex === fromIndex) {
    return { mesocycle, changed: false, refusal: `${target.name} is already there.` }
  }

  const weeks = new Set(targetWeekNumbers(mesocycle, weekNumber, scope))
  let changed = false
  const next = mesocycle.map(w => {
    if (!weeks.has(w.week_number)) return w
    const d = w.days.find(x => x.day === dayName)
    const slot = d?.exercises[fromIndex]
    if (!d || !slot || slot.name !== target.name) return w
    const reordered = reorderWithSupersets(d.exercises, fromIndex, toIndex)
    if (!reordered) return w
    changed = true
    // THE SHARED TAIL, 13 Sep 2026, replacing a warm-up-only rebuild.
    //
    // The old comment here argued the coherence passes had nothing to say
    // because no load or volume changed, and on its own terms that is right.
    // But the must-have list stated that moving re-ran them, no check would
    // have noticed either way, and "this particular edit happens not to need
    // three of the four" is a claim that has to stay true as both sides change.
    // The passes preserve order (enforceSetHierarchy is a map, not a sort) and
    // are no-ops on a week they have nothing to fix, so running them costs the
    // move nothing and makes one rule true of every edit instead of most.
    // HIS ORDER IS MARKED AS HIS (3 Dec 2026): the saved-plan compound repair never puts a day he re-ordered back.
    return settleWeek({ ...w, days: w.days.map(x => (x.day === dayName ? { ...d, exercises: reordered, order_set_by_person: true } : x)) }, dayName, profile, { weekBalance: false }).week
  })
  return changed
    ? { mesocycle: next, changed: true }
    : { mesocycle, changed: false, refusal: "I couldn't move that one." }
}

/**
 * THE WARM-UP MOVE NOW COMES AFTER WORK HAS STARTED (the Exercise walk, 18 Nov 2026, finding E6). "Move earlier" on
 * the main lift put it in front of the session's warm-up move, and nothing said so. A warm-up drill is there to
 * prepare the first working lift (CSCS: activation and low-dose explosive work come before the loaded pattern they
 * prepare; done after it they are just two more easy sets). His order is his to choose (his 14 Sep rule: say what a
 * change costs, never refuse what is not unsafe), so the move goes ahead and the app says one sentence.
 * Returns the sentence when the day opened with its warm-up moves BEFORE the change and no longer does; null
 * otherwise (a day he had already rearranged is not told twice).
 */
export function warmUpNowAfterWork(before: readonly Exercise[], after: readonly Exercise[]): string | null {
  const opensWithPrep = (list: readonly Exercise[]) => {
    const firstWork = list.findIndex(ex => !isMovementPrepRow(ex))
    return firstWork === -1 || !list.slice(firstWork).some(isMovementPrepRow)
  }
  if (!opensWithPrep(before) || opensWithPrep(after)) return null
  const firstWork = after.findIndex(ex => !isMovementPrepRow(ex))
  const late = after.slice(firstWork).find(isMovementPrepRow)
  return late ? `${late.name} is this session's warm-up move, and it now comes after ${after[firstWork].name}.` : null
}

/**
 * The array move, with a superset's members travelling as one block. Returns
 * null when the move would change nothing.
 */
export function reorderWithSupersets(exercises: Exercise[], fromIndex: number, toIndex: number): Exercise[] | null {
  const target = exercises[fromIndex]
  if (!target) return null
  const letter = target.superset_label?.[0]
  const blockIdx = letter
    ? exercises.map((ex, i) => (ex.superset_label?.[0] === letter ? i : -1)).filter(i => i >= 0)
    : [fromIndex]
  const blockSet = new Set(blockIdx)
  const block = blockIdx.map(i => exercises[i])
  const rest = exercises.filter((_, i) => !blockSet.has(i))
  const restIdx = exercises.map((_, i) => i).filter(i => !blockSet.has(i))
  // Where the block lands among what remains. `toIndex` is a position in the
  // ORIGINAL list, so it is translated by counting how many of the survivors
  // belong in front of it. Moving DOWN, the destination slot is one the block
  // vacates on its way past, so the exercise now sitting AT toIndex stays in
  // front (<=); moving UP it does not (<). Getting this backwards lands a
  // downward move one short — the off-by-one the gate caught.
  const down = toIndex > fromIndex
  // ONE STEP FOR THE PAIR, NOT ONE STEP INSIDE IT (the testers' report, 4 Dec 2026, S2 #11): "Move later" on A1 aimed at
  // A2, its own partner, so the pair landed where it stood and nothing happened, with no word. A step that lands inside
  // its own block is a step past the block's far edge; with nothing there, there is nowhere to go.
  if (blockSet.has(toIndex) && toIndex !== fromIndex) {
    toIndex = down ? Math.max(...blockIdx) + 1 : Math.min(...blockIdx) - 1
    if (toIndex < 0 || toIndex >= exercises.length) return null
  }
  // A SUPERSET IN THE WAY IS STEPPED OVER WHOLE (QA round 2, 8 Nov 2026): "Move later" on the exercise in front of a
  // pair landed it BETWEEN A1 and A2 in the saved plan, while the card, which draws a pair together, looked right.
  // The destination is widened to the far edge of the block it falls in, so a move passes the pair, never splits it.
  const destLetter = exercises[toIndex]?.superset_label?.[0]
  if (destLetter && destLetter !== letter) {
    const destBlock = exercises.map((ex, i) => (ex.superset_label?.[0] === destLetter ? i : -1)).filter(i => i >= 0)
    toIndex = down ? Math.max(...destBlock) : Math.min(...destBlock)
  }
  const at = restIdx.filter(i => (down ? i <= toIndex : i < toIndex)).length
  const next = [...rest.slice(0, at), ...block, ...rest.slice(at)]
  if (next.every((ex, i) => ex === exercises[i])) return null
  return next
}
