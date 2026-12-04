// verify:past-day-log — A WEIGH-IN OR STEPS FOR AN EARLIER DAY, AND A WRONG WEIGH-IN PUT RIGHT (tidy-up item 11, his
// ruling 4 Dec 2026, "Build as recommended"). Both could only be logged for today; a wrong weigh-in from yesterday or
// before was stuck, and today's could only be overwritten (app map GAP-HOME-01 / -12). On Home (real.html): the
// weigh-in and the steps box each offer the last seven days; a saved reading says so with an Undo; a past reading can
// be edited or deleted, with an Undo; the database holds exactly what the screen says, on the day it says.
import { startDriver } from './driver-kit.mjs'

const d = await startDriver({ port: 9421, page: 'real.html', name: 'past-day-log', timeoutMs: 200_000 })
const { ev, check, wait, go, until, shoot, finish } = d

const metrics = () => ev(`(window.__fakeDb?.daily_metrics ?? []).map(r => r.date + ':' + Number(r.weight_kg)).sort()`)
const stepsRows = () => ev(`(window.__fakeDb?.daily_steps ?? []).map(r => r.date + ':' + r.steps).sort()`)
const setInput = (sel, v) => ev(`(() => { const n = document.querySelector(${JSON.stringify(sel)}); if (!n) return false; n.focus(); Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set.call(n, ${JSON.stringify(String(v))}); n.dispatchEvent(new Event('input', { bubbles: true })); return true })()`)
const click = sel => ev(`(() => { const n = document.querySelector(${JSON.stringify(sel)}); if (!n || n.disabled) return false; n.click(); return true })()`)
const saveWeight = () => ev(`(() => { const b = [...document.querySelectorAll('[data-testid="weigh-in-card"] button')].find(x => (x.textContent || '').trim() === 'Save'); if (!b || b.disabled) return false; b.click(); return true })()`)
const text = sel => ev(`document.querySelector(${JSON.stringify(sel)})?.textContent?.trim() ?? null`)

await go('&run=1&anchor=1')
await until(() => ev(`(() => { const t = document.querySelector('[data-home-progress-toggle]'); if (t && t.getAttribute('aria-expanded') !== 'true') t.click(); return !!document.querySelector('[data-home-weight]') })()`), v => v === true, 120)
await ev(`(() => { const b = [...document.querySelectorAll('button, a')].find(x => (x.textContent || '').trim() === 'Skip'); if (b) b.click() })()`)
await wait(500)
await ev(`(() => { const b = document.querySelector('[data-home-weight] > button[aria-expanded]'); if (b && b.getAttribute('aria-expanded') !== 'true') b.click() })()`)
await until(() => ev(`!!document.querySelector('[data-testid="weigh-in-days"]')`), v => v === true, 30)
const days = await ev(`[...document.querySelectorAll('[data-testid="weigh-in-days"] [data-day]')].map(b => ({ d: b.getAttribute('data-day'), l: b.textContent.trim() }))`)
const today = days?.[0]?.d, yday = days?.[1]?.d, back3 = days?.[3]?.d

console.log('\n  1. A WEIGH-IN FOR YESTERDAY')
check('1a. seven days to choose from: Today, Yesterday, then the weekdays', days?.length === 7 && days[0].l === 'Today' && days[1].l === 'Yesterday' && /^[A-Z][a-z]{2}$/.test(days[2].l), days)
const before1 = await metrics()
check('1b. the fixture binds: nothing saved yesterday yet', !before1.some(m => m.startsWith(yday + ':')), before1)
await click(`[data-testid="weigh-in-days"] [data-day="${yday}"]`)
await wait(200)
check('1c. the box now says it is for yesterday', /yesterday/.test(await ev(`document.querySelector('[data-testid="weigh-in-card"] input')?.placeholder ?? ''`)))
await setInput('[data-testid="weigh-in-card"] input', 80.2)
await wait(200)
await saveWeight()
await until(() => text('[data-testid="weigh-in-undo-line"]'), v => !!v, 20)
const after1 = await metrics()
check('1d. saved on yesterday\'s date, and today untouched', after1.includes(`${yday}:80.2`) && after1.filter(m => m.startsWith(today + ':')).join() === before1.filter(m => m.startsWith(today + ':')).join(), { before1, after1 })
check('1e. a line says what was saved, with an Undo', /^Yesterday: 80\.2 kg saved\.Undo$/.test((await text('[data-testid="weigh-in-undo-line"]')) ?? ''), await text('[data-testid="weigh-in-undo-line"]'))
await shoot('past-day-1-weigh-in')
await click('[data-testid="weigh-in-undo"]')
await until(() => ev(`!document.querySelector('[data-testid="weigh-in-undo-line"]')`), v => v === true, 20)
check('1f. Undo takes it back off', !(await metrics()).some(m => m.startsWith(yday + ':')), await metrics())

