// ---------------------------------------------------------------------------
// THE WINDOW BEFORE THE PLAN ARRIVES, ON THE TWO SCREENS THAT TALK ABOUT IT.
//
// scripts/test-plan-unknown.ts proves the three units behave: pickOpener,
// initialGreetingDetail's guard, loadDashboardData's status. What it cannot
// prove is that a REAL mount, with a REAL plan landing mid-render, ends up
// showing the right thing — and that is precisely where this bug lived. The
// chat's finalize effect was correct in isolation and self-cancelling in a
// render, because its cleanup cleared the very timer the plan's arrival was
// supposed to let run.
//
// ?planDelay=N is the whole race in one knob: both harnesses hold [] for the
// plan and the mesocycle (what App.tsx:111,138 do until their read resolves)
// and hand them over N ms later. Every other run of these harnesses passes the
// plan before first paint, which is why neither had ever seen this window.
//
// BEFORE (measured 8 Sep 2026, this driver against pre-fix code):
//   chat  0.4s  "Hey — it's a rest day on your plan. How's the recovery going?"
//   chat  6.5s  the same sentence, permanently
//   home  0.4s  "TODAY'S SESSION / Rest day", no Start button
//   home  6.5s  still "Rest day", beside a week strip showing four sessions
// ---------------------------------------------------------------------------
import { createServer } from 'http'
import { readFileSync, existsSync, writeFileSync } from 'fs'
import { join, extname } from 'path'
import { spawn } from 'child_process'

const DIST = new URL('./dist/', import.meta.url).pathname
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css' }
let page = '/.tour-harness/chat.html'
const server = createServer((req, res) => {
  const p = req.url.split('?')[0]
  const f = join(DIST, p === '/' ? page : p)
  if (!existsSync(f)) { res.writeHead(404); res.end('nf'); return }
  res.writeHead(200, { 'Content-Type': TYPES[extname(f)] ?? 'application/octet-stream' })
  res.end(readFileSync(f))
})
await new Promise(r => server.listen(0, r))
const port = server.address().port

const chrome = spawn('/opt/pw-browsers/chromium', ['--headless=new', '--remote-debugging-port=9355', '--no-sandbox', '--disable-gpu', 'about:blank'], { stdio: 'ignore' })
const wait = ms => new Promise(r => setTimeout(r, ms))
let target
for (let i = 0; i < 80; i++) {
  try {
    const l = await fetch('http://127.0.0.1:9355/json/list').then(r => r.json())
    const g = l.find(x => x.type === 'page')
    if (g) { target = g.webSocketDebuggerUrl; break }
  } catch {}
  await wait(250)
}
const ws = new WebSocket(target); await new Promise(r => ws.addEventListener('open', r, { once: true }))
let id = 0; const pending = new Map()
ws.addEventListener('message', e => { const m = JSON.parse(e.data); if (m.id && pending.has(m.id)) { pending.get(m.id)(m); pending.delete(m.id) } })
const send = (m, p = {}) => new Promise(r => { const i = ++id; pending.set(i, r); ws.send(JSON.stringify({ id: i, method: m, params: p })) })
const ev = async x => {
  const r = await send('Runtime.evaluate', { expression: x, returnByValue: true, awaitPromise: true })
  if (r.result?.exceptionDetails) throw new Error(JSON.stringify(r.result.exceptionDetails).slice(0, 400))
  return r.result?.result?.value
}
const shoot = async name => {
  const s = await send('Page.captureScreenshot', { format: 'png' })
  writeFileSync(new URL(`./${name}.png`, import.meta.url).pathname, Buffer.from(s.result.data, 'base64'))
}

let failures = 0
const check = (name, ok, detail) => {
  if (ok) console.log(`    ✓ ${name}`)
  else { failures++; console.error(`    ✗ ${name}${detail !== undefined ? ` — ${JSON.stringify(detail).slice(0, 400)}` : ''}`) }
}

await send('Page.enable'); await send('Runtime.enable')
await send('Emulation.setDeviceMetricsOverride', { width: 390, height: 844, deviceScaleFactor: 2, mobile: true })

