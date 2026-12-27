// ---------------------------------------------------------------------------
// "A DIFFERENT KIND OF SESSION TODAY" — on the real screen.
//
// Ashley's live test, 19 Oct 2026, and her ruling of 20 Oct: "Drop it, today
// only." scripts/test-session-kind.ts holds the rules (what each session
// holds, her kit and injuries, the named moves, the pricing, today only, the
// exact Undo). This holds what only a real mount at phone width can show: the
// verb is on the day menu beside the other change-today verbs; it says what
// changes BEFORE anything does; the offer lists the session and the moves it
// could not do; nothing is written until "Use this session"; the card visibly
// becomes the new session with the main lift gone and a line saying what today
// is; "Put my planned session back" puts back exactly what was there; and a
// started session is refused in words.
//
// PORT 9760.
// ---------------------------------------------------------------------------
import { startDriver } from './driver-kit.mjs'

const d = await startDriver({ port: 9760, page: 'real.html', name: 'session-kind' })
const { send, ev, check, until, wait, go, shoot, finish, clickAt } = d

const order = () => ev(`[...document.querySelectorAll('[data-exercise-name]')].map(n => n.getAttribute('data-exercise-name'))`)
const has = sel => ev(`!!document.querySelector(${JSON.stringify(sel)})`)
const text = sel => ev(`document.querySelector(${JSON.stringify(sel)})?.innerText?.replace(/\\s+/g, ' ').trim() || ''`)
const MAIN_LIFT = `(() => {
  // RE-ANCHORED 31 Oct 2026 (Exercise 2a): the label is inside the exercise's own row now ("Main lift", or
  // "Main lift · now" on the open card), not a heading above it.
  const card = [...document.querySelectorAll('[data-exercise-name]')].find(c => /^Main lift\\b/.test(c.querySelector('[data-testid="exercise-eyebrow"]')?.textContent.trim() ?? ''))
  return card?.getAttribute('data-exercise-name') ?? null
})()`
const escape = async () => { for (const type of ['keyDown', 'keyUp']) await send('Input.dispatchKeyEvent', { type, key: 'Escape', code: 'Escape', windowsVirtualKeyCode: 27 }); await wait(450) }
const openSheet = async () => {
  if (await has('[data-testid="what-happened-sheet"]')) await escape()
  await clickAt(`document.querySelector('button[aria-label="More options"]')`); await wait(500)
  if (!(await has('[data-testid="what-happened-item"]'))) return 'no-menu-item'
  await clickAt(`document.querySelector('[data-testid="what-happened-item"]')`); await wait(600)
  return (await has('[data-testid="what-happened-sheet"]')) ? 'open' : 'no-sheet'
}
const click = sel => ev(`(() => { const n = document.querySelector(${JSON.stringify(sel)}); if (!n || n.disabled) return false; n.click(); return true })()`)
const typeInto = (sel, value) => ev(`(() => { const t = document.querySelector(${JSON.stringify(sel)}); if (!t) return false; const s = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set; s.call(t, ${JSON.stringify(value)}); t.dispatchEvent(new Event('input', { bubbles: true })); return true })()`)
const untilClosed = () => until(() => has('[data-testid="what-happened-sheet"]'), v => v === false, 24)
const badStarts = sel => ev(`(() => { const t = document.querySelector(${JSON.stringify(sel)})?.innerText || ''; return [...t.matchAll(/[.!?]\\s+([a-z][a-z']+)/g)].map(m => m[1]) })()`)
const inViewport = sel => ev(`(() => { const n = document.querySelector(${JSON.stringify(sel)}); if (!n) return false; const r = n.getBoundingClientRect(); return r.top >= 0 && r.bottom <= innerHeight && r.height > 0 })()`)

console.log('\nA DIFFERENT KIND OF SESSION TODAY — on the screen\n')
await go('&tour=off', '#/tab/exercise')
const start = await until(order, o => Array.isArray(o) && o.length >= 4, 40)
check('0a. today shows a real session', Array.isArray(start) && start.length >= 4, start)
const main = await ev(MAIN_LIFT)
check('0b. ...and the app names one of them the main lift', !!main, main)

