// ---------------------------------------------------------------------------
// THE REST, FROM START TO FINISH, ON THE WHOLE APP (22 Dec 2026, his "fix how rest timers show. Because some times when
// the rest timer has finished the message sits awkwardly in the middle of the screen until I dismiss it").
//
// app-boot.html boots App.tsx with ?clock-runs, so a rest counts down and ends as on a phone. What is asked is what he
// SEES: where the bar is, what is on top of what, whether anything moved, and that it goes without him.
//   A. counting: one bar, full width, on the tab bar, clear of the Log set button; 15 second steps
//   B. finished: the same box, "Rest done · Set 2", said once; gone by itself in about ten seconds
//   C. every other tab, and the chat with its composer and the keyboard up
//   D. the app away when it ended: shown on the way back, unless it is more than five minutes old
//   E. a tap goes to that set, from another tab, with the keyboard down
//   F. the row under the set: same box when done; nothing under his thumb moves when it goes, at the page's top too
//   G. a set box tapped, or a set logged, clears it at once; NOW stays on the lift he is doing
//   H. a rest between warm-ups, and the keyboard up over a set's box
//   I. after the session's last set: no rest, and the fixed button is Finish session
//   J. his own workout: the lift's name, never a code; it goes with Finish
//   K. 360 px wide with 20px text: nothing over anything, nothing cut; reduced motion; a light theme
// WHAT THIS DOES NOT PROVE: the chime and buzz, a real keyboard, iOS (Chromium only). PORT 9640.
// ---------------------------------------------------------------------------
import { readFileSync } from 'fs'
import { startDriver } from './driver-kit.mjs'

const d = await startDriver({ port: 9640, page: 'app-boot.html', name: 'rest-bar', timeoutMs: 420_000 })
const { send, ev, check, until, wait, go, shoot, finish } = d
// The page is the one in front, as on a phone: without it a box takes the focus and no focus event is sent.
await send('Emulation.setFocusEmulationEnabled', { enabled: true })
// A PRETEND SOFT KEYBOARD (__kb(px) shrinks the visual viewport, as a phone's does) and a pretend pocket (__pocket(on)).
await send('Page.addScriptToEvaluateOnNewDocument', { source: `(() => {
  const vv = new EventTarget(); let kb = 0
  Object.defineProperties(vv, { height: { get: () => innerHeight - kb }, width: { get: () => innerWidth }, offsetTop: { get: () => 0 }, offsetLeft: { get: () => 0 }, scale: { get: () => 1 }, pageTop: { get: () => scrollY }, pageLeft: { get: () => 0 } })
  Object.defineProperty(window, 'visualViewport', { get: () => vv })
  window.__kb = px => { kb = px; vv.dispatchEvent(new Event('resize')) }
  let away = false
  Object.defineProperty(document, 'visibilityState', { get: () => away ? 'hidden' : 'visible' })
  Object.defineProperty(document, 'hidden', { get: () => away })
  window.__pocket = on => { away = on; document.dispatchEvent(new Event('visibilitychange')) }
  window.__font = null
  document.addEventListener('DOMContentLoaded', () => { const px = new URLSearchParams(location.search).get('font'); if (px) document.documentElement.style.fontSize = px + 'px' })
})()` })

