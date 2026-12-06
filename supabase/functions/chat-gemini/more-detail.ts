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
import { touchesMedicalBand, carriesSafetyLine } from "./medical-scope.ts";

/** What the profile says that the medical band reads: the Pregnant tick and the conditions ticked. */
export type BandProfile = { pregnant?: boolean; healthConditions?: string | null };

/** The button's words, exactly what he would say. */
export const MORE_DETAIL_CHIP = "More detail";

/** A typed ask for the fuller version of the last answer. Whole-message only: "tell me more about creatine" is a new
 *  question and gets the ordinary reply. "Full form guide" keeps its own route (the full how-to). */
export const MORE_DETAIL_ASK = /^\s*(?:(?:can you |could you |please )?(?:give me )?(?:more detail|more details|a bit more detail|in more detail|more depth|in more depth|tell me more(?: about (?:that|it|this|those|them))?|go deeper|go into more detail|explain(?: (?:more|that|it|this|why|further|a bit more))?|elaborate(?: on (?:that|it|this))?|expand(?: on (?:that|it|this))?|the longer version|longer version|more please)(?: please)?)\s*[.!?]*\s*$/i;

export function isMoreDetailAsk(message: string, buttonTapped: boolean): boolean {
  return buttonTapped || MORE_DETAIL_ASK.test(message ?? "");
}

/** THE QUESTION EVERY CHECK READS (the lead's safety review, 6 Dec 2026). On a "more detail" turn his message is the
 *  button's words, so a check keyed on it ("is this a symptom? pregnant? a condition?") reads "More detail" and sees
 *  nothing. Every message-keyed check reads this instead: his question before plus the ask, so the expanded question
 *  is what is judged. Any other turn: his message as it is. */
export function checkMessage(message: string, previousUserMessage: string | null, buttonTapped = false): string {
  const m = typeof message === "string" ? message : "";
  return isMoreDetailAsk(m, buttonTapped) && previousUserMessage && previousUserMessage.trim() ? `${previousUserMessage.trim()} ${m}` : m;
}

/** The same question, read off the request the client sent (for the passes outside the handler). */
export function checkMessageOf(request: unknown): string {
  const r = (request && typeof request === "object" ? request : {}) as { message?: unknown; history?: unknown; detail?: unknown };
  const message = typeof r.message === "string" ? r.message : "";
  return checkMessage(message, previousUserOf(r.history), r.detail === true);
}

/** His turn before this one in the history the client sent (the current message is not in it). */
export function previousUserOf(history: unknown): string | null {
  if (!Array.isArray(history)) return null;
  const t = [...history].reverse().find((h: { role?: unknown; content?: unknown }) => h?.role === "user" && typeof h.content === "string");
  return (t?.content as string | undefined) ?? null;
}

/** Whether this "more detail" may get the detailed route: a coach answer to expand, the question being expanded
 *  outside the medical band (symptoms, pain, pregnancy, surgery, a condition, supplements, a clearance; one
 *  definition, medical-scope.ts), and no safety line in the answer it would expand. Otherwise the ordinary reply,
 *  whose safety words are never edited. */
export function detailAllowed(message: string, previousUserMessage: string | null, priorCoach: string | null, profile: BandProfile = {}): boolean {
  if (!priorCoach || !priorCoach.trim()) return false;
  const asked = checkMessage(message, previousUserMessage, true);
  if (SYMPTOM_WORDS.test(asked)) return false;
  if (touchesMedicalBand({ message: asked, pregnant: profile.pregnant === true, healthConditions: profile.healthConditions ?? null })) return false;
  if (carriesSafetyLine(priorCoach)) return false;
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
 *  on a question waiting for his answer, outside the medical band, and with no safety line in it. Decided on the
 *  reply he will SEE, after every outer guard (finishDetailButton). */
export function wantsDetailButton(reply: string, message: string, profile: BandProfile = {}): boolean {
  if (!reply.trim()) return false;
  if (MORE_DETAIL_ASK.test(message)) return false;
  if (!(asksDirectQuestion(message) || isAdviceQuestion(message) || /\b(?:tips|ideas|advice|ways|help me)\b/i.test(message))) return false;
  if (SYMPTOM_WORDS.test(message) || mustNotRewrite(reply, message)) return false;
  if (touchesMedicalBand({ message, pregnant: profile.pregnant === true, healthConditions: profile.healthConditions ?? null })) return false;
  if (carriesSafetyLine(reply)) return false;
  if (lastVisibleLine(reply).endsWith("?")) return false;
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

/** The flag the handler sets on a reply that may carry the button; it never leaves the server. */
export const DETAIL_CANDIDATE = "detail_candidate";

/**
 * THE BUTTON IS DECIDED LAST (the lead's safety review, 6 Dec 2026): after the medical-scope, past-lifts and photo
 * passes, on the reply he will actually see. `before` is the reply as it left the handler's reply door; if any pass
 * after it changed a word, there is no button. The candidate flag is always removed.
 */
export async function finishDetailButton(res: Response, before: string | null, request: unknown): Promise<Response> {
  const body = await res.clone().json().catch(() => null) as Record<string, unknown> | null;
  if (!body || !(DETAIL_CANDIDATE in body)) return res;
  const { [DETAIL_CANDIDATE]: candidate, ...rest } = body;
  const r = (request && typeof request === "object" ? request : {}) as { message?: unknown; context?: { pregnant?: unknown; health_conditions?: unknown } };
  const reply = typeof rest.reply === "string" ? rest.reply : "";
  const message = typeof r.message === "string" ? r.message : "";
  const profile = { pregnant: r.context?.pregnant === true, healthConditions: typeof r.context?.health_conditions === "string" ? r.context.health_conditions : null };
  const offer = candidate === true && before !== null && reply === before && wantsDetailButton(reply, message, profile);
  const out = offer ? { ...rest, reply: withDetailButton(reply), detail_offered: true } : rest;
  return new Response(JSON.stringify(out), { status: res.status, headers: res.headers });
}

/** The reply text of a response (null when it has none). */
export async function replyOf(res: Response): Promise<string | null> {
  const body = await res.clone().json().catch(() => null) as { reply?: unknown } | null;
  return body && typeof body.reply === "string" ? body.reply : null;
}
