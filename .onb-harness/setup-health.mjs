// ---------------------------------------------------------------------------
// SETUP'S HEALTH AND TRAINING SCREEN (his ruling 25 Dec 2026; docs/plans/setup-health-and-training-screen.md), on the real
// setup screen with the coach scripted (scripted.tsx, state=health). One screen, three questions, the first two answered by
// his own taps; the approved GP and 999 message; and nothing the coach says can answer it. ?theme for paper.
// ---------------------------------------------------------------------------
import { writeFileSync, mkdirSync } from 'fs'
import { ownBrowser, wait } from './own-browser.mjs'
const { origin, send, ev, evj, check, section, finish } = await ownBrowser({ dist: new URL('./dist/', import.meta.url).pathname, index: '/.onb-harness/scripted.html', ports: [9980, 9989] })
const OUT = new URL('../docs/design/setup-health-2026-12-25/built/', import.meta.url).pathname
mkdirSync(OUT, { recursive: true })
const shot = async name => { const r = await send('Page.captureScreenshot', { format: 'png' }); if (r.result?.data) writeFileSync(`${OUT}${name}.png`, Buffer.from(r.result.data, 'base64')) }
const card = `document.querySelector('[data-slot-card="healthSymptoms"]')`
const tap = async label => {
  const b = await evj(`(() => { const el = [...(${card}?.querySelectorAll('button') ?? [])].find(b => (b.getAttribute('aria-label') ?? b.textContent ?? '').trim() === ${JSON.stringify(label)}); if (!el) return null; el.scrollIntoView({ block: 'center' }); const r = el.getBoundingClientRect(); return { x: r.x + r.width / 2, y: r.y + r.height / 2 } })()`)
  if (!b) { console.log(`     (nothing to tap: ${label})`); return }
  for (const type of ['mousePressed', 'mouseReleased']) await send('Input.dispatchMouseEvent', { type, x: b.x, y: b.y, button: 'left', clickCount: 1, buttons: type === 'mousePressed' ? 1 : 0 })
  await wait(180)
}
const on = label => evj(`(() => { const b = [...(${card}?.querySelectorAll('button') ?? [])].find(b => (b.textContent ?? '').trim() === ${JSON.stringify(label)}); return b ? (b.getAttribute('aria-pressed') ?? b.getAttribute('aria-checked')) : null })()`)
const nextOff = () => evj(`${card}?.querySelector('[data-slot-next]')?.disabled ?? null`)
const values = () => evj(`(JSON.parse(localStorage.getItem('fitplan_onboarding_draft') || 'null') ?? {}).values ?? {}`)
const open = async (q = '') => { await send('Page.navigate', { url: `${origin}/?state=health&n=${Math.random()}${q}` }); await wait(1800) }
const GP = "Please see your GP before you start training, and don't push through any of these. If you get chest pain that doesn't go away, call 999.Until your GP has said you're fine to train, I'll start you with easy walks."