const rect = sel => ev(`(() => { const e = document.querySelector(${JSON.stringify(sel)}); if (!e) return null; const r = e.getBoundingClientRect(); return { top: Math.round(r.top * 10) / 10, bottom: Math.round(r.bottom * 10) / 10, left: Math.round(r.left), right: Math.round(r.right), h: Math.round(r.height * 10) / 10 } })()`)
const bar = () => rect('[data-testid="rest-bar"]')
const words = () => ev(`document.querySelector('[data-testid="rest-done-words"]')?.textContent ?? null`)
const spoken = () => ev(`document.querySelector('[data-testid="rest-spoken"]')?.textContent ?? null`)
const has = sel => ev(`!!document.querySelector(${JSON.stringify(sel)})`)
/** Is the middle of this really what a thumb would hit? */
const onTop = sel => ev(`(() => { const e = document.querySelector(${JSON.stringify(sel)}); if (!e) return false; const r = e.getBoundingClientRect(); const hit = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2); return !!hit && (e.contains(hit) || hit.contains(e)) })()`)
const tapAt = async (x, y) => { for (const type of ['mousePressed', 'mouseReleased']) await send('Input.dispatchMouseEvent', { type, x, y, button: 'left', clickCount: 1 }) }
const tapOn = async (sel, { scroll = false } = {}) => {
  const at = await ev(`(() => { const e = document.querySelector(${JSON.stringify(sel)}); if (!e) return null; ${scroll ? "e.scrollIntoView({ block: 'center', behavior: 'instant' });" : ''} const r = e.getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + r.height / 2 } })()`)
  if (!at) return false
  await tapAt(at.x, at.y); return true
}
const tab = async t => { await ev(`location.hash = '#/tab/${t}'`); await wait(1300) }
const top = async () => { await ev(`scrollTo({ top: 0, behavior: 'instant' })`); await wait(500) }
const record = () => ev(`(() => { const k = Object.keys(localStorage).find(k => k.startsWith('fitplan_active_session_v1:')); return k ? Object.values(JSON.parse(localStorage.getItem(k)))[0] ?? null : null })()`)
const leftSeconds = async () => { const r = await record(); return r?.restEndsAt ? await ev(`-(Date.now() - Date.parse(${JSON.stringify(r.restEndsAt)})) / 1000`) : null }
/** The rest runs out: the page's clock is moved to just before its end, and it ends while he watches. */
const runOut = async (past = 1) => { const left = await leftSeconds(); await ev(`__clockAhead(${(left ?? 0) + past})`); await until(() => ev(`document.querySelector('[data-rest-state="done"]') ? 1 : 0`), v => v === 1, 12) }
const NEXT = '[data-next-set-button]'
/** The fixed button, as he uses it: types what it asks for, then presses. Returns what it said. */
const logNext = async () => {
  for (let i = 0; i < 3; i++) {
    const said = await ev(`document.querySelector('${NEXT}')?.textContent ?? null`)
    if (!said) return null
    await tapOn(NEXT); await wait(1100)
    if (!/type the/.test(said)) return said
    await ev(`(() => { const e = document.activeElement; if (!(e instanceof HTMLInputElement)) return; const set = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set; set.call(e, ${JSON.stringify(/reps/.test(said) ? '8' : '10')}); e.dispatchEvent(new Event('input', { bubbles: true })); e.blur() })()`)
    await wait(500)
  }
  return null
}
const open = async (query = '', { start = true } = {}) => {
  await go(`&clear-storage&session-day&no-cardio&clock-runs${query}`)
  await until(() => ev(`document.querySelectorAll('nav button').length > 3`), v => v === true, 80)
  await wait(1000); await tab('exercise')
  await until(() => ev(`document.querySelectorAll('[data-exercise-name]').length > 0`), v => v === true, 40)
  if (start) { await ev(`[...document.querySelectorAll('button')].find(b => b.textContent.trim() === 'Start session')?.click()`); await wait(700) }
}
const X = 'Incline Dumbbell Press'
/** Where the tab bar starts, at 390 × 844. It floats (the body look, 1 Jan 2027): the box ends 8 px over its glass and the
 *  box's own ground carries on behind it, so nothing of the page shows between the two or under them. */
const nav = { top: 772 }
const ground = () => ev(`(() => { const g = document.querySelector('[data-rest-ground]'); if (!g) return null; const r = g.getBoundingClientRect(); const at = document.elementsFromPoint(8, 776); return { top: Math.round(r.top), bottom: Math.round(r.bottom), left: r.left, right: r.right, solid: getComputedStyle(g).backgroundColor, covers: at.includes(g) || !at.some(e => e.closest('main')) } })()`)
const cardOf = name => `[...document.querySelectorAll('[data-exercise-name]')].find(e => e.dataset.exerciseName === ${JSON.stringify(name)})`
const rowTop = n => ev(`(() => { const r = ${cardOf(X)}?.querySelectorAll('[data-testid="working-row"]')[${n - 1}]; return r ? Math.round(r.getBoundingClientRect().top * 10) / 10 : null })()`)
/** Open a lift and log its set `n` by its own tick, at a weight typed in. */
const logByRow = async (name, n) => {
  if (!(await ev(`!!${cardOf(name)}?.querySelector('[data-testid="working-row"]')`))) { await ev(`${cardOf(name)}?.querySelector('[role="button"]')?.click()`); await wait(600) }
  await ev(`(() => { const row = ${cardOf(name)}.querySelectorAll('[data-testid="working-row"]')[${n - 1}]; const e = row.querySelector('input'); if (row.dataset.needsWeight === 'true') { const set = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set; set.call(e, '10'); e.dispatchEvent(new Event('input', { bubbles: true })) } })()`)
  await wait(300)
  for (let i = 0; i < 2; i++) { await ev(`[...${cardOf(name)}.querySelectorAll('button')].find(b => b.getAttribute('aria-label') === 'Save set ${n}')?.click()`); await wait(500) }
}

// SECTIONS=GJ runs those alone (for a mutation of what they hold); a real run is all of them.
const on = letters => !process.env.SECTIONS || [...letters].some(l => process.env.SECTIONS.includes(l))

