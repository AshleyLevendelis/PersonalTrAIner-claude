// ---------------------------------------------------------------------------
// ONE ANSWER TO "WHAT MUST THIS PERSON'S PLAN AVOID RIGHT NOW".
//
// docs/plans/adaptations-respect-the-week-already-trained.md, rule 5. Test log
// H11 and H17, 9 Oct 2026. A temporary change ("ease off my knees for two
// weeks", "bodyweight only while I'm away") is deliberately NEVER written to
// the profile, which is right: it ends on its own and must not become a
// lasting injury. But it meant nothing else knew it existed. Five minutes
// after the knee adaptation the travel card put Box Squat back, the swap list
// offered it, and the coach was told "No injuries or sore areas currently on
// file".
//
// So: the profile's own injuries PLUS every active time-boxed injury
// adaptation, and the profile's kit unless an active kit adaptation covers
// today. Built once (App loads the adaptations with the plan) and READ by
// everything that builds a pool of exercises or describes the person to the
// coach.
//
// READ, NEVER WRITTEN. `constraintProfile` returns a clone for pool-building.
// Nothing saves it: a profile write uses the real profile, so a temporary
// adaptation still never lands in `fitness_profiles.injuries`
// (`test:injury-separation`, `test:plan-adaptations-separation`).
// ---------------------------------------------------------------------------

import type { EquipmentAccess, UserProfile } from './types'
import { INJURY_OPTIONS } from './picker-options'
import { travelProfile } from './kit-list'
import { injuriesKnown, INJURIES_NOT_READ } from './injuries-known'

/** The fields of a stored adaptation this file reads. `PlanAdaptationRow` satisfies it. */
export interface ActiveAdaptationLike {
  id?: string
  kind: 'injury' | 'equipment'
  status: string
  injury_code: string | null
  equipment_override: string | null
  starts_at: string
  expires_at: string
}

export interface EffectiveConstraints {
  /** Injury codes being eased off temporarily that are NOT on the profile. */
  temporaryInjuries: string[]
  /** The kit tier a temporary change puts the person on today, or null. */
  temporaryEquipment: EquipmentAccess | null
}

export const NO_ACTIVE_ADAPTATIONS: EffectiveConstraints = { temporaryInjuries: [], temporaryEquipment: null }

/** Still running at `now`: marked active and not past its end. */
export function isAdaptationActive(a: ActiveAdaptationLike, now: Date): boolean {
  return a.status === 'active' && new Date(a.expires_at).getTime() > now.getTime()
}

export function effectiveConstraints(
  profile: Pick<UserProfile, 'injuries'>,
  adaptations: ActiveAdaptationLike[],
  now: Date,
): EffectiveConstraints {
  const live = adaptations.filter(a => isAdaptationActive(a, now))
  const own = new Set(profile.injuries ?? [])
  const temporaryInjuries = [...new Set(
    live.filter(a => a.kind === 'injury' && a.injury_code).map(a => a.injury_code as string),
  )].filter(code => !own.has(code))
  // The most recently started kit change wins when two overlap.
  const kit = live
    .filter(a => a.kind === 'equipment' && a.equipment_override && new Date(a.starts_at).getTime() <= now.getTime())
    .sort((a, b) => new Date(b.starts_at).getTime() - new Date(a.starts_at).getTime())[0]
  return { temporaryInjuries, temporaryEquipment: (kit?.equipment_override as EquipmentAccess | undefined) ?? null }
}

/**
 * The profile a POOL is built from: the real one, with the temporary
 * constraints laid over it. Returns the same object when there are none, so a
 * person with no adaptation running gets byte-identical behaviour.
 */
export function constraintProfile<P extends Pick<UserProfile, 'injuries' | 'equipment_access' | 'kit_statements'>>(
  profile: P,
  constraints: EffectiveConstraints,
): P {
  if (constraints.temporaryInjuries.length === 0 && !constraints.temporaryEquipment) return profile
  // A TEMPORARY KIT CHANGE DESCRIBES SOMEWHERE ELSE ("bodyweight only while
  // I'm away", "the hotel has a gym"), so it is that tier's plain set and the
  // person's own kit list does not come with them — see kit-list.ts
  // `travelProfile`. With no kit list that is exactly the old behaviour (the
  // tier swapped in). A temporary injury leaves the kit exactly as it is.
  const kitted = constraints.temporaryEquipment ? travelProfile(profile, constraints.temporaryEquipment) : profile
  const out = {
    ...kitted,
    injuries: [...(profile.injuries ?? []), ...constraints.temporaryInjuries.filter(c => !(profile.injuries ?? []).includes(c))],
  }
  // A LIST NOT READ STAYS NOT KNOWN (the lead's review of 3d32785): the ease-off's joint still keeps its moves out of the
  // pool, and every "is the list known?" reader (injuriesKnown) still reads it as not known.
  if (!injuriesKnown(profile)) (out as { [INJURIES_NOT_READ]?: boolean })[INJURIES_NOT_READ] = true
  return out
}

/** "your knees", "your lower back" — the area as the app already names it, in a sentence. */
export function areaInWords(injuryCode: string | null | undefined): string {
  if (!injuryCode) return 'that area'
  const label = INJURY_OPTIONS.find(o => o.value === injuryCode)?.label ?? injuryCode.replace(/_/g, ' ')
  return `your ${label.toLowerCase()}`
}

/** "22 Oct" — the day a temporary change ends. */
export function endsOn(expiresAt: string): string {
  const d = new Date(expiresAt)
  // Spelled out, not left to the phone's locale, so every phone prints the same line.
  return `${d.getDate()} ${['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'][d.getMonth()]}`
}

/**
 * THE TEMPORARY CHANGES A PROFILE ROW MUST NAME (live test, 19 Oct 2026). Profile's Injuries row read "None" while
 * "Easing off your knees until 22 Oct" ran: the row summary read only the profile's lasting injuries, and the
 * temporary change was shown only inside the sheet behind it. The row now names every active change of its kind, in
 * the same words the sheet uses. READ, NEVER WRITTEN: nothing here goes near the profile.
 */
export function activeChangeLines(
  adaptations: ActiveAdaptationLike[],
  kind: ActiveAdaptationLike['kind'],
  now: Date,
  equipmentLabel?: (tier: string) => string,
): string[] {
  return adaptations.filter(a => a.kind === kind && isAdaptationActive(a, now)).map(a => a.kind === 'equipment'
    // The row's own width: "Training with bodyweight only until 19 Sep" beside the lasting choice did not fit one line
    // at 390px; the sheet behind the row keeps the full sentence and the lasting choice.
    ? `${equipmentLabel?.(a.equipment_override ?? '') ?? (a.equipment_override ?? '').replace(/_/g, ' ')} until ${endsOn(a.expires_at)}`
    : describeActiveAdaptation(a, equipmentLabel))
}

/**
 * The line Profile and the Exercise tab both show while a temporary change is
 * running. One function, so the two screens cannot word it differently.
 */
export function describeActiveAdaptation(a: ActiveAdaptationLike, equipmentLabel?: (tier: string) => string): string {
  if (a.kind === 'injury') return `Easing off ${areaInWords(a.injury_code)} until ${endsOn(a.expires_at)}`
  const tier = a.equipment_override ?? ''
  const label = (equipmentLabel?.(tier) ?? tier.replace(/_/g, ' ')).toLowerCase()
  return `Training with ${label} until ${endsOn(a.expires_at)}`
}
