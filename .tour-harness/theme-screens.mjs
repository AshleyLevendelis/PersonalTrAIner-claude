// ---------------------------------------------------------------------------
// THE PALETTE THEMES ON THE REAL SCREENS (his ruling 19 Dec 2026, "All 20, light and dark", then six more). Whole app
// (app-boot.html): for each theme sampled, Home, Exercise, Nutrition and the chat are drawn and EVERY visible piece of
// text is measured against the colour actually behind it (walking up to the first opaque background). Body text must
// reach 4.5:1 and large text (24px, or 18.66px bold) 3:1. The worst element is printed per screen, and the screenshots
// go to docs/design/themes-2026-12-19/. THEMES=all samples all 31; the default is two dark and two light, the
// hardest of each (Peach Sorbet's red canvas, Gold's yellow fill) and one ordinary one. PORT 9992.
// ---------------------------------------------------------------------------
import { startDriver } from './driver-kit.mjs'

const d = await startDriver({ port: 9992, page: 'app-boot.html', name: 'theme-screens', timeoutMs: 3_000_000 })
const { ev, check, until, wait, go, shoot, finish } = d

const ALL = ['nightshift', 'ruby', 'amethyst', 'sapphire', 'emerald', 'glacier', 'pistachio', 'lavender', 'aqua', 'rubyred', 'desert', 'cyan', 'olive', 'peach', 'cherry', 'forest', 'mocha', 'merlot', 'slate', 'dusk', 'blush', 'crimson', 'teal', 'sunset', 'nordic', 'royal', 'neutral', 'golden', 'emeraldgreen', 'azure', 'coralblush']
const SAMPLE = [['glacier', 'theme'], ['peach', 'theme'], ['teal', 'theme'], ['golden', 'theme']]
const runs = process.env.THEMES === 'all' ? ALL.map(t => [t, 'theme']) : process.env.THEMES ? process.env.THEMES.split(',').map(t => [t, 'theme']) : SAMPLE
const LIGHT = new Set(['blush', 'crimson', 'teal', 'sunset', 'nordic', 'royal', 'neutral', 'golden', 'emeraldgreen', 'azure', 'coralblush'])
const SCREENS = [['home', ''], ['exercise', 'exercise'], ['nutrition', 'nutrition'], ['chat', 'chat']]

// The scan, run in the page: every element with its own visible text, its colour against the first opaque background
// behind it (alpha composited down the chain), skipping text over an image or a gradient (measured separately by the
// gates) and anything hidden, transparent or off screen.
const SCAN = `(() => {
  const parse = c => { const m = c.match(/rgba?\\(([^)]+)\\)/); if (!m) return null; const p = m[1].split(/[ ,\\/]+/).filter(Boolean).map(Number); return { r: p[0], g: p[1], b: p[2], a: p.length > 3 ? p[3] : 1 } }
  const lin = v => { v /= 255; return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4 }
  const lum = c => 0.2126 * lin(c.r) + 0.7152 * lin(c.g) + 0.0722 * lin(c.b)
  const over = (top, under) => ({ r: top.r * top.a + under.r * (1 - top.a), g: top.g * top.a + under.g * (1 - top.a), b: top.b * top.a + under.b * (1 - top.a), a: 1 })
  function behind(el) {
    const layers = []
    for (let n = el; n; n = n.parentElement) {
      const cs = getComputedStyle(n)
      if (cs.backgroundImage && cs.backgroundImage !== 'none') return null
      if (parseFloat(cs.opacity) < 1 && n !== el) return null
      const c = parse(cs.backgroundColor); if (c && c.a > 0) { layers.push(c); if (c.a >= 1) break }
    }
    let base = parse(getComputedStyle(document.body).backgroundColor) || { r: 0, g: 0, b: 0, a: 1 }
    for (let i = layers.length - 1; i >= 0; i--) base = over(layers[i], base)
    return base
  }
  const out = []
  for (const el of document.querySelectorAll('body *')) {
    if (!el.childNodes.length || ![...el.childNodes].some(n => n.nodeType === 3 && n.textContent.trim())) continue
    const r = el.getBoundingClientRect(); if (!r.width || !r.height || r.bottom < 0 || r.top > innerHeight) continue
    const cs = getComputedStyle(el); if (cs.visibility === 'hidden' || cs.display === 'none' || parseFloat(cs.opacity) === 0) continue
    if (el.closest('[aria-hidden="true"]')) continue
    let op = 1; for (let n = el; n; n = n.parentElement) op *= parseFloat(getComputedStyle(n).opacity)
    if (op < 0.95) continue // a deliberately faded (disabled or leaving) element, not a reading surface
    const fg = parse(cs.color); const bg = behind(el); if (!fg || !bg) continue
    const ink = fg.a < 1 ? over(fg, bg) : fg
    const L1 = lum(ink), L2 = lum(bg), ratio = (Math.max(L1, L2) + 0.05) / (Math.min(L1, L2) + 0.05)
    const size = parseFloat(cs.fontSize), bold = Number(cs.fontWeight) >= 700
    const large = size >= 24 || (bold && size >= 18.66)
    out.push({ ratio: Math.round(ratio * 100) / 100, need: large ? 3 : 4.5, text: el.textContent.trim().slice(0, 40), color: cs.color, size, bg: 'rgb(' + [bg.r, bg.g, bg.b].map(Math.round).join(', ') + ')' })
  }
  return out
})()`