// NULL-SAFE, 23 Sep 2026: polling starts the instant Page.navigate returns,
// which can land between documents, where `document.body` is null — the driver
// crashed on the full sweep that day (2 checks ran of 20) and passed on the
// re-run. A page with no body yet has no text yet; the poll simply goes round.
// RE-ANCHORED 31 Oct 2026 (Home 2c): the session card no longer sits under an "UP NEXT" heading; it is the one glowing
// card ([data-home-hero], its status in the attribute) with the name in [data-home-title], and the four rings say
// their names only to a screen reader ("Calories: 0 of 2,400. Open Nutrition"). Read those, null-safe.
const read = () => ev(`({ text: document.body ? document.body.innerText : '', thread: document.querySelector('[data-testid="chat-thread"]')?.innerText ?? null, planArrived: window.__planArrived === true, hero: document.querySelector('[data-home-hero]')?.getAttribute('data-home-hero') ?? null, title: document.querySelector('[data-home-title]')?.textContent?.trim() ?? null, tomorrow: document.querySelector('[data-home-tomorrow] .font-bold')?.textContent?.trim() ?? null, rings: [...document.querySelectorAll('[data-home-rings] [aria-label]')].map(e => e.getAttribute('aria-label').split(':')[0]) })`)
const text = async () => (await read()).text
// UNDER the 2.5s opener ceiling on purpose: the runs that recovered on their
// own were the SLOW ones, where the plan missed the deadline and the timer
// fired. A prompt arrival is the case that used to be permanent.
const PLAN_DELAY = 1500
/** Poll until `re` renders, and report whether the plan had arrived by then. */
const firstPaintOf = async re => {
  for (let i = 0; i < 60; i++) {
    const r = await read()
    if (re.test(r.text)) return r
    await wait(100)
  }
  return await read()
}

console.log('\nTHE REST-DAY RACE — what each screen says before the plan lands\n')

// ---------------------------------------------------------------------------
console.log('  CHAT — the first bubble, cold, no cached thread')
// ---------------------------------------------------------------------------
page = '/.tour-harness/chat.html'
await send('Page.navigate', { url: `http://127.0.0.1:${port}/?seed=opener&rows=0&planDelay=${PLAN_DELAY}` })
const chatFirst = await firstPaintOf(/Hey/)
const chatEarly = chatFirst.text
check('the opener is on screen before the plan is',
  /Hey/.test(chatEarly) && chatFirst.planArrived === false, { planArrived: chatFirst.planArrived, text: chatEarly.slice(0, 120) })
