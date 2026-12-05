// verify:coach-hello-dec4 — HIS LIVE REPORT OF 4 DEC 2026, about the coach's morning hello, on the whole app
// (app-boot.html), with every database answer taking 400 ms. PORT 9997.
//   A. The session reminder carries exactly his four answers ("Four, balanced"): Feeling good · A bit tired ·
//      Something hurts · Can't today, and no separate "Open today's session" button over them.
//   B. It carries no video button, though his last message (the night before, never answered) asked how to do the
//      very row the hello names.
//   C. "Feeling good" opens today's session: the Exercise tab, his answer kept in the chat, the coach not asked.
//   D. His next question tells the coach the hello already asked how he feels (feeling_asked_today), with his answer.
import { startDriver } from './driver-kit.mjs'

const d = await startDriver({ port: 9997, page: 'app-boot.html', name: 'coach-hello-dec4', timeoutMs: 300_000 })
const { send, ev, check, wait, go, until, shoot, finish } = d
await send('Page.addScriptToEvaluateOnNewDocument', { source: `
  const realFetch = window.fetch
  window.__coachBodies = []
  window.fetch = async (url, init) => {
    if (String(url).includes('chat-gemini')) {
      try { window.__coachBodies.push(JSON.parse(init && init.body || '{}')) } catch {}
      return new Response(JSON.stringify({ reply: 'Chin-ups first: full hang, chin over. Keep the Zone 2 easy.' }), { status: 200, headers: { 'Content-Type': 'application/json' } })
    }
    return realFetch(url, init)
  }
` })
const PID = '00000000-0000-4000-8000-00000000b007'
const FOUR = ['Feeling good', 'A bit tired', 'Something hurts', "Can't today"]
const helloShortcuts = `[...document.querySelectorAll('[data-testid="chat-group"]')].filter(g => (g.innerText || '').includes('Upper Pull & Core: Chin-Ups')).reduce((n, g) => n + g.querySelectorAll('[data-testid="chat-reminder-shortcut"]').length, 0)`
const button = t => `[...document.querySelectorAll('button')].find(b => (b.textContent || '').trim() === ${JSON.stringify(t)})`

await go('&slow=400&chat-yesterday&session-day')
await until(() => ev(`(window.__fakeDb?.chat_messages ?? []).some(m => m.role === 'assistant' && m.action_data && m.action_data.source === 'reminder')`), v => v === true, 200)
await wait(1500)
const day1 = await ev(`window.__harnessToday ?? null`)
const next = (() => { const [y, m, dd] = day1.split('-').map(Number); const t = new Date(y, m - 1, dd + 1, 12); return `${t.getFullYear()}-${String(t.getMonth() + 1).padStart(2, '0')}-${String(t.getDate()).padStart(2, '0')}` })()

// INPUTS: the night before, he asks the chat how to do a row (typed, as he would) and the coach answers it; at 5:49
// the server's reminder names that row, with the four answers its server now writes.
await ev(`${button('Not now')}?.click()`)
await ev(`location.hash = '#/tab/chat'`)
await wait(1500)
const typeAndSend = async text => {
  await ev(`(() => { const el = document.querySelector('textarea'); const set = Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, 'value').set; set.call(el, ${JSON.stringify(text)}); el.dispatchEvent(new Event('input', { bubbles: true })) })()`)
  await wait(300)
  await ev(`document.querySelector('[data-chat-send]')?.click()`)
}
const before = await ev(`window.__coachBodies.length`)
await typeAndSend('how do I do a neutral grip seated cable row?')
await until(() => ev(`window.__coachBodies.length`), v => v > before, 60).catch(() => {})
await wait(2500)
const howtoVideos = await ev(`document.querySelectorAll('[data-testid="form-video"]').length`)
await ev(`location.hash = '#/tab/dashboard'`)
await wait(800)
await ev(`(() => {
  window.__nextMorning('05:55')
  window.__fakeDb.chat_messages.push({ id: 'srv-549', profile_id: '${PID}', role: 'assistant', status: 'complete',
    content: "Hey Ashley — today's Upper Pull & Core: Chin-Ups, Neutral-Grip Seated Cable Row, Shrugs and more. Feeling good for it?",
    action_data: { source: 'reminder', moment: 'workout_today', shortcut: 'exercise', chips: ${JSON.stringify(FOUR)} },
    created_at: new Date('${next}T05:49:00').toISOString() })
  window.__fakeDb.coach_moment_log = window.__fakeDb.coach_moment_log ?? []
  window.__fakeDb.coach_moment_log.push({ id: 'ml-549', user_id: '${PID}', moment: 'workout_today', surface: 'push', chat_message_id: 'srv-549',
    sent_at: new Date('${next}T05:49:00').toISOString(), answered_at: null, answer: null })
  document.dispatchEvent(new Event('visibilitychange'))
  window.dispatchEvent(new Event('focus'))
})()`)
await wait(6000)
await ev(`${button('Not now')}?.click()`)
await wait(400)
await ev(`location.hash = '#/tab/chat'`)
await until(() => ev(`!!${button('A bit tired')}`), v => v === true, 80).catch(() => {})
await wait(800)

