// verify:phone-faults — WHAT THE PHONE TESTER FOUND ON SCREEN (23 Dec 2026; the day an own workout stands in for is
// verify:own-day, the sign-out is verify:sign-out-push). Android's Back in the tour and on the full-screen timer; a round
// that has finished; a weight box that opened the plate calculator; steps with no signal; setup opened again after a
// failed send; buttons cut or covered with the phone's text large. Driven on the whole app; the layout half at 390 px with
// ordinary text and again at 360 px with 20 px text.
//
// Every check runs every time with a null-safe subject. PORT 9834.
import { openPhone } from './phone-kit.mjs'

const BASE = '&session-day=1&seen-loaded=1&clock-runs=1&clear-storage'
const setupAnswers = `
  const realFetch = window.fetch.bind(window)
  window.fetch = (u, o) => String(u).includes('/functions/v1/onboarding-chat')
    ? (sessionStorage.getItem('harness_net') === 'down' ? Promise.reject(new TypeError('Failed to fetch'))
      : Promise.resolve(new Response(JSON.stringify({ reply: 'Good to meet you.', actions: JSON.parse(o.body).message === 'Sam' ? [{ name: 'set_slot', args: { slot_key: 'displayName', value: 'Sam' } }] : [] }), { headers: { 'Content-Type': 'application/json' } })))
    : realFetch(u, o)`
const d = await openPhone({ port: 9834, name: 'phone-faults', query: BASE, timeoutMs: 1_200_000, before: setupAnswers })
const { ev, check, tap, tab, text, T, shot, back, wait, until, net } = d
const btn = re => `[...document.querySelectorAll('button')].filter(b => b.getClientRects().length).find(b => ${re}.test(b.innerText.trim()))`
const tourCard = () => text(`document.querySelector('[aria-label="App tour"]')`)
/** Whether an element's text all fits inside it, and what is on top at its middle: [fits, reachable]. */
const whole = sel => ev(`(() => { const e = ${sel}; if (!e) return null; const r = e.getBoundingClientRect(); const top = document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2); return { fits: e.scrollWidth <= e.clientWidth + 1 && e.scrollHeight <= e.clientHeight + 1, inside: r.left >= -1 && r.right <= innerWidth + 1 && r.top >= -1 && r.bottom <= innerHeight + 1, onTop: !!top && (e.contains(top) || top.contains(e)), w: Math.round(r.width), h: Math.round(r.height), top: Math.round(r.top), bottom: Math.round(r.bottom) } })()`)
const good = w => !!w && w.fits && w.inside && w.onTop
const menuItem = re => `[...document.querySelectorAll('[role="menuitem"]')].find(e => ${re}.test(e.innerText.trim()))`
const start = btn('/^Start/')

console.log('\n  1. BACK IN THE TOUR NEVER LEAVES THE APP')
await d.boot(); await tap(/Profile and settings/, 700); await tap(menuItem('/Replay the tour/'), 2000)
check('1a. the tour is open on its first card (the fixture binds)', /Show me around/.test(await tourCard()), await tourCard())
await tap(/^Show me around$/, 1500); const s1 = await tourCard(); await tap(/^Next/, 1600); const s2 = await tourCard()
const b1 = await back(); await wait(900); const s3 = await tourCard()
const title = s => s.replace(/\d+ of \d+/, '').slice(0, 60)
check('1b. Back on a later stop goes back one stop', b1 === 'handled' && title(s3) === title(s1) && title(s2) !== title(s1), { b1, s1: title(s1), s2: title(s2), s3: title(s3) })
// On to the stop that sends him to another tab: a move the tour makes itself is not a Back, and Back from there is one stop.
for (let i = 0; i < 6 && await d.has(/^Next/); i++) await tap(/^Next/, 1500)
const stopOf = s => Number((s.match(/(\d+) of \d+/i) ?? [])[1] ?? 0)
const asks = await tourCard(); await tap(`[...document.querySelectorAll('nav button, nav a')].find(b => /Nutrition/.test(b.innerText))`, 1800)
const moved = await tourCard(), movedTo = await ev('location.hash')
await back(); await wait(1200); const from = await tourCard()
check('1b2. ...the tour going on to Nutrition stays there, and Back from it is one stop', movedTo === '#/tab/nutrition' && title(moved) !== title(asks) && stopOf(from) === stopOf(moved) - 1 && (await ev('location.hash')) === '#/tab/dashboard', { asks: title(asks), moved: title(moved), movedTo, from: title(from) })
for (let i = 0; i < 8 && !/Show me around/.test(await tourCard()); i++) { await back(); await wait(900) }
const first = await tourCard()
const b2 = await back(); await wait(700)
check('1c. ...and on the first card it closes the tour, still in the app', /Show me around/.test(first) && b2 === 'handled' && (await tourCard()) === '' && await d.has('home-so-far'), { first: first.slice(0, 80), b2, left: await tourCard() })
check('1d. ...and the next Back is an ordinary one', (await back()) === 'exit')

