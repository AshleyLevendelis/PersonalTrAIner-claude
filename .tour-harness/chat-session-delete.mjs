// ---------------------------------------------------------------------------
// DELETE A LOGGED SESSION BY ASKING THE COACH (29 Nov 2026, his ruling "Delete, with Undo"; his live chat:
// "Delete todays logged weight session" got directions to a swipe that does not exist). The coach's card asks Session
// history's own question, nothing is deleted before the tap, Apply deletes the session and its sets, Undo puts back
// exactly what was taken; a past day works, a day with nothing and a day not yet here are refused, a maybe is not carded.
// ---------------------------------------------------------------------------
import { createServer } from 'http'
import { readFileSync, existsSync, writeFileSync } from 'fs'
import { join, extname } from 'path'
import { spawn } from 'child_process'
import { OPEN_OFFER_DETAILS_SCRIPT } from './driver-kit.mjs'

const DIST = new URL('./dist/', import.meta.url).pathname
const T = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css' }
const server = createServer((q, r) => {
  const p = q.url.split('?')[0]
  const page = new URL(q.url, 'http://x').searchParams.get('page') === 'chat' ? '/.tour-harness/chat.html' : '/.tour-harness/real.html'
  const f = join(DIST, p === '/' ? page : p)
  if (!existsSync(f)) { r.writeHead(404); r.end('nf'); return }
  r.writeHead(200, { 'Content-Type': T[extname(f)] ?? 'application/octet-stream' }); r.end(readFileSync(f))
})
await new Promise(r => server.listen(0, r)); const port = server.address().port
const PORT = 9661
const chrome = spawn('/opt/pw-browsers/chromium', ['--headless=new', `--remote-debugging-port=${PORT}`, '--no-sandbox', '--disable-gpu', 'about:blank'], { stdio: 'ignore' })
const wait = ms => new Promise(r => setTimeout(r, ms)); let t
for (let i = 0; i < 80; i++) { try { const l = await fetch(`http://127.0.0.1:${PORT}/json/list`).then(r => r.json()); const g = l.find(x => x.type === 'page'); if (g) { t = g.webSocketDebuggerUrl; break } } catch {} await wait(250) }
const ws = new WebSocket(t); await new Promise(r => ws.addEventListener('open', r, { once: true }))
let id = 0; const pend = new Map(); const pageErrors = []
ws.addEventListener('message', e => {
  const m = JSON.parse(e.data)
  if (m.id && pend.has(m.id)) { pend.get(m.id)(m); pend.delete(m.id) }
  if (m.method === 'Runtime.exceptionThrown') pageErrors.push(m.params?.exceptionDetails?.exception?.description ?? m.params?.exceptionDetails?.text)
})
const send = (m, p = {}) => new Promise(r => { const i = ++id; pend.set(i, r); ws.send(JSON.stringify({ id: i, method: m, params: p })) })
const ev = async x => (await send('Runtime.evaluate', { expression: x, returnByValue: true, awaitPromise: true })).result?.result?.value
const shoot = async name => { const s = await send('Page.captureScreenshot', { format: 'png' }); writeFileSync(new URL(`./${name}.png`, import.meta.url).pathname, Buffer.from(s.result.data, 'base64')) }
await send('Page.enable'); await send('Runtime.enable')
// His "One line, numbers on tap" (17 Nov 2026): this driver reads what an offer SAYS, so it opens Details as he would.
// The folded default itself is held by verify:offer-text (1e-1f).
await send('Page.addScriptToEvaluateOnNewDocument', { source: OPEN_OFFER_DETAILS_SCRIPT })
await send('Emulation.setDeviceMetricsOverride', { width: 390, height: 844, deviceScaleFactor: 2, mobile: true })
await send('Emulation.setFocusEmulationEnabled', { enabled: true })

let failures = 0
let ran = 0
const check = (name, ok, detail) => {
  ran++
  if (ok) console.log(`    ✓ ${name}`)
  else { failures++; console.error(`    ✗ ${name}${detail !== undefined ? ` — ${JSON.stringify(detail).slice(0, 460)}` : ''}`) }
}