// --- 1. the verb, beside the other change-today verbs ----------------------
check('1a. the day menu opens', (await openSheet()) === 'open')
const verbs = await ev(`[...document.querySelectorAll('[data-testid="what-happened-verbs"] [data-verb]')].map(b => b.getAttribute('data-verb'))`)
check('1b. "a different kind of session today" is on it', verbs.includes('kind'), verbs)
check('1c. ...beside "give me a different session", not instead of it (her 16 Sep ruling still stands)', verbs.includes('rebuild') && verbs.includes('shorten'), verbs)

// --- 2. it says what changes, before anything does --------------------------
check('2a. tapping it asks which kind rather than acting', await click('[data-verb="kind"]') && !!(await until(() => has('[data-testid="what-happened-kind"]'), v => v === true, 12)))
const promise = await text('[data-testid="what-happened-kind"]')
check('2b. it says the main lift goes too — her 20 Oct ruling', /main lift included/i.test(promise), promise)
check('2c. ...and that it is back next time, at its weight', /back the next time/i.test(promise) && /doesn.t change its weight/i.test(promise), promise)
const kinds = await ev(`[...document.querySelectorAll('[data-testid="what-happened-kind"] [data-kind]')].map(b => b.getAttribute('data-kind'))`)
check('2d. the kinds offered: cardio, functional, bodybuilding — not hybrid, which is how she already trains, and never combat',
  JSON.stringify(kinds) === JSON.stringify(['cardio', 'functional', 'bodybuilding']), kinds)
check('2e. ...each kind a full tap target', await ev(`[...document.querySelectorAll('[data-testid="what-happened-kind"] [data-kind]')].every(b => b.getBoundingClientRect().height >= 44)`))
check('2f. nothing changed while it asks', JSON.stringify(await order()) === JSON.stringify(start))
await shoot('session-kind-ask')

// --- 3. the offer: the session, what it could not do, nothing written -------
check('3a. she names moves', await typeInto('[data-testid="kind-moves"]', 'box jumps, sled push'))
await wait(200)
check('3b. ...and taps Functional', await click('[data-kind="functional"]'))
const offer = await until(() => text('[data-testid="what-happened-kind-offer"]'), t => t.length > 0, 40)
check('3c. an offer comes back, asking first', /^Want me to make today a functional session instead of [^?]+\?/.test(offer), offer.slice(0, 160))
const listed = await ev(`[...document.querySelectorAll('[data-testid="kind-offer-session"] li')].map(li => li.innerText)`)
check('3d. it lists the session, the box jumps she asked for first', Array.isArray(listed) && listed.length >= 5 && /^Box Jumps — /.test(listed[0]), listed)
check('3e. it says there is no sled push, and what does that job', /There's no sled push in the app's exercise list, so .+ does the loaded carrying\./.test(offer), offer)
check('3f. it names the main lift and when it is back', !!main && offer.includes(`${main} `) && /back next \w+day, as planned/.test(offer), { main, offer: offer.slice(-400) })
check('3g. it says it is just today', /Just today — \w+day is back to normal next week\./.test(offer), offer.slice(-200))
check('3h. every sentence starts like a sentence', (await badStarts('[data-testid="what-happened-kind-offer"]')).length === 0, await badStarts('[data-testid="what-happened-kind-offer"]'))
check('3i. NOTHING WRITTEN before the tap', JSON.stringify(await order()) === JSON.stringify(start))
check('3j. "Use this session" is on screen to tap', await inViewport('[data-testid="kind-confirm"]') || await ev(`(() => { const n = document.querySelector('[data-testid="kind-confirm"]'); n?.scrollIntoView({ block: 'center' }); const r = n?.getBoundingClientRect(); return !!r && r.top >= 0 && r.bottom <= innerHeight })()`))
await shoot('session-kind-offer')

// --- 4. the tap: the day becomes that session -------------------------------
const offered = listed.map(l => l.split(' — ')[0])
check('4a. tapping "Use this session"', await click('[data-testid="kind-confirm"]') && (await untilClosed()) === false)
const after = await until(order, o => JSON.stringify(o) !== JSON.stringify(start), 30)
check('4b. the card IS the offered session, in order', JSON.stringify(after) === JSON.stringify(offered), { after, offered })
check('4c. the planned main lift is gone today', !!main && !after.includes(main), after)
const note = await until(() => text('[data-testid="kind-today-note"]'), t => t.length > 0, 20)
check('4d. a line says what today is, and when the main lift is back', /Today is a functional session instead of .+, just for today\./.test(note) && note.includes(main) && /back next \w+day/.test(note), note)
check('4e. ...with the way back beside it', /Put my planned session back/.test(note))
await ev(`document.querySelector('[data-testid="kind-today-note"]')?.scrollIntoView({ block: 'center' })`)
await shoot('session-kind-applied')

