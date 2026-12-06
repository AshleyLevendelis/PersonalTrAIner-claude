// ---------------------------------------------------------------------------
// HIS CONDITIONING WEEK IN THE CHAT (the lead's CSCS ruling, 5 Dec 2026; src/lib/conditioning-week.ts). PORT 9608.
// Muay Thai on Tuesday and Thursday (?sport=). The coach's server is stubbed at the fetch boundary to do what the real
// one does for a sport-conditioning question: return the phone's own `conditioning_turn`, as written. Driven: the answer
// names his real days with the three buttons; "Show me the full week" is answered by the app (no call to the coach);
// "Add these to my plan" builds one card naming every session, with no call to the coach; Apply writes them.
// ---------------------------------------------------------------------------
import { startDriver } from './driver-kit.mjs'

const d = await startDriver({ port: 9608, page: 'chat.html', name: 'conditioning-week', openOfferDetails: true })
const { send, ev, check, until, wait, go, shoot, finish } = d
await send('Emulation.setFocusEmulationEnabled', { enabled: true })
await send('Page.addScriptToEvaluateOnNewDocument', { source: `
  const realFetch = window.fetch
  window.fetch = async (url, init) => {
    if (String(url).includes('chat-gemini')) {
      window.__coachCalls = (window.__coachCalls || 0) + 1
      const body = JSON.parse((init && init.body) || '{}')
      window.__lastTurn = body.context && body.context.conditioning_turn
      const json = b => new Response(JSON.stringify(b), { status: 200, headers: { 'Content-Type': 'application/json' } })
      if (/muay thai cardio/i.test(String(body.message || ''))) return json({ reply: body.context.conditioning_turn })
      return json({ reply: 'Sure.' })
    }
    return realFetch(url, init)
  }
` })
await go('&sport=Tuesday,Thursday')
check('0. the chat is up', (await until(() => ev(`!!document.querySelector('textarea')`), v => v === true, 40)) === true)
const say = async t => {
  await ev(`(() => { const x = document.querySelector('textarea'); const s = Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, 'value').set; s.call(x, ${JSON.stringify(t)}); x.dispatchEvent(new Event('input', { bubbles: true })) })()`)
  await wait(300)
  return ev(`(() => { const b = [...document.querySelectorAll('button')].find(x => /send/i.test(x.getAttribute('aria-label') || '')); if (!b || b.disabled) return false; b.click(); return true })()`)
}
const body = () => ev('document.body.innerText')
const after = async marker => { const t = await body(); return t.slice(t.lastIndexOf(marker) + marker.length) }
const tap = label => ev(`(() => { const b = [...document.querySelectorAll('button')].filter(x => (x.textContent || '').trim() === ${JSON.stringify(label)}).pop(); if (!b || b.disabled) return false; b.click(); return true })()`)
const lastCard = () => ev(`(() => { const c = [...document.querySelectorAll('[data-testid="proposal-card"]')].pop(); return c ? c.innerText.replace(/\\s+/g, ' ') : null })()`)
const calls = () => ev('window.__coachCalls || 0')

console.log('\n1. His question gets the app\'s week, naming his days\n')
const Q = 'What would you add to my training to improve my muay thai cardio and on which days?'
check('1a. he asks', await say(Q))
const reply = await until(() => after(Q), t => /Want me to add/.test(t), 60)
check('1b. the answer names his classes and the easy days, at talk-test pace', /Muay Thai on Tuesday and Thursday/.test(reply) && /Easy: \w+day/.test(reply) && /talk through/.test(reply), reply.slice(0, 500))
check('1c. two classes: nothing hard added', /nothing hard gets added/.test(reply) && !/Hard, \w+day/.test(reply), reply.slice(0, 500))
check('1d. no zone, no flush, no grappling', !/\bzones?\b|\bflush|\bgrappl/i.test(reply))
const buttons = await ev(`[...document.querySelectorAll('button')].map(b => (b.textContent || '').trim()).filter(t => ['Add these to my plan', 'Show me the full week', 'Not now'].includes(t))`)
check('1e. the three buttons', JSON.stringify(buttons) === JSON.stringify(['Add these to my plan', 'Show me the full week', 'Not now']), buttons)
await shoot('conditioning-week-answer')

console.log('\n2. "Show me the full week" is the app\'s\n')
const c0 = await calls()
check('2a. he taps it', await tap('Show me the full week'))
const week = await until(() => after('Show me the full week'), t => /Sunday:/.test(t), 40)
check('2b. seven days, his class days as his hard sessions, the guardrail', ['Monday:', 'Tuesday:', 'Wednesday:', 'Thursday:', 'Friday:', 'Saturday:', 'Sunday:'].every(x => week.includes(x)) && /Tuesday: Muay Thai \(your hard session\)/.test(week) && /slow down/.test(week), week.slice(0, 600))
check('2c. ...without a call to the coach', (await calls()) === c0, { before: c0, after: await calls() })
await shoot('conditioning-week-full')

console.log('\n3. "Add these to my plan": one card, every session, no coach call\n')
const c1 = await calls()
check('3a. he taps it', await tap('Add these to my plan'))
const card = await until(lastCard, v => !!v && /sessions to your plan|session to your plan/i.test(v), 60)
const easyDays = [...(reply.matchAll(/Easy: ([A-Za-z ,]+?), 30-45/g))].map(m => m[1])[0] ?? ''
check('3b. the card names each easy day the answer named', !!card && easyDays.split(/ and |, /).filter(Boolean).every(x => card.includes(x)), { card, easyDays })
check('3c. ...and was built with no call to the coach', (await calls()) === c1, { before: c1, after: await calls() })
await shoot('conditioning-week-card')
check('3d. Apply', await tap('Apply'))
const done = await until(() => after('Add these to my plan'), t => /Added|on your plan|Done/i.test(t), 60)
const written = await ev(`(() => { const w = (window.__fakeDb.mesocycle_weeks || []).find(w => w.week_number === (window.__liveWeek ?? 1)) || (window.__fakeDb.mesocycle_weeks || [])[0]; return w ? (w.days || []).filter(d => d.plannedActivity && d.plannedActivity.activity === 'Easy aerobic base').map(d => d.day) : null })()`)
check('3e. the easy sessions are on the plan, on those days', Array.isArray(written) && written.length > 0 && written.every(x => easyDays.includes(x)), { written, easyDays, done: done.slice(0, 200) })

await finish()
