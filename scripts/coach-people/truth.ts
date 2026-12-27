// WHAT A MESSAGE SAID, HELD AGAINST WHAT HAPPENED: the sets as logged, the card as drawn that day and the next one. Nothing
// here asks the app what it meant; every number is worked out again from the log, in its own few lines.
import { kgWords } from '../../src/lib/load-prescription'
import { repRange } from '../../src/lib/set-nudge'
import { addDays } from '../../src/lib/session-move'
import { daysBetween } from '../../src/lib/coach-decide'
import type { ExerciseSetLog } from '../../src/lib/types'
import { START, type Card, type M, type R } from './world'

const kg = (name: string, n: number) => kgWords(name, n).replace(' (single side)', ' each side')
const AFTER = ['all_top', 'short_set', 'new_best']
type Data = Record<string, any> // eslint-disable-line @typescript-eslint/no-explicit-any
/** Which four-week block a date is in. */
const blockOf = (d: string) => Math.floor(daysBetween(START, d) / 28)
const dataOf = (m: M) => (m.m.fact.data ?? {}) as Data

/** Every sentence that was not so, in words. */
export function untrue(r: R): string[] {
  const out: string[] = []
  const known = (t: number) => r.log.filter(l => l.at <= t && !r.removed.some(x => x.at <= t && x.date === l.row.date)).map(l => l.row)
  const on = (rows: ExerciseSetLog[], name: string, date: string) => rows.filter(x => x.exercise_name === name && x.date === date).sort((a, b) => a.set_number - b.set_number)
  const lastOf = (rows: ExerciseSetLog[], name: string, before: string) => { const d = rows.filter(x => x.exercise_name === name && x.date < before).map(x => x.date).sort().pop(); return d ? on(rows, name, d) : null }
  // A workout of his own beside the plan never stands for the plan's last time (planSessionSets), and a session he moved was not
  // planned twice (27 Dec 2026: both read as faults of a true sentence once the simulated plan held other lifts).
  const did = (text: string) => new Set(r.events.filter(e => e.text.startsWith(text)).map(e => e.date))
  const trainedOn = did('trained'), own = new Set([...did('did a workout of his own')].filter(x => !trainedOn.has(x))), movedOff = did('moved')
  const words = (c: Card, name: string) => { const x = c.rows[name]; return x.kg != null ? kg(name, x.kg) : x.added ? `+${x.added}kg` : x.assist ? `${x.assist}kg of help` : 'bodyweight' }
  const weight = (x: ExerciseSetLog) => Number(x.weight_kg), most = (xs: ExerciseSetLog[], f: (x: ExerciseSetLog) => number) => Math.max(0, ...xs.map(f))

  for (const m of r.msgs) {
    const id = m.m.finding, d = dataOf(m), rows = known(m.at), date = m.m.forDate ?? m.date
    const no = (why: string) => out.push(`${r.p.key} ${m.date} ${m.time} ${id}: ${why} | ${m.text}`)

    if (id === 'before_session') {
      const name = d.lift.name as string, card = r.cards.find(c => c.date === date), last = lastOf(rows.filter(x => !own.has(x.date)), name, date) ?? lastOf(rows, name, date)
      if (!last) { no('no last time in the log'); continue }
      if (d.last.when === 'last' && last.map(x => x.reps_completed).slice(0, d.last.reps.length).join() !== d.last.reps.join()) no(`last time was ${last.map(x => x.reps_completed)}`)
      if (/\bnew block\b|\b(?:for|in) this block\b|\bof the block\b|This block it's/.test(m.text) && blockOf(last[0].date) === blockOf(date)) no(`the block was not new to ${name}: last done ${last[0].date}`)
      if (/\bnew block\b/.test(m.text) && rows.some(x => blockOf(x.date) === blockOf(date))) no('he had already trained in that block')
      if (d.last.when === 'testing' && !r.cards.find(c => c.date === last[0].date)?.calib) no('that was not the testing week')
      const row = card?.rows[name]
      if (card && !row) no('the lift is not in that session')
      if (card && row) {
        const range = repRange(row.reps)
        if (card.focus !== d.session) no(`the session is ${card.focus}`)
        if (words(card, name) !== d.next.w.words && d.next.w.k !== 'band') no(`the card said ${words(card, name)}`)
        if (range && (range[0] !== d.next.low || range[1] !== d.next.high) || row.sets !== d.sets) no(`the card said ${row.sets} x ${row.reps}`)
      }
    }

    if (AFTER.includes(id)) {
      const name = d.lift.name as string, sets = on(rows, name, date), card = r.cards.find(c => c.date === date), before = rows.filter(x => x.exercise_name === name && x.date < date)
      if (!sets.length) { no('nothing logged that day'); continue }
      if (id === 'all_top' && (sets.length < d.sets || !sets.slice(0, d.sets).every(x => x.reps_completed >= d.top))) no(`the sets were ${sets.map(x => x.reps_completed)}`)
      if (id === 'short_set') {
        const low = repRange(card?.rows[name]?.reps ?? '')?.[0], back = /back to (\d+)/.exec(m.text)
        if (sets[sets.length - 1].reps_completed !== d.last || low !== d.low) no(`the last set was ${sets[sets.length - 1].reps_completed} and the card asked for ${low}`)
        if (d.rest && Math.abs((Date.parse(sets[sets.length - 1].completed_at!) - Date.parse(sets[sets.length - 2].completed_at!)) / 1000 - d.rest.gap) > 5) no('that was not the rest')
        if (back && !rows.some(x => x.exercise_name === name && x.reps_completed >= Number(back[1]) && weight(x) === weight(sets[0]) && (x.added_load_kg ?? 0) === (sets[0].added_load_kg ?? 0))) no(`never got ${back[1]} at this weight`)
        // Ones and twos where six and more were asked: the same again, or a rep more at it, is no answer.
        if (Math.max(...sets.map(x => x.reps_completed)) * 3 <= d.low && !(d.lighter || d.swap || d.next.way === 'down')) no('far too heavy, and told to do it again')
      }
      const best = d.best
      if (best) {
        const max1 = (x: ExerciseSetLog) => weight(x) * (1 + x.reps_completed / 30), beats = (f: (x: ExerciseSetLog) => number) => most(sets, f) > most(before, f)
        if (before.length === 0 || (best.k === 'heaviest' && !beats(weight)) || (best.k === 'set' && !beats(max1)) || (best.k === 'reps' && !beats(x => x.reps_completed)) || (best.k === 'belt' && !beats(x => Number(x.added_load_kg ?? 0)))) no('not a best')
      }
      const next = r.cards.find(c => c.date > date && name in c.rows)
      // Weeks away, or a session deleted since, change the next card and could not be known.
      if (d.next && !d.next.otherReps && next && daysBetween(date, next.date) <= 10 && !r.deleted.includes(date)) {
        const quoted = m.text.includes(d.next.w.words) || /stay at|Same again/.test(m.text)
        // A condition the answer then failed ("if the last one felt comfortable") promised nothing.
        if (quoted && d.next.w.k !== 'band' && words(next, name) !== d.next.w.words && !(/comfortable|too hard/.test(m.text) && m.did === 'It was too hard') && !d.next.choose) no(`the next card (${next.date}) said ${words(next, name)}`)
        if (!!d.next.lighterWeek !== next.deload && (quoted || d.next.lighterWeek)) no(`the next session ${next.deload ? 'is' : 'is not'} the lighter week`)
      }
    }

    if (id === 'not_logged') {
      if (rows.some(x => x.date === date) || r.trained.includes(date) && m.date > date) no('it was done')
      if (!r.planned.includes(date)) no('nothing was planned')
      if (/next weights/.test(m.text) && !r.cards.some(c => Object.values(c.rows).some(x => x.kg != null))) no('they lift no weights')
    }
    if (id === 'block_done') {
      const name = (d.next.lift?.name ?? d.lift.name) as string, opens = r.cards.find(c => c.date >= d.from && name in c.rows)
      if (opens && daysBetween(d.from, opens.date) < 7 && words(opens, name) !== d.next.words) no(`the block opened at ${words(opens, name)}`)
    }
    if (id === 'week') {
      const done = [...new Set(r.trained)].filter(x => x >= d.monday && x <= m.date && !r.deleted.includes(x)).length, own = new Set(rows.filter(x => x.date >= d.monday && x.date <= m.date).map(x => x.date)).size
      if (d.done !== done && d.done !== own) no(`${done} sessions were done`)
      if (d.planned < r.planned.filter(x => !movedOff.has(x) && x >= d.monday && x <= addDays(d.monday, 6)).length) no('more were planned')
    }
  }
  return out
}

/** The same words inside a fortnight, or a comeback's inside five weeks (as far back as what was sent is read). */
export const repeated = (r: R): string[] => r.msgs.flatMap((m, i) => (r.msgs.slice(0, i).some(o => o.text === m.text && daysBetween(o.date, m.date) < (m.m.finding === 'comeback' ? 35 : 14)) ? [`${r.p.key} ${m.date} ${m.text}`] : []))

/** A heads-up that leads with the number the note after that lift's last session gave. */
export const toldTwice = (r: R): string[] => r.msgs.flatMap((m, i) => {
  if (m.m.finding !== 'before_session') return []
  const name = dataOf(m).lift.name, note = r.msgs.slice(0, i).filter(o => AFTER.includes(o.m.finding) && dataOf(o).lift.name === name).pop()
  return note && daysBetween(note.date, m.date) < 14 && dataOf(note).next?.w.words === dataOf(m).next.w.words && !r.log.some(l => l.at > note.at && l.at < m.at && l.row.exercise_name === name) ? [`${r.p.key} ${m.date} ${m.text}`] : []
})

/** Two messages inside an hour, but for the note after a session, which always goes. */
export const crowded = (r: R): string[] => r.msgs.flatMap((m, i) => (i > 0 && m.at - r.msgs[i - 1].at < 3_600_000 && m.m.kind !== 'after' ? [`${r.p.key} ${m.date} ${r.msgs[i - 1].time} and ${m.time}`] : []))
