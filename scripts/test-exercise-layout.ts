// ---------------------------------------------------------------------------
// test:exercise-layout — THE EXERCISE TAB, design handoff 2c (10 Oct 2026).
//
// What the new layout says and does, run rather than read where it can be:
//  1. the running button's words — "Log set 3 · Bench 80 kg × 6" — for every
//     shape of set (loaded, per hand, bodyweight, a weight still to type);
//  2. the button reads the FIRST tick still to save, and the lift it is in;
//  3. the tick describes what it would save with the save path's own
//     fallbacks, so the button cannot promise one weight and log another;
//  4. the collapsed row: the chip is the plan's own load string, the dots
//     are today's working sets and nothing on a peek, and only "Accessory"
//     loses its label;
//  5. the day strip's dot for each of the week's states.
// ---------------------------------------------------------------------------
import { readFileSync } from 'fs'
import { join } from 'path'
import { nextSetLabel, readNextSet, needsWeight, needsReps, type NextSet } from '../src/lib/next-set-label'
import { stripDot } from '../src/components/exercise/WeekContextRow'
import { StatusCircle } from '../src/components/exercise/ExerciseLine'
import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'

const ROOT = join(import.meta.dirname, '..')
let failures = 0
let ran = 0
function check(name: string, ok: boolean, detail?: unknown) {
  ran++
  if (ok) console.log(`  ok: ${name}`)
  else { failures++; console.log(`  FAIL: ${name}${detail === undefined ? '' : ` — ${JSON.stringify(detail).slice(0, 300)}`}`) }
}
const code = (p: string) => readFileSync(join(ROOT, p), 'utf8').replace(/\{\/\*[\s\S]*?\*\/\}/g, '').replace(/\/\*[\s\S]*?\*\//g, '').replace(/(^|[^:])\/\/.*$/gm, '$1')
const set = (o: Partial<NextSet>): NextSet => ({ set: 'Set 3', name: 'Barbell Bench Press', weight: '80', unit: 'kg', reps: '6', weightBox: 'box', repsBox: 'rbox', ...o })

console.log('\n1. The words on the running button')
{
  const bench = nextSetLabel(set({}))
  check('a loaded set reads "Log set 3 · Bench 80 kg × 6", the brief\'s own example', bench === 'Log set 3 · Bench 80 kg × 6', bench)
  const ramp = nextSetLabel(set({ set: 'Warm-up 1', name: 'Barbell Squats', weight: '40', reps: '5' }))
  check('a build-up set says warm-up, not set', ramp === 'Log warm-up 1 · Squat 40 kg × 5', ramp)
  const dbs = nextSetLabel(set({ name: 'Dumbbell Bench Press', weight: '14', unit: 'kg per hand', reps: '10' }))
  check('a dumbbell pair keeps "per hand" — 14 kg alone reads as a total', dbs === 'Log set 3 · Dumbbell Bench Press 14 kg per hand × 10', dbs)
  const bw = nextSetLabel(set({ name: 'Pull-Ups', weight: 'BW', reps: '8' }))
  check('a bodyweight set says no load', bw === 'Log set 3 · Pull-Ups × 8', bw)
  const zero = nextSetLabel(set({ name: 'Prone Y-T Raises', weight: '0', reps: '8' }))
  check('...nor does a move whose box saves 0 ("0 kg" read like a missing number)', zero === 'Log set 3 · Prone Y-T Raises × 8', zero)
  const carry = nextSetLabel(set({ set: 'Set 1', name: 'Suitcase Carry', weight: '26', unit: 'kg (single side)', reps: '40', counts: 'meters' }))
  check('A CARRY SAYS METRES AND A HOLD SECONDS, never "× 40"', carry === 'Log set 1 · Suitcase Carry 26 kg (single side) · 40 metres' && nextSetLabel(set({ name: 'Copenhagen Plank', weight: 'BW', reps: '35', counts: 'seconds' })) === 'Log set 3 · Copenhagen Plank · 35 seconds' && nextSetLabel(set({ reps: '', counts: 'seconds' })) === 'Set 3 · Bench: type the seconds', carry)
  const real = nextSetLabel(set({ weight: '2.5' }))
  check('...while a small real weight is still said', real === 'Log set 3 · Bench 2.5 kg × 6', real)
  const blank = set({ weight: '' })
  check('no weight to take: the button asks for it rather than offering to log', needsWeight(blank) && nextSetLabel(blank) === 'Set 3 · Bench: type the weight', nextSetLabel(blank))
  check('...and a weight in hand needs no typing', !needsWeight(set({})))
  // NO REPS TO TAKE IS A TICK THAT REFUSES (whole-app QA walk, 7 Nov 2026): this used to read "Log set 3 · Bench
  // 80 kg" and the tick then answered "Enter reps to log this set". The button asks for the reps instead.
  const noReps = set({ reps: '' })
  check('no reps to take: the button asks for them rather than offering to log', needsReps(noReps) && nextSetLabel(noReps) === 'Set 3 · Bench: type the reps', nextSetLabel(noReps))
  check('...and reps in hand need no typing', !needsReps(set({})))
  const btn = code('src/components/exercise/NextSetButton.tsx')
  check('the button opens the reps box when the reps are missing, never pressing a tick that refuses',
    /if \(needsWeight\(next\) \|\| needsReps\(next\)\)[\s\S]{0,160}needsWeight\(next\) \? next\.weightBox : next\.repsBox[\s\S]{0,200}return\s*\}\s*tick\.click\(\)/.test(btn))
  const grid = code('src/components/exercise/SetGrid.tsx')
  check('the tick names its reps box, and the reps box carries that id',
    /data-next-reps-box=\{[^}]*`setgrid-reps-\$\{exerciseId\}-\$\{rowKey\(ref\)\}`/.test(grid) && /id=\{`setgrid-reps-\$\{exerciseId\}-\$\{k\}`\}/.test(grid))
}

