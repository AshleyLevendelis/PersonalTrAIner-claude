// ---------------------------------------------------------------------------
// A PROFILE ANSWER TAKEN BACK FROM THE CHAT, AFTER ITS REBUILD (the lead's review of Batch 2 item 3, 5 Dec 2026). The
// chat's Apply runs Profile's save, which raises Profile's own rebuild offer for recovery. Its Undo had put the answer
// back and said nothing about a plan already rebuilt for the new one. Now: with the plan rebuilt, Undo says so and the
// rebuild is offered back for the old answer; declined first, Undo is a plain put-back with no offer.
// The whole app (app-boot.html); the coach stubbed at the fetch boundary (no model call). PORT 9735.
// ---------------------------------------------------------------------------
import { startDriver } from './driver-kit.mjs'

const d = await startDriver({ port: 9735, page: 'app-boot.html', name: 'chat-profile-undo', timeoutMs: 420_000 })
const { send, ev, check, until, wait, go, clickAt, shoot, finish } = d
await send('Page.addScriptToEvaluateOnNewDocument', { source: `
  const realFetch = window.fetch
  window.fetch = async (url, init) => {
    if (String(url).includes('chat-gemini')) {
      const said = String(JSON.parse((init && init.body) || '{}').message || '')
      if (/session/.test(said)) return new Response(JSON.stringify({ reply: '', proposal: { kind: 'propose_session_length', rawArgs: { minutes: '30-45', origin_verbatim_quote: said } } }), { status: 200, headers: { 'Content-Type': 'application/json' } })
      if (/experience|advanced/.test(said)) return new Response(JSON.stringify({ reply: '', proposal: { kind: 'propose_profile_answer', rawArgs: { field: 'experience', value: 'advanced', origin_verbatim_quote: said } } }), { status: 200, headers: { 'Content-Type': 'application/json' } })
      return new Response(JSON.stringify({ reply: '', proposal: { kind: 'propose_profile_answer', rawArgs: { field: 'recovery', value: /low/.test(said) ? 'low' : 'high', origin_verbatim_quote: said } } }), { status: 200, headers: { 'Content-Type': 'application/json' } })
    }
    return realFetch(url, init)
  }
` })
const btn = re => `[...document.querySelectorAll('button')].find(b => ${re}.test((b.textContent || '').trim()))`
const stored = () => ev(`(window.__fakeDb?.fitness_profiles ?? [])[0]?.recovery_capacity ?? null`)
const text = () => ev(`document.body.innerText`)
const dialog = () => ev(`(() => { const d = [...document.querySelectorAll('[role="dialog"]')].pop(); return d ? d.innerText : null })()`)
const say = async t => {
  await ev(`location.hash = '#/tab/chat'`); await wait(1000)
  await ev(`(() => { const x = document.querySelector('textarea'); const s = Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, 'value').set; s.call(x, ${JSON.stringify(t)}); x.dispatchEvent(new Event('input', { bubbles: true })) })()`)
  await wait(300)
  await ev(`(() => { const b = [...document.querySelectorAll('button')].find(x => /send/i.test(x.getAttribute('aria-label') || '')); b && !b.disabled && b.click() })()`)
  await wait(2500)
}
const lastCard = () => ev(`(() => { const c = [...document.querySelectorAll('[data-testid="proposal-card"]')].pop(); return c ? c.innerText : null })()`)
const tapLast = re => ev(`(() => { const b = [...document.querySelectorAll('button')].filter(x => ${re}.test(x.textContent.trim()) && !x.disabled).pop(); if (!b) return false; b.click(); return true })()`)

await go('')
check('1. the app is up', (await until(() => ev(`!!document.querySelector('[data-testid="home-so-far"]')`), v => v === true, 120)) === true)
await wait(1500)
if (await ev(`!!(${btn('/^Not now$/')})`)) { await clickAt(btn('/^Not now$/')); await wait(500) }
// A known starting answer, set through the app's own profile patch (input, never the thing under test).
await ev(`(window.__fakeDb.fitness_profiles[0].recovery_capacity = 'moderate')`)
const was = await stored()

