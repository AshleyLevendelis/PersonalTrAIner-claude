// verify:profile-tidy — PROFILE, REGROUPED AND RENAMED, AND THE WATCH APP EXPLAINED (his ruling 4 Dec 2026, "Build as
// recommended", the tidy-up's items 1, 3 and 4; docs/design/tidy/proposal.md).
//
// On the real ProfileScreen (profile.html): every row opens a sheet whose title is the row's own name; the groups are
// the seven he approved; "Steps from your phone" is four rows in the phone app and one "Needs the phone app" row on
// the website; the Watch app sheet carries the four install steps; Start a new plan is a plain button with its line,
// and only Delete everything is red.
import { startDriver } from './driver-kit.mjs'

const d = await startDriver({ port: 9417, page: 'profile.html', name: 'profile-tidy', timeoutMs: 200_000 })
const { ev, check, wait, go, until, shoot, finish } = d

const open = async query => {
  await go(query)
  await until(() => ev(`!!document.querySelector('[data-testid="open-profile"]')`), v => v === true, 120)
  await ev(`document.querySelector('[data-testid="open-profile"]')?.click()`)
  await until(() => ev(`!!document.querySelector('[data-profile-row="Schedule"]')`), v => v === true, 60)
  await wait(500)
}
const groups = () => ev(`JSON.stringify([...document.querySelectorAll('[data-profile-group]')].map(g => g.getAttribute('data-profile-group')))`).then(JSON.parse)
const rowsIn = g => ev(`JSON.stringify([...(document.querySelector('[data-profile-group=${JSON.stringify(g)}]')?.querySelectorAll('[data-profile-row]') ?? [])].map(r => r.getAttribute('data-profile-row')))`).then(JSON.parse)
const back = async () => { await ev(`document.querySelector('[data-profile-sheet]') && document.querySelector('[data-profile-back]')?.click()`); await wait(300) }
/** Opens a row and reads the sheet's title. */
const titleOf = async label => {
  await ev(`document.querySelector('[data-profile-row=${JSON.stringify(label)}]')?.click()`)
  const t = await until(() => ev(`document.querySelector('[data-profile-sheet] h2')?.textContent ?? null`), v => !!v, 20)
  return t
}

console.log('\n  1. ON THE WEBSITE')
await open('')
const g1 = await groups()
check('1a. the seven groups, in order', JSON.stringify(g1) === JSON.stringify(['Account', 'Body & goals', 'Training', 'Food', 'Your Personal TrAIner', 'Phone & watch', 'App']), g1)
check('1b. Phone & watch is one row, saying it needs the phone app', JSON.stringify(await rowsIn('Phone & watch')) === '["Phone & watch"]'
  && /Needs the phone app/.test(await ev(`document.querySelector('[data-profile-row="Phone & watch"]')?.textContent ?? ''`)))
await shoot('profile-tidy-1-top')
const mismatches = []
let opened = 0
for (const g of g1) {
  for (const label of await rowsIn(g)) {
    if (label === 'Email & sign-in' || label === 'Replay the tour') continue
    const t = await titleOf(label)
    opened++
    if (t !== label) mismatches.push([label, t])
    await back()
  }
}
check('1c. every row opens a sheet titled with its own name', opened >= 18 && mismatches.length === 0, { opened, mismatches })
await titleOf('Phone & watch')
check('1d. ...the website sheet says what the phone app adds and that the watch app is Wear OS', /need the phone app/.test(await ev(`document.querySelector('[data-testid="phone-app-needed"]')?.textContent ?? ''`))
  && /Wear OS/.test(await ev(`document.querySelector('[data-testid="phone-app-needed"]')?.textContent ?? ''`)))
