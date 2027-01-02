// THE BODY LOOK ON A PHONE (1 Jan 2027, docs/plans/phone-body-look.md): the whole app booted, Home and Exercise.
//   A. the figure is the day's, hers for a woman, unlit on a rest day, and behind every control
//   B. the words stand clear of what is lit
//   C. the weight panel types into the open row's own boxes, the bar is that weight, and what is logged is what it said
//   D. it fits at 320 and 390, and at large text
import http from 'node:http'; import fs from 'node:fs'; import path from 'node:path'
import { createRequire } from 'node:module'; import { execSync } from 'node:child_process'
const { chromium } = createRequire(import.meta.url)('playwright')
const ROOT = path.resolve(import.meta.dirname, '..'), DIST = path.join(ROOT, '.tour-harness/dist')
if (!process.env.NO_BUILD) execSync('npx vite build --config .tour-harness/vite.config.ts', { cwd: ROOT, stdio: 'ignore' })
let ran = 0, failed = 0
const check = (l, ok, x) => { ran++; if (ok) console.log(`  ok: ${l}`); else { failed++; console.log(`  FAIL: ${l}${x !== undefined ? ` — ${JSON.stringify(x).slice(0, 300)}` : ''}`) } }
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css' }
const server = http.createServer((q, r) => { const f = path.join(DIST, q.url.split('?')[0]); if (!fs.existsSync(f)) { r.writeHead(404); r.end(); return } r.writeHead(200, { 'Content-Type': TYPES[path.extname(f)] ?? 'application/octet-stream' }); r.end(fs.readFileSync(f)) })
await new Promise(r => server.listen(0, r))
const browser = await chromium.launch()
const shots = process.env.SHOTS
async function open(query, { width = 390, text = 100 } = {}) {
  const ctx = await browser.newContext({ viewport: { width, height: 844 }, deviceScaleFactor: shots ? 2 : 1 })
  const p = await ctx.newPage(); p.setDefaultTimeout(8000); p.errs = []; p.on('pageerror', e => p.errs.push(e.message))
  await p.route(/^https:/, r => r.abort())
  if (text !== 100) await p.addInitScript(t => addEventListener('DOMContentLoaded', () => { document.documentElement.style.fontSize = `${t}%` }), text)
  await p.goto(`http://127.0.0.1:${server.address().port}/.tour-harness/app-boot.html?${query}`)
  await p.waitForSelector('[data-body-figure] path', { timeout: 15000, state: 'attached' }).catch(() => {})
  await p.waitForTimeout(700)
  return p
}
const figure = p => p.evaluate(() => {
  const s = [...document.querySelectorAll('.body-stage')].find(e => e.getBoundingClientRect().width > 0)
  return s ? { region: s.dataset.region, sex: s.dataset.sex, paths: s.querySelectorAll('path').length, lit: [...new Set([...s.querySelectorAll('[data-lit="primary"]')].map(e => e.dataset.slug ?? '?'))] } : null
})
const toExercise = async p => { await p.getByRole('button', { name: 'Exercise', exact: true }).last().click(); await p.waitForTimeout(900) }
const sideways = p => p.evaluate(() => document.documentElement.scrollWidth - innerWidth)
const shot = async (p, n) => { if (shots) await p.screenshot({ path: path.join(shots, `${n}.png`) }) }

