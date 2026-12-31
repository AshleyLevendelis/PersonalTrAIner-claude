// ---------------------------------------------------------------------------
// THE COACH ANSWERS, NOT THE APP (his report, 31 Dec 2026: "it can only give pre prepared responses rather than respond
// to whatever is asked"). A tool that cannot run is a FACT the coach is told, with its tools still on, so it either calls
// the right one or says what is possible in its own words. The app's sentence is the last resort only. Never used for
// what must be exact: pain, symptoms, a GP hold, pregnancy, an allergen.
// ---------------------------------------------------------------------------

import { askedTriage, mentionsPain, yesButBody } from "../_shared/offer-rules.ts";
import { SYMPTOM_WORDS } from "../_shared/symptom-words.ts";
import { carriesSafetyLine, touchesMedicalBand } from "./medical-scope.ts";
import { classifyConfirmationReply } from "../_shared/confirmation-reply.ts";

type Part = { text?: string; functionCall?: { name: string; args?: Record<string, unknown> } };

const FOOD_WORDS = /\b(?:meals?|breakfasts?|lunch(?:es)?|dinners?|snacks?|food|eat|eating|ate|dish(?:es)?|cook\w*|recipe|supper|tea|brunch|chicken|beef|salmon|fish|rice|pasta|salad|soup|curry|eggs?|oats|yogh?urt|protein|calories)\b/i;
/** The tools that only ever move or trade MEALS between days or places: the two mixed up with a session. */
const MEAL_PLACE_TOOLS = new Set(["propose_meal_day_move", "propose_meal_move", "propose_meal_rebalance"]);

/** A meal tool on words with no food in them, in this message or the exchange it answers: why it is wrong, or null. */
export function wrongFamily(tool: string, message: string, before: string): string | null {
  if (!MEAL_PLACE_TOOLS.has(tool) || FOOD_WORDS.test(message)) return null;
  // A short answer ("yes, swap them") is about whatever the coach last asked.
  if (FOOD_WORDS.test(before) && !/\b(?:session|workout|training)\b/i.test(before)) return null;
  return "that tool only trades MEALS and they named no food: they mean a training SESSION. Sessions change day with propose_session_move (from_date is the day it is on, to_date the day they want it)";
}

/** A tool name that does not exist but plainly means one that does. */
export function realToolName(name: string, declared: ReadonlySet<string>): string {
  if (declared.has(name)) return name;
  if (/session|workout/.test(name) && /move|swap|day/.test(name)) return "propose_session_move";
  return name;
}

/**
 * PAIN, A SYMPTOM OR A HEALTH MATTER anywhere in the last few turns: then nothing here runs, and the coach's own answer
 * stands under the safety passes. Asked of the readers those passes use.
 */
export function healthInExchange(turns: readonly { role?: string; content?: unknown }[]): boolean {
  return turns.some(t => {
    const text = typeof t?.content === "string" ? t.content : "";
    return t?.role === "assistant" ? askedTriage(text) || carriesSafetyLine(text)
      : SYMPTOM_WORDS.test(text) || mentionsPain(text) || yesButBody(text) || touchesMedicalBand({ message: text });
  });
}

const OFFER_Q = /\b(?:want me to|want to|shall (?:i|we)|should (?:i|we)|would you like|do you want|happy for me to|fancy)\b[^?\n]{0,220}\?/gi;

const spoken = (t: string) => (t ?? "").replace(/\[(?:QUICK_REPLIES|ACTION|LESSON):?[^\]]*\]/g, " ").replace(/^\[said[^\]]*\]\s*/i, "");

/**
 * The offer his "yes" answers, or null. The WHOLE message has to be a yes, or a yes that only restates the offer: the
 * phone's own reader (confirmation-reply.ts). "Yes and my chest feels tight" or "ok not now" is the coach's to answer.
 */
export function offerHeAccepts(message: string, priorCoach: string | null): string | null {
  // The phone stamps an offer already answered (OUTCOME_STAMP): a second yes to it accepts nothing.
  if (!priorCoach || priorCoach.includes("[CLOSED:") || classifyConfirmationReply(message ?? "", spoken(priorCoach)) !== "confirm") return null;
  const all = spoken(priorCoach).match(OFFER_Q);
  return all ? all[all.length - 1].trim() : null;
}

export const yesFact = (offer: string): string =>
  `HE IS SAYING YES to your last offer: "${offer}" That yes is the go-ahead: call the tool that does exactly that, now, with the days and names from this conversation. Never ask it again. If no tool can do it, say so plainly and offer what one can.`;