const J = JSON.stringify
const pointAt = async at => { for (const type of ['mouseMoved', 'mousePressed', 'mouseReleased']) await send('Input.dispatchMouseEvent', { type, x: at.x, y: at.y, button: type === 'mouseMoved' ? 'none' : 'left', clickCount: 1 }) }
const centreOf = expr => ev(`(() => { const n = ${expr}; if (!n) return null; n.scrollIntoView({ block: 'center' }); const r = n.getBoundingClientRect(); return r.width ? { x: r.x + r.width / 2, y: r.y + r.height / 2 } : null })()`)
const tapExpr = async expr => { const at = await centreOf(expr); if (!at) return false; await wait(150); const again = await centreOf(expr); await pointAt(again ?? at); await wait(500); return true }
const q = sel => `document.querySelector(${J(sel)})`
const byText = (text, tag = 'button') => `[...document.querySelectorAll(${J(tag)})].reverse().find(b => (b.textContent || '').replace(/\\s+/g, ' ').trim() === ${J(text)})`
/** RE-ANCHORED 31 Oct 2026 (Exercise 2a): the two ways to add are at the foot, each one tap — "Add exercise", and
 *  "I also did…" for work off the plan. Asked for by what they do, never by their words. */
const openAddChoice = async label => tapExpr(q(/unplanned/i.test(label) ? '[data-testid="add-unplanned"]' : '[data-testid="add-exercise"]'))
const until = async (expr, ms = 8000) => { const t0 = Date.now(); let v = await ev(expr); while (!v && Date.now() - t0 < ms) { await wait(200); v = await ev(expr) } return v }
const typeText = async text => { for (const ch of String(text)) { await send('Input.dispatchKeyEvent', { type: 'keyDown', text: ch, key: ch }); await send('Input.dispatchKeyEvent', { type: 'keyUp', key: ch }) } await wait(250) }
const texts = sel => ev(`[...document.querySelectorAll(${J(sel)})].map(n => n.innerText.replace(/\\s+/g, ' ').trim())`)

let loads = 0
const db = expr => ev(`(() => { const d = window.__fakeDb; return ${expr} })()`)
// Every column as stored, but created_at: the harness's fake database fills it on insert (the real one does too), and
// the fixture's seeded row was written without one. Every other value must come back exactly.
// A set has no `date` of its own in the real table (its day is its session's), so the page's own rows' copy is left out.
const stored = id => db(`(() => { const canon = r => Object.fromEntries(Object.keys(r).filter(k => k !== 'created_at').sort().filter(k => k !== 'date' || !('session_id' in r)).map(k => [k, r[k]])); return JSON.stringify({ s: (d.workout_sessions ?? []).filter(r => r.id === ${J(id)}).map(canon), x: (d.exercise_set_logs ?? []).filter(r => r.session_id === ${J(id)}).sort((a, b) => String(a.id).localeCompare(String(b.id))).map(canon) }) })()`)
const sessionRows = id => db(`(d.workout_sessions ?? []).filter(r => r.id === ${J(id)}).length`)
const setRows = id => db(`(d.exercise_set_logs ?? []).filter(r => r.session_id === ${J(id)}).length`)
const SHORT = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']
const titleOf = iso => { const d = new Date(`${iso}T12:00:00Z`); return `${d.toLocaleDateString('en-GB', { weekday: 'long', timeZone: 'UTC' })} ${d.getUTCDate()} ${SHORT[d.getUTCMonth()]}` }
const isoPlus = (iso, n) => { const d = new Date(`${iso}T12:00:00Z`); d.setUTCDate(d.getUTCDate() + n); return d.toISOString().slice(0, 10) }

