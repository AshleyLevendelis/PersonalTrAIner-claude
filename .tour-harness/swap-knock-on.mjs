// ---------------------------------------------------------------------------
// ONE LIFT, ONE NUMBER — READ OFF A REAL SCREEN.
//
// Ashley, 14 Sep 2026, training with the app: "On the T-Bar Rows detail screen,
// the main header prominently displays 40kg, but the pre-filled numbers in the
// set input rows show 35kg, making it confusing to know which weight to hit."
//
// Both figures were the app's own. 40 was what generation printed weeks
// earlier; 35 was her last session. Today's card asked the progression engine
// what that session had earned and used the answer for the chip's LABEL ("from
// your last session") and for the note underneath ("Held at 35kg") — and never
// for the number between them.
//
// WHY A BROWSER AND NOT A SOURCE CHECK. There already was one. test:logged-
// reanchor §5 asserted "...and OVERRIDES the plan number with what came back",
// checked by a regex that matched the line flipping the label. It was green for
// eleven days while the override did not exist. A gate that reads source text
// cannot tell a number that moved from a label that did; a screen can, because
// every figure on it is either the same or it is not.
//
// So this pins the property, not the mechanism: WHATEVER number today's card
// leads with, every set chip and every set-row prefill on that lift says the
// same thing. It never names 35, 40, or an exercise — the fixture computes the
// lift from the live week and the log is seeded two plate pairs below the
// plan's figure, so "they all agree" cannot be satisfied by nothing having
// happened.
// ---------------------------------------------------------------------------
import { createServer } from 'http'
import { readFileSync, existsSync, writeFileSync } from 'fs'
import { join, extname } from 'path'
import { spawn } from 'child_process'

// The harness's four training days are Wednesday (the anchor), Friday, Sunday
// and Monday. Section 9 needs the Monday — see its own note.

