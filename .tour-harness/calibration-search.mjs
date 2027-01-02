// ---------------------------------------------------------------------------
// CALIBRATION WEEK LOOKS LIKE WHAT IT IS — A SEARCH, WITH THE APP'S NUMBER AS
// THE FIRST GUESS.
//
// Ashley, 10 Sep 2026, after training on it: the weights were too light, the
// screen prescribed a number while the banner said "add until 3-4 reps in
// reserve", and it was not clear whether the ramp came before or after. The
// source rules live in scripts/test-calibration-search.ts. This holds the half
// no source check can: on a real mount at phone width, the ramp is ABOVE the
// number, the number says START HERE, set 1 is pre-filled and sets 2-3 are
// not, ticking set 1 makes the next-weight chips appear, tapping one fills the
// box, and a tick on an empty set 3 is refused rather than logging the guess.
//
// TODAY IS PINNED TO A DAY THAT HOLDS A RAMPED, LOADED MAIN LIFT (the
// verify:ramp-readonly trick): the anchor's own today has none, and the harness
// plan's week 1 is a calibration week. WHICH day, and which lift, the page
// tells us — see below. Nothing here names a weekday or an exercise.
// ---------------------------------------------------------------------------
import { createServer } from 'http'
import { readFileSync, existsSync, writeFileSync } from 'fs'
import { join, extname } from 'path'
import { spawn } from 'child_process'
const DIST = new URL('./dist/', import.meta.url).pathname
const T = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css' }
const server = createServer((q, r) => { const p = q.url.split('?')[0]; const f = join(DIST, p === '/' ? '/.tour-harness/real.html' : p); if (!existsSync(f)) { r.writeHead(404); r.end('nf'); return } r.writeHead(200, { 'Content-Type': T[extname(f)] ?? 'application/octet-stream' }); r.end(readFileSync(f)) })
await new Promise(r => server.listen(0, r)); const port = server.address().port
const chrome = spawn('/opt/pw-browsers/chromium', ['--headless=new', '--remote-debugging-port=9407', '--no-sandbox', '--disable-gpu', 'about:blank'], { stdio: 'ignore' })
const wait = ms => new Promise(r => setTimeout(r, ms)); let t
for (let i = 0; i < 80; i++) { try { const l = await fetch('http://127.0.0.1:9407/json/list').then(r => r.json()); const g = l.find(x => x.type === 'page'); if (g) { t = g.webSocketDebuggerUrl; break } } catch {} await wait(250) }
const ws = new WebSocket(t); await new Promise(r => ws.addEventListener('open', r, { once: true }))
let id = 0; const pend = new Map()
ws.addEventListener('message', e => { const m = JSON.parse(e.data); if (m.id && pend.has(m.id)) { pend.get(m.id)(m); pend.delete(m.id) } })
const send = (m, p = {}) => new Promise(r => { const i = ++id; pend.set(i, r); ws.send(JSON.stringify({ id: i, method: m, params: p })) })
const ev = async x => (await send('Runtime.evaluate', { expression: x, returnByValue: true, awaitPromise: true })).result?.result?.value
const shoot = async name => { const s = await send('Page.captureScreenshot', { format: 'png' }); writeFileSync(new URL(`./${name}.png`, import.meta.url).pathname, Buffer.from(s.result.data, 'base64')) }
await send('Page.enable'); await send('Runtime.enable')
await send('Emulation.setDeviceMetricsOverride', { width: 390, height: 844, deviceScaleFactor: 2, mobile: true })
// ASK THE PAGE WHICH DAY, DON'T ASSERT IT. This used to pin "the anchor's
// Monday" and grep for "Barbell Bench Press" — the mechanism, not the property.
// The property is "a day whose session holds a ramped, loaded main lift", and
// real.tsx computes it with formatRampSets, the screen's OWN predicate.
await send('Page.navigate', { url: `http://127.0.0.1:${port}/?tour=off#/tab/exercise` })
await wait(3000)
const target = await ev(`window.__rampTarget`)