if (on('ABC')) {
console.log('\n  A. COUNTING: ONE BAR, ON THE TAB BAR')
await open()
const first = await logNext(); await top()
const a = await bar()
const log = await rect(NEXT)
check('A0. a set is logged with the big button', /^Log set 1/.test(first ?? ''), first)
check('A0b. the tab bar is where every check below takes it to be', (await rect('nav[aria-label="Primary"]'))?.top === nav.top)
check('A1. the bar sits exactly on the tab bar, edge to edge: nothing shows through under it', !!a && Math.abs(a.bottom - nav.top) <= 1 && a.left === 0 && a.right === 390, { a, nav })
const g1 = await ground()
check('A1b. its ground carries on behind the floating tab bar to the foot of the screen, edge to edge', !!g1 && !!a && g1.top <= Math.ceil(a.bottom) && g1.bottom >= 844 && g1.left === 0 && g1.right === 390 && !/, 0\)$|transparent/.test(g1.solid), g1)
check('A2. it is slim (80 px at most)', !!a && a.h <= 80, a)
check('A3. the Log set button is above it, untouched, and is what a thumb hits', !!a && !!log && log.bottom <= a.top && await onTop(NEXT), { log, a })
check('A4. there is one rest on screen, not two', (await ev(`document.querySelectorAll('[data-testid="rest-bar"]').length`)) === 1 && !(await ev(`(() => { const r = document.querySelector('[data-testid="inline-rest"]')?.getBoundingClientRect(); return !!r && r.bottom < ${log?.top ?? 0} && r.top > 0 })()`)))
check('A5. the time is big enough to read from a bench (36 px or more)', (await ev(`parseFloat(getComputedStyle(document.querySelector('[data-testid="rest-bar-clock"]')).fontSize)`)) >= 36)
check('A6. it says what comes next, by name', /set 2 next · Standing Band Hip Abduction/.test(await ev(`document.querySelector('[data-testid="rest-bar"]').innerText`)))
const before15 = await leftSeconds(); await tapOn('[data-testid="rest-bar"] [aria-label="Rest 15 seconds more"]'); await wait(300)
const after15 = await leftSeconds()
check('A7. +15 adds fifteen seconds', Math.abs(after15 - before15 - 15) < 3 && after15 > before15 + 10, { before15, after15 })
await shoot('rest-bar-counting')

console.log('\n  B. FINISHED: THE SAME BAR, THEN GONE')
await runOut()
const b = await bar()
check('B1. IN THE SAME PLACE AT THE SAME HEIGHT: nothing jumped', !!a && !!b && a.top === b.top && a.h === b.h, { a, b })
check('B2. it says "Rest done · Set 2", large and whole', (await words()) === 'Rest done · Set 2' && await ev(`(() => { const w = document.querySelector('[data-testid="rest-done-words"]'); const r = document.createRange(); r.selectNodeContents(w); const t = r.getBoundingClientRect(); const x = document.querySelector('[data-testid="rest-bar-close"]').getBoundingClientRect(); return parseFloat(getComputedStyle(w).fontSize) >= 20 && t.right <= x.left && t.left >= 0 })()`), await words())
check('B3. there is no Dismiss and no dead −15 to press', !(await ev(`/Dismiss|Rest complete|Start next set/.test(document.body.innerText)`)) && !(await ev(`[...document.querySelectorAll('[data-testid="rest-bar"] button')].some(b => /15|Skip/.test(b.textContent) && getComputedStyle(b).visibility !== 'hidden')`)))
check('B4. a screen reader is told once, politely', (await spoken()) === 'Rest done. Set 2. Standing Band Hip Abduction.' && (await ev(`(() => { const e = document.querySelector('[data-testid="rest-spoken"]'); return e.getAttribute('aria-live') === 'polite' && document.querySelectorAll('[aria-live] [data-testid="rest-bar"], [role="alert"] [data-testid="rest-bar"]').length === 0 })()`)), await spoken())
check('B5. it is still the Log set button above it that a thumb hits', await onTop(NEXT))
await shoot('rest-bar-done')
await wait(5500)
check('B6. it is still up after six seconds, long enough to look over', !!(await bar()))
await wait(6500)
check('B7. AND IT GOES BY ITSELF, with nothing pressed', !(await bar()) && !(await has('[data-rest-state]')))
check('B8. ...for good: it is gone from storage too', !(await record())?.restEndsAt && (await record())?.status === 'running')

