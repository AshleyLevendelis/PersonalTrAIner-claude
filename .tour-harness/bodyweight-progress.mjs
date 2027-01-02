// ---------------------------------------------------------------------------
// PROGRESS WHEN THERE IS NO WEIGHT ON THE BAR — read off a real screen.
//
// The defect was invisible to both the data and the source. The rows were
// always in the database; six separate filters meant no pixel ever showed
// them. Someone training at home with no kit had an empty graph and no
// personal best, for ever — 5 chin-ups to 15 registered nowhere.
//
// test:bodyweight-progress calls every decision function and proves its
// answers, and that is the right place for the logic. It cannot prove a
// number REACHES a screen, and it cannot see the thing that would actually
// hurt: a reps figure rendered into a slot that says "kg". That is a
// screenshot's job.
// ---------------------------------------------------------------------------
import { createServer } from 'http'
import { readFileSync, existsSync, writeFileSync } from 'fs'
import { join, extname } from 'path'
import { spawn } from 'child_process'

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
const chrome = spawn('/opt/pw-browsers/chromium', ['--headless=new', '--remote-debugging-port=9431', '--no-sandbox', '--disable-gpu', 'about:blank'], { stdio: 'ignore' })
const wait = ms => new Promise(r => setTimeout(r, ms))
let t
for (let i = 0; i < 80; i++) {
  try { const l = await fetch('http://127.0.0.1:9431/json/list').then(r => r.json()); const g = l.find(x => x.type === 'page'); if (g) { t = g.webSocketDebuggerUrl; break } } catch {}
  await wait(250)
}
const ws = new WebSocket(t); await new Promise(r => ws.addEventListener('open', r, { once: true }))
let id = 0; const pend = new Map()
ws.addEventListener('message', e => { const m = JSON.parse(e.data); if (m.id && pend.has(m.id)) { pend.get(m.id)(m); pend.delete(m.id) } })
const send = (m, p = {}) => new Promise(r => { const i = ++id; pend.set(i, r); ws.send(JSON.stringify({ id: i, method: m, params: p })) })
const ev = async x => (await send('Runtime.evaluate', { expression: x, returnByValue: true, awaitPromise: true })).result?.result?.value
// A REAL POINTER EVENT, not element.click(). The row menu is a Radix
// dropdown: it opens on pointerdown and ignores a synthetic click, so the
// first version of this driver "opened" a menu that was never there and
// then reported no History item. Centre of the element's own box, through
// the browser's input pipeline.
const tapCentre = async selectorFn => {
  const box = await ev(`(() => { const el = ${selectorFn}; if (!el) return null
    const r = el.getBoundingClientRect(); return r.width ? { x: r.x + r.width / 2, y: r.y + r.height / 2 } : null })()`)
  if (!box) return false
  for (const type of ['mousePressed', 'mouseReleased']) {
    await send('Input.dispatchMouseEvent', { type, x: box.x, y: box.y, button: 'left', clickCount: 1 })
  }
  return true
}
const shoot = async name => writeFileSync(new URL(`./${name}.png`, import.meta.url).pathname,
  Buffer.from((await send('Page.captureScreenshot', { format: 'png' })).result.data, 'base64'))

let failures = 0
const check = (name, ok, detail) => {
  if (ok) console.log(`    ✓ ${name}`)
  else { failures++; console.error(`    ✗ ${name}${detail !== undefined ? ` — ${JSON.stringify(detail).slice(0, 320)}` : ''}`) }
}
const finish = async () => {
  console.log(failures === 0 ? '\nAll bodyweight-progress screen checks passed.\n' : `\n${failures} check(s) FAILED.\n`)
  ws.close(); chrome.kill(); server.close()
  process.exit(failures === 0 ? 0 : 1)
}

await send('Page.enable'); await send('Runtime.enable')
await send('Emulation.setDeviceMetricsOverride', { width: 390, height: 844, deviceScaleFactor: 2, mobile: true })

console.log('\nPROGRESS WHEN THERE IS NO WEIGHT ON THE BAR\n')

// ---- 1. Home's recent PRs -------------------------------------------------
console.log('  HOME — the recent personal bests')
await send('Page.navigate', { url: `http://127.0.0.1:${port}/?tour=off&bwpr=1#/tab/home` })
await wait(5000)
// THE LIFT THE FIXTURE SEEDED, read off today's card (4 Nov 2026: it rotated from Pull-Ups to Chin-Ups when the
// catalogue grew, and a name hoped for found no row). Everything below asks for THIS lift.
const LIFT = (await ev('window.__bwprLift')) ?? 'Pull-Ups'
const LIFT_RE = new RegExp(LIFT.replace(/[-]/g, '-?').replace(/[()]/g, '\\$&'), 'i')
check('0. the fixture seeded a bodyweight pull that is on today\'s card', /^(Pull|Chin)-Ups$/.test(LIFT), LIFT)

