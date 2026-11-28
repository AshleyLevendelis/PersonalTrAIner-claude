// verify:peek-edits — ADVISE, THEN ALLOW, FIX 10 (28 Nov 2026): a day ahead, peeked from the strip, takes the same
// edits as today: move an exercise earlier or later, take one out, add one. Each lands on THAT day in ITS own plan
// week (?thursday=1: the plan began on a Thursday evening, so this week's Thursday onward is plan week 2), saved, and
// nothing else in the plan moves.
//
// PORT 9793.
// ---------------------------------------------------------------------------
import { startDriver } from './driver-kit.mjs'

const d = await startDriver({ port: 9793, page: 'real.html', name: 'peek-edits' })
const { ev, check, until, wait, go, shoot, finish, clickAt } = d

const has = sel => ev(`!!document.querySelector(${JSON.stringify(sel)})`)
const text = sel => ev(`document.querySelector(${JSON.stringify(sel)})?.innerText?.replace(/\\s+/g, ' ').trim() || ''`)
const click = sel => ev(`(() => { const n = document.querySelector(${JSON.stringify(sel)}); if (!n || n.disabled) return false; n.click(); return true })()`)
// The saved plan: every week's row for a weekday, as exercise names.
const saved = day => ev(`(window.__fakeDb?.mesocycle_weeks ?? []).map(r => ({ w: r.week_number, ex: ((Array.isArray(r.days) ? r.days : []).find(x => x.day === ${JSON.stringify(day)})?.exercises ?? []).map(e => e.name) })).sort((a, b) => a.w - b.w)`)
// Open the ⋮ of the peek's Nth exercise row and tap a menu item.
const menu = async (n, item) => {
  const opened = await clickAt(`document.querySelectorAll('[data-testid="peek-plan"] button[aria-label="Exercise options"]')[${n}]`)
  await wait(500)
  const there = await has(`[data-testid="${item}"]`)
  if (!there) return false
  await clickAt(`document.querySelector('[data-testid="${item}"]')`); await wait(600)
  return opened !== false
}

console.log('\nA DAY AHEAD TAKES THE SAME EDITS AS TODAY\n')
await go('&tour=off&thursday=1', '#/tab/exercise')
await until(() => ev(`document.querySelectorAll('[data-strip-date]').length`), n => n >= 7, 40)
const today = await ev(`document.querySelector('[data-strip-date]')?.getAttribute('data-strip-date')`)
const futures = await ev(`[...document.querySelectorAll('[data-strip-date]')].map(b => b.getAttribute('data-strip-date')).filter(x => x > ${JSON.stringify(today)})`)
let peeked = null
for (const date of futures ?? []) {
  await clickAt(`document.querySelector('[data-strip-date="${date}"]')`); await wait(900)
  if (/\b([4-9]|\d\d) exercises\b/.test(await text('[data-testid="peek-plan"]'))) { peeked = date; break }
}
check('0a. a later day with a session of four or more exercises is peeked', !!peeked, futures)
const day = peeked ? new Date(`${peeked}T12:00:00`).toLocaleDateString('en-GB', { weekday: 'long' }) : ''
const weekOf = rows => (rows ?? []).find(r => r.w === 2)?.ex ?? []
// The harness keeps no plan rows until the first save, so the first save is the baseline for the rest.
const othersOf = () => ev(`JSON.stringify((window.__fakeDb?.mesocycle_weeks ?? []).map(r => [r.week_number, (r.days ?? []).filter(x => x.day !== ${JSON.stringify(day)}).map(x => [x.day, x.exercises.map(e => e.name)])]).sort((a, b) => a[0] - b[0]))`)