// A. DECLINED: Apply, "Leave it as it is", Undo: a plain put-back, no offer.
await say('change my recovery to high, I am sleeping well now')
check('A1. the card', !!(await until(lastCard, v => !!v && /recovery/i.test(v), 40)))
await tapLast('/^Apply$/'); await wait(1800)
check('A2. Apply saves high', (await stored()) === 'high', await stored())
const offerA = await until(dialog, v => !!v && /Rebuild your plan around this recovery\?/.test(v), 30)
check('A3. Profile\'s own rebuild offer comes up', !!offerA, offerA)
await clickAt(`document.querySelector('[data-testid="rebuild-leave"]')`); await wait(800)
check('A4. "Leave it as it is" closes it', !(await dialog()), await dialog())
await tapLast('/^Undo$/'); await wait(1800)
check('A5. Undo puts the old answer back', (await stored()) === was, await stored())
check('A6. ...with no rebuild offer (the plan was never rebuilt for the new answer)', !(await dialog()), await dialog())

// B. REBUILT: Apply, "Rebuild my plan", Close, Undo: said, and the rebuild offered back for the old answer.
await say('ok change my recovery to high again')
check('B1. the card', !!(await until(lastCard, v => !!v && /recovery/i.test(v), 40)))
await tapLast('/^Apply$/'); await wait(1800)
check('B2. the offer, and he rebuilds', !!(await until(dialog, v => !!v && /Rebuild your plan around this recovery\?/.test(v), 30)) && await tapLast('/^Rebuild my plan$/'))
const done = await until(() => ev(`!!document.querySelector('[data-testid="rebuild-done"]')`), v => v === true, 120)
check('B3. the plan is rebuilt', done === true)
await clickAt(`document.querySelector('[data-testid="rebuild-done-close"]')`); await wait(800)
await tapLast('/^Undo$/'); await wait(2000)
check('B4. Undo puts the old answer back', (await stored()) === was, await stored())
const t = await text()
check('B5. ...and says the plan was rebuilt for the new answer and is offered back', /Your recovery capacity is back to "Getting by"\. Your plan was rebuilt for the new answer, so I've offered to rebuild it again for this one\./.test(t), t.slice(-400))
const offerB = await until(dialog, v => !!v && /Rebuild your plan around this recovery\?/.test(v), 30)
check('B6. ...and the rebuild IS offered, for the answer he has now', !!offerB, offerB)
await shoot('chat-profile-undo-rebuilt')

// C. ANOTHER CARD'S REBUILD IS NOT THIS CARD'S (the lead's re-review, 5 Dec 2026): card B sets recovery low and he
// rebuilds; card C sets it high and he leaves it; Undo on C puts low back and offers nothing, because the plan was
// never rebuilt for C's answer (the old ref remembered ANY rebuild of that field and offered it back).
if (await dialog()) { await clickAt(`document.querySelector('[data-testid="rebuild-leave"]')`); await wait(600) }
await say('change my recovery to low, I am stressed and sleeping badly')
await until(lastCard, v => !!v && /recovery/i.test(v) && /low|Stretched/i.test(v), 40)
await tapLast('/^Apply$/'); await wait(1800)
check('C1. card B: recovery low, and he rebuilds for it', (await stored()) === 'low' && !!(await until(dialog, v => !!v && /Rebuild your plan around this recovery\?/.test(v), 30)) && await tapLast('/^Rebuild my plan$/'))
check('C2. ...rebuilt', (await until(() => ev(`!!document.querySelector('[data-testid="rebuild-done"]')`), v => v === true, 120)) === true)
await clickAt(`document.querySelector('[data-testid="rebuild-done-close"]')`); await wait(800)
await say('now change my recovery to high, sleeping well again')
await until(lastCard, v => !!v && /recovery/i.test(v) && /rested|high/i.test(v), 40)
await tapLast('/^Apply$/'); await wait(1800)
check('C3. card C: recovery high, and he leaves the plan as it is', (await stored()) === 'high' && !!(await until(dialog, v => !!v, 30)))
await clickAt(`document.querySelector('[data-testid="rebuild-leave"]')`); await wait(800)
await tapLast('/^Undo$/'); await wait(2000)
check('C4. Undo on card C puts low back', (await stored()) === 'low', await stored())
check('C5. ...and offers no rebuild: B\'s rebuild is not C\'s', !(await dialog()) && !/back to "Stretched thin"\. Your plan was rebuilt/.test((await text()).slice(-600)), { dialog: await dialog(), tail: (await text()).slice(-300) })

// D. THE PLAN REPLACED SINCE (the lead's fourth review): card D sets recovery low and he rebuilds; then a different change
// rebuilds the plan (his sessions to 30-45 minutes, from now on); Undo on card D puts the answer back and offers no
// rebuild, because the plan is no longer the one D's rebuild made.
await say('change my recovery to high, sleeping well again')
await until(lastCard, v => !!v && /recovery/i.test(v), 40); await tapLast('/^Apply$/'); await wait(1500)
if (await dialog()) { await clickAt(`document.querySelector('[data-testid="rebuild-leave"]')`); await wait(600) }
await say('change my recovery to low, I am stressed and sleeping badly')
await until(lastCard, v => !!v && /recovery/i.test(v) && /Stretched|low/i.test(v), 40)
await tapLast('/^Apply$/'); await wait(1800)
check('D1. card D: low, and he rebuilds for it', (await stored()) === 'low' && !!(await until(dialog, v => !!v && /recovery/.test(v), 30)) && await tapLast('/^Rebuild my plan$/'))
check('D2. ...rebuilt', (await until(() => ev(`!!document.querySelector('[data-testid="rebuild-done"]')`), v => v === true, 120)) === true)
await clickAt(`document.querySelector('[data-testid="rebuild-done-close"]')`); await wait(800)
const dUndo = await ev(`[...document.querySelectorAll('button')].filter(x => /^Undo$/i.test(x.textContent.trim()) && !x.disabled).length`)
await say('make my sessions 30-45 minutes from now on')
const sCard = await until(lastCard, v => !!v && /30-45|45 min|session/i.test(v), 40)
check('D3. a session-length card (a rebuild of its own)', !!sCard, sCard)
await tapLast('/^Apply$/'); await wait(3000)
if (await dialog()) { await clickAt(`document.querySelector('[data-testid="rebuild-leave"]')`); await wait(600) }
// Card D's Undo is the one before the session-length receipt's.
await ev(`(() => { const bs = [...document.querySelectorAll('button')].filter(x => /^Undo$/i.test(x.textContent.trim()) && !x.disabled); bs[bs.length - 2]?.click() })()`)
await wait(2000)
check('D4. Undo on card D puts high back', (await stored()) === 'high', { stored: await stored(), undos: dUndo })
check('D5. ...and offers no rebuild: the plan was replaced since D\'s rebuild', !(await dialog()) && !/Your plan was rebuilt for the new answer, so I've offered/.test((await text()).slice(-500)), { dialog: await dialog() })

// E. ANOTHER OFFER STILL OPEN: card E1 sets recovery low and he rebuilds; card E2 sets experience and he leaves its offer
// open; Undo on E1 says its rebuild was not offered and leaves E2's offer standing.
await say('change my recovery to low, I am stressed and sleeping badly')
await until(lastCard, v => !!v && /recovery/i.test(v) && /Stretched|low/i.test(v), 40)
await tapLast('/^Apply$/'); await wait(1800)
check('E1. card E1: low, and he rebuilds', (await stored()) === 'low' && !!(await until(dialog, v => !!v && /recovery/.test(v), 30)) && await tapLast('/^Rebuild my plan$/'))
check('E2. ...rebuilt', (await until(() => ev(`!!document.querySelector('[data-testid="rebuild-done"]')`), v => v === true, 120)) === true)
await clickAt(`document.querySelector('[data-testid="rebuild-done-close"]')`); await wait(800)
await say('change my experience to advanced, I have trained for many years')
await until(lastCard, v => !!v && /experience/i.test(v), 40)
await tapLast('/^Apply$/'); await wait(1800)
const e2 = await until(dialog, v => !!v && /experience level/.test(v), 30)
check('E3. card E2: its experience offer is open', !!e2, e2)
await ev(`(() => { const bs = [...document.querySelectorAll('button')].filter(x => /^Undo$/i.test(x.textContent.trim()) && !x.disabled); bs[bs.length - 2]?.click() })()`)
await wait(2000)
check('E4. Undo on E1 puts the recovery back, says its rebuild was not offered', (await stored()) === 'high' && /another rebuild offer is open, so this one was put back without offering a rebuild\./.test(await text()), { stored: await stored() })
check('E5. ...and E2\'s experience offer is still the one open', /experience level/.test((await dialog()) ?? ''), await dialog())
await shoot('chat-profile-undo-kept')

await finish('A profile answer taken back from the chat says what it did to the plan, and offers the rebuild back.')
