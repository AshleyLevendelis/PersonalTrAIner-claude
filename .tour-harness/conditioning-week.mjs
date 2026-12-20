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
      const said = String(body.message || '')
      // A SCRIPTED TURN (6 Dec 2026): what the deployed coach sent on his live chat, a cardio card, when one is set.
      const scripted = (window.__script || {})[said]
      if (scripted) return json(scripted)
      if (/muay thai cardio/i.test(said)) return json({ reply: body.context.conditioning_turn })
      return json({ reply: 'Sure.' })
    }
    return realFetch(url, init)
  }
` })
// MONDAY AND WEDNESDAY (20 Dec 2026, builder S1): the harness lifts Wed/Fri/Sun/Mon. With the classes on Tuesday and
// Thursday he lifts only BETWEEN them, and since his ruling "Heavy on class days" the best spread puts a heavy leg day on
// Sunday, so Saturday (the day before it) is no longer a free day and the week has none. This section needs a week with
// free days: classes on two lifting days take the leg sessions there, leaving Thursday and Saturday free.
await go('&sport=Monday,Wednesday')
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
check('1b. the answer names his classes and the easy days, at talk-test pace', /Muay Thai on Monday and Wednesday/.test(reply) && /Easy: \w+day/.test(reply) && /talk through/.test(reply), reply.slice(0, 500))
check('1c. two classes: nothing hard added', /nothing hard gets added/.test(reply) && !/Hard, \w+day/.test(reply), reply.slice(0, 500))
check('1d. no zone, no flush, no grappling', !/\bzones?\b|\bflush|\bgrappl/i.test(reply))
// THE ADD BUTTON MATCHES THE QUESTION'S COUNT (6 Dec 2026): "add it" over "Add it to my plan", "add these" over "Add these".
const ADD = /Want me to add it to your plan/.test(reply) ? 'Add it to my plan' : 'Add these to my plan'
const buttons = await ev(`[...document.querySelectorAll('button')].map(b => (b.textContent || '').trim()).filter(t => ['Add it to my plan', 'Add these to my plan', 'Show me the full week', 'Not now'].includes(t))`)
check('1e. the three buttons, the add one matching the question', /Want me to add (it|these) to your plan/.test(reply) && JSON.stringify(buttons) === JSON.stringify([ADD, 'Show me the full week', 'Not now']), { buttons, ADD })
await shoot('conditioning-week-answer')

console.log('\n2. "Show me the full week" is the app\'s\n')
const c0 = await calls()
check('2a. he taps it', await tap('Show me the full week'))
const week = await until(() => after('Show me the full week'), t => /Sunday:/.test(t), 40)
check('2b. seven days, his class days as his hard sessions, the guardrail', ['Monday:', 'Tuesday:', 'Wednesday:', 'Thursday:', 'Friday:', 'Saturday:', 'Sunday:'].every(x => week.includes(x)) && /Monday: Muay Thai \(your hard session\)/.test(week) && /slow down/.test(week), week.slice(0, 600))
check('2c. ...without a call to the coach', (await calls()) === c0, { before: c0, after: await calls() })
await shoot('conditioning-week-full')

console.log('\n3. The add button: one card, every session, no coach call\n')
const c1 = await calls()
check('3a. he taps it', await tap(ADD))
const card = await until(lastCard, v => !!v && /sessions to your plan|session to your plan/i.test(v), 60)
const easyDays = [...(reply.matchAll(/Easy: ([A-Za-z ,]+?), 30-45/g))].map(m => m[1])[0] ?? ''
check('3b. the card names each easy day the answer named', !!card && easyDays.split(/ and |, /).filter(Boolean).every(x => card.includes(x)), { card, easyDays })
check('3c. ...and was built with no call to the coach', (await calls()) === c1, { before: c1, after: await calls() })
await shoot('conditioning-week-card')
check('3d. Apply', await tap('Apply'))
const done = await until(() => after(ADD), t => /Added|on your plan|Done/i.test(t), 60)
const written = await ev(`(() => { const w = (window.__fakeDb.mesocycle_weeks || []).find(w => w.week_number === (window.__liveWeek ?? 1)) || (window.__fakeDb.mesocycle_weeks || [])[0]; return w ? (w.days || []).filter(d => d.plannedActivity && d.plannedActivity.activity === 'Easy aerobic base').map(d => d.day) : null })()`)
check('3e. the easy sessions are on the plan, on those days', Array.isArray(written) && written.length > 0 && written.every(x => easyDays.includes(x)), { written, easyDays, done: done.slice(0, 200) })

console.log('\n7. A typed yes under the app\'s conditioning answer is its card\n')
const c7 = await calls()
check('7a. he asks for the week again', await say('What would you add to my training to improve my muay thai cardio?'))
await until(() => after('What would you add to my training to improve my muay thai cardio?'), t => /Want me to add/.test(t), 60)
const c7b = await calls()
check('7b. he types "yes, add them"', await say('yes, add them'))
const ycard = await until(lastCard, v => !!v && /to your plan/i.test(v), 60)
check('7c. the app\'s card for the week, with no call to the coach for the yes', !!ycard && (await calls()) === c7b, { ycard, before: c7b, after: await calls(), first: c7 })


console.log('\n4. His statement, typo and all, against a coach that cards one session (6 Dec 2026)\n')
// A fresh chat whose Saturday already holds Assault Bike Rounds (?cardioOn=, input only), his classes Tuesday and Thursday.
await go('&sport=Tuesday,Thursday&cardioOn=Saturday')
check('4a. the chat is up again', (await until(() => ev(`!!document.querySelector('textarea')`), v => v === true, 40)) === true)
const live = await ev(`(() => { const w = (window.__fakeDb.mesocycle_weeks || []).find(w => w.week_number === (window.__liveWeek ?? 1)) || (window.__fakeDb.mesocycle_weeks || [])[0]; return w ? w.days.map(d => d.day) : null })()`)
const freeDay = 'Thursday'
const easyDay = 'Saturday'
const HIS = 'I want to fit some cardio in to improve my mauy thai cardio.'
const cardioCard = (day, activity, minutes, rpe, quote) => ({ reply: '', proposal: { kind: 'propose_cardio_session', rawArgs: { day, activity, minutes, target_rpe: rpe, origin_verbatim_quote: quote } } })
await ev(`window.__script = ${JSON.stringify({ [HIS]: cardioCard(freeDay, 'Assault Bike Rounds', 16, 8, HIS) })}`)
const cardsBefore = await ev(`document.querySelectorAll('[data-testid="proposal-card"]').length`)
check('4b. he says it', await say(HIS))
const his = await until(() => after(HIS), t => /hard conditioning|Want me to add|on your plan/.test(t), 60)
check('4c. the answer is the app\'s conditioning week, naming his classes', /Your Muay Thai on Tuesday and Thursday is already your hard conditioning/.test(his), his.slice(0, 400))
check('4d. ...and no card for one session was drawn', (await ev(`document.querySelectorAll('[data-testid="proposal-card"]').length`)) === cardsBefore, { cardsBefore })
await shoot('conditioning-week-typo')

console.log('\n5. A card that would put a session on the day already holding it\n')
const SAME = `put assault bike rounds on ${easyDay}`
await ev(`window.__script = ${JSON.stringify({ [SAME]: cardioCard(easyDay, 'Assault Bike Rounds', 16, 8, SAME) })}`)
const before5 = await ev(`document.querySelectorAll('[data-testid="proposal-card"]').length`)
check('5a. he asks for it', await say(SAME))
const same = await until(() => after(SAME), t => /already has/.test(t), 60)
// (Saturday holds the session, so this week has no free day left: the app's week says so rather than offering one.)
check('5b. the app says it is already on his plan, and adds nothing', new RegExp(`${easyDay} already has Assault Bike Rounds[^\\n]* on your plan, so there's nothing to add`).test(same), same.slice(0, 400))
check('5c. ...offers the conditioning week instead', /Muay Thai on Tuesday and Thursday/.test(same), same.slice(0, 400))
check('5d. ...and draws no card', (await ev(`document.querySelectorAll('[data-testid="proposal-card"]').length`)) === before5)
check('5e. nothing on screen says it replaces itself', !/replaces the assault bike rounds/i.test(same))
await shoot('conditioning-week-already-there')

