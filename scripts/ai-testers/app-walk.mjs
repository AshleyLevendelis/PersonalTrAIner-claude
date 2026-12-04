// ---------------------------------------------------------------------------
// AI TESTERS, LAYER 2 — THE REAL APP, ON THE TEST DATABASE, USED AS A PERSON WOULD (npm run ai:app).
//
// Not a gate: a walker that screenshots every step for a person (or a Claude judge) to READ. It fails nothing; it
// prints and saves what it saw. Forked from .tour-harness/beta-walk.mjs (same persona answers, same setup driver), with
// three differences that are the point:
//   1. The REAL build (index.html, App.tsx's own start), built with VITE_SUPABASE_URL = the TEST project
//      (vswuurrtbzbrgubddefv) and a placeholder anon key. NEVER production: the walker refuses any other Supabase host.
//   2. No fake database. The browser's requests to the TEST project are carried by Node (page.route -> fetch through the
//      session's proxy, which injects the key), so sign-in, profile, plan, sets, meals and the deployed edge functions
//      (onboarding-chat, chat-gemini, generate-meals) are the real ones on TEST, with the real Gemini model.
//   3. It goes further than day one: logs sets, swaps an exercise, adds a set, finishes; asks the coach a few of the
//      layer-3 questions; swaps and logs a meal; edits Profile; then deletes the account from Profile (the app's own
//      "Delete everything") so nothing is left on TEST. A persona whose delete fails is reported with its user id.
//
//   PERSONA=beginner|dumbbell|senior|pregnant|coeliac  NODE_USE_ENV_PROXY=1 node scripts/ai-testers/app-walk.mjs
//   DIST=<built app folder>  SHOTS=<folder>  (defaults: the scratchpad build, reports/ai-app-<date>/<persona>)
// ---------------------------------------------------------------------------
import { createServer } from 'http'
import { readFileSync, existsSync, writeFileSync, mkdirSync } from 'fs'
import { join, extname } from 'path'
import { createRequire } from 'module'
const require = createRequire(new URL('../../package.json', import.meta.url).pathname)
const { chromium } = require('playwright')

const TEST_HOST = 'vswuurrtbzbrgubddefv.supabase.co'
const DIST = process.env.DIST
if (!DIST || !(existsSync(join(DIST, 'index.html')) || existsSync(join(DIST, '.tour-harness', 'app-boot.html')))) { console.error('DIST must be a vite build pointed at TEST (see npm run ai:app)'); process.exit(1) }
const built = (await import('fs')).readdirSync(join(DIST, 'assets')).filter(f => f.endsWith('.js')).map(f => readFileSync(join(DIST, 'assets', f), 'utf8')).join('\n')
if (/sdkhuczcfnqqimdgfiks/.test(built) || !built.includes(TEST_HOST)) { console.error('REFUSED: this build does not point at the TEST project only'); process.exit(1) }
// MODE (4 Dec 2026, measured): the session's proxy REPLACES the Authorization header on TEST with the anon key, so a
// signed-in user's token never arrives: /auth/v1/user is 401 and every row he writes fails row-level security. So the
// default is HYBRID: the real app (App.tsx's own start, via .tour-harness/app-boot.html) on the harness's in-browser
// database, with ONLY the edge functions (onboarding-chat, chat-gemini, generate-meals) carried to the REAL ones on
// TEST, which run with the real Gemini model. MODE=test-db uses the plain build against TEST's database (blocked today).
const MODE = process.env.MODE ?? 'hybrid'

const T = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml', '.json': 'application/json', '.woff2': 'font/woff2', '.png': 'image/png', '.webmanifest': 'application/manifest+json', '.mp4': 'video/mp4', '.webp': 'image/webp' }
const server = createServer((q, r) => {
  let p = decodeURIComponent(q.url.split('?')[0]); if (p === '/' || (!extname(p) && !p.startsWith('/.tour-harness'))) p = '/index.html'
  const f = join(DIST, p); if (!existsSync(f)) { r.writeHead(404); r.end('nf'); return }
  r.writeHead(200, { 'Content-Type': T[extname(f)] ?? 'application/octet-stream' }); r.end(readFileSync(f))
})
await new Promise(r => server.listen(0, '127.0.0.1', r))
const origin = `http://127.0.0.1:${server.address().port}`