/** A second yes to an offer already applied (31 Dec 2026, live: it was read as "swap them back"): nothing is left to do. */
export const alreadyDoneFact = (message: string, priorCoach: string | null): string | null =>
  priorCoach?.includes("[CLOSED: they tapped Apply") && classifyConfirmationReply(message ?? "") === "confirm"
    ? "WHAT THEY SAID YES TO IS ALREADY DONE. Call no tool and change nothing more: one short line, that it's done and what's next." : null;

/** He asked for something to be done, rather than asking about it. */
export function asksForAChange(message: string): boolean {
  const m = (message ?? "").trim();
  if (/^(?:why|what|whats|how|when|who|is|are|does|did|should|do i|am)\b/i.test(m)) return false;
  return /\b(?:move|swap|switch|change|chnge|put|do|train|add|remove|take|cut|shorten|bring|push|skip|replace|make|drop|reschedule|shift|instead|rather|give|rebuild)\b/i.test(m);
}

/** The coach offered or promised a change in words, on a turn that called nothing. */
export function offersInWords(text: string): boolean {
  const t = spoken(text);
  return new RegExp(OFFER_Q.source, "i").test(t) || /\b(?:i can|i could|i'll|i will|we can|let me|let's)\s+(?:\w+\s+){0,3}(?:move|swap|switch|put|bring|change|shift|add|take|drop|cut|make|set|do)\b/i.test(t);
}

export const DO_IT_NUDGE =
  "(System: they asked for this, and your words put nothing on their screen. If one of your tools does what they asked, call it NOW with the days and names from this conversation; the app shows it with Apply and Undo, so it needs no permission first and any advice fits in one line beside it: they decide. If you truly need one fact before you can, ask only that. If no tool can do it, say so plainly and say what you can do instead. Never offer what no tool does.)";

export const refusedNudge = (why: string): string =>
  `(System: that did not go on their screen. The app says: ${why} Nothing has changed. Now answer what THEY asked: if another tool, or this one with other values, does it, call it. Otherwise tell them in your own words, in one to three short lines, what is in the way and the real choices. Never repeat the app's sentence, never talk about tools, and never say anything was changed.)`;

/** The transcript turns that tell the coach its tool did not run. */
export function refusedTurns(tool: string, args: unknown, why: string): unknown[] {
  return [
    { role: "model", parts: [{ functionCall: { name: tool, args: args && typeof args === "object" ? args : {} } }] },
    { role: "user", parts: [{ functionResponse: { name: tool, response: { status: "not_offered", why } } }] },
    { role: "user", parts: [{ text: refusedNudge(why) }] },
  ];
}

/** What the phone sends back when the tool could not run there: read defensively, a short plain fact or nothing. */
export function readToolRefused(raw: unknown, declared: ReadonlySet<string>): { tool: string; args: Record<string, unknown>; why: string } | null {
  if (!raw || typeof raw !== "object") return null;
  const r = raw as { tool?: unknown; args?: unknown; why?: unknown };
  if (typeof r.tool !== "string" || !declared.has(r.tool) || typeof r.why !== "string" || !r.why.trim()) return null;
  return { tool: r.tool, args: r.args && typeof r.args === "object" ? r.args as Record<string, unknown> : {}, why: r.why.replace(/\s+/g, " ").trim().slice(0, 700) };
}

/** The reply without the sentences a check objects to; its buttons go when the question they answer has gone. */
export function withoutSentences(text: string, offending: (t: string) => string | null): string {
  let out = text;
  for (let i = 0; i < 6; i++) {
    const bad = offending(out);
    if (!bad || !out.includes(bad)) { if (bad) return ""; break; }
    out = out.replace(bad, "");
  }
  if (out !== text && !spoken(out).includes("?")) out = out.replace(/\[QUICK_REPLIES:[^\]]*\]/g, "");
  out = out.replace(/[ \t]+\n/g, "\n").replace(/\n{3,}/g, "\n\n").trim();
  return spoken(out).trim().length >= 20 ? out : "";
}

export const ANSWER_AGAIN_NUDGE = (question: string): string =>
  `(System: they are still waiting. Their message was: "${question.slice(0, 300)}" Answer exactly that, in one to three short lines in your own voice. Say what is true now; promise nothing for a later week.)`;

export const callOf = (parts: Part[]) => parts.find(p => p.functionCall)?.functionCall ?? null;