console.log('\n6. One offer is one card, and a typed yes applies it\n')
const ASK = `Put 20 minutes of easy bike on ${freeDay} please`
const AGAIN = `can you put 20 minutes of easy bike on ${freeDay}`
await ev(`window.__script = ${JSON.stringify({ [ASK]: cardioCard(freeDay, 'Bike', 20, 4, ASK), [AGAIN]: cardioCard(freeDay, 'Bike', 20, 4, AGAIN) })}`)
const live6 = () => ev(`[...document.querySelectorAll('[data-testid="proposal-card"]')].filter(c => [...c.querySelectorAll('button')].some(b => (b.textContent || '').trim() === 'Apply')).length`)
check('6a. he asks', await say(ASK))
await until(lastCard, v => !!v && new RegExp(freeDay).test(v), 60)
check('6b. one live card', (await live6()) === 1, await live6())
check('6c. he asks again, the same session', await say(AGAIN))
await until(() => after(AGAIN), t => new RegExp(freeDay).test(t), 60)
await wait(600)
check('6d. still ONE live card on screen (the same offer is not drawn twice)', (await live6()) === 1, await live6())
const asking6 = await ev(`[...document.querySelectorAll('[data-testid="chat-bubble"]')].filter(b => /Want me to put Bike/.test(b.innerText)).length`)
check('6d2. ...and its question is asked once, not twice', asking6 === 1, asking6)
check('6e. ...and no card turned grey on its first draw', !/This changed since I proposed it/.test(await body()))
const c6 = await calls()
const YES = `Yes, add it to ${freeDay}`
check('6f. he types a yes that restates it', await say(YES))
// The receipt takes the card's own place, above his yes (the card he answered becomes its receipt).
const applied = await until(() => ev(`[...document.querySelectorAll('[data-testid="chat-receipt"]')].map(c => c.innerText).join(' | ')`), t => /Scheduled/.test(t), 60)
check('6g. the card is applied: its receipt', /Scheduled/.test(applied), applied.slice(0, 300))
check('6g2. ...and nothing under his yes asks "Want me to put...?" again', !/Want me to put/.test(await after(YES)), (await after(YES)).slice(0, 300))
const asking = await ev(`[...document.querySelectorAll('[data-testid="chat-bubble"]')].filter(b => /Want me to put Bike/.test(b.innerText)).length`)
const heads = await ev(`(() => { const g = [...document.querySelectorAll('[data-testid="chat-group"][data-role="assistant"]')]; return { all: g.length, empty: g.filter(x => !(x.innerText || '').replace(/PERSONAL TRAINER|Personal TrAIner|\\d{1,2}:\\d{2}\\s*(AM|PM)?/gi, '').trim()).length } })()`)
check('6g4. no coach header is left standing over nothing', heads.all > 3 && heads.empty === 0, heads)
check('6g3. no bubble on screen still asks "Want me to put Bike...?" once it is applied (the receipt says what happened)', asking === 0, asking)
check('6h. ...with no call to the coach', (await calls()) === c6, { before: c6, after: await calls() })
check('6i. ...and no live offer left on screen', (await live6()) === 0, await live6())
const onPlan = await ev(`(() => { const w = (window.__fakeDb.mesocycle_weeks || []).find(w => w.week_number === (window.__liveWeek ?? 1)) || (window.__fakeDb.mesocycle_weeks || [])[0]; const d = w && w.days.find(d => d.day === ${JSON.stringify(freeDay)}); return d && d.plannedActivity ? d.plannedActivity.activity : null })()`)
check('6j. the session is on his plan, on that day', onPlan === 'Bike', { onPlan, live })
await shoot('conditioning-week-typed-yes')

