// verify:phone-back — THE PHONE APP'S BACK BUTTON (his device test, 29 Nov 2026, B4; the lead's review S1-S2).
// Android's convention: Back closes the top layer, otherwise goes to Home, otherwise leaves the app. The native shell
// (android/.../MainActivity.java) asks the page, window.__ptBack, and leaves only on "exit". This drives the page's
// half on the whole app (app-boot.html), with the browser's own history: a layer open closes, another tab goes Home
// without a new step, Home answers "exit" even with history behind it (the app's first hash is a step), and a sheet
// closed by its own button leaves nothing that eats the next press. It cannot press a real phone's button: the native
// half is held by test:native-shell and his phone.
//
// Every check runs every time with a null-safe subject. PORT 9994.
import { startDriver } from './driver-kit.mjs'

const d = await startDriver({ port: 9994, page: 'app-boot.html', name: 'phone-back', timeoutMs: 240_000 })
const { ev, check, until, wait, go, clickAt, shoot, finish } = d
const btnText = re => `[...document.querySelectorAll('button,[role=menuitem]')].find(b => ${re}.test((b.getAttribute('aria-label') || '').trim()) || ${re}.test(b.textContent.trim()))`
const press = async () => { const r = await ev(`window.__ptBack ? window.__ptBack() : 'none'`); await wait(900); return r }
const hash = () => ev(`location.hash`)
const steps = () => ev(`history.length`)
const profileOpen = () => ev(`!!document.querySelector('[data-profile-row]')`)
const sheetOpen = () => ev(`!!document.querySelector('[data-profile-sheet]')`)
const openProfile = async () => {
  await clickAt(btnText('/Profile and settings/')); await wait(600)
  await clickAt(btnText('/^Profile$/')); await until(profileOpen, v => v === true, 30); await wait(500)
}

await go('&clear-storage=1')
check('0. the app is up, on Home', (await until(() => ev(`!!document.querySelector('[data-testid="home-so-far"]')`), v => v === true, 120)) === true)
await wait(1500)
if (await ev(`!!(${btnText('/^Not now$/')})`)) { await clickAt(btnText('/^Not now$/')); await wait(500) }

console.log('\n  1. ON HOME, BACK LEAVES THE APP (S1: the start\'s own hash is a step behind it)')
check('1a. the page answers the phone\'s Back', (await ev(`typeof window.__ptBack`)) === 'function')
const h0 = await hash()
check('1b. Home is #/tab/dashboard', h0 === '#/tab/dashboard', h0)
const r1 = await press()
check('1c. Back on Home answers "exit"', r1 === 'exit', r1)
check('1d. ...and nothing moved', (await hash()) === '#/tab/dashboard' && (await ev(`!!document.querySelector('[data-testid="home-so-far"]')`)) === true)

console.log('\n  2. ANOTHER TAB: BACK GOES HOME, NEVER THROUGH THE TABS VISITED (S2)')
await ev(`location.hash = '#/tab/nutrition'`); await wait(700)
await ev(`location.hash = '#/tab/exercise'`); await wait(900)
const n2 = await steps()
const r2 = await press()
check('2a. Back on Exercise (after Nutrition) answers "handled"', r2 === 'handled', r2)
check('2b. ...and lands on Home, not Nutrition', (await hash()) === '#/tab/dashboard' && (await until(() => ev(`!!document.querySelector('[data-testid="home-so-far"]')`), v => v === true, 30)) === true, await hash())
check('2c. ...without a new step to walk back through', (await steps()) === n2, { before: n2, after: await steps() })
const r2b = await press()
check('2d. the next Back, on Home, leaves', r2b === 'exit', r2b)

console.log('\n  3. A LAYER OPEN: BACK CLOSES IT, ONE A PRESS')
await openProfile()
check('3a. Profile is open', (await profileOpen()) === true)
await ev(`document.querySelector('[data-profile-row="Schedule"]')?.click()`)
await until(sheetOpen, v => v === true, 30); await wait(400)
check('3b. a sheet is open over it', (await sheetOpen()) === true)
await shoot('phone-back-1-sheet')
const r3 = await press()
check('3c. Back closes the sheet ("handled"), Profile stays', r3 === 'handled' && (await sheetOpen()) === false && (await profileOpen()) === true, { r3, sheet: await sheetOpen(), profile: await profileOpen() })
const r3b = await press()
check('3d. the next Back closes Profile', r3b === 'handled' && (await profileOpen()) === false, { r3b, profile: await profileOpen() })
const r3c = await press()
check('3e. ...and the next, on Home, leaves', r3c === 'exit' && (await hash()) === '#/tab/dashboard', { r3c, hash: await hash() })

console.log('\n  4. A SHEET CLOSED BY ITS OWN BUTTON LEAVES NOTHING THAT EATS A PRESS (S2)')
await openProfile()
const closedByButton = await ev(`(() => { const b = document.querySelector('[data-profile-back]'); if (!b) return false; b.click(); return true })()`)
await wait(800)
check('4a. Profile closed by its own button', closedByButton === true && (await profileOpen()) === false)
await ev(`location.hash = '#/tab/tools'`); await wait(900)
const r4 = await press()
check('4b. the first Back on Tools goes Home at once', r4 === 'handled' && (await hash()) === '#/tab/dashboard', { r4, hash: await hash() })
const r4b = await press()
check('4c. ...and the next leaves', r4b === 'exit', r4b)

console.log('\n  5. THE GEAR MENU (his device test, 29 Nov 2026: Back with it open left the app)')
const menuOpen = () => ev(`!!document.querySelector('[role=menu]')`)
await clickAt(btnText('/Profile and settings/')); await until(menuOpen, v => v === true, 20); await wait(400)
check('5a. the gear menu is open', (await menuOpen()) === true)
await shoot('phone-back-2-menu')
const r5 = await press()
check('5b. Back closes the menu ("handled"), still on Home', r5 === 'handled' && (await menuOpen()) === false && (await hash()) === '#/tab/dashboard', { r5, menu: await menuOpen(), hash: await hash() })
const r5b = await press()
check('5c. ...and the next Back leaves', r5b === 'exit', r5b)

console.log('\n  6. A MEAL SHEET ON NUTRITION (his device test: Back with it open jumped to Home)')
await ev(`location.hash = '#/tab/nutrition'`); await wait(900)
const mealRow = `document.querySelector('[data-meal-row] [data-meal-name]')`
await until(() => ev(`!!${mealRow}`), v => v === true, 60)
await clickAt(mealRow)
const mealSheetOpen = () => ev(`!!document.querySelector('[data-meal-sheet]')`)
await until(mealSheetOpen, v => v === true, 20); await wait(500)
check('6a. a meal sheet is open on Nutrition', (await mealSheetOpen()) === true)
await shoot('phone-back-3-meal')
const r6 = await press()
check('6b. Back closes the sheet ("handled") and stays on Nutrition', r6 === 'handled' && (await mealSheetOpen()) === false && (await hash()) === '#/tab/nutrition', { r6, sheet: await mealSheetOpen(), hash: await hash() })
const r6b = await press()
check('6c. the next Back goes Home', r6b === 'handled' && (await hash()) === '#/tab/dashboard', { r6b, hash: await hash() })

const tx = await ev(`document.body.innerText`)
check('6d. nothing leaked onto the page', !/undefined|NaN|\[object Object\]/.test(tx ?? ''))

await finish('verify:phone-back passed: Back closes the top layer, else goes Home, else leaves the app.')