const DIST = new URL('./dist/', import.meta.url).pathname
const T = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css' }
const server = createServer((q, r) => {
  const p = q.url.split('?')[0]
  const f = join(DIST, p === '/' ? '/.tour-harness/real.html' : p)
  if (!existsSync(f)) { r.writeHead(404); r.end('nf'); return }
  r.writeHead(200, { 'Content-Type': T[extname(f)] ?? 'application/octet-stream' })
  r.end(readFileSync(f))
})
await new Promise(r => server.listen(0, r))
const port = server.address().port
const chrome = spawn('/opt/pw-browsers/chromium', ['--headless=new', '--remote-debugging-port=9443', '--no-sandbox', '--disable-gpu', 'about:blank'], { stdio: 'ignore' })
const wait = ms => new Promise(r => setTimeout(r, ms))
let t
for (let i = 0; i < 80; i++) {
  try { const l = await fetch('http://127.0.0.1:9443/json/list').then(r => r.json()); const g = l.find(x => x.type === 'page'); if (g) { t = g.webSocketDebuggerUrl; break } } catch {}
  await wait(250)
}
const ws = new WebSocket(t); await new Promise(r => ws.addEventListener('open', r, { once: true }))
let id = 0; const pend = new Map()
ws.addEventListener('message', e => { const m = JSON.parse(e.data); if (m.id && pend.has(m.id)) { pend.get(m.id)(m); pend.delete(m.id) } })
const send = (method, params = {}) => new Promise(r => { const i = ++id; pend.set(i, r); ws.send(JSON.stringify({ id: i, method, params })) })
const ev = async x => (await send('Runtime.evaluate', { expression: x, returnByValue: true, awaitPromise: true })).result?.result?.value
let failures = 0
let ran = 0
const check = (name, ok, detail) => {
  ran++
  if (ok) console.log(`    ✓ ${name}`)
  else { failures++; console.error(`    ✗ ${name}${detail !== undefined ? ` — ${JSON.stringify(detail).slice(0, 400)}` : ''}`) }
}
// ---------------------------------------------------------------------------
// verify:swap-knock-on — A SWAP KEEPS THE DAY'S OTHER DISHES (runs 3-4, M34).
// Swapping lunch changed the snack to a different recipe and nothing said so.
// Ashley, 10 Oct 2026: "Resize, else leave" — the other meals keep their
// dishes, re-sized together within about 25%, one line with an Undo; beyond
// that left as planned and the gap said. Here, on the Nutrition tab's upcoming
// days: every swap leaves every other dish on its row, a swap that re-sizes
// says so in one line, Undo puts the planned sizes back and says the gap, and
// "Fit around my swap" re-sizes again.
//
// WHICH FILE RENDERS IT: the line is MealPlan's own, reached through the real
// NutritionDisplay and the real days hook (useMealDays), which the harness
// page mounts as App does. The swap itself is the page's stand-in for the
// pool swap; the pick it saves and the day it serves are the app's.
// ---------------------------------------------------------------------------
await send('Page.enable'); await send('Runtime.enable')
await send('Emulation.setDeviceMetricsOverride', { width: 390, height: 844, deviceScaleFactor: 2, mobile: true })
await send('Page.navigate', { url: `http://127.0.0.1:${port}/?tour=off&week=1&bigswap=1#/tab/nutrition` })
for (let i = 0; i < 60; i++) { if (await ev(`!!document.querySelector('[data-testid="meal-day-strip"]')`)) break; await wait(200) }
await wait(600)
const MEALS = `Object.fromEntries([...document.querySelectorAll('[data-meal-name]')].map(e => {
// RE-ANCHORED 10 Oct 2026 (design handoff 2b): a meal row is found by its own data-meal-row, not by the .py-4 spacing it no longer has.
  const k = e.closest('[data-meal-row]')?.querySelector('[data-testid="meal-row-kcal"]')?.textContent.trim() ?? ''
  return [e.dataset.mealName, { name: e.textContent.trim(), kcal: k }]
}))`
const HELD = `(() => { const p = document.querySelector('[data-testid="held-around"]'); return p ? { kind: p.dataset.kind, text: p.querySelector('span')?.textContent.trim() ?? '' } : null })()`
const shoot = async name => { const shot = await send('Page.captureScreenshot', { format: 'png' }); writeFileSync(new URL(`./${name}.png`, import.meta.url).pathname, Buffer.from(shot.result.data, 'base64')) }
const openDay = async date => { await ev(`document.querySelector('[data-meal-day="${date}"]').click()`); await wait(500) }
const days = await ev(`[...document.querySelectorAll('[data-meal-day]')].map(b => b.dataset.mealDay)`)
check('0. the strip has upcoming days', (days?.length ?? 0) >= 4, days)

