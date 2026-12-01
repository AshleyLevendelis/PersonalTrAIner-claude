// test:coach-down-answer — WHEN THE COACH IS DOWN, THE APP ANSWERS "WHAT SHOULD I DO TODAY?" FROM THE PLAN (his ruling
// 1 Dec 2026, "App answers it"). The matcher and the answer; verify:chat-errors §5 drives it in the real chat.
import { asksWhatToday, todayAnswer, COACH_DOWN_LINE } from '../src/lib/coach-down-answer'
let failures = 0, ran = 0
const check = (name: string, ok: boolean, detail?: unknown) => { ran++; if (ok) console.log(`  ok: ${name}`); else { failures++; console.log(`  FAIL: ${name}${detail !== undefined ? ` — ${JSON.stringify(detail)}` : ''}`) } }

console.log('\n1. The question and its close variants, and nothing else')
const yes = ['What should I do today?', 'what should i do today', "What's my workout today?", "what's on today", 'What am I doing today?', "What's today's session?", 'today\'s workout?', 'What workout today?', 'What should I train today?', "What's my workout?", 'What do I do tonight?']
const no = ['How much protein should I eat today?', 'Can I skip today?', 'My knee hurts today', 'What should I eat?', 'Why is my bench so light?', 'I trained today', 'What should I do about my knee?']
check('every variant is recognised', yes.every(asksWhatToday), yes.filter(t => !asksWhatToday(t)))
check('...and other questions are not (they get the plain error, never an invented answer)', no.every(t => !asksWhatToday(t)), no.filter(asksWhatToday))

console.log('\n2. The answer: today from the plan, its name and exercises, warm-up moves left out, no advice')
const day = { focus: 'Full Body Strength', exercises: [{ name: 'Prone Y-T Raises', tier: 'tier_0_primer' }, { name: 'Deadlifts', tier: 'tier_1_primary' }, { name: 'Incline Dumbbell Press' }, { name: 'T-Bar Row Machine' }, { name: 'Step-Ups' }, { name: 'Face Pulls' }, { name: 'Landmine Rotation' }] }
const a = todayAnswer(day)
check('it names the session and its first four exercises, then how many more', a === 'Today is Full Body Strength: Deadlifts, Incline Dumbbell Press, T-Bar Row Machine, Step-Ups and 2 more. It\'s all on the Exercise tab.', a)
check('...never the warm-up move', !/Prone Y-T/.test(a), a)
check('two exercises read as a pair', todayAnswer({ focus: 'Arms', exercises: [{ name: 'Curls' }, { name: 'Dips' }] }) === "Today is Arms: Curls and Dips. It's all on the Exercise tab.", todayAnswer({ focus: 'Arms', exercises: [{ name: 'Curls' }, { name: 'Dips' }] }))
check('a rest day says so', todayAnswer(null) === 'Today is a rest day on your plan.', todayAnswer(null))
check('a planned walk names it', todayAnswer({ focus: 'Rest', exercises: [], plannedActivity: { activity: 'Active Recovery Walk', duration: 25 } }) === "Today is Active Recovery Walk, 25 min. It's on the Exercise tab.")
check('a session moved away says where', /moved to Thursday/.test(todayAnswer(day, 'Thursday')))
check('nothing here gives advice', [a, todayAnswer(null), COACH_DOWN_LINE].every(t => !/should|try to|make sure|focus on|aim for/i.test(t)))
check('the line says the coach is briefly unavailable and the plan still works', /can't be reached/.test(COACH_DOWN_LINE) && /plan and logging work/.test(COACH_DOWN_LINE))

console.log(`\n${ran} checks ran`)
if (failures > 0) { console.log(`${failures} FAILED`); process.exit(1) }
console.log('When the coach is down, the app answers what today holds, from the plan.')
