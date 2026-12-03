// ---------------------------------------------------------------------------
//   He asked "How do I do assault bike?" then "Show me a video"; the coach said it couldn't play videos in chat and to tap
//   the How to tab, and no button came (an assault bike is a cardio machine, not in the exercise catalogue). Now: the
//   reply carries "Find a video on YouTube: Assault Bike" (the How to tab's own search), the can't-play sentence is not
//   drawn (the button is the route), "air bike" is an assault bike (never an Air Squat), and a habit or an arbitrary
//   phrase ("skipping breakfast", "recover faster") gets no button. The coach is stubbed at the fetch boundary; every other answer is the app's own. Every check runs every time.
// ---------------------------------------------------------------------------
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
const errors = []
page.on('pageerror', e => errors.push(String(e.message)))
const wait = ms => new Promise(r => setTimeout(r, ms))
let failures = 0, ran = 0
const check = (name, ok, detail) => { ran++; if (ok) console.log(`    ✓ ${name}`); else { failures++; console.error(`    ✗ ${name}${detail !== undefined ? ` — ${JSON.stringify(detail).slice(0, 400)}` : ''}`) } }
const shot = async name => { try { writeFileSync(new URL(`./chat-video-${name}.png`, import.meta.url).pathname, await page.screenshot()) } catch { /* not a check */ } }
const dismissEmail = async () => { const b = page.getByRole('button', { name: /Not now/ }); if (await b.count()) { await b.first().click({ timeout: 3000 }).catch(() => {}); await wait(500) } }
const body = () => page.evaluate(() => document.body.innerText)
const until = async (fn, ok, tries = 40) => { let v; for (let i = 0; i < tries; i++) { v = await fn().catch(() => null); if (ok(v)) return v; await wait(250) } return v }


await page.addInitScript(() => {
  const realFetch = window.fetch
  window.fetch = async (url, init) => {
    if (String(url).includes('chat-gemini')) {
      const said = String(JSON.parse((init && init.body) || '{}').message || '')
      const reply = b => new Response(JSON.stringify(b), { status: 200, headers: { 'Content-Type': 'application/json' } })
      if (/how do i do assault bike/i.test(said)) return reply({ reply: 'Sit tall, push and pull the arms as you drive the pedals, and keep the effort steady.' })
      if (/skipping breakfast|recover faster/i.test(said)) return reply({ reply: 'Short answer: plan it the night before.' })
      if (/clip/i.test(said)) return reply({ reply: "I can't play videos here. Watch the hips." })
      if (/air bike/i.test(said)) return reply({ reply: 'Push and pull the handles in rhythm with the pedals.' })
      if (/video/i.test(said)) return reply({ reply: "I can't play videos in chat, but tap the How to tab on the exercise to see one.\nKeep your chest up and drive through your legs." })
      return reply({ reply: 'Good question.' })
    }
    return realFetch(url, init)
  }
})
const say = async text => {
  await page.evaluate(t => { const a = document.querySelector('textarea'); const s = Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, 'value').set; s.call(a, t); a.dispatchEvent(new Event('input', { bubbles: true })) }, text)
  await wait(300)
  const sent = await page.evaluate(() => { const b = [...document.querySelectorAll('button')].find(x => /send/i.test(x.getAttribute('aria-label') || '')); if (!b || b.disabled) return false; b.click(); return true })
  await wait(2500)
  return sent
}
const videoButtons = () => page.evaluate(() => [...document.querySelectorAll('[data-testid="form-video"]')].map(a => {
  const r = a.getBoundingClientRect()
  return { text: a.textContent.trim(), href: a.getAttribute('href'), target: a.getAttribute('target'), h: Math.round(r.height), inView: r.top >= 0 && r.bottom <= innerHeight }
}))

await page.goto(`${origin}/.tour-harness/chat.html?day=mid`)
await until(() => page.evaluate(() => !!document.querySelector('textarea')), v => v === true, 120)
check('V0. the chat is up', await page.evaluate(() => !!document.querySelector('textarea')))
check('V1. "How do I do assault bike?" is sent', await say('How do I do assault bike?'))
const v1 = await until(videoButtons, v => Array.isArray(v) && v.length >= 1)
check('V2. the how-to carries "Find a video on YouTube: Assault Bike"', v1?.length === 1 && v1[0].text === 'Find a video on YouTube: Assault Bike', v1)
check('V3. "Show me a video" is sent', await say('Show me a video'))
const v2 = await until(videoButtons, v => Array.isArray(v) && v.length >= 2)
check('V4. HIS CASE: the video request carries the button too, for the assault bike he asked about before', v2?.length === 2 && v2[1].text === 'Find a video on YouTube: Assault Bike', v2)
check('V5. ...to the How to tab\'s own YouTube search, in a new tab, a thumb\'s height, on screen', v2?.[1]?.href === 'https://www.youtube.com/results?search_query=Assault%20Bike%20exercise%20form%20tutorial' && v2?.[1]?.target === '_blank' && (v2?.[1]?.h ?? 0) >= 44 && v2?.[1]?.inView, v2?.[1])
const text = await body()
check('V6. "I can\'t play videos in chat" is not drawn under the button', !/can't play videos/i.test(text ?? ''), (text ?? '').slice(-400))
check('V7. ...and the rest of the reply is kept', /Keep your chest up and drive through your legs\./.test(text ?? ''))
await shot('assault-bike')
check('V8. "how do I use an air bike?" is sent', await say('how do I use an air bike?'))
const v3 = await until(videoButtons, v => Array.isArray(v) && v.length >= 3)
check('V9. an air bike is an assault bike, never an Air Squat', v3?.length === 3 && v3[2].text === 'Find a video on YouTube: Assault Bike', v3)
check('V10. a habit and an arbitrary phrase are sent: "how do I avoid skipping breakfast?", "how do I recover faster?", then "show me a video"', await say('how do I avoid skipping breakfast?') && await say('how do I recover faster?') && await say('show me a video'))
const v4 = await videoButtons()
check('V11. none of them gets a video button (skipping is only a skipping rope; a phrase is not an exercise)', v4?.length === 3, v4)
check('V11b. "can I see a clip of the assault bike?" is sent', await say('can I see a clip of the assault bike?'))
const v5 = await until(videoButtons, v => Array.isArray(v) && v.length >= 4)
check('V11c. a clip counts as a video request', v5?.length === 4 && v5[3].text === 'Find a video on YouTube: Assault Bike', v5)
// Read after his clip question only: earlier, a video request with NO button ("recover faster") keeps its sentence, rightly.
check('V11d. "I can\'t play videos here." is not drawn under the clip\'s button either, and the rest is', await body().then(b => { const after = (b ?? '').split('can I see a clip of the assault bike?').pop() ?? ''; return !/can't play videos/i.test(after) && /Watch the hips\./.test(after) }))
check('V12. a plain question gets no video button', await say('did I train well this week?') && (await videoButtons()).length === 4)
check('V13. no page error', errors.length === 0, errors)

console.log(`\n${ran} checks ran.${failures ? ` ${failures} FAILED.` : ' A video request gets the How to tab\'s button, whatever the exercise.'}`)
await browser.close()
server.close()
process.exit(failures > 0 ? 1 : 0)
