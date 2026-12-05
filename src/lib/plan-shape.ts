import type { MesocycleWeek } from './types'

// ---------------------------------------------------------------------------
// WHICH EXERCISES ON WHICH DAYS, IN WHICH WEEK: the plan's shape, never its weights (the lead's follow-up, 5 Dec 2026).
// A Profile answer's Undo offers its rebuild back only while the plan is still the one that rebuild made. Comparing the
// array itself was too strict: the calibration sweep and the profile-field effects hand back a new array with new
// weights and the same plan, which killed the offer. A restart, a kit or equipment change, another rebuild or a swap
// changes the shape; a re-priced weight does not.
// ---------------------------------------------------------------------------

export function planShape(weeks: readonly MesocycleWeek[] | null | undefined): string {
  return (weeks ?? []).map(w => `${w.week_number}:${(w.days ?? []).map(d => `${d.day}=${(d.exercises ?? []).map(e => e.name).join('|')}`).join(';')}`).join('/')
}
