// ---------------------------------------------------------------------------
// WHEN THE FAT-LOSS STALL TREE STAYS SILENT ON A TURN (11 Dec 2026; src/lib/fat-loss-trend.ts is the tree).
//
// The app's trend reading and its calorie offer are NOT for a turn about his health or about eating very little: on
// such a turn the coach is not given the reading (no number to quote) and its fat-loss card is refused. This adds no
// words of its own to that band (Ashley's): the coach answers under the rules it already has for health and eating.
//
// It reuses the readers the coach already has: the medical band (medical-scope.ts, which also gates "More detail") and
// the voice pass's protected words (disordered eating, starving, "900 calories a day"). EATING_LITTLE adds the plain
// ways of saying it those two do not read ("I've barely been eating"), and only ever SILENCES: it writes nothing.
//
// Zero imports beyond those two, so a tsx gate can call it.
// ---------------------------------------------------------------------------
import { touchesMedicalBand } from "./medical-scope.ts";
import { mustNotRewrite } from "./voice-pass.ts";

const EATING_LITTLE = /\b(?:barely (?:been )?eat\w*|hardly (?:been )?eat\w*|not (?:been )?eating(?: much| enough)?|eat(?:ing)? (?:so |very |really )?little|under-?eat\w*|starv\w*|purg\w*|binge\w*|make myself sick|throw(?:ing)? (?:it )?up after|burn (?:it|that|them) off|earn (?:my|the|it) food|(?:missed|lost) my periods?|my periods? (?:has |have )?stopped|red-?s)\b/i;

/** The coach's own floor when its fat-loss card is refused on such a turn: nothing changed, no number, no advice. */
export const FAT_LOSS_SILENT_FLOOR = "I've left your targets exactly as they are.";

/** True when this turn is in the medical or eating-very-little band: no trend reading, no fat-loss card. */
export function fatLossSilenced(message: unknown, ctx: { pregnant?: boolean; healthConditions?: string | null } = {}): boolean {
  const m = typeof message === "string" ? message : "";
  if (!m.trim()) return false;
  // Pregnant: never a fat-loss offer (the app gives no reading either: the target is maintenance).
  if (ctx.pregnant === true) return true;
  // The voice pass protects any "N calories a day"; an ordinary intake of 1,500 or more ("2,200 calories a day, why am
  // I stuck?") is a stall question, not eating very little, so it is taken out before that reader looks. Under 1,500
  // ("about 1,000 calories a day") stays in, and silences.
  const asked = m.replace(/\b(\d{1,2}),?(\d{3})\s*(?:k?cals?|calories)(?:\s+a\s+day)?/gi, (all, th: string, rest: string) => (Number(th + rest) >= 1500 ? "" : all));
  return mustNotRewrite("", asked) || EATING_LITTLE.test(m) || touchesMedicalBand({ message: m, pregnant: ctx.pregnant === true, healthConditions: ctx.healthConditions ?? null });
}

/**
 * THE SILENCE OUTLASTS THE TURN (the review of 11 Dec 2026, the lead's CSCS ruling): a turn silenced here starts 48
 * hours of quiet on BOTH surfaces, so the very next message cannot bring the numbers back. The server marks the reply
 * (`fatLossQuiet: true`); the phone keeps the 48 hours (src/lib/fat-loss-quiet.ts) and sends `fat_loss_quiet` with every
 * turn while it runs, which silences the reading and the card here too. Only a turn's OWN words start it, so a quiet turn
 * never extends itself.
 */
export function fatLossQuietOn(context: unknown): boolean {
  return (context as { fat_loss_quiet?: unknown } | null)?.fat_loss_quiet === true;
}

/** The reply's body with the quiet mark added when this turn's own words are in the band; otherwise unchanged. */
export function markFatLossQuiet<T extends Record<string, unknown>>(body: T, message: unknown, ctx: { pregnant?: boolean; healthConditions?: string | null }): T & { fatLossQuiet?: true } {
  return fatLossSilenced(message, ctx) ? { ...body, fatLossQuiet: true } : body;
}
