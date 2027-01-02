// Prints whole blueprint plans as a coach would read them (docs/plans/session-blueprints/code-plans.txt), for the people in blueprint-people.json.
//   npm run print:blueprint-plans                       weeks 3, 4, 7, 11 and 15 of everyone, into the docs folder
//   npm run print:blueprint-plans -- <out> [1,2,3]      another file, other weeks
process.env.PLAN_SOURCE = 'blueprint'
import { readFileSync, writeFileSync } from 'node:fs'
import { generateExercisePlan, generateMesocycle, resetRandomSource, setRandomSource } from '../src/lib/exercise-plan'
import { seededRngFromKey } from '../src/lib/seeded-random'
import { getExerciseEntry } from '../src/lib/exercise-db'
import { BODY_MOVES } from '../src/lib/session-blueprints'

const bodyLift = (n: string) => BODY_MOVES[n]?.lift === 'pull'
function moveOf(name: string) {
  const e = getExerciseEntry(name)
  return { muscle: e?.primary_muscles?.[0] ?? '', kind: e?.mechanics_tier ?? '', move: e?.movement_pattern ?? '' }
}
const GROUPS: [string, RegExp][] = [['rear shoulders', /rear delt/], ['chest', /chest|pector|serratus/], ['shoulders', /delt|shoulder/], ['back', /lat\b|lats|rhomb|trap|upper back|teres major|erector/], ['triceps', /tricep/], ['biceps', /bicep|brachi/],
  ['quads', /quad/], ['hamstrings', /hamstring/], ['glutes', /glute/], ['inner thigh', /adductor/], ['calves', /calves|gastro|soleus|tibialis|ankle/], ['core', /core|obliq|abdom|hip flexor/], ['forearms', /forearm|wrist|pronator/]]
const GROUP_NAMES = [...GROUPS.map(g => g[0]), 'other']
const groupOf = (m: string) => GROUPS.find(([, r]) => r.test(m.toLowerCase()))?.[0] ?? 'other'
const isWarmupMove = (e: any) => e.tier === 'tier_0_primer' || moveOf(e.name).kind === 'primer'
const isCardioMove = (e: any) => moveOf(e.name).kind === 'cardio' || moveOf(e.name).move === 'cardio'
const isWork = (e: any) => !isWarmupMove(e) && !isCardioMove(e) && !e.jump_block

const restSec = (r: any) => { const t = String(r ?? ''), m = /(\d+)(?:\s*-\s*(\d+))?/.exec(t); return m ? (Number(m[1]) + Number(m[2] ?? m[1])) / 2 * (/min/.test(t) ? 60 : 1) : 20 }
function setSec(e: any): number {
  const t = String(e.reps ?? '').toLowerCase()
  const iv = /(\d+)\s*(s|sec|min)?\s*(?:hard|on|work)?\s*[:/]\s*(\d+)\s*(s|sec|min)/.exec(t)
  if (iv) return Number(iv[1]) * (iv[2] === 'min' ? 60 : 1) + Number(iv[3]) * (iv[4] === 'min' ? 60 : 1)
  const m = /(\d+)(?:\s*[-–]\s*(\d+))?\s*(sec|s\b|min|m\b)?/.exec(t); if (!m) return 35
  const mid = (Number(m[1]) + Number(m[2] ?? m[1])) / 2
  if (m[3] === 'min') return mid * 60
  if (m[3] === 's' || m[3] === 'sec') return mid
  if (m[3] === 'm') return mid * 1.2
  const tempo = /^(\d)-(\d)-(\d)$/.exec(String(e.tempo ?? ''))
  return mid * (tempo ? Math.max(3, Number(tempo[1]) + Number(tempo[2]) + Number(tempo[3])) : 3.5)
}
const warmSec = (w: any) => w ? [...(w.general ?? []), ...(w.mobility ?? [])].reduce((a: number, i: any) => a + (i.duration_seconds ?? 60), 0) + (w.ramp_ups ?? []).reduce((a: number, r: any) => a + r.sets.length * 75, 0) : 0
const optionalCardio = (c: any, d: any) => !!c && !c.in_plan && (c.is_filler || c.timing === 'rest_day' || (d.exercises.length === 0 && !d.is_scheduled))
const setUp = (e: any) => (isWarmupMove(e) ? 15 : moveOf(e.name).kind === 'tier1_compound' ? 50 : 30)
function minutesOf(d: any): { needed: number; optional: number; apart: number } {
  const lifts = d.exercises.reduce((a: number, e: any) => a + setUp(e) + e.sets * (setSec(e) + restSec(e.rest)), 0)
  let needed = d.exercises.length ? warmSec(d.warmup) + 120 + lifts : 0, optional = 0, apart = 0
  const c = d.recommendedCardio
  if (c) { if (optionalCardio(c, d)) optional += c.duration * 60; else if (c.timing === 'independent_session' && d.exercises.length) apart += c.duration * 60; else needed += c.duration * 60 }
  if (d.mobilityFiller) optional += d.mobilityFiller.duration * 60
  if (d.plannedActivity) needed += d.plannedActivity.duration * 60
  return { needed: Math.round(needed / 60), optional: Math.round(optional / 60), apart: Math.round(apart / 60) }
}

