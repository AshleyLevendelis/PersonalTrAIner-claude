// ---------------------------------------------------------------------------
// THE WEEKS AHEAD FOLLOW HIS LOG, ON THE WHOLE APP AT 390x844 (his ruling 17 Dec 2026, "Update automatically";
// reforecast.ts, ReforecastLine.tsx; W5, 19 Dec 2026). Boots App.tsx (app-boot.html) on a training day with today's main
// lift logged 10 kg over the plan at the top of its range and the session NOT finished (`reforecast-log`: the input
// only; what the plan does with it is the app's).
//
//   A. Nothing moves mid-session: no line, the saved weeks ahead untouched, before Start and after it.
//   B. Finish: one line naming the lift and its from → to; next week's saved and drawn weight is the new one, this
//      week's is not.
//   C. Undo: the weeks go back (saved and drawn), the line says so, and a new day reading the same log does not move
//      them again.
//   E. His first session of the lift, far under the plan: the same line brings next week down to it, and Undo puts it back.
//   D. A fresh run: Finish, then a plan change (a "Whole block" removal on Thursday), then Undo says there is nothing to
//      put back, and the weeks stay as they are.
// Every check runs every time with a null-safe subject. PORT 9611.
// ---------------------------------------------------------------------------
import { startDriver } from './driver-kit.mjs'

const d = await startDriver({ port: 9611, page: 'app-boot.html', name: 'reforecast-line', timeoutMs: 360_000 })
const { ev, check, until, wait, go, clickAt, shoot, finish } = d
const byText = re => `[...document.querySelectorAll('button')].find(b => ${re}.test((b.textContent || '').trim()))`
const lineText = () => ev(`document.querySelector('[data-testid="reforecast-text"]')?.textContent?.trim() ?? null`)
const hasUndo = () => ev(`!!document.querySelector('[data-testid="reforecast-undo"]')`)
/** The SAVED weight of the lift on its day in plan week N (the fake database's own row). */
const savedKg = (week, name, day) => ev(`(() => { const r = (window.__fakeDb?.mesocycle_weeks ?? []).find(x => x.week_number === ${week}); const dd = r?.days?.find(x => x.day === ${JSON.stringify(day)}); const e = dd?.exercises?.find(x => x.name === ${JSON.stringify(name)}); return e?.suggested_load_kg ?? null })()`)
/** The Full Program's drawn main-lift weight for a weekday, on the week it is showing ("~95kg"). */
const programKg = day => ev(`(() => { const t = document.body.innerText; const i = t.indexOf('\\n' + ${JSON.stringify(day)} + '\\n'); if (i < 0) return null; const m = t.slice(i, i + 200).match(/MAIN LIFT [^\\n]*· ~([\\d.]+)kg/); return m ? Number(m[1]) : null })()`)
const programWeek = () => ev(`(() => { const m = document.body.innerText.match(/\\nWeek (\\d+)\\n/); return m ? Number(m[1]) : null })()`)

const boot = async (log = '1') => {
  await go(`&session-day=1&reforecast-log=${log}&clear-storage=1`)
  const up = await until(() => ev(`!!document.querySelector('[data-testid="home-so-far"]')`), v => v === true, 120)
  await wait(2000)
  if (await ev(`!!(${byText('/^Not now$/')})`)) { await clickAt(byText('/^Not now$/')); await wait(500) }
  return up === true
}
const finishToday = async () => {
  await ev(`location.hash = '#/tab/exercise'`); await wait(2500)
  if (await ev(`!!document.querySelector('[data-testid="hero-start"]')`)) { await clickAt(`document.querySelector('[data-testid="hero-start"]')`); await wait(1500) }
  await ev('window.scrollTo(0, 0)'); await wait(250)
  const tapped = await clickAt(byText('/^Finish session$/')); await wait(900)
  if (await ev(`!!document.querySelector('[data-testid="finish-anyway"]')`)) { await clickAt(`document.querySelector('[data-testid="finish-anyway"]')`); await wait(2500) }
  // The summary closes the way a thumb does it: Escape is its own close.
  await ev(`document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }))`); await wait(1500)
  return tapped
}

