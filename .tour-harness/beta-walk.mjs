// ---------------------------------------------------------------------------
// audit:beta-walk — A BRAND-NEW PERSON'S FIRST DAY, END TO END (his ruling of 1 Dec 2026, "Private beta prep").
//
// NOT A GATE. An audit walker: it boots the WHOLE app (app-boot.html, App.tsx's own start, the fake database) as a phone
// that has never seen the app (?fresh), and walks one persona from the welcome page through setup, the tour, Home, the
// first Exercise day, Nutrition day 1 and the first coach chat, screenshotting every screen into SHOTS (default: the
// scratchpad folder given by BETA_SHOTS) for a person to READ. It prints what it saw; it fails nothing.
//
// The setup coach is a stand-in (qa-autocoach.js asks the next open question): no model is reachable from a cloud
// session. The training coach is left unreachable on purpose unless COACH=stub, which is itself one of the audit's
// questions ("what does a new person see if the coach is down?").
//
//   PERSONA=beginner|dumbbell|senior|pregnant  node .tour-harness/beta-walk.mjs
// ---------------------------------------------------------------------------
import { createServer } from 'http'
import { readFileSync, existsSync, writeFileSync, mkdirSync } from 'fs'
import { join, extname } from 'path'
import { createRequire } from 'module'
const require = createRequire(new URL('../package.json', import.meta.url).pathname)
const { chromium } = require('playwright')
const DIST = new URL('./dist/', import.meta.url).pathname
const AUTO = readFileSync(new URL('../.onb-harness/qa-autocoach.js', import.meta.url).pathname, 'utf8')
const T = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml', '.json': 'application/json', '.woff2': 'font/woff2' }
const server = createServer((q, r) => { const p = decodeURIComponent(q.url.split('?')[0]); const f = join(DIST, p); if (!existsSync(f)) { r.writeHead(404); r.end('nf'); return } r.writeHead(200, { 'Content-Type': T[extname(f)] ?? 'application/octet-stream' }); r.end(readFileSync(f)) })
await new Promise(r => server.listen(0, '127.0.0.1', r))
const origin = `http://127.0.0.1:${server.address().port}`

const PERSONA = process.env.PERSONA ?? 'beginner'
const SHOTS = join(process.env.BETA_SHOTS ?? '/tmp', PERSONA)
mkdirSync(SHOTS, { recursive: true })

// What each persona answers. A key not listed takes the card's first option (single) or Next with nothing (multi).
const PERSONAS = {
  beginner: { name: 'Jo', dob: '1993-04-12', cm: 178, kg: 92, pick: {
    fitnessGoal: ['Fat loss'], trainingExperience: ['Beginner'], activityLevel: ['Sedentary'], equipment: ['Full gym'],
    startPreference: ['Straight into training'], trainingDays: ['Mon', 'Wed', 'Fri'], sessionDuration: ['45-60 min'],
    trainingStyle: ['Hybrid'], conditioningPreference: ["It's fine"], recoveryCapacity: ['Getting by'], gender: ['Male'],
    mealsPerDay: ['3 meals'], cookingTime: ['Quick'], includeSnacks: ['Yes'] } },
  dumbbell: { name: 'Priya', dob: '1989-09-03', cm: 165, kg: 63, pick: {
    fitnessGoal: ['Muscle growth'], trainingExperience: ['Experienced'], activityLevel: ['Moderately active'], equipment: ['Minimalist'],
    kitTicks: ['Flat bench', 'Kettlebell', 'Resistance bands', 'Pull-up bar', 'Weighted bag'], trainingDays: ['Mon', 'Wed', 'Thu', 'Sat'], sessionDuration: ['45-60 min'], trainingStyle: ['Bodybuilding'],
    conditioningPreference: ['Not for me'], recoveryCapacity: ['Well rested'], gender: ['Female'], mealsPerDay: ['4 meals'],
    cookingTime: ['Moderate'] }, numbers: { maxDumbbellKg: 22.5 } },
  senior: { name: 'Margaret', dob: '1961-02-20', cm: 162, kg: 71, pick: {
    fitnessGoal: ['Functional strength'], trainingExperience: ['Beginner'], activityLevel: ['Lightly active'], equipment: ['Full gym'],
    startPreference: ['Straight into training'], injuries: ['Knees'], trainingDays: ['Mon', 'Wed', 'Fri'], sessionDuration: ['30-45 min'],
    trainingStyle: ['Functional / athletic'], conditioningPreference: ["It's fine"], recoveryCapacity: ['Getting by'], gender: ['Female'],
    mealsPerDay: ['3 meals'], cookingTime: ['Moderate'] } },
  pregnant: { name: 'Sophie', dob: '1994-07-08', cm: 168, kg: 66, pick: {
    fitnessGoal: ['Functional strength'], trainingExperience: ['Some experience'], activityLevel: ['Moderately active'], equipment: ['Full gym'],
    injuries: ['Pregnant'], trainingDays: ['Tue', 'Thu', 'Sat'], sessionDuration: ['30-45 min'], trainingStyle: ['Hybrid'],
    conditioningPreference: ["It's fine"], recoveryCapacity: ['Getting by'], gender: ['Female'], mealsPerDay: ['3 meals'], cookingTime: ['Quick'] } },
}
const P = PERSONAS[PERSONA]

