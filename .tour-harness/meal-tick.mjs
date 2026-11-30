// verify:meal-tick — THE CIRCLE IS "I ATE THIS" (his ruling 29 Nov 2026, "Tick = I ate this"; device test W12: it looked
// like a tick box and only opened the meal). On today's Nutrition: a tap on a row's circle logs that meal as eaten with
// an Undo line; a tap on a ticked circle takes the log off with an Undo; the rest of the row still opens the meal; the
// circle's tap reaches 44px. Reads the real MealPlan on the harness page (real.tsx).
//
// PORT 9881.
// ---------------------------------------------------------------------------
import { boot } from './session-driver-lib.mjs'

const d = await boot({ debugPort: 9881, passed: 'The meal circle logs, unlogs and undoes: every check passed.' })
const { ev, check, load, until, wait, shoot, tapExpr, q, J } = d
const n = s => Number(String(s ?? '').replace(/,/g, ''))

await load('', { tab: 'nutrition' })
await until(`!!document.querySelector('[data-meal-row]')`, 30000)
await wait(600)
const slot = await ev(`${q('[data-meal-row][data-variant="upnext"]')}?.dataset.mealRow ?? null`)
const row = `document.querySelector('[data-meal-row=${J(slot ?? '')}]')`
const state = () => ev(`(() => { const r = ${row}; return r ? { variant: r.dataset.variant, status: r.querySelector('[data-meal-status]')?.dataset.mealStatus, pressed: r.querySelector('[data-meal-tick]')?.getAttribute('aria-pressed'), eaten: document.querySelector('[data-testid="kcal-eaten"]')?.innerText, sheet: !!document.querySelector('[data-meal-sheet]'), tickLine: r.querySelector('[data-testid="meal-tick-undo-line"]')?.innerText ?? null, untickLine: r.querySelector('[data-testid="meal-untick-undo-line"]')?.innerText ?? null } : null })()`)
const logsOf = () => ev(`(window.__fakeDb?.meal_events ?? window.__fakeDb?.meal_log_events ?? []).filter(e => e.slot === ${J(slot ?? '')} && !e.voided && !e.deleted_at).length`)

console.log('\n1. The circle is its own control, a thumb\'s size')
check('1a. the next meal has a circle button, not pressed', !!slot && (await state())?.pressed === 'false', await state())
const tap = await ev(`(() => { const b = ${row}?.querySelector('[data-meal-tick]'); if (!b) return null; b.scrollIntoView({ block: 'center' }); const r = b.getBoundingClientRect(); const cx = r.left + r.width / 2, cy = r.top + r.height / 2; return [[0, -21], [0, 21], [-21, 0], [21, 0]].map(([dx, dy]) => { const h = document.elementFromPoint(cx + dx, cy + dy); return !!h && (h === b || b.contains(h)) }) })()`)
const clip = await ev(`(() => { let n = ${row}?.querySelector('[data-meal-tick]'); const out = []; while (n && n !== document.body) { const cs = getComputedStyle(n); if (cs.overflow !== 'visible' || cs.overflowX !== 'visible') out.push(n.tagName + '.' + String(n.className).slice(0, 60) + ' L' + Math.round(n.getBoundingClientRect().left)); n = n.parentElement } const b = ${row}?.querySelector('[data-meal-tick]').getBoundingClientRect(); return { clip: out, left: Math.round(b.left), w: Math.round(b.width) } })()`)
check('1b. its tap reaches 22px out each way (44px)', Array.isArray(tap) && tap.every(Boolean), { tap, clip })

console.log('\n2. One tap logs it as eaten')
const before = await state()
await tapExpr(`${row}?.querySelector('[data-meal-tick]')`)
await until(`${row}?.dataset.variant === 'eaten'`, 8000)
await wait(400)
const logged = await state()
check('2a. the row turns eaten, the circle ticked and pressed', logged?.variant === 'eaten' && logged?.status === 'eaten' && logged?.pressed === 'true', logged)
check('2b. ...no sheet opened', logged?.sheet === false, logged)
check('2c. ...the day\'s eaten calories moved', n(logged?.eaten) > n(before?.eaten), { before: before?.eaten, after: logged?.eaten })
check('2d. ...and an Undo line says so under the row', /logged as eaten ·\s*Undo/.test(logged?.tickLine ?? ''), logged?.tickLine)
await shoot('meal-tick-logged')

