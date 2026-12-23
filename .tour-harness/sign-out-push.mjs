// verify:sign-out-push — THE FIRST PERSON'S NOTIFICATIONS LEAVE THIS PHONE WITH THEM (the phone tester, 23 Dec 2026, a24).
// Signing out left the phone's row on the server, so whoever signed in next went on getting the first person's reminders
// by name. Driven on the whole app with the row an Android phone writes when reminders are turned on, and a stand-in for
// the phone's own notification plugin (Firebase gives a new address once the old one is given up). The database answers
// as its policies do: a row is seen and deleted by its owner only.
//
// Every check runs every time with a null-safe subject. PORT 9833.
import { openPhone } from './phone-kit.mjs'

const d = await openPhone({ port: 9833, name: 'sign-out-push', query: '&seen-loaded=1&email=sam%40example.com&clear-storage', timeoutMs: 600_000, before: `
  window.__nativePushForTest = {
    checkPermission: async () => 'granted', requestPermission: async () => 'granted', createChannel: async () => {}, onTap: () => {}, onReceived: () => {},
    register: async () => 'phone-address-' + (Number(sessionStorage.getItem('harness_given_up')) + 1),
    unregister: async () => { sessionStorage.setItem('harness_given_up', String(Number(sessionStorage.getItem('harness_given_up')) + 1)) },
  }
  if (sessionStorage.getItem('harness_delete_fails')) window.__failWrite = (t, op) => t === 'push_subscriptions' && op === 'delete'
  if (sessionStorage.getItem('harness_slow_push')) window.__slowTables = { push_subscriptions: 9000 }
` })
const { ev, check, tap, text, wait, until, shot } = d
const PROFILE = '00000000-0000-4000-8000-00000000b007'
const OWED = `localStorage.getItem('push-forget-v1')`
const TOKEN = `localStorage.getItem('native-push-token-v1')`
const rows = () => d.db('push_subscriptions')
const signOuts = () => ev(`JSON.parse(sessionStorage.getItem('__fakeAuthCalls') ?? '[]').filter(c => c.name === 'signOut').length`)
/** Sam, signed in, with reminders on: what turning them on writes on an Android phone, on the server and on the phone. */
const samWithReminders = async (email = '&email=sam%40example.com') => {
  await ev(`(() => { sessionStorage.clear(); })()`)
  d.setQuery(`&seen-loaded=1${email}&clear-storage`)
  await d.boot()
  await ev(`(() => { window.__fakeDb.push_subscriptions = [{ id: 'ps1', user_id: '${PROFILE}', endpoint: 'fcm:phone-address-1', p256dh: '', auth: '', timezone: 'Europe/London' }]; localStorage.setItem('native-push-token-v1', 'phone-address-1') })()`)
  // Kept out of the next load: the database is the one on this page, not a cleared one.
  await ev(`history.replaceState(null, '', location.href.replace('&clear-storage', ''))`)
}
const signOut = async ({ next = null } = {}) => {
  await tap(/Profile and settings/, 700); await tap(`[...document.querySelectorAll('[role="menuitem"]')].find(e => /^Profile$/.test(e.innerText.trim()))`, 1200)
  await tap(/^Email & sign-in/, 1200); await tap(`document.querySelector('[data-account-signout]')`, 900)
  if (next) await ev(`sessionStorage.setItem('harness_user', '${next}')`)
  const was = await signOuts()
  await ev(`window.__before = 1`)
  await tap(`document.querySelector('[data-account-signout-yes]')`, 0)
  const from = Date.now()
  await until(signOuts, n => n > was, 60)
  const took = Date.now() - from
  await until(() => ev(`window.__before ?? null`), v => v === null, 60)
  await wait(2500)
  return took
}
const NEXT_PERSON = '00000000-0000-4000-8000-0000000000b2'

console.log('\n  1. SIGNING OUT WITH A SIGNAL')
await d.boot(); await samWithReminders()
check('1a. Sam\'s phone is on the server (the fixture binds)', (await rows()).length === 1, await rows())
await signOut({ next: NEXT_PERSON })
check('1b. SIGNED OUT: the server no longer holds this phone for Sam', (await rows()).length === 0, await rows())
check('1c. ...and nothing is left owing on the phone', (await ev(OWED)) === null && (await ev(TOKEN)) === null, [await ev(OWED), await ev(TOKEN)])
await shot('sign-out-push-1')

