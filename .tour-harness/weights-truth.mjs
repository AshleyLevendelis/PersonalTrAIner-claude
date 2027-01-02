// ---------------------------------------------------------------------------
// EVERY SCREEN TELLS THE SAME TRUTH ABOUT A WEIGHT, on the screens (22 Dec 2026). test:weights-truth holds the numbers;
// this holds what only a browser can: that Home, the plate card and today's card name ONE weight, that the tick logs it,
// that a belt taken on set 1 is saved on every set after it and read back in the lift's own history, that a weight typed
// far from today's is asked about under the row before it is saved, and that held help is on the card.
//
// The pages choose INPUTS only (app-boot.tsx ?strength-week, ?persona=assisted; real.tsx ?bwnext). Every check runs every time.
// ---------------------------------------------------------------------------
import { startDriver } from './driver-kit.mjs'

const app = await startDriver({ port: 9995, page: 'app-boot.html', name: 'weights-truth', timeoutMs: 500_000 })
const { send, ev, check, wait, go, clickAt, shoot, finish, until, origin } = app
await send('Page.addScriptToEvaluateOnNewDocument', { source: `try { localStorage.setItem('fitplan_email_prompt_dismissed_until', '9000000000000000') } catch {}` })
const size = (width, height) => send('Emulation.setDeviceMetricsOverride', { width, height, deviceScaleFactor: 2, mobile: true })
const J = JSON.stringify
const text = () => ev(`document.body.innerText.replace(/\\s+/g, ' ')`)
const card = name => `[...document.querySelectorAll('[data-exercise-name]')].find(x => x.getAttribute('data-exercise-name') === ${J(name)})`
const row = (name, i) => `(${card(name)}?.querySelectorAll('[data-testid="working-row"]') ?? [])[${i}]`
const tick = (name, i) => `[...(${row(name, i)}?.querySelectorAll('button') ?? [])].find(b => /^save set/i.test(b.getAttribute('aria-label') || ''))`
const box = (name, i) => ev(`(() => { const n = ${row(name, i)}?.querySelector('input'); return n ? (n.value || n.placeholder) : null })()`)
const saved = name => ev(`(window.__fakeDb?.exercise_set_logs ?? []).filter(s => s.exercise_name === ${J(name)} && !s.is_warmup).sort((a, b) => a.set_number - b.set_number).map(s => ({ n: s.set_number, kg: Number(s.weight_kg), bw: s.is_bodyweight, belt: s.added_load_kg == null ? null : Number(s.added_load_kg), date: s.date, reps: s.reps_completed }))`)
const openCard = async name => {
  await until(() => ev(`!!${card(name)}`), v => v === true)
  if (!(await ev(`!!${row(name, 0)}`))) { await clickAt(`${card(name)}?.querySelector('[role="button"]')`); await wait(900) }
}
/** On top where a finger lands, inside the screen. */
const onTop = expr => ev(`(() => { const n = ${expr}; if (!n) return false; const r = n.getBoundingClientRect(); const hit = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2); return r.top >= 0 && r.bottom <= innerHeight && r.right <= innerWidth && !!hit && (n.contains(hit) || hit.contains(n)) })()`)
const typeWeight = async (name, i, value) => {
  await clickAt(`${row(name, i)}?.querySelector('input')`)
  await ev(`(() => { const n = ${row(name, i)}?.querySelector('input'); if (n) n.select() })()`)
  for (const ch of String(value)) { await send('Input.dispatchKeyEvent', { type: 'keyDown', text: ch, key: ch }); await send('Input.dispatchKeyEvent', { type: 'keyUp', key: ch }) }
  await wait(250)
}
const kgIn = (s, re) => { const m = re.exec(s ?? ''); return m ? Number(m[1]) : null }

