// ---------------------------------------------------------------------------
// PUTTING ONE EXERCISE INTO A SESSION — on the real screen.
//
// scripts/test-exercise-add.ts holds the rules: which pool the list comes
// from, what the peer's programming does, which weeks a scope reaches. This
// holds the half no source check can — that at phone width the entry point is
// findable at the foot of the list, that the ranked options carry their
// reasons, that HER RULING reaches a thumb (the card states the new length
// before the tap, and nothing is taken out to pay for it), and that the added
// exercise is really in the session afterwards, in tier order, still there
// after leaving the tab.
//
// THE ORDER IS READ FROM data-exercise-name, not from a screenshot — the same
// rule session-edit.mjs keeps, for the same reason: a row's name lives in a
// truncating span, so innerText would pass on a truncation.
//
// PORT 9414. 9411 and 9386 are session-edit's and swap-request's; each driver
// needs its own or two runs in the same sweep fight over one browser.
// ---------------------------------------------------------------------------
import { createServer } from 'http'
import { readFileSync, existsSync, writeFileSync } from 'fs'
import { join, extname } from 'path'
import { spawn } from 'child_process'
const DIST = new URL('./dist/', import.meta.url).pathname
const T = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css' }
const server = createServer((q, r) => { const p = q.url.split('?')[0]; const f = join(DIST, p === '/' ? '/.tour-harness/real.html' : p); if (!existsSync(f)) { r.writeHead(404); r.end('nf'); return } r.writeHead(200, { 'Content-Type': T[extname(f)] ?? 'application/octet-stream' }); r.end(readFileSync(f)) })
await new Promise(r => server.listen(0, r)); const port = server.address().port
const chrome = spawn('/opt/pw-browsers/chromium', ['--headless=new', '--remote-debugging-port=9414', '--no-sandbox', '--disable-gpu', 'about:blank'], { stdio: 'ignore' })
const wait = ms => new Promise(r => setTimeout(r, ms)); let t
for (let i = 0; i < 80; i++) { try { const l = await fetch('http://127.0.0.1:9414/json/list').then(r => r.json()); const g = l.find(x => x.type === 'page'); if (g) { t = g.webSocketDebuggerUrl; break } } catch {} await wait(250) }
const ws = new WebSocket(t); await new Promise(r => ws.addEventListener('open', r, { once: true }))
let id = 0; const pend = new Map()
ws.addEventListener('message', e => { const m = JSON.parse(e.data); if (m.id && pend.has(m.id)) { pend.get(m.id)(m); pend.delete(m.id) } })
const send = (m, p = {}) => new Promise(r => { const i = ++id; pend.set(i, r); ws.send(JSON.stringify({ id: i, method: m, params: p })) })
const ev = async x => (await send('Runtime.evaluate', { expression: x, returnByValue: true, awaitPromise: true })).result?.result?.value
const shoot = async name => { const s = await send('Page.captureScreenshot', { format: 'png' }); writeFileSync(new URL(`./${name}.png`, import.meta.url).pathname, Buffer.from(s.result.data, 'base64')) }
await send('Page.enable'); await send('Runtime.enable')
await send('Emulation.setDeviceMetricsOverride', { width: 390, height: 844, deviceScaleFactor: 2, mobile: true })

let failures = 0
const check = (name, ok, detail) => {
  if (ok) console.log(`    ✓ ${name}`)
  else { failures++; console.error(`    ✗ ${name}${detail !== undefined ? ` — ${JSON.stringify(detail).slice(0, 400)}` : ''}`) }
}