console.log('\n  C. EVERY OTHER TAB')
await logNext()
await runOut(-8)
await tab('dashboard')
const c1 = await bar()
check('C1. on Home it is on the tab bar, and names the next lift', !!c1 && Math.abs(c1.bottom - nav.top) <= 1 && /next: Barbell Squats/.test(await ev(`document.querySelector('[data-testid="rest-bar"]').innerText`)), c1)
await tab('chat')
await runOut()
const c2 = await bar()
const composer = await rect('textarea')
check('C2. in the chat it is under the composer, never over it', !!c2 && !!composer && composer.bottom <= c2.top && await onTop('textarea'), { c2, composer })
check('C3. it says the next lift, by name', (await words()) === 'Rest done · Next lift' && /Barbell Squats/.test(await ev(`document.querySelector('[data-testid="rest-bar"]').innerText`)), await words())
await tapOn('textarea'); await ev(`__kb(300)`); await wait(500)
const c4 = await bar(); const composerUp = await rect('textarea')
check('C4. with the keyboard up it is one thin line on the keys, under the composer', !!c4 && Math.abs(c4.bottom - (844 - 300)) <= 1 && c4.h <= 48 && !!composerUp && composerUp.bottom <= c4.top, { c4, composerUp })
await shoot('rest-bar-chat-keyboard')
await ev(`(() => { document.activeElement.blur(); __kb(0) })()`)

}

if (on('D')) {
console.log('\n  D. THE PHONE IN A POCKET WHEN IT ENDED')
await open(); await logNext(); await top()
await ev(`__pocket(true)`); await runOut(); await wait(11500)
check('D1. seconds nobody was looking do not count: it is still there', (await ev(`document.querySelector('[data-rest-state]')?.dataset.restState ?? null`)) === 'done')
await ev(`__pocket(false)`); await wait(1500)
check('D2. back on the screen it says so', !!(await bar()) && (await words()) === 'Rest done · Set 2')
await wait(10500)
check('D3. ...and then goes', !(await bar()))
await logNext(); await ev(`__pocket(true)`); await runOut(301); await ev(`__pocket(false)`); await wait(1500)
check('D4. more than five minutes old, it is not shown at all', !(await has('[data-rest-state]')) && !(await record())?.restEndsAt)

}

if (on('EF')) {
console.log('\n  E. A TAP GOES TO THAT SET')
await open(); await logByRow(X, 1); await tab('dashboard'); await runOut()
check('E0. the finished bar is on Home, and the whole of it can be pressed', await onTop('[data-testid="rest-bar-go"]') && (await rect('[data-testid="rest-bar-go"]'))?.h >= 44)
await tapOn('[data-testid="rest-bar-go"]'); await wait(2500)
const target = await rowTop(2)
check('E1. it opens Exercise with that set on the screen, clear of the bars', (await ev('location.hash')).startsWith('#/tab/exercise') && target != null && target > 60 && target < 640, target)
check('E2. the focus is on that set\'s tick, so the keyboard stays down', (await ev(`document.activeElement?.getAttribute('aria-label')`)) === 'Save set 2' && await ev(`document.activeElement.closest('[data-exercise-name]').dataset.exerciseName === ${JSON.stringify(X)}`), await ev(`document.activeElement?.getAttribute('aria-label') ?? document.activeElement?.tagName`))
check('E3. ...and the bar has gone', !(await has('[data-rest-state]')))

console.log('\n  F. THE ROW UNDER THE SET')
await logByRow(X, 2)
await ev(`(() => { const r = document.querySelector('[data-testid="inline-rest"]').getBoundingClientRect(); scrollBy({ top: r.top - 280, behavior: 'instant' }) })()`); await wait(500)
const f1 = await rect('[data-testid="inline-rest"]'); const f1row = await rowTop(3)
check('F1. on screen it is the row, and the bar stands aside', !!f1 && !(await bar()), f1)
await runOut()
const f2 = await rect('[data-testid="inline-rest"]')
check('F2. FINISHED, THE SAME BOX: same top, same height, and set 3 has not moved', !!f2 && f1.top === f2.top && f1.h === f2.h && (await rowTop(3)) === f1row, { f1, f2, f1row, now: await rowTop(3) })
check('F3. it says "Rest done · Set 3"', (await words()) === 'Rest done · Set 3', await words())
await shoot('rest-row-done')
const gap = () => ev(`(() => { const r = ${cardOf(X)}.querySelectorAll('[data-testid="working-row"]'); return Math.round(r[2].getBoundingClientRect().top - r[1].getBoundingClientRect().bottom) })()`)
const f4gap = await gap()
await wait(11500)
const f4row = await rowTop(3)
check('F4. IT FOLDS AWAY AND SET 3 STAYS UNDER HIS THUMB (moved less than 1 px)', !(await has('[data-testid="inline-rest"]')) && Math.abs(f4row - f1row) < 1, { was: f1row, now: f4row })
check('F4b. ...and it leaves no hole: the space it took has closed up', f4gap - (await gap()) >= f1.h, { f4gap, now: await gap(), row: f1.h })
// AT THE TOP OF THE PAGE there is nothing to scroll back: everything above the row is taken away, so the page cannot move.
await open(); await logByRow(X, 1)
await ev(`(() => { const s = document.createElement('style'); s.textContent = '[data-testid="exercise-hero"], [data-testid="week-strip"] { display: none }'; document.head.append(s); const row = document.querySelector('[data-testid="inline-rest"]'); let e = row.closest('[data-exercise-name]'); while (e && e.tagName !== 'MAIN') { for (let p = e.previousElementSibling; p; p = p.previousElementSibling) p.style.display = 'none'; e = e.parentElement } scrollTo({ top: 0, behavior: 'instant' }) })()`)
await wait(600)
const f5row = await rowTop(2); const f5scroll = await ev('scrollY')
await runOut(); await wait(11500)
check('F5. ...even at the very top of a page, where it cannot be scrolled back', f5scroll === 0 && !(await has('[data-testid="inline-rest"]')) && Math.abs((await rowTop(2)) - f5row) < 1, { was: f5row, now: await rowTop(2), f5scroll })

}