console.log('\n  2. A WRONG READING FROM EARLIER IN THE WEEK, CHANGED, THEN DELETED')
await ev(`(() => { window.__fakeDb.daily_metrics.push({ profile_id: window.__fakeDb.daily_metrics[0]?.profile_id, date: ${JSON.stringify(back3)}, weight_kg: 88 }) })()`)
// Re-read: close and reopen the card.
await ev(`document.querySelector('[data-home-weight] > button[aria-expanded]')?.click()`); await wait(300)
await ev(`document.querySelector('[data-home-weight] > button[aria-expanded]')?.click()`)
const row = await until(() => ev(`!!document.querySelector('[data-weigh-in-row="${back3}"] [data-testid="weigh-in-edit"]')`), v => v === true, 20)
check('2a. the reading is listed with an Edit', row === true)
await click(`[data-weigh-in-row="${back3}"] [data-testid="weigh-in-edit"]`)
await wait(300)
check('2b. Edit puts its figure in the box, for its day, with Delete beside', (await ev(`document.querySelector('[data-testid="weigh-in-card"] input')?.value`)) === '88'
  && (await ev(`document.querySelector('[data-testid="weigh-in-days"] [aria-checked="true"]')?.getAttribute('data-day')`)) === back3 && !!(await text('[data-testid="weigh-in-delete"]')))
await setInput('[data-testid="weigh-in-card"] input', 81)
await wait(200)
await saveWeight()
await wait(900)
// A big change asks first, as on any day ("Ask, and hold the target").
if (await ev(`!!document.querySelector('[data-testid="weigh-in-yes"]')`)) { await click('[data-testid="weigh-in-yes"]'); await wait(900) }
check('2c. the reading is changed on its own day', (await metrics()).includes(`${back3}:81`) && !(await metrics()).includes(`${back3}:88`), await metrics())
check('2d. ...and the line says from what to what', /88 kg changed to 81 kg/.test((await text('[data-testid="weigh-in-undo-line"]')) ?? ''), await text('[data-testid="weigh-in-undo-line"]'))
await click(`[data-weigh-in-row="${back3}"] [data-testid="weigh-in-edit"]`)
await wait(300)
await click('[data-testid="weigh-in-delete"]')
await until(() => metrics(), v => !v.some(m => m.startsWith(back3 + ':')), 20)
check('2e. Delete takes the reading off', !(await metrics()).some(m => m.startsWith(back3 + ':')), await metrics())
check('2f. ...and says so, with an Undo', /weigh-in of 81 kg deleted\.Undo$/.test((await text('[data-testid="weigh-in-undo-line"]')) ?? ''), await text('[data-testid="weigh-in-undo-line"]'))
await shoot('past-day-2-deleted')
await click('[data-testid="weigh-in-undo"]')
await until(() => metrics(), v => v.includes(`${back3}:81`), 20)
check('2g. Undo puts exactly that reading back', (await metrics()).includes(`${back3}:81`), await metrics())

console.log('\n  3. STEPS FOR YESTERDAY')
await ev(`document.querySelector('[data-key-row="steps"]')?.click()`)
await until(() => ev(`!!document.querySelector('[data-testid="steps-days"]')`), v => v === true, 20)
const s0 = await stepsRows()
await click(`[data-testid="steps-days"] [data-day="${yday}"]`)
await wait(200)
await setInput('[data-home-steps-entry] input', 9000)
await wait(200)
await ev(`[...document.querySelectorAll('[data-home-steps-entry] button')].find(b => b.textContent.trim() === 'Log steps')?.click()`)
await until(() => text('[data-testid="steps-undo-line"]'), v => !!v, 20)
const s1 = await stepsRows()
check('3a. saved on yesterday\'s date, today\'s count untouched', s1.includes(`${yday}:9000`) && s1.filter(x => x.startsWith(today)).join() === s0.filter(x => x.startsWith(today)).join(), { s0, s1 })
check('3b. a line says so, with an Undo', /^Yesterday: 9,000 steps saved\.Undo$/.test((await text('[data-testid="steps-undo-line"]')) ?? ''), await text('[data-testid="steps-undo-line"]'))
await shoot('past-day-3-steps')
await click('[data-testid="steps-undo"]')
await until(() => stepsRows(), v => !v.some(x => x.startsWith(yday + ':')), 20)
check('3c. Undo takes it back off (nothing was there before, so nothing is)', !(await stepsRows()).some(x => x.startsWith(yday + ':')), await stepsRows())

await finish('verify:past-day-log passed: a weigh-in and steps for an earlier day, and a wrong weigh-in changed or deleted, each with an Undo.')
