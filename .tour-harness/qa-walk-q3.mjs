// ---------------------------------------------------------------------------
// verify:qa-walk-q3 — QA WALKER Q3's DEFECTS, ON THE WHOLE APP (app-boot.html, 390x844), 11 Dec 2026.
//
// Jo, the home beginner, the day after her plan began: a session logged with a 30-second Side Plank, then Session
// history and What happened for Friday.
//   [1] Session history said the plank as "30, 30, 30" (seconds with no unit).
//   [2] What happened Friday? said "Squat ... · 2026-09-18".
//   [3] Log food: three slices of pizza read "Log 3 slice".
//   [4] her own workout asked a Farmer's Walk for "reps".
//   [5] Ravi's rest day, the coach unreachable: "what should I do today?" left out the optional walk or swim.
//   [6] Change sets, reps or weight: + took a cable lift to 287.5 kg; only the save said it was over the kit's 100 kg.
// INPUTS only: who she is (the persona), which day it is, the sets she logs.
// ---------------------------------------------------------------------------
import { startDriver } from './driver-kit.mjs'

const { ev, send, check, wait, go, clickAt, until, finish, shoot } = await startDriver({ port: 9931, page: 'app-boot.html', name: 'qa-walk-q3', timeoutMs: 180_000 })

const HELPERS = `
  window.card = n => document.querySelector('[data-exercise-name="' + n + '"]')
  window.setv = (el, v) => { Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set.call(el, v); el.dispatchEvent(new Event('input', { bubbles: true })) }
  1`
await go('&persona=home-beginner&plan-today&clear-storage')
await until(() => ev(`!!document.querySelector('[data-testid="home-so-far"]')`), Boolean)
// The day is found by the property, not typed: the first of her training days whose session prescribes a lift in seconds (25 Dec
// 2026: her Thursday's hold moved to another day when the plan did).
await ev(`location.hash = '#/tab/exercise'; 1`)
let started = false
let onDay = '2026-09-17'
for (const date of ['2026-09-17', '2026-09-18', '2026-09-19', '2026-09-20', '2026-09-21', '2026-09-22', '2026-09-16']) {
  onDay = date
  await ev(`window.__setToday('${date}', '09:00'); document.dispatchEvent(new Event('visibilitychange')); window.dispatchEvent(new Event('focus')); 1`)
  await wait(1500)
  started = await until(() => ev(`[...document.querySelectorAll('button')].some(b => /^Start session/.test(b.innerText)) && [...document.querySelectorAll('[data-exercise-name]')].some(e => /\\d+-\\d+s\\b/.test(e.innerText))`), Boolean, 12)
  if (started) break
}
const DAY = d => new Date(`${d}T12:00:00Z`)
const words = d => `${['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'][DAY(d).getUTCDay()]} ${DAY(d).getUTCDate()} Sep`
const nextDay = new Date(DAY(onDay).getTime() + 86_400_000).toISOString().slice(0, 10)
await ev(HELPERS)
await clickAt(`[...document.querySelectorAll('button')].find(b => /^Start session/.test(b.innerText))`)
await wait(1000)

// The day's hold, found by the property (a lift prescribed in seconds), never by its name.
const hold = await ev(`[...document.querySelectorAll('[data-exercise-name]')].map(e => e.dataset.exerciseName).find(n => /\\d+-\\d+s\\b/.test(card(n).innerText))`)
// How many sets the card asks for is the plan's to choose (26 Dec 2026: this one went from three to two): read it, never type it.
const holdCard = await ev(`card(${JSON.stringify(hold)}).innerText`)
const holdSets = Number((holdCard ?? '').match(/(\d+)\s*[×x]\s*\d+-\d+s\b/)?.[1] ?? 0)
check('the case binds: today holds a lift prescribed in seconds, two sets or more', !!hold && holdSets >= 2, { hold, holdCard })
// Open it and tick its sets as they come (the boxes' own 30 s).
await clickAt(`card(${JSON.stringify(hold)}).querySelector('[role=button]')`)
await wait(800)
for (let k = 1; k <= Math.max(holdSets, 1); k++) {
  await ev(`(() => { const b = [...card(${JSON.stringify(hold)}).querySelectorAll('button')].find(b => b.getAttribute('aria-label') === 'Save set ${k}'); if (b) b.click(); return !!b })()`)
  await wait(900)
}
await clickAt(`[...document.querySelectorAll('button')].find(b => /More options/.test(b.getAttribute('aria-label') || ''))`)
await wait(600)
await clickAt(`[...document.querySelectorAll('[role=menuitem]')].find(b => /Session history/.test(b.innerText))`)
await until(() => ev(`[...document.querySelectorAll('[role=dialog] button')].some(b => b.innerText.includes('${words(onDay)}'))`), Boolean)
await clickAt(`[...document.querySelectorAll('[role=dialog] button')].find(b => b.innerText.includes('${words(onDay)}'))`)
const line = await until(() => ev(`(() => { const p = [...document.querySelectorAll('[role=dialog] p')].find(p => p.innerText.startsWith(${JSON.stringify(hold)})); return p ? p.innerText : null })()`), Boolean)
await shoot('qa-walk-q3-history')
check('[1] Session history says every set of the hold in seconds ("… × 30s, 30s")', (line ?? '').endsWith(`× ${Array(holdSets).fill('30s').join(', ')}`) && holdSets >= 2, { line, holdSets })
await ev(`document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true })); 1`)
await wait(600)