console.log('\n3. Undo puts it back, with no second line')
await tapExpr(`${row}?.querySelector('[data-testid="meal-tick-undo"]')`)
await until(`${row}?.dataset.variant !== 'eaten'`, 8000)
await wait(400)
const undone = await state()
check('3a. the meal is not eaten any more and the calories are back', undone?.variant !== 'eaten' && n(undone?.eaten) === n(before?.eaten), { undone, before: before?.eaten })
check('3b. ...with no "taken off" line after an Undo', !undone?.tickLine && !undone?.untickLine, undone)

console.log('\n4. A ticked circle takes the log off, with an Undo')
await tapExpr(`${row}?.querySelector('[data-meal-tick]')`)
await until(`${row}?.dataset.variant === 'eaten'`, 8000)
await wait(300)
await tapExpr(`${row}?.querySelector('[data-meal-tick]')`)
await until(`${row}?.dataset.variant !== 'eaten'`, 8000)
await wait(400)
const off = await state()
check('4a. a tap on the ticked circle un-logs it', off?.variant !== 'eaten' && off?.pressed === 'false', off)
check('4b. ...and says so with an Undo', /taken off what you ate ·\s*Undo/.test(off?.untickLine ?? ''), off?.untickLine)
await tapExpr(`${row}?.querySelector('[data-testid="meal-untick-undo"]')`)
await until(`${row}?.dataset.variant === 'eaten'`, 8000)
check('4c. ...whose Undo logs it back', (await state())?.variant === 'eaten', await state())
await shoot('meal-tick-relogged')

console.log('\n5. The rest of the row still opens the meal')
await tapExpr(`${row}?.querySelector('[data-meal-name]')`)
await wait(500)
check('5a. tapping the name opens its sheet', !!(await ev(`!!document.querySelector('[data-meal-sheet=${J(slot ?? '')}]')`)))
await d.escape()

console.log('\n6. An upcoming day has nothing to tick')
await until(`document.querySelectorAll('[data-meal-day]').length > 1`, 30000)
const ahead = await ev(`document.querySelectorAll('[data-meal-day]')[1].getAttribute('data-meal-day')`)
await ev(`document.querySelector('[data-meal-day=${J(ahead ?? '')}]').click()`)
await until(`!!document.querySelector('[data-testid="meal-day-grocery"]')`, 20000)
await wait(500)
check('6a. a day ahead shows its meals with no tick buttons', !!ahead && (await ev(`document.querySelectorAll('[data-meal-row]').length`)) > 0 && (await ev(`document.querySelectorAll('[data-meal-tick]').length`)) === 0, ahead)

