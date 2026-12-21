// ---------------------------------------------------------------------------
// A SECOND SPORT THE PLAN CAN SEE.
//
// Ashley, 5 Sep 2026: "I train in the gym mon, tue, thu, fri in the mornings
// but I also do muay thai twice a week in the evenings" — and have the chat
// acknowledge it and create a plan for that.
//
// `concurrent_activities` had been a column since July, with a type, DB
// hydration and a line in the coach's prompt — and nothing wrote it, nothing
// in generation read it, and `movement_demands` had no vocabulary. A field
// that was sent and ignored for two months. This module is the reader.
//
// Her ruling, 6 Sep 2026, choosing this over also cutting volume (a separate
// later piece) and over recording-only: KEEP the gym days, but put the
// LIGHTER sessions on the days that also carry a class, and keep prescribed
// cardio off those nights — the classes are the cardio. It changes WHICH day
// gets a session, never how much work a session holds, which is what lets it
// ship without a volume argument.
//
// REVERSED FOR A HARD SPORT, 20 Dec 2026 (his ruling "Heavy on class days", over keeping this rule and over asking each
// user): a class that counts as training load (activityCountsAsLoad) takes the week's heavy leg sessions ON its days,
// hard days hard and easy days easy (hard-days.ts placeLegDaysForHardSport). reorderTracksForClassDays below now runs for
// the EASY classes only; the generator hands it those days alone.
// ---------------------------------------------------------------------------

import type { ConcurrentActivity, TrainingDay, RecoveryCapacity, UserProfile } from './types'
import { demandsForSport } from './sport-demands'

/**
 * What a second sport asks of the body, in the plan's own vocabulary.
 *
 * A closed set on purpose: `movement_demands` was `string[]` with no
 * example anywhere, which is a field that lies about carrying information.
 * The first six are MovementPattern values the generator already reasons
 * about; the last four name things a sport does that a lift does not. The
 * coach maps a named sport onto these — "Muay Thai" is striking +
 * knee_dominant + hip_hinge + conditioning — and this module only ever asks
 * one question of them today: is there any at all.
 */
export const MOVEMENT_DEMANDS = [
  'horizontal_push', 'horizontal_pull', 'vertical_push', 'vertical_pull',
  'hip_hinge', 'knee_dominant',
  'striking', 'grappling', 'running', 'conditioning',
] as const
export type MovementDemand = typeof MOVEMENT_DEMANDS[number]

export const TIMES_OF_DAY = ['morning', 'afternoon', 'evening'] as const
export type TimeOfDay = typeof TIMES_OF_DAY[number]

const DAY_ORDER = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday']

/** Case-insensitive, whitespace-tolerant day match against the app's own spelling; null for anything else. */
export function canonicalDay(raw: string): string | null {
  const t = String(raw ?? '').trim().toLowerCase()
  return DAY_ORDER.find(d => d.toLowerCase() === t || d.toLowerCase().slice(0, 3) === t) ?? null
}

/**
 * The weekdays that carry a class, as a set of the app's own day names.
 *
 * Reads every activity rather than the first: two sports on different nights
 * is the same question asked twice. Days the model spelled in a way the app
 * does not recognise are dropped, not guessed — see canonicalDay.
 */
export function activityDays(activities: ConcurrentActivity[] | undefined): Set<string> {
  const out = new Set<string>()
  for (const a of activities ?? []) for (const d of a.days ?? []) {
    const c = canonicalDay(d)
    if (c) out.add(c)
  }
  return out
}

/**
 * The tracks that ask the most of a body.
 *
 * This set was a local constant inside assignConditioningNotes, used there
 * to keep post-lift cardio brief on heavy days. It is the same fact this
 * module needs for a different decision, so it lives here once and both
 * callers read it. Anything not in it is a lighter day: upper pulls, core,
 * the bro-split accessory days, dedicated conditioning.
 */
