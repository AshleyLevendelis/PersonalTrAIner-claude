// ---------------------------------------------------------------------------
// verify:first-day — A NEW PERSON'S SIGN-UP DAY IS THEIR FIRST DAY, BEFORE ANY RELOAD (beta prep, 1 Dec 2026).
//
// Found by audit:beta-walk: straight after setup, the profile the app kept had no sign-up instant (the insert asked the
// database for the id only), so every rule that knows "today is their first day" read no. Day one's lunch was labelled
// last night's LEFTOVERS of a dinner nobody had cooked, and Nutrition said "Protein is behind — 147g to go" at noon.
// Both were right again after a reload, which is why nothing had seen it.
//
// Boots the WHOLE app as a phone that has never seen it (app-boot.html?fresh&anchor-new: the new profile lives on the
// page's fixed today), walks setup with a stand-in coach, taps Generate My Plan, and reads Nutrition without reloading.
// ---------------------------------------------------------------------------
import { createServer } from 'http'
import { readFileSync, existsSync, writeFileSync } from 'fs'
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
const browser = await chromium.launch()
const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 1, isMobile: true, hasTouch: true })
const page = await ctx.newPage()
const errors = []
page.on('pageerror', e => errors.push(String(e.message)))
const wait = ms => new Promise(r => setTimeout(r, ms))
let failures = 0, ran = 0
const check = (name, ok, detail) => { ran++; if (ok) console.log(`    ✓ ${name}`); else { failures++; console.error(`    ✗ ${name}${detail !== undefined ? ` — ${JSON.stringify(detail).slice(0, 400)}` : ''}`) } }
const shot = async name => { try { writeFileSync(new URL(`./first-day-${name}.png`, import.meta.url).pathname, await page.screenshot()) } catch { /* not a check */ } }
const body = () => page.evaluate(() => document.body.innerText).catch(() => '')
const sendText = async t => { await page.fill('.ob-composer-fade input', t, { timeout: 4000 }).catch(() => {}); await page.locator('button:has(svg.lucide-send)').click({ timeout: 4000 }).catch(() => {}); await wait(1200) }

console.log('\nA NEW PERSON\'S SIGN-UP DAY IS THEIR FIRST DAY, BEFORE ANY RELOAD')
await page.goto(`${origin}/.tour-harness/app-boot.html?fresh=1&anchor-new&clear-storage`)
await page.waitForSelector('[data-welcome-start]', { timeout: 20000 }).catch(() => {})
await page.locator('[data-welcome-start]').click({ timeout: 5000 }).catch(() => {})
await page.waitForSelector('.ob-composer-fade input', { timeout: 20000 }).catch(() => {})
await page.evaluate(AUTO)
let bodyPlaceholders = null, dietQuestion = null, daysPicked = null
// A whole setup: three meals (so there is a lunch), a weight (so there are targets), every other card its first answer.
for (let i = 0; i < 60 && !(await page.locator('[data-review-row]').count().catch(() => 1)); i++) {
  const c = page.locator('[data-slot-card]').last()
  // The health screen (27 Dec 2026) holds Next until its first two questions are answered.
  for (const label of ['None of these', 'Once or twice a week']) { const b = page.locator('[data-slot-card="healthSymptoms"]').getByText(label, { exact: true }); if (await b.count()) await b.click({ timeout: 3000 }).catch(() => {}) }
  if (await c.count()) {
    const key = await c.getAttribute('data-slot-card')
    if (key === 'age') {
      // A grey example number in an empty box reads as an answer already given.
      bodyPlaceholders ??= await page.evaluate(() => ['#slot-heightCm', '#slot-weightKg'].map(s => { const i = document.querySelector(s); return i ? i.placeholder : null }))
      await page.fill('#slot-age', '1990-05-17', { timeout: 2000 }).catch(() => {})
      await page.fill('#slot-heightCm', '178', { timeout: 2000 }).catch(() => {})
      await page.fill('#slot-weightKg', '85', { timeout: 2000 }).catch(() => {})
      await c.getByRole('button', { name: 'Save' }).click({ timeout: 3000 }).catch(() => {})
      await wait(1200); continue
    }
    if (key === 'dietaryPreferences' && dietQuestion == null) {
      // The tallest card in setup: it opens with its own question in sight, not scrolled to its foot.
      await wait(600)
      dietQuestion = await page.evaluate(() => { const q = document.querySelector('[data-onboarding-question]'); const box = q?.closest('.overflow-y-auto'); if (!q || !box) return { found: false }; const a = q.getBoundingClientRect(), b = box.getBoundingClientRect(); return { found: true, qTop: Math.round(a.top), boxTop: Math.round(b.top), tall: box.scrollHeight > box.clientHeight } })
    }
    // Straight into training (not the walking pathway), so today, a Wednesday, holds lifts to swap.
    if (key === 'startPreference') { await c.getByText('Straight into training', { exact: true }).click({ timeout: 2000 }).catch(() => {}); await wait(1200); continue }
    if (key === 'mealsPerDay') { await c.getByText('3 meals', { exact: true }).click({ timeout: 2000 }).catch(() => {}); await wait(1200); continue }
    if (key === 'trainingDays') {
      // Exactly Monday, Wednesday and Friday, whatever the card pre-ticked (a tap toggles).
      for (const d of ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun']) {
        const cell = c.getByLabel(d, { exact: true })
        const on = (await cell.getAttribute('aria-pressed').catch(() => null)) === 'true'
        if (on !== ['Mon', 'Wed', 'Fri'].includes(d)) await cell.click({ timeout: 2000 }).catch(() => {})
      }
      daysPicked = await c.evaluate(el => [...el.querySelectorAll('[aria-pressed="true"]')].map(b => b.getAttribute('aria-label')))
      await c.locator('[data-companion] button').first().click({ timeout: 2000 }).catch(() => {})
    }
    const n = c.locator('[data-slot-next]')
    if (await n.count() && await n.isEnabled().catch(() => false)) await n.click({ timeout: 3000 }).catch(() => {})
    else await c.locator('button').first().click({ timeout: 3000 }).catch(() => {})
    await wait(1200); continue
  }
  await sendText(/call you/i.test(await body()) ? 'Jo' : 'none')
}
check('the height and weight boxes show no example number before he types', Array.isArray(bodyPlaceholders) && bodyPlaceholders.every(p => p !== null && !/\d/.test(p)), bodyPlaceholders)
check('harness: the diet card is taller than the screen (the case binds)', dietQuestion?.tall === true, dietQuestion)
check('the diet question opens in sight, not cut off under the header', dietQuestion?.found === true && dietQuestion.qTop >= dietQuestion.boxTop, dietQuestion)
check('harness: setup picked Monday, Wednesday and Friday', JSON.stringify(daysPicked) === '["Mon","Wed","Fri"]', daysPicked)
check('harness: setup reached its summary', (await page.locator('[data-review-row]').count()) > 0, (await body()).slice(0, 200))
await page.getByRole('button', { name: /Generate My Plan/ }).click({ timeout: 8000 }).catch(() => {})
await page.waitForFunction(() => !document.querySelector('.ob-composer-fade input'), null, { timeout: 60000 }).catch(() => {})
await wait(2500)
// Out of the tour's way, as Skip does.
const skip = page.locator('button').filter({ hasText: /^Skip$/ })
if (await skip.count()) { const b = await skip.last().boundingBox().catch(() => null); if (b) await page.mouse.click(b.x + b.width / 2, b.y + b.height / 2); await wait(800) }

