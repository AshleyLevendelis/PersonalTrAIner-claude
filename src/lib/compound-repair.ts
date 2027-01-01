import { onSheet } from './blueprint-edit'
import type { MesocycleWeek } from './types'
import { getExerciseEntry } from './exercise-db'
import { isPlacedWithCompounds, isWeekSupportLeg, withCompoundPlaced } from './exercise-plan'

/** The same test measure:compound-order counts: isolation of a muscle, not trunk, carry or an injury's rehab drill. */
function isIsolationWork(name: string): boolean {
  const en = getExerciseEntry(name)
  return !!en && en.mechanics_tier === 'tier3_isolation' && en.movement_pattern !== 'core' && en.movement_pattern !== 'carry'
    && !(en.indicated_joints?.length)
}

// ---------------------------------------------------------------------------
// A PLAN ALREADY SAVED PUTS ITS COMPOUNDS WITH THE COMPOUNDS (beta prep (a), 3 Dec 2026; CSCS, mine).
//
// Since 30 Nov every path that adds or replaces a lift goes through withCompoundPlaced, but a plan SAVED before that
// kept a compound where the old rule left it: his push day's Neutral-Grip Dumbbell Press after Lateral Raises and
// Straight-Bar Tricep Pushdown, until that day was edited or rebuilt. A press after the shoulders and triceps it needs
// are already tired is a weaker press and a worse stimulus for the session's biggest lift. So, on every open, a
// multi-joint lift sitting after the day's isolation work moves to the first slot after the day's compounds, by the
// SAME function the edit paths use. Only the order moves: no exercise, set, rep or weight changes.
//
// Left alone, each on purpose: a day he re-ordered himself (order_set_by_person, set by the one move function every
// surface uses); a superset (its pair is its place; withCompoundPlaced refuses one itself); the week's leg-support move on an upper day (it
// closes the day by design, isWeekSupportLeg); and the whole current plan week (`skipWeek`), because a started session
// is never redrawn. Pure: the shell in App.tsx saves the weeks it returns, and a plan that already agrees costs nothing.
// ---------------------------------------------------------------------------

export function placeSavedCompounds(
  weeks: MesocycleWeek[],
  /** The current plan week: left alone (today's row, a moved or pulled-in session, anything logged today). */
  skipWeek?: number | null,
): { next: MesocycleWeek[]; changed: MesocycleWeek[] } {
  const changed: MesocycleWeek[] = []
  const next = weeks.map(week => {
    let touched = false
    const days = week.days.map(day => {
      if (skipWeek != null && week.week_number === skipWeek) return day
      // HIS ORDER STANDS (the lead's sweep of 3 Dec 2026): a day he re-ordered himself carries his order, so a compound
      // he chose to put after the isolation work stays there on every later open.
      // (Nor is a day from the session sheet touched: its order is written, a leg curl after a hip thrust included.)
      if (day.order_set_by_person || onSheet(day)) return day
      let list = day.exercises
      // One lift at a time, from the top, until nothing sits late: at most one pass per exercise.
      for (let guard = 0; guard < day.exercises.length; guard++) {
        let moved = list
        for (let i = 0; i < list.length && moved === list; i++) {
          const e = list[i]
          const en = getExerciseEntry(e.name)
          if (!en || !isPlacedWithCompounds(en) || isWeekSupportLeg(day.focus, en)) continue
          // Only after a muscle's ISOLATION work (a raise, an extension, a curl): a carry or trunk move placed after the
          // main lift by the generator is a deliberate pairing, not this defect (measured: counting those reordered
          // 2,396 of 19,024 freshly generated days).
          const firstIso = list.findIndex(x => isIsolationWork(x.name))
          if (firstIso !== -1 && firstIso < i) moved = withCompoundPlaced(list, i)
        }
        if (moved === list) break
        list = moved
      }
      if (list === day.exercises) return day
      touched = true
      return { ...day, exercises: list }
    })
    if (!touched) return week
    const w = { ...week, days }
    changed.push(w)
    return w
  })
  return { next, changed }
}
