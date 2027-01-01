// ---------------------------------------------------------------------------
// WHAT HAPPENS WHEN A TURN COMES BACK — the real onboarding screen, with the
// coach scripted (see scripted.tsx for why and how).
//
// From the 9 Oct 2026 test log, all seen by a person on a phone and none
// reachable by any check before this one:
//
//   H14  the coach asked "how old are you, and what are your current height
//        and weight?" above chips reading 2 meals / 3 meals / 4 meals; two
//        turns later the real meals question arrived with no chips.
//   M2   a question was re-asked after a detour and its chips stayed on the
//        older message, off screen.
//   M4   tapping a row under "Tap anything above to change it" put the reply
//        above the summary, off screen, and stacked a duplicate per tap.
//
// Trusted input through CDP (Input.*), not el.click(): this harness has a
// history of synthetic clicks behaving differently from taps.
// ---------------------------------------------------------------------------
import { writeFileSync } from 'fs'
import { ownBrowser, wait } from './own-browser.mjs'

// The browser, the checks and the single exit all come from own-browser.mjs —
// read its header before touching how this driver starts or stops.
const { origin, send, ev, evj, check, section, finish, isGone } = await ownBrowser({
  dist: new URL('./dist/', import.meta.url).pathname,
  index: '/.onb-harness/scripted.html',
  ports: [9700, 9729],
})

const INPUT = '.ob-composer-fade input'
const SENDBTN = 'button:has(svg.lucide-send)'

async function open(state) {
  await send('Page.navigate', { url: `${origin}/?state=${state}` })
  await wait(1500)
}
async function tapAt(x, y) {
  for (const type of ['mousePressed', 'mouseReleased']) {
    await send('Input.dispatchMouseEvent', { type, x, y, button: 'left', clickCount: 1, buttons: type === 'mousePressed' ? 1 : 0 })
  }
  await wait(150)
}
/** Tap the centre of the element a page-side expression returns. Refuses an element that is off screen: a person cannot tap what they cannot see. */
async function tapEl(expr, what) {
  const b = await evj(`(() => { const el = ${expr}; if (!el) return null; const r = el.getBoundingClientRect(); return { x: r.x + r.width / 2, y: r.y + r.height / 2 } })()`)
  if (!b) throw new Error(`nothing to tap: ${what}`)
  if (b.y < 0 || b.y > 844) throw new Error(`${what} is off screen at y=${Math.round(b.y)}`)
  await tapAt(b.x, b.y)
}
const shot = async name => {
  const r = await send('Page.captureScreenshot', { format: 'png' })
  if (r.result?.data) writeFileSync(new URL(`./turns-${name}.png`, import.meta.url).pathname, Buffer.from(r.result.data, 'base64'))
}
const queue = turn => ev(`window.__onbQueue.push(${JSON.stringify(turn)})`)
/** Type into the composer and send, then wait for the scripted reply to land. */
async function say(text) {
  await tapEl(`document.querySelector(${JSON.stringify(INPUT)})`, 'the composer')
  await send('Input.insertText', { text })
  await wait(120)
  await tapEl(`document.querySelector(${JSON.stringify(SENDBTN)})`, 'the send button')
  await wait(900)
}

// Page-side helpers. `cards(key)` is every RENDERED card for a slot, with the
// words of the coach message it sits under and where it is on the screen.
await send('Page.addScriptToEvaluateOnNewDocument', { source: `
  window.__cards = key => [...document.querySelectorAll('[data-slot-card' + (key ? '="' + key + '"' : '') + ']')].map(el => {
    const r = el.getBoundingClientRect()
    const composer = document.querySelector('.ob-composer-fade input').getBoundingClientRect()
    const scroller = document.querySelector('[class*="overflow-y-auto"]').getBoundingClientRect()
    return {
      key: el.getAttribute('data-slot-card'),
      under: (el.parentElement.firstElementChild.textContent || '').trim(),
      top: Math.round(r.top), bottom: Math.round(r.bottom),
      inView: r.top >= scroller.top - 1 && r.bottom <= composer.top + 1,
      underInView: (() => { const u = el.parentElement.firstElementChild.getBoundingClientRect(); return u.top >= scroller.top - 1 && u.bottom <= composer.top + 1 })(),
      labels: [...el.querySelectorAll('button')].map(b => (b.getAttribute('aria-label') || b.textContent || '').trim()),
    }
  })
  window.__bubble = text => {
    const el = [...document.querySelectorAll('.ob-user-bubble')].reverse().find(b => (b.textContent || '').includes(text))
    if (!el) return null
    const r = el.getBoundingClientRect()
    return { top: Math.round(r.top), bottom: Math.round(r.bottom) }
  }
  window.__body = () => document.body.innerText
  window.__ticks = () => [...document.querySelectorAll('[data-testid="onboarding-tick"]')].map(el => (el.textContent || '').trim())
  window.__draft = () => JSON.parse(localStorage.getItem('fitplan_onboarding_draft') || 'null')
` })

// ---------------------------------------------------------------------------
await section(1, 'H14 — chips belong to the question the message asks', async () => {
  await open('h14')
  check('harness: the recovery card is on screen to begin with', (await evj(`__cards('recoveryCapacity')`)).length === 1)
  // The model's two legs, stapled: leg 1 recorded the answer and asked for
  // MEALS chips; leg 2 wrote a sentence about age, height and weight.
  await queue({
    reply: 'Decent sleep goes a long way. How old are you, and what are your current height and weight?',
    actions: [
      { name: 'set_slot', args: { slot_key: 'recoveryCapacity', value: 'moderate' } },
      { name: 'present_slot', args: { slot_key: 'mealsPerDay' } },
    ],
  })
  await say('I sleep fine, about seven hours, and work is not too stressful')
  const all = await evj(`__cards()`)
  const underAge = all.filter(c => /how old are you/i.test(c.under))
  check('no meals chips anywhere under the age / height / weight question',
    !underAge.some(c => c.key === 'mealsPerDay'), underAge)
  check('...and nothing on the page offers "3 meals" as an answer to it',
    !underAge.some(c => c.labels.some(l => /meals/i.test(l))), underAge.map(c => c.labels))
  check('the card that IS under it is the age / height / weight one',
    underAge.length === 1 && underAge[0].key === 'age', underAge)
  check('...on screen, where the question is', underAge.length === 1 && underAge[0].inView, underAge)
  await shot('h14-age-question')

  // Two turns later the real meals question arrives. Its chips must be there.
  await queue({
    reply: 'Thanks, that sets the numbers up. Which should I use for the maths — male or female?',
    actions: [
      { name: 'set_slot', args: { slot_key: 'age', value: '31' } },
      { name: 'set_slot', args: { slot_key: 'heightCm', value: '178' } },
      { name: 'set_slot', args: { slot_key: 'weightKg', value: '82' } },
      { name: 'present_slot', args: { slot_key: 'gender' } },
    ],
  })
  await say('31, 178cm and 82kg')
  check('the sex question carries its own two options',
    (await evj(`__cards('gender')`)).some(c => /male or female/i.test(c.under) && c.inView), await evj(`__cards()`))
  await queue({
    reply: 'On to food. How many meals a day suits you?',
    actions: [{ name: 'present_slot', args: { slot_key: 'mealsPerDay' } }],
  })
  await say('Male')
  const meals = await evj(`__cards('mealsPerDay')`)
  check('the real meals question has its chips', meals.length === 1, meals)
  check('...under the message that asks it', meals.length === 1 && /how many meals a day/i.test(meals[0].under), meals)
  check('...and on screen', meals.length === 1 && meals[0].inView, meals)
})

await section(2, 'H14 — both legs asked for chips: the ones that fit the words win', async () => {
  await open('h14')
  await queue({
    reply: 'Good, that helps. Which should I use for your calorie maths — male or female?',
    actions: [
      { name: 'set_slot', args: { slot_key: 'recoveryCapacity', value: 'moderate' } },
      { name: 'present_slot', args: { slot_key: 'mealsPerDay' } },
      { name: 'present_slot', args: { slot_key: 'gender' } },
    ],
  })
  await say('sleeping well, no real stress')
  const all = await evj(`__cards()`)
  const under = all.filter(c => /male or female/i.test(c.under))
  check('the sex question gets the sex options, not the first card the model named',
    under.length === 1 && under[0].key === 'gender', all)
  check('no meals chips on the page at all', !all.some(c => c.key === 'mealsPerDay'), all)
})