// ---- A. Nothing moves mid-session ----------------------------------------------------------------------------------
check('A1. the whole app is up on a training day', await boot())
const lift = await ev('window.__reforecastLift')
check('A2. harness: today holds a loaded main lift logged 10 kg over the plan, with a week after it in this block', !!lift?.name && lift.nextWeekKg != null && lift.liftedKg > lift.printedKg, lift)
const NAME = lift?.name ?? 'NO-LIFT', DAY = lift?.day ?? 'NO-DAY', WEEK = lift?.weekNumber ?? -1
const nextBefore = await savedKg(WEEK + 1, NAME, DAY)
const thisBefore = await savedKg(WEEK, NAME, DAY)
await ev(`location.hash = '#/tab/exercise'`); await wait(3000)
check('A3. before Finish, Exercise shows no "weeks ahead" line', (await lineText()) === null, await lineText())
await clickAt(`document.querySelector('[data-testid="hero-start"]')`); await wait(2500)
check('A4. ...nor once the session is started and running', (await lineText()) === null && (await ev(`!!(${byText('/^Finish session$/')})`)) === true, await lineText())
check('A5. ...and next week\'s saved weight is still the printed one', nextBefore != null && (await savedKg(WEEK + 1, NAME, DAY)) === nextBefore, { nextBefore, now: await savedKg(WEEK + 1, NAME, DAY) })

// ---- B. Finish: the line, and the weeks ahead ----------------------------------------------------------------------
check('B1. Finish session is tapped and the session closes', await finishToday())
const said = await until(lineText, v => v != null, 40)
const m = said?.match(/^Your next weeks now follow what you lifted: (.+) ([\d.]+) → ([\d.]+) kg\.$/)
const toKg = m ? Number(m[3]) : null
check('B2. after Finish, one line names the lift and its from → to (from = next week\'s printed weight)', !!m && m[1] === NAME && Number(m[2]) === nextBefore && toKg > nextBefore, { said, NAME, nextBefore })
check('B3. ...with an Undo beside it', await hasUndo())
check('B4. ...in sight at the top of Exercise', await ev(`(() => { const r = document.querySelector('[data-testid="reforecast-line"]')?.getBoundingClientRect(); return !!r && r.top >= 0 && r.bottom <= innerHeight })()`))
check('B5. next week\'s SAVED weight is the line\'s new one', toKg != null && (await savedKg(WEEK + 1, NAME, DAY)) === toKg, { saved: await savedKg(WEEK + 1, NAME, DAY), toKg })
check('B6. ...and this week\'s saved weight did not move (a trained or running week is never re-priced)', thisBefore != null && (await savedKg(WEEK, NAME, DAY)) === thisBefore, { thisBefore, now: await savedKg(WEEK, NAME, DAY) })
await shoot('reforecast-line-after-finish')
await clickAt(byText('/^Program/')); await wait(2000)
const drawnThis = await programKg(DAY.slice(0, 3).toUpperCase())
await clickAt(`document.querySelector('button[aria-label="Next week"]')`); await wait(1500)
const shownWeek = await programWeek()
const drawnNext = await programKg(DAY.slice(0, 3).toUpperCase())
check('B7. the Full Program draws next week\'s new weight', shownWeek === WEEK + 1 && drawnNext === toKg, { shownWeek, drawnNext, toKg })
check('B8. ...and this week\'s drawn weight is not the new one', drawnThis != null && drawnThis !== toKg, { drawnThis, toKg })
await shoot('reforecast-line-program-next')

// ---- C. Undo, and the same log is not re-forecast -------------------------------------------------------------------
await ev(`location.hash = '#/tab/home'`); await wait(800)
await ev(`location.hash = '#/tab/exercise'`); await wait(2000)
check('C1. Undo is tapped', await clickAt(`document.querySelector('[data-testid="reforecast-undo"]')`))
const undone = await until(lineText, v => v !== said, 30)
check('C2. the line says it was put back', undone === 'Put back as it was. It moves again after your next logged session.', undone)
check('C3. ...and Undo is gone', !(await hasUndo()))
check('C4. next week\'s saved weight is the printed one again', (await until(() => savedKg(WEEK + 1, NAME, DAY), v => v === nextBefore, 20)) === nextBefore, { saved: await savedKg(WEEK + 1, NAME, DAY), nextBefore })
await shoot('reforecast-line-undone')
await clickAt(byText('/^Program/')); await wait(2000)
await clickAt(`document.querySelector('button[aria-label="Next week"]')`); await wait(1500)
check('C5. ...and the Full Program draws it', (await programWeek()) === WEEK + 1 && (await programKg(DAY.slice(0, 3).toUpperCase())) === nextBefore, { week: await programWeek(), drawn: await programKg(DAY.slice(0, 3).toUpperCase()) })
// The next morning (he comes back to the app) the sweep reads yesterday's finished session again: the same log, so
// nothing moves.
const tomorrow = await ev(`(() => { const t = window.__nextMorning('08:00'); document.dispatchEvent(new Event('visibilitychange')); window.dispatchEvent(new Event('focus')); return t })()`)
await ev(`location.hash = '#/tab/home'`); await wait(800)
await ev(`location.hash = '#/tab/exercise'`); await wait(4000)
const stripToday = await ev(`[...document.querySelectorAll('[data-exercise-strip] [data-strip-day]')].find(b => /^Today/i.test(b.innerText.trim()))?.innerText.replace(/\\s+/g, ' ').trim() ?? null`)
check('C6. harness: the app has moved on to the next day', !!tomorrow && new RegExp(`^Today ${Number(String(tomorrow).slice(8, 10))}\\b`, 'i').test(stripToday ?? ''), { tomorrow, stripToday })
check('C7. the next day reads the same log and does NOT move the weeks again', (await savedKg(WEEK + 1, NAME, DAY)) === nextBefore && !(await hasUndo()), { saved: await savedKg(WEEK + 1, NAME, DAY), line: await lineText() })