// Behind one Progress row since 30 Oct 2026 ("less is more"): open it first.
await ev(`(() => { const t = document.querySelector('[data-home-progress-toggle]'); if (t && t.getAttribute('aria-expanded') !== 'true') t.click() })()`)
await new Promise(r => setTimeout(r, 400))
const home = await ev('document.body.innerText')
// RE-ANCHORED 10 Oct 2026 (design handoff 2a): Home's "Recent PRs" list became
// ONE cell in the weight panel — the latest PR. In this fixture the latest is
// the bodyweight one (Pull-Ups, 2 days back), which is the record this driver
// exists for. The belt record (Dips, 3 days back) is no longer on Home; its
// "+12kg" rendering is held by test:bodyweight-progress through personalBest.
check('1a. the PR cell is on screen at all', await ev(`!!document.querySelector('[data-home-latest-pr]')`), home.slice(0, 200))
const prBlock = await ev(`document.querySelector('[data-home-latest-pr]')?.innerText ?? ''`)
check('1b. the bodyweight exercise reached it', LIFT_RE.test(prBlock), prBlock)
check('1c. the PR block was found, so the checks below are not vacuous', prBlock.length > 0, prBlock)
// RE-ANCHORED 31 Oct 2026 (tab polish 2c): the PR half shows the figure first, then "Pull-Ups · new PR".
check('1d. the bodyweight best reads in REPS', /\b14 reps\b/.test(prBlock) && LIFT_RE.test(prBlock), prBlock)
// THE DEFECT THIS EXISTS FOR: `${value} kg` with no branch printed "0 kg"
// for a bodyweight record and would have printed "14 kg" for a reps one.
check('1e. ...and NOT as kilograms', !/\b14 ?kg\b/.test(prBlock), prBlock)
check('1f. ...and not as the "0 kg" it used to show', !/\b0 ?kg\b/.test(prBlock), prBlock)

// A TIMED HOLD'S BEST IS IN SECONDS (device test, 29 Nov 2026, B10: "Side Plank · Fri — 40 reps").
const recent = await ev(`[...document.querySelectorAll('[data-home-recent-prs] li')].map(li => li.innerText.replace(/\\s+/g, ' '))`) ?? []
const plankRow = recent.find(r => /Side Plank/i.test(r)) ?? ''
check('1g. the plank\'s best is in the recent list', plankRow.length > 0, recent)
check('1h. ...and reads in SECONDS, "40 s", never "40 reps"', /\b40 s\b/.test(plankRow) && !/40 reps/.test(plankRow), plankRow)
check('1h2. ...while the pull beside it still reads in reps', recent.some(r => LIFT_RE.test(r) && /\b14 reps\b/.test(r)), recent)

await ev(`document.querySelector('[data-home-latest-pr]')?.scrollIntoView({ block: 'center' })`)
await wait(600)
await shoot('bodyweight-progress-home')

const err = await ev('window.__err ?? null')
check('1i. no uncaught error on the page', err === null, err)

// ---- 2. The graph ---------------------------------------------------------
console.log('\n  THE EXERCISE — the trend that was permanently empty')
// The detail dialog is opened from the EXERCISE tab, not from Home — Home's
// PR rows are plain text. Going there rather than reporting the graph as
// unreachable: "the driver could not get to the screen" and "the screen is
// correct" must never print the same thing.
await send('Page.navigate', { url: `http://127.0.0.1:${port}/?tour=off&bwpr=1#/tab/exercise` })
await wait(5000)
// THE GRAPH IS BEHIND THE ROW'S "⋮" MENU, not the row itself — Ashley's
// 14 Sep ruling put every per-exercise action there. Three taps, the way a
// person reaches it: expand the exercise, open its menu, choose History.
// Walking the real controls rather than deep-linking a state, because a
// route nobody can tap is not a route.
// RE-ANCHORED 10 Oct 2026 (design handoff 2c). A collapsed row starts with
// its number ("02 Pull-Ups") and carries no menu until it is opened, so the
// walk up from the name's text landed on another row's menu. The row is found
// by its own data-exercise-name, opened by its own toggle, and its menu is
// brought on screen before the tap — a mouse event at off-screen coordinates
// lands on nothing.
const ROW = `[...document.querySelectorAll('[data-exercise-name]')].find(e => e.getAttribute('data-exercise-name') === ${JSON.stringify(LIFT)})`
const opened = await ev(`(() => {
  const row = ${ROW}
  if (!row) return 'no row'
  row.scrollIntoView({ block: 'center' })
  const toggle = row.querySelector('[role="button"]')
  if (!toggle) return 'no toggle'
  toggle.click()
  return 'expanded'
})()`)
await wait(900)
await ev(`(${ROW})?.querySelector('[aria-haspopup="menu"]')?.scrollIntoView({ block: 'center' })`)
await wait(300)
const menuOpened = await tapCentre(`(${ROW})?.querySelector('[aria-haspopup="menu"]')`)
await wait(800)
const clickedHistory = await tapCentre(`[...document.querySelectorAll('[role="menuitem"]')]
  .find(n => /^History$/i.test((n.textContent ?? '').trim()))`)