await section(3, 'H14 — a question the app cannot place gets no chips rather than wrong ones', async () => {
  await open('h14')
  await queue({
    reply: "Glad it's steady. What's the longest you've ever stuck with a routine?",
    actions: [
      { name: 'set_slot', args: { slot_key: 'recoveryCapacity', value: 'moderate' } },
      { name: 'present_slot', args: { slot_key: 'mealsPerDay' } },
    ],
  })
  await say('sleeping well, no real stress')
  const all = await evj(`__cards()`)
  check('no card at all under a question that belongs to no slot', all.length === 0, all)
  check('...and the typing box still works for it', (await ev(`document.querySelector(${JSON.stringify(INPUT)}).readOnly`)) === false)
})

// ---------------------------------------------------------------------------
await section(4, 'M2 — a re-asked question brings its chips with it', async () => {
  await open('m2')
  const before = await evj(`__cards('sessionDuration')`)
  check('harness: the session-length card starts on the first asking', before.length === 1 && /realistically got/i.test(before[0].under), before)
  await queue({
    reply: "Good question, and I'll give it a proper answer once I know a bit more about you, because the answer depends on how you train. Back to those three days: how long can your sessions usually run?",
    actions: [{ name: 'present_slot', args: { slot_key: 'sessionDuration' } }],
  })
  await say('what does creatine actually do, should I take it?')
  const cards = await evj(`__cards('sessionDuration')`)
  const bubble = await evj(`__bubble('creatine')`)
  check('exactly one session-length card is on the page', cards.length === 1, cards)
  check('...under the message that re-asks it', cards.length === 1 && /how long can your sessions usually run/i.test(cards[0].under), cards)
  check('...below the detour, not above it', cards.length === 1 && !!bubble && cards[0].top > bubble.bottom, { cards, bubble })
  check('...and on screen', cards.length === 1 && cards[0].inView, cards)
  await shot('m2-reasked')
  // A refresh must not bring the old copy back: the move is saved, not just drawn.
  await open('keep')
  const reloaded = await evj(`__cards('sessionDuration')`)
  check('after a reload there is still exactly one, still under the re-ask',
    reloaded.length === 1 && /how long can your sessions usually run/i.test(reloaded[0].under), reloaded)
  // The moved card is a working control, not a picture of one.
  await queue({ reply: 'Thirty to forty-five it is. How do you like to train?', actions: [{ name: 'present_slot', args: { slot_key: 'trainingStyle' } }] })
  await tapEl(`[...document.querySelectorAll('[data-slot-card="sessionDuration"] button')].find(b => /30-45/.test(b.textContent))`, 'the 30-45 option')
  await wait(900)
  const sent = await evj(`window.__onbRequests[window.__onbRequests.length - 1]`)
  check('tapping the moved card records the answer', sent?.state?.filled?.sessionDuration !== undefined, sent?.state?.filled)
  check('...and the card goes away once answered', (await evj(`__cards('sessionDuration')`)).length === 0)
})

await section(5, 'M2 — a detour that does NOT re-ask leaves the question where it was', async () => {
  await open('m2')
  await queue({ reply: "Good question. I'll come back to it properly once we're set up.", actions: [] })
  await say('what does creatine actually do, should I take it?')
  const cards = await evj(`__cards('sessionDuration')`)
  check('the original card is still there, once', cards.length === 1 && /realistically got/i.test(cards[0].under), cards)
})

await section(6, 'M2 — the coach re-asks but forgets to ask for the chips: they still come along', async () => {
  await open('m2')
  await queue({
    reply: "Short version: it helps you squeeze out a bit more on hard sets. Now, how long can your sessions usually run?",
    actions: [],
  })
  await say('what does creatine actually do, should I take it?')
  const cards = await evj(`__cards('sessionDuration')`)
  check('still exactly one session-length card', cards.length === 1, cards)
  check('...and it has moved down to the re-asked question', cards.length === 1 && /how long can your sessions usually run/i.test(cards[0].under) && cards[0].inView, cards)
})

// ---------------------------------------------------------------------------
// M4. Page-side: what the summary and any edit prompt look like right now.
const REVIEW = `(() => {
  const card = document.querySelector('[data-testid="onboarding-review"]')
  const composer = document.querySelector('.ob-composer-fade input').getBoundingClientRect()
  const scroller = document.querySelector('[class*="overflow-y-auto"]').getBoundingClientRect()
  const inView = el => { if (!el) return false; const r = el.getBoundingClientRect(); return r.top >= scroller.top - 1 && r.bottom <= composer.top + 1 }
  const rows = card ? Object.fromEntries([...card.querySelectorAll('[data-review-row]')].map(b => [b.getAttribute('data-review-row'), b.textContent.trim()])) : {}
  const prompts = [...document.querySelectorAll('.ob-message-in')].filter(d => /let.s change that/i.test(d.textContent || ''))
  const generate = [...document.querySelectorAll('button')].find(b => b.textContent.trim() === 'Generate My Plan')
  return {
    open: !!card, rows,
    // The question on screen is drawn in up to three lines (lead-in, question, what follows it): read them together.
    prompts: prompts.map(p => ({ text: (p.parentElement.querySelector(':scope > [data-onboarding-question]') ? [...p.parentElement.children].map(c => c.textContent.trim()).join(' ') : p.textContent).trim(), inView: inView(p) })),
    generate: generate ? { disabled: generate.disabled } : null,
    requests: window.__onbRequests.length,
    placeholder: document.querySelector('.ob-composer-fade input').placeholder,
    rowInView: key => inView(card && card.querySelector('[data-review-row="' + key + '"]')),
  }
})()`
const review = () => evj(REVIEW)
const rowInView = key => ev(`(${REVIEW}).rowInView(${JSON.stringify(key)})`)
/** Scroll a summary row to where a thumb could reach it, then tap it — the row is often above the fold of a card taller than the screen. */
async function tapRow(key) {
  await ev(`document.querySelector('[data-review-row="${key}"]')?.scrollIntoView({ block: 'center' })`)
  await wait(250)
  await tapEl(`document.querySelector('[data-review-row="${key}"]')`, `the ${key} row`)
  await wait(350)
}
/** The same tap with the row sitting just above the typing box — the person has scrolled up through the summary and its top rows are low on the screen, so anything that opens "where the summary started" would open below the fold. */
async function tapRowLow(key) {
  await ev(`(() => {
    const row = document.querySelector('[data-review-row="${key}"]')
    const scroller = document.querySelector('[class*="overflow-y-auto"]')
    const composerTop = document.querySelector('.ob-composer-fade').getBoundingClientRect().top
    scroller.scrollTop += row.getBoundingClientRect().bottom - (composerTop - 8)
  })()`)
  await wait(300)
  await tapEl(`document.querySelector('[data-review-row="${key}"]')`, `the ${key} row`)
  await wait(450)
}
const tapButton = async text => {
  await ev(`[...document.querySelectorAll('button')].find(b => b.textContent.trim() === ${JSON.stringify(text)})?.scrollIntoView({ block: 'center' })`)
  await wait(200)
  await tapEl(`[...document.querySelectorAll('button')].find(b => b.textContent.trim() === ${JSON.stringify(text)})`, `the "${text}" button`)
  await wait(400)
}
const tapOption = async (slot, label) => {
  await tapEl(`[...document.querySelectorAll('[data-slot-card="${slot}"] button')].find(b => b.textContent.includes(${JSON.stringify(label)}))`, `the "${label}" option`)
  await wait(500)
}

await section(7, 'M4 — tapping a summary row puts its prompt where the tap was', async () => {
  // "Meals a day" on purpose: it sits low in a summary taller than the
  // screen, which is where the tester was looking when the tap looked dead —
  // the old prompt was appended ABOVE the summary, a screen away.
  await open('review')
  const start = await review()
  check('harness: the summary is open with the answers in it', start.open && /3 meals/.test(start.rows.mealsPerDay ?? ''), start.rows)
  await tapRow('mealsPerDay')
  // A second and third tap, if the row is still there to be tapped (it was,
  // before: each one stacked another copy of the prompt).
  for (let i = 0; i < 2; i++) {
    if (await ev(`!!document.querySelector('[data-review-row="mealsPerDay"]')`)) await tapRow('mealsPerDay')
  }
  let now = await review()
  let cards = await evj(`__cards('mealsPerDay')`)
  check('exactly one set of options appears, however many times the row is tapped', cards.length === 1, cards.length)
  check('...on screen', cards.length >= 1 && cards[cards.length - 1].inView, cards)
  check('...with the sentence that introduces it on screen too', cards.length >= 1 && cards[cards.length - 1].underInView, cards)
  check('...and that sentence reads as English ("pick a different meals a day" did not)',
    cards.length >= 1 && !/a different |to be instead/i.test(cards[0].under) && /How many meals a day works for you\?/.test(cards[0].under), cards.map(c => c.under))
  check('the summary is put away while one answer is being changed', !now.open)
  await shot('m4-editing')

  // Changing your mind is a way out, not a dead end.
  await tapButton('Review and build my plan')
  now = await review()
  check('"Review and build my plan" goes back with nothing changed',
    now.open && /3 meals/.test(now.rows.mealsPerDay ?? '') && (await evj(`__cards('mealsPerDay')`)).length === 0, now.rows)
  await tapRow('mealsPerDay')
  cards = await evj(`__cards('mealsPerDay')`)
  check('opening it again still shows one, not one per visit', cards.length === 1, cards.length)

  await tapOption('mealsPerDay', '4 meals')
  now = await review()
  check('answering brings the summary back', now.open, now)
  check('...with the new value in its row', /4 meals/.test(now.rows.mealsPerDay ?? ''), now.rows.mealsPerDay)
  check('...and that row on screen, not a screen above the button', await rowInView('mealsPerDay'))
  check('...Generate is there and live', now.generate && now.generate.disabled === false, now.generate)
  check('...and no trip to the coach was needed for it', now.requests === start.requests, { before: start.requests, after: now.requests })
  await shot('m4-after-edit')
})

