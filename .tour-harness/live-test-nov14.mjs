// ---------------------------------------------------------------------------
// verify:live-test-nov14 — HIS EVENING LIVE TEST, 14 NOV 2026, ON THE REAL SCREENS AT 390px.
//   A. the chat: "how do I do box jumps?" gets the app's "Find a video on YouTube" button (https, YouTube, new tab, 44px);
//      "show me a video" gets it again and a bare address the coach typed becomes a link; a long change row on an
//      offer keeps the new half wide enough to read (his screenshot: one or two letters a line);
//   B. Nutrition (the whole app): a day on the shopping list whose dinner changed since says so, with "Update list",
//      and after the tap it is on the list again;
//   C. Exercise (the whole app): with the plan begun today, the days of this week before it read "Before your plan
//      began", never as sessions.
// The coach is stubbed at the fetch boundary; every other answer is the app's own. Every check runs every time.
// ---------------------------------------------------------------------------
import { createServer } from 'http'
import { readFileSync, existsSync, writeFileSync } from 'fs'
import { join, extname } from 'path'
import { createRequire } from 'module'
const require = createRequire(new URL('../package.json', import.meta.url).pathname)
const { chromium } = require('playwright')
const DIST = new URL('./dist/', import.meta.url).pathname
const T = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml', '.json': 'application/json', '.woff2': 'font/woff2' }
const server = createServer((q, r) => { const p = decodeURIComponent(q.url.split('?')[0]); const f = join(DIST, p); if (!existsSync(f)) { r.writeHead(404); r.end('nf'); return } r.writeHead(200, { 'Content-Type': T[extname(f)] ?? 'application/octet-stream' }); r.end(readFileSync(f)) })
await new Promise(r => server.listen(0, '127.0.0.1', r))
const origin = `http://127.0.0.1:${server.address().port}`
const browser = await chromium.launch()
const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 1, isMobile: true, hasTouch: true })
const page = await ctx.newPage()
const errors = []
page.on('pageerror', e => errors.push(String(e.message)))
const wait = ms => new Promise(r => setTimeout(r, ms))
let failures = 0, ran = 0
const check = (name, ok, detail) => { ran++; if (ok) console.log(`    ✓ ${name}`); else { failures++; console.error(`    ✗ ${name}${detail !== undefined ? ` — ${JSON.stringify(detail).slice(0, 400)}` : ''}`) } }
const shot = async name => { try { writeFileSync(new URL(`./live-nov14-${name}.png`, import.meta.url).pathname, await page.screenshot()) } catch { /* not a check */ } }
const dismissEmail = async () => { const b = page.getByRole('button', { name: /Not now/ }); if (await b.count()) { await b.first().click({ timeout: 3000 }).catch(() => {}); await wait(500) } }
const body = () => page.evaluate(() => document.body.innerText)
const until = async (fn, ok, tries = 40) => { let v; for (let i = 0; i < tries; i++) { v = await fn().catch(() => null); if (ok(v)) return v; await wait(250) } return v }

