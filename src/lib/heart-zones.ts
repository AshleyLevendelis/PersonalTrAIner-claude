// ---------------------------------------------------------------------------
// HEART-RATE ZONES ON A CARDIO SESSION (Builder B4, 11 Dec 2026; the coaching rulebook's C1-C4).
//
// HIS, AND A REVERSAL: Ashley, 10 Dec 2026, "I do want heart rates in that… know what zone you're in". The lead had
// taken zone wording out of the coach and the plan on 5 Dec; this puts a zone back on a cardio session, for anyone who
// switches it on. It is OPT-IN (Profile, Heart rate, off by default): the effort words stay the default, and every zone
// is said WITH the talk test, never alone, because a heart-rate estimate is only a guide.
//
// HOW (CSCS, the rulebook):
//   - the maximum is an OBSERVED PEAK when he has one near or above the estimate (a watch or strap reading from a hard
//     session), else Tanaka's 208 - 0.7 x age (never 220 - age), shown with its +-10 beats;
//   - with 3 or more morning resting readings in the last 7 days, zones are on the heart-rate RESERVE (Karvonen:
//     resting + share x (max - resting)), which fits a fit or unfit heart better than a share of the maximum; without,
//     a share of the maximum, the split every watch uses (heart-series.ts ZONES);
//   - the plan's effort words map to zones: Easy is zone 2, Steady zone 3, Hard zone 4;
//   - a wrist reading during rounds or skipping lags and jumps, so it is marked "indicative".
// NEVER for a health condition or pregnancy (his 14 Nov ruling: effort in words for them; medication can hold a heart
// rate down) and never without an age or a peak. Nothing is PRESCRIBED by heart rate: the session is the same session.
// ---------------------------------------------------------------------------
import { estimatedMaxHeartRate } from './heart-series'
import { addDays } from './session-move'
import { zonesBarred } from './health-conditions'

export type ZoneEffort = 'easy' | 'steady' | 'hard'
export type ZoneNumber = 2 | 3 | 4

/** The zone each of the plan's effort words is. */
export const EFFORT_ZONE: Record<ZoneEffort, ZoneNumber> = { easy: 2, steady: 3, hard: 4 }
/** Each zone's share (of the reserve, or of the maximum), the split heart-series.ts draws a finished session with. */
const ZONE_SHARE: Record<ZoneNumber, [number, number]> = { 2: [0.6, 0.7], 3: [0.7, 0.8], 4: [0.8, 0.9] }
/** The talk test, the words every zone is said with. */
export const TALK_TEST: Record<ZoneNumber, string> = {
  2: 'you can talk in full sentences',
  3: 'you can talk in short phrases',
  4: 'only a few words at a time',
}
/** Tanaka's error, said on Profile beside the estimate. */
const MAX_ESTIMATE_ERROR_BPM = 10
/** Morning readings in the last 7 days before the reserve is used. */
const RESTING_READINGS_NEEDED = 3

export interface ZoneBasis {
  maxBpm: number
  maxFrom: 'peak' | 'age'
  /** Resting heart rate (a median of recent mornings) when there are enough; the zones are then on the reserve. */
  restingBpm: number | null
}

/** A session peak further than this above the age estimate is a strap or wrist artefact, not his maximum (lead, CSCS, 11 Dec 2026). */
const PEAK_ABOVE_ESTIMATE_BPM = 15
/** With no age to check it against, a peak counts only when two or more sessions reached it, and never above this. */
const PEAK_NO_AGE_CEILING_BPM = 210

/**
 * THE MAXIMUM FROM HIS SESSIONS (the lead's review, 11 Dec 2026, S3): one session's peak is the easiest reading to get
 * wrong (a strap that slips, a wrist on a rope), and a maximum set too high puts every zone too high, so a peak must
 * earn its place. With an age: the highest session peak no more than 15 above the estimate and no more than 10 below it.
 * With no age: the highest level reached in TWO or more sessions (the second-highest peak), at most 210. Else null.
 */
function usablePeakBpm(sessionPeaksBpm: readonly number[] | null | undefined, estimate: number | null): number | null {
  const peaks = (sessionPeaksBpm ?? []).map(Number).filter(n => Number.isFinite(n) && n >= 120 && n <= 230).sort((a, b) => b - a)
  if (estimate != null) {
    const fit = peaks.filter(p => p <= estimate + PEAK_ABOVE_ESTIMATE_BPM && p >= estimate - MAX_ESTIMATE_ERROR_BPM)
    return fit.length ? Math.round(fit[0]) : null
  }
  if (peaks.length < 2) return null
  const second = peaks[1]
  return second <= PEAK_NO_AGE_CEILING_BPM ? Math.round(second) : null
}


