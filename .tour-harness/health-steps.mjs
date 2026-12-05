// verify:health-steps — STEPS FROM THE PHONE (20 Nov 2026, his "Start on the App Store version with step counting").
//
// The phone's health store is pretended (fake-health.ts, ?health=ios|android): no browser can read a real one. What
// this proves is the app's half: Profile offers the switch only in the phone app, asks the phone for steps and
// nothing else, says what it reads, handles a refusal and a missing Health Connect, and Home fills its ring from the
// phone's count, keeps a bigger number he typed, and names where the number came from. What it cannot prove is the
// phone's half: Apple's and Google's own permission sheets and real step counts. That needs a real phone.
//
// Every check runs every time with a null-safe subject. PORT 9977.
import { startDriver } from './driver-kit.mjs'

const d = await startDriver({ port: 9977, page: 'profile.html', name: 'health-steps', timeoutMs: 300_000 })
const { send, ev, check, wait, go, until, shoot, clickAt, finish } = d

const ROW = 'Steps'
const rowValue = () => ev(`document.querySelector('[data-profile-row=${JSON.stringify(ROW)}]')?.textContent ?? null`)
const sheet = () => ev(`document.querySelector('[data-profile-sheet="health"]')?.textContent ?? ''`)
const state = () => ev(`document.querySelector('[data-health-steps]')?.getAttribute('data-health-steps') ?? null`)
const calls = () => ev(`JSON.stringify(window.__healthCalls ?? null)`)
const openProfile = async query => {
  await go(query)
  await until(() => ev(`!!document.querySelector('[data-testid="open-profile"]')`), v => v === true, 120)
  await ev(`document.querySelector('[data-testid="open-profile"]')?.click()`)
  await until(() => ev(`!!document.querySelector('[data-profile-row="Schedule"]')`), v => v === true, 60)
  await wait(500)
}
const openSheet = async () => {
  await ev(`document.querySelector('[data-profile-row=${JSON.stringify(ROW)}]')?.click()`)
  await until(() => ev(`!!document.querySelector('[data-profile-sheet="health"]')`), v => v === true, 30)
  await wait(300)
}
const tap = async sel => { await ev(`document.querySelector('${sel}')?.click()`); await wait(700) }

console.log('\n  1. IN A BROWSER THERE IS NO SWITCH')
await openProfile('')
check('1a. no "Steps" row when the app is not the phone app', (await rowValue()) === null, await rowValue())

console.log('\n  2. ON AN IPHONE: OFFERED, ASKED FOR STEPS ONLY, THEN ON')
await openProfile('&health=ios')
check('2a. the row is there and says Off', /Off/.test((await rowValue()) ?? ''), await rowValue())
await openSheet()
check('2b. the sheet names Apple Health and says it reads steps only and writes nothing', /Apple Health/.test(await sheet()) && /steps only/.test(await sheet()) && /writes nothing/.test(await sheet()), await sheet())
check('2c. nothing was asked of the phone before the tap', (await calls()) === '[]', await calls())
await tap('[data-health-connect]')
const iosCalls = JSON.parse((await calls()) ?? '[]')
check('2d. the tap asked the phone for steps and nothing else', iosCalls.some(c => c && JSON.stringify(c.request) === '["steps"]') && !iosCalls.some(c => c && c.request && JSON.stringify(c.request) !== '["steps"]'), iosCalls)
check('2e. it is now on, and says where to look if the count stays at 0', (await state()) === 'on' && /Data Access/.test(await sheet()), await sheet())
await shoot('health-steps-2-ios-on')
check('2f. it is remembered on the phone', (await ev(`localStorage.getItem('fitplan_health_steps_connected')`)) === '1')
await ev(`document.querySelector('[data-profile-back]')?.click()`)
await until(() => ev(`!!document.querySelector('[data-profile-sheet]')`), v => v === false, 20)
check('2g. the row now reads "On · Apple Health"', /On · Apple Health/.test((await rowValue()) ?? ''), await rowValue())
await openSheet()
await tap('[data-health-off]')
check('2h. "Stop reading steps" turns it off and forgets it', (await state()) === 'off' && (await ev(`localStorage.getItem('fitplan_health_steps_connected')`)) === null)

