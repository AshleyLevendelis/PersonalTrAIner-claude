// ---------------------------------------------------------------------------
// THE RUNNING-TIMER CHIP TAKES HER TO THE TIMER, FROM ANY TAB (1 Nov 2026, whole-app test). The chip at the bottom
// asked the Exercise screen to open the timers, so on Home, Nutrition and Tools a tap did nothing. Whole app
// (app-boot.html): a stopwatch is started on Tools, she goes to Home and to Nutrition, and taps the chip. PORT 9547.
// ---------------------------------------------------------------------------
import { startDriver } from './driver-kit.mjs'

const d = await startDriver({ port: 9547, page: 'app-boot.html', name: 'timer-chip' })
const { send, ev, check, until, wait, go, clickAt, shoot, finish } = d
const btn = re => `[...document.querySelectorAll('button')].find(b => ${re}.test((b.textContent || '').trim()))`
const CHIP = `[...document.querySelectorAll('button')].find(b => /^Stopwatch · \\d/.test((b.textContent || '').trim()))`
const sheetOpen = () => ev(`[...document.querySelectorAll('[role=dialog]')].some(x => /Stopwatch/.test(x.innerText))`)

await go('')
check('1. the app is up', (await until(() => ev(`!!document.querySelector('[data-testid="home-so-far"]')`), v => v === true, 120)) === true)
await wait(1500)
if (await ev(`!!(${btn('/^Not now$/')})`)) { await clickAt(btn('/^Not now$/')); await wait(500) }
await ev(`location.hash = '#/tab/tools'`); await wait(1800)
await clickAt(btn('/^Stopwatch/')); await wait(800)
await clickAt(`[...document.querySelectorAll('[role=dialog] button')].find(b => b.textContent.trim() === 'Start')`); await wait(1200)
await clickAt(`[...document.querySelectorAll('[role=dialog] button')].find(b => /Back to the timer list/.test(b.getAttribute('aria-label') || ''))`); await wait(800)
check('2. a stopwatch is running, and its sheet is closed', (await sheetOpen()) === false)

for (const tab of ['dashboard', 'nutrition', 'tools']) {
  await ev(`location.hash = '#/tab/${tab}'`); await wait(1500)
  const chip = await until(() => ev(`!!(${CHIP})`), v => v === true, 20)
  check(`3. ${tab}: the chip is there`, chip === true)
  await clickAt(CHIP); await wait(1200)
  const where = await ev(`({ hash: location.hash, sheet: [...document.querySelectorAll('[role=dialog]')].some(x => /Stopwatch/.test(x.innerText)) })`)
  check(`4. ${tab}: tapping it opens the stopwatch, on Tools`, /#\/tab\/tools/.test(where?.hash ?? '') && where?.sheet === true, where)
  if (tab === 'nutrition') await shoot('timer-chip-opened')
  await clickAt(`[...document.querySelectorAll('[role=dialog] button')].find(b => /Back to the timer list/.test(b.getAttribute('aria-label') || ''))`); await wait(700)
}

// 5. A ROUND'S CHIP IS THE ROUND'S COLOUR (1 Jan 2027, his screenshot: mint while it said Rest). Started on Tools, then its
// own record is moved on in time; the colour expected is read off the app's tokens, as the full screen paints them.
await ev(`Object.keys(localStorage).filter(k => k.startsWith('fitplan_timers_v1:')).forEach(k => localStorage.removeItem(k))`)
await go(''); await until(() => ev(`!!document.querySelector('[data-testid="home-so-far"]')`), v => v === true, 120)
await wait(1200)
if (await ev(`!!(${btn('/^Not now$/')})`)) { await clickAt(btn('/^Not now$/')); await wait(500) }
await ev(`location.hash = '#/tab/tools'`); await wait(1500)
await clickAt(btn('/^Round/')); await wait(900)
await clickAt(`[...document.querySelectorAll('[role=dialog] button')].find(b => /^Start/.test(b.textContent.trim()))`); await wait(700)
await send('Input.dispatchKeyEvent', { type: 'keyDown', key: 'Escape', code: 'Escape', windowsVirtualKeyCode: 27 }); await wait(400)
await ev(`location.hash = '#/tab/dashboard'`); await wait(900)
const token = name => ev(`(() => { const e = document.createElement('i'); e.style.background = 'var(${name})'; document.body.append(e); const c = getComputedStyle(e).backgroundColor; e.remove(); return c })()`)
const chipNow = () => ev(`(() => { const b = document.querySelector('[data-testid="timer-chip"]'); if (!b) return null; const s = getComputedStyle(b); const n = c => { const v = document.createElement('canvas').getContext('2d'); v.fillStyle = c; v.fillRect(0,0,1,1); return [...v.getImageData(0,0,1,1).data].slice(0,3).map(x => { x /= 255; return x <= .03928 ? x/12.92 : ((x+.055)/1.055)**2.4 }).reduce((a,x,i) => a + x*[.2126,.7152,.0722][i], 0) }; const [p, q] = [n(s.backgroundColor), n(s.color)].sort((x, y) => y - x); return { text: b.textContent.trim(), bg: s.backgroundColor, ratio: +((p+.05)/(q+.05)).toFixed(2) } })()`)
const age = ms => ev(`(() => { const k = Object.keys(localStorage).find(k => k.startsWith('fitplan_timers_v1:')); if (!k) return null; const r = JSON.parse(localStorage.getItem(k)); r.startedAtIso = new Date(Date.parse(r.startedAtIso) - ${ms}).toISOString(); localStorage.setItem(k, JSON.stringify(r)); return r.roundConfig })()`)
const phase = async (n, want, tokenName) => {
  const c = await until(chipNow, v => want.test(v?.text ?? ''), 60); const t = await token(tokenName)
  check(`5${n}. ${tokenName}: the chip says so and is that colour, its words readable`, want.test(c?.text ?? '') && !!t && c?.bg === t && (c?.ratio ?? 0) >= 4.5, { c, t })
  await shoot(`timer-chip-${n}`)
}
await phase('a', /Get ready/, '--phase-ready')
const cfg = await age(11_000); await go('', '#/tab/dashboard'); await wait(1500)
await phase('b', /Work/, '--primary')
await age(((cfg?.workSec ?? cfg?.workSeconds ?? 0)) * 1000); await go('', '#/tab/nutrition'); await wait(1500)
await phase('c', /Rest/, '--phase-rest')
check('5d. the three are three colours', new Set([await token('--phase-ready'), await token('--primary'), await token('--phase-rest')]).size === 3, cfg)
await finish('verify:timer-chip PASSED')