// ---- D. Undo after a plan change ------------------------------------------------------------------------------------
check('D1. a fresh run is up', await boot())
check('D2. ...Finish is tapped', await finishToday())
const said2 = await until(lineText, v => v != null, 40)
check('D3. ...and the line is there', !!said2 && said2 === said, { said2, said })
// A "Whole block" removal on Thursday: a plan change that reaches next week.
const thu = `[...document.querySelectorAll('[data-exercise-strip] [data-strip-day]')].find(b => /^(Today )?THU/i.test(b.innerText.trim()))`
await clickAt(thu); await wait(1500)
const menus = 'button[aria-label="Exercise options"]'
await clickAt(`[...document.querySelectorAll('${menus}')].pop()`); await wait(800)
await clickAt(`document.querySelector('[data-testid="peek-remove"]')`); await wait(1200)
if (await ev(`!!document.querySelector('[data-testid="reason-skip"]')`)) { await clickAt(`document.querySelector('[data-testid="reason-skip"]')`); await wait(900) }
if (await ev(`!!document.querySelector('[data-verb="drop"]')`)) { await clickAt(`document.querySelector('[data-verb="drop"]')`); await wait(900) }
const removed = await ev(`document.querySelector('[data-testid="remove-exercise-sheet"]')?.innerText?.match(/Take out (.+)\\?/)?.[1] ?? null`)
await clickAt(`document.querySelector('[data-scope="permanent"]')`); await wait(2500)
const nextThuNames = await ev(`(() => { const r = (window.__fakeDb?.mesocycle_weeks ?? []).find(x => x.week_number === ${WEEK + 1}); return r?.days?.find(x => x.day === 'Thursday')?.exercises?.map(e => e.name) ?? null })()`)
check('D4. harness: the removal reached next week\'s saved Thursday', !!removed && Array.isArray(nextThuNames) && !nextThuNames.includes(removed), { removed, nextThuNames })
check('D5. Undo is tapped', await clickAt(`document.querySelector('[data-testid="reforecast-undo"]')`))
const refused = await until(lineText, v => v !== said2, 30)
check('D6. Undo says there is nothing to put back', refused === 'Your plan has changed since, so there is nothing to put back.', refused)
check('D7. ...and the weeks stay as they are (the new weight kept, the removal kept)', (await savedKg(WEEK + 1, NAME, DAY)) === toKg && !(((await ev(`(window.__fakeDb?.mesocycle_weeks ?? []).find(x => x.week_number === ${WEEK + 1})?.days?.find(x => x.day === 'Thursday')?.exercises?.map(e => e.name) ?? []`)) ?? []).includes(removed)), { saved: await savedKg(WEEK + 1, NAME, DAY), toKg })
await shoot('reforecast-line-plan-changed')

// ---- E. A lift he is still finding comes down ------------------------------------------------------------------------
check('E1. a fresh run is up, the lift logged at about two thirds of the plan', await boot('light'))
const light = await ev('window.__reforecastLift')
check('E2. harness: his first session of it, well under the printed weight', !!light && light.liftedKg < light.printedKg * 0.75 && light.nextWeekKg > light.liftedKg * 1.2, light)
const wasNext = await savedKg(WEEK + 1, NAME, DAY)
check('E3. Finish is tapped', await finishToday())
const down = await until(lineText, v => v != null, 40), dm = down?.match(/^Your next weeks now follow what you lifted: (.+) ([\d.]+) → ([\d.]+) kg\.$/)
check('E4. one line says the lift comes down, from the printed weight to near what he lifted', !!dm && dm[1] === NAME && Number(dm[2]) === wasNext && Number(dm[3]) < wasNext * 0.85 && Number(dm[3]) >= light?.liftedKg, { down, wasNext, light })
check('E5. ...and next week is saved at it', (await savedKg(WEEK + 1, NAME, DAY)) === Number(dm?.[3]), await savedKg(WEEK + 1, NAME, DAY))
await shoot('reforecast-line-down')
await clickAt(`document.querySelector('[data-testid="reforecast-undo"]')`)
check('E6. Undo puts the printed weight back', (await until(() => savedKg(WEEK + 1, NAME, DAY), v => v === wasNext, 20)) === wasNext, await savedKg(WEEK + 1, NAME, DAY))

await finish('verify:reforecast-line PASSED')