// --- 5. put it back: exactly what was there --------------------------------
check('5a. tapping "Put my planned session back"', await click('[data-testid="kind-today-undo"]'))
const restored = await until(order, o => JSON.stringify(o) === JSON.stringify(start), 30)
check('5b. the planned session is back, exactly', JSON.stringify(restored) === JSON.stringify(start), { restored, start })
check('5c. ...with its main lift', (await ev(MAIN_LIFT)) === main)
check('5d. ...and the line is gone', (await until(() => has('[data-testid="kind-today-note"]'), v => v === false, 12)) === false)
await shoot('session-kind-restored')

// --- 6. cardio: conditioning blocks, drawn as rounds ------------------------
check('6a. the menu opens again', (await openSheet()) === 'open')
await click('[data-verb="kind"]'); await wait(400)
check('6b. Cardio', await click('[data-kind="cardio"]'))
const cardioOffer = await until(() => ev(`[...document.querySelectorAll('[data-testid="kind-offer-session"] li')].map(li => li.innerText)`), v => Array.isArray(v) && v.length > 0, 40)
check('6c. the cardio offer is conditioning work, in rounds or minutes, with no sets of a lift',
  Array.isArray(cardioOffer) && cardioOffer.filter(l => /rounds, \d+s on, \d+s off|min steady/.test(l)).length >= 2, cardioOffer)
await shoot('session-kind-cardio-offer')
check('6d. use it', await click('[data-testid="kind-confirm"]') && (await untilClosed()) === false)
const cardioCard = await until(order, o => JSON.stringify(o) === JSON.stringify(cardioOffer.map(l => l.split(' — ')[0])), 30)
check('6e. the card is the cardio session', JSON.stringify(cardioCard) === JSON.stringify(cardioOffer.map(l => l.split(' — ')[0])), { cardioCard, cardioOffer })
await shoot('session-kind-cardio-card')
// The rows themselves, drawn as the app draws interval work.
await ev(`document.querySelector('[data-exercise-name]')?.scrollIntoView({ block: 'start' })`); await wait(400)
await shoot('session-kind-cardio-rows')
// QA walk, 10 Nov 2026: the cardio day's trunk work was labelled MAIN LIFT, every interval block FINISHER, a weighted
// machine stood in for "no weights", and the steady block read "1 × 1200s".
const eyebrows = await ev(`[...document.querySelectorAll('[data-exercise-name]')].map(c => [c.getAttribute('data-exercise-name'), c.querySelector('[data-testid="exercise-eyebrow"]')?.textContent.trim() ?? ''])`)
check('6f. nothing on a cardio day is called the main lift', Array.isArray(eyebrows) && eyebrows.length > 0 && !eyebrows.some(([, e]) => /^Main lift/.test(e)), eyebrows)
check('6g. its interval blocks are "Conditioning", never "Finisher"', eyebrows.filter(([, e]) => /^Conditioning/.test(e)).length >= 2 && !eyebrows.some(([, e]) => /^Finisher/.test(e)), eyebrows)
const doses = await ev(`document.querySelector('[data-testid="exercise-card"]') ? '' : [...document.querySelectorAll('[data-exercise-name]')].map(c => c.innerText.replace(/\\s+/g, ' ')).join(' | ')`)
check('6h. a steady block reads in minutes, not "1 × 1200s"', /\d+ min\b/.test(doses) && !/1 × \d{3,}s/.test(doses), doses.slice(0, 400))