// THE COACH, STUBBED AT THE FETCH BOUNDARY: it reaches for propose_session_delete with the day the message names
// (what the deployed coach would send). Which session that day holds, what the card says and what Apply and Undo do
// are the app's own.
await send('Page.addScriptToEvaluateOnNewDocument', { source: `
  const realFetch = window.fetch
  window.fetch = async (url, init) => {
    const u = String(url)
    if (u.includes('chat-gemini')) {
      const said = String(JSON.parse((init && init.body) || '{}').message || '')
      const out = p => new Response(JSON.stringify({ reply: '', proposal: p }), { status: 200, headers: { 'Content-Type': 'application/json' } })
      const plus = n => { const d = new Date(window.__todayStr + 'T12:00:00Z'); d.setUTCDate(d.getUTCDate() + n); return d.toISOString().slice(0, 10) }
      const q = said
      if (/last wednesday/i.test(said)) return out({ kind: 'propose_session_delete', rawArgs: { date: plus(-7), origin_verbatim_quote: q } })
      if (/yesterday/i.test(said)) return out({ kind: 'propose_session_delete', rawArgs: { date: plus(-1), origin_verbatim_quote: q } })
      if (/tomorrow/i.test(said)) return out({ kind: 'propose_session_delete', rawArgs: { date: plus(1), origin_verbatim_quote: q } })
      if (/delete/i.test(said)) return out({ kind: 'propose_session_delete', rawArgs: { date: window.__todayStr, origin_verbatim_quote: q } })
      return new Response(JSON.stringify({ reply: 'Got it.' }), { status: 200, headers: { 'Content-Type': 'application/json' } })
    }
    return realFetch(url, init)
  }
` })
const setValue = `(el, v) => { const proto = window.HTMLTextAreaElement.prototype; Object.getOwnPropertyDescriptor(proto, 'value').set.call(el, v); el.dispatchEvent(new Event('input', { bubbles: true })) }`
const say = async text => {
  await ev(`(() => { const t = document.querySelector('textarea'); if (t) (${setValue})(t, ${J(text)}) })()`)
  await wait(300)
  return ev(`(() => { const b = [...document.querySelectorAll('button')].find(x => /send/i.test(x.getAttribute('aria-label') || '')); if (!b || b.disabled) return false; b.click(); return true })()`)
}
const loadChat = async (extra = '') => {
  await send('Page.navigate', { url: `http://127.0.0.1:${port}/?page=chat&day=done&earlier=60${extra}&n=${++loads}` })
  return until(`!!document.querySelector('textarea')`, 15000)
}
const offer = () => ev(`(() => { const c = [...document.querySelectorAll('[data-testid="proposal-card"]')].pop(); if (!c) return null;
  return { status: c.getAttribute('data-card-status'), text: c.innerText.replace(/\\s+/g, ' '), btns: [...c.querySelectorAll('button:not([data-listen]):not([data-report-reply]):not([data-testid="offer-details-toggle"])')].map(b => (b.textContent || '').trim()) } })()`)
const pendingOffer = () => until(`(() => { const c = [...document.querySelectorAll('[data-testid="proposal-card"]')].pop(); return !!c && c.getAttribute('data-card-status') === 'pending' })()`, 15000)
const pendingCount = () => db(`(d.pending_actions ?? []).filter(r => r.kind === 'propose_session_delete').length`)

console.log('\nDELETE A LOGGED SESSION, BY ASKING (his ruling 29 Nov 2026, "Delete, with Undo")\n')

console.log("  A. Today's session")
check('A0. the chat is up', !!(await loadChat()))
const today = await ev('window.__todayStr')
const working = await db(`(d.exercise_set_logs ?? []).filter(r => r.session_id === 'sess-today' && !r.is_warmup && !Number(r.drop_index ?? 0)).length`)
check('A1. the fixture has a finished session today with sets', (await sessionRows('sess-today')) === 1 && working > 1, { working })
const before = await stored('sess-today')
check('A2. he asks, in his words from the device check', await say('Delete todays logged weight session'))
await pendingOffer()
const o = await offer()
const question = `Want me to delete ${titleOf(today)}'s session, ${working} sets?`
check(`A3. the card asks, naming the day and its sets: "${question}"`, (o?.text ?? '').includes(question), o?.text)
check('A4. ...never a direction to a screen', !/Tools tab|swipe|head over/i.test(o?.text ?? ''), o?.text)
check('A5. NOTHING IS DELETED BEFORE THE TAP', (await sessionRows('sess-today')) === 1 && (await setRows('sess-today')) === working)
await shoot('chat-session-delete-offer')
const apply = (o?.btns ?? []).find(b => b !== 'Not now' && !/^Keep/.test(b))
check('A6. Apply taps', !!apply && await tapExpr(byText(apply)), o?.btns)
await until(`/Session deleted/.test(document.body.innerText)`, 8000)
await wait(800)
check('A7. the session and every one of its sets are gone', (await sessionRows('sess-today')) === 0 && (await setRows('sess-today')) === 0, { s: await sessionRows('sess-today'), x: await setRows('sess-today') })
const receiptText = await ev('document.body.innerText')
check(`A8. the receipt says "Session deleted · ${titleOf(today)}'s session", its sets, and "deleted" only once`, new RegExp(`Session deleted\\W+${titleOf(today)}'s session\\W+${working} sets`).test(receiptText) && !new RegExp(`${titleOf(today)}'s session deleted`).test(receiptText), receiptText.slice(-300))
check("A9. the other day's session is untouched", (await sessionRows('ws-earlier')) === 1)
await shoot('chat-session-delete-done')
check('A10. Undo taps', await tapExpr(byText('Undo')))
await wait(1800)
check('A11. Undo puts back exactly what was deleted, the session and every set', (await stored('sess-today')) === before, { before: before.slice(0, 160), after: (await stored('sess-today')).slice(0, 160) })