let failures = 0
const check = (name, ok, detail) => {
  if (ok) console.log(`    \u2713 ${name}`)
  else { failures++; console.error(`    \u2717 ${name}${detail !== undefined ? ` \u2014 ${JSON.stringify(detail).slice(0, 400)}` : ''}`) }
}
// A missing target means the fixture plan has no ramped loaded lift on any day,
// or that day has no loadless row. Either is a finding, not a reason to skip.
check('0a. the fixture plan holds a ramped, loaded main lift somewhere', !!target && !!target.date && !!target.exercise, target)
check('0b. ...on a day that also holds a loadless row', !!target && !!target.bodyweight, target)
if (!target || !target.bodyweight) { console.error('\nNo usable calibration day in the fixture plan.\n'); ws.close(); chrome.kill(); server.close(); process.exit(1) }
// calibrationDate, NOT date: this driver is about the calibration week, which
// is plan week 1. The nearest occurrence of that weekday is in week 2, where
// the probe line and the chips correctly do not exist.
console.log(`pinning today to ${target.day} ${target.calibrationDate}; main lift ${target.exercise}, loadless row ${target.bodyweight}`)
const MAIN = JSON.stringify(target.exercise)
const BW = JSON.stringify(target.bodyweight)
await send('Page.navigate', { url: `http://127.0.0.1:${port}/?tour=off&today=${target.calibrationDate}#/tab/exercise` })
await wait(4000)
// Expand the main lift: the ramp, the number and the grid all live in its expanded body.
await ev(`(()=>{const n=[...document.querySelectorAll('*')].find(x=>x.children.length===0&&x.textContent.trim()===${MAIN});
 if(!n) return false; let p=n; for(let i=0;i<6&&p.parentElement;i++){p=p.parentElement; if(p.tagName==='BUTTON'||p.getAttribute('role')==='button'){p.click();return true}} return false})()`)
await wait(1500)

// The smallest ancestor of the main lift's label that also holds the weight inputs: the expanded row.
const SECTION = `(() => {
  const n=[...document.querySelectorAll('*')].find(x=>x.children.length===0&&x.textContent.trim()===${MAIN})
  if(!n) return null; let p=n
  for(let i=0;i<12&&p.parentElement;i++){ p=p.parentElement; if(p.querySelector('input[id^="setgrid-weight-"]')) return p }
  return null
})()`
const setValue = `(el, v) => { const s = Object.getOwnPropertyDescriptor(window.HTMLInputElement.prototype, 'value').set; s.call(el, v); el.dispatchEvent(new Event('input', { bubbles: true })) }`
const leafTop = re => `(() => { const sec = ${SECTION}; if (!sec) return null
  const n = [...sec.querySelectorAll('*')].find(x => x.children.length === 0 && ${re}.test(x.textContent.trim()))
  return n ? Math.round(n.getBoundingClientRect().top) : null })()`
// A ROW IS A KIND AND A NUMBER (17 Sep 2026). The weight box used to be
// `...-2`; it is `...-s2` for working set 2 and `...-w2` for build-up step 2,
// because a card now holds both and they are different rows everywhere it
// matters. This driver is about the WORKING sets, so it asks for s.
const box = n => ev(`(() => { const sec = ${SECTION}; const el = sec && sec.querySelector('input[id$="-s${n}"][id^="setgrid-weight-"]')
  return el ? { value: el.value, placeholder: el.placeholder } : null })()`)
const tapSave = n => ev(`(() => { const sec = ${SECTION}; const b = sec && [...sec.querySelectorAll('button')].find(x => x.getAttribute('aria-label') === 'Save set ${n}'); if (!b) return false; b.click(); return true })()`)
const savedState = n => ev(`(() => { const sec = ${SECTION}; const b = sec && [...sec.querySelectorAll('button')].find(x => /^(Save set ${n}|Set ${n} saved)$/.test(x.getAttribute('aria-label') || '')); return b ? b.getAttribute('aria-label') : null })()`)
const scrollTo = re => ev(`(() => { const sec = ${SECTION}; if (!sec) return false
  const n = [...sec.querySelectorAll('*')].find(x => x.children.length === 0 && ${re}.test(x.textContent.trim())); (n || sec).scrollIntoView({ block: 'center' }); return true })()`)