// The coach, stubbed: a how-to, a video request answered with a bare address, and a swap offer.
await page.addInitScript(() => {
  const realFetch = window.fetch
  window.fetch = async (url, init) => {
    if (String(url).includes('chat-gemini')) {
      window.__coachCalls = (window.__coachCalls || 0) + 1
      const said = String(JSON.parse((init && init.body) || '{}').message || '')
      const reply = b => new Response(JSON.stringify(b), { status: 200, headers: { 'Content-Type': 'application/json' } })
      if (/skipping rope/i.test(said)) return reply({ reply: 'Skipping rope is a great pick for 10 minutes! Try 30 seconds of jumping followed by 30 seconds of rest for 10 rounds.' })
      if (/should i have the chicken salad/i.test(said)) return reply({ reply: 'Yes, it suits today: plenty of protein and light enough for the afternoon.', answer_first: true, proposal: { kind: 'propose_meal_addition', rawArgs: { meal_slot: 'lunch', meal_name: 'Chicken salad with potatoes', ingredients: ['200g roast chicken breast', '275g new potatoes boiled', '60g smoked salmon'], origin_verbatim_quote: 'Should I have the chicken salad for lunch?' } } })
      // A meal he likes (16 Nov 2026): the like is saved; the button he taps is his instruction to add it.
      if (/^I like having greek yoghurt/i.test(said)) return reply({ reply: '', memoryIntent: { tool: 'record_fact', rawArgs: { origin_verbatim_quote: said, kind: 'food_preference', domain: 'food', polarity: 'like', hardness: 'soft', target_phrase: 'greek yoghurt with fruit and almonds' } } })
      if (/every breakfast this week/i.test(said)) return reply({ reply: '', proposal: { kind: 'propose_meal_addition', rawArgs: { meal_slot: 'breakfast', meal_name: 'Greek yoghurt with berries and almonds', ingredients: ['250g low-fat greek yoghurt', '100g blueberries', '20g almonds'], date: '2026-09-17', days: 7, origin_verbatim_quote: said } } })
      // His device test B6 (29 Nov 2026): toast with honey, then "how much should I have?". The coach sends the dish with
      // NO as_suggestion flag, as a dinner that leaves the day short on protein: the trade-off question must not win.
      if (/how much should I have/i.test(said)) return reply({ reply: '', proposal: { kind: 'propose_meal_addition', rawArgs: { meal_slot: 'dinner', meal_name: 'Toast with honey', ingredients: ['80g wholemeal bread', '20g honey'], origin_verbatim_quote: said } } })
      if (/how much of each/i.test(said)) return reply({ reply: '', proposal: { kind: 'propose_meal_addition', rawArgs: { meal_slot: 'lunch', meal_name: 'Roast chicken, new potatoes & smoked salmon', ingredients: ['200g roast chicken breast', '275g new potatoes boiled', '60g smoked salmon'], origin_verbatim_quote: 'Tell me how much of each to have', as_suggestion: true } } })
      if (/plank/i.test(said)) return reply({ reply: 'Hold a plank and use the stopwatch to see how long you last.' })
      // A screen the coach NAMES is one tap away (18 Nov 2026): one screen gets a button, two get none.
      if (/oats on my list/i.test(said)) return reply({ reply: 'Yes, oats are on your shopping list already, in the cupboard aisle.' })
      if (/plates and the list/i.test(said)) return reply({ reply: 'The plate calculator covers the plates, and your shopping list covers the food.' })
      if (/track/i.test(said)) return reply({ reply: 'Run 4 laps and use the lap timer so you can see your pacing.' })
      if (/box jumps/i.test(said)) return reply({ reply: '1. Stand a foot from the box.\n2. Swing your arms and jump.\n3. Land softly, then step down.' })
      if (/video/i.test(said)) return reply({ reply: 'Here is a great tutorial: www.youtube.com/watch?v=abc123' })
      if (/signed up for a 10k/i.test(said)) return reply({ reply: '', proposal: { kind: 'propose_running_goal', rawArgs: { goal: '10k', reason: 'Signed up for a 10k.' } } })
      if (/swap/i.test(said)) return reply({ reply: '', proposal: { kind: 'propose_exercise_swap', rawArgs: { day: '', old_item: window.__swapOld, new_item: 'leg press', scope: 'today', reason: 'Rack is busy.' } } })
      return reply({ reply: 'Good question.' })
    }
    return realFetch(url, init)
  }
})
const say = async text => {
  await page.evaluate(t => { const a = document.querySelector('textarea'); const s = Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, 'value').set; s.call(a, t); a.dispatchEvent(new Event('input', { bubbles: true })) }, text)
  await wait(300)
  const sent = await page.evaluate(() => { const b = [...document.querySelectorAll('button')].find(x => /send/i.test(x.getAttribute('aria-label') || '')); if (!b || b.disabled) return false; b.click(); return true })
  await wait(2500)
  return sent
}
const videoButtons = () => page.evaluate(() => [...document.querySelectorAll('[data-testid="form-video"]')].map(a => {
  const r = a.getBoundingClientRect()
  return { text: a.textContent.trim(), href: a.getAttribute('href'), target: a.getAttribute('target'), rel: a.getAttribute('rel'), h: Math.round(r.height), inView: r.top >= 0 && r.bottom <= innerHeight }
}))

console.log('\nA. The chat')
await page.goto(`${origin}/.tour-harness/chat.html?day=mid`)
await until(() => page.evaluate(() => !!document.querySelector('textarea')), v => v === true, 120)
check('A0. the chat is up', await page.evaluate(() => !!document.querySelector('textarea')))
check('A1. "how do I do box jumps?" is sent', await say('how do I do box jumps?'))
const v1 = await until(videoButtons, v => Array.isArray(v) && v.length >= 1)
check('A2. the reply carries a "Find a video on YouTube" button for Box Jumps', v1?.length === 1 && /Find a video on YouTube: Box Jumps/.test(v1[0].text), v1)
check('A3. ...to a YouTube search the app built: https, the exercise\'s name', v1?.[0]?.href === 'https://www.youtube.com/results?search_query=Box%20Jumps%20exercise%20form%20tutorial', v1?.[0]?.href)
check('A4. ...opening in a new tab, safely', v1?.[0]?.target === '_blank' && /noopener/.test(v1?.[0]?.rel ?? ''), v1?.[0])
check('A5. ...a thumb\'s height (44px)', (v1?.[0]?.h ?? 0) >= 44, v1?.[0]?.h)
await shot('video')
check('A6. "show me a video" is sent', await say('show me a video'))
const v2 = await until(videoButtons, v => Array.isArray(v) && v.length >= 2)
check('A7. its reply carries the button again, named from what he asked before', v2?.length === 2 && /Box Jumps/.test(v2[1].text), v2)
const typed = await page.evaluate(() => [...document.querySelectorAll('a')].filter(a => /youtube\.com\/watch\?v=abc123/.test(a.getAttribute('href') || '')).map(a => ({ href: a.getAttribute('href'), target: a.getAttribute('target') })))
check('A8. the address the coach typed is now a link the chat opens in a new tab', typed.length === 1 && typed[0].target === '_blank', typed)
check('A9. a plain question gets no video button', await say('did I train well this week?') && (await videoButtons()).length === 2)
// HIS SCREENSHOT, 16 Nov 2026: "Show me videos of today's exercises" drew ONE button, for an exercise not in the session.
const sessionNames = await page.evaluate(() => window.__todaysExercises ?? null)
check('A9c. "Show me videos of today\'s exercises" is sent', await say("Show me videos of today's exercises"))
const v3 = await until(videoButtons, v => Array.isArray(v) && v.length > 2)
const added = (v3 ?? []).slice(2).map(b => b.text.replace(/^Find a video on YouTube: /, ''))
check('A9d. it draws a button for EACH exercise of today\'s session (not one, and not one that is not in it)', added.length >= 3 && new Set(added).size === added.length && !added.includes('Scapular Pull-Ups') && (!Array.isArray(sessionNames) || JSON.stringify(added) === JSON.stringify(sessionNames)), { added, sessionNames })
await shot('video-session')
await shot('video-2')
check('A9b. "I\'ve signed up for a 10k" with no date: the app asks when, and draws no Apply', await say("I've signed up for a 10k and I want to train for it")
  && await until(() => body(), b => /When is it\?/.test(b ?? '')).then(b => /When is it\?/.test(b ?? ''))
  && await page.evaluate(() => ![...document.querySelectorAll('button')].some(b => /^Apply/.test(b.textContent.trim()))))

