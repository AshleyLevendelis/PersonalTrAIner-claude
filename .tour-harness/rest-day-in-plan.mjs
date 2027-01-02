// ---------------------------------------------------------------------------
// verify:rest-day-in-plan (2 Jan 2027; docs/plans/session-blueprints/blueprints.md (t)). A fat-loss week off the session sheets holds its easy cardio as PART OF THE PLAN (the lead's decision).
// On a phone: the rest day's card is that session, with Start and the one tap, and no word of "optional"; logged, it reads back; skipped, yesterday is a day off and not a missed workout;
// the program says it plainly. Home's half: verify:home-day-named 2e. Set up by an INPUT only (the goal, and a plan made off the sheets). PORT 9641.
// ---------------------------------------------------------------------------
import { startDriver } from './driver-kit.mjs'

const d = await startDriver({ port: 9641, page: 'real.html', name: 'rest-day-in-plan' })
const { ev, check, until, wait, go, clickAt, shoot, finish } = d
const load = async (q) => { await ev(`(() => { try { localStorage.clear(); sessionStorage.clear() } catch {} })()`); await go(q, '#/tab/exercise'); await wait(3500) }
const shift = (iso, n) => { const x = new Date(`${iso}T12:00:00`); x.setDate(x.getDate() + n); return `${x.getFullYear()}-${String(x.getMonth() + 1).padStart(2, '0')}-${String(x.getDate()).padStart(2, '0')}` }
const INPUT = '&tour=off&fatloss=1&sheet=1'
const card = () => ev(`(() => {
  const title = document.querySelector('[data-testid="activity-day-title"]')
  let box = title; while (box && !box.querySelector('[data-testid="cardio-planned"]')) box = box.parentElement
  const q = s => box?.querySelector(s), t = s => (q(s)?.innerText ?? '').replace(/\\s+/g, ' ').trim()
  return { found: !!box, title: (title?.innerText ?? '').trim(), banner: !!q('[data-testid="optional-banner"]'), time: t('[data-testid="planned-stat-time"]'), effort: t('[data-testid="planned-stat-effort"]'), reason: t('[data-testid="planned-reason"]'),
    start: box ? [...box.querySelectorAll('button')].filter(b => /^Start/.test(b.textContent.trim())).length : 0, saves: box ? box.querySelectorAll('[data-testid="cardio-save"]').length : 0, readback: t('[data-testid="cardio-readback"]'), all: (box?.innerText ?? '').replace(/\\s+/g, ' ') }
})()`)
const NOT_TOLD = /optional|if you feel like|skip it/i

console.log('\n1. The rest day, on Exercise')
await load(INPUT)
const on = await ev('window.__suggestedCardioDay ?? null')
check('1a. this week holds a day off the weights with easy cardio on it', !!on?.date, on)
await load(`${INPUT}&today=${on?.date ?? ''}`)
const c = await until(card, x => x?.found)
check('1b. the day\'s card is that session: its name, its minutes and its effort', c.found && c.title.length > 3 && /\b(20|25|30|35|40)\b/.test(c.time) && /Easy/.test(c.effort), c)
check('1c. no "Optional" banner, and not a word of it anywhere on the card', c.found && !c.banner && !NOT_TOLD.test(c.all), c.all.slice(0, 300))
check('1d. one Start and one tick', c.start === 1 && c.saves === 1, c)
await ev('window.scrollTo(0, 0)'); await shoot('rest-day-in-plan-card')
await clickAt(`document.querySelector('[data-testid="cardio-planned"] [data-testid="cardio-save"]')`); await wait(1200)
const after = await card()
const rows = await ev(`(window.__fakeDb?.cardio_logs ?? []).map(r => ({ date: r.date, activity: r.activity_name, minutes: r.duration_minutes }))`)
check('1e. one tap logs it to today, and it reads back', /\d+ min · Easy/.test(after.readback) && (rows ?? []).some(r => r.date === on?.date && r.activity === on?.activity), { after: after.readback, rows })
await ev('window.scrollTo(0, 0)'); await shoot('rest-day-in-plan-logged')

console.log('\n2. Skipped')
await load(`${INPUT}&today=${shift(on?.date ?? '2026-09-16', 1)}&n=past`)
const strip = await ev(`(() => { const c = [...document.querySelectorAll('[data-strip-date]')].map(e => ({ date: e.getAttribute('data-strip-date'), said: (e.getAttribute('aria-label') || '') + ' ' + e.innerText.replace(/\\s+/g, ' ') })); return c })()`)
await clickAt(`document.querySelector('[data-testid="strip-prev"]')`); await wait(700)
const back = await ev(`(() => { const e = document.querySelector('[data-strip-date="${on?.date}"]'); return e ? (e.getAttribute('aria-label') || '') + ' ' + e.innerText.replace(/\\s+/g, ' ') : null })()`)
check('2a. the day after, it was not a missed workout', !!back && !/miss/i.test(back), { back, strip: strip?.length })
const page = await ev(`document.body.innerText.replace(/\\s+/g, ' ')`)
check('2b. ...and nothing on the page says it was missed', !new RegExp(`missed[^.]{0,60}(${(on?.activity ?? '###').split(' ')[0]}|cardio)`, 'i').test(page ?? ''), (page ?? '').slice(0, 200))
await ev('window.scrollTo(0, 0)'); await shoot('rest-day-in-plan-skipped')
await finish('The rest-day cardio of a fat-loss week is part of the plan on Exercise.')
