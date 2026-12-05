// THE PLAN'S SHAPE (the lead's follow-up, 5 Dec 2026): a re-priced weight keeps it, a change of exercises does not.
// The browser half (a rebuild replaced since) is verify:chat-profile-undo D. Run with: npm run test:plan-shape
import { readFileSync } from 'node:fs'
import { planShape } from '../src/lib/plan-shape'
import type { MesocycleWeek } from '../src/lib/types'

let ran = 0, failures = 0
const check = (name: string, ok: boolean, detail?: unknown) => { ran++; if (ok) console.log(`  ok: ${name}`); else { failures++; console.error(`  FAIL: ${name}${detail !== undefined ? ` — ${JSON.stringify(detail).slice(0, 300)}` : ''}`) } }
const ex = (name: string, kg: number) => ({ name, sets: 3, reps: '8-10', rest: '90s', load: { starting_weight_kg: kg } })
const week = (n: number, a: string, kg: number): MesocycleWeek => ({ week_number: n, days: [{ day: 'Monday', focus: 'Legs', exercises: [ex(a, kg), ex('Leg Curl', 30)] }, { day: 'Thursday', focus: 'Push', exercises: [ex('Bench Press', 60)] }] } as unknown as MesocycleWeek)
const plan = [week(1, 'Back Squat', 80), week(2, 'Back Squat', 82.5)]
const swept = plan.map(w => ({ ...w, days: w.days.map(d => ({ ...d, exercises: d.exercises.map(e => ({ ...e, load: { starting_weight_kg: 90 } })) })) })) as unknown as MesocycleWeek[]
check('a calibration sweep (new array, new weights, the same exercises) keeps the shape', swept !== plan && planShape(swept) === planShape(plan))
check('a swapped exercise changes it', planShape([week(1, 'Goblet Squat', 30), plan[1]]) !== planShape(plan))
check('a moved day changes it', planShape([{ ...plan[0], days: [{ ...plan[0].days[0], day: 'Tuesday' }, plan[0].days[1]] } as unknown as MesocycleWeek, plan[1]]) !== planShape(plan))
check('a week more or less changes it', planShape(plan.slice(0, 1)) !== planShape(plan))
check('no plan is an empty shape, never a throw', planShape(null) === '' && planShape([]) === '')
const app = readFileSync('src/App.tsx', 'utf8')
check('App keeps the shape when the card\'s rebuild lands and compares the shape at Undo, never the array', /shape: planShape\(mesocycle\)/.test(app) && /rec\.shape === planShape\(mesocycle\)/.test(app) && !/rec\.plan === mesocycle/.test(app))

console.log(`\n${ran} checks ran, ${failures} failed.`)
if (failures > 0) process.exit(1)
