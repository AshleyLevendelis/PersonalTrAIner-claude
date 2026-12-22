// ---------------------------------------------------------------------------
// verify:onboarding-live-dec21 — HIS FRESH SETUP ON THE LIVE APP, 21 DEC 2026, replayed on the real setup screen at
// 390x844 with the coach scripted (scripted.tsx). The coach's replies are his, word for word, UNCLEANED: this is the
// screen's own half, which holds before the onboarding-chat deploy lands.
//
//   1. His reply with "STILL UNKNOWN: ... (Wait, let me present gender)" shows only what the coach meant to say, and
//      the header reads Body, not Training.
//   2. A two-question reply puts one question on screen.
//   3. The headline is the question the options answer, with no bullet; the newer question's words are not drawn.
//   3b. "I do roughly 13k steps a day" answers the activity question; it is not asked again.
//   4. The count never goes backwards.
//   5. The body boxes keep what he typed across a reload before Save, and Save records them.
//   6. "Pregnant" is not on the injuries card once he has said male; it is while sex is not known.
//   7. A note said twice ("13k" / "13,000") is kept once.
// ---------------------------------------------------------------------------
import { createServer } from 'http'
import { readFileSync, existsSync, writeFileSync } from 'fs'
import { join, extname } from 'path'
import { createRequire } from 'module'
const require = createRequire(new URL('../package.json', import.meta.url).pathname)
const { chromium } = require('playwright')
const DIST = new URL('./dist/', import.meta.url).pathname
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml', '.json': 'application/json', '.woff2': 'font/woff2' }
const server = createServer((req, res) => {
  const p = decodeURIComponent(req.url.split('?')[0])
  const f = join(DIST, p === '/' ? '/.onb-harness/scripted.html' : p)
  if (!existsSync(f)) { res.writeHead(404); res.end('nf'); return }
  res.writeHead(200, { 'Content-Type': TYPES[extname(f)] ?? 'application/octet-stream' }); res.end(readFileSync(f))
})
await new Promise(r => server.listen(0, '127.0.0.1', r))
const origin = `http://127.0.0.1:${server.address().port}`
const browser = await chromium.launch()
const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 1, isMobile: true, hasTouch: true })
const page = await ctx.newPage()
const pageErrors = []
page.on('pageerror', e => pageErrors.push(String(e.message)))
const wait = ms => new Promise(r => setTimeout(r, ms))
let failures = 0, ran = 0
const check = (name, ok, detail) => { ran++; if (ok) console.log(`    ✓ ${name}`); else { failures++; console.error(`    ✗ ${name}${detail !== undefined ? ` — ${JSON.stringify(detail).slice(0, 400)}` : ''}`) } }
const shot = async name => { try { writeFileSync(new URL(`./live-dec21-${name}.png`, import.meta.url).pathname, await page.screenshot()) } catch { /* a missing picture is not a check */ } }
const INPUT = '.ob-composer-fade input'
let loads = 0
const open = async state => { await page.goto(`${origin}/?state=${state}&n=${++loads}`); await wait(1200) }
const queue = turn => page.evaluate(t => window.__onbQueue.push(t), turn)
const say = async t => { await page.fill(INPUT, t, { timeout: 5000 }).catch(() => {}); await wait(100); await page.locator('button:has(svg.lucide-send)').click({ timeout: 5000 }).catch(() => {}); await wait(1300) }
const draft = () => page.evaluate(() => JSON.parse(localStorage.getItem('fitplan_onboarding_draft') || 'null'))
const screenText = () => page.evaluate(() => document.querySelector('.ob-canvas')?.innerText ?? '')
const headline = async () => (await page.locator('[data-onboarding-question]').allTextContents()).map(t => t.trim())
const step = async () => (await page.locator('[data-onboarding-step]').textContent().catch(() => '')) ?? ''
const qMarks = t => (t.match(/\?/g) ?? []).length
const editDraft = async fn => { await page.evaluate(fn); await page.goto(`${origin}/?state=keep&n=${++loads}`); await wait(1200) }

console.log('\nHIS FRESH SETUP, 21 DEC 2026\n')

const HIS = "Glad to hear your sleep and stress are in decent shape — that'll help recovery a lot. For your calorie targets, should I use the male or female formula? STILL UNKNOWN: mealsPerDay, dietaryPreferences, dislikedFoods, usualFoods. (Wait, let me present gender)."

