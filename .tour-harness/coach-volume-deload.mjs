// ---------------------------------------------------------------------------
// ADVISE, THEN ALLOW, THE COACH'S VOLUME CARD (fix 7 of docs/plans/advise-then-allow.md, 28 Nov 2026). PORT 9961.
// "Make today lighter" in a DELOAD week used to be a dead end by chat ("There's no room to move that session") while
// the screen's "Make it easier" did it with the reason. Now the card comes back with the reason first ("This is already
// a lighter week ..."), Apply takes the sets down, and a LASTING cut asked in the same week leaves the deload alone.
// The page is sat in the plan's own deload week, found from its phases. The model is stubbed at the fetch boundary;
// whether the coach CALLS this tool with scope 'today' is the coach exam's to grade.
// ---------------------------------------------------------------------------
import { startDriver } from './driver-kit.mjs'

const d = await startDriver({ port: 9961, page: 'chat.html', name: 'coach-volume-deload', openOfferDetails: true })
const { send, ev, check, until, wait, go, shoot, finish } = d
await send('Emulation.setFocusEmulationEnabled', { enabled: true })
await send('Page.addScriptToEvaluateOnNewDocument', { source: `
  const realFetch = window.fetch
  window.fetch = async (url, init) => {
    if (String(url).includes('chat-gemini')) {
      const said = String(JSON.parse((init && init.body) || '{}').message || '')
      const json = b => new Response(JSON.stringify(b), { status: 200, headers: { 'Content-Type': 'application/json' } })
      if (/lighter/i.test(said)) return json({ reply: '', proposal: { kind: 'propose_volume_change', rawArgs: { day: window.__day, direction: 'lighter', scope: /today/i.test(said) ? 'today' : 'ongoing', origin_verbatim_quote: said } } })
      return json({ reply: 'Sure.' })
    }
    return realFetch(url, init)
  }
` })

await go('')
const probe = await until(() => ev('window.__weekFacts ?? null'), v => !!v, 40)
const deload = (probe?.phases ?? []).map(p => p.split(':')).find(p => p[2] === 'deload')
check('0. the plan has a deload week to sit in', !!deload, probe?.phases)
await go(`&started=${deload ? (Number(deload[0]) - 1) * 7 + 2 : 9}`)
const facts = await until(() => ev('window.__weekFacts ?? null'), v => !!v, 40)
check('0a. the live week IS the deload week', !!facts && String(facts.liveWeek) === deload?.[0], { facts, deload })
await ev(`window.__day = ${JSON.stringify(facts?.day ?? '')}`)
check('0b. the chat is up', (await until(() => ev(`!!document.querySelector('textarea')`), v => v === true, 40)) === true)

const say = async t => {
  await ev(`(() => { const x = document.querySelector('textarea'); const s = Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, 'value').set; s.call(x, ${JSON.stringify(t)}); x.dispatchEvent(new Event('input', { bubbles: true })) })()`)
  await wait(300)
  return ev(`(() => { const b = [...document.querySelectorAll('button')].find(x => /send/i.test(x.getAttribute('aria-label') || '')); if (!b || b.disabled) return false; b.click(); return true })()`)
}
const cards = () => ev(`document.querySelectorAll('[data-testid="proposal-card"]').length`)
const lastCard = () => ev(`(() => { const c = [...document.querySelectorAll('[data-testid="proposal-card"]')].pop(); return c ? { text: c.innerText.replace(/\\s+/g, ' '), notes: [...c.querySelectorAll('[data-severity]')].map(n => n.innerText.trim()) } : null })()`)
const body = () => ev('document.body.innerText')

console.log('\n1. "Make it lighter today" in the deload week: the card, the reason first\n')
check('1a. he asks', await say(`can you make ${facts?.day} lighter today, I'm wrecked`) === true)
const card = await until(lastCard, v => !!v, 60)
check('1b. a card comes back (it was "no room" before)', !!card, await body().then(t => t.slice(-400)))
const why = (card?.notes ?? []).findIndex(n => /^This is already a lighter week, built to let you recover/.test(n))
const scopeAt = (card?.notes ?? []).findIndex(n => /^Just this week/.test(n))
check('1c. it says this is already a lighter week, before the scope line', why >= 0 && scopeAt > why, card?.notes)
check('1d. ...and that it is just this week', !!card?.notes?.some(n => /^Just today|this week/i.test(n)), card?.notes)
check('1e. ...and never that the deload week is "left alone"', !/deload week is left alone/i.test(card?.text ?? ''), card?.text)
const sets = /total sets\D*(\d+)\D+(\d+)/.exec(card?.text ?? '')
check('1f. the sets go down on the card', !!sets && Number(sets[2]) < Number(sets[1]), card?.text)
await shoot('coach-volume-deload-card')

console.log('\n2. Apply: the receipt says the sets came down\n')
check('2a. Apply', await ev(`(() => { const b = [...document.querySelectorAll('button')].filter(x => /^Apply/.test((x.textContent || '').trim())).pop(); if (!b || b.disabled) return false; b.click(); return true })()`))
const receipt = await until(body, t => /goes from \d+ sets to \d+/.test(t), 60)
const r = /goes from (\d+) sets to (\d+)/.exec(receipt)
check('2b. the receipt says the day went down', !!r && Number(r[2]) < Number(r[1]), receipt.slice(-400))
await shoot('coach-volume-deload-applied')

console.log('\n3. A LASTING cut asked in the same week leaves the deload alone\n')
const before = await cards()
check('3a. he asks for it from now on', await say(`make ${facts?.day} lighter from now on`) === true)
await until(body, t => /deload week is left alone|lighter week|no room|today thing/i.test(t.slice(-800)), 60)
const t3 = (await body()).slice(-800)
check('3b. it never says "already a lighter week" for a lasting change', !/This is already a lighter week/.test((await lastCard())?.notes?.[0] ?? '') || (await cards()) === before, t3)
await shoot('coach-volume-deload-lasting')

await finish()