// The dialog lazy-loads its history from the (fake) database, so it opens
// empty and fills in. Polling rather than a fixed wait: a fixed one is a
// guess that passes on a fast machine and fails on a slow one.
// The History tab is what the menu opens. Poll on the DIALOG TITLE being
// this exercise — not on any of its section headings, which appear on every
// exercise's dialog and would have been satisfied by the wrong one.
for (let i = 0; i < 20; i++) {
  if (await ev(`(document.querySelector('[role="dialog"]')?.innerText ?? '').includes(${JSON.stringify(LIFT)})`)) break
  await wait(400)
}
const dialog = await ev(`document.querySelector('[role="dialog"]')?.innerText ?? ''`)
const sawDetail = dialog.includes(LIFT)
if (!sawDetail) {
  // NOT REPORTED AS A PASS. "The driver could not reach the screen" and "the
  // screen is correct" must never print the same thing, so this fails.
  check('2. the exercise detail opens from the row menu',
    false, { opened, menuOpened, clickedHistory, text: (await ev('document.body.innerText')).slice(0, 300) })
  await shoot('bodyweight-progress-trend-unreachable')
} else {
  check('2a. the dialog is this exercise, not the row above it', dialog.includes(LIFT), dialog.slice(0, 120))
  // THE HISTORY TAB. Before today this said "No PRs recorded yet" for every
  // bodyweight exercise, however many sessions were behind it.
  check('2b. the PR list is no longer empty for a bodyweight exercise',
    !/No PRs recorded yet/i.test(dialog), dialog.slice(0, 300))
  check('2c. ...and the best reads in reps', /14 reps/.test(dialog), dialog.slice(0, 300))
  check('2d. ...not as kilograms', !/\b14 ?kg\b/.test(dialog), dialog.slice(0, 300))
  await shoot('bodyweight-progress-history')

  // THE SUMMARY TAB holds the graph — the thing that was permanently empty.
  await tapCentre(`[...document.querySelectorAll('[role="tab"], button')]
    .find(n => /^Summary$/i.test((n.textContent ?? '').trim()))`)
  await wait(1200)
  const summary = await ev(`document.querySelector('[role="dialog"]')?.innerText ?? ''`)
  // CASE-INSENSITIVE ON PURPOSE. innerText returns text as CSS renders it,
  // and the label class uppercases: the caption reads "BEST SET, IN REPS" on
  // screen while the source says "Best set, in reps". A case-sensitive match
  // called the correct caption missing.
  check('2e. the trend is captioned in reps, not called a strength trend',
    /best set, in reps/i.test(summary) && !/strength trend/i.test(summary), summary.slice(0, 400))
  check('2f. ...and it is not still telling us to log it twice',
    !/Log this exercise twice/i.test(summary), summary.slice(0, 400))
  // RE-ANCHORED 18 Nov 2026: this read the FIRST svg path in the sheet. Since the muscle map became a real body
  // drawing (17 Nov) that is one of its outlines, and a correct chart read as "no line". The chart is the svg that
  // has both a path and circles (a dot per session), the same finder the geometry check below uses.
  check('2g. ...and a line was actually drawn', await ev(`(() => {
    const svg = [...document.querySelectorAll('[role="dialog"] svg')].find(s => s.querySelector('path[d]') && s.querySelector('circle'))
    const p = svg?.querySelector('path[d]')
    return !!p && (p.getAttribute('d').match(/L/g) ?? []).length >= 1
  })()`))
  // A DOT PER SESSION, EACH ON THE LINE.
  //
  // WRITTEN BECAUSE I MISREAD THE SCREENSHOT. The middle point looked like
  // it was floating beside the line, and the coordinates settled it the
  // other way: (8,108), (150,60), (292,12) — evenly spaced and exactly
  // linear, which is what 8 -> 11 -> 14 reps should draw. There was no
  // defect. A screenshot is the right tool for "is this readable" and a
  // poor one for "is this number right"; the check stays because it is
  // cheap and it pins a real property.
  //
  // THE FIRST VERSION OF THIS READ ZERO POINTS, and not because the chart
  // was empty: `\d` inside a JS template literal collapses to `d`, so the
  // path regex became [ML] ([d.]+) and matched nothing. Escaped for the
  // template, not for the regex.
  const geometry = await ev(`(() => {
    // NOT the first svg in the dialog — that is the muscle map, which has no
    // path[d] and no circles, so the first version of this check read an
    // empty chart and reported zero marks. The chart is the svg that has
    // both a path and circles.
    const svg = [...document.querySelectorAll('[role="dialog"] svg')]
      .find(s => s.querySelector('path[d]') && s.querySelector('circle'))
    if (!svg) return { error: 'no chart svg', svgCount: document.querySelectorAll('[role="dialog"] svg').length }
    const d = svg.querySelector('path[d]')?.getAttribute('d') ?? ''
    const pts = [...d.matchAll(/[ML] ([\\d.]+) ([\\d.]+)/g)].map(m => [Number(m[1]), Number(m[2])])
    const dots = [...svg.querySelectorAll('circle')].map(c => [Number(c.getAttribute('cx')), Number(c.getAttribute('cy'))])
    const off = dots.filter(dt => !pts.some(pt => Math.abs(pt[0] - dt[0]) < 0.6 && Math.abs(pt[1] - dt[1]) < 0.6))
    return { pts, dots, off }
  })()`)
  check('2h. one mark per logged session', geometry.dots?.length === 3, geometry)
  // `off.length === 0` is TRUE of an empty list, so it passed while 2h was
  // reporting no marks at all. Requiring marks first is what stops this
  // being a tick over nothing.
  check('2i. ...and every mark sits on the line',
    geometry.dots?.length > 0 && geometry.off?.length === 0, geometry)
  check('2j. ...rising, because the reps rose 8 to 11 to 14',
    geometry.pts?.length === 3 && geometry.pts[0][1] > geometry.pts[1][1] && geometry.pts[1][1] > geometry.pts[2][1], geometry.pts)
  await shoot('bodyweight-progress-trend')
}

