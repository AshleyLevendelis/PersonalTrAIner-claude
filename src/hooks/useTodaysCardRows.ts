import { useEffect, useMemo, useState } from 'react'
import { todaysCardWeights, liveRowExercise, type CardWeights } from '@/lib/todays-card-weights'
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
  refreshToken?: number
}): WorkoutDay | null {
  const { profileId, today, liveWeek, workout, liveWeekPlan, mesocycle, planCreatedAt, profile, refreshToken } = args
  const [layoff, setLayoff] = useState<LayoffStatus>(NO_LAYOFF)
  const [weights, setWeights] = useState<CardWeights | null>(null)
  useEffect(() => {
    if (!profileId) { setLayoff(NO_LAYOFF); return }
    let cancelled = false
    getLastWorkingSessionDate(profileId, today)
      .then(last => { if (!cancelled) setLayoff(layoffStatus(last, today)) })
      .catch(() => { if (!cancelled) setLayoff(NO_LAYOFF) })
    return () => { cancelled = true }
  }, [profileId, today, refreshToken])
  useEffect(() => {
    setWeights(null)
    if (!profileId || !workout) return
    let cancelled = false
    const currentWeek = mesocycle?.find(w => w.week_number === liveWeek)
    void todaysCardWeights({ profileId, today, liveWeek, workout, liveWeekPlan, mesocycle, planCreatedAt, currentWeek, profile, layoff })
      .then(w => { if (!cancelled) setWeights(w) })
      .catch(() => {})
    return () => { cancelled = true }
  }, [profileId, today, liveWeek, workout, liveWeekPlan, mesocycle, planCreatedAt, profile, layoff, refreshToken])
  return useMemo(() => {
    if (!workout || !weights) return null
    const exercises = workout.exercises.map(ex => liveRowExercise(ex, { progressedLoads: weights.loads, progressedAddedLoads: weights.added, layoff, profile, notes: weights.notes }).rowEx)
    return exercises.every((ex, i) => ex === workout.exercises[i]) ? null : { ...workout, exercises }
  }, [workout, weights, layoff, profile])
}
