// verify:chat-session-buttons — START OR FINISH TODAY'S SESSION FROM THE CHAT, THE SCREEN HALF (tidy-up item 13, his
// ruling 4 Dec 2026, "Build as recommended"). On the whole app (app-boot.html), with the coach faked so a call to it is
// counted: "start my workout" is answered by the APP with today's session and "Start it", which starts the session and
// opens Exercise as Home's Start does; "finish my session" is answered "Finish today's session? N of M sets logged."
// with "Finish session", which opens Exercise and runs ITS Finish (never a silent finish from the chat). The coach is
// asked neither time.
import { createServer } from 'http'
import { readFileSync, existsSync, writeFileSync } from 'fs'
import { join, extname } from 'path'
import { createRequire } from 'module'
const require = createRequire(new URL('../package.json', import.meta.url).pathname)
const { chromium } = require('playwright')
const DIST = new URL('./dist/', import.meta.url).pathname
const T = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml', '.json': 'application/json', '.woff2': 'font/woff2' }
const server = createServer((q, r) => { const p = decodeURIComponent(q.url.split('?')[0]); const f = join(DIST, p); if (!existsSync(f)) { r.writeHead(404); r.end('nf'); return } r.writeHead(200, { 'Content-Type': T[extname(f)] ?? 'application/octet-stream' }); r.end(readFileSync(f)) })
await new Promise(r => server.listen(0, '127.0.0.1', r))
const origin = `http://127.0.0.1:${server.address().port}`
const browser = await chromium.launch()
const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 1, isMobile: true, hasTouch: true })
const page = await ctx.newPage()
const wait = ms => new Promise(r => setTimeout(r, ms))
let failures = 0, ran = 0
const check = (name, ok, detail) => { ran++; if (ok) console.log(`    ✓ ${name}`); else { failures++; console.error(`    ✗ ${name}${detail !== undefined ? ` — ${JSON.stringify(detail).slice(0, 400)}` : ''}`) } }
const shot = async name => { try { writeFileSync(new URL(`./chat-session-${name}.png`, import.meta.url).pathname, await page.screenshot()) } catch { /* not a check */ } }
const until = async (fn, ok, tries = 40) => { let v; for (let i = 0; i < tries; i++) { v = await fn().catch(() => null); if (ok(v)) return v; await wait(250) } return v }
const dismissEmail = async () => { const b = page.getByRole('button', { name: /Not now/ }); if (await b.count()) { await b.first().click({ timeout: 3000 }).catch(() => {}); await wait(500) } }

await page.addInitScript(() => {
  const realFetch = window.fetch
  window.fetch = async (url, init) => {
    if (String(url).includes('chat-gemini')) {
      window.__coachCalls = (window.__coachCalls || 0) + 1
      return new Response(JSON.stringify({ reply: 'Good question.' }), { status: 200, headers: { 'Content-Type': 'application/json' } })
    }
    return realFetch(url, init)
  }
})
const say = async text => {
  await page.evaluate(t => { const a = document.querySelector('textarea'); const s = Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, 'value').set; s.call(a, t); a.dispatchEvent(new Event('input', { bubbles: true })) }, text)
  await wait(300)
  const sent = await page.evaluate(() => { const b = [...document.querySelectorAll('button')].find(x => /send/i.test(x.getAttribute('aria-label') || '')); if (!b || b.disabled) return false; b.click(); return true })
  await wait(1500)
  return sent
}
const lastLine = () => page.evaluate(() => { const b = [...document.querySelectorAll('[data-testid="chat-session-button"]')].pop(); const bubble = b?.closest('[data-message-id], [data-role], li, div')?.parentElement; return b ? { button: b.textContent.trim(), kind: b.getAttribute('data-session-button'), text: document.body.innerText } : null })
const coachCalls = () => page.evaluate(() => window.__coachCalls || 0)

console.log('\nSTART AND FINISH FROM THE CHAT\n')
await page.goto(`${origin}/.tour-harness/app-boot.html?clear-storage&session-day`)
await page.waitForFunction(() => /Today|Home/.test(document.body.innerText), null, { timeout: 60000 }).catch(() => {})
await wait(2500)
await dismissEmail()
const hasStart = await until(() => page.evaluate(() => !!document.querySelector('[data-home-cta]')), v => v === true)
check('0. the fixture binds: today has a session to start on Home', hasStart)
await page.evaluate(() => { location.hash = '#/tab/chat' })
await until(() => page.evaluate(() => !!document.querySelector('textarea')), v => v === true, 60)
await dismissEmail()