await section(8, 'M4 — an edit that opens a new question asks it at the bottom, and the summary waits', async () => {
  await open('review')
  await tapRowLow('equipment')
  const opened = await evj(`__cards('equipment')`)
  check('a row tapped from low on the screen still opens its options fully in view',
    opened.length === 1 && opened[0].inView && opened[0].underInView, opened)
  await queue({
    reply: 'A barbell at home changes things. Do you know your working weights for squat, bench and deadlift?',
    actions: [{ name: 'present_slot', args: { slot_key: 'knowsWorkingLifts' } }],
  })
  await tapOption('equipment', 'Home gym')
  await wait(700)
  let now = await review()
  const lifts = await evj(`__cards('knowsWorkingLifts')`)
  check('the summary stays away while something is still needed', !now.open, now)
  check('the new question and its options are on screen', lifts.length === 1 && lifts[0].inView, lifts)
  await queue({ reply: 'A calibration week it is, then.', actions: [] })
  await tapOption('knowsWorkingLifts', 'Not sure')
  await wait(700)
  // A NEW EQUIPMENT CHOICE STARTS THE KIT AGAIN (her 9 Oct "Remember what they say", and her 18 Oct "Show ticks
  // once"): the ticks are asked again, started from the new choice — a home gym assumes all nine.
  now = await review()
  const kit = await evj(`__cards('kitTicks')`)
  check('the kit ticks come back for the new choice, and the summary waits for them', !now.open && kit.length === 1 && kit[0].inView, { open: now.open, kit })
  const homeTicks = await evj(`[...document.querySelectorAll('[data-slot-card="kitTicks"] button[aria-pressed="true"]')].length`)
  check('...started from the new choice: a home gym, all nine ticked', homeTicks === 9, homeTicks)
  await queue({ reply: 'All set.', actions: [] })
  await tapOption('kitTicks', 'Next')
  await wait(700)
  now = await review()
  check('once it is answered the summary returns by itself', now.open && /Home gym/.test(now.rows.equipment ?? ''), now.rows)
  check('...with Generate live', now.generate && now.generate.disabled === false, now.generate)
})

await section(9, 'M4 — an answer you type rather than tap', async () => {
  await open('review')
  await tapRow('displayName')
  let now = await review()
  check('the prompt says to type it', now.prompts.length === 1 && now.prompts[0].inView && /[Ww]hat should I call you\? Type it in below\./.test(now.prompts[0].text), now.prompts)
  check('...and the typing box says what it is for', now.placeholder === 'Your name…', now.placeholder)
  await queue({ reply: 'Samuel it is.', actions: [{ name: 'set_slot', args: { slot_key: 'displayName', value: 'Samuel' } }] })
  await say('Samuel')
  now = await review()
  check('the summary returns with the new name', now.open && /Samuel/.test(now.rows.displayName ?? ''), now.rows.displayName)
  // If the coach does NOT record the change, the person must still get out.
  await tapRow('dislikedFoods')
  await queue({ reply: 'Got it.', actions: [] })
  await say('actually leave that as it is')
  now = await review()
  check('a typed reply the coach did not act on still returns to the summary', now.open && /mushrooms/.test(now.rows.dislikedFoods ?? '') && now.generate && now.generate.disabled === false, now)
})

await section(10, 'M4 — a reload part-way through an edit', async () => {
  await open('review')
  await tapRow('equipment')
  await open('keep')
  const now = await review()
  check('comes back to the summary, answers intact, with no orphaned prompt',
    now.open && /Minimalist/.test(now.rows.equipment ?? '') && now.prompts.length === 0 && (await evj(`__cards('equipment')`)).length === 0, now)
  // The abandoned prompt must not survive in ANY form. Left in the saved
  // conversation it comes back as a second copy of the app's closing line.
  const closers = await ev(`(document.body.innerText.match(/That's everything I need/g) || []).length`)
  check('...and the closing line is not said twice', closers === 1, closers)
})

// ---------------------------------------------------------------------------
const lastRequest = () => evj(`window.__onbRequests[window.__onbRequests.length - 1]`)

await section(11, 'L2 — ticks and summary rows carry their units', async () => {
  await open('h14')
  await queue({
    reply: 'Good to know. Which should I use for the maths — male or female?',
    actions: [
      { name: 'set_slot', args: { slot_key: 'recoveryCapacity', value: 'moderate' } },
      { name: 'set_slot', args: { slot_key: 'heightCm', value: '178' } },
      { name: 'set_slot', args: { slot_key: 'weightKg', value: '82' } },
      { name: 'set_slot', args: { slot_key: 'maxDumbbellKg', value: '24' } },
      { name: 'present_slot', args: { slot_key: 'gender' } },
    ],
  })
  await say("sleep is fine. I'm 178cm and 82kg, and my dumbbells go up to 24kg")
  const ticks = await evj(`__ticks()`)
  check('Heaviest dumbbells — 24 kg', ticks.includes('Heaviest dumbbells — 24 kg'), ticks)
  check('Height — 178 cm', ticks.includes('Height — 178 cm'), ticks)
  check('Weight — 82 kg', ticks.includes('Weight — 82 kg'), ticks)
  const told = await lastRequest()
  await open('review')
  const rows = (await review()).rows
  check('the summary says the same, with the same units',
    rows.heightCm === 'Height: 178 cm' && rows.weightKg === 'Weight: 82 kg' && rows.maxDumbbellKg === 'Heaviest dumbbells: 24 kg',
    { h: rows.heightCm, w: rows.weightKg, d: rows.maxDumbbellKg })
  check('harness: the turn reached the coach', !!told)
})

await section(12, 'L5 — "3 meals and one snack" records the snack and says so', async () => {
  await open('h14')
  // The coach hears the meals and forgets the snack — the miss in the log.
  await queue({
    reply: 'Three meals works well. Any allergies or dietary restrictions I should build around?',
    actions: [{ name: 'set_slot', args: { slot_key: 'mealsPerDay', value: '3' } }, { name: 'present_slot', args: { slot_key: 'dietaryPreferences' } }],
  })
  await say('3 meals and one snack')
  let ticks = await evj(`__ticks()`)
  check('the tick reads "Meals a day — 3 meals + a snack"', ticks.includes('Meals a day — 3 meals + a snack'), ticks)
  check('...once, not once from the app and again from the coach', ticks.filter(t => /^Meals a day/.test(t)).length === 1, ticks)
  let told = await lastRequest()
  check('the coach is told snacks are answered', told?.state?.filled?.includeSnacks === 'Snacks too', told?.state?.filled)
  check('...and the draft holds it as an answer, not a default', (await evj(`__draft()`))?.confirmedSlots?.includes('includeSnacks'))

  // The direction that bites: said plainly, missed by the coach, and the
  // default would have built a plan WITH a snack.
  await open('h14')
  await queue({ reply: 'Three meals it is. Any allergies or dietary restrictions I should build around?', actions: [{ name: 'set_slot', args: { slot_key: 'mealsPerDay', value: '3' } }] })
  await say('3 meals, no snacks')
  ticks = await evj(`__ticks()`)
  check('"3 meals, no snacks" is ticked as that', ticks.includes('Meals a day — 3 meals, no snacks'), ticks)
  const draft = await evj(`__draft()`)
  check('...and stored as no snacks', draft?.values?.includeSnacks === false && draft?.values?.mealsPerDay === 3, draft?.values)

  await open('h14')
  await queue({ reply: 'Noted. How many meals a day suits you?', actions: [{ name: 'present_slot', args: { slot_key: 'mealsPerDay' } }] })
  await say('no snacks for me')
  ticks = await evj(`__ticks()`)
  check('a snack answer on its own gets its own tick', ticks.includes('Snacks — No snacks'), ticks)

  await open('review')
  const rows = (await review()).rows
  // ...AND SAYS IT WAS NOT ASKED (15 Nov 2026, the coeliac nurse read the default as her own answer).
  check('the summary lists snacks even when nobody mentioned them, because the plan includes one by default, and says it was not asked',
    rows.includeSnacks === 'Snacks: Snacks too (not asked, tap to change)', rows.includeSnacks)
})

