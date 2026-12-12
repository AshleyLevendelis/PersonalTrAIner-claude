// verify:dose-change — ADVISE, THEN ALLOW, ITEM 12 (28 Nov 2026): an exercise's sets and reps can be changed from its
// ⋮, today or for the block, on today's card and on a day ahead. What the new numbers cost is said under them before
// the tap; the change is SAVED, the card shows it, and an Undo line says what changed.
//
// PORT 9794.
// ---------------------------------------------------------------------------
import { startDriver } from './driver-kit.mjs'

const d = await startDriver({ port: 9794, page: 'real.html', name: 'dose-change' })
const { ev, check, until, wait, go, shoot, finish, clickAt } = d

const has = sel => ev(`!!document.querySelector(${JSON.stringify(sel)})`)
const text = sel => ev(`document.querySelector(${JSON.stringify(sel)})?.innerText?.replace(/\\s+/g, ' ').trim() || ''`)
const texts = sel => ev(`[...document.querySelectorAll(${JSON.stringify(sel)})].map(n => n.innerText.replace(/\\s+/g, ' ').trim())`)
const click = sel => ev(`(() => { const n = document.querySelector(${JSON.stringify(sel)}); if (!n || n.disabled) return false; n.click(); return true })()`)
const value = id => ev(`Number(document.querySelector('[data-testid="${id}"] [data-value]')?.textContent)`)
// Every saved row's slot for one exercise on one weekday: [week, sets, reps].
const savedSlots = (day, name) => ev(`(window.__fakeDb?.mesocycle_weeks ?? []).map(r => { const e = ((r.days ?? []).find(x => x.day === ${JSON.stringify(day)})?.exercises ?? []).find(e => e.name === ${JSON.stringify(name)}); return e ? [r.week_number, e.sets, e.reps] : null }).filter(Boolean).sort((a, b) => a[0] - b[0])`)
// Any weekday: the harness has its own fixed "today", never the machine's.
const savedAnyDay = name => ev(`(window.__fakeDb?.mesocycle_weeks ?? []).flatMap(r => (r.days ?? []).flatMap(x => (x.exercises ?? []).filter(e => e.name === ${JSON.stringify(name)}).map(e => [r.week_number, x.day, e.sets, e.reps])))`)