console.log('  A2. A set logged after the card turns it stale, never a bigger delete than it said')
check('A12. a fresh chat', !!(await loadChat()))
const w0 = await db(`(d.exercise_set_logs ?? []).filter(r => r.session_id === 'sess-today' && !r.is_warmup && !Number(r.drop_index ?? 0)).length`)
check('A13. he asks again', await say('Delete todays logged weight session'))
await pendingOffer()
const o3 = await offer()
check(`A14. the card says ${w0} sets`, (o3?.text ?? '').includes(`${w0} sets?`), o3?.text)
await db(`(d.exercise_set_logs.push({ ...d.exercise_set_logs.find(r => r.session_id === 'sess-today'), id: 'ds-late-extra', set_number: 99 }), true)`)
const apply3 = (o3?.btns ?? []).find(b => b !== 'Not now' && !/^Keep/.test(b))
check('A15. Apply taps after one more set is logged', !!apply3 && await tapExpr(byText(apply3)), o3?.btns)
await wait(2500)
check('A16. NOTHING IS DELETED: the card no longer matched the day', (await sessionRows('sess-today')) === 1 && (await setRows('sess-today')) === w0 + 1)
check('A17. ...and the card says so (it is no longer live)', (await ev(`[...document.querySelectorAll('[data-testid="proposal-card"]')].pop()?.getAttribute('data-card-status') ?? null`)) !== 'pending' && !/Session deleted/.test(await ev('document.body.innerText')))

console.log('  B. A day gone by')
check('B0. a fresh chat', !!(await loadChat()))
const lastWed = isoPlus(today, -7)
check('B1. "delete last Wednesday\'s workout"', await say("Delete last Wednesday's workout please"))
await pendingOffer()
const o2 = await offer()
check(`B2. the card names that day and its one set: "Want me to delete ${titleOf(lastWed)}'s session, 1 set?"`, (o2?.text ?? '').includes(`Want me to delete ${titleOf(lastWed)}'s session, 1 set?`), o2?.text)
const apply2 = (o2?.btns ?? []).find(b => b !== 'Not now' && !/^Keep/.test(b))
check('B3. Apply taps', !!apply2 && await tapExpr(byText(apply2)), o2?.btns)
await until(`/Session deleted/.test(document.body.innerText)`, 8000)
await wait(800)
check("B4. that day's session is gone, today's is not", (await sessionRows('ws-earlier')) === 0 && (await setRows('ws-earlier')) === 0 && (await sessionRows('sess-today')) === 1)

