// ---------------------------------------------------------------------------
// ONE SET OFF TODAY'S LOG FROM THE CHAT, WITH AN UNDO (Batch 2 item 4, 4 Dec 2026; the app inventory GAP-EXA-01 /
// GAP-CHT-09). The whole app (app-boot.html, ?session-day): two working sets are logged on today's first exercise
// with the big button; in the chat a vague ask lists both sets and makes no card; "delete my last set of X" makes the
// card naming that set; nothing goes before the tap; Apply takes exactly that set off the stored log; Undo puts it back
// with the same numbers. The coach is stubbed at the fetch boundary (no model call). PORT 9689.
// ---------------------------------------------------------------------------
import { startDriver } from './driver-kit.mjs'

const d = await startDriver({ port: 9689, page: 'app-boot.html', name: 'chat-set-delete', timeoutMs: 300_000 })
const { send, ev, check, until, wait, go, clickAt, shoot, finish } = d
await send('Page.addScriptToEvaluateOnNewDocument', { source: `
  const realFetch = window.fetch
  window.fetch = async (url, init) => {
    if (String(url).includes('chat-gemini')) {
      const said = String(JSON.parse((init && init.body) || '{}').message || '')
      const ex = window.__setDeleteExercise || ''
      return new Response(JSON.stringify({ reply: '', proposal: { kind: 'propose_set_delete', rawArgs: { exercise: ex, origin_verbatim_quote: said } } }), { status: 200, headers: { 'Content-Type': 'application/json' } })
    }
    return realFetch(url, init)
  }
` })
const btn = re => `[...document.querySelectorAll('button')].find(b => ${re}.test((b.textContent || '').trim()))`
const rows = name => ev(`(window.__fakeDb?.exercise_set_logs ?? []).filter(r => r.exercise_name === ${JSON.stringify(name)} && !r.is_warmup && !r.deleted_at).map(r => [r.set_number, Number(r.weight_kg), r.reps_completed]).sort((a, b) => a[0] - b[0])`)

await go('&session-day=1')
check('1. the app is up', (await until(() => ev(`!!document.querySelector('[data-testid="home-so-far"]')`), v => v === true, 120)) === true)
await wait(1500)
if (await ev(`!!(${btn('/^Not now$/')})`)) { await clickAt(btn('/^Not now$/')); await wait(500) }
await ev(`location.hash = '#/tab/exercise'`); await wait(2000)
await clickAt(`document.querySelector('[data-testid="hero-start"]')`); await wait(1200)
// Logged with the big button until one exercise holds two working sets (never by name: catalogue packs re-roll it).
const twoOn = `(() => { const c = {}; for (const r of (window.__fakeDb?.exercise_set_logs ?? []).filter(r => !r.is_warmup && !r.deleted_at)) c[r.exercise_name] = (c[r.exercise_name] || 0) + 1; return Object.keys(c).find(k => c[k] >= 2) ?? null })()`
for (let i = 0; i < 8 && !(await ev(twoOn)); i++) { await clickAt(`document.querySelector('[data-next-set-button]')`); await wait(900) }
const from = await ev(twoOn)
const before = from ? await rows(from) : []
check('2. two working sets are logged on today\'s first exercise', !!from && before.length === 2, { from, before })
await ev(`window.__setDeleteExercise = ${JSON.stringify(from)}`)