check('and it does NOT announce a rest day', !/rest day/i.test(chatEarly), chatEarly.slice(0, 160))
// RE-ANCHORED 31 Oct 2026 (chat 2b): the header now carries a fixed line, "Sees today's session, meals and logs",
// which is about what the coach is SENT, not a claim about today. The claim this guards is the opener's, so it is
// read off the conversation itself (null-safe: no thread fails the check).
check('nor any other claim about today', chatFirst.thread != null && /Hey/.test(chatFirst.thread) && !/today'?s |today was|recovery going/i.test(chatFirst.thread), (chatFirst.thread ?? 'NO THREAD').slice(0, 160))
await shoot('rest-day-race-chat-waiting')

// The plan lands at 1.2s — INSIDE the 2.5s ceiling, which is the case that
// used to fail. Give the finalize path room and then read again.
await wait(5000)
const chatLate = await text()
check('once the plan lands the opener is replaced, not frozen',
  !/Hey — how's it going\?/.test(chatLate) && !/rest day/i.test(chatLate), chatLate.slice(0, 200))
// THE PROPERTY, NOT THE NAME. This pinned "Squat & Carry" — today's session
// on the day it was written. The fixture's plan is laid out relative to the
// REAL weekday (real.tsx, availableIdx), so the same driver saw "Upper Pull &
// Core" two days later and failed on a screen that was right (10 Sep 2026).
// What the check means is "the coach now names a session, and no longer
// says it is waiting for the plan".
check('...and it no longer says it is waiting for the plan',
  !/Checking your plan/i.test(chatLate), chatLate.slice(0, 300))
// THIS PLAN IS NINE DAYS OLD (chat.tsx's created_at). The first chat is not the first day (1 Nov 2026, whole-app
// test #14): it said "Day one is today" and "you'll start light on purpose" to someone in their second week.
check('...and a plan nine days old is not greeted with "Day one"', !/Day one/i.test(chatLate), chatLate.slice(0, 400))
check('...nor told it will "start light"', !/start light/i.test(chatLate), chatLate.slice(0, 400))
const chatPlanFocus = await ev(`window.__todayFocus`)
await shoot('rest-day-race-chat-settled')

// ---------------------------------------------------------------------------
console.log('\n  HOME — the session block, same window')
// ---------------------------------------------------------------------------
page = '/.tour-harness/real.html'
await send('Page.navigate', { url: `http://127.0.0.1:${port}/?planDelay=${PLAN_DELAY}` })
// Home 2c (31 Oct 2026): the session is the glowing card; wait for it to be drawn at all.
const firstPaintOfHero = async () => {
  for (let i = 0; i < 60; i++) { const r = await read(); if (r.hero) return r; await wait(100) }
  return await read()
}
const homeFirst = await firstPaintOfHero()
const homeEarly = homeFirst.text
check('Home draws its session block before the plan is in',
  homeFirst.hero !== null && homeFirst.planArrived === false, { hero: homeFirst.hero, planArrived: homeFirst.planArrived })
check('Home says it is still checking, in Ashley\'s words',
  homeFirst.hero === 'unknown' && homeFirst.title === 'Checking your plan…', { hero: homeFirst.hero, title: homeFirst.title })
check('and it does NOT say rest day', !/Rest day/.test(homeEarly), homeEarly.slice(0, 200))
// One-page Home (17 Oct 2026): the docked button names the session, "Start Upper Pull & Core".
check('no Start button over a session it cannot name',
  !/(^|\n)Start \S/.test(homeEarly) && !/Continue session/.test(homeEarly), homeEarly.slice(0, 200))
// Home 2c: tomorrow is a fixed tile, labelled "Tomorrow" whatever it holds. The property is unchanged: it guesses
// nothing from the empty plan, so it holds a dash, never a session name or "Rest day".
check('no Tomorrow row guessed from the same empty plan',
  homeFirst.tomorrow === '—', homeFirst.tomorrow)
check('the rest of Home is still on screen — this is a block waiting, not a blank page',
  // 2a dropped the "Today so far" heading; the panel itself is the evidence.
  ['Calories', 'Protein', 'Water', 'Steps'].every(n => homeFirst.rings.includes(n)), homeFirst.rings)
await shoot('rest-day-race-home-waiting')

await wait(5000)
const homeLateR = await read()
const homeLate = homeLateR.text
// Same property, same reason as the chat check above: a named session with a
// real exercise count where "Checking your plan…" was, whichever day it is.
check('the block fills in once the plan arrives',
  !/Checking your plan/.test(homeLate) && homeLateR.hero !== 'unknown' && /^TODAY[^\n]*\n[\s\S]{0,200}\d+ exercises/im.test(homeLate), { hero: homeLateR.hero, text: homeLate.slice(0, 240) })
// EACH SURFACE AGREES WITH THE PLAN IT IS RENDERING.
//
// This used to say "the coach named the same session Home shows", comparing
// the coach's first bubble with Home's session name. The two are read off
// DIFFERENT HARNESS PAGES — the chat half from chat.html, Home from real.html —
// and those pages generate their own plans from their own profiles, so the same
// weekday holds a different session on each. On 14 Sep the coach correctly said
// "Day one is today: Squat & Carry" while Home correctly said "Upper Pull &
// Core", and the check called that a contradiction. It was comparing two
// universes.
//
// The promise underneath is "the coach never contradicts the app's numbers",
// which is a claim WITHIN one universe. So each page publishes the focus its
// own plan holds for today, and each surface is held to its own.
const homeFocus = homeLateR.title
const homePlanFocus = await ev(`window.__todayFocus`)
check('...and Home named the session its own plan holds for today',
  !!homeFocus && homeFocus === homePlanFocus, { homeFocus, homePlanFocus })
check('...and the coach named the session ITS plan holds for today',
  !!chatPlanFocus && chatLate.includes(chatPlanFocus), { chatPlanFocus, chat: chatLate.slice(0, 300) })
check('...with the button to start it, by name', !!homePlanFocus && homeLate.includes(`Start ${homePlanFocus}`), homeLate.slice(-240))
check('...and it no longer says it is checking', !/Checking your plan…/.test(homeLate))
check('the week header knows which week it is', /Week 2 of 16/i.test(homeLate), homeLate.slice(0, 80))
await shoot('rest-day-race-home-settled')

const err = await ev('window.__err ?? null')
check('no uncaught error on the page', err === null, err)

console.log(failures === 0 ? '\nAll rest-day-race checks passed.\n' : `\n${failures} check(s) FAILED.\n`)
ws.close(); chrome.kill(); server.close()
process.exit(failures === 0 ? 0 : 1)