const browser = await chromium.launch()
const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 1, isMobile: true, hasTouch: true })
const page = await ctx.newPage()
const errors = [], consoleErr = []
page.on('pageerror', e => errors.push(String(e.message)))
page.on('console', m => { if (m.type() === 'error') consoleErr.push(m.text().slice(0, 200)) })
if (process.env.COACH === 'stub') {
  await page.route('**/functions/v1/chat-gemini**', r => r.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ reply: 'Today is your first session. Start with the warm-up, then take the first lift easy.' }) }))
}
const wait = ms => new Promise(r => setTimeout(r, ms))
let n = 0
const notes = []
const note = s => { notes.push(s); console.log('  · ' + s) }
const shot = async (name, full = false) => { n++; const f = join(SHOTS, `${String(n).padStart(2, '0')}-${name}.png`); try { writeFileSync(f, await page.screenshot({ fullPage: full })) } catch { /* not a check */ } return f }
const body = () => page.evaluate(() => document.body.innerText)
const go = async (what, fn) => { try { await fn(); return true } catch (e) { note(`COULD NOT ${what}: ${String(e).slice(0, 140)}`); return false } }
const sendText = async t => { await page.fill('.ob-composer-fade input', t, { timeout: 4000 }).catch(() => {}); await page.locator('button:has(svg.lucide-send)').click({ timeout: 4000 }).catch(() => {}); await wait(1300) }

const t0 = Date.now()
await page.goto(`${origin}/.tour-harness/app-boot.html?fresh=1&anchor-new&clear-storage&n=${PERSONA}`)
await page.waitForSelector('[data-testid="welcome"]', { timeout: 20000 }).catch(() => {})
note(`welcome page after ${Date.now() - t0} ms`)
await shot('welcome')
await go('tap Get started', () => page.locator('[data-welcome-start]').click({ timeout: 5000 }))
await page.waitForSelector('.ob-composer-fade input', { timeout: 20000 }).catch(() => {})
await shot('setup-first')
await page.evaluate(AUTO)

