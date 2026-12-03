// ---------------------------------------------------------------------------
// verify:trunk-card — A BEGINNER'S LOADED TRUNK MOVE SHOWS A STARTING WEIGHT (beta prep #4, 3 Dec 2026, B2).
// The beta walk found Landmine Rotation reading "type the weight" with no hint for a beginner. On the harness's
// seeded plan at beginner level (&exp=beginner), the full program is paged through and every loaded trunk move
// (Russian twist, woodchops, cable crunch, ab and rotary machines, landmine rotation) is read off the screen.
// ---------------------------------------------------------------------------
import { startDriver } from './driver-kit.mjs'
const { ev, check, wait, go, shoot, finish, until, clickAt } = await startDriver({ port: 9611, page: 'real.html', name: 'trunk-card' })
const TRUNK = /Russian Twist|Woodchop|Cable Crunch|Rotary Torso|Ab Crunch Machine|Landmine Rotation/
const found = []
for (const exp of ['exp=beginner', 'exp=beginner&legcurl=1', 'exp=beginner&sam=1', 'mobility=1', 'exp=intermediate']) {
  for (let week = 1; week <= 4; week++) {
    await go(`&tour=off&${exp}`, `#/exercise/program/${week}`)
    await until(() => ev(`document.querySelectorAll('[data-program-day]').length`), v => v === 7, 80)
    await wait(600)
    const days = await ev(`[...document.querySelectorAll('[data-program-day]')].map(n => n.getAttribute('data-program-day'))`)
    for (const day of days ?? []) {
      await clickAt(`document.querySelector('[data-program-day=${JSON.stringify(day)}]')`)
      await wait(600)
      const rows = await ev(`[...document.querySelectorAll('[data-program-day-body] .line-clamp-2')].map(n => { const row = n.closest('[data-exercise-name]') ?? n.parentElement?.parentElement?.parentElement; return { name: n.textContent.trim(), text: (row?.innerText ?? '').replace(/\\s+/g, ' ').trim() } })`)
      for (const r of rows ?? []) if (TRUNK.test(r.name) && !found.some(f => f.name === r.name && f.exp === exp)) found.push({ exp, week, ...r })
    }
  }
}
console.log(found.map(f => `      ${f.exp} W${f.week} ${f.name}: ${f.text.slice(0, 90)}`).join('\n'))
const beginner = found.filter(f => /beginner|mobility/.test(f.exp))
check('1. a BEGINNER\'s full program holds a loaded trunk move to read (the case binds)', beginner.length > 0, found.map(f => [f.exp, f.name]))
check('2. every loaded trunk move on screen carries a weight in kg', found.every(f => /\d+(\.\d+)?\s?kg/.test(f.text)), found.filter(f => !/\d+(\.\d+)?\s?kg/.test(f.text)))
check('3. ...and none reads "by feel" or asks to type the weight', found.every(f => !/by feel|type the weight/i.test(f.text)), found)
console.log(`      beginner rows read: ${beginner.length}`)
await shoot('trunk-card')
await finish('verify:trunk-card PASSED')
