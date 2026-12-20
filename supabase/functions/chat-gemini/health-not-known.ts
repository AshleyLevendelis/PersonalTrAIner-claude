// ---------------------------------------------------------------------------
// A HEALTH LIST THE APP COULD NOT READ (the lead's review of W3, item 8, 19 Dec 2026; CSCS, fails safe). The chat sends
// "not known" for the conditions and for pregnancy when the Profile's list did not come back (src/lib/health-conditions.ts
// HEALTH_LIST_NOT_KNOWN, the same words), never "none" and "not pregnant". The safety record says so, and the rulebook's
// line about a condition or a pregnancy covers it: hard work at 7 out of 10 at most, no all-out, sprint, jump or impact.
// ---------------------------------------------------------------------------

export const HEALTH_LIST_NOT_KNOWN = "not known";

export function healthListNotKnown(context: { health_conditions?: unknown; pregnant?: unknown } | null | undefined): boolean {
  return context?.health_conditions === HEALTH_LIST_NOT_KNOWN || context?.pregnant === HEALTH_LIST_NOT_KNOWN;
}

export const HEALTH_NOT_KNOWN_LINE = "Their health list (what a doctor has said to watch, and whether they are pregnant) is NOT KNOWN: the app could not read it just now. Until it can, be cautious: every hard effort is hard but controlled (no harder than 7 out of 10), with no all-out effort, sprint, jump or impact work. Never assume they have no condition and are not pregnant, and never advise on a condition or a pregnancy: those are for their GP or midwife.";

/**
 * THE GATES' READING OF HIS HEALTH (the lead's review of W4+W5, item 4; CSCS, fails safe). Every code gate that asks
 * "pregnant?" or "a condition?" (the fat-loss silence, the "More detail" route) asks this: a list NOT KNOWN reads as
 * pregnant and with a condition, so the cautious branch runs, never the "none" one. The red-flag sentence (offer-rules
 * redFlagSay) is deliberately NOT given this: its pregnant words send a person to a midwife, and its ordinary words
 * (999, NHS 111 or the GP) reach everyone, pregnant included, so for a list not known the ordinary words are the safe ones.
 */
export function cautiousHealth(context: { health_conditions?: unknown; pregnant?: unknown } | null | undefined): { pregnant: boolean; healthConditions: string | null } {
  if (healthListNotKnown(context)) return { pregnant: true, healthConditions: HEALTH_LIST_NOT_KNOWN };
  return { pregnant: context?.pregnant === true, healthConditions: typeof context?.health_conditions === "string" ? context.health_conditions : null };
}