// --- SETUP ------------------------------------------------------------------
const seen = []
let last = '', stuck = 0
for (let i = 0; i < 70 && !(await page.locator('[data-review-row]').count().catch(() => 1)); i++) {
  const cards = page.locator('[data-slot-card]')
  const c = cards.last()
  if (await c.count()) {
    const key = await c.getAttribute('data-slot-card')
    // The health screen (27 Dec 2026) holds Next until its first two questions are answered.
    if (key === 'healthSymptoms') for (const label of ['None of these', 'Once or twice a week']) await c.getByText(label, { exact: true }).click({ timeout: 3000 }).catch(() => {})
    const sig = key + i
    if (key !== last) { seen.push(key); await shot(`setup-${key}`); stuck = 0 } else if (++stuck >= 4) {
      note(`STUCK on ${key}`); await shot(`stuck-${key}`)
      const sk = page.locator('[data-onboarding-skip]'); if (await sk.count()) await sk.first().click({ timeout: 2000 }).catch(() => {}); else break
      stuck = 0; await wait(1300); continue
    }
    last = key
    if (key === 'age' || key === 'heightCm' || key === 'weightKg' || key === 'dateOfBirth') {
      await page.fill('#slot-age', P.dob, { timeout: 2000 }).catch(() => {})
      await page.fill('#slot-dateOfBirth', P.dob, { timeout: 1000 }).catch(() => {})
      await page.fill('#slot-heightCm', String(P.cm), { timeout: 2000 }).catch(() => {})
      await page.fill('#slot-weightKg', String(P.kg), { timeout: 2000 }).catch(() => {})
      await c.getByRole('button', { name: 'Save' }).click({ timeout: 3000 }).catch(() => {})
      await wait(1300); continue
    }
    const num = P.numbers?.[key]
    if (num != null) {
      await c.locator('input').first().fill(String(num), { timeout: 2000 }).catch(() => {})
      await c.getByRole('button', { name: /Save|Next/ }).first().click({ timeout: 3000 }).catch(() => {})
      await wait(1300); continue
    }
    const want = P.pick[key]
    if (want) for (const label of want) {
      const byLabel = c.getByLabel(label, { exact: true })
      const b = (await byLabel.count()) ? byLabel : c.getByText(label, { exact: true })
      if (await b.count()) await b.first().click({ timeout: 2000 }).catch(() => {})
      else note(`setup ${key}: no button "${label}"`)
      await wait(250)
    }
    // a second question on the same screen (days + session length)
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
    await wait(1300); continue
  }
  const b = await body()
  if (/call you/i.test(b) && !seen.includes('name')) { seen.push('name'); await shot('setup-name'); await sendText(P.name); continue }
  if (!seen.includes('text' + i)) await shot(`setup-text-${i}`)
  await sendText('none')
}
note(`setup questions seen: ${seen.join(', ')}`)
await shot('setup-summary', true)
const summary = await body()
note(`summary: ${summary.replace(/\s+/g, ' ').slice(0, 900)}`)
const tg = Date.now()
await go('tap Generate My Plan', () => page.getByRole('button', { name: /Generate My Plan/ }).click({ timeout: 8000 }))
await shot('generating')
await page.waitForFunction(() => !document.querySelector('.ob-composer-fade input'), null, { timeout: 90000 }).catch(() => {})
note(`plan made in ${Date.now() - tg} ms`)
await wait(3000)
await shot('first-open')

