// verify:heart-uses — WHAT THE HEART RATE DOES FOR HIS TRAINING (his "Build 1, 2 and 3 now", 25 Nov 2026), on the
// whole app (app-boot.html, App.tsx's own start). With six weeks of the same easy jog at a falling heart rate and three
// raised resting mornings (?heart-history, rows as the app's own writers leave them):
//   A. on a training day, the coach's first message of the day OFFERS a lighter session, in the app's words, with the
//      chips, and changes nothing;
//   B. Home's Progress says the jog now runs at a lower heart rate (a strap alone is enough);
//   C. the corner heart: "♥ N" beside the gear while the strap sends, gone when it stops, a tap opens the strap's row.
// Every check runs every time with a null-safe subject. PORT 9984.
import { startDriver } from './driver-kit.mjs'

const d = await startDriver({ port: 9984, page: 'app-boot.html', name: 'heart-uses', timeoutMs: 300_000 })
const { send, ev, check, wait, go, until, shoot, clickAt, finish } = d
await send('Page.addScriptToEvaluateOnNewDocument', { source: `
  const realFetch = window.fetch
  window.fetch = async (url, init) => {
    if (String(url).includes('chat-gemini')) return new Response(JSON.stringify({ reply: 'Okay.' }), { status: 200, headers: { 'Content-Type': 'application/json' } })
    return realFetch(url, init)
  }
` })

const ledger = async () => JSON.parse((await ev(`JSON.stringify((window.__fakeDb?.coach_moment_log ?? []).map(r => r.detail?.point + ' @ ' + r.detail?.state))`)) ?? '[]')
console.log('\n  A. A RAISED RESTING HEART RATE ON A TRAINING DAY: THE COACH OFFERS A LIGHTER SESSION')
const hellos = `(window.__fakeDb?.chat_messages ?? []).filter(m => m.role === 'assistant' && m.action_data && m.action_data.source === 'reminder')`
await go('&slow=0&chat-yesterday&session-day&heart-history&clear-storage')
const n = await until(() => ev(`${hellos}.length`), v => v > 0, 150)
await wait(600)
const hello = JSON.parse((await ev(`JSON.stringify(${hellos}.map(m => ({ c: m.content, chips: m.action_data?.chips ?? null, kind: m.action_data?.kind ?? m.action_data?.moment ?? null })))`)) ?? '[]')
check('A1. the coach said one message', n === 1 && hello.length === 1, hello)
check('A2. ...and it is the recovery offer: the reading, his usual, and the shortest version with the lift kept',
  /^Your resting heart rate has been about 6 above your usual 58 for three mornings\. Want the shortest version today, with the .+ kept\?$/.test(hello[0]?.c ?? ''), hello[0])
check('A3. it names no cause and no heart rate target', !/\b(ill|sick|infection|virus|overtrain|zone|bpm)\b/i.test(hello[0]?.c ?? ''), hello[0]?.c)
const planBefore = await ev(`JSON.stringify(window.__fakeDb?.mesocycle_weeks ?? null)`)
await ev(`location.hash = '#/tab/chat'`)
await until(() => ev(`[...document.querySelectorAll('button')].some(b => /Give me the shortest version today/.test(b.textContent || ''))`), v => v === true, 60)
const chips = await ev(`[...document.querySelectorAll('button')].map(b => (b.textContent || '').trim()).filter(t => /shortest version|keep it as it is/.test(t))`)
check('A4. the chat shows the two replies as buttons: the shortest version, or keep it', Array.isArray(chips) && chips.includes('Give me the shortest version today') && chips.includes('I feel fine, keep it as it is'), chips)
check('A5. nothing about the plan changed by the offer itself', (await ev(`JSON.stringify(window.__fakeDb?.mesocycle_weeks ?? null)`)) === planBefore)
await ev(`[...document.querySelectorAll('button')].find(b => (b.textContent || '').trim() === 'Not now')?.click()`)
await wait(500)
await ev(`[...document.querySelectorAll('button')].find(b => /Give me the shortest version today/.test(b.textContent || ''))?.scrollIntoView({ block: 'center' })`)
await wait(300)
await shoot('heart-uses-1-recovery')

console.log('\n  A6. RAISED ONCE: THE SAME RUN IS NOT RAISED AGAIN THE NEXT DAY')
const remembered = await ledger()
// By what it is, never by a date: a state read off the calendar moved on a day at a time and said it all again.
check('A6. the run is remembered as itself, with no date in it, so no later day of it is raised again inside a fortnight', remembered.includes('resting-heart-rate/raised_rhr @ raised'), remembered)

console.log('\n  B. HOME: THE SAME EASY JOG AT A LOWER HEART RATE')
// No clear-storage here: the page clears AFTER the pretend strap has paired, which would unpair it.
await go('&slow=0&health=android&strap=1&strappaired=1&heart-history')
await until(() => ev(`!!document.querySelector('[data-testid="home-so-far"]')`), v => v === true, 120)
// The weekly "add an email" prompt sits over the page on a phone with no account; it is answered "Not now" first.
await wait(1200)
await ev(`[...document.querySelectorAll('button')].find(b => (b.textContent || '').trim() === 'Not now')?.click()`)
await wait(500)
// Progress is one tap away on Home (his 30 Oct "less is more").
await ev(`[...document.querySelectorAll('button')].find(b => /^Progress/.test((b.textContent || '').trim()))?.click()`)
const fit = await until(() => ev(`document.querySelector('[data-home-fitness-hr]')?.textContent ?? null`), v => !!v, 80)
check('B1. Progress says "Easy jog: average heart rate 152 → 141 over 6 weeks" and what it means', /Easy jog: average heart rate 152 → 141 over 6 weeks/.test(fit ?? '') && /fitness is improving/.test(fit ?? ''), fit)
check('B2. a strap alone shows no resting line (the watch gives that)', (await ev(`!!document.querySelector('[data-home-resting-hr]')`)) === false)
await ev(`document.querySelector('[data-home-fitness-hr]')?.scrollIntoView({ block: 'center' })`)
await wait(300)
await shoot('heart-uses-2-fitness')

