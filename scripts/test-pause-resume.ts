// ---------------------------------------------------------------------------
// PAUSE AND RESUME ON THIS BRANCH: main's behaviour, plus three stand-alone pieces (the lead, 12 Dec 2026). The pause
// redesign (a credit of whole weeks on every date-to-week reader, owed testing sessions, the kept pause windows) moved to
// pause v2 (docs/plans/pause-resume-v2.md) and is NOT here. What this holds:
//   1. P is out: no plan-position module, no plan_pauses column or migration, no reader of either; the plan's start is
//      never written on a pause; isPausedOn reads only the running pause
//   2. runPlanPause (plan-pause.ts), driven with fakes:
//      a. a resume with no plan loaded refuses (notLoaded) and writes nothing
//      b. before the migration ('not-yet') it says notLive and patches nothing (her due-date pause excepted)
//      c. a resume after her due date writes the pause FIRST, then the pregnancy settings (#14)
//      d. if the settings cannot come off, the pause is put back to what it was, and it says it did not resume
//      e. done, it offers the postnatal restart, never a rebuild of the pregnancy-era plan
//   3. App's wiring: handlePlanPause goes through runPlanPause; the restart card's Apply starts the plan again, and its
//      preview is never a rebuild trial
// One exit, at the bottom.
// ---------------------------------------------------------------------------
import fs from 'fs'
import { runPlanPause, PAUSE_WORDS, isPausedOn } from '../src/lib/plan-pause'

