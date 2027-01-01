// WHAT THE SHORT COACH DOES DIFFERENTLY ROUND THE MODEL (docs/plans/slim-coach.md). Everything here is behind COACH_SHORT.
import { withoutSentences } from "./hand-back.ts";
import { answerProblem } from "./answer-first.ts";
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

/** The coach's own line above a card: kept only when it claims nothing, asks nothing and carries no figure of the card's. */
export async function lineBesideCard(res: Response, own: string): Promise<Response> {
  const body = await res.clone().json().catch(() => null) as { reply?: unknown; proposal?: unknown } | null;
  if (!body?.proposal || (typeof body.reply === "string" && body.reply.trim())) return res;
  const line = sentencesOf(own.replace(/\[[A-Z_]+[^\]]*\]/g, " ")).filter(x => answerProblem(x) === null).slice(0, 2).join(" ");
  return line && !answerProblem(line) ? new Response(JSON.stringify({ ...body, reply: line, answer_first: true }), { status: res.status, headers: res.headers }) : res;
}