console.log('\nCALIBRATION WEEK, ON THE SCREEN\n')
check('0. the expanded main-lift row with its log grid is on screen', (await ev(`!!(${SECTION})`)) === true)
// REPLACED 17 Sep 2026, not re-anchored. These two asked whether the ramp
// STRIP sat above the start number on today's card, and whether it said "then
// set 1". Ashley's ruling that day removed the strip from today's card: the
// build-up is a box per set now, in the grid. The property she ruled on in
// September — the build-up comes first, and it is said on screen rather than
// in a tooltip — is what is read here, off what replaced it.
const buildUp = await ev(`(() => { const sec = ${SECTION}; if (!sec) return null
  const rows = [...sec.querySelectorAll('[data-testid="warmup-row"],[data-testid="working-row"]')]
  const cap = sec.querySelector('[data-testid="warmup-caption"]')
  const num = sec.querySelector('.ds-num-lg')
  return {
    order: rows.map(r => r.getAttribute('data-testid')),
    caption: cap ? cap.textContent.trim() : null,
    capTop: cap ? Math.round(cap.getBoundingClientRect().top) : null,
    firstWorkingTop: (() => { const w = sec.querySelector('[data-testid="working-row"]'); return w ? Math.round(w.getBoundingClientRect().top) : null })(),
    numberTop: num ? Math.round(num.getBoundingClientRect().top) : null,
  } })()`)
check('1. the build-up is drawn ABOVE the working sets, in the same grid',
  !!buildUp && buildUp.capTop != null && buildUp.firstWorkingTop != null && buildUp.capTop < buildUp.firstWorkingTop
  && (buildUp.order || []).indexOf('working-row') > (buildUp.order || []).lastIndexOf('warmup-row'), buildUp)
// RE-ANCHORED 19 Sep 2026, and it had been RED SINCE THAT MORNING'S COMMIT
// without anyone noticing — the group-header build replaced the sentence
// "Warm-up · doesn't count toward your weight going up" with a two-part
// header, and this driver names a sentence on screen rather than a source
// file, so the `grep scripts/ for the file you changed` derivation could not
// have found it. That is the second half of the standing rule, met in
// practice: grep the scripts, AND run the drivers for the screen.
// The property, not the wording: the header says what the group IS and what
// it COSTS. Either half alone is the regression — naming the group without
// the cost re-creates the ambiguity the whole design exists to remove.
check('2. ...and says what it is for, on screen',
  /ramp|warm.?up/i.test(buildUp?.caption || '') && /not counted|doesn.t count/i.test(buildUp?.caption || ''),
  buildUp?.caption)
const searchWordsBefore = await ev(`(() => { const sec = ${SECTION}; return sec ? { cue: !!sec.querySelector('[data-testid="calibration-cue"]'), startHere: /start here/i.test(sec.innerText), startAt: /Set 1 · start at/.test(sec.innerText) } : null })()`)
check('3. the number is labelled START HERE', (await ev(`(() => { const sec = ${SECTION}; return sec ? /start here/i.test(sec.innerText) : false })()`)) === true)
const probe = await ev(`(() => { const sec = ${SECTION}; const c = sec && sec.querySelector('[data-testid="probe-chip"]'); return c ? c.textContent.trim() : null })()`)
check('4. one start line ("start at", plain words since 15 Nov 2026), not three identical set chips', /Set 1 · start at ~?[\d.]+kg/.test(probe || '') && (await ev(`(() => { const sec = ${SECTION}; return sec ? /\\bS1: \\d/.test(sec.innerText) : true })()`)) === false, probe)
const b1 = await box(1), b2 = await box(2), b3 = await box(3)
check('5. set 1 is pre-filled with the start weight', !!b1 && /^\d/.test(b1.placeholder), b1)
check('6. sets 2 and 3 are empty and say which set they wait on, never "type it" (his report, 15 Nov 2026)', !!b2 && !!b3 && b2.value === '' && b3.value === '' && b2.placeholder === 'after set 1' && b3.placeholder === 'after set 2', { b2, b3 })
await scrollTo('/Ramp up first/i'); await wait(500); await shoot('calibration-search-start')