console.log('\nCHANGE SETS OR REPS, TODAY\n')
await go('&tour=off', '#/tab/exercise')
const names = await until(() => ev(`[...document.querySelectorAll('[data-exercise-name]')].map(n => n.getAttribute('data-exercise-name'))`), o => Array.isArray(o) && o.length >= 4, 40)
// A working exercise below the warm-up move: the third row.
const victim = names?.[2]
const openMenu = async name => {
  const sel = `[data-exercise-name=${JSON.stringify(name)}]`
  if (!(await has(`${sel} button[aria-label="Exercise options"]`))) { await clickAt(`document.querySelector('${sel} [role="button"], ${sel} .cursor-pointer')`); await wait(700) }
  await clickAt(`document.querySelector('${sel} button[aria-label="Exercise options"]')`); await wait(500)
  return has('[data-testid="dose-exercise"]')
}
check('1a. today\'s ⋮ offers "Change sets, reps or weight"', !!victim && await openMenu(victim), victim)
await clickAt(`document.querySelector('[data-testid="dose-exercise"]')`)
check('1b. ...it opens the sheet, naming the exercise and its numbers now', !!(await until(() => has('[data-testid="dose-sheet"]'), v => v, 20)) && (await text('[data-testid="dose-sheet"]')).includes(`Change ${victim}`) && /now \d+ × /.test(await text('[data-testid="dose-sheet"]')))
const sets0 = await value('dose-sets')
check('1c. the buttons wait until a number moves', (await ev(`[...document.querySelectorAll('[data-testid="dose-sheet"] [data-scope]')].every(b => b.disabled)`)) === true)
// Up to the most sets: the advice appears before the tap, and never stops it.
for (let i = 0; i < 12; i++) await click('[data-testid="dose-sets"] [data-step="up"]')
const setsMax = await value('dose-sets')
check('1d. sets go up to 10 and no further', setsMax === 10, setsMax)
const adv = await until(() => texts('[data-testid="dose-advice"]'), v => Array.isArray(v) && v.length > 0, 10)
check('1e. ...and what that costs is said under the numbers, before any tap', (adv ?? []).some(a => /^10 sets is more than the \d+ your plan gives/.test(a)), adv)
await shoot('dose-change-advice')
check('1f. "Just today" is still there to tap (advice, not a block)', await click('[data-testid="dose-sheet"] [data-scope="today"]'))
await until(() => has('[data-testid="dose-sheet"]'), v => v === false, 20)
const saved1 = await until(() => savedAnyDay(victim), v => Array.isArray(v) && v.some(x => x[2] === 10), 30)
check('1g. SAVED: one week\'s row holds it at 10 sets, and no other week was written at 10', (saved1 ?? []).filter(x => x[2] === 10).length === 1 && new Set((saved1 ?? []).map(x => x[0])).size === 1, saved1)
check('1h. the Undo line says what changed', /Changed .+ to 10 × /.test(await ev(`document.body.innerText`)))
await shoot('dose-change-today')
check('1i. the sheet opened again reads the saved numbers', await openMenu(victim) && (await clickAt(`document.querySelector('[data-testid="dose-exercise"]')`), await until(() => value('dose-sets'), v => v === 10, 20)) === 10)
await ev(`document.querySelector('[data-testid="dose-sheet"] button[aria-label="Close"], [data-testid="dose-sheet"] [data-slot="dialog-close"]')?.click()`); await wait(500)
if (await has('[data-testid="dose-sheet"]')) { await ev(`document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }))`); await wait(500) }
check('1j. ...it started from what it had (not from 10)', sets0 > 0 && sets0 < 10, sets0)

console.log('\nCHANGE REPS ON A DAY AHEAD, FOR THE BLOCK\n')
await go('&tour=off&load=2', '#/tab/exercise')
await until(() => ev(`document.querySelectorAll('[data-strip-date]').length`), n => n >= 7, 40)
const today = await ev(`document.querySelector('[data-strip-date]')?.getAttribute('data-strip-date')`)
const futures = await ev(`[...document.querySelectorAll('[data-strip-date]')].map(b => b.getAttribute('data-strip-date')).filter(x => x > ${JSON.stringify(today)})`)
let peeked = null
for (const date of futures ?? []) {
  await clickAt(`document.querySelector('[data-strip-date="${date}"]')`); await wait(900)
  if (/\b([4-9]|\d\d) exercises\b/.test(await text('[data-testid="peek-plan"]'))) { peeked = date; break }
}
check('2a. a later day with a session is peeked', !!peeked, futures)
const day2 = peeked ? new Date(`${peeked}T12:00:00`).toLocaleDateString('en-GB', { weekday: 'long' }) : ''
// THE LAST EXERCISE PRESCRIBED IN REPS (RE-ANCHORED 12 Dec 2026): this took the day's last exercise, which became a
// timed hold when the plan changed, and a hold has no reps to step. Walked from the last back, by the sheet's own steppers.
const n = await ev(`document.querySelectorAll('[data-testid="peek-plan"] button[aria-label="Exercise options"]').length`)
let offersDose = false, opened = false
for (let i = (n ?? 0) - 1; i >= 0; i--) {
  await clickAt(`document.querySelectorAll('[data-testid="peek-plan"] button[aria-label="Exercise options"]')[${i}]`); await wait(500)
  offersDose = await has('[data-testid="peek-dose"]')
  if (!offersDose) break
  await clickAt(`document.querySelector('[data-testid="peek-dose"]')`)
  opened = !!(await until(() => has('[data-testid="dose-sheet"]'), v => v, 20)) && (await text('[data-testid="dose-sheet"]')).includes(day2)
  if (await has('[data-testid="dose-reps-high"]')) break
  await ev(`document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }))`); await wait(500)
}
check('2b. a later exercise\'s ⋮ offers "Change sets, reps or weight"', offersDose)
check('2c. ...it opens the sheet for that day', opened)
const name2 = (await text('[data-testid="dose-sheet"] h2')).replace(/^Change /, '')
const hasReps = await has('[data-testid="dose-reps-high"]')
check('2d. its reps can be changed', hasReps)
await click('[data-testid="dose-reps-high"] [data-step="up"]'); await click('[data-testid="dose-reps-high"] [data-step="up"]')
const newLine = await text('[data-testid="dose-new"]')
check('2e. the new numbers are said before the tap', /^New: \d+ × \d+(-\d+)?( at [\d.]+ kg( per hand| per leg| \(single side\))?)?$/.test(newLine), newLine)
check('2f. "Whole block"', await click('[data-testid="dose-sheet"] [data-scope="permanent"]'))
await until(() => has('[data-testid="dose-sheet"]'), v => v === false, 20)
const saved2 = await until(() => savedSlots(day2, name2), v => Array.isArray(v) && v.length >= 2, 30)
check('2g. SAVED in more than one week of the block', Array.isArray(saved2) && saved2.length >= 2, saved2)
check('2h. the peek shows the new top of the range', (await text('[data-testid="peek-plan"]')).includes(newLine.replace(/^New: \d+ × /, '').replace(/ at [\d.]+ kg.*$/, '')), { newLine, peek: (await text('[data-testid="peek-plan"]')).slice(-200) })
await shoot('dose-change-block')

