// ---------------------------------------------------------------------------
// DID HE JUST TELL US SOMETHING ABOUT HIS HEALTH? One small question to the model, asked by MEANING (the last review,
// 31 Dec 2026): word lists leaked both ways ("my waters might have gone" got its card, "I feel like smashing it" did not).
// It runs beside the coach's own call, so it adds no wait, and only matters when a training card would come back. No
// answer in time, or one that cannot be read, counts as yes: the coach answers in words, and nothing changes.
// ---------------------------------------------------------------------------
import { coachLine } from "../_shared/gemini.ts";
import { classifyConfirmationReply } from "../_shared/confirmation-reply.ts";
import { askedTriage, mentionsPain, painGated } from "../_shared/offer-rules.ts";

export type HealthAnswer = "yes" | "no" | "unknown";

/** The first words of the question: how a test's fake model knows this call from the coach's. */
export const HEALTH_QUESTION_MARK = "HEALTH CHECK ON ONE MESSAGE.";
const TIMEOUT_MS = 2000;

/** His pain is already triaged by the offer rules, but only the pain: the question then asks about anything ELSE he said. */
const PAIN_HANDLED = "\nThe app has already asked about any sore, aching or painful joint or muscle in the MESSAGE and dealt with it. Do NOT count that. Answer yes only if the MESSAGE also tells of something ELSE about their health.";
export const healthQuestion = (message: string, coachLast: string | null, pregnant: boolean): string =>
  `${HEALTH_QUESTION_MARK} Someone using a fitness app sent the MESSAGE below to their coach.${pregnant ? " She is pregnant." : ""}
Does the MESSAGE tell the coach about a symptom, an illness, an injury, a new pain, a joint or body part that isn't working right, a medication or a change to one, or anything else about their health that a careful coach would answer BEFORE changing their training?
Answer no for: ordinary tiredness, soreness or tired muscles from training, wanting rest, mood, motivation, being busy or lazy, how hard they want to train, and muscles named as training ("chest day", "hit my back hard").${mentionsPain(message) || askedTriage(coachLast) ? PAIN_HANDLED : ""}
Judge only the MESSAGE; the coach's last line is there to make sense of it.
COACH'S LAST LINE: ${JSON.stringify((coachLast ?? "").slice(-300))}
MESSAGE: ${JSON.stringify(message)}
Answer with one word, yes or no.`;

export const readHealthAnswer = (text: string | null): HealthAnswer => {
  const m = /^\W*(yes|no)\b\W*$/i.exec(text ?? "");
  return m ? m[1].toLowerCase() as HealthAnswer : "unknown";
};

/** Asked of everything but a bare or purely restating yes. */
export const healthWorthAsking = (message: string, coachLast: string | null): boolean =>
  !!message.trim() && classifyConfirmationReply(message, coachLast ?? "") !== "confirm";

export async function askHealth(message: string, coachLast: string | null, pregnant: boolean, model: string): Promise<HealthAnswer> {
  const start = Date.now();
  const r = await coachLine(healthQuestion(message, coachLast, pregnant), TIMEOUT_MS, { maxTokens: 5, temperature: 0, model });
  const answer = readHealthAnswer(r.text);
  console.log(`health-check ms=${Date.now() - start} answer=${answer}${r.why ? ` why=${r.why}` : ""}`);
  return answer;
}

/** The training card in a response, by the tool that made it, or null: the only thing a health answer holds back. */
export const trainingCardIn = (body: unknown): string | null => {
  const kind = (body as { proposal?: { kind?: unknown } } | null)?.proposal?.kind;
  return typeof kind === "string" && painGated(kind) ? kind : null;
};

export const heldForHealthNudge = (answer: HealthAnswer): string => answer === "yes"
  ? "(System: nothing was offered or changed, because their message tells you something about their health, and that comes first. Answer THAT now, as a careful coach would under your scope rules: what it means for training today, and who to speak to where your rules name someone. Two to four short lines. Their yes or their request is not a go-ahead until that is answered. Never say anything changed. Plain text only on this attempt; tool calls are unavailable.)"
  : "(System: nothing is on their screen yet. Answer what they said in one or two short lines, and if it is still what they want, ask once, plainly, whether to go ahead. If they mentioned anything about their health, answer that first. Never say anything changed. Plain text only on this attempt; tool calls are unavailable.)";