// Set 1's reps TYPED one under the range's top (R4, 11 Dec 2026): an untyped tick logs the top, which is also set 2's
// default, so a copy and a default would print the same number and 9c could not tell them apart.
const set1Typed = await ev(`(() => { const sec = ${SECTION}; const el = sec && sec.querySelector('input[id$="-s1"][id^="setgrid-reps-"]'); if (!el) return null
  const top = Number(el.placeholder); if (!(top > 1)) return null; (${setValue})(el, String(top - 1)); return top - 1 })()`)
await wait(300)
check('7a. ticking set 1', await tapSave(1))
await wait(1200)
check('7b. ...logs it', (await savedState(1)) === 'Set 1 saved', await savedState(1))
// HIS "ASK, THEN FILL" (15 Nov 2026): after set 1, set 2 asks how set 1 felt, and the answer fills its weight.
const ask = await ev(`(() => { const sec = ${SECTION}; const c = sec && sec.querySelector('[data-testid="probe-feel"]'); if (!c) return null
  return { text: c.innerText, buttons: [...c.querySelectorAll('button')].map(b => ({ label: b.textContent.trim(), feel: b.getAttribute('data-feel'), kg: parseFloat(b.getAttribute('data-next-kg')), aria: b.getAttribute('aria-label'), h: Math.round(b.getBoundingClientRect().height) })) } })()`)
check('8. under set 2 it asks "How was set 1 at N kg?" with Easy / About right / Hard',
  !!ask && new RegExp(`How was set 1 at ${parseFloat(b1?.placeholder)} kg\\?`).test(ask.text) && JSON.stringify(ask.buttons.map(b => b.label)) === JSON.stringify(['Easy', 'About right', 'Hard']), ask)
const kgOf = f => (ask?.buttons || []).find(b => b.feel === f)?.kg
check('9. ...About right keeps set 1\u2019s weight, Easy is heavier, Hard is lighter',
  kgOf('right') === parseFloat(b1?.placeholder) && kgOf('easy') > kgOf('right') && kgOf('hard') < kgOf('right'), { easy: kgOf('easy'), right: kgOf('right'), hard: kgOf('hard') })
check('9b. ...each answer says out loud the weight it sets, and is a 44px tap',
  (ask?.buttons || []).length === 3 && ask.buttons.every(b => b.aria.includes(`${b.kg} kg`) && b.h >= 44), ask?.buttons)
// "ABOUT RIGHT" COPIES SET 1'S REPS (the lead's QA walker Q3, R4, 11 Dec 2026): it fills set 2 at set 1's weight, and his
// 27 Nov "Copy the last set" applies whenever the weight stays, so set 2's reps read set 1's, not the plan's number.
await ev(`(() => { const sec = ${SECTION}; const b = sec && sec.querySelector('[data-testid="probe-feel"] button[data-feel="right"]'); if (b) b.click(); return !!b })()`)
await wait(500)
const set1Reps = set1Typed
const reps2Right = await ev(`(() => { const sec = ${SECTION}; const el = sec && sec.querySelector('input[id$="-s2"][id^="setgrid-reps-"]'); return el ? { value: el.value, placeholder: el.placeholder } : null })()`)
check('9c. "About right" keeps set 1\u2019s weight AND copies its reps into set 2 (Copy the last set)',
  set1Reps != null && !!reps2Right && reps2Right.value === '' && Number(reps2Right.placeholder) === Number(set1Reps), { set1Reps, reps2Right })