console.log('\n  A. FOUR, BALANCED')
const chips = await ev(`[...document.querySelectorAll('[data-testid="chat-quick-replies"] button')].map(b => (b.textContent || '').trim())`)
check('A1. exactly his four, in his order', JSON.stringify(chips) === JSON.stringify(FOUR), chips)
check('A2. no separate "Open today\'s session" button over them', (await ev(helloShortcuts)) === 0)
check('A3. each a full-height pill inside the phone', (await ev(`[...document.querySelectorAll('[data-testid="chat-quick-replies"] button')].every(b => b.getBoundingClientRect().height >= 40 && b.getBoundingClientRect().right <= innerWidth)`)) === true)

console.log('\n  B. NO VIDEO HE DID NOT ASK FOR')
check('B1. the hello names the row his last message asked about...', /Neutral-Grip Seated Cable Row/.test(await ev(`document.body.innerText`)))
check('B0. the night before, his how-to got its video button under the coach\'s answer', howtoVideos === 1, howtoVideos)
check('B2. ...and the hello carries none: still the one button, the answer\'s', (await ev(`document.querySelectorAll('[data-testid="form-video"]').length`)) === 1, await ev(`document.querySelectorAll('[data-testid="form-video"]').length`))
await shoot('coach-hello-dec4-1-hello')

console.log('\n  C. "FEELING GOOD" OPENS TODAY\'S SESSION')
const asked0 = await ev(`window.__coachBodies.length`)
await ev(`${button('Feeling good')}?.click()`)
await wait(2500)
check('C1. the Exercise tab opens', /exercise/.test(await ev(`location.hash`)), await ev(`location.hash`))
check('C2. his answer is kept in the chat', (await ev(`(window.__fakeDb.chat_messages).some(m => m.role === 'user' && m.content === 'Feeling good')`)) === true)
check('C3. the coach was not asked for a reply', (await ev(`window.__coachBodies.length`)) === asked0)
check('C4. the hello\'s moment is marked answered by a tap', (await ev(`(window.__fakeDb.coach_moment_log ?? []).some(r => r.id === 'ml-549' && r.answer === 'tapped')`)) === true, await ev(`JSON.stringify(window.__fakeDb.coach_moment_log)`))
await shoot('coach-hello-dec4-2-exercise')

