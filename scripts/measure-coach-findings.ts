// ---------------------------------------------------------------------------
// measure:coach-findings — EVERY FACT FOUND OVER SIMULATED MONTHS (docs/plans/coach-messages-that-coach.md step 3): the
// user simulator's people train their generated plans for twelve weeks, and each session they finish and each session ahead
// is asked for its facts. It counts what is found, what is silent, and says every kind once or twice to be read aloud.
// It fails on a sentence that is malformed, too long, or refused by the check on the coach's own words, and on a "next time"
// that is not the weight the next card then showed.
//
//   npm run measure:coach-findings [-- people] [--all]
// ---------------------------------------------------------------------------
process.env.TZ = 'UTC'
import { FakeDb } from './sim-users/fake-db'
import { setSupabaseClient } from '../src/lib/supabase'
import { simulate, quiet } from './sim-users/sim'
import { personFor, SIM_START, addDays } from './sim-users/people'
import { setDevClockOverride } from '../src/lib/dev-clock'
import { afterFindings, beforeFindings, type PlanFacts } from '../src/lib/coach-findings'
import { coachSays, type FactData } from '../src/lib/coach-says'
import { checkMoment } from '../supabase/functions/_shared/reminder-writer'
import { SHAPES } from '../src/lib/coach-decide'
import { sessionForDate } from '../src/lib/session-move'
import { kgWords } from '../src/lib/load-prescription'
import type { ExerciseSetLog, UserProfile, WorkoutDay } from '../src/lib/types'

const people = Number(process.argv.slice(2).find(a => /^\d+$/.test(a)) ?? 24)
const all = process.argv.includes('--all')

async function main() {
  const db = new FakeDb(); setSupabaseClient(db.client() as never)
  const n: Record<string, number> = {}, shown: Record<string, string[]> = {}, bad: string[] = []
  let sessions = 0, silent = 0, aheads = 0, compared = 0, differ = 0
  const seen = new Set<string>()
  for (let i = 0; i < people; i++) {
    db.reset()
    const rec = await simulate(personFor(i, { weeks: 12 }), db)
    const pid = rec.person.profile.id!, profile = rec.person.profile as UserProfile
    const logs = (db.table('exercise_set_logs') as unknown as ExerciseSetLog[]).map(l => ({ ...l, date: l.date ?? l.completed_at!.slice(0, 10) }))
    const dayOf = (date: string): WorkoutDay | null => {
      const w = Math.floor((Date.parse(date) - Date.parse(SIM_START)) / (7 * 86_400_000)) + 1
      const d = sessionForDate({ date, plan: rec.plan.find(x => x.week_number === w)?.days ?? [], moves: rec.moves }).day
      return d && d.exercises.length ? d : null
    }
    const factsOn = (date: string, w: number): PlanFacts => {
      setDevClockOverride(pid, date)
      const wk = rec.plan.find(x => x.week_number === w)!
      return { profileId: pid, today: date, liveWeek: w, liveWeekPlan: wk.days, mesocycle: rec.plan, planCreatedAt: `${SIM_START}T12:00:00`, currentWeek: wk, profile, trainedDates: [...new Set(logs.map(l => l.date))].filter(d => d <= date).sort() }
    }
    const take = (id: string, text: string | null, today: string, f: Parameters<typeof coachSays>[0]) => {
      n[`${id}${text ? '' : ' (no sentence)'}`] = (n[`${id}${text ? '' : ' (no sentence)'}`] ?? 0) + 1
      if (!text) { if (all && id !== 'all_top') console.log('no words:', id, JSON.stringify(f.data)); return }
      if (!seen.has(text)) { seen.add(text); (shown[id] ??= []).push(text) }
      // In every shape it may be said in.
      for (const shape of Array.from({ length: SHAPES }, (_, k) => k)) {
        const words = coachSays({ ...f, shape }, { today })
        if (!words) continue
        const checked = checkMoment(words, { finding: { ...f, shape }, today, partOfDay: null, trainedToday: null })
        if (!checked.ok || /undefined|null|NaN/.test(words)) bad.push(`${id}: ${checked.ok ? 'malformed' : checked.why}: ${words}`)
      }
    }
    for (const s of rec.sessions.filter(x => x.week >= 2)) {
      sessions++
      const found = await quiet(() => afterFindings(factsOn(s.date, s.week), { workout: dayOf(s.date), logs: logs.filter(l => l.date === s.date), finishedAt: Date.parse(`${s.date}T19:30:00Z`), prBaseline: {} }, { recentSets: logs.filter(l => l.date <= s.date) }))
      if (!found.some(f => coachSays(f, { today: s.date }))) silent++
      for (const f of found) {
        take(f.id, coachSays(f, { today: s.date }), s.date, f)
        const d = f.data as unknown as FactData['short_set']
        if ((f.id === 'short_set' || f.id === 'all_top') && d.next?.w.k === 'load' && coachSays(f, { today: s.date })?.includes(d.next.w.words)) {
          const then = rec.sessions.find(x => x.date > s.date && x.lifts.some(l => l.name === d.lift.name))
          const card = then?.lifts.find(l => l.name === d.lift.name)?.cardKg
          if (card != null && then?.layoff === 'none') { compared++; if (kgWords(d.lift.name, card).replace(' (single side)', ' each side') !== d.next.w.words) differ++ }
        }
      }
      const eve = addDays(s.date, -1)
      const ahead = await quiet(() => beforeFindings({ ...factsOn(eve, Math.max(1, Math.floor((Date.parse(eve) - Date.parse(SIM_START)) / (7 * 86_400_000)) + 1)) }, { days: { [s.date]: dayOf(s.date) }, recentSets: logs.filter(l => l.date <= eve) }))
      if (ahead.some(f => f.id === 'before_session')) aheads++
      for (const f of ahead.filter(x => x.kind === 'before')) take(f.id, coachSays(f, { today: eve }), eve, f)
    }
  }
  console.log(`${people} people, ${sessions} sessions from week 2: ${silent} say nothing after, ${sessions - aheads} say nothing before.`)
  console.log(n)
  console.log(`"Next time" against the card that came next: ${compared} compared, ${differ} differ (a weight changed since by his own workout, a move or the weeks ahead).`)
  for (const [id, lines] of Object.entries(shown)) { console.log(`\n${id} (${lines.length} different)`); for (const l of all ? lines : lines.filter((_, k) => k % Math.max(1, Math.floor(lines.length / 7)) === 0).slice(0, 8)) console.log(`  ${l}`) }
  if (bad.length) { console.log(`\nREFUSED OR MALFORMED: ${bad.length}`); bad.slice(0, 20).forEach(b => console.log(`  ${b}`)); process.exit(1) }
}
main().catch(e => { console.error(e); process.exit(1) })