if (on('G')) {
console.log('\n  G. HE GETS ON WITH IT')
await open(); await logByRow(X, 1)
await ev(`(() => { const r = document.querySelector('[data-testid="inline-rest"]').getBoundingClientRect(); scrollBy({ top: r.top - 300, behavior: 'instant' }) })()`); await wait(400)
await runOut()
const g1row = await rowTop(2)
const g1 = await ev(`(async () => { const box = ${cardOf(X)}.querySelectorAll('[data-testid="working-row"]')[1].querySelector('input[data-set-box]'); box.focus(); /* before the next frame, so the page's own slide to the middle has not begun */ for (let i = 0; i < 20; i++) await null; return { gone: !document.querySelector('[data-rest-state]'), top: Math.round(${cardOf(X)}.querySelectorAll('[data-testid="working-row"]')[1].getBoundingClientRect().top * 10) / 10 } })()`)
check('G1. a tap in the next set\'s box clears it at once, and the box does not move from under the finger', !!g1?.gone && Math.abs(g1.top - g1row) < 6, { was: g1row, ...g1 })
await wait(900)
const g2 = await rowTop(2)
check('G2. ...and the box is then brought to the middle, as a tap on it always did', g2 > 250 && g2 < 560, g2)
await ev(`document.activeElement.blur()`)
await logByRow(X, 2); await runOut(); await logByRow(X, 3); await wait(300)
check('G3. a set logged clears the finished rest and starts its own', (await ev(`document.querySelectorAll('[data-rest-state]').length`)) === 1 && (await ev(`document.querySelector('[data-rest-state]').dataset.restState`)) === 'counting', await record())
// Squats part-done, then he moves on to another lift: when that lift's rest goes, NOW must not jump back to the squats.
await open(); await logByRow('Barbell Squats', 1); await logByRow(X, 1); await runOut(); await wait(11500)
check('G4. when the rest has gone, NOW and the Log button stay on the lift he is doing', !(await has('[data-rest-state]')) && (await ev(`document.querySelector('[data-exercise-now]')?.dataset.exerciseName`)) === X && /Incline/.test(await ev(`document.querySelector('${NEXT}')?.textContent ?? ''`)), await ev(`document.querySelector('${NEXT}')?.textContent`))

}

