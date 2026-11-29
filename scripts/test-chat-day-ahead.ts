// The chat's half of device test B1, B2 and B10 (29 Nov 2026): a weekday named in the chat is the coming one and its
// edit is written into the plan week its date is in; the next session is read the same way; a hold's best is seconds.
import { readFileSync } from 'fs'
import { justDayLabel } from '../src/lib/offer-text'
import { logBubble } from '../src/lib/log-words'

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
check('2a. a second week read from today (the strip\'s window)', /useTrainingWeek\([^)]*mesocycle, activeSession\.date\)/.test(chat))
check('2b. editDayFor resolves over the days ahead', /const editDayFor[\s\S]{0,400}cells: dayCells/.test(chat))
check('2c. every sessionRefForDayArg call is given the days ahead', (chat.match(/sessionRefForDayArg\([^)]*cells: trainingWeek\.days/g) ?? []).length === 0 && (chat.match(/sessionRefForDayArg\(/g) ?? []).length >= 3)
check('2d. editDayFor writes into the week the ref is in', /mesocycle\.find\(x => x\.week_number === target\.weekNumber\)/.test(chat) && /weekNumber: inWeek\.week_number/.test(chat))

console.log('§3 every edit builder writes the week of its day, never today\'s')
const L = chat.split('\n')
const starts = L.map((l, i) => (l.includes('const on = editDayFor(') && !l.includes('editDayFor(dayName, liveWeek)') ? i : -1)).filter(i => i >= 0)
let leaks: string[] = []
for (const st of starts) {
  let en = st
  while (en < L.length && !/^  \}$/.test(L[en])) en++
  for (let i = st + 1; i < en; i++) if (/weekNumber: activeSession\.liveWeek|currentWeekNumber: activeSession\.liveWeek|week_number === activeSession\.liveWeek/.test(L[i])) leaks.push(`${i + 1}: ${L[i].trim().slice(0, 80)}`)
}
check('3a. nine builders found', starts.length === 9, starts.length)
check('3b. none writes or reads today\'s week after resolving its day', leaks.length === 0, leaks)
check('3c. a swap for another day carries its date for the receipt', /\.\.\.\(on\.ref\.date !== activeSession\.date \? \{ date: on\.ref\.date \} : \{\}\)/.test(chat))
check('3d. the swap\'s one-day button is labelled with the day', /\.\.\.\(justDayLabel\(on\.ref\.date, activeSession\.date\) \? \{ labels: \{ today: justDayLabel\(on\.ref\.date, activeSession\.date\)/.test(chat))

console.log('§4 the swap card says the reps it will write')
check('4a. sets × reps read off the trial slot', /const incoming = trial\.find\(w => w\.week_number === on\.weekNumber\)/.test(chat))
check('4b. "unchanged" only when they match; a change is said beside the swap', /dose === oldDose \? \[`Sets × reps: \$\{oldDose\}`\] : \[\]/.test(chat) && /dose === oldDose \? \[\] : \[\{ severity: 'info' as const, text: `Sets × reps: \$\{oldDose\} → \$\{dose\}/.test(chat))

console.log('§5 the next session, each date in its own week')
check('5a. nextSessionAfter is given the mesocycle and the plan start', /nextSessionAfter\(\{[^}]*mesocycle, planCreatedAt:/.test(chat))
check('5b. ...and the moves of both windows', /nextSessionAfter\(\{[^}]*moves: movesAround/.test(chat))
check('5c. tomorrow\'s lifts reach the coach\'s header', /isTomorrow: upcomingSession\.isTomorrow, lifts: upcomingSession\.lifts/.test(chat))

console.log('§6 a hold\'s best is seconds, in the chat too')
const plank = logBubble({ saved: true, corrected: false, title: 'x', best: { exerciseName: 'Plank', reading: { kind: 'reps', reps: 40 }, more: false } as never })
check('6a. a logged plank best reads "40 s"', /40 s/.test(plank) && !/40 reps/.test(plank), plank)
const press = logBubble({ saved: true, corrected: false, title: 'x', best: { exerciseName: 'Push-Ups', reading: { kind: 'reps', reps: 20 }, more: false } as never })
check('6b. a press-up best still reads reps', /20 reps/.test(press), press)
check('6c. both of the chat\'s PR lines go through bestFor', (chat.match(/bestFor\((?:pr|recentPR)\.exerciseName, bestReadingOf/g) ?? []).length === 2)

console.log(`\n${ran} checks ran.`)
if (failures > 0) { console.log(`${failures} failed`); process.exit(1) }
console.log('PASS')
