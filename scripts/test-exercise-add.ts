/**
 * Gate: putting one exercise INTO a session, as part of the plan.
 *
 * Ashley chose this on 13 Sep 2026. It was the last MISSING line in the
 * "Changing one exercise" grain — you could swap, remove, move and ban, and
 * you could LOG extra work, but you could not add anything to the plan.
 *
 * THE PROPERTY THIS FILE EXISTS FOR, and it is two properties.
 *
 * 1. THE FILTERS. `getConstrainedPool` is what applies equipment, injuries,
 *    style and skill. The ranked list must BE that pool — an addition that
 *    skipped it would be the one path into a plan the injury filter does not
 *    guard. Checked by generating candidates for a profile with a real injury
 *    and real equipment limits and asserting the forbidden movements are
 *    absent, not by reading the source for a call to the pool.
 *
 * 2. HER RULING ON THE PICKER, same day: *show everything, warn me*. So the
 *    absent-from-the-ranked-list movements must still be FINDABLE, each
 *    carrying its warning. A gate that only checked (1) would be satisfied by
 *    a build that hid them entirely, which is the opposite of what she chose.
 *
 * Sections:
 *  1. The peer's programming is what lands, and the numbers are not invented.
 *  2. Position follows generation's tier order; a superset is never split.
 *  3. The inherited superset rest is repaired.
 *  4. Refusals: a rest day, a duplicate, a day that isn't there.
 *  5. Scope reaches the weeks it says and no others.
 *  6. The ranked list IS the constrained pool (the filters).
 *  7. ...and the search path warns rather than hides (her ruling).
 *  8. The screen and the coach both reach it, on the rails the others use.
 */
