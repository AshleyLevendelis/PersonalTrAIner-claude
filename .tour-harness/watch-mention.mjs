// verify:watch-mention — THE WATCH'S ONCE-A-DAY MENTION (his ruling 28 Nov 2026, "Mention it once, in its daily
// message"; src/lib/watch-mention.ts). PORT 9962. The whole app at phone size with the pretend phone (fake-health.ts):
// a run the watch recorded that the app does not hold is offered on Home; the day's first message in the chat names it,
// as a statement with a "Log it" button that opens Home; reopened, the chat never names it again. Cannot prove a real
// watch, or that a hello sent by the reminders' server (never its own notification) carries nothing about it.
import { startDriver } from './driver-kit.mjs'

const A = await startDriver({ port: 9962, page: 'app-boot.html', name: 'watch-mention', timeoutMs: 300_000 })
const { ev, check, wait, go, until, shoot, clickAt, finish } = A
const btn = re => `[...document.querySelectorAll('button')].find(b => ${re}.test((b.textContent || '').trim()))`
const coachTexts = () => ev(`[...document.querySelectorAll('[data-testid="chat-bubble"][data-role="assistant"]')].map(b => b.innerText.trim())`)
const openHome = async query => {
  await go(query)
  await until(() => ev(`!!document.querySelector('[data-testid="home-so-far"]')`), v => v === true, 120)
  await wait(1200)
  if (await ev(`!!(${btn('/^Not now$/')})`)) { await clickAt(btn('/^Not now$/')); await wait(400) }
}
const openChat = async () => {
  await ev(`window.location.hash = '#/tab/chat'`)
  await until(() => ev(`!!document.querySelector('textarea')`), v => v === true, 80)
}

console.log('\n  A. HOME OFFERS THE RUN; THE DAY\'S FIRST MESSAGE NAMES IT, ONCE')
// The first load wipes storage AFTER the pretend phone writes its switch, so it reads no offer: it must not be the load
// that says the day's hello (a returning chat), or the hello is spent before the watch is read.
await openHome('&clear-storage=1&health=android&workoutson=1')
await openHome('&health=android&workoutson=1&chat-yesterday')
const offered = await until(() => ev(`document.querySelector('[data-watch-card]')?.getAttribute('data-watch-card') ?? null`), v => v === 'offer', 60)
check('A0. Home offers the watch run (the fixture binds)', offered === 'offer', offered)
await openChat()
const texts = await until(coachTexts, v => v.some(t => /Your watch recorded a \d+ min run/.test(t)), 120)
const said = texts.find(t => /Your watch recorded a \d+ min run/.test(t)) ?? null
check('A1. the coach\'s first message names the run the watch recorded', !!said, texts)
check('A2. ...as a statement: it asks no second question', !!said && !/Want to log/.test(said), said)
check('A3. ...in the same message as the day\'s greeting, not a message of its own', !!said && said.split('\n').filter(Boolean).length >= 2, said)
const logIt = await ev(`!!document.querySelector('[data-testid="chat-watch-log"]')`)
check('A4. a "Log it" button sits under it', logIt === true)
await shoot('watch-mention-chat')
await clickAt(`document.querySelector('[data-testid="chat-watch-log"]')`)
await until(() => ev('window.location.hash'), h => /dashboard/.test(h), 40)
check('A5. "Log it" opens Home, where the run is offered', /#\/tab\/dashboard/.test(await ev('window.location.hash')), await ev('window.location.hash'))
check('A6. ...nothing was logged by the tap itself', (await ev(`(window.__fakeDb?.cardio_logs ?? []).length`)) === 0)

console.log('\n  B. NEVER TWICE')
// The day's hello is allowed again (its own store cleared), so a second hello is said: it must not name the run.
// And the chat's own copy on the phone, so today holds no unprompted message yet: a NEW hello is said.
await ev(`Object.keys(localStorage).filter(k => k.startsWith('coach_nudge_') || k.startsWith('chat_history_cache_')).forEach(k => localStorage.removeItem(k))`)
await openHome('&health=android&workoutson=1&chat-yesterday')
await openChat()
const second = await until(coachTexts, v => v.some(t => /^Hey Sam — /.test(t)), 120)
const hellos = second.filter(t => /^Hey Sam — /.test(t))
check('B0. a second hello is said (so the check below binds)', hellos.length >= 1, second)
check('B1. ...and it does not name the same run again', hellos.filter(t => /Your watch recorded a/.test(t)).length === 0, { withLine: hellos.filter(t => /Your watch recorded a/.test(t)).map(t => t.slice(0, 120)), n: hellos.length })
console.log('\n  C. A DAY THE REMINDERS\' SERVER ALREADY WROTE ON (the lead\'s review MUST 1): the app\'s own message still carries it')
await ev(`Object.keys(localStorage).filter(k => k.startsWith('coach_nudge_') || k.startsWith('chat_history_cache_') || k.startsWith('fitplan_watch_mentioned')).forEach(k => localStorage.removeItem(k))`)
await openHome('&health=android&workoutson=1&chat-yesterday&reminder-today')
await openChat()
const withServer = await until(coachTexts, v => v.some(t => /Your watch recorded a \d+ min run/.test(t)), 120)
check('C0. the server\'s row is there first', withServer.some(t => /water bottle and shoes ready/.test(t)), withServer)
check('C1. ...and the app\'s own message today still names the run', withServer.some(t => /^Hey Sam — /.test(t) && /Your watch recorded a \d+ min run/.test(t)), withServer.map(t => t.slice(0, 90)))
check('C2. ...the server\'s own row never carries it (nothing outside the chat says it)', withServer.filter(t => /water bottle/.test(t)).every(t => !/Your watch recorded/.test(t)))
await finish()