// Walk days, meals and options until a swap RE-SIZES the others, so the line
// and its Undo are tested rather than merely absent. Every swap on the way is
// held to the dish rule.
let found = null, swaps = 0
const dishMoved = []
for (const date of (days ?? []).slice(1)) {
  // One date carries the re-size the Undo checks below use; it is left alone
  // once found, and every other date is still walked, so "every swap keeps
  // the other dishes" is asked of many swaps, not one.
  if (found && date === found.date) continue
  for (const slot of ['lunch', 'dinner', 'breakfast']) {
    if (found && date === found.date) break
    for (let opt = 0; opt < 3; opt++) {
      await openDay(date)
      const before = await ev(MEALS)
      if (!before[slot]) continue
      const opened = await ev(`(() => { const r = document.querySelector('[data-meal-name="${slot}"]')?.closest('[data-meal-row]'); const head = r?.querySelector('button:not([data-meal-tick])'); if (!head) return false; head.click(); return true })()`)
      await wait(350)
      const swapBtn = await ev(`(() => { const r = document.querySelector('[data-meal-name="${slot}"]').closest('[data-meal-row]'); const b = [...r.querySelectorAll('button')].find(x => /^Swap/.test(x.textContent.trim())); if (!b) return false; b.click(); return true })()`)
      if (!opened || !swapBtn) break
      await wait(300)
      const picked = await ev(`(() => { const r = document.querySelector('[data-meal-name="${slot}"]').closest('[data-meal-row]'); const bs = [...r.querySelectorAll('button')].filter(x => x.querySelector('p.line-clamp-2') && !x.disabled); const big = bs.find(x => x.querySelector('p').textContent.trim() === 'Big rice bowl'); const b = ${opt} === 0 && big ? big : bs[${opt}]; if (!b) return null; const t = b.querySelector('p').textContent.trim(); b.click(); return t })()`)
      if (!picked) break
      await wait(1200)
      swaps++
      await openDay(date)
      const after = await ev(MEALS)
      const held = await ev(HELD)
      const others = Object.keys(before).filter(k => k !== slot)
      for (const k of others) if (before[k].name !== after[k]?.name) dishMoved.push({ date, slot, other: k, from: before[k].name, to: after[k]?.name })
      const resized = others.filter(k => before[k].kcal !== after[k]?.kcal)
      if (!found && held?.kind === 'resized' && resized.length > 0) { found = { date, slot, picked, before, after, held, resized }; break }
    }
  }
}
console.log(`  ${swaps} swaps tried; ${found ? `${found.slot} on ${found.date} -> ${found.picked}; resized ${found.resized.join(', ')}` : 'none re-sized the others'}`)
check('1a. EVERY swap left every other meal on its own dish, across many swaps and days', swaps >= 10 && dishMoved.length === 0, { swaps, moved: dishMoved.slice(0, 4) })
check('1b. the fixture is under pressure: a swap re-sized the others', !!found, { swaps })
// RE-ANCHORED 20 Oct 2026 (live test, 19 Oct: "25% smaller" over a breakfast 24% and a snack 35% smaller): the line
// names each re-sized meal with the change it REALLY shows on screen, read off the rows before and after the tap.
const realLines = found ? found.resized.map(k => {
  // The row prints its calories as text ("412 kcal"); the number is read out of it.
  const n = t => Number(String(t).replace(/[^0-9.]/g, ''))
  const from = n(found.before[k].kcal), to = n(found.after[k].kcal)
  const pct = Math.round(Math.abs(to / from - 1) * 100)
  return pct === 0 ? `your ${k} is the same size` : `your ${k} is ${pct}% ${to < from ? 'smaller' : 'bigger'}`
}) : []
check('1c. ...and one line says so, naming each meal with the size it REALLY came to on screen',
  !!found && /^To fit around your change, .+\. Same dish(es)?\.$/.test(found.held.text) && realLines.every(l => found.held.text.includes(l)), { line: found?.held?.text, real: realLines })
if (found) await openDay(found.date)
check('1d. the line is on screen with its Undo', !!found && await ev(`(() => { const u = document.querySelector('[data-testid="held-around-undo"]'); if (!u) return false; u.scrollIntoView({ block: 'center' }); const r = u.getBoundingClientRect(); return r.top >= 0 && r.bottom <= innerHeight })()`))
await shoot('swap-knock-on')

// UNDO: the planned sizes come back, and the gap is said.
let undone = null, refit = null
if (found) {
  await openDay(found.date)
  await ev(`document.querySelector('[data-testid="held-around-undo"]').click()`); await wait(700)
  undone = { meals: await ev(MEALS), held: await ev(HELD) }
  await shoot('swap-knock-on-undo')
}
const plannedSizes = found ? found.resized.every(k => undone?.meals[k]?.kcal === found.before[k].kcal) : false
check('2a. Undo puts every re-sized meal back to its planned size', !!found && plannedSizes, found && found.resized.map(k => [k, found.before[k].kcal, undone?.meals[k]?.kcal]))
check('2b. ...says the day as it now is, over or under', undone?.held?.kind === 'kept' && /^Kept your .+ as planned after your change\. The day is \d+ kcal (over|under) your target\.$/.test(undone.held.text), undone?.held)
check('2c. ...and offers the way back', !!found && await ev(`!!document.querySelector('[data-testid="held-around-refit"]')`))
if (found) {
  await ev(`document.querySelector('[data-testid="held-around-refit"]').click()`); await wait(700)
  refit = { meals: await ev(MEALS), held: await ev(HELD) }
}
check('2d. "Fit around my swap" re-sizes them again, to the same sizes', !!found && refit?.held?.kind === 'resized' && found.resized.every(k => refit.meals[k]?.kcal === found.after[k].kcal), refit?.held)
// The Undo is for that date only: today's meals are untouched by it.