const run = async () => {
  const [push, leg, rest, her] = await Promise.all([open('session-day=first'), open('session-day&strength-week'), open('rest'), open('session-day=first&persona=home-beginner')])
  console.log('A. The figure is the day\'s')
  const f = { push: await figure(push), leg: await figure(leg), rest: await figure(rest), her: await figure(her) }
  check('a push day: the upper body, its muscles lit', f.push?.region === 'upper' && f.push.lit.length > 0 && f.push.paths > 30, f.push)
  check('a leg day: cropped on the legs, lit', f.leg?.region === 'lower' && f.leg.lit.length > 0, f.leg)
  check('a rest day: the figure stands, nothing lit', f.rest?.paths > 30 && f.rest.lit.length === 0, f.rest)
  check('hers on a woman\'s app, his on a man\'s', f.her?.sex === 'female' && f.push?.sex === 'male' && f.her.paths > 30, [f.her?.sex, f.push?.sex])
  const hit = await push.evaluate(() => ['[data-testid="home-consistency"]', '[data-home-hero] button'].map(q => { const e = document.querySelector(q); if (!e) return q + ' missing'; const r = e.getBoundingClientRect(); const at = document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2); return e.contains(at) || at?.contains(e) ? true : at?.outerHTML.slice(0, 80) }))
  check('it is never in front of a control', hit.every(h => h === true), hit)
  await shot(push, 'home-push'); await shot(leg, 'home-legs'); await shot(rest, 'home-rest'); await shot(her, 'home-her')

  console.log('B. The words stand clear of what is lit')
  for (const [n, p] of [['push', push], ['leg', leg]]) {
    const at = await p.evaluate(() => {
      const t = document.querySelector('[data-home-title]').getBoundingClientRect(), s = document.querySelector('.body-stage svg'), b = s.getBoundingClientRect()
      const stops = [...getComputedStyle(s).webkitMaskImage.matchAll(/rgba?\(0, 0, 0(?:, ([\d.]+))?\) ([\d.]+)%/g)].map(m => [m[1] == null ? 1 : +m[1], +m[2]])
      const y = (t.top - b.top) / b.height * 100
      let a = stops.at(-1)?.[0] ?? 1
      for (let i = 1; i < stops.length; i++) if (y <= stops[i][1] && y >= stops[i - 1][1]) { const [a0, y0] = stops[i - 1], [a1, y1] = stops[i]; a = a0 + (a1 - a0) * (y - y0) / (y1 - y0) }
      return { y: Math.round(y), a: Math.round(a * 100) / 100 }
    })
    check(`${n}: behind the session's name the figure is down to half its strength or less`, at.a <= 0.5, at)
  }

  console.log('C. A row for each set: done, now, still to come')
  await toExercise(leg); await shot(leg, 'exercise-legs')
  await leg.getByTestId('hero-start').click(); await leg.waitForTimeout(600)
  const row = leg.locator('[data-exercise-name="Barbell Squats"]').first()
  await row.evaluate(e => e.scrollIntoView({ block: 'center' }))
  if (!await row.getByTestId('card-plate-calc').count()) await row.getByText('Barbell Squats').first().click()
  await leg.waitForTimeout(400)
  await row.getByTestId('log-all-warmups').click(); await leg.waitForTimeout(600)
  const states = () => row.getByTestId('working-row').evaluateAll(r => r.map(x => x.dataset.rowState).join())
  const s0 = await states()
  check('set 1 is the one to do now, the rest still to come, and no bar is drawn', /^now(,next)+$/.test(s0) && await row.locator('[data-loaded-bar]').count() === 0, s0)
  const box = row.getByTestId('working-row').first().locator('input')
  await box.nth(0).fill('82.5'); await box.nth(1).fill('7')
  const lit = await row.getByTestId('working-row').evaluateAll(r => r.slice(0, 2).map(x => getComputedStyle(x.querySelector('.set-tick')).backgroundImage !== 'none'))
  check('its tick alone is the filled one', lit[0] === true && lit[1] === false, lit)
  await row.getByTestId('card-plate-calc').click(); await leg.waitForTimeout(500)
  const opened = await leg.locator('[role="dialog"] input').first().inputValue()
  check('"Plate calculator" opens at the weight in that row', Number(opened) === 82.5, opened)
  await leg.keyboard.press('Escape'); await leg.waitForTimeout(400)
  await row.getByTestId('working-row').first().evaluate(e => scrollTo(0, e.getBoundingClientRect().top + scrollY - 200)); await leg.waitForTimeout(200); await shot(leg, 'lifting')
  await row.getByRole('button', { name: 'Save set 1', exact: true }).click(); await leg.waitForTimeout(700)
  const said = await row.getByTestId('set-receipt').last().innerText()
  check('the tick saves what the row said', said.includes('82.5') && /\b7\b/.test(said), said)
  const s1 = await states()
  check('...that row is done, and the next is the one to do', /^done,now/.test(s1), s1)
  const first = row.getByTestId('working-row').first()
  await first.locator('input').nth(0).fill('90'); await leg.waitForTimeout(300)
  const changed = [await first.getAttribute('data-row-state'), await first.locator('.set-tick').getAttribute('aria-label')]
  check('a logged set whose box is changed stops reading as done until it is ticked again', changed[0] === 'edited' && /save it again/.test(changed[1]), changed)
  await first.locator('.set-tick').click(); await leg.waitForTimeout(700)
  check('...and is done again once it is', await first.getAttribute('data-row-state') === 'done', await states())
  const calc = async () => { await row.getByTestId('card-plate-calc').click(); await leg.waitForTimeout(400); const v = await leg.locator('[role="dialog"] input').first().inputValue(); return v }
  const before = await calc(); await leg.locator('[role="dialog"] input').first().fill('140'); await leg.keyboard.press('Escape'); await leg.waitForTimeout(400)
  const again = await calc(); await leg.keyboard.press('Escape'); await leg.waitForTimeout(400)
  check('the calculator starts from the set each time, never from what was typed for the last one', Number(before) > 0 && again === before, [before, again])
  const keys = await row.locator('.set-tick, [data-testid="card-plate-calc"], [data-testid="add-set"]').evaluateAll(b => b.map(x => x.offsetHeight))
  check('every tick and button is at least 44px', keys.length >= 5 && keys.every(k => k >= 44), keys)

  console.log('D. It fits')
  for (const [width, text] of [[320, 100], [390, 130]]) {
    const p = await open('session-day&strength-week', { width, text })
    const h = await sideways(p); const four = await p.evaluate(() => [...document.querySelectorAll('[data-key-row] span:first-child')].filter(e => e.scrollWidth > e.clientWidth + 1).map(e => e.textContent))
    await shot(p, `home-${width}-${text}`)
    await toExercise(p); const e = await sideways(p)
    await p.getByTestId('hero-start').click(); await p.waitForTimeout(500)
    const r = p.locator('[data-exercise-name="Barbell Squats"]').first(); await r.evaluate(x => x.scrollIntoView({ block: 'center' }))
    if (!await r.getByTestId('card-plate-calc').count()) await r.getByText('Barbell Squats').first().click()
    await p.waitForTimeout(400)
    const over = await r.evaluate(x => { const b = x.getBoundingClientRect(); return [...x.querySelectorAll('.set-box, .set-tick, [data-unit], [data-testid="add-set"], [data-testid="card-plate-calc"]')].filter(y => { const c = y.getBoundingClientRect(); return c.width && (c.right > b.right + 1 || c.left < b.left - 1) }).length })
    await r.getByTestId('working-row').first().evaluate(x => scrollTo(0, x.getBoundingClientRect().top + scrollY - 200)); await shot(p, `lifting-${width}-${text}`)
    check(`${width}px, text ${text}%: nothing runs off Home, Exercise or the set rows`, h <= 0 && e <= 0 && over === 0 && four.length === 0, { h, e, over, four })
  }
  {
    // The largest text on a small phone: the fifth tab ran off the screen and the chat's own name was cut (2 Jan 2027).
    const p = await open('session-day&strength-week', { width: 360, text: 131 })
    const bar = await p.evaluate(() => { const b = document.querySelector('[data-tab-bar]').getBoundingClientRect(); return [...document.querySelectorAll('[data-tab-bar] button')].map(x => { const r = x.getBoundingClientRect(), s = x.querySelector('span:last-of-type'); return r.left >= b.left - 1 && r.right <= b.right + 1 && (!s || s.scrollWidth <= x.clientWidth + 1) }) })
    await p.evaluate(() => { location.hash = '#/tab/chat' }); await p.waitForTimeout(900)
    const name = await p.evaluate(() => { const h = [...document.querySelectorAll('h2')].find(x => x.textContent === 'Personal TrAIner' && x.offsetParent); return !!h && h.scrollWidth <= h.clientWidth })
    check('360px at the largest text: five tabs inside the bar, and the chat says its whole name', bar.length === 5 && bar.every(Boolean) && name, { bar, name })
    await p.evaluate(() => { location.hash = '#/tab/nutrition' }); await p.waitForTimeout(1500)
    const split = await p.evaluate(() => { const t = id => document.querySelector(`[data-testid="${id}"]`).getBoundingClientRect(); const w = document.querySelector('[data-water-add]').getBoundingClientRect(); return w.top >= t('kcal-left').bottom || w.bottom <= t('kcal-left-number').bottom })
    check('...and "+ Water" never stands between the calories and what they are', split, split)
  }
  check('no error on any page', [push, leg, rest, her].every(p => p.errs.length === 0), [push, leg, rest, her].flatMap(p => p.errs))
}
await run().catch(e => check('the run reached its end', false, e.message))
await browser.close(); server.close()
console.log(`\n${ran} checks ran, ${failed} failed`)
process.exit(failed ? 1 : 0)