if (on('H')) {
console.log('\n  H. WARM-UPS, AND THE KEYBOARD OVER A SET')
await open(); await logNext(); await logNext()
const h0 = await logNext(); await runOut()
check('H1. between warm-ups it names the next warm-up', /^Log warm-up 1/.test(h0 ?? '') && (await words()) === 'Rest done · Warm-up 2', { h0, words: await words() })
await open(); await logByRow(X, 1)
await ev(`${cardOf(X)}.querySelectorAll('[data-testid="working-row"]')[2].querySelector('input[data-set-box]').focus()`); await ev(`__kb(320)`); await wait(900)
await ev(`(() => { const e = document.activeElement.getBoundingClientRect(); scrollBy({ top: e.top - 420, behavior: 'instant' }) })()`); await wait(400)
const h2 = await bar(); const boxAt = await ev(`Math.round(document.activeElement.getBoundingClientRect().bottom)`)
const rowSeen = await rect('[data-testid="inline-rest"]')
check('H2. typing in a set\'s box, one rest is on screen and it does not cover the box', (h2 ? boxAt <= h2.top && Math.abs(h2.bottom - (844 - 320)) <= 1 : !!rowSeen && rowSeen.top >= 0 && rowSeen.bottom <= boxAt), { h2, boxAt, rowSeen })
// Correcting set 1 while its rest runs: the row is under set 1, behind the keys, so the thin line has to say it.
await ev(`${cardOf(X)}.querySelectorAll('[data-testid="working-row"]')[0].querySelector('input[data-set-box]').focus()`); await wait(900)
await ev(`(() => { const e = document.activeElement.getBoundingClientRect(); scrollBy({ top: e.top - 440, behavior: 'instant' }) })()`); await wait(500)
const h3 = await bar(); const h3row = await rect('[data-testid="inline-rest"]')
check('H3. with the row hidden behind the keys, the rest is still on screen, on the keys', !!h3row && h3row.bottom > 844 - 320 + 20 && !!h3 && Math.abs(h3.bottom - (844 - 320)) <= 1 && h3.h <= 48, { h3, h3row })
await ev(`(() => { document.activeElement.blur(); __kb(0) })()`)
// With no rest and no timer the dock says how long the session has run. While he types it has nothing to say to him, and
// it sat on the row he was filling in (22 Dec 2026).
const sessionLine = () => rect('[data-testid="session-running"]')
await open(); await top()
const h4was = await sessionLine()
await ev(`${cardOf(X)}?.querySelector('[role="button"]')?.click()`); await wait(700)
await ev(`${cardOf(X)}.querySelectorAll('[data-testid="working-row"]')[0].querySelector('input[data-set-box]').focus()`); await ev(`__kb(320)`); await wait(900)
const h4typing = await sessionLine()
await ev(`(() => { document.activeElement.blur(); __kb(0) })()`); await wait(700)
check('H4. the running session\'s line stands down while he types, and comes back after', !!h4was && !h4typing && !!(await sessionLine()), { h4was, h4typing, after: await sessionLine() })

}

if (on('I')) {
console.log('\n  I. THE LAST SET OF THE SESSION')
await open()
let said = null, presses = 0, lastSaid = null
while (presses < 60 && (said = await logNext())) { lastSaid = said; presses++ ; if (await has('[data-testid="finish-fixed"]')) break }
check('I0. every set was logged with the one button', presses >= 20 && (await ev(`/(\\d+) of \\1 sets/.test(document.body.innerText)`)), { presses, lastSaid })
check('I1. NO REST STARTS after the session\'s last set', !(await has('[data-rest-state]')) && !(await record())?.restEndsAt)
const fin = await rect('[data-testid="finish-fixed"]')
check('I2. the same fixed button is now "Finish session", on screen and pressable', !!fin && fin.bottom <= nav.top && await onTop('[data-testid="finish-fixed"]') && (await ev(`document.querySelector('[data-testid="finish-fixed"]').textContent.trim()`)) === 'Finish session', fin)
await shoot('rest-finish-button')
const finishes = () => ev(`[...document.querySelectorAll('button')].filter(b => /Finish session/.test(b.textContent) && b.getBoundingClientRect().width > 0).length`)
check('I2b. ONE Finish on the whole page; the card says every set is logged', (await finishes()) === 1 && (await ev(`document.querySelector('[data-testid="hero-all-logged"]')?.textContent.trim() ?? null`)) === 'Every set is logged.', { finishes: await finishes() })
await tab('home'); await top()
const homeEnd = await ev(`(() => { const c = document.querySelector('[data-home-hero]'); return c ? { button: c.querySelector('[data-home-cta] button')?.textContent.trim() ?? null, words: c.innerText } : null })()`)
check('I2c. Home says Finish session too, never "Continue" with minutes left', homeEnd?.button === 'Finish session' && /Every set logged/.test(homeEnd.words) && !/min left/.test(homeEnd.words), homeEnd)
await shoot('rest-home-finish')
await ev(`document.documentElement.style.fontSize = '20px'`); await wait(400)
const line = await ev(`(() => { const e = document.querySelector('[data-home-top-line]'); return e ? [...e.querySelectorAll('span')].map(s => [s.innerText.trim(), s.scrollWidth > s.clientWidth + 1 && getComputedStyle(s).textOverflow === 'ellipsis', s.getBoundingClientRect().right > e.getBoundingClientRect().right + 1]) : null })()`)
check('I2d. ...whole with the phone\'s text made large, never "Every …"', !!line?.some(x => /^Every set logged$/.test(x[0])) && line.every(x => !x[1] && !x[2]), line)
await shoot('rest-home-finish-large'); await ev(`document.documentElement.style.fontSize = ''`)
await tab('exercise'); await until(() => rect('[data-testid="finish-fixed"]'), v => !!v, 20)
check('I3. nothing has been finished for him', (await record())?.status === 'running')
await wait(600); await tapOn('[data-testid="finish-fixed"]')
check('I4. it opens the app\'s own finish step', (await until(() => ev(`[...document.querySelectorAll('[role="dialog"]')].some(x => /Session (complete|saved)|sets left/i.test(x.innerText))`), v => v === true, 30)) === true)

}

