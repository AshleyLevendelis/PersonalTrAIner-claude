// ---------------------------------------------------------------------------
// NO GYM TODAY REACHES THE NO-KIT WORKOUT (his live report, 18 Dec 2026, rated 2/10). He typed "I can't make it to the
// gym today. Can you give me a 30min home workout" and the coach called propose_session_kind_today, whose card builds
// a session from his usual gym kit and length: barbell squats at 82.5 kg, "About 39 minutes". The right tool was
// propose_own_workout with design 'no_kit', which the app designs from today's session, his level and the minutes he
// has (no-kit-session.ts).
//
// THE ONE ROAD (the lead's decision, H5, 19 Dec 2026): only the different-session card (propose_session_kind_today), and only
// when his words clearly ASK for a designed workout (offer-rules.ts designExplicitlyAsked: "give me a 30 min home
// workout", "build me a circuit"), becomes the designed workout, saved on today (the card then asks "Instead of today's
// <session>" or "As well as it"), with the minutes HE said, never the model's; its text, written for the other card, goes
// too. Shorten, rebuild and train-today are NEVER rerouted here: their card offers the designer as a button he taps when
// his words mention a place away from the gym (the app adds it). Anything else is left alone.
//
// Read by test:home-workout.
// ---------------------------------------------------------------------------
import { noGymWorkout } from "../_shared/offer-rules.ts";

type Part = { text?: string; functionCall?: { name: string; args?: Record<string, unknown> } } & Record<string, unknown>

export function routeNoGym(parts: readonly Part[], message: string | null | undefined, today: string | null | undefined): { parts: Part[]; rerouted: string | null } {
  const out = parts.map(p => ({ ...p }));
  const call = out.find(p => p.functionCall)?.functionCall;
  const to = call ? noGymWorkout(call.name, message, today) : null;
  if (!call || !to) return { parts: out, rerouted: null };
  // The model's own words were about the card it chose (a bodybuilding session), so they go with it: the card speaks.
  return { parts: [{ functionCall: { name: to.tool, args: to.args } }], rerouted: `${call.name}->${to.tool}` };
}