const rectOf = sel => ev(`(() => { const n = document.querySelector(${JSON.stringify(sel)}); if (!n) return null; n.scrollIntoView({ block: 'center' }); const r = n.getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + r.height / 2 } })()`)
const tap = async sel => { const r = await rectOf(sel); if (!r) return false; await wait(120); const r2 = await rectOf(sel); for (const type of ['mouseMoved', 'mousePressed', 'mouseReleased']) await send('Input.dispatchMouseEvent', { type, x: r2.x, y: r2.y, button: type === 'mouseMoved' ? 'none' : 'left', clickCount: 1 }); return true }
const has = sel => ev(`!!document.querySelector(${JSON.stringify(sel)})`)
const text = sel => ev(`(document.querySelector(${JSON.stringify(sel)})?.textContent ?? '').trim()`)
const order = () => ev(`[...document.querySelectorAll('[data-exercise-name]')].map(n => n.getAttribute('data-exercise-name'))`)
// POLLED, NEVER GUESSED AT WITH A FIXED WAIT — the confirm writes through a
// fake Supabase and re-reads, and a wait long enough on this machine is a
// flake on a slower one.
const until = async (fn, pred, tries = 25) => { let v = await fn(); for (let i = 0; i < tries && !pred(v); i++) { await wait(300); v = await fn() } return v }
// THE MATCHING HAPPENS IN NODE, NOT IN THE PAGE. The first version built the
// regex inside the evaluated string and the escaping ate it, so the header
// read as empty and three checks failed against the driver, not the app.
const headerMinutes = async () => {
  // RE-ANCHORED 10 Oct 2026 (design handoff 2c): the length left the week row
  // for the hero's meta line ("7 exercises · ~48 min"). "The first button with
  // a ~N min" became the warm-up row and read its 7 minutes.
  // RE-ANCHORED 12 Nov 2026 (Exercise Week X1): the length is the Today card's time.
  const header = await text('[data-testid="hero-length"]')
  const m = /~\s*(\d+)\s*min/.exec(header)
  return { note: await text('[data-testid="session-length-note"]'), header, mins: m ? Number(m[1]) : NaN }
}

console.log('\nADDING ONE EXERCISE — on the screen\n')
await send('Page.navigate', { url: `http://127.0.0.1:${port}/?tour=off#/tab/exercise` })
await wait(4500)

const start = await order()
check('0. today shows a real session', Array.isArray(start) && start.length >= 3, start)
const before = await headerMinutes()
check('0b. the header states a length', Number.isFinite(before.mins), before)

// --- the entry point ------------------------------------------------------
// RE-ANCHORED 30 Oct 2026 ("less is more", her "Move things"): the two ways to add sit behind one "＋ Add".
// RE-ANCHORED 31 Oct 2026 (Exercise 2a): the "＋ Add" disclosure gave way to the design's foot — "Add exercise" is
// the one button there, in view without a tap first, and the old disclosure is gone.
check('1a. "Add exercise" is at the foot of the list, one tap, with no "＋ Add" in front of it',
  (await has('[data-testid="add-exercise"]')) && !(await has('[data-testid="add-open"]'))
  && (await ev(`/^Add exercise$/.test(document.querySelector('[data-testid="add-exercise"]')?.textContent.trim() ?? '')`)))
// HER 6 SEP RULE, still holding: one entry point per dialog. The plan edit and
// the logging affordance are both there and are different buttons with
// different words, so neither can be mistaken for the other.
const feet = await ev(`[...document.querySelectorAll('[data-testid="session-foot-actions"] button')].map(b => b.textContent.trim())`)
check('1b. ...beside, and distinct from, "I also did…" (unplanned work)',
  feet.filter(t => /^add exercise$/i.test(t)).length === 1 && feet.some(t => /^I also did…$/.test(t)), feet)

// STACKED, NOT SIDE BY SIDE. Both are plain <button>s, which are inline, so
// the second one landed on the same line as the first and the screen read
// "＋ Add an exercise＋ Add unplanned work" — one run-on string with abutting
// tap targets, on a screen meant to be used one-handed in a gym. Every check
// was green; a screenshot found it. Compared by top edge rather than by any
// class name, so a different layout that still stacks them passes.
const footTops = await ev(`['add-exercise', 'add-unplanned'].map(id => { const n = document.querySelector('[data-testid="' + id + '"]'); return n ? Math.round(n.getBoundingClientRect().top) : null })`)
check('1c. ...on its own line, not run together with it',
  Array.isArray(footTops) && footTops.every(t => t != null) && footTops[1] - footTops[0] >= 16, footTops)

