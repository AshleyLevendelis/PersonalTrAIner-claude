// A QUESTION GETS AN ANSWER, THEN THE OFFER — his ruling 16 Nov 2026, "Answer, then offer".
//
// His report: "it doesn't seem to understand the difference between me asking a question and a request." Measured:
// of the coach's change tools only four ask whether he asked or told, and every turn carrying an offer drops the
// coach's own words (D1: the client's copy is the only copy, so a model sentence can never claim a change that has
// not happened). So "should I swap squats for leg press?" came back as "I can swap ..." with Apply, and no answer.
//
// Now, on a turn where HE ASKED and the coach reached for an offer, a second short call (tools off) writes the answer:
// yes or no and the main reason, in a line or two. It goes above the app's own offer. The answer is checked before it
// is used and dropped (the old turn, offer only) when it fails: it may not say anything was done, may carry no number
// (the numbers are the card's, and two sources is how they come to disagree), may not ask a question (the offer IS
// the question), and must be short. An instruction ("swap it", "can you swap it?") still goes straight to the offer.

import { detectPlanClaim } from "../_shared/plan-claim.ts";

/** Polite requests are phrased as questions and are still requests. */
const POLITE_REQUEST = /^\s*(?:(?:can|could|will|would)\s+you\b|(?:would|do)\s+you\s+mind\b|please\b)|\bplease\b/i;
/** "Can't tomorrow", "can't today, working late" TELL the coach something; "can't I move it?" asks. */
const CANT_STATED = /^\s*can(?:'|’)?t\b(?!\s+(?:i|we|you|it|this|that|he|she|they)\b)/i;
const QUESTION_LEAD = /^\s*(?:what|why|how|when|where|which|who|should|shall|can|could|would|will|is|are|am|do|does|did|was|were|has|have|any)\b/i;

/** Did he ASK something (a question to answer), rather than tell the coach to do something? */
export function askedAQuestion(message: string): boolean {
  const text = (message ?? "").trim();
  if (!text) return false;
  // Judged on the last sentence: "I've got a sore knee. Should I skip squats?" is a question.
  const sentences = text.split(/(?<=[.!?])\s+/).filter(Boolean);
  const last = sentences.pop() ?? text;
  if (POLITE_REQUEST.test(last)) return false;
  if (last.endsWith("?") || (QUESTION_LEAD.test(last) && !CANT_STATED.test(last))) return true;
  // A QUESTION WITH A SHORT REMARK AFTER IT (AI testers, 4 Dec 2026: "should I add another set to the last exercise I
  // did? felt easy" went to the card with no answer): still a question, unless the remark is itself a request.
  // ...and a POLITE REQUEST with a remark after it is still a request (the lead's review, 5 Dec 2026: "can you swap my
  // squats? thanks" and "Could you move it to Friday? I'm busy" had become questions with an answer above the card).
  const prev = sentences.pop();
  if (!prev || !prev.trim().endsWith("?") || POLITE_REQUEST.test(prev)) return false;
  return last.trim().split(/\s+/).length <= 6 && !/^\s*(?:do|add|swap|change|make|put|give|set|move|log)\b/i.test(last);
}

export const ANSWER_FIRST_NUDGE =
  "He ASKED a question; he did not ask you to do anything yet. Nothing has been changed. Answer his question in one " +
  "or two short sentences, the way a coach would text it: yes or no (or which), and the main reason, from what you " +
  "know about him and his plan. FIRST read both ways: what he did over the last two days and today (the plan's done " +
  "marks and his logs), and his plan for the next two days. If the change would pile onto tired legs or cost an " +
  "upcoming session (a long or hard run the night before heavy legs, or the day after them, say), say so by name, and " +
  "the better option. Do not say you have done, changed, added or swapped anything. Do not write calories, grams, " +
  "weights, sets or reps: the offer's numbers are the app's. Do not ask a question and do not offer to do it: the app " +
  "shows him an offer with Apply and Not now right under your answer.";

// FIRST PERSON ONLY (AI testers, 4 Dec 2026): bare "done" and "moved" also dropped plain coaching ("the bar moved fast",
// "you've done every set"), so the answers vanished and the card came alone. "It's done", "Done -" and "your session has
// been moved" are still refused by detectPlanClaim below.
const DID_SOMETHING = /\b(?:i'?ve|i have|i'?ll|i will|i'?m going to|we'?ve|we have)\b|^\s*(?:done|all done|all set|sorted)\b|\bi (?:just |already )?(?:swapped|switched|replaced|added|moved|shifted|changed|removed|dropped|rescheduled|marked|cancell?ed|pushed|logged|updated|booked|scheduled|deleted)\b/i;
// A CLAIM WITH NO SUBJECT (the lead's reviews, 5 Dec 2026): "Swapped squats for goblet squats.", "Moved Thursday's
// session to Friday." and "Good call, swapped it" say a change was made, with no "I" for the line above to catch. A
// claim is a past-tense change verb OPENING a sentence, line, bullet, bold or quote (or after a yes / good call), that
// acts on HIS thing within a few words: your, the, his, it, them, today's, a day, a meal, a session; or a swap "for" or
// "with" something. Advice is not a claim: "Logged sets look good", "Moved well last week", "Added weight only when all
// reps are clean", "Dropped sets are fine in a deload". And "Set your alarm earlier" is an instruction: "set" counts
// only as "I set" / "I've set" (the line above) or after "done".
const CLAIM_START = String.raw`(?:^|[.!?;:—–]\s*|\n\s*|\b(?:yes|yep|sure(?: thing)?|ok(?:ay)?|alright|right|great(?: call)?|absolutely|done|good call|nice|perfect|got it)[,!.:—–-]?\s+)(?:[-*•]\s+|\*\*|["'“‘(])*`
const HIS_THING = String.raw`(?:your|the|his|her|their|it|them|that|those|these|this|today(?:'?s)?|tomorrow(?:'?s)?|(?:mon|tues|wednes|thurs|fri|satur|sun)day'?s?|breakfast|lunch|dinner|snacks?|sessions?|workouts?|plan)\b`
const SUBJECTLESS_CLAIM = new RegExp(String.raw`${CLAIM_START}(?:(?:swapped|switched|changed|moved|shifted|pushed|added|removed|dropped|replaced|logged|updated|booked|scheduled|rescheduled|marked|cancell?ed|deleted|reduced|increased|lowered|raised|lightened|shortened|rebuilt|paused|saved)(?:\*\*)?\s+(?:[\w'-]+\s+){0,3}?${HIS_THING}|(?:swapped|switched|replaced)\s+[\w' -]{1,40}?\s+(?:for|with)\s+\w)`, 'im')
const DONE_SET = /\bdone[,:.!-]?\s+set\b/i

/** Why an answer may not be used, or null when it may. */
export function answerProblem(text: string): string | null {
  const t = (text ?? "").trim();
  if (!t) return "empty";
  if (t.length > 320) return "too long";
  // The offer's own figures (calories, grams, weights, sets, reps) are the app's; a duration or distance in advice is not.
  if (/\d\s*(?:kcal|cal(?:orie)?s?\b|g\b|grams?\b|kg\b|kilos?\b|lbs?\b|sets?\b|reps?\b|x\s*\d)/i.test(t)) return "carries a number";
  if (t.includes("?")) return "asks a question";
  // THE WORDS, NOT THE MARKS (the lead's follow-up): "**Done.** Swapped your squats" and "**Sure**, swapped it" are read
  // with their emphasis and quote marks taken out.
  const plain = t.replace(/\*\*|__/g, '').replace(/(^|[\s(])[*_]+(?=\S)|(?<=\S)[*_]+(?=[\s.,!?;:)]|$)/g, '$1').replace(/^\s*>\s?/gm, '')
  if (DID_SOMETHING.test(plain) || SUBJECTLESS_CLAIM.test(plain) || DONE_SET.test(plain) || detectPlanClaim(plain)) return "says something was done";
  return null;
}

// WORDS AND CARD PULLING OPPOSITE WAYS (AI testers, 5 Dec 2026, Builder E13). Two shapes, two fixes:
//   - THE ANSWER REFUSES what the card does: "Almond butter has tree nuts in it ... so I won't suggest it or add it to
//     your meals" arrived with a card adding almond butter. A refusal is the safe half, so the CARD goes and the words
//     are the whole reply.
//   - THE ANSWER DECIDES AGAINST the change the card offers: "No, your plan is still set to 4 days a week ... keeping
//     the 4-day structure for now protects your recovery" under a 5-day card. Advice is allowed beside an offer (his
//     28 Nov "advise, then allow"); a decision already taken the other way is not, so the WORDS go and the offer stands,
//     as for any answer that fails its checks.
const REFUSES = /\b(?:i won'?t|i will not|i'?m not going to|i can'?t (?:add|suggest|put|include|recommend)|so i won'?t|i'?m leaving (?:it|that) out|not something i(?:'ll| will| can) (?:add|suggest|put))\b/i
const DECIDES_AGAINST = /\b(?:(?:we'?re|i'?m|we are|i am) (?:keeping|sticking with|staying (?:on|with)|leaving)|keeping (?:the|your|it|things) [\w -]{0,30}?(?:for now|as (?:it is|is)|structure)|(?:we'?ll|i'?ll|let'?s) (?:keep|stick with|leave|stay)|still (?:set to|on) [\w -]{1,25}?,? (?:so|which|and) (?:we|i|keeping|that)|better (?:to|if we) (?:keep|stick|stay|leave))\b/i

/** The answer refuses what the card would do. */
export function answerRefuses(text: string): boolean {
  return REFUSES.test(text ?? "")
}
/** The answer has already decided against the change the card offers. */
export function answerDecidesAgainst(text: string): boolean {
  return DECIDES_AGAINST.test(text ?? "")
}

export interface AnswerFirstDeps {
  message: string;
  contents: unknown[];
  firstParts: unknown[];
  name: string;
  args: unknown;
  callLeg: (turns: unknown[], withTools: boolean) => Promise<{ ok: boolean; parts: Array<{ text?: string }> }>;
  log?: (...a: unknown[]) => void;
}

/** A tool turn's response, with the answer put first when he asked and the turn is an offer with no words. */
export async function answerFirst(res: Response, d: AnswerFirstDeps): Promise<Response> {
  if (!askedAQuestion(d.message)) return res;
  const body = await res.clone().json().catch(() => null) as { reply?: unknown; proposal?: { rawArgs?: Record<string, unknown> } } | null;
  if (!body || !body.proposal || (typeof body.reply === "string" && body.reply.trim())) return res;
  // "How much should I have?" is already answered by the app's own words (his "App sizes it").
  if (body.proposal.rawArgs?.as_suggestion === true) return res;
  const turns: unknown[] = [
    ...d.contents,
    { role: "model", parts: d.firstParts.filter((p) => (p as { functionCall?: unknown }).functionCall) },
    { role: "user", parts: [{ functionResponse: { name: d.name, response: { result: "Nothing has been changed. The app will show him an offer under your answer." } } }] },
    { role: "user", parts: [{ text: ANSWER_FIRST_NUDGE }] },
  ];
  const leg = await d.callLeg(turns, false).catch(() => ({ ok: false, parts: [] as Array<{ text?: string }> }));
  const text = leg.ok ? leg.parts.map((p) => p.text ?? "").join("").trim() : "";
  const problem = answerProblem(text) ?? (answerRefuses(text) ? null : answerDecidesAgainst(text) ? "decides against the offer" : null);
  if (!problem && answerRefuses(text)) {
    // The refusal stands alone: no card under a "won't" (the safe half of the contradiction).
    d.log?.(`answer-first tool=${d.name} card-dropped=the answer refuses it`);
    return new Response(JSON.stringify({ reply: text, answer_first: true, offerRefused: { tool: d.name, rule: "answer-refuses" } }), { status: res.status, headers: res.headers });
  }
  d.log?.(`answer-first tool=${d.name} ${problem ? `dropped=${problem}` : "used"}`);
  if (problem) return res;
  return new Response(JSON.stringify({ ...body, reply: text, answer_first: true }), { status: res.status, headers: res.headers });
}