console.log('  1. A note the model wrote to itself is not shown')
await open('h14')
await queue({ reply: HIS, actions: [] })
await page.locator('[data-slot-card="recoveryCapacity"]').getByText(/sleep well/i).first().click({ timeout: 3000 }).catch(async () => {
  await page.locator('[data-slot-card="recoveryCapacity"] [role="radio"], [data-slot-card="recoveryCapacity"] [aria-pressed]').first().click({ timeout: 3000 }).catch(() => {})
})
await wait(1400)
let text = await screenText()
let h = await headline()
await shot('1-debris')
check('1a. nothing internal on screen', !/STILL UNKNOWN|mealsPerDay|dietaryPreferences|usualFoods|Wait, let me|present gender/.test(text), text.slice(0, 400))
check('1b. the headline is the sex question, as the coach meant it', h.length === 1 && h[0] === 'For your calorie targets, should I use the male or female formula?', h)
check('1c. the header names the Body part of setup', /^Body · /.test(await step()), await step())
const d1 = await draft()
const lastCoach1 = [...(d1?.messages ?? [])].reverse().find(m => m.role === 'assistant' && !m.isReceipt)
check('1d. what is kept in the conversation is clean too', !!lastCoach1 && !/STILL|Wait/.test(lastCoach1.content), lastCoach1)

console.log('\n  2. Two questions in one turn become one')
await open('h14')
await queue({ reply: 'For your calorie math, should I use the male or female formula? And to help shape recovery, how are your sleep and stress holding up at the moment?', actions: [] })
await say('Sorry, what was that?')
text = await screenText(); h = await headline()
await shot('2-two-questions')
check('2a. one question on screen', h.length === 1 && h[0] === 'For your calorie math, should I use the male or female formula?', h)
check('2b. the second question is nowhere on screen', !/holding up at the moment/.test(text), text.slice(0, 400))
await open('meals-card')
await queue({ reply: 'Brilliant. So how many meals a day works for you, and do you have any dietary preferences or allergies I should know about?', actions: [] })
await say('ok')
text = await screenText()
await shot('2-meals-and-diet')
check('2c. his meals-and-diet sentence asks one thing', /how many meals a day works for you\?/i.test(text) && !/dietary preferences or allergies I should/i.test(text), text.slice(0, 400))

console.log('\n  3. The headline is the question the options answer')
await open('activity')
await queue({ reply: 'Outside of training, how active are your days?', actions: [{ name: 'present_slot', args: { slot_key: 'activityLevel' } }] })
await say('ok')
await queue({ reply: '• How are your sleep and stress at the moment?', actions: [] })
await say("What's a deload?")
h = await headline(); text = await screenText()
await shot('3-headline-matches')
const cards3 = await page.locator('[data-slot-card]').evaluateAll(els => els.map(e => e.getAttribute('data-slot-card')))
check('3a. one set of options on screen', cards3.length === 1, cards3)
check('3b. ...and the headline is the question they answer, with no bullet', h.length === 1 && h[0] === 'How are your sleep and stress at the moment?' && cards3[0] === 'recoveryCapacity', { h, cards3 })
check('3c. no bullet anywhere on screen', !/•/.test(text), text.slice(0, 300))
check('3d. the older activity question is not drawn beside it', !/how active are your days\?/i.test(text), text.slice(0, 400))
const d3a = await draft()
check('3d2. ...and it is still open, to come round again', !d3a?.confirmedSlots?.includes('activityLevel'), d3a?.confirmedSlots)
check('3e. the header reads Training for the recovery question', /^Training · /.test(await step()), await step())
// The coach answers his question and asks nothing: the activity card still open holds the screen, as its headline.
await open('activity')
await queue({ reply: 'Outside of training, how active are your days?', actions: [{ name: 'present_slot', args: { slot_key: 'activityLevel' } }] })
await say('ok')
await queue({ reply: "A deload is a lighter week so your body catches up. Want me to say more, or shall we carry on?", actions: [] })
await say("What's a deload?")
h = await headline(); text = await screenText()
await shot('3-card-holds')
const cards3b = await page.locator('[data-slot-card]').evaluateAll(els => els.map(e => e.getAttribute('data-slot-card')))
check('3e2. an open card with no newer card is the headline', cards3b.length === 1 && cards3b[0] === 'activityLevel' && h.length === 1 && /how active are your days\?$/i.test(h[0]), { h, cards3b })
check('3e3. ...and the coach\'s own question is not drawn beside it', !/shall we carry on\?/.test(text) && /A deload is a lighter week/.test(text), text.slice(0, 500))

