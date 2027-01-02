// ---------------------------------------------------------------------------
// THE PALETTE THEMES ON THE REAL SCREENS (his ruling 19 Dec 2026, "All 20, light and dark", then six more). Whole app
// (app-boot.html): for each theme sampled, Home, Exercise, Nutrition and the chat are drawn and EVERY visible piece of
// text is measured against the colour actually behind it (walking up to the first opaque background). Body text must
// reach 4.5:1 and large text (24px, or 18.66px bold) 3:1. The worst element is printed per screen, and the screenshots
// go to docs/design/themes-2026-12-19/. THEMES=all samples all 31; the default is two dark and two light, the
// hardest of each (Peach Sorbet's red canvas, Gold's yellow fill) and one ordinary one. PORT 9992.
//
// AND THE RUNNING TIMER (the audit of 22 Dec 2026: on Modern Neutral "0:36" measured 1.4:1 and nobody had looked): the
// card on Tools and the full screen, in get ready, work, rest and done, with a circuit's moves on it. ONLY=timer runs just that (with THEMES=all, about six minutes).
// ---------------------------------------------------------------------------
import { startDriver } from './driver-kit.mjs'

const d = await startDriver({ port: 9992, page: 'app-boot.html', name: 'theme-screens', timeoutMs: 3_000_000 })
const { ev, check, until, wait, go, shoot, finish } = d

const ALL = ['nightshift', 'ruby', 'amethyst', 'sapphire', 'emerald', 'glacier', 'pistachio', 'lavender', 'aqua', 'rubyred', 'desert', 'cyan', 'olive', 'peach', 'cherry', 'forest', 'mocha', 'merlot', 'slate', 'dusk', 'blush', 'crimson', 'teal', 'sunset', 'nordic', 'royal', 'neutral', 'golden', 'emeraldgreen', 'azure', 'coralblush']
const SAMPLE = [['glacier', 'theme'], ['peach', 'theme'], ['teal', 'theme'], ['golden', 'theme']]
const runs = process.env.THEMES === 'all' ? ALL.map(t => [t, 'theme']) : process.env.THEMES ? process.env.THEMES.split(',').map(t => [t, 'theme']) : SAMPLE
const LIGHT = new Set(['blush', 'crimson', 'teal', 'sunset', 'nordic', 'royal', 'neutral', 'golden', 'emeraldgreen', 'azure', 'coralblush'])
const SCREENS = [['home', ''], ['exercise', 'exercise'], ['nutrition', 'nutrition'], ['chat', 'chat'], ['tools', 'tools'], ['profile', ''], ['goal sheet', ''], ['welcome', ''], ['setup', '']]

