// ---------------------------------------------------------------------------
// verify:qa-walk — WHAT THE QA WALKER FOUND, DRIVEN ON THE WHOLE APP AT 390x844 (11 Dec 2026, Ashley: "I keep finding
// issues in the app ... I want you to find the issues and fix them").
//
// Boots the real App (app-boot.html), the plan starting today with every loaded lift done once before (seen-loaded),
// and does what he did on the gym floor:
//   A. the squat: 14 reps 2.5 kg over the card, then two sets 10 kg over it; the carry, two blank ticks; Finish.
//      The finish card's best is the SET (never "112.5kg" alone on a day he lifted 120), the volume leaves the carry's
//      metres out, and Home's done line says the same best.
//   B. Nutrition's "Targets & plan settings" row prints the target as the rest of the screen does ("3,205 kcal").
//   C. Water +500 then +250: Home's water cell says 0.75 L, as Nutrition does, never "0.8 L".
//   D. "open the plate calculator" in the chat starts it at the Tools card's lift, never the 40 kg default.
// Every check runs every time with a null-safe subject. PORT 9541.
// ---------------------------------------------------------------------------
import { startDriver } from './driver-kit.mjs'

const d = await startDriver({ port: 9541, page: 'app-boot.html', name: 'qa-walk', timeoutMs: 300_000 })
const { ev, check, until, wait, go, clickAt, shoot, finish } = d
const card = n => `[...document.querySelectorAll('[data-exercise-name]')].find(c => c.getAttribute('data-exercise-name') === ${JSON.stringify(n)})`
const tick = (n, k) => `[...(${card(n)}?.querySelectorAll('button') ?? [])].find(b => b.getAttribute('aria-label') === 'Save set ${k}')`
const btn = re => `[...document.querySelectorAll('button')].find(b => ${re}.test((b.textContent || '').trim()))`
const setVal = (expr, v) => ev(`(() => { const i = ${expr}; if (!i) return null; Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set.call(i, ${JSON.stringify(String(v))}); i.dispatchEvent(new Event('input', { bubbles: true })); return i.value })()`)
// The open working rows' boxes, in order: weight then reps for each set still to log.
const box = (n, idx) => `(() => { const c = ${card(n)}; if (!c) return null; const open = [...c.querySelectorAll('button')].filter(b => /^Save set \\d/.test(b.getAttribute('aria-label') || '')).length; const ins = [...c.querySelectorAll('input')]; return ins.slice(ins.length - open * 2)[${idx}] ?? null })()`
const openCard = async n => { if (!(await ev(`!!${tick(n, 1)} || !!${tick(n, 2)}`))) { await clickAt(`${card(n)}?.querySelector('[role=button]')`); await wait(900) } }

// &goal=fat_loss (12 Dec 2026): a hypertrophy squat day trades its carry for upper work (the QA walker's Q2), and this
// walk is about logging a carry, so his goal is fat loss, whose week keeps one carry day, this one (an INPUT: his stated goal).
await go('&plan-today&session-day=1&seen-loaded=1&goal=fat_loss')
check('0. the app is up', (await until(() => ev(`!!document.querySelector('[data-testid="home-so-far"]')`), v => v === true, 120)) === true)
await wait(1200)
if (await ev(`!!(${btn('/^Not now$/')})`)) { await clickAt(btn('/^Not now$/')); await wait(500) }

