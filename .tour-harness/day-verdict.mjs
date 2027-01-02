// ---------------------------------------------------------------------------
// THE NUTRITION HEADER SAYS WHAT THE MEAL ENGINE SAYS.
//
// 9 Oct 2026, the test log's L20: "ON THE NUMBER" at 179 g of protein against
// 164 g, "MACROS OFF" at 181 g. The header had its own rule beside the
// engine's. test:day-verdict holds the two to one answer over 10,800 days;
// this reads the answer off the real Nutrition tab at phone size, on three
// days — one on target, one far under, and the page as it normally loads —
// and compares each with what the engine's own function says about the
// numbers ON THAT SCREEN (worked out in a child process from the app's
// module, not retyped here).
//
// PORT 9653.
// ---------------------------------------------------------------------------
import { createServer } from 'http'
import { readFileSync, existsSync, writeFileSync, mkdtempSync, rmSync } from 'fs'
import { tmpdir } from 'os'
import { join, extname } from 'path'
import { spawn, execFileSync } from 'child_process'

const ROOT = new URL('..', import.meta.url).pathname
const DIST = new URL('./dist/', import.meta.url).pathname
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css' }
const server = createServer((req, res) => {
  const p = req.url.split('?')[0]
  const f = join(DIST, p === '/' ? '/.tour-harness/real.html' : p)
  if (!existsSync(f)) { res.writeHead(404); res.end('nf'); return }
  res.writeHead(200, { 'Content-Type': TYPES[extname(f)] ?? 'application/octet-stream' })
  res.end(readFileSync(f))
})
await new Promise(r => server.listen(0, r))
const port = server.address().port

const wait = ms => new Promise(r => setTimeout(r, ms))
const portBusy = await fetch('http://127.0.0.1:9653/json/version').then(() => true, () => false)
if (portBusy) { console.error('    ✗ port 9653 already has a browser on it — another run of this driver is still alive'); process.exit(1) }
// Its own profile directory: on the default one, a browser started while
// another driver's is up hands its window to THAT browser and exits.
const profileDir = mkdtempSync(join(tmpdir(), 'day-verdict-'))
// The throwaway profile goes when the run does (9 Nov 2026: left behind, a sweep's worth filled the disk).
process.on('exit', () => { try { rmSync(profileDir, { recursive: true, force: true }) } catch {} })
const chrome = spawn('/opt/pw-browsers/chromium', ['--headless=new', '--remote-debugging-port=9653', `--user-data-dir=${profileDir}`, '--no-sandbox', '--disable-gpu', 'about:blank'], { stdio: 'ignore' })
const giveUp = why => { console.error(`    ✗ ${why}`); try { chrome.kill('SIGKILL') } catch {} ; process.exit(1) }
// A stopwatch on the run, not a clock: it never decides what "today" is.
const watchdog = setTimeout(() => giveUp('the driver did not finish in 150 seconds'), 150_000)
let finishing = false
chrome.once('exit', code => { if (!finishing) giveUp(`the browser exited mid-run (code ${code}) — something outside this driver stopped it; run it again`) })

let target
for (let i = 0; i < 80; i++) {
  try {
    const l = await fetch('http://127.0.0.1:9653/json/list').then(r => r.json())
    const g = l.find(x => x.type === 'page')
    if (g) { target = g.webSocketDebuggerUrl; break }
  } catch {}
  await wait(250)
}
const ws = new WebSocket(target); await new Promise(r => ws.addEventListener('open', r, { once: true }))
let id = 0; const pending = new Map()
ws.addEventListener('message', e => { const m = JSON.parse(e.data); if (m.id && pending.has(m.id)) { pending.get(m.id)(m); pending.delete(m.id) } })
const send = (m, p = {}) => new Promise(r => { const i = ++id; pending.set(i, r); ws.send(JSON.stringify({ id: i, method: m, params: p })) })
const ev = async x => (await send('Runtime.evaluate', { expression: x, returnByValue: true, awaitPromise: true })).result?.result?.value
const shoot = async name => {
  const s = await send('Page.captureScreenshot', { format: 'png' })
  writeFileSync(new URL(`./${name}.png`, import.meta.url).pathname, Buffer.from(s.result.data, 'base64'))
}

let failures = 0
let ran = 0
const check = (name, ok, detail) => {
  ran++
  if (ok) console.log(`    ✓ ${name}`)
  else { failures++; console.error(`    ✗ ${name}${detail !== undefined ? ` — ${JSON.stringify(detail).slice(0, 400)}` : ''}`) }
}
const until = async (fn, pred, tries = 40) => { let v = await fn(); for (let i = 0; i < tries && !pred(v); i++) { await wait(250); v = await fn() } return v }

