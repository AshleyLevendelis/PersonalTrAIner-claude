import { useEffect, useState } from 'react'
import { subscribeOwnWorkouts } from '@/lib/own-workout'
import { subscribeOwnPlans } from '@/lib/own-workout-plans'
import { ownInsteadOf, type OwnInstead } from '@/lib/own-day'

/**
 * A DAY SWAPPED FOR A WORKOUT OF HIS OWN IS STILL TO DO (the audit of 22 Dec 2026): Home said "Swapped for 20-minute
 * circuit" with no way to start it, and Exercise kept its Start two screens down. One reading for both (own-day.ts).
 */
export function useOwnInstead(profileId: string | undefined, date: string, swappedFor: string | null | undefined): OwnInstead | null {
  const [, setAt] = useState(0)
  useEffect(() => {
    const again = () => setAt(n => n + 1)
    const a = subscribeOwnWorkouts(again), b = subscribeOwnPlans(again)
    return () => { a(); b() }
  }, [])
  return profileId ? ownInsteadOf(profileId, date, swappedFor) : null
}