console.log('\n  2. BACK ON THE FULL-SCREEN TIMER')
await tab('tools'); await tap(/^Round/); await tap(start, 900); await tap(/^Full screen$/, 1200)
const full = () => ev(`!!document.querySelector('[data-round-field]')`)
check('2a. the round is on the full screen (the fixture binds)', await full())
const b3 = await back()
check('2b. BACK leaves the full screen first, and the round is still there on Tools', b3 === 'handled' && !(await full()) && (await ev('location.hash')) === '#/tab/tools', [b3, await full(), await ev('location.hash')])
check('2c. ...still running', await d.has(/^Pause$/))

console.log('\n  3. A ROUND THAT HAS FINISHED')
await tab('dashboard')
const chip = () => text(`document.querySelector('[data-testid="timer-done-chip"]')`)
check('3a. while it runs, its chip shows the time and not "finished"', (await chip()) === '' && /Work|Rest|Get ready/i.test(await ev(`[...document.querySelectorAll('.fixed button')].map(b => b.innerText).join(' ')`)))
await ev(`window.__clockAhead(400)`); await wait(1600)
check('3b. FINISHED: it says so, with a way to log it, and never "0:00"', /Round timer finished, not logged/.test(await chip()) && /Log it/.test(await chip()) && !/0:00/.test(await ev(`[...document.querySelectorAll('.fixed')].map(b => b.innerText).join(' ')`)), await chip())
await shot('phone-faults-3-finished')
await tap('timer-done-log', 1300)
check('3c. "Log it" opens the finished round, with its question', (await ev('location.hash')).startsWith('#/tab/tools') && /Log session|How hard|Easy/.test(await text()), (await text()).slice(-400))
await tab('dashboard'); await tap('timer-done-hide', 600)
check('3d. × takes it away', (await chip()) === '', await chip())
await tab('tools')
check('3e. ...and the round is still on Tools, not lost', /Log session|Done|finished|complete/i.test(await text()) , (await text()).slice(0, 700))
await tab('tools'); await tap(/^Reset$/, 700); if (!(await d.has(start))) await tap(/^Round/, 800); await tap(start, 900); await tab('dashboard'); await ev(`window.__clockAhead(400)`); await wait(1600)
const again = await chip()
await ev(`window.__clockAhead(1900)`); await wait(1800)
check('3f. left alone, it goes by itself after half an hour', /finished/.test(again) && (await chip()) === '', [again, await chip()])

console.log('\n  4. STEPS WITH NO SIGNAL')
d.setQuery(`&seen-loaded=1&clock-runs=1&health=android&healthon=1&clear-storage`)
// (Opened twice: clearing the phone's storage also clears that he turned the phone's steps on.)
const steps = () => ev(`[document.querySelector('[data-home-steps-read-problem]')?.innerText ?? null, document.querySelector('[aria-label^="Steps:"]')?.getAttribute('aria-label') ?? '']`)
await d.boot(); await d.reopen(); await wait(2000)
const on = await steps()
check('4a. with a signal the phone\'s 6,400 are shown (the fixture binds)', /6,?400/.test(on[1]) && on[0] === null, on)
await net(false); await d.reopen({ extra: '&healthsteps=7100' }); await wait(3000)
const off = await steps()
check('4b. NO SIGNAL: the 7,100 the phone counted, and never "couldn\'t read"', /7,?100/.test(off[1]) && off[0] === null, off)
const saved = async () => (await d.db('daily_steps')).map(r => `${r.date} ${r.steps}`)
const beforeNet = await saved()
await shot('phone-faults-4-steps')
await net(true)
const sent = await until(async () => (await saved()).some(r => / 7100$/.test(r)), v => v === true, 90)
check('4c. the signal is back with the app open: it is saved', !beforeNet.some(r => / 7100$/.test(r)) && sent === true, [beforeNet, await saved()])
await d.reopen({ ahead: 3600, extra: '&healthrefused=1' }); await wait(2500)
const refused = await steps()
check('4d. a reading the phone refuses still says so', refused[0] !== null, refused)

