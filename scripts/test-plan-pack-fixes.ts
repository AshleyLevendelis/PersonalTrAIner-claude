// P1 (20 Dec 2026): the two defects a coach's pack showed.
//  A. The week note says what the main lifts' weights do (week-progress-truth.ts), never "load goes up" over held weights.
//  B. A fighter's carries: two days a week on every goal, off the class days while the other days can hold them.
import { generateMesocycle, setRandomSource, resetRandomSource } from '../src/lib/exercise-plan'
import { seededRngFromKey } from '../src/lib/seeded-random'
import { getExerciseEntry } from '../src/lib/exercise-db'
import { truthfulCoachNote, mainLiftWeekChange, LOAD_UP_FIRST, LOAD_UP_AGAIN } from '../src/lib/week-progress-truth'
import { buildCtx } from './standards-panel/run'
import { PERSONAS, buildProfile } from './standards-panel/personas'
import { buildProfile as gridProfile, comboKey, generateAllCombinations } from './quality-grid'
import type { MesocycleWeek, UserProfile } from '../src/lib/types'

let failures = 0, ran = 0
const check = (name: string, ok: boolean, detail?: unknown) => {
  ran++
  if (ok) console.log(`ok: ${name}`)
  else { failures++; console.log(`FAIL: ${name}`, detail === undefined ? '' : JSON.stringify(detail).slice(0, 400)) }
}
const quiet = <T>(f: () => T): T => { const l = console.log, w = console.warn; console.log = () => {}; console.warn = () => {}; try { return f() } finally { console.log = l; console.warn = w } }
const wk = (...ex: Record<string, unknown>[]) => ({ days: [{ day: 'Monday', exercises: ex }] }) as unknown as MesocycleWeek

// ---- A1. the sentence, from the change
const OLD_UP = 'Load goes up this week on the main lifts — same rep target, more weight than last week.'
const BY_DESIGN = 'Weight holds flat by design — reps climb this week. That IS the progression for this goal, not a missing one.'
const note = (s: string) => `Build muscle. ${s}`
check('A1a. a week whose main lifts got heavier says load goes up', truthfulCoachNote(note(OLD_UP), true, 'up') === note(LOAD_UP_FIRST))
check('A1b. ...and in a later week says it goes up again', truthfulCoachNote(note(OLD_UP), false, 'up') === note(LOAD_UP_AGAIN))
const repsNote = truthfulCoachNote(note(OLD_UP), true, 'reps')
check('A1c. a "load goes up" week whose main lifts only climbed in reps no longer says load goes up, and says reps climb', !/Load goes up/.test(repsNote) && /reps climb/.test(repsNote), repsNote)
const sameNote = truthfulCoachNote(note(OLD_UP), true, 'same')
check('A1d. ...one where nothing moved says the weight and reps repeat', !/Load goes up/.test(sameNote) && /weight and reps/.test(sameNote) && sameNote !== repsNote, sameNote)
check('A1e. a goal\'s own "holds flat by design" stays when only reps climbed', truthfulCoachNote(note(BY_DESIGN), true, 'reps') === note(BY_DESIGN))
check('A1f. ...and becomes "load goes up" when a main lift got heavier', truthfulCoachNote(note(BY_DESIGN), true, 'up') === note(LOAD_UP_FIRST))
check('A1g. nothing to compare leaves the note as it was', truthfulCoachNote(note(OLD_UP), true, null) === note(OLD_UP))
const deloadish = 'Deload week — load and volume both step back so you arrive at the next block recovered, not because progress stalled; resist the urge to push.'
check('A1h. a note with no progression sentence of the week is never touched', truthfulCoachNote(deloadish, true, 'same') === deloadish)
check('A1i. every replacement is one sentence (week-note.ts reads the last)', [repsNote, sameNote, truthfulCoachNote(note(OLD_UP), false, 'reps'), truthfulCoachNote(note(OLD_UP), false, 'same')].every(n => n.split(/(?<=[.!?])\s+/).length === 2))

// ---- A2. what the main lifts did
const sq = (kg: number | null, reps: string, extra: Record<string, unknown> = {}) => ({ name: 'Barbell Squats', tier: 'tier_1_primary', suggested_load_kg: kg, reps, sets: 3, ...extra })
check('A2a. a heavier main lift is "up"', mainLiftWeekChange(wk(sq(60, '8-10')), wk(sq(62.5, '8-10'))) === 'up')
check('A2b. the same weight with a higher rep top is "reps"', mainLiftWeekChange(wk(sq(20, '11-13')), wk(sq(20, '13-15'))) === 'reps')
check('A2c. the same weight and reps is "same"', mainLiftWeekChange(wk(sq(20, '8-10')), wk(sq(20, '8-10'))) === 'same')
check('A2d. an accessory getting heavier does not make the main lifts "up"', mainLiftWeekChange(wk(sq(20, '8-10'), { name: 'Leg Curl', tier: 'tier_3_isolation', suggested_load_kg: 20, reps: '10-12' }), wk(sq(20, '8-10'), { name: 'Leg Curl', tier: 'tier_3_isolation', suggested_load_kg: 25, reps: '10-12' })) === 'same')
const chin = (extra: Record<string, unknown>, reps = '6-8') => ({ name: 'Chin-Ups', tier: 'tier_1_primary', suggested_load_kg: null, reps, sets: 3, ...extra })
check('A2e. a bodyweight main lift whose reps climb is "reps"', mainLiftWeekChange(wk(chin({}, '6-8')), wk(chin({}, '8-10'))) === 'reps')
check('A2f. ...one that takes a belt is "up"', mainLiftWeekChange(wk(chin({})), wk(chin({ suggested_added_load_kg: 2.5 }))) === 'up')
check('A2g. less machine assistance is "up"', mainLiftWeekChange(wk(chin({ suggested_assistance_kg: 20 })), wk(chin({ suggested_assistance_kg: 15 }))) === 'up')
const row = (kg: number) => ({ name: 'Cable Row', tier: 'tier_2_secondary', suggested_load_kg: kg, reps: '10-12', sets: 3 })
check('A2h. a week with no tier-1 lift reads its working lifts', mainLiftWeekChange(wk(row(40)), wk(row(45))) === 'up' && mainLiftWeekChange(wk(row(40)), wk(row(40))) === 'same')
check('A2i. no week before is nothing to compare', mainLiftWeekChange(undefined, wk(sq(20, '8-10'))) === null)

