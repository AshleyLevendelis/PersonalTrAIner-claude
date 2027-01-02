// ---------------------------------------------------------------------------
// A BODYWEIGHT LIFT MOVES ON WHEN HE DOES — on a real screen (4 Dec 2026, his report: "This is week 3 and prescribed
// pull ups haven't gone up at all. Is that correct?").
//
// test:bodyweight-progression holds the rule. This holds what a gate cannot: that the line reaches today's card under
// the lift (before this, nothing drew a note beside a lift with no weight), that the added weight is OFFERED and only
// lands on the row when tapped, that the box then logs it, and that the effort question is asked on a bodyweight lift.
//
// THE HARNESS CHOOSES THE INPUT ONLY (real.tsx, ?bwnext=): one earlier session of today's bodyweight lift. Every
// sentence checked here is read off the card the app drew. Every check runs every time.
// ---------------------------------------------------------------------------
import { startDriver } from './driver-kit.mjs'

const d = await startDriver({ port: 9693, page: 'real.html', name: 'bodyweight-next-step', timeoutMs: 300_000 })
const { ev, check, wait, go, clickAt, shoot, finish, until } = d

const cardExpr = name => `(() => {
  const leaf = [...document.querySelectorAll('*')].find(x => x.children.length === 0 && x.textContent.trim() === ${JSON.stringify(name)})
  if (!leaf) return null
  let card = leaf
  for (let i = 0; i < 12 && card.parentElement; i++) { card = card.parentElement; if (card.querySelector('input')) break }
  return card
})()`
const openRow = async name => {
  await ev(`(()=>{const n=[...document.querySelectorAll('*')].find(x=>x.children.length===0&&x.textContent.trim()===${JSON.stringify(name)});
    if(!n) return false; let p=n; for(let i=0;i<6&&p.parentElement;i++){p=p.parentElement; if(p.tagName==='BUTTON'||p.getAttribute('role')==='button'){p.click();return true}} return false})()`)
  await wait(1500)
}
const read = name => ev(`(() => {
  const card = ${cardExpr(name)}
  if (!card) return null
  const line = card.querySelector('[data-testid="bodyweight-next-step"]')
  const btn = card.querySelector('[data-testid="accept-added-offer"]')
  const r = line?.getBoundingClientRect()
  const boxes = [...card.querySelectorAll('input')].filter(i => /^setgrid-weight-.*-s\\d+$/.test(i.id))
  const eff = card.querySelector('[data-testid="lift-effort"]')
  return {
    text: card.innerText.replace(/\\s+/g, ' '),
    line: line ? line.innerText.replace(/\\s+/g, ' ') : null,
    kind: line?.getAttribute('data-kind') ?? null,
    inView: !!r && r.top >= 0 && r.bottom <= innerHeight,
    button: btn ? { label: btn.textContent.trim(), h: Math.round(btn.getBoundingClientRect().height) } : null,
    added: /\\+\\s?2\\.5\\s?kg\\s+added/i.test(card.innerText),
    boxes: boxes.map(i => i.value || i.placeholder),
    effort: eff ? { q: eff.querySelector('p')?.textContent ?? '', line: eff.querySelector('[data-testid="lift-effort-line"]')?.textContent ?? null } : null,
  }
})()`)
const NONE = { text: '', line: null, kind: null, inView: false, button: null, added: false, boxes: [], effort: null }
const load = async (kind, extra = '') => {
  await go(`&tour=off&bwnext=${kind}${extra}`, '#/tab/exercise')
  await wait(1200)
  await ev('localStorage.clear(); sessionStorage.clear()')
  await go(`&tour=off&bwnext=${kind}${extra}`, '#/tab/exercise')
  await wait(4500)
  const t = (await ev('window.__bwNextTarget')) ?? { name: '', sets: 0, reps: [], lo: 0, hi: 0, liveWeek: 0, takesAdded: false }
  if (t.name) await openRow(t.name)
  const card = t.name ? (await until(() => read(t.name), c => !!c?.line, 12)) ?? (await read(t.name)) ?? NONE : NONE
  if (t.name) { await ev(`(${cardExpr(t.name)})?.querySelector('[data-testid="bodyweight-next-step"]')?.scrollIntoView({ block: 'center' })`); await wait(300) }
  return { t, card: (t.name ? await read(t.name) : null) ?? card }
}

console.log('\n[1] Every set at the top last time, in an adaptation week: one more rep, and no added weight')
{
  const { t, card } = await load('top')
  check('harness: a bodyweight lift that takes added weight is on today\'s card, past week 1, last time at the top on every set, earlier the same plan week',
    !!t.name && t.takesAdded && t.liveWeek >= 2 && t.reps.length > 0 && t.reps.every(r => r === t.hi) && /Adaptation/.test(t.phase ?? '') && t.daysAgo >= 1 && t.daysAgo <= 6, t)
  check('1a. the line is under the lift, says what he did and the rep target: beat the lowest set by one', card.line != null && new RegExp(`^Hit ${t.hi} on every set last time: beat your lowest set by one, ${t.hi + 1} on every set today`).test(card.line), card.line ?? card.text.slice(0, 200))
  check('1b. ...no added weight in a week the plan does not load it (no button, nothing slower, no tempo)', card.button === null && !/kg|second|tempo/i.test(card.line ?? ''), card)
  check('1c. ...on screen', card.inView === true)
  await shoot('bodyweight-next-step-reps')
}

