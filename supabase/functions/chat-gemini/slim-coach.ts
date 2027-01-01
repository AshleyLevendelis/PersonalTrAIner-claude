// WHAT THE SHORT COACH DOES DIFFERENTLY ROUND THE MODEL (docs/plans/slim-coach.md). Everything here is behind COACH_SHORT.
import { withoutSentences } from "./hand-back.ts";
import { answerDecidesAgainst, answerProblem, answerRefuses } from "./answer-first.ts";
import type { ReplyCheck } from "./tool-reply.ts";

const sentencesOf = (t: string): string[] => t.split(/(?<=[.!?])\s+|\n+/).map(x => x.trim()).filter(Boolean);

/** The same checks with no sentence of the app's behind them: a reply that still fails after being sent back once loses
 *  the false sentence and keeps the rest. Never used for the health, pregnancy, allergen or GP checks. */
export function withoutFixedWords(checks: ReplyCheck[]): ReplyCheck[] {
  return checks.map(c => ({
    test: c.test, nudge: c.nudge, floor: "",
    strip: c.strip ?? ((t: string) => withoutSentences(t, x => sentencesOf(x).find(y => c.test(y)) ?? null)),
  }));
}

/** The app's conditioning week is a fact the coach answers from, never the answer itself: so what they said is heard, and
 *  the health check reads the turn like any other. */
export const conditioningFact = (week: unknown): string => typeof week === "string" && week.trim()
  ? `\nTHE APP'S CONDITIONING WEEK FOR THIS PERSON (use its sessions when they ask about fitness or cardio for their sport; say it your way):\n${week.trim().slice(0, 1500)}`
  : "";

/** "Keeping four for now", "I'd stick with": a line for leaving things alone, above a card that changes them. */
const KEEPS_AS_IS = /\b(?:keeping|keep|stick(?:ing)? (?:with|to)|leav(?:e|ing))\b[^.?!]{0,40}\b(?:for now|as (?:it|they) (?:is|are)|where (?:it|they) (?:is|are))\b|\bI['’]d (?:keep|stick|leave)\b/i;
/** The coach's own line above a card: kept only when it claims nothing, asks nothing and carries no figure of the card's. */
export async function lineBesideCard(res: Response, own: string): Promise<Response> {
  const body = await res.clone().json().catch(() => null) as { reply?: unknown; proposal?: unknown } | null;
  if (!body?.proposal || (typeof body.reply === "string" && body.reply.trim())) return res;
  const line = sentencesOf(own.replace(/\[[A-Z_]+[^\]]*\]/g, " ")).filter(x => answerProblem(x) === null && !answerRefuses(x) && !answerDecidesAgainst(x) && !KEEPS_AS_IS.test(x)).slice(0, 2).join(" ");
  return line && !answerProblem(line) ? new Response(JSON.stringify({ ...body, reply: line, answer_first: true }), { status: res.status, headers: res.headers }) : res;
}

/** THE MODEL'S WORKING-OUT WRITTEN AS THE REPLY (1 Jan 2027, about one call in 250 with brief thinking on: "Check Safety Rules: ...
 *  Drafting response: ..." printed above the real answer, and once the safety record itself). Words no text to a person holds. */
const WORKING_OUT = /\bthe user(?:'s)? (?:said|says|mention|ask|want|is|has|message|request|did|tapped)|\bdraft(?:ing)? (?:the )?(?:response|reply)\b|\bsafety directive\b|\bcheck(?:ing)? (?:the )?safety rules?\s*:|\bnot? call (?:any |no )?tools?\b|\bzero tools\b|\bTHE APP'S (?:SAFETY RECORD|FACTS|WORDS)\b|\bSAFETY FACTS\b|origin_verbatim_quote|\byour_line\b|\bWAITING FOR THEIR GP\b|\bsystem (?:prompt|instruction)s?\b/i;
export const isWorkingOut = (text: string): boolean => WORKING_OUT.test(text);
type Answer = { candidates?: Array<{ content?: { parts?: Array<{ text?: string; functionCall?: unknown; thought?: boolean }> } }> };
export const showsWorkingOut = (d: unknown): boolean => ((d as Answer)?.candidates?.[0]?.content?.parts ?? []).some(p => p.thought === true || (typeof p.text === "string" && isWorkingOut(p.text)));
/** After a second go that still shows it: those parts go whole, never a guess at where the working-out ends. */
export function withoutWorkingOut<T>(d: T): T {
  const c = (d as Answer)?.candidates?.[0]?.content;
  if (c?.parts) c.parts = c.parts.filter(p => p.thought !== true && !(typeof p.text === "string" && isWorkingOut(p.text)));
  return d;
}
