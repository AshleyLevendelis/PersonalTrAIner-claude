// verify:program-edits — THE FULL PROGRAM TAKES THE SAME EDITS (device test, 29 Nov 2026, W6; his 28 Nov "other days
// take the same edits"). Its ⋮ offered Swap and "never again" and nothing else. A day of the browsed week now takes
// Move earlier / later and Take out, each SAVED in that week's row for that day and nothing else in the plan, with
// the program view's own Undo line.
//
// PORT 9797.
// ---------------------------------------------------------------------------
import { startDriver } from './driver-kit.mjs'

const d = await startDriver({ port: 9797, page: 'real.html', name: 'program-edits' })
const { ev, check, until, wait, go, shoot, finish, clickAt } = d

const has = sel => ev(`!!document.querySelector(${JSON.stringify(sel)})`)
const text = sel => ev(`document.querySelector(${JSON.stringify(sel)})?.innerText?.replace(/\\s+/g, ' ').trim() || ''`)
const click = sel => ev(`(() => { const n = document.querySelector(${JSON.stringify(sel)}); if (!n || n.disabled) return false; n.click(); return true })()`)
const savedRows = () => ev(`(window.__fakeDb?.mesocycle_weeks ?? []).map(r => ({ w: r.week_number, days: (Array.isArray(r.days) ? r.days : []).map(x => ({ day: x.day, ex: x.exercises.map(e => e.name) })) })).sort((a, b) => a.w - b.w)`)

console.log('\nTHE FULL PROGRAM TAKES MOVE AND TAKE OUT\n')
await go('&tour=off', '#/exercise/program')
await until(() => has('[data-program-day]'), v => v, 40)
// An open day with four or more exercises: open each in turn until one is.
const days = await ev(`[...document.querySelectorAll('[data-program-day][aria-expanded]')].map(b => b.getAttribute('data-program-day'))`)
let day = null
// ONE DAY OPEN AT A TIME: every count and menu below reads the open day's rows, so any other open day is closed first.
const closeAll = async () => { for (const name of days ?? []) if ((await ev(`document.querySelector('[data-program-day="${name}"]')?.getAttribute('aria-expanded')`)) === 'true') { await clickAt(`document.querySelector('[data-program-day="${name}"]')`); await wait(500) } }
for (const name of days ?? []) {
  await closeAll()
  await clickAt(`document.querySelector('[data-program-day="${name}"]')`); await wait(600)
  const n = await ev(`document.querySelectorAll('[data-program-day-body] button[aria-label="Exercise options"]').length`)
  // The day whose body is open, read off its own header (a tap can open a different day than the one hoped for).
  const open = await ev(`[...document.querySelectorAll('[data-program-day][aria-expanded="true"]')].map(b => b.getAttribute('data-program-day'))`)
  if (n >= 4 && open.length === 1) { day = open[0]; break }
}
check('0a. a day of the browsed week with four or more exercises is open, and it alone', !!day && (await ev(`document.querySelectorAll('[data-program-day-body]').length`)) === 1, days)
const browseWeek = await ev(`Number((/Week (\\d+)/.exec(document.body.innerText) || [])[1] ?? 0)`)
const opts = () => ev(`document.querySelectorAll('[data-program-day-body] button[aria-label="Exercise options"]').length`)
const names = () => ev(`[...document.querySelectorAll('[data-program-day-body] [data-exercise-name], [data-program-day-body] [data-ex-name]')].map(n => n.getAttribute('data-exercise-name') ?? n.getAttribute('data-ex-name'))`)
// CLOSE AN OPEN MENU WITH ESCAPE, never a tap on the page's middle (3 Dec 2026): what sits at the middle of the
// screen is whatever the plan put there, and on a plan whose rows reach it the tap opened "About this exercise" over
// the next ⋮, so every check after 1a read a covered list (m1 null) while the app was right.
const closeMenu = () => d.send('Input.dispatchKeyEvent', { type: 'keyDown', key: 'Escape', code: 'Escape', windowsVirtualKeyCode: 27 }).then(() => d.send('Input.dispatchKeyEvent', { type: 'keyUp', key: 'Escape', code: 'Escape', windowsVirtualKeyCode: 27 }))
const menu = async (n, item) => {
  const opened = await clickAt(`document.querySelectorAll('[data-program-day-body] button[aria-label="Exercise options"]')[${n}]`)
  await wait(500)
  if (!(await has(`[data-testid="${item}"]`))) { await closeMenu(); await wait(300); return false }
  await clickAt(`document.querySelector('[data-testid="${item}"]')`); await wait(700)
  return opened !== false
}
// THE PLAN ROW THE OPEN DAY'S SESSION LIVES IN, found by what is on screen (a day listed under one weekday can be
// another row's session): the saved row whose every exercise the open day shows.
let planDay = null
const findPlanDay = async () => { const names = await shown(); for (const r of await savedRows()) { const dd = r.days.find(x => x.ex.length >= 4 && x.ex.length === names.length && x.ex.every(n => names.includes(n))); if (dd) return dd.day } return null }
const rowOf = async () => { if (!planDay) planDay = await findPlanDay(); const rows = await savedRows(); for (const r of rows) { const dd = r.days.find(x => x.day === planDay); if (dd) return { w: r.w, ex: dd.ex } } return null }

