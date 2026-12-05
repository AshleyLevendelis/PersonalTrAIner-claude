// ---------------------------------------------------------------------------
// THE COACH READS THE WATER TARGET AS SAVED, NOT AS IT WAS WHEN THE APP OPENED (the lead's review of Batch 2 item 2,
// 5 Dec 2026). Nutrition's own "Water target ... Edit" saved to the database and never told the app, so the chat's card
// read the old target ("It's 2 litres now" after he had set 2.5) and its Undo, checking the target was still as the card
// left it, passed after a Nutrition edit and put the old number back over his.
// The whole app (app-boot.html): the target is changed through Nutrition's REAL box, then the chat's card, Apply, a
// second change on Nutrition, and Undo. The coach is stubbed at the fetch boundary (no model call). PORT 9731.
// ---------------------------------------------------------------------------
import { startDriver } from './driver-kit.mjs'

const d = await startDriver({ port: 9731, page: 'app-boot.html', name: 'chat-water-live', timeoutMs: 300_000 })
const { send, ev, check, until, wait, go, clickAt, shoot, finish } = d
await send('Page.addScriptToEvaluateOnNewDocument', { source: `
  const realFetch = window.fetch
  window.fetch = async (url, init) => {
    if (String(url).includes('chat-gemini')) {
      const said = String(JSON.parse((init && init.body) || '{}').message || '')
      return new Response(JSON.stringify({ reply: '', proposal: { kind: 'propose_water_target', rawArgs: { ml: 9999, origin_verbatim_quote: said } } }), { status: 200, headers: { 'Content-Type': 'application/json' } })
    }
    return realFetch(url, init)
  }
` })
const btn = re => `[...document.querySelectorAll('button')].find(b => ${re}.test((b.textContent || '').trim()))`
const stored = () => ev(`(window.__fakeDb?.fitness_profiles ?? [])[0]?.water_target_ml ?? null`)
const text = () => ev(`document.body.innerText`)

// Nutrition's own editor: the targets row opens "How your targets are set", whose Water target row has Edit / Save.
async function setOnNutrition(ml, { keepOpen = false } = {}) {
  await ev(`location.hash = '#/tab/nutrition'`); await wait(1800)
  await clickAt(`document.querySelector('[data-targets-row]')`); await wait(900)
  await clickAt(`[...document.querySelectorAll('button')].find(b => /ml\\s*Edit$/.test((b.textContent || '').trim()))`); await wait(400)
  await ev(`(() => { const x = document.querySelector('input[aria-label="Daily water target in millilitres"]'); const s = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set; s.call(x, ${JSON.stringify(String(ml))}); x.dispatchEvent(new Event('input', { bubbles: true })) })()`)
  await wait(200)
  await clickAt(btn('/^Save$/')); await wait(900)
  if (keepOpen) return
  await ev(`document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }))`); await wait(600)
}
const say = async t => {
  await ev(`location.hash = '#/tab/chat'`); await wait(1200)
  await ev(`(() => { const x = document.querySelector('textarea'); const s = Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, 'value').set; s.call(x, ${JSON.stringify(t)}); x.dispatchEvent(new Event('input', { bubbles: true })) })()`)
  await wait(300)
  await ev(`(() => { const b = [...document.querySelectorAll('button')].find(x => /send/i.test(x.getAttribute('aria-label') || '')); b && !b.disabled && b.click() })()`)
  await wait(2500)
}
const lastCard = () => ev(`(() => { const c = [...document.querySelectorAll('[data-testid="proposal-card"]')].pop(); return c ? c.innerText : null })()`)

await go('')
check('1. the app is up', (await until(() => ev(`!!document.querySelector('[data-testid="home-so-far"]')`), v => v === true, 120)) === true)
await wait(1500)
if (await ev(`!!(${btn('/^Not now$/')})`)) { await clickAt(btn('/^Not now$/')); await wait(500) }

await setOnNutrition(2500)
check('2. Nutrition\'s own Save stores 2500 ml', (await stored()) === 2500, await stored())

await say('set my water target to 3 litres')
const card = await until(lastCard, v => !!v && /water target/i.test(v), 40)
check('3. the coach\'s card reads the target Nutrition just saved: "It\'s 2.5 litres now"', !!card && /Set your water target to 3 litres a day\? It's 2\.5 litres now\./.test(card), card)
await shoot('chat-water-live-card')
await say('set my water target to 2.5 litres')
check('4. the target he set on Nutrition is never "2 litres" to the coach: asking for 2.5 is "already"', /Your water target is already 2\.5 litres\./.test(await text()), (await text()).slice(-300))

await say('ok set my water target to 3 litres')
await until(lastCard, v => !!v && /water target to 3 litres/i.test(v), 40)
await clickAt(`[...document.querySelectorAll('button')].filter(x => /^Apply$/i.test(x.textContent.trim())).pop()`); await wait(1800)
check('5. Apply saves 3000 ml', (await stored()) === 3000, await stored())

await setOnNutrition(2800)
check('6. changed again on Nutrition: 2800 ml', (await stored()) === 2800, await stored())
await ev(`location.hash = '#/tab/chat'`); await wait(1200)
await clickAt(`[...document.querySelectorAll('button')].filter(x => /^Undo$/i.test(x.textContent.trim())).pop()`); await wait(1800)
check('7. Undo refuses in words, because the target has changed since', /Your water target has changed since, so I left it as it is\./.test(await text()), (await text()).slice(-300))
check('8. ...and leaves Nutrition\'s 2800 ml, never the card\'s 2500 back over it', (await stored()) === 2800, await stored())

await setOnNutrition(30000, { keepOpen: true })
const rangeMsg = await ev(`(() => { const p = document.querySelector('[data-testid="water-target-range"]'); if (!p) return null; const r = p.getBoundingClientRect(); const box = (p.closest('[role="dialog"]') || document.documentElement).getBoundingClientRect(); return { text: p.innerText, inView: r.width > 0 && r.top >= Math.max(0, box.top) && r.bottom <= Math.min(innerHeight, box.bottom) } })()`)
check('9. one range: Nutrition refuses 30 litres in the app\'s words, beside the box, in sight, and saves nothing', (await stored()) === 2800 && !!rangeMsg && rangeMsg.inView && /The app sets water targets between 1 and 6 litres a day/.test(rangeMsg.text), { stored: await stored(), rangeMsg })
await shoot('chat-water-live-range')
// NEVER A SILENT CLOSE (the lead's re-review): an empty box says what it wants and stays open.
await ev(`(() => { const x = document.querySelector('input[aria-label="Daily water target in millilitres"]'); const s = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set; s.call(x, ''); x.dispatchEvent(new Event('input', { bubbles: true })) })()`)
await clickAt(btn('/^Save$/')); await wait(600)
const typeMsg = await ev(`document.querySelector('[data-testid="water-target-range"]')?.innerText ?? null`)
check('10. an empty box says "Type the target in ml" and stays open, nothing saved', /Type the target in ml, like 2500\./.test(typeMsg ?? '') && (await ev(`!!document.querySelector('input[aria-label="Daily water target in millilitres"]')`)) === true && (await stored()) === 2800, { typeMsg, stored: await stored() })

await finish('The coach reads the water target as Nutrition saved it, and its Undo never writes over a newer one.')