// HIS REQUEST, 16 Nov 2026: the coach suggests intervals, and one tap starts the round timer at those numbers.
check('A12. "Skipping rope?" is sent', await say('Skipping rope?'))
const tb = await until(() => page.evaluate(() => { const b = document.querySelector('[data-testid="start-intervals"]'); if (!b) return null; const r = b.getBoundingClientRect(); return { text: b.textContent.trim(), h: Math.round(r.height) } }), v => !!v)
check('A13. the reply carries a one-tap "Start the timer" at its own numbers, 10 × 30s with 30s rest', !!tb && /^10 × 30s, 30s rest · Start (now|· \d+s countdown)$/.test(tb.text) && tb.h >= 44, tb)
await shot('intervals-button')
await page.locator('[data-testid="start-intervals"]').first().click({ timeout: 6000 }).catch(() => {})
await wait(800)
const started = await page.evaluate(() => {
  const key = Object.keys(localStorage).find(k => k.startsWith('fitplan_timers_v1:'))
  const rec = key ? JSON.parse(localStorage.getItem(key) || 'null') : null
  return { hash: location.hash, mode: rec?.mode ?? null, config: rec?.roundConfig ?? null }
})
check('A14. ...and tapping it starts the round timer at those numbers and opens Tools', started.mode === 'round' && started.config?.rounds === 10 && started.config?.workSeconds === 30 && started.config?.restSeconds === 30 && /tools/.test(started.hash), started)
check('A15. a reply with no intervals in it carries no timer button', await page.evaluate(() => [...document.querySelectorAll('[data-testid="start-intervals"]')].length === 1))

// AND ANY TIMER (his request, 16 Nov 2026): a stopwatch or a lap timer the coach names gets its own start button.
const readTimer = () => page.evaluate(() => {
  const key = Object.keys(localStorage).find(k => k.startsWith('fitplan_timers_v1:'))
  const rec = key ? JSON.parse(localStorage.getItem(key) || 'null') : null
  return { hash: location.hash, mode: rec?.mode ?? null, running: rec?.running ?? null, rounds: rec?.roundConfig?.rounds ?? null }
})
const lastTimerButton = () => page.evaluate(() => { const all = [...document.querySelectorAll('[data-testid="start-timer"]')]; const b = all[all.length - 1]; if (!b) return null; const r = b.getBoundingClientRect(); return { text: b.textContent.trim(), kind: b.getAttribute('data-timer-kind'), h: Math.round(r.height), count: all.length } })
const tapLastTimer = () => page.evaluate(() => { const all = [...document.querySelectorAll('[data-testid="start-timer"]')]; all[all.length - 1]?.click() })
check('A16. "Plank?" is sent while the round is still running', await say('Plank?'))
const busy = await until(lastTimerButton, v => !!v)
check('A17. a stopwatch suggestion over a running round says the round is running, and tapping it leaves the round alone', !!busy && busy.text === 'A round is running · Open it' && (await tapLastTimer(), await wait(600), (await readTimer()).mode === 'round' && (await readTimer()).rounds === 10), { busy, after: await readTimer() })
await page.evaluate(() => { for (const k of Object.keys(localStorage)) if (k.startsWith('fitplan_timers_v1:')) localStorage.removeItem(k) })
await page.goto(`${origin}/.tour-harness/chat.html?day=mid&n=9`)
await until(() => page.evaluate(() => !!document.querySelector('textarea')), v => v === true, 120)
check('A18. "Plank?" is sent with no timer running', await say('Plank?'))
const sw = await until(lastTimerButton, v => !!v)
check('A19. the reply carries "Start the stopwatch", a full-height tap', !!sw && sw.kind === 'stopwatch' && sw.text === 'Start the stopwatch' && sw.h >= 44, sw)
await shot('stopwatch-button')
await tapLastTimer(); await wait(700)
const swOn = await readTimer()
check('A20. ...and tapping it starts the stopwatch running and opens Tools', swOn.mode === 'stopwatch' && swOn.running === true && /tools/.test(swOn.hash), swOn)
check('A21. "Track?" is sent', await say('Track?'))
// WHATEVER IS RUNNING IS NEVER REPLACED, and a button sits only under the LAST coach message (the lead's second review,
// 4 Dec 2026; it REPLACES "the lap timer starts in place of the stopwatch").
const lp = await until(() => lastTimerButton(), v => !!v && v.kind === 'lap')
check('A22. with the stopwatch running, the lap timer reply says so: "A stopwatch is running · Open it"', !!lp && lp.text === 'A stopwatch is running · Open it', lp)
await tapLastTimer(); await wait(700)
const lpOn = await readTimer()
check('A23. ...and tapping it leaves the stopwatch running (nothing replaced)', lpOn.mode === 'stopwatch' && lpOn.running === true, lpOn)
check('A24. one button, under the last coach reply only', (await lastTimerButton())?.count === 1, await lastTimerButton())

