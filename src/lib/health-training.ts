// ---------------------------------------------------------------------------
// A HEALTH TICK CHANGES THE KIND OF TRAINING, NOT ONLY HOW HARD (docs/plans/plans-to-nine.md wave 1, item 1; the lead's
// CSCS decision, 25 Dec 2026). A condition under "What a doctor has said to watch", or a list the app could not read
// (healthCautionApplies), had capped the effort (RPE 8 on a set, 7 on cardio) and nothing else: a 66-year-old with a heart
// condition was given 3-5 rep maximal-strength blocks, and an inactive beginner hard rowing intervals from her first week.
//
// WHAT THE TICK DOES HERE, and it is exercise choice and dose only, never a word about the condition:
//   - no jumping, bounding, slamming or landing move on any road the app chooses on; a move of the same kind instead;
//   - no working set under six reps, and no maximal-strength or power block;
//   - hard cardio only once there is a base (easyCardioOnly, health-conditions.ts).
// BASIS: ACSM's resistance guidance for people with hypertension and heart disease is moderate loads, about 8-15 reps, no
// maximal effort and no breath-holding strain, and a 3-5 rep set at RPE 8 is still near 85% of a max; ACSM and the AHA both
// start aerobic work at light to moderate intensity and add vigorous work only after weeks of regular training. Six is
// the app's own floor for assistance lifts (periodization.ts ASSISTANCE_REP_FLOOR), now the floor for the main lift too.
//
// HIS OWN PICKS ARE ADVISED, NOT REFUSED: his 28 Nov 2026 ruling names the only hard stops, and a health tick is not one.
// The swap and add searches say the plan's existing sentence and let him choose (exercise-plan.ts
// getExerciseCompatibilityWarnings).
// ---------------------------------------------------------------------------
import { PREGNANCY_IMPACT, PREGNANCY_REP_FLOOR } from './pregnancy-rules'
import { healthCautionApplies, isPregnant } from './health-conditions'

type HealthProfile = { health_conditions?: readonly string[] | null }

/** The jumping, slamming and landing moves (the pregnancy rule's own list), a version of one included. */
export function isImpactMove(ex: { name: string; parent?: string | null }): boolean {
  return PREGNANCY_IMPACT.has(ex.name) || (!!ex.parent && PREGNANCY_IMPACT.has(ex.parent))
}

/** Is this move one the plan leaves out for this person because of the health tick? */
export function healthLeavesOut(profile: HealthProfile | null | undefined, ex: { name: string; parent?: string | null }): boolean {
  return isImpactMove(ex) && healthCautionApplies(profile)
}

/** No working set starts under this with a condition ticked, or a list not read. */
export const HEALTH_REP_FLOOR = 6

/** The lowest a working set may start for this person's health: 8 while pregnant, 6 with any other tick, else none. */
export function healthRepFloor(profile: HealthProfile | null | undefined): number {
  return isPregnant(profile) ? PREGNANCY_REP_FLOOR : healthCautionApplies(profile) ? HEALTH_REP_FLOOR : 0
}
