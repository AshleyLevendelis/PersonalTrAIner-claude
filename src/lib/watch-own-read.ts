/**
 * HIS CIRCUIT TODAY, READ AT THE MOMENT THE WATCH'S START LANDS (WA1): the phone's own record of his workouts and saved
 * workouts, today on this phone's clock. Its own small download, fetched only for a `circuit:` start (useTimers).
 */
import { getAppNow, getLocalDateString } from './dev-clock'
import { loadOwnWorkouts } from './own-workout'
import { ownPlans } from './own-workout-plans'
import { circuitRoundFor } from './watch-own'
import type { RoundConfig } from './timer-engine'

export function circuitRoundOnPhone(profileId: string, key: string): RoundConfig | null {
  const today = getLocalDateString(getAppNow(profileId))
  return circuitRoundFor(key, today, loadOwnWorkouts(profileId), ownPlans(profileId))
}