// --- 1. move one later, then back -------------------------------------------------------------------------------
// The last two rows: plain exercises (a superset's halves only move together, so the top of a day is no test).
const rowsN = await ev(`document.querySelectorAll('[data-testid="peek-plan"] button[aria-label="Exercise options"]').length`)
check('1a. the ⋮ on its last exercise offers "Move earlier" and moving works', rowsN >= 4 && await menu(rowsN - 1, 'peek-move-up'))
const m1 = await until(async () => weekOf(await saved(day)), ex => ex.length >= 4, 30)
check('1b. the move is SAVED in plan week 2\'s row for that day', m1.length >= 4, await saved(day))
const savedWeeks = await ev(`(window.__fakeDb?.mesocycle_weeks ?? []).map(r => r.week_number)`)
check('1c. ...and in that row only, never week 1\'s', JSON.stringify(savedWeeks) === '[2]', savedWeeks)
const othersBefore = await othersOf()
const before = await saved(day)
const untouched = async () => JSON.stringify((await saved(day)).filter(r => r.w !== 2)) === JSON.stringify(before.filter(r => r.w !== 2))
const [a, b] = [m1.length - 2, m1.length - 1]
check('1d. "Move later" on that same exercise puts the two back', await menu(rowsN - 2, 'peek-move-down'))
const m2 = await until(async () => weekOf(await saved(day)), ex => ex[a] === m1[b] && ex[b] === m1[a], 30)
check('1e. ...they swap places in the saved row and nothing else in it moves', m2[a] === m1[b] && m2[b] === m1[a] && m2.length === m1.length && m2.slice(0, a).join('|') === m1.slice(0, a).join('|'), { m1, m2 })
check('1g. ...and the peek shows the order it was saved in', (await text('[data-testid="peek-plan"]')).indexOf(m2[a]) < (await text('[data-testid="peek-plan"]')).indexOf(m2[b]))
check('1f. the first row has no "Move earlier"', await (async () => {
  await clickAt(`document.querySelectorAll('[data-testid="peek-plan"] button[aria-label="Exercise options"]')[0]`); await wait(500)
  const r = !(await has('[data-testid="peek-move-up"]')) && await has('[data-testid="peek-move-down"]')
  await clickAt(`document.body`); await wait(400)
  return r
})())
await shoot('peek-edits-moved')

// --- 2. take one out ---------------------------------------------------------------------------------------------
const b2 = weekOf(await saved(day))
const victim = b2[b2.length - 1]
check('2a. "Take out of this session" opens the remove sheet, naming that day', await menu(b2.length - 1, 'peek-remove')
  && !!(await until(() => has('[data-testid="remove-exercise-sheet"]'), v => v, 20)) && (await text('[data-testid="remove-exercise-sheet"]')).includes(day))
check('2b. ...without today\'s reason chips (they change today, not that day)', !(await has('[data-testid="reason-skip"]')))
check('2c. "Drop it", then "Just today"', await click('[data-verb="drop"]') && (await wait(400), await click('[data-scope="today"]')))
const r2 = await until(async () => weekOf(await saved(day)), ex => !ex.includes(victim), 30)
check('2d. ...it is gone from week 2\'s saved row, the rest in order', JSON.stringify(r2) === JSON.stringify(b2.filter(n => n !== victim)), { b2, r2, victim })
check('2e. ...and no other week of that day moves', await untouched())
check('2f. the sheet closed', !(await has('[data-testid="remove-exercise-sheet"]')))

// --- 3. add one --------------------------------------------------------------------------------------------------
const b3 = weekOf(await saved(day))
check('3a. "Add an exercise" is under the peeked day', await has('[data-testid="peek-add-exercise"]'))
await click('[data-testid="peek-add-exercise"]')
check('3b. ...it opens the add sheet', !!(await until(() => has('[data-testid="add-exercise-sheet"]'), v => v, 20)))
const pick = await until(() => ev(`[...document.querySelectorAll('[data-add-candidate]')].find(b => !b.disabled)?.getAttribute('data-add-candidate') ?? null`), v => !!v, 30)
check('3c. a candidate is offered', !!pick)
await click(`[data-add-candidate=${JSON.stringify(pick)}]`)
await until(() => has('[data-scope="today"]'), v => v, 20)
check('3d. "Just today"', await click('[data-scope="today"]'))
const r3 = await until(async () => weekOf(await saved(day)), ex => ex.includes(pick), 30)
check('3e. ...it is in week 2\'s saved row for that day', r3.includes(pick) && r3.length === b3.length + 1, { b3, r3, pick })
check('3f. ...and no other week of that day moves', await untouched())
check('3g. the peek shows it', (await until(() => text('[data-testid="peek-plan"]'), t => t.includes(pick), 20)).includes(pick))
await shoot('peek-edits-added')