// A detour answered with nothing asked: the card still waiting is the question; the app adds none of its own.
await open('m2')
await queue({ reply: "Good question. I'll come back to it properly once we're set up.", actions: [] })
await say('what does creatine actually do, should I take it?')
const cards3c = await page.locator('[data-slot-card]').evaluateAll(els => els.map(e => e.getAttribute('data-slot-card')))
h = await headline()
await shot('3-detour')
check('3e4. after a detour the waiting card is the one question, and no other is added', cards3c.length === 1 && cards3c[0] === 'sessionDuration' && h.length === 1 && /realistically got/.test(h[0]), { cards3c, h })

console.log('\n  3b. Daily steps answer the activity question')
await open('activity')
await queue({ reply: '13k a day is a lot of moving. How are your sleep and stress at the moment?', actions: [{ name: 'present_slot', args: { slot_key: 'recoveryCapacity' } }] })
await say('I do roughly 13k steps a day')
const d3 = await draft()
h = await headline()
await shot('3b-steps')
check('3f. activity is recorded as Very active', d3?.values?.activityLevel === 'active' && d3?.confirmedSlots?.includes('activityLevel'), d3?.values?.activityLevel)
check('3g. the activity options are not on screen', (await page.locator('[data-slot-card="activityLevel"]').count()) === 0)
check('3h. the next question is the recovery one', h.length === 1 && /sleep and stress/.test(h[0]), h)

console.log('\n  4. The count never goes backwards, and the label follows the question asked')
// He says he trains at a full gym after all: the kit ticks stop applying, so the answered count falls by one.
await open('h14')
const before = await step()
await queue({ reply: 'Full gym it is. How are your sleep and stress at the moment?', actions: [{ name: 'set_slot', args: { slot_key: 'equipment', value: 'full_gym' } }, { name: 'present_slot', args: { slot_key: 'recoveryCapacity' } }] })
await say('Actually I train at a full gym')
const after = await step()
const n = s => Number((s.match(/· (\d+) of/) ?? [])[1] ?? NaN)
const d4 = await draft()
check('4a. the step shown does not fall when an answer stops counting', d4?.values?.equipment === 'full_gym' && n(after) >= n(before), { before, after, equipment: d4?.values?.equipment })
// A question asked in words with no options: the label is the part of setup it belongs to, not the last card's.
await open('h14')
await queue({ reply: 'Lovely. What do you usually eat? Tell me a few favourites.', actions: [] })
await say('Stretched thin')
await shot('4-label')
check('4b. "What do you usually eat?" reads Food', /^Food · /.test(await step()), await step())
console.log('\n  5. The body boxes keep what he typed')
await open('age-card')
await page.fill('#slot-age', '1989-01-17').catch(() => {}); await page.fill('#slot-heightCm', '178').catch(() => {}); await page.fill('#slot-weightKg', '86').catch(() => {})
await wait(300)
await page.goto(`${origin}/?state=keep&n=${++loads}`); await wait(1300)
const boxes = await page.evaluate(() => ({ dob: document.querySelector('#slot-age')?.value ?? null, h: document.querySelector('#slot-heightCm')?.value ?? null, w: document.querySelector('#slot-weightKg')?.value ?? null }))
await shot('5-after-redraw')
check('5a. after the screen is drawn afresh, the boxes still hold 17/01/1989, 178 and 86', boxes.dob === '1989-01-17' && boxes.h === '178' && boxes.w === '86', boxes)
await queue({ reply: 'Thanks. For your calorie targets, should I use the male or female formula?', actions: [{ name: 'present_slot', args: { slot_key: 'gender' } }] })
await page.locator('[data-slot-card="age"]').getByRole('button', { name: 'Save' }).click({ timeout: 3000 }).catch(() => {})
await wait(1400)
const d5 = await draft()
check('5b. Save records them', d5?.values?.age === '37' && String(d5?.values?.heightCm) === '178' && String(d5?.values?.weightKg) === '86', d5?.values && { age: d5.values.age, h: d5.values.heightCm, w: d5.values.weightKg })
const kept = await page.evaluate(() => localStorage.getItem('fitplan_onboarding_numeric_draft'))
check('5c. ...and the boxes kept on the phone are cleared', kept === null, kept)
check('5d. no empty body card is left on screen', (await page.locator('[data-slot-card="age"]').count()) === 0)