// --- [3] A MOVEMENT WITH NO WEIGHT SAYS SO, RATHER THAN SAYING NOTHING ------
// Ashley, 17 Sep 2026, mid-session: she swapped a loaded leg curl for a slider
// curl and the replacement card showed her NOTHING where every other card on
// the page carried a weight — no load word, no effort target — while still
// offering a plate calculator and a weight box pre-filled with 0. The app's
// answer was CORRECT (a slider curl has no external load) and it rendered as a
// blank, so a right answer read as a failure and she reported it as a bug.
//
// THIS IS THE CASE NO SOURCE CHECK CATCHES. Every branch involved was already
// correct: LoadChip deliberately returns null with no load to explain, and the
// weight header is guarded on a null weight. The defect is what the COMPOSITION
// of those correct branches leaves on the screen — an absence — which is only
// visible in a screenshot.
console.log('\n[3] A bodyweight card states its prescription')
await send('Page.navigate', { url: `http://127.0.0.1:${port}/?tour=off&bwpr=1#/tab/exercise` })
await wait(4000)
// THE SUBJECT IS ASKED FOR BY WHAT IT IS, not by position — see
// __unloadedTarget in real.tsx for the morning "the first card" stopped being
// an unloaded one. The expected word is worked out HERE from the catalogue's
// equipment, never read back from the app's own labeller.
const unloadedTarget = await ev('window.__unloadedTarget ?? null')
// A bodyweight lift's badge reads "BW" (the Exercise Week design, 12 Nov 2026); this check met only band moves until
// 21 Nov 2026, when the harness day's first unloaded lift became Chin-Ups.
const expectedWord = unloadedTarget?.equipment?.includes('resistance band') ? 'Band' : 'Bodyweight'
const bw = await ev(`(() => {
  const want = ${JSON.stringify(unloadedTarget?.name ?? null)}
  const rows = [...document.querySelectorAll('[data-exercise-name]')]
  const first = rows.find(r => r.getAttribute('data-exercise-name') === want)
  if (!first) return { err: 'no card for ' + want, names: rows.map(r => r.getAttribute('data-exercise-name')) }
  const card = first.closest('[data-exercise-name]') || first
  const txt = (card.innerText || '')
  return {
    name: first.getAttribute('data-exercise-name'),
    rows: rows.length,
    saysBodyweight: !!card.querySelector('[data-testid="bodyweight-load"]'),
    loadWord: card.querySelector('[data-testid="bodyweight-load"]')?.textContent?.trim() || '',
    equipment: (first.getAttribute('data-exercise-equipment') || ''),
    keepsEffortTarget: !!card.querySelector('[data-testid="effort-only"]'),
    // RE-ANCHORED 2 Jan 2027: the plate calculator is the one button under the sets.
    offersPlateCalc: !!card.querySelector('[data-testid="card-plate-calc"], [aria-label="Plate calculator"]'),
    printsABareKg: /(^|[^a-z])0\s*kg/i.test(txt),
  }
})()`)
check('3a. today has a card with no external load, and it rendered', !!unloadedTarget && !bw?.err && !!bw?.name, { unloadedTarget, bw })
check('3b. it states its load where a weight would be, instead of nothing', bw?.saysBodyweight === true, bw)
// AND IT NAMES THE RIGHT KIND. A resistance band's resistance is real but not
// expressible in kilos (the catalogue's own words), so printing "Bodyweight"
// on one would be a second, smaller version of the lie this whole section
// exists to fix — the word is checked, not just its presence. Which word is
// right comes from the equipment, worked out above; test:load-display holds
// the band case directly now that today's plan may not carry one.
check(`3b2. ...and names the right kind of no-load: "${expectedWord}"`, bw?.loadWord === expectedWord, { bw, expectedWord })
check('3c. ...and keeps the effort target, which is the only thing it prescribes', bw?.keepsEffortTarget === true, bw)
check('3d. ...and offers no plate calculator for a movement with no plates', bw?.offersPlateCalc === false, bw)
check('3e. ...and never prints a bare "0 kg"', bw?.printsABareKg === false, bw)
await shoot('bodyweight-card-states-its-load')

