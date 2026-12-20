// ---------------------------------------------------------------------------
// "THAT LOOKED EASY" — on a real screen (his playbook of 19 Dec 2026, section 4: "Weight progression: automatic for
// normal steps; it ASKS when a lift looks clearly too easy", src/lib/easy-ask.ts). test:ticker-steps holds the rule;
// this holds what a gate cannot: the question is on today's card, beside the weight, with two answers in reach; tapping
// one changes the weight the card shows and the boxes offer; the answer survives a reload of the same day; and the
// question goes once a working set is logged.
//
// THE HARNESS CHOOSES THE INPUT ONLY (real.tsx, ?effort=easyask&legcurl=1, a push/pull/legs plan whose today is a leg
// day): last week's session of a lower-body compound on today's card (10% a session leaves room for two steps), every
// set at the top of its range and the LAST set 3 past it, no answer. Every number checked here is read off the card.
// Every check runs every time (null-safe subjects), so the count is the same on every run.
// ---------------------------------------------------------------------------
import { startDriver } from './driver-kit.mjs'

const d = await startDriver({ port: 9418, page: 'real.html', name: 'easy-ask', timeoutMs: 300_000 })
const { ev, check, wait, go, clickAt, shoot, finish } = d

const cardExpr = name => `(() => {
  const leaf = [...document.querySelectorAll('*')].find(x => x.children.length === 0 && x.textContent.trim() === ${JSON.stringify(name)})
  if (!leaf) return null
  let card = leaf
  for (let i = 0; i < 12 && card.parentElement; i++) { card = card.parentElement; if (card.querySelector('input') && /kg/i.test(card.innerText)) break }
  return card
})()`
const openRow = async name => {
  await ev(`(()=>{const n=[...document.querySelectorAll('*')].find(x=>x.children.length===0&&x.textContent.trim()===${JSON.stringify(name)});
    if(!n) return false; let p=n; for(let i=0;i<6&&p.parentElement;i++){p=p.parentElement; if(p.tagName==='BUTTON'||p.getAttribute('role')==='button'){p.click();return true}} return false})()`)
  await wait(1500)
}
const read = name => ev(`(() => {
  const card = ${cardExpr(name)}
  const num = s => /^after set/.test(String(s)) ? NaN : parseFloat(String(s).replace(/[^\\d.]/g, ''))
  if (!card) return { found: false, headline: [], prefill: NaN, ask: null }
  const headline = [...card.querySelectorAll('[data-testid="exercise-load"]')].map(n => num(n.textContent)).filter(n => Number.isFinite(n) && n > 0)
  // The TOP working set's box (a main lift can step up across its sets: the top one carries the card's weight).
  const boxes = [...card.querySelectorAll('input')].filter(i => /^setgrid-weight-.*-s\\d+$/.test(i.id)).map(i => num(i.value || i.placeholder))
  const ask = card.querySelector('[data-testid="easy-ask"]')
  const r = ask?.getBoundingClientRect()
  return {
    found: true, text: card.innerText.replace(/\\s+/g, ' '), headline, boxes, prefill: Math.max(...boxes.filter(Number.isFinite), 0),
    ask: ask ? {
      question: ask.querySelector('[data-testid="easy-ask-question"]')?.textContent ?? '',
      options: [...ask.querySelectorAll('[data-testid="easy-ask-option"]')].map(b => ({ kg: Number(b.dataset.kg), label: b.textContent.trim(), pressed: b.getAttribute('aria-pressed') === 'true', h: Math.round(b.getBoundingClientRect().height) })),
      inView: r.top >= 0 && r.bottom <= innerHeight,
    } : null,
  }
})()`)
const load = async (clear) => {
  await go('&tour=off&effort=easyask&legcurl=1', '#/tab/exercise')
  await wait(1200)
  if (clear) { await ev('localStorage.clear(); sessionStorage.clear()'); await go('&tour=off&effort=easyask&legcurl=1', '#/tab/exercise') }
  await wait(4500)
  const t = (await ev('window.__effortTarget')) ?? { name: '', lastKg: 0, repsHigh: 0 }
  if (t.name) await openRow(t.name)
  return { t, card: t.name ? (await read(t.name)) : { found: false, headline: [], prefill: NaN, ask: null } }
}

console.log('\n[1] Clearly too easy last time: the card asks which step')
const { t, card } = await load(true)
check('harness: last week\'s session of a lift on today\'s card, last set 3 past the top', !!t.name && t.kind === 'easyask' && t.lastKg > 0, t)
const opts = card.ask?.options ?? []
check('1a. the question is on the card, in the app\'s words', /^That looked easy last time\. Go up [\d.]+ kg or [\d.]+ kg today\?$/.test(card.ask?.question ?? ''), card.ask?.question)
check('1b. two answers, one step and two, both above last time\'s weight', opts.length === 2 && opts[0].kg > t.lastKg && opts[1].kg > opts[0].kg, { opts, last: t.lastKg })
check('1c. each answer is a 44px tap target', opts.length === 2 && opts.every(o => o.h >= 44), opts.map(o => o.h))
const shown = Math.max(0, ...card.headline)
check('1d. the weight shown before an answer is one of the two (the one marked)', opts.some(o => o.kg === shown && o.pressed), { shown, opts })
await ev(`document.querySelector('[data-testid="easy-ask"]')?.scrollIntoView({ block: 'center' })`); await wait(400)
await shoot('easy-ask-1-asked')

console.log('\n[2] His answer becomes today\'s weight')
const other = opts.find(o => !o.pressed) ?? { kg: NaN }
await clickAt(`(${cardExpr(t.name)})?.querySelector('[data-testid="easy-ask-option"][data-kg="${other.kg}"]')`)
await wait(1200)
const after = t.name ? await read(t.name) : { headline: [], prefill: NaN, ask: null }
check(`2a. tapping ${other.kg} kg makes it the card's weight`, Math.max(0, ...after.headline) === other.kg, after.headline)
check('2b. ...and the heaviest working-set box offers it', after.prefill === other.kg, after.boxes)
check('2c. ...and it is the one marked', (after.ask?.options ?? []).some(o => o.kg === other.kg && o.pressed))
check('2c2. ...and no line on the card still names the weight it replaced', !new RegExp(`${opts.find(o => o.kg !== other.kg)?.kg ?? 'x'}kg for now`).test(after.text ?? ''), after.text)
await ev(`document.querySelector('[data-testid="easy-ask"]')?.scrollIntoView({ block: 'center' })`); await wait(400)
await shoot('easy-ask-2-picked')
const { card: again } = await load(false)
check('2d. a reload of the same day keeps his answer', Math.max(0, ...again.headline) === other.kg && (again.ask?.options ?? []).some(o => o.kg === other.kg && o.pressed), again)

console.log('\n[3] The question goes once a working set is logged')
await clickAt(`(${cardExpr(t.name)})?.querySelector('[aria-label="Save set 1"]')`)
await wait(2000)
const logged = t.name ? await read(t.name) : { ask: 1 }
check('3a. after set 1 is saved, no question', logged.found !== false && logged.ask == null, logged)
await shoot('easy-ask-3-logged')
await finish()