console.log('\n  3. ANDROID: A REFUSAL, AND NO HEALTH CONNECT')
await ev(`localStorage.removeItem('fitplan_health_steps_connected')`)
await openProfile('&health=android&healthdenied=1')
await openSheet()
check('3a. on Android the sheet names Health Connect', /Health Connect/.test(await sheet()), await sheet())
await tap('[data-health-connect]')
check('3b. a refused permission says so and stays off', (await state()) === 'off' && /weren’t allowed/.test(await ev(`document.querySelector('[data-health-note]')?.textContent ?? ''`)), await ev(`document.querySelector('[data-health-note]')?.textContent ?? null`))
await openProfile('&health=android&healthmissing=1')
await openSheet()
await tap('[data-health-connect]')
check('3c. with no Health Connect it says where to get it, and stays off', (await state()) === 'off' && /Play Store/.test(await ev(`document.querySelector('[data-health-note]')?.textContent ?? ''`)), await ev(`document.querySelector('[data-health-note]')?.textContent ?? null`))
check('3d. ...and never asked for permission it could not use', !JSON.parse((await calls()) ?? '[]').some(c => c && c.request))

console.log('\n  4. HOME: THE RING FILLS FROM THE PHONE, A BIGGER TYPED NUMBER STANDS')
// The whole app, on the page that starts it the way the phone does.
await send('Page.navigate', { url: `${d.origin}/.tour-harness/app-boot.html?load=h1&health=ios&healthon=1&healthsteps=6400` })
await until(() => ev(`!!document.querySelector('[data-testid="home-so-far"]')`), v => v === true, 120)
await wait(2000)
const NOT_NOW = `[...document.querySelectorAll('button')].find(b => /^Not now$/.test(b.innerText.trim()))`
if (await ev(`!!(${NOT_NOW})`)) { await clickAt(NOT_NOW); await wait(600) }
const stepsRow = () => ev(`(() => { const r = (window.__fakeDb && window.__fakeDb.daily_steps) || []; const x = r[r.length - 1]; return x ? { steps: x.steps, source: x.source, n: r.length } : null })()`)
const sourceLine = () => ev(`document.querySelector('[data-home-steps-source]')?.textContent ?? null`)
const ringText = () => ev(`document.querySelector('[data-home-rings] > :nth-child(4)')?.textContent ?? document.querySelector('[data-home-rings]')?.lastElementChild?.textContent ?? null`)
await until(stepsRow, v => v != null, 40)
check('4a. opening Home saved the phone\'s 6,400 as the day\'s steps, marked as from Apple Health', JSON.stringify(await stepsRow()) === JSON.stringify({ steps: 6400, source: 'healthkit', n: 1 }), await stepsRow())
check('4b. the ring shows it, and says it came from Apple Health', /6[.,]?4/.test((await ringText()) ?? '') && (await sourceLine()) === 'From Apple Health', { ring: await ringText(), source: await sourceLine() })
await shoot('health-steps-4-home')
// He types a bigger number (the phone was left in a bag).
const RING = `document.querySelector('[data-home-rings] > :nth-child(4) button, [data-home-rings] > :nth-child(4)')`
await clickAt(RING); await wait(400)
check('4c. the open box says the higher of the two numbers is kept', /higher is kept/.test(await ev(`document.querySelector('[data-home-steps-health-note]')?.textContent ?? ''`)))
await ev(`(() => { const el = document.querySelector('[aria-label="Steps today"]'); Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set.call(el, '9000'); el.dispatchEvent(new Event('input', { bubbles: true })) })()`)
await clickAt(`[...document.querySelectorAll('button')].find(b => /^Log steps$/.test(b.innerText.trim()))`); await wait(800)
check('4d. his 9,000 is saved as his', JSON.stringify(await stepsRow()) === JSON.stringify({ steps: 9000, source: 'manual', n: 1 }), await stepsRow())
await ev(`document.dispatchEvent(new Event('visibilitychange'))`); await wait(800)
check('4e. coming back to the app with the phone still at 6,400 does NOT lower his 9,000', JSON.stringify(await stepsRow()) === JSON.stringify({ steps: 9000, source: 'manual', n: 1 }), await stepsRow())
check('4f. ...and a typed number names no source', (await sourceLine()) === null, await sourceLine())
await ev(`window.__healthSteps = 12000; document.dispatchEvent(new Event('visibilitychange'))`); await wait(800)
check('4g. once the phone passes it (12,000), the phone\'s count takes over', JSON.stringify(await stepsRow()) === JSON.stringify({ steps: 12000, source: 'healthkit', n: 1 }), await stepsRow())
const asked = JSON.parse((await calls()) ?? '[]').filter(c => c && c.steps)
check('4h. it asked the phone for today only: local midnight to now', asked.length >= 2 && asked.every(c => new Date(c.steps[0]).getHours() === 0 && new Date(c.steps[0]).getMinutes() === 0 && new Date(c.steps[1]) > new Date(c.steps[0])), asked.slice(0, 2))