let failures = 0
let ran = 0
const check = (name: string, ok: boolean, detail?: unknown) => {
  ran++
  if (ok) console.log(`  ok: ${name}`)
  else { failures++; console.error(`  FAIL: ${name}${detail !== undefined ? ` — ${JSON.stringify(detail).slice(0, 300)}` : ''}`) }
}
const strip = (src: string) => src.replace(/\/\*[\s\S]*?\*\//g, '').replace(/^\s*\/\/.*$/gm, '')
const read = (p: string) => (fs.existsSync(p) ? fs.readFileSync(p, 'utf8') : '')

async function main() {
  console.log('\n1. The pause redesign is not on this branch')
  check('no plan-position module', !fs.existsSync('src/lib/plan-position.ts'))
  const migrations = fs.readdirSync('supabase/migrations').filter(f => /plan_pauses/.test(fs.readFileSync(`supabase/migrations/${f}`, 'utf8')))
  check('no migration names plan_pauses', migrations.length === 0, migrations)
  const srcFiles: string[] = []
  const walk = (d: string) => { for (const e of fs.readdirSync(d, { withFileTypes: true })) { const p = `${d}/${e.name}`; if (e.isDirectory()) walk(p); else if (/\.(ts|tsx)$/.test(e.name)) srcFiles.push(p) } }
  walk('src')
  const readers = srcFiles.filter(f => /plan_pauses|plan-position|pauseCreditDays|planOwedOnResume/.test(strip(read(f))))
  check('no source file reads the pause windows or the credit', readers.length === 0, readers)
  check('isPausedOn reads only the running pause: a day before it is not paused, a day from it is', !isPausedOn('2026-11-01', '2026-11-02') && isPausedOn('2026-11-02', '2026-11-02') && !isPausedOn('2026-11-05', null))

  console.log('\n2. runPlanPause, driven with fakes')
  type Call = string
  const fakes = (o: { save?: Array<'saved' | 'not-yet' | 'throw'>; off?: 'ok' | 'throw' } = {}) => {
    const calls: Call[] = []
    const saves = [...(o.save ?? ['saved'])]
    return {
      calls,
      savePause: async (since: string | null) => {
        const next = saves.length > 1 ? saves.shift()! : saves[0]
        calls.push(`save:${since}`)
        if (next === 'throw') throw new Error('network')
        return next
      },
      takePregnancyOff: async () => { calls.push('off'); if (o.off === 'throw') throw new Error('network') },
    }
  }
  const base = { previousSince: '2026-11-20', today: '2026-12-12' }

  let f = fakes()
  let r = await runPlanPause({ ...base, pause: false, endsPregnancy: false, planLoaded: false, ...f })
  check('2a. a resume with no plan loaded says notLoaded and writes nothing', r.said === PAUSE_WORDS.notLoaded && f.calls.length === 0, { r, calls: f.calls })

  f = fakes({ save: ['not-yet'] })
  r = await runPlanPause({ ...base, pause: true, endsPregnancy: false, planLoaded: true, ...f })
  check('2b. a pause before the migration says notLive and mirrors nothing', r.said === PAUSE_WORDS.notLive && !r.patch, r)
  f = fakes({ save: ['not-yet'] })
  r = await runPlanPause({ ...base, pause: false, endsPregnancy: false, planLoaded: true, ...f })
  check('2b2. a resume before the migration says notLive and mirrors nothing', r.said === PAUSE_WORDS.notLive && !r.patch, r)

  f = fakes()
  r = await runPlanPause({ ...base, pause: true, endsPregnancy: false, planLoaded: false, ...f })
  check('2b3. a pause saved mirrors today as the pause (and needs no plan loaded)', r.said === null && r.patch?.plan_paused_since === base.today && !r.restart, r)

  f = fakes()
  r = await runPlanPause({ ...base, pause: false, endsPregnancy: true, planLoaded: true, ...f })
  check('2c. after her due date: the pause is written first, then the pregnancy settings', f.calls.join(',') === 'save:null,off', f.calls)
  check('2e. ...and the postnatal restart is offered, with the settings off and the plan running', r.said === null && r.restart === true && r.patch?.pregnancyOff === true && r.patch?.plan_paused_since === null, r)

  f = fakes({ save: ['not-yet'] })
  r = await runPlanPause({ ...base, pause: false, endsPregnancy: true, planLoaded: true, ...f })
  check('2c2. before the migration her due-date pause still ends (the settings come off) and the restart is offered', f.calls.join(',') === 'save:null,off' && r.restart === true && r.patch?.pregnancyOff === true && !('plan_paused_since' in (r.patch ?? {})), { r, calls: f.calls })

  f = fakes({ save: ['saved', 'saved'], off: 'throw' })
  r = await runPlanPause({ ...base, pause: false, endsPregnancy: true, planLoaded: true, ...f })
  check('2d. the settings cannot come off: the pause is put back to what it was', f.calls.join(',') === `save:null,off,save:${base.previousSince}`, f.calls)
  check('2d2. ...and it says it did not resume, mirrors nothing, offers no restart', /didn't resume/.test(r.said ?? '') && !r.patch && !r.restart, r)

  f = fakes({ save: ['throw'] })
  r = await runPlanPause({ ...base, pause: false, endsPregnancy: true, planLoaded: true, ...f })
  check('2d3. the pause cannot be written: the pregnancy settings are not touched', f.calls.join(',') === 'save:null' && /didn't resume/.test(r.said ?? '') && !r.patch, { r, calls: f.calls })

  f = fakes({ save: ['saved', 'throw'], off: 'throw' })
  r = await runPlanPause({ ...base, pause: false, endsPregnancy: true, planLoaded: true, ...f })
  check('2d4. a put-back that fails still says it did not resume (her due date keeps it paused)', /didn't resume/.test(r.said ?? '') && !r.patch && f.calls.length === 3, { r, calls: f.calls })

  console.log('\n3. App wiring')
  const app = strip(read('src/App.tsx'))
  const handler = app.slice(app.indexOf('const handlePlanPause'), app.indexOf('setPlanPauseHandler(profile.id, handlePlanPause)'))
  check('handlePlanPause goes through runPlanPause', /await runPlanPause\(/.test(handler))
  check('handlePlanPause writes nothing of its own (no savePlanPause or updateProfileField outside runPlanPause\'s callbacks)', (handler.match(/savePlanPause\(/g) ?? []).length === 1 && (handler.match(/updateProfileField\(/g) ?? []).length === 1 && /savePause: next => savePlanPause\(id, next, getLocalDateString\(getAppNow\(id\)\)\)/.test(handler) && /takePregnancyOff: \(\) => updateProfileField\(id, pregnancyOff\)/.test(handler))
  check('the restart is raised as a restart card', /if \(result\.restart\) setPlanInvalidation\(\{[^}]*restart: true/.test(handler))
  check('the card\'s Apply starts the plan again for a restart, never a rebuild', /planInvalidation\?\.restart \? \(await builtElsewhere\(profile\.id\)\) \? REBUILD_SUPERSEDED : await handleRestartPlan\(\) : await rebuildPlanFrom\(/.test(app))
  check('the preview never runs a rebuild trial for a restart', /if \(!planInvalidation \|\| !profile\?\.id \|\| mesocycle\.length === 0 \|\| planInvalidation\.restart\) return/.test(app))
  check('the plan\'s start is never written on a pause', !/created_at/.test(handler))

  console.log(`\n${ran} checks ran, ${failures} failed`)
  if (failures > 0) process.exit(1)
}

main().catch(err => { console.error(err); process.exit(1) })