// --- 3. A swap that changes ANOTHER day says so (QA round 3, 9 Nov 2026) ---------------------------------------------
// With leftovers on, each lunch is last night's dinner, so swapping a dinner re-makes the next day's lunch. The sheet
// read only the swapped day's changes off its trial and said nothing about the next day, while the coach's card for
// the same swap listed it. Walk dinners until a swap changes the next day's lunch; its note must name that dish.
await send('Page.navigate', { url: `http://127.0.0.1:${port}/?tour=off&leftovers=1&poolrows=1&n=3#/tab/nutrition` })
for (let i = 0; i < 60; i++) { if (await ev(`!!document.querySelector('[data-testid="meal-day-strip"]')`)) break; await wait(200) }
await wait(800)
const days3 = await ev(`[...document.querySelectorAll('[data-meal-day]')].map(b => b.dataset.mealDay)`) ?? []
let cross = null, tried3 = 0
for (let d = 1; d < days3.length - 1 && !cross; d++) {
  const date = days3[d], next = days3[d + 1]
  for (let opt = 0; opt < 3 && !cross; opt++) {
    await openDay(next); const nextBefore = await ev(MEALS)
    await openDay(date)
    const opened = await ev(`(() => { const r = document.querySelector('[data-meal-name="dinner"]')?.closest('[data-meal-row]'); const head = r?.querySelector('button:not([data-meal-tick])'); if (!head) return false; head.click(); return true })()`)
    await wait(350)
    const swapBtn = opened && await ev(`(() => { const r = document.querySelector('[data-meal-name="dinner"]').closest('[data-meal-row]'); const b = [...r.querySelectorAll('button')].find(x => /^Swap/.test(x.textContent.trim())); if (!b) return false; b.click(); return true })()`)
    if (!swapBtn) break
    await wait(300)
    const picked = await ev(`(() => { const r = document.querySelector('[data-meal-name="dinner"]').closest('[data-meal-row]'); const bs = [...r.querySelectorAll('button')].filter(x => x.querySelector('p.line-clamp-2') && !x.disabled); const b = bs[${opt}]; if (!b) return null; const t = b.querySelector('p').textContent.trim(); b.click(); return t })()`)
    if (!picked) break
    await wait(1400)
    tried3++
    const note = await ev(`document.querySelector('[data-testid="swap-knock-on"]')?.textContent.trim() ?? ''`)
    await openDay(next); const nextAfter = await ev(MEALS)
    const moved = Object.keys(nextBefore).filter(k => nextBefore[k].name !== nextAfter[k]?.name)
    if (moved.length > 0) cross = { date, next, picked, moved, to: moved.map(k => nextAfter[k].name), note }
  }
}
console.log(`  ${tried3} dinner swaps tried; ${cross ? `${cross.date} -> ${cross.picked} changed ${cross.next}'s ${cross.moved.join(', ')}` : 'none changed the next day'}`)
check('3a. the fixture binds: a dinner swap changed the next day\'s meals (the leftovers follow the dinner)', !!cross, { tried3 })
check('3b. ...and the swap\'s note names each dish it changed on that day', !!cross && cross.to.every(n => cross.note.includes(n)), cross)
if (cross) await shoot('swap-knock-on-other-day')

// --- 5. A swap can be put back (QA round 3, 9 Nov 2026: "a swap has no Undo") ----------------------------------------
// The same page with rows: swap a dinner, tap Undo on its line straight away, and the dinner AND the next day's meals
// (re-made from it) are as they were before.
await send('Page.navigate', { url: `http://127.0.0.1:${port}/?tour=off&leftovers=1&poolrows=1&n=5#/tab/nutrition` })
for (let i = 0; i < 60; i++) { if (await ev(`!!document.querySelector('[data-testid="meal-day-strip"]')`)) break; await wait(200) }
await wait(800)
const days5 = await ev(`[...document.querySelectorAll('[data-meal-day]')].map(b => b.dataset.mealDay)`) ?? []
let undo5 = null
if (days5.length >= 3) {
  const [d5, n5] = [days5[1], days5[2]]
  await openDay(n5); const nextWas = await ev(MEALS)
  await openDay(d5); const dayWas = await ev(MEALS)
  await ev(`(() => { const r = document.querySelector('[data-meal-name="dinner"]')?.closest('[data-meal-row]'); r?.querySelector('button:not([data-meal-tick])')?.click() })()`); await wait(350)
  await ev(`(() => { const r = document.querySelector('[data-meal-name="dinner"]')?.closest('[data-meal-row]'); [...(r?.querySelectorAll('button') ?? [])].find(x => /^Swap/.test(x.textContent.trim()))?.click() })()`); await wait(300)
  const picked = await ev(`(() => { const r = document.querySelector('[data-meal-name="dinner"]').closest('[data-meal-row]'); const b = [...r.querySelectorAll('button')].filter(x => x.querySelector('p.line-clamp-2') && !x.disabled)[0]; if (!b) return null; const t = b.querySelector('p').textContent.trim(); b.click(); return t })()`)
  await wait(1400)
  const offered = await ev(`(() => { const u = document.querySelector('[data-testid="swap-undo"]'); if (!u) return null; u.scrollIntoView({ block: 'center' }); const r = u.getBoundingClientRect(); return { top: Math.round(r.top), bottom: Math.round(r.bottom), vh: innerHeight } })()`)
  await shoot('swap-knock-on-undo-offered')
  await ev(`document.querySelector('[data-testid="swap-undo"]')?.click()`)
  await wait(1400)
  const said = await ev(`document.querySelector('[data-testid="swap-knock-on"]')?.textContent.trim() ?? ''`)
  const undoLeft = await ev(`!!document.querySelector('[data-testid="swap-undo"]')`)
  await openDay(d5); const dayNow = await ev(MEALS)
  await openDay(n5); const nextNow = await ev(MEALS)
  undo5 = { picked, was: dayWas.dinner?.name, offered, said, undoLeft, dayNow: dayNow.dinner?.name, nextWas: nextWas.lunch?.name, nextNow: nextNow.lunch?.name }
}
check('5a. the fixture binds: a different dinner was picked, and the swap line offers Undo on screen', !!undo5?.picked && undo5.picked !== undo5.was && !!undo5.offered && undo5.offered.top >= 0 && undo5.offered.bottom <= undo5.offered.vh, undo5)
check('5b. Undo puts the dinner back, says so, and the Undo goes', !!undo5 && undo5.dayNow === undo5.was && undo5.said === 'Put back as it was' && !undo5.undoLeft, undo5)
check('5c. ...and the next day\'s lunch (re-made from that dinner) is back as it was', !!undo5 && !!undo5.nextWas && undo5.nextNow === undo5.nextWas, undo5)

// --- 4. A swap that does not save names nothing it changed (QA round 3, 9 Nov 2026) ---------------------------------
// The same page with no pool rows: the pool swap cannot find its meal, so nothing is saved. The note had drawn the
// trial's lines ("Friday's lunch becomes ...") under a dinner that had not moved. Now it says the swap did not save.
await send('Page.navigate', { url: `http://127.0.0.1:${port}/?tour=off&leftovers=1&n=4#/tab/nutrition` })
for (let i = 0; i < 60; i++) { if (await ev(`!!document.querySelector('[data-testid="meal-day-strip"]')`)) break; await wait(200) }
await wait(800)
const failDate = (await ev(`[...document.querySelectorAll('[data-meal-day]')].map(b => b.dataset.mealDay)`) ?? [])[1]
let failed = null
if (failDate) {
  await openDay(failDate); const was = await ev(MEALS)
  await ev(`(() => { const r = document.querySelector('[data-meal-name="dinner"]')?.closest('[data-meal-row]'); r?.querySelector('button:not([data-meal-tick])')?.click() })()`); await wait(350)
  await ev(`(() => { const r = document.querySelector('[data-meal-name="dinner"]')?.closest('[data-meal-row]'); [...(r?.querySelectorAll('button') ?? [])].find(x => /^Swap/.test(x.textContent.trim()))?.click() })()`); await wait(300)
  const picked = await ev(`(() => { const r = document.querySelector('[data-meal-name="dinner"]').closest('[data-meal-row]'); const b = [...r.querySelectorAll('button')].filter(x => x.querySelector('p.line-clamp-2') && !x.disabled)[0]; if (!b) return null; const t = b.querySelector('p').textContent.trim(); b.click(); return t })()`)
  await wait(1400)
  const note = await ev(`document.querySelector('[data-testid="swap-knock-on"]')?.textContent.trim() ?? ''`)
  await openDay(failDate); const now = await ev(MEALS)
  failed = { picked, was: was?.dinner?.name, now: now?.dinner?.name, note }
}
await shoot('swap-knock-on-not-saved')
check('4a. the fixture binds: a dinner was picked and the swap did not land (no pool rows to swap in)', !!failed?.picked && failed.picked !== failed.was && failed.now === failed.was, failed)
check('4b. ...so the note says it did not save, and names no meal it changed', !!failed && /didn't save/.test(failed.note) && !/becomes|changed too|is now/.test(failed.note), failed)

// --- 6. TODAY's swap put back puts the DAY back (QA walk, 10 Nov 2026) -----------------------------------------------
// On the deep pool, swapping a meal re-sized the others; Undo brought the dish back PINNED, so the others stayed
// re-sized and a new "to fit around your change" line appeared over a swap that had just been undone.
// 11 Dec 2026: on the deep pool every swap keeps the day within 10% and is held quietly (the grade), so the case runs on
// the ?bigswap page, whose one bigger lunch re-sizes the others (INPUT only; the swap and its Undo are the app's).
await send('Page.navigate', { url: `http://127.0.0.1:${port}/?tour=off&week=1&bigswap=1&daymove=1&regen=1&n=6#/tab/nutrition` })
for (let i = 0; i < 60; i++) { if (await ev(`!!document.querySelector('[data-meal-name]')`)) break; await wait(200) }
await wait(1200)
const todayWas = await ev(MEALS)
let six = null
// 11 Dec 2026: a swap that keeps the day within 10% is held quietly (the grade), so the first option of each meal no
// longer re-sizes; up to six options a meal are tried, found by the property, never named.
six_search: for (const slot of ['breakfast', 'lunch', 'dinner', 'snack']) for (let opt = 0; opt < 6; opt++) {
  if (!todayWas?.[slot]) continue
  await ev(`(() => { const r = document.querySelector('[data-meal-name="${slot}"]')?.closest('[data-meal-row]'); r?.querySelector('button:not([data-meal-tick])')?.click() })()`); await wait(350)
  await ev(`(() => { const r = document.querySelector('[data-meal-name="${slot}"]')?.closest('[data-meal-row]'); [...(r?.querySelectorAll('button') ?? [])].find(x => /^Swap/.test(x.textContent.trim()))?.click() })()`); await wait(300)
  const picked = await ev(`(() => { const r = document.querySelector('[data-meal-name="${slot}"]')?.closest('[data-meal-row]'); const bs = r ? [...r.querySelectorAll('button')].filter(x => x.querySelector('p.line-clamp-2') && !x.disabled) : []; const big = bs.find(x => x.querySelector('p').textContent.trim() === 'Big rice bowl'); const b = ${opt} === 0 && big ? big : bs[${opt}]; if (!b) return null; const t = b.querySelector('p').textContent.trim(); b.click(); return t })()`)
  if (!picked) { await ev(`document.querySelector('[data-testid="swap-undo"]')?.click()`); await wait(300); break }
  await wait(1500)
  const after = await ev(MEALS)
  const others = Object.keys(todayWas).filter(k => k !== slot)
  const resized = others.some(k => after?.[k]?.kcal !== todayWas[k]?.kcal || after?.[k]?.name !== todayWas[k]?.name)
  if (!picked || !resized) { await ev(`document.querySelector('[data-testid="swap-undo"]')?.click()`); await wait(1200); continue }
  await ev(`document.querySelector('[data-testid="swap-undo"]')?.click()`)
  await wait(1500)
  const now = await ev(MEALS)
  const held = await ev(HELD)
  six = { slot, picked, resized, was: todayWas, now, held, said: await ev(`document.querySelector('[data-testid="swap-knock-on"]')?.textContent.trim() ?? ''`) }
  break six_search
}
check('6a. the fixture binds: a swap of today\'s meal that re-sized the others was found', !!six, todayWas)
check('6b. Undo puts the WHOLE DAY back: every meal\'s dish and size as before the swap', !!six && JSON.stringify(six.now) === JSON.stringify(six.was), six && { was: six.was, now: six.now })
check('6c. ...and no "to fit around your change" line over a swap that was undone', !!six && !six.held, six?.held)
await shoot('swap-knock-on-today-undo')

// --- 7. No Regenerate on a meal already eaten (QA walk, 10 Nov 2026) ------------------------------------------------
await send('Page.navigate', { url: `http://127.0.0.1:${port}/?tour=off&daymove=1&regen=1&deep=1&n=7#/tab/nutrition` })
for (let i = 0; i < 60; i++) { if (await ev(`!!document.querySelector('[data-meal-name]')`)) break; await wait(200) }
await wait(1200)
const openSheet7 = async slot => { await ev(`(() => { const r = document.querySelector('[data-meal-name="${slot}"]')?.closest('[data-meal-row]'); r?.querySelector('button:not([data-meal-tick])')?.click() })()`); await wait(500) }
await openSheet7('breakfast')
const regenBefore = await ev(`!!document.querySelector('[data-meal-sheet-root] [data-meal-regenerate]')`)
await ev(`document.querySelector('[data-meal-sheet-root] [data-meal-log]')?.click()`); await wait(1500)
if (!(await ev(`!!document.querySelector('[data-meal-sheet-root]')`))) await openSheet7('breakfast')
const logged7 = await ev(`/Logged/.test(document.querySelector('[data-meal-sheet-root] [data-meal-log]')?.textContent ?? '')`)
const regenAfter = await ev(`!!document.querySelector('[data-meal-sheet-root] [data-meal-regenerate]')`)
check('7a. an uneaten meal offers Regenerate (the control)', regenBefore === true)
check('7b. once eaten, its sheet offers no Regenerate', logged7 === true && regenAfter === false, { logged7, regenAfter })
await shoot('swap-knock-on-eaten-no-regenerate')

console.log(`\n${ran} checks ran.`)
console.log(failures === 0 ? '\nA swap keeps the other dishes and says what it re-sized.\n' : `\n${failures} check(s) FAILED.\n`)
ws.close(); chrome.kill(); server.close()
process.exit(failures === 0 ? 0 : 1)
