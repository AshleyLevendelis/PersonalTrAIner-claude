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
check('3. no uncaught error on the page', (await ev('window.__err ?? null')) === null, await ev('window.__err ?? null'))
await finish('verify:chat-opens-latest PASSED')
