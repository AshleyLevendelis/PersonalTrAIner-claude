// ---------------------------------------------------------------------------
// THE REST, IN WORDS AND RULES (22 Dec 2026, his "the message sits awkwardly in the middle of the screen until I dismiss
// it"). The real functions and the real component, rendered. Where it sits, what is on top and what moves is
// verify:rest-bar's, on the whole app.
// ---------------------------------------------------------------------------
import * as React from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { RestBar, REST_STEP_SECONDS, restCountingLine, restDoneSpoken, restDoneWords } from '../src/components/RestBar'
import { lastLiftLogged, liftNow, nextAfterSet, restNextOf, workIsDone, type RestNext, type SessionRow } from '../src/lib/session-next'
import { isRestOverrunExpired, REST_DONE_SEEN_MS, REST_OVERRUN_GRACE_MS } from '../src/hooks/useActiveSession'
import { ownRestKey, ownRestWorkoutId } from '../src/lib/own-workout'
import { readNextSet } from '../src/lib/next-set-label'

// tsx compiles components to React.createElement, which reads a global.
;(globalThis as unknown as { React: typeof React }).React = React

let failures = 0, ran = 0
const check = (name: string, ok: boolean, detail?: unknown) => {
  ran++
  if (ok) console.log(`  ok: ${name}`)
  else { failures++; console.error(`  FAIL: ${name}${detail !== undefined ? ` — ${JSON.stringify(detail)}` : ''}`) }
}
const same = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b)

console.log('\n1. What comes after a set')
{
  const r = (name: string, sets: number, logged: number[], more: Partial<SessionRow> = {}): SessionRow => ({ name, sets, logged, ...more })
  const day = [r('Hip Abduction', 2, [1, 2], { prep: true }), r('Squat', 3, [1]), r('Press', 3, []), r('Plank', 2, [])]
  check('mid-lift: the same lift\'s next set', same(nextAfterSet(day, 1, 2), { kind: 'set', name: 'Squat', set: 3 }), nextAfterSet(day, 1, 2))
  const squatDone = day.map(x => (x.name === 'Squat' ? { ...x, logged: [1, 2] } : x))
  check('a lift\'s last set: the next lift', same(nextAfterSet(squatDone, 1, 3), { kind: 'lift', name: 'Press', set: null }), nextAfterSet(squatDone, 1, 3))
  const end = [r('Squat', 3, [1, 2, 3]), r('Press', 3, [1, 2, 3]), r('Plank', 2, [1])]
  check('THE SESSION\'S LAST SET: nothing, so no rest', nextAfterSet(end, 2, 2) === null, nextAfterSet(end, 2, 2))
  check('...a warm-up drill skipped at the start does not count as something left', nextAfterSet([r('Band', 2, [], { prep: true }), ...end], 3, 2) === null)
  check('...a set he added by hand does', same(nextAfterSet([...end.slice(0, 2), { ...end[2], extra: [3] }], 2, 2), { kind: 'set', name: 'Plank', set: 3 }))
  const part = [r('Squat', 3, [1]), r('Press', 3, [1, 2])]
  check('the last set of a lift he jumped to: back to the one he left part-way, at its own next set', same(nextAfterSet(part, 1, 3), { kind: 'set', name: 'Squat', set: 2 }), nextAfterSet(part, 1, 3))
  check('a skipped set behind him: the one after his last, as the Log button', same(nextAfterSet([r('Squat', 4, [2])], 0, 3), { kind: 'set', name: 'Squat', set: 4 }))
  const pair = [r('Curl', 3, [1], { pair: 1 }), r('Pushdown', 3, [], { pair: 1 }), r('Plank', 2, [])]
  check('a superset round done: the partner\'s next set', same(nextAfterSet(pair, 1, 1), { kind: 'set', name: 'Curl', set: 2 }), nextAfterSet(pair, 1, 1))
  check('the work is done only when every working set is', workIsDone([r('Band', 2, [], { prep: true }), r('Squat', 1, [1])]) && !workIsDone([r('Squat', 2, [1])]) && !workIsDone([r('Band', 2, [], { prep: true })]))
  check('NOW is the lift logged last while it has sets left, not an earlier one part-done', liftNow(part, 1) === 1 && liftNow(part, -1) === 0 && liftNow([r('Squat', 1, [1])], 0) === undefined)
}

console.log('\n2. The lift logged last')
{
  const l = (exercise_name: string, completed_at: string) => ({ exercise_name, completed_at })
  check('by time, whatever order the rows come in', lastLiftLogged([l('Press', '2026-09-16T12:09:00Z'), l('Squat', '2026-09-16T12:01:00Z')]) === 'Press')
  check('two lifts at one time: not known', lastLiftLogged([l('Press', '2026-09-16T12:00:00Z'), l('Squat', '2026-09-16T12:00:00Z')]) === null && lastLiftLogged([]) === null)
}