const db = await page.evaluate(() => window.__fakeDb)
const saved = (db?.fitness_profiles ?? []).slice(-1)[0]
check('harness: a profile was saved, and today is the day it was made', !!saved?.created_at && String(saved.created_at).slice(0, 10) === await page.evaluate(() => window.__harnessToday), saved?.created_at)

// A NEW PLAN BEGINS ON THE APP'S TODAY (the testers' report, 4 Dec 2026, S2 #3 and #6): the plan was stamped with the
// phone's own date while every screen read the app's clock, so on a clock that differs (the dev override) week 1 lay in
// the future: Home said "0 of 0 sessions", both strips drew training days as rest, and "Whole block" ran to the wrong day.
const mesoRows = (db?.mesocycle_weeks ?? []).filter(r => r.profile_id === saved?.id)
check('the new plan is saved as made on the app\'s today', mesoRows.length > 0 && mesoRows.every(r => String(r.created_at).slice(0, 10) === String(saved?.created_at).slice(0, 10)), mesoRows.map(r => r.created_at).slice(0, 2))
await page.evaluate(() => { location.hash = '#/tab/home' })
await wait(2500)
await shot('home')
const strip = await page.evaluate(() => { const g = document.querySelector('[data-home-week]'); if (!g) return null; return { label: g.getAttribute('aria-label'), looks: [...g.querySelectorAll('[data-look]')].map(c => c.getAttribute('data-look')), days: [...g.querySelectorAll('[data-look]')].map(c => c.getAttribute('aria-label')) } })
const planned = Number(strip?.label?.match(/of (\d+) sessions/)?.[1] ?? 0)
check('Home counts this week\'s sessions (Mon/Wed/Fri: never "0 of 0")', planned > 0, { label: strip?.label, days: (saved?.training_days ?? []).filter(d => d.available).map(d => d.day), weekOne: (mesoRows[0]?.days ?? []).map(d => `${d.day}:${(d.exercises ?? []).length}`) })
check('Home\'s strip draws the training days as training, not rest', !!strip && strip.looks.filter(l => ['due', 'today', 'missed', 'done', 'partial'].includes(l)).length >= 2, strip)
// "WHOLE BLOCK" ENDS WHEN THIS PLAN'S BLOCK DOES (the testers' report, S2 #6: "until Fri 1 Jan 2027" on a new plan, the
// phone's date plus four weeks). Today is a training day (Mon/Wed/Fri), so the last exercise's Swap reads it.
await page.evaluate(() => { location.hash = '#/tab/exercise' })
await wait(2500)
const lastLift = await page.evaluate(() => [...document.querySelectorAll('[data-exercise-name]')].map(n => n.getAttribute('data-exercise-name')).pop() ?? null)
const liftRow = page.locator(`[data-exercise-name=${JSON.stringify(lastLift ?? 'none')}]`)
if (!(await liftRow.locator('button[aria-label="Exercise options"]').count())) { await liftRow.locator('[role="button"], .cursor-pointer').first().click({ timeout: 3000 }).catch(() => {}); await wait(700) }
await liftRow.locator('button[aria-label="Exercise options"]').first().click({ timeout: 3000 }).catch(() => {})
await wait(600)
await page.locator('[data-testid="swap-exercise"]').click({ timeout: 3000 }).catch(() => {})
await wait(900)
if (await page.locator('[data-testid="swap-dialog"] [data-testid="reason-skip"]').count()) { await page.locator('[data-testid="swap-dialog"] [data-testid="reason-skip"]').click({ timeout: 2000 }).catch(() => {}); await wait(800) }
await page.locator('[data-testid="swap-dialog"] [data-testid="swap-option"]').first().click({ timeout: 3000 }).catch(() => {})
await wait(900)
const blockUntil = await page.locator('[data-testid="swap-dialog"] [data-testid="swap-block-until"]').textContent({ timeout: 3000 }).catch(() => null)
await shot('swap-until')
const untilDate = blockUntil?.match(/until \w{3} (\d{1,2}) (\w{3})( \d{4})?/)
const monthIdx = untilDate ? ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'].indexOf(untilDate[2]) : -1
const untilMs = untilDate ? new Date(Number(untilDate[3] ?? (await page.evaluate(() => window.__harnessToday)).slice(0, 4)), monthIdx, Number(untilDate[1]), 12).getTime() : NaN
const todayMs = new Date(`${await page.evaluate(() => window.__harnessToday)}T12:00:00`).getTime()
check('"Whole block" ends inside this plan\'s first block: after today, within five weeks of it', untilMs > todayMs && untilMs - todayMs <= 35 * 86400000, { blockUntil, today: await page.evaluate(() => window.__harnessToday) })
await page.keyboard.press('Escape'); await wait(600)
await page.evaluate(() => { location.hash = '#/tab/nutrition' })
await wait(3000)
await shot('nutrition')
const nut = await body()
// The binding case is real only when the day has a lunch at all.
check('harness: today\'s meals include a lunch', /\bLunch\b/.test(nut), nut.slice(0, 400))
const lunchLine = nut.match(/\bLunch\b[^\n]*/)?.[0] ?? ''
check('day one\'s lunch is cooked fresh, never "leftovers" of a dinner nobody had', /Lunch/.test(lunchLine) && !/LEFTOVERS/i.test(lunchLine), lunchLine)
check('Nutrition says nothing about protein being behind on the sign-up day', !/Protein is behind/.test(nut), nut.match(/[^\n]*behind[^\n]*/)?.[0])
// A BREAKFAST SWAP KEEPS THE DAY'S OTHER DISHES (the testers' report, 4 Dec 2026, S2 #4; his 10 Oct "Resize, else leave"):
// on a new plan, swapping breakfast replaced lunch's dish. Every other meal keeps its dish (a size may change).
const dishes = () => page.evaluate(() => Object.fromEntries([...document.querySelectorAll('[data-meal-name]')].map(n => [n.getAttribute('data-meal-name').toUpperCase(), n.textContent.trim()])))
const beforeSwap = await dishes()
await page.locator('[data-meal-row]').first().click({ timeout: 3000 }).catch(() => {})
await wait(1500)
await page.locator('button, [role="tab"]').filter({ hasText: /^Swap/ }).first().click({ timeout: 3000 }).catch(() => {})
await wait(2500)
const swapOpts = page.locator('[data-meal-swap-list] button:not([disabled]):not([data-meal-swap-show-all])')
const nOpts = await swapOpts.count()
if (nOpts) { await swapOpts.first().click({ timeout: 3000 }).catch(() => {}); await wait(2500) }
await page.keyboard.press('Escape'); await wait(1000)
await shot('meal-swapped')
const afterSwap = await dishes()
check('harness: breakfast had a swap option and changed', nOpts > 0 && !!beforeSwap.BREAKFAST && afterSwap.BREAKFAST !== beforeSwap.BREAKFAST, { beforeSwap, afterSwap, nOpts })
check('the breakfast swap left every other meal on its dish', ['LUNCH', 'DINNER', 'SNACK'].filter(k => beforeSwap[k]).length >= 2 && ['LUNCH', 'DINNER', 'SNACK'].every(k => !beforeSwap[k] || afterSwap[k] === beforeSwap[k]), { beforeSwap, afterSwap })
check('harness: no page errors', errors.length === 0, errors.slice(0, 3))

console.log(`\n${ran} checks ran. ${failures === 0 ? 'The sign-up day reads as the first day before any reload.' : `${failures} check(s) FAILED.`}\n`)
await browser.close(); server.close()
process.exit(failures === 0 ? 0 : 1)