// [2] Tomorrow's What happened sheet names the date in words.
await clickAt(`[...document.querySelectorAll('button')].find(b => b.dataset.stripDate === '${nextDay}')`)
await wait(800)
await clickAt(`[...document.querySelectorAll('button')].find(b => /More options/.test(b.getAttribute('aria-label') || ''))`)
await wait(600)
await clickAt(`[...document.querySelectorAll('[role=menuitem]')].find(b => /What happened/.test(b.innerText))`)
const desc = await until(() => ev(`document.querySelector('[data-testid="what-happened-sheet"] p')?.innerText ?? null`), Boolean)
await shoot('qa-walk-q3-what-happened')
check(`[2] What happened tomorrow? names the day in words ("${words(nextDay)}")`, (desc ?? '').endsWith(`· ${words(nextDay)}`), desc)
check('...never as it is stored', !/\d{4}-\d{2}-\d{2}/.test(desc ?? ''), desc)


// [3] Nutrition's Log food: three slices of pizza. Typed as he types (a real keystroke).
await ev(`document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true })); location.hash = '#/tab/nutrition'; 1`)
await until(() => ev(`!!document.querySelector('[aria-label="Log food or a drink"]')`), Boolean)
await clickAt(`document.querySelector('[aria-label="Log food or a drink"]')`)
await until(() => ev(`!!document.querySelector('[role=dialog] input')`), Boolean)
const typeInto = async (sel, text) => { await ev(`(() => { const i = ${sel}; i.focus(); i.select && i.select(); return 1 })()`); await send('Input.insertText', { text }) }
await typeInto(`document.querySelector('[role=dialog] input')`, 'pizza')
await until(() => ev(`[...document.querySelectorAll('[role=dialog] button')].some(b => /^Pizza/.test(b.innerText))`), Boolean)
await clickAt(`[...document.querySelectorAll('[role=dialog] button')].find(b => /^Pizza/.test(b.innerText))`)
await until(() => ev(`!!document.querySelector('[role=dialog] input[aria-label="How much pizza"]')`), Boolean)
await typeInto(`document.querySelector('[role=dialog] input[aria-label="How much pizza"]')`, '3')
const logBtn = await until(() => ev(`[...document.querySelectorAll('[role=dialog] button')].map(b => b.innerText.trim()).find(t => /^Log 3/.test(t)) ?? null`), Boolean)
check('[3] the log button says "Log 3 slices"', /^Log 3 slices · /.test(logBtn ?? ''), logBtn)
await ev(`document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true })); 1`)
await wait(600)

// [4] Her own workout, a Farmer's Walk: the box asks for metres.
await ev(`location.hash = '#/tab/exercise'; 1`)
await until(() => ev(`[...document.querySelectorAll('button')].some(b => /^Start a (separate )?workout/.test(b.innerText))`), Boolean)
await clickAt(`[...document.querySelectorAll('button')].find(b => /^Start a (separate )?workout/.test(b.innerText))`)
await until(() => ev(`[...document.querySelectorAll('button')].some(b => /^Empty workout/.test(b.innerText))`), Boolean)
await clickAt(`[...document.querySelectorAll('button')].find(b => /^Empty workout/.test(b.innerText))`)
await until(() => ev(`!!document.querySelector('[role=dialog] input[placeholder^="Search"]')`), Boolean)
await typeInto(`document.querySelector('[role=dialog] input[placeholder^="Search"]')`, 'farmer')
await until(() => ev(`[...document.querySelectorAll('[role=dialog] button')].some(b => b.innerText.trim() === "Farmer's Walk")`), Boolean)
await clickAt(`[...document.querySelectorAll('[role=dialog] button')].find(b => b.innerText.trim() === "Farmer's Walk")`)
const box = await until(() => ev(`(() => { const i = document.querySelector('[data-name="Farmer\\'s Walk"] [data-testid="own-reps"]'); return i ? i.placeholder + '|' + i.getAttribute('aria-label') : null })()`), Boolean)
await shoot('qa-walk-q3-own-carry')
check('[4] the Farmer\'s Walk box asks for metres, never reps', box === "metres|Farmer's Walk set 1 metres", box)