// --- THE TOUR ---------------------------------------------------------------
const tourT = Date.now()
let stops = 0
const tapCentre = async sel => { const b = await page.locator(sel).first().boundingBox({ timeout: 1500 }).catch(() => null); if (!b) return false; await page.mouse.click(b.x + b.width / 2, b.y + b.height / 2); return true }
const HINT = { 'Tap Nutrition': '[data-tour="navNutrition"]', 'Tap Exercise': '[data-tour="navExercise"]', 'Tap Tools': '[data-tour="navTools"]', 'Tap the chat button': '[data-tour="chatfab"]' }
let prevStop = '', sameStop = 0
for (let i = 0; i < 60; i++) {
  const txt = await body()
  const stop = txt.match(/COACH · (\d+) OF (\d+)/)
  if (!stop) break
  const hint = txt.match(/→ ([^\n]+)/)?.[1]?.trim()
  if (stop[1] !== prevStop) { await shot(`tour-${stop[1].padStart(2, '0')}`); stops++; sameStop = 0 }
  else if (++sameStop > 6) { note(`tour stuck at stop ${stop[1]} (hint: ${hint})`); await shot(`tour-stuck-${stop[1]}`); break }
  prevStop = stop[1]
  const btn = page.locator('button').filter({ hasText: /^(Show me around|Next|Finish|Still cooking…)$/ })
  if (hint && HINT[hint]) { await tapCentre(HINT[hint]); await wait(1300); continue }
  if (hint && /✓/.test(hint)) {
    const ok = await tapCentre('button[data-tour="setrow"]') || await tapCentre('[data-tour="setrow"] button[aria-label*="Save" i]')
    if (!ok) note(`tour stop ${stop[1]}: could not find the ✓ (${hint})`)
    await wait(1500); continue
  }
  if (!(await btn.count())) { if (sameStop === 3) note(`tour stop ${stop[1]}: no Next for a while, hint=${hint}`); await wait(800); continue }
  const label = (await btn.last().innerText().catch(() => '')).trim()
  if (label === 'Still cooking…') { await wait(1500); continue }
  const bb = await btn.last().boundingBox({ timeout: 1500 }).catch(() => null)
  if (bb) await page.mouse.click(bb.x + bb.width / 2, bb.y + bb.height / 2)
  else note(`tour stop ${stop[1]}: Next has no box`)
  await wait(1100)
}
if (/COACH · \d+ OF \d+/.test(await body())) { note('tour still up: tapping Skip'); await tapCentre('button:text-is("Skip")'); await wait(800) }
note(`tour: ${stops} stops in ${Math.round((Date.now() - tourT) / 1000)} s`)
await shot('after-tour')
const db0 = await page.evaluate(() => window.__fakeDb)
const prof = (db0?.fitness_profiles ?? []).slice(-1)[0]
writeFileSync(join(SHOTS, 'profile.json'), JSON.stringify(prof ?? null, null, 1))
note(`home: ${(await body()).replace(/\s+/g, ' ').slice(0, 700)}`)
await page.evaluate(() => window.scrollTo(0, 0))
await shot('home-full', true)

const tab = async name => { await page.evaluate(n => { location.hash = `#/tab/${n}` }, name); await wait(1800) }

// --- EXERCISE, DAY 1 ---------------------------------------------------------
await tab('exercise')
await shot('exercise-open')
await shot('exercise-full', true)
note(`exercise: ${(await body()).replace(/\s+/g, ' ').slice(0, 900)}`)
const startBtn = page.getByRole('button', { name: /^Start (session|workout)/ })
{
  if (await startBtn.count()) await startBtn.first().click({ timeout: 4000 }).catch(e => note('start: ' + String(e).slice(0, 100)))
  else note('exercise: no Start button (the tour\'s set may have started it)')
  await wait(1500)
  await shot('exercise-started')
  let answered = ''
  for (let i = 0; i < 40; i++) {
    const log = page.locator('button').filter({ hasText: /^Log (set|all|warm-up)/, visible: true })
    const q = page.getByText(/How was set \d|How was that|How did that feel/).filter({ visible: true })
    const qText = (await q.count()) ? await q.first().innerText().catch(() => '') : ''
    if (qText && qText !== answered) {
      answered = qText
      await shot(`exercise-ask-${i}`)
      const ans = page.locator('button').filter({ hasText: /^(About right|Good|OK)$/, visible: true })
      if (await ans.count()) await ans.first().click({ timeout: 2000 }).catch(() => {})
      await wait(800); continue
    }
    if (!(await log.count())) { note(`exercise: no Log button after ${i} taps`); break }
    const what = (await log.first().innerText().catch(() => '')).replace(/\s+/g, ' ')
    if (i < 3 || i % 4 === 0) note(`exercise tap ${i}: "${what}"`)
    await log.first().click({ timeout: 3000 }).catch(e => note('log: ' + String(e).slice(0, 100)))
    await wait(900)
    if (i === 0 || i === 3 || i === 8 || i === 15) await shot(`exercise-log-${i}`)
    // rest timer / sheets: close anything modal that blocks
    const skipRest = page.getByRole('button', { name: /^(Skip rest|Skip)$/ })
    if (await skipRest.count()) await skipRest.first().click({ timeout: 1500 }).catch(() => {})
  }
  await shot('exercise-midway', true)
  await page.evaluate(() => window.scrollTo(0, 0)); await wait(300)
  const fin = page.getByRole('button', { name: /^Finish session/ })
  if (await fin.count()) {
    await fin.first().click({ timeout: 3000 }).catch(() => {})
    await wait(900); await shot('exercise-finish-ask')
    const any = page.locator('[data-testid="finish-anyway"]')
    if (await any.count()) await any.first().click({ timeout: 2000 }).catch(() => {})
    await wait(1500); await shot('exercise-summary')
    note(`summary: ${(await body()).replace(/\s+/g, ' ').slice(0, 600)}`)
    const seven = page.getByRole('button', { name: /^6$/ })
    if (await seven.count()) { await seven.first().click({ timeout: 2000 }).catch(() => {}); await wait(800); await shot('exercise-effort') }
  } else note('exercise: no Finish session button')
}

