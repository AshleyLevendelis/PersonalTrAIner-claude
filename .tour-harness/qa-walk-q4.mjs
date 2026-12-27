// ---------------------------------------------------------------------------
// verify:qa-walk-q4 — QA WALKER Q4's SCREEN DEFECTS, ON THE WHOLE APP (app-boot.html, 390x844), 12 Dec 2026.
//   [1] "Know a recent hard set?": a 2,000 kg squat single was said back as "A squat of 1463.5 kg ..." (the plan's number).
//   [2] the set row's weight and reps boxes had no spoken name.
// INPUTS only: who he is (the persona), which day it is, what he types.
// ---------------------------------------------------------------------------
import { startDriver } from './driver-kit.mjs'

const { ev, check, wait, go, clickAt, until, finish, shoot } = await startDriver({ port: 9951, page: 'app-boot.html', name: 'qa-walk-q4', timeoutMs: 180_000 })

const setv = `(el, v) => { Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set.call(el, v); el.dispatchEvent(new Event('input', { bubbles: true })) }`
await go('&persona=older-novice&plan-today&clear-storage')
await until(() => ev(`!!document.querySelector('[data-testid="home-so-far"]')`), Boolean)
await ev(`window.__setToday('2026-09-17', '09:00'); document.dispatchEvent(new Event('visibilitychange')); window.dispatchEvent(new Event('focus')); location.hash = '#/tab/exercise'; 1`)
await until(() => ev(`[...document.querySelectorAll('button')].some(b => /^Start from these/.test(b.innerText))`), Boolean)

// [1] a 2,000 kg single.
await ev(`(() => { const set = ${setv}; const g = l => [...document.querySelectorAll('input')].find(i => i.getAttribute('aria-label') === l); set(g('Barbell back squat, weight in kg'), '2000'); set(g('Barbell back squat, reps'), '1'); return 1 })()`)
await clickAt(`[...document.querySelectorAll('button')].find(b => /^Start from these/.test(b.innerText))`)
const said = await until(() => ev(`(() => { const t = document.body.innerText; const i = t.indexOf('A squat'); return i < 0 ? null : t.slice(i, i + 160) })()`), Boolean)
await shoot('qa-walk-q4-first-lifts')
check('[1] the refusal names the 2000 kg for 1 rep he typed', /A squat set of 2000 kg for 1 rep is above/.test(said ?? ''), said)
check('[1] ...and not the plan number worked out from it', !/1463/.test(said ?? ''), said)

// [2] the boxes of a started session's row are named.
await clickAt(`[...document.querySelectorAll('button')].find(b => /^I don't know/.test(b.innerText))`)
await wait(600)
await clickAt(`[...document.querySelectorAll('button')].find(b => /^Start session/.test(b.innerText))`)
await wait(1000)
await clickAt(`document.querySelector('[data-exercise-name="Single-Arm Lat Pulldown"] [role=button]')`)
await wait(900)
const labels = await ev(`[...document.querySelectorAll('[data-exercise-name="Single-Arm Lat Pulldown"] input')].map(i => i.getAttribute('aria-label'))`)
check('[2] a working row\'s weight box is "<lift> set 1 weight in kg"', (labels ?? []).includes('Single-Arm Lat Pulldown set 1 weight in kg'), labels)
check('[2] ...and its reps box "<lift> set 1 reps"', (labels ?? []).includes('Single-Arm Lat Pulldown set 1 reps'), labels)
// Two boxes a set, however many sets the plan gives it (it was pinned to two sets until 27 Dec 2026).
const wanted = Array.from({ length: Math.max(2, (labels ?? []).length / 2) }, (_, i) => [`Single-Arm Lat Pulldown set ${i + 1} weight in kg`, `Single-Arm Lat Pulldown set ${i + 1} reps`]).flat()
check('[2] every box on the card is named, two a set', JSON.stringify(labels) === JSON.stringify(wanted), labels)

await finish('verify:qa-walk-q4: the first-session refusal and the set row speak in his terms')