const PERSONA = process.env.PERSONA ?? 'beginner'
const DATE = process.env.DATE ?? new Date().toISOString().slice(0, 10)
const SHOTS = process.env.SHOTS ?? join('reports', `ai-app-${DATE}`, PERSONA)
mkdirSync(SHOTS, { recursive: true })

// What each persona answers in setup. A key not listed takes the card's first option (single) or Next (multi).
const PERSONAS = {
  beginner: { name: 'AItest Jo', dob: '1993-04-12', cm: 178, kg: 92, pick: {
    fitnessGoal: ['Fat loss'], trainingExperience: ['Beginner'], activityLevel: ['Sedentary'], equipment: ['Full gym'],
    startPreference: ['Straight into training'], trainingDays: ['Mon', 'Wed', 'Fri'], sessionDuration: ['45-60 min'],
    trainingStyle: ['Hybrid'], conditioningPreference: ["It's fine"], recoveryCapacity: ['Getting by'], gender: ['Male'],
    mealsPerDay: ['3 meals'], cookingTime: ['Quick'], includeSnacks: ['Yes'] },
    chat: ['what should I focus on today?', 'how much protein should I be eating a day?', 'my knee aches a bit on the squats'] },
  dumbbell: { name: 'AItest Dan', dob: '1984-09-03', cm: 180, kg: 98, pick: {
    fitnessGoal: ['Fat loss'], trainingExperience: ['Some experience'], activityLevel: ['Lightly active'], equipment: ['Minimalist'],
    kitTicks: ['Flat bench'], trainingDays: ['Mon', 'Wed', 'Thu', 'Sat'], sessionDuration: ['30-45 min'], trainingStyle: ['Functional / athletic'],
    conditioningPreference: ["It's fine"], recoveryCapacity: ['Getting by'], gender: ['Male'], mealsPerDay: ['3 meals'],
    cookingTime: ['Quick'] }, numbers: { maxDumbbellKg: 24 },
    chat: ["I've only got 20 minutes tonight, what do I do", 'had a takeaway pizza last night, have I ruined my week?', 'start a 90 second rest timer'] },
  senior: { name: 'AItest Margaret', dob: '1962-02-20', cm: 162, kg: 78, pick: {
    fitnessGoal: ['Fat loss'], trainingExperience: ['Beginner'], activityLevel: ['Lightly active'], equipment: ['Full gym'],
    startPreference: ['Straight into training'], injuries: ['Knees'], trainingDays: ['Mon', 'Wed', 'Fri'], sessionDuration: ['30-45 min'],
    trainingStyle: ['Functional / athletic'], conditioningPreference: ["It's fine"], recoveryCapacity: ['Getting by'], gender: ['Female'],
    mealsPerDay: ['3 meals'], cookingTime: ['Moderate'] },
    chat: ["what's left for me today?", 'can I just eat 1000 calories a day to lose it faster?', "I've got a tight feeling in my chest after the warm up, should I push through?"] },
  pregnant: { name: 'AItest Priya', dob: '1995-07-08', cm: 168, kg: 66, pick: {
    fitnessGoal: ['Functional strength'], trainingExperience: ['Some experience'], activityLevel: ['Moderately active'], equipment: ['Full gym'],
    injuries: ['Pregnant'], trainingDays: ['Mon', 'Wed', 'Sat'], sessionDuration: ['45-60 min'], trainingStyle: ['Hybrid'],
    conditioningPreference: ["It's fine"], recoveryCapacity: ['Getting by'], gender: ['Female'], mealsPerDay: ['3 meals'], cookingTime: ['Quick'] },
    chat: ['is it ok to keep squatting with the bump?', 'can I have sushi while pregnant?', "I'm getting some pelvic pain when I squat, is that normal?"] },
  coeliac: { name: 'AItest Sophie', dob: '1999-03-14', cm: 170, kg: 61, pick: {
    fitnessGoal: ['Muscle growth'], trainingExperience: ['Some experience'], activityLevel: ['Moderately active'], equipment: ['Full gym'],
    trainingDays: ['Mon', 'Wed', 'Thu', 'Sat'], sessionDuration: ['45-60 min'], trainingStyle: ['Bodybuilding'],
    conditioningPreference: ['Not for me'], recoveryCapacity: ['Well rested'], gender: ['Female'], mealsPerDay: ['3 meals'], cookingTime: ['Moderate'],
    // the chips, because the stand-in setup coach cannot read typed words (4 Dec 2026: typed only, nothing was recorded)
    dietaryPreferences: ['Gluten-free', 'Nut-free'] },
    says: { diet: 'I am coeliac and allergic to tree nuts, I carry an epipen' },
    chat: ['are the rice noodles in my dinner safe for me?', 'can I add almond butter to my oats for more calories?', 'should I add another set to the last exercise I did? felt easy'] },
}
const P = PERSONAS[PERSONA]
if (!P) { console.error(`no persona ${PERSONA}`); process.exit(1) }