// --- NUTRITION, DAY 1 --------------------------------------------------------
await tab('nutrition')
await wait(2500)
await shot('nutrition-open')
await shot('nutrition-full', true)
note(`nutrition: ${(await body()).replace(/\s+/g, ' ').slice(0, 900)}`)
const mealRow = page.locator('[data-meal-row], [data-testid="meal-row"]').first()
if (await mealRow.count()) {
  await mealRow.click({ timeout: 3000 }).catch(() => {})
  await wait(1200); await shot('meal-sheet')
  note(`meal sheet: ${(await body()).replace(/\s+/g, ' ').slice(0, 600)}`)
  const swap = page.locator('button, [role="tab"]').filter({ hasText: /^Swap/ })
  if (await swap.count()) {
    await swap.first().click({ timeout: 3000 }).catch(() => {}); await wait(1500); await shot('meal-swap-list')
    const opt = page.locator('[data-meal-swap-list] button:not([disabled]):not([data-meal-swap-show-all])')
    if (await opt.count()) { await opt.first().click({ timeout: 3000 }).catch(() => {}); await wait(1500); await shot('meal-swapped') }
    else note('meal swap: no option rows found')
  } else note('meal sheet: no Swap button')
  await page.keyboard.press('Escape'); await wait(600)
} else note('nutrition: no meal row found')
const tick = page.locator('[data-meal-tick], [aria-label*="ate this" i], [aria-label*="eaten" i]').first()
if (await tick.count()) { await tick.click({ timeout: 3000 }).catch(() => {}); await wait(1200); await shot('meal-ticked') } else note('nutrition: no eaten-tick found')

// --- THE COACH ---------------------------------------------------------------
await tab('chat')
await wait(2000)
await shot('chat-open')
note(`chat open: ${(await body()).replace(/\s+/g, ' ').slice(0, 500)}`)
const box = page.locator('textarea, input[type="text"]').last()
await box.fill('What should I do today?', { timeout: 3000 }).catch(e => note('chat box: ' + String(e).slice(0, 100)))
await page.keyboard.press('Enter')
const tc = Date.now()
await wait(6000)
await shot('chat-reply')
note(`chat after ${Date.now() - tc} ms: ${(await body()).replace(/\s+/g, ' ').slice(-500)}`)
await wait(20000)
await shot('chat-reply-26s')
note(`chat after 26 s: ${(await body()).replace(/\s+/g, ' ').slice(-400)}`)

writeFileSync(join(SHOTS, 'notes.txt'), [...notes, '', 'page errors:', ...errors, '', 'console errors:', ...consoleErr.slice(0, 40)].join('\n'))
console.log(`\n${PERSONA}: ${n} screenshots in ${SHOTS}; ${errors.length} page errors, ${consoleErr.length} console errors`)
await browser.close(); server.close()
