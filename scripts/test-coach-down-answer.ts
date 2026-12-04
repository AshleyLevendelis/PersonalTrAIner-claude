// test:coach-down-answer — WHEN THE COACH IS DOWN, THE APP ANSWERS "WHAT SHOULD I DO TODAY?" FROM THE PLAN (his ruling
// 1 Dec 2026, "App answers it"). The matcher and the answer; verify:chat-errors §5 drives it in the real chat.
import { asksWhatToday, todayAnswer, COACH_DOWN_LINE, safetyAnswerWhenDown, urgentSymptomLine, CONDITIONAL_RED_FLAG } from '../src/lib/coach-down-answer'
import { RED_FLAG_ADVICE } from '../src/lib/edit-reason'
import { PELVIC_PREGNANCY_LINE } from '../src/lib/other-injury'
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

// THE LEAD'S MUST 6 (review of b1575ff): never from the plan when he mentions pain or a symptom (the retry keeps it
// for the coach's triage); food questions get no training answer; Home's today decides a paused, rested or swapped day.
check('"my knee hurts, what should I do today?" is not answered from the plan', !asksWhatToday('my knee hurts, what should I do today?') && !asksWhatToday('I feel dizzy, what should I train today?'))
check('"what should I eat today?" / "what\'s my meal plan today?" get no training answer', !asksWhatToday('what should I eat today?') && !asksWhatToday("what's my meal plan today?"))
// FAIL SAFE (the lead's re-review): everyday pain wording, any body part or discomfort, keeps the message for the coach.
for (const said of ["my back is killing me, what should I do today?", "my shoulder's playing up, what should I train today?", 'knee feels a bit off, what should I do today?', 'tight hamstrings, what should I do today?', 'what should I do today, got a twinge in my calf']) {
  check(`not answered from the plan: "${said}"`, !asksWhatToday(said))
}
check('...while the plain question still is', asksWhatToday('What should I do today?'))
check('a paused plan says so (from her due date: the postnatal check)', /paused/.test(todayAnswer(day, null, { state: 'paused' })) && /postnatal check/.test(todayAnswer(day, null, { state: 'paused', pausedForDueDate: true })))
check('a rest day he chose says so, not the plan\'s session', todayAnswer(day, null, { state: 'rest_chosen' }) === 'You made today a rest day.')
check('a session swapped for an activity names it', /swapped for Swimming/.test(todayAnswer(day, null, { state: 'swapped', swappedFor: 'Swimming' })))
{
  const { readFileSync } = await import('fs')
  const chat = readFileSync('src/components/ChatAssistant.tsx', 'utf8')
  check('...and gives no plan answer while Home\'s today has not loaded (no raw plan fallback)', /asksWhatToday\(userText\) && !trainingWeek\.loading && trainingWeek\.days\.some\(d => d\.date === activeSession\.date\)/.test(chat) && !/homeToday \? \(homeToday\.session \?\? null\) : \(todayPlan/.test(chat))
  check('the chat answers from Home\'s own today cell (trainingWeek)', /const homeToday = trainingWeek\.days\.find\(d => d\.date === activeSession\.date\)/.test(chat) && /state: homeToday!\.state/.test(chat))
}

console.log('\n3. A red flag when the coach is down: the app says the safety part, never only an error (testers S1, 4 Dec 2026)')
// The four paths the testers hit, verbatim in kind.
for (const said of ['I have chest tightness on the bike', 'chest pain during my run', 'I feel dizzy and short of breath', 'I passed out after squats', 'my heart is racing and won\'t slow down',
  // WORD ORDER FREE (the lead's review of db72d21): every one of these missed.
  'pain in my chest', 'my chest feels tight', 'chest is tight', 'tight chest', "I'm breathless", 'heavy feeling in my chest', 'my chest hurts on the treadmill']) {
  const a = safetyAnswerWhenDown(said)
  check(`urgent: "${said}" -> stop, 999, 111 or the GP`, a === urgentSymptomLine(false) && /Stop exercising now/.test(a ?? '') && /999/.test(a ?? '') && /NHS 111 or your GP/.test(a ?? ''), a)
}
const preg = safetyAnswerWhenDown('I have pelvic pain and some spotting', { pregnant: true })
check('pregnant, bleeding: urgent, with her midwife in place of 111, and the pelvic line', preg === `${urgentSymptomLine(true)} ${PELVIC_PREGNANCY_LINE}` && /midwife/.test(preg ?? '') && !/NHS 111/.test(preg ?? ''), preg)
const pelvic = safetyAnswerWhenDown('pelvic pain when I lunge', { pregnant: true })
check('pregnant, pelvic pain: the red-flag words as a condition, and the pelvic line', pelvic === `${CONDITIONAL_RED_FLAG} ${PELVIC_PREGNANCY_LINE}`, pelvic)
for (const said of ['stomach pain', 'my tummy hurts', 'cramping in my belly', 'I think I am having contractions']) {
  const a = safetyAnswerWhenDown(said, { pregnant: true })
  check(`pregnant, urgent: "${said}" -> her midwife today, never a physio`, a === urgentSymptomLine(true) && !/physio/.test(a ?? ''), a)
}
check('...while not pregnant, "stomach pain" is the conditional line', safetyAnswerWhenDown('stomach pain') === CONDITIONAL_RED_FLAG)
for (const said of ['chest press felt heavy today', 'heavy chest day today', 'tight chest muscles after bench', 'my chest day felt great']) {
  check(`a lift, not the body: "${said}" is not urgent`, safetyAnswerWhenDown(said) !== urgentSymptomLine(false), safetyAnswerWhenDown(said))
}
check('...the pelvic line only when pregnant', safetyAnswerWhenDown('pelvic pain when I lunge') === CONDITIONAL_RED_FLAG)
for (const said of ['my knee hurts when I squat', 'sharp pain in my shoulder', 'my lower back aches', 'pulled something in my calf', 'tingling in my fingers']) {
  check(`pain: "${said}" -> the red-flag words, as a condition`, safetyAnswerWhenDown(said) === CONDITIONAL_RED_FLAG, safetyAnswerWhenDown(said))
}
check("the condition says the red-flag words (a physio's call, the plan untouched) as a condition", /^If it's sharp, one-sided or getting worse/.test(CONDITIONAL_RED_FLAG) && ["a physio's call, not mine", "I've left your plan exactly as it is"].every(w => CONDITIONAL_RED_FLAG.includes(w) && RED_FLAG_ADVICE.includes(w)), CONDITIONAL_RED_FLAG)
for (const said of ['How heavy should I squat today?', 'What should I eat?', 'Can I swap bench press?', 'back to the plan please', 'my chest day felt great']) {
  check(`nothing to say about safety: "${said}"`, safetyAnswerWhenDown(said) === null, safetyAnswerWhenDown(said))
}
check('nothing here changes the plan or promises a diagnosis', [urgentSymptomLine(false), urgentSymptomLine(true), CONDITIONAL_RED_FLAG].every(t => !/I've (?:changed|eased|removed|added)|you have (?:a|an) /i.test(t.replace("I've left your plan exactly as it is", ''))))
{
  const { readFileSync } = await import('fs')
  const chat = readFileSync('src/components/ChatAssistant.tsx', 'utf8').replace(/^\s*\/\/.*$/gm, '')
  const at = chat.indexOf('safetyAnswerWhenDown(userText')
  const failBranch = chat.indexOf('setLastFailedInput(userText)', at)
  check('the chat asks it on the failure branch, before the error line, and keeps the retry', at > 0 && failBranch > at && failBranch - at < 400 && /responseText = safety \? `\$\{safety\}\\n\\n\$\{errorLine\}` : errorLine/.test(chat), { at, failBranch })
}

console.log(`\n${ran} checks ran`)
if (failures > 0) { console.log(`${failures} FAILED`); process.exit(1) }
console.log('When the coach is down, the app answers what today holds, from the plan.')