// --- 7. a started session is not redrawn -------------------------------------
// Log one working set of today's (cardio) session with the row's own tick.
const ticked = await ev(`(() => { const b = [...document.querySelectorAll('button')].find(x => /^Save (set|round) 1\\b/.test(x.getAttribute('aria-label') || '')); if (!b) return false; b.click(); return true })()`)
check('7a. one set is logged with the row\'s own tick', ticked === true)
await wait(800)
check('7b. the menu opens', (await openSheet()) === 'open')
const verbs7 = await ev(`[...document.querySelectorAll('[data-testid="what-happened-verbs"] [data-verb]')].map(b => b.getAttribute('data-verb'))`)
// ADVISE, THEN ALLOW (his ruling 28 Nov 2026, fix 8): a started session is still never redrawn; it takes a block of
// the new kind ADDED after it, the reason said first, and the block comes off again while none of it is logged.
const kindLabel7 = await text('[data-verb="kind"]')
check('7c. once a set is logged the verb is still offered, as an ADDED block', verbs7.includes('kind') && kindLabel7 === 'Add a different kind of block', { verbs7, kindLabel7 })
const order7 = await order()
await click('[data-verb="kind"]'); await wait(300)
check('7c2. ...it says the started session stays as it is', /started today.s session, so it stays as it is and a block of the new kind goes on the end/.test(await text('[data-testid="kind-what-changes"]')), await text('[data-testid="kind-what-changes"]'))
await click('[data-kind="functional"]')
const offer7 = await until(() => text('[data-testid="what-happened-kind-offer"]'), t => t.length > 0, 40)
const notes7 = await ev(`[...document.querySelectorAll('[data-testid="kind-offer-notes"] p')].map(p => p.innerText.trim())`)
check('7c3. the offer adds a functional block, the reason first', /add a functional block after today's session/i.test(offer7) && /^You've started today's session, so it stays as it is/.test(notes7?.[0] ?? ''), { offer7: offer7.slice(0, 200), notes7 })
check('7c4. ...its button says "Add this block"', (await text('[data-testid="kind-confirm"]')) === 'Add this block')
await shoot('session-kind-added-offer')
check('7c5. adding it', await click('[data-testid="kind-confirm"]') && (await untilClosed()) === false)
const order7b = await until(order, o => Array.isArray(o) && o.length > order7.length, 30)
check('7c6. ...the started session is all still there, in order, with the block after it', Array.isArray(order7b) && JSON.stringify(order7b.slice(0, order7.length)) === JSON.stringify(order7) && order7b.length > order7.length, { order7, order7b })
const note7 = await until(() => text('[data-testid="kind-today-note"]'), t => /block was added/.test(t), 20)
check('7c7. ...and the card says so', /^A functional block was added after today's session: /.test(note7), note7)
check('7c8. the way back reads "Take the added block off"', (await text('[data-testid="kind-today-undo"]')) === 'Take the added block off')
await shoot('session-kind-added')
check('7c9. tapping it', await click('[data-testid="kind-today-undo"]'))
const order7c = await until(order, o => JSON.stringify(o) === JSON.stringify(order7), 30)
check('7c10. ...takes the block off and leaves the started session exactly', JSON.stringify(order7c) === JSON.stringify(order7), { order7, order7c })
await escape()
const undoNow = await click('[data-testid="kind-today-undo"]')
const undoErr = await until(() => text('[data-testid="kind-today-error"]'), t => t.length > 0, 20)
check('7d. and the put-back of the cardio session is refused once a set is logged, so the logged set keeps its session', undoNow && /logged sets/.test(undoErr), undoErr)
await shoot('session-kind-started')

// --- 9. the running button logs the whole cardio session (QA walk, 10 Nov 2026: it stuck on "Elliptical × 1200",
// refused as more than 999 reps). Press it until nothing is left; it must never stall on a refusal.
let presses = 0, stalled = null
for (let i = 0; i < 40; i++) {
  const before = await ev(`document.querySelector('[data-next-set-button]')?.getAttribute('aria-label') ?? null`)
  if (!before) break
  if (/type the/.test(before)) { stalled = before; break }
  // A second press inside a second is a thumb bounce and ignored (28 Nov 2026), so a real next press waits.
  await wait(1100)
  await clickAt(`document.querySelector('[data-next-set-button]')`)
  presses++
  const after = await until(() => ev(`document.querySelector('[data-next-set-button]')?.getAttribute('aria-label') ?? null`), v => v !== before, 20)
  if (after === before) { stalled = before + ' :: ' + (await ev(`[...document.querySelectorAll('[role="alert"], .text-destructive')].map(n => n.textContent.trim()).filter(Boolean).join(' / ')`)); break }
}
await shoot('session-kind-cardio-logged')
check('9a. the running button logs every block of the cardio day, the steady one included, without stalling', stalled === null && presses >= 3, { presses, stalled })

// --- 10. A LATER DAY THIS WEEK (fix 8) ----------------------------------------------------------------------------
// The menu opened on a later day's peek offers a different kind of session for THAT day, in its own name, and the
// peek of that day says so and puts it back.
await go('&tour=off&load=10', '#/tab/exercise')
await until(order, o => Array.isArray(o) && o.length >= 4, 40)
const today10 = await ev(`document.querySelector('[data-strip-date]')?.getAttribute('data-strip-date')`)
const futures = await ev(`[...document.querySelectorAll('[data-strip-date]')].map(b => b.getAttribute('data-strip-date')).filter(d => d > ${JSON.stringify(today10)})`)
let peeked = null, before10 = null
for (const date of futures ?? []) {
  await clickAt(`document.querySelector('[data-strip-date="${date}"]')`); await wait(900)
  const rows = await text('[data-testid="peek-plan"]')
  if (/\b([3-9]|\d\d) exercises\b/.test(rows)) { peeked = date; before10 = rows; break }
}
check('10a. a later day with a session is peeked', !!peeked, futures)
const dayName10 = peeked ? new Date(`${peeked}T12:00:00`).toLocaleDateString('en-GB', { weekday: 'long' }) : ''
check('10b. its menu offers a different kind of session on that day, by name', (await openSheet()) === 'open' && (await text('[data-verb="kind"]')) === `A different kind of session on ${dayName10}`, await text('[data-verb="kind"]'))
await click('[data-verb="kind"]'); await wait(300)
check('10c. ...saying it is for that day, this week only', new RegExp(`changes for ${dayName10}, this week only`).test(await text('[data-testid="kind-what-changes"]')), await text('[data-testid="kind-what-changes"]'))
await click('[data-kind="cardio"]')
const notes10 = await until(() => ev(`[...document.querySelectorAll('[data-testid="kind-offer-notes"] p')].map(p => p.innerText.trim())`), v => Array.isArray(v) && v.length > 0, 40)
check('10d. the offer names the day and says "Just this week", never "Just today"', (notes10 ?? []).some(n => /^Just this week/.test(n)) && !(notes10 ?? []).some(n => /^Just today/.test(n)) && new RegExp(`make ${dayName10} a cardio session`, 'i').test(await text('[data-testid="what-happened-kind-offer"]')), notes10)
await shoot('session-kind-later-offer')
check('10e. using it', await click('[data-testid="kind-confirm"]') && (await untilClosed()) === false)
const note10 = await until(() => text('[data-testid="peek-kind-note"]'), t => t.length > 0, 30)
check('10f. the peek of that day says it, in its name, "just this week"', new RegExp(`^${dayName10} is a cardio session instead of .+, just this week\\.`).test(note10), note10)
const rows10 = await text('[data-testid="peek-plan"]')
check('10g. ...and shows the cardio session', JSON.stringify(rows10) !== JSON.stringify(before10), { before10, rows10 })
await shoot('session-kind-later-applied')
// SAVED, NOT ONLY DRAWN (fix 8's review): the saved plan row for that day's week carries the cardio session. (The
// harness keeps no data across a reload, so the saved rows are read directly.)
const saved10 = await ev(`(() => { const rows = window.__fakeDb?.mesocycle_weeks ?? []; return rows.map(r => (Array.isArray(r.days) ? r.days : []).filter(d => d.kind_today?.kind === 'cardio').map(d => d.day)).flat() })()`)
check('10g2. the later day was SAVED as the cardio session, in its own row', Array.isArray(saved10) && saved10.includes(dayName10), saved10)
check('10h. "Put my planned session back" on the peek', await click('[data-testid="peek-kind-undo"]'))
const back10 = await until(() => text('[data-testid="peek-plan"]'), o => o === before10, 30)
check('10i. ...puts that day\'s planned session back exactly', back10 === before10, { before10, back10 })
check('10j. ...and the line is gone', (await until(() => has('[data-testid="peek-kind-note"]'), v => v === false, 12)) === false)

// --- 11. A DAY IN THE NEXT PLAN WEEK (the lead's review, 28 Nov 2026) -----------------------------------------------
// ?thursday=1: the plan began on a Thursday evening, so today (Wednesday) is the LAST day of plan week 1 and this
// week's Thursday onward is plan week 2. A different kind on such a day is saved to week 2's row and its Undo clears it
// there; with the screen saving to today's plan week the change would be drawn and never saved.
await go('&tour=off&thursday=1&load=11', '#/tab/exercise')
await until(order, o => Array.isArray(o) && o.length >= 1, 40)
const today11 = await ev(`document.querySelector('[data-strip-date]')?.getAttribute('data-strip-date')`)
const futures11 = await ev(`[...document.querySelectorAll('[data-strip-date]')].map(b => b.getAttribute('data-strip-date')).filter(d => d > ${JSON.stringify(today11)})`)
let peeked11 = null, before11 = null
for (const date of futures11 ?? []) {
  await clickAt(`document.querySelector('[data-strip-date="${date}"]')`); await wait(900)
  const t = await text('[data-testid="peek-plan"]')
  if (/\b([3-9]|\d\d) exercises\b/.test(t)) { peeked11 = date; before11 = t; break }
}
check('11a. a later day with a session, in the next plan week, is peeked', !!peeked11, futures11)
const day11 = peeked11 ? new Date(`${peeked11}T12:00:00`).toLocaleDateString('en-GB', { weekday: 'long' }) : ''
check('11b. its menu offers a different kind of session on it', (await openSheet()) === 'open' && (await text('[data-verb="kind"]')) === `A different kind of session on ${day11}`, await text('[data-verb="kind"]'))
await click('[data-verb="kind"]'); await wait(300)
await click('[data-kind="cardio"]')
await until(() => has('[data-testid="kind-confirm"]'), v => v === true, 40)
check('11c. using it', await click('[data-testid="kind-confirm"]') && (await untilClosed()) === false)
await until(() => text('[data-testid="peek-kind-note"]'), t => t.length > 0, 30)
const rowsWith = () => ev(`(window.__fakeDb?.mesocycle_weeks ?? []).filter(r => (Array.isArray(r.days) ? r.days : []).some(d => d.kind_today?.kind === 'cardio')).map(r => r.week_number)`)
const saved11 = await rowsWith()
check('11d. SAVED IN PLAN WEEK 2\'S ROW, not week 1\'s', Array.isArray(saved11) && saved11.length === 1 && saved11[0] === 2, saved11)
check('11e. "Put my planned session back"', await click('[data-testid="peek-kind-undo"]'))
const back11 = await until(() => text('[data-testid="peek-plan"]'), v => v === before11, 30)
check('11f. ...puts the planned session back on screen', back11 === before11, { before11, back11 })
const cleared11 = await until(rowsWith, v => Array.isArray(v) && v.length === 0, 30)
check('11g. ...and the saved week 2 row no longer holds it', Array.isArray(cleared11) && cleared11.length === 0, cleared11)

check('8. no uncaught error on the page', (await ev('window.__err ?? null')) === null, await ev('window.__err ?? null'))
// --- 8. pregnant, no kit: nothing in the exercise list is cardio she can do, so it is a walk (25 Dec 2026) -----
// The third review: this was refused, and blamed on her kit. Read off the screen: the offer, the day, one session on it, Undo.
await go('&tour=off&lastpull=1&pregnant=1&due=2027-05-20', '#/tab/exercise')
const hers = await until(order, o => Array.isArray(o) && o.length >= 3, 40)
check('8a. her planned day is on screen', Array.isArray(hers) && hers.length >= 3, hers)
await openSheet(); await click('[data-verb="kind"]'); await wait(400)
check('8b. she asks for cardio', await click('[data-kind="cardio"]'))
const walkOffer = await until(() => ev(`[...document.querySelectorAll('[data-testid="kind-offer-session"] li')].map(li => li.innerText)`), v => Array.isArray(v) && v.length > 0, 40)
check('8c. the offer is one easy walk, marching on the spot named beside it', Array.isArray(walkOffer) && walkOffer.length === 1 && /Brisk walk/.test(walkOffer[0]) && /\d+ min/.test(walkOffer[0]) && /march on the spot/i.test(walkOffer[0]), walkOffer)
await shoot('session-kind-walk-offer')
check('8d. use it', await click('[data-testid="kind-confirm"]') && (await untilClosed()) === false)
const walkPage = await until(() => ev(`document.body.innerText.replace(/\\s+/g, ' ')`), t => /Brisk walk/i.test(t ?? ''), 30)
check('8e. the day is the walk, with none of the planned exercises on it', /Brisk walk/i.test(walkPage ?? '') && (await order()).length === 0, (walkPage ?? '').slice(0, 400))
await shoot('session-kind-walk-card')
check('8f. putting the planned session back brings every exercise back', await click('[data-testid="kind-today-undo"]') && JSON.stringify(await until(order, o => Array.isArray(o) && o.length === hers.length, 30)) === JSON.stringify(hers), await order())

await finish('verify:session-kind PASSED')
