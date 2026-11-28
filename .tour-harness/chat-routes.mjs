// ---------------------------------------------------------------------------
// ITEM 1 OF ADVISE-THEN-ALLOW (28 Nov 2026): four settings the screen could change and the coach could not, now on the
// coach through the screen's own planners and saves. PORT 9993, the chat page with ?routes=1 (the real controllers and
// App-shaped saves, recorded on window). The model is stubbed at the fetch boundary; whether it calls these tools is
// the exam's. Each route: the card, Apply writes through the screen's road, Undo puts it back (the rebuild has none),
// and a refusal is words with no card.
// ---------------------------------------------------------------------------
import { startDriver } from './driver-kit.mjs'

const d = await startDriver({ port: 9993, page: 'chat.html', name: 'chat-routes', openOfferDetails: true })
const { send, ev, check, until, wait, go, shoot, finish } = d
await send('Emulation.setFocusEmulationEnabled', { enabled: true })
await send('Page.addScriptToEvaluateOnNewDocument', { source: `
  const realFetch = window.fetch
  window.fetch = async (url, init) => {
    if (String(url).includes('chat-gemini')) {
      const said = String(JSON.parse((init && init.body) || '{}').message || '')
      const json = b => new Response(JSON.stringify(b), { status: 200, headers: { 'Content-Type': 'application/json' } })
      const p = (kind, a) => json({ reply: '', proposal: { kind, rawArgs: { ...a, origin_verbatim_quote: said } } })
      if (/higher protein/i.test(said)) return p('propose_macro_split', { split: 'higher protein' })
      if (/exactly 200/i.test(said)) return p('propose_macro_split', { split: '200 g protein' })
      if (/cooked for me at work/i.test(said)) return p('propose_meals_elsewhere', { slot: 'lunch', days: ['weekdays'], mode: 'set' })
      if (/two cardio days/i.test(said)) return p('propose_cardio_days', { days: 2 })
      if (/freestyle tomorrow/i.test(said)) return p('propose_freestyle_day', { day: 'tomorrow', want: 'freestyle' })
      return json({ reply: 'Sure.' })
    }
    return realFetch(url, init)
  }
` })
await go('&routes=1&daymove=1')
check('0. the chat is up', (await until(() => ev(`!!document.querySelector('textarea')`), v => v === true, 40)) === true)
const say = async t => {
  await ev(`(() => { const x = document.querySelector('textarea'); const s = Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, 'value').set; s.call(x, ${JSON.stringify(t)}); x.dispatchEvent(new Event('input', { bubbles: true })) })()`)
  await wait(300)
  return ev(`(() => { const b = [...document.querySelectorAll('button')].find(x => /send/i.test(x.getAttribute('aria-label') || '')); if (!b || b.disabled) return false; b.click(); return true })()`)
}
const cards = () => ev(`document.querySelectorAll('[data-testid="proposal-card"]').length`)
const lastCard = () => ev(`(() => { const c = [...document.querySelectorAll('[data-testid="proposal-card"]')].pop(); return c ? c.innerText.replace(/\\s+/g, ' ') : null })()`)
const body = () => ev('document.body.innerText')
const tap = label => ev(`(() => { const b = [...document.querySelectorAll('button')].filter(x => (x.textContent || '').trim() === ${JSON.stringify(label)}).pop(); if (!b || b.disabled) return false; b.click(); return true })()`)
const rec = () => ev('JSON.stringify(window.__routes ?? null)').then(s => JSON.parse(s ?? 'null'))
const tail = async n => (await body()).slice(-n)