export const HEAVY_TRACKS: ReadonlySet<string> = new Set([
  'Push & Press', 'Pull & Hinge', 'Squat & Carry', 'Squat & Legs', 'Hinge & Legs', 'Legs & Calves', 'Full Body Power', 'Full Body Strength',
])

/**
 * Reorder a week's tracks so the lighter ones land on class days.
 *
 * `split` is the generator's ordered list of focuses; day i gets split[i].
 * This returns a permutation of it — the SAME multiset of tracks, so the
 * week's total work is untouched — with heavy tracks steered away from the
 * days in `classDays` and light ones steered towards them.
 *
 * Deliberately a stable, greedy assignment rather than an optimiser:
 * 1. Every day is either a class day or not; every track is either heavy or
 *    light.
 * 2. Light tracks fill class days first, in the split's own order.
 * 3. Whatever remains fills the remaining days, in the split's own order.
 * That keeps a plan with no class days BYTE-IDENTICAL (step 2 is empty, step
 * 3 is the original order) and keeps the relative order of tracks within
 * each group, so "Push then Pull then Legs" survives as far as it can.
 *
 * When there are more class days than light tracks — a five-day week of heavy
 * work and three classes — the extra class days take heavy tracks, because
 * something has to. The card should say so; this function returns the fact
 * (`unavoidable`) so the caller can.
 */
export function reorderTracksForClassDays<T extends string>(
  days: readonly TrainingDay[],
  split: readonly T[],
  classDays: ReadonlySet<string>,
): { tracks: T[]; unavoidable: string[] } {
  if (classDays.size === 0 || days.length === 0) return { tracks: split.slice(0, days.length) as T[], unavoidable: [] }

  // The tracks this week will use, in the generator's order — split repeats
  // when a week has more days than the split has entries, exactly as the
  // generator's `split[index % split.length]` does.
  const weekTracks = days.map((_, i) => split[i % split.length])
  const light = weekTracks.filter(t => !HEAVY_TRACKS.has(t))
  const heavy = weekTracks.filter(t => HEAVY_TRACKS.has(t))

  const result: (T | null)[] = days.map(() => null)
  const unavoidable: string[] = []

  // Step 2: light tracks onto class days, in order.
  days.forEach((d, i) => {
    if (!classDays.has(d.day)) return
    const next = light.shift()
    if (next != null) result[i] = next
  })
  // Step 3: everything left — remaining light first, then heavy — onto the
  // remaining days, in day order. Light before heavy here too, so if a class
  // day was left empty above (more class days than light tracks) it still
  // gets the lightest thing available and is recorded as unavoidable.
  const rest = [...light, ...heavy]
  days.forEach((d, i) => {
    if (result[i] != null) return
    const next = rest.shift()
    if (next == null) return
    result[i] = next
    if (classDays.has(d.day) && HEAVY_TRACKS.has(next)) unavoidable.push(d.day)
  })

  return { tracks: result.map((t, i) => t ?? weekTracks[i]), unavoidable }
}

// ---------------------------------------------------------------------------
// ANOTHER SPORT, ADDED ON PROFILE (the AI testers' report, 4 Dec 2026, a parity gap the lead approved: "Other training:
// None yet - tell your Personal TrAIner in chat" had no screen route, so with the coach down there was no way at all).
// The same ConcurrentActivity the coach's card writes, saved through Profile's save, so the rebuild offer that already
// follows removing a sport follows adding one. How hard is three words, not the coach's number (CSCS, mine): Easy 0.4,
// Steady 0.6, Hard 0.8, so Hard counts as load (HARD_ACTIVITY_INTENSITY, his 11 Dec "only if hard"). What the sport
// asks of the body comes from its NAME through the one table the coach's card and setup read (sport-demands.ts; the
// lead's review S4: it was left empty here, so a Muay Thai class added on Profile was never a combat class).
// ---------------------------------------------------------------------------
export type SportEffort = 'easy' | 'steady' | 'hard'
export const SPORT_EFFORT_INTENSITY: Record<SportEffort, number> = { easy: 0.4, steady: 0.6, hard: 0.8 }