console.log('  1. "start my workout"')
const calls0 = await coachCalls()
check('1a. sent', await say('start my workout'))
const l1 = await until(lastLine, v => v?.kind === 'start')
check('1b. the app answers with today\'s session and "Start it"', l1?.kind === 'start' && l1.button === 'Start it' && /Today's session: .+\./.test(l1.text), l1 && { kind: l1.kind, button: l1.button })
check('1c. ...without asking the coach', (await coachCalls()) === calls0, { calls0, now: await coachCalls() })
await shot('1-start')
await page.click('[data-testid="chat-session-button"][data-session-button="start"]', { timeout: 5000 }).catch(() => {})
const onEx = await until(() => page.evaluate(() => location.hash), v => v === '#/tab/exercise')
check('1d. Start it opens Exercise', onEx === '#/tab/exercise', onEx)
const running = await until(() => page.evaluate(() => [...document.querySelectorAll('button')].some(b => /^Finish( session)?$/.test(b.textContent.trim()))), v => v === true)
check('1e. ...with the session running (Exercise offers Finish)', running === true)
await shot('2-exercise-running')

console.log('\n  2. "finish my session"')
await page.evaluate(() => { location.hash = '#/tab/chat' })
await until(() => page.evaluate(() => !!document.querySelector('textarea')), v => v === true, 60)
const calls1 = await coachCalls()
check('2a. sent', await say('finish my session'))
const l2 = await until(lastLine, v => v?.kind === 'finish')
check('2b. the app answers "Finish today\'s session? N of M sets logged." with "Finish session"', l2?.kind === 'finish' && l2.button === 'Finish session' && /Finish today's session\? \d+ of \d+ sets logged\./.test(l2.text), l2 && { kind: l2.kind, button: l2.button })
check('2c. ...without asking the coach', (await coachCalls()) === calls1)
check('2d. ...and nothing is finished yet: the session still runs', await page.evaluate(() => { try { return Object.keys(localStorage).some(k => /active.?session/i.test(k) && /"status":"running"/.test(localStorage.getItem(k) || '')) } catch { return false } }))
await shot('3-finish-line')
await page.click('[data-testid="chat-session-button"][data-session-button="finish"]', { timeout: 5000 }).catch(() => {})
const ex2 = await until(() => page.evaluate(() => location.hash), v => v === '#/tab/exercise')
const finished = await until(() => page.evaluate(() => !!document.querySelector('[data-testid="finish-check"]') || [...document.querySelectorAll('[role="dialog"] h2')].some(h => /^(Session (complete|saved)|Nothing logged)$/.test(h.textContent))), v => v === true)
check('2e. Finish session opens Exercise and runs its own Finish (its sets-left question, summary, or "Nothing logged" as here, with no set logged)', ex2 === '#/tab/exercise' && finished === true, { ex2, finished })
await shot('4-finished')

console.log('\n  3. A question is the coach\'s')
await page.evaluate(() => { location.hash = '#/tab/chat' })
await until(() => page.evaluate(() => !!document.querySelector('textarea')), v => v === true, 60)
const calls2 = await coachCalls()
await say('should I start my workout with cardio?')
check('3a. "should I start my workout with cardio?" goes to the coach, no button', (await coachCalls()) === calls2 + 1, { calls2, now: await coachCalls() })

console.log('\n  4. A day already decided: Home\'s answer, and nothing starts (the lead\'s review, 5 Dec 2026)')
for (const [flag, words] of [['today-missed', /^Today is marked missed\. .+ is still on Exercise if you want it\./], ['today-rest', /^Today is a rest day, your choice\. .+ is still on Exercise if you want it\./]]) {
  await page.goto(`${origin}/.tour-harness/app-boot.html?clear-storage&session-day&${flag}&n=${flag}`)
  await page.waitForFunction(() => /Today|Home/.test(document.body.innerText), null, { timeout: 60000 }).catch(() => {})
  await wait(2500)
  await dismissEmail()
  // POSITIVE CONTROL FIRST (the lead's second review): Home has drawn the decided day's own card before its Start is
  // read, so "no Start" is never just "not drawn yet".
  const homeCard = await until(() => page.evaluate(() => /Marked missed|Rest day, your choice/.test(document.body.innerText)), v => v === true, 60)
  const homeStart = homeCard === true ? await page.evaluate(() => !!document.querySelector('[data-home-cta]')) : null
  await page.evaluate(() => { location.hash = '#/tab/chat' })
  await until(() => page.evaluate(() => !!document.querySelector('textarea')), v => v === true, 60)
  await dismissEmail()
  const c0 = await coachCalls()
  await say('start my workout')
  const l = await until(lastLine, v => v?.kind === 'exercise')
  const lineText = await page.evaluate(() => { const b = [...document.querySelectorAll('[data-testid="chat-session-button"]')].pop(); return b?.parentElement?.innerText ?? '' })
  check(`4a. ${flag}: Home shows the decided day's card and offers no Start (the fixture binds)`, homeCard === true && homeStart === false, { homeCard, homeStart })
  check(`4b. ${flag}: the app answers in Home's words, with Open Exercise, not Start it`, l?.kind === 'exercise' && l.button === 'Open Exercise' && words.test(lineText.trim()), { kind: l?.kind, button: l?.button, lineText: lineText.slice(0, 160) })
  check(`4c. ${flag}: without asking the coach`, (await coachCalls()) === c0)
  await page.click('[data-testid="chat-session-button"][data-session-button="exercise"]', { timeout: 5000 }).catch(() => {})
  const h = await until(() => page.evaluate(() => location.hash), v => v === '#/tab/exercise')
  await wait(800)
  const started = await page.evaluate(() => { try { return Object.keys(localStorage).some(k => /active.?session/i.test(k) && /"status":"running"/.test(localStorage.getItem(k) || '')) } catch { return true } })
  check(`4d. ${flag}: Open Exercise opens it and starts nothing`, h === '#/tab/exercise' && started === false, { h, started })
  await shot(`5-${flag}`)
}

console.log('\n  5. Yesterday\'s line starts nothing today')
await page.goto(`${origin}/.tour-harness/app-boot.html?clear-storage&session-day&chat-session-yesterday&n=y`)
await page.waitForFunction(() => /Today|Home/.test(document.body.innerText), null, { timeout: 60000 }).catch(() => {})
await wait(2500)
await dismissEmail()
await page.evaluate(() => { location.hash = '#/tab/chat' })
await until(() => page.evaluate(() => !!document.querySelector('textarea')), v => v === true, 60)
const oldLine = await until(() => page.evaluate(() => document.body.innerText.includes("Today's session: Yesterday's Legs.")), v => v === true, 40)
check('5a. the fixture binds: yesterday\'s "Today\'s session" line is in the chat', oldLine === true)
check('5b. ...and carries no button', (await page.evaluate(() => document.querySelectorAll('[data-testid="chat-session-button"]').length)) === 0)

console.log('\n  6. A planned cardio day is a session: its own Start is on Exercise')
await page.goto(`${origin}/.tour-harness/app-boot.html?clear-storage&cardio-day&n=cardio`)
await page.waitForFunction(() => /Today|Home/.test(document.body.innerText), null, { timeout: 60000 }).catch(() => {})
await wait(2500)
await dismissEmail()
await page.evaluate(() => { location.hash = '#/tab/chat' })
await until(() => page.evaluate(() => !!document.querySelector('textarea')), v => v === true, 60)
await dismissEmail()
await say('start my workout')
const l6 = await until(lastLine, v => v?.kind === 'exercise')
const t6 = await page.evaluate(() => { const b = [...document.querySelectorAll('[data-testid="chat-session-button"]')].pop(); return b?.parentElement?.innerText ?? '' })
check('6a. never "no session today": the planned cardio is named, with Open Exercise', l6?.kind === 'exercise' && /^Today's session: .+\. Its Start is on Exercise\./.test(t6.trim()) && !/no session on your plan/.test(t6), { kind: l6?.kind, t6: t6.slice(0, 140) })
await shot('6-cardio-day')

console.log('\n  7. The week could not be read: the chat says so and starts nothing (the lead\'s second review)')
{
  const ctx2 = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 1, isMobile: true, hasTouch: true })
  const p2 = await ctx2.newPage()
  await p2.addInitScript(() => {
    window.__failRead = t => t === 'workout_sessions'
    const realFetch = window.fetch
    window.fetch = async (url, init) => String(url).includes('chat-gemini') ? new Response(JSON.stringify({ reply: 'Good question.' }), { status: 200, headers: { 'Content-Type': 'application/json' } }) : realFetch(url, init)
  })
  await p2.goto(`${origin}/.tour-harness/app-boot.html?clear-storage&session-day&n=unread`)
  await p2.waitForFunction(() => /Today|Home/.test(document.body.innerText), null, { timeout: 60000 }).catch(() => {})
  await wait(2500)
  const nn = p2.getByRole('button', { name: /Not now/ }); if (await nn.count()) { await nn.first().click({ timeout: 3000 }).catch(() => {}); await wait(400) }
  await p2.evaluate(() => { location.hash = '#/tab/chat' })
  await until(() => p2.evaluate(() => !!document.querySelector('textarea')), v => v === true, 60)
  await p2.evaluate(t => { const a = document.querySelector('textarea'); const set = Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, 'value').set; set.call(a, t); a.dispatchEvent(new Event('input', { bubbles: true })) }, 'start my workout')
  await wait(300)
  await p2.evaluate(() => { const b = [...document.querySelectorAll('button')].find(x => /send/i.test(x.getAttribute('aria-label') || '')); b?.click() })
  const said = await until(() => p2.evaluate(() => document.body.innerText.includes("I can't check today's plan just now, so I haven't started anything.")), v => v === true, 40)
  const buttons = await p2.evaluate(() => document.querySelectorAll('[data-testid="chat-session-button"]').length)
  const started = await p2.evaluate(() => { try { return Object.keys(localStorage).some(k => /active.?session/i.test(k) && /"status":"running"/.test(localStorage.getItem(k) || '')) } catch { return true } })
  check('7a. with the week unread, the app says it cannot check, with no button, and nothing runs', said === true && buttons === 0 && started === false, { said, buttons, started })
  await ctx2.close()
}

console.log(`\n${ran} checks ran.`)
await browser.close(); server.close()
if (failures) { console.error(`${failures} check(s) failed`); process.exit(1) }
console.log('verify:chat-session-buttons passed: start and finish from the chat, the app answering, Exercise doing the work.')