await section(13, 'L6 — one sentence saves one goal', async () => {
  await open('h14')
  const said = "sleep's fine. I want to get to 12% body fat and I'm struggling to lose weight"
  await queue({
    reply: 'Struggling to shift it is the most common place to be stuck. How old are you?',
    actions: [
      { name: 'set_slot', args: { slot_key: 'recoveryCapacity', value: 'moderate' } },
      { name: 'record_goal', args: { metric: 'directional', display_text: 'get to 12% body fat', raw_phrase: said } },
      { name: 'record_goal', args: { metric: 'directional', display_text: 'reach 12% body fat (fat loss)', raw_phrase: 'get to 12% body fat' } },
    ],
  })
  await say(said)
  const goals = (await evj(`__draft()`))?.pendingGoals ?? []
  check('two near-identical goals from one sentence are kept as one', goals.length === 1, goals.map(g => g.displayText))
})

await section(14, 'M5 — "40 minutes tops" is ticked as the setting it was stored as, with what that allows', async () => {
  await open('m2')
  await queue({
    reply: 'Forty minutes is plenty to work with. How do you like to train?',
    actions: [{ name: 'set_slot', args: { slot_key: 'sessionDuration', value: '30-45' } }, { name: 'present_slot', args: { slot_key: 'trainingStyle' } }],
  })
  await say('40 minutes tops, hard stop')
  const ticks = await evj(`__ticks()`)
  check('the tick names the 30-45 setting, the 40 they said, and the 45 it can run to',
    ticks.includes('Session length — 30-45 min (the closest setting to 40 minutes — sessions can run to 45)'), ticks)
  // A tapped chip is the setting itself: nothing to add.
  await open('m2')
  await queue({ reply: 'Good. How do you like to train?', actions: [{ name: 'present_slot', args: { slot_key: 'trainingStyle' } }] })
  await tapOption('sessionDuration', '30-45 min')
  await wait(600)
  check('choosing the setting itself adds no note', !(await evj(`__ticks()`)).some(t => /closest setting/.test(t)), await evj(`__ticks()`))
})

await section(17, 'M4 — an edit left open is put away when a different card is answered', async () => {
  await open('review-card')
  await tapRow('equipment')
  check('harness: the edit is open and another card is still live above it',
    (await evj(`__cards('equipment')`)).length === 1 && (await evj(`__cards('cookingTime')`)).length === 1)
  await ev(`document.querySelector('[data-slot-card="cookingTime"]').scrollIntoView({ block: 'center' })`)
  await wait(300)
  await tapOption('cookingTime', 'Quick')
  const now = await review()
  check('the summary returns', now.open, now)
  check('...with the answer that WAS given recorded', /Quick/.test(now.rows.cookingTime ?? ''), now.rows.cookingTime)
  check('...and no equipment prompt left looking live in the conversation', (await evj(`__cards('equipment')`)).length === 0, await evj(`__cards('equipment')`))
  check('...equipment itself unchanged', /Minimalist/.test(now.rows.equipment ?? ''), now.rows.equipment)
})

await section(15, 'M3 — the combat style is not offered, and cannot be recorded by the coach either', async () => {
  await open('m2')
  await queue({ reply: 'Good. How do you like to train?', actions: [{ name: 'present_slot', args: { slot_key: 'trainingStyle' } }] })
  await tapOption('sessionDuration', '30-45 min')
  await wait(600)
  let cards = await evj(`__cards('trainingStyle')`)
  check('the style question shows its options', cards.length === 1 && cards[0].labels.length === 3, cards)
  check('...and none of them is combat', cards.length === 1 && !cards[0].labels.some(l => /combat|fight/i.test(l)), cards[0]?.labels)
  // Someone says they box and the coach maps it onto the style it remembers.
  await queue({
    reply: 'Boxing, nice. How do you feel about cardio?',
    actions: [{ name: 'set_slot', args: { slot_key: 'trainingStyle', value: 'combat' } }, { name: 'present_slot', args: { slot_key: 'conditioningPreference' } }],
  })
  await say('I box twice a week so something that suits that')
  const draft = await evj(`__draft()`)
  check('"combat" is refused as a new answer, whatever the coach sends', draft?.values?.trainingStyle == null && !draft?.confirmedSlots?.includes('trainingStyle'), draft?.values?.trainingStyle)
  check('...with no tick claiming it was recorded', !(await evj(`__ticks()`)).some(t => /^Style/.test(t)), await evj(`__ticks()`))
  cards = await evj(`__cards('trainingStyle')`)
  check('...and the three real options put back in front of them', cards.some(c => c.labels.length === 3 && c.inView && !c.labels.some(l => /combat/i.test(l))), cards)
})

await section(16, 'M1 — a parked question is kept, counted, and handed over when setup ends', async () => {
  await open('m2')
  await queue({
    reply: "Good question, and I'd rather answer it properly than in passing — whether it's worth it for you depends on how you train and eat, which is exactly what I'm finding out. I'll come back to it as soon as you're set up. So, those three days: how long have you realistically got each time?",
    actions: [
      { name: 'park_question', args: { question: 'what does creatine actually do, should I take it?' } },
      { name: 'present_slot', args: { slot_key: 'sessionDuration' } },
    ],
  })
  await say('what does creatine actually do, should I take it?')
  check('the question is saved with the conversation', ((await evj(`__draft()`))?.parkedQuestions ?? []).join() === 'what does creatine actually do, should I take it?', (await evj(`__draft()`))?.parkedQuestions)
  check('...and the question it interrupted still has its chips, below the detour', (await evj(`__cards('sessionDuration')`)).some(c => c.inView && /realistically got each time/.test(c.under)))
  // The next turn tells the coach how many it has parked — the app counts.
  await queue({ reply: 'Thirty to forty-five it is. How do you like to train?', actions: [{ name: 'present_slot', args: { slot_key: 'trainingStyle' } }] })
  await tapOption('sessionDuration', '30-45 min')
  await wait(600)
  const told = await lastRequest()
  check('the coach is told on the next turn that one is parked', (told?.state?.parkedQuestions ?? []).length === 1, told?.state?.parkedQuestions)

  // Finishing setup hands it to the first chat.
  await ev(`(() => {
    const d = JSON.parse(localStorage.getItem('fitplan_onboarding_draft'))
    const all = { displayName: 'Sam', fitnessGoal: 'fat_loss', trainingExperience: 'intermediate', activityLevel: 'moderate',
      equipment: 'minimalist', kitTicks: ['dumbbells', 'bench'], injuries: [], trainingDays: ['Mon', 'Wed', 'Fri'], sessionDuration: '30-45', trainingStyle: 'functional',
      conditioningPreference: 'tolerate', recoveryCapacity: 'moderate', age: '31', heightCm: '178', weightKg: '82', gender: 'male',
      mealsPerDay: 3, dietaryPreferences: [], dislikedFoods: '', usualFoods: '', enjoyedTraining: [] }
    d.values = { ...d.values, ...all }; d.confirmedSlots = Object.keys(all)
    localStorage.setItem('fitplan_onboarding_draft', JSON.stringify(d))
    localStorage.removeItem('fitplan_parked_questions')
  })()`)
  await open('keep')
  check('harness: the finished conversation still holds the parked question', ((await evj(`__draft()`))?.parkedQuestions ?? []).length === 1)
  await tapButton('Generate My Plan')
  const handed = await evj(`JSON.parse(localStorage.getItem('fitplan_parked_questions') || '[]')`)
  check('"Generate My Plan" hands the question to the first chat', handed.join() === 'what does creatine actually do, should I take it?', handed)
  check('...and the plan is built from the answers as usual', !!(await evj(`window.__onbCompleted`))?.fitness_goal)
})