await section(1, 'Nothing is chosen for him, and there is no way past it', async () => {
  await open()
  check('1a. the title is the app\'s, whatever the coach wrote', (await evj(`document.querySelector('[data-onboarding-question]')?.textContent`)) === 'Quick check before I plan anything', await evj(`document.querySelector('[data-onboarding-question]')?.textContent`))
  check('1b. ...with why it asks', (await evj(`document.querySelector('[data-setup-why]')?.textContent`)) === 'So your plan starts at the right level for you.')
  check('1c. all three questions are on it', (await evj(`[...(${card}?.querySelectorAll('h3') ?? [])].map(h => h.textContent)`))?.length === 3)
  check('1d. nothing is ticked', (await evj(`${card}?.querySelectorAll('[aria-pressed=true],[aria-checked=true]').length`)) === 0)
  check('1e. Next waits', (await nextOff()) === true)
  check('1f. no Skip on this screen', (await evj(`[...document.querySelectorAll('button')].filter(b => /^skip/i.test((b.textContent ?? '').trim())).length`)) === 0)
  check('1g. every button takes a thumb', (await evj(`[...(${card}?.querySelectorAll('button') ?? [])].every(b => b.getBoundingClientRect().height >= 44)`)) === true, await evj(`[...(${card}?.querySelectorAll('button') ?? [])].map(b => Math.round(b.getBoundingClientRect().height))`))
  check('1h. nothing runs off the side of the phone', (await evj(`document.documentElement.scrollWidth <= innerWidth`)) === true)
  await shot('dark-empty')
})
await section(2, 'A symptom shows the approved message, word for word, and "None" takes it away', async () => {
  await tap('Chest pain or tightness')
  check('2a. the message', (await evj(`document.querySelector('[data-testid="gp-first-message"]')?.textContent`)) === GP)
  await shot('dark-ticked')
  await tap('None of these')
  check('2b. "None" clears the symptom and the message', (await on('Chest pain or tightness')) === 'false' && (await on('None of these')) === 'true' && (await evj(`!!document.querySelector('[data-testid="gp-first-message"]')`)) === false)
  check('2c. the second question still holds Next', (await nextOff()) === true)
  await tap('Dizzy spells or fainting')
  check('2d. a symptom clears "None"', (await on('None of these')) === 'false' && (await on('Dizzy spells or fainting')) === 'true')
})
await section(3, 'The sport is optional, and half an answer to it waits', async () => {
  await tap('Not at the moment')
  check('3a. the two answered, Next is ready with the sport empty', (await nextOff()) === false)
  await ev(`(() => { const i = document.getElementById('hs-sport'); i.focus(); Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set.call(i, 'Football'); i.dispatchEvent(new Event('input', { bubbles: true })) })()`); await wait(200)
  check('3b. a sport with no days waits', (await nextOff()) === true)
  await tap('Tuesday'); await tap('Thursday'); await tap('Hard')
  check('3c. with its days it is ready', (await nextOff()) === false)
  await shot('dark-sport')
})
await section(4, 'Next keeps all three', async () => {
  await ev(`window.__onbQueue.push(${JSON.stringify({ reply: 'Thanks. Which days can you train?', actions: [{ name: 'present_slot', args: { slot_key: 'trainingDays' } }] })})`)
  await tap('Next →'); await wait(1200)
  const v = await values()
  check('4a. the symptom', JSON.stringify(v?.healthSymptoms) === '["dizzy"]', v?.healthSymptoms)
  check('4b. how often he trains', v?.currentTraining === 'none', v?.currentTraining)
  const sport = (() => { try { return JSON.parse(v?.otherSports)[0] } catch { return null } })()
  check('4c. the sport, its days and that it is hard', sport?.name === 'Football' && sport?.days?.join() === 'Tuesday,Thursday' && sport?.intensity >= 0.7, v?.otherSports)
  check('4d. the card has gone', (await evj(`!!${card}`)) === false)
})
await section(5, 'The coach cannot answer it for him', async () => {
  await open()
  await ev(`window.__onbQueue.push(${JSON.stringify({ reply: 'Great, noted.', actions: [{ name: 'set_slot', args: { slot_key: 'healthSymptoms', value: 'none' } }, { name: 'set_slot', args: { slot_key: 'currentTraining', value: 'three_plus' } }] })})`)
  await ev(`(document.querySelector('textarea') ?? [...document.querySelectorAll('input')].filter(i => i.id !== 'hs-sport').pop()).focus()`)
  await send('Input.insertText', { text: 'what is a deload' }); await wait(250)
  for (const type of ['rawKeyDown', 'char', 'keyUp']) await send('Input.dispatchKeyEvent', { type, key: 'Enter', code: 'Enter', windowsVirtualKeyCode: 13, ...(type === 'char' ? { text: '\r' } : {}) })
  await wait(1500)
  const v = await values()
  check('5a. its turn was taken', (await evj(`window.__onbQueue.length`)) === 0)
  check('5b. nothing is recorded', (v?.healthSymptoms ?? []).length === 0 && !v?.currentTraining, [v?.healthSymptoms, v?.currentTraining])
  check('5c. the card is still there to answer', (await evj(`!!${card}`)) === true)
})
await section(6, 'On paper', async () => {
  await open(); await ev(`document.documentElement.setAttribute('data-canvas', 'light'); document.documentElement.setAttribute('data-theme', 'azure')`)
  const ids = await evj(`[...document.styleSheets].flatMap(s => { try { return [...s.cssRules] } catch { return [] } }).map(r => r.selectorText ?? '').filter(t => /data-canvas="?light/.test(t)).length`)
  check('6a. the app has a light canvas to draw it on', ids > 0, ids)
  await tap('Chest pain or tightness'); await shot('light-ticked')
  check('6b. the message is there too', (await evj(`document.querySelector('[data-testid="gp-first-message"]')?.textContent`)) === GP)
})
finish('The health screen asks, waits, keeps his own answers and says the approved words.')
