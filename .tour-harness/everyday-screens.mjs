// verify:everyday-screens — THE EVERYDAY SCREENS, AS HE SEES THEM (22 Dec 2026, "Improve the UI AND UX").
// The whole app (app-boot), asked only what is ON SCREEN: rects, the element on top at a point, visible text, colours.
// Phone sizes: 390x844, a 360-wide phone, and 390 with the phone's text made large (20px root).
import { readFileSync } from 'fs'
import { startDriver } from './driver-kit.mjs'

const d = await startDriver({ port: 9975, page: 'app-boot.html', name: 'everyday-screens', timeoutMs: 480_000 })
const { ev, check, until, wait, go, send, finish } = d
const THEMES = [...new Set([...readFileSync(new URL('../src/index.css', import.meta.url), 'utf8').matchAll(/data-theme="([a-z-]+)"/g)].map(m => m[1]))].filter(t => !['light', 'dark'].includes(t))

// ---- helpers -------------------------------------------------------------------------------------------------------
await send('Page.addScriptToEvaluateOnNewDocument', { source: `
  window.$q = s => document.querySelector(s)
  window.$all = s => [...document.querySelectorAll(s)]
  window.$box = e => { if (!e) return null; const r = e.getBoundingClientRect(); return r.width ? { l: r.left, t: r.top, r: r.right, b: r.bottom, w: r.width, h: r.height } : null }
  window.$has = (sel, re) => $all(sel).find(e => re.test((e.innerText || e.getAttribute('aria-label') || '').trim()) && $box(e))
  // How tall the area is that a finger at the control's middle really hits.
  window.$reach = e => { if (!e) return 0; e.scrollIntoView({ block: 'center' }); const r = e.getBoundingClientRect(); const x = r.left + r.width / 2, y = r.top + r.height / 2; let n = 0
    for (let i = -40; i <= 40; i++) { const t = document.elementFromPoint(x, y + i); if (t && (e === t || e.contains(t))) n++ } return n }
  window.$cut = e => !!e && (e.scrollWidth > e.clientWidth + 1)
  window.$rgb = (...cs) => { const c = window.__cv ??= Object.assign(document.createElement('canvas'), { width: 1, height: 1 }).getContext('2d', { willReadFrequently: true }); c.clearRect(0, 0, 1, 1); for (const s of cs) { c.fillStyle = s; c.fillRect(0, 0, 1, 1) } return [...c.getImageData(0, 0, 1, 1).data].slice(0, 3) }
  window.$ratio = (a, b) => { const L = c => { const l = c.map(v => { v /= 255; return v <= .03928 ? v / 12.92 : ((v + .055) / 1.055) ** 2.4 }); return .2126 * l[0] + .7152 * l[1] + .0722 * l[2] }; const p = L(a), q = L(b); return (Math.max(p, q) + .05) / (Math.min(p, q) + .05) }
` })
const size = async (w, h, font = 16) => {
  await send('Emulation.setDeviceMetricsOverride', { width: w, height: h, deviceScaleFactor: 2, mobile: true })
  await ev(`document.documentElement.style.fontSize = '${font}px'`); await wait(300)
}
const open = async (query = '') => { await go(query ? '&' + query : ''); await until(() => ev(`!!$q('[data-testid="home-so-far"]')`), v => v, 80); await wait(1200) }
const tab = async t => { await ev(`location.hash = '#/tab/${t}'`); await wait(1300) }
/** A real tap where the control is now (no scrolling first). */
const tap = async expr => {
  const p = await ev(`(() => { const e = ${expr}; if (!e) return null; const r = e.getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + r.height / 2 } })()`)
  if (!p) return false
  for (const type of ['mousePressed', 'mouseReleased']) await send('Input.dispatchMouseEvent', { type, x: p.x, y: p.y, button: 'left', clickCount: 1 })
  await wait(350); return true
}
const show = expr => ev(`(${expr})?.scrollIntoView({ block: 'center' })`)
const press = async expr => { await show(expr); await wait(150); return tap(expr) }
const type = async (expr, text) => { await ev(`(() => { const e = ${expr}; if (e) { e.focus(); e.select?.() } })()`); await send('Input.insertText', { text }); await wait(200) }
const y = () => ev('Math.round(scrollY)')
const scrollTo = async n => { await ev(`window.scrollTo(0, ${n})`); await wait(300) }
const shot = n => d.shoot(`everyday-${n}`)
const text = expr => ev(`(${expr})?.innerText ?? ''`)
const bar = t => `$q('[data-tour="nav${t}"]')`

console.log('\nTHE EVERYDAY SCREENS\n')

// ---------------------------------------------------------------------------------------------------------------------
console.log('  A. EACH TAB KEEPS ITS OWN PLACE, AND SAYS WHICH ONE HE IS ON')
await open('session-day=1')
await size(360, 740)
await scrollTo(300)
const homeAt = await y()
await tap(bar('Exercise')); await wait(1200)
check('A1. a tab opened for the first time opens at the top', homeAt > 200 && (await y()) === 0, { homeAt, now: await y() })
await scrollTo(900)
await tap(bar('Nutrition')); await wait(1200)
check('A2. ...and so does the next one', (await y()) === 0, await y())
await tap(bar('Exercise')); await wait(1500)
check('A3. going back returns him to where he was reading', Math.abs((await y()) - 900) <= 4, await y())
await tap(bar('Exercise')); await until(y, v => v === 0, 12)
check('A4. tapping the tab he is on goes to its top', (await y()) === 0, await y())
await scrollTo(900)
await tab('home'); await wait(400)
check('A5. Home kept its own place too', Math.abs((await y()) - homeAt) <= 4, { now: await y(), homeAt })
await scrollTo(0); await scrollTo(400)
await press(`$q('[data-home-tomorrow]')`); await wait(1500)
const deep = await ev(`({ y: Math.round(scrollY), day: $q('[data-strip-date][aria-current="date"]')?.getAttribute('data-strip-day') ?? null })`)
check('A6. a day opened from Home opens that day, at its top', deep?.y === 0 && /thu/i.test(deep?.day ?? ''), deep)
await size(390, 844)
const pills = await ev(`(async () => { const out = []; const nav = $q('nav[aria-label="Primary"]'); const was = document.documentElement.dataset.theme
  for (const t of ${JSON.stringify(THEMES)}) { document.documentElement.dataset.theme = t; await new Promise(r => requestAnimationFrame(() => setTimeout(r, 30)))
    const on = $q('[data-tab-pill]'), icon = on?.querySelector('svg'), b = getComputedStyle(nav.querySelector('[data-tab-bar]')).backgroundColor
    const barRgb = $rgb('#000', b), pill = on ? $rgb('#000', b, getComputedStyle(on).backgroundColor) : barRgb
    out.push({ t, n: $all('[data-tab-pill]').length, icon: icon ? $ratio($rgb(getComputedStyle(icon).color), pill) : 0, bar: $ratio(pill, barRgb), w: on ? on.getBoundingClientRect().width : 0 }) }
  document.documentElement.dataset.theme = was; return out })()`) ?? []