check('10a. tapping Easy', (await ev(`(() => { const sec = ${SECTION}; const b = sec && sec.querySelector('[data-testid="probe-feel"] button[data-feel="easy"]'); if (!b) return false; b.click(); return true })()`)) === true)
await wait(500)
const b2after = await box(2)
const said = await ev(`(() => { const sec = ${SECTION}; const r = sec && sec.querySelector('[data-testid="probe-feel-result"]'); return r ? r.textContent.trim() : null })()`)
check('10b. ...fills set 2\u2019s box with that weight, says so, and only fills it', !!b2after && parseFloat(b2after.value) === kgOf('easy') && said === `Set 2: go up to ${kgOf('easy')} kg.` && (await savedState(2)) === 'Save set 2', { b2after, said })
await scrollTo('/How was set 1/'); await wait(400); await shoot('calibration-search-cascade')
// THE ANSWER IS KEPT ON SET 1 (24 Nov 2026, docs/plans/testing-week-both-ways.md): read off the stored row, the figure
// next week's weight is worked from, not the words on screen. Easy is stored as 5, and set 1 is still one row. Rows
// logged today carry the session (the seeded history from an earlier week does not).
const set1Rows = await ev(`(window.__fakeDb?.exercise_set_logs ?? []).filter(r => r.exercise_name === ${MAIN} && r.set_number === 1 && !r.is_warmup && r.session_id).map(r => ({ rpe: r.rpe, kg: r.weight_kg }))`)
check('10c. ...and keeps the answer on set 1 (one row, effort 5)', Array.isArray(set1Rows) && set1Rows.length === 1 && set1Rows[0].rpe === 5, set1Rows)

check('11a. ticking set 3 with nothing typed', await tapSave(3))
await wait(600)
const refusal = await ev(`(() => { const sec = ${SECTION}; const p = sec && [...sec.querySelectorAll('p')].find(x => x.className.includes('text-destructive')); return p ? p.textContent.trim() : null })()`)
check('11b. ...is refused, saying what to do', /Tap how set 2 felt, or enter the weight you lifted/.test(refusal || ''), refusal)
check('11c. ...and nothing was logged for it', (await savedState(3)) === 'Save set 3', await savedState(3))
await scrollTo('/Tap how set 2 felt/'); await wait(400); await shoot('calibration-search-refused')

// A BODYWEIGHT ROW IN THE SAME SESSION IS NOT PART OF THE SEARCH. Found by
// reading the first screenshot on 10 Sep 2026, not by a check: a loadless row
// sat above the main lift with "type it" in its weight column, and a tick there
// would have been refused for want of a weight nobody lifts. WHICH row is now
// read off the page too — it used to name "Scapular Push-Ups".
const BW_SECTION = `(() => {
  const n=[...document.querySelectorAll('*')].find(x=>x.children.length===0&&x.textContent.trim()===${BW})
  if(!n) return null; let p=n
  for(let i=0;i<12&&p.parentElement;i++){ p=p.parentElement; if(p.querySelector('input[id^="setgrid-weight-"]')) return p }
  return null
})()`
const bwBox2 = await ev(`(() => { const sec = ${BW_SECTION}; const el = sec && sec.querySelector('input[id$="-s2"][id^="setgrid-weight-"]')
  return el ? { value: el.value, placeholder: el.placeholder } : null })()`)
check('12. a bodyweight lift in the same week keeps its own default, not "enter" or "after set"',
  !!bwBox2 && !/^(enter|after set|type it)/.test(bwBox2.placeholder), bwBox2)