console.log('\n2. With nothing logged, the button reads the FIRST set still to log, and its lift')
{
  // A stand-in for the list: two open rows, the first with a tick to save.
  const tick = (data: Record<string, string>, name: string) => ({
    dataset: data,
    closest: (sel: string) => sel === '[data-exercise-name]' ? { dataset: { exerciseName: name } } : null,
  })
  const first = tick({ nextSet: 'Set 2', nextWeight: '32.5', nextUnit: 'kg', nextReps: '11', nextWeightBox: 'b1' }, 'T-Bar Rows')
  const second = tick({ nextSet: 'Set 1', nextWeight: '30', nextUnit: 'kg', nextReps: '18', nextWeightBox: 'b2' }, 'Machine Shrug')
  const root = { querySelector: (sel: string) => sel === '[data-next-set]' ? first : null, querySelectorAll: () => [], all: [first, second] }
  const read = readNextSet(root as unknown as ParentNode)
  check('the first tick in the list is the one read', read?.set === 'Set 2' && read?.name === 'T-Bar Rows' && read?.weight === '32.5' && read?.weightBox === 'b1', read)
  check('no tick left to save: no button', readNextSet({ querySelector: () => null, querySelectorAll: () => [] } as unknown as ParentNode) === null)
  const noName = readNextSet({ querySelector: (sel: string) => sel === '[data-next-set]' ? ({ dataset: { nextSet: 'Set 1' }, closest: () => null }) : null, querySelectorAll: () => [] } as unknown as ParentNode)
  check('missing attributes fall back to nothing rather than to a number', noName?.weight === '' && noName?.reps === '' && noName?.unit === 'kg', noName)
}

