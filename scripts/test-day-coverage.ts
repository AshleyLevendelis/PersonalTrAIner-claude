// ---------------------------------------------------------------------------
// Gate: a day that loses a muscle its own plan asked for.
//
// WHY IT EXISTS. Gemini was asked to rate a generated Push & Press session,
// 11 Sep 2026, and said it had no direct tricep work. Re-measured, that does
// not reproduce — 132 of 132 generated push days carried direct tricep work.
// But Ashley's session really did look that way, and the app had no way to
// notice: quality-score.ts checks coverage at WEEK level (push/pull/squat/
// hinge somewhere in the seven days) and its only per-day rule asserts that a
// Push & Press day contains a vertical push. Nothing asked whether the day got
// the isolation its own track named.
//
// WHY IT MEASURES RATHER THAN DEDUCTS. Written first as a scored rule, then
// measured before being wired in: it fires on 23.5% of days, and its dominant
// case is the MIRROR of the reported one — push days keeping tricep and core
// while losing the lateral raise. A deduction on a quarter of all days would
// move every score and encode a coaching opinion nobody has ruled on. So the
// rate is pinned instead: today's behaviour is described, and a real
// regression — the selector starting to drop named isolation far more often —
// turns this red.
//
// THE BAND IS A BASELINE, NOT A TARGET. If a deliberate change moves it, move
// the band and say so here, the way the bundle budgets record their moves.
// ---------------------------------------------------------------------------
import { generateMesocycle, generateExercisePlan, TRACKS, setRandomSource, resetRandomSource } from '../src/lib/exercise-plan'
import { seededRngFromKey } from '../src/lib/seeded-random'
import { daysMissingNamedIsolation } from '../src/lib/quality-score'
import { getExerciseEntry } from '../src/lib/exercise-db'
import type { UserProfile, MesocycleWeek, WorkoutDay } from '../src/lib/types'

let failures = 0
const check = (name: string, ok: boolean, detail?: unknown) => {
  if (ok) console.log(`  ok: ${name}`)
  else { failures++; console.error(`  FAIL: ${name}${detail !== undefined ? ` — ${JSON.stringify(detail).slice(0, 300)}` : ''}`) }
}

// A hand-built week, so each property is exercised on a day whose shape is
// chosen rather than hoped for.
const ex = (name: string) => ({ name, sets: 3, reps: '10', rest: '60s', substitution: '' })
const dayOf = (focus: string, names: string[]): WorkoutDay =>
  ({ day: 'Monday', focus, exercises: names.map(ex) } as unknown as WorkoutDay)
const weekOf = (day: WorkoutDay): MesocycleWeek[] =>
  ([{ week_number: 1, block_number: 1, week_in_block: 1, days: [day] }] as unknown as MesocycleWeek[])

console.log('\n1. The Push & Press track names three isolation slots')
const pushSlots = (TRACKS as Record<string, { slots: { tier: string; patterns: string[] }[] }>)['Push & Press']
  .slots.filter(s => s.tier === 'tier3_isolation').flatMap(s => s.patterns)
check('it asks for tricep, shoulder and core, in that order',
  JSON.stringify(pushSlots) === JSON.stringify(['isolation_tricep', 'isolation_shoulder', 'core']), pushSlots)

console.log('\n2. The reported session — kept the lateral raise, lost the triceps')
{
  // Exactly what Ashley photographed.
  const hit = daysMissingNamedIsolation(weekOf(dayOf('Push & Press',
    ['Arm Circles', 'Barbell Bench Press', 'Dumbbell Shoulder Press', 'Lateral Raises'])))
  check('it is reported', hit.length === 1, hit)
  check('...naming what was lost', hit[0]?.lost.includes('isolation_tricep'), hit[0])
  check('...and what survived in its place', hit[0]?.kept.includes('isolation_shoulder'), hit[0])
}

