// Prints the blueprint week of each person in a JSON file, in the layout of docs/plans/session-blueprints/weeks.md without the
// reasons, as one file for a blind mark. No app code is touched.
//   npx tsx scripts/print-blueprint-week.ts [people.json] [out.md] [block]
import { readFileSync, writeFileSync } from 'fs'
import { blueprintWeek, type BlueprintDay, type BlueprintRow } from '../src/lib/blueprint-week'
import type { UserProfile } from '../src/lib/types'

const [file = 'scripts/blueprint-people.json', outFile = 'blueprint-weeks.md', blockArg = '1'] = process.argv.slice(2)
const block = Number(blockArg)
const GOAL: Record<string, string> = { hypertrophy: 'muscle gain', fat_loss: 'fat loss', functional: 'functional', conditioning: 'conditioning goal' }
const KIT: Record<string, string> = { full_gym: 'full gym', home_gym: 'home gym (dumbbells, bench, bands)', minimalist: 'dumbbells only', bodyweight: 'bodyweight only' }

const line = (r: BlueprintRow, n: string) => `| ${n} | ${r.name} | ${r.sets} x ${r.reps}${r.eachSide ? ' each side' : ''} | ${r.rest} s | ${r.effort} |`
function dayText(d: BlueprintDay): string {
  let n = 0
  const rows = d.rows.map(r => { if (!r.pair) n++; else if (r.pair.endsWith('1')) n++; return line(r, r.pair ?? String(n)) })
  const b = d.warmup.buildUps, m = d.minutes
  return [`### ${d.day}: ${d.title}`, '',
    `**Warm-up (${d.warmup.minutes} min):** ${d.warmup.items.join('; ')}. Then ${b === 1 ? 'one lighter build-up set' : `${b} lighter build-up sets`} of ${b > 2 && d.rows.length > 1 ? 'the first lifts' : 'the first lift'}.`, '',
    '| # | Exercise | Sets x reps | Rest | Effort (reps left) |', '|---|---|---|---|---|', ...rows, '',
    ...(d.cardio ? [`**Cardio:** ${d.cardio.minutes} minutes. ${d.cardio.text}.`, ''] : []),
    `**Minutes:** warm-up ${m.warmup} + build-up sets ${m.buildUps} + work ${m.work} + rests ${m.rests} + setup ${m.setup}${m.cardio ? ` + cardio ${m.cardio}` : ''} = **${m.total} min**.`, ...(d.timeNote ? ['', d.timeNote] : []), ''].join('\n')
}

const people = JSON.parse(readFileSync(file, 'utf8')) as UserProfile[]
const out: string[] = [`# Blueprint weeks (a loading week of block ${block})`, '', 'No kilos: the app sets weights. Effort is reps left in the tank. A1 and A2 are done in turn.', '']
for (const p of people) {
  const w = blueprintWeek(p, block)
  const sport = (p.concurrent_activities ?? []).map(a => `${a.name} ${(a.days ?? []).join(' and ')}`).join(', ')
  const days = p.training_days.filter(d => d.available).length
  out.push(`## ${p.display_name}, ${p.age}, ${p.training_experience}, ${GOAL[p.fitness_goal]}, ${KIT[p.equipment_access ?? 'full_gym']}, ${days} days, ${p.session_duration_preference} min${p.recovery_capacity === 'moderate' ? '' : `, ${p.recovery_capacity} recovery`}${p.injuries?.length ? `, sore ${p.injuries.join(', ').replace('_', ' ')}` : ''}${sport ? `, ${sport} (hard)` : ''}`, '')
  if (!w.covered) { out.push(w.why, ''); continue }
  out.push(...w.days.map(dayText))
  for (const c of w.cardio) out.push(`### ${c.days.join(' and ')}: cardio`, '', c.text, '')
  out.push(`### Every day: steps`, '', `${w.steps.toLocaleString('en-GB')} steps a day.`, '')
  out.push(`**Working sets per muscle this week (secondary at half):** ${Object.entries(w.sets).map(([k, v]) => `${k} ${v}`).join(' · ')}`, '')
  if (w.leftOut.length) out.push(`**Left out:** ${w.leftOut.map(l => `${l.day} ${l.slot.toLowerCase()} (${l.words})`).join('; ')}.`, '')
  if (w.notes.length) out.push(...w.notes, '')
}
writeFileSync(outFile, out.join('\n'))
console.log(`${people.length} people printed to ${outFile}`)
