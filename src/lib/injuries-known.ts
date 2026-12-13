// ---------------------------------------------------------------------------
// AN INJURIES LIST NOT READ STAYS NOT KNOWN, EVEN WITH AN EASE-OFF LAID OVER IT (the lead's review of 3d32785,
// effective-constraints :89; CSCS, every item fails safe). constraintProfile lays a temporary ease-off's joint over the
// profile so the pool keeps that joint out; when the profile's own list was never read, the result used to be a plain
// array holding only the ease-off, which every "is the list known?" reader (catch-up, the calibration ramp, the cool-down)
// took as a KNOWN list with one joint on it. The mark below rides on the profile object (a symbol key: spreads keep it,
// JSON and the database never see it), and `injuriesKnown` is the one question every such reader asks.
// ---------------------------------------------------------------------------
export const INJURIES_NOT_READ: unique symbol = Symbol('injuries-not-read')

/** True only when the profile's injuries list was read: an array, and not one laid over a list that was not. */
export function injuriesKnown(profile: { injuries?: readonly string[] | null } | null | undefined): boolean {
  if (!profile || !Array.isArray(profile.injuries)) return false
  return !(profile as { [INJURIES_NOT_READ]?: boolean })[INJURIES_NOT_READ]
}
