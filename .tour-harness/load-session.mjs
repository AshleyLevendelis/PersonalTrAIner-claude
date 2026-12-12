// ---------------------------------------------------------------------------
// THE WEIGHT AND SESSION FIXES ON A REAL SCREEN (Builder B4, 11 Dec 2026; docs/plans/load-session-fixes.md).
//   A. A lift logged at the top of its range, no answer (real.tsx ?effort=top): today's card steps the weight up and
//      its line says why, in one line under the weight (progression-engine.ts stepsEarned).
//   B. The cool-down in the Finish section: closed by default for an intermediate, one tap to show, the stretches and
//      the honest line; open by default for a beginner (cool-down.ts).
//   C. Heart-rate zones, his switch (heart-zones.ts): off, the cardio card shows the effort word only; on, the line
//      "Easy · zone 2 (about N-M) · you can talk in full sentences"; and none when the profile read fails or she is
//      pregnant (the lead's review H1: fails safe).
// The harness chooses the INPUT only; every number checked is read off what the app drew. Every check runs every time,
// with a null-safe subject, so the count is the same on every run.
// ---------------------------------------------------------------------------
import { startDriver } from './driver-kit.mjs'

const d = await startDriver({ port: 9711, page: 'real.html', name: 'load-session', timeoutMs: 420_000 })
const { ev, check, wait, go, clickAt, shoot, finish, until } = d
const PID = '00000000-0000-4000-8000-000000000001'

const cardExpr = name => `(() => {
  const leaf = [...document.querySelectorAll('*')].find(x => x.children.length === 0 && x.textContent.trim() === ${JSON.stringify(name)})
  if (!leaf) return null
  let card = leaf
  for (let i = 0; i < 12 && card.parentElement; i++) { card = card.parentElement; if (card.querySelector('input') && /kg/i.test(card.innerText)) break }
  return card
})()`

// ---------------------------------------------------------------- A
await go('&tour=off&effort=top', '#/tab/exercise')
await wait(4000)
const target = await ev('window.__effortTarget ?? null')
const name = target?.name ?? '(none)'
await until(() => ev(`!!(${cardExpr(name)})`), v => v === true, 20)
// The row opens on a tap of its name (lift-effort.mjs's openRow): the line sits under the weight inside it.
await ev(`(()=>{const n=[...document.querySelectorAll('*')].find(x=>x.children.length===0&&x.textContent.trim()===${JSON.stringify(name)});
  if(!n) return false; let p=n; for(let i=0;i<6&&p.parentElement;i++){p=p.parentElement; if(p.tagName==='BUTTON'||p.getAttribute('role')==='button'){p.click();return true}} return false})()`)
await wait(1500)
const a = await ev(`(() => {
  const card = ${cardExpr(name)}
  if (!card) return { found: false, headline: [], text: '' }
  const num = s => parseFloat(String(s).replace(/[^\\d.]/g, ''))
  const headline = [...card.querySelectorAll('[data-testid="exercise-load"]')].map(n => num(n.textContent)).filter(n => Number.isFinite(n) && n > 0)
  return { found: true, headline, text: card.innerText.replace(/\\s+/g, ' ') }
})()`)
await shoot('load-session-A-step')
check('A1. the lift logged at the top of its range is on today\'s card', a.found === true && !!target, { target, found: a.found })
check('A2. its weight steps up from what he lifted', (a.headline[0] ?? 0) > (target?.lastKg ?? Infinity), { headline: a.headline, last: target?.lastKg })
check('A3. ...and one line says why (the top of the range, two steps, or reps first)', /Hit \d+ reps on every set|two steps|reps first|Past \d+ reps/.test(a.text), a.text.slice(0, 400))