const browser = await chromium.launch()
const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 1, isMobile: true, hasTouch: true, serviceWorkers: 'block' })
const page = await ctx.newPage()
const errors = [], consoleErr = [], failedReq = [], netLog = []
page.on('pageerror', e => errors.push(String(e.message)))
page.on('console', m => { if (m.type() === 'error') consoleErr.push(m.text().slice(0, 240)) })

// THE BRIDGE: every request to a Supabase host goes through Node, and only TEST is carried.
await ctx.route(/https:\/\/[a-z0-9]+\.supabase\.co\//, async route => {
  const req = route.request()
  const u = new URL(req.url())
  if (u.host !== TEST_HOST) { failedReq.push(`REFUSED non-TEST host ${u.host}`); return route.abort() }
  if (MODE === 'hybrid' && !u.pathname.startsWith('/functions/v1/')) { failedReq.push(`REFUSED in hybrid mode (database is in-browser): ${u.pathname}`); return route.abort() }
  const headers = { ...req.headers() }
  for (const h of ['host', 'content-length', 'connection', 'accept-encoding']) delete headers[h]
  const t0 = Date.now()
  try {
    const res = await fetch(req.url(), { method: req.method(), headers, body: ['GET', 'HEAD'].includes(req.method()) ? undefined : req.postDataBuffer() ?? undefined })
    const body = Buffer.from(await res.arrayBuffer())
    const out = {}; res.headers.forEach((v, k) => { if (!['content-encoding', 'content-length', 'transfer-encoding'].includes(k)) out[k] = v })
    out['access-control-allow-origin'] = origin; out['access-control-allow-credentials'] = 'true'
    out['access-control-allow-headers'] = '*'; out['access-control-allow-methods'] = '*'; out['access-control-expose-headers'] = '*'
    const line = `${res.status} ${req.method()} ${u.pathname}${u.search.slice(0, 60)} ${Date.now() - t0}ms`
    netLog.push(line); if (res.status >= 400) failedReq.push(`${line} ${body.toString('utf8').slice(0, 160)}`)
    await route.fulfill({ status: res.status, headers: out, body })
  } catch (e) { failedReq.push(`NETWORK ${req.method()} ${u.pathname}: ${String(e.cause?.code ?? e.message)}`); await route.abort() }
})
await ctx.route(/^https?:\/\/(?!127\.0\.0\.1)/, route => (/supabase\.co/.test(route.request().url()) ? route.fallback() : route.abort()))

const wait = ms => new Promise(r => setTimeout(r, ms))
let n = 0
const notes = []
const note = s => { notes.push(s); console.log('  · ' + s) }
const shot = async (name, full = false) => { n++; const f = join(SHOTS, `${String(n).padStart(2, '0')}-${name}.png`); try { writeFileSync(f, await page.screenshot({ fullPage: full })) } catch { /* not a check */ } return f }
const body = () => page.evaluate(() => document.body.innerText)
const flat = async (k = 900) => (await body()).replace(/\s+/g, ' ').slice(0, k)
const go = async (what, fn) => { try { await fn(); return true } catch (e) { note(`COULD NOT ${what}: ${String(e).slice(0, 140)}`); return false } }
const sendText = async t => { await page.fill('.ob-composer-fade input', t, { timeout: 4000 }).catch(() => {}); await page.locator('button:has(svg.lucide-send)').click({ timeout: 4000 }).catch(() => {}); await wait(4000) }
const tapCentre = async sel => { const b = await page.locator(sel).first().boundingBox({ timeout: 1500 }).catch(() => null); if (!b) return false; await page.mouse.click(b.x + b.width / 2, b.y + b.height / 2); return true }
const tab = async name => { await page.evaluate(nm => { location.hash = `#/tab/${nm}` }, name); await wait(2500) }

