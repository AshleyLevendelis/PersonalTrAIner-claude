// ---------------------------------------------------------------------------
// NO GYM TODAY REACHES THE NO-KIT WORKOUT (his live report, 18 Dec 2026, rated 2/10). He typed "I can't make it to the
// gym today. Can you give me a 30min home workout" and the coach called propose_session_kind_today, whose card builds
// a session from his usual gym kit and length: barbell squats at 82.5 kg, "About 39 minutes". The right tool was
// propose_own_workout with design 'no_kit', which the app designs from today's session, his level and the minutes he
// has (no-kit-session.ts).
//
// So the ROUTE is read from HIS words here, the way undo-route.ts reads a take-back: when his message says he has no
// gym (offer-rules.ts noGymForKindCard, main's reader, the kind card only (H7): home, a hotel, travelling, no gym, can't get to the gym, no equipment, no kit) and the
// model reached for the kind card, the call becomes the no-kit workout, saved on today (the card then asks "Instead of
// today's <session>" or "As well as it"; a day he named, "tomorrow", is read from his words by the app), with the
// minutes HE said, never the model's; its text, written for the other card, goes too. Anything else is left alone. offer-rules.ts holds the same line as the backstop
// on both sides ('nogym').
//
// Read by test:home-workout.
// ---------------------------------------------------------------------------
import { designAskWorkout, noGymWorkout } from "../_shared/offer-rules.ts";

type Part = { text?: string; functionCall?: { name: string; args?: Record<string, unknown> } } & Record<string, unknown>

export function routeNoGym(parts: readonly Part[], message: string | null | undefined, today: string | null | undefined): { parts: Part[]; rerouted: string | null } {
  const out = parts.map(p => ({ ...p }));
  const call = out.find(p => p.functionCall)?.functionCall;
  const to = call ? noGymWorkout(call.name, message, today) : null;
  if (!call || !to) return { parts: out, rerouted: null };
  // The model's own words were about the card it chose (a bodybuilding session), so they go with it: the card speaks.
  return { parts: [{ functionCall: { name: to.tool, args: to.args } }], rerouted: `${call.name}->${to.tool}` };
}

// A DESIGN HE ASKED FOR GETS THE CARD EVEN WHEN THE COACH ANSWERED IN WORDS (his live report, 20 Dec 2026: "Can you give
// me a quick 15min circuit for today?" was answered "What do you want in it? Name the exercises", then with dumbbells he
// did not have). When the model calls NO tool and his words ask the app to design (offer-rules.ts designAskWorkout: a
// circuit or intervals asked for, no gym today or kit-only; never when he names the moves, describes pain, or is weighing
// it up), the turn becomes the propose_own_workout call the tool would have made, so it runs the same road (the server's
// checkpoint, the courier, the app's designer and card). The model's words go: they asked him to do the app's job.
export function routeDesignAsk(parts: readonly Part[], message: string | null | undefined, today: string | null | undefined): { parts: Part[]; rerouted: string | null } {
  const out = parts.map(p => ({ ...p }));
  if (out.some(p => p.functionCall)) return { parts: out, rerouted: null };
  const to = designAskWorkout(message, today);
  if (!to) return { parts: out, rerouted: null };
  return { parts: [{ functionCall: { name: to.tool, args: to.args } }], rerouted: `text->${to.tool}` };
}