check('13. ...and is never asked how a set felt', (await ev(`(() => { const sec = ${BW_SECTION}; return !!(sec && sec.querySelector('[data-testid="probe-feel"]')) })()`)) === false)
check('14a. ticking its second set', (await ev(`(() => { const sec = ${BW_SECTION}; const b = sec && [...sec.querySelectorAll('button')].find(x => x.getAttribute('aria-label') === 'Save set 2'); if (!b) return false; b.click(); return true })()`)) === true)
await wait(1200)
check('14b. ...logs it instead of demanding a weight',
  (await ev(`(() => { const sec = ${BW_SECTION}; const b = sec && [...sec.querySelectorAll('button')].find(x => /^(Save set 2|Set 2 saved)$/.test(x.getAttribute('aria-label') || '')); return b ? b.getAttribute('aria-label') : null })()`)) === 'Set 2 saved')
await ev(`(() => { const sec = ${BW_SECTION}; if (sec) sec.scrollIntoView({ block: 'center' }); return !!sec })()`); await wait(400)
await shoot('calibration-search-bodyweight')

// SET 2 WELL PAST THE RANGE: SET 3 STILL ASKS FIRST (the lead's review of b1575ff restores his 15 Nov 2026 "Ask, then
// fill"): set 3's box stays empty and waits on "How was set 2?", and its Easy answer moves further than one step,
// because set 2 went well past the range (probeNextKg).
await ev(`(() => { const sec = ${SECTION}; const r = sec && sec.querySelector('input[id$="-s2"][id^="setgrid-reps-"]'); if (!r) return false; (${setValue})(r, '25'); return true })()`)
await wait(300)
check('15a. set 2 logged at 25 reps (well past the range)', await tapSave(2))
await wait(1500)
const set2Kg = parseFloat((await box(2))?.value || '0')
const b3waits = await box(3)
const ask3 = await ev(`(() => { const sec = ${SECTION}; return sec ? /How was set 2/.test(sec.innerText) : false })()`)
await ev(`(() => { const sec = ${SECTION}; const b = sec && [...sec.querySelectorAll('button')].find(x => /^Easy/.test((x.textContent || '').trim())); if (!b) return false; b.click(); return true })()`)
await wait(600)
const easy3 = await ev(`(() => { const sec = ${SECTION}; return sec?.querySelector('[data-testid="probe-feel-result"]')?.textContent ?? null })()`)
const easyKg = parseFloat((/up to ([\d.]+)\s*kg/.exec(easy3 || '') || [])[1] || '0')
check('15b. ...set 3\u2019s box stays empty, waits on set 2 and asks "How was set 2?" first', !!b3waits && b3waits.value === '' && b3waits.placeholder === 'after set 2' && ask3, { b3waits, ask3 })
check('15c. ...and its Easy answer moves more than one step from set 2 (set 2 went well past the range)', easyKg > set2Kg + 2.5, { set2Kg, easy3 })
await shoot('calibration-search-nudge')

// ONCE EVERY WORKING SET IS LOGGED THE SEARCH IS OVER (the QA walker, 11 Dec 2026): a done testing-week squat still read
// "Find your weight this week… START HERE · Set 1 · start at ~70kg" over three logged sets. Set 3 takes the Easy answer
// above, so the card goes to 3 of 3, and the search's header, label and start hint go with it.
check('16a. ticking set 3 (filled by the answer above)', await tapSave(3))
await wait(1500)
const searchWordsAfter = await ev(`(() => { const sec = ${SECTION}; return sec ? { saved: [...sec.querySelectorAll('button')].some(b => b.getAttribute('aria-label') === 'Set 3 saved'), cue: !!sec.querySelector('[data-testid="calibration-cue"]'), startHere: /start here/i.test(sec.innerText), startAt: /Set 1 · start at/.test(sec.innerText) } : null })()`)
check('16b. while the search ran, the card showed its header, START HERE and the start hint (so 16c binds)',
  !!searchWordsBefore && searchWordsBefore.cue && searchWordsBefore.startHere && searchWordsBefore.startAt, searchWordsBefore)
check('16c. with all three working sets logged, the find-your-weight header, START HERE and "Set 1 · start at" are gone',
  !!searchWordsAfter && searchWordsAfter.saved && !searchWordsAfter.cue && !searchWordsAfter.startHere && !searchWordsAfter.startAt, searchWordsAfter)