console.log('\n  2. THE ROW CANNOT BE REMOVED: SIGNED OUT ALL THE SAME, AND NOT FORGOTTEN')
await samWithReminders()
await ev(`sessionStorage.setItem('harness_delete_fails', '1')`); await ev(`window.__failWrite = (t, op) => t === 'push_subscriptions' && op === 'delete'`)
// The signal goes with the reload: the next person opens the app with none.
await ev(`addEventListener('pagehide', () => sessionStorage.setItem('harness_net', 'down'))`)
await signOut({ next: NEXT_PERSON })
check('2a. he is signed out, though the row is still there', (await rows()).length === 1 && (await ev(TOKEN)) === null, [await rows(), await ev(TOKEN)])
check('2b. ...the phone remembers what it owes, through the clearing', (await ev(OWED)) === 'fcm:phone-address-1', await ev(OWED))
check('2c. ...and has not given its address up yet: there is no signal', (await ev(`sessionStorage.getItem('harness_given_up')`)) === null, await ev(`sessionStorage.getItem('harness_given_up')`))
await d.net(true)
const settled = await until(() => ev(OWED), v => v === null, 60)
check('2d. THE SIGNAL IS BACK, APP OPEN, SOMEBODY ELSE\'S LOGIN: this phone gives up the address Sam\'s messages go to', settled === null && (await ev(`window.__nativePushForTest.register()`)) === 'phone-address-2', [settled, await ev(`window.__nativePushForTest.register()`)])
check('2e. ...so what is still on the server is an address nobody holds', (await rows()).every(r => r.endpoint === 'fcm:phone-address-1'), await rows())

console.log('\n  3. THE SAME PERSON BACK AGAIN KEEPS HIS OWN')
await samWithReminders()
await ev(`window.__failWrite = (t, op) => t === 'push_subscriptions' && op === 'delete'`)
await signOut()
await until(() => ev(OWED), v => v === null, 40)
check('3a. Sam signs in again: the row is his, the phone stays on and gives nothing up', (await ev(TOKEN)) === 'phone-address-1' && (await rows()).length === 1 && (await ev(`sessionStorage.getItem('harness_given_up')`)) === null, [await ev(TOKEN), await rows(), await ev(`sessionStorage.getItem('harness_given_up')`)])

console.log('\n  4. A SLOW SERVER NEVER HOLDS A SIGN-OUT UP')
await samWithReminders()
await ev(`window.__slowTables = { push_subscriptions: 9000 }`)
const took = await signOut({ next: NEXT_PERSON })
check('4a. signed out within four seconds with the server taking nine', took < 4000, took)
await until(() => ev(OWED), v => v === null, 60)
check('4b. ...and what the server had not answered was still settled', (await ev(OWED)) === null && ((await rows()).length === 0 || (await ev(`window.__nativePushForTest.register()`)) === 'phone-address-2'), [await ev(OWED), await rows()])

console.log('\n  5. A WRONG PASSWORD OVER HIS OWN ACCOUNT CHANGES NOTHING')
await samWithReminders('')
await tap(/Profile and settings/, 700); await tap(`[...document.querySelectorAll('[role="menuitem"]')].find(e => /^Profile$/.test(e.innerText.trim()))`, 1200)
await tap(/^Email & sign-in/, 1200); await tap(/Already have an account/, 800); await tap(`document.querySelector('[data-account-signin-yes]')`, 900)
await shot('sign-out-push-5')
const boxes = `[...document.querySelectorAll('[data-account-signin-screen] input')]`
await d.type(`${boxes}.find(i => i.type === 'email')`, 'other@example.com'); await d.type(`${boxes}.find(i => i.type === 'password')`, 'wrong-password')
await tap(`[...document.querySelectorAll('[data-account-signin-screen] button')].find(b => /^Sign in$/.test(b.innerText.trim()))`, 3000)
const tried = await ev(`JSON.parse(sessionStorage.getItem('__fakeAuthCalls') ?? '[]').filter(c => c.name === 'signInWithPassword').length`)
check('5a. the wrong password was tried and refused (the case binds)', tried === 1, tried)
check('5b. his phone is still his, on the server and here', (await rows()).length === 1 && (await ev(TOKEN)) === 'phone-address-1' && (await ev(OWED)) === null, [await rows(), await ev(TOKEN), await ev(OWED)])

await d.finish('Signing out takes the phone\'s notifications with it, now or as soon as there is a signal.')