console.log('\n  5. A NIGHT NOBODY SLEPT')
const sleepText = () => text(`document.querySelector('[data-home-sleep]')`)
for (const [kind, want, name] of [['usual', /7 ?h/, '5a. an ordinary night is shown (the fixture binds)'], ['endless', /Nothing from your watch for last night yet/, '5b. A RECORD OF 22 HOURS is not a night: nothing measured, never "22 h"']]) {
  d.setQuery(`&seen-loaded=1&clock-runs=1&health=android&sleepon=1&healthsleep=${kind}&clear-storage`)
  await d.boot(); await d.reopen(); await until(sleepText, t => t !== '', 40); const t = await sleepText()
  check(name, want.test(t) && !/22 ?h/.test(t), t)
}

console.log('\n  6. SETUP OPENED AGAIN AFTER A SEND THAT FAILED')
d.setQuery('&fresh=1&anchor-new=1&clock-runs=1')
await ev('localStorage.clear()'); await d.go('&fresh=1&anchor-new=1&clock-runs=1&persist'); await wait(4000); await tap(/^Get started$/, 1800)
const box = `document.querySelector('input.ob-input, .ob-input')`
await net(false)
await d.type(box, 'Call me Sam please'); await tap(`[...document.querySelectorAll('button')].find(b => b.type === 'submit' && b.getClientRects().length)`, 4500)
const failed = await text()
check('6a. the send failed and says his words are in the box (the fixture binds)', /back in the box/.test(failed) && (await ev(`${box}?.value`)) === 'Call me Sam please', [failed.slice(-300), await ev(`${box}?.value`)])
await d.go('&fresh=1&anchor-new=1&clock-runs=1&persist'); await wait(4500)
const reopened = await text()
check('6b. OPENED AGAIN: they really are', (await ev(`${box}?.value`)) === 'Call me Sam please' && /back in the box/.test(reopened), [await ev(`${box}?.value`), reopened.slice(-300)])
check('6c. ...with a send button to tap', good(await whole(`[...document.querySelectorAll('button')].find(b => b.type === 'submit' && b.getClientRects().length && !b.disabled)`)))
await shot('phone-faults-6-setup')
await d.type(box, ''); await wait(700)
await d.go('&fresh=1&anchor-new=1&clock-runs=1&persist'); await wait(4500)
const emptied = await text()
check('6d. rubbed out and opened again: the line no longer claims it', !/back in the box/.test(emptied) && /Say it again when you.re ready/.test(emptied), emptied.slice(-300))
await net(true)