console.log('  C. Nothing to delete, or a day not yet here')
check('C0. a fresh chat', !!(await loadChat()))
const pc0 = await pendingCount()
// A DAY NOTE IS NOT A SESSION (the lead's review of round 6, MUST 1): yesterday carries a "missed" mark, a row in the
// same table with no sets. Asking to delete yesterday's session must refuse, and the mark must stay.
await db(`(d.workout_sessions.push({ id: 'note-missed', profile_id: d.workout_sessions[0]?.profile_id, date: ${J(isoPlus(today, -1))}, marked_missed: true, is_completed: false }), true)`)
check('C1. "delete yesterday\'s session" (only a "missed" mark there)', await say("Delete yesterday's session"))
await until(`/nothing to delete/.test(document.body.innerText)`, 8000)
const body1 = await ev('document.body.innerText')
check(`C2. the app says so, naming the day: "There's no weights session logged on ${titleOf(isoPlus(today, -1)).split(' ')[0]}"`, new RegExp(`There's no weights session logged on ${titleOf(isoPlus(today, -1)).split(' ')[0]}, so there's nothing to delete\\.`).test(body1), body1.slice(-300))
check('C3. "delete tomorrow\'s session"', await say("Delete tomorrow's session"))
await until(`/hasn't happened yet/.test(document.body.innerText)`, 8000)
check('C4. a day not yet here is refused plainly', /That day hasn't happened yet, so there's nothing logged on it to take off\./.test(await ev('document.body.innerText')))
check('C5. ...and neither stored an offer, nor touched a session', (await pendingCount()) === pc0 && (await sessionRows('sess-today')) === 1 && (await sessionRows('ws-earlier')) === 1)
check("C6. the day's \"missed\" mark is untouched", (await sessionRows('note-missed')) === 1)

console.log('  D. A maybe is never carded')
const pc1 = await pendingCount()
check('D1. "maybe I should delete today\'s session?"', await say("Maybe I should delete today's session?"))
await wait(3500)
check('D2. no offer is stored for a maybe, and the session stays', (await pendingCount()) === pc1 && (await sessionRows('sess-today')) === 1)

console.log('  E. A testing-week session, and a delete that fails part-way (Builder A, 29 Nov 2026)')
const WEIGHTS_STAY = 'The weights it set for your next weeks stay as they are.'
check('E0. a fresh chat whose week 1 was the testing week', !!(await loadChat('&calib=1')))
check("E1. he asks to delete today's session (week 2)", await say('Delete todays logged weight session'))
await pendingOffer()
const e1 = await offer()
check('E2. a session outside the testing week says nothing about weights', !!e1 && !(e1.text ?? '').includes(WEIGHTS_STAY), e1?.text)
const e1no = (e1?.btns ?? []).find(b => b === 'Not now' || /^Keep/.test(b))
if (e1no) await tapExpr(byText(e1no))
await wait(600)
check('E3. he asks to delete last Wednesday\'s (week 1)', await say("Delete last Wednesday's workout please"))
await pendingOffer()
const e3 = await offer()
check(`E4. the testing-week session's card says, before the tap: "${WEIGHTS_STAY}"`, (e3?.text ?? '').includes(WEIGHTS_STAY), e3?.text)
const earlierBefore = await stored('ws-earlier')
await ev(`window.__failWrite = (t, o) => (t === 'workout_sessions' && o === 'delete') || (t === 'exercise_set_logs' && o === 'insert'); true`)
const applyE = (e3?.btns ?? []).find(b => b !== 'Not now' && !/^Keep/.test(b))
check('E5. Apply taps, with the session row refusing to go and the sets unable to go back', !!applyE && await tapExpr(byText(applyE)), e3?.btns)
await until(`/Only part of it was deleted/.test(document.body.innerText)`, 8000)
await wait(800)
await ev('window.__failWrite = undefined; true')
check('E6. it says it is half done, in the delete\'s own words', /Only part of it was deleted, and it couldn't all be put back\. Tap Undo to put the rest back\./.test(await ev('document.body.innerText')))
check('E7. ...and the card keeps an Undo', await until(`[...document.querySelectorAll('button')].some(b => (b.textContent || '').trim() === 'Undo')`, 5000))
check('E8. Undo taps', await tapExpr(byText('Undo')))
await wait(2000)
check('E9. ...and Undo finishes the put-back: every row as it was', (await stored('ws-earlier')) === earlierBefore, { before: earlierBefore.slice(0, 160), after: (await stored('ws-earlier')).slice(0, 160) })

check('no uncaught error on any page', pageErrors.length === 0, pageErrors)
ws.close(); chrome.kill(); server.close()
console.log(`\n${ran} checks ran. ${failures === 0 ? 'A logged session is deleted by asking, named before the tap, and Undo puts it back.' : `${failures} check(s) FAILED.`}\n`)
process.exit(failures > 0 ? 1 : 0)