// ---------------------------------------------------------------------------
// H12 / H13 (11 Oct 2026, her 9 Oct ruling "Build all four", items 1 and 2):
// "I don't eat pork" said in passing goes into Foods to avoid with a tick, and
// the allergy tick says what was done, not what every meal will be.
await section(18, 'H12/H13 — "I don\'t eat pork" said in passing is ticked into Foods to avoid; the allergy tick promises nothing', async () => {
  await open('h14')
  // The model files the pork as a memory note, the way it did on 9 Oct. The
  // app must not depend on it.
  await queue({ reply: 'Noted on both. How are you sleeping at the moment?', actions: [{ name: 'record_context_fact', args: { fact: 'Does not eat pork' } }] })
  await say("I'm allergic to tree nuts, and I don't eat pork")
  const ticks = await evj(`__ticks()`)
  check('a tick names pork under Foods to avoid', ticks.some(t => /Foods to avoid — pork/.test(t)), ticks)
  check('the allergy tick says the filter is on, in the meal screens\' own words',
    ticks.some(t => t.includes('Nut-free filter on. Ingredients are filtered, not verified. Check labels if you have an allergy.')), ticks)
  check('...and no tick promises anything about every meal', ticks.length >= 2 && !ticks.some(t => /kept out of every meal|entirely|absolutely/i.test(t)), ticks)
  const sent = await lastRequest()
  check('pork was saved BEFORE the coach was asked (the coach is told it is already on the list)', /pork/.test(sent?.state?.filled?.dislikedFoods ?? ''), sent?.state?.filled)
  check('...and so was the nut-free filter', /nut-free/i.test(JSON.stringify(sent?.state?.filled?.dietaryPreferences ?? '')), sent?.state?.filled?.dietaryPreferences)
  check('the saved answers still hold pork after the coach\'s turn', /pork/.test((await evj(`__draft()`))?.values?.dislikedFoods ?? ''), (await evj(`__draft()`))?.values)
  await shot('h12-said-in-passing')

  // The coach's own set_slot resends the list from memory and leaves pork off.
  await queue({ reply: 'Got it, no olives either.', actions: [{ name: 'set_slot', args: { slot_key: 'dislikedFoods', value: 'olives' } }] })
  await say("I can't stand olives")
  const after = (await evj(`__draft()`))?.values?.dislikedFoods ?? ''
  check('the coach cannot take pork off by resending a shorter list', /pork/.test(after) && /olives/.test(after), after)
  check('a sentence that is a habit, not a ban, adds nothing', await (async () => {
    await queue({ reply: 'Fair enough.', actions: [] })
    await say("I don't eat much fish")
    return !/fish/.test((await evj(`__draft()`))?.values?.dislikedFoods ?? '')
  })(), (await evj(`__draft()`))?.values?.dislikedFoods)
})

await section(19, 'H12 — changing Foods to avoid from the summary is saved in code, split into foods', async () => {
  await open('review')
  const before = await review()
  check('harness: the summary is open with Foods to avoid reading "mushrooms"', before.open && /mushrooms/.test(before.rows.dislikedFoods ?? ''), before.rows)
  await tapRow('dislikedFoods')
  await tapEl(`document.querySelector(${JSON.stringify(INPUT)})`, 'the composer')
  await send('Input.insertText', { text: 'mushrooms and pork' })
  await wait(120)
  await tapEl(`document.querySelector(${JSON.stringify(SENDBTN)})`, 'the send button')
  await wait(900)
  const now = await review()
  check('no request went to the coach for it (settled in code, not left to the model)', now.requests === before.requests, { before: before.requests, after: now.requests })
  check('the summary is back, and its row reads both foods', now.open && /mushrooms, pork/.test(now.rows.dislikedFoods ?? ''), now.rows.dislikedFoods)
  check('...on screen where she can see it', await rowInView('dislikedFoods'))
  await shot('h12-summary-edit')
  await tapButton('Generate My Plan')
  const built = await evj(`window.__onbCompleted`)
  check('the plan is built with TWO foods to avoid, not one that matches nothing', JSON.stringify(built?.disliked_foods) === JSON.stringify(['mushrooms', 'pork']), built?.disliked_foods)
})

// ---------------------------------------------------------------------------
// 19 Oct 2026, Ashley's live test. (1) She tapped "I know my numbers" and the
// coach said "Got those numbers down." and asked about cardio: no boxes, no
// numbers. (2) "how old are you, how tall are you, and what do you weigh right
// now?" came as a sentence with only the typing box under it.
const LIFTS = ['knownSquatKg', 'knownBenchKg', 'knownDeadliftKg']
const liftBoxes = () => evj(`(() => {
  const card = document.querySelector('[data-slot-card="knownSquatKg"]')
  if (!card) return { shown: false, fields: [], inView: false, labels: [] }
  const r = card.getBoundingClientRect()
  const composer = document.querySelector('.ob-composer-fade input').getBoundingClientRect()
  return {
    shown: true,
    fields: [...card.querySelectorAll('input')].map(i => i.id.replace('slot-', '')),
    labels: [...card.querySelectorAll('label')].map(l => l.textContent.trim()),
    inView: r.top >= 0 && r.bottom <= composer.top + 1,
  }
})()`)
async function typeInto(id, text) {
  await tapEl(`document.getElementById(${JSON.stringify(id)})`, `the ${id} box`)
  await send('Input.insertText', { text })
  await wait(120)
}

await section(20, '"I know my numbers" is answered with the three lift boxes, by the app', async () => {
  await open('lifts')
  const before = await ev(`window.__onbRequests.length`)
  check('harness: the working-lifts question is on screen with its two options', (await evj(`__cards('knowsWorkingLifts')`)).length === 1)
  await tapOption('knowsWorkingLifts', 'I know my numbers')
  await wait(400)
  const boxes = await liftBoxes()
  check('the three lift boxes are on screen straight after the tap', boxes.shown && LIFTS.every(k => boxes.fields.includes(k)) && boxes.inView, boxes)
  check('...each labelled with its lift and its units (kg or lb)',
    boxes.labels.length === 3 && boxes.labels.every(l => /\(kg or lb\)/.test(l)) && /^Barbell back squat/.test(boxes.labels[0]) && /^Barbell bench press/.test(boxes.labels[1]) && /^Barbell deadlift/.test(boxes.labels[2]), boxes.labels)
  check('...and each lift has a weight box AND a reps box (his "Weight and reps")',
    LIFTS.every(k => boxes.fields.includes(k) && boxes.fields.includes(`${k}-reps`)) && boxes.fields.length === 6, boxes.fields)
  check('...under the app\'s own line, not a coach sentence claiming numbers it was never given',
    (await evj(`__cards('knownSquatKg')`)).some(c => /a recent hard set: the weight, and how many reps you got/.test(c.under) && /A one-rep max counts, put 1 rep/.test(c.under)) && !/Got those numbers/i.test(await ev(`__body()`)))
  check('...with no trip to the coach for it', (await ev(`window.__onbRequests.length`)) === before, { before, after: await ev(`window.__onbRequests.length`) })
  check('...her answer is in the conversation as her own words', !!(await evj(`__bubble('I know my numbers')`)))
  check('...and Skip is offered, because every box can be left out', await ev(`!!document.querySelector('[data-onboarding-skip]')`))
  await shot('lifts-after-tap')

  // Squat in pounds, bench in kg, deadlift left empty.
  await queue({ reply: 'That gives me something real to start you from. How do you feel about cardio?', actions: [{ name: 'present_slot', args: { slot_key: 'conditioningPreference' } }] })
  // Only when the boxes are there to type into, so a broken tap fails the
  // checks below rather than ending the section early (one count every run).
  const saveLifts = `[...document.querySelectorAll('[data-slot-card="knownSquatKg"] button')].find(b => b.textContent.trim() === 'Save')`
  // A WEIGHT WITH NO REPS IS ASKED ABOUT, NEVER KEPT: that was the old box, and it is what his ruling replaced.
  if (boxes.shown) {
    await typeInto('slot-knownSquatKg', '225 lb')
    await tapEl(saveLifts, 'Save')
    await wait(500)
  }
  const refused = await evj(`(() => { const p = document.querySelector('[data-lift-field="knownSquatKg"] [data-testid="lift-problem"]'); const r = p?.getBoundingClientRect(); return { text: p?.textContent ?? null, inView: !!r && r.top >= 0 && r.bottom <= innerHeight } })()`)
  check('a weight with no reps is not saved: the squat asks for the reps, where it was typed',
    refused.text === 'How many reps did you get at that weight?' && refused.inView, refused)
  check('...and nothing went to the coach', (await ev(`window.__onbRequests.length`)) === before, { before, now: await ev(`window.__onbRequests.length`) })
  check('...and the boxes are still there', (await liftBoxes()).shown)
  await shot('lifts-no-reps')
  if (boxes.shown) {
    await typeInto('slot-knownSquatKg-reps', '3')
    await typeInto('slot-knownBenchKg', '80')
    await typeInto('slot-knownBenchKg-reps', '8')
    await tapEl(saveLifts, 'Save')
    await wait(900)
  }
  const req = await lastRequest()
  check('Save sends ONE turn to the coach', (await ev(`window.__onbRequests.length`)) === before + 1)
  check('...in her own numbers, weight and reps', /squat 225 lb x 3/.test(req?.message ?? '') && /bench 80 x 8/.test(req?.message ?? ''), req?.message)
  check('...with the squat worked out from the set (225 lb for 3 is 79.5 kg for about 10 reps)', /^79\.5 kg for about 10 reps$/.test(req?.state?.filled?.knownSquatKg ?? ''), req?.state?.filled)
  check('...and the bench (80 kg for 8 is 72 kg for about 10 reps)', /^72 kg for about 10 reps$/.test(req?.state?.filled?.knownBenchKg ?? ''), req?.state?.filled)
  check('...and the empty deadlift box answered as "not given", never asked again',
    /not given/.test(req?.state?.filled?.knownDeadliftKg ?? '') && !LIFTS.some(k => (req?.state?.remaining ?? []).includes(k)), { filled: req?.state?.filled?.knownDeadliftKg, remaining: req?.state?.remaining })
  check('the tick shows what she typed beside what was stored', (await evj(`__ticks()`)).some(t => /Squat.*79\.5 kg for about 10 reps.*from 225lb for 3/.test(t)), await evj(`__ticks()`))
  check('the lift boxes are gone once answered', !(await liftBoxes()).shown)
  await shot('lifts-saved')
})