console.log('\nCHANGE THE WEIGHT, TODAY\n')
await go('&tour=off&load=3', '#/tab/exercise')
await until(() => ev(`document.querySelectorAll('[data-exercise-name]').length`), n => n >= 4, 40)
const rowText = name => ev(`document.querySelector('[data-exercise-name=${JSON.stringify(name)}]')?.innerText.replace(/\\s+/g, ' ') ?? ''`)
check('3a. the sheet has a weight, starting at what the card shows', await openMenu(victim) && (await clickAt(`document.querySelector('[data-testid="dose-exercise"]')`), !!(await until(() => has('[data-testid="dose-kg"]'), v => v, 20))))
const kg0 = await value('dose-kg')
check('3b. ...the card\'s own number', kg0 > 0 && (await rowText(victim)).includes(`${kg0}`), { kg0, row: await rowText(victim) })
for (let i = 0; i < 60; i++) await click('[data-testid="dose-kg"] [data-step="up"]')
// HIS HARD STOP IS THE STEPPER'S END since 11 Dec 2026 (QA walk Q3): + stops at the plan's ceiling for his kit and says
// so there, before any tap; the save's own refusal still stands behind it (the coach and any other road).
const capLine = await until(() => text('[data-testid="dose-kg-cap"]'), t => t.length > 0, 20)
const atCap = await value('dose-kg')
check('3c. far over what his kit allows: + stops at the most it can be and says so where the buttons are (his hard stop)', /^[\d.]+ kg is the most your plan would ever give .+ with your kit\.$/.test(capLine) && Number(capLine.match(/^([\d.]+)/)?.[1]) >= atCap && await ev(`!!document.querySelector('[data-testid="dose-kg"] [data-step="up"]')?.disabled`), { capLine, atCap })
check('3d. ...and nothing was saved', (await ev(`(window.__fakeDb?.mesocycle_weeks ?? []).flatMap(r => (r.days ?? []).flatMap(x => x.exercises ?? [])).filter(e => e.weight_set_by_user).length`)) === 0)
// Back down to the card's number (the steps the + took), then two steps up.
for (let i = 0; i < Math.round((atCap - kg0) / 2.5); i++) await click('[data-testid="dose-kg"] [data-step="down"]')
for (let i = 0; i < 2; i++) await click('[data-testid="dose-kg"] [data-step="up"]')
const kg1 = await value('dose-kg')
check('3e. two steps up from the card\'s number', kg1 > kg0, { kg0, kg1 })
check('3f. "Just today" saves it', await click('[data-testid="dose-sheet"] [data-scope="today"]') && (await until(() => has('[data-testid="dose-sheet"]'), v => v === false, 20)) === false)
const row3 = await until(() => rowText(victim), t => t.includes(`${kg1}`), 30)
check('3g. today\'s card shows the weight he set', (row3 ?? '').includes(`${kg1}`), row3)
const saved3 = await ev(`(window.__fakeDb?.mesocycle_weeks ?? []).flatMap(r => (r.days ?? []).flatMap(x => (x.exercises ?? []).filter(e => e.name === ${JSON.stringify(victim)} && e.weight_set_by_user).map(e => e.suggested_load_kg)))`)
check('3h. SAVED, marked his, at that weight', Array.isArray(saved3) && saved3.length === 1 && saved3[0] === kg1, saved3)
await shoot('dose-change-weight')

