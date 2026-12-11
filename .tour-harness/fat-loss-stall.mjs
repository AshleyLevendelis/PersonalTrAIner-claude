// ---------------------------------------------------------------------------
// THE FAT-LOSS STALL OFFER ON THE REAL NUTRITION SCREEN (11 Dec 2026, the coaching rulebook's rank 10).
//
// IT PROVES, at 390x844 on the real NutritionDisplay: from weigh-ins, food and steps written into the store as INPUT,
// the app's own reading (fat-loss-store.ts loadFatLossTrend) puts ONE line above the meals with its step's buttons:
//   small    a stall with a whole log: "Trim 148 kcal" (what it moves on screen) or "Aim for 8,500 steps", Apply writes the stored adjustment
//            (or the step target), the read-back has an Undo that puts back exactly what it replaced, and the targets
//            sheet then says the trim is in force;
//   logging  the log first: nothing to apply, only "Got it";
//   break    after a trim and 14 weeks: "Take the break", the target is upkeep;
//   fast     over 1% a week: "Add 150 kcal back";
//   Not now  hides it, and it stays hidden on a fresh load (the same step, for a week);
//   before the migration, Apply says it is not switched on yet and writes nothing;
//   bmr      (the review, 11 Dec 2026) a sedentary woman held at her BMR, losing fast: "Add N kcal back" really raises
//            the calories Nutrition shows by N, and the read-back quotes the figure on screen;
//   quiet    a red flag, or a health or eating-very-little chat turn, takes the offer away AT ONCE;
//   stale    the coach's card, read before Nutrition applied a change, is refused at its tap and writes nothing.
// IT CANNOT PROVE that App.tsx shows it (no harness page boots App.tsx): test:fat-loss-stall §10 holds App's wiring.
// Every check runs every time. One exit.
// ---------------------------------------------------------------------------
import { createServer } from 'http'
import { readFileSync, existsSync, writeFileSync } from 'fs'
import { join, extname } from 'path'
import { createRequire } from 'module'
const require = createRequire(new URL('../package.json', import.meta.url).pathname)
const { chromium } = require('playwright')
const DIST = new URL('./dist/', import.meta.url).pathname
const T = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml', '.json': 'application/json', '.woff2': 'font/woff2' }
const server = createServer((q, r) => { const p = decodeURIComponent(q.url.split('?')[0]); const f = join(DIST, p); if (!existsSync(f)) { r.writeHead(404); r.end('nf'); return } r.writeHead(200, { 'Content-Type': T[extname(f)] ?? 'application/octet-stream' }); r.end(readFileSync(f)) })
await new Promise(r => server.listen(0, '127.0.0.1', r))
const origin = `http://127.0.0.1:${server.address().port}`
const browser = await chromium.launch()
const wait = ms => new Promise(r => setTimeout(r, ms))
let failures = 0, ran = 0
const check = (name, ok, detail) => { ran++; if (ok) console.log(`    ✓ ${name}`); else { failures++; console.error(`    ✗ ${name}${detail !== undefined ? ` — ${JSON.stringify(detail).slice(0, 400)}` : ''}`) } }
const until = async (fn, ok, tries = 40) => { let v; for (let i = 0; i < tries; i++) { v = await fn().catch(() => null); if (ok(v)) return v; await wait(250) } return v }

let loads = 0
async function open(scenario, { missing = false, ctx: keep = null } = {}) {
  const ctx = keep ?? await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 1, isMobile: true, hasTouch: true })
  const page = await ctx.newPage()
  if (missing) await page.addInitScript(() => { window.__missingColumns = ['calorie_adjustment'] })
  // A fresh address per load (a load counter, never the clock): the same address would only jump to its #fragment.
  await page.goto(`${origin}/.tour-harness/real.html?tour=off&fatloss=${scenario}&load=${++loads}#/tab/nutrition`)
  await until(() => page.evaluate(() => (window.__fatLossRead ?? 0) >= 1), v => v === true, 120)
  await wait(400)
  return { page, ctx }
}
const offer = page => page.evaluate(() => {
  const el = document.querySelector('[data-testid="fat-loss-offer"]')
  if (!el) return null
  const r = el.getBoundingClientRect()
  return { step: el.getAttribute('data-step'), text: el.textContent.trim(), buttons: [...el.querySelectorAll('button')].map(b => b.textContent.trim()), top: r.top, bottom: r.bottom }
})
const click = async (page, label) => { const b = page.locator('[data-testid="fat-loss-offer"] button', { hasText: label === 'Trim' ? /^Trim \d+ kcal$/ : label }); if (await b.count()) { await b.first().click({ timeout: 4000 }).catch(() => {}); return true } return false }
const stored = page => page.evaluate(() => { const r = (window.__fakeDb?.fitness_profiles ?? [])[0] ?? {}; return { adj: r.calorie_adjustment ?? null, steps: r.daily_step_target ?? null } })
const text = (page, id) => page.evaluate(i => document.querySelector(`[data-testid="${i}"]`)?.textContent.trim() ?? null, id)
const shot = async (page, name) => { try { writeFileSync(new URL(`./fat-loss-${name}.png`, import.meta.url).pathname, await page.screenshot()) } catch { /* not a check */ } }
const openSheet = async page => { await page.locator('[data-targets-row]').first().click({ timeout: 4000 }).catch(() => {}); await wait(500) }