console.log('\n  6. "Pregnant" and a man')
await open('injuries')
const preg = () => page.locator('[data-slot-card="injuries"]').getByText(/^Pregnant$/).count()
check('6a. sex not known: Pregnant is offered (a safety rule)', (await preg()) === 1, await preg())
await editDraft(() => { const d = JSON.parse(localStorage.getItem('fitplan_onboarding_draft')); d.values.gender = 'male'; d.confirmedSlots.push('gender'); localStorage.setItem('fitplan_onboarding_draft', JSON.stringify(d)) })
await shot('6-male')
check('6b. male: no Pregnant tick on the injuries card', (await page.locator('[data-slot-card="injuries"]').count()) === 1 && (await preg()) === 0, await preg())
await editDraft(() => { const d = JSON.parse(localStorage.getItem('fitplan_onboarding_draft')); d.values.gender = 'female'; localStorage.setItem('fitplan_onboarding_draft', JSON.stringify(d)) })
check('6c. female: Pregnant is offered', (await preg()) === 1, await preg())

console.log('\n  7. A note said twice is kept once')
await open('h14')
await queue({ reply: 'Lots of walking, love it. How are your sleep and stress at the moment?', actions: [
  { name: 'record_context_fact', args: { display_text: 'averages around 13k steps a day', raw_phrase: 'I do roughly 13k steps a day' } },
  { name: 'record_context_fact', args: { display_text: 'averages around 13,000 steps a day', raw_phrase: 'roughly 13k steps a day' } },
  { name: 'record_context_fact', args: { display_text: 'works nights', raw_phrase: 'I work nights' } },
] })
await say('I do roughly 13k steps a day and I work nights')
const d7 = await draft()
const notes = (d7?.pendingContextFacts ?? []).map(f => f.displayText)
check('7a. one steps note, and the other note kept', notes.filter(t => /steps/.test(t)).length === 1 && notes.includes('works nights'), notes)

console.log('\n  8. A warning reaches the screen, and a short reply is not a reason to ask again')
await open('h14')
await queue({ reply: 'IMPORTANT: if you get chest pain, stop and call 999. How are your sleep and stress at the moment? If it is ever sharp, see your GP first. And how many meals a day works for you?', actions: [] })
await say('I sometimes get a tight chest')
text = await screenText()
await shot('8-warning')
check('8a. the warning before the question is on screen, whole', /IMPORTANT: if you get chest pain, stop and call 999\./.test(text), text.slice(0, 500))
check('8b. ...and the one after it, with the second question gone', !/meals a day/.test(text) && /If it is ever sharp, see your GP first\./.test(text), text.slice(0, 500))
for (const [n8, reply] of [['8c', 'Got it.'], ['8d', 'STILL UNKNOWN: mealsPerDay, gender. (Wait, let me present gender)']]) {
  await open('h14')
  await queue({ reply, actions: [{ name: 'set_slot', args: { slot_key: 'recoveryCapacity', value: 'moderate' } }] })
  await say('sleep is ok, stress is ok')
  const d8 = await draft(); h = await headline()
  await shot(`${n8}-after-answer`)
  check(`${n8}. "${reply.slice(0, 20)}": the answer is kept and a different question comes next`, d8?.confirmedSlots?.includes('recoveryCapacity') && h.length === 1 && h[0].length > 8 && !/sleep and stress/i.test(h[0]), { h, v: d8?.values?.recoveryCapacity })
}

check('no page errors', pageErrors.length === 0, pageErrors)
const unscripted = await page.evaluate(() => window.__onbUnscripted)
check('every coach turn was scripted', unscripted === 0, unscripted)
console.log(`\n${ran} checks ran, ${failures} failed`)
await browser.close(); server.close()
process.exit(failures > 0 ? 1 : 0)
