// ---------------------------------------------------------------------------
// WHICH DUMBBELLS ARE ON THE RACK (2 Jan 2027, the lead's CSCS decision; docs/plans/session-blueprints/weights-8.md). A commercial gym's fixed
// dumbbells go up a kilo at a time to 10 kg and two after that, and so do the plates of a home gym's adjustable pair (3 Jan 2027); a pair or two with no bench is counted in twos. 6 kg to 8 is a third more weight, 6
// to 7 a sixth, and eight weeks of 20-rep sets at 6 kg came from there being nothing between them.
//
// ONE ANSWER FOR EVERY READER: the price, the rounding, the next set, the chips, the weeks ahead and the watch all ask load-prescription.ts, which
// asks here. The rack is the person's, and there is one person on a phone, so it is set once for them (setDumbbellRack) rather than handed
// through a hundred functions where one forgotten argument is two different weights on one screen. Building or editing a plan sets it to the person the plan
// is for, because the work goes on after a rebuild's first pass; every draw of the app and of the Exercise tab sets it back to the profile as saved. One
// price or one next set is worked out on the rack of the person it is asked for (onRackOf). Not set, or a kit not known: twos, as before.
// ---------------------------------------------------------------------------
import { equipmentTierFor } from './kit-list'
import type { UserProfile } from './types'

/** Up to here a gym's dumbbells, and a home gym's adjustable ones, go up in ones. */
const FINE_UP_TO_KG = 10
type Kit = Pick<UserProfile, 'equipment_access' | 'kit_statements'>

let finely = false
const hasFineRack = (profile: Kit): boolean => equipmentTierFor(profile) === 'full_gym' || equipmentTierFor(profile) === 'home_gym'

/** Whose dumbbells these are. A profile not read yet changes nothing. */
export function setDumbbellRack(profile: Kit | null | undefined): void {
  if (profile) finely = hasFineRack(profile)
}

/** Worked out on this person's rack, and the phone's own put back after. Only for work that finishes before it returns. */
export function onRackOf<T>(profile: Kit | null | undefined, work: () => T): T {
  if (!profile) return work()
  const was = finely
  finely = hasFineRack(profile)
  try { return work() } finally { finely = was }
}

/** The next dumbbell from `kg`, up or down: 1 kg or 2. */
export const dumbbellStepKg = (kg: number | undefined, down = false): number =>
  finely && kg != null && (down ? kg <= FINE_UP_TO_KG : kg < FINE_UP_TO_KG) ? 1 : 2

/** The dumbbell nearest to a weight, or the one under it. */
export function onTheRackKg(kg: number, round: (n: number) => number): number {
  return finely && kg < FINE_UP_TO_KG ? round(kg) : round(kg / 2) * 2
}
