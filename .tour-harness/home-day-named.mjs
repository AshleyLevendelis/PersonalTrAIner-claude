// ---------------------------------------------------------------------------
// HOME SAYS WHAT TODAY IS (2 Nov 2026, the UX pass, item 5 "the coach knows where you are"; whole-app test §4).
// The test found Home calling a day the plan names "Active Recovery + Cardio" a plain "Rest day", offering
// "Adjust today" on a day with no session to adjust, a weight change printed as a bare "-0.4", and Profile showing
// 79.55 kg where Home showed 79.5. The whole app (app-boot.html), each case set up by an INPUT only:
//   1. the default page: today (Wednesday) is the plan's "Rest day · optional cardio" (named "Active Recovery + Cardio" until 14 Nov 2026).
//   2. ?no-cardio: she avoids cardio, so today is a plain rest day with no plan entry.
//   3. ?weigh=79.55: yesterday's weigh-in has two decimals.
// PORT 9563.
// ---------------------------------------------------------------------------
import { startDriver } from './driver-kit.mjs'

const d = await startDriver({ port: 9563, page: 'app-boot.html', name: 'home-day-named' })
const { ev, check, until, wait, go, clickAt, shoot, finish } = d
const named = re => `[...document.querySelectorAll('button,[role=menuitem]')].find(b => ${re}.test((b.getAttribute('aria-label') || '').trim()) || ${re}.test(b.textContent.trim()))`
const hero = () => ev(`(() => { const h = document.querySelector('[data-home-hero]'); if (!h) return null; const t = h.querySelector('[data-home-title]'); return { status: h.getAttribute('data-home-hero'), title: t?.textContent.trim() ?? null, sub: t?.nextElementSibling?.textContent.trim() ?? null } })()`)
// The note on screen and its key, and whether "What changed?" is under it: offered only under a note about something
// that moved (device test, 29 Nov 2026, W13: it sat under "No meals logged yet").
const noteNow = () => ev(`(() => { const n = document.querySelector('[data-home-note]'); return n ? { key: n.getAttribute('data-tip-key'), text: n.innerText, changed: [...n.querySelectorAll('button')].some(b => b.textContent.trim() === 'What changed?') } : null })()`)
const CHANGE_KEYS = ['lift_progress', 'weight_trend', 'protein_streak']
const chips = () => ev(`[...document.querySelectorAll('[data-home-page] button')].map(b => b.textContent.trim()).filter(t => t === 'What changed?' || t === 'Adjust today')`)
const up = async query => {
  // A FRESH PHONE EACH TIME: the app keeps a copy of the last plan on the phone and draws it first (boot-cache), so a
  // page loaded after another would show the previous page's plan. The fixture re-stamps whose phone this is.
  await ev(`(() => { try { localStorage.clear(); sessionStorage.clear() } catch {} })()`)
  await go(query)
  const ok = (await until(() => ev(`!!document.querySelector('[data-testid="home-so-far"]') && !!document.querySelector('[data-home-hero] [data-home-title]')`), v => v === true, 120)) === true
  await wait(1500)
  if (await ev(`!!(${named('/^Not now$/')})`)) { await clickAt(named('/^Not now$/')); await wait(500) }
  return ok
}

// --- 1. Active recovery -------------------------------------------------------------------------------------------
check('1a. the app is up, today active recovery', await up(''))
const ar = await hero()
check('1b. today is a rest status on Home (no lifting; the case binds)', ar?.status === 'rest', ar)
check('1c. ...and is named as the plan names it, saying it is optional', ar?.title === 'Rest day · optional cardio', ar)
check('1d. ...with its cardio in the plan\'s words underneath', /Active Recovery Walk or Light Swim/.test(ar?.sub ?? '') && /\d+ min/.test(ar?.sub ?? ''), ar?.sub)
const arChips = await chips()
const arNote = await noteNow()
check('1e. the coach note is on screen, so the next check binds', !!arNote, arNote)
check('1e2. ..."What changed?" is under it only when the note is about something that moved (W13)', !!arNote && arNote.changed === CHANGE_KEYS.includes(arNote.key), arNote)
// RE-ANCHORED 22 Dec 2026: "Adjust today" is about the session, so it sits under a note about training and never under
// one about food or water (verify:everyday-screens G1 reads the water note's own chip).
const aboutFood = arNote?.key === 'water_pace' || /\bmeals?\b|\bwater\b|protein|kcal/i.test(arNote?.text ?? '')
check('1f. ...and "Adjust today" is under it only when the note is about training', !!arNote && arChips.includes('Adjust today') === !aboutFood, { arNote, arChips })
await shoot('home-day-named-recovery')