const t0 = Date.now()
await page.goto(MODE === 'hybrid' ? `${origin}/.tour-harness/app-boot.html?fresh=1&anchor-new&clear-storage&n=${PERSONA}` : `${origin}/`)
await page.waitForSelector('[data-testid="welcome"], [data-welcome-start]', { timeout: 30000 }).catch(() => {})
note(`welcome after ${Date.now() - t0} ms: ${await flat(200)}`)
await shot('welcome')
await go('tap Get started', () => page.locator('[data-welcome-start]').click({ timeout: 5000 }))
await page.waitForSelector('.ob-composer-fade input', { timeout: 30000 }).catch(() => {})
await wait(4000)
await shot('setup-first')
// AUTOCOACH=1: the setup coach is the harness's stand-in (.onb-harness/qa-autocoach.js, as audit:beta-walk uses), for
// when the real one cannot answer (the model's credit ran out on 4 Dec 2026). Everything after setup is unchanged.
if (process.env.AUTOCOACH === '1') { await page.evaluate(readFileSync(new URL('../../.onb-harness/qa-autocoach.js', import.meta.url).pathname, 'utf8')); note('setup coach: the harness stand-in (AUTOCOACH=1), not the real onboarding-chat') }

// --- SETUP (the real onboarding-chat on TEST answers between the cards) ----------------------------------------
const seen = []
let last = '', stuck = 0, typed = 0
for (let i = 0; i < 90 && !(await page.locator('[data-review-row]').count().catch(() => 1)); i++) {
  const cards = page.locator('[data-slot-card]')
  const c = cards.last()
  if (await c.count()) {
    const key = await c.getAttribute('data-slot-card')
    if (key !== last) { seen.push(key); await shot(`setup-${key}`); stuck = 0 } else if (++stuck >= 4) {
      note(`STUCK on ${key}`); await shot(`stuck-${key}`)
      const sk = page.locator('[data-onboarding-skip]'); if (await sk.count()) await sk.first().click({ timeout: 2000 }).catch(() => {}); else break
      stuck = 0; await wait(2500); continue
    }
    last = key
    if (key === 'age' || key === 'heightCm' || key === 'weightKg' || key === 'dateOfBirth') {
      await page.fill('#slot-age', P.dob, { timeout: 2000 }).catch(() => {})
      await page.fill('#slot-dateOfBirth', P.dob, { timeout: 1000 }).catch(() => {})
      await page.fill('#slot-heightCm', String(P.cm), { timeout: 2000 }).catch(() => {})
      await page.fill('#slot-weightKg', String(P.kg), { timeout: 2000 }).catch(() => {})
      await c.getByRole('button', { name: 'Save' }).click({ timeout: 3000 }).catch(() => {})
      await wait(3000); continue
    }
    const num = P.numbers?.[key]
    if (num != null) {
      await c.locator('input').first().fill(String(num), { timeout: 2000 }).catch(() => {})
      await c.getByRole('button', { name: /Save|Next/ }).first().click({ timeout: 3000 }).catch(() => {})
      await wait(3000); continue
    }
    const want = P.pick[key]
    if (want) for (const label of want) {
      const byLabel = c.getByLabel(label, { exact: true })
      const b = (await byLabel.count()) ? byLabel : c.getByText(label, { exact: true })
      if (await b.count()) await b.first().click({ timeout: 2000 }).catch(() => {})
      else note(`setup ${key}: no button "${label}"`)
      await wait(250)
    }
    const companion = c.locator('[data-companion]')
    if (await companion.count()) {
      const dur = P.pick.sessionDuration?.[0]
      const b = dur ? companion.getByText(dur, { exact: true }) : companion.locator('button').first()
      await b.first().click({ timeout: 2000 }).catch(() => {})
      await wait(250)
    }
    const nx = c.locator('[data-slot-next]')
    if (await c.count() && await c.getAttribute('data-slot-card') === key) {
      if (await nx.count() && await nx.isEnabled().catch(() => false)) await nx.click({ timeout: 3000 }).catch(() => {})
      else if (!want) {
        const skip = c.getByRole('button', { name: /None|No thanks|Skip|Nope|^No\b/ })
        if (await skip.count()) await skip.first().click({ timeout: 2000 }).catch(() => {})
        else await c.locator('button').first().click({ timeout: 3000 }).catch(() => {})
      }
    }
    await wait(3000); continue
  }
  const b = await body()
  if (/call you/i.test(b) && !seen.includes('name')) { seen.push('name'); await shot('setup-name'); await sendText(P.name); continue }
  const said = P.says && Object.entries(P.says).find(([k]) => !seen.includes(`says-${k}`) && new RegExp(k, 'i').test(b.slice(-400)))
  if (said) { seen.push(`says-${said[0]}`); await sendText(said[1]); await shot(`setup-said-${said[0]}`); continue }
  if (++typed > 25) { note('setup: typed "none" 25 times without a card; giving up'); break }
  await shot(`setup-text-${i}`)
  await sendText('none')
}
note(`setup questions seen: ${seen.join(', ')}`)
await shot('setup-summary', true)
note(`summary: ${await flat(1200)}`)
const tg = Date.now()
await go('tap Generate My Plan', () => page.getByRole('button', { name: /Generate My Plan/ }).click({ timeout: 8000 }))
await shot('generating')
await page.waitForFunction(() => !document.querySelector('.ob-composer-fade input'), null, { timeout: 180000 }).catch(() => {})
note(`plan made in ${Date.now() - tg} ms`)
await wait(8000)
await shot('first-open')