const SQUAT = 'Barbell Squats'
console.log('\n1. A strength week, the squat never logged: Home, the plates, the card, set 1\'s box and the saved set are one weight')
for (const [w, h] of [[390, 844], [360, 740]]) {
  await size(w, h)
  await go('&tour=off&strength-week&session-day&clear-storage', '#/tab/home')
  await until(() => ev(`!!document.querySelector('[data-testid="home-so-far"]')`), v => v === true, 80)
  const home = await until(async () => kgIn(await text(), /Squats?\b[^.]{0,30}?~?([\d.]+)\s?kg/i), v => v != null && v !== 92.5, 30)
  await shoot(`weights-truth-home-${w}`)
  await ev(`location.hash = '#/tab/tools'`)
  const plate = await until(async () => Number(await ev(`document.querySelector('[data-plate-kg]')?.innerText ?? ''`)) || null, v => v != null && v !== 92.5, 30)
  await shoot(`weights-truth-tools-${w}`)
  await ev(`location.hash = '#/tab/exercise'`)
  await openCard(SQUAT)
  await until(async () => /First time on this lift|No sets logged for this exercise yet/.test(await text()), v => v === true, 40)
  const said = await ev(`${card(SQUAT)}?.innerText.replace(/\\s+/g, ' ') ?? ''`)
  const start = kgIn(said, /start at ([\d.]+)\s?kg/i)
  check(`${w}: the card starts him at a weight (${start} kg), and Home (${home}) and the plate card (${plate}) say the same`, start > 0 && home === start && plate === start, { start, home, plate, said: said.slice(0, 300) })
  check(`${w}: it says "start here", never "from your last session"`, /start here/i.test(said) && !/from your last session/i.test(said), said.slice(0, 300))
  check(`${w}: nothing ticked since week 1, so it says the weight holds and what moves it`, /No sets logged for this exercise yet, so the weight holds\. Tick a set and it starts to move\./.test(said), said.slice(0, 400))
  const first = Number(await box(SQUAT, 0))
  check(`${w}: set 1's box holds that weight`, first === start, first)
  await ev(`${row(SQUAT, 0)}?.scrollIntoView({ block: 'center' })`); await wait(300)
  check(`${w}: ...its tick is the thing under his finger`, await onTop(tick(SQUAT, 0)))
  await shoot(`weights-truth-squat-${w}`)
  await clickAt(tick(SQUAT, 0))
  const rows = await until(() => saved(SQUAT), r => (r?.length ?? 0) > 0, 20)
  check(`${w}: ...and the tick saves it`, rows?.length === 1 && rows[0].kg === start, rows)

  // A SLIP OF THE THUMB on set 2: ten times too heavy.
  await wait(800)
  await typeWeight(SQUAT, 1, start * 2)
  await clickAt(tick(SQUAT, 1)); await wait(900)
  const asked = `${card(SQUAT)}?.querySelector('[data-testid="weight-warning"]')`
  check(`${w}: ${start * 2} typed on set 2 is asked about, and nothing is saved yet`, (await ev(`${asked}?.textContent ?? ''`)).startsWith(`${start * 2} kg: is that right?`) && (await saved(SQUAT))?.length === 1, [await ev(`${asked}?.textContent ?? null`), await saved(SQUAT)])
  await ev(`${asked}?.scrollIntoView({ block: 'center' })`); await wait(300)
  check(`${w}: ...where he can see it, in the width of the screen`, await onTop(asked) && await ev('document.documentElement.scrollWidth <= innerWidth'))
  await shoot(`weights-truth-asked-${w}`)
  await clickAt(tick(SQUAT, 1))
  const two = await until(() => saved(SQUAT), r => (r?.length ?? 0) > 1, 20)
  check(`${w}: ...a second tap saves it as typed`, two?.length === 2 && two[1].kg === start * 2, two)
  await wait(1200)
  await typeWeight(SQUAT, 2, start * 2)
  await clickAt(tick(SQUAT, 2)); await wait(1200)
  const three = await saved(SQUAT)
  check(`${w}: ...and the set after it, at the same weight, is not asked again`, three?.length === 3, three)
}

console.log('\n2. Three, two and one reps with help last week: the help stays, and the card says why')
{
  await size(390, 844)
  const A = 'Pull-Ups (Assisted)'
  const read = async q => {
    // Cleared, then loaded again: the clearing also takes the mark that he has answered the "add an email" sheet.
    await go(`&tour=off&persona=assisted${q}&clear-storage`, '#/tab/exercise'); await wait(2500)
    await go(`&tour=off&persona=assisted${q}`, '#/tab/exercise')
    await openCard(A); await wait(1500)
    return { help: kgIn(await ev(`${card(A)}?.innerText.replace(/\\s+/g, ' ') ?? ''`), /([\d.]+)\s?kg assist/i), note: await ev(`${card(A)}?.querySelector('[data-testid="assistance-note"]')?.innerText ?? null`), said: await ev(`${card(A)}?.innerText.replace(/\\s+/g, ' ').slice(0, 260) ?? null`) }
  }
  const fresh = await read('')
  check('harness: with nothing logged the card gives the plan\'s own help, and no line', fresh.help > 0 && fresh.note === null, fresh)
  const held = await read('&assisted-short')
  check(`after 3, 2 and 1 reps: 5 kg more help than the plan's (${held.help} against ${fresh.help})`, held.help === fresh.help + 5, held)
  check('...and the line says it is last time\'s and what takes some off', held.note?.startsWith(`Same ${fresh.help + 5} kg of help as last time.`) && /or more on every set takes some off/.test(held.note), held.note)
  await ev(`${card(A)}?.querySelector('[data-testid="assistance-note"]')?.scrollIntoView({ block: 'center' })`); await wait(300)
  check('...on screen', await onTop(`${card(A)}?.querySelector('[data-testid="assistance-note"]')`))
  await shoot('weights-truth-help')
}