await send('Page.enable'); await send('Runtime.enable')
await send('Emulation.setDeviceMetricsOverride', { width: 390, height: 844, deviceScaleFactor: 2, mobile: true })

/** The header as it is on screen: the planned figure, the target, the words beside it, and each macro with whether it is lit. */
// RE-ANCHORED 30 Oct 2026 ("less is more", her "Move things"): the planned day is ONE line ("Meals planned 1980 kcal ·
// 1060 under"), and the planned macros and the target open under it on a tap. This opens it, then reads the same parts.
const seenOffered = []
const header = async () => {
  // WHILE THE RESIZE OFFER NAMES THE CALORIE GAP, THE ROW IS THE TOTAL ALONE (2 Jan 2027: said once). Answering the offer
  // ("Leave them") puts the day's line back, which is what the rest of this file reads.
  const offered = await ev(`(() => { const o = document.querySelector('[data-testid="meal-refit-offer"]'); if (!o) return null; const was = /\\bkcal (under|over)\\b/.test(document.querySelector('[data-testid="day-verdict"]')?.textContent ?? ''); [...o.querySelectorAll('button')].find(b => /^Leave them$/.test(b.textContent.trim()))?.click(); return { twice: was } })()`)
  if (offered) { seenOffered.push(offered); await new Promise(r => setTimeout(r, 500)) }
  await ev(`(() => { const b = document.querySelector('[data-planned-day] > button[aria-expanded]'); if (b && b.getAttribute('aria-expanded') !== 'true') b.click() })()`)
  await new Promise(r => setTimeout(r, 300))
  return ev(`(() => {
  const hero = document.querySelector('[data-planned-day]')
  if (!hero) return null
  const verdict = hero.querySelector('[data-testid="day-verdict"]')
  const target = [...hero.querySelectorAll('span')].find(e => /^target \\d/.test((e.textContent || '').trim()) && e.children.length === 0)
  if (!verdict || !target) return null
  const text = (target.textContent || '').trim() + ' · ' + (verdict.textContent || '').trim()
  const m = /^target ([\\d,]+) · (.+)$/.exec(text)
  const planned = Number((hero.querySelector('[data-testid="day-kcal"]')?.textContent || '').replace(/[^\\d]/g, ''))
  const macros = {}
  for (const span of hero.querySelectorAll('span')) {
    const mm = /^(\\d+) \\/ (\\d+) ([PCF])$/.exec((span.textContent || '').trim())
    if (mm) macros[mm[3]] = { actual: Number(mm[1]), target: Number(mm[2]), lit: /text-primary-text/.test(span.className) }
  }
  const r = verdict.getBoundingClientRect()
  // THE BAND (11 Dec 2026): carried on the line and drawn as a mark beside it.
  const mark = hero.querySelector('[data-band-mark]')
  const markStyle = mark ? getComputedStyle(mark) : null
  // RE-ANCHORED 12 Nov 2026 (Nutrition Week): the rings card is taller than the old one, so this line now sits just
  // under the first screen. MOVED 2 Jan 2027 (his "fix all eight"): the total stands under the meals it adds up.
  const mh = document.querySelector('[data-meals-header]')?.getBoundingClientRect()
  const first = [...document.querySelectorAll('[data-meal-row]')].pop()?.getBoundingClientRect()
  return m && macros.P && macros.C && macros.F ? {
    text, label: m[2], plannedText: (hero.querySelector('[data-testid="day-kcal"]')?.textContent || '').trim(), targetText: m[1],
    totals: { calories: planned, protein: macros.P.actual, carbs: macros.C.actual, fat: macros.F.actual },
    targets: { calories: Number(m[1].replace(/,/g, '')), protein: macros.P.target, carbs: macros.C.target, fat: macros.F.target },
    proteinLit: macros.P.lit, band: verdict.getAttribute('data-band'), mark: mark?.getAttribute('data-band-mark') ?? null,
    markSpoken: mark?.getAttribute('aria-label') ?? null, markVisible: !!mark && mark.getBoundingClientRect().width > 0,
    // Each paint of the mark read on its own (the lead's review, 11 Dec 2026: one joined string was read from its first
    // colour, the transparent background). An open ring is its border; the triangle is its stroke and colour.
    lineColour: getComputedStyle(verdict).color,
    markPaint: markStyle ? { background: markStyle.backgroundColor, border: markStyle.borderTopColor, borderWidth: markStyle.borderTopWidth, color: markStyle.color, stroke: markStyle.stroke } : null,
    atHeadOfMeals: !!mh && !!first && r.top >= first.bottom - 1,
  } : null
})()`)
}