// ---------------------------------------------------------------- B
const readCool = () => ev(`(() => {
  const c = document.querySelector('[data-testid="cool-down"]')
  if (!c) return { found: false, open: false, label: '', items: 0, why: '', inView: false }
  const t = c.querySelector('[data-testid="cool-down-toggle"]')
  return { found: true, open: t?.getAttribute('aria-expanded') === 'true', label: t?.innerText.replace(/\\s+/g, ' ') ?? '', items: c.querySelectorAll('[data-testid="cool-down-items"] li').length,
    why: c.querySelector('[data-testid="cool-down-why"]')?.textContent ?? '', h: Math.round(t?.getBoundingClientRect().height ?? 0),
    underFinish: !!document.querySelector('[data-testid="finish-heading"]') }
})()`)
await go('&tour=off&exp=intermediate&mobility=1', '#/tab/exercise')
await wait(4000)
await until(() => readCool(), v => v.found, 15)
const closed = await readCool()
check('B1. the cool-down is in the Finish section, closed for an intermediate, saying it is optional', closed.found && closed.underFinish && !closed.open && /Cool-down · \d+ min/.test(closed.label) && /Optional/.test(closed.label), closed)
check('B2. ...a full-size tap target', closed.h >= 44, closed.h)
await clickAt(`document.querySelector('[data-testid="cool-down-toggle"]')`)
await wait(600)
const opened = await readCool()
await shoot('load-session-B-cooldown')
check('B3. one tap shows its items (easy movement and/or 2-3 stretches) and the honest line', opened.open && opened.items >= 1 && opened.items <= 4 && /how it feels/.test(opened.why), opened)
check('B4. ...never a claim about soreness or lactic acid', !/sore|lactic|flush/i.test(opened.why), opened.why)
await go('&tour=off&exp=beginner&mobility=1', '#/tab/exercise')
await wait(4000)
await until(() => readCool(), v => v.found, 15)
const beginner = await readCool()
check('B5. open by default for a beginner', beginner.found && beginner.open && beginner.items >= 1, beginner)

// ---------------------------------------------------------------- C
const restDate = (await ev('window.__noRowDay ?? null'))?.date ?? ''
const readZone = () => ev(`(() => ({
  hero: !!document.querySelector('[data-testid="cardio-prescription"]'),
  effort: (document.querySelector('[data-testid="planned-stat-effort"]')?.innerText ?? '').replace(/\\s+/g, ' ').trim(),
  line: document.querySelector('[data-testid="cardio-zone-line"]')?.textContent ?? null,
}))()`)
await ev(`localStorage.removeItem('fitplan_hr_zones_${PID}')`)
await go(`&tour=off&today=${restDate}`, '#/tab/exercise')
await wait(4000)
await until(() => readZone(), v => v.hero, 15)
const off = await readZone()
check('C1. zones off (the default): the cardio card shows its effort word and no zone', off.hero && off.effort.length > 0 && off.line === null, off)
await ev(`localStorage.setItem('fitplan_hr_zones_${PID}', '1')`)
await go(`&tour=off&today=${restDate}`, '#/tab/exercise')
await wait(4000)
await until(() => readZone(), v => v.line != null, 15)
const on = await readZone()
await shoot('load-session-C-zone')
check('C2. zones on: the effort word, the zone and its range, and the talk test', /^(Easy|Steady|Hard) · zone [234] \(about \d+-\d+\) · (you can talk|only a few words)/.test(on.line ?? ''), on)
check('C3. ...the range is from his age (30: maximum 187, zone 2 about 113-130 when Easy: the summary edges, B5)', !/^Easy/.test(on.line ?? '') || /about 113-130/.test(on.line ?? ''), on.line)
// H1 (the lead's review, 11 Dec 2026): zones on, but the profile read FAILS, or she is pregnant: no zone, the effort
// word still there. A failed read is never "no conditions".
await go(`&tour=off&today=${restDate}&fail-read=fitness_profiles`, '#/tab/exercise')
await wait(4000)
await until(() => readZone(), v => v.hero, 15)
await wait(2500)
const failed = await readZone()
check('C4. zones on, the profile read fails: no zone line (fails safe), the effort word still shown', failed.hero && failed.effort.length > 0 && failed.line === null, failed)
await go(`&tour=off&today=${restDate}&pregnant=1`, '#/tab/exercise')
await wait(4000)
await until(() => readZone(), v => v.hero, 15)
await wait(2500)
const preg = await readZone()
check('C5. zones on, pregnant (the stored code): no zone line, the effort word still shown', preg.hero && preg.effort.length > 0 && preg.line === null, preg)
await ev(`localStorage.removeItem('fitplan_hr_zones_${PID}')`)

await finish()