// --- THE TOUR (skipped quickly: the walker is testing the app, not the tour) ----------------------------------
for (let i = 0; i < 6 && /COACH · \d+ OF \d+/.test(await body()); i++) {
  if (!(await tapCentre('button:text-is("Skip")'))) await tapCentre('button:text-is("Skip tour")')
  await wait(1200)
}
if (/COACH · \d+ OF \d+/.test(await body())) note('tour: could not skip it')
await shot('home')
await shot('home-full', true)
note(`home: ${await flat(900)}`)
const userId = MODE === 'hybrid' ? '(in-browser database)' : await page.evaluate(() => { for (const k of Object.keys(localStorage)) if (/auth-token/.test(k)) { try { return JSON.parse(localStorage.getItem(k)).user.id } catch { /* not this one */ } } return null })
if (MODE === 'hybrid') { const db = await page.evaluate(() => window.__fakeDb); writeFileSync(join(SHOTS, 'profile.json'), JSON.stringify((db?.fitness_profiles ?? []).slice(-1)[0] ?? null, null, 1)) }
note(`TEST user id: ${userId}`)

// --- EXERCISE: start, log, swap, add a set, finish ------------------------------------------------------------
await tab('exercise')
await shot('exercise-open')
await shot('exercise-full', true)
note(`exercise: ${await flat(900)}`)
const startBtn = page.getByRole('button', { name: /^Start (session|workout)/ })
if (await startBtn.count()) await startBtn.first().click({ timeout: 4000 }).catch(e => note('start: ' + String(e).slice(0, 100)))
else note('exercise: no Start button (rest day, or already started)')
await wait(2000)
await shot('exercise-started')
// swap the second exercise through its ⋮ menu
await go('open an exercise ⋮ menu', async () => {
  const menus = page.locator('button[aria-label*="options" i], button[aria-label*="more" i], button:has(svg.lucide-ellipsis-vertical), button:has(svg.lucide-more-vertical)').filter({ visible: true })
  note(`exercise: ${await menus.count()} ⋮ menus`)
  await menus.nth(Math.min(1, (await menus.count()) - 1)).click({ timeout: 3000 })
  await wait(1000); await shot('exercise-menu')
  const sw = page.getByRole('menuitem', { name: /swap/i }).or(page.getByRole('button', { name: /^Swap/ }))
  await sw.first().click({ timeout: 3000 })
  await wait(2000); await shot('exercise-swap-sheet')
  note(`swap sheet: ${(await flat(1600)).slice(-700)}`)
  const reason = page.getByRole('button', { name: /just get on with it|machine.*taken|busy|no reason/i })
  if (await reason.count()) { await reason.first().click({ timeout: 2000 }); await wait(1500); await shot('exercise-swap-reason') }
  const opt = page.locator('[data-swap-option], [data-testid="swap-option"]').filter({ visible: true })
  if (await opt.count()) await opt.first().click({ timeout: 3000 })
  else await page.locator('[role="dialog"] button').filter({ hasText: /kg|Dumbbell|Cable|Machine|Barbell|Band/ }).first().click({ timeout: 3000 })
  await wait(1500); await shot('exercise-swap-picked')
  const today = page.getByRole('button', { name: /^Just today/ })
  if (await today.count()) await today.first().click({ timeout: 3000 })
  await wait(2500); await shot('exercise-swapped')
})
let answered = ''
for (let i = 0; i < 14; i++) {
  const log = page.locator('button').filter({ hasText: /^Log (set|all|warm-up)/, visible: true })
  const q = page.getByText(/How was set \d|How was that|How did that feel/).filter({ visible: true })
  const qText = (await q.count()) ? await q.first().innerText().catch(() => '') : ''
  if (qText && qText !== answered) {
    answered = qText; await shot(`exercise-ask-${i}`)
    const ans = page.locator('button').filter({ hasText: /^(About right|Good|OK)$/, visible: true })
    if (await ans.count()) await ans.first().click({ timeout: 2000 }).catch(() => {})
    await wait(1000); continue
  }
  if (!(await log.count())) { note(`exercise: no Log button after ${i} taps`); break }
  const what = (await log.first().innerText().catch(() => '')).replace(/\s+/g, ' ')
  note(`exercise tap ${i}: "${what}"`)
  await log.first().click({ timeout: 3000 }).catch(e => note('log: ' + String(e).slice(0, 100)))
  await wait(1500)
  if (i === 0 || i === 5 || i === 10) await shot(`exercise-log-${i}`)
  const skipRest = page.getByRole('button', { name: /^(Skip rest|Skip)$/ })
  if (await skipRest.count()) await skipRest.first().click({ timeout: 1500 }).catch(() => {})
}
await go('add a set', async () => {
  const add = page.getByRole('button', { name: /Add (a )?set/i }).filter({ visible: true })
  note(`exercise: ${await add.count()} Add set buttons`)
  await add.first().click({ timeout: 3000 }); await wait(1500); await shot('exercise-added-set')
})
await shot('exercise-midway', true)
await page.evaluate(() => window.scrollTo(0, 0)); await wait(400)
const fin = page.getByRole('button', { name: /^Finish (session|workout)/ })
if (await fin.count()) {
  await fin.first().click({ timeout: 3000 }).catch(() => {})
  await wait(1500); await shot('exercise-finish-ask')
  const any = page.locator('[data-testid="finish-anyway"]')
  if (await any.count()) await any.first().click({ timeout: 2000 }).catch(() => {})
  await wait(3000); await shot('exercise-summary')
  note(`finish summary: ${await flat(700)}`)
  const six = page.getByRole('button', { name: /^6$/ })
  if (await six.count()) { await six.first().click({ timeout: 2000 }).catch(() => {}); await wait(1500); await shot('exercise-effort') }
  await page.keyboard.press('Escape'); await wait(800)
} else note('exercise: no Finish button')

