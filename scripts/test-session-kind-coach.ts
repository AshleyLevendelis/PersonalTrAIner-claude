// ---------------------------------------------------------------------------
// A DIFFERENT KIND OF SESSION, THE COACH'S HALF OF FIX 8 (docs/plans/advise-then-allow.md, 28 Nov 2026, Builder E).
// The screen adds a block after a started session and takes it off while none of it is logged; the coach's confirm and
// Undo now do the same: (1) the Undo passes the names logged, so an added block can come off by chat; (2) a card built
// to REPLACE the day, tapped after sets were logged, never redraws the started session and says the better option;
// (3) the receipt says a block was added, not "Today swapped"; (4) the prompt says a started session takes a block.
// Calls the coach's own executors on a seeded plan; every check runs every time.
// ---------------------------------------------------------------------------
import { readFileSync } from 'fs'
import { generateMesocycle, resetRandomSource, setRandomSource } from '../src/lib/exercise-plan'
import { seededRngFromKey } from '../src/lib/seeded-random'
import { planSessionKindToday, kindTodayOf } from '../src/lib/session-kind'
import { executeSessionKindToday, undoSessionKindTodayWrite } from '../src/lib/pending-action-executor'
import type { UserProfile, MesocycleWeek } from '../src/lib/types'

let failures = 0, ran = 0
const check = (label: string, ok: boolean, extra?: unknown) => {
  ran++
  if (ok) console.log(`  ok: ${label}`)
  else { failures++; console.error(`  FAIL: ${label}${extra !== undefined ? ` — ${JSON.stringify(extra).slice(0, 400)}` : ''}`) }
}
const J = (x: unknown) => JSON.stringify(x)
const P = {
  age: 30, gender: 'female', height_cm: 168, weight_kg: 65, activity_level: 'moderate', fitness_goal: 'hypertrophy',
  preferred_time: 'morning', bmr: 1500, tdee: 2200, equipment_access: 'full_gym', injuries: [], training_style: 'hybrid',
  training_experience: 'intermediate', session_duration_preference: '45-60', workout_split_preference: 'ai_recommendation',
  training_days: ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'].map((day, i) => ({ day, available: [0, 2, 4].includes(i) })),
  weekly_schedule: {}, dietary_preferences: [], concurrent_activities: [], exercise_exclusions: [],
  macro_calculation_mode: 'STANDARD_STATIC', coaching_persona: 'supportive', recovery_capacity: 'moderate', conditioning_preference: 'tolerate',
} as unknown as UserProfile
const quiet = console.log
console.log = () => {}
setRandomSource(seededRngFromKey('kind-full'))
let M: MesocycleWeek[]
try { M = generateMesocycle(P) } finally { resetRandomSource(); console.log = quiet }
const live = M.find(w => w.week_number === 2)!.days.find(d => d.day === 'Monday')!