const worst = k => pills.reduce((m, p) => Math.min(m, p[k]), 99)
check(`A7. one pill, behind the current icon, in all ${THEMES.length} themes`, THEMES.length >= 30 && pills.length === THEMES.length && pills.every(p => p.n === 1 && p.w >= 48), pills.filter(p => p.n !== 1 || p.w < 48))
check(`A8. the icon reads on its pill at 3:1 or better (worst ${worst('icon').toFixed(2)})`, pills.length > 0 && worst('icon') >= 3, pills.filter(p => p.icon < 3))
check(`A9. the pill stands off the bar in every theme (worst ${worst('bar').toFixed(2)}, 1.2 needed)`, pills.length > 0 && worst('bar') >= 1.2, pills.filter(p => p.bar < 1.2))
const pillAt = await ev(`(() => { const p = $box($q('[data-tab-pill]')), n = $box($q('nav[aria-label="Primary"]')), b = $box($q('[data-tour="navExercise"]')); return p && n && b ? { inBar: p.t >= n.t && p.b <= n.b, inTab: p.l >= b.l - 1 && p.r <= b.r + 1 } : null })()`)
check('A10. the pill is inside the bar, on Exercise (never a line above it)', pillAt?.inBar === true && pillAt?.inTab === true, pillAt)
await shot('a-tab')

// ---------------------------------------------------------------------------------------------------------------------
console.log('\n  B. THE WEIGHT BOX SHOWS THE WHOLE NUMBER, AND THE PR BADGE STANDS CLEAR')
const lift = n => `$q('[data-exercise-name="${n}"]')`
const row = n => `${lift(n)}?.querySelector('[data-testid="working-row"]')`
const openLift = async n => { if (!(await ev(`!!${row(n)}`))) { await press(`${lift(n)}?.querySelector('[role=button]')`); await wait(600) } }
/** The number's own width against the room it has before the unit, the plate button or the box's edge. */
const room = n => ev(`(() => { const r = ${row(n)}, e = r?.querySelector('input[id^="setgrid-weight"]'); if (!e) return null; const cs = getComputedStyle(e)
  const s = document.createElement('span'); s.style.cssText = 'position:absolute;white-space:pre;visibility:hidden;font-family:' + cs.fontFamily + ';font-size:' + cs.fontSize + ';font-weight:' + cs.fontWeight + ';letter-spacing:' + cs.letterSpacing; s.textContent = e.value; document.body.appendChild(s); const w = s.getBoundingClientRect().width; s.remove()
  const b = e.getBoundingClientRect(), left = b.left + parseFloat(cs.paddingLeft); const kg = $box(r.querySelector('[data-unit="kg"]')), plate = $box(r.querySelector('[data-testid="row-plate-calc"]'))
  return { value: e.value, need: Math.round(w), room: Math.round(Math.min(kg?.l ?? 1e9, plate?.l ?? 1e9, b.right) - left), box: Math.round(b.width) } })()`)