await shoot('calibration-search-done')

// A WEIGHT HE COULD NOT DO TODAY IS NOT OFFERED AGAIN (2 Jan 2027): set 1 Hard and come down from, set 2 Easy at the lighter weight. Easy had gone
// straight back up to the one he had just come down from. A fresh load with the phone's storage cleared too: the page's database starts empty,
// and the last load's remembered session would split this one's sets between two sessions.
const fresh = async n => {
  await ev('localStorage.clear()')
  await send('Page.navigate', { url: `http://127.0.0.1:${port}/?tour=off&again=${n}&today=${target.calibrationDate}#/tab/exercise` })
  await wait(4000)
  await ev(`(()=>{const n=[...document.querySelectorAll('*')].find(x=>x.children.length===0&&x.textContent.trim()===${MAIN});
 if(!n) return false; let p=n; for(let i=0;i<6&&p.parentElement;i++){p=p.parentElement; if(p.tagName==='BUTTON'||p.getAttribute('role')==='button'){p.click();return true}} return false})()`)
  await wait(1500)
}
const lineNow = () => ev(`(() => { const sec = ${SECTION}; return sec?.querySelector('[data-testid="probe-feel-result"]')?.textContent?.trim() ?? null })()`)
await fresh(1)
const feel = (f) => ev(`(() => { const sec = ${SECTION}; const b = sec && sec.querySelector('[data-testid="probe-feel"] button[data-feel="${f}"]'); if (!b) return null; b.click(); return Number(b.getAttribute('data-next-kg')) })()`)
// (At the bottom of the range: Hard with reps over it is a weight that fits, 18.)
await ev(`(() => { const sec = ${SECTION}; const r = sec && sec.querySelector('input[id$="-s1"][id^="setgrid-reps-"]'); if (!r) return false; (${setValue})(r, '8'); return true })()`); await wait(300)
await tapSave(1); await wait(1200)
const firstKg = parseFloat((await box(1))?.value || '0'), downKg = await feel('hard'); await wait(500)
await tapSave(2); await wait(1200)
const backKg = await feel('easy'); await wait(500)
const tooMuchSaid = await ev(`(() => { const sec = ${SECTION}; return sec?.querySelector('[data-testid="probe-feel-result"]')?.textContent?.trim() ?? null })()`)
check('17. set 1 Hard, set 2 Easy a step down: set 3 stays under the weight he came down from, and the line says why',
  downKg > 0 && backKg >= downKg && /^[\d.]+ kg was too much today: set 3 at [\d.]+ kg, add a couple of reps\.$/.test(tooMuchSaid || '') && parseFloat(tooMuchSaid) > backKg, { firstKg, downKg, backKg, tooMuchSaid })
await scrollTo('/too much today/'); await wait(400); await shoot('calibration-search-too-much')
// HARD WITH REPS OVER THE BOTTOM IS A WEIGHT THAT FITS (2 Jan 2027): every block's build-up had taken a step back off it.
await fresh(2)
await ev(`(() => { const sec = ${SECTION}; const r = sec && sec.querySelector('input[id$="-s1"][id^="setgrid-reps-"]'); if (!r) return false; (${setValue})(r, '12'); return true })()`); await wait(300)
await tapSave(1); await wait(1200)
const keptKg = parseFloat((await box(1))?.value || '0'), nextKg = await feel('hard'); await wait(500)
const fits = await lineNow()
check('18. set 1 Hard with reps over the bottom of the range: set 2 is the same weight, and the line says a rep fewer is fine', keptKg > 0 && nextKg === keptKg && /same [\d.]+ kg\. A rep or two fewer is fine/.test(fits ?? ''), { keptKg, nextKg, fits })

console.log(failures === 0 ? '\nCalibration week reads as a search on the screen.\n' : `\n${failures} check(s) FAILED.\n`)
ws.close(); chrome.kill(); server.close()
process.exit(failures === 0 ? 0 : 1)
