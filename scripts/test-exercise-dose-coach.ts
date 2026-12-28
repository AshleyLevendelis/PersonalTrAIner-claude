// ---------------------------------------------------------------------------
// ONE EXERCISE'S SETS, REPS OR WEIGHT, BY CHAT (advise, then allow, item 12's coach half; his ruling 28 Nov 2026).
// The coach's card and confirm run the screen's own functions (exercise-dose.ts): the advice comes back to be said, a
// hard stop (the load ceilings, the pregnancy rules) is refused in words, Just today touches one week and the whole
// block every later week of the block, and a plan that moved under the card is never edited in the wrong slot.
// Every check runs every time.
// ---------------------------------------------------------------------------
import { readFileSync } from 'fs'
import { generateMesocycle, resetRandomSource, setRandomSource } from '../src/lib/exercise-plan'
import { seededRngFromKey } from '../src/lib/seeded-random'
import { planExerciseDose, executeExerciseDose } from '../src/lib/pending-action-executor'
import type { UserProfile, MesocycleWeek } from '../src/lib/types'

let failures = 0, ran = 0
const check = (label: string, ok: boolean, extra?: unknown) => {
  ran++
  if (ok) console.log(`  ok: ${label}`)
  else { failures++; console.error(`  FAIL: ${label}${extra !== undefined ? ` — ${JSON.stringify(extra).slice(0, 400)}` : ''}`) }
}
const P = {
  age: 30, gender: 'male', height_cm: 180, weight_kg: 80, activity_level: 'moderate', fitness_goal: 'hypertrophy',
  preferred_time: 'morning', bmr: 1800, tdee: 2600, equipment_access: 'full_gym', injuries: [], training_style: 'bodybuilding',
  training_experience: 'intermediate', session_duration_preference: '45-60', workout_split_preference: 'ai_recommendation',
  training_days: ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'].map((day, i) => ({ day, available: [0, 2, 4].includes(i) })),
  weekly_schedule: {}, dietary_preferences: [], concurrent_activities: [], exercise_exclusions: [],
  macro_calculation_mode: 'STANDARD_STATIC', coaching_persona: 'supportive', recovery_capacity: 'moderate', conditioning_preference: 'tolerate',
} as unknown as UserProfile
const quiet = console.log
console.log = () => {}
setRandomSource(seededRngFromKey('dose-coach'))
let M: MesocycleWeek[]
try { M = generateMesocycle(P) } finally { resetRandomSource(); console.log = quiet }
const W = 2
const day = M.find(w => w.week_number === W)!.days.find(d => d.exercises.some(e => (e.suggested_load_kg ?? 0) > 0 && e.tier !== 'tier_0_primer'))!
const exIndex = day.exercises.findIndex(e => (e.suggested_load_kg ?? 0) > 0 && e.tier !== 'tier_0_primer')
const ex = day.exercises[exIndex]
const base = { weekNumber: W, dayName: day.day, exIndex, exerciseName: ex.name, fromKg: ex.suggested_load_kg ?? undefined }
const slotIn = (m: MesocycleWeek[], wk: number) => m.find(w => w.week_number === wk)!.days.find(d => d.day === day.day)!.exercises[exIndex]
const blockWeeks = M.filter(w => w.block_number === M.find(x => x.week_number === W)!.block_number && w.week_number > W).map(w => w.week_number)
console.log(`  (fixture: ${ex.name}, ${ex.sets} x ${ex.reps} @ ${ex.suggested_load_kg} kg on ${day.day}; later block weeks ${blockWeeks.join(',')})`)
check('the fixture has a loaded lift and later weeks in its block', !!ex && (ex.suggested_load_kg ?? 0) > 0 && blockWeeks.length > 0)