for (const [w, h, f, name] of [[360, 740, 16, 'a 360-wide phone'], [390, 844, 20, 'large text at 390'], [390, 844, 16, 'a 390-wide phone']]) {
  await open('session-day=1'); await size(w, h, f); await tab('exercise'); await openLift('Barbell Squats')
  for (const v of ['102.5', '127.5']) {
    await type(`${row('Barbell Squats')}?.querySelector('input[id^="setgrid-weight"]')`, v)
    const r = await room('Barbell Squats')
    check(`B1. ${v} kg is all readable on ${name}`, r?.value === v && r.need > 40 && r.room >= r.need, r)
  }
}
for (const [w, h, f, name] of [[360, 740, 16, 'a 360-wide phone'], [390, 844, 20, 'large text at 390']]) {
  await size(w, h, f); const box = `${row('Barbell Squats')}?.querySelectorAll('input')[1]`
  await type(box, '100')
  const r = await ev(`(() => { const e = ${box}; if (!e) return null; const cs = getComputedStyle(e), s = document.createElement('span'); s.style.cssText = 'position:absolute;white-space:pre;visibility:hidden;font-family:' + cs.fontFamily + ';font-size:' + cs.fontSize + ';font-weight:' + cs.fontWeight; s.textContent = e.value; document.body.appendChild(s); const need = s.getBoundingClientRect().width; s.remove(); const u = $box(${row('Barbell Squats')}.querySelector('[data-unit="reps"]')); return { value: e.value, need: Math.round(need), room: Math.round((u?.l ?? e.getBoundingClientRect().right) - e.getBoundingClientRect().left - parseFloat(cs.paddingLeft)) } })()`)
  check(`B4. 100 reps are all readable beside "reps", on ${name}`, r?.value === '100' && r.need > 20 && r.room >= r.need, r)
}
await size(390, 844)
const unit = await ev(`(() => { const r = ${row('Barbell Squats')}; return !!r && (!!$box(r.querySelector('[data-unit="kg"]')) || /kg/i.test(${lift('Barbell Squats')}.innerText.match(/weight[^\\n]*/i)?.[0] ?? '')) })()`)
check('B2. the box still says kg', unit === true, unit)
await open('session-day=1&seen-loaded=1'); await size(360, 740); await tab('exercise'); await openLift('Incline Dumbbell Press')
await type(`${row('Incline Dumbbell Press')}?.querySelector('input[id^="setgrid-weight"]')`, '24')
await press(`${row('Incline Dumbbell Press')}?.querySelector('button[aria-label^="Save"]')`); await wait(1300)
const best = await ev(`(() => { const r = ${lift('Incline Dumbbell Press')}; const pr = [...(r?.querySelectorAll('*') ?? [])].filter(e => e.innerText?.trim() === 'PR' && $box(e)).map($box)[0]; if (!pr) return null; const hit = [...r.querySelectorAll('button')].map($box).filter(t => t && t.l < pr.r && t.r > pr.l && t.t < pr.b && t.b > pr.t).length; return { hit, w: Math.round(pr.w), inCard: pr.r <= $box(r).r } })()`)
check('B3. a personal best shows its badge, touching no button', best?.hit === 0 && best.w > 15 && best.inCard, best)
await shot('b-best')
await tab('home'); await tab('exercise'); await openLift('Incline Dumbbell Press')
const bestAgain = await ev(`(() => { const lines = [...(${lift('Incline Dumbbell Press')}?.querySelectorAll('[data-testid="set-receipt"]') ?? [])].filter(e => /\\bPR\\b/.test(e.innerText)); return { n: lines.length, line: lines[0]?.innerText ?? null } })()`)
check('B5. ...and it is still on that set when he comes back to the tab', bestAgain?.n === 1 && /^\s*Set 1:/.test(bestAgain.line ?? ''), bestAgain)
const saidOf = name => ev(`(() => { const r = ${lift(name)}; if (!r) return null; const src = r.querySelector('[data-testid="load-source"]'), note = r.querySelector('[data-testid="load-note"]'); const words = r.innerText; return { source: src?.innerText ?? null, note: note?.innerText ?? null, from: (words.match(/last session|last time you|your last/gi) ?? []).length, small: [src, note].filter(Boolean).map(e => parseFloat(getComputedStyle(e).fontSize)), read: [src, note].filter(Boolean).map(e => $ratio($rgb('#000', getComputedStyle(document.body).backgroundColor, getComputedStyle(e).color), $rgb('#000', getComputedStyle(document.body).backgroundColor))) } })()`)
await openLift('Barbell Squats')
const said = [await saidOf('Barbell Squats'), await saidOf('Incline Dumbbell Press')]
check('B6. an open lift says where its weight came from once, in words he can read (12px, 4.5:1)', said.every(s => s && (s.source || s.note) && s.from <= 1 && s.small.every(n => n >= 12) && s.read.every(n => n >= 4.5)), said)
// THE NEXT SET'S TICK HAS AN EDGE IN EVERY THEME: on light ones it had a glow and no line, so it looked switched off.
const tickEdge = await ev(`(async () => { const b = $all('button[data-next-set]').find(b => getComputedStyle(b).boxShadow !== 'none' && $box(b)); if (!b) return null; const was = document.documentElement.dataset.theme, out = []
  for (const t of ${JSON.stringify(THEMES)}) { document.documentElement.dataset.theme = t; await new Promise(r => setTimeout(r, 200)); const c = getComputedStyle(b), pg = $rgb('#000', getComputedStyle(document.body).backgroundColor); out.push({ t, w: parseFloat(c.borderTopWidth), r: $ratio($rgb('#000', getComputedStyle(document.body).backgroundColor, c.borderTopColor), pg) }) }
  document.documentElement.dataset.theme = was; return out })()`)
check(`B7. the next set's tick has a line round it that stands off the page at 3:1 in all ${THEMES.length} themes`, tickEdge?.length === THEMES.length && tickEdge.every(e => e.w >= 1 && e.r >= 3), tickEdge?.filter(e => e.w < 1 || e.r < 3))

// Nothing logged yet, so the trainer's line at the top is about the main lift: the case where it said the card's sentence again.
await open('session-day=1&seen-loaded=1'); await size(390, 844); await tab('exercise')
const saysIt = () => ev(`document.body.innerText.split('Last session done as planned').length - 1`)
const closedSays = await until(saysIt, n => n === 1, 20); await openLift('Barbell Squats'); await wait(600)
check('B8. the trainer\'s line does not say an open lift\'s sentence over again', closedSays === 1 && (await saysIt()) === 1 && (await ev(`!!${lift('Barbell Squats')}?.querySelector('[data-testid="load-note"]')`)), { closedSays, open: await saysIt() })

