import { canonical } from './canonical'
import type { MesocycleWeek, UserProfile, WorkoutDay } from './types'
import { adjustDayVolumeAdvised } from './volume-adjust'
import { lighterTypesDay } from './training-format'
import { settleWeek, settleWeekTypes } from './settle-week'
import { dayLengthParts } from './session-duration'
import { WORKOUT_TYPE_WORDS as W } from './coach-voice'

// ---------------------------------------------------------------------------
// "MAKE IT EASIER TODAY" — SHOWN FIRST, THEN DONE, THEN UNDOABLE (2 Nov 2026,
// the UX pass, Ashley's "work through all of these": every change shows itself
// before the tap and offers Undo after). It used to apply on the tap with no
// preview and no way back; the whole-app test (#5) found it so.
//
// ONE DAY ONLY, AND NOTHING ELSE IN THE WEEK MOVES. The week-balance pass is
// not run (settleWeek's weekBalance: false), the reorder's rule: a CSCS call,
// recorded in BACKLOG — a lighter day for fatigue is a deliberate dip, and
// paying it back on another day's sets would load the days after a tired one.
// It also makes Undo exact: the planned day is all it needs.
// ---------------------------------------------------------------------------

/** What a lightened day remembers, in the week row's `days` jsonb, so Undo survives a reload. */
export interface LightenedFrom {
  /** The day as planned, before this. */
  planned: WorkoutDay
  /** The day as "make it easier" left it: Undo puts the plan back only while the day is still this. */
  left: string
  /** The date it was trained on, when that is not the plan day's own (a session moved or borrowed; come-back-plan.ts). */
  on?: string
}

/** The exercises and their sets: what "make it easier" changes, and what a later edit would change too. */
export function dayFingerprint(day: WorkoutDay): string {
  const lifts = day.exercises.map(e => `${e.name}:${e.sets ?? 0}`).join('|')
  // HIS FORMATS TOO (P3f): on a class day the exercises are empty, so an ease-off ending that put his stations back left
  // the print unchanged and Undo brought the ended ease-off's stand-in stations back. Keys sorted (canonical.ts), so it
  // reads the same after a jsonb round trip; a day with no format prints as before.
  const formats = day.recommendedCardio?.format || day.plannedActivity?.format
    ? `#${canonical({ rc: day.recommendedCardio?.format ?? null, pa: day.plannedActivity?.format ?? null })}`
    : ''
  return lifts + formats
}

/** Undo's refusal when the day was changed after the lighter session landed (lighter-today and the readiness check-in). */
export const CHANGED_SINCE = "You've changed today's session since, so I've left it as it is."

export type LighterPlan =
  | { ok: true; mesocycle: MesocycleWeek[]; lines: string[]; advice: string[] }
  | { ok: false; refusal: string }

/**
 * The trial: what "make it easier" would do to this day, in words, and the plan with it done. Nothing is written.
 * `sayDay` is the day as she sees it ("Today", "Thursday").
 */
