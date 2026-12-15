import { useEffect, useMemo, useRef, useState } from 'react'
import type { UserProfile } from '@/lib/types'
import { loadFatLossTrend, makeFatLossController } from '@/lib/fat-loss-store'
import { isFatLossDeclined, declineFatLoss, type FatLossReading, type FatLossController } from '@/lib/fat-loss-trend'
import { QUIET_CHANGED, readFatLossQuiet } from '@/lib/fat-loss-quiet'
import { readRedFlag } from '@/lib/red-flag'
import { targetsToday } from '@/lib/nutrition-targets'

// ---------------------------------------------------------------------------
// FAT LOSS STALLING, READ ONCE (11 Dec 2026, the coaching rulebook's rank 10; fat-loss-trend.ts). App reads the trend
// here and hands the same reading to Nutrition's one-line offer and to the coach, so the two cannot disagree (the
// meal-refit pattern), and the browser harness runs this very hook, so a driver drives the app's code, not a copy.
//
// Read again when anything it depends on moves: the profile's adjustment, goal, pause or body, the weight the targets
// follow, a log written anywhere (logsVersion), a change applied here, A QUIET STARTING (a red flag, or a health or
// eating-very-little chat turn: fat-loss-quiet.ts announces it, so the offer and the coach's facts go at once), A QUIET
// ENDING, and LOCAL MIDNIGHT (the day moves on: a maintenance break that starts or ends while the app is open).
// ---------------------------------------------------------------------------

export interface FatLossTrendState {
  /** The reading (null: nothing to say). What the coach is told about, and what an offer is checked against. */
  trend: FatLossReading | null
  /** What Nutrition shows and the coach may offer: the reading unless he turned it down this week (Not now). */
  offer: FatLossReading | null
  /** Apply and Undo, the one controller both surfaces write through. */
  controller: FatLossController
  /** "Not now" on Nutrition: kept a week for this step. */
  decline: () => void
  /** The app's date the targets are sized for; moves on at local midnight (null until the first midnight passes). */
  targetDay: string | null
}

export function useFatLossTrend(input: {
  profile: UserProfile | null
  /** The weight the targets are worked out from (the trusted anchor). */
  weightKg: number | null | undefined
  /** False while the profile is still being restored. */
  ready: boolean
  /** Bumped whenever a log is written anywhere. */
  logsVersion: number
  /** Write a change onto the profile of `forId` (the person the action started for), refused for anyone else. */
  patch: (patch: Partial<UserProfile>, forId: string) => void
  /** The clock (epoch ms) quiets are measured on: Date.now in the app, the harness's anchor in a driver. */
  now?: () => number
}): FatLossTrendState {
  const { profile, weightKg, ready, logsVersion } = input
  const now = input.now ?? Date.now
  const ref = useRef(input)
  ref.current = input
  const [trend, setTrend] = useState<FatLossReading | null>(null)
  const [tick, setTick] = useState(0)
  const [quietVersion, setQuietVersion] = useState(0)
  const [targetDay, setTargetDay] = useState<string | null>(null)

  useEffect(() => {
    const on = () => setQuietVersion(v => v + 1)
    window.addEventListener(QUIET_CHANGED, on)
    return () => window.removeEventListener(QUIET_CHANGED, on)
  }, [])

  // Local midnight, or the end of a quiet, whichever comes first: read again.
  useEffect(() => {
    if (!profile?.id) return
    const id = profile.id
    const at = now()
    const midnight = new Date(at); midnight.setHours(24, 0, 5, 0)
    const ends = [midnight.getTime(), readFatLossQuiet(id), readRedFlag(id)?.until].filter((t): t is number => typeof t === 'number' && t > at)
    const timer = window.setTimeout(() => { setTargetDay(targetsToday(id)); setQuietVersion(v => v + 1) }, Math.min(Math.min(...ends) - at + 50, 2_147_000_000))
    return () => window.clearTimeout(timer)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [profile?.id, quietVersion, targetDay])

  const key = profile ? JSON.stringify([profile.id, profile.fitness_goal, profile.health_conditions ?? null, profile.plan_paused_since ?? null, profile.calorie_adjustment ?? null, profile.daily_step_target ?? null, profile.age, profile.height_cm, profile.gender, profile.activity_level, profile.macro_split_preset ?? null, weightKg ?? profile.weight_kg]) : null
  useEffect(() => {
    if (!ready || !profile?.id || !key) { setTrend(null); return }
    let cancelled = false
    void loadFatLossTrend(profile, weightKg ?? profile.weight_kg, now()).then(reading => { if (!cancelled) setTrend(reading) })
    return () => { cancelled = true }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ready, key, logsVersion, tick, quietVersion, targetDay])

  const controller = useMemo(() => makeFatLossController({
    profile: () => ref.current.profile,
    patch: (patch, forId) => ref.current.patch(patch, forId),
    weightKg: () => ref.current.weightKg ?? ref.current.profile?.weight_kg,
    changed: () => setTick(t => t + 1),
    now: () => (ref.current.now ?? Date.now)(),
  }), [])

  const offer = trend && profile?.id && !isFatLossDeclined(profile.id, trend) ? trend : null
  const decline = () => { if (profile?.id && trend) declineFatLoss(profile.id, trend); setTick(t => t + 1) }
  return { trend, offer, controller, decline, targetDay }
}
