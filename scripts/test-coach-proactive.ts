// The coach's voice and proactivity (Ashley's brief, 25 Nov 2026: "still robotic, still no personality, still not
// enthusiastic, and still not proactive enough"). Holds:
//   1. what is coming up, worked out by Home (days-ahead.ts): a heavy leg day, a hard leg-taxing class, one pattern;
//      (what is said unprompted is coach-decide.ts since 22 Dec 2026: test:coach-decide, test:coach-findings)
//   7. the coach's own instructions: who it is (§0) before the voice rules, two gears, make the call, what a tap means;
//      the second-pass editor shortens and never flattens;
//   8. the wiring: Home sends the days ahead, the column is in the migration and the retry list.
import { readFileSync, existsSync, readdirSync } from 'node:fs'
import { dayBriefOf, isLegTaxing, patternAheadOf, weekBestsOf, mondayOfDate } from '../src/lib/days-ahead'
import { voicePrompt } from '../supabase/functions/chat-gemini/voice-pass'
import { coachButtons } from '../src/lib/coach-says'
import { SAMPLES } from './coach-says-samples'
import type { ConcurrentActivity, WorkoutDay } from '../src/lib/types'

let ran = 0
let failures = 0
function check(name: string, ok: boolean, detail: unknown = '') {
  ran++
  if (ok) console.log(`ok: ${name}`)
  else { failures++; console.log(`FAIL: ${name}${detail !== '' ? ` (${JSON.stringify(detail)})` : ''}`) }
}
const strip = (f: string) => readFileSync(f, 'utf8').replace(/\/\*[\s\S]*?\*\//g, '').replace(/(^|[^:\\])\/\/.*$/gm, '$1')

const legDay: WorkoutDay = {
  day: 'Tuesday', focus: 'Lower Body Strength',
  exercises: [
    { name: 'Barbell Squats', sets: 4, reps: '5', rest: '180s', substitution: '', tier: 'tier_1_primary', suggested_load_kg: 85 } as never,
    { name: 'Leg Curl', sets: 3, reps: '10', rest: '60s', substitution: '', tier: 'tier_3_isolation', suggested_load_kg: 30 } as never,
  ],
}
const pushDay: WorkoutDay = {
  day: 'Wednesday', focus: 'Upper Push',
  exercises: [{ name: 'Barbell Bench Press', sets: 4, reps: '6', rest: '150s', substitution: '', tier: 'tier_1_primary', suggested_load_kg: 70 } as never],
}
const muayThai: ConcurrentActivity = { name: 'Muay Thai', intensity: 0.8, days: ['Monday', 'Tuesday'], movement_demands: ['striking', 'knee_dominant', 'conditioning'] }
const yoga: ConcurrentActivity = { name: 'Yoga', intensity: 0.3, days: ['Monday'], movement_demands: ['hip_hinge'] }
const easyRun: ConcurrentActivity = { name: 'Easy run', intensity: 0.5, days: ['Monday'], movement_demands: ['running'] }
const hardRun: ConcurrentActivity = { name: 'Track session', intensity: 0.8, days: ['Monday'], movement_demands: ['running'] }

console.log('1. What is coming up, worked out by Home')
const b = dayBriefOf(legDay, 'Tuesday', [muayThai, yoga])
check('a squat-led day is a heavy leg day, named with its lift and weight', b.session === 'Lower Body Strength' && b.lift === 'Barbell Squats' && b.weight === '85kg' && b.heavyLegs, b)
check('...and the hard class that day is listed, the gentle one is not', JSON.stringify(b.hardActivities) === '["Muay Thai"]', b.hardActivities)
check('a bench day is not a leg day', dayBriefOf(pushDay, 'Wednesday', []).heavyLegs === false)
check('a rest day has no session but still carries the class', (() => { const r = dayBriefOf(null, 'Monday', [muayThai]); return r.session === null && r.hardActivities[0] === 'Muay Thai' })())
check('combat counts as leg-taxing; an easy run does not; a hard run does; yoga does not', isLegTaxing(muayThai) && !isLegTaxing(easyRun) && isLegTaxing(hardRun) && !isLegTaxing(yoga))
check('the pattern: a stuck lift outranks too-hard, which outranks protein',
  patternAheadOf({ stuck: [{ name: 'Barbell Squats', weightKg: 80, reps: 5, sessions: 3 }], tooHard: 3, protein: { days: 3, avgG: 90 } })?.kind === 'stuck_lift'
  && patternAheadOf({ stuck: [], tooHard: 3, protein: { days: 3, avgG: 90 } })?.kind === 'too_hard'
  && patternAheadOf({ stuck: [], tooHard: null, protein: { days: 3, avgG: 90 } })?.kind === 'low_protein'
  && patternAheadOf({ stuck: [], tooHard: null, protein: null }) === null)

console.log('\n7. The coach\'s own instructions')
const gem = strip('supabase/functions/chat-gemini/index.ts')
const p0 = gem.indexOf('=== 0. WHO YOU ARE'); const p1 = gem.indexOf('=== 1. VOICE')
check('who it is comes first, before the voice rules', p0 > 0 && p1 > p0, { p0, p1 })
const who = gem.slice(p0, p1)
check('...sharp, upbeat, grounded; makes the call; real energy, earned', /sharp, upbeat, grounded/.test(who) && /MAKE THE CALL/.test(who) && /REAL ENERGY, EARNED/.test(who))
check('...two gears, the gym floor keyed to a part-done session', /GYM-FLOOR GEAR, when today's session is PART-DONE/.test(who) && /CHAT GEAR/.test(who))
check('...spots patterns and offers the fix', /SPOT THINGS AND SAY SO/.test(who))
const tapMap = who.slice(who.indexOf('WHEN THEY ANSWER ONE OF YOUR OWN MESSAGES'))
const named = [...tapMap.matchAll(/propose_[a-z_]+/g)].map(m => m[0])
const declared = new Set([...gem.matchAll(/name: "(propose_[a-z_]+)"/g)].map(m => m[1]))
// EVERY BUTTON THE COACH'S MESSAGES CARRY, read off the messages themselves (23 Dec 2026), so a new one cannot arrive with
// nobody having told the coach what it means. "Got it" and the training-time answers are the app's own.
const taps = [...new Set(SAMPLES.flatMap(s => coachButtons(s.f, { today: s.today }).chips))].filter(c => c !== 'Got it')
const mapped = (chip: string) => tapMap.includes(`"${chip.replace(/^Drop it to .+$/, 'Drop it to <weight>').replace(/^Swap .+ for something easier$/, 'Swap <lift> for something easier')}"`)
/** The plan's end is answered by the app itself, before the coach is asked (ChatAssistant). */
const APPS_OWN = coachButtons(SAMPLES.find(s => s.f.id === 'plan_done')!.f, { today: '2026-11-09' }).chips
check('every button a coach message carries is mapped, and the detector sees one that is not', taps.length >= 18 && taps.every(c => mapped(c) || APPS_OWN.includes(c)) && !mapped('Sing me a song'), taps.filter(c => !mapped(c)))
check('...and the two under a finished plan are taken by the app: yes opens the restart offer, no is let be', APPS_OWN.length === 2 && /moment === 'plan_done'[\s\S]{0,900}offerFromApp\('propose_plan_restart'/.test(strip('src/components/ChatAssistant.tsx')) && APPS_OWN[1] === 'Not yet' && /text !== 'Not yet' \? buildPlanRestartProposal/.test(strip('src/components/ChatAssistant.tsx')), APPS_OWN)
check('...each to a tool that exists', named.length >= 8 && named.every(n => declared.has(n)), named.filter(n => !declared.has(n)))
const vp = voicePrompt('A long draft reply about squats.', 'how do my squats look?', null)
check('the second-pass editor shortens and never flattens', /SHORTEN, NEVER TO FLATTEN/.test(vp) && /make the call/.test(vp))

console.log('\n8. The wiring')
check('Home sends the days ahead', /daysAhead: fresh\.ahead \?\? null/.test(strip('src/components/Dashboard.tsx')))
const mf = strip('src/lib/moment-facts.ts')
check('...as the days_ahead column, dropped and retried while the column is missing', /row\.days_ahead = facts\.daysAhead/.test(mf) && /LATER_COLUMNS = \[[^\]]*'days_ahead'/.test(mf))
const mig = readdirSync('supabase/migrations').find(f => /days_ahead/.test(f))
check('the migration adds the column', !!mig && /ADD COLUMN IF NOT EXISTS days_ahead jsonb/.test(readFileSync(`supabase/migrations/${mig}`, 'utf8')))
check('Home works the days ahead out from its own plan', /dayBriefOf\(todayWorkoutDay/.test(strip('src/lib/dashboard-data.ts')) && /dayBriefOf\(tomorrowWorkoutDay/.test(strip('src/lib/dashboard-data.ts')))
check('both new switches are on the Reminders screen', /id: 'load_clash'/.test(strip('src/lib/coach-reach-out.ts')) && /id: 'pattern_spotted'/.test(strip('src/lib/coach-reach-out.ts')) && existsSync('src/components/RemindersSection.tsx'))

console.log('\n9. The Saturday review says what moved (his "build the weekly review that says what moved", 25 Nov 2026)')
const SAT = '2026-11-28'
check('the Monday of a week, by the calendar', mondayOfDate(SAT) === '2026-11-23' && mondayOfDate('2026-11-23') === '2026-11-23' && mondayOfDate('2026-11-22') === '2026-11-16')
// LAST WEEK'S RECORD FIRST, so "this week only" binds: without it the Deadlifts best would be one of the two.
const prs = [
  { exerciseName: 'Deadlifts', metric: 'load' as const, value: 140, date: '2026-11-21' },
  { exerciseName: 'Barbell Squats', metric: 'load' as const, value: 85, setReps: 5, date: '2026-11-26' },
  { exerciseName: 'Pull-Ups', metric: 'reps' as const, value: 12, date: '2026-11-24' },
  { exerciseName: 'Barbell Bench Press', metric: 'load' as const, value: 72.5, date: '2026-11-25' },
]
const wk = weekBestsOf(prs, SAT)
check('this week\'s bests only, at most two, each said with its unit', wk?.monday === '2026-11-23' && wk.bests.length === 2
  && wk.bests[0].lift === 'Barbell Squats' && wk.bests[0].best === '85kg × 5' && wk.bests[1].best === '12 reps'
  && !wk.bests.some(b => b.lift === 'Deadlifts'), wk)
const satAhead = { asOf: SAT, days: {}, pattern: null, week: wk }
check('Home works the bests out from the records it lists', /week: weekBestsOf\(recentPRs, todayStr\)/.test(strip('src/lib/dashboard-data.ts')))

console.log(`\n${ran} checks ran`)
if (failures > 0) { console.log(`${failures} FAILED`); process.exit(1) }
console.log('The coach knows what is coming, says it like a person, and offers an easy out.')