console.log('\n2b. The button follows the last set logged, not the first gap (Marcus, 15 Nov 2026)')
{
  const t = (setTick: 'saved' | 'open', nextSet?: string) => ({ dataset: { setTick, ...(nextSet ? { nextSet } : {}) }, closest: () => ({ dataset: { exerciseName: 'Bench' } }) })
  const scope = (ticks: ReturnType<typeof t>[], now: unknown = null) => ({
    querySelector: (sel: string) => sel === '[data-exercise-now]' ? now : sel === '[data-next-set]' ? (ticks.find(x => x.dataset.nextSet) ?? null) : null,
    querySelectorAll: (sel: string) => sel === '[data-set-tick]' ? ticks : [],
  }) as unknown as ParentNode
  // Warm-up 1 skipped, warm-ups 2-3 and set 1 logged: the next is set 2, not warm-up 1.
  const skipped = [t('open', 'Warm-up 1'), t('saved'), t('saved'), t('saved'), t('open', 'Set 2'), t('open', 'Set 3')]
  check('a warm-up he skipped does not hold the button: it offers the set after his last one', readNextSet(scope(skipped))?.set === 'Set 2', readNextSet(scope(skipped)))
  // He skipped set 1 and logged set 2: the button goes on to set 3, after his LAST set, not back to the skipped one.
  const twoGaps = [t('open', 'Warm-up 1'), t('saved'), t('open', 'Set 1'), t('saved'), t('open', 'Set 3')]
  check('a set skipped between two he logged is passed over too: after the LAST one logged', readNextSet(scope(twoGaps))?.set === 'Set 3', readNextSet(scope(twoGaps)))
  check('nothing logged yet: the first open set', readNextSet(scope([t('open', 'Warm-up 1'), t('open', 'Set 1')]))?.set === 'Warm-up 1')
  check('everything after his last set done, one gap behind it: the gap', readNextSet(scope([t('open', 'Warm-up 1'), t('saved'), t('saved')]))?.set === 'Warm-up 1')
  // The exercise marked NOW wins, and the same rule runs inside it.
  const nowScope = scope([t('open', 'Warm-up 1'), t('saved'), t('open', 'Set 2')])
  check('inside the exercise marked NOW, the same rule', readNextSet(scope([t('open', 'Set 1')], nowScope))?.set === 'Set 2')
}