async function setTheme(theme, accent) {
  await ev(`localStorage.setItem('fitplan_appearance_v2', JSON.stringify({ glow: 'full', theme: '${theme}', accent: '${accent}' }))`)
}

const worstAll = []
for (const [theme, accent] of runs) {
  await go('')
  await until(() => ev(`!!document.querySelector('[data-testid="home-so-far"]')`), v => v === true, 120)
  await setTheme(theme, accent)
  await go('')
  check(`${theme}: the app is up`, (await until(() => ev(`!!document.querySelector('[data-testid="home-so-far"]')`), v => v === true, 120)) === true)
  await wait(1500)
  if (await ev(`!![...document.querySelectorAll('button')].find(b => /^Not now$/.test(b.textContent.trim()))`)) {
    await ev(`[...document.querySelectorAll('button')].find(b => /^Not now$/.test(b.textContent.trim())).click()`); await wait(500)
  }
  const attrs = await ev(`({ theme: document.documentElement.getAttribute('data-theme'), canvas: document.documentElement.getAttribute('data-canvas') })`)
  check(`${theme}: the app wears it${LIGHT.has(theme) ? ', flagged as paper' : ''}`, attrs?.theme === theme && (attrs?.canvas === 'light') === LIGHT.has(theme), attrs)
  for (const [name, tab] of SCREENS) {
    if (tab) { await ev(`location.hash = '#/tab/${tab}'`); await wait(2200) }
    const items = (await ev(SCAN)) ?? []
    const below = items.filter(i => i.ratio < i.need)
    const worst = items.slice().sort((a, b) => a.ratio / a.need - b.ratio / b.need)[0]
    console.log(`      ${theme} ${name}: ${items.length} texts, worst ${worst ? `${worst.ratio}:1 "${worst.text}" (${worst.color}, ${worst.size}px)` : 'none'}`)
    if (worst) worstAll.push({ theme, name, ...worst })
    check(`${theme} ${name}: every text reads (4.5:1, large 3:1) — ${items.length} measured`, items.length > 5 && below.length === 0, below.slice(0, 6))
    if (!process.env.THEMES || process.env.SHOTS) await shoot(`../docs/design/themes-2026-12-19/${theme}-${name}`)
  }
}
const w = worstAll.sort((a, b) => a.ratio / a.need - b.ratio / b.need)[0]
if (w) console.log(`\n  worst text anywhere: ${w.ratio}:1 (needs ${w.need}) — ${w.theme} ${w.name}, "${w.text}"`)
await ev(`localStorage.removeItem('fitplan_appearance_v2')`)
await finish('verify:theme-screens PASSED')