// --- 1. the menu offers them ---------------------------------------------------------------------------------------
const n0 = await opts()
await clickAt(`document.querySelectorAll('[data-program-day-body] button[aria-label="Exercise options"]')[${n0 - 1}]`); await wait(500)
const offered = { up: await has('[data-testid="peek-move-up"]'), down: await has('[data-testid="peek-move-down"]'), out: await has('[data-testid="peek-remove"]') }
await closeMenu(); await wait(400)
check('1a. the last exercise\'s ⋮ offers Move earlier and Take out (and no Move later)', offered.up && offered.out && !offered.down, offered)
check('1b. ...and closing the menu leaves the list in sight, no sheet over it', !(await has('[role="dialog"]')))

// --- 2. move one earlier -------------------------------------------------------------------------------------------
// The open day's exercise names in order, read off the rows before the move (the plan row itself is not saved yet).
const shown = () => ev(`[...document.querySelectorAll('[data-program-day-body] [data-day-ex]')].map(n => n.getAttribute('data-day-ex'))`)
const shownBefore = await shown(); check('2a. "Move earlier" on the last exercise', await menu(n0 - 1, 'peek-move-up'))
const m1 = await until(rowOf, r => !!r && r.ex.length >= 4, 30)
check('2b. the move is SAVED, in one week\'s row for that day', !!m1 && !!planDay, await savedRows())
const lastShown = shownBefore[shownBefore.length - 1]
check('2b2. ...the last exercise is now one place earlier in the saved row', !!m1 && m1.ex.indexOf(lastShown) === m1.ex.length - 2, { lastShown, m1 })
check('2c. ...the browsed week\'s', !!m1 && (browseWeek === 0 || m1.w === browseWeek), { m1, browseWeek })
const weeksSaved = await ev(`(window.__fakeDb?.mesocycle_weeks ?? []).map(r => r.week_number)`)
check('2d. ...and no other week was written', weeksSaved.length === 1, weeksSaved)
check('2d2. ...and the day stays open where he was, never jumping back to today', JSON.stringify(await ev(`[...document.querySelectorAll('[data-program-day][aria-expanded="true"]')].map(b => b.getAttribute('data-program-day'))`)) === JSON.stringify([day]))
check('2e. the Undo line says what moved', /Moved .+ earlier\./.test(await ev(`document.body.innerText`)))
await shoot('program-edits-moved')

// --- 3. take one out -----------------------------------------------------------------------------------------------
const before = (await rowOf())?.ex ?? []
const victim = before[before.length - 1]
const m3 = await menu((await opts()) - 1, 'peek-remove'); check('3a. "Take out of this session" opens the remove sheet, naming the day', m3
  && !!(await until(() => has('[data-testid="remove-exercise-sheet"]'), v => v, 20)) && (await text('[data-testid="remove-exercise-sheet"]')).includes(day ?? '~'))
check('3b. "Drop it", then "Just today"', await click('[data-verb="drop"]') && (await wait(400), await click('[data-scope="today"]')))
const r3 = await until(rowOf, r => !!r && !r.ex.includes(victim), 30)
check('3c. ...it is gone from that row, the rest in order', !!r3 && JSON.stringify(r3.ex) === JSON.stringify(before.filter(x => x !== victim)), { before, r3, victim })
check('3d. ...the sheet closed and the list shows one fewer', !(await has('[data-testid="remove-exercise-sheet"]')) && (await opts()) === before.length - 1)
check('3e. no error was said', !(await has('[data-testid="program-edit-error"]')))
await shoot('program-edits-removed')

// --- 4. the main lift moved in front of the warm-up move is said, as on today's card (his 18 Nov E6) --------------
const order = await shown()
const mainAt = order.length > 1 ? 1 : -1
check('4a. "Move earlier" on the exercise after the warm-up move', mainAt === 1 && await menu(1, 'peek-move-up'))
await wait(600)
check('4b. the line says the warm-up move now comes after the work', / is this session's warm-up move, and it now comes after /.test(await ev(`document.body.innerText`)), (await ev(`document.body.innerText`)).match(/Moved[^\n]*/)?.[0])

// --- 5. a day already gone: "Just that day" only ---------------------------------------------------------------------
await clickAt(`document.querySelector('[aria-label="Previous week"]')`); await wait(900)
await closeAll()
const pastDays = await ev(`[...document.querySelectorAll('[data-program-day][aria-expanded]')].map(b => b.getAttribute('data-program-day'))`)
await clickAt(`document.querySelector('[data-program-day="${pastDays?.[0]}"]')`); await wait(700)
check('5a. last week\'s day opens and offers Take out', await menu((await opts()) - 1, 'peek-remove') && !!(await until(() => has('[data-testid="remove-exercise-sheet"]'), v => v, 20)))
await click('[data-verb="drop"]'); await wait(400)
check('5b. ...with "Just today" and no "Whole block" (it would reach back over days trained)', (await has('[data-scope="today"]')) && !(await has('[data-scope="permanent"]')))
await shoot('program-edits-past')

await finish('verify:program-edits PASSED')