check('2a. tapping it opens the sheet', (await tap('[data-testid="add-exercise"]')) && (await until(() => has('[data-testid="add-exercise-sheet"]'), v => v)))
await shoot('exercise-add-1-suggestions')

// --- the ranked list ------------------------------------------------------
const cands = await ev(`[...document.querySelectorAll('[data-add-candidate]')].map(n => n.getAttribute('data-add-candidate'))`)
check('2b. it offers something', Array.isArray(cands) && cands.length > 0, cands)
check('2c. nothing already in the session is offered',
  (cands ?? []).every(c => !start.includes(c)), (cands ?? []).filter(c => start.includes(c)))
const reasons = await ev(`[...document.querySelectorAll('[data-add-candidate]')].map(n => n.textContent.trim())`)
check('2d. every option says why it is there — chosen, not shuffled',
  (reasons ?? []).every(t => /least work|among the least|like the rest of this session/i.test(t)), (reasons ?? [])[0])
check('2e. the search box reaches the whole catalogue', await has('[data-testid="add-exercise-search"]'))

// --- her ruling, on the screen -------------------------------------------
const picked = cands[0]
check('3a. picking one moves to the confirm step', (await tap(`[data-add-candidate=${JSON.stringify(picked)}]`)) && (await until(() => has('[data-scope="today"]'), v => v)))
const lengthLine = await until(() => text('[data-testid="add-length"]'), v => v.length > 0)
check('3b. the card states the session\'s new length BEFORE the tap', /\d+ min/.test(lengthLine), lengthLine)
// ASHLEY, 13 Sep 2026: "you asked for the exercise, so you get the exercise."
// The card must promise that nothing is quietly removed to pay for it.
check('3c. ...and says nothing else is taken out to make room',
  /nothing else is taken out|still inside the session length/i.test(lengthLine), lengthLine)
check('3d. the scope words are the ones the other sheets use',
  (await text('[data-scope="today"]')).startsWith('Just today')
  && (await text('[data-scope="permanent"]')).startsWith('Whole block'))
await shoot('exercise-add-2-confirm')

// The number on the card is the SAME estimator the header uses, so the two
// cannot disagree — the defect the shorten work found on 13 Sep, where a
// header said ~26 min beside a line claiming 20.
const cardMins = Number((/(\d+) min/.exec(lengthLine) ?? [])[1] ?? NaN)
check('3e. that number is above the length showing before the add',
  Number.isFinite(cardMins) && cardMins >= before.mins, { cardMins, was: before.mins })

// --- it actually lands ----------------------------------------------------
await tap('[data-scope="today"]')
const after = await until(order, o => Array.isArray(o) && o.includes(picked))
check('4a. the exercise is in the session afterwards', (after ?? []).includes(picked), after)
check('4b. ...and nothing else left it', (start ?? []).every(n => (after ?? []).includes(n)),
  (start ?? []).filter(n => !(after ?? []).includes(n)))
