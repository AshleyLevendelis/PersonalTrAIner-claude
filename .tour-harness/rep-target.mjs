// ---------------------------------------------------------------------------
// TAPPING WHAT THE APP OFFERS NEVER FALLS SHORT AND NEVER CUTS THE WEIGHT (22 Dec 2026; docs/plans/weights-that-rise.md).
// On the whole app, Incline Dumbbell Press read "3 x 13-15" and the button offered "20 kg per hand x 11" (last week's
// reps); the tap saved 11, set 2 dropped to 18 kg "11 reps on set 1, so down to 18 kg", and the summary said he fell
// short. The card above it said "every set got its 13+ reps" over rows reading "last time x 11".
//
// Boots the real App (app-boot.html, ?session-day&seen-loaded: every loaded lift done a week ago at the bottom of that
// week's range) and logs the session with the running "Log set" button alone. INPUT is the plan and last week's log; what
// is offered, saved and said is the app's. Every check runs every time. PORT 9401.
// ---------------------------------------------------------------------------
import { startDriver } from './driver-kit.mjs'

const narrow = process.argv.includes('--360')
const d = await startDriver({ port: 9401, page: 'app-boot.html', name: 'rep-target', timeoutMs: 400_000, ...(narrow ? { width: 360, height: 740 } : {}) })
const { ev, check, until, wait, go, clickAt, shoot, finish } = d
const btn = re => `[...document.querySelectorAll('button')].find(b => ${re}.test((b.textContent || '').trim()))`

await go('&session-day=1&seen-loaded=1')
check('0. the app is up', (await until(() => ev(`!!document.querySelector('[data-testid="home-so-far"]')`), v => v === true, 120)) === true)
await wait(1500)
if (await ev(`!!(${btn('/^Not now$/')})`)) { await clickAt(btn('/^Not now$/')); await wait(500) }
await ev(`location.hash = '#/tab/exercise'`); await wait(2000)
await clickAt(`document.querySelector('[data-testid="hero-start"]')`); await wait(1500)

// The open card, read as he reads it: its range, the weight and reps the next tick would save, the lines on it.
const read = () => ev(`(() => {
  const label = document.querySelector('[data-next-set-button]')?.getAttribute('aria-label') ?? ''
  const row = [...document.querySelectorAll('[data-exercise-name]:not([data-movement-prep])')].find(r => label.includes(r.dataset.exerciseName))
  const tick = row ? [...row.querySelectorAll('[data-next-set]')][0] : null
  const text = row ? row.innerText.replace(/\\s+/g, ' ') : ''
  const range = /(\\d+) ?[×x] ?(\\d+)(?:-(\\d+))?(?![\\d-]*(?:s|m)\\b)/.exec(text)
  return { label, name: row?.dataset.exerciseName ?? null, set: tick?.dataset.nextSet ?? '', reps: Number(tick?.dataset.nextReps ?? NaN), kg: Number(tick?.dataset.nextWeight ?? NaN), prefix: !!row,
    lo: range ? Number(range[2]) : null, hi: range ? Number(range[3] ?? range[2]) : null, last: /last time[^×]*× (\\d+)/.exec(text)?.[1] ?? null, text: text.slice(0, 600) }
})()`)

const seen = []
let shot = false
for (let i = 0; i < 60; i++) {
  const now = await read()
  if (!now?.label || !/^Log /.test(now.label)) break
  seen.push(now)
  if (!shot && now.last && now.lo && Number(now.last) < now.lo && Number.isFinite(now.kg) && now.kg > 0) {
    await ev(`[...document.querySelectorAll('[data-exercise-name]')].find(r => r.dataset.exerciseName === ${JSON.stringify(now.name)})?.scrollIntoView({ block: 'start' })`); await wait(600)
    await shoot(`rep-target-offer${narrow ? '-360' : ''}`); shot = true
  }
  await wait(1100)   // the button reads two presses inside a second as one thumb bounce
  await clickAt(`document.querySelector('[data-next-set-button]')`)
  const moved = await until(() => read(), v => v && v.label !== now.label, 12)
  if (!moved || moved.label === now.label) break
}
const working = seen.filter(s => /^Set /.test(s.set) && s.kg > 0 && s.lo != null)
const lifts = [...new Set(working.map(s => s.name))]
const behind = working.filter(s => /^Set 1$/.test(s.set) && s.last != null && Number(s.last) < s.lo)
check('1. fixture: the session was logged with the button, over three weighted lifts or more', lifts.length >= 3 && working.length >= 9, { lifts, sets: working.length, labels: seen.map(s => s.label).slice(0, 6) })
check('2. fixture: some of them were last done under today\'s range', behind.length >= 1, working.filter(s => s.set === 'Set 1').map(s => `${s.name} ${s.lo}-${s.hi} last ${s.last}`))
const under = working.filter(s => s.reps < s.lo || s.reps > s.hi)
check('3. every set the button offered is inside today\'s range', working.length > 0 && under.length === 0, under.map(s => `${s.label} on ${s.lo}-${s.hi}`).slice(0, 4))
const firsts = working.filter(s => s.set === 'Set 1')
// (Since 2 Jan 2027 the box asks for one more than last time, never under the bottom or past the top: the top of 13-15 to somebody who got 12 was three more.)
check('4. ...and set 1 is one past last time, inside the range', firsts.length > 0 && firsts.every(s => s.reps === Math.min(s.hi, Math.max(s.lo, Number(s.last ?? s.hi) + 1))), firsts.map(s => `${s.name} ${s.lo}-${s.hi}: ${s.reps}, last ${s.last}`))
const cut = lifts.flatMap(n => { const w = working.filter(s => s.name === n); return w.slice(1).filter((s, i) => s.kg < w[i].kg).map((s, i) => `${n}: ${w[i].kg} -> ${s.kg}`) })
check('5. no weight came down for doing what was offered', working.length > 0 && cut.length === 0, cut)
check('6. ...and nothing says it did', !seen.some(s => /so down to/.test(s.text)), seen.filter(s => /so down to/.test(s.text)).map(s => s.text.slice(0, 200)).slice(0, 2))
// "Set 1" is what the card says before he starts: what he did last time is said as he did it.
const wrong = firsts.filter(s => /every set got its/.test(s.text) || /next time/i.test(s.text))
check('7. no card credits reps he did not do, or calls today "next time"', firsts.length > 0 && wrong.length === 0, wrong.map(s => s.text.slice(0, 260)).slice(0, 2))
await shoot(`rep-target-done${narrow ? '-360' : ''}`)
await finish('verify:rep-target PASSED')
