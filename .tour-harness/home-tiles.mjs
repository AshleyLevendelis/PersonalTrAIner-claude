// verify:home-tiles — HOME'S TILES OPEN WHAT THEY SHOW (tidy-up item 5, his ruling 4 Dec 2026, "Build as
// recommended"). The week cells, the Latest PR tile, the Tomorrow tile and the weeks-on-plan pill all looked tappable
// and did nothing (app map GAP-HOME-14 / -22). On the whole app (app-boot): a week cell opens THAT date on Exercise,
// the Tomorrow tile opens the day it names, the PR tile opens that lift's About sheet on History, and the pill opens
// what counts with one block per counted week. Nothing is logged by any of it.
import { boot } from './session-driver-lib.mjs'

const b = await boot({ debugPort: 9419, passed: 'Every Home tile opens what it shows.' })
const { ev, check, finish, q, until, wait, load, shoot, escape, beforeLoad } = b

// A lift that got heavier, so there is a personal best to open (input only: two logged sessions).
await beforeLoad(`window.__seedDb = (db, ctx) => {
  const day = n => { const d = new Date(ctx.today + 'T12:00:00'); d.setDate(d.getDate() + n); return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0') }
  const workout = (id, n, kg) => {
    db.workout_sessions.push({ id, profile_id: ctx.profileId, date: day(n), split_type: 'training', day: null, week_number: null, duration_minutes: 40, is_completed: true, moved_to_date: null, swapped_for_activity: null, started_at: day(n) + 'T12:00:00' })
    for (const s of [1, 2]) db.exercise_set_logs.push({ id: id + '-' + s, user_id: ctx.profileId, session_id: id, date: day(n), exercise_name: 'Goblet Squats', exercise_id: 'goblet-squats', set_number: s, weight_kg: kg, reps_completed: 10, is_warmup: false, completed_at: day(n) + 'T12:0' + s + ':00' })
  }
  workout('w-old', -9, 16)
  workout('w-new', -2, 20)
  window.__setsBefore = db.exercise_set_logs.length
}`)
const setsNow = () => ev(`(window.__fakeDb?.exercise_set_logs ?? []).length`)
const home = async () => { await ev(`window.location.hash = '#/tab/home'`); await until(`!!${q('[data-home-week]')}`, 10000); await wait(600) }
const selectedOnExercise = () => until(`(() => { if (!location.hash.includes('exercise')) return null; const s = document.querySelector('[data-strip-date][aria-current="date"]'); return s ? s.getAttribute('data-strip-date') : null })()`, 10000)

console.log('\nHOME\'S TILES\n')
await load('', { tab: 'home' })
await until(`!!${q('[data-home-week]')}`, 12000)
await wait(1500)
await shoot('home-tiles-1-home')

console.log('  1. A WEEK CELL OPENS THAT DATE ON EXERCISE')
const cells = await ev(`[...document.querySelectorAll('[data-home-week] button')].map(c => c.getAttribute('aria-label'))`)
check('1a. seven cells, each a button with its day spoken', cells?.length === 7 && cells.every(l => /^\w+day: /.test(l)), cells)
// Pick a cell that is not today (a different date is the case that proves the date travels).
const pick = await ev(`(() => { const all = [...document.querySelectorAll('[data-home-week] button')]; const i = all.findIndex(c => !c.hasAttribute('data-today')); return i })()`)
await ev(`document.querySelectorAll('[data-home-week] button')[${pick}].click()`)
const opened = await selectedOnExercise()
const pickedName = cells?.[pick]?.split(':')[0]
const openedName = opened ? new Date(opened + 'T12:00:00').toLocaleDateString('en-GB', { weekday: 'long' }) : null
check('1b. Exercise opens with THAT day selected, not today', !!opened && openedName === pickedName, { pickedName, opened, openedName })
await shoot('home-tiles-2-cell-opened')

console.log('\n  2. THE TOMORROW TILE OPENS THE DAY IT NAMES')
await home()
const tile = await ev(`(() => { const t = document.querySelector('[data-home-tomorrow]'); return t ? { tag: t.tagName, disabled: t.disabled, text: t.innerText } : null })()`)
check('2a. the tile is a button', tile?.tag === 'BUTTON', tile)
if (tile && !tile.disabled) {
  await ev(`document.querySelector('[data-home-tomorrow]').click()`)
  const o2 = await selectedOnExercise()
  // The Exercise strip starts today (his 15 Nov ruling), so its first day is today.
  const today = await ev(`document.querySelector('[data-strip-date]')?.getAttribute('data-strip-date')`)
  check('2b. ...and opens a day after today on Exercise', !!o2 && o2 > (today ?? ''), { o2, today, tile })
} else {
  check('2b. ...and opens a day after today on Exercise', false, { tile, why: 'the fixture names no day: it must, or this proves nothing' })
}

console.log('\n  3. THE LATEST PR OPENS THAT LIFT\'S HISTORY')
await home()
const pr = await ev(`document.querySelector('[data-home-latest-pr]')?.innerText ?? ''`)
check('3a. the fixture binds: there is a latest PR, on Goblet Squats', /Goblet|Squat/i.test(pr), pr)
await ev(`document.querySelector('[data-home-latest-pr]')?.click()`)
const about = await until(`(() => { const d = document.querySelector('[data-tour="about"]'); return d ? d.innerText : null })()`, 10000)
check('3b. the About sheet opens, titled with the lift', /Goblet Squats/.test(about ?? ''), (about ?? '').slice(0, 200))
const tab = await ev(`[...document.querySelectorAll('[data-tour="about"] [role="tab"]')].find(t => t.getAttribute('aria-selected') === 'true' || t.getAttribute('data-state') === 'active')?.textContent?.trim() ?? null`)
check('3c. ...on History', tab === 'History', tab)
await shoot('home-tiles-3-pr-history')
await escape()

console.log('\n  4. THE PILL SAYS WHAT COUNTS')
await home()
const pillLabel = await ev(`document.querySelector('[data-testid="home-consistency"]')?.innerText?.replace(/\\s+/g, ' ').trim() ?? null`)
const m = /^(\d+) of (\d+) weeks?$/.exec(pillLabel ?? '')
await ev(`document.querySelector('[data-testid="home-consistency"]')?.click()`)
const sheet = await until(`document.querySelector('[data-testid="weeks-on-plan-sheet"]')?.innerText ?? null`, 8000)
check('4a. a tap opens the sheet, with the rule in words', /three quarters of its sessions/.test(sheet ?? '') && /never resets/.test(sheet ?? ''), sheet)
const blocks = await ev(`[...document.querySelectorAll('[data-testid="weeks-on-plan-sheet"] [data-week-on]')].map(b => b.getAttribute('data-week-on'))`)
check('4b. one block per counted week, as many on plan as the pill says', !!m && blocks?.length === Number(m[2]) && blocks.filter(x => x === '1').length === Number(m[1]), { pillLabel, blocks })
await shoot('home-tiles-4-pill')
await escape()

check('5. nothing was logged by any of it', (await setsNow()) === (await ev('window.__setsBefore')), { now: await setsNow() })
await finish()