console.log('\n3. A short day with NO isolation at all is the time cap, not a failure')
{
  const none = daysMissingNamedIsolation(weekOf(dayOf('Push & Press',
    ['Arm Circles', 'Barbell Bench Press', 'Dumbbell Shoulder Press'])))
  check('it is NOT reported — or every 30-minute day becomes wallpaper', none.length === 0, none)
}

console.log('\n4. A day that got everything its track asked for is silent')
{
  const full = daysMissingNamedIsolation(weekOf(dayOf('Push & Press',
    ['Arm Circles', 'Barbell Bench Press', 'Dumbbell Shoulder Press', 'Lateral Raises', 'Tricep Pushdowns', 'Plank'])))
  check('nothing reported', full.length === 0, full)
}

console.log('\n5. It reads the CATALOGUE pattern, not the plan\'s coarse one')
{
  // THE MISTAKE THIS PINS. Exercise.movement_pattern holds 'push' / 'pull' /
  // 'hinge' — never 'isolation_tricep'. A version reading it would find
  // nothing present on every day, report every day as missing everything, and
  // §3 and §4 above would both break. Asserted by giving the plan object the
  // coarse value and checking the answer still comes from the catalogue.
  const day = dayOf('Push & Press', ['Barbell Bench Press', 'Dumbbell Shoulder Press', 'Lateral Raises', 'Tricep Pushdowns', 'Plank'])
  for (const e of day.exercises) (e as unknown as { movement_pattern: string }).movement_pattern = 'push'
  check('a day whose plan rows all say "push" is still read correctly',
    daysMissingNamedIsolation(weekOf(day)).length === 0)
  check('...and the catalogue really does disagree with the plan row',
    getExerciseEntry('Lateral Raises')?.movement_pattern === 'isolation_shoulder')
}

/**
 * A THIRD KEPT-LATER SLOT THAT IS NOT AN INVERSION: the week's thigh balance (F10; CSCS, mine, 5 Dec 2026). While the
 * week's quad sets are over 2.5x its hamstring sets the generator swaps a day's second quad move for hamstring work
 * (one-leg work half to each side). A Legs & Calves day that keeps its leg curl and loses its leg extension that way is
 * the weekly balance outranking the slot list, not the trimmer cutting the wrong end. Read off the generator's OWN
 * record of the swap (its structure trace, from the same seed), never reconstructed: the sets it judged on are not the
 * week-1 sets the gate sees. Counted and printed, never silent.
 */
function thighBalanceSwapped(structure: { exercise: string; reason: string }[], h: { day: string; lost: string[] }): boolean {
  if (!h.lost.includes('isolation_quad')) return false
  return structure.some(t => t.reason.startsWith('one side of the thigh') && t.reason.endsWith(`on ${h.day}`)
    && getExerciseEntry(t.exercise)?.movement_pattern === 'isolation_quad')
}

/**
 * EACH MUSCLE'S WEEK TOOK IT (27 Dec 2026, docs/plans/weekly-volume-owner.md; the lead's CSCS design). A muscle past its ceiling gives
 * up whole small exercises, and a day of pairs gives one up so the rest get three sets, so a day can lose its shrug, raise,
 * extension or second plank by design. Read off the generator's OWN records of what it took off that day (the base week's
 * structure trace and the block's trim log), never guessed from the week's sets: "the week still holds plenty of it" excused a
 * raise whatever had taken it. An arm or a calf is never excused.
 */
const EXCUSABLE = new Set(['isolation_quad', 'isolation_trap', 'isolation_shoulder', 'isolation_hamstring', 'core'])
function weekTook(records: { exercise: string; reason: string }[], day: string, pattern: string): boolean {
  return EXCUSABLE.has(pattern) && records.some(t => (t.reason === `each muscle's week took it off ${day}, block 1` || (/ sets in the week, past its \d+: dropped /.test(t.reason) && t.reason.endsWith(` from ${day}`)))
    && getExerciseEntry(t.exercise)?.movement_pattern === pattern)
}

