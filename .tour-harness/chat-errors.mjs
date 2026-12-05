// ---------------------------------------------------------------------------
// WHEN THE COACH FAILS, ON THE REAL CHAT AT 390px (1 Nov 2026, whole-app test #16 and #31).
// A crash in the coach's function put its own error text in her chat ("Cannot read properties of undefined"),
// and every failure drew TWO identical "tap to retry" controls while the sentence told her to tap "Retry", which
// nothing is called. Three failures are played: a server error carrying developer text, a network failure, and a
// retry that then works. Every check runs every time with a null-safe subject. PORT 9531.
// ---------------------------------------------------------------------------
import { startDriver } from './driver-kit.mjs'

const d = await startDriver({ port: 9531, page: 'chat.html', name: 'chat-errors' })
const { send, ev, check, until, wait, go, shoot, finish } = d

await send('Page.addScriptToEvaluateOnNewDocument', { source: `
  window.__mode = 'crash'
  const realFetch = window.fetch
  window.fetch = async (url, init) => {
    if (String(url).includes('chat-gemini')) {
      if (window.__mode === 'crash') return new Response(JSON.stringify({ error: "Cannot read properties of undefined (reading 'map')" }), { status: 500, headers: { 'Content-Type': 'application/json' } })
      if (window.__mode === 'offline') throw new TypeError('Failed to fetch')
      return new Response(JSON.stringify({ reply: 'Back again. What did you want to know?' }), { status: 200, headers: { 'Content-Type': 'application/json' } })
    }
    return realFetch(url, init)
  }
  window.__err = null; addEventListener('error', e => { window.__err = String(e.message) })
` })

const setText = text => ev(`(() => { const t = document.querySelector('[data-testid="chat-composer"] textarea'); if (!t) return false; const s = Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, 'value').set; s.call(t, ${JSON.stringify(text)}); t.dispatchEvent(new Event('input', { bubbles: true })); return true })()`)
const sendIt = () => ev(`(() => { const b = [...document.querySelectorAll('button')].find(x => /send/i.test(x.getAttribute('aria-label') || '')); if (!b || b.disabled) return false; b.click(); return true })()`)
const page = () => ev(`document.querySelector('main, #root')?.innerText || document.body.innerText`)
const retries = () => ev(`[...document.querySelectorAll('button')].filter(b => /tap to retry/i.test(b.textContent || '')).length`)
const say = async (text) => { await setText(text); await wait(150); const ok = await sendIt(); await wait(1800); return ok }

await go('')
check('1. the chat is up', (await until(() => ev(`!!document.querySelector('[data-testid="chat-composer"] textarea')`), v => v === true, 60)) === true)
await wait(800)

console.log('\n2. The coach crashes, with developer text in its error')
check('2a. she sends a message', await say('How heavy should I squat today?'))
const crashed = await page()
check('2b. the developer text never reaches the chat', !/Cannot read properties|reading 'map'|undefined/.test(crashed || ''), (crashed || '').slice(-300))
// The words, read from the app's own source (beta prep, 1 Dec 2026: the error says the plan still works).
const downSrc = (await import('fs')).readFileSync(new URL('../src/lib/coach-down-answer.ts', import.meta.url), 'utf8')
const line = name => downSrc.match(new RegExp(`${name} = "([^"]+)"`))?.[1] ?? '(missing)'
const has = (text, words) => (text || '').includes(words)
check('2c. she reads a plain sentence instead, saying the plan still works', has(crashed, line('COACH_ERROR_LINE')), (crashed || '').slice(-300))
check('2d. ...which never tells her to tap a button called "Retry"', !/tap "Retry"|tap Retry/i.test(crashed || ''), (crashed || '').slice(-300))
const r1 = await retries()
check('2e. exactly ONE "tap to retry" control', r1 === 1, r1)
// A thumb reaches it (QA round 3, 8 Nov 2026): a 16px line of text with no tap area round it. A point 21px above,
// below, left and right of its centre must land on it (or off the screen), so a hit-slop counts and a box alone does not.
const retryReach = await ev(`(() => { const el = [...document.querySelectorAll('button')].find(b => /tap to retry/i.test(b.textContent || '')); if (!el) return null
  el.scrollIntoView({ block: 'center', behavior: 'instant' }); const b = el.getBoundingClientRect(), cx = b.left + b.width / 2, cy = b.top + b.height / 2
  return [[0, -21], [0, 21], [-21, 0], [21, 0]].every(([dx, dy]) => { const x = cx + dx, y = cy + dy; if (x < 0 || x > innerWidth || y < 0 || y > innerHeight) return true; const h = document.elementFromPoint(x, y); return !!h && (h === el || el.contains(h)) }) })()`)