// TEETH: the same checks must come out the OTHER way on a loaded card, or
// 3b-3e would pass equally well if the card stopped rendering altogether.
// ONLY THE FIRST CARD ON THE DAY IS EXPANDED, and it is the bodyweight one —
// so a loaded row has to be OPENED before there is anything to read. Measured:
// without the click, every other row's text is just its collapsed summary, and
// the first version of this check reported "no loaded card on the default
// fixture" against a week with five of them.
console.log('\n  and a loaded card is unaffected')
const loadedRowName = await ev(`(() => {
  const rows = [...document.querySelectorAll('[data-exercise-name]')]
  // A ROW THAT LOADS PLATES (12 Dec 2026), by the app's own rule: the first weighted row became a cable row, and a
  // cable stack rightly has no plate calculator.
  const plates = new Set(window.__platesLoad ?? [])
  const loadedRow = rows.find(r => plates.has(r.getAttribute('data-exercise-name')) && /~\\s*[\\d.]+\\s*kg/i.test(r.innerText || ''))
  if (!loadedRow) return null
  const name = loadedRow.getAttribute('data-exercise-name')
  const opener = loadedRow.querySelector('button, [role="button"]') || loadedRow
  opener.click()
  return name
})()`)
await wait(1500)
const loaded = await ev(`(() => {
  const row = [...document.querySelectorAll('[data-exercise-name]')].find(r => r.getAttribute('data-exercise-name') === ${JSON.stringify(loadedRowName)})
  if (!row) return { err: 'no loaded row found or it vanished when opened' }
  const txt = row.innerText || ''
  return {
    name: row.getAttribute('data-exercise-name'),
    expanded: /working sets/i.test(txt),
    showsAWeight: /[\\d.]+\\s*kg/i.test(txt),
    saysBodyweight: !!row.querySelector('[data-testid="bodyweight-load"]'),
    offersPlateCalc: !!row.querySelector('[data-testid="card-plate-calc"], [aria-label="Plate calculator"]'),
  }
})()`)
check('3f. a loaded card opened, so 3b-3e are not vacuous',
  !loaded?.err && loaded?.expanded === true && loaded?.showsAWeight === true, { loadedRowName, loaded })
check('3g. ...it does NOT claim bodyweight', loaded?.saysBodyweight === false, loaded)
check('3h. ...and it keeps its plate calculator', loaded?.offersPlateCalc === true, loaded)
await shoot('loaded-card-keeps-its-weight')

await finish()
