import { useEffect, useMemo, useState } from 'react'
import { todaysCardWeights, liveRowExercise, withEasySteps, readEasySteps, readTakenOffers, type CardWeights } from '@/lib/todays-card-weights'
import { rampTodayOf, keepCardAnswer, keptCardAnswerFor, type KeptCardAnswer } from '@/lib/ramp-today'
import { layoffStatus, NO_LAYOFF, type LayoffStatus } from '@/lib/layoff'
import { getLastWorkingSessionDate } from '@/lib/set-log-store'
import type { MesocycleWeek, UserProfile, WorkoutDay } from '@/lib/types'

/**
 * TODAY'S ROW, AS TODAY'S CARD DRAWS IT (beta prep (b), 3 Dec 2026). The full program printed the plan's estimate for a
 * never-logged lift while today's card showed the related-lift price (and, likewise, a weight from his own last session
 * or eased after a break): two numbers for one set on one day. Today's row in the program now goes through the same
 * two functions the card does (todaysCardWeights, liveRowExercise), so it cannot disagree. Every other day still shows
 * the plan's own number, because nothing has priced it yet: the card does that on the day.
 */
export function useTodaysCardRows(args: {
  profileId: string | undefined
  today: string
  liveWeek: number
  workout: WorkoutDay | null | undefined
  liveWeekPlan: WorkoutDay[]
  mesocycle: MesocycleWeek[] | undefined
  planCreatedAt: string | undefined
  profile: UserProfile | undefined
  /** The ease-off read behind `profile` landed (item 2): false is not known, and a calibration ramp stands down. */
  adaptationsKnown?: boolean
  refreshToken?: number
}): WorkoutDay | null {
  const { profileId, today, liveWeek, workout, liveWeekPlan, mesocycle, planCreatedAt, profile, adaptationsKnown = false, refreshToken } = args
  const [layoff, setLayoff] = useState<LayoffStatus>(NO_LAYOFF)
  // The read landed (the lead's re-review of f88f3f0, item 2): only the calibration ramp asks; NO_LAYOFF keeps its meaning.
  const [layoffKnown, setLayoffKnown] = useState(false)
  // The card's weights FOR a day (the lead's third review, E): kept through a recompute of the same day, never carried to
  // another day or another break (the ramp answer in it was worked out on the break it was asked with).
  // Kept by the session's KEY, not its object (13 Dec 2026, item 2), as today's card keeps its ramp answer: a re-read week
  // rebuilds the object for the same session.
  const [held, setHeld] = useState<KeptCardAnswer<CardWeights> | null>(null)
  const weights = keptCardAnswerFor(held, workout, today, layoff)
  useEffect(() => {
    setLayoffKnown(false)
    if (!profileId) { setLayoff(NO_LAYOFF); return }
    let cancelled = false
    getLastWorkingSessionDate(profileId, today)
      .then(last => { if (!cancelled) { setLayoff(layoffStatus(last, today)); setLayoffKnown(true) } })
      .catch(() => { if (!cancelled) setLayoff(NO_LAYOFF) })
    return () => { cancelled = true }
  }, [profileId, today, refreshToken])
  useEffect(() => {
    if (!profileId || !workout) return
    let cancelled = false
    const currentWeek = mesocycle?.find(w => w.week_number === liveWeek)
    void todaysCardWeights({ profileId, today, liveWeek, workout, liveWeekPlan, mesocycle, planCreatedAt, currentWeek, profile, layoff })
      .then(w => { if (!cancelled) setHeld(keepCardAnswer(workout, today, layoff, w)) })
      // A recompute that fails CLEARS the kept answer (13 Dec 2026, item 3), as today's card does: the program shows the
      // plan's own row (a ramp not known stands down) rather than a stale answer the card no longer holds.
      .catch(() => { if (!cancelled) setHeld(null) })
    return () => { cancelled = true }
  }, [profileId, today, liveWeek, workout, liveWeekPlan, mesocycle, planCreatedAt, profile, layoff, refreshToken])
  return useMemo(() => {
    if (!workout || !weights) return null
    const ramp = rampTodayOf(weights.rampEased, layoffKnown, profile, adaptationsKnown)
    // HIS ANSWERS TODAY ARE IN IT, as on the card and in the coach's rows (22 Dec 2026): the step he picked, the belt he took.
    const loads = withEasySteps(weights.loads, weights.notes, readEasySteps(profileId, today))
    const added = { ...weights.added, ...readTakenOffers(profileId, today) }
    const exercises = workout.exercises.map(ex => liveRowExercise(ex, { progressedLoads: loads, progressedAddedLoads: added, layoff, profile, notes: weights.notes, ramp }).rowEx)
    // ALWAYS THE CARD'S ROW once read (items 1-2): the caller draws it as it is (a ramp that holds is unchanged here, and
    // the caller must not stand it down again on other facts).
    return { ...workout, exercises }
  }, [workout, weights, layoff, layoffKnown, profile, adaptationsKnown, profileId, today])
}