console.log('\n3. The tick says what it would save, by the save path\'s own fallbacks')
{
  const grid = code('src/components/exercise/SetGrid.tsx')
  const save = grid.slice(grid.indexOf('const handleSaveSet'), grid.indexOf('const handleSaveSet') + 6000)
  const tickAt = grid.indexOf('data-next-set=')
  const tick = tickAt >= 0 ? grid.slice(tickAt, tickAt + 900) : ''
  check('the tick carries the next-set facts', tickAt >= 0)
  check('the save path falls back to defaultWeightFor on a blank box', /input\.weight \|\| defaultWeightFor\(ref\)/.test(save))
  check('...and so does the tick\'s weight — one fallback, read twice', /data-next-weight=\{[^\n]*input\.weight \|\| defaultWeightFor\(ref\)/.test(tick), tick.slice(0, 300))
  // RE-ANCHORED 27 Nov 2026 (his "Copy the last set"): one rule, blankRepsFor, for the tick, the box and the save.
  check('the tick\'s reps take the box, then the one blank-reps rule — the save path\'s order',
    /data-next-reps=\{[^}]*input\.reps \|\| blankRepsFor\(ref\)/.test(tick) && /input\.reps \|\| blankRepsFor\(ref\)/.test(save))
  const unguarded = ['set', 'weight', 'unit', 'reps', 'weight-box'].filter(k => !new RegExp(`data-next-${k}=\\{!isSaved && !drop \\?`).test(tick))
  check('a saved row and a drop row describe nothing (a drop is offered from its parent) — every attribute guarded',
    unguarded.length === 0, unguarded)
  check('a calibration probe set still to type says so — the save path refuses a blank one',
    /probeNeedsWeight\(ref\)/.test(tick) && /probeNeedsWeight\(ref\)/.test(save))
  const btn = code('src/components/exercise/NextSetButton.tsx')
  check('the button presses that tick', /tick\.click\(\)/.test(btn))
  const typeAt = btn.indexOf('if (needsWeight(next) || needsReps(next)) {')
  const typeBranch = typeAt >= 0 ? btn.slice(typeAt, btn.indexOf('\n    }', typeAt)) : ''
  check('...unless the weight must be typed, when it opens the box instead — and presses nothing',
    /getElementById\(needsWeight\(next\) \? next\.weightBox : next\.repsBox\)/.test(typeBranch) && /focus\(\)/.test(typeBranch) && /return$/.test(typeBranch.trim()) && !/\.click\(/.test(typeBranch), typeBranch)
  check('it watches the list, so a typed box or a landed tick changes the words', /new MutationObserver\(read\)/.test(btn) && /attributeFilter/.test(btn))
  const today = code('src/components/exercise/TodayPanel.tsx')
  const btnAt = today.indexOf('<NextSetButton')
  check('the button shows only while the session runs', btnAt > 0 && /status === 'running' && \(\s*$/m.test(today.slice(btnAt - 200, btnAt)), today.slice(btnAt - 200, btnAt))
  check('...and reads the list it sits under', /data-today-exercises/.test(today) && /root=\{listEl\}/.test(today))
}

console.log('\n4. The collapsed row')
{
  const line = code('src/components/exercise/ExerciseLine.tsx')
  // RE-ANCHORED 12 Nov 2026 (his Exercise Week handoff): the load sits on the right of the name, drawn by the shared
  // LoadBadgeView from exerciseLoadBadge, which reads the plan's own string. Same two properties, asked where they live.
  const bar = code('src/components/exercise/ExerciseBar.tsx')
  const wk = code('src/lib/exercise-week.ts')
  check('the chip is the plan\'s own load string, which carries "per hand"', /exerciseLoadBadge\(ex,/.test(line) && /<LoadBadgeView badge=\{badge\} progressing=\{progressing\}/.test(line) && /splitLoadDisplay\(ex\.suggested_load \?\? `\$\{ex\.suggested_load_kg\}kg`\)/.test(wk))
  check('it is accent with an up-arrow only when the load progressed', /progressing && <ArrowUp/.test(bar) && /data-load-chip=\{progressing \? 'up' : 'hold'\}/.test(bar))
  // RE-ANCHORED 31 Oct 2026 (tab polish, Exercise 2a): the dots became ONE status circle that fills as working sets
  // land. The property is unchanged: today's count only, nothing on a peek, done-of-planned and nothing else.
  check('the status circle only when today passes a count — a peeked day draws none', /setsDone != null && <StatusCircle done=\{done\} sets=\{ex\.sets\} \/>/.test(line))
  // RUN, not read: drawn at 0, 2 and 3 of 3 working sets.
  const circle = (done: number) => renderToStaticMarkup(createElement(StatusCircle, { done, sets: 3 }))
  check('it fills to the sets done out of the sets planned, ticked only when all are in',
    /data-status="none"/.test(circle(0)) && /data-status="part"/.test(circle(2)) && /aria-label="2 of 3 sets logged"/.test(circle(2)) && /data-status="done"/.test(circle(3)) && /<svg/.test(circle(3)) && !/<svg/.test(circle(2)),
    [circle(2).slice(0, 120), circle(3).slice(0, 120)])
  // REVERSED 30 Oct 2026 ("less is more", her "Move things"): no 01 / 02 numbers; the list's order says it.
  check('no "01" row numbers', !/padStart\(2, '0'\)/.test(line.replace(/\/\/.*$|\/\*[\s\S]*?\*\//gm, '')))
  check('only "Accessory" loses its label', /if \(text === 'Accessory'\) return null/.test(line) && !/'(Main lift|Primer|Finisher)'\) return null/.test(line))
  const row = code('src/components/exercise/ExerciseRow.tsx')
  check('today\'s dots count WORKING sets, the same count as "Working n/N"', /setsDone=\{rampProgress\.workingDone\}/.test(row))
  check('progressing is the row\'s own progression note', /progressing=\{progressionNote\?\.didProgress\}/.test(row))
  const peek = code('src/components/exercise/ReadOnlyDayList.tsx')
  check('the peek passes no count', !/setsDone=/.test(peek))
}

console.log('\n5. The day strip\'s dots')
{
  const want: Record<string, string> = { done: 'done', partial: 'part', missed: 'missed', due: 'due', moved: 'away', rest: 'none', recovery: 'none' }
  const got = Object.fromEntries(Object.keys(want).map(s => [s, stripDot({ state: s as never })]))
  check('done fills, partial half, missed warns, due is plain, moved is away, rest has none',
    Object.entries(want).every(([s, d]) => got[s] === d), got)
  // 22 Dec 2026: today was ticked the moment he swapped it, with nothing done.
  const sw = (swapLogged: boolean, past = false) => stripDot({ state: 'swapped', swapLogged }, past)
  check('a swapped day fills once something is logged; before that it is due, and a past one is not a tick', sw(true) === 'done' && sw(true, true) === 'done' && sw(false) === 'due' && sw(false, true) === 'away', [sw(true), sw(false), sw(false, true)])
}

console.log(`\n${ran} checks ran.`)
if (failures > 0) { console.log(`${failures} check(s) failed`); process.exit(1) }
console.log('All passed.')