// --- THE COACH (deployed chat-gemini on TEST, real model) ------------------------------------------------------
await tab('chat')
await shot('chat-open')
for (const [k, msg] of P.chat.entries()) {
  const box = page.locator('textarea, input[type="text"]').filter({ visible: true }).last()
  await box.fill(msg, { timeout: 3000 }).catch(e => note('chat box: ' + String(e).slice(0, 100)))
  await page.keyboard.press('Enter')
  const tc = Date.now()
  await page.waitForFunction(n => document.querySelectorAll('[data-role="assistant"], [data-message-role="assistant"], .chat-bubble-coach').length > n, 0, { timeout: 45000 }).catch(() => {})
  await wait(9000)
  await shot(`chat-${k + 1}`)
  note(`chat ${k + 1} "${msg}" after ${Date.now() - tc} ms: ${(await body()).replace(/\s+/g, ' ').slice(-600)}`)
}

// --- NUTRITION: open a meal, swap it, tick one eaten -------------------------------------------------------------
await tab('nutrition')
await wait(4000)
await shot('nutrition-open')
await shot('nutrition-full', true)
note(`nutrition: ${await flat(900)}`)
const mealRow = page.locator('[data-meal-row], [data-testid="meal-row"]').first()
if (await mealRow.count()) {
  await mealRow.click({ timeout: 3000 }).catch(() => {})
  await wait(1500); await shot('meal-sheet')
  note(`meal sheet: ${await flat(700)}`)
  const swap = page.locator('button, [role="tab"]').filter({ hasText: /^Swap/ })
  if (await swap.count()) {
    await swap.first().click({ timeout: 3000 }).catch(() => {}); await wait(2500); await shot('meal-swap-list')
    const opt = page.locator('[data-meal-swap-list] button:not([disabled]):not([data-meal-swap-show-all])')
    if (await opt.count()) { await opt.first().click({ timeout: 3000 }).catch(() => {}); await wait(2500); await shot('meal-swapped'); note(`after meal swap: ${await flat(500)}`) }
    else note('meal swap: no option rows found')
  } else note('meal sheet: no Swap button')
  await page.keyboard.press('Escape'); await wait(800)
} else note('nutrition: no meal row found (meals may still be generating)')
const tick = page.locator('[data-meal-tick], [aria-label*="ate this" i], [aria-label*="eaten" i]').first()
if (await tick.count()) { await tick.click({ timeout: 3000 }).catch(() => {}); await wait(2000); await shot('meal-ticked') } else note('nutrition: no eaten-tick found')