console.log('\n  D. THE COACH IS TOLD IT WAS ALREADY ASKED')
await ev(`location.hash = '#/tab/chat'`)
await wait(1200)
check('D0. once he has answered, the way into today\'s session is back under the hello', (await ev(helloShortcuts)) === 1 && (await ev(`document.querySelectorAll('[data-testid="chat-quick-replies"] button').length`)) === 0)
await typeAndSend('What should I focus on today to get the most out of my workout?')
await until(() => ev(`window.__coachBodies.length`), v => v > asked0, 60).catch(() => {})
const f = await ev(`JSON.stringify((window.__coachBodies[window.__coachBodies.length - 1] || {}).context?.feeling_asked_today ?? null)`)
const fa = JSON.parse(f ?? 'null')
check('D1. the coach is told how he was asked, and when', !!fa && /Feeling good for it\?/.test(fa.question) && /5:49/.test(fa.clock ?? ''), fa)
check('D2. ...and what he answered', fa?.answer === 'Feeling good', fa)
await wait(1500)
await shoot('coach-hello-dec4-3-focus')
console.log('\n  E. "START A 40S TIMER" IS THE APP\'S (his live report, 07:27)')
await ev(`location.hash = '#/tab/chat'`)
await wait(1200)
const askedE = await ev(`window.__coachBodies.length`)
await typeAndSend('Start a 40s timer')
await wait(2500)
check('E1. the coach was not asked', (await ev(`window.__coachBodies.length`)) === askedE)
check('E2. Tools opens', /tools/.test(await ev(`location.hash`)), await ev(`location.hash`))
const clock = await ev(`(document.querySelector('[data-countdown-clock]')?.textContent || '').trim()`)
const state = await ev(`document.querySelector('[data-countdown]')?.getAttribute('data-countdown') ?? null`)
const secs = (() => { const m = /(\d+):(\d\d)/.exec(clock ?? ''); return m ? Number(m[1]) * 60 + Number(m[2]) : null })()
check('E3. a countdown is RUNNING at 40 seconds (read off its clock)', state === 'running' && secs != null && secs <= 40 && secs >= 30, { clock, state })
await shoot('coach-hello-dec4-4-countdown')
await ev(`location.hash = '#/tab/chat'`)
await wait(1200)
check('E4. the chat keeps the app\'s line, with a button to open the timer', /Started a 40s countdown\./.test(await ev(`document.body.innerText`)) && (await ev(`document.querySelectorAll('[data-testid="open-timer"]').length`)) === 1)
check('E5. ...and the line is saved, so it survives a reload', (await ev(`window.__fakeDb.chat_messages.some(m => m.role === 'assistant' && m.content === 'Started a 40s countdown.')`)) === true)
await shoot('coach-hello-dec4-5-timer-line')
// A RUNNING COUNTDOWN IS NEVER REPLACED (the lead's second review: a timer ask wiped a running, tagged jog countdown).
await typeAndSend('start a 90s timer')
await wait(2000)
const lengthAfter = await ev(`(document.querySelector('[data-countdown-clock]')?.parentElement?.innerText || '')`)
check('E6. a second ask leaves the running 40s countdown going (still "of 0:40")', /of 0:40/.test(lengthAfter ?? '') && !/of 1:30/.test(lengthAfter ?? ''), lengthAfter)
await ev(`location.hash = '#/tab/chat'`)
await wait(1200)
check('E7. ...and the chat says so, with its way in', /A countdown is running · Open it/.test(await ev(`document.body.innerText`)) && (await ev(`document.querySelectorAll('[data-testid="open-timer"]').length`)) === 2)
// F. A ROUND TIMER ASKED FOR NOW IS THE APP'S TOO (AI testers, 4 Dec 2026: "set up 5 rounds of 3 minutes with 1 minute
// rest for shadow boxing" became a 19-minute cardio card). The running countdown is cleared first (a running timer is
// never replaced, E6), then his words start the round timer and the coach is never asked.
console.log('\n  F. A ROUND TIMER ASKED FOR NOW')
await ev(`location.hash = '#/tab/tools'`)
// The 40s countdown is let run out (a finished countdown is not running), rather than tapped away.
await until(() => ev(`document.querySelector('[data-countdown]')?.getAttribute('data-countdown') ?? 'none'`), v => v === 'done' || v === 'setup', 240).catch(() => {})
await ev(`location.hash = '#/tab/chat'`)
await wait(1200)
const askedF = await ev(`window.__coachBodies.length`)
await typeAndSend('set up 5 rounds of 3 minutes with 1 minute rest for shadow boxing')
await wait(2500)
check('F1. the coach was not asked', (await ev(`window.__coachBodies.length`)) === askedF)
const roundPhase = await ev(`document.querySelector('[data-round-phase]')?.getAttribute('data-round-phase') ?? null`)
check('F2. the round timer is running (Tools open, a round card past idle)', /tools/.test(await ev(`location.hash`)) && !!roundPhase && roundPhase !== 'idle', { roundPhase, hash: await ev(`location.hash`) })
await shoot('coach-hello-dec4-6-round')
await ev(`location.hash = '#/tab/chat'`)
await wait(1200)
check('F3. the chat keeps the app\'s line with its way in, and it is saved', /Started 5 rounds: 3 min work, 1 min rest\./.test(await ev(`document.body.innerText`)) && (await ev(`window.__fakeDb.chat_messages.some(m => m.role === 'assistant' && m.content === 'Started 5 rounds: 3 min work, 1 min rest.')`)) === true)
check('Z. nothing leaked onto the page', !/undefined|NaN|\[object Object\]/.test(await ev(`document.body.innerText`) ?? ''))

await finish('verify:coach-hello-dec4 passed: four answers, no unasked video, "Feeling good" opens the session, and the coach knows it asked.')