console.log('\n7. On a slow connection (his device check, 29 Nov 2026): the tick and its Undo at once, never logged twice')
// Every meal_events read and write waits 3 s, and the taps land before the day's first read is back: the state his
// phone was in when the row sat unchanged for seconds and a second tap logged breakfast twice.
const live = s2 => `(window.__fakeDb?.meal_events ?? []).filter(e => e.slot === ${J('__S__')} && !e.voided_at).length`.replace('__S__', s2)
const slowRow = async () => {
  await load('slow-meals=3000', { tab: 'nutrition' })
  await until(`!!document.querySelector('[data-meal-row] [data-meal-tick]')`, 30000)
  return ev(`${q('[data-meal-row][data-variant="upnext"]')}?.dataset.mealRow ?? ${q('[data-meal-row]')}?.dataset.mealRow ?? null`)
}
const sState = s2 => ev(`(() => { const r = document.querySelector('[data-meal-row=${J('__S__')}]'); return r ? { pressed: r.querySelector('[data-meal-tick]')?.getAttribute('aria-pressed'), status: r.querySelector('[data-meal-status]')?.dataset.mealStatus, tickLine: r.querySelector('[data-testid="meal-tick-undo-line"]')?.innerText ?? null, untickLine: r.querySelector('[data-testid="meal-untick-undo-line"]')?.innerText ?? null } : null })()`.replaceAll('__S__', s2))
const s7 = await slowRow()
await ev(`document.querySelector('[data-meal-row=${J(s7 ?? '')}] [data-meal-tick]').click()`)
await wait(300)
const fast = await sState(s7 ?? '')
check('7a. within 0.3 s of the tap the circle is ticked', fast?.pressed === 'true' && fast?.status === 'eaten', fast)
check('7b. ...and the Undo line is already under the row', /logged as eaten ·\s*Undo/.test(fast?.tickLine ?? ''), fast)
await ev(`document.querySelector('[data-meal-row=${J(s7 ?? '')}] [data-meal-tick]').click()`)
await wait(9000)
const settled = await sState(s7 ?? '')
check('7c. a second tap while it saves logs nothing more: one meal in the log', (await ev(live(s7 ?? ''))) === 1, { rows: await ev(live(s7 ?? '')) })
check('7d. ...and the circle is still ticked once the save lands', settled?.pressed === 'true', settled)
await shoot('meal-tick-slow')
const s8 = await slowRow()
await ev(`document.querySelector('[data-meal-row=${J(s8 ?? '')}] [data-meal-tick]').click()`)
await wait(300)
await ev(`document.querySelector('[data-meal-row=${J(s8 ?? '')}] [data-testid="meal-tick-undo"]')?.click()`)
await wait(200)
const undoneFast = await sState(s8 ?? '')
check('7e. Undo straight away clears the tick at once', undoneFast?.pressed === 'false' && !undoneFast?.tickLine, undoneFast)
await wait(9000)
check('7f. ...and once the saves land the meal is not in the log', (await ev(live(s8 ?? ''))) === 0 && (await sState(s8 ?? ''))?.pressed === 'false', { rows: await ev(live(s8 ?? '')), st: await sState(s8 ?? '') })

// The sheet's own button (the lead's review, 29 Nov 2026): it read the slow list and only checked its own busy flag, so
// a tick and then the sheet's "I ate this" logged the meal twice. Both now go through one guard.
const s9 = await slowRow()
await ev(`document.querySelector('[data-meal-row=${J(s9 ?? '')}] [data-meal-tick]').click()`)
await wait(200)
await tapExpr(`document.querySelector('[data-meal-row=${J(s9 ?? '')}] [data-meal-name]')`)
await until(`!!document.querySelector('[data-testid="meal-sheet-log"]')`, 5000)
const sheetBtn = await ev(`document.querySelector('[data-testid="meal-sheet-log"]')?.textContent.trim() ?? null`)
check('7g. after a tick, the sheet already says the meal is logged', sheetBtn === 'Logged', sheetBtn)
await ev(`(() => { const b = document.querySelector('[data-testid="meal-sheet-log"]'); b.removeAttribute('disabled'); b.click(); return true })()`)
await wait(9000)
check('7h. ...and its button pressed while the tick saves logs nothing more: one meal in the log', (await ev(live(s9 ?? ''))) === 1, { rows: await ev(live(s9 ?? '')) })
await d.escape()
const s10 = await slowRow()
await tapExpr(`document.querySelector('[data-meal-row=${J(s10 ?? '')}] [data-meal-name]')`)
await until(`!!document.querySelector('[data-testid="meal-sheet-log"]')`, 5000)
await ev(`document.querySelector('[data-testid="meal-sheet-log"]').click()`)
await wait(200)
check('7i. the sheet\'s "I ate this" turns to "Logged" at once', (await ev(`document.querySelector('[data-testid="meal-sheet-log"]')?.textContent.trim() ?? null`)) === 'Logged')
await d.escape()
await wait(200)
await ev(`document.querySelector('[data-meal-row=${J(s10 ?? '')}] [data-meal-tick]')?.click()`)
await wait(9000)
check('7j. ...and the circle tapped after it, while it saves, logs nothing more: one meal in the log', (await ev(live(s10 ?? ''))) === 1, { rows: await ev(live(s10 ?? '')) })

await d.finish()