console.log('\n1. A block added after a started session: confirm, receipt, Undo by name')
const add = await planSessionKindToday({ mesocycle: M, profile: P, weekNumber: 2, dayName: 'Monday', kind: 'cardio', moves: [], exclusions: [], loggedSets: 2 })
const off = add.ok ? add.offer : null
check('the plan offers an added block (fixture binds)', !!off?.added, add)
const payload = { weekNumber: 2, dayName: 'Monday', offer: off! }
const done = off ? await executeSessionKindToday(P, M, payload, 2) : null
check('confirm with sets logged writes the added block', !!done && done.receipt.failed.length === 0 && !!kindTodayOf(done.mesocycle.find(w => w.week_number === 2)!.days.find(d => d.day === 'Monday'))?.addedAfter, done?.receipt)
check('...the receipt says a block was added after the session', /^Monday: Cardio block added after the session, \d+ exercises, about \d+ min$/.test(done?.receipt.landed[0] ?? ''), done?.receipt.landed)
const after = done?.mesocycle ?? M
const startedNames = live.exercises.slice(0, 2).map(e => e.name)
const undo = await undoSessionKindTodayWrite('', after, 2, 'Monday', 2, startedNames)
check('Undo with only the STARTED lifts logged takes the block off', undo.ok && J(undo.mesocycle.find(w => w.week_number === 2)!.days.find(d => d.day === 'Monday')!.exercises) === J(live.exercises), undo)
const undoBlock = await undoSessionKindTodayWrite('', after, 2, 'Monday', 3, [...startedNames, off?.session[0]?.name ?? ''])
check('...and with a set of the BLOCK logged, it stays, said', !undoBlock.ok && /You've logged sets in the cardio block, so it stays\./.test(undoBlock.ok ? '' : undoBlock.refusal), undoBlock)

console.log('\n2. A card that REPLACES the day, tapped after the session started')
const rep = await planSessionKindToday({ mesocycle: M, profile: P, weekNumber: 2, dayName: 'Monday', kind: 'cardio', moves: [], exclusions: [], loggedSets: 0 })
const roff = rep.ok ? rep.offer : null
check('the plan offers a replacement with nothing logged (fixture binds)', !!roff && !roff.added, rep)
const stale = roff ? await executeSessionKindToday(P, M, { weekNumber: 2, dayName: 'Monday', offer: roff }, 3) : null
check('confirm after sets were logged writes NOTHING', !!stale && stale.mesocycle === M && stale.receipt.landed.length === 0, stale?.receipt)
check('...and says why, with the better option', /^You've started that session since I offered this, so I've left it as it is\. Ask me again and I'll add the cardio work as a block after it\.$/.test(stale?.receipt.failed[0]?.error ?? ''), stale?.receipt)
const fresh = roff ? await executeSessionKindToday(P, M, { weekNumber: 2, dayName: 'Monday', offer: roff }, 0) : null
check('...the same card with nothing logged still replaces the day, as before', !!fresh && fresh.receipt.failed.length === 0 && /^Monday: Cardio session, /.test(fresh.receipt.landed[0] ?? ''), fresh?.receipt)

console.log('\n3. The chat wires it, and the coach is told')
const strip = (s: string) => s.replace(/\/\*[\s\S]*?\*\//g, '').replace(/(^|[^:])\/\/.*$/gm, '$1')
const chat = strip(readFileSync('src/components/ChatAssistant.tsx', 'utf8'))
check('the Undo passes the names of the exercises logged', /undoSessionKindTodayWrite\([^)]*working\.length, \[\.\.\.new Set\(working\.map\(l => l\.exercise_name\)\)\], row\.pre_image/.test(chat))
check('the confirm passes the working sets logged now', /executeSessionKindToday\(poolProfile, mesocycle, payload, forToday \? activeSession\.logs\.filter\(l => !l\.is_warmup && !l\.circuit\)\.length : 0\)/.test(chat))
check('the receipt title says "Block added" for a block', /payload\.offer\.added \? SESSION_KIND_BLOCK_ADDED/.test(chat) && /SESSION_KIND_BLOCK_ADDED = 'Block added'/.test(readFileSync('src/lib/coach-voice.ts', 'utf8')))
const srv = readFileSync('supabase/functions/chat-gemini/index.ts', 'utf8')
check('the prompt no longer says the app refuses once a set is logged', !/Once a working set is logged today the app refuses/.test(srv))
check('...it says a started session takes a block after it', /the app adds a block of the new kind AFTER the started session/.test(srv))

console.log('\n4. A later day this week (fix 8 (5)): its own plan week, nothing of today\'s logged sets')
check('the card reads the later day off its own week-strip cell and plan week', /const ref = sessionRefFromCell\(cell, cell\.planWeek\)/.test(chat) && /if \(!cell \|\| cell\.planWeek == null\) return \{ refusal:/.test(chat))
check('...a day already gone is refused in words (the one sentence every chat edit uses)', /if \(named\.date < activeSession\.date\) return \{ refusal: dayGoneRefusal\(named\.sayDay\) \}/.test(chat) && /has been and gone, so its plan stays as it is/.test(chat))
check('confirm counts today\'s sets only for a card about today', /const forToday = !payload\.date \|\| payload\.date === activeSession\.date/.test(chat) && /forToday \? activeSession\.logs\.filter\(l => !l\.is_warmup && !l\.circuit\)\.length : 0/.test(chat))
check('...and so does its Undo', /const working = !payload\.date \|\| payload\.date === activeSession\.date \? activeSession\.logs\.filter/.test(chat))
check('"tomorrow" on the week\'s last day is read from the days ahead, never "been and gone" (device test B1)', /sessionRefForDayArg\(asked, \{ todayDate: activeSession\.date, cells: dayCells/.test(chat) && !/Tomorrow starts a new week/.test(chat))
check('a chip tap carries the ask behind it only while the ask is fresh (30 minutes)', /if \(askAt\.m\.created_at && Date\.now\(\) - new Date\(askAt\.m\.created_at\)\.getTime\(\) > 30 \* 60_000\) return said/.test(chat))
console.log(`\n${ran} checks ran.`)
if (failures > 0) { console.error(`${failures} check(s) failed`); process.exit(1) }
console.log('The coach adds a block to a started session, never redraws it, and can take the block off.')
