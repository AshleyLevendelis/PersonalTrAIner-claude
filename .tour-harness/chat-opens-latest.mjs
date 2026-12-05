// ---------------------------------------------------------------------------
// verify:chat-opens-latest — A LONG CHAT OPENS AT ITS NEWEST MESSAGE (the AI testers' report, 4 Dec 2026, S2 #12).
// A 24-message chat (more than the first page of 20) opened scrolled to the OLDEST message and stayed there, so today's
// question was a "Jump to latest" away; a 3-message chat opened at the bottom. On the whole app (app-boot.html,
// ?chat-stale-offer: yesterday's longer conversation), the chat is opened from Home as he would, twice. PORT 9461.
// ---------------------------------------------------------------------------
import { startDriver } from './driver-kit.mjs'

const d = await startDriver({ port: 9461, page: 'app-boot.html', name: 'chat-opens-latest' })
const { ev, check, until, wait, go, shoot, finish } = d
const where = () => ev(`(() => { const s = document.querySelector('[data-testid="chat-scroller"]'); if (!s) return null; const groups = s.querySelectorAll('[data-testid="chat-group"]').length; return { top: Math.round(s.scrollTop), max: Math.round(s.scrollHeight - s.clientHeight), groups } })()`)

for (const n of [1, 2]) {
  await go(`&slow=0&chat-stale-offer&clear-storage&n=${n}`)
  check(`${n}a. the app is up`, (await until(() => ev(`!!document.querySelector('[data-testid="home-so-far"]')`), v => v === true, 120)) === true)
  await wait(1200)
  await ev(`location.hash = '#/tab/chat'`)
  const settled = await until(where, v => !!v && v.groups > 0 && v.max > 0, 60)
  await wait(1500)
  const w = await where()
  check(`${n}b. harness: the chat is long (taller than the screen, more than 20 messages' worth)`, !!w && w.max > 600 && w.groups >= 8, { w, settled })
  check(`${n}c. it opens at the newest message, not the oldest`, !!w && w.max - w.top <= 24, w)
  await shoot(`chat-opens-latest-${n}`)
}
// THE TOUR FROM THE CHAT (the testers' report, 4 Dec 2026, parity: Profile's "Replay the tour" had no chat route). The
// app answers before the coach, so the coach is never asked.
const setText = text => ev(`(() => { const t = document.querySelector('[data-testid="chat-composer"] textarea'); if (!t) return false; const s = Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, 'value').set; s.call(t, ${JSON.stringify(text)}); t.dispatchEvent(new Event('input', { bubbles: true })); return true })()`)
const sendIt = () => ev(`(() => { const b = [...document.querySelectorAll('button')].find(x => /send/i.test(x.getAttribute('aria-label') || '')); if (!b || b.disabled) return false; b.click(); return true })()`)
check('4a. harness: no tour is showing before he asks', (await ev(`!!document.querySelector('[aria-label="App tour"]')`)) === false)
await setText('replay the tour'); await wait(150)
check('4b. he asks the chat to replay the tour', await sendIt())
const tourUp = await until(() => ev(`!!document.querySelector('[aria-label="App tour"]')`), v => v === true, 40)
check('4c. the tour starts', tourUp === true)
check('4d. ...and the chat keeps the app\'s line (behind the tour)', /Opened the app tour\./.test(await ev(`document.querySelector('[data-testid="chat-scroller"]')?.textContent ?? ''`)))
await shoot('chat-opens-tour')
check('3. no uncaught error on the page', (await ev('window.__err ?? null')) === null, await ev('window.__err ?? null'))
await finish('verify:chat-opens-latest PASSED')
