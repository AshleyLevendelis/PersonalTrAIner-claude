import { useEffect, useState } from 'react'
import { ownWorkoutsOn, subscribeOwnWorkouts, type OwnWorkout } from '@/lib/own-workout'
import { ownPlansOn, subscribeOwnPlans, type OwnPlan } from '@/lib/own-workout-plans'

/** His own workout standing in for today's session: still to do (the plan it is saved as), begun, or done. */
export type OwnInstead =
  | { state: 'todo'; name: string; plan: OwnPlan }
  | { state: 'open' | 'done'; name: string; workout: OwnWorkout }

/** Pure: a day swapped under the name of a workout of his own holds that workout; swapped for anything else, null. */
function ownInsteadOf(swappedFor: string | null | undefined, workouts: readonly OwnWorkout[], plans: readonly OwnPlan[]): OwnInstead | null {
  if (!swappedFor) return null
  const w = [...workouts].reverse().find(x => x.name === swappedFor)
  if (w) return { state: w.finishedAtIso ? 'done' : 'open', name: w.name, workout: w }
  const plan = plans.find(p => p.name === swappedFor)
  return plan ? { state: 'todo', name: plan.name, plan } : null
}

/**
 * A DAY SWAPPED FOR A WORKOUT OF HIS OWN IS STILL TO DO (the audit of 22 Dec 2026): Home said "Swapped for 20-minute
 * circuit" with no way to start it, and Exercise kept its Start two screens down. One reading for both.
 */
export function useOwnInstead(profileId: string | undefined, date: string, swappedFor: string | null | undefined): OwnInstead | null {
  const [, setAt] = useState(0)
  useEffect(() => {
    const again = () => setAt(n => n + 1)
    const a = subscribeOwnWorkouts(again), b = subscribeOwnPlans(again)
    return () => { a(); b() }
  }, [])
  return profileId && swappedFor ? ownInsteadOf(swappedFor, ownWorkoutsOn(profileId, date), ownPlansOn(profileId, date)) : null
}