// TIER ORDER, NOT "NOT LAST". This used to assert the added exercise was not
// the last row, which is a proxy for the rule this driver's own header names —
// that it lands IN TIER ORDER. An exercise whose tier genuinely belongs at the
// end (a core or isolation lift) lands there correctly, and the proxy called
// that a defect: on 14 Sep the pick was Bird Dog and the check went red against
// an insertion that was right.
//
// Tier rank is not on screen — the row says "Accessory", not tier_3_isolation —
// and the added lift is not in the harness page's module-scope plan, so it is
// read off the LIVE mesocycle the page publishes after every edit.
const RANK = { tier_0_primer: 0, tier_1_primary: 1, tier_2_secondary: 2, tier_3_isolation: 3, tier_4_finisher: 4 }
const live = await until(() => ev(`window.__liveToday`), l => Array.isArray(l) && l.some(x => x.name === picked))
const at = (live ?? []).findIndex(x => x.name === picked)
const rankOf = x => (x.tier in RANK ? RANK[x.tier] : 3)
// Superset members are skipped: insertByTier deliberately nudges a slot PAST a
// labelled pair rather than landing between its halves, so a pair one tier
// heavier can legitimately sit above the new row.
const above = (live ?? []).slice(0, at).filter(x => !x.superset)
const below = (live ?? []).slice(at + 1).filter(x => !x.superset)
// BOTH DIRECTIONS, or the check cannot fail. "Nothing heavier above it" alone
// is satisfied by prepending; "nothing lighter below it" alone is satisfied by
// appending. Each mutation is caught by exactly one half.
check('4c. ...it landed in tier order, not just on the end',
  at >= 0
  && above.every(x => rankOf(x) <= rankOf(live[at]))
  && below.every(x => rankOf(x) >= rankOf(live[at])),
  { picked, at, order: (live ?? []).map(x => `${x.name}:${x.tier}`) })
const afterHeader = await until(headerMinutes, h => Number.isFinite(h.mins))
check('4d. the header now shows the longer session the card promised',
  afterHeader.mins === cardMins, { header: afterHeader.mins, card: cardMins })
await shoot('exercise-add-3-landed')

// --- and it survives leaving the tab --------------------------------------
await send('Page.navigate', { url: `http://127.0.0.1:${port}/?tour=off#/tab/home` })
await wait(1500)
await send('Page.navigate', { url: `http://127.0.0.1:${port}/?tour=off#/tab/exercise` })
await wait(3500)
const back = await until(order, o => Array.isArray(o) && o.length > 0)
check('5. it is still there after leaving the tab and coming back', (back ?? []).includes(picked), back)

