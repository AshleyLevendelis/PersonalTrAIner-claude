// ---------------------------------------------------------------------------
// ONE EXERCISE'S SETS, REPS OR WEIGHT, BY CHAT (advise, then allow, item 12's coach half; his ruling 28 Nov 2026).
// PORT 9965. "Make it 8 sets" comes back as a card with the screen's own cost line, Just today / Whole block, and
// Apply writes it; a weight over his kit's limit is refused in words and no card is built. The model is stubbed at the
// fetch boundary; whether the coach calls this tool is the exam's.
// ---------------------------------------------------------------------------
import { startDriver } from './driver-kit.mjs'

const d = await startDriver({ port: 9965, page: 'chat.html', name: 'chat-exercise-dose', openOfferDetails: true })
const { send, ev, check, until, wait, go, shoot, finish } = d
await send('Emulation.setFocusEmulationEnabled', { enabled: true })
await send('Page.addScriptToEvaluateOnNewDocument', { source: `
  const realFetch = window.fetch
  window.fetch = async (url, init) => {
    if (String(url).includes('chat-gemini')) {
      const said = String(JSON.parse((init && init.body) || '{}').message || '')
      const json = b => new Response(JSON.stringify(b), { status: 200, headers: { 'Content-Type': 'application/json' } })
      const ex = window.__firstLoadedLift
      if (/8 sets/i.test(said)) return json({ reply: '', proposal: { kind: 'propose_exercise_dose', rawArgs: { exercise: ex, sets: 8, origin_verbatim_quote: said } } })
      if (/harder/i.test(said)) return json({ reply: '', proposal: { kind: 'propose_exercise_dose', rawArgs: { exercise: ex, sets: 6, origin_verbatim_quote: said } } })
      if (/go heavier on/i.test(said)) { const d = new Date(String(window.__todayStr) + 'T12:00:00Z').toLocaleDateString('en-GB', { weekday: 'long', timeZone: 'UTC' }); return json({ reply: '', proposal: { kind: 'propose_volume_change', rawArgs: { day: d, direction: 'heavier', scope: 'today', origin_verbatim_quote: said } } }) }
      if (/900/.test(said)) return json({ reply: '', proposal: { kind: 'propose_exercise_dose', rawArgs: { exercise: ex, weight_kg: 900, scope: 'today', origin_verbatim_quote: said } } })
      return json({ reply: 'Sure.' })
    }
    return realFetch(url, init)
  }
` })
await go('')
check('0. the chat is up', (await until(() => ev(`!!document.querySelector('textarea')`), v => v === true, 40)) === true)
const ex = await ev('window.__firstLoadedLift ?? null')
check('0a. today has a loaded lift', typeof ex === 'string', ex)
const say = async t => {
  await ev(`(() => { const x = document.querySelector('textarea'); const s = Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, 'value').set; s.call(x, ${JSON.stringify(t)}); x.dispatchEvent(new Event('input', { bubbles: true })) })()`)
  await wait(300)
  return ev(`(() => { const b = [...document.querySelectorAll('button')].find(x => /send/i.test(x.getAttribute('aria-label') || '')); if (!b || b.disabled) return false; b.click(); return true })()`)
}
const cards = () => ev(`document.querySelectorAll('[data-testid="proposal-card"]').length`)
const lastCard = () => ev(`(() => { const c = [...document.querySelectorAll('[data-testid="proposal-card"]')].pop(); return c ? c.innerText.replace(/\\s+/g, ' ') : null })()`)
const body = () => ev('document.body.innerText')

console.log('\n1. "Make it 8 sets": the card, the cost first, both scopes\n')
check('1a. he asks', await say(`make ${ex} 8 sets`))
const c1 = await until(lastCard, v => !!v && /Want me to change/.test(v), 60)
check('1b. a card comes back to change it', !!c1 && c1.includes(ex), (await body()).slice(-300))
check('1c. ...the screen’s own cost line ("more than the N your plan gives")', /8 sets is more than the \d+ your plan gives/.test(c1 ?? ''), c1)
check('1d. ...the sets go to 8 on the card, with their unit', /\d+ sets → 8 sets/.test(c1 ?? ''), c1)
check('1d2. ...and the decline says what he keeps', /Keep \d+ sets/.test(c1 ?? ''), c1)
check('1e. ...Just today and Whole block offered', /Just today/.test(c1 ?? '') && /Whole block/.test(c1 ?? ''), c1)
await shoot('chat-exercise-dose-card')
check('1f. Just today', await ev(`(() => { const b = [...document.querySelectorAll('button')].filter(x => (x.textContent || '').trim() === 'Just today').pop(); if (!b || b.disabled) return false; b.click(); return true })()`))
const done = await until(body, t => /Changed/.test(t.slice(-600)) || /couldn't/i.test(t.slice(-400)), 60)
check('1g. it is changed, and the receipt says the new numbers', /Changed/.test(done.slice(-600)) && /8 × /.test(done.slice(-600)), done.slice(-400))
await shoot('chat-exercise-dose-applied')

console.log('\n2. A weight over his kit: refused in words, no card\n')
const n = await cards()
check('2a. he asks for 900 kg', await say(`put ${ex} at 900 kg today`))
await until(body, t => /900/.test(t.slice(t.lastIndexOf('900 kg today') + 12)), 60)
await wait(800)
const t2 = await body()
const reply2 = t2.slice(t2.lastIndexOf('900 kg today') + 12)
check('2b. no card is built', (await cards()) === n, await cards())
check('2c. the reply says why, naming the limit', /\d+\s?kg/.test(reply2) && reply2.trim().length > 30, reply2.slice(0, 300))
await shoot('chat-exercise-dose-refused')
console.log('\n3. A number he never said: asked, never written\n')
const n3 = await cards()
check('3a. he asks for it harder, no number', await say(`make ${ex} a bit harder`))
const asked = await until(body, t => /What numbers do you want for/.test(t), 60)
check('3b. the app asks for his numbers, no card', /What numbers do you want for/.test(asked) && (await cards()) === n3, asked.slice(-200))

console.log('\n4. "Heavier on <lift>" reaches the lift, never the whole day (his device test B7)\n')
const n4 = await cards()
check('4a. he asks to go heavier on one lift', await say(`can I go heavier on ${ex} today?`))
const t4 = await until(body, t => /That's the weight on/.test(t), 60)
check('4b. no day-volume card is built from the coach\'s volume tool', (await cards()) === n4, await cards())
check('4c. the app names the lift and asks the weight', new RegExp(`That's the weight on ${ex.replace(/[()]/g, '.')}`).test(t4) && /Tell me the weight you want/.test(t4), t4.slice(-300))
await finish()
