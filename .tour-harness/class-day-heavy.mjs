// ---------------------------------------------------------------------------
// verify:class-day-heavy — HEAVY LEGS ON A HARD CLASS DAY, ON THE SCREEN (his ruling 20 Dec 2026, "Heavy on class days";
// Builder S1). The real Exercise tab and Full Program (real.html) with Muay Thai on Tuesday and Thursday (?muay=1, a
// hard class): the plan puts the heavy leg session on the class day, and that day's card and its program row say how to
// do both, "lift earlier in the day and go to class later". Contrasts, each on the same page: no sport (no line), and a
// day without a class (no line).
// WHAT THIS CANNOT SEE: App.tsx's own wiring (no harness page boots it for Exercise). PORT 9993.
// ---------------------------------------------------------------------------
import { startDriver } from './driver-kit.mjs'

const { ev, shoot, check, until, wait, go, clickAt, finish } = await startDriver({ port: 9993, page: 'real.html', name: 'class-day-heavy' })
const LINE = 'Muay Thai today too: lift earlier in the day and go to class later, so your legs are fresh for the bar.'
// ?classlift=1 lifts Monday, Tuesday, Thursday and Friday. The page publishes the next Monday and Tuesday after its anchor.
let n = 0
const note = () => ev(`(() => { const el = document.querySelector('[data-testid="class-day-lift-note"]'); if (!el) return null; const r = el.getBoundingClientRect(); return { text: el.textContent.trim(), w: Math.round(r.width), right: Math.round(r.right) } })()`)
const card = async flags => {
  await go(`&tour=off&n=${++n}${flags}`, '#/tab/exercise')
  await until(() => ev(`document.querySelectorAll('[data-exercise-name]').length`), v => v > 0, 80)
  await wait(900)
  return { note: await note(), names: await ev(`[...document.querySelectorAll('[data-exercise-name]')].map(e => e.getAttribute('data-exercise-name'))`) }
}

console.log('\nHEAVY LEGS ON A HARD CLASS DAY\n')
await go(`&tour=off&n=${++n}&classlift=1`, '#/tab/exercise')
const DAYS = await until(() => ev('window.__classLiftDays ?? null'), v => !!v?.tuesday, 80)
const TUESDAY = DAYS?.tuesday, MONDAY = DAYS?.monday
const tue = await card(`&muay=1&classlift=1&today=${TUESDAY}`)
await shoot('class-day-heavy-today')
check('1. Tuesday with Muay Thai that evening: today\'s card says lift earlier, class later', tue.note?.text === LINE, tue)
check('2. ...drawn on the screen, inside 390px', !!tue.note && tue.note.w > 0 && tue.note.right <= 390, tue.note)
const plain = await card(`&classlift=1&today=${TUESDAY}`)
check('3. the same Tuesday with no sport: no line', plain.note === null, plain)
const wed = await card(`&muay=1&classlift=1&today=${MONDAY}`)
check('4. Monday (a lifting day with no class): no line', wed.note === null && wed.names.length > 0, wed)

// THE PROGRAM VIEW: the class day's row carries the same line; a day without a class does not.
await go(`&tour=off&n=${++n}&muay=1&classlift=1&today=${TUESDAY}`, '#/exercise/program')
await until(() => ev(`document.querySelectorAll('[data-program-day]').length`), v => v === 7, 80)
await wait(800)
// Today's row opens on its own (the list keeps one day open), so a tap there would shut it: tap only a closed row.
const open = async day => {
  const isOpen = await ev(`document.querySelector('[data-program-day="${day}"]')?.getAttribute('aria-expanded') === 'true'`)
  if (!isOpen) await clickAt(`document.querySelector('[data-program-day="${day}"]')`)
  await until(() => ev(`!!document.querySelector('[data-program-day-body]')`), v => v === true, 30)
  await wait(400)
  return note()
}
const progTue = await open('Tuesday')
await shoot('class-day-heavy-program')
check('5. the Full Program: Tuesday\'s row carries the line', progTue?.text === LINE, progTue)
const progFri = await open('Friday')
check('6. ...Friday\'s row (a lifting day, no class) does not', progFri === null, progFri)
await finish()