console.log('\n6. The measured rate, across a real grid')
{
  const base = {
    age: 30, gender: 'male', height_cm: 178, activity_level: 'moderate', preferred_time: 'morning',
    bmr: 1800, tdee: 2500, weekly_schedule: {}, dietary_preferences: [], concurrent_activities: [],
    exercise_exclusions: [], macro_calculation_mode: 'STANDARD_STATIC', coaching_persona: 'supportive',
    recovery_capacity: 'moderate', conditioning_preference: 'tolerate', weight_kg: 80, training_style: 'hybrid',
    training_days: ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday']
      .map(d => ({ day: d, available: !['Wednesday', 'Saturday'].includes(d) })),
  }
  const quiet = console.log
  let days = 0, hits = 0, inversions = 0, byCeiling = 0
  const lost = new Map<string, number>()
  // A 20-30 minute session keeps its main lift and two accessories (his 15 Nov 2026 short-session ruling), so a named
  // isolation slot it leaves out is the design, not a loss: it is measured and printed, never held to the band.
  // Decided 4 Dec 2026 by the lead (CSCS), after the grid's lengths became real values.
  const EXEMPT = new Set(['20-30'])
  // 30-45 IS HELD ON PRIORITY, NOT SLOT COUNT (F10, the lead's ruling 4 Dec 2026, option (a); CSCS the lead's): a
  // 37-minute session at his rest floors cannot hold a 6-7 slot track, so a lowest-priority slot going is the trim working.
  // What must never happen is an INVERSION: a named isolation lost while a lower-priority one stays. Three kept-later
  // slots are not inversions, and are printed as counts so they cannot grow unseen: core kept by the week's trunk floor,
  // a slot the track REQUIRES (the day's own named muscle, Legs & Calves' calf), and a leg curl kept over a leg
  // extension by the week's thigh balance (thighBalanceKept; the third added 5 Dec 2026, CSCS mine, told to the lead).
  const PRIORITY_HELD = new Set(['30-45'])
  const realDays: string[] = []
  let heavyInv = 0, heavyDays = 0
  const inv3045 = { real: 0, coreKept: 0, requiredKept: 0, thighBalance: 0, capacity: 0 }
  const byLength = new Map<string, { days: number; hits: number }>()
  console.log = () => {}
  for (const workout_split_preference of ['ppl', 'upper_lower', 'bro_split']) {
    for (const equipment_access of ['full_gym', 'home_gym', 'minimalist']) {
      for (const training_experience of ['novice', 'intermediate', 'advanced']) {
        for (const session_duration_preference of ['20-30', '30-45', '45-60', '60-90']) {
          const profile = { ...base, workout_split_preference, equipment_access, training_experience, session_duration_preference, fitness_goal: 'hypertrophy' } as unknown as UserProfile
          let meso: MesocycleWeek[]
          // SEEDED: plan generation picks exercises through a random source, so an unseeded grid reads a different plan
          // each run and its counts flip with the roll (CLAUDE.md's rest-floors lesson). SEED_SALT re-rolls the grid.
          const seedKey = `day-coverage:${process.env.SEED_SALT ?? ''}:${workout_split_preference}:${equipment_access}:${training_experience}:${session_duration_preference}`
          // The 30-45 classification reads the generator's own swap record, from the same seed (thighBalanceSwapped).
          let structure: { exercise: string; reason: string }[] = []
          if (!EXEMPT.has(session_duration_preference)) {
            setRandomSource(seededRngFromKey(seedKey))
            try { structure = generateExercisePlan(profile).constraint_trace?.structure_adjusted ?? [] } catch { /* judged on the plan alone */ } finally { resetRandomSource() }
          }
          setRandomSource(seededRngFromKey(seedKey))
          const log: Parameters<typeof generateMesocycle>[3] & object = []
          try { meso = generateMesocycle(profile, undefined, [], log) } catch { continue } finally { resetRandomSource() }
          const wk = meso.find(w => w.week_number === 1)
          const L = byLength.get(session_duration_preference) ?? { days: 0, hits: 0 }
          byLength.set(session_duration_preference, L)
          const exempt = EXEMPT.has(session_duration_preference)
          for (const d of wk?.days ?? []) {
            const t = d.focus ? (TRACKS as Record<string, { slots: { tier: string }[] }>)[d.focus] : undefined
            if (t?.slots.some(s => s.tier === 'tier3_isolation')) { L.days++; if (!exempt && !PRIORITY_HELD.has(session_duration_preference)) days++ }
          }
          if (session_duration_preference === '30-45' || session_duration_preference === '45-60') {
            const h9 = daysMissingNamedIsolation(meso, 9); heavyDays += h9.length; heavyInv += h9.filter(h => h.inversion).length
          }
          for (const h of daysMissingNamedIsolation(meso)) {
            L.hits++
            if (exempt) continue
            const short = h.lost.filter(p => !weekTook([...structure, ...log], h.day, p))
            if (short.length === 0) { byCeiling++; continue }
            if (PRIORITY_HELD.has(session_duration_preference)) {
              const slots = (TRACKS as Record<string, { slots: { tier: string; patterns: string[]; required?: boolean }[] }>)[h.focus].slots.filter(sl => sl.tier === 'tier3_isolation')
              const required = new Set(slots.filter(sl => sl.required).flatMap(sl => sl.patterns))
              const firstLost = h.wanted.findIndex(p => short.includes(p))
              const laterKept = h.wanted.filter((p, i) => i > firstLost && h.kept.includes(p))
              if (laterKept.length === 0) inv3045.capacity++
              else if (laterKept.every(p => p === 'core' || required.has(p))) { if (laterKept.includes('core')) inv3045.coreKept++; else inv3045.requiredKept++ }
              else if (thighBalanceSwapped(structure, h)) inv3045.thighBalance++
              else { inv3045.real++; realDays.push(`${workout_split_preference}/${equipment_access}/${training_experience} ${h.day} ${h.focus}: lost ${h.lost.join(', ')}`) }
              continue
            }
            hits++; if (h.inversion) inversions++
            for (const l of h.lost) lost.set(l, (lost.get(l) ?? 0) + 1)
          }
        }
      }
    }
  }
  console.log = quiet
  const rate = days > 0 ? hits / days : 0
  for (const [len, L] of byLength) console.log(`  ${len}${EXEMPT.has(len) ? ' (exempt: by design)' : ''}: ${L.hits} of ${L.days} days (${(L.days ? L.hits / L.days * 100 : 0).toFixed(1)}%)`)
  check('every session length produced days to measure, the exempt one included', ['20-30', '30-45', '45-60', '60-90'].every(k => (byLength.get(k)?.days ?? 0) > 50), Object.fromEntries(byLength))
  console.log(`  measured (45-60 and 60-90): ${hits} of ${days} days (${(rate * 100).toFixed(1)}%), ${inversions} of them priority inversions`)
  console.log(`  each muscle's week took it, on the generator's own record: ${byCeiling} days`)
  // The 30-45 named-slot loss is information, not a ceiling (the lead's (a)): capacity at 30-45 is the trim working.
  { const L = byLength.get('30-45'); console.log(`  30-45 named-slot loss (information): ${L?.hits ?? 0} of ${L?.days ?? 0} days (${L?.days ? (L.hits / L.days * 100).toFixed(1) : '0.0'}%)`) }
  // THE HEAVY BLOCK, WEEK 9 (F10): the block's real-rest trim (sizeBlockToRestBudget, Phase B) also cuts by the track's
  // priority. Week 1 rarely reaches it; week 9's long rests do. Raw inversions (unclassified) at 30-45 and 45-60, measured
  // 5 Dec 2026: 73 with the priority order, 117 cutting from the end. The ceiling sits between.
  console.log(`  week 9 (heavy block), 30-45 and 45-60: ${heavyDays} days lose a named slot, ${heavyInv} of them out of priority order (measured 73; 117 before F10)`)
  check('week 9: the block\'s rest trim cuts by priority too (raw inversions at or under 95)', heavyDays > 20 && heavyInv <= 95, { heavyDays, heavyInv })
  console.log(`  30-45, held on priority: ${inv3045.real} real inversions; not inversions: core kept by the trunk floor ${inv3045.coreKept}, a required named slot kept ${inv3045.requiredKept}, the week's thigh balance ${inv3045.thighBalance}; capacity (only the lowest-priority slots lost) ${inv3045.capacity}`)
  check('30-45: no named isolation is lost while a lower-priority one stays (core kept by the trunk floor, a required slot and the thigh balance aside)', inv3045.real === 0, { ...inv3045, realDays })
  check('30-45: the measurement reached days to judge (not vacuous)', inv3045.real + inv3045.coreKept + inv3045.requiredKept + inv3045.thighBalance + inv3045.capacity > 10, inv3045)
  console.log(`  lost: ${[...lost].sort((a, b) => b[1] - a[1]).map(([k, v]) => `${k}=${v}`).join(' ')}`)
  check('the grid produced days to measure', days > 200, days)
  // The band is held on 45-60 and 60-90 (20-30 exempt; 30-45 held on priority, above).
  // TWO NUMBERS, TWO DENOMINATORS, AND THEY ARE NOT INTERCHANGEABLE.
  //
  // The decision to measure rather than deduct was taken on a WIDE sweep —
  // 5 split preferences, 4 equipment tiers, 3 goals, with and without
  // injuries, 7,200 qualifying days — which fired on 23.5%.
  //
  // THIS gate runs a narrower, faster grid (3 splits, 3 equipment tiers, one
  // goal, no injuries, 540 days) and measures 2.8%. The first version of this
  // check pinned the wide sweep's 23.5% against the narrow grid's denominator
  // and failed on correct code — a number carried between two populations,
  // which is the mistake CLAUDE.md names: when the denominator changes, prior
  // numbers stop being comparable. Both are recorded here; neither is the
  // other's baseline.
  //
  // The band below is THIS grid's, measured 11 Sep 2026 at 2.8%. It is wide
  // because the selector shuffles — it exists to catch a regime change (the
  // selector beginning to drop named isolation as a matter of course), not to
  // police a percentage point.
  check('the rate sits in its recorded band for THIS grid (0.00 - 0.12)', rate >= 0 && rate <= 0.12, rate.toFixed(3))
  // The finding that decided this measures rather than deducts: the dominant
  // loss is the LATERAL RAISE, not the tricep work the review complained about.
  const shoulder = lost.get('isolation_shoulder') ?? 0
  const tricep = lost.get('isolation_tricep') ?? 0
  //
  // RE-ANCHORED 18 Sep 2026, because the fix below emptied its subject. This
  // read `shoulder > tricep`, which needs the loss to still be happening: the
  // one-main-lift guard took this grid from 12 dropped slots to 0, and a check
  // that asserts a defect persists goes red on the commit that removes it. When
  // a check blocks a fix, suspect the check.
  //
  // The property was never "slots are dropped". It is "IF a named isolation
  // slot is lost, it is the side delt and not the tricep work the review
  // complained about". Stated that way, an empty grid passes honestly and a
  // tricep loss still fails — and the count is printed on every run so a zero
  // reads as a zero rather than as silence.
  console.log(`  dropped isolation slots: shoulder=${shoulder} tricep=${tricep} (total ${shoulder + tricep})`)
  check('the triceps are never the dominant dropped slot', tricep === 0 || shoulder > tricep, { shoulder, tricep })
}

if (failures > 0) { console.error(`\n${failures} failure(s)`); process.exit(1) }
console.log('\nAll day-coverage checks passed.')