/** The activity a Profile form describes, or why it cannot be saved yet. Replaces one of the same name. */
export function activityFromForm(form: { name: string; days: readonly string[]; effort: SportEffort; timeOfDay?: TimeOfDay | null }): { activity: ConcurrentActivity } | { error: string } {
  const name = form.name.trim().replace(/\s+/g, ' ')
  if (!name) return { error: 'Give it a name, like "Muay Thai" or "five-a-side".' }
  if (name.length > 40) return { error: 'Keep the name under 40 characters.' }
  const days = [...new Set(form.days.map(d => canonicalDay(d)).filter((d): d is string => !!d))].sort((a, b) => DAY_ORDER.indexOf(a) - DAY_ORDER.indexOf(b))
  if (days.length === 0) return { error: 'Pick the days you do it.' }
  return { activity: { name, days, intensity: SPORT_EFFORT_INTENSITY[form.effort], movement_demands: demandsForSport(name), ...(form.timeOfDay ? { timeOfDay: form.timeOfDay } : {}) } }
}

/** The list with this activity added, replacing any of the same name (case-blind), the coach's own rule. */
export function withActivity(list: readonly ConcurrentActivity[] | undefined, activity: ConcurrentActivity): ConcurrentActivity[] {
  return [...(list ?? []).filter(a => a.name.toLowerCase() !== activity.name.toLowerCase()), activity]
}

/**
 * The one sentence a card or the coach needs about a stored activity.
 * "Muay Thai · Tuesday & Thursday evenings". Never invents a time of day.
 */
export function describeActivity(a: ConcurrentActivity): string {
  const days = [...activityDays([a])].sort((x, y) => DAY_ORDER.indexOf(x) - DAY_ORDER.indexOf(y))
  const when = days.length === 0 ? 'days not set'
    : days.length === 1 ? days[0]
    : `${days.slice(0, -1).join(', ')} & ${days[days.length - 1]}`
  return `${a.name} · ${when}${a.timeOfDay ? ` ${a.timeOfDay}s` : ''}`
}

// ---------------------------------------------------------------------------
// THE CLASSES COUNT AS TRAINING LOAD — Ashley's ruling, 6 Sep 2026 (option 1
// of docs/plans/count-the-classes-as-load.md, plus a toggle on the card).
//
// (a) above moves sessions; it never changes how much work a week holds. Two
// hard evenings of striking are real load, and the app's one "how much can
// this body absorb" input is recovery_capacity. So a qualifying sport takes
// the plan ONE RECOVERY NOTCH down — the same lever, the same gates — and the
// workout card says so with a one-tap revert.
//
// His rule of 6 Sep 2026: "Automatically reduce volume by one recovery notch
// when 2+ sessions or 1 hard/combat session (e.g., Muay Thai, sparring, heavy
// running) are added. Light mobility/yoga only affects scheduling, not
// volume." NARROWED 11 Dec 2026 ("classes lower recovery only if hard", see
// activityCountsAsLoad): a rated effort decides; the count rule survives only
// for a row with no effort rating. Judged PER ACTIVITY: two different gentle
// classes on two nights do not add up to a notch.
// ---------------------------------------------------------------------------

/** The coach's 0-1 effort estimate at or above which ONE session a week is "hard". */
export const HARD_ACTIVITY_INTENSITY = 0.7
/** Demands that make a single session count regardless of the stated effort — a combat class is never a stretch class. */
const COMBAT_DEMANDS: ReadonlySet<string> = new Set(['striking', 'grappling'])

/** More combat sessions than this a week counts as load whatever the stated effort (sparring adds up). */
const COMBAT_SESSIONS_THAT_COUNT = 2