console.log('\nA PAST DAY: THAT DAY ONLY\n')
await go('&tour=off&load=4', '#/tab/exercise')
await until(() => ev(`document.querySelectorAll('[data-strip-date]').length`), n => n >= 7, 40)
const today4 = await ev(`document.querySelector('[data-strip-date]')?.getAttribute('data-strip-date')`)
await clickAt(`document.querySelector('[data-testid="strip-prev"]')`); await wait(900)
const pasts = await ev(`[...document.querySelectorAll('[data-strip-date]')].map(b => b.getAttribute('data-strip-date')).filter(x => x < ${JSON.stringify(today4)})`)
let pastDay = null
for (const date of pasts ?? []) {
  await clickAt(`document.querySelector('[data-strip-date="${date}"]')`); await wait(900)
  if (await ev(`document.querySelectorAll('[data-testid="peek-plan"] button[aria-label="Exercise options"]').length >= 2`)) { pastDay = date; break }
}
check('4a. a past day with exercises is peeked', !!pastDay, pasts)
await clickAt(`document.querySelectorAll('[data-testid="peek-plan"] button[aria-label="Exercise options"]')[1]`); await wait(500)
await clickAt(`document.querySelector('[data-testid="peek-dose"]')`)
check('4b. its sheet opens', !!(await until(() => has('[data-testid="dose-sheet"]'), v => v, 20)))
check('4c. ...offering that day only: no "Whole block" from a day already gone', (await has('[data-testid="dose-sheet"] [data-scope="today"]')) && !(await has('[data-testid="dose-sheet"] [data-scope="permanent"]')))
await ev(`document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }))`); await wait(500)
if (await has('[data-testid="dose-sheet"]')) { await clickAt(`document.querySelector('[data-testid="dose-sheet"] [data-slot="dialog-close"], [data-testid="dose-sheet"] button[aria-label="Close"]')`); await wait(500) }
await clickAt(`document.querySelectorAll('[data-testid="peek-plan"] button[aria-label="Exercise options"]')[1]`); await wait(500)
await clickAt(`document.querySelector('[data-testid="peek-remove"]')`)
await until(() => has('[data-testid="remove-exercise-sheet"]'), v => v, 20)
await click('[data-verb="drop"]'); await wait(400)
check('4d. the remove sheet the same: that day only', (await text('[data-testid="remove-scope-question"]')) === 'That day only.' && !(await has('[data-testid="remove-exercise-sheet"] [data-scope="permanent"]')), await text('[data-testid="remove-scope-question"]'))

check('9. no uncaught error on the page', (await ev('window.__err ?? null')) === null, await ev('window.__err ?? null'))
await finish('verify:dose-change PASSED')