console.log('\n3. The words')
{
  const set3: RestNext = { kind: 'set', name: 'Barbell Squats', set: 3 }
  check('done, large: "Rest done · Set 3"', restDoneWords(set3) === 'Rest done · Set 3')
  check('...a warm-up, the next lift, and nothing known', restDoneWords({ ...set3, kind: 'warmup' }) === 'Rest done · Warm-up 3' && restDoneWords({ kind: 'lift', name: 'Press', set: null }) === 'Rest done · Next lift' && restDoneWords(null) === 'Rest done')
  check('counting: what is next, by name', restCountingLine(set3) === 'Rest · set 3 next · Barbell Squats' && restCountingLine({ kind: 'lift', name: 'Press', set: null }) === 'Rest · next: Press' && restCountingLine(null) === 'Rest')
  check('spoken', restDoneSpoken(set3) === 'Rest done. Set 3. Barbell Squats.', restDoneSpoken(set3))
  const key = ownRestKey('own-mxym3p-1', 'lift-mx-2')
  check('HIS OWN WORKOUT\'S KEY IS NEVER WORDS, even in a rest kept from before', restNextOf({ restLabel: key, restTargetSetNumber: 2 }) === null && restNextOf({ restLabel: 'Barbell Squats', restTargetSetNumber: 3 })?.name === 'Barbell Squats')
  check('...and says which workout it belongs to', ownRestWorkoutId(key) === 'own-mxym3p-1' && ownRestWorkoutId('Barbell Squats') === null && ownRestWorkoutId(null) === null)
}

console.log('\n4. How long it stays')
{
  const now = Date.parse('2026-09-16T12:00:00Z'), ended = (msAgo: number) => new Date(now - msAgo).toISOString()
  check('about ten seconds of being looked at (8 to 15)', REST_DONE_SEEN_MS >= 8000 && REST_DONE_SEEN_MS <= 15000)
  check('nine seconds looked at: still there', !isRestOverrunExpired(ended(9000), now, 9000))
  check('ten seconds looked at: gone', isRestOverrunExpired(ended(20_000), now, 10_050))
  check('four minutes in a pocket, not yet looked at: still there', !isRestOverrunExpired(ended(4 * 60_000), now, 0))
  check('more than five minutes ago: gone, looked at or not', isRestOverrunExpired(ended(REST_OVERRUN_GRACE_MS + 1000), now, 0) && REST_OVERRUN_GRACE_MS === 300_000)
  check('a rest still counting never goes, however long it has been watched', !isRestOverrunExpired(ended(-1000), now, 60_000))
}

console.log('\n5. The box, drawn')
{
  const draw = (leftMs: number, shape: 'dock' | 'row' | 'card' | 'thin' = 'dock') => renderToStaticMarkup(
    <RestBar shape={shape} testId="t" leftMs={leftMs} totalMs={90_000} next={{ kind: 'set', name: 'Bench', set: 2 }} onAdjust={() => {}} onEnd={() => {}} onGo={() => {}} />)
  for (const shape of ['dock', 'row', 'card'] as const) {
    check(`${shape}: one step both ways, 15 seconds, and Skip`, REST_STEP_SECONDS === 15 && /15 seconds less/.test(draw(60_000, shape)) && /15 seconds more/.test(draw(60_000, shape)) && /Skip/.test(draw(60_000, shape)))
    check(`${shape}: −15 is off with 15 seconds or less to go`, /disabled=""[^>]*aria-label="Rest 15 seconds less"/.test(draw(15_000, shape)) && !/disabled=""/.test(draw(16_000, shape)))
    // The size at zero is the counting one's, because that content is still what gives the box its size.
    check(`${shape}: done, the counting content still holds the box, hidden and unread`, /aria-hidden="true"[^>]*class="[^"]*invisible/.test(draw(-5000, shape)) && /0:00/.test(draw(-5000, shape)))
    check(`${shape}: done, the whole box is one button, and a small x`, /data-testid="t-go"[^>]*class="[^"]*flex-1/.test(draw(0, shape)) && /Close the rest message/.test(draw(0, shape)) && !/data-testid="t-go"/.test(draw(1000, shape)))
  }
  const clock = (shape: 'dock' | 'row') => Number(/text-\[([\d.]+)rem\][^"]*"[^>]*data-testid="t-clock"/.exec(draw(60_000, shape))?.[1] ?? 0)
  // His 19 Nov 2026 "the rest timer isn't easy to see from a distance when your phone is down": floors, never shrunk back.
  check('the clock reads from a distance: 2.25rem on the bar, 2.5rem on the row', clock('dock') >= 2.25 && clock('row') >= 2.5, { dock: clock('dock'), row: clock('row') })
  check('the row\'s progress bar is thick enough at arm\'s length (8 px at least)', Number(/body-rest-bar h-([\d.]+) /.exec(draw(60_000, 'row'))?.[1] ?? 0) * 4 >= 8)
  check('...and it is part-filled part-way', /width:66\.6/.test(draw(60_000, 'row')) && /width:33\.3/.test(draw(60_000, 'dock')))
}

console.log('\n6. When the fixed button may become Finish')
{
  const tick = (nextSet: string, prep: boolean) => ({ querySelector: (s: string) => (s === '[data-next-set]' ? t : null), querySelectorAll: () => [] }) as unknown as ParentNode
  let t: unknown
  const read = (nextSet: string, prep: boolean) => { t = { dataset: { nextSet }, closest: (s: string) => (s === '[data-movement-prep]' ? (prep ? {} : null) : { dataset: { exerciseName: 'X' } }) }; return readNextSet(tick(nextSet, prep))?.working }
  check('an open working set keeps the Log button; a skipped warm-up or drill does not', read('Set 4', false) === true && read('Warm-up 1', false) === false && read('Set 1', true) === false)
}

console.log(`\n${ran} checks ran, ${failures} failed`)
if (failures > 0) process.exit(1)