console.log('\nA. The squat and the carry, then Finish')
await ev(`location.hash = '#/tab/exercise'`); await wait(2000)
await clickAt(`document.querySelector('[data-testid="hero-start"]')`); await wait(1200)
await openCard('Barbell Squats')
const printed = await ev(`(() => { const t = ${card('Barbell Squats')}?.querySelector('[data-load-badge]')?.innerText ?? ''; const m = /([\\d.]+)\\s*kg/.exec(t); return m ? Number(m[1]) : null })()`)
check('A0. the squat card carries a weight', printed > 0, printed)
// A FIXTURE WHERE IT BINDS: set 1 is OVER his old best (the card's weight), so it is a weight record as well as the
// estimate's winner; the heavier sets after it are the ones the bare weight hid.
const first = (printed ?? 0) + 2.5
const heavy = (printed ?? 0) + 10
// Set 1: 2.5 kg over the card for 14. Sets 2 and 3: 10 kg over it for 9 (typed, as he typed them).
await setVal(box('Barbell Squats', 0), first); await setVal(box('Barbell Squats', 1), 14)
await clickAt(tick('Barbell Squats', 1)); await wait(1200)
for (const k of [2, 3]) {
  await setVal(box('Barbell Squats', 0), heavy); await setVal(box('Barbell Squats', 1), 9)
  await clickAt(tick('Barbell Squats', k)); await wait(1200)
}
const squatSets = await ev(`(window.__fakeDb.exercise_set_logs ?? []).filter(s => s.exercise_name === 'Barbell Squats' && !s.is_warmup && s.session_id !== 'ws-seen').map(s => [Number(s.weight_kg), s.reps_completed])`)
check('A1. the three squat sets are saved as typed', JSON.stringify(squatSets) === JSON.stringify([[first, 14], [heavy, 9], [heavy, 9]]), squatSets)
await openCard('Suitcase Carry')
for (const k of [1, 2]) { await clickAt(tick('Suitcase Carry', k)); await wait(1100) }
const carry = await ev(`(window.__fakeDb.exercise_set_logs ?? []).filter(s => s.exercise_name === 'Suitcase Carry' && s.session_id !== 'ws-seen').map(s => [Number(s.weight_kg), s.reps_completed])`)
check('A2. the carry\'s two sets are saved (kg and metres)', carry?.length === 2 && carry.every(([kg, m]) => kg > 0 && m >= 20), carry)
await clickAt(btn('/^Finish session$/')); await wait(1500)
// The rest of the day is left (he stops after the carry): the finish check asks once, and he finishes.
if (await ev(`!!document.querySelector('[data-testid="finish-anyway"]')`)) { await clickAt(`document.querySelector('[data-testid="finish-anyway"]')`); await wait(2200) }
const dlg = await ev(`document.querySelector('[role=dialog]')?.innerText ?? ''`)
const vol = await ev(`(() => { const t = document.querySelector('[data-testid="summary-volume"]')?.innerText ?? ''; return Number(t.replace(/[^0-9]/g, '')) })()`)
const squatVol = first * 14 + heavy * 9 * 2
check('A3. the volume is the squat\'s reps x load alone: the carry\'s metres are not reps', vol === Math.round(squatVol), { vol, squatVol, carry })
const prRow = await ev(`[...document.querySelectorAll('[data-testid="summary-prs"] p')].map(p => p.innerText).find(t => /Barbell Squats/.test(t)) ?? null`)
check('A4. the squat\'s best is the SET, with its reps: never a bare weight below the heaviest he lifted', !!prRow && /14/.test(prRow) && /best set/i.test(prRow), prRow)
check('A5. ...and the PR list never names the lighter weight on its own', !/Barbell Squats\s*\n?\s*[\d.]+\s*kg\s*$/m.test(prRow ?? ''), prRow)
await shoot('qa-walk-finish')
await clickAt(`[...document.querySelectorAll('[role=dialog] button')].find(b => b.textContent.trim() === 'Close')`); await wait(800)
await ev(`location.hash = '#/tab/dashboard'`); await wait(2000)
const done = await ev(`document.querySelector('[data-home-pr]')?.innerText ?? null`)
check('A6. Home\'s done line names the same best set', !!done && /Barbell Squats/.test(done) && /14/.test(done), { done, dlg: dlg.slice(0, 200) })

console.log('\nB. The target row prints the target as the screen does')
await clickAt(btn('/^Nutrition$/')); await wait(2000)
const row = await ev(`document.querySelector('[data-testid="target-kcal"]')?.innerText ?? null`)
const top = await ev(`document.querySelector('[data-testid="kcal-target"]')?.innerText ?? null`)
check('B1. "Targets & plan settings" groups its thousands ("3,205 kcal")', /^\d{1,2},\d{3} kcal$/.test(row ?? ''), { row, top })

console.log('\nC. Water: the same 750 ml on Home and Nutrition')
await clickAt(btn('/^\\+ Water$/')); await wait(900)
await clickAt(btn('/^\\+500 ml$/')); await wait(900)
await clickAt(btn('/^\\+250 ml$/')); await wait(1200)
const nut = await ev(`document.querySelector('[data-ring-key-row="water"] [data-bar-value]')?.textContent ?? null`)
await clickAt(btn('/^Home$/')); await wait(2000)
// RE-ANCHORED 22 Dec 2026: the ring says "0.75L", its unit on the number as the protein ring's "41g" is; read from that ring.
const home = await ev(`(document.querySelector('[data-home-rings]')?.innerText.match(/([\\d.]+) ?L\\s*water/i) ?? [])[1] ?? null`)
check('C1. Nutrition says 0.75', nut === '0.75', nut)
check('C2. Home says 0.75 L too, never 0.8', home === '0.75', home)
await shoot('qa-walk-home')

console.log('\nD. "Open the plate calculator" from the chat starts where the Tools card does')
await clickAt(btn('/^Tools$/')); await wait(1800)
const cardKg = await ev(`(() => { const t = document.querySelector('[data-tour="plates"]')?.innerText ?? ''; const m = /\\n(\\d+(?:\\.\\d+)?)\\nkg/.exec(t); return m ? Number(m[1]) : null })()`)
await clickAt(`[...document.querySelectorAll('button')].find(b => /^Chat/.test(b.getAttribute('aria-label') || ''))`); await wait(1800)
await until(() => ev(`!!document.querySelector('textarea')`), v => v === true, 40)
await ev(`(() => { const x = document.querySelector('textarea'); Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, 'value').set.call(x, 'open the plate calculator'); x.dispatchEvent(new Event('input', { bubbles: true })) })()`)
await wait(300)
await clickAt(`[...document.querySelectorAll('button')].find(x => /send/i.test(x.getAttribute('aria-label') || ''))`)
const opened = await until(() => ev(`(() => { const d = [...document.querySelectorAll('[role=dialog]')].find(x => /Plate Calculator/.test(x.innerText)); return d ? Number(d.querySelector('input')?.value) : null })()`), v => v != null, 40)
check('D1. the Tools card offers a lift\'s weight (not the 40 kg default)', cardKg > 0 && cardKg !== 40, cardKg)
check('D2. the calculator the chat opens starts at the same weight', opened === cardKg, { opened, cardKg })
await shoot('qa-walk-plate')

await finish('verify:qa-walk PASSED')