console.log('\nFAT LOSS STALLING ON NUTRITION\n')

console.log('  1. A stall with a whole log: one small change, his pick')
{
  const { page, ctx } = await open('small')
  const o = await offer(page)
  check('1a. the offer is there, the small-change step', o?.step === 'small_change', o)
  check('1b. it names the trend in his numbers (80 kg, two weeks)', /80 kg/.test(o?.text ?? '') && /two weeks/.test(o?.text ?? ''), o?.text)
  // The trim's figure is what it moves the calories ON SCREEN by (the macro split rounds its grams): 140-150.
  const trimN = Number(((o?.buttons?.[0] ?? '').match(/^Trim (\d+) kcal$/) ?? [])[1] ?? NaN)
  check('1c. two choices and Not now: Trim about 150 kcal, Aim for 8,500 steps', trimN >= 140 && trimN <= 150 && JSON.stringify(o?.buttons.slice(1)) === JSON.stringify(['Aim for 8,500 steps', 'Not now']), o?.buttons)
  check('1d. it never says cardio', !/cardio/i.test(o?.text ?? 'cardio'), o?.text)
  // Where the meal offers sit, under the rings: one short scroll, then wholly above the tab bar.
  await page.evaluate(() => document.querySelector('[data-testid="fat-loss-offer"]')?.scrollIntoView({ block: 'center' }))
  await wait(300)
  const seen = await page.evaluate(() => { const el = document.querySelector('[data-testid="fat-loss-offer"]'); const nav = [...document.querySelectorAll('nav')].pop(); if (!el) return null; const r = el.getBoundingClientRect(); return { top: r.top, bottom: r.bottom, navTop: nav ? nav.getBoundingClientRect().top : 844 } })
  check('1e. scrolled to, the whole line and its buttons sit above the tab bar', !!seen && seen.top >= 0 && seen.bottom <= seen.navTop, seen)
  const nudges = await page.evaluate(() => document.querySelectorAll('[data-testid="fat-loss-offer"]').length + [...document.querySelectorAll('a,button,div')].filter(e => /^Protein is behind/.test(e.textContent.trim()) && e.children.length < 4).length)
  check('1e2. it is the only trainer line there (the macro nudge steps aside)', nudges === 1, nudges)
  await shot(page, '1-offer')
  const before = await stored(page)
  check('1f. nothing is stored before the tap', before.adj === null, before)
  const kcalShown = async () => Number(((await text(page, 'kcal-target')) ?? '').replace(/[^\d]/g, '') || NaN)
  const shownBefore = await kcalShown()
  await click(page, 'Trim')
  const done = await until(() => text(page, 'fat-loss-done'), v => !!v)
  const shownAfter = await until(kcalShown, v => v !== shownBefore)
  check('1g. the read-back says the new target on screen and how much less', (done ?? '').includes(`${trimN} less`) && (done ?? '').includes(shownAfter.toLocaleString('en-GB')) && shownBefore - shownAfter === trimN, { done, shownBefore, shownAfter, trimN })
  const after = await stored(page)
  check('1h. the trim is written to the store: 150, one change, today', after.adj?.trimKcal === 150 && after.adj?.changes === 1 && after.adj?.last?.kind === 'trim', after)
  check('1i. the offer has gone (one change at a time)', (await offer(page)) === null)
  await shot(page, '2-done')
  await openSheet(page)
  const trim = await text(page, 'targets-trim')
  check('1j. "How your targets are set" says the trim is in force, in the figure the button said', (trim ?? '').includes(`${trimN} kcal trim`), { trim, trimN })
  const floor = await text(page, 'targets-floor')
  check('1k. ...and the pace the target aims at (0.4 kg a week, 0.5%)', /0\.4 kg a week/.test(floor ?? '') && /0\.5%/.test(floor ?? ''), floor)
  await shot(page, '3-sheet')
  await page.keyboard.press('Escape'); await wait(400)
  await page.locator('[data-testid="fat-loss-undo"]').click({ timeout: 4000 }).catch(() => {})
  const undone = await until(() => text(page, 'fat-loss-done'), v => /Put back/.test(v ?? ''))
  check('1l. Undo says it is put back', /Put back/.test(undone ?? ''), undone)
  const back = await stored(page)
  check('1m. ...and the store holds exactly what it did before (nothing)', back.adj === null, back)
  check('1n. the offer can come back after the Undo', (await until(() => page.evaluate(() => !!document.querySelector('[data-testid="fat-loss-done"]') || !!document.querySelector('[data-testid="fat-loss-offer"]')), v => v === true)) === true)
  await ctx.close()
}