console.log('\n  5. WITH IT SWITCHED OFF, HOME NEVER ASKS THE PHONE')
await send('Page.navigate', { url: `${d.origin}/.tour-harness/app-boot.html?load=h2&health=ios&healthsteps=6400` })
await ev(`localStorage.removeItem('fitplan_health_steps_connected')`)
await send('Page.navigate', { url: `${d.origin}/.tour-harness/app-boot.html?load=h3&health=ios&healthsteps=6400` })
await until(() => ev(`!!document.querySelector('[data-testid="home-so-far"]')`), v => v === true, 120)
await wait(2500)
check('5a. switched off: no step count read from the phone and none saved', !JSON.parse((await calls()) ?? '[]').some(c => c && c.steps) && (await stepsRow()) === null, { calls: await calls(), row: await stepsRow() })

console.log('\n  6. HEART RATE FROM THE WATCH (his ruling 24 Nov 2026, "1 + 2"): its own switch, read only')
await openProfile('&health=android')
// Its own row since 4 Dec 2026 (Phone & watch: "Heart rate & strap").
await ev(`document.querySelector('[data-profile-row="Heart rate & strap"]')?.click()`)
await until(() => ev(`!!document.querySelector('[data-profile-sheet="heart"]')`), v => v === true, 30)
await wait(300)
const sheetH = () => ev(`document.querySelector('[data-profile-sheet="heart"]')?.textContent ?? ''`)
const heartState = () => ev(`document.querySelector('[data-health-heart]')?.getAttribute('data-health-heart') ?? null`)
check('6a. the sheet has a heart rate switch, off, saying it reads heart rate only and writes nothing', (await heartState()) === 'off' && /heart rate only/.test(await sheetH()) && /writes nothing/.test(await sheetH()), await sheetH())
const before6 = JSON.parse((await calls()) ?? '[]').filter(c => c && c.request).length
await ev(`document.querySelector('[data-heart-connect]')?.click()`)
await until(() => heartState(), v => v === 'on', 30)
const heartCalls = JSON.parse((await calls()) ?? '[]').filter(c => c && c.request).slice(before6)
check('6b. the tap asked the phone for heart rate and resting heart rate, nothing else', heartCalls.length === 1 && JSON.stringify(heartCalls[0].request) === '["heartRate","restingHeartRate"]', heartCalls)
check('6c. it is on, remembered on the phone, and says what it shows', (await heartState()) === 'on' && (await ev(`localStorage.getItem('fitplan_health_heart_connected')`)) === '1' && /resting heart rate/.test(await sheetH()))
await shoot('health-heart-profile')

console.log('\n  7. HOME: THE RESTING HEART RATE, THIS WEEK AGAINST LAST')
await send('Page.navigate', { url: `${d.origin}/.tour-harness/app-boot.html?load=h4&health=android&hearton=1` })
await until(() => ev(`!!document.querySelector('[data-testid="home-so-far"]')`), v => v === true, 120)
await wait(2500)
await ev(`[...document.querySelectorAll('button')].find(b => /^Progress/.test((b.textContent || '').trim()))?.click()`)
const resting = await until(() => ev(`document.querySelector('[data-home-resting-hr]')?.textContent?.trim() ?? null`), v => !!v, 40)
check('7a. Progress shows "Resting heart rate 58 · 2 lower than last week"', resting === '♥ Resting heart rate 58 · 2 lower than last week', resting)
const saved = await ev(`(window.__fakeDb?.daily_resting_heart_rate ?? []).length`)
check('7b. the resting figures were saved, one a day', saved >= 7, saved)
await shoot('health-heart-home')
await send('Page.navigate', { url: `${d.origin}/.tour-harness/app-boot.html?load=h5&health=android` })
await ev(`localStorage.removeItem('fitplan_health_heart_connected')`)
await send('Page.navigate', { url: `${d.origin}/.tour-harness/app-boot.html?load=h6&health=android` })
await until(() => ev(`!!document.querySelector('[data-testid="home-so-far"]')`), v => v === true, 120)
await wait(2500)
check('7c. switched off: no heart rate read from the phone', !JSON.parse((await calls()) ?? '[]').some(c => c === 'resting' || (c && c.heart)), await calls())