// ---------------------------------------------------------------------------------------------------------------------
console.log('\n  C. THE SWAP SHEET NAMES THE LIFT AND WHAT HE WOULD START AT')
await open('session-day=1'); await size(390, 844); await tab('exercise')
const openSwap = async () => {
  await press(`${lift('Barbell Squats')}?.querySelector('button[aria-haspopup="menu"]')`); await wait(400)
  await tap(`$q('[data-testid="swap-exercise"]')`); await until(() => ev(`!!$q('[data-testid="swap-dialog"]')`), v => v, 20); await wait(500)
  await tap(`$q('[data-testid="swap-dialog"] [data-testid="reason-skip"]')`)
  await until(() => ev(`$all('[data-testid="swap-starts-at"]').length`), n => n >= 3, 24); await wait(300)
}
await openSwap()
const D = `$q('[data-testid="swap-dialog"]')`
const swap = await ev(`(() => { const s = ${D}; if (!s) return null; const o = [...s.querySelectorAll('[data-testid="swap-option"]')]; const b = $box(s); return { title: s.querySelector('h2')?.innerText, n: o.length, priced: o.filter(e => /Start at .*\\d.*kg/.test(e.innerText)).length, reasons: o.map(e => e.querySelectorAll('[data-testid="swap-reason"]').length), tags: o.filter(e => /\\b(compound|isolation|tier|bodybuilding|functional)\\b/i.test(e.innerText)).length, words: s.innerText, l: b.l, r: innerWidth - b.r } })()`)
check('C1. the title is "Swap Barbell Squats"', swap?.title === 'Swap Barbell Squats', swap?.title)
check('C2. every option names the weight he would start at', swap?.n >= 3 && swap.priced === swap.n, swap && { n: swap.n, priced: swap.priced })
check('C3. ...with one plain reason and no maker\'s tags', swap?.n >= 3 && swap.reasons.every(n => n <= 1) && swap.tags === 0 && !/constraint|Smart Exercise/i.test(swap.words), swap && { reasons: swap.reasons, tags: swap.tags })
check('C4. it is the same inset card as the other sheets', swap?.l >= 12 && swap?.r >= 12, swap && { l: swap.l, r: swap.r })
const search = await ev(`(() => { const i = $q('#swap-search'); if (!i) return null; const label = $q('label[for="swap-search"]')?.innerText; return { label, h: $box(i)?.h, reach: $reach(i) } })()`)
check('C5. the search box is labelled "Search all exercises" and is 44px tall', search?.label?.trim() === 'Search all exercises' && search.h >= 44 && search.reach >= 43, search)
await shot('c-swap')
const first = await ev(`(() => { const o = $q('[data-testid="swap-option"]'); if (!o) return null; o.scrollIntoView({ block: 'center' }); return { name: o.querySelector('p,span')?.innerText.trim(), kg: o.innerText.match(/Start at\\s+([\\d.]+)/)?.[1] } })()`)
await tap(`$q('[data-testid="swap-option"]')`); await until(() => ev(`!!$has('[data-testid="swap-dialog"] button', /^Just today/)`), v => v, 20); await wait(600)
await press(`$has('[data-testid="swap-dialog"] button', /^Just today/)`); await until(() => ev(`!${D}`), v => v, 24); await wait(900)
const now = await ev(`(() => { const c = document.querySelector('[data-exercise-name=' + JSON.stringify(${JSON.stringify('')} || ${JSON.stringify(first?.name ?? '')}) + ']'); return c ? { text: c.innerText.slice(0, 160) } : null })()`)
check(`C6. taken for today, the card asks for that same weight (${first?.name}, ${first?.kg} kg)`, !!first?.kg && !!now && new RegExp(`(^|[^\\d.])${(first.kg ?? '').replace('.', '\\.')}\\s*kg`).test(now.text), { first, now })
await press(`$q('[data-testid="add-exercise"]')`); await wait(1000)
const add = await ev(`(() => { const i = $q('#add-search'); const s = i?.closest('[role=dialog]'); if (!s) return null; const b = $box(s); return { h: $box(i)?.h, label: $q('label[for="add-search"]')?.innerText, tags: /\\b(compound|isolation)\\b/i.test(s.innerText), inset: b.l >= 12 && innerWidth - b.r >= 12 } })()`)
check('C7. the add sheet follows the same rules', !!add && add.h >= 44 && /Search all exercises/.test(add.label ?? '') && !add.tags && add.inset, add)

// A LIFT HE HAS DONE BEFORE (22 Dec 2026): the card reads his log, so an option read off the plan said 47.5 and the card 75.
const cardKg = n => ev(`(${lift(n)}?.innerText.match(/([\\d.]+)\\s*kg/) ?? [])[1] ?? null`)
for (const [from, to] of [['Dumbbell Lateral Lunge', 'Single-Leg Leg Press'], ['Barbell Squats', 'Front Squat']]) {
  await open('session-day=1&seen-loaded=1'); await tab('exercise')
  await press(`${lift(from)}?.querySelector('button[aria-haspopup="menu"]')`); await wait(400)
  await tap(`$q('[data-testid="swap-exercise"]')`); await until(() => ev(`!!${D}`), v => v, 20); await wait(500)
  await tap(`${D}?.querySelector('[data-testid="reason-skip"]')`)
  const opt = `$all('[data-testid="swap-option"]').find(o => o.innerText.split('\\n')[0].trim() === '${to}')`
  await until(() => ev(`${opt}?.querySelector('[data-testid="swap-starts-at"]')?.innerText ?? null`), v => v, 30)
  const kgIn = e => ev(`(${e}?.innerText.match(/Start at\\s*([\\d.]+)/) ?? [])[1] ?? null`)
  const listed = await kgIn(opt)
  const done = await ev(`(window.__fakeDb.exercise_set_logs ?? []).filter(r => r.exercise_name === '${to}').map(r => Number(r.weight_kg))`)
  await press(opt); await wait(900)
  const confirm = await kgIn(D)
  await tap(`[...${D}.querySelectorAll('button')].find(b => /^Just today/.test(b.innerText))`)
  await until(() => ev(`!!${lift(to)}`), v => v, 20); await wait(3000)
  const shown = await cardKg(to)
  check(`C8. ${from} to ${to}, a lift he did last week: the list, the last step and the card say one weight`, done?.length > 0 && !!listed && listed === confirm && listed === shown, { listed, confirm, shown, done })
}
await open('session-day=1&seen-loaded=1'); await tab('exercise')
await press(`$q('[data-testid="add-exercise"]')`); await until(() => ev(`!!$q('[data-testid="add-exercise-sheet"]')`), v => v, 20)
// One he has done before (75 a leg last week, 47.5 printed), found by its name.
await type(`$q('[data-testid="add-exercise-sheet"] input')`, 'Single-Leg Leg Press'); await until(() => ev(`!!$has('[data-add-candidate="Single-Leg Leg Press"]', /Start at/)`), v => v, 40); await wait(400)
const added = await ev(`(() => { const o = $has('[data-add-candidate="Single-Leg Leg Press"]', /Start at/); return o ? { name: o.dataset.addCandidate, kg: (o.innerText.match(/Start at\\s*([\\d.]+)/) ?? [])[1] } : null })()`)
await press(`$q('[data-add-candidate="${added?.name}"]')`); await wait(900)
await press(`$q('[data-testid="add-exercise-sheet"] [data-scope="today"]')`); await until(() => ev(`!!${lift(added?.name)}`), v => v, 20); await wait(3000)
check('C9. the add sheet says the weight too, from his log, and the card then shows it', added?.kg === '75' && added.kg === (await cardKg(added.name)), { added, card: added && await cardKg(added.name) })