// [5] Ravi (20-30 minutes) on his rest day; the harness has no coach, so the app answers.
await go('&persona=short&clear-storage')
await until(() => ev(`!!document.querySelector('[data-testid="home-so-far"]')`), Boolean)
const restLine = await ev(`document.body.innerText.match(/Rest day · optional cardio\\n([^\\n·]+)/)?.[1]?.split(' — ')[0]?.trim() ?? null`)
check('the case binds: today is a rest day with optional cardio on Home', !!restLine, restLine)
await ev(`location.hash = '#/tab/chat'; 1`)
await until(() => ev(`!!document.querySelector('textarea')`), Boolean)
await typeInto(`document.querySelector('textarea')`, 'what should I do today?')
await clickAt(`[...document.querySelectorAll('button')].find(b => /^Send/i.test(b.getAttribute('aria-label') || ''))`)
const answer = await until(() => ev(`(() => { const t = document.body.innerText; const i = t.lastIndexOf('Today is a rest day'); return i < 0 ? null : t.slice(i, t.indexOf('\\n', i)) })()`), Boolean)
check('[5] the answer names Home\'s optional cardio, as optional', !!restLine && (answer ?? '').includes(`optional ${restLine} (`) && /nothing is missed/.test(answer ?? ''), answer)

// [6] Sam's training day: a loaded lift's "Change sets, reps or weight", + held down.
await go('&session-day&clear-storage')
await until(() => ev(`!!document.querySelector('[data-testid="home-so-far"]')`), Boolean)
await ev(`location.hash = '#/tab/exercise'; 1`)
await until(() => ev(`document.querySelectorAll('[data-exercise-name]').length > 2`), Boolean)
await ev(HELPERS)
// The last row that shows a weight in kg (an accessory: the main lift's sheet works the same way).
const loaded = await ev(`[...document.querySelectorAll('[data-exercise-name]')].map(e => e.dataset.exerciseName).filter(n => /~\\d+(\\.\\d+)?\\s*kg/i.test(card(n).innerText)).pop() ?? null`)
check('the case binds: a loaded lift on today\'s card', !!loaded, loaded)
await clickAt(`card(${JSON.stringify(loaded)}).querySelector('button[aria-label="Exercise options"]')`)
await wait(600)
await clickAt(`[...document.querySelectorAll('[role=menuitem]')].find(b => /Change sets/.test(b.innerText))`)
await until(() => ev(`!!document.querySelector('[data-testid="dose-sheet"]')`), Boolean)
for (let i = 0; i < 200; i++) {
  const more = await ev(`(() => { const b = [...document.querySelectorAll('[data-testid="dose-sheet"] button')].find(b => b.getAttribute('aria-label') === 'More weight'); if (!b || b.disabled) return false; b.click(); return true })()`)
  if (!more) break
}
await wait(400)
const kgNow = await ev(`Number((document.querySelector('[data-testid="dose-sheet"]').innerText.match(/Weight\\n([\\d.]+)/) || [])[1])`)
const cap = await ev(`document.querySelector('[data-testid="dose-kg-cap"]')?.innerText ?? null`)
await shoot('qa-walk-q3-dose-cap')
check('[6] + stops at the kit\'s ceiling, well short of 500 kg', kgNow > 0 && kgNow <= 300 && await ev(`[...document.querySelectorAll('[data-testid="dose-sheet"] button')].find(b => b.getAttribute('aria-label') === 'More weight').disabled`), kgNow)
check('...and says so there, before any tap', /is the most your plan would ever give .* with your kit\.$/.test(cap ?? '') && Number(cap?.match(/^([\d.]+) kg/)?.[1]) >= kgNow, cap)

await finish('verify:qa-walk-q3: Session history, What happened, Log food and his own workout say what he would say')