// --- 4. nothing on any OTHER day changed ---------------------------------------------------------------------------
const others = await othersOf()
check('4a. every other day of every week is as it was saved before', typeof othersBefore === 'string' && othersBefore.length > 10 && others === othersBefore)

// --- 5. swap from the peek: saved in THAT day's week too (the review, 28 Nov 2026) ----------------------------------
const b5 = weekOf(await saved(day))
const swapAt = b5.length - 1
await clickAt(`document.querySelectorAll('[data-testid="peek-plan"] button[aria-label="Exercise options"]')[${swapAt}]`); await wait(500)
await clickAt(`[...document.querySelectorAll('[role="menuitem"]')].find(n => /^Swap exercise$/.test(n.textContent.trim()))`); await wait(700)
check('5a. "Swap exercise" on the peek opens the swap', !!(await until(() => has('[data-testid="swap-dialog"]'), v => v, 20)))
if (await has('[data-testid="reason-skip"]')) { await click('[data-testid="reason-skip"]'); await wait(400) }
const nOpts = await until(() => ev(`document.querySelectorAll('[data-testid="swap-dialog"] [data-testid="swap-option"]').length`), v => v > 0, 20)
check('5a2. it offers replacements', nOpts > 0, nOpts)
await clickAt(`document.querySelector('[data-testid="swap-dialog"] [data-testid="swap-option"]')`); await wait(600)
await clickAt(`[...document.querySelectorAll('[data-testid="swap-dialog"] button')].find(b => /^Just today/.test(b.textContent.trim()))`)
const r5 = await until(async () => weekOf(await saved(day)), ex => !ex.includes(b5[swapAt]), 30)
const opt = r5.find(n => !b5.includes(n)) ?? null
check('5b. the swap is SAVED in week 2\'s row for that day, where he is looking', !!opt && r5.includes(opt) && !r5.includes(b5[swapAt]), { opt, b5, r5 })
const wk1Has = await ev(`(window.__fakeDb?.mesocycle_weeks ?? []).filter(r => r.week_number === 1).flatMap(r => (r.days ?? []).flatMap(x => x.exercises ?? [])).some(e => e.name === ${JSON.stringify(opt ?? '')})`)
check('5c. ...and never in week 1\'s', wk1Has === false)

// --- 6. sets on that day: saved in ITS week too (the review, SHOULD 9: the dose sheet on a next-plan-week day) --------
const b6 = (await saved(day)).find(r => r.w === 2)?.ex ?? []
const n6 = await ev(`document.querySelectorAll('[data-testid="peek-plan"] button[aria-label="Exercise options"]').length`)
await clickAt(`document.querySelectorAll('[data-testid="peek-plan"] button[aria-label="Exercise options"]')[${n6 - 1}]`); await wait(500)
await clickAt(`document.querySelector('[data-testid="peek-dose"]')`)
check('6a. "Change sets, reps or weight" on that day opens its sheet', !!(await until(() => has('[data-testid="dose-sheet"]'), v => v, 20)))
await click('[data-testid="dose-sets"] [data-step="up"]')
await click('[data-testid="dose-sheet"] [data-scope="today"]')
const slotIn = w => ev(`(() => { const r = (window.__fakeDb?.mesocycle_weeks ?? []).find(r => r.week_number === ${w}); const d = (r?.days ?? []).find(x => x.day === ${JSON.stringify(day)}); return d ? d.exercises.map(e => e.sets) : null })()`)
const sets6 = await until(() => slotIn(2), v => Array.isArray(v), 30)
check('6b. SAVED in week 2\'s row for that day', Array.isArray(sets6) && sets6.length === b6.length, sets6)
check('6c. ...and week 1\'s row for that day is not written', (await slotIn(1)) === null || JSON.stringify(await slotIn(1)) !== JSON.stringify(sets6))

check('9. no uncaught error on the page', (await ev('window.__err ?? null')) === null, await ev('window.__err ?? null'))
await finish('verify:peek-edits PASSED')