/**
 * The maximum and resting heart rate the zones are drawn from, or null when zones cannot be said honestly: switched
 * off, a health condition or pregnancy, conditions NOT KNOWN (a failed or missing profile read: the lead's review H1,
 * 11 Dec 2026, fails safe), or no age and no usable peak.
 */
export function zoneBasis(input: {
  on: boolean
  age: number | null | undefined
  /** His recorded conditions. Anything but an array (a failed read, a missing column) means NOT KNOWN: no zones. */
  healthConditions: readonly string[] | null | undefined
  /** Each recent session's highest reading, one number a session. */
  sessionPeaksBpm?: readonly number[] | null
  /** Morning resting readings, newest first or any order. */
  resting?: readonly { date: string; bpm: number }[]
  today: string
}): ZoneBasis | null {
  if (!input.on) return null
  if (zonesBarred(input.healthConditions)) return null
  const estimate = estimatedMaxHeartRate(input.age)
  const peak = usablePeakBpm(input.sessionPeaksBpm, estimate)
  const maxBpm = peak ?? estimate
  if (maxBpm == null) return null
  const weekAgo = addDays(input.today, -7)
  const recent = (input.resting ?? []).filter(r => r.date > weekAgo && r.date <= input.today && r.bpm >= 30 && r.bpm <= 120).map(r => r.bpm).sort((a, b) => a - b)
  const restingBpm = recent.length >= RESTING_READINGS_NEEDED ? recent[Math.floor(recent.length / 2)] : null
  return { maxBpm, maxFrom: peak != null ? 'peak' : 'age', restingBpm: restingBpm != null && restingBpm < maxBpm - 40 ? restingBpm : null }
}

/** A zone's heart-rate range on this basis. */
export function zoneRange(zone: ZoneNumber, basis: ZoneBasis): { low: number; high: number } {
  const [a, b] = ZONE_SHARE[zone]
  const rest = basis.restingBpm ?? 0
  const span = basis.maxBpm - rest
  return { low: Math.round(rest + a * span), high: Math.round(rest + b * span) }
}

/** The effort word the plan prescribes, said the way the effort row says it. */
const WORD: Record<ZoneEffort, string> = { easy: 'Easy', steady: 'Steady', hard: 'Hard' }

/**
 * The line a cardio session shows when zones are on: "Easy · zone 2 (about 128-142) · you can talk in full sentences",
 * with "· indicative on the wrist" for rounds or skipping. Null with no basis.
 */
export function cardioZoneLine(effort: ZoneEffort | null | undefined, basis: ZoneBasis | null, opts: { indicative?: boolean } = {}): string | null {
  if (!effort || !basis) return null
  const zone = EFFORT_ZONE[effort]
  const { low, high } = zoneRange(zone, basis)
  return `${WORD[effort]} · zone ${zone} (about ${low}-${high}) · ${TALK_TEST[zone]}${opts.indicative ? ' · indicative on the wrist' : ''}`
}

/** Profile's line about where the maximum came from, with its error. */
export function maxLine(basis: ZoneBasis): string {
  return basis.maxFrom === 'peak'
    ? `Your maximum: ${basis.maxBpm}, the highest your sessions have shown.`
    : `Your maximum: about ${basis.maxBpm} (± ${MAX_ESTIMATE_ERROR_BPM}), estimated from your age.`
}

/** Rounds or skipping: a wrist reading lags the effort, so a zone there is a guide. */
export function wristIsIndicative(activity: string, hasRounds: boolean): boolean {
  return hasRounds || /\b(rope|skipp|jump rope)/i.test(activity)
}

// THE SWITCH: kept on this phone, like the water unit (no migration). Off unless he turns it on.
const KEY = (profileId: string) => `fitplan_hr_zones_${profileId}`
export function heartZonesOn(profileId: string | null | undefined): boolean {
  if (!profileId) return false
  try { return localStorage.getItem(KEY(profileId)) === '1' } catch { return false }
}
export function setHeartZonesOn(profileId: string, on: boolean): void {
  try { if (on) localStorage.setItem(KEY(profileId), '1'); else localStorage.removeItem(KEY(profileId)) } catch { /* a phone that will not store it keeps the default */ }
  try { window.dispatchEvent(new Event('fitplan-hr-zones')) } catch { /* no window in a gate */ }
}