/** What the engine says about a set of totals — from the app's own module, in a child process. */
const scriptPath = join(DIST, '__day-verdict.mts')
const engineSays = cases => {
  writeFileSync(scriptPath, `
import { dayVerdictLabel } from ${JSON.stringify(join(ROOT, 'src/lib/meal-generation.ts'))}
import { gradeDay, proteinMet } from ${JSON.stringify(join(ROOT, 'src/lib/meal-day-grade.ts'))}
const cases = ${JSON.stringify(cases)}
console.log(JSON.stringify(cases.map(c => ({ label: dayVerdictLabel(c.totals, c.targets), onTarget: gradeDay(c.totals, c.targets).ok, band: gradeDay(c.totals, c.targets).band, protein: proteinMet(c.totals.protein, c.targets.protein) }))))
`)
  return JSON.parse(execFileSync('npx', ['tsx', scriptPath], { cwd: ROOT, encoding: 'utf8' }).trim().split('\n').pop())
}

const load = async (query, n) => {
  await send('Page.navigate', { url: `http://127.0.0.1:${port}/?tour=off&load=${n}${query}#/tab/nutrition` })
  return until(header, v => !!v)
}

const days = [
  ['the plan sized to its own targets', '&refit=1&drift=1', 'day-verdict-on-target'],
  ['targets 60% above the plan', '&refit=1&drift=1.6', 'day-verdict-off-target'],
  // Targets 20% BELOW the plan: protein is 125% of its target. Since 11 Dec 2026 protein is a FLOOR with no penalty
  // to 1.4x, so it is lit; the day is named by its calories, 25% over (red).
  ['targets 20% below the plan', '&refit=1&drift=0.8', 'day-verdict-over-target'],
  ['the page as it normally loads', '', 'day-verdict-default'],
  // THE BANDS (11 Dec 2026): 7% under (green by the grade, outside the old 5%), 15% under (amber).
  ['targets 7% above the plan', '&refit=1&drift=1.07', 'day-verdict-green-band'],
  ['targets 15% above the plan', '&refit=1&drift=1.15', 'day-verdict-amber-band'],
]
const seen = []
for (const [i, [name, query, shot]] of days.entries()) {
  const h = await load(query, i + 1)
  seen.push({ name, h })
  // The line sits under the rings card: scrolled into the middle of the screen so the picture shows it and its mark.
  await ev(`document.querySelector('[data-planned-day]')?.scrollIntoView({ block: 'center' })`)
  await wait(300)
  await shoot(shot)
}
const engine = engineSays(seen.map(s => s.h ? { totals: s.h.totals, targets: s.h.targets } : { totals: { calories: 0, protein: 0, carbs: 0, fat: 0 }, targets: { calories: 0, protein: 0, carbs: 0, fat: 0 } }))

console.log('\n1. On each day, the header\'s words are the engine\'s\n')
for (const [i, { name, h }] of seen.entries()) {
  check(`1.${i + 1}a. ${name}: the header is on the Nutrition tab, at the head of today's meals`, !!h && h.atHeadOfMeals === true, h)
  check(`1.${i + 1}b. ...it says what the engine says about those numbers ("${engine[i].label}")`, !!h && h.label === engine[i].label, { screen: h?.label, engine: engine[i].label, totals: h?.totals, targets: h?.targets })
  check(`1.${i + 1}c. ...protein is lit exactly when the grade has protein at its floor`, !!h && h.proteinLit === engine[i].protein, { lit: h?.proteinLit, engine: engine[i].protein })
  check(`1.${i + 1}e. ...the line carries the grade's band ("${engine[i].band}") and draws its mark, said aloud`, !!h && h.band === engine[i].band && h.mark === engine[i].band && h.markVisible && !!h.markSpoken, { band: h?.band, mark: h?.mark, engine: engine[i].band })
  check(`1.${i + 1}d. ...and neither old phrase is on the screen`, !!h && !/macros off|on the number/i.test(h.text), h?.text)
}

