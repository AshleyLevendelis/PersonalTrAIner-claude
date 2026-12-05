// ---------------------------------------------------------------------------
// A PLAN THAT COULDN'T BE SAVED, ON THE EXERCISE TAB (AI testers, 4 Dec 2026). Setup's save was refused, so the plan
// lived in memory with no profile id; the Exercise tab drew seven "NaN" day numbers, "Invalid Date – Invalid Date" and
// a rest-day card on a training day. Now it says the plan isn't saved and offers the plan itself; and a saved plan
// still draws its strip (the same page without ?unsaved=1), so the notice cannot be shown to everyone.
// Screenshots: plan-not-saved-*.png beside this file.
// ---------------------------------------------------------------------------
import { boot } from './session-driver-lib.mjs'

const b = await boot({ debugPort: 9987, passed: 'An unsaved plan never prints NaN or Invalid Date on Exercise, at 390px.' })
const { ev, check, finish, until, wait, load, shoot, tapExpr } = b

const read = () => ev(`(() => ({
  text: document.body.innerText,
  notice: document.querySelector('[data-testid="plan-not-saved"]')?.innerText ?? null,
  program: !!document.querySelector('[data-testid="plan-not-saved-program"]'),
  strip: document.querySelectorAll('[data-exercise-strip] [data-strip-day]').length,
  range: document.querySelector('[data-testid="strip-range"]')?.textContent ?? null,
}))()`)

await load('dock=1&unsaved=1')
await until(`!!document.querySelector('[data-testid="plan-not-saved"]') || /NaN|Invalid Date/.test(document.body.innerText)`, 15000)
await wait(800)
const u = await read()
check('1. no "NaN" anywhere on the screen', !/\bNaN\b/.test(u.text), u.text.slice(0, 300))
check('2. no "Invalid Date" anywhere on the screen', !/Invalid Date/.test(u.text), u.text.slice(0, 300))
check('3. it says the plan isn\'t saved, and why the week can\'t be tracked', !!u.notice && /isn't saved yet/.test(u.notice) && /couldn't be saved/.test(u.notice), u.notice)
check('4. ...with the plan itself one tap away', u.program, u)
check('5. ...and no seven-day strip or rest-day card drawn from an empty date', u.strip === 0 && !/Rest day/i.test(u.text), { strip: u.strip })
await shoot('plan-not-saved-unsaved')
await tapExpr(`document.querySelector('[data-testid="plan-not-saved-program"]')`)
await until(`!!document.querySelector('[data-testid="program-view-toggle"]')`, 8000).catch(() => {})
await wait(600)
const prog = await ev(`({ open: !!document.querySelector('[data-testid="program-view-toggle"]'), text: document.body.innerText })`)
check('4b. "See the plan" opens the plan, with no NaN or Invalid Date in it', prog.open && !/\bNaN\b|Invalid Date/.test(prog.text), { open: prog.open, text: prog.text.slice(0, 200) })
await shoot('plan-not-saved-program')

await load('dock=1')
await until(`document.querySelectorAll('[data-exercise-strip] [data-strip-day]').length === 7`, 15000)
await wait(800)
const s = await read()
check('6. a saved plan still draws its strip and no notice', s.strip === 7 && s.notice === null, s)
check('7. ...and its dates read (no NaN, no Invalid Date)', !/\bNaN\b|Invalid Date/.test(s.text), s.text.slice(0, 300))
await shoot('plan-not-saved-saved')

finish()
