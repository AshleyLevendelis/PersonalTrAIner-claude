// ---------------------------------------------------------------------------
// NUTRITION, READABLE AND REACHABLE (1 Nov 2026, whole-app test). THE ALLERGY LINE READS IN EVERY THEME. "Ingredients are filtered, not verified. Check
// labels if you have an allergy." was the faintest text on Nutrition in all nine themes. It is safety wording, so it
// is held to 4.5:1 against what is actually behind it, read off the screen (computed colour, the first opaque
// background up the tree), on the whole app (app-boot.html), theme by theme. PORT 9543.
// ---------------------------------------------------------------------------
import { startDriver } from './driver-kit.mjs'
// A THEME IS SET THE WAY THE APP SETS IT (applyAppearance): by name. Every theme is dark since 27 Nov 2026.

const THEMES = ['nightshift', 'ruby', 'amethyst', 'sapphire', 'emerald']
const d = await startDriver({ port: 9543, page: 'app-boot.html', name: 'nutrition-readable' })
const { ev, check, until, wait, go, clickAt, shoot, finish } = d

await go('')
check('1. the app is up', (await until(() => ev(`!!document.querySelector('[data-testid="home-so-far"]')`), v => v === true, 120)) === true)
await wait(1500)
const NOT_NOW = `[...document.querySelectorAll('button')].find(b => b.innerText.trim() === 'Not now')`
if (await ev(`!!(${NOT_NOW})`)) { await clickAt(NOT_NOW); await wait(500) }
await clickAt(`document.querySelector('[data-tour="navNutrition"]')`); await wait(2500)

const MEASURE = String.raw`(() => {
  const el = document.querySelector('[data-testid="allergen-limit"]'); if (!el) return null
  // color-mix answers as color(srgb r g b), from 0 to 1 (the quiet ink since 2 Jan 2027): read as 0-255 it made every word look black.
  const rgb = s => { const n = (s.match(/[\d.]+/g) || []).map(Number); return /^color\(srgb /.test(s) ? [n[0] * 255, n[1] * 255, n[2] * 255, ...n.slice(3)] : n }
  const lum = ([r, g, b]) => { const f = c => { c /= 255; return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4 }; return 0.2126 * f(r) + 0.7152 * f(g) + 0.0722 * f(b) }
  let n = el, bg = null
  while (n && n.nodeType === 1) { const c = rgb(getComputedStyle(n).backgroundColor); if (c.length >= 3 && (c[3] ?? 1) > 0.95) { bg = c; break } n = n.parentElement }
  if (!bg) bg = rgb(getComputedStyle(document.body).backgroundColor)
  const cs = getComputedStyle(el); const fg = rgb(cs.color); const alpha = (fg[3] ?? 1) * Number(cs.opacity)
  const mixed = fg.slice(0, 3).map((c, i) => c * alpha + bg[i] * (1 - alpha))
  const a = lum(mixed), b = lum(bg); return { ratio: Math.round(((Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05)) * 100) / 100, text: el.textContent.trim().slice(0, 40) }
})()`
const results = {}
for (const t of THEMES) {
  await ev(`(() => { const h = document.documentElement; h.setAttribute('data-theme', ${JSON.stringify(t)}) })()`); await wait(300)
  results[t] = await ev(MEASURE)
}
check('2. the line is on Nutrition', !!results.nightshift && /filtered, not verified/.test(results.nightshift.text), results.nightshift)
for (const t of THEMES) check(`3. ${t}: the allergy line reads at 4.5:1 or better`, (results[t]?.ratio ?? 0) >= 4.5, results[t])
await shoot('nutrition-readable')
// THE WATER BUTTONS (same test): "+250 ml" and "+500 ml" were 84x40, under the 44px floor.
await ev(`(() => { const h = document.documentElement; h.setAttribute('data-theme', 'nightshift') })()`)
// RE-ANCHORED 12 Nov 2026 (Nutrition Week 3d): the water quick-add opens from the rings card's "+ Water".
await clickAt(`document.querySelector('[data-water-add]')`); await wait(600)
// RE-ANCHORED 5 Dec 2026 (his "one-tap add like it was before with the +250ml +500ml"): "+ Water" shows the one-tap
// chips in his unit (ml here: +250 and +500) and "More"; each is a tap target.
const water = await ev(`[...document.querySelectorAll('[data-water-quick-add] [data-water-chip], [data-water-more]')].map(b => Math.round(b.getBoundingClientRect().height))`)
check('4. the two water chips and "More" are on the screen', Array.isArray(water) && water.length === 3, water)
check('5. ...and each is at least 44px tall', Array.isArray(water) && water.length === 3 && water.every(h => h >= 44), water)
await finish('verify:nutrition-readable PASSED')
