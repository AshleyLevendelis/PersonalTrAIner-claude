// ---------------------------------------------------------------------------
// NEVER ABOVE THE RANGE (his live report, 11 Dec 2026, via the lead): Chin-Ups 2 x 6-8 in a deload week, last session
// 10 reps a set, and both boxes, the "Log set 1 · Chin-Ups × 10" button and the watch offered 10. One rule now
// (set-row.ts cappedAtPrescribedTop, read by SetGrid's blankRepsFor): the box's faint number, the reps its tick saves,
// the Log set button and the watch's "now" (watch-session.ts watchNowFrom, read off that button) are at most the
// range's top; "last time × 10" stays as a hint.
//
// INPUT (real.tsx): today a deload week (?effort=deload, 79 days in), the bodyweight rep lift on today's card logged
// earlier this week with every set two past the top (?bwnext=over). What the screen offers is the app's.
// ---------------------------------------------------------------------------
import { startDriver } from './driver-kit.mjs'

const d = await startDriver({ port: 9713, page: 'real.html', name: 'reps-cap', timeoutMs: 300_000 })
const { ev, check, wait, go, until, shoot, finish } = d

await go('&tour=off&effort=deload&bwnext=over', '#/tab/exercise')
await wait(4000)
const t = await ev('window.__bwNextTarget ?? null')
const name = t?.name ?? '(none)'
const read = () => ev(`(() => {
  const row = [...document.querySelectorAll('[data-exercise-name]')].find(r => r.dataset.exerciseName === ${JSON.stringify(name)})
  if (!row) return { found: false }
  const boxes = [...row.querySelectorAll('input')].filter(i => /^setgrid-reps-.*-s\\d+$/.test(i.id))
  const ticks = [...row.querySelectorAll('[data-set-tick]')].filter(x => x.dataset.nextReps !== undefined)
  return { found: true, boxes: boxes.map(b => b.value || b.placeholder), ticks: ticks.map(x => x.dataset.nextReps),
    hint: row.querySelector('[data-testid="last-time"]')?.textContent ?? '', text: row.innerText.replace(/\\s+/g, ' ').slice(0, 200) }
})()`)
// The row opens on a tap of its name.
await ev(`(()=>{const n=[...document.querySelectorAll('*')].find(x=>x.children.length===0&&x.textContent.trim()===${JSON.stringify(name)});
  if(!n) return false; let p=n; for(let i=0;i<6&&p.parentElement;i++){p=p.parentElement; if(p.tagName==='BUTTON'||p.getAttribute('role')==='button'){p.click();return true}} return false})()`)
await until(() => read(), v => v.found && v.boxes.length > 0, 15)
const r = await read()
// The button and the watch's "now", read the way the app reads them (next-set-label.ts readNextSet over the tab, then
// watch-session.ts watchNowFrom), from the built page's own modules.
const next = await ev(`window.__nextSetForTest ? window.__nextSetForTest(${JSON.stringify(name)}) : null`)
const button = next?.label ?? ''
const now = next?.now ?? null
await shoot('reps-cap-deload-chinups')
const top = t?.hi ?? 0
const nums = xs => (xs ?? []).map(Number).filter(n => Number.isFinite(n) && n > 0)
check('1. the lift is on a deload card, last logged two past the top', !!t && t.reps.every(x => x === top + 2) && r.found === true, { t, found: r.found })
check('2. every working box offers at most the range\'s top, never last time\'s count', nums(r.boxes).length > 0 && nums(r.boxes).every(n => n <= top), { boxes: r.boxes, top })
check('3. ...and every tick saves at most the top (the reps the box shows)', nums(r.ticks).length > 0 && nums(r.ticks).every(n => n <= top), { ticks: r.ticks, top })
const btnReps = Number((/×\s*(\d+)/.exec(button) ?? [])[1])
check('4. the Log set button names at most the top', Number.isFinite(btnReps) && btnReps > 0 && btnReps <= top, button)
check('5. the watch\'s "now" (watchNowFrom over the button) names reps, at most the top', now != null && Number(now.reps) > 0 && Number(now.reps) <= top, { now, button })
check('6. "last time" stays as a hint, with his real count', new RegExp(`× ${top + 2}\\b`).test(r.hint), r.hint)
await finish()