// ---------------------------------------------------------------------------------------------------------------------
console.log('\n  D. NUTRITION')
await open(); await size(390, 844); await tab('nutrition')
await press(`$q('[data-meal-tick]')`); await wait(1200)
// Its meals sit behind "Details" since 2 Jan 2027.
await press(`[...document.querySelectorAll('[data-testid="meal-refit-offer"] button')].find(b => b.textContent.trim() === 'Details')`); await wait(400)
const nut = await ev(`(() => { const t = document.body.innerText; const offer = $q('[data-testid="meal-refit-offer"]'); return { offers: /I can resize/.test(t), tooFar: /too far to fix/.test(t), offer: (offer?.innerText ?? '') + ' ' + ($q('[data-testid="meal-refit-rows"]')?.innerText ?? ''), eaten: $has('[data-meal-row]', /EATEN/i)?.innerText.split('\\n')[1] ?? null } })()`)
check('D1. an offer to resize the meals never sits beside "too far to fix"', nut?.offers === true && nut.tooFar === false, nut)
check('D2. ...and never lists the meal already eaten', !!nut?.eaten && /lunch|dinner/i.test(nut.offer) && !/breakfast/i.test(nut.offer), { eaten: nut?.eaten, offer: nut?.offer })
await tab('home'); await tab('nutrition')
const offers = () => ev(`({ resize: !!$q('[data-testid="meal-refit-offer"]'), more: !!$q('[data-testid="meal-top-up-offer"]') })`)
const both = await offers()
await press(`$has('[data-testid="meal-refit-offer"] button', /^Leave them$/)`); await wait(900)
const after = await offers()
check('D8. one offer about the meals at a time, the resize first; the other comes once it is answered', both?.resize === true && both.more === false && after?.resize === false && after.more === true, { both, after })
// RE-ANCHORED 2 Jan 2027 (the body look): the calories are the big number over "N eaten, out of M", the rest a ring each, its words beside it: name, what is left, eaten, of the target.
const sums = await ev(`(() => { const num = t => Number(String(t ?? '').replace(/[^\\d.]/g, '')); const t = id => $q('[data-testid="' + id + '"]')?.textContent; const adds = (eat, of, left, word) => of - eat === (/over/.test(word) ? -left : left)
  return [{ k: 'calories', ok: num(t('kcal-eaten')) > 0 && adds(num(t('kcal-eaten')), num(t('kcal-target')), num(t('kcal-left-number')), t('kcal-left')) },
    ...$all('[data-nutrition-hero] [data-ring-key-row]').filter(r => r.dataset.ringKeyRow !== 'water').map(r => { const m = r.innerText.replace(/,/g, '').match(/(\\d+)g (left|over)\\s+(\\d+)\\s+of (\\d+)g/); return { k: r.dataset.ringKeyRow, ok: !!m && adds(+m[3], +m[4], +m[1], m[2]), line: r.innerText } })] })()`)
check('D3. what is left adds up from the two numbers beside it', sums?.length === 4 && sums.every(s => s.ok), sums)
await scrollTo(0)
const todays = await ev(`$all('[data-meal-row] [data-meal-status], [data-meal-row] [data-meal-tick]').length`)
await tap(`$has('button', /^THU/i)`); await wait(900)
const ahead = await ev(`({ rows: $all('[data-meal-row]').length, circles: $all('[data-meal-row] [data-meal-status], [data-meal-row] [data-meal-tick]').length, names: document.body.innerText })`)
check('D4. a day ahead has its meals and no circles (today has them)', todays >= 3 && ahead?.rows >= 3 && ahead.circles === 0, { todays, rows: ahead?.rows, circles: ahead?.circles })
check('D5. the list is called the shopping list, both times', /shopping list/i.test(ahead?.names ?? '') && !/grocery/i.test(ahead?.names ?? ''), (ahead?.names ?? '').match(/.*grocery.*/i)?.[0])
for (const [w, h, f, n] of [[360, 740, 16, '360 wide'], [390, 844, 20, 'large text']]) {
  await size(w, h, f)
  const c = await ev(`(() => { const card = $q('[data-planned-card]'), b = $box(card); if (!b) return null; const out = [...card.querySelectorAll('[data-planned-row], [data-testid="planned-verdict"], [data-planned-value], [data-ring-key-row]')].filter(e => { const r = e.lastElementChild ?? e; return r.getBoundingClientRect().right > b.r - 12 }); const p = $box($q('[data-grocery-pill]')); return { n: card.querySelectorAll('[data-planned-row], [data-ring-key-row]').length, out: out.length, pill: p?.h, line: parseFloat(getComputedStyle($q('[data-grocery-pill]')).fontSize) } })()`)
  check(`D6. the planned day's numbers stay inside their card, ${n}`, c?.n === 4 && c.out === 0, c)
}
await tap(`$has('button', /^TODAY/i)`); await wait(500)
const head = await ev(`(() => { const p = $q('[data-grocery-pill]'), h = $q('[data-meals-header]'); if (!p || !h) return null; const r = document.createRange(); r.selectNodeContents(p); const t = r.getBoundingClientRect(), b = $box(p); return { words: Math.round(t.height), pill: Math.round(b.h), next: Math.round((h.nextElementSibling?.getBoundingClientRect().top ?? 0) - b.b) } })()`)
check('D7. with large text the Shopping list pill holds its words and covers nothing under it', !!head && head.words <= head.pill && head.next >= 0, head)

// ---------------------------------------------------------------------------------------------------------------------
console.log('\n  E. A REST DAY')
await open(); await size(390, 844); await tab('exercise')
const rest = await ev(`(() => { const top = e => e ? e.getBoundingClientRect().top + scrollY : null; const h = $has('h2', /^Exercise$/); const miss = $all('p').find(e => /You've missed 2 sessions/.test(e.innerText ?? '')); const opt = $all('*').filter(e => /Optional · rest day/i.test(e.innerText ?? '')).pop(); return { title: top(h), missed: top(miss), optional: top(opt), folded: !!$q('[data-testid="something-else-toggle"][aria-expanded="false"]'), shown: ['train-anyway', 'rest-add-exercise', 'make-cardio-day', 'activity-quick-log'].filter(t => $box($q('[data-testid="' + t + '"]'))), stock: /recovery-compatible/i.test(document.body.innerText) } })()`)
check('E1. the missed-sessions card comes under the title, above the optional session', rest?.title != null && rest.missed > rest.title && rest.optional > rest.missed, rest)
check('E2. the optional session is in sight and the rest is behind one row', rest?.optional != null && rest.folded === true && rest.shown.length === 0, rest)
check('E3. no maker\'s wording ("recovery-compatible conditioning")', rest?.stock === false, rest?.stock)
const foldReach = await ev(`$reach($q('[data-testid="something-else-toggle"]'))`)
await press(`$q('[data-testid="something-else-toggle"]')`); await wait(500)
const rows = await ev(`(() => { const t = Object.fromEntries(['train-anyway', 'rest-add-exercise', 'make-cardio-day'].map(t => [t, $reach($q('[data-testid="' + t + '"]'))])); const q = $q('[data-testid="activity-quick-log"]'); t.log = $box(q) ? Math.min(...[...q.querySelectorAll('button')].map($reach)) : 0; return t })()`)
check('E4. one tap opens it: log a walk, train anyway, add an exercise, make it a cardio day', !!rows && Object.values(rows).every(v => v > 0), rows)
check('E5. every one of them, and the row itself, takes a 44px tap', foldReach >= 43 && !!rows && Object.values(rows).every(v => v >= 43), { foldReach, ...rows })
await shot('e-rest')