console.log('\n3. A belt taken for today is on every set he ticks, and in the lift\'s own history')
{
  const goReal = async () => { await send('Page.navigate', { url: `${origin}/.tour-harness/real.html?tour=off&bwnext=top&bwstale=1&n=${await ev('Math.floor(performance.now())')}#/tab/exercise` }); await wait(3500) }
  await goReal(); await ev('localStorage.clear(); sessionStorage.clear()'); await goReal()
  const t = (await ev('window.__bwNextTarget')) ?? { name: '', sets: 3 }
  await openCard(t.name); await wait(600)
  await clickAt(`${card(t.name)}?.querySelector('[data-testid="accept-added-offer"]')`); await wait(900)
  const boxes = []
  for (let i = 0; i < 3; i++) {
    boxes.push(await box(t.name, i))
    await clickAt(tick(t.name, i))
    await until(async () => ((await saved(t.name)) ?? []).filter(s => s.belt).length, v => v > i, 16)
    await wait(1200)
  }
  const belts = ((await saved(t.name)) ?? []).filter(s => s.n <= 3 && s.belt != null)
  check(`${t.name}: every box holds the belt (${boxes.join(', ')})`, boxes.length === 3 && boxes.every(b => Number(b) === 2.5), boxes)
  check('...and every ticked set is saved with +2.5, over bodyweight', belts.length === 3 && belts.every(s => s.belt === 2.5 && s.kg === 0 && s.bw === true), await saved(t.name))
  const said = await ev(`${card(t.name)}?.innerText.replace(/\\s+/g, ' ') ?? ''`)
  check('...and no saved row reads 0 kg', boxes.length === 3 && !/\b0\s?kg/.test(said), said.slice(0, 400))
  await shoot('weights-truth-belt')
  // About this exercise, History.
  await clickAt(`${card(t.name)}?.querySelector('[aria-label^="More options"], [data-testid="exercise-menu"], [aria-haspopup="menu"]')`); await wait(700)
  await clickAt(`[...document.querySelectorAll('[role="menuitem"]')].find(b => /about this exercise/i.test(b.textContent))`); await wait(1200)
  await clickAt(`[...document.querySelectorAll('[role="dialog"] [role="tab"], [role="dialog"] button')].find(b => b.textContent.trim() === 'History')`); await wait(1500)
  const hist = await ev(`document.querySelector('[role="dialog"]')?.innerText.replace(/\\s+/g, ' ') ?? ''`)
  check('the lift\'s History says the belt', /Bodyweight \+2\.5kg × \d/.test(hist), hist.slice(0, 500))
  await shoot('weights-truth-history')
}
console.log('\n4. A best on a dumbbell pair says "per hand" in Home\'s half-width tile, whole')
for (const [w, h] of [[390, 844], [360, 740]]) {
  await size(w, h)
  await go('&tour=off&pair-best&clear-storage', '#/tab/home'); await wait(2500)
  await go('&tour=off&pair-best', '#/tab/home')
  const tile = `document.querySelector('[data-home-latest-pr]')`
  const said = await until(() => ev(`${tile}?.innerText.replace(/\\s+/g, ' ') ?? ''`), v => /24/.test(v ?? ''), 60)
  await ev(`${tile}?.scrollIntoView({ block: 'center' })`); await wait(400)
  const fits = await ev(`(() => { const t = ${tile}; if (!t) return null; const r = t.getBoundingClientRect(); const range = document.createRange(); range.selectNodeContents(t); return [...range.getClientRects()].every(x => x.left >= r.left && x.right <= r.right + 0.5) && document.documentElement.scrollWidth <= innerWidth })()`)
  check(`${w}: the tile reads "24kg per hand" and nothing of it runs out of the tile`, /24kg per hand/.test(said ?? '') && fits === true, { said, fits })
  await shoot(`weights-truth-pr-${w}`)
}