export function planLighterToday(input: {
  mesocycle: MesocycleWeek[]
  profile: UserProfile
  weekNumber: number
  dayName: string
  sayDay: string
}): LighterPlan {
  const { mesocycle, profile, weekNumber, dayName, sayDay } = input
  const week = mesocycle.find(w => w.week_number === weekNumber)
  const day = week?.days.find(d => d.day === dayName)
  if (!week || !day) return { ok: false, refusal: "I can't see today's session just now." }
  // HIS FORMAT AND JUMP BLOCK, eased however the lifting goes (P3d, the lead's re-review item F): a class day holds no
  // exercises and is still a session to make lighter; a day whose lifting is at its floor still eases its format.
  const typesLighter = lighterTypesDay(day)
  const typesMove = typesLighter !== day
  // AN EMPTY DAY IS NOT A DAY AT ITS FLOOR (M26), unless it is a class-style session.
  if (day.exercises.length === 0 && !typesMove) return { ok: false, refusal: "There's no session here to make lighter." }
  // ADVISE, THEN ALLOW (his ruling 28 Nov 2026, fix 7): a deload week, a day already made lighter and a day at the
  // plan's set floor each take the step, with the reason said first. Only "nothing left to take" stays a no-op.
  // A SECOND STEP builds on the first ONLY while the day is still as the first left it. A day changed since (a swap,
  // a ban, an addition) starts afresh from what it holds now, so Undo can never bring back what that change removed
  // (his 29 Oct rule: an Undo puts back only what is still as the card left it).
  const again = day.lightened_from && dayFingerprint(day) === day.lightened_from.left ? day.lightened_from : null
  const advised = day.exercises.length > 0
    ? adjustDayVolumeAdvised(day, 'lighter', profile, { deload: !!week.is_deload, sayDay, scope: 'today' })
    : { result: { changed: false, day }, advice: [] as string[] }
  const result = advised.result
  if (!result.changed && !typesMove) {
    // SAY WHAT IS LEFT, AND WHAT IS STILL POSSIBLE (M26): every exercise is down to one set.
    return { ok: false, refusal: `${sayDay}'s session has no set left to take: every exercise is down to one set, and warm-up moves stay as they are. You can still shorten it, swap an exercise for an easier one, or move it to another day from the day menu.` }
  }
  const advice = [
    ...(again ? [`${sayDay}'s session is already made lighter; this takes it a step further. "Put the full session back" still restores the session as planned.`] : []),
    ...advised.advice,
  ]
  const settled = settleWeek(
    // His jump block goes and his format comes shorter and easier (P3b, the lead's review item 4).
    { ...week, days: week.days.map(d => (d.day === dayName ? { ...lighterTypesDay(result.day), lightened_today: true } : d)) },
    dayName,
    profile,
    { weekBalance: false },
  )
  const after = settled.week.days.find(d => d.day === dayName)
  if (!after) return { ok: false, refusal: "I can't see today's session just now." }
  // A SECOND STEP KEEPS THE PLANNED DAY, so Undo puts back the session as planned, never the first step.
  // THE FULL SESSION, ALWAYS (the lead's review, 28 Nov 2026): on a day changed since an earlier step (a swap between
  // steps), "Put the full session back" must still give the full session, keeping the change: each exercise the plan
  // had takes its planned sets again, a swapped-in one keeps its own, and no mark of an earlier step is left.
  const earlier = day.lightened_from
  const fullNow: WorkoutDay = earlier
    ? { ...day, exercises: day.exercises.map(ex => { const was = earlier.planned.exercises.find(e => e.name === ex.name); return was ? { ...ex, sets: was.sets } : ex }) }
    : { ...day }
  delete fullNow.lightened_from
  delete fullNow.lightened_today
  const marked: WorkoutDay = { ...after, lightened_from: { planned: again ? again.planned : fullNow, left: dayFingerprint(after) } }
  const finalWeek: MesocycleWeek = { ...settled.week, days: settled.week.days.map(d => (d.day === dayName ? marked : d)) }

  // THE WORDS, read off the two days: every exercise whose sets moved, then the length.
  const lines: string[] = [...advice]
  for (const ex of after.exercises) {
    const was = day.exercises.find(e => e.name === ex.name)
    if (was && (was.sets ?? 0) !== (ex.sets ?? 0)) lines.push(`${ex.name}: ${was.sets} → ${ex.sets} ${ex.sets === 1 ? 'set' : 'sets'}`)
  }
  // The session's work, as the header says it (18 Nov 2026): an optional close-out is not part of either number.
  const before = dayLengthParts(day).workMinutes
  const now = dayLengthParts(after).workMinutes
  if (now < before) lines.push(`About ${before} → ${now} min.`)
  // The format's own minutes, where it is the session (a class day) or rides after the lifting.
  for (const key of ['plannedActivity', 'recommendedCardio'] as const) {
    const was = day[key], is = after[key]
    if (was?.format && is?.format?.lightened && !was.format.lightened) lines.push(`${is.activity}: ${was.duration} → ${is.duration} min. ${W.lighterFormat}`)
  }
  lines.push('Weights and reps stay the same. Only today changes; the rest of your week is as it was.')
  return { ok: true, mesocycle: mesocycle.map(w => (w.week_number === weekNumber ? finalWeek : w)), lines, advice }
}

/**
 * Puts the planned day back — only while the day is still as "make it easier" left it and no working set is logged
 * (her 29 Oct rule: an Undo puts back only what is still as the card left it).
 */
export function undoLighterToday(
  mesocycle: MesocycleWeek[],
  weekNumber: number,
  dayName: string,
  loggedSets: number,
  /**
   * HIS HARD STOPS AS THEY ARE NOW (P3g, the lead's review 3b): the restored day's formats and jump block are held to
   * them (his kit, injuries, pregnancy, age and never-again list), so a station barred since the lighter session never
   * comes back. Formats only: the lifts come back as stored, as before.
   */
  hold?: { profile: UserProfile; exclusions?: string[] },
): { ok: true; mesocycle: MesocycleWeek[] } | { ok: false; refusal: string } {
  const week = mesocycle.find(w => w.week_number === weekNumber)
  const day = week?.days.find(d => d.day === dayName)
  const from = day?.lightened_from
  if (!week || !day || !from) return { ok: false, refusal: "Today is the full session already, so there's nothing to put back." }
  if (loggedSets > 0) return { ok: false, refusal: `You've logged sets in today's session, so it stays lighter. ${dayName} is back to the full session next week.` }
  if (dayFingerprint(day) !== from.left) return { ok: false, refusal: CHANGED_SINCE }
  const put: MesocycleWeek = { ...week, days: week.days.map(d => (d.day === dayName ? from.planned : d)) }
  const restored = hold ? settleWeekTypes(put, hold.profile, hold.exclusions ?? [], d => d === dayName) : put
  return { ok: true, mesocycle: mesocycle.map(w => (w.week_number === weekNumber ? restored : w)) }
}