// ---------------------------------------------------------------------------------------------------------------------
console.log('\n  F. THE PROGRAM CALENDAR')
await ev(`location.hash = '#/exercise/program'`); await wait(1500)
await tap(`$has('button', /^Calendar$/)`); await wait(900)
const cal = await ev(`(() => { const cells = $all('[data-calendar-date]'); const bg = e => getComputedStyle(e).backgroundColor; const kind = k => cells.filter(c => c.dataset.calendarKind === k); const fills = k => [...new Set(kind(k).map(bg))]
  const week = $all('[data-calendar-row]')[2]; const wk = week ? [...week.querySelectorAll('[data-calendar-date]')].map(c => c.dataset.calendarKind) : []
  let month = null; const wrong = []; for (const e of $all('[data-calendar-month], [data-calendar-row]')) { if (e.hasAttribute('data-calendar-month')) month = e.innerText.trim(); else { const m = new Date(e.dataset.calendarRow + 'T12:00:00').toLocaleDateString('en-GB', { month: 'long' }); if (month && !month.startsWith(m)) wrong.push([month, e.dataset.calendarRow]) } }
  return { week: wk, optional: kind('optional').length, marks: kind('optional').filter(c => $box(c.querySelector('[data-calendar-optional]'))).length, optFill: fills('optional'), trainFill: fills('training').concat(fills('session'), fills('train')), kinds: [...new Set(cells.map(c => c.dataset.calendarKind))], wrong, months: $all('[data-calendar-month]').length, key: /optional cardio/i.test(document.body.innerText), easy: cells.some(c => /easy/i.test(c.innerText)) } })()`)
const trains = (cal?.week ?? []).filter(k => !['rest', 'optional'].includes(k)).length
check('F1. a four-day plan shows four training days in a week', trains === 4 && (cal?.week ?? []).includes('optional'), cal?.week)
check('F2. optional rest-day cardio has its own colour and a small mark, explained in the key', cal?.optional > 0 && cal.marks === cal.optional && cal.key && !cal.easy && !cal.optFill.some(f => cal.trainFill.includes(f)), cal)
check('F3. every week sits under its own month', cal?.months >= 3 && cal.wrong.length === 0, cal?.wrong)
for (const [w, h, f, n] of [[390, 844, 16, '390'], [360, 740, 16, '360'], [390, 844, 20, 'large text']]) {
  await size(w, h, f)
  const p = await ev(`$all('[data-phase-name]').map(e => ({ t: e.innerText, cut: $cut(e) }))`)
  check(`F4. no phase name is cut, ${n}`, p?.length === 4 && p.every(x => !x.cut), p)
}
await size(360, 740)
check('F5. "Today" at the top takes a 44px tap', (await ev(`$reach($has('button', /Today$/))`)) >= 43, await ev(`$reach($has('button', /Today$/))`))
await size(390, 844); await shot('f-calendar')

// ---------------------------------------------------------------------------------------------------------------------
console.log('\n  G. HOME')
await open(); await size(390, 844)
const note = await ev(`(() => { const n = $q('[data-testid="trainer-nudge"], [data-nudge-slim]') ?? $all('[role=note]')[0]; return n ? { text: n.innerText, chips: [...n.querySelectorAll('button')].map(b => b.innerText.trim()).filter(Boolean) } : null })()`)
check('G1. a note about water offers water, never "Adjust today"', /water/i.test(note?.text ?? '') && note.chips.includes('Add water') && !note.chips.includes('Adjust today'), note)
await tap(`$has('button', /^Add water$/)`); await wait(1600)
const water = await ev(`({ tab: location.hash, chips: !!$has('button', /^\\+?\\s*250/) })`)
check('G2. and the tap opens the water choices on Nutrition', /nutrition/.test(water?.tab ?? '') && water.chips === true, water)
await tab('home')
for (const [w, h, f, n] of [[360, 740, 16, '360 wide'], [390, 844, 20, 'large text'], [390, 844, 16, '390']]) {
  await size(w, h, f)
  const r = await ev(`(() => { const s = $q('[data-tour="tiles"]'); if (!s) return null; const cut = [...s.querySelectorAll('span')].filter(e => e.children.length === 0 && $box(e) && ($cut(e) || e.getBoundingClientRect().right > innerWidth - 4)); return { words: ['calories', 'protein', 'water', 'steps'].filter(w => new RegExp(w, 'i').test(s.innerText)).length, cut: cut.map(e => e.innerText), progress: $cut($q('[data-home-progress-toggle] span.flex-1')) } })()`)
  check(`G3. the four numbers and their names are whole, ${n}`, r?.words === 4 && r.cut.length === 0 && r.progress === false, r)
}
for (const [w, h, f] of [[390, 844, 20], [360, 740, 20], [412, 900, 20], [390, 844, 18]]) {
  await size(w, h, f)
  const g = await ev(`(() => { const r = [...($q('[data-home-rings]')?.children ?? [])].map($box); return { n: r.length, across: new Set(r.map(b => Math.round(b.l))).size, rows: new Set(r.map(b => Math.round(b.t))).size } })()`)
  check(`G5. with ${f}px text at ${w} the four rings go two by two, never one tall column`, g?.n === 4 && g.across === 2 && g.rows === 2, g)
}
await open('week-done=1&weigh-history=1&seen-loaded=1'); await size(390, 844)
await press(`$q('[data-home-progress-toggle]')`); await wait(500)
await press(`$q('[data-home-weight] button')`); await wait(900)
const weigh = await ev(`(() => { const c = $q('[data-testid="weigh-in-card"]'), w = $has('*', /^Weekly average$/); const i = c?.querySelector('input'); return c && w ? { box: c.getBoundingClientRect().top, weeks: w.getBoundingClientRect().top, hint: i?.placeholder } : null })()`)
check('G4. the weigh-in box comes before the weeks, not under them', !!weigh && weigh.box < weigh.weeks, weigh)