console.log('\n8. A card replaced by a newer offer says so\n')
const FIRST = 'Put 20 minutes of easy bike on Tuesday please'
const SECOND = 'actually make it 30 minutes of easy bike on Tuesday'
await ev(`window.__script = ${JSON.stringify({ [FIRST]: cardioCard('Tuesday', 'Bike', 20, 4, FIRST), [SECOND]: cardioCard('Tuesday', 'Bike', 30, 4, SECOND) })}`)
check('8a. he asks', await say(FIRST))
await until(lastCard, v => !!v && /20 min/.test(v) && /Tuesday/.test(v), 60)
check('8b. he changes it', await say(SECOND))
await until(lastCard, v => !!v && /30 min/.test(v), 60)
await wait(500)
const notes = await ev(`[...document.querySelectorAll('[data-testid="proposal-card"]')].filter(c => /Bike · 20 min/.test(c.innerText)).map(c => (c.querySelector('[data-testid="proposal-stale-note"]') || {}).innerText || null)`)
check('8c. the first card says it was replaced by the newer offer, never "ask me again"', notes.length === 1 && notes[0] === 'Replaced by the newer offer below.', notes)
check('8d. ...and the newer card is live', (await live6()) === 1, await live6())
await shoot('conditioning-week-replaced')

console.log('\n9. One session: the button says "it", like the question, and works\n')
// Four classes a week (?sport=, input only): the app's week holds one easy session (or none, if no free day is left).
await go('&sport=Monday,Tuesday,Wednesday,Thursday')
check('9a. the chat is up again', (await until(() => ev(`!!document.querySelector('textarea')`), v => v === true, 40)) === true)
const Q9 = 'What would you add to my training to improve my muay thai cardio?'
check('9b. he asks', await say(Q9))
const r9 = await until(() => after(Q9), t => /Want me to add|replace a session/.test(t), 60)
const chips9 = await ev(`[...document.querySelectorAll('button')].map(b => (b.textContent || '').trim()).filter(t => /^Add (it|these) to my plan$/.test(t))`)
check('9c. ONE session: "Want me to add it" over "Add it to my plan", never "these"', /Want me to add it to your plan/.test(r9) && JSON.stringify(chips9) === JSON.stringify(['Add it to my plan']), { r9: r9.slice(0, 300), chips9 })
const c9 = await calls()
check('9d. he taps it', await tap('Add it to my plan'))
const card9 = await until(lastCard, v => !!v && /add this session to your plan/i.test(v), 60)
check('9e. the card for that one session, built with no call to the coach', !!card9 && (await calls()) === c9, { card9, before: c9, after: await calls() })
await shoot('conditioning-week-one')

await finish()