for (const [w, h, f] of [[390, 844, null], [360, 740, 20]]) {
  const at = `${w} px${f ? `, ${f} px text` : ''}`, tag = `${w}${f ? `-f${f}` : ''}`
  console.log(`\n  7. BUTTONS AND BOXES AT ${at}`)
  await d.size(w, h); await d.setFont(f)
  d.setQuery(`${BASE}&own-hotel=1&health=android&healthon=1&hearton=1`)
  await d.boot(); await d.reopen(); await tab('exercise')

  await tap('own-day-planned-start', 1500)
  const effort = await ev(`[...document.querySelectorAll('[data-testid="own-workout"] button')].filter(b => /^(Easy|Steady|Hard)$/.test(b.innerText.trim())).map(b => { const r = b.getBoundingClientRect(); const s = document.createRange(); s.selectNodeContents(b); const t = s.getBoundingClientRect(); return { word: b.innerText.trim(), w: Math.round(r.width), h: Math.round(r.height), whole: t.left >= r.left && t.right <= r.right } })`)
  check(`7a. ${at}: Easy, Steady and Hard are whole words on buttons a thumb can hit`, effort.length >= 3 && effort.every(e => e.whole && e.w >= 44 && e.h >= 44), effort)
  await ev(`[...document.querySelectorAll('[data-testid="own-workout"] button')].find(b => /^Steady$/.test(b.innerText.trim()))?.scrollIntoView({ block: 'center' })`); await shot(`phone-faults-7-effort-${tag}`)
  // (Found reading 7a's picture: with large text the tick beside it was 25 px wide.)
  await d.type(T('own-weight'), '102.5')
  const row = await ev(`(() => { const t = ${T('own-tick')}?.getBoundingClientRect(), i = ${T('own-weight')}; if (!t || !i) return null; return { tick: [Math.round(t.width), Math.round(t.height)], inside: t.right <= innerWidth, value: i.value, fits: i.scrollWidth <= i.clientWidth + 1 } })()`)
  check(`7k. ${at}: his own set's tick is 44 px and "102.5" fits its box`, row?.tick[0] >= 44 && row.tick[1] >= 44 && row.inside && row.value === '102.5' && row.fits, row)
  await tap('own-close', 900)

  await tab('nutrition'); await tap(/Log food or a drink/, 900); await tap('food-log-not-listed', 900)
  const ask = await ev(`(() => { const b = ${T('food-log-ask-coach')}; if (!b) return null; b.scrollIntoView({ block: 'center' }); const r = b.getBoundingClientRect(); const s = document.createRange(); s.selectNodeContents(b); const t = s.getBoundingClientRect(); return { inside: t.top >= r.top - 1 && t.bottom <= r.bottom + 1 && t.right <= r.right + 1, h: Math.round(r.height), words: Math.round(t.height) } })()`)
  check(`7b. ${at}: "Ask the coach to estimate it" stays inside its card`, ask?.inside === true, ask)
  await shot(`phone-faults-7-ask-${tag}`); await back(); if (await d.has('food-log-sheet')) await back()

  await tab('tools'); await tap(/^Round/); await tap(start, 900); await tap(/^Full screen$/, 1200); await ev(`window.__clockAhead(12)`); await wait(1200)
  const field = `document.querySelector('[data-round-field]')`
  const spill = () => ev(`(() => { const f = ${field}; if (!f) return ['no field']; const out = []; for (const e of f.querySelectorAll('p,span,button')) { if (!e.getClientRects().length || !e.innerText?.trim() || e.classList.contains('sr-only') || e.closest('.sr-only')) continue; const s = document.createRange(); s.selectNodeContents(e); const t = s.getBoundingClientRect(); if (t.left < -1 || t.right > innerWidth + 1 || t.top < -1 || t.bottom > innerHeight + 1) out.push(e.innerText.trim().slice(0, 20) + ' ' + Math.round(t.left) + '-' + Math.round(t.right) + ' / ' + Math.round(t.top) + '-' + Math.round(t.bottom)) } return out })()`)
  const working = await spill()
  check(`7c. ${at}: the full-screen round is all on screen while it works`, /work/i.test(await text(field)) && working.length === 0, [await text(field), working])
  check(`7d. ...Pause and Reset whole and in reach`, good(await whole(btn('/^Pause$/'))) && good(await whole(btn('/^Reset$/'))), [await whole(btn('/^Pause$/')), await whole(btn('/^Reset$/'))])
  await shot(`phone-faults-7-full-${tag}`)
  await d.size(h, w)
  const wide = await spill()
  check(`7e. ${at}, TURNED ON ITS SIDE: still all on screen, Pause and Reset in reach`, wide.length === 0 && good(await whole(btn('/^Pause$/'))) && good(await whole(btn('/^Reset$/'))), [wide, await whole(btn('/^Pause$/')), await whole(btn('/^Reset$/'))])
  await shot(`phone-faults-7-side-${tag}`)
  await tap(/^Pause$/, 600); await shot(`phone-faults-7-side-paused-${tag}`)
  check(`7f. ...and paused, the same`, (await spill()).length === 0 && good(await whole(btn('/^(Resume|Start)/'))), [await spill(), await whole(btn('/^(Resume|Start)/'))])
  await d.size(w, h); await shot(`phone-faults-7-paused-${tag}`)
  await tap(/^Reset$/, 800); if (await full()) await back()
  await tab('dashboard'); await shot(`phone-faults-7-home-${tag}`)

  await d.boot(); await d.reopen(); await tab('exercise');
  await tap('own-start', 900); await tap(`document.querySelector('[data-cardio-kind="Walk"]')`, 500); await tap('own-cardio-start', 1500)
  await ev(`window.__clockAhead(1500)`); await wait(1500); await tap(btn('/^End/'), 2200)
  const logWalk = btn('/^Log walk/')
  await ev(`${logWalk}?.scrollIntoView({ block: 'end' })`); await wait(500)
  const lw = await whole(logWalk)
  const lowEdge = await ev(`(() => { const b = ${logWalk}; if (!b) return null; const r = b.getBoundingClientRect(); const e = document.elementFromPoint(r.x + r.width / 2, r.bottom - 4); return b.contains(e) || e === null || r.bottom > innerHeight - 70 })()`)
  await ev(`${logWalk}?.scrollIntoView({ block: 'center' })`); await wait(500)
  check(`7g. ${at}: "Log walk" has nothing floating over it`, good(await whole(logWalk)) && !(await d.has('start-bar')) && lowEdge === true, [await whole(logWalk), await d.has('start-bar'), lw, lowEdge])
  await shot(`phone-faults-7-walk-${tag}`)
  await tap(logWalk, 1500); if (await d.has(/^Undo$/)) await tap(/^Undo$/, 900)

  await d.boot(); await tab('exercise');
  await tap('hero-start', 1400)
  // The prep comes first: the running button logs it until it is the squat's turn, and the squat's rows are open.
  for (let i = 0; i < 6 && !/Squat|Warm-up/i.test(await ev(`document.querySelector('[data-next-set-button]')?.innerText ?? 'Squat'`)); i++) await tap(`document.querySelector('[data-next-set-button]')`, 1300)
  const kg = `document.querySelector('input[aria-label="Barbell Squats set 1 weight in kg"]')`
  await d.type(kg, '102.5'); await ev(`${kg}?.scrollIntoView({ block: 'center' })`); await wait(400)
  const boxAt = await ev(`(() => { const i = ${kg}; if (!i) return null; const r = i.getBoundingClientRect(), y = r.top + r.height / 2
    const on = x => { const e = document.elementFromPoint(x, y); return e === i ? 'types' : (e?.closest('button')?.getAttribute('aria-label') || e?.tagName || '') }
    // The whole box is for typing since 2 Jan 2027 (the plate button is under the sets), and its number ends before its kg.
    const unit = i.parentElement.querySelector('[data-unit="kg"]'), u = unit?.getClientRects().length ? unit.getBoundingClientRect() : null, points = []; for (let x = Math.ceil(r.left) + 2; x < r.right - 2; x += 3) points.push(on(x))
    const s = document.createElement('span'); const c = getComputedStyle(i); s.style.cssText = 'position:absolute;visibility:hidden;white-space:pre;font-family:' + c.fontFamily + ';font-size:' + c.fontSize + ';font-weight:' + c.fontWeight; s.textContent = i.value; document.body.append(s); const words = s.getBoundingClientRect().width; s.remove()
    return { value: i.value, box: Math.round(r.width), middle: on(r.left + r.width / 2), left: on(r.left + r.width * .15), types: points.every(p => p === 'types'), from: u ? Math.round(u.left) : Math.round(r.right), wordsEnd: Math.round((r.left + parseFloat(c.paddingLeft) + r.right - parseFloat(c.paddingRight) + words) / 2) } })()`)
  check(`7h. ${at}: a tap in the middle of the weight box types`, boxAt?.middle === 'types' && boxAt?.left === 'types', boxAt)
  check(`7i. ...so does every other point of it, and "102.5" ends before its kg`, boxAt?.value === '102.5' && boxAt.types && boxAt.wordsEnd <= boxAt.from, boxAt)
  const heads = await ev(`[...document.querySelectorAll('[data-testid="set-columns"] > *')].filter(e => e.getClientRects().length && getComputedStyle(e).visibility !== 'hidden' && e.textContent.trim()).map(e => { const s = document.createRange(); s.selectNodeContents(e); const t = s.getBoundingClientRect(); return [e.textContent.trim(), Math.round(t.left), Math.round(t.right), Math.round(t.top)] })`)
  check(`7j. ...and the headings over the boxes never run into each other`, heads.length >= 2 && heads.every((h, k) => { const n = heads[k + 1]; return !n || Math.abs(n[3] - h[3]) > 4 || n[1] >= h[2] + 4 }), heads)
  await shot(`phone-faults-7-weight-${tag}`)
}

await d.finish('The phone tester\'s screen faults stay fixed, at both sizes.')