console.log('\n1. Sets and reps: done, with the advice')
const many = await planExerciseDose(M, P, { ...base, sets: 8, scope: 'today' }, '2026-12-01')
check('8 sets is done, never refused', many.ok && slotIn(many.mesocycle, W).sets === 8, many)
check('...with the cost said ("more than the N your plan gives")', many.ok && many.advice.some(a => /is more than the \d+ your plan gives/.test(a)), many.ok ? many.advice : many)
check('...and Just today leaves the later weeks alone', many.ok && blockWeeks.every(w => slotIn(many.mesocycle, w).sets === slotIn(M, w).sets))
const block = await planExerciseDose(M, P, { ...base, sets: ex.sets + 1, scope: 'permanent' }, '2026-12-30')
check('Whole block moves every later week of the block by the same step', block.ok && blockWeeks.every(w => slotIn(block.mesocycle, w).sets === Math.min(10, slotIn(M, w).sets + 1)), block.ok ? blockWeeks.map(w => [slotIn(M, w).sets, slotIn(block.mesocycle, w).sets]) : block)
const reps = await planExerciseDose(M, P, { ...base, reps: { low: 25, high: 30 }, scope: 'today' }, '2026-12-01')
check('25-30 reps on a loaded lift: done, with the stamina note', reps.ok && slotIn(reps.mesocycle, W).reps === '25-30' && reps.advice.some(a => /Past 20 reps/.test(a)), reps.ok ? reps.advice : reps)

console.log('\n2. The hard stops, refused in words')
const huge = await planExerciseDose(M, P, { ...base, kg: 900, scope: 'today' }, '2026-12-01')
check('a weight over his kit\'s ceiling is refused, the plan untouched', !huge.ok, huge)
check('...in words that say why', !huge.ok && /\d/.test(huge.refusal) && huge.refusal.length > 20, huge)
const pregnant = { ...P, gender: 'female', health_conditions: ['pregnancy'] } as unknown as UserProfile
const preg = await planExerciseDose(M, pregnant, { ...base, reps: { low: 5, high: 5 }, scope: 'today' }, '2026-12-01')
check('pregnant: 5 reps is refused (the 8-rep floor)', !preg.ok && /pregnant/i.test(preg.refusal), preg)
const heavier = await planExerciseDose(M, P, { ...base, kg: Math.round((ex.suggested_load_kg ?? 20) * 1.1), scope: 'today' }, '2026-12-01')
check('an ordinary heavier weight is done', heavier.ok && (slotIn(heavier.mesocycle, W).suggested_load_kg ?? 0) > (ex.suggested_load_kg ?? 0), heavier)

console.log('\n3. Confirm and the card\'s own safety')
const moved = await planExerciseDose(M, P, { ...base, exerciseName: 'Not This Lift', sets: 4, scope: 'today' }, '2026-12-01')
check('a slot that no longer holds the lift the card named is never edited', !moved.ok && /has changed since I offered this/.test(moved.refusal), moved)
const nothing = await planExerciseDose(M, P, { ...base, scope: 'today' }, '2026-12-01')
check('no numbers given: asked, nothing written', !nothing.ok && /Tell me the sets, the reps or the weight/.test(nothing.refusal), nothing)
const exec = await executeExerciseDose({ ...P, id: undefined } as UserProfile, M, { ...base, sets: 5, scope: 'today' }, '2026-12-01')
check('confirm writes it and says the new numbers', exec.receipt.failed.length === 0 && new RegExp(`^${ex.name.replace(/[()]/g, '.')}: 5 × `).test(exec.receipt.landed[0] ?? ''), exec.receipt)
const execBad = await executeExerciseDose({ ...P, id: undefined } as UserProfile, M, { ...base, kg: 900, scope: 'today' }, '2026-12-01')
check('...and a hard stop at confirm writes nothing, and says why', execBad.mesocycle === M && execBad.receipt.failed[0]?.op === 'propose_exercise_dose', execBad.receipt)