// ---------------------------------------------------------------------------------------------------------------------
console.log('\n  H. SESSION HISTORY, THE SHOPPING LIST AND PROFILE')
await tab('tools'); await press(`$has('button', /^Session history/)`); await wait(1000)
const hist = await ev(`(() => { const n = $q('[data-testid="history-name"]'), t = $q('[data-testid="history-date"]'); if (!n || !t) return null; const a = $box(n), b = $box(t); return { name: n.innerText, date: t.innerText, leads: a.l < b.l && Math.abs(a.t - b.t) < 12 } })()`)
check('H1. a session is led by the workout\'s name, its date beside it', hist?.name === 'Push & Press' && /\d+ \w+/.test(hist.date) && hist.leads, hist)
await shot('h-history')
await send('Input.dispatchKeyEvent', { type: 'keyDown', key: 'Escape', code: 'Escape', windowsVirtualKeyCode: 27 }); await send('Input.dispatchKeyEvent', { type: 'keyUp', key: 'Escape', code: 'Escape' }); await wait(500)
const toolsList = await text('document.body')
await ev(`location.hash = '#/nutrition/grocery'`); await wait(1300)
const list = await ev(`({ h1: $has('h1', /./)?.innerText, all: document.body.innerText })`)
check('H2. one name for the list, on Tools and on its own page', /Shopping list/.test(toolsList) && !/grocer/i.test(toolsList) && list?.h1 === 'Shopping list' && !/grocery/i.test(list.all), { h1: list?.h1, bad: (toolsList + '\n' + (list?.all ?? '')).match(/.*grocer.*/i)?.[0] })
await tab('home'); await scrollTo(0)
const P = `$q('[data-profile-page]')`
const openProfile = async () => { await tap(`$all('[data-tour="settings"] button').pop()`); await wait(400); await tap(`$has('[role=menuitem]', /Profile/)`); await until(() => ev(`!!${P}`), v => v, 20); await wait(700) }
await openProfile()
check('H3. opening Profile draws no focus box round "Home"', (await ev(`document.activeElement !== $q('[data-profile-back]')`)) === true)
const wide = async n => { const r = await ev(`(() => { const b = $q('[data-profile-page] [data-slot=dialog-body]'); return b ? { need: b.scrollWidth, has: b.clientWidth } : null })()`); check(`H4. Profile fits the screen, ${n}`, !!r && r.need <= r.has, r) }
await size(390, 844, 20); await wide('large text'); await size(360, 740); await wide('360 wide'); await size(390, 844)
const page = async name => { await press(`$has('[data-profile-page] button', new RegExp('^' + ${JSON.stringify(name)}))`); await wait(600) }
const back = async () => { await tap(`$q('[data-profile-back]')`); await wait(500) }
const round = names => ev(`(() => ${JSON.stringify(names)}.map(n => { const b = $has('[data-profile-page] button', new RegExp('(^|\\\\s)' + n + '$')); if (!b) return [n, null]; const c = getComputedStyle(b); return [n, Math.min(...[c.borderTopLeftRadius, c.borderTopRightRadius, c.borderBottomLeftRadius, c.borderBottomRightRadius].map(parseFloat))] }))()`)
await page('Injuries')
const inj = await round(['Lower back', 'Neck', 'Elbows'])
await back(); await page('Diet'); const diet = await round(['Vegan', 'Keto', 'Halal'])
await back(); await page('Schedule'); const days = await round(['Mon', 'Wed', 'Sun'])
check('H5. injury, diet and day buttons are whole pills, round at all four corners', [inj, diet, days].every(g => g?.length === 3 && g.every(x => x[1] >= 12)), { inj, diet, days })
await back(); await page('Chat replies'); const speed = await text(P)
check('H6. the choice for replies at once is called "Instant"', /\bInstant\b/.test(speed) && !/\bOff\b/.test(speed), speed)
await back(); await page('Calories'); const cals = await text(P)
check('H7. Calories & macros says where his targets are', /targets.*Nutrition/i.test(cals), cals)
await back(); await page('Daily activity')
const steps = await ev(`$all('[data-profile-page] input').map(i => i.placeholder).find(p => /\\d/.test(p)) ?? null`)
check('H8. the steps box holds a number, not half a sentence', /^[\d,]+$/.test(steps ?? ''), steps)
await back(); await page('Height')
const edges = await ev(`(async () => { const i = $q('[data-profile-page] input'); const was = document.documentElement.dataset.theme, out = []; for (const t of ${JSON.stringify(THEMES)}) { document.documentElement.dataset.theme = t; await new Promise(r => setTimeout(r, 170)); const pg = $rgb('#000', getComputedStyle(document.body).backgroundColor); out.push({ t, r: $ratio($rgb('#000', getComputedStyle(document.body).backgroundColor, getComputedStyle(i).borderTopColor), pg) }) } document.documentElement.dataset.theme = was; return out })()`) ?? []
const thin = edges.reduce((m, e) => Math.min(m, e.r), 99)
check(`H9. a box's edge stands off the page at 3:1 in all ${THEMES.length} themes (worst ${thin.toFixed(2)})`, edges.length === THEMES.length && thin >= 3, edges.filter(e => e.r < 3))