await shoot('profile-tidy-2-web-phone')
await back()
await titleOf('Chat replies')
check('1e. Chat replies has no "Tone" heading', !/^Tone$/m.test(await ev(`[...document.querySelectorAll('[data-profile-sheet] h3')].map(h => h.textContent).join('\\n')`)))
await back()
await titleOf('Daily activity')
check('1f. Daily activity holds the activity level and the steps goal', /Activity level/.test(await ev(`document.querySelector('[data-profile-sheet]')?.textContent ?? ''`)) && /Daily steps/.test(await ev(`document.querySelector('[data-profile-sheet]')?.textContent ?? ''`)))
await back()
await titleOf('Style & recovery')
check('1g. ...and Style & recovery no longer does', !/Daily steps/.test(await ev(`document.querySelector('[data-profile-sheet]')?.textContent ?? ''`)))
await back()

console.log('\n  2. THE BOTTOM: START A NEW PLAN IS NOT DRAWN AS DANGEROUS')
await ev(`document.querySelector('[data-testid="profile-new-plan"]')?.scrollIntoView({ block: 'center' })`)
await wait(300)
const np = await ev(`(() => { const b = document.querySelector('[data-testid="profile-new-plan"]'); if (!b) return null; const cs = getComputedStyle(b); return { color: cs.color, border: cs.borderColor, h: b.getBoundingClientRect().height, line: b.parentElement?.textContent ?? '' } })()`)
const del = await ev(`(() => { const b = [...document.querySelectorAll('button')].find(x => x.textContent.trim() === 'Delete everything'); return b ? getComputedStyle(b).color : null })()`)
check('2a. Start a new plan is 44px, with its honest line', np && np.h >= 44 && /stay saved but can't be opened/.test(np.line), np)
check('2b. ...and not in Delete everything\'s red', np && del && np.color !== del, { np: np?.color, del })
await shoot('profile-tidy-3-bottom')

console.log('\n  3. IN THE ANDROID PHONE APP')
await open('&health=android')
const pw = await rowsIn('Phone & watch')
check('3a. Phone & watch is four rows', JSON.stringify(pw) === JSON.stringify(['Steps', 'Heart rate & strap', 'Watch workouts & sleep', 'Watch app']), pw)
const t3 = await titleOf('Watch app')
await until(() => ev(`!!document.querySelector('[data-profile-sheet="watch"] [data-watch-report-section]')`), v => v === true, 30) // fetched when the sheet opens
const sheet = await ev(`document.querySelector('[data-profile-sheet="watch"]')?.textContent ?? ''`)
check('3b. the Watch app sheet says how to install it from the watch\'s Play Store, same Google account', t3 === 'Watch app'
  && (await ev(`document.querySelectorAll('[data-testid="watch-install-steps"] li').length`)) === 4
  && /Apps on your phone/.test(sheet) && /same Google account/.test(sheet), sheet.slice(0, 300))
check('3c. ...what it works with, and when this phone last heard from a watch', /Galaxy Watch 4/.test(sheet) && /Not heard from a watch on this phone yet\./.test(sheet))
check('3d. ...with the watch report under it', !!(await ev(`!!document.querySelector('[data-profile-sheet="watch"] [data-watch-report-section]')`)))
await shoot('profile-tidy-4-watch')
await back()
const t4 = await titleOf('Heart rate & strap')
await until(() => ev(`!!document.querySelector('[data-profile-sheet="heart"] [data-heart-strap]')`), v => v === true, 30)
check('3e. the strap lives under Heart rate & strap', t4 === 'Heart rate & strap' && !!(await ev(`!!document.querySelector('[data-profile-sheet="heart"] [data-heart-strap]')`)))
await back()
await ev(`localStorage.setItem('watch_last_seen_v1', String(Date.now() - 60000))`)
await titleOf('Watch app')
check('3f. once the watch has talked, the sheet says when', /Last heard from your watch today at \d\d:\d\d\./.test(await ev(`document.querySelector('[data-testid="watch-seen"]')?.textContent ?? ''`)))

await finish('verify:profile-tidy passed: seven groups, every row named as its sheet, the watch app explained, Start a new plan plain.')
