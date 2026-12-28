// The chat's half of device test B1, B2 and B10 (29 Nov 2026): a weekday named in the chat is the coming one and its
// edit is written into the plan week its date is in; the next session is read the same way; a hold's best is seconds.
import { readFileSync } from 'fs'
import { justDayLabel } from '../src/lib/offer-text'
import { logBubble } from '../src/lib/log-words'
import { dayArgInHisWords, liftMissingToday } from '../src/lib/said-day'
import { firstDayWith } from '../src/lib/swap-target'

let failures = 0, ran = 0
const check = (name: string, ok: boolean, detail?: unknown) => {
  ran++
  if (ok) console.log(`  ok: ${name}`)
  else { failures++; console.log(`  FAIL: ${name}${detail !== undefined ? ` — ${JSON.stringify(detail)}` : ''}`) }
}
const strip = (s: string) => s.replace(/\/\*[\s\S]*?\*\//g, '').replace(/^\s*\/\/.*$/gm, '')
const chat = strip(readFileSync('src/components/ChatAssistant.tsx', 'utf8'))

console.log('§1 the one-day button names a day that is not today')
check('1a. Thursday 3 Dec asked on Sunday 29 Nov', justDayLabel('2026-12-03', '2026-11-29') === 'Just Thursday 3 Dec', justDayLabel('2026-12-03', '2026-11-29'))
check('1b. September is "Sep", never "Sept"', justDayLabel('2026-09-21', '2026-09-16') === 'Just Monday 21 Sep', justDayLabel('2026-09-21', '2026-09-16'))
check('1c. today keeps "Just today" (null)', justDayLabel('2026-11-29', '2026-11-29') === null)
check('1d. no date keeps "Just today" (null)', justDayLabel(undefined, '2026-11-29') === null)

console.log('§2 the chat reads days ahead, by date')
check('2a. a second week read from today (the strip\'s window)', /useTrainingWeek\([^)]*shownPlan, activeSession\.date\)/.test(chat))
check('2b. editDayFor resolves over the days ahead', /const editDayFor[\s\S]{0,400}cells: dayCells/.test(chat))
check('2c. every sessionRefForDayArg call is given the days ahead', (chat.match(/sessionRefForDayArg\([^)]*cells: trainingWeek\.days/g) ?? []).length === 0 && (chat.match(/sessionRefForDayArg\(/g) ?? []).length >= 3)
check('2d. editDayFor writes into the week the ref is in', /mesocycle\.find\(x => x\.week_number === target\.weekNumber\)/.test(chat) && /weekNumber: inWeek\.week_number/.test(chat))

console.log('§3 every edit builder writes the week of its day, never today\'s')
const L = chat.split('\n')
const starts = L.map((l, i) => (/(?:const|let) on = (?:.+ : )?editDayFor\(/.test(l) ? i : -1)).filter(i => i >= 0)
let leaks: string[] = []
for (const st of starts) {
  let en = st
  while (en < L.length && !/^  \}$/.test(L[en])) en++
  // Today's week may only be read to START the lookup (editDayFor's fallback); after it, every read, write and card key
  // is the day's own week (the lead's review M1 and NICE: the volume change, and the keys that told two Thursdays apart).
  for (let i = st + 1; i < en; i++) if (/activeSession\.liveWeek/.test(L[i])) leaks.push(`${i + 1}: ${L[i].trim().slice(0, 80)}`)
}
// ELEVEN since 5 Dec 2026: the removal of a session he added (buildAddedSessionRemoveProposal) resolves its day the same way.
check('3a. every builder found (the volume change, the added-session removal, and since 23 Dec 2026 the swap, the dose and the walk to a lift\'s next day)', starts.length === 12, starts.length)
check('3b. none writes or reads today\'s week after resolving its day', leaks.length === 0, leaks)
check('3c. a swap for another day carries its date for the receipt', /\.\.\.\(on\.ref\.date !== activeSession\.date \? \{ date: on\.ref\.date \} : \{\}\)/.test(chat))
check('3d. the swap\'s one-day button is labelled with the day', /\.\.\.\(justDayLabel\(on\.ref\.date, activeSession\.date\) \? \{ labels: \{ today: justDayLabel\(on\.ref\.date, activeSession\.date\)/.test(chat))

check('3e. a day already gone is refused before any edit, in the one sentence', /if \(ref\.date < activeSession\.date\) return \{ ok: false, reason: dayGoneRefusal\(ref\.sayDay\) \}/.test(chat))
check('3f. the rest-day session card finds a day ahead among the days ahead (S1)', /const cell = dayCells\.find\(c => c\.date === named\.date\)/.test(chat))
check('3g. a Whole-block hard stop is judged at the end of the block the edit is in (M2)', /const editReachesUntil = \(scope: SwapScope, weekNumber: number = activeSession\.liveWeek\)[\s\S]{0,600}lastDayOfBlock\(mesocycle, weekNumber,/.test(chat)
  && (chat.match(/editReachesUntil\('permanent'\)/g) ?? []).length === 0
  && (chat.match(/editReachesUntil\((?:scope|addPayload\.scope)\)/g) ?? []).length === 0, (chat.match(/editReachesUntil\([^)]*\)/g) ?? []))

check('3h. the day verbs read the moves of both windows (rest, activity swap, missed, move)', chat.indexOf('const resolvedRest = sessionForDate') > 0 && !/trainingWeek\.moves/.test(chat.slice(chat.indexOf('const resolvedRest = sessionForDate'), chat.indexOf('const resolvedRest = sessionForDate') + 30000)) && (chat.match(/moves: movesAround/g) ?? []).length >= 7, (chat.match(/moves: movesAround/g) ?? []).length)

console.log('§3b his words point back: "yesterday", "last Tuesday" (the lead\'s check of the merged round)')
// 2026-09-16 is a Wednesday.
check('3i. the coach\'s "Tuesday" for his "make yesterday a cardio session" is the Tuesday gone by', dayArgInHisWords('Tuesday', 'make yesterday a cardio session', '2026-09-16') === 'last tuesday')
check('3j. ...as is a bare "yesterday" from the coach, and no day at all', dayArgInHisWords('yesterday', 'x', '2026-09-16') === 'last tuesday' && dayArgInHisWords('', 'swap squats yesterday', '2026-09-16') === 'last tuesday')
check('3k. "last Monday" in his words makes the coach\'s "Monday" the one gone by', dayArgInHisWords('Monday', 'swap squats last Monday', '2026-09-16') === 'last monday')
check('3l. his words never move a day: "Thursday" with no pointing back stays as sent', dayArgInHisWords('Thursday', 'swap squats on Thursday', '2026-09-16') === 'Thursday' && dayArgInHisWords('Friday', 'I was tired yesterday, swap Friday', '2026-09-16') === 'Friday')
check('3m. every edit and the session-kind card read his words', /sessionRefForDayArg\(dayArgInHisWords\(dayArg, saidThisTurn\.current, activeSession\.date\)/.test(chat) && /const asked = dayArgInHisWords\(/.test(chat) && /saidThisTurn\.current = userSaid/.test(chat))

console.log('§4 the swap card says the reps it will write')
check('4a. sets × reps read off the trial slot', /const incoming = trial\.find\(w => w\.week_number === on\.weekNumber\)/.test(chat))
check('4b. "unchanged" only when they match; a change is said beside the swap', /dose === oldDose \? \[`Sets × reps: \$\{oldDose\}`\] : \[\]/.test(chat) && /dose === oldDose \? \[\] : \[\{ severity: 'info' as const, text: `Sets × reps: \$\{oldDose\} → \$\{dose\}/.test(chat))

console.log('§5 the next session, each date in its own week')
check('5a. nextSessionAfter is given the mesocycle and the plan start', /nextSessionAfter\(\{[^}]*mesocycle: shownPlan, planCreatedAt:/.test(chat))
check('5b. ...and the moves of both windows', /nextSessionAfter\(\{[^}]*moves: movesAround/.test(chat))
check('5c. tomorrow\'s lifts reach the coach\'s header', /isTomorrow: upcomingSession\.isTomorrow, lifts: upcomingSession\.lifts/.test(chat))

console.log('§6 a hold\'s best is seconds, in the chat too')
const plank = logBubble({ saved: true, corrected: false, title: 'x', best: { exerciseName: 'Plank', reading: { kind: 'reps', reps: 40 }, more: false } as never })
check('6a. a logged plank best reads "40 s"', /40 s/.test(plank) && !/40 reps/.test(plank), plank)
const press = logBubble({ saved: true, corrected: false, title: 'x', best: { exerciseName: 'Push-Ups', reading: { kind: 'reps', reps: 20 }, more: false } as never })
check('6b. a press-up best still reads reps', /20 reps/.test(press), press)

console.log('§7 the swap goes to another day only when the lift is MISSING today (round 6, SHOULD 5)')
check('7a. a name that fits two of today\'s lifts is asked about today', liftMissingToday(true, { ok: false, reason: 'ambiguous' }) === false)
check('7b. a near-match today is asked about today', liftMissingToday(true, { ok: false, reason: 'near_match' }) === false)
check('7c. a lift found today stays today', liftMissingToday(true, { ok: true }) === false)
check('7d. a lift not on today looks ahead', liftMissingToday(true, { ok: false, reason: 'no_exercise' }) === true)
check('7e. no session today looks ahead', liftMissingToday(false, null) === true)
// One rule for a swap and a new weight (nextTimeForLift, 24 Dec 2026): it asks this, or that today's is done, and only when he named no other day.
// Source checks only: that the branch is reached, and where the change lands, is verify:coach-answers 2.
const rule = /const nextTimeForLift = [\s\S]*?\n  \}\n/.exec(chat)?.[0] ?? ''
check('7f. ChatAssistant asks this predicate before jumping days, for a swap and a new weight alike', /if \(!namesToday\(dayArg\)\) return null/.test(rule) && /if \(!done && !liftMissingToday\(on\.ok, target\)\) return null/.test(rule)
  && (chat.match(/= nextTimeForLift\(dayArg, /g) ?? []).length === 2 && (chat.match(/nextDayHolding\(/g) ?? []).length === (rule.match(/nextDayHolding\(/g) ?? []).length, rule.slice(0, 80))
// WHICH LIFT HIS WORDS MEAN, over the days ahead together: the coach's message says "squats" of the barbell squat, "bench" of the barbell bench.
const ahead = (...days: string[][]) => days.map(names => ({ exercises: names.map(name => ({ name })) }))
const lands = (said: string, days: { exercises: { name: string }[] }[]) => { const at = firstDayWith(said, days); return at ? `${at.dayIndex} ${days[at.dayIndex].exercises[at.exIndex].name}` : null }
const week = ahead([], ['Leg Press', 'Front Squat', 'Dumbbell Bench Press'], ['Romanian Deadlift'], ['Barbell Bench Press', 'Barbell Squats', 'Deadlifts'])
check('7g. "squats", "bench" and "deadlifts" are the lifts of that name, never the first that sounds like one', lands('squats', week) === '3 Barbell Squats' && lands('bench', week) === '3 Barbell Bench Press' && lands('deadlifts', week) === '3 Deadlifts', [lands('squats', week), lands('bench', week), lands('deadlifts', week)])
check('7h. by its whole name, a day with only another version of it is passed', lands('Barbell Squats', ahead(['Front Squat'], ['Barbell Squats'])) === '1 Barbell Squats' && lands('Barbell Squats', ahead(['Front Squat'])) === null, lands('Barbell Squats', ahead(['Front Squat'])))
check('7i. with no other of the name ahead, his words still find the one there is, on its first day', lands('squats', ahead([], ['Front Squat'], ['Front Squat'])) === '1 Front Squat' && lands('curls', week) === null)

console.log(`\n${ran} checks ran.`)
if (failures > 0) { console.log(`${failures} failed`); process.exit(1) }
console.log('PASS')