console.log('\n[1s] The same, on a plan saved before the belt rule: a muscle-building week, 7-9, no printed belt')
{
  const { t, card } = await load('top', '&bwstale=1')
  check('harness: the live week reads Hypertrophy at 7-9 with no belt, last time 9 on every set', !!t.name && t.phase === 'Hypertrophy' && t.lo === 7 && t.hi === 9 && t.reps.every(r => r === 9), t)
  check('1d. the line OFFERS +2.5 kg, a way to hang it that fits a pull or a dip', /^Hit 9 on every set last time: try \+2\.5 kg on (a dip belt|a dumbbell on a dip belt|your weighted vest)/.test(card.line ?? ''), card.line)
  check('1e. one button to take it, a full tap target', card.button?.label === 'Add 2.5 kg today' && (card.button?.h ?? 0) >= 44, card.button)
  check('1f. nothing is added until he taps (no "+2.5 kg added", every box empty of a weight)', card.added === false && card.boxes.every(b => !(parseFloat(b) > 0)), { added: card.added, boxes: card.boxes })
  await shoot('bodyweight-next-step-offer')
  await clickAt(`(${cardExpr(t.name)})?.querySelector('[data-testid="accept-added-offer"]')`)
  await wait(900)
  const taken = (t.name ? await read(t.name) : null) ?? NONE
  check('1g. tapped: the row carries +2.5 kg added', taken.added === true, taken.text.slice(0, 240))
  check('1h. ...the boxes offer 2.5 (the box on this lift means added weight)', taken.boxes.length > 0 && taken.boxes.every(b => parseFloat(b) === 2.5), taken.boxes)
  check('1i. ...the line says it is for today and the button is gone', /\+2\.5 kg for today/.test(taken.line ?? '') && taken.button === null, taken)
  // The Log set button is drawn once a session runs and says what the next tick would save (next-set-label.ts); the
  // tick itself says so here, and test:bodyweight-progression 5c holds the words built from it.
  const tick = await ev(`(() => { const t = (${cardExpr(t.name)})?.querySelector('[data-next-set]'); return t ? { weight: t.getAttribute('data-next-weight'), added: t.getAttribute('data-next-added') } : null })()`)
  check('1j. the next tick says its 2.5 is ADDED weight, so the Log set button reads "+2.5 kg"', tick?.added === '1' && parseFloat(tick?.weight ?? '') === 2.5, tick)
  await shoot('bodyweight-next-step-taken')
}

console.log('\n[2] The top on 2 of 3: not moved on yet')
{
  const { t, card } = await load('two')
  check('harness: last time missed the top on one set', !!t.name && t.reps.some(r => r < t.hi) && t.reps.filter(r => r >= t.hi).length >= 2, t)
  check('2a. the line asks him to beat one of last time\'s numbers, and offers nothing', card.kind === 'chase' && /aim to beat one of those today/.test(card.line ?? '') && card.button === null, card)
}

console.log('\n[3] Two sets under the bottom: a range he can do')
{
  const { t, card } = await load('below')
  check('harness: two sets came in under the bottom of the range', !!t.name && t.reps.filter(r => r < t.lo).length >= 2, t)
// (Since 2 Jan 2027 today's range is one that holds what he did, and the line says what moves him back to the plan's.)
  check('3a. the range comes down to one he can do, and the line names his sets and what moves him on', card.button === null && !card.text.includes(`× ${t.lo}-${t.hi}`) && /^Last time [\d, ]+: aim to beat one of those today, up to \d+\. Every set at \d+ moves you on\.$/.test(card.line ?? ''), { line: card.line, text: card.text.slice(0, 80) })
  check('3b. no offer', card.button === null)
  await shoot('bodyweight-next-step-hold')
}

console.log('\n[4] Asked how it felt, once its sets are done, in a bodyweight lift\'s words')
{
  const { t } = await load('two')
  for (let n = 1; n <= t.sets; n++) {
    await clickAt(`(${cardExpr(t.name)})?.querySelector('[aria-label="Save set ${n}"]')`)
    await until(() => ev(`!!(${cardExpr(t.name)})?.querySelector('[aria-label="Set ${n} saved"]')`), v => v === true, 16)
    await wait(1000)
  }
  const done = (await until(() => read(t.name), c => !!c?.effort, 20)) ?? NONE
  check('4a. with every set done the card asks "How did that feel?"', done.effort?.q === 'How did that feel?', done.effort)
  await clickAt(`(${cardExpr(t.name)})?.querySelector('[data-testid="lift-effort"] [data-effort="easy"]')`)
  await wait(700)
  const easy = (await read(t.name)) ?? NONE
  check('4b. "Too easy", in a week with no added weight open, says what will really happen: one more rep', easy.effort?.line === 'Next time aims for one more rep on every set.', easy.effort)
  await shoot('bodyweight-next-step-effort')
}

await finish('A bodyweight lift moves on from his log: the next step on the card, an added weight offered and taken by one tap.')
