// ---------------------------------------------------------------------------
// verify:add-sport — ANOTHER SPORT CAN BE ADDED ON PROFILE (the AI testers' report, 4 Dec 2026, a parity gap the lead
// approved: "Other training: None yet — tell your Personal TrAIner in chat" had no screen route). On the Profile page:
// Schedule, Add another sport, a name, two days, Hard, evening, Save; the sport is listed, saved, and the plan's rebuild
// offer follows, as it does when a sport is removed. A save with no days is refused and saves nothing. PORT 9466.
// ---------------------------------------------------------------------------
import { startDriver } from './driver-kit.mjs'

const d = await startDriver({ port: 9466, page: 'profile.html', name: 'add-sport' })
const { ev, check, until, wait, go, clickAt, shoot, finish, send } = d
const row = k => `document.querySelector('[data-profile-row=${JSON.stringify(k)}]')`
const tid = t => `document.querySelector('[data-testid="${t}"]')`
const saved = () => ev(`JSON.stringify((window.__fakeDb?.fitness_profiles ?? [])[0]?.concurrent_activities ?? [])`).then(x => JSON.parse(x ?? '[]'))

await go('')
check('1. Profile is up', (await until(() => ev(`!!${row('Schedule')}`), v => v === true, 80)) === true)
await clickAt(row('Schedule')); await wait(900)
const before = await saved()
check('2. harness: no other sport recorded yet, and the line no longer sends him to the chat as the only way', before.length === 0 && /None yet\. Add one below/.test(await ev(`document.body.innerText`)), before)
check('3. "Add another sport" is there', await clickAt(tid('add-sport-open')))
await wait(500)
// A save with no days: refused, nothing saved.
await clickAt(tid('add-sport-name')); await wait(150)
await send('Input.insertText', { text: 'Muay Thai' }); await wait(200)
await clickAt(tid('add-sport-save')); await wait(600)
check('4. Save with no days asks for them and saves nothing', /Pick the days you do it/.test((await ev(`${tid('add-sport-error')}?.innerText ?? ''`)) || '') && (await saved()).length === 0, { err: await ev(`${tid('add-sport-error')}?.innerText ?? null`), saved: await saved() })
for (const day of ['Tuesday', 'Thursday']) { await clickAt(`document.querySelector('[data-sport-day="${day}"]')`); await wait(150) }
await clickAt(`document.querySelector('[data-sport-effort="hard"]')`); await wait(150)
await clickAt(`document.querySelector('[data-sport-time="evening"]')`); await wait(150)
await shoot('add-sport-form')
await clickAt(tid('add-sport-save'))
const after = await until(saved, v => Array.isArray(v) && v.length === 1, 40)
check('5. it is saved in the coach\'s own shape: Muay Thai, Tuesday and Thursday, Hard, evening', after.length === 1 && after[0].name === 'Muay Thai' && after[0].days.join() === 'Tuesday,Thursday' && after[0].intensity === 0.8 && after[0].timeOfDay === 'evening', after)
await wait(600)
check('6. ...listed under Other training as the card writes it', /Muay Thai · Tuesday & Thursday evenings/.test(await ev(`document.body.innerText`)))
const offer = await until(() => ev(`${tid('plan-invalidation-title')}?.innerText ?? null`), v => !!v, 40)
check('7. ...and the plan offers to rebuild around it, as removing one does', !!offer, offer)
await shoot('add-sport-saved')
check('8. no uncaught error on the page', (await ev('window.__err ?? null')) === null, await ev('window.__err ?? null'))
await finish('verify:add-sport PASSED')