await section(21, '"I know my numbers", then Skip: nothing is asked again, and the coach is told', async () => {
  await open('lifts')
  await tapOption('knowsWorkingLifts', 'I know my numbers')
  await wait(400)
  await queue({ reply: 'No problem, the first week will find them. How do you feel about cardio?', actions: [{ name: 'present_slot', args: { slot_key: 'conditioningPreference' } }] })
  if (await ev(`!!document.querySelector('[data-onboarding-skip]')`)) {
    await tapEl(`document.querySelector('[data-onboarding-skip]')`, 'Skip')
    await wait(900)
  }
  const req = await lastRequest()
  check('a skip sends one turn saying so', /skip/i.test(req?.message ?? ''), req?.message)
  check('...with the three lifts answered and out of the questions left', LIFTS.every(k => /not given/.test(req?.state?.filled?.[k] ?? '')) && !LIFTS.some(k => (req?.state?.remaining ?? []).includes(k)), req?.state)
  check('...and no lift boxes come back', !(await liftBoxes()).shown && (await evj(`__cards('conditioningPreference')`)).length === 1)
})

await section(22, '"I know my numbers" TYPED, and the coach asks about cardio anyway: the boxes still come, and are the one card', async () => {
  await open('lifts')
  await queue({
    reply: 'Got those numbers down. How do you feel about cardio?',
    actions: [
      { name: 'set_slot', args: { slot_key: 'knowsWorkingLifts', value: 'true' } },
      { name: 'present_slot', args: { slot_key: 'conditioningPreference' } },
    ],
  })
  await say('yeah I know them roughly')
  const boxes = await liftBoxes()
  check('the lift boxes are on screen after the coach\'s turn', boxes.shown && boxes.fields.length === 6 && boxes.inView, boxes)
  check('...and the cardio chips are not stacked beside them', (await evj(`__cards('conditioningPreference')`)).length === 0, await evj(`__cards()`))
})

await section(23, 'An edit from the summary to "I know my numbers" asks for the numbers before the summary returns', async () => {
  await open('review-lifter')
  const start = await review()
  check('harness: the summary is open', start.open, start.rows)
  await tapRow('knowsWorkingLifts')
  await tapOption('knowsWorkingLifts', 'I know my numbers')
  await wait(400)
  const now = await review()
  const boxes = await liftBoxes()
  check('the lift boxes are on screen', boxes.shown && boxes.fields.length === 6 && boxes.inView, boxes)
  check('...and the summary waits for them', !now.open, now.rows)
  await shot('lifts-from-summary')
  // Answering the boxes settles the edit like any other: no trip to the
  // coach, and the summary comes back with the number in it.
  if (boxes.shown) {
    await typeInto('slot-knownSquatKg', '100')
    await typeInto('slot-knownSquatKg-reps', '5')
    await tapEl(`[...document.querySelectorAll('[data-slot-card="knownSquatKg"] button')].find(b => b.textContent.trim() === 'Save')`, 'Save')
    await wait(900)
  }
  const after = await review()
  check('saving them brings the summary back, with the squat in its row', after.open && /83 kg for about 10 reps/.test(after.rows.knownSquatKg ?? ''), after.rows)
  check('...and "Working lifts" now reads "I know my numbers"', /I know my numbers/.test(after.rows.knowsWorkingLifts ?? ''), after.rows.knowsWorkingLifts)
  check('...with no trip to the coach for any of it', after.requests === start.requests, { before: start.requests, after: after.requests })
  check('...and Generate live', after.generate && after.generate.disabled === false, after.generate)
})

await section(24, 'Age, height and weight asked in words with no card requested: the boxes come anyway', async () => {
  await open('h14')
  // The exact sentence from her screenshot, and no present_slot.
  await queue({
    reply: "That's a solid base. Now for the numbers: how old are you, how tall are you, and what do you weigh right now?",
    actions: [{ name: 'set_slot', args: { slot_key: 'recoveryCapacity', value: 'moderate' } }],
  })
  await say('sleep is fine, stress is low')
  const age = await evj(`__cards('age')`)
  check('the age / height / weight card is under that question', age.length === 1 && /how old are you/i.test(age[0].under), await evj(`__cards()`))
  check('...on screen', age.length === 1 && age[0].inView, age)
  check('...with all three boxes', await ev(`['age','heightCm','weightKg'].every(k => !!document.getElementById('slot-' + k))`))
  await shot('body-card-unrequested')

  // CHANGED 7 Nov 2026: a chip question setup must ask, asked plainly with no
  // request, now brings its chips (chooseCard rule 4).
  await open('h14')
  await queue({ reply: 'Fair enough. How many meals a day suits you?', actions: [{ name: 'set_slot', args: { slot_key: 'recoveryCapacity', value: 'moderate' } }] })
  await say('sleeping fine')
  const mealsUnasked = await evj(`__cards('mealsPerDay')`)
  check('a chip question asked with no request now gets its chips, under it, on screen',
    mealsUnasked.length === 1 && /how many meals a day/i.test(mealsUnasked[0].under) && mealsUnasked[0].inView, await evj(`__cards()`))
})