// ---- A3. the pack's beginner (P01): block 1's main lifts sit on the empty bar, and the note says so
const p01 = buildCtx(PERSONAS.find(p => p.id === 'P01')!)
const b1 = p01.weeks.filter(w => w.block_number === 1 && !w.is_deload && !w.isCalibrationWeek)
const held = b1.filter((w, i, arr) => mainLiftWeekChange(p01.weeks[p01.weeks.indexOf(w) - 1], w) !== 'up')
check('A3a. P01 block 1 holds weeks whose main lifts did not get heavier (the case binds)', held.length >= 1, b1.map(w => w.week_number))
check('A3b. ...and none of them says load goes up', held.length >= 1 && held.every(w => !/Load goes up/.test(w.coach_note ?? '')), held.map(w => w.coach_note?.slice(-90)))

// ---- A4. a grid sample: every claim agrees with the weights
const combos = generateAllCombinations().filter((_, i) => i % 151 === 0)
let up = 0, hold = 0, replaced = 0, falseUp = 0, falseHold = 0
for (const c of combos) {
  const m = quiet(() => { setRandomSource(seededRngFromKey(comboKey(c))); try { return generateMesocycle(gridProfile(c)) } finally { resetRandomSource() } })
  for (let i = 1; i < m.length; i++) {
    const n = m[i].coach_note ?? '', ch = mainLiftWeekChange(m[i - 1], m[i])
    if (/Load goes up/.test(n)) { up++; if (ch !== 'up') falseUp++ }
    if (/Weight (still )?holds flat/.test(n)) { hold++; if (ch === 'up') falseHold++ }
    if (/Weight (still )?holds on the main lifts|The main lifts (repeat|hold their weight)/.test(n)) replaced++
  }
}
console.log(`   grid sample: ${combos.length} plans; "load goes up" ${up}, "holds flat" ${hold}, rewritten to held ${replaced}`)
check('A4a. no "load goes up" week over main lifts that did not get heavier, across the sample', falseUp === 0 && up > 50, { falseUp, up })
check('A4b. no "weight holds flat" week over a main lift that got heavier', falseHold === 0 && hold > 20, { falseHold, hold })
check('A4c. the held-weight sentences are in use (the rewrite binds)', replaced > 20, replaced)

// ---- B. carries
const carryDays = (days: MesocycleWeek['days']) => days.filter(d => d.exercises.some(e => getExerciseEntry(e.name)?.movement_pattern === 'carry')).map(d => d.day)
const p22 = buildCtx(PERSONAS.find(p => p.id === 'P22')!)
const loading22 = p22.weeks.filter(w => !w.is_deload && w.days.some(d => d.exercises.length > 0))
const perWeek = loading22.map(w => carryDays(w.days))
check('B1a. the Muay Thai persona carries on two days at most in every week (conditioning goal included)', perWeek.length > 8 && perWeek.every(d => d.length <= 2), perWeek.slice(0, 4))
check('B1b. ...and never on a class day (Tuesday, Thursday), while Monday and Friday can hold them', perWeek.every(d => !d.includes('Tuesday') && !d.includes('Thursday')), perWeek.slice(0, 4))
check('B1c. ...and still carries (two days, not none)', perWeek.some(d => d.length === 2), perWeek.slice(0, 4))
// Classes on two of three lifting days: only one day has no class, so the second carry goes on a class day (the class
// days give way only when the other days can hold every carry).
const tight = { ...buildProfile(PERSONAS.find(p => p.id === 'P22')!), training_days: ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'].map(day => ({ day, available: ['Monday', 'Tuesday', 'Thursday'].includes(day) })) } as UserProfile
const tightWeeks = quiet(() => { setRandomSource(seededRngFromKey('pack|tight')); try { return generateMesocycle(tight) } finally { resetRandomSource() } })
const tightCarry = tightWeeks.filter(w => !w.is_deload && !w.isCalibrationWeek).map(w => carryDays(w.days))
check('B2. with one day free of a class, the week still carries on two days (one on a class day)', tightCarry.length > 0 && tightCarry.some(d => d.length === 2 && (d.includes('Tuesday') || d.includes('Thursday'))), tightCarry.slice(0, 3))

console.log(`\n${ran} checks ran, ${failures} failed`)
if (failures > 0) process.exit(1)