console.log('\n5. He earned the next weight, got one rep with it and went back: the card stays at the one he can do')
for (const [w, h] of [[390, 844], [360, 740]]) {
  await size(w, h)
  const L = 'Dumbbell Reverse Lunge'
  const past = q => `&tour=off&session-day&plan-days-ago=37&past-logs=${encodeURIComponent(J([{ name: L, ago: 14, sets: [[14, 20], [14, 20], [14, 20]] }, ...q]))}`
  const read = async q => {
    await go(`${past(q)}&clear-storage`, '#/tab/exercise'); await wait(2000)
    await go(past(q), '#/tab/exercise')
    await openCard(L); await wait(1200)
    return { box: await until(() => box(L, 0), v => v != null, 20), said: await ev(`${card(L)}?.innerText.replace(/\\s+/g, ' ') ?? ''`) }
  }
  const earned = await read([])
  check(`${w}: harness: 14 kg x 20 on every set earned 16`, Number(earned.box) === 16, earned)
  const failed = await read([{ name: L, ago: 7, sets: [[16, 1], [14, 10], [14, 10]] }])
  check(`${w}: one rep at 16, then 14s: the box and the header say 14, and nothing says "up a step to 16kg"`, Number(failed.box) === 14 && /~?14 ?kg/.test(failed.said) && !/up a step to 16/.test(failed.said), failed)
  check(`${w}: ...and the line names the try`, /14kg today: 16kg stopped at 1 last time/.test(failed.said), failed.said.slice(0, 400))
  await ev(`${row(L, 0)}?.scrollIntoView({ block: 'center' })`); await wait(300)
  check(`${w}: ...the first set's tick is under his finger, in the width of the screen`, await onTop(tick(L, 0)) && await ev('document.documentElement.scrollWidth <= innerWidth'))
  await shoot(`weights-truth-failed-${w}`)
}
console.log('\n6. A better price that lands after he has begun the lift waits for next time')
{
  await size(390, 844)
  const said6 = () => ev(`${card(SQUAT)}?.innerText.replace(/\\s+/g, ' ') ?? ''`)
  const startOf = async () => { await openCard(SQUAT); await until(async () => /Start at [\d.]+ ?kg|You started this/i.test(await said6()), v => v === true, 60); await wait(1500); return said6() }
  // INPUT only: last week's front squats, there on the second look (logged on another phone). The app prices the squat from them.
  const late = `&past-logs=${encodeURIComponent(J([{ name: 'Front Squat', ago: 7, sets: [[140, 8], [140, 8], [140, 8], [140, 8]] }]))}`
  const open = async q => { await go(`&tour=off&strength-week&session-day${q}`, '#/tab/home'); await until(() => ev(`!!document.querySelector('[data-testid="home-so-far"]')`), v => v === true, 80); await ev(`location.hash = '#/tab/exercise'`); return startOf() }
  const begin = kgIn(await open('&clear-storage'), /start at ([\d.]+)\s?kg/i)
  const free = await open(late), raised = kgIn(free, /start at ([\d.]+)\s?kg/i)
  check(`control: not begun, the late log raises today's start (${begin} to ${raised})`, begin > 0 && raised > begin, free.slice(0, 300))
  await open('&clear-storage')
  await clickAt(tick(SQUAT, 0))
  const logged = await until(() => saved(SQUAT), r => (r?.length ?? 0) > 0, 20)
  await wait(1200)
  const kept = await open(late)
  check(`begun at ${begin}: the same log lands and the card still says ${begin}, and why`, logged?.length === 1 && logged[0].kg === begin && kept.includes(`You started this at ${begin}kg today, so it stays there.`) && Number(await box(SQUAT, 0)) === begin, { said: kept.slice(0, 400), box: await box(SQUAT, 0) })
  await ev(`[...(${card(SQUAT)}?.querySelectorAll('*') ?? [])].find(n => n.children.length === 0 && /You started this/.test(n.textContent))?.scrollIntoView({ block: 'center' })`); await wait(400)
  await shoot('weights-truth-begun')
}
await finish('One weight, on every screen that names it.')