console.log('\n  2. The steps choice sets the step target, and its Undo puts the old one back')
{
  const { page, ctx } = await open('small')
  await click(page, 'Aim for 8,500 steps')
  const done = await until(() => text(page, 'fat-loss-done'), v => !!v)
  check('2a. the read-back names 8,500 steps and leaves calories alone', /8,500/.test(done ?? '') && /calories stay/.test(done ?? ''), done)
  const s = await stored(page)
  check('2b. the step target is 8,500 and the trim is untouched (0)', s.steps === 8500 && s.adj?.trimKcal === 0 && s.adj?.last?.kind === 'steps', s)
  await page.locator('[data-testid="fat-loss-undo"]').click({ timeout: 4000 }).catch(() => {})
  await until(() => text(page, 'fat-loss-done'), v => /Put back/.test(v ?? ''))
  const b = await stored(page)
  check('2c. Undo puts the step target back to 8,000', b.steps === 8000 && b.adj === null, b)
  await ctx.close()
}

console.log('\n  3. The log first: nothing to apply')
{
  const { page, ctx } = await open('logging')
  const o = await offer(page)
  check('3a. the log step, with only "Got it"', o?.step === 'logging' && JSON.stringify(o?.buttons) === JSON.stringify(['Got it']), o)
  check('3b. it says how many days are logged and asks for weekends and meals out', /of the last 14 days are logged/.test(o?.text ?? '') && /weekends/.test(o?.text ?? '') && /meals out/.test(o?.text ?? ''), o?.text)
  check('3c. no number to trim, no cardio, no blame', !/kcal|cardio|must not/i.test(o?.text ?? 'kcal'), o?.text)
  await shot(page, '4-logging')
  await ctx.close()
}

console.log('\n  4. After a trim and 14 weeks, a maintenance break')
{
  const { page, ctx } = await open('break')
  const o = await offer(page)
  check('4a. the break step, "Take the break"', o?.step === 'maintenance_break' && o?.buttons[0] === 'Take the break', o)
  await click(page, 'Take the break')
  const done = await until(() => text(page, 'fat-loss-done'), v => !!v)
  check('4b. the read-back says maintenance until a date', /maintenance/.test(done ?? '') && /until/.test(done ?? ''), done)
  const s = await stored(page)
  check('4c. the break is stored with two weeks of dates, and the trim kept for after', !!s.adj?.breakFrom && !!s.adj?.breakUntil && s.adj?.trimKcal === 150, s)
  await openSheet(page)
  const label = await page.evaluate(() => [...document.querySelectorAll('[data-testid="targets-derivation"] span')].map(x => x.textContent.trim()).find(t => /Maintenance break/.test(t)) ?? null)
  check('4d. the targets sheet labels it "Maintenance break"', label === 'Maintenance break', label)
  await shot(page, '5-break')
  await ctx.close()
}

console.log('\n  5. Losing over 1% a week: calories back')
{
  const { page, ctx } = await open('fast')
  const o = await offer(page)
  const backN = Number(((o?.buttons?.[0] ?? '').match(/^Add (\d+) kcal back$/) ?? [])[1] ?? NaN)
  check('5a. the too-fast step, "Add about 150 kcal back" (what it adds on screen)', o?.step === 'too_fast' && backN >= 140 && backN <= 160, o)
  await shot(page, '6-fast')
  await ctx.close()
}

console.log('\n  6. Not now, and a fresh load')
{
  const { page, ctx } = await open('small')
  await click(page, 'Not now')
  check('6a. Not now hides it', (await until(() => offer(page), v => v === null)) === null)
  await page.close()
  const again = await open('small', { ctx })
  check('6b. ...and a fresh load keeps it hidden (the same step, for a week)', (await offer(again.page)) === null, await offer(again.page))
  await ctx.close()
}