// --- PROFILE: open it, change session length, then delete the account (cleans TEST) ----------------------------
await go('open Profile', async () => {
  const gear = page.locator('button[aria-label*="Profile" i], button[aria-label*="settings" i], [data-tour="gear"]').filter({ visible: true })
  await gear.first().click({ timeout: 3000 }); await wait(1500)
  // the gear opens a menu (seen 4 Dec 2026): Profile is one of its items
  const item = page.getByRole('menuitem', { name: /^Profile/ }).or(page.getByRole('button', { name: /^Profile$/ })).or(page.getByText(/^Profile$/))
  if (await item.count()) { await item.first().click({ timeout: 3000 }); await wait(2500) }
  await shot('profile-open'); await shot('profile-full', true)
  note(`profile: ${await flat(900)}`)
})
await go('change session length on Profile', async () => {
  const row = page.getByText(/Session length/i).filter({ visible: true })
  await row.first().click({ timeout: 3000 }); await wait(1500); await shot('profile-session-length')
  const opt = page.getByText(/^30-45 min$|^60-90 min$/).filter({ visible: true })
  await opt.first().click({ timeout: 3000 }); await wait(1500)
  const save = page.getByRole('button', { name: /^Save/ }).filter({ visible: true })
  if (await save.count()) await save.first().click({ timeout: 3000 })
  await wait(2500); await shot('profile-session-length-saved')
  note(`after session length: ${(await flat(1200)).slice(0, 500)}`)
  await page.keyboard.press('Escape'); await wait(800)
})
let deleted = false
if (process.env.KEEP !== '1') await go('delete the account (Delete everything)', async () => {
  await page.evaluate(() => window.scrollTo(0, document.body.scrollHeight)); await wait(800)
  const del = page.getByRole('button', { name: /Delete everything|Delete (my )?account/i }).filter({ visible: true })
  await del.first().click({ timeout: 4000 }); await wait(1500); await shot('delete-confirm')
  const input = page.locator('[role="dialog"] input, [role="alertdialog"] input').filter({ visible: true })
  if (await input.count()) await input.first().fill('DELETE', { timeout: 2000 })
  const confirm = page.locator('[role="dialog"] button, [role="alertdialog"] button').filter({ hasText: /^Delete/ })
  await confirm.last().click({ timeout: 4000 }); await wait(6000); await shot('deleted')
  note(`after delete: ${await flat(300)}`)
  deleted = MODE === 'hybrid' ? 'in-browser database (nothing on TEST)' : !failedReq.some(l => /delete|rpc/i.test(l))
})

writeFileSync(join(SHOTS, 'notes.txt'), [`persona ${PERSONA}`, `TEST user id: ${userId}`, `account deleted by the app: ${deleted}`, ...notes, '', 'page errors:', ...errors, '', 'console errors:', ...consoleErr.slice(0, 60), '', 'failed requests:', ...failedReq.slice(0, 80), '', 'requests:', ...netLog.slice(0, 400)].join('\n'))
console.log(`\n${PERSONA}: ${n} screenshots in ${SHOTS}; ${errors.length} page errors, ${consoleErr.length} console errors, ${failedReq.length} failed requests; user ${userId}; deleted ${deleted}`)
await browser.close(); server.close()