// --- 2. A plain rest day ------------------------------------------------------------------------------------------
check('2a. the app is up, a plain rest day', await up('&no-cardio=1'))
const rest = await hero()
check('2b. the plain rest day is still called "Rest day"', rest?.status === 'rest' && rest?.title === 'Rest day' && rest?.sub === 'Recovery is part of the program', rest)
const restChips = await chips()
const restNote = await noteNow()
check('2c. the coach note is on screen', !!restNote, restNote)
check('2c2. ..."What changed?" only under a note about something that moved (W13)', !!restNote && restNote.changed === CHANGE_KEYS.includes(restNote.key), restNote)
check('2d. ...and offers no "Adjust today": nothing to adjust', !restChips.includes('Adjust today'), restChips)
await shoot('home-day-named-rest')

// --- 2e. Easy cardio that is part of the plan (2 Jan 2027: a fat-loss week made off the session sheets; verify:rest-day-in-plan has Exercise's half) ---
check('2e. the app is up, a fat-loss rest day off the sheets', await up('&goal=fat_loss&sheet=1'))
const planned = await hero()
check('2e2. Home names it by its cardio, with the minutes, and never as optional', planned?.title === 'Easy cardio' && /\d+ min/.test(planned?.sub ?? '') && !/optional/i.test(`${planned?.title} ${planned?.sub}`), planned)
await shoot('home-day-named-in-plan')

// --- 3. The weight, on Home and on Profile ------------------------------------------------------------------------
check('3a. the app is up, weighed 79.55 yesterday', await up('&weigh=79.55'))
await clickAt(`document.querySelector('[data-home-progress-toggle]')`); await wait(700)
const delta = await ev(`(() => { const u = document.querySelector('[data-testid="home-weight-delta-unit"]'); if (!u) return null; const r = u.getBoundingClientRect(); const cs = getComputedStyle(u); return { line: u.parentElement.textContent.replace(/since you started/, '').trim(), shown: r.width > 0 && r.height > 0 && cs.visibility !== 'hidden' && !u.closest('.sr-only') } })()`)
check('3b. the weight change carries its unit, on screen (not only for a screen reader)', delta?.shown === true && /^[+−-]?\d+\.\d kg$/.test(delta?.line ?? ''), delta)
const homeKg = await ev(`(document.querySelector('[data-home-progress-toggle]')?.textContent.match(/(\\d+\\.\\d) kg/) || [])[1] ?? null`)
check('3c. Home shows the weigh-in to one decimal', homeKg === '79.5' || homeKg === '79.6', homeKg)
await shoot('home-day-named-weight')
await clickAt(named('/Profile and settings/')); await wait(600)
await clickAt(named('/^Profile$/')); await wait(1500)
const rowKg = await ev(`(([...document.querySelectorAll('[data-profile-page] button')].find(b => b.textContent.trim().startsWith('Height & weight'))?.textContent ?? '').match(/(\\d+(?:\\.\\d+)?) kg/) || [])[1] ?? null`)
check('3d. Profile\'s row shows the same weight Home does, to one decimal', rowKg === homeKg, { rowKg, homeKg })
await clickAt(`[...document.querySelectorAll('[data-profile-page] button')].find(b => b.textContent.trim().startsWith('Height & weight'))`); await wait(900)
const profKg = await ev(`document.querySelector('[data-testid="profile-current-weight"]')?.textContent.trim() ?? null`)
check('3e. ...and so does "Current weight" inside it', profKg === `${homeKg} kg`, { profKg, homeKg })
await shoot('home-day-named-profile')

// W13 BOTH WAYS: with four months of weigh-ins a weight-trend note exists, so a note that IS about a change is on
// the walk too. Every note in the rotation, read one by one (the pager's own dots).
await up('&weigh-history=1')
const walked = []
const tipCount = await ev(`Number((/ of (\\d+)/.exec([...document.querySelectorAll('[data-home-note] [aria-label^="Tip "]')][0]?.getAttribute('aria-label') ?? '') || [])[1] ?? 1)`)
for (let k = 0; k < tipCount && k < 10; k++) {
  walked.push(await noteNow())
  await ev(`(() => { const b = [...document.querySelectorAll('[data-home-note] [aria-label^="Tip "]')].pop(); b?.click() })()`)
  await wait(700)
}
check('4a. a note about something that moved is in the rotation (weight trend), so the rule is tested both ways', walked.some(n => n && CHANGE_KEYS.includes(n.key)), walked)
check('4b. ..."What changed?" is under exactly the notes about something that moved (W13)', walked.length > 1 && walked.every(n => n && n.changed === CHANGE_KEYS.includes(n.key)), walked)

await finish('verify:home-day-named PASSED')