const num = (n: number) => String(Math.round(n * 100) / 100)
const secs = (s: number) => (s % 60 === 0 && s >= 60 ? `${s / 60} min` : `${s} s`)
function weightOf(e: any): string {
  if (e.suggested_added_load_kg != null && e.suggested_added_load_kg > 0) return `bodyweight +${num(e.suggested_added_load_kg)} kg`
  if (e.suggested_assistance_kg != null && e.suggested_assistance_kg > 0) return `bodyweight, ${num(e.suggested_assistance_kg)} kg of help`
  const kg = e.suggested_load_kg
  if (kg != null && kg > 0) {
    const how = /kg\s*(.*)$/.exec(String(e.suggested_load ?? ''))?.[1]?.replace(/[()]/g, '').trim() ?? ''
    const per = (e.per_set_load ?? []).map((s: any) => s.load_kg).filter((n: any) => n != null)
    const climbs = new Set(per).size > 1
    return `${climbs ? per.map(num).join('/') : num(kg)} kg${how ? ` ${how}` : ''}`
  }
  const t = String(e.suggested_load ?? '').replace(/~/g, '').split(/ — |\. /)[0].trim()
  return t ? t.toLowerCase() : 'no weight'
}
const effortOf = (e: any) => { const m = /RPE\s*[\d.]+(?:\s*[-–]\s*[\d.]+)?(?:, last set \d+)?/i.exec(String(e.intensity ?? '')); return m ? m[0] : String(e.intensity ?? '').split(' — ')[0].toLowerCase() || '-' }
const pad = (s: string, n: number) => (s.length >= n ? s + ' ' : s.padEnd(n))
function rowOf(e: any, i: number): string {
  const tags = [e.superset_label ? `superset ${e.superset_label}` : '', isWarmupMove(e) ? 'warm-up move' : '', e.jump_block ? 'jumps' : '', e.tempo ? `tempo ${e.tempo}` : '', e.calibration_ramp ? 'build up to this weight' : ''].filter(Boolean)
  const rest = e.rest === 'alternate' ? 'swap straight over' : String(e.rest)
  return `    ${pad(`${i + 1}.`, 4)}${pad(e.name, 38)}${pad(`${e.sets} x ${e.reps}`, 17)}${pad(weightOf(e), 26)}${pad(`rest ${rest}`, 25)}${pad(effortOf(e), 20)}${tags.length ? `[${tags.join('; ')}]` : ''}`.trimEnd()
}
function cardioLine(c: any): string {
  const [what, ...more] = String(c.activity).split(' — ')
  const f = c.format, r = c.rounds
  const rounds = r ? `${r.rounds} rounds of ${secs(r.workSeconds)} work / ${secs(r.restSeconds)} rest`
    : f ? `${f.rounds} rounds of ${secs(f.workSeconds)} work / ${secs(f.restSeconds)} rest${f.blocks ? `, ${f.blocks} blocks` : ''}${f.reps ? `, ${f.reps} reps each` : ''}: ${f.stations.join(', ')}`
      : more.length ? more.join(', ') : 'steady, no rounds'
  return `${f ? what.split(' · ')[0] : what} | ${c.duration} min | ${rounds} | effort ${c.targetRpe != null ? `RPE ${c.targetRpe}` : 'not given'}`
}
const isLight = (w: any) => !!w.is_deload
function dayLines(d: any): string[] {
  const m = minutesOf(d), out = [`  ${d.day.toUpperCase()} - ${d.focus || 'Session'} - ${m.needed} min${m.apart ? ` (+ ${m.apart} min cardio on its own)` : ''}${m.optional ? ` (+ ${m.optional} min optional)` : ''}`]
  const w = d.exercises.length ? d.warmup : null
  if (w) {
    for (const i of [...(w.general ?? []), ...(w.mobility ?? [])]) out.push(`    warm-up: ${i.name}, ${i.prescription}`)
    for (const r of w.ramp_ups ?? []) if (r.sets.length) out.push(`    warm-up: lead-in sets for ${r.exercise}, ${r.sets.map((s: any) => `${s.load_percent ? `${s.load_percent}%` : bodyLift(r.exercise) ? 'bodyweight' : 'empty bar'} x ${s.reps}`).join(', ')}`)
  }
  d.exercises.forEach((e: any, i: number) => out.push(rowOf(e, i)))
  if (d.plannedActivity) out.push(`    cardio (the session): ${cardioLine(d.plannedActivity)}`)
  if (d.recommendedCardio) out.push(`    ${optionalCardio(d.recommendedCardio, d) ? 'optional' : (d.recommendedCardio.timing === 'independent_session' ? 'cardio (on its own)' : 'cardio (after lifting)')}: ${cardioLine(d.recommendedCardio)}`)
  if (d.mobilityFiller) out.push(`    optional: ${cardioLine(d.mobilityFiller)}`)
  if (out.length === 1) out.push('    nothing planned')
  return out
}
const ORDER = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday']
const inOrder = (days: any[]) => [...days].sort((a, b) => ORDER.indexOf(a.day) - ORDER.indexOf(b.day)).filter(d => d.exercises.length || d.plannedActivity || d.recommendedCardio || d.mobilityFiller)
function weekLines(w: any): string[] {
  const kind = w.isCalibrationWeek ? 'find-your-weights week' : isLight(w) ? 'lighter week' : 'training week'
  const out = [`WEEK ${w.week_number} (block ${w.block_number ?? 1}, ${kind})`]
  const days = inOrder(w.days), sets: Record<string, number> = {}
  let total = 0, cardio = 0, optCardio = 0, need = 0
  for (const d of days) {
    out.push(...dayLines(d)); need += minutesOf(d).needed + minutesOf(d).apart
    for (const e of d.exercises) if (isWork(e)) { const g = groupOf(moveOf(e.name).muscle); sets[g] = (sets[g] ?? 0) + e.sets; total += e.sets }
    if (d.plannedActivity) cardio += d.plannedActivity.duration
    if (d.recommendedCardio && !/mobility/i.test(d.recommendedCardio.activity)) { if (optionalCardio(d.recommendedCardio, d)) optCardio += d.recommendedCardio.duration; else cardio += d.recommendedCardio.duration }
  }
  out.push(`  WEEK ${w.week_number} TOTALS: ${days.length} days | ${need} min | ${total} working sets | cardio ${cardio} min (+ ${optCardio} optional)`)
  out.push(`  sets by muscle: ${GROUP_NAMES.filter(g => g !== 'other' || sets.other).map(g => `${g} ${sets[g] ?? 0}`).join(', ')}`, '')
  return out
}

const [outFile = 'docs/plans/session-blueprints/code-plans.txt', weeks = '3,4,7,11,15'] = process.argv.slice(2), line = '='.repeat(100), out: string[] = []
for (const [i, p0] of (JSON.parse(readFileSync('scripts/blueprint-people.json', 'utf8')) as any[]).entries()) {
  // (The id settles which of two equal names is theirs, so it is the same every time.)
  const p = { ...p0, id: `person-${i + 1}` }
  setRandomSource(seededRngFromKey(p.display_name))
  const plan = generateMesocycle(p, structuredClone(generateExercisePlan(p).plan), [], undefined, '2026-09-07T08:00:00.000Z')
  resetRandomSource()
  out.push(line, p.display_name, `${p.age} yrs, ${p.gender}, ${p.height_cm} cm, ${p.weight_kg} kg | ${p.training_experience} | goal ${p.fitness_goal} | ${p.equipment_access} | ${p.session_duration_preference} min`, line)
  for (const n of weeks.split(',').map(Number)) out.push(...weekLines(plan[n - 1]))
}
writeFileSync(outFile, out.join('\n') + '\n')
console.log(`${outFile}: weeks ${weeks}`)