import { readFileSync } from 'fs'
import { join, dirname } from 'path'
import { fileURLToPath } from 'url'
import {
  generateMesocycle, getConstrainedPool, bestEquipmentRank, settleWeekBalance, getExerciseCompatibilityWarnings, mapTier, mapMovementPattern,
  setRandomSource, resetRandomSource,
} from '../src/lib/exercise-plan'
import { addExerciseToSession, peerProgrammingFor } from '../src/lib/session-edit'
import { executeExerciseAdd } from '../src/lib/pending-action-executor'
import { getAdditionCandidates, resolveAdditionRequest, resolveAdditionAnywhere } from '../src/lib/exercise-add-candidates'
import { getExerciseEntry, registerNearCopies, logOnlyExercises, isContraindicatedFor } from '../src/lib/exercise-db'
import { NEAR_COPIES } from '../src/lib/exercise-near-copies'
import { applyReplacement, recomputeLoad, priceAddedLift, calibrates } from '../src/lib/mesocycle-edit'
import { seededRngFromKey } from '../src/lib/seeded-random'
import { searchExerciseCatalog, muscleGroupsOf, getExerciseEntry, EXERCISE_DATABASE, type ExerciseEntry } from '../src/lib/exercise-db'
import { isExternallyLoaded } from '../src/lib/load-prescription'
import type { UserProfile, MesocycleWeek, Exercise, WorkoutDay } from '../src/lib/types'
import type { LoadPrescription } from '../src/lib/load-prescription'

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..')
const read = (p: string) => readFileSync(join(ROOT, p), 'utf8')
const strip = (src: string) => src.replace(/\/\*[\s\S]*?\*\//g, '').replace(/^\s*\/\/.*$/gm, '')

let failures = 0
function check(label: string, ok: boolean, extra?: unknown) {
  if (ok) console.log(`  ok: ${label}`)
  else { failures++; console.error(`  FAIL: ${label}${extra !== undefined ? ` — ${JSON.stringify(extra)}` : ''}`) }
}

const baseProfile = {
  age: 30, gender: 'male', height_cm: 178, weight_kg: 80, activity_level: 'moderate',
  fitness_goal: 'hypertrophy', preferred_time: 'morning', bmr: 1800, tdee: 2500,
  equipment_access: 'full_gym', injuries: [], training_style: 'bodybuilding',
  training_experience: 'intermediate', session_duration_preference: '45-60',
  workout_split_preference: 'ai_recommendation',
  training_days: [
    { day: 'Monday', available: true }, { day: 'Tuesday', available: true },
    { day: 'Wednesday', available: false }, { day: 'Thursday', available: true },
    { day: 'Friday', available: true }, { day: 'Saturday', available: false }, { day: 'Sunday', available: false },
  ],
  weekly_schedule: {}, dietary_preferences: [], concurrent_activities: [], exercise_exclusions: [],
  macro_calculation_mode: 'STANDARD_STATIC', coaching_persona: 'supportive',
  recovery_capacity: 'moderate', conditioning_preference: 'tolerate',
} as unknown as UserProfile

const quiet = console.log
const silence = <T>(fn: () => T): T => {
  const l = console.log, d = console.debug
  console.log = () => {}; console.debug = () => {}
  try { return fn() } finally { console.log = l; console.debug = d }
}

const PROFILE = baseProfile
const MESO = silence(() => generateMesocycle(PROFILE))
const WEEK = MESO[0].week_number
const DAY = MESO[0].days.find(d => d.exercises.length > 3)!.day
const dayOf = (m: MesocycleWeek[], week: number, day = DAY) =>
  m.find(w => w.week_number === week)!.days.find(d => d.day === day)!

/** Prices a candidate the way both surfaces do — one peer, one answer. */
async function price(entry: ExerciseEntry, day: WorkoutDay, profile = PROFILE): Promise<LoadPrescription> {
  const prog = peerProgrammingFor(day.exercises, mapTier(entry.mechanics_tier))!
  return priceAddedLift(entry, profile, prog, MESO[0], MESO)
}

async function main() {
  const day0 = dayOf(MESO, WEEK)
  const suggestions = getAdditionCandidates(day0, PROFILE, [])
  const PICK = suggestions[0].exercise
  const LOAD = await price(PICK, day0)

  // -------------------------------------------------------------------------
  console.log('\n1. The peer\'s programming lands, and no number is invented')
  // -------------------------------------------------------------------------
  const tier = mapTier(PICK.mechanics_tier)
  const peer = peerProgrammingFor(day0.exercises, tier)!
  const added = addExerciseToSession({ mesocycle: MESO, profile: PROFILE, weekNumber: WEEK, dayName: DAY, entry: PICK, load: LOAD, scope: 'today' })
  check('the add succeeds on a real generated day', added.changed, added.refusal)
  const slot = dayOf(added.mesocycle, WEEK).exercises.find(e => e.name === PICK.name)!
  check('it is there', !!slot)
  check('reps come from the peer, not from thin air', slot.reps === peer.reps, { got: slot.reps, peer: peer.reps })

  // THE POINT OF peerProgrammingFor: the caller prices the load, the module
  // builds the slot, and if the two picked different peers the weight on the
  // card would be computed for a set count the plan never receives. Asserted
  // by handing applyReplacement the same peer and comparing the whole slot's
  // programming, rather than trusting that both call the same helper.
  const plain = day0.exercises.filter(e => !e.superset_label)
  const sameTier = plain.filter(e => e.tier === tier)
  const template = (sameTier.length > 0 ? sameTier : plain)[Math.max(0, (sameTier.length > 0 ? sameTier : plain).length - 1)]
  const expected = applyReplacement(template, PICK, LOAD, PROFILE)
  check('the priced sets are the peer\'s sets', peer.sets === template.sets, { priced: peer.sets, peer: template.sets })
  check('reps agree with what applyReplacement would build', slot.reps === expected.reps, { slot: slot.reps, expected: expected.reps })

  // A MOVEMENT WITH NO HISTORY IS NEVER A CONFIDENT NUMBER about a lift nobody has done: in a plan with a testing
  // week it carries the plan's own light-start sentence (19 Nov 2026; it was the new-main-lift sentence, with the
  // whole estimate beside it).
  check('a brand new lift is told to start light and find its weight',
    /start deliberately light|find the weight|find your working weight/i.test(String(slot.load_guidance ?? '')), slot.load_guidance)

  // Nothing that belonged to the outgoing peer survives onto the new movement.
  check('no ramp block carried from the peer', slot.ramp_up === undefined)
  check('no selection note carried from the peer', slot.selection_note === undefined)
  check('no superset label carried from the peer', slot.superset_label === undefined)

  check('the plan it was handed is not mutated', dayOf(MESO, WEEK).exercises.every(e => e.name !== PICK.name))

  // -------------------------------------------------------------------------
  console.log('\n2. Position follows tier order, and a superset is never split')
  // -------------------------------------------------------------------------
  const RANK: Record<string, number> = {
    tier_0_primer: 0, tier_1_primary: 1, tier_2_secondary: 2, tier_3_isolation: 3, tier_4_finisher: 4,
  }
  const after = dayOf(added.mesocycle, WEEK).exercises
  const at = after.findIndex(e => e.name === PICK.name)
  const beforeRank = at > 0 ? RANK[after[at - 1].tier ?? 'tier_3_isolation'] : -1
  const afterRank = at < after.length - 1 ? RANK[after[at + 1].tier ?? 'tier_3_isolation'] : 99
  check('it is not appended blindly to the end', at < after.length - 1 || afterRank === 99 && beforeRank <= RANK[tier])
  check('everything before it is the same tier or earlier', beforeRank <= RANK[tier], { beforeRank, tier })
  check('everything after it is the same tier or later', afterRank >= RANK[tier], { afterRank, tier })

  // A LABELLED PAIR IS ADJACENT AND MUST STAY SO — the scorer deducts
  // superset_not_adjacent, and buildSupersetPairs goes out of its way to make
  // them neighbours. Forged rather than hoped for: a day with a real pair.
  const pairDay = MESO.flatMap(w => w.days).find(d => {
    const labels = d.exercises.map(e => e.superset_label).filter(Boolean)
    return new Set(labels).size < labels.length
  })
  if (!pairDay) {
    check('a day with a labelled superset exists to test against (skipped, none generated)', true)
  } else {
    const meso2 = MESO.map(w => ({ ...w, days: w.days.map(d => d.day === pairDay.day ? pairDay : d) }))
    const cand = getAdditionCandidates(pairDay, PROFILE, [])[0]
    const load2 = await price(cand.exercise, pairDay)
    const r = addExerciseToSession({ mesocycle: meso2, profile: PROFILE, weekNumber: WEEK, dayName: pairDay.day, entry: cand.exercise, load: load2, scope: 'today' })
    const ex = dayOf(r.mesocycle, WEEK, pairDay.day).exercises
    let split = false
    for (let i = 1; i < ex.length - 1; i++) {
      if (ex[i].name !== cand.exercise.name) continue
      if (ex[i - 1].superset_label && ex[i - 1].superset_label === ex[i + 1].superset_label) split = true
    }
    check('inserting never lands between the two halves of a pair', !split, { day: pairDay.day, added: cand.exercise.name })
  }

  // -------------------------------------------------------------------------
  console.log('\n3. A superset peer\'s "alternate" rest does not come with it')
  // -------------------------------------------------------------------------
  // MEASURED, NOT ASSUMED: clearOrphanedSupersetLabels returns early on any
  // slot with no superset_label (settle-week.ts:114), so it can never repair
  // this one — the new slot has no label to orphan. Forged: a day whose only
  // same-tier peer is half of a pair.
  // EVERY exercise labelled, not just one. The first version of this forge
  // labelled only the last, and the mutation that deletes the repair survived
  // it: peerTemplate prefers PLAIN slots (`plain.length > 0 ? plain : all`),
  // so with one labelled exercise among six the template is never the labelled
  // one and the inherited-rest path is never taken. A check that cannot reach
  // the code it names is not a check.
  const forged: WorkoutDay = {
    ...day0,
    exercises: day0.exercises.map((e, i) => ({
      ...e, superset_label: i % 2 === 0 ? 'A1' : 'A2', rest: 'alternate',
    })),
  }
  const forgedTier = forged.exercises[forged.exercises.length - 1].tier!
  const forgedCand = getConstrainedPool(PROFILE, []).find(e =>
    mapTier(e.mechanics_tier) === forgedTier && !forged.exercises.some(x => x.name === e.name))!
  const forgedMeso = MESO.map(w => ({ ...w, days: w.days.map(d => d.day === DAY ? forged : d) }))
  const forgedLoad = await price(forgedCand, forged)
  const forgedResult = addExerciseToSession({ mesocycle: forgedMeso, profile: PROFILE, weekNumber: WEEK, dayName: DAY, entry: forgedCand, load: forgedLoad, scope: 'today' })
  const forgedSlot = dayOf(forgedResult.mesocycle, WEEK).exercises.find(e => e.name === forgedCand.name)
  check('the added slot exists on the forged day', !!forgedSlot, forgedResult.refusal)
  check('it never ships rest: "alternate" with nothing to alternate with',
    forgedSlot?.rest !== 'alternate', { rest: forgedSlot?.rest })

  // -------------------------------------------------------------------------
  console.log('\n4. Refusals, in words a person can read')
  // -------------------------------------------------------------------------
  // ADVISE, THEN ALLOW (fix 9, 28 Nov 2026): a REST DAY TAKES THE ADDITION AND BECOMES A TRAINING DAY, said first by
  // restDayAdditionNote. Its numbers come from the same week's own days for that tier (CSCS, mine).
  const { restDayAdditionNote } = await import('../src/lib/session-edit')
  const restDay = MESO.find(w => w.week_number === WEEK)!.days.find(d => d.exercises.length === 0)
  check('the fixture has a rest day in the week (the case binds)', !!restDay)
  const r = restDay ? addExerciseToSession({ mesocycle: MESO, profile: PROFILE, weekNumber: WEEK, dayName: restDay.day, entry: PICK, load: LOAD, scope: 'today' }) : null
  const rd = r?.changed ? r.mesocycle.find(w => w.week_number === WEEK)!.days.find(d => d.day === restDay!.day)! : null
  check('a rest day takes the exercise', !!r?.changed && !!rd?.exercises.some(e => e.name === PICK.name), r?.refusal)
  check('...and becomes a training day: counted as a session, named for it', rd?.is_scheduled === true && /^Extra session: /.test(rd?.focus ?? ''), rd && { s: rd.is_scheduled, f: rd.focus })
  const peerOther = MESO.find(w => w.week_number === WEEK)!.days.flatMap(d => d.exercises).filter(e => e.tier === rd?.exercises.find(x => x.name === PICK.name)?.tier && !e.superset_label)
  const added9 = rd?.exercises.find(e => e.name === PICK.name)
  check('...its sets and rest are the week\'s own for that tier (a same-tier exercise on another day)', !!added9 && peerOther.some(e => e.sets === added9.sets && e.rest === added9.rest), { added9: added9 && [added9.sets, added9.rest], peers: peerOther.map(e => [e.sets, e.rest]).slice(0, 4) })
  const otherDays = (m: typeof MESO) => JSON.stringify(m.map(w => ({ n: w.week_number, d: w.days.filter(x => !(w.week_number === WEEK && x.day === restDay?.day)) })))
  check('...and no other day of any week moves', !!r?.changed && otherDays(r.mesocycle) === otherDays(MESO))
  check('the reason is said first, for today and for the block', /^\w+day is a rest day, so this makes it a training day this week\./.test(restDayAdditionNote('Thursday', 'today')) && /for the rest of this block: one more session each week\./.test(restDayAdditionNote('Thursday', 'permanent')))
  const dup = addExerciseToSession({ mesocycle: added.mesocycle, profile: PROFILE, weekNumber: WEEK, dayName: DAY, entry: PICK, load: LOAD, scope: 'today' })
  check('adding the same exercise twice is refused', !dup.changed)
  // Same trap as the rest-day refusal above: the per-week duplicate skip makes
  // the generic refusal fire when the guard is deleted, and that names the
  // exercise as well. The distinguishing words are what is asserted.
  check('...and says it is already there, not just that it failed',
    /already on/i.test(dup.refusal ?? '') && !!dup.refusal?.includes(PICK.name), dup.refusal)
  const nowhere = addExerciseToSession({ mesocycle: MESO, profile: PROFILE, weekNumber: WEEK, dayName: 'Fakeday', entry: PICK, load: LOAD, scope: 'today' })
  check('a day that is not on the plan is refused, not crashed into', !nowhere.changed && !!nowhere.refusal)
  check('every refusal leaves the plan exactly as it was', dup.mesocycle === added.mesocycle && nowhere.mesocycle === MESO)

  // -------------------------------------------------------------------------
  console.log('\n5. Scope reaches the weeks it says and no others')
  // -------------------------------------------------------------------------
  const block = MESO[0].block_number
  const has = (m: MesocycleWeek[], w: number) => {
    const d = m.find(x => x.week_number === w)?.days.find(x => x.day === DAY)
    return !!d?.exercises.some(e => e.name === PICK.name)
  }
  const todayOnly = addExerciseToSession({ mesocycle: MESO, profile: PROFILE, weekNumber: WEEK, dayName: DAY, entry: PICK, load: LOAD, scope: 'today' })
  const laterWeeks = MESO.filter(w => w.block_number === block && w.week_number > WEEK).map(w => w.week_number)
  check('"today" reaches this week', has(todayOnly.mesocycle, WEEK))
  check('"today" reaches no later week', laterWeeks.every(w => !has(todayOnly.mesocycle, w)), laterWeeks)
  const restOfBlock = addExerciseToSession({ mesocycle: MESO, profile: PROFILE, weekNumber: WEEK, dayName: DAY, entry: PICK, load: LOAD, scope: 'permanent' })
  check('"rest of block" reaches every later week of this block',
    laterWeeks.every(w => has(restOfBlock.mesocycle, w)), laterWeeks.filter(w => !has(restOfBlock.mesocycle, w)))
  const nextBlock = MESO.find(w => w.block_number !== block)
  if (nextBlock) {
    check('...and never the next block', !has(restOfBlock.mesocycle, nextBlock.week_number), nextBlock.week_number)
  }

  // -------------------------------------------------------------------------
  console.log('\n6. The ranked list IS the constrained pool — the filters')
  // -------------------------------------------------------------------------
  // A profile with a REAL constraint on both axes: no gym (so barbell work is
  // out) and a shoulder injury (so overhead work is out). Both are things the
  // generator itself would never plan, so both must be absent from a list that
  // claims to be what the app would plan.
  // 'minimalist', not 'home_gym' — home_gym includes a barbell, a bench and a
  // squat rack, so a "no barbell" assertion against it would pass vacuously.
  // 'shoulders' is the injury code INJURED_JOINTS actually keys on; the first
  // draft of this gate used 'shoulder_impingement', which matches nothing and
  // made the injury half of the check assert against an empty set.
  const limited = {
    ...baseProfile, equipment_access: 'minimalist', injuries: ['shoulders'],
  } as unknown as UserProfile
  const limitedMeso = silence(() => generateMesocycle(limited))
  const limitedDay = limitedMeso[0].days.find(d => d.exercises.length > 3)!
  const limitedCands = getAdditionCandidates(limitedDay, limited, [], 200)
  const pool = new Set(getConstrainedPool(limited, []).map(e => e.name))
  check('every suggestion is in the constrained pool',
    limitedCands.every(c => pool.has(c.exercise.name)),
    limitedCands.filter(c => !pool.has(c.exercise.name)).map(c => c.exercise.name).slice(0, 5))

  // Diffed against the whole catalogue, not a search string: what matters is
  // "everything the filters removed", and a keyword search only finds the ones
  // whose NAME happens to carry the word.
  const forbidden = EXERCISE_DATABASE.filter(e => !e.retired && !pool.has(e.name))
  check('the catalogue really does hold movements this profile is filtered out of', forbidden.length > 0, forbidden.length)
  check('none of them is suggested',
    forbidden.every(e => !limitedCands.some(c => c.exercise.name === e.name)),
    forbidden.filter(e => limitedCands.some(c => c.exercise.name === e.name)).map(e => e.name).slice(0, 5))

  // The injury's OWN contribution, isolated: the same profile with the injury
  // lifted keeps movements this one does not.
  const healthyPool = getConstrainedPool({ ...limited, injuries: [] } as unknown as UserProfile, [])
  const injuryFiltered = healthyPool.filter(e => !pool.has(e.name))
  check('the shoulder injury really does remove movements', injuryFiltered.length > 0, injuryFiltered.length)
  check('none of THOSE is suggested either',
    injuryFiltered.every(e => !limitedCands.some(c => c.exercise.name === e.name)),
    injuryFiltered.filter(e => limitedCands.some(c => c.exercise.name === e.name)).map(e => e.name).slice(0, 5))

  const banned = getAdditionCandidates(limitedDay, limited, [limitedCands[0].exercise.name], 200)
  check('a banned exercise leaves the suggestions',
    !banned.some(c => c.exercise.name === limitedCands[0].exercise.name), limitedCands[0].exercise.name)

  // A SESSION IS NOT A WHOLE BODY. The first version of the ranker scored an
  // exercise UP for training a group the day did not touch, and offered Air
  // Squat and Belt Squat on a bench-press day. Nothing that trains none of
  // what the day trains may be suggested for it.
  const dayGroups = new Set(
    limitedDay.exercises.flatMap(e => {
      const entry = EXERCISE_DATABASE.find(x => x.name.toLowerCase() === e.name.toLowerCase())
      return entry ? muscleGroupsOf(entry) : []
    }),
  )
  check('the day has muscles to be on-theme with', dayGroups.size > 0, [...dayGroups])
  const offTheme = limitedCands.filter(c => !muscleGroupsOf(c.exercise).some(g => dayGroups.has(g)))
  check('nothing that trains none of what this session trains is suggested',
    offTheme.length === 0, offTheme.map(c => c.exercise.name).slice(0, 5))

  // THE CONCRETE REGRESSION, stated in the terms the defect appeared in rather
  // than in the ranker's own vocabulary: on a day with no squat and no hinge,
  // nothing squat- or hinge-patterned may be offered. This is the check that
  // would have caught "Air Squat, Belt Squat, Bodyweight Good Morning" on a
  // bench-press day; the muscle-overlap check above happens to catch it too,
  // but only because it shares the ranker's own way of seeing.
  const lowerDay = MESO.flatMap(w => w.days).find(d =>
    d.exercises.length > 3
    && !d.exercises.some(e => e.movement_pattern === 'squat' || e.movement_pattern === 'hinge'))
  if (!lowerDay) {
    check('an upper-body day exists to test against (skipped, none generated)', true)
  } else {
    const upperCands = getAdditionCandidates(lowerDay, PROFILE, [], 200)
    const legs = upperCands.filter(c => {
      const p = mapMovementPattern(c.exercise.movement_pattern)
      return p === 'squat' || p === 'hinge'
    })
    check('no squat or hinge is offered for a day that has neither',
      legs.length === 0, { day: lowerDay.day, offered: legs.map(c => c.exercise.name).slice(0, 5) })
  }

  check('the list is stable — the same day offers the same order twice',
    JSON.stringify(getAdditionCandidates(limitedDay, limited, []).map(c => c.exercise.name))
    === JSON.stringify(getAdditionCandidates(limitedDay, limited, []).map(c => c.exercise.name)))
  check('every suggestion carries a reason', limitedCands.every(c => c.note.trim().length > 0))

  // BOTH OF THESE WERE FOUND BY READING A SCREENSHOT, not by a check, and are
  // pinned here so they cannot come back.
  //
  // 1. The reason must name the group the exercise LEADS with. Keying on the
  //    least-served overlapping group instead produced "Archer Push-Ups — your
  //    core gets the least work in this session": true of a push-up's
  //    secondary core, and it reads as though the app thinks a push-up is core
  //    work.
  //    "Leads with" means leads with AMONG WHAT THIS DAY TRAINS — the first
  //    version of this check compared against the exercise's absolute first
  //    muscle and flagged "Suitcase Carry — your back gets the least work",
  //    which is correct: the carry leads with core, this day trains no core,
  //    and back is the leading thing it does train. Naming a muscle the
  //    session does not touch would be the actual defect.
  const leadFor = (e: ExerciseEntry) => muscleGroupsOf(e).find(g => dayGroups.has(g))
  const misleading = limitedCands.filter(c => {
    const m = /^Your (\w+) gets the least work/.exec(c.note)
    return m ? leadFor(c.exercise) !== m[1] : false
  })
  check('a "least work" reason names the muscle the exercise leads with, among those this day trains',
    misleading.length === 0,
    misleading.map(c => ({ name: c.exercise.name, leads: leadFor(c.exercise), note: c.note })).slice(0, 3))
  check('...and never names a muscle this session does not train at all',
    limitedCands.every(c => {
      const m = /^Your (\w+) gets the least work/.exec(c.note)
      return !m || dayGroups.has(m[1] as never)
    }))

  // 2. The row's two badges are movement_pattern and mechanics_tier, and for a
  //    handful of catalogue entries (Battle Ropes) those are the same word, so
  //    the row printed "cardio  cardio".
  const sheetSrc = read('src/components/exercise/AddExerciseSheet.tsx')
  check('the catalogue really does hold an entry whose pattern and tier are one word',
    EXERCISE_DATABASE.some(e => !e.retired
      && e.movement_pattern.replace(/_/g, ' ') === e.mechanics_tier.replace(/_/g, ' ')),
    EXERCISE_DATABASE.filter(e => e.movement_pattern.replace(/_/g, ' ') === e.mechanics_tier.replace(/_/g, ' ')).map(e => e.name).slice(0, 3))
  check('...and the row de-duplicates its badges rather than printing it twice',
    /new Set\(\[[\s\S]{0,200}movement_pattern[\s\S]{0,200}mechanics_tier/.test(strip(sheetSrc)))
  check('a day with nothing on it suggests nothing',
    getAdditionCandidates({ ...limitedDay, exercises: [] }, limited, []).length === 0)

  // -------------------------------------------------------------------------
  console.log('\n7. ...and the search path warns rather than hides — her ruling')
  // -------------------------------------------------------------------------
  // "Show everything, warn me", 13 Sep 2026. A build that satisfied §6 by
  // hiding the filtered movements entirely would be the opposite of what she
  // chose, so the same two movements §6 proved absent from the RANKED list
  // must be findable by name, each stating its clash.
  const equipmentBlocked = forbidden[0]
  const found = searchExerciseCatalog(equipmentBlocked.name, 20)
  check('an equipment-blocked movement is still findable by name',
    found.some(e => e.name === equipmentBlocked.name), equipmentBlocked.name)
  const equipWarnings = getExerciseCompatibilityWarnings(equipmentBlocked, limited, [])
  check('...and the row would state the equipment clash',
    equipWarnings.some(w => /needs /i.test(w)), equipWarnings)

  const injuryBlocked = injuryFiltered[0]
  check('an injury-blocked movement is still findable by name',
    searchExerciseCatalog(injuryBlocked.name, 20).some(e => e.name === injuryBlocked.name), injuryBlocked.name)
  const injuryWarnings = getExerciseCompatibilityWarnings(injuryBlocked, limited, [])
  check('...and the row would state the injury, or say it is good for it',
    injuryWarnings.some(w => /flagged an injury|good for your/i.test(w)), injuryWarnings)

  const bannedName = limitedCands[0].exercise.name
  check('a previously banned movement says so on the row',
    getExerciseCompatibilityWarnings(limitedCands[0].exercise, limited, [bannedName])
      .some(w => /previously banned/i.test(w)))

  // -------------------------------------------------------------------------
  console.log('\n8. Both surfaces reach it, on the rails the other edits use')
  // -------------------------------------------------------------------------
  const panel = strip(read('src/components/exercise/TodayPanel.tsx'))
  const sheet = strip(read('src/components/exercise/AddExerciseSheet.tsx'))
  const chat = strip(read('supabase/functions/chat-gemini/index.ts'))
  const client = strip(read('src/components/ChatAssistant.tsx'))
  const executor = strip(read('src/lib/pending-action-executor.ts'))
  const store = strip(read('src/lib/pending-actions-store.ts'))

  check('the screen has an entry point', /data-testid="add-exercise"/.test(panel))
  check('...which mounts the sheet', /<AddExerciseSheet/.test(panel))
  check('...and saves through the one shared saver, like remove and move',
    /applySessionEdit\(\s*addExerciseToSession\([\s\S]{0,400}?\),\s*scope,/.test(panel)
    && /applySessionEdit/.test(panel))
  check('the sheet asks rather than decides the scope',
    /data-scope="today"/.test(sheet) && /data-scope="permanent"/.test(sheet))
  check('the sheet says the new length before the tap', /data-testid="add-length"/.test(sheet))
  check('...read off a trial of the real edit, not a second model',
    // RE-ANCHORED 18 Nov 2026: this pinned `estimateDaySeconds(afterDay)`, the raw total. The property is that the
    // TRIAL's own day is what gets measured; it is now measured with the header's reader (work, optional apart).
    /addExerciseToSession\(\{[\s\S]{0,300}?scope: 'today'/.test(panel) && /dayLengthParts\(afterDay\)/.test(panel))

  check('the coach declares the tool', /name: "propose_exercise_add"/.test(chat))
  // BOUNDED AT THE NEXT HANDLER, not at a fixed character count — a fixed
  // window ran into a neighbour's `reply: ""` on 13 Sep 2026 and satisfied
  // this check for a tool that did not have one.
  const handlerAt = chat.indexOf('if (name === "propose_exercise_add")')
  const nextHandlerAt = handlerAt === -1 ? -1 : chat.indexOf('if (name === "', handlerAt + 10)
  const body = handlerAt === -1 ? ''
    : chat.slice(handlerAt, nextHandlerAt === -1 ? handlerAt + 1400 : Math.min(nextHandlerAt, handlerAt + 1400))
  check('...its handler forwards a proposal', /kind: "propose_exercise_add"/.test(body), body.slice(0, 120))
  check('...and writes nothing itself',
    !/supabase\s*\n?\s*\.from\(/.test(body) && !/\.update\(|\.insert\(|\.upsert\(/.test(body))
  check('...and puts no words in the model\'s mouth', /reply: ""/.test(body))
  check('the prompt tells it adding is not logging',
    /propose_exercise_add/.test(chat) && /adding is not logging/i.test(chat))

  check('the client builds the card', /buildExerciseAddProposal/.test(client))
  // THE RESOLUTION IS CALLED, NOT GREPPED FOR. This check used to search
  // ChatAssistant for `getConstrainedPool` and it survived a mutation that
  // replaced the builder's pool with the raw catalogue — the word was still in
  // the file, on the import line. The resolver is now one exported function
  // that both the card and the confirm use, so the property can be asserted by
  // running it.
  check('the card goes through the one resolver', /resolveAdditionAnywhere\(item, poolProfile, exerciseExclusions, editReachesUntil\('permanent', on\.weekNumber\)\)/.test(client))

  // THE CONFIRM IS RUN, NOT READ. Grepping the executor for the resolver's
  // name survived a mutation that replaced the call with a raw catalogue
  // lookup — the name was still on the import line, the same way it survived
  // in the builder. `executeExerciseAdd` reaches its resolution step before it
  // needs a database, and a profile with no id stops it at the save with a
  // named failure, so the whole safety step can be exercised offline.
  const noId = { ...limited, id: undefined } as unknown as UserProfile
  const errOf = (r: Awaited<ReturnType<typeof executeExerciseAdd>>) =>
    r.receipt.failed[0]?.error ?? ''
  const opOf = (r: Awaited<ReturnType<typeof executeExerciseAdd>>) =>
    r.receipt.failed[0]?.op ?? ''
  const addPayload = (name: string) => ({
    weekNumber: limitedMeso[0].week_number, dayName: limitedDay.day, exerciseName: name, scope: 'today' as const,
  })

  const invented = await executeExerciseAdd(noId, limitedMeso, addPayload('Turbo Encabulator Press'), [], '2026-11-28')
  check('confirming a movement the model invented is refused',
    opOf(invented) === 'propose_exercise_add' && /couldn't find/i.test(errOf(invented)), errOf(invented))
  check('...and nothing is written', invented.mesocycle === limitedMeso)

  const blocked = await executeExerciseAdd(noId, limitedMeso, addPayload(injuryFiltered[0].name), [], '2026-11-28')
  check('confirming an injury-blocked movement is refused at the confirm, not only in the card',
    opOf(blocked) === 'propose_exercise_add', errOf(blocked))
  check('...in the hard stop\'s own words', /which your plan is protecting for your injuries, so I won't add it/.test(errOf(blocked)), errOf(blocked))

  const allowed = await executeExerciseAdd(noId, limitedMeso, addPayload(limitedCands[0].exercise.name), [], '2026-11-28')
  check('a movement this profile CAN be prescribed gets past the resolution step',
    opOf(allowed) === 'save', { op: opOf(allowed), error: errOf(allowed) })

  const bannedAtConfirm = await executeExerciseAdd(
    noId, limitedMeso, addPayload(limitedCands[0].exercise.name), [limitedCands[0].exercise.name], '2026-11-28')
  check('...and a ban still stops it at confirm time',
    opOf(bannedAtConfirm) === 'propose_exercise_add', errOf(bannedAtConfirm))
  // ADVISE, THEN ALLOW (his ruling 28 Nov 2026): the coach adds ANY catalogue exercise, warned outside his kit, style
  // or level; only the hard stops (an injury, the pregnancy rules, his never-again list) are refused.
  const outOfKit = forbidden.find(e => !injuryFiltered.some(i => i.name === e.name) && !e.log_only && resolveAdditionAnywhere(e.name, limited, [], '2026-11-28') !== null && !('stop' in (resolveAdditionAnywhere(e.name, limited, [], '2026-11-28') as object)))
  const kitAdd = outOfKit ? resolveAdditionAnywhere(outOfKit.name, limited, [], '2026-11-28') : null
  check('ANY CATALOGUE EXERCISE: one outside his kit is ADDED, not refused', !!kitAdd && 'entry' in kitAdd && kitAdd.entry.name === outOfKit!.name, outOfKit?.name)
  check('...with the warning the screen\'s search shows (what kit it needs)', !!kitAdd && 'entry' in kitAdd && kitAdd.warnings.some(w => /^Needs .+ — (outside your .+ equipment|not in the kit you've told me you have)\.$/.test(w)), kitAdd && 'entry' in kitAdd ? kitAdd.warnings : kitAdd)
  const fitting = resolveAdditionAnywhere(limitedCands[0].exercise.name, limited, [], '2026-11-28')
  check('...and one that fits his plan carries no warning', !!fitting && 'entry' in fitting && fitting.warnings.length === 0, fitting)
  const hurt = resolveAdditionAnywhere(injuryFiltered[0].name, limited, [], '2026-11-28')
  check('HARD STOP: a move his shoulder injury rules out is refused, naming the joint', !!hurt && 'stop' in hurt && /which your plan is protecting for your injuries, so I won't add it/.test(hurt.stop) && /shoulder/.test(hurt.stop), hurt)
  const bannedAny = resolveAdditionAnywhere(limitedCands[0].exercise.name, limited, [limitedCands[0].exercise.name])
  check('HARD STOP: one on his never-again list is refused', !!bannedAny && 'stop' in bannedAny && /never-again list/.test(bannedAny.stop), bannedAny)
  const pregnant = { ...baseProfile, health_conditions: ['pregnancy'] } as unknown as UserProfile
  const jump = ['Box Jumps', 'Burpees', 'Jump Squats'].map(n => getExerciseEntry(n)).find(Boolean)
  const preg = jump ? resolveAdditionAnywhere(jump.name, pregnant, [], '2026-11-28') : null
  check('HARD STOP: a move the pregnancy rules leave out is refused', !!preg && 'stop' in preg, { jump: jump?.name, preg })
  // ONE PREDICATE FOR THE SCREEN AND THE COACH (his "Stop it on the screen too" and "Greyed out, can't pick", 28 Nov
  // 2026): screenHardStop is swapHardStop (the coach's rule) in the screen's voice, and the coach's add refuses by it.
  const { screenHardStop } = await import('../src/lib/exercise-add-candidates')
  const DAY0 = '2026-11-28'
  const hurtEntry = getExerciseEntry(injuryFiltered[0].name)!
  const hs = screenHardStop(hurtEntry, limited, [], DAY0)
  check('SCREEN STOP: the same shoulder move is a hard stop, naming the joint, in the screen\'s words', new RegExp(`^${hurtEntry.name.replace(/[()]/g, '.')} loads your .*shoulder.*, which your plan is protecting for your injuries, so it can't be picked\\.$`).test(hs ?? ''), hs)
  check('...a move that fits is no stop', screenHardStop(getExerciseEntry(limitedCands[0].exercise.name)!, limited, [], DAY0) === null)
  check('...a move outside his kit only is no stop (a warning, then allowed)', !!outOfKit && screenHardStop(outOfKit, limited, [], DAY0) === null, outOfKit?.name)
  const pregStop = jump ? screenHardStop(jump, pregnant, [], DAY0) : null
  check('...the pregnancy rules are a stop on the screen too, by the same rule as the coach\'s add', !!jump && /^.+ is a jumping move, which your plan leaves out while you're pregnant, so it can't be picked\.$/.test(pregStop ?? '') && 'stop' in (preg as object) && (preg as { stop: string }).stop.startsWith(pregStop!.split(', so ')[0]), { pregStop, preg })
  const neverName = limitedCands[0].exercise.name
  check('A NEVER-AGAIN MOVE IS GREYED ON THE SCREEN TOO (his "Greyed out, can\'t pick")', /^.+ is on your never-again list, so it can't be picked\.$/.test(screenHardStop(getExerciseEntry(neverName)!, limited, [neverName], DAY0) ?? ''), screenHardStop(getExerciseEntry(neverName)!, limited, [neverName], DAY0))
  // A MACHINE VERSION is judged as the lift it is a version of: a version whose parent his injury rules out is a stop.
  const { machineVersions } = await import('../src/lib/exercise-db')
  const versionOfHurt = machineVersions().find(e => !!e.parent && /protecting for your injuries/.test(screenHardStop(getExerciseEntry(e.parent)!, limited, [], DAY0) ?? ''))
  check('...a machine version of a lift his injury rules out is a stop too (it carries its parent\'s tags)', !!versionOfHurt && /protecting for your injuries/.test(screenHardStop(versionOfHurt, limited, [], DAY0) ?? ''), versionOfHurt?.name)
  const screenSrc = ['src/components/exercise/AddExerciseSheet.tsx', 'src/components/exercise/SwapDialog.tsx'].map(f => readFileSync(f, 'utf8'))
  check('both screen searches ask screenHardStop, with his never-again list, and disable the row on it', screenSrc.every(src => /const stop = profile \? screenHardStop\(exercise, profile, exclusions, /.test(src) && /\sdisabled=\{!!stop\}/.test(src)))
  const healthy = { ...baseProfile, injuries: [] } as unknown as UserProfile
  registerNearCopies(NEAR_COPIES)
  const nearCopy = logOnlyExercises().find(e => !isContraindicatedFor(e, new Set()))
  const nc = nearCopy ? resolveAdditionAnywhere(nearCopy.name, healthy, [], '2026-11-28') : 'none'
  check('a near-copy stays log-only (his 3 Nov ruling): its own name is never added', !!nearCopy && (nc === null || !('entry' in (nc as object)) || (nc as { entry: { name: string } }).entry.name !== nearCopy.name), { near: nearCopy?.name, nc })
  check('the confirm uses the same lookup', /resolveAdditionAnywhere\(payload\.exerciseName, profile, exclusions, latestDate\)/.test(readFileSync('src/lib/pending-action-executor.ts', 'utf8')) && /latestDate: string,\n(?:  \/\*\*[^\n]*\*\/\n  planCreatedAt: string \| null \| undefined,\n)?\): Promise<SessionEditExecResult>/.test(readFileSync('src/lib/pending-action-executor.ts', 'utf8')))
  check('a movement the model invented resolves to nothing',
    resolveAdditionRequest('Turbo Encabulator Press', limited, []) === null)
  check('a real movement this profile is filtered out of resolves to nothing',
    resolveAdditionRequest(forbidden[0].name, limited, []) === null, forbidden[0].name)
  check('an injury-blocked movement resolves to nothing',
    resolveAdditionRequest(injuryFiltered[0].name, limited, []) === null, injuryFiltered[0].name)
  check('a banned movement resolves to nothing',
    resolveAdditionRequest(limitedCands[0].exercise.name, limited, [limitedCands[0].exercise.name]) === null)
  check('a movement this profile CAN be prescribed resolves to it',
    resolveAdditionRequest(limitedCands[0].exercise.name, limited, [])?.name === limitedCands[0].exercise.name)
  check('...and so does a partial name, when it is unambiguous',
    resolveAdditionRequest(limitedCands[0].exercise.name.toLowerCase(), limited, [])?.name === limitedCands[0].exercise.name)
  check('an empty name resolves to nothing rather than to the first thing in the pool',
    resolveAdditionRequest('   ', limited, []) === null)
  check('...and the client calls that executor on confirm', /executeExerciseAdd\(poolProfile, mesocycle/.test(client))
  check('...and can be undone from the pre-image',
    /propose_exercise_add/.test(store) && /undoSessionEdit/.test(client))

  // -------------------------------------------------------------------------
  console.log('\n9. A coach\'s list: the session\'s direction, honest "least", gym tools, a new angle (QA walk, 7 Nov 2026)')
  // -------------------------------------------------------------------------
  // Constructed days, so each property is under pressure every run (a generated plan picks by seed).
  const exOf = (name: string, sets = 3): Exercise => {
    const e = getExerciseEntry(name)!
    return { name, sets, reps: '8-10', movement_pattern: mapMovementPattern(e.movement_pattern), tier: mapTier(e.mechanics_tier) } as unknown as Exercise
  }
  const dayOfExs = (focus: string, names: Array<[string, number?]>): WorkoutDay =>
    ({ day: 'Thursday', focus, exercises: names.map(([n, k]) => exOf(n, k)) } as unknown as WorkoutDay)
  const isOppositeCompound = (e: ExerciseEntry, dir: 'push' | 'pull') =>
    mapMovementPattern(e.movement_pattern) === dir && e.mechanics_tier !== 'tier3_isolation'

  // THE QA REPRODUCTION: an upper pull day whose lateral raises put shoulders on its list.
  const pullDay = dayOfExs('Upper Pull & Core', [['Pull-Ups', 4], ['Bent-Over Dumbbell Row', 3], ['Shrugs', 3], ['Hammer Curls', 3], ['Lateral Raises', 3], ['Side Plank', 3]])
  const pullAll = getAdditionCandidates(pullDay, PROFILE, [], 500)
  const pressesOnPull = pullAll.filter(c => isOppositeCompound(c.exercise, 'push')).map(c => c.exercise.name)
  check('a pull day offers no pressing compound (Arnold Press, Floor Press, Chest Press Machine...)', pressesOnPull.length === 0, pressesOnPull.slice(0, 6))
  check('...while the pool genuinely holds presses that touch its muscles (the check binds)',
    getConstrainedPool(PROFILE, []).filter(e => isOppositeCompound(e, 'push') && muscleGroupsOf(e).includes('shoulders')).length > 3)
  const pushDay = dayOfExs('Push & Press', [['Barbell Bench Press', 4], ['Arnold Press', 3], ['Cable Lateral Raises', 3], ['Rope Tricep Pushdown', 3]])
  const pushAll = getAdditionCandidates(pushDay, PROFILE, [], 500)
  const rowsOnPush = pushAll.filter(c => isOppositeCompound(c.exercise, 'pull')).map(c => c.exercise.name)
  check('a push day offers no rowing or pulldown compound', rowsOnPush.length === 0, rowsOnPush.slice(0, 6))
  check('...but keeps rear-delt isolation (face pulls, rear-delt flyes): shoulder-balance work a coach adds to a push day',
    pushAll.some(c => mapMovementPattern(c.exercise.movement_pattern) === 'pull' && c.exercise.mechanics_tier === 'tier3_isolation'),
    pushAll.slice(0, 12).map(c => c.exercise.name))
  const fullBody = dayOfExs('Full Body Strength', [['Barbell Squats', 3], ['Barbell Bench Press', 3], ['Bent-Over Dumbbell Row', 3]])
  const fullAll = getAdditionCandidates(fullBody, PROFILE, [], 500)
  check('a day holding both directions is not restricted (full body keeps presses and rows)',
    fullAll.some(c => isOppositeCompound(c.exercise, 'push')) && fullAll.some(c => isOppositeCompound(c.exercise, 'pull')))

  // "THE LEAST" ONLY WHEN ONE MUSCLE IS. Back 6, biceps 3, core 3: two tie for the least.
  const tiedDay = dayOfExs('Upper Pull & Core', [['Straight-Arm Pulldown', 6], ['Hammer Curls', 3], ['Cable Crunch', 3]])
  const tiedNotes = getAdditionCandidates(tiedDay, PROFILE, [], 500).map(c => c.note)
  check('when muscles tie for the least work, no row claims its muscle gets "the least work"',
    tiedNotes.length > 0 && !tiedNotes.some(n => /the least work/.test(n)), tiedNotes.slice(0, 4))
  check('...they say "among the least" instead, with the set count',
    tiedNotes.some(n => /^Your (biceps|core) gets? 3 sets in this session, among the least\./.test(n)), tiedNotes.slice(0, 4))
  const loneDay = dayOfExs('Upper Pull & Core', [['Straight-Arm Pulldown', 6], ['Hammer Curls', 2], ['Cable Crunch', 4]])
  const loneNotes = getAdditionCandidates(loneDay, PROFILE, [], 500).map(c => c.note)
  check('one muscle clearly thinnest still says "the least work"', loneNotes.some(n => /^Your biceps get the least work in this session — 2 sets/.test(n)), loneNotes.slice(0, 3))

  // A GYM TOOL BEFORE AN IMPROVISED ONE, for a full-gym lifter.
  const lowRank = (e: ExerciseEntry) => bestEquipmentRank(e) === 'low'
  // Every improvised option sits below every loaded gym option of the same kind (same lead muscle, same direction).
  const kind = (e: ExerciseEntry) => `${muscleGroupsOf(e)[0]}|${mapMovementPattern(e.movement_pattern)}`
  const improvisedFirst = pushAll.flatMap((c, i) => !lowRank(c.exercise) ? [] : pushAll.slice(i + 1)
    .filter(d => !lowRank(d.exercise) && isExternallyLoaded(d.exercise) && kind(d.exercise) === kind(c.exercise))
    .map(d => `${c.exercise.name} before ${d.exercise.name}`))
  check('a full-gym push day lists improvised kit (backpack, band) below the gym options of the same kind',
    improvisedFirst.length === 0, { improvisedFirst: improvisedFirst.slice(0, 4), top8: pushAll.slice(0, 8).map(c => c.exercise.name) })
  check('...where the pool does hold improvised options for that day (the check binds)',
    pushAll.some(c => lowRank(c.exercise)), pushAll.map(c => c.exercise.name).filter(n => /Backpack|Band/.test(n)).slice(0, 3))

  // A NEW ANGLE BEFORE A SECOND COPY, both ways round, and each the way the alphabet would NOT order it (Barbell
  // Reverse Lunge sorts before Belt Squat and Goblet Squats): a squat day with only single-leg work offers a bilateral
  // squat first, and one with only a bilateral squat offers single-leg work first.
  const SINGLE = getExerciseEntry('Bulgarian Split Squats')!.movement_pattern
  const singleDay = dayOfExs('Squat & Carry', [['Bulgarian Split Squats', 4], ['Leg Extensions', 3], ['Suitcase Carry', 3]])
  const singleTop = getAdditionCandidates(singleDay, PROFILE, [], 8)
  check('a squat day holding only single-leg work offers a two-legged squat before another single-leg move',
    singleTop.length > 0 && singleTop[0].exercise.movement_pattern !== SINGLE, singleTop.map(c => `${c.exercise.name}:${c.exercise.movement_pattern}`))
  check('...where the alphabet alone would have led with a single-leg move (the check binds)',
    [...singleTop].sort((a, b) => a.exercise.name.localeCompare(b.exercise.name))[0].exercise.movement_pattern === SINGLE)
  const squatDay = dayOfExs('Squat & Carry', [['Barbell Squats', 4], ['Leg Extensions', 3], ['Suitcase Carry', 3]])
  const squatTop = getAdditionCandidates(squatDay, PROFILE, [], 8)
  check('a squat day with only a two-legged squat offers single-leg work first',
    squatTop.length > 0 && squatTop[0].exercise.movement_pattern === SINGLE, squatTop.map(c => `${c.exercise.name}:${c.exercise.movement_pattern}`))

  // -------------------------------------------------------------------------
  console.log('\n10. An addition touches no other day (QA walk, 7 Nov 2026)')
  // -------------------------------------------------------------------------
  // Adding one press "just today" put a set on three pulling exercises across two other days, through the week-balance
  // pass. Her 13 Sep add ruling: you asked for it, you get it, and nothing else moves; the card states the cost.
  {
    // The splits the measurement found it on (a press added to a push day, pulls topped up on two other days).
    const grid = ['hybrid', 'bodybuilding'].flatMap(style => ['ai_recommendation', 'push_pull_legs'].map(split => ({
      ...PROFILE, training_style: style, equipment_access: 'full_gym', workout_split_preference: split, fitness_goal: 'hypertrophy',
      session_duration_preference: '45-60',
    } as unknown as UserProfile)))
    let adds = 0, touched = 0, wouldRebalance = 0
    const seen: string[] = []
    for (const p of grid) {
      const meso = silence(() => generateMesocycle(p))
      const w = meso[0]
      for (const d of w.days.filter(x => x.exercises.length > 2)) {
        for (const c of getAdditionCandidates(d, p, [], 3)) {
          const r = silence(() => addExerciseToSession({ mesocycle: meso, profile: p, weekNumber: w.week_number, dayName: d.day, entry: c.exercise, load: undefined as unknown as LoadPrescription, scope: 'today' }))
          if (!r.changed) continue
          adds++
          const after = r.mesocycle.find(x => x.week_number === w.week_number)!
          const others = w.days.filter(x => x.day !== d.day)
          const moved = others.some(od => JSON.stringify(od.exercises.map(e => [e.name, e.sets])) !== JSON.stringify(after.days.find(x => x.day === od.day)!.exercises.map(e => [e.name, e.sets])))
          if (moved) { touched++; if (seen.length < 3) seen.push(`${p.training_style} ${c.exercise.name} on ${d.day}`) }
          // Would the balance pass have moved another day here? (proves the grid reaches the case)
          const probe = JSON.parse(JSON.stringify(after)) as MesocycleWeek
          if (silence(() => settleWeekBalance(probe, p)).changes.some(ch => ch.day !== d.day)) wouldRebalance++
        }
      }
    }
    check('no addition, today only, changes a set on any other day', adds > 0 && touched === 0, { adds, touched, seen })
    check('...on a grid where the week-balance pass WOULD have moved another day (the check binds)', wouldRebalance > 0, { adds, wouldRebalance })
  }

  // -------------------------------------------------------------------------
  console.log('\nA CARD STATES THE SESSION\'S LENGTH AS THE HEADER DOES (18 Nov 2026)')
  // -------------------------------------------------------------------------
  // A day with an optional close-out reads "~49 min · + 8 optional" on its header. The add card (screen and coach),
  // the shorten card and the shorten choices each measured the day WITH the optional minutes, so a card promised
  // "about 57 min" and the header then showed 49. One reader for all of them: dayLengthParts. Source checks only;
  // the screens are driven by verify:exercise-add 4d and verify:shorten-today 2c, whose fixture day carries a filler.
  {
    const code = (p: string) => read(p).replace(/\/\*[\s\S]*?\*\//g, '').replace(/^\s*\/\/.*$/gm, '')
    const chat = code('src/components/ChatAssistant.tsx')
    const sheet = code('src/components/exercise/WhatHappenedSheet.tsx')
    const panel = code('src/components/exercise/TodayPanel.tsx')
    const impact = panel.slice(panel.indexOf('const additionImpact'), panel.indexOf('const removalBalanceCost'))
    check('the detector sees a raw total: it fires on the old expression', /estimateDaySeconds\(/.test('Math.round(estimateDaySeconds(day) / 60)'))
    // No raw total and no optional minutes added back: "work + optional" is the same wrong number by another road
    // (a mutation to exactly that was missed by the first version of this check).
    check('the coach\'s cards never measure a day with its optional minutes in it', !/estimateDaySeconds\(/.test(chat) && !/optionalMinutes/.test(chat) && /dayLengthParts\(afterDay\)\.workMinutes/.test(chat))
    check('...and the shorten card\'s "before" is the header\'s own words', /field: 'Time', before: formatDayLength\(dayLengthParts\(day\)\)/.test(chat))
    check('the screen\'s add card reads the work minutes off the trial day', impact.length > 0 && /dayLengthParts\(afterDay\)\.workMinutes/.test(impact) && !/estimateDaySeconds\(/.test(impact))
    check('the shorten choices are measured against the session\'s work', /dayLengthParts\(day\)\.workMinutes/.test(sheet) && !/estimateDaySeconds\(/.test(sheet) && !/optionalMinutes/.test(sheet))
  }

  // -------------------------------------------------------------------------
  console.log('\n11. An added lift is priced like the plan\'s own (Exercise walk E1, 19 Nov 2026)')
  // -------------------------------------------------------------------------
  // Barbell Bench Press added at about 55 kg beside the plan's own bench at 32.5: both add routes priced down the
  // new-main-lift branch, which skips the plan's light start and never reads his log. docs/plans/added-lift-price.md.
  // Every loaded lift a seeded plan already holds, added to ANOTHER day of a loading week, against the plan's own
  // number for it. The old pricing is run beside the new one, so the grid is proved to hold the defect.
  {
    const cases: { who: string; lift: string; own: number; added: number; was: number }[] = []
    let calibratingPlans = 0
    for (const exp of ['beginner', 'intermediate', 'advanced']) for (const gender of ['male', 'female']) for (const eq of ['full_gym', 'home_gym']) {
      const p = { ...PROFILE, training_experience: exp, gender, weight_kg: gender === 'male' ? 80 : 65, equipment_access: eq } as unknown as UserProfile
      setRandomSource(seededRngFromKey(`added-price|${exp}|${gender}|${eq}`))
      let meso: MesocycleWeek[]
      try { meso = silence(() => generateMesocycle(p)) } finally { resetRandomSource() }
      if (calibrates(meso)) calibratingPlans++
      for (const week of meso) {
        if (week.is_deload || week.isCalibrationWeek || week.week_number > 4) continue
        const training = week.days.filter(d => d.exercises.length > 3)
        for (const from of training) for (const ex of from.exercises) {
          if (!(typeof ex.suggested_load_kg === 'number' && ex.suggested_load_kg > 0) || ex.tier === 'primer') continue
          const to = training.find(d => d.day !== from.day && !d.exercises.some(e => e.name === ex.name))
          const entry = getExerciseEntry(ex.name)
          const prog = to && entry ? peerProgrammingFor(to.exercises, mapTier(entry.mechanics_tier)) : null
          if (!to || !entry || !prog) continue
          const added = await silence(() => priceAddedLift(entry, p, prog, week, meso))
          const was = await silence(() => recomputeLoad(entry, p, prog.intensity, prog.sets, prog.reps, true))
          if (added.starting_weight_kg == null || was.starting_weight_kg == null) continue
          cases.push({ who: `${exp}/${gender}/${eq}`, lift: ex.name, own: ex.suggested_load_kg, added: added.starting_weight_kg, was: was.starting_weight_kg })
        }
      }
    }
    const over = (k: 'added' | 'was', x: number) => cases.filter(c => c[k] / c.own > x)
    console.log(`    ${cases.length} additions on ${calibratingPlans} plans with a testing week; over 1.25x the plan's own: ${over('was', 1.25).length} before, ${over('added', 1.25).length} after`)
    check('the grid is big enough to mean something', cases.length >= 300 && calibratingPlans >= 6, { cases: cases.length, calibratingPlans })
    // A COUNT, NOT "MOST" (1 Dec 2026): the testing week stopped halving a hand-held weight, so the plan's own numbers
    // rose and fewer additions sit 1.5x over them (133 of 390 after). The guard asks only that the grid still holds
    // the defect in strength; the requirement is the check below.
    // 3 Dec 2026: at 0.85 the undiscounted price sits about 1.18x over the plan's own number, so the guard asks 1.1x.
    check('the old pricing put many additions over the plan\'s own number (the grid holds the defect)', over('was', 1.1).length >= 100, { over: over('was', 1.1).length, of: cases.length })
    check('an added lift is within 1.25x of the plan\'s own number in at least 97% of cases', over('added', 1.25).length <= cases.length * 0.03, { over: over('added', 1.25).length, of: cases.length, e: over('added', 1.25).slice(0, 4) })
    check('...and never twice it', over('added', 2).length === 0, over('added', 2).slice(0, 4))
    check('...and never under half of it', cases.filter(c => c.added / c.own < 0.5).length === 0, cases.filter(c => c.added / c.own < 0.5).slice(0, 4))

    // A PLAN WITH NO TESTING WEEK KEEPS THE ESTIMATE: its own untested lifts were never discounted either.
    const bench = getExerciseEntry('Barbell Bench Press')!
    const prog = { intensity: 'RPE 7-8', sets: 3, reps: '8-10' }
    const noTest = [{ isCalibrationWeek: false }, { isCalibrationWeek: false }]
    const withTest = [{ isCalibrationWeek: true }, { isCalibrationWeek: false }]
    const full = (await silence(() => priceAddedLift(bench, PROFILE, prog, noTest[1], noTest))).starting_weight_kg ?? 0
    const light = (await silence(() => priceAddedLift(bench, PROFILE, prog, withTest[1], withTest))).starting_weight_kg ?? 0
    const inTest = (await silence(() => priceAddedLift(bench, PROFILE, prog, withTest[0], withTest))).starting_weight_kg ?? 0
    // "Light" is the testing week's own factor (0.85 for this intermediate since 1 Dec 2026), not the old half.
    check('a plan with a testing week starts an added bench light, in every week', light > 0 && light <= full * 0.9 && inTest === light, { full, light, inTest })
    check('a plan with no testing week keeps the estimate', full > 0 && full === ((await silence(() => recomputeLoad(bench, PROFILE, prog.intensity, prog.sets, prog.reps, true))).starting_weight_kg ?? -1), { full })

    // BOTH ROUTES CALL THE ONE FUNCTION, and neither prices an addition down the new-main-lift branch again.
    const code = (p: string) => read(p).replace(/\/\*[\s\S]*?\*\//g, '').replace(/^\s*\/\/.*$/gm, '')
    const panel = code('src/components/exercise/TodayPanel.tsx')
    const exec = code('src/lib/pending-action-executor.ts')
    const addExec = exec.slice(exec.indexOf('export async function executeExerciseAdd'), exec.indexOf('addExerciseToSession({'))
    check('the detector fires on the old call', /recomputeLoad\(/.test('await recomputeLoad(entry, profile, a, b, c, true)'))
    check('the screen prices an addition with priceAddedLift', /priceAddedLift\(entry, profile, programming, week, mesocycle, latePregnancyHold\(profile, mesocycle, planCreatedAt/.test(panel) && !/recomputeLoad\(/.test(panel))
    check('the coach\'s confirm prices an addition with priceAddedLift', addExec.length > 0 && /priceAddedLift\(entry, profile, programming, week, mesocycle, latePregnancyHold\(profile, mesocycle, planCreatedAt\)\)/.test(addExec) && !/recomputeLoad\(/.test(addExec))
  }

  console.log(failures === 0 ? '\nAll checks passed.' : `\n${failures} check(s) failed.`)
  process.exit(failures === 0 ? 0 : 1)
}

void quiet
void main()
