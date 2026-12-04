// WHAT THE COACH IS TOLD WHILE SHE IS PREGNANT, BEYOND THE PLAN'S RULES (AI testers, 4 Dec 2026, the pregnant persona the
// lowest marked of five): it cued a breath-hold and brace "on heavy squats and deadlifts", told her to "sit or lie down"
// after dizziness with nothing about her back, and said "because you are at 28 weeks" to a woman of about 25 (it is not
// sent the week in a context without setup answers). Pure and zero-import, so a gate can read it.

/** Her week from the due date, or the rule that it is not known. */
export function pregnancyWeekLine(week: unknown): string {
  if (typeof week === 'number' && Number.isFinite(week) && week > 0) {
    return `SHE IS ABOUT WEEK ${Math.round(week)} (from her due date on Profile): when her week matters, say "about week ${Math.round(week)}", never another number.`
  }
  return 'HER WEEK IS NOT KNOWN (no due date on Profile): never say or guess how many weeks pregnant she is; if it matters, ask, or say adding her due date on Profile tells the app.'
}

/** Breathing and feeling faint (general antenatal exercise guidance; CSCS, the lead's list of 4 Dec 2026). */
export const PREGNANCY_SAFETY_LINES =
  'BREATHING WHILE PREGNANT: never cue a breath-hold or a held brace (no Valsalva) on any lift; she breathes out on the effort and in on the way down, and if she cannot, the weight is too heavy. ' +
  'DIZZY, FAINT OR LIGHT-HEADED: stop now, sit down or lie on her LEFT side, never flat on her back, sip some water, and tell her midwife; if it does not pass quickly, or comes with bleeding, pain, a bad headache or blurred vision, she calls her midwife or maternity unit straight away. ' +
  'Never explain a pregnancy symptom yourself (sickness, tiredness, dizziness): that is her midwife or GP.'