/**
 * Does this activity, by the rule, count as training load? Ignores the user's revert — see loadBearingActivities.
 *
 * ONLY WHEN IT IS HARD (Ashley, 11 Dec 2026, "classes lower recovery only if hard", over his earlier "2+ sessions or
 * 1 hard/combat session" above): a stated effort of hard (HARD_ACTIVITY_INTENSITY), or a combat class more than
 * twice a week. Two easy classes no longer cost a notch of recovery (measured, the plan audit of 10 Dec: two Muay Thai
 * classes at any effort took every accessory to 2 sets). CSCS basis (BACKLOG): what recovery has to absorb is the
 * intensity and the contact, not the count of sessions.
 */
export function activityCountsAsLoad(a: ConcurrentActivity): boolean {
  const sessions = activityDays([a]).size
  if (sessions === 0) return false
  const combat = (a.movement_demands ?? []).some(d => COMBAT_DEMANDS.has(d))
  // NO EFFORT RATING KEEPS THE OLD RULE (the lead's review S4, fails safe): "hard" cannot be read off a row nobody rated,
  // so two or more sessions a week, or a combat class, count as before.
  if (typeof a.intensity !== 'number' || !Number.isFinite(a.intensity)) return sessions >= 2 || combat
  if (a.intensity >= HARD_ACTIVITY_INTENSITY) return true
  return combat && sessions > COMBAT_SESSIONS_THAT_COUNT
}

/** The activities the plan is actually shortening its week for: qualifying by the rule AND not reverted by the person. */
function loadBearingActivities(activities: ConcurrentActivity[] | undefined): ConcurrentActivity[] {
  return (activities ?? []).filter(a => activityCountsAsLoad(a) && !a.keep_full_volume)
}

export function countsAsTrainingLoad(activities: ConcurrentActivity[] | undefined): boolean {
  return loadBearingActivities(activities).length > 0
}

const ONE_NOTCH_DOWN: Record<RecoveryCapacity, RecoveryCapacity> = { high: 'moderate', moderate: 'low', low: 'low' }

/**
 * THE ONE PLACE THE PLAN READS RECOVERY. Every consumer of recovery_capacity
 * in generation and scoring goes through here (test:concurrent-activity pins
 * that no raw read remains), so a second sport reaches all of them at once —
 * the set multiplier, the low-recovery week trim and work budget, the
 * fifth-day trim, the rest-day cardio cap, the conditioning mode and the
 * scorer's recovery expectation (its under-budget exemption is gone since
 * 11 Dec 2026) — and cannot reach some and not others. Byte-identical to the
 * stated answer for anyone without a qualifying sport.
 */
export function effectiveRecoveryCapacity(profile: Pick<UserProfile, 'recovery_capacity' | 'concurrent_activities'>): RecoveryCapacity {
  const stated: RecoveryCapacity = profile.recovery_capacity || 'moderate'
  return countsAsTrainingLoad(profile.concurrent_activities) ? ONE_NOTCH_DOWN[stated] : stated
}

/**
 * What the card should say about volume, or null when there is nothing to
 * say. `atFloor` is the honest case the rule cannot help: someone already at
 * low recovery has no notch left, and the card must not claim one came off.
 */
export function volumeNotice(profile: Pick<UserProfile, 'recovery_capacity' | 'concurrent_activities'>): { names: string[]; atFloor: boolean; reverted: boolean } | null {
  const all = profile.concurrent_activities ?? []
  const qualifying = all.filter(activityCountsAsLoad)
  if (qualifying.length === 0) return null
  const names = [...new Set(qualifying.map(a => a.name))]
  const reverted = qualifying.every(a => a.keep_full_volume === true)
  const stated: RecoveryCapacity = profile.recovery_capacity || 'moderate'
  return { names, atFloor: stated === 'low', reverted }
}

/** Working sets in one week — the number the card and the proposal compare. Fillers and cardio slots are not working sets. */
export function countWorkingSets(week: { days: { exercises: { sets?: number; is_filler?: boolean; prescription_type?: string }[] }[] } | undefined): number {
  if (!week) return 0
  return week.days.reduce((s, d) => s + d.exercises.filter(e => !e.is_filler && e.prescription_type !== 'cardio').reduce((a, e) => a + (e.sets || 0), 0), 0)
}