console.log('\n  8. A REFUSED READ IS SAID (his report 4 Dec 2026, "the steps aren\'t picking up from my watch again")')
// The switch is on, and the phone has since taken the permission away (a reinstall, a Health Connect update).
await send('Page.navigate', { url: `${d.origin}/.tour-harness/app-boot.html?load=h7&health=android&healthon=1&healthrefused=1&healthsteps=6400` })
await until(() => ev(`!!document.querySelector('[data-testid="home-so-far"]')`), v => v === true, 120)
const problem = () => ev(`(() => { const el = document.querySelector('[data-home-steps-read-problem]'); return el ? { kind: el.getAttribute('data-home-steps-read-problem'), text: el.textContent } : null })()`)
await until(problem, v => v != null, 40)
check('8a. Home says Health Connect stopped sharing steps, and where to allow them again', (await problem())?.kind === 'denied' && /Health Connect stopped sharing your steps/.test((await problem())?.text ?? '') && /Profile, Phone & watch, Steps\./.test((await problem())?.text ?? ''), await problem())
const inView = await ev(`(() => { const r = document.querySelector('[data-home-steps-read-problem]')?.getBoundingClientRect(); return !!r && r.width > 0 && r.top >= 0 })()`)
check('8b. ...drawn under the rings, on screen', inView === true, inView)
check('8c. ...and remembered on the phone', (await ev(`localStorage.getItem('fitplan_health_steps_refused')`)) === '1')
await shoot('health-steps-8-home-refused')
await openProfile('&health=android')
await openSheet()
const refusedNote = () => ev(`document.querySelector('[data-health-refused]')?.textContent ?? null`)
check('8d. Profile, still On, says it stopped sharing and offers "Allow steps again"', (await state()) === 'on' && /stopped sharing your steps/.test((await refusedNote()) ?? '') && /Allow steps again/.test((await refusedNote()) ?? ''), await refusedNote())
check('8e. on Android it says where to look when the count stays at 0 (Samsung Health, Health Connect)', /Samsung Health/.test(await ev(`document.querySelector('[data-health-android-zero-hint]')?.textContent ?? ''`)))
await shoot('health-steps-8-profile-refused')
const before8 = JSON.parse((await calls()) ?? '[]').filter(c => c && c.request).length
await tap('[data-health-reallow]')
const after8 = JSON.parse((await calls()) ?? '[]').filter(c => c && c.request).slice(before8)
check('8f. the tap asks the phone for steps again, and the note goes', after8.length === 1 && JSON.stringify(after8[0].request) === '["steps"]' && (await refusedNote()) === null && (await ev(`localStorage.getItem('fitplan_health_steps_refused')`)) === null, { after8, note: await refusedNote() })
// Refused again on Home, then given back: the next read that works takes the line away.
await send('Page.navigate', { url: `${d.origin}/.tour-harness/app-boot.html?load=h8&health=android&healthon=1&healthrefused=1&healthsteps=6400` })
await until(() => ev(`!!document.querySelector('[data-testid="home-so-far"]')`), v => v === true, 120)
await until(problem, v => v != null, 40)
await ev(`window.__healthRefused = false; document.dispatchEvent(new Event('visibilitychange'))`)
await until(problem, v => v == null, 30)
check('8g. once the phone shares again, coming back to the app takes the line away and fills the ring', (await problem()) === null && (await ev(`localStorage.getItem('fitplan_health_steps_refused')`)) === null && /6[.,]?4/.test((await ringText()) ?? ''), { problem: await problem(), ring: await ringText() })

await finish('verify:health-steps passed: the phone switch, the permission asked, and Home filling its steps ring from the phone.')