console.log('\n2. The days are not the same day (one candidate cannot test a choice)\n')
{
  const on = seen[0].h, off = seen[1].h
  check('2a. the plan sized to its own targets reads "on target"', on?.label === 'on target' && engine[0].onTarget === true, on)
  check('2b. with targets 60% higher the same plan is NOT on target', off?.label !== 'on target' && engine[1].onTarget === false, off)
  check('2c. ...and the header says by how much, in words with a number in them', !!off && /^\d[\d,]* kcal (over|under)$|^(protein|carbs|fat) \d+ g (over|under)$/.test(off.label), off?.label)
  // The Nutrition walk of 18 Nov 2026 (N6): "1983 kcal" and "target 3045" sat beside the rings card's "3,045 kcal left".
  const written = [on?.plannedText, on?.targetText, off?.plannedText, off?.targetText, off?.label].filter(t => typeof t === 'string')
  const fourDigits = written.filter(t => /\d{4}|\d,\d{3}/.test(t))
  check('2c2. every calorie figure of a thousand or more on that line is written with its comma ("1,983", "target 3,045")', written.length === 5 && fourDigits.length >= 2 && fourDigits.every(t => !/\d{4}/.test(t)), written)
  check('2d. the two headers really show different targets', !!on && !!off && on.targets.calories !== off.targets.calories, [on?.targets, off?.targets])
  const over = seen[2].h
  check('2e. on the day with MORE protein than its target, protein is lit (a floor, never a miss) and the calories are named', !!over && over.totals.protein > over.targets.protein * 1.15 && over.proteinLit === true && engine[2].protein === true && /kcal over$/.test(over.label), over)
  check('2f. ...while on the on-target day it is lit too', on?.proteinLit === true && engine[0].protein === true, on)
}

console.log('\n3. The bands: green, amber and red, each its own mark, none in the amber colour\n')
{
  const green = seen[4].h, amber = seen[5].h, red = seen[1].h
  check('3a. 7% short of calories reads "on target" with the green mark (the old 5% band called it a miss)', !!green && green.label === 'on target' && green.band === 'green' && Math.abs(green.totals.calories - green.targets.calories) > green.targets.calories * 0.05, green && { label: green.label, totals: green.totals, targets: green.targets })
  check('3b. 15% short reads its calories with the amber mark (an open ring)', !!amber && amber.band === 'amber' && amber.mark === 'amber' && /kcal under$/.test(amber.label), amber && { label: amber.label, band: amber.band })
  check('3c. 60% short reads with the red mark (the triangle)', !!red && red.band === 'red' && red.mark === 'red', red && { band: red.band, mark: red.mark })
  check('3d. the three marks are three different things', new Set([green?.mark, amber?.mark, red?.mark]).size === 3)
  // His 12 Nov ruling: a miss is never amber. The amber mark is drawn in the text colour (an outline), never a warm hue.
  // A colour is "warm" (amber, orange, red-orange) when red is high, green middling and blue low, and it is visible.
  const rgb = c => { const m = /rgba?\((\d+), (\d+), (\d+)(?:, ([\d.]+))?\)/.exec(c || ''); return m ? { r: +m[1], g: +m[2], b: +m[3], a: m[4] === undefined ? 1 : +m[4] } : null }
  const warm = c => { const x = rgb(c); return !!x && x.a > 0.1 && x.r > 180 && x.g > 60 && x.g < 200 && x.b < 110 }
  // "The text colour" is the line's own: the planned line is quiet text, and the mark sits in it.
  const ap = amber?.markPaint, rp = red?.markPaint
  check('3e. the amber mark is an open ring: a visible border in its line\'s text colour, no fill', !!ap && ap.border === amber.lineColour && parseFloat(ap.borderWidth) >= 1 && (rgb(ap.background)?.a ?? 0) === 0, { ap, line: amber?.lineColour })
  check('3f. the red mark (the triangle) is drawn in its line\'s text colour', !!rp && rp.color === red.lineColour && rp.stroke === red.lineColour, { rp, line: red?.lineColour })
  check('3g. no paint of either mark is an amber or orange colour', !!ap && !!rp && ![ap.background, ap.border, ap.color, rp.color, rp.stroke].some(warm), [ap, rp])
}

check('4. while the resize offer stands, the calorie gap is not said a second time under the meals', seenOffered.length > 0 && seenOffered.every(o => o.twice === false), seenOffered)
console.log(`\n${ran} checks ran.`)
clearTimeout(watchdog)
finishing = true
await new Promise(r => { chrome.once('exit', r); chrome.kill(); setTimeout(r, 5000) })
server.close()
if (failures > 0) { console.error(`${failures} check(s) failed`); process.exit(1) }
console.log('The header and the engine give one answer.\n')
process.exit(0)