await ev(`location.hash = '#/tab/chat'`); await wait(1500)
const say = async t => {
  await ev(`(() => { const x = document.querySelector('textarea'); const s = Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, 'value').set; s.call(x, ${JSON.stringify(t)}); x.dispatchEvent(new Event('input', { bubbles: true })) })()`)
  await wait(300)
  await ev(`(() => { const b = [...document.querySelectorAll('button')].find(x => /send/i.test(x.getAttribute('aria-label') || '')); b && !b.disabled && b.click() })()`)
  await wait(2500)
}
const cards = () => ev(`document.querySelectorAll('[data-testid="proposal-card"]').length`)
const c0 = await cards()
await say(`delete a set of ${from}`)
const text1 = await ev(`document.body.innerText`)
check('3. a vague ask lists both sets with their numbers, and makes no card', new RegExp(`Which set of ${from.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}: Set 1 · .* or Set 2 · `).test(text1) && (await cards()) === c0, text1.slice(-300))
await say(`delete my last set of ${from}`)
const card = await until(() => ev(`(() => { const c = [...document.querySelectorAll('[data-testid="proposal-card"]')].pop(); return c ? c.innerText : null })()`), v => !!v && /off today's log/.test(v), 40)
check('4. the card names that set: set 2, with its weight and reps', !!card && card.includes(`Take ${from}: Set 2 · `) && /off today's log\?/.test(card), card)
check('5. nothing is taken off before the tap', JSON.stringify(await rows(from)) === JSON.stringify(before))
await shoot('chat-set-delete-card')
await ev(`(() => { const b = [...document.querySelectorAll('button')].filter(x => /^Apply$/i.test(x.textContent.trim())).pop(); b && b.click() })()`)
await wait(2000)
const afterApply = await rows(from)
check('6. Apply takes exactly set 2 off the stored log', JSON.stringify(afterApply) === JSON.stringify(before.slice(0, 1)), afterApply)
check('7. ...and says so', /Taken off: /.test(await ev(`document.body.innerText`)))
await ev(`(() => { const b = [...document.querySelectorAll('button')].filter(x => /^Undo$/i.test(x.textContent.trim())).pop(); b && b.click() })()`)
await wait(2000)
check('8. Undo puts set 2 back with the same weight and reps', JSON.stringify(await rows(from)) === JSON.stringify(before), await rows(from))
await shoot('chat-set-delete-undone')

// 9. AS THE GRID'S DELETE DOES, THE REST UNDER THAT SET GOES (the lead's review, 5 Dec 2026). A set ticked on the grid's
// own row starts the rest that waits for the next set (the session record, the one engine); the chat takes that set off
// and the rest must go with it.
const record = () => ev(`(() => { try { const k = Object.keys(localStorage).find(k => k.startsWith('fitplan_active_session_v1:')); const m = k ? JSON.parse(localStorage.getItem(k)) : {}; return Object.values(m).sort((a, b) => String(b.lastActivityIso).localeCompare(String(a.lastActivityIso)))[0] ?? null } catch (e) { return null } })()`)
await ev(`location.hash = '#/tab/exercise'`); await wait(1800)
// An exercise with three or more working rows and nothing logged on it yet.
const fresh = await ev(`(() => { const logged = new Set((window.__fakeDb?.exercise_set_logs ?? []).filter(r => !r.deleted_at).map(r => r.exercise_name)); const c = [...document.querySelectorAll('[data-exercise-name]')].find(x => !logged.has(x.getAttribute('data-exercise-name')) && x.querySelectorAll('[data-testid="working-row"]').length >= 3); return c ? c.getAttribute('data-exercise-name') : null })()`)
const cardOf = `[...document.querySelectorAll('[data-exercise-name]')].find(x => x.getAttribute('data-exercise-name') === ${JSON.stringify(fresh)})`
if (fresh) {
  const needs = await ev(`${cardOf}.querySelectorAll('[data-testid="working-row"]')[0].getAttribute('data-needs-weight') === 'true'`)
  if (needs) await ev(`(() => { const i = ${cardOf}.querySelectorAll('[data-testid="working-row"]')[0].querySelector('input'); const s = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set; s.call(i, '10'); i.dispatchEvent(new Event('input', { bubbles: true })) })()`)
  await clickAt(`[...${cardOf}.querySelectorAll('[data-testid="working-row"]')[0].querySelectorAll('button')].find(b => /^save set/i.test(b.getAttribute('aria-label') || ''))`)
  await wait(1200)
}
const rest9 = await record()
check('9a. set 1 ticked on the grid\'s own row: its rest is running, waiting for set 2', !!fresh && !!rest9?.restEndsAt && rest9.restLabel === fresh && rest9.restTargetSetNumber === 2, { fresh, rest: rest9 && { label: rest9.restLabel, next: rest9.restTargetSetNumber } })
await ev(`window.__setDeleteExercise = ${JSON.stringify(fresh)}`)
await ev(`location.hash = '#/tab/chat'`); await wait(1500)
await say(`delete my first set of ${fresh}`)
await until(() => ev(`(() => { const c = [...document.querySelectorAll('[data-testid="proposal-card"]')].pop(); return c ? c.innerText : null })()`), v => !!v && v.includes(`Take ${fresh}: Set 1`), 40)
await ev(`(() => { const b = [...document.querySelectorAll('button')].filter(x => /^Apply$/i.test(x.textContent.trim())).pop(); b && b.click() })()`)
await wait(2000)
const rest9b = await record()
check('9b. the chat takes set 1 off, and the rest that waited on it is cancelled, as the grid\'s own delete does', (await ev(`(window.__fakeDb?.exercise_set_logs ?? []).filter(r => r.exercise_name === ${JSON.stringify(fresh)} && !r.deleted_at).length`)) === 0 && !rest9b?.restEndsAt, rest9b && { ends: rest9b.restEndsAt })

await finish('One set comes off today\'s log from the chat, named first, with an Undo.')