// --- 6. A HARD STOP IS SHOWN, NEVER PICKABLE (his ruling 28 Nov 2026, "Stop it on the screen too") -----------------------
// A shoulder on the injuries list: in the add AND swap searches a move it rules out stays visible, greyed with the
// reason, and a tap does nothing; a move outside the stop is still picked as before.
await send('Page.navigate', { url: `http://127.0.0.1:${port}/?tour=off&mobility=1#/tab/exercise` })
await wait(4500)
const typeSearch = (sel, value) => ev(`(() => { const t = document.querySelector(${JSON.stringify(sel)}); if (!t) return false; const set = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set; set.call(t, ${JSON.stringify(value)}); t.dispatchEvent(new Event('input', { bubbles: true })); return true })()`)
const stopRows = () => ev(`[...document.querySelectorAll('[data-hard-stop]')].map(b => ({ name: b.getAttribute('data-add-candidate') ?? b.getAttribute('data-swap-candidate'), disabled: b.disabled, line: b.querySelector('[data-testid="hard-stop-line"]')?.textContent.trim() ?? '' }))`)
check('6a. the add sheet opens on a shoulder-injury profile', (await tap('[data-testid="add-exercise"]')) && !!(await until(() => has('[data-testid="add-exercise-sheet"]'), v => v)))
await typeSearch('[data-testid="add-exercise-search"]', 'press'); await wait(700)
const addStops = (await stopRows()) ?? []
check('6b. a move his shoulder rules out is LISTED, greyed (disabled), with the reason', addStops.length > 0 && addStops.every(r => r.disabled && / loads your .*shoulder.*, which your plan is protecting for your injuries, so it can't be picked\.$/.test(r.line)), addStops.slice(0, 3))
check('6c. ...while moves outside the stop are still pickable rows', (await ev(`[...document.querySelectorAll('[data-add-candidate]:not([data-hard-stop])')].filter(b => !b.disabled).length`)) > 0)
await shoot('exercise-add-hard-stop')
if (addStops[0]) await tap(`[data-add-candidate=${JSON.stringify(addStops[0].name)}]`)
await wait(700)
check('6d. tapping a stopped row picks nothing (no confirm step)', !(await has('[data-scope="today"]')))
for (const type of ['keyDown', 'keyUp']) await send('Input.dispatchKeyEvent', { type, key: 'Escape', code: 'Escape', windowsVirtualKeyCode: 27 })
await wait(700)
// THE SWAP SEARCH, the same rule.
const firstEx = (await order())?.[1]
if (!(await has(`[data-exercise-name=${JSON.stringify(firstEx)}] button[aria-label="Exercise options"]`))) { await tap(`[data-exercise-name=${JSON.stringify(firstEx)}] [role="button"], [data-exercise-name=${JSON.stringify(firstEx)}] .cursor-pointer`); await wait(700) }
await tap(`[data-exercise-name=${JSON.stringify(firstEx)}] button[aria-label="Exercise options"]`); await wait(500)
check('6e. the swap dialog opens', await tap('[data-testid="swap-exercise"]') && !!(await until(() => has('[data-testid="swap-dialog"]'), v => v)), firstEx)
if (await has('[data-testid="reason-skip"]')) { await tap('[data-testid="reason-skip"]'); await wait(600) }
await typeSearch('[data-testid="swap-dialog"] input[placeholder^="e.g."]', 'press'); await wait(700)
const swapStops = ((await stopRows()) ?? []).filter(r => r.name)
check('6f. the swap search greys the same stopped moves, with the reason', swapStops.length > 0 && swapStops.every(r => r.disabled && /which your plan is protecting for your injuries, so it can't be picked/.test(r.line)), swapStops.slice(0, 3))
if (swapStops[0]) await tap(`[data-swap-candidate=${JSON.stringify(swapStops[0].name)}]`)
await wait(700)
check('6g. ...and tapping one picks nothing', (await ev(`!![...document.querySelectorAll('[data-testid="swap-dialog"] button')].find(b => /^Swap to|^Use /.test(b.textContent.trim()))`)) === false && (await stopRows())?.length > 0)
await shoot('exercise-swap-hard-stop')

// --- 7. A NEAR-COPY HE PICKS GOES IN (his ruling 28 Nov 2026, "Yes, with a note") ---------------------------------------
// The add search finds a version of a plan lift (a paused bench press), says whose version it is and the plan's own
// choice, and adding it puts it on the session under its own name.
await send('Page.navigate', { url: `http://127.0.0.1:${port}/?tour=off&load=7#/tab/exercise` })
await wait(4500)
const before7 = await until(order, o => Array.isArray(o) && o.length > 0)
check('7a. the add sheet opens', (await tap('[data-testid="add-exercise"]')) && !!(await until(() => has('[data-testid="add-exercise-sheet"]'), v => v)))
await typeSearch('[data-testid="add-exercise-search"]', 'paused bench')
const nc = await until(() => ev(`(() => { const b = [...document.querySelectorAll('[data-add-candidate]')].find(n => /^Paused Bench Press$/.test(n.getAttribute('data-add-candidate'))); return b ? { disabled: b.disabled, text: b.textContent } : null })()`), v => !!v, 30)
check('7b. the search finds the near-copy, pickable, saying whose version it is and the plan\'s own choice', !!nc && !nc.disabled && /A version of Barbell Bench Press, priced like it\. Your plan's own choice is Barbell Bench Press/.test(nc.text), nc)
await tap('[data-add-candidate="Paused Bench Press"]')
const card7 = await until(() => text('[data-testid="near-copy-card-note"]'), v => v.length > 0)
check('7c. the card says it too, before the tap', /Your plan's own choice is Barbell Bench Press; this one goes in because you picked it\./.test(card7), card7)
await shoot('exercise-add-near-copy')
check('7d. "Just today" adds it', await tap('[data-scope="today"]'))
const after7 = await until(order, o => Array.isArray(o) && o.includes('Paused Bench Press'), 30)
check('7e. ...and it is on the session under its own name', (after7 ?? []).includes('Paused Bench Press') && after7.length === before7.length + 1, { before7, after7 })

// --- 8. ...AND THE SWAP SEARCH FINDS IT TOO, marked the same way -------------------------------------------------------
await send('Page.navigate', { url: `http://127.0.0.1:${port}/?tour=off&load=8#/tab/exercise` })
await wait(4500)
const ex8 = (await until(order, o => Array.isArray(o) && o.length > 1))?.[1]
if (!(await has(`[data-exercise-name=${JSON.stringify(ex8)}] button[aria-label="Exercise options"]`))) { await tap(`[data-exercise-name=${JSON.stringify(ex8)}] [role="button"], [data-exercise-name=${JSON.stringify(ex8)}] .cursor-pointer`); await wait(700) }
await tap(`[data-exercise-name=${JSON.stringify(ex8)}] button[aria-label="Exercise options"]`); await wait(500)
check('8a. the swap dialog opens', await tap('[data-testid="swap-exercise"]') && !!(await until(() => has('[data-testid="swap-dialog"]'), v => v)), ex8)
if (await has('[data-testid="reason-skip"]')) { await tap('[data-testid="reason-skip"]'); await wait(600) }
await typeSearch('[data-testid="swap-dialog"] input[placeholder^="e.g."]', 'paused bench')
const swapNc = await until(() => ev(`(() => { const b = document.querySelector('[data-swap-candidate="Paused Bench Press"]'); return b ? { disabled: b.disabled, note: b.querySelector('[data-testid="near-copy-note"]')?.textContent ?? '' } : null })()`), v => !!v, 30)
check('8b. the swap search finds the near-copy, pickable, with the same note', !!swapNc && !swapNc.disabled && /Your plan's own choice is Barbell Bench Press/.test(swapNc.note), swapNc)

// --- 9. A BAND HAS NO KILOGRAMS (the lead's QA walker Q3, R5, 11 Dec 2026) ----------------------------------------------
// Band Lat Pulldown's rows drew "0 kg [BW]": a weight box asking for a number no band carries. Added to today here, its
// rows show "Band" in place of the box, with no bodyweight switch; a loaded lift's rows keep their weight box.
await send('Page.navigate', { url: `http://127.0.0.1:${port}/?tour=off&load=9#/tab/exercise` })
await wait(4500)
await until(order, o => Array.isArray(o) && o.length > 0)
check('9a. the add sheet opens', (await tap('[data-testid="add-exercise"]')) && !!(await until(() => has('[data-testid="add-exercise-sheet"]'), v => v)))
await typeSearch('[data-testid="add-exercise-search"]', 'band lat pulldown')
const band = await until(() => ev(`!!document.querySelector('[data-add-candidate="Band Lat Pulldown"]')`), v => v, 30)
await tap('[data-add-candidate="Band Lat Pulldown"]')
await until(() => has('[data-scope="today"]'), v => v)
check('9b. "Just today" adds Band Lat Pulldown', !!band && await tap('[data-scope="today"]'))
await until(order, o => Array.isArray(o) && o.includes('Band Lat Pulldown'), 30)
const rowOf = name => `document.querySelector('[data-exercise-name="' + ${JSON.stringify(JSON.stringify(name).slice(1, -1))} + '"]')`
const openRow = async name => {
  if (await ev(`!!(${rowOf(name)})?.querySelector('input[id^="setgrid-reps-"]')`)) return true
  await ev(`(() => { const r = ${rowOf(name)}; if (r) r.scrollIntoView({ block: 'center' }); return !!r })()`)
  await wait(300)
  // The NAME, never the row's first button (that is its ⋮ menu): the screenshot of the first run showed the menu open.
  const at = await ev(`(() => { const r = ${rowOf(name)}; const t = r && [...r.querySelectorAll('*')].find(x => x.children.length === 0 && x.textContent.trim() === ${JSON.stringify(name)}); if (!t) return null; const q = t.getBoundingClientRect(); return { x: q.left + q.width / 2, y: q.top + q.height / 2 } })()`)
  if (at) for (const type of ['mouseMoved', 'mousePressed', 'mouseReleased']) await send('Input.dispatchMouseEvent', { type, x: at.x, y: at.y, button: type === 'mouseMoved' ? 'none' : 'left', clickCount: 1 })
  await wait(900)
  return ev(`!!(${rowOf(name)})?.querySelector('input[id^="setgrid-reps-"]')`)
}
const bandOpened = await openRow('Band Lat Pulldown')
const bandRow = await ev(`(() => { const r = ${rowOf('Band Lat Pulldown')}; if (!r) return null; r.scrollIntoView({ block: 'center' })
  return { weightBoxes: r.querySelectorAll('input[id^="setgrid-weight-"]').length, bandCells: [...r.querySelectorAll('[data-testid="band-cell"]')].map(c => c.textContent.trim()), bw: [...r.querySelectorAll('button')].filter(b => b.getAttribute('aria-label') === 'Toggle bodyweight').length, reps: r.querySelectorAll('input[id^="setgrid-reps-"]').length } })()`)
await shoot('exercise-add-band-row')
check('9c. its rows show "Band" where the weight box was, with no kg box and no bodyweight switch, and keep their reps boxes',
  bandOpened && !!bandRow && bandRow.weightBoxes === 0 && bandRow.bandCells.length > 0 && bandRow.bandCells.every(t => t === 'Band') && bandRow.bw === 0 && bandRow.reps === bandRow.bandCells.length, { bandOpened, bandRow })
// A band set still logs on one tap: the tick takes its reps, with no weight to ask for.
await ev(`(() => { const r = ${rowOf('Band Lat Pulldown')}; const b = r && [...r.querySelectorAll('button')].find(x => x.getAttribute('aria-label') === 'Save set 1'); if (b) b.click(); return !!b })()`)
await wait(1500)
const bandSaved = await ev(`(() => { const r = ${rowOf('Band Lat Pulldown')}; return !!(r && [...r.querySelectorAll('button')].find(x => x.getAttribute('aria-label') === 'Set 1 saved')) })()`)
const bandErr = await ev(`(() => { const r = ${rowOf('Band Lat Pulldown')}; return r ? [...r.querySelectorAll('[role="alert"], .text-destructive')].map(n => n.textContent.trim()).filter(Boolean) : null })()`)
check('9e. ...and ticking a band set saves it, asking for no weight', bandSaved === true && (bandErr ?? []).length === 0, { bandSaved, bandErr })
const firstLoaded = (await order())?.find(n => n !== 'Band Lat Pulldown' && !/band|stretch|circles|walk|swing|plank|hold|bridge/i.test(n))
const loadedOpened = firstLoaded ? await openRow(firstLoaded) : false
const loadedBoxes = firstLoaded ? await ev(`(() => { const r = ${rowOf(firstLoaded)}; return r ? r.querySelectorAll('input[id^="setgrid-weight-"]').length : 0 })()`) : 0
check('9d. ...while a loaded lift on the same session keeps its weight boxes (the check binds)', loadedOpened && loadedBoxes > 0, { firstLoaded, loadedOpened, loadedBoxes })

console.log(failures === 0 ? '\nAll add checks passed.\n' : `\n${failures} add check(s) failed.\n`)
ws.close(); chrome.kill(); server.close()
process.exit(failures === 0 ? 0 : 1)