console.log('\n4. Wired: the card is the trial, judged at the block; confirm uses the scope tapped')
const strip = (s: string) => s.replace(/\/\*[\s\S]*?\*\//g, '').replace(/(^|[^:])\/\/.*$/gm, '$1')
const chat = strip(readFileSync('src/components/ChatAssistant.tsx', 'utf8'))
const doseAt = chat.indexOf('const buildExerciseDoseProposal'); const dose = chat.slice(doseAt, chat.indexOf('const buildExerciseAddProposal', doseAt))
check('the card runs the shared plan at each scope it offers', /const trial = await planExerciseDose\(mesocycle, poolProfile, \{ \.\.\.payload, scope: 'today' \}, editReachesUntil\('today'\)\)/.test(chat) && /const blockTrial = await planExerciseDose\(mesocycle, poolProfile, \{ \.\.\.payload, scope: 'permanent' \}, editReachesUntil\('permanent', on\.weekNumber\)\)/.test(chat))
check('...a stop that binds only in the block takes Whole block off the card, with the reason', /editable: \[\{ field: 'scope', options: blockNote \? \['today'\] : \['today', 'permanent'\][ ,]/.test(chat) && /if \(blockNote\) payload\.scope = 'today'/.test(chat))
check('...no scope said is Just today, as a swap (in the dose builder itself)', doseAt > 0 && /const scope: SwapScope = rawArgs\.scope === 'permanent' \? 'permanent' : 'today'/.test(dose))
check('ONLY NUMBERS HE SAID: one the coach sent that his message lacks is asked about', /if \(unsaid\.length > 0\) return \{ ok: false, reason: `What numbers do you want for/.test(chat))
check('...a refusal is said in words, no card', /if \(!trial\.ok\) return \{ ok: false, reason: on\.say\(trial\.refusal\) \}/.test(chat))
check('...the advice goes on the card first', /implications: \[\s*\.\.\.trial\.advice\.map/.test(chat))
check('confirm re-runs at the scope he tapped', /onLatestPlan\(profile\.id, mesocycle, plan => executeExerciseDose\(poolProfile, plan, \{ \.\.\.payload, scope, exIndex: rowNow\([^)]*\) \}, editReachesUntil\(scope, payload\.weekNumber\)\)/.test(chat))
check('Undo puts back the weeks it wrote', /row\.kind === 'propose_exercise_dose'[\s\S]{0,400}undoExerciseSwap\(profile\.id, preImage, payload\.weekNumber/.test(chat))
check('today, the weight is measured from the number his ROW shows (A\'s todaysCardWeights + liveRowExercise)', /fromKg = liveRowExercise\(ex, \{ progressedLoads: w\.loads, progressedAddedLoads: w\.added, layoff: breakStatus, profile: poolProfile,\s*ramp: rampTodayOf\(w\.rampEased, breakKnown, poolProfile, adaptationsKnown\) \}\)\.rowEx\.suggested_load_kg \?\? fromKg/.test(dose) && /const payload: ExerciseDosePayload = \{[^}]*fromKg, easedNote, scope \}/.test(dose))
check('...and after a break, the screen\'s own eased-weight sentence goes with it', /if \(n && \(breakStatus\.band !== 'none' \|\| n\.staleEased\)\) easedNote = `Your card had eased it after time off/.test(dose))
const exe = strip(readFileSync('src/lib/pending-action-executor.ts', 'utf8'))
check('confirm hands the eased note to the weight change', /latestDate, easedNote: p\.easedNote \?\? null \}\)/.test(exe))
check('confirm saves every week the scope reaches (source: no database here)', /saveScopedEdit\(profile\.id, done\.mesocycle, payload\.weekNumber, payload\.scope, \{ from: mesocycle \}\)/.test(exe))
const srv = readFileSync('supabase/functions/chat-gemini/index.ts', 'utf8')
check('the coach has the tool, and its handler is a courier', /name: "propose_exercise_dose"/.test(srv) && /if \(name === "propose_exercise_dose"\) \{[\s\S]{0,300}kind: "propose_exercise_dose"/.test(srv))

console.log(`\n${ran} checks ran.`)
if (failures > 0) { console.error(`${failures} check(s) failed`); process.exit(1) }
console.log('One exercise\'s sets, reps or weight change by chat, with the screen\'s advice and hard stops.')