if (on('J')) {
console.log('\n  J. HIS OWN WORKOUT')
const typeIn = (sel, v) => ev(`(() => { const e = document.querySelector(${JSON.stringify(sel)}); const set = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set; set.call(e, ${JSON.stringify(v)}); e.dispatchEvent(new Event('input', { bubbles: true })) })()`)
const ownWithRest = async () => {
  await open('', { start: false })
  await tapOn('[data-testid="own-start"]', { scroll: true }); await wait(500); await tapOn('[data-testid="own-choose-empty"]', { scroll: true }); await wait(1200)
  await typeIn('[data-testid="own-search"]', 'bench press'); await wait(600); await tapOn('[data-testid="own-search-result"]'); await wait(700)
  await typeIn('[data-testid="own-weight"]', '60'); await typeIn('[data-testid="own-reps"]', '8'); await wait(200); await tapOn('[data-testid="own-tick"]'); await wait(500)
  await tapOn('[data-testid="own-add-set"]'); await wait(300); await tapOn('[data-testid="own-rest-start"]'); await wait(500)
}
await ownWithRest()
const lift = await ev(`document.querySelector('[data-testid="own-lift"]').dataset.name`)
const j0 = await rect('[data-testid="own-rest-running"]')
await runOut()
check('J1. in the workout, done is the same box and names his set', JSON.stringify(j0) === JSON.stringify(await rect('[data-testid="own-rest-running"]')) && (await words()) === 'Rest done · Set 2', { j0, now: await rect('[data-testid="own-rest-running"]'), words: await words() })
await ev(`[...document.querySelectorAll('[data-testid="own-tick"]')][1].click()`); await wait(600)
check('J1b. his next set ticked there clears it at once', !(await has('[data-rest-state]')) && !(await record())?.restEndsAt)
await tapOn('[data-testid="own-add-set"]'); await wait(300)
await tapOn('[data-testid="own-rest-start"]'); await wait(300); await tapOn('[data-testid="own-close"]'); await wait(700); await tab('dashboard')
const j2 = await ev(`document.querySelector('[data-testid="rest-bar"]')?.innerText ?? ''`)
const homeOwn = await ev(`(() => { const c = document.querySelector('[data-home-hero]'); return c ? { button: c.querySelector('[data-home-cta] button')?.textContent.trim() ?? null, words: c.innerText } : null })()`)
check('J1c. two sets of his own workout leave the plan\'s session one to START, on Home', /^Start/.test(homeOwn?.button ?? '') && !/Continue|[1-9]\d* of \d+ sets/.test(homeOwn?.words ?? 'Continue'), homeOwn)
check('J2. on every tab the bar says the lift, never a code', j2.includes(lift) && /set 3 next/.test(j2) && !(await ev(`/own:|own-m/.test(document.body.innerText)`)), j2)
await runOut(); await tapOn('[data-testid="rest-bar-go"]'); await wait(2500)
check('J3. a tap on "Rest done" opens his workout again', await has('[data-testid="own-lift"]'))
await tapOn('[data-testid="own-rest-start"]', { scroll: true }); await wait(400)
check('J4. a rest is running when he finishes', !!(await record())?.restEndsAt)
await tapOn('[data-testid="own-finish"]', { scroll: true }); await wait(1500); await tapOn('[data-testid="own-done-close"]'); await wait(700)
check('J5. FINISH TAKES THE REST WITH IT', !(await record())?.restEndsAt && !(await has('[data-rest-state]')))

}

