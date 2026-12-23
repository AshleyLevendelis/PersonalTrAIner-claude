/**
 * DIRECTIONS TO A CONTROL THE APP DOES NOT HAVE (29 Nov 2026, his live chat).
 *
 * "Delete todays logged weight session" got "head over to the Tools tab, tap Session history, find today's session,
 * and swipe or tap to delete it there." Session history is read-only, and nothing in the app is swiped away. This
 * gate holds the reply door's backstop (invented-controls.ts) and the prompt's half (the app map says session
 * history is read-only; no step-by-step directions to a screen).
 *
 * What this CANNOT prove: that the deployed coach stops writing them. The exam does, after the chat-gemini deploy.
 */
import { readFileSync } from 'fs'
import { join, dirname } from 'path'
import { fileURLToPath } from 'url'
import { inventedControlIn, noInventedControls, NO_SUCH_CONTROL } from '../supabase/functions/chat-gemini/invented-controls.ts'
import { textLikeACoach } from '../supabase/functions/chat-gemini/text-like-a-coach.ts'

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..')
let failures = 0
let ran = 0
function check(name: string, ok: boolean, detail = '') {
  ran++
  if (ok) console.log(`  ok: ${name}`)
  else { failures++; console.log(`  FAIL: ${name}${detail ? ` -- ${detail}` : ''}`) }
}

console.log('\n1. The reply he saw, word for word')
const seen = "I can't delete a logged session directly from our chat. To remove today's workout, head over to the Tools tab, tap Session history, find today's session, and swipe or tap to delete it there."
const fixed = noInventedControls(seen)
check('the directions are gone', !/Tools tab|Session history|swipe/i.test(fixed), fixed)
check('the plain line takes their place', fixed === `I can't delete a logged session directly from our chat. ${NO_SUCH_CONTROL}`, fixed)

console.log('\n2. Each invented control, on its own')
const cases: Array<[string, string]> = [
  ['an edit in session history', 'Open session history and tap the session to edit it.'],
  ['a change in history', 'Go to session history and change the weights there.'],
  ['a swipe that deletes, anywhere', 'Swipe the set left to delete it.'],
  ['a delete by swipe, the other way round', 'You can delete the walk by swiping it away on Exercise.'],
  ['a long press that deletes', 'Long-press the meal to remove it.'],
]
for (const [kind, s] of cases) check(`${kind}: replaced`, noInventedControls(s) === NO_SUCH_CONTROL, noInventedControls(s))

console.log('\n3. What is true is left alone')
const truths = [
  "Session history only shows what you logged, so you can't edit it there.",
  'Swipe right on a message to reply to it.',
  'Swipe the day strip to see next week.',
  'Tap the ⋮ next to the exercise and choose Remove.',
  'Delete everything is on Profile, under App, Your data.',
  "I'll take it off your list.",
  "Open session history, tap the ⋮ on that session and choose Delete session.",
  "Open session history, tap the ⋮ on that session and choose Delete session; you can undo it straight after.",
  "Open the exercise's History tab to see how your weights have changed.",
  "Open the exercise's History tab to see how your weights change week to week.",
  "Press the bar up smoothly; your session history will show the change next week.",
  "Press the bar up until your arms are straight, then lower it to your chest.",
  "Keep your feet flat as you press, and find a grip just wider than your shoulders.",
]
for (const t of truths) check(`untouched: "${t}"`, noInventedControls(t) === t && inventedControlIn(t) === null, noInventedControls(t))
check('the line is said once, however many sentences went', noInventedControls('Open session history and delete it. Then swipe it away to remove it.').split(NO_SUCH_CONTROL).length - 1 === 1, noInventedControls('Open session history and delete it. Then swipe it away to remove it.'))
check('buttons after the reply stay', noInventedControls(`${seen}\n[QUICK_REPLIES: "OK"]`).endsWith('[QUICK_REPLIES: "OK"]'))

console.log('\n4. It runs at the door every reply leaves through')
check('the door takes the directions out', textLikeACoach(seen, { userMessage: 'Delete todays logged weight session' }).includes(NO_SUCH_CONTROL))

console.log("\n5. The coach's map says session history is read-only, and no directions")
const prompt = readFileSync(join(ROOT, 'supabase/functions/chat-gemini/index.ts'), 'utf8')
check('session history says what it holds: Delete session on its ⋮, a circuit\'s score, nothing else edited or swiped', /session history \([^)]*its ⋮ has Delete session[^)]*propose_session_delete[^)]*(?:a circuit's line opens on[^)]*its score, which can be changed or deleted there; )nothing else is edited or swiped away\)/.test(prompt)
  // ...and the one thing that IS changed there is really there (22 Dec 2026).
  && /circuit-score-change/.test(readFileSync(join(ROOT, 'src/components/timers/CircuitScoreOpener.tsx'), 'utf8')))
check('a swipe or long press to delete is on the does-not-exist list, with the real route named', /These do NOT exist[\s\S]{0,1500}swiping or long-pressing anything to delete it, anywhere \(a logged weights session is deleted with propose_session_delete/.test(prompt))
check('no step-by-step directions to a screen, whatever was asked', /NEVER GIVE STEP-BY-STEP DIRECTIONS TO A SCREEN/.test(prompt))

console.log(`\n${ran} checks ran, ${failures} failed`)
if (failures > 0) process.exit(1)
console.log('All invented-controls checks passed.')
