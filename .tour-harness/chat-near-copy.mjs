// ---------------------------------------------------------------------------
// A NEAR-COPY BY CHAT (his ruling 28 Nov 2026, "Yes, with a note"; it reverses 3 Nov's "Searchable, log-only" for
// adding and swapping). PORT 9964. "Swap X for paused bench press" and "add a paused bench press" used to be refused
// ("one to log, not to plan"); now the card comes back with the screen's own note naming the plan's own choice, and
// Apply puts it in. The model is stubbed at the fetch boundary; whether the coach calls the tool is the exam's.
// ---------------------------------------------------------------------------
import { startDriver } from './driver-kit.mjs'

const d = await startDriver({ port: 9964, page: 'chat.html', name: 'chat-near-copy', openOfferDetails: true })
const { send, ev, check, until, wait, go, shoot, finish } = d
await send('Emulation.setFocusEmulationEnabled', { enabled: true })
await send('Page.addScriptToEvaluateOnNewDocument', { source: `
  const realFetch = window.fetch
  window.fetch = async (url, init) => {
    if (String(url).includes('chat-gemini')) {
      const said = String(JSON.parse((init && init.body) || '{}').message || '')
      const json = b => new Response(JSON.stringify(b), { status: 200, headers: { 'Content-Type': 'application/json' } })
      const old = (window.__todaysExercises || [])[1]
      if (/^swap|do it anyway/i.test(said)) return json({ reply: '', proposal: { kind: 'propose_exercise_swap', rawArgs: { day: '', old_item: old, new_item: 'Paused Bench Press', scope: 'today', origin_verbatim_quote: said } } })
      if (/^add/i.test(said)) return json({ reply: '', proposal: { kind: 'propose_exercise_add', rawArgs: { day: '', item: 'Pendlay Row', scope: 'today', origin_verbatim_quote: said } } })
      return json({ reply: 'Sure.' })
    }
    return realFetch(url, init)
  }
` })
await go('')
check('0. the chat is up', (await until(() => ev(`!!document.querySelector('textarea')`), v => v === true, 40)) === true)
const old = await ev('(window.__todaysExercises || [])[1] ?? null')
check('0a. today has a second exercise to swap', typeof old === 'string', old)
const say = async t => {
  await ev(`(() => { const x = document.querySelector('textarea'); const s = Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, 'value').set; s.call(x, ${JSON.stringify(t)}); x.dispatchEvent(new Event('input', { bubbles: true })) })()`)
  await wait(300)
  return ev(`(() => { const b = [...document.querySelectorAll('button')].find(x => /send/i.test(x.getAttribute('aria-label') || '')); if (!b || b.disabled) return false; b.click(); return true })()`)
}
const cards = () => ev(`document.querySelectorAll('[data-testid="proposal-card"]').length`)
const lastCard = () => ev(`(() => { const c = [...document.querySelectorAll('[data-testid="proposal-card"]')].pop(); return c ? c.innerText.replace(/\\s+/g, ' ') : null })()`)
const body = () => ev('document.body.innerText')
const apply = () => ev(`(() => { const b = [...document.querySelectorAll('button')].filter(x => /^Apply|^Just today/.test((x.textContent || '').trim())).pop(); if (!b || b.disabled) return false; b.click(); return true })()`)

console.log('\n1. Swap for a near-copy: a card with the note, never "one to log"\n')
check('1a. he asks', await say(`swap ${old} for paused bench press today`))
// The app asks what's going on with the lift first (the reason ask); "Do it anyway" is always one tap away.
await until(body, t => /Do it anyway/.test(t), 40)
await ev(`(() => { const b = [...document.querySelectorAll('button')].filter(x => (x.textContent || '').trim() === 'Do it anyway').pop(); if (b) b.click() })()`)
const c1 = await until(lastCard, v => !!v && /Paused Bench Press/.test(v), 60)
check('1b. a card comes back for Paused Bench Press', !!c1, (await body()).slice(-300))
check('1c. ...with the note naming the plan’s own choice', /A version of Barbell Bench Press, priced like it\. Your plan's own choice is Barbell Bench Press; this one goes in because you picked it\./.test(c1 ?? ''), c1)
check('1d. ...and never the old refusal', !/one to log, not to plan/.test(await body()))
await shoot('chat-near-copy-swap')
check('1e. Apply', await apply())
check('1f. it lands', /Swapped|Paused Bench Press/.test((await until(body, t => /Swapped|didn't|couldn't/i.test(t.slice(-500)), 60)).slice(-500)) && !/couldn't|didn't save/i.test((await body()).slice(-300)), (await body()).slice(-300))

console.log('\n2. Add a near-copy by name\n')
const n = await cards()
check('2a. he asks', await say('add a pendlay row today'))
const c2 = await until(lastCard, v => !!v && /Pendlay Row/.test(v), 60)
check('2b. a card comes back for Pendlay Row', !!c2 && (await cards()) > n, (await body()).slice(-300))
check('2c. ...with the note first among its notes', /A version of [^.]+, priced like it\. Your plan's own choice is [^;]+; this one goes in because you picked it\./.test(c2 ?? ''), c2)
await shoot('chat-near-copy-add')
await finish()