if (on('K')) {
console.log('\n  K. A SMALL PHONE WITH LARGE TEXT, LESS MOTION, A LIGHT THEME')
await send('Emulation.setDeviceMetricsOverride', { width: 360, height: 740, deviceScaleFactor: 2, mobile: true })
await send('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-reduced-motion', value: 'reduce' }] })
await open('&font=20'); await logByRow(X, 1); await top()
/** Every visible thing in the box: inside it, and none over another. */
const tidy = sel => ev(`(() => { const box = document.querySelector(${JSON.stringify(sel)}); if (!box) return ['not there']; const b = box.getBoundingClientRect(); const bad = []; const items = [...box.querySelectorAll('button, [data-testid$="-clock"], [data-testid="rest-done-words"]')].filter(e => getComputedStyle(e).visibility !== 'hidden' && !e.querySelector('[data-testid="rest-done-words"]')).map(e => { const t = document.createRange(); t.selectNodeContents(e); const r = e.tagName === 'BUTTON' ? e.getBoundingClientRect() : t.getBoundingClientRect(); return { n: e.textContent || e.getAttribute('aria-label'), l: r.left, r: r.right, t: r.top, b: r.bottom } }); for (const i of items) if (i.l < b.left - 1 || i.r > b.right + 1 || i.t < b.top - 1 || i.b > b.bottom + 1) bad.push('out: ' + i.n); for (const x of items) for (const y of items) if (x !== y && x.l < y.r - 1 && y.l < x.r - 1 && x.t < y.b - 1 && y.t < x.b - 1) bad.push(x.n + ' over ' + y.n); return items.length ? bad : ['empty'] })()`)
check('K1. the bar counting: the clock and the buttons are side by side, none cut', JSON.stringify(await tidy('[data-testid="rest-bar"]')) === '[]', await tidy('[data-testid="rest-bar"]'))
await shoot('rest-bar-small-counting')
check('K2. nothing slides for someone who asked for less motion', (await ev(`getComputedStyle(document.querySelector('[data-testid="rest-bar"] [aria-hidden]')).transitionProperty`)) === 'none')
await ev(`document.querySelector('[data-testid="inline-rest"]').scrollIntoView({ block: 'center', behavior: 'instant' })`); await wait(600)
check('K3. the row counting: the same', JSON.stringify(await tidy('[data-testid="inline-rest"]')) === '[]', await tidy('[data-testid="inline-rest"]'))
await shoot('rest-row-small-counting')
const k4 = await rect('[data-testid="inline-rest"]'); await runOut()
check('K4. the row done: the same box, nothing cut', JSON.stringify(k4) === JSON.stringify(await rect('[data-testid="inline-rest"]')) && JSON.stringify(await tidy('[data-testid="inline-rest"]')) === '[]', { k4, now: await rect('[data-testid="inline-rest"]'), tidy: await tidy('[data-testid="inline-rest"]') })
await top()
check('K5. the bar done: nothing cut', JSON.stringify(await tidy('[data-testid="rest-bar"]')) === '[]', await tidy('[data-testid="rest-bar"]'))
await shoot('rest-bar-small-done')
// EVERY THEME'S OWN COLOURS: the words and the clock on the bar and on the row, painted and read back, the bar's fill (RestBar's own .2) at
// its strongest. The big words need 3:1 and the quiet line 4.5:1.
const RATIO = `(() => {
  const root = getComputedStyle(document.documentElement)
  const c = document.createElement('canvas'); c.width = c.height = 1; const x = c.getContext('2d', { willReadFrequently: true })
  const paint = list => { x.clearRect(0, 0, 1, 1); for (const v of list) { x.fillStyle = v; x.fillRect(0, 0, 1, 1) } return [...x.getImageData(0, 0, 1, 1).data].slice(0, 3) }
  const lum = p => { const [r, g, b] = p.map(v => { v /= 255; return v <= .03928 ? v / 12.92 : ((v + .055) / 1.055) ** 2.4 }); return .2126 * r + .7152 * g + .0722 * b }
  const ratio = (a, b) => { const [h, l] = [lum(a), lum(b)].sort((p, q) => q - p); return (h + .05) / (l + .05) }
  const v = n => root.getPropertyValue(n).trim()
  const glow = a => 'rgba(' + v('--glow-rgb') + ',' + a + ')'
  const probe = document.createElement('p'); document.body.append(probe)
  const ink = cls => { probe.className = cls; return getComputedStyle(probe).color }
  const big = ink('text-primary-text'), quiet = ink('text-foreground/90'); probe.remove()
  const barDone = [v('--surface-deep'), v('--surface-raised'), glow(.2)], row = [v('--background'), v('--surface'), glow(.08)]
  return { big: Math.min(ratio(paint([...barDone, big]), paint(barDone)), ratio(paint([...row, big]), paint(row))), quiet: Math.min(ratio(paint([...barDone, quiet]), paint(barDone)), ratio(paint([...row, quiet]), paint(row))) }
})()`
const themeSrc = readFileSync(new URL('./theme-screens.mjs', import.meta.url), 'utf8')
const listed = name => [...(new RegExp(`const ${name} = [^\\n]*`).exec(themeSrc)?.[0] ?? '').matchAll(/'(\w+)'/g)].map(m => m[1])
const themes = listed('ALL'), light = listed('LIGHT')
const poor = []
for (const t of themes) {
  await ev(`(() => { const e = document.documentElement; e.dataset.theme = '${t}'; ${light.includes(t) ? "e.dataset.canvas = 'light'" : 'delete e.dataset.canvas'} })()`)
  const r = await ev(RATIO); if (!r || r.big < 3 || r.quiet < 4.5) poor.push([t, r])
}
check('K6. in every theme, light ones too, the words read (big 3:1, small 4.5:1)', themes.length >= 31 && light.length >= 11 && poor.length === 0, { themes: themes.length, poor })
}
await finish('The rest counts on the tab bar, says what is next in the same box, and goes without being asked.')
