// ---------------------------------------------------------------------------
// "MORE DETAIL": A SHORT ANSWER FIRST, THE FULLER ONE WHEN HE ASKS (his ruling (B), 6 Dec 2026: "switch thinking on for
// advice but maybe not immediately, how about a short answer and a longer answer if the user asks for more detail").
//
//   - The default reply is unchanged: fast, no thinking, the short voice pass.
//   - Under an ADVICE answer (a plain reply to a question he asked, no card, no log, not a check-in, not a symptom
//     or safety turn, not ending on a question that needs his answer) the app adds a "More detail" button.
//   - The button, or a typed "more detail" / "tell me more" / "go deeper" / "explain", is answered with thinking on,
//     a bigger output cap and the voice pass relaxed to three to six short points with the why. Every check still
//     runs (the same reply checks, the medical-scope and allergen passes after it, the tool-leak and stock-phrase
//     doors). NEVER on a symptom or pain turn: those get the ordinary reply, whose safety words are never edited.
// ---------------------------------------------------------------------------
import { SYMPTOM_WORDS } from "../_shared/symptom-words.ts";
import { mustNotRewrite, asksDirectQuestion } from "./voice-pass.ts";
import { isAdviceQuestion } from "../_shared/message-evidence.ts";

/** The button's words, exactly what he would say. */
export const MORE_DETAIL_CHIP = "More detail";

/** A typed ask for the fuller version of the last answer. Whole-message only: "tell me more about creatine" is a new
 *  question and gets the ordinary reply. "Full form guide" keeps its own route (the full how-to). */
export const MORE_DETAIL_ASK = /^\s*(?:(?:can you |could you |please )?(?:give me )?(?:more detail|more details|a bit more detail|in more detail|more depth|in more depth|tell me more(?: about (?:that|it|this|those|them))?|go deeper|go into more detail|explain(?: (?:more|that|it|this|why|further|a bit more))?|elaborate(?: on (?:that|it|this))?|expand(?: on (?:that|it|this))?|the longer version|longer version|more please)(?: please)?)\s*[.!?]*\s*$/i;

export function isMoreDetailAsk(message: string, buttonTapped: boolean): boolean {
  return buttonTapped || MORE_DETAIL_ASK.test(message ?? "");
}

/** Whether this "more detail" may get the detailed route: a coach answer to expand, and no symptom, pain or safety
 *  territory in what he asked (then the ordinary reply, with its safety words untouched). */
export function detailAllowed(message: string, previousUserMessage: string | null, priorCoach: string | null): boolean {
  if (!priorCoach || !priorCoach.trim()) return false;
  const asked = previousUserMessage ?? "";
  if (SYMPTOM_WORDS.test(message) || SYMPTOM_WORDS.test(asked)) return false;
  if (mustNotRewrite(priorCoach, asked)) return false;
  return true;
}

/** The line the facts carry on a detailed turn: what to expand and the shape. */
export function detailBrief(previousUserMessage: string | null): string {
  return `THIS TURN IS "MORE DETAIL": they asked for the fuller version of your last answer${previousUserMessage ? ` to "${previousUserMessage.slice(0, 200)}"` : ""}. Build on what you already said, with the same facts and numbers, and never contradict it. Give one short lead-in line, then three to six numbered points ("1." to "6."), each one or two sentences WITH ITS WHY tied to them (their plan, their week, their targets), then stop or end on one offer. No headers, no bullets, no bold. No tool calls this turn.`;
}

const lastVisibleLine = (t: string) => t.replace(/\[(?:QUICK_REPLIES|LESSON|ACTION)[^\]]*\]/g, "").replace(/\[BREAK\]/g, "\n").split("\n").map((l) => l.trim()).filter(Boolean).pop() ?? "";
const CHIPS_RE = /\[QUICK_REPLIES:\s*(.*?)\]/i;
const EQUIVALENT_CHIP = /^(?:more detail|go deeper|the longer version|full form guide|tell me more)$/i;

/** Should the short answer carry the button? Only a plain advice answer to a question he asked, which does not end
 *  on a question waiting for his answer, and only in a turn the safety rules leave alone. */
export function wantsDetailButton(reply: string, message: string, previousUserMessage: string | null): boolean {
  if (!reply.trim()) return false;
  if (!(asksDirectQuestion(message) || isAdviceQuestion(message) || /\b(?:tips|ideas|advice|ways|help me)\b/i.test(message))) return false;
  if (SYMPTOM_WORDS.test(message) || mustNotRewrite(reply, message)) return false;
  if (MORE_DETAIL_ASK.test(message)) return false;
  if (lastVisibleLine(reply).endsWith("?")) return false;
  void previousUserMessage;
  return true;
}

/** The reply with "More detail" added to its buttons (at most four in all, and never beside one that means the same). */
export function withDetailButton(reply: string): string {
  const m = CHIPS_RE.exec(reply);
  if (!m) return `${reply.trimEnd()}\n[QUICK_REPLIES: "${MORE_DETAIL_CHIP}"]`;
  const chips = m[1].split("|").map((c) => c.trim().replace(/^"|"$/g, "")).filter(Boolean);
  if (chips.some((c) => EQUIVALENT_CHIP.test(c)) || chips.length >= 4) return reply;
  const next = [...chips, MORE_DETAIL_CHIP].map((c) => `"${c}"`).join(" | ");
  return reply.replace(CHIPS_RE, `[QUICK_REPLIES: ${next}]`);
}