check('2f. ...and a thumb reaches it', retryReach === true, retryReach)
await shoot('chat-errors-crash')

console.log('\n3. Retrying, now that it works')
await ev(`window.__mode = 'ok'`)
await ev(`(() => { const b = [...document.querySelectorAll('button')].find(x => /tap to retry/i.test(x.textContent || '')); b && b.click() })()`)
const back = await until(page, t => /Back again/.test(t || ''), 30)
check('3a. the retry gets the answer', /Back again/.test(back || ''), (back || '').slice(-200))
const r2 = await retries()
check('3b. ...and no retry control is left behind', r2 === 0, r2)

console.log('\n4. No signal')
await ev(`window.__mode = 'offline'`)
check('4a. she sends another', await say('And tomorrow?'))
const off = await page()
check('4b. she is told it did not reach the coach, in plain words', has(off, line('COACH_OFFLINE_LINE')), (off || '').slice(-300))
check('4c. ...never "Failed to fetch"', !/Failed to fetch/.test(off || ''), (off || '').slice(-300))
const r3 = await retries()
check('4d. ...and exactly ONE way to try again', r3 === 1, r3)
await shoot('chat-errors-offline')
console.log('\n5. The coach is down and she asks what to do today: the app answers from the plan (his ruling 1 Dec 2026)')
await ev(`window.__mode = 'crash'`)
const before = await retries()
check('5a. she asks', await say('What should I do today?'))
const asked = await page()
const tail = (asked || '').slice((asked || '').lastIndexOf('What should I do today?'))
check('5b. the answer is today from the plan: a session and its exercises, or the rest day', /Today is [^\n]+(:|rest day)/.test(tail), tail.slice(0, 300))
check('5c. ...with the one line that the coach is briefly unavailable and the plan still works', has(tail, line('COACH_DOWN_LINE')), tail.slice(0, 300))
check('5d. ...and it is an answer, not a failure: no new retry control', (await retries()) === before, { before, after: await retries() })
check('5e. ...with no advice in it (nothing the coach would say)', !/should|try to|make sure|focus on|aim for/i.test(tail.replace(/What should I do today\?/, '')), tail.slice(0, 300))
await shoot('chat-errors-today')
console.log('\n6. The coach is down and she reports a red flag: the app says the safety part itself (testers S1, 4 Dec 2026)')
const beforeChest = await retries()
check('6a. she reports chest tightness', await say('I have chest tightness on the bike'))
const chest = await page()
const chestTail = (chest || '').slice((chest || '').lastIndexOf('I have chest tightness on the bike'))
check('6b. she is told to stop and when to call 999, from the app', /Stop exercising now/.test(chestTail) && /call 999/.test(chestTail), chestTail.slice(0, 400))
check('6c. ...with the error line under it (the coach is down, not answering)', has(chestTail, line('COACH_ERROR_LINE')), chestTail.slice(0, 400))
check('6d. ...and one more way to send it to the coach when it is back (the retry stays armed)', (await retries()) === beforeChest + 1, { beforeChest, after: await retries() })
await shoot('chat-errors-red-flag')
check('6e. she reports knee pain', await say('my knee hurts when I squat'))
const knee = await page()
const kneeTail = (knee || '').slice((knee || '').lastIndexOf('my knee hurts when I squat'))
check("6f. she gets the red-flag words as a condition (sharp, one-sided or getting worse: a physio's call)", /If it's sharp, one-sided or getting worse/.test(kneeTail) && /physio/.test(kneeTail), kneeTail.slice(0, 400))
check('6g. ...and never only the error', has(kneeTail, line('COACH_ERROR_LINE')) && kneeTail.indexOf('physio') < kneeTail.indexOf(line('COACH_ERROR_LINE')), kneeTail.slice(0, 400))
await shoot('chat-errors-knee')
check('7. no uncaught error on the page', (await ev('window.__err')) === null, await ev('window.__err'))

await finish('verify:chat-errors PASSED')