console.log('\n1. The macro split: the planner\'s card, Apply through the save, Undo back\n')
check('1a. he asks', await say('can I switch to higher protein'))
const c1 = await until(lastCard, v => !!v && /Higher protein/i.test(v), 60)
check('1b. the card names the preset and its grams before and after', !!c1 && /Protein: \d+ g → \d+ g/.test(c1), c1)
check('1c. ...and says calories stay', /Calories stay at about/.test(c1 ?? ''), c1)
await shoot('chat-routes-split-card')
check('1d. Apply', await tap('Apply'))
await until(tail.bind(null, 600), t => /Switched/.test(t), 60)
const r1 = await rec()
check('1e. the save got the preset patch', r1?.macroSplit?.[0]?.macro_split_preset === 'higher_protein', r1)
check('1f. Undo', await tap('Undo'))
const r1b = await until(rec, v => (v?.macroSplit?.length ?? 0) >= 2, 40)
check('1g. Undo saved the split as it was (no preset)', r1b?.macroSplit?.[1] && r1b.macroSplit[1].macro_split_preset !== 'higher_protein', r1b)

console.log('\n2. An exact gram figure: refused in words, no card\n')
const n2 = await cards()
check('2a. he asks for exactly 200 g', await say('give me exactly 200 g protein'))
const t2 = await until(body, t => /custom split/i.test(t.slice(t.lastIndexOf('exactly 200'))), 60)
check('2b. the reply points at the custom split', /custom split/i.test(t2.slice(t2.lastIndexOf('exactly 200'))), t2.slice(-300))
check('2c. no card', (await cards()) === n2)

console.log('\n3. Meals cooked for him: through the same controller Profile uses\n')
check('3a. he says it', await say('lunch is cooked for me at work on weekdays'))
const c3 = await until(lastCard, v => !!v && /cooked for you/i.test(v), 60)
check('3b. the card says lunch, Monday to Friday', !!c3 && /lunch/i.test(c3) && /Mon/i.test(c3), c3)
check('3c. Apply', await tap('Apply'))
const r3 = await until(rec, v => !!v?.elsewhere, 40)
check('3d. the controller saved lunch on five weekdays', JSON.stringify(r3?.elsewhere?.lunch) === '[1,2,3,4,5]', r3)
check('3e. Undo', await tap('Undo'))
const r3b = await until(rec, v => !(v?.elsewhere?.lunch?.length), 40)
check('3f. Undo put lunch back to none', !(r3b?.elsewhere?.lunch?.length), r3b)

console.log('\n4. Cardio days: Profile\'s own offer words, Apply rebuilds, no Undo\n')
check('4a. he asks', await say('give me two cardio days a week'))
const c4 = await until(lastCard, v => !!v && /cardio days/i.test(v), 60)
check('4b. the card changes cardio days to 2', !!c4 && /cardio days to 2/i.test(c4), c4)
await shoot('chat-routes-cardio-card')
check('4c. Apply', await tap('Apply'))
const r4 = await until(rec, v => (v?.cardioDays?.length ?? 0) > 0, 40)
check('4d. the save got 2', r4?.cardioDays?.[0] === 2, r4)
await wait(800)
const t4 = await tail(500)
check('4e. Rebuilt, and no Undo on a rebuild', /Rebuilt/.test(t4) && !(await ev(`(() => { const r = [...document.querySelectorAll('button')].filter(x => (x.textContent || '').trim() === 'Undo'); return r.some(b => b.getBoundingClientRect().top > window.innerHeight - 400 && !b.disabled) })()`)), t4)

console.log('\n5. Freestyle tomorrow: the screen\'s own controller\n')
check('5a. he asks', await say('let me go freestyle tomorrow'))
const c5 = await until(lastCard, v => !!v && /freestyle/i.test(v), 60)
check('5b. the card says tomorrow and protein and calories', !!c5 && /tomorrow/i.test(c5) && /protein and calories/.test(c5), c5)
check('5c. Apply', await tap('Apply'))
const t5 = await until(tail.bind(null, 600), t => /Tomorrow is freestyle|didn't save|Nothing was applied/.test(t), 60)
check('5d. the receipt is the screen\'s own words', /Tomorrow is freestyle/.test(t5), t5)
await shoot('chat-routes-freestyle')
await finish()