// The scan, run in the page: every element with its own visible text, its colour against the first opaque background
// behind it (alpha composited down the chain), the worst colour of any gradient, skipping text over a picture and anything hidden, transparent or off screen.
const SCAN = `(() => {
  const parse = c => { const k = c.match(/^color\\(srgb ([^)]+)\\)/); if (k) { const p = k[1].split(/[ \\/]+/).filter(Boolean).map(Number); return { r: p[0] * 255, g: p[1] * 255, b: p[2] * 255, a: p.length > 3 ? p[3] : 1 } } const m = c.match(/rgba?\\(([^)]+)\\)/); if (!m) return null; const p = m[1].split(/[ ,\\/]+/).filter(Boolean).map(Number); return { r: p[0], g: p[1], b: p[2], a: p.length > 3 ? p[3] : 1 } }
  const paint = css => { const c = document.createElement('canvas'); c.width = c.height = 1; const x = c.getContext('2d', { willReadFrequently: true }); x.fillStyle = css; x.fillRect(0, 0, 1, 1); const d = x.getImageData(0, 0, 1, 1).data; return { r: d[0], g: d[1], b: d[2], a: d[3] / 255 } }
  const lin = v => { v /= 255; return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4 }
  const lum = c => 0.2126 * lin(c.r) + 0.7152 * lin(c.g) + 0.0722 * lin(c.b)
  const over = (top, under) => ({ r: top.r * top.a + under.r * (1 - top.a), g: top.g * top.a + under.g * (1 - top.a), b: top.b * top.a + under.b * (1 - top.a), a: 1 })
  function behind(el) {
    const layers = []
    for (let n = el; n; n = n.parentElement) {
      const cs = getComputedStyle(n)
      // THE RUNNING TIMER'S CARD is lit in its phase colour from one corner (22% at most): read against the most lit it gets.
      if (n.matches('[data-round-card-hero]')) { const edge = parse(cs.borderTopColor); if (edge) layers.push({ ...edge, a: 0.22 }) }
      // A GRADIENT IS READ AT EVERY ONE OF ITS COLOURS and the worst kept (2 Jan 2027: the body look's panels are gradients,
      // and skipping them left four texts measured in the chat). A picture is still skipped.
      else if (cs.backgroundImage && cs.backgroundImage !== 'none') {
        const stops = (cs.backgroundImage.match(/(?:rgba?|hsla?|color|oklab|oklch|lab)\\([^()]*\\)|transparent/g) || []).map(paint)
        if (/url\\(/.test(cs.backgroundImage) || !stops.length) return null
        layers.push(stops); if (stops.every(c => c.a >= 1)) break
      }
      // A bar's number stands on the fill drawn beside it, not on its parent.
      if (n === el && n.hasAttribute('data-inside')) { layers.push((getComputedStyle(n.previousElementSibling).backgroundImage.match(/(?:rgba?|color|oklab|oklch)\\([^()]*\\)/g) || []).map(paint)); break }
      if (parseFloat(cs.opacity) < 1 && n !== el) return null
      const c = parse(cs.backgroundColor); if (c && c.a > 0) { layers.push(c); if (c.a >= 1) break }
    }
    let base = parse(getComputedStyle(document.body).backgroundColor) || { r: 0, g: 0, b: 0, a: 1 }
    let all = [base]
    for (let i = layers.length - 1; i >= 0; i--) all = all.flatMap(b => [].concat(layers[i]).map(l => over(l, b))).slice(0, 200)
    return all
  }
  const out = []
  for (const el of document.querySelectorAll('body *')) {
    if (!el.childNodes.length || ![...el.childNodes].some(n => n.nodeType === 3 && n.textContent.trim())) continue
    const r = el.getBoundingClientRect(); if (!r.width || !r.height || r.bottom < 0 || r.top > innerHeight) continue
    const cs = getComputedStyle(el); if (cs.visibility === 'hidden' || cs.display === 'none' || parseFloat(cs.opacity) === 0) continue
    if (el.closest('[aria-hidden="true"]')) continue
    const page = document.querySelector('[data-profile-page]'); if (page && !page.contains(el)) continue
    let op = 1; for (let n = el; n; n = n.parentElement) op *= parseFloat(getComputedStyle(n).opacity)
    if (op < 0.95) continue // a deliberately faded (disabled or leaving) element, not a reading surface
    const fg = parse(cs.color); const grounds = behind(el); if (!fg || !grounds) continue
    const on = g => { const L1 = lum(fg.a < 1 ? over(fg, g) : fg), L2 = lum(g); return (Math.max(L1, L2) + 0.05) / (Math.min(L1, L2) + 0.05) }
    const bg = grounds.reduce((a, b) => (on(b) < on(a) ? b : a)), ratio = on(bg)
    const size = parseFloat(cs.fontSize), bold = Number(cs.fontWeight) >= 700
    const large = size >= 24 || (bold && size >= 18.66)
    out.push({ ratio: Math.round(ratio * 100) / 100, need: large ? 3 : 4.5, text: el.textContent.trim().slice(0, 40), color: cs.color, size, bg: 'rgb(' + [bg.r, bg.g, bg.b].map(Math.round).join(', ') + ')' })
  }
  return out
})()`

async function setTheme(theme, accent) {
  await ev(`localStorage.setItem('fitplan_appearance_v2', JSON.stringify({ glow: 'full', theme: '${theme}', accent: '${accent}' }))`)
}

