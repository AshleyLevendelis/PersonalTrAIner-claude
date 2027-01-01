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

  console.log('C. The weight panel and the row are one thing')
  await toExercise(leg); await shot(leg, 'exercise-legs')
  await leg.getByTestId('hero-start').click(); await leg.waitForTimeout(600)
  const row = leg.locator('[data-exercise-name="Barbell Squats"]').first()
  await row.evaluate(e => e.scrollIntoView({ block: 'center' }))
  if (!await row.getByTestId('set-stepper').count()) await row.getByText('Barbell Squats').first().click()
  await leg.waitForTimeout(400)
  const panel = row.getByTestId('set-stepper')
  await row.getByTestId('log-all-warmups').click(); await leg.waitForTimeout(600)
  const num = async id => Number(await panel.getByTestId(id).innerText())
  const w0 = await num('stepper-weight'), c0 = await num('stepper-count')
  const plates = async () => (await row.locator('[data-loaded-bar]').getAttribute('data-loaded-bar')).split(',').filter(Boolean).reduce((s, x) => s + 2 * x, 20)
  check('the panel opens on set 1 at the plan\'s weight, the bar loaded to it', w0 > 20 && await plates() === w0 && /^Set 1 of/.test(await panel.innerText()), [w0, await plates()])
  await panel.getByLabel(/kg more/).click(); await panel.getByLabel(/reps fewer/).click(); await leg.waitForTimeout(200)
  const boxes = await row.getByTestId('working-row').first().locator('input').evaluateAll(i => i.map(x => Number(x.value)))
  check('+ adds one real step, − takes one rep, and the row\'s own boxes hold them', await num('stepper-weight') === w0 + 2.5 && boxes[0] === w0 + 2.5 && boxes[1] === c0 - 1, [boxes, w0, c0])
  check('...and the bar follows', await plates() === w0 + 2.5, await plates())
  await panel.evaluate(e => scrollTo(0, e.getBoundingClientRect().top + scrollY - 130)); await leg.waitForTimeout(200); await shot(leg, 'lifting')
  await row.getByRole('button', { name: 'Save set 1', exact: true }).click(); await leg.waitForTimeout(700)
  const said = await row.getByTestId('set-receipt').last().innerText()
  check('the tick saves what the panel said', said.includes(`${w0 + 2.5}`) && said.includes(`${c0 - 1}`), said)
  check('...and the panel moves on to set 2', /^Set 2 of/.test(await panel.innerText()), (await panel.innerText()).slice(0, 20))
  const keys = await panel.locator('button').evaluateAll(b => b.map(x => Math.min(x.offsetWidth, x.offsetHeight)))
  check('every key is at least 48px', keys.length >= 2 && keys.every(k => k >= 48), keys)

  console.log('D. It fits')
  for (const [width, text] of [[320, 100], [390, 130]]) {
    const p = await open('session-day&strength-week', { width, text })
    const h = await sideways(p); const four = await p.evaluate(() => [...document.querySelectorAll('[data-key-row] span:first-child')].filter(e => e.scrollWidth > e.clientWidth + 1).map(e => e.textContent))
    await shot(p, `home-${width}-${text}`)
    await toExercise(p); const e = await sideways(p)
    await p.getByTestId('hero-start').click(); await p.waitForTimeout(500)
    const r = p.locator('[data-exercise-name="Barbell Squats"]').first(); await r.evaluate(x => x.scrollIntoView({ block: 'center' }))
    if (!await r.getByTestId('set-stepper').count()) await r.getByText('Barbell Squats').first().click()
    await p.waitForTimeout(400)
    const over = await r.getByTestId('set-stepper').evaluate(x => { const b = x.getBoundingClientRect(); return [...x.querySelectorAll('button, span')].filter(y => { const c = y.getBoundingClientRect(); return c.right > b.right + 1 || c.left < b.left - 1 }).length })
    await r.getByTestId('set-stepper').evaluate(x => scrollTo(0, x.getBoundingClientRect().top + scrollY - 130)); await shot(p, `lifting-${width}-${text}`)
    check(`${width}px, text ${text}%: nothing runs off Home, Exercise or the weight panel`, h <= 0 && e <= 0 && over === 0 && four.length === 0, { h, e, over, four })
  }
  check('no error on any page', [push, leg, rest, her].every(p => p.errs.length === 0), [push, leg, rest, her].flatMap(p => p.errs))
}
await run().catch(e => check('the run reached its end', false, e.message))
await browser.close(); server.close()
console.log(`\n${ran} checks ran, ${failed} failed`)
process.exit(failed ? 1 : 0)