console.log('\n  C. THE CORNER HEART')
check('C1. no reading yet: no heart in the corner', (await ev(`!!document.querySelector('[data-live-heart-corner]')`)) === false)
await ev(`window.__strapConnect()`); await wait(200)
await ev(`window.scrollTo(0, 0)`)
await ev(`window.__strapSend(148)`); await wait(500)
const corner = await ev(`(() => { const n = document.querySelector('[data-live-heart-corner]'); const g = document.querySelector('[aria-label="Profile and settings"]'); if (!n || !g) return null; const a = n.getBoundingClientRect(), b = g.getBoundingClientRect(); return { text: n.textContent.trim(), right: Math.round(a.right), gearLeft: Math.round(b.left), top: Math.round(a.top), h: Math.round(a.height), w: Math.round(a.width) } })()`)
check('C2. "148" with a heart beside the gear, at the top right, a 44px tap', corner?.text === '148' && corner.right <= corner.gearLeft + 1 && corner.top < 60 && corner.h >= 44, corner)
await shoot('heart-uses-3-corner')
await clickAt(`document.querySelector('[data-live-heart-corner]')`)
await until(() => ev(`!!document.querySelector('[data-heart-strap]')`), v => v === true, 40)
await shoot('heart-uses-4-after-corner-tap')
// Since 4 Dec 2026 (tidy-up) the strap has its own sheet, "Heart rate & strap", which the corner heart opens.
check('C3. a tap opens the strap\'s row on Profile', (await ev(`!!document.querySelector('[data-profile-sheet="heart"] [data-heart-strap="paired"]')`)) === true)
await wait(6000)
check('C4. no reading for over 5 seconds: the corner heart goes', (await ev(`!!document.querySelector('[data-live-heart-corner]')`)) === false)

console.log('\n  D. AN EASY SESSION THAT RAN HARD: THE COACH MENTIONS IT AND OFFERS (his pick 26 Nov 2026, "A")')
// INPUTS (app-boot.tsx): a 5 km running goal, so today's plan is an easy walk-run; and today's log of it, under the
// session's own name, with a heart rate that averaged 162 (highest 174). At 30 his estimated maximum is 187.
await ev(`localStorage.clear()`)
await go('&slow=0&chat-yesterday&running-goal&easy-ran-hard')
const nGap = await until(() => ev(`${hellos}.length`), v => v > 0, 150)
await wait(600)
const gap = JSON.parse((await ev(`JSON.stringify(${hellos}.map(m => ({ c: m.content, chips: m.action_data?.chips ?? null, moment: m.action_data?.moment ?? null })))`)) ?? '[]')
console.log(await ev(`JSON.stringify(window.__turns)`))
check('D1. the coach said one message, and it is about the session he just did', nGap === 1 && gap.length === 1 && gap[0]?.moment === 'after', gap)
check('D2. what was planned, what the heart rate did, then the offer: "... was planned easy, and your heart rate averaged 162, which is zone 4 for you. Want the next one slower, or was that on purpose?"',
  /^Today's Walk-run was planned easy, and your heart rate averaged 162, which is zone 4 for you\. Want the next one slower, or was that on purpose\?$/.test(gap[0]?.c ?? ''), gap[0]?.c)
check('D3. it does not tell him he got it wrong, and gives no heart rate to hold', !/too hard|too fast|wrong|should|must|under \d+|below \d+/i.test(gap[0]?.c ?? ''), gap[0]?.c)
const planBeforeGap = await ev(`JSON.stringify(window.__fakeDb?.mesocycle_weeks ?? null)`)
await ev(`[...document.querySelectorAll('button')].find(b => (b.textContent || '').trim() === 'Not now')?.click()`)
await wait(400)
await ev(`location.hash = '#/tab/chat'`)
await until(() => ev(`[...document.querySelectorAll('button')].some(b => /Yes, help me keep the next one easy/.test(b.textContent || ''))`), v => v === true, 60)
const gapChips = await ev(`[...document.querySelectorAll('button')].map(b => (b.textContent || '').trim()).filter(t => /keep the next one easy|It was on purpose/.test(t))`)
check('D4. two answers as buttons: help keeping the next one easy, or it was on purpose', Array.isArray(gapChips) && gapChips.includes('Yes, help me keep the next one easy') && gapChips.includes('It was on purpose'), gapChips)
check('D5. NOTHING CHANGED: the plan is exactly as it was', (await ev(`JSON.stringify(window.__fakeDb?.mesocycle_weeks ?? null)`)) === planBeforeGap)
await ev(`[...document.querySelectorAll('button')].find(b => /Yes, help me keep the next one easy/.test(b.textContent || ''))?.scrollIntoView({ block: 'center' })`)
await wait(300)
await shoot('heart-uses-5-easy-ran-hard')
const saidGap = await ledger()
check('D6. said once a fortnight: remembered as itself, with no date in it', saidGap.includes('cardio/easy_ran_hard @ ran_hard'), saidGap)

const txt = await ev('document.body.innerText')
check('Z. nothing leaked onto the page', !/undefined|NaN|\[object Object\]/.test(txt ?? ''))
await finish('verify:heart-uses passed: the coach offers a lighter day, Home shows the fitness line, and the corner heart says the strap is live.')