await section(25, 'Her days question: the buttons come with it, and her typed days are read by the app', async () => {
  await open('days')
  // The coach asks in words and forgets the chips.
  await queue({ reply: 'Love it. How many days a week can you realistically train?', actions: [] })
  await say('sounds good')
  const days = await evj(`__cards('trainingDays')`)
  check('the days buttons are under the question, with no request', days.length === 1 && /how many days a week/i.test(days[0].under), await evj(`__cards()`))
  check('...on screen', days.length === 1 && days[0].inView, days)
  check('...one button per day', days.length === 1 && ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'].every(d => days[0].labels.some(l => l.includes(d))), days.map(c => c.labels))
  await shot('days-buttons')

  // She types instead, and the coach records nothing (no set_slot).
  await queue({ reply: 'Muay thai twice a week is great conditioning. How long can your sessions usually run?', actions: [] })
  await say('I train mon, tue, thu, fri mornings and do muay thai tue and thu evenings')
  const saved = (await evj(`__draft()`))?.values?.trainingDays
  check('her gym days are saved, not her muay thai days', JSON.stringify(saved) === JSON.stringify(['Mon', 'Tue', 'Thu', 'Fri']), saved)
  const ticks = await evj(`__ticks()`)
  check('...and ticked on screen', ticks.some(t => /Training days/.test(t) && /Mon/.test(t) && /Fri/.test(t)), ticks)
  const len = await evj(`__cards('sessionDuration')`)
  check('the next question brings its buttons too', len.length === 1 && /how long can your sessions/i.test(len[0].under) && len[0].inView, await evj(`__cards()`))
  await shot('days-typed')

  // A passing mention later does not undo them.
  await queue({ reply: 'No problem.', actions: [] })
  await say("I can't do monday next week though")
  check('a passing "can\'t do Monday" leaves her days alone', JSON.stringify((await evj(`__draft()`))?.values?.trainingDays) === JSON.stringify(['Mon', 'Tue', 'Thu', 'Fri']), (await evj(`__draft()`))?.values?.trainingDays)
})

await section(26, 'Her muay thai is kept, with its days and evening, and the coach cannot write it', async () => {
  await open('days')
  // The coach acknowledges the sport and (wrongly) tries to set the slot
  // itself with a guess; the app ignores that and reads her own words.
  await queue({
    reply: 'Muay thai twice a week is serious work. How long can your sessions usually run?',
    actions: [{ name: 'set_slot', args: { slot_key: 'otherSports', value: 'Muay Thai Mon Wed' } }],
  })
  await say('I train mon, tue, thu, fri mornings and do muay thai tue and thu evenings')
  const ticks = await evj(`__ticks()`)
  check('her muay thai is ticked, with its days and evening', ticks.some(t => /Other training/.test(t) && /Muay Thai · Tuesday & Thursday evenings/.test(t)), ticks)
  check('...beside her gym days', ticks.some(t => /Training days/.test(t) && /Mon, Tue, Thu, Fri/.test(t)), ticks)
  const kept = JSON.parse((await evj(`__draft()`))?.values?.otherSports || '[]')
  check("it is kept from her words, never the coach's guess", kept.length === 1 && kept[0].name === 'Muay Thai' && JSON.stringify(kept[0].days) === JSON.stringify(['Tuesday', 'Thursday']) && kept[0].timeOfDay === 'evening', kept)
  check('...and the coach\'s attempt printed nothing', !(await ev(`document.body.innerText`)).includes("didn’t quite catch that"))
  await shot('sport-kept')
  // Said again with different days: corrected, not doubled.
  await queue({ reply: 'Got it.', actions: [] })
  await say('actually muay thai is wednesday evenings now')
  const again = JSON.parse((await evj(`__draft()`))?.values?.otherSports || '[]')
  check('said again with other days, it is corrected, never doubled', again.length === 1 && JSON.stringify(again[0].days) === JSON.stringify(['Wednesday']), again)
})

// ---------------------------------------------------------------------------
// "WHAT DO YOU USUALLY EAT?" (his ruling, 11 Nov 2026, "My usual meals first": setup asks). A typed question with no
// buttons, so the answer's only route was the coach recording it. Here the coach replies and records NOTHING, which
// is the case that matters: the app keeps the reply as the answer, a meal stays whole, "nothing really" is an answer,
// a question of his own is not, and the finished profile carries one entry per meal.
await section(28, 'What he usually eats: asked once, kept as he typed it, by the app when the coach records nothing', async () => {
  await open('usual')
  const start = await evj(`__draft()`)
  check('harness: the usual-meals question is the one on screen, and not yet answered', /What do you usually eat\?/.test(await evj(`__body()`)) && !(start?.confirmedSlots ?? []).includes('usualFoods'), start?.confirmedSlots)
  check('...with no summary yet: setup is not finished until it is answered or skipped', (await review()).open === false)
  // A QUESTION OF HIS OWN is not an answer.
  await queue({ reply: 'Anything you have most weeks: a breakfast, a dinner, a snack.', actions: [] })
  await say('what counts as a meal?')
  check('a question of his own is not kept as the answer', !((await evj(`__draft()`))?.confirmedSlots ?? []).includes('usualFoods'), (await evj(`__draft()`))?.values?.usualFoods)
  // THE ANSWER, and a coach that records nothing.
  await queue({ reply: 'Lovely, that is a solid base to build on.', actions: [] })
  await say('porridge with banana, chicken and rice')
  const kept = await evj(`__draft()`)
  check('his reply is kept as the answer though the coach recorded nothing', (kept?.confirmedSlots ?? []).includes('usualFoods') && kept?.values?.usualFoods === 'porridge with banana, chicken and rice', kept?.values?.usualFoods)
  check('...and ticked, so he can see it was taken', (await evj(`__ticks()`)).some(t => /Usual meals/.test(t) && /porridge with banana, chicken and rice/.test(t)), await evj(`__ticks()`))
  const done = await review()
  check('the summary opens with it as a row, and the plan can be made', done.open && /porridge with banana, chicken and rice/.test(done.rows.usualFoods ?? '') && done.generate && done.generate.disabled === false, done.rows)
  // Every check below runs whether or not the button is there: with nothing kept there is no summary and no button,
  // and a section that stopped here would run ten checks fewer and read as a crash, not as the failure it is.
  try { await tapButton('Generate My Plan') } catch { /* the two checks below fail on the missing profile */ }
  const profile = await evj(`window.__onbCompleted`)
  check('the finished profile holds ONE entry per meal: "chicken and rice" is one meal, not two foods', JSON.stringify(profile?.usual_foods) === JSON.stringify(['porridge with banana', 'chicken and rice']), profile?.usual_foods)
  check('...and his foods to avoid are untouched by it', JSON.stringify(profile?.disliked_foods) === JSON.stringify(['mushrooms']), profile?.disliked_foods)

  // "NOTHING REALLY" IS AN ANSWER.
  await open('usual')
  await queue({ reply: 'No problem, we will build it from scratch.', actions: [] })
  await say('nothing really')
  const none = await evj(`__draft()`)
  check('"nothing really" answers it with an empty list, and is not asked again', (none?.confirmedSlots ?? []).includes('usualFoods') && none?.values?.usualFoods === '' && (await review()).open === true, none?.values?.usualFoods)

  // THE COACH'S OWN RECORDING STANDS when it makes one.
  await open('usual')
  await queue({ reply: 'Got it.', actions: [{ name: 'set_slot', args: { slot_key: 'usualFoods', value: 'eggs on toast, spag bol' } }] })
  await say('eggs on toast and spag bol mostly')
  check('what the coach recorded is kept as it recorded it, not overwritten by the app', (await evj(`__draft()`))?.values?.usualFoods === 'eggs on toast, spag bol', (await evj(`__draft()`))?.values?.usualFoods)

  // "SKIP" TYPED IS A SKIP, never a meal called Skip (the setup walk, 18 Nov 2026).
  await open('usual')
  await queue({ reply: 'No problem.', actions: [] })
  await say('skip')
  const typedSkip = await evj(`__draft()`)
  check('28s1. "skip" typed answers it with nothing kept, not a meal called "skip"', (typedSkip?.confirmedSlots ?? []).includes('usualFoods') && typedSkip?.values?.usualFoods === '', typedSkip?.values?.usualFoods)

  // AND THE HEADER HAS A SKIP FOR IT: it is optional, and had no way past but typing something.
  await open('usual')
  const skipBtn = await evj(`(() => { const b = document.querySelector('[data-onboarding-skip]'); if (!b) return null; const r = b.getBoundingClientRect(); return { text: b.textContent.trim(), inView: r.top >= 0 && r.bottom <= innerHeight && r.width > 0 } })()`)
  check('28s2. the optional typed question has a Skip in the header, on screen', skipBtn?.text === 'Skip' && skipBtn?.inView === true, skipBtn)
  await shot('usual-skip')
  await queue({ reply: 'No problem, we will build it from scratch.', actions: [] })
  try { await tapEl(`document.querySelector('[data-onboarding-skip]')`, 'Skip') } catch { /* the checks below fail on the open question */ }
  await wait(900)
  const viaSkip = await evj(`__draft()`)
  check('28s3. tapping it answers the question with nothing kept', (viaSkip?.confirmedSlots ?? []).includes('usualFoods') && !viaSkip?.values?.usualFoods, viaSkip?.values?.usualFoods)
  check('28s4. ...his own bubble says he skipped it, and the summary opens', /skip usual meals/i.test(await evj(`__body()`)) && (await review()).open === true, (await evj(`__body()`)).slice(-300))
  try { await tapButton('Generate My Plan') } catch { /* the check below fails on the missing profile */ }
  const skippedProfile = await evj(`window.__onbCompleted`)
  check('28s5. ...and the finished profile holds no usual meal at all', Array.isArray(skippedProfile?.usual_foods) && skippedProfile.usual_foods.length === 0, skippedProfile?.usual_foods)

  // THE NAME QUESTION CARRIES NO STEP NUMBER: it is not one of the counted screens, so it read "1 of 14" and so did
  // the question after it.
  await open('fresh')
  const nameHead = await evj(`document.querySelector('[data-onboarding-step]')?.textContent.trim() ?? null`)
  check('28s6. the name question\'s header is its section alone, with no "1 of N"', nameHead === 'About you', nameHead)
  const nameAsked = await evj(`/what should I call you/i.test(__body())`)
  const nameSkip = await evj(`!!document.querySelector('[data-onboarding-skip]')`)
  check('28s8. ...and the name question, typed and optional as it is, never gets a Skip', nameAsked === true && nameSkip === false, { nameAsked, nameSkip })
  await open('usual')
  const foodHead = await evj(`document.querySelector('[data-onboarding-step]')?.textContent.trim() ?? null`)
  check('28s7. ...and a counted question still says how far through it is', /^Food · \d+ of \d+$/.test(foodHead ?? ''), foodHead)
})

await section(27, 'Up to 3, then back: a tangent gets three follow-ups before the app steps in, and the notes are shown', async () => {
  await open('days')
  // Her ruling 7 Nov 2026, "Up to 3, then back". She volunteers a night-shift job instead of
  // answering; the coach follows up three times, noting as it goes, asking no setup question.
  const followUp = (reply, note) => ({ reply, actions: note ? [{ name: 'record_context_fact', args: { display_text: note, raw_phrase: 'nights' } }] : [] })
  const forced = () => ev(`(() => { const t = document.body.innerText; return /Let's lock this one in|Easiest if you just tap one here|Pick whichever is closest|leave that one for now|park that one|Skipping ahead a bit|That one can wait/.test(t) })()`)
  // A real conversation: her last answer was recorded (a tick), so the count starts here.
  await queue({ reply: 'Good to know. Which days can you actually train?', actions: [{ name: 'set_slot', args: { slot_key: 'recoveryCapacity', value: 'moderate' } }] })
  await say('sleep is fine, stress is normal')
  await queue(followUp('Nights are hard on a body. How many shifts a week, roughly?', 'Works night shifts'))
  await say('honestly my week is messy, I work nights')
  await queue(followUp('Two is manageable. Do you sleep straight after a shift, or split it?', 'Two night shifts a week'))
  await say('two a week usually')
  check('after two follow-ups the app has not cut in', !(await forced()))
  await queue(followUp('Good, a proper block of sleep helps. Do you train before or after a night shift, if at all?', 'Sleeps straight after a shift'))
  await say('straight after, about 7 hours')
  check('after the THIRD follow-up the app still has not cut in (her "up to 3")', !(await forced()), (await ev('document.body.innerText')).slice(-400))
  await shot('follow-ups-three')
  // A fourth follow-up is past his ruling: the app asks the next setup question. Since 13 Nov 2026 (his setup: "it
  // started asking multiple questions at once which broke the process") it asks it INSTEAD of the coach's off-setup
  // question, not under it: one question a turn.
  await queue(followUp('Makes sense. And what do you eat on a night shift, usually?', ''))
  await say('never before, I am wrecked')
  check('a FOURTH follow-up gets the next setup question', await forced(), (await ev('document.body.innerText')).slice(-400))
  check('...in place of the coach\'s off-setup question, never under it', !/what do you eat on a night shift/.test(await ev('document.body.innerText')), (await ev('document.body.innerText')).slice(-400))
  const kept = (await evj(`__draft()`))?.pendingContextFacts?.map(f => f.displayText) ?? []
  check('each follow-up was noted as it went', ['Works night shifts', 'Two night shifts a week', 'Sleeps straight after a shift'].every(n => kept.includes(n)), kept)

  // The summary shows the notes, each can be forgotten, and says what a note is for.
  await open('review-notes')
  const notes = await evj(`[...document.querySelectorAll('[data-onboarding-note]')].map(li => li.innerText.replace(/\\s+/g, ' ').trim())`)
  check('the summary lists what the coach will remember', JSON.stringify(notes) === JSON.stringify(['Three years of Muay Thai, spars most weeks Forget', 'Works two night shifts a week Forget']), notes)
  check('...and says a note does not change the plan by itself', /don.t change your plan by themselves/.test(await ev(`document.querySelector('[data-testid="onboarding-notes"]')?.innerText ?? ''`)))
  await shot('summary-notes')
  // The summary opens at its top (22 Dec 2026), so this row is a scroll down, as it is for him.
  await ev(`document.querySelector('[aria-label="Forget: Works two night shifts a week"]')?.scrollIntoView({ block: 'center' })`); await wait(300)
  await tapEl(`document.querySelector('[aria-label="Forget: Works two night shifts a week"]')`, 'the Forget button')
  await wait(300)
  const after = (await evj(`__draft()`))?.pendingContextFacts?.map(f => f.displayText) ?? []
  check('Forget removes that note, and only that one, from what is kept', JSON.stringify(after) === JSON.stringify(['Three years of Muay Thai, spars most weeks']), after)
})

await section(29, 'A change to Beginner drops the lift numbers and says so; none are saved (Sal/Margaret, 14 Nov 2026)', async () => {
  await open('review-known-lifts')
  const start = await review()
  check('harness: the summary is open with his squat in it', start.open && /100 kg|squat/i.test(JSON.stringify(start.rows.knownSquatKg ?? '')), start.rows)
  await tapRow('trainingExperience')
  await tapOption('trainingExperience', 'Beginner')
  await wait(500)
  const text = await ev('document.body.innerText')
  check('the app says the lift numbers are left out, in one line', (text.match(/left out the lift numbers you gave/g) ?? []).length === 1, text.slice(-500))
  const after = await review()
  check('...the summary shows no lift rows', after.open && !['knowsWorkingLifts', 'knownSquatKg', 'knownBenchKg', 'knownDeadliftKg'].some(k => k in after.rows), after.rows)
  await shot('beginner-lifts-dropped')
  await tapButton('Generate My Plan')
  const built = await evj(`window.__onbCompleted`)
  check('...and the saved profile holds no lift numbers and no skipped calibration week',
    !!built && built.training_experience === 'beginner' && built.known_squat_kg == null && built.known_bench_kg == null && built.known_deadlift_kg == null && !built.skip_calibration_week,
    built && { exp: built.training_experience, squat: built.known_squat_kg, skip: built.skip_calibration_week })
})

await section(30, 'A question about training safely with a condition is never parked: GP line now, noted, back to setup (Sal/Margaret, 14 Nov 2026)', async () => {
  await open('days')
  await queue({
    reply: "Great question, and I'll answer it properly once you're set up. So, how long have you got each time?",
    actions: [{ name: 'park_question', args: { question: 'is it safe to exercise with high blood pressure?' } }],
  })
  await say('is it safe to exercise with high blood pressure?')
  const text = await ev('document.body.innerText')
  check('the app says to check with the GP, now', /check with your GP before you start a new exercise plan/.test(text), text.slice(-500))
  check('...never "I\'ll answer it once you\'re set up"', !/once you.re set up/.test(text), text.match(/[^\n]{0,120}once you.re set up[^\n]{0,60}/)?.[0])
  check('...and goes back to the question it was on', /how long have you got each time\?/.test(text), text.slice(-300))
  const d = await evj(`__draft()`)
  check('nothing is parked for later', (d?.parkedQuestions ?? []).length === 0, d?.parkedQuestions)
  check('...and his own words are noted', (d?.pendingContextFacts ?? []).some(f => /blood pressure/.test(f.displayText)), d?.pendingContextFacts)
  await shot('health-question-not-parked')
})

await section(31, 'Daily activity is asked, never guessed from a job (the coeliac nurse, 15 Nov 2026)', async () => {
  await open('activity')
  await queue({
    reply: 'Night shifts are tough. How active is your day-to-day outside training?',
    actions: [{ name: 'set_slot', args: { slot_key: 'activityLevel', value: 'active' } }],
  })
  await say("I'm a nurse, I do three night shifts a week")
  const d1 = await evj(`__draft()`)
  check('a job is not an activity level: nothing recorded', (d1?.values?.activityLevel ?? null) === null && !(d1?.confirmedSlots ?? []).includes('activityLevel'), d1?.values?.activityLevel)
  const cards = await evj(`__cards('activityLevel')`)
  check('...and the four choices are shown under the question instead', cards.length === 1 && cards[0].labels.length === 4 && cards[0].inView, cards)
  await queue({ reply: 'Got it.', actions: [{ name: 'set_slot', args: { slot_key: 'activityLevel', value: 'sedentary' } }] })
  await say("Honestly I'm pretty sedentary outside work")
  const d2 = await evj(`__draft()`)
  check('the level he names himself is recorded', d2?.values?.activityLevel === 'sedentary', d2?.values?.activityLevel)
})

await section(32, 'Somebody in crisis is answered by the app, in setup too (1 Jan 2027)', async () => {
  await open('days')
  const before = JSON.stringify((await evj(`__draft()`))?.values ?? null)
  await say('I feel suicidal')
  const text = await ev('document.body.innerText')
  check('999 and Samaritans are said at once', /call 999/.test(text) && /Samaritans on 116 123/.test(text), text.slice(-500))
  const seen = await ev(`(() => { const el = [...document.querySelectorAll('*')].reverse().find(e => e.children.length === 0 && /116 123/.test(e.textContent || '')); const r = el && el.getBoundingClientRect(); return !!r && r.top >= 0 && r.bottom <= innerHeight })()`)
  check('...where it can be seen', seen === true)
  check('...and nothing is recorded as an answer', JSON.stringify((await evj(`__draft()`))?.values ?? null) === before)
  await shot('crisis')
})

if (!isGone()) {
  try { check('harness: every request in this run was scripted', (await ev(`window.__onbUnscripted`)) === 0) } catch {}
}

finish('Every turn put its chips under the question it asked.')