// ---------------------------------------------------------------------------------------------------------------------
console.log('\n  I. WITH NO SIGNAL THE BADGE COVERS NOTHING')
await open(); await size(390, 844); await tab('chat')
const goOffline = async () => { await ev(`Object.defineProperty(navigator, 'onLine', { configurable: true, get: () => false }); window.dispatchEvent(new Event('offline'))`); await wait(700) }
await goOffline()
const badge = names => ev(`(() => { const all = $all('*').filter(e => e.innerText?.trim() === 'Offline' && $box(e) && ![...e.children].some(c => c.innerText?.trim() === 'Offline')).map(e => $box(e.closest('[data-slot="badge"]') ?? e)); const under = ${JSON.stringify(names)}.map(s => $all('h1,h2,button,span,p').find(e => e.innerText?.trim() === s && $box(e))).filter(Boolean).map($box); return { badges: all.length, found: under.length, over: all.reduce((n, o) => n + under.filter(t => t.l < o.r && t.r > o.l && t.t < o.b && t.b > o.t).length, 0) } })()`)
const inChat = await badge(['Personal TrAIner'])
check('I1. on the chat it leaves the coach\'s name clear', inChat?.badges >= 1 && inChat.found === 1 && inChat.over === 0, inChat)
await shot('i-offline')
await ev(`location.hash = '#/nutrition/grocery'`); await wait(1300); await goOffline()
const inList = await badge(['Nutrition', 'Shopping list'])
check('I2. ...and on the shopping list the way back and the title', inList?.badges >= 1 && inList.found === 2 && inList.over === 0, inList)

// ---------------------------------------------------------------------------------------------------------------------
console.log('\n  J. WITH THE PHONE\'S TEXT MADE LARGE')
/** The words themselves, not their box: do any two of these lie over each other, or leave the screen? */
const over = (a, b) => ev(`(() => { const ink = e => { if (!e) return null; const g = document.createRange(); g.selectNodeContents(e); return g.getBoundingClientRect() }; const a = ink(${a}); const bs = (${b}).filter(e => $box(e)).map(e => [e.innerText || e.getAttribute('aria-label'), e.getBoundingClientRect()]); return a ? { n: bs.length, over: bs.filter(([, r]) => r.left < a.right - 1 && r.right > a.left + 1 && r.top < a.bottom - 1 && r.bottom > a.top + 1).map(x => x[0]), out: [a, ...bs.map(x => x[1])].filter(r => r.right > innerWidth + 1 || r.left < -1).length } : null })()`)
await open('session-day=1')
for (const [w, h, f] of [[390, 844, 20], [360, 740, 20], [390, 844, 24], [360, 740, 16]]) {
  await size(w, h, f); await tab('exercise'); await scrollTo(0)
  const t = await over(`$q('[data-exercise-title]')`, `[...$q('[data-exercise-title]').parentElement.parentElement.querySelectorAll('button')]`)
  check(`J1. "Exercise" and its buttons never lie over each other (${f}px at ${w})`, t?.n >= 2 && t.over.length === 0 && t.out === 0, t)
  if (f === 20 && w === 360) await shot('j-title')
}
for (const [w, h, f] of [[360, 740, 20], [390, 844, 20], [360, 740, 16]]) {
  await size(w, h, f); await openLift('Incline Dumbbell Press'); await wait(300)
  const b = await ev(`(() => { const b = $q('[data-next-set-button]'), h = b?.querySelector('[data-next-set-head]'), t = b?.querySelector('[data-next-set-tail]'); return h ? { says: b.innerText.replace(/\\s+/g, ' '), cut: $cut(h) || $cut(b), out: [h, t].some(e => { const r = e.getBoundingClientRect(), o = b.getBoundingClientRect(); return r.left < o.left - 1 || r.right > o.right + 1 || r.top < o.top - 1 || r.bottom > o.bottom + 1 }) } : null })()`)
  check(`J2. the big button names the lift in full, its weight and reps whole inside it (${f}px at ${w})`, !!b && b.cut === false && b.out === false, b)
  if (f === 20 && w === 360) await shot('j-button')
}
await tab('tools')
for (const [w, h, f] of [[390, 844, 20], [360, 740, 20], [360, 740, 16], [390, 844, 16]]) {
  await size(w, h, f); await show(`$q('[data-plate-card]')`)
  const p = await ev(`(() => { const o = $q('[data-plate-open="title"]'), s = $q('[data-plate-stepper]'), l = $q('[data-plate-lift]'); if (!o || !s || !l) return null; const g = document.createRange(); g.selectNodeContents(o); const a = g.getBoundingClientRect(), b = s.getBoundingClientRect(), c = $box($q('[data-plate-card]')); return { over: a.left < b.right && a.right > b.left + 1 && a.top < b.bottom && a.bottom > b.top, lines: Math.round(l.getBoundingClientRect().height / parseFloat(getComputedStyle(l).lineHeight)), out: b.right > c.r || a.right > c.r, beside: Math.abs((a.top + a.bottom) / 2 - (b.top + b.bottom) / 2) < 14 } })()`)
  check(`J3. "Plate calculator" is clear of its buttons and its lift takes two lines at most (${f}px at ${w})`, !!p && !p.over && !p.out && p.lines <= 2, p)
  if (f === 20) await shot(`j-plates-${w}`)
}
// A WEIGHT OF FOUR FIGURES BETWEEN ITS KEYS (the 2 Jan 2027 review): the big number neither runs under a key nor moves one.
for (let i = 0; i < 120; i++) { const k = await ev(`Number($q('[data-plate-kg]')?.textContent)`); if (k === 102.5) break; await ev(`$q('[data-plate-step="${k < 102.5 ? 'up' : 'down'}"]')?.click()`) }
for (const [w, h, f] of [[390, 844, 20], [320, 640, 16], [320, 640, 20]]) {
  await size(w, h, f); await show(`$q('[data-plate-card]')`)
  const p = await ev(`(() => { const [d, u] = ['down', 'up'].map(k => $box($q('[data-plate-step="' + k + '"]'))), n = $q('[data-plate-kg]'), t = n?.nextElementSibling, c = $box($q('[data-plate-card]')); if (!d || !u || !t || !c) return null; const a = n.getBoundingClientRect(), b = t.getBoundingClientRect(); return { kg: n.textContent, left: Math.round(a.left - d.r), right: Math.round(u.l - b.right), inside: u.r <= c.r } })()`)
  check(`J4. 102.5 kg stands between its keys (${f}px at ${w})`, p?.kg === '102.5' && p.left >= 0 && p.right >= 0 && p.inside, p)
}

await finish('The everyday screens read as they should.')
