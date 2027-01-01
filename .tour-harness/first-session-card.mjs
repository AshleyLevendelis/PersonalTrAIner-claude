// ---------------------------------------------------------------------------
// A LIFT'S FIRST SESSION, ON THE WHOLE APP AT 390px (the lead's review of e6b989f, S6; the simulator's F8).
// app-boot.html with no earlier session: every loaded lift on today's card is one he has never done, so its card is a
// find-your-weight session. Read off the screen:
//   1. the note says "First time on this lift" and "find your weight", and Set 1 carries the starting weight;
//   2. Set 2's box is his to fill (no weight in it until Set 1 is done);
//   3. a set ticked on the WATCH for that row, with no weight sent, is SAVED at the weight the watch showed for it, never
//      left waiting as a silent no-op ("needs its weight typed here").
// WHAT THIS DOES NOT PROVE: anything on a real watch or phone. PORT 9811.
// ---------------------------------------------------------------------------
import { startDriver } from './driver-kit.mjs'

const d = await startDriver({ port: 9811, page: 'app-boot.html', name: 'first-session-card' })
const { send, ev, check, until, wait, go, clickAt, shoot, finish } = d
await send('Page.addScriptToEvaluateOnNewDocument', { source: `
  window.__watchPublished = []
  window.__watchInbox = []
  window.__watchAccount = null
  window.__watchBridgeForTest = {
    publishToday: async json => { window.__watchPublished.push(json) },
    publishTimer: async () => {},
    publishAccount: async json => { const o = JSON.parse(json); window.__watchAccount = o.signedIn ? o.account : null },
    drain: async () => { const e = window.__watchInbox.map(x => ({ ...x, account: window.__watchAccount })); window.__watchInbox = []; return e },
    onWaiting: async cb => { window.__watchWake = cb; return () => {} },
    status: async () => ({ connected: true, name: 'Galaxy Watch7' }),
  }
` })
const btn = re => `[...document.querySelectorAll('button')].find(b => ${re}.test((b.textContent || '').trim()))`
const lastSent = () => ev(`(() => { const p = window.__watchPublished; return p.length ? JSON.parse(p[p.length - 1]) : null })()`)

await go('&session-day=1&health=android')
check('0. the app is up', (await until(() => ev(`!!document.querySelector('[data-testid="home-so-far"]')`), v => v === true, 120)) === true)
await wait(1500)
if (await ev(`!!(${btn('/^Not now$/')})`)) { await clickAt(btn('/^Not now$/')); await wait(500) }
await ev(`location.hash = '#/tab/exercise'`); await wait(2500)
await clickAt(`document.querySelector('[data-testid="hero-start"]')`); await wait(1500)

// The subject, chosen by the property: a loaded row whose card says it is his first time on the lift.
const rows = () => ev(`[...document.querySelectorAll('[data-today-exercises] [data-exercise-name]')].map(r => r.dataset.exerciseName)`)
let subject = null
for (const name of (await rows()) ?? []) {
  const sel = `[...document.querySelectorAll('[data-today-exercises] [data-exercise-name]')].find(r => r.dataset.exerciseName === ${JSON.stringify(name)})`
  if (!(await ev(`!!${sel}?.querySelector('[data-set-tick]')`))) { await clickAt(`${sel}?.querySelector('[role="button"]')`); await wait(900) }
  const text = await ev(`${sel}?.innerText ?? ''`)
  if (/First time on this lift|No sets logged for this exercise yet/.test(text) && await ev(`!!${sel}?.querySelector('[data-set-tick="open"][data-next-set="Set 2"]')`)) { subject = { name, sel, text }; break }
  await clickAt(`${sel}?.querySelector('[role="button"]')`); await wait(500)
}
console.log('\n  1. THE CARD')
check('1a. a loaded lift he has never done opens as his first time, saying to find the weight', !!subject && /find your weight/i.test(subject.text), subject?.text?.slice(0, 300))
const set1 = subject ? await ev(`${subject.sel}.querySelector('[data-set-tick="open"][data-next-set="Set 1"]')?.dataset.nextWeight ?? null`) : null
const set2 = subject ? await ev(`${subject.sel}.querySelector('[data-set-tick="open"][data-next-set="Set 2"]')?.dataset.nextWeight ?? null`) : null
check('1b. Set 1 carries the starting weight the note names', !!set1 && Number(set1) > 0 && (subject?.text ?? '').includes(`${Number(set1)}`), { set1, note: subject?.text?.slice(0, 200) })
check('1c. Set 2 is his to fill: no weight in its box yet', set2 === '', set2)
await shoot('first-session-card')

console.log('\n  2. A TICK ON THE WATCH FOR THAT ROW')
const sent = await until(lastSent, v => !!v?.exercises?.length, 40)
const onWatch = sent?.exercises?.find(x => x.name === subject?.name) ?? null
check('2a. the watch is sent the row, with a weight to show', !!onWatch && typeof onWatch.kg === 'number' && onWatch.kg > 0, onWatch)
const logsOf = () => ev(`(window.__fakeDb?.exercise_set_logs ?? []).filter(r => r.exercise_name === ${JSON.stringify(subject?.name ?? '')} && !r.is_warmup).map(r => ({ n: r.set_number, kg: r.weight_kg }))`)
const at = Date.now()
await ev(`(() => { window.__watchInbox = ${JSON.stringify([
  { id: 'fs1', type: 'set', date: sent?.date, exerciseId: onWatch?.id, name: onWatch?.name, setNumber: 1, at },
  { id: 'fs2', type: 'set', date: sent?.date, exerciseId: onWatch?.id, name: onWatch?.name, setNumber: 2, at: at + 1 },
])}; window.__watchWake && window.__watchWake() })()`)
const saved = await until(logsOf, v => Array.isArray(v) && v.length >= 2, 40)
check('2b. both sets from the watch are saved, Set 2 included (never a silent no-op)', Array.isArray(saved) && saved.some(r => r.n === 1) && saved.some(r => r.n === 2), saved)
check('2c. ...Set 2 at the weight the watch showed for the row', (saved ?? []).find(r => r.n === 2)?.kg === onWatch?.kg, { saved, shown: onWatch?.kg })
const waiting = await ev(`document.querySelector('[data-testid="watch-sets-waiting"]')?.innerText ?? ''`)
check('2d. ...and nothing is left saying it needs its weight typed', !/needs its weight typed/.test(waiting), waiting)
await shoot('first-session-card-watch')
await finish()