// ONE ROUND, FOUR PHASES: a two-move circuit written as the app writes it, begun just now, then the page's own stopwatch
// moved on (12 s: work; 52 s: rest; 10 min: done).
const CIRCUIT = { rounds: 4, workSeconds: 40, restSeconds: 20, leadInSeconds: 10, stations: ['Push-Ups', 'Shadow Boxing'], planned: { activity: 'Timer circuit', date: '2026-09-16' } }
await d.send('Page.addScriptToEvaluateOnNewDocument', { source: `{ const real = Date.now.bind(Date); window.__skew = 0; Date.now = () => real() + window.__skew }` })
const PHASES = [['ready', 0], ['work', 12], ['rest', 52], ['done', 600]]
async function timerScreens(theme) {
  await ev(`(() => { const k = 'fitplan_timers_v1:00000000-0000-4000-8000-00000000b007'; localStorage.setItem(k, JSON.stringify({ mode: 'round', accumulatedMs: 0, startedAtIso: new Date(Date.now() + 4000).toISOString(), running: true, laps: [], roundConfig: ${JSON.stringify(CIRCUIT)}, selectedRoundConfig: null, queuedRoundConfig: null, customRoundConfig: null, phaseEndsAtIso: null, currentRound: 1, currentPhase: 'work' })) })()`)
  await go('', '#/tab/tools')
  for (const [phase, at] of PHASES) {
    await until(() => ev(`!!document.querySelector('[data-round-card]')`), v => v === true, 80)
    await ev(`window.__skew = ${at} * 1000`)
    const is = await until(() => ev(`document.querySelector('[data-round-card]')?.getAttribute('data-round-phase')`), v => v === phase, 30)
    for (const view of ['card', 'full screen']) {
      if (view === 'full screen') { await ev(`[...document.querySelectorAll('[data-round-card] button')].find(b => /full screen/i.test((b.getAttribute('aria-label') || '') + b.textContent))?.click()`); await until(() => ev(`!!document.querySelector('button[aria-label^="Leave full screen"]')`), v => v === true, 20); await wait(250) }
      const items = ((await ev(SCAN.replace("'body *'", view === 'card' ? "'[data-round-card] *'" : "'[role=status].fixed *, [role=button].fixed *'"))) ?? [])
      const below = items.filter(i => i.ratio < i.need)
      const worst = items.slice().sort((a, b) => a.ratio / a.need - b.ratio / b.need)[0]
      if (worst) worstAll.push({ theme, name: `timer ${phase} ${view}`, ...worst })
      check(`${theme} timer, ${phase}, ${view}: every text reads — ${items.length} measured${worst ? `, worst ${worst.ratio}:1 "${worst.text}"` : ''}`, is === phase && items.length >= 4 && below.length === 0, { is, below: below.slice(0, 6) })
      if (!process.env.THEMES || process.env.SHOTS) await shoot(`theme-timer-${theme}-${phase}-${view === 'card' ? 'card' : 'full'}`)
      if (view === 'full screen') { await ev(`document.querySelector('button[aria-label^="Leave full screen"]')?.click()`); await wait(250) }
    }
  }
  await ev(`localStorage.removeItem('fitplan_timers_v1:00000000-0000-4000-8000-00000000b007')`)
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
  for (const [name, tab] of process.env.ONLY === 'timer' ? [] : SCREENS) {
    if (tab) { await ev(`location.hash = '#/tab/${tab}'`); await wait(2200) }
    // PROFILE AND ONE OF ITS SHEETS, SETUP AND THE WELCOME (2 Jan 2027): read where they are, over the page they cover.
    if (name === 'profile') { await ev(`document.querySelector('[aria-label="Profile and settings"]')?.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true, button: 0 }))`); await wait(500); await ev(`[...document.querySelectorAll('[role=menuitem]')].find(b => /Profile/.test(b.textContent))?.click()`); await wait(1200) }
    if (name === 'goal sheet') { await ev(`document.querySelector('[data-profile-row="Goal"]')?.click()`); await wait(700) }
    if (name === 'welcome') { await go('&fresh=1&anchor-new&clear-storage'); await until(() => ev(`!!document.querySelector('[data-testid="welcome"]')`), v => v === true, 60); await wait(600); await ev(`(() => { const h = document.documentElement; h.dataset.theme = '${theme}'; ${LIGHT.has(theme) ? "h.dataset.canvas = 'light'" : 'delete h.dataset.canvas'} })()`); await wait(300) }
    if (name === 'setup') { await ev(`document.querySelector('[data-welcome-start]')?.click()`); await wait(1500) }
    const items = (await ev(SCAN)) ?? []
    const below = items.filter(i => i.ratio < i.need)
    const worst = items.slice().sort((a, b) => a.ratio / a.need - b.ratio / b.need)[0]
    console.log(`      ${theme} ${name}: ${items.length} texts, worst ${worst ? `${worst.ratio}:1 "${worst.text}" (${worst.color}, ${worst.size}px)` : 'none'}`)
    if (worst) worstAll.push({ theme, name, ...worst })
    check(`${theme} ${name}: every text reads (4.5:1, large 3:1) — ${items.length} measured`, items.length > (name === 'welcome' || name === 'setup' ? 3 : 5) && below.length === 0, below.slice(0, 6))
    if (!process.env.THEMES || process.env.SHOTS) await shoot(`../docs/design/themes-2026-12-19/${theme}-${name}`)
  }
  await timerScreens(theme)
}
const w = worstAll.sort((a, b) => a.ratio / a.need - b.ratio / b.need)[0]
if (w) console.log(`\n  worst text anywhere: ${w.ratio}:1 (needs ${w.need}) — ${w.theme} ${w.name}, "${w.text}"`)
await ev(`localStorage.removeItem('fitplan_appearance_v2')`)
await finish('verify:theme-screens PASSED')