// "HOW MUCH SHOULD I HAVE?" IS ANSWERED BY THE APP (his ruling 16 Nov 2026, "App sizes it"): the coach's dish comes back
// as the app's own portions and numbers, said as the answer, with the offer's buttons; nothing is added before a tap.
check('A25. "Tell me how much of each to have" is sent', await say('Tell me how much of each to have'))
const howMuch = await until(() => page.evaluate(() => { const t = [...document.querySelectorAll('*')].find(n => n.children.length === 0 && /By the app's own food figures, for your lunch:/.test(n.textContent || '')); if (!t) return null; const after = [...document.querySelectorAll('button')].filter(x => t.compareDocumentPosition(x) & Node.DOCUMENT_POSITION_FOLLOWING).map(x => x.textContent.trim()); const btns = after.filter(x => /^(Apply|Add it|Not now)$/.test(x)); return { text: t.closest('[data-testid="chat-bubble"]')?.textContent.trim() ?? t.textContent.trim(), btns } }), v => !!v && /Want it as your lunch\?/.test(v.text))
check('A26. the answer is the app\'s: portions with cooked weights, about N kcal and Ng protein, then the offer', !!howMuch && /about \d+g cooked/.test(howMuch.text) && /That's about \d+ kcal and \d+g protein, against about \d+ kcal and \d+g for your lunch\. Want it as your lunch\?/.test(howMuch.text), howMuch)
check('A27. ...with buttons to put it in or not', !!howMuch && howMuch.btns.length >= 2 && howMuch.btns.includes('Not now'), howMuch?.btns)
await shot('how-much-answer')

// HIS DEVICE TEST B6 (29 Nov 2026): "how much should I have?" got a protein warning and "shall I do it anyway?", no
// portion. His words alone make it a sized answer, and the cost never replaces the answer with a question.
check('A26b. "how much should I have?" is sent (the coach sent no flag; the day falls short on protein)', await say('how much should I have?'))
const howMuch2 = await until(() => page.evaluate(() => { const t = [...document.querySelectorAll('*')].find(n => n.children.length === 0 && /By the app's own food figures, for your dinner:/.test(n.textContent || '')); return t ? (t.closest('[data-testid="chat-bubble"]')?.textContent.trim() ?? t.textContent.trim()) : null }), v => !!v, 60)
const tail2 = await page.evaluate(() => document.body.innerText.slice(-900))
check('A26c. the answer is the app\'s portion for dinner, with the offer', !!howMuch2 && /That's about \d+ kcal and \d+g protein/.test(howMuch2) && /Want it as your dinner\?/.test(howMuch2), { howMuch2, tail2 })
check('A26d. ...and never "shall I do it anyway?" in its place', !/shall I do it anyway/i.test(tail2), tail2)

// A QUESTION GETS ITS ANSWER ABOVE THE OFFER (his ruling 16 Nov 2026, "Answer, then offer"): his report, "it doesn't
// seem to understand the difference between me asking a question and a request".
check('A28. "Should I have the chicken salad for lunch?" is sent', await say('Should I have the chicken salad for lunch?'))
const answered = await until(() => page.evaluate(() => {
  const b = [...document.querySelectorAll('[data-testid="chat-bubble"]')].find(n => /it suits today/.test(n.textContent || ''))
  if (!b) return null
  const text = b.textContent.trim()
  const btns = [...document.querySelectorAll('button')].filter(x => b.compareDocumentPosition(x) & Node.DOCUMENT_POSITION_FOLLOWING).map(x => x.textContent.trim()).filter(x => /^(Apply|Not now)$/.test(x))
  return { text, btns }
}), v => !!v && /Chicken salad/.test(v.text))
check('A29. the coach\'s answer comes first, then the app\'s offer in the same bubble',
  !!answered && answered.text.indexOf('it suits today') >= 0 && answered.text.indexOf('it suits today') < answered.text.indexOf('Chicken salad'), answered?.text)
check('A30. ...and the offer still has its Apply and Not now', !!answered && answered.btns.includes('Apply') && answered.btns.includes('Not now'), answered?.btns)
await shot('question-answer-first')

// "OPEN THE PLATE CALCULATOR" (his request 16 Nov 2026, "I want to be able to do everything from chat"): the app opens
// it itself, with no coach call and no directions to a tab, and leaves a button to open it again.
const callsBefore = await page.evaluate(() => window.__coachCalls || 0)
check('A31. "Open the plate calculator" is sent', await say('Open the plate calculator'))
const opened = await until(() => page.evaluate(() => {
  const b = [...document.querySelectorAll('[data-testid="chat-bubble"]')].find(n => /Opened the plate calculator\./.test(n.textContent || ''))
  const btn = document.querySelector('[data-testid="open-screen"][data-open-target="plate"]')
  return b ? { text: b.textContent.trim(), button: btn ? btn.textContent.trim() : null, hash: window.location.hash, calls: window.__coachCalls || 0 } : null
}), v => !!v && !!v.button)
check('A32. the app answers itself: "Opened the plate calculator." with an "Open the plate calculator" button', !!opened && /Opened the plate calculator\./.test(opened.text) && opened.button === 'Open the plate calculator', opened)
check('A33. ...and moves to Tools, where the calculator lives', opened?.hash === '#/tab/tools', opened?.hash)
check('A34. ...without asking the coach (no directions to a tab can come back)', !!opened && opened.calls === callsBefore && !/Tools tab/.test(opened.text), { before: callsBefore, after: opened?.calls })
await shot('open-plate')
// His live test, 16 Nov: "Open the calculator at 120kg" went to the coach (no "plate"), and every line showed twice.
await page.evaluate(() => { window.location.hash = '' })
check('A36. "Open the calculator at 120kg" is sent', await say('Open the calculator at 120kg'))
const at120 = await until(() => page.evaluate(() => {
  const lines = [...document.querySelectorAll('[data-testid="chat-bubble"]')].filter(n => /Opened the plate calculator at 120 kg\./.test(n.textContent || ''))
  return lines.length ? { count: lines.length, calls: window.__coachCalls || 0 } : null
}), v => !!v)
check('A37. ...the app opens the plate calculator at 120 kg itself, and says the weight', !!at120 && at120.calls === callsBefore, at120)
await new Promise(r => setTimeout(r, 1500))
const lineCount = await page.evaluate(() => [...document.querySelectorAll('[data-testid="chat-bubble"]')].filter(n => /Opened the plate calculator/.test(n.textContent || '')).length)
check('A38. ...and each "Opened" line is shown once', lineCount === 2, lineCount)
// A MEAL HE LIKES REACHES THE PLAN (16 Nov 2026): his screenshot's sentence was saved as a like and nothing moved.
await page.evaluate(() => { window.location.hash = '' })
check('A39. "I like having greek yoghurt with fruit and almonds for breakfast" is sent', await say('I like having greek yoghurt with fruit and almonds for breakfast'))
const offer = await until(() => page.evaluate(() => {
  const b = [...document.querySelectorAll('[data-testid="chat-bubble"]')].find(n => /Want it in your plan too\?/.test(n.textContent || ''))
  const chips = [...document.querySelectorAll('[data-testid="chat-quick-replies"] button')].map(c => c.textContent.trim())
  return b ? { chips } : null
}), v => !!v && v.chips.length > 0)
check('A40. the like is followed by the app\'s offer, with tomorrow, every breakfast this week and just remember',
  !!offer && offer.chips.includes("Put greek yoghurt with fruit and almonds in tomorrow's breakfast") && offer.chips.includes('Have greek yoghurt with fruit and almonds every breakfast this week') && offer.chips.includes('Just remember it'), offer)
await shot('meal-like-offer')
await page.getByRole('button', { name: 'Have greek yoghurt with fruit and almonds every breakfast this week' }).click({ timeout: 5000 }).catch(() => {})
const weekCard = await until(() => page.evaluate(() => {
  const b = [...document.querySelectorAll('[data-testid="chat-bubble"]')].reverse().find(n => /every day from/.test(n.textContent || ''))
  const apply = [...document.querySelectorAll('button')].filter(x => /^Apply/.test(x.textContent.trim())).pop()
  return b ? { text: b.textContent.trim(), apply: !!apply && !!(b.compareDocumentPosition(apply) & Node.DOCUMENT_POSITION_FOLLOWING) } : null
}), v => !!v)
check('A41. the button reaches an offer naming every day, Thu 17 Sep to Tue 22 Sep, with Apply', !!weekCard && /every day from Thu 17 Sep to Tue 22 Sep/.test(weekCard.text) && weekCard.apply, weekCard)
const picksBefore = await page.evaluate(() => (window.__mealPicks?.() ?? []).length)
check('A42. ...and nothing is written before Apply', picksBefore === 0, picksBefore)
await shot('meal-like-week')
await page.evaluate(() => { [...document.querySelectorAll('button')].filter(x => /^Apply/.test(x.textContent.trim())).pop()?.click() })
const likeWeek = ['2026-09-17', '2026-09-18', '2026-09-19', '2026-09-20', '2026-09-21', '2026-09-22']
const picked = await until(() => page.evaluate(() => (window.__mealPicks?.() ?? []).filter(p => p.slot === 'breakfast' && p.meal_name === 'Greek yoghurt with berries and almonds').map(p => p.date).sort()), v => Array.isArray(v) && v.length >= 6, 60)
check('A43. Apply makes it the breakfast on each of the six days', JSON.stringify(picked) === JSON.stringify(likeWeek), picked)
await shot('meal-like-applied')
await page.evaluate(() => { [...document.querySelectorAll('button')].reverse().find(x => x.textContent.trim() === 'Undo')?.click() })
const undone = await until(() => page.evaluate(() => (window.__mealPicks?.() ?? []).filter(p => p.slot === 'breakfast' && p.meal_name === 'Greek yoghurt with berries and almonds').length), v => v === 0, 60)
check('A44. Undo takes it off every one of those days', undone === 0, undone)
await page.evaluate(() => { window.location.hash = '' })
check('A45. "Just remember it" is answered by the app, with no coach call', await (async () => {
  const before = await page.evaluate(() => window.__coachCalls || 0)
  await say('Just remember it')
  const ok = await until(() => page.evaluate(() => [...document.querySelectorAll('[data-testid="chat-bubble"]')].some(n => /It's in your likes, and the plan stays as it is\./.test(n.textContent || ''))), v => v === true)
  return ok === true && (await page.evaluate(() => window.__coachCalls || 0)) === before
})())
await page.evaluate(() => { window.location.hash = '' })
check('A35. "show me my shopping list" opens the list\'s own page', await say('show me my shopping list') && (await until(() => page.evaluate(() => window.location.hash), v => v === '#/nutrition/grocery')) === '#/nutrition/grocery')
await page.evaluate(() => { window.location.hash = '' })

// A SCREEN THE COACH NAMES IS ONE TAP AWAY (18 Nov 2026): the button is the app's, read off the coach's words.
check('A46. a question the coach answers by naming the shopping list is sent', await say('are oats on my list?'))
const namedBtn = await until(() => page.evaluate(() => {
  const b = document.querySelector('[data-testid="open-named-screen"]')
  if (!b) return null
  const r = b.getBoundingClientRect()
  const bubble = b.closest('[data-testid="chat-bubble"]')
  return { text: b.textContent.trim(), target: b.getAttribute('data-open-target'), h: Math.round(r.height), inView: r.top >= 0 && r.bottom <= innerHeight, under: /on your shopping list already/.test(bubble?.textContent || '') }
}), v => !!v)
check('A47. under the coach\'s reply there is one button, "Open your shopping list", 44px tall and on screen', !!namedBtn && namedBtn.target === 'grocery' && /^Open (the|your) shopping list$/.test(namedBtn.text) && namedBtn.h >= 44 && namedBtn.inView && namedBtn.under, namedBtn)
await page.screenshot({ path: new URL('./live-nov14-named-screen.png', import.meta.url).pathname })
check('A48. tapping it opens the list\'s own page', (await page.evaluate(() => { document.querySelector('[data-testid="open-named-screen"]').click(); return true })) && (await until(() => page.evaluate(() => window.location.hash), v => v === '#/nutrition/grocery')) === '#/nutrition/grocery')
await page.evaluate(() => { window.location.hash = '' })
const before2 = await page.evaluate(() => document.querySelectorAll('[data-testid="open-named-screen"]').length)
check('A49. a reply naming TWO screens gets no button', await say('what about the plates and the list?') && (await page.evaluate(() => document.querySelectorAll('[data-testid="open-named-screen"]').length)) === before2 && before2 === 1, before2)

// A long change row: the offer's own row, with the two halves given his screenshot's lengths.
await page.goto(`${origin}/.tour-harness/chat.html?day=mid&n=2`)
await until(() => page.evaluate(() => !!document.querySelector('textarea')), v => v === true, 120)
const target = await until(() => page.evaluate(() => window.__swapTarget ?? null), v => !!v)
await page.evaluate(t => { window.__swapOld = t }, target?.loose ?? '')
await say('swap it please')
const row = await until(() => page.evaluate(() => {
  const p = document.querySelector('[data-testid="offer-preview"]')
  const to = p?.querySelector('[data-offer-to]')
  const from = p?.querySelector('.line-through')
  if (!p || !to || !from) return null
  from.textContent = "Hunter's chicken with potato wedges"
  to.textContent = 'Eating out, normal (about 600-800 kcal, an estimate)'
  return true
}), v => v === true)
await wait(200)
const geo = await page.evaluate(() => {
  const to = document.querySelector('[data-testid="offer-preview"] [data-offer-to]')
  const r = to?.getBoundingClientRect()
  const lineH = to ? parseFloat(getComputedStyle(to).lineHeight) || 20 : 20
  return r ? { w: Math.round(r.width), lines: Math.round(r.height / lineH) } : null
})
check('A10. a swap offer with its change row is drawn', row === true, row)
check('A11. with his screenshot\'s two halves the new half is at least 140px wide and two lines at most (it was a few letters a line)', !!geo && geo.w >= 140 && geo.lines <= 2, geo)
await shot('offer-row')

console.log('\nB. Nutrition: a list day that changed')
await page.goto(`${origin}/.tour-harness/app-boot.html?clear-storage&list-stale`)
await page.waitForFunction(() => /Today|Home/.test(document.body.innerText), null, { timeout: 30000 }).catch(() => {})
await wait(2500)
await dismissEmail()
await page.evaluate(() => { location.hash = '#/tab/nutrition' })
await wait(2500)
await dismissEmail()
const days = await page.evaluate(() => [...document.querySelectorAll('[data-meal-day]')].map(b => b.getAttribute('data-meal-day')))
const tomorrow = days[1]
await page.locator(`[data-meal-day="${tomorrow}"]`).first().click({ timeout: 6000 }).catch(() => {})
const state = await until(() => page.evaluate(() => document.querySelector('[data-testid="meal-day-grocery"]')?.getAttribute('data-state') ?? null), v => v === 'stale')
check('B1. tomorrow, on the list from a dinner it no longer serves: "out of date", never "already on your list"', state === 'stale', state)
const line = await page.evaluate(() => document.querySelector('[data-testid="meal-day-grocery"]')?.textContent ?? '')
check('B2. ...in words: its meals changed since the list was made, with "Update list"', /changed since your shopping list was made/.test(line) && /Update list/.test(line), line)
await shot('list-stale')
await page.locator('[data-testid="meal-day-grocery-refresh"]').click({ timeout: 4000 }).catch(() => {})
const after = await until(() => page.evaluate(() => document.querySelector('[data-testid="meal-day-grocery"]')?.getAttribute('data-state') ?? null), v => v === 'already')
check('B3. "Update list" puts it right: on the list', after === 'already', after)
const rows = await page.evaluate(() => (window.__fakeDb?.grocery_items ?? []).filter(r => !r.dismissed).flatMap(r => r.meal_refs ?? []).map(m => m.mealName))
check('B4. ...and the list no longer shops for the dinner it does not serve', !rows.includes("Hunter's chicken with potato wedges") && rows.length > 0, rows.slice(0, 6))

console.log('\nC. Exercise: the plan began today')
await page.goto(`${origin}/.tour-harness/app-boot.html?clear-storage&plan-today&n=3`)
await page.waitForFunction(() => /Today|Home/.test(document.body.innerText), null, { timeout: 30000 }).catch(() => {})
await wait(2500)
await dismissEmail()
await page.evaluate(() => { location.hash = '#/tab/exercise' })
await wait(2500)
await dismissEmail()
await page.locator('[data-testid="week-pill"]').click({ timeout: 6000 }).catch(() => {})
await wait(800)
const week = await page.evaluate(() => [...document.querySelectorAll('[data-week-day]')].map(n => ({ date: n.getAttribute('data-week-day'), kind: n.getAttribute('data-week-day-kind'), text: n.textContent.replace(/\s+/g, ' ').trim() })))
const before = week.filter(d => d.kind === 'before-plan')
check('C1. the week view is open with seven days', week.length === 7, week.map(d => d.kind))
check('C2. the days before the plan began read "Before your plan began"', before.length >= 1 && before.every(d => /Before your plan began/.test(d.text)), before)
check('C3. ...and none of them is drawn as a session', week.filter(d => d.kind === 'session').every(d => !before.some(b => b.date === d.date)) && before.every(d => !/min/.test(d.text)), week)
await shot('before-plan')
// C4-C5 (his report 15 Nov 2026): TAPPING a day before the plan on the strip opened that weekday's workout.
await page.locator('[data-testid="week-pill"]').click({ timeout: 6000 }).catch(() => {})
await wait(600)
const firstBefore = before[0]?.date
const beforeName = firstBefore ? new Date(`${firstBefore}T12:00:00`).toLocaleDateString('en-GB', { weekday: 'long' }) : null
// C6-C9 (his ruling 15 Nov 2026, "Next 7 days from today but arrow and swipe to see previous and next days").
const stripDates = () => page.evaluate(() => [...document.querySelectorAll('[data-exercise-strip] [data-strip-date]')].map(n => ({ date: n.getAttribute('data-strip-date'), label: n.textContent.replace(/\s+/g, ' ').trim() })))
const plusDays = (d, n) => { const x = new Date(`${d}T12:00:00`); x.setDate(x.getDate() + n); return x.toLocaleDateString('en-CA') }
const s0 = await stripDates()
const todayIso = s0[0]?.date
await shot('strip-from-today')
check('C6. the strip starts today and runs seven days', s0.length === 7 && /^Today/.test(s0[0]?.label ?? '') && s0[6]?.date === plusDays(todayIso, 6), s0)
// A swipe to the left shows the next seven days.
await page.evaluate(() => {
  const el = document.querySelector('[data-exercise-strip]'); const r = el.getBoundingClientRect(); const y = r.top + r.height / 2
  const touch = x => new Touch({ identifier: 1, target: el, clientX: x, clientY: y })
  el.dispatchEvent(new TouchEvent('touchstart', { bubbles: true, touches: [touch(r.right - 20)], changedTouches: [touch(r.right - 20)] }))
  el.dispatchEvent(new TouchEvent('touchend', { bubbles: true, touches: [], changedTouches: [touch(r.left + 20)] }))
})
await wait(1000)
const s1 = await stripDates()
check('C7. a swipe left shows the next seven days, with a way back to today', s1[0]?.date === plusDays(todayIso, 7) && !s1.some(d => /^Today/.test(d.label)) && await page.locator('[data-testid="strip-today"]').count() === 1, s1)
await page.locator('[data-testid="strip-today"]').click({ timeout: 6000 }).catch(() => {})
await wait(800)
const s2 = await stripDates()
check('C8. "Today" brings the strip back to today', s2[0]?.date === todayIso, s2)
// A WEEKDAY IS NOT A DAY: the same weekday a week after a day before the plan is a plan day, and opens as one.
const sameNameLater = firstBefore ? plusDays(firstBefore, 7) : null
if (sameNameLater) await page.locator(`[data-strip-date="${sameNameLater}"]`).first().click({ timeout: 6000 }).catch(() => {})
await wait(1200)
const later = await page.evaluate(() => ({ rest: document.querySelector('[data-testid="peek-rest-day"]')?.textContent?.replace(/\s+/g, ' ').trim() ?? null, rows: document.querySelectorAll('[data-exercise-name]').length, plan: !!document.querySelector('[data-testid="peek-plan"]'), selected: document.querySelector('[data-exercise-strip] [aria-current="date"]')?.getAttribute('data-strip-date') ?? null }))
check('C10. the same weekday next week opens as next week\'s day, never as the day before the plan', !!sameNameLater && later.selected === sameNameLater && !/before your plan began/.test(later.rest ?? '') && (later.plan || !!later.rest), { sameNameLater, ...later })
await page.locator('[data-testid="strip-today"], [data-strip-date="' + todayIso + '"]').first().click({ timeout: 6000 }).catch(() => {})
await wait(800)
await page.locator('[data-testid="strip-prev"]').click({ timeout: 6000 }).catch(() => {})
await wait(1000)
const s3 = await stripDates()
check('C9. the back arrow shows the seven days before today, the plan\'s first days among them', s3[0]?.date === plusDays(todayIso, -7) && s3.some(d => d.date === firstBefore), s3)
if (firstBefore) await page.locator(`[data-strip-date="${firstBefore}"]`).first().click({ timeout: 6000 }).catch(() => {})
await wait(1200)
const panel = await page.evaluate(() => ({ rest: document.querySelector('[data-testid="peek-rest-day"]')?.textContent?.replace(/\s+/g, ' ').trim() ?? null, rows: document.querySelectorAll('[data-exercise-name]').length, text: document.body.innerText.slice(0, 600) }))
check('C4. tapping a day before the plan says so, and names no workout', !!beforeName && /was before your plan began/.test(panel.rest ?? ''), { beforeName, rest: panel.rest })
check('C5. ...and lists no exercises', panel.rows === 0, { rows: panel.rows })
await shot('before-plan-tapped')

console.log('\nD. A saved plan made on a rest-day Sunday (his 16 Nov calendar)')
await page.goto(`${origin}/.tour-harness/app-boot.html?clear-storage&plan-sunday&n=4`)
await page.waitForFunction(() => /Today|Home/.test(document.body.innerText), null, { timeout: 30000 }).catch(() => {})
await wait(2500)
await dismissEmail()
await page.evaluate(() => { location.hash = '#/tab/exercise' })
await wait(2500)
await dismissEmail()
await page.locator('[data-testid="program-pill"]').click({ timeout: 6000 }).catch(() => {})
await wait(1500)
await page.locator('button', { hasText: /^Calendar$/ }).first().click({ timeout: 6000 }).catch(() => {})
await wait(1500)
const calRows = await page.evaluate(() => [...document.querySelectorAll('[data-calendar-row]')].slice(0, 5).map(r => ({ monday: r.getAttribute('data-calendar-row'), label: r.querySelector('[data-calendar-row-label]')?.textContent.trim() ?? '', kind: r.querySelector('[data-calendar-row-label]')?.getAttribute('data-calendar-row-label') ?? null })))
check('D1. the calendar opens on the Monday after the Sunday it was made, labelled W1', calRows.length >= 4 && calRows[0].label === 'W1' && new Date(`${calRows[0].monday}T12:00:00`).getDay() === 1, calRows)
check('D2. ...and every row reads one week, W1 W2 W3 W4, never "W1–2" and no row of the week before', JSON.stringify(calRows.slice(0, 4).map(r => r.label)) === '["W1","W2","W3","W4"]', calRows)
await shot('calendar-sunday')
check('harness: no page errors', errors.length === 0, errors.slice(0, 3))

console.log(`\n${ran} checks ran.${failures ? ` ${failures} FAILED.` : ' His 14 Nov findings hold on screen.'}`)
await browser.close()
server.close()
process.exit(failures > 0 ? 1 : 0)