console.log('\n  7. Before the migration: said, nothing written')
{
  const { page, ctx } = await open('small', { missing: true })
  await click(page, 'Trim')
  const err = await until(() => text(page, 'fat-loss-error'), v => !!v)
  check("7a. it says the change isn't switched on yet", /isn't switched on yet/.test(err ?? ''), err)
  check('7b. nothing was written', (await stored(page)).adj === null)
  check('7c. no read-back pretends it worked', (await text(page, 'fat-loss-done')) === null)
  const left = await offer(page)
  check('7d. the offer stays, with exactly its own buttons (no "Saving…" left behind)', /^Trim \d+ kcal$/.test(left?.buttons?.[0] ?? '') && JSON.stringify(left?.buttons.slice(1)) === JSON.stringify(['Aim for 8,500 steps', 'Not now']), left?.buttons)
  await shot(page, '7-not-yet')
  await ctx.close()
}

console.log('\n  8. Held at her BMR: the add-back really raises the calories on screen')
{
  const { page, ctx } = await open('bmr')
  const o = await offer(page)
  const label = o?.buttons?.[0] ?? ''
  const n = Number((label.match(/Add (\d+) kcal back/) ?? [])[1] ?? NaN)
  check('8a. the too-fast step, "Add N kcal back" with N of 100 or more', o?.step === 'too_fast' && n >= 100, o)
  const kcal = async () => Number(((await text(page, 'kcal-target')) ?? '').replace(/[^\d]/g, '') || NaN)
  const before = await kcal()
  check('8b. Nutrition shows her BMR-held target (about 1,700)', before >= 1690 && before <= 1710, before)
  await click(page, label)
  const done = await until(() => text(page, 'fat-loss-done'), v => !!v)
  const after = await until(kcal, v => v !== before)
  check('8c. the calories on screen rose by exactly N', after - before === n, { before, after, n })
  check('8d. the read-back quotes the new figure on screen and N more', (done ?? '').includes(after.toLocaleString('en-GB')) && (done ?? '').includes(`${n} more`), done)
  const s = await stored(page)
  check('8e. the store holds the add-back (a trim of -150)', s.adj?.trimKcal === -150 && s.adj?.last?.kind === 'add_back', s)
  await shot(page, '8-bmr-addback')
  await ctx.close()
}

console.log('\n  9. A quiet takes the offer away at once')
{
  for (const [name, raise] of [['a red flag', 'redFlag'], ['a health or eating-very-little chat turn', 'fatLoss']]) {
    const { page, ctx } = await open('small')
    check(`9a. the offer is up before ${name}`, (await offer(page))?.step === 'small_change')
    await page.evaluate(async which => {
      const q = window.__quiets
      const id = window.__fatLoss.profile().id
      if (which === 'redFlag') { const m = await q.redFlag(); m.writeRedFlag(id, m.redFlagStateAt(q.now())) }
      else { const m = await q.fatLoss(); m.startFatLossQuiet(id, q.now()) }
    }, raise)
    check(`9b. after ${name}, the offer has gone without a reload`, (await until(() => offer(page), v => v === null)) === null)
    await ctx.close()
  }
}

console.log('\n  10. The coach\'s card read before a change on Nutrition is refused at its tap')
{
  const { page, ctx } = await open('small')
  const staleSteps = await page.evaluate(() => window.__fatLoss.trend()?.options.find(o => o.kind === 'steps') ?? null)
  check('10a. the coach could have offered steps (read before)', staleSteps?.stepTarget === 8500, staleSteps)
  await click(page, 'Trim')
  await until(() => text(page, 'fat-loss-done'), v => !!v)
  const r = await page.evaluate(async o => window.__fatLoss.controller.apply(o, 'small_change'), staleSteps).catch(e => ({ threw: String(e).slice(0, 200) }))
  check('10b. tapping that card now is refused (one change at a time, never trim and steps)', r && r.ok === false && /changed since/.test(r.reason), r)
  const s = await stored(page)
  check('10c. ...and wrote nothing: steps still 8,000, the trim one change', s.steps === 8000 && s.adj?.trimKcal === 150 && s.adj?.changes === 1, s)
  await ctx.close()
}

await browser.close()
server.close()
console.log(`\n${ran} checks ran.`)
if (failures > 0) { console.error(`\n${failures} check(s) failed`); process.exit(1) }
console.log('\nverify:fat-loss-stall: all passed\n')
