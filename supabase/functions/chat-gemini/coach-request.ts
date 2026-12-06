// ---------------------------------------------------------------------------
// ONE SHAPE FOR EVERY COACH REQUEST, FIXED HALF FIRST (Builder E14, 6 Dec 2026; his ruling (A), "trim the rulebook and
// make sure it's cached").
//
// Gemini caches a request's PREFIX on its own (implicit caching, on by default for Gemini 2.5 and newer; the docs'
// minimum for the newer models is 4,096 tokens and a hit is billed at the cached rate). A prefix only matches when it
// is byte-for-byte the same, so every call this turn and every turn for every person sends, in this order:
//   1. the rulebook (COACH_RULES): the same text always, nothing per person in it;
//   2. the tool declarations: the same list always, EVEN on a leg that must not call one (that leg says so with
//      toolConfig mode NONE instead of leaving the list out, which would change the prefix);
//   3. the conversation, whose last user turn carries the app's facts for this turn and then his message.
// The order of (1) and (2) inside Gemini is not documented, so nothing variable may sit in either.
//
// EXPLICIT CACHING (cachedContents) is built but OFF unless COACH_EXPLICIT_CACHE=on: it bills storage by the hour,
// and at today's volume the implicit cache costs nothing. When on, the rulebook and tools are stored once per
// warm instance and named in the request; ANY failure to make or use one falls back to the plain request, never
// to an error. A leg with tools off never uses it (a cached request may not set tool_config).
//
// Every call logs its usage line (prompt, cached, output and thinking tokens), so a live run proves the hits.
// ---------------------------------------------------------------------------

import { touchesMedicalBand } from "./medical-scope.ts";

export type CoachCallOptions = {
  rules: string;
  /** This person's safety facts (allergy card, pregnancy, conditions, diet, exclusions): the system instruction's
   *  SECOND part, after the rulebook, so the rulebook's prefix is still the same for everyone. */
  safety?: string;
  tools: unknown[];
  turns: unknown[];
  withTools: boolean;
  /** "More detail" (his ruling (B)): thinking on, a bigger output cap. */
  detail?: boolean;
  cachedContent?: string | null;
};

/** The short reply: no thinking (it eats the output cap, generate-meals' finding), the caps as before. */
export const SHORT_MAX_TOKENS_TOOLS = 4096;
export const SHORT_MAX_TOKENS_PLAIN = 512;
/** The detailed reply: a thinking budget, and an output cap that leaves ~1,600 tokens of answer after the thinking
 *  (thinking tokens count against maxOutputTokens on this model). Raised from 1,536 + 1,200 on the lead's safety
 *  review (a cut-off detailed answer is never sent, so the cap must rarely bind): at most about $0.033 of output. */
export const DETAIL_THINKING_BUDGET = 2048;
export const DETAIL_ANSWER_TOKENS = 1600;

export function coachRequestBody(o: CoachCallOptions): Record<string, unknown> {
  const generationConfig = o.detail
    ? { temperature: 0.7, maxOutputTokens: DETAIL_THINKING_BUDGET + DETAIL_ANSWER_TOKENS, thinkingConfig: { thinkingBudget: DETAIL_THINKING_BUDGET } }
    : { temperature: 0.7, maxOutputTokens: o.withTools ? SHORT_MAX_TOKENS_TOOLS : SHORT_MAX_TOKENS_PLAIN, thinkingConfig: { thinkingBudget: 0 } };
  if (o.cachedContent && o.withTools && !o.detail) {
    // The cache holds the rulebook and the tools; the request may not set them again, so the safety facts lead his
    // last turn instead (explicit caching is off by default; this keeps them in the request when it is on).
    return { cachedContent: o.cachedContent, contents: withSafetyInLastTurn(o.turns, o.safety), generationConfig };
  }
  return {
    systemInstruction: { parts: [{ text: o.rules }, ...(o.safety && o.safety.trim() ? [{ text: o.safety }] : [])] },
    tools: [{ functionDeclarations: o.tools }],
    ...(o.withTools ? {} : { toolConfig: { functionCallingConfig: { mode: "NONE" } } }),
    contents: o.turns,
    generationConfig,
  };
}

function withSafetyInLastTurn(turns: unknown[], safety: string | undefined): unknown[] {
  if (!safety || !safety.trim() || turns.length === 0) return turns;
  const last = turns[turns.length - 1] as { role: string; parts: unknown[] };
  return [...turns.slice(0, -1), { ...last, parts: [{ text: safety }, ...last.parts] }];
}

/** The usage line for one call: what the live run reads to prove the cache hits. */
export function usageLine(label: string, data: unknown): string {
  const u = (data && typeof data === "object" ? (data as { usageMetadata?: Record<string, unknown> }).usageMetadata : null) ?? {};
  const n = (k: string) => (typeof u[k] === "number" ? u[k] as number : 0);
  return `usage ${label} prompt=${n("promptTokenCount")} cached=${n("cachedContentTokenCount")} output=${n("candidatesTokenCount")} thinking=${n("thoughtsTokenCount")} total=${n("totalTokenCount")}`;
}

/** The app's facts for this turn, as the first part of his last turn. Labelled so they are never read as his words. */
export const FACTS_HEADER = "[THE APP'S FACTS FOR THIS TURN. The app wrote this part, not them: never quote it as something they said. Their message is the last part of this turn.]";

export function lastUserTurn(facts: string, message: string, photo: { mimeType: string; data: string } | null): { role: string; parts: unknown[] } {
  const parts: unknown[] = [{ text: `${FACTS_HEADER}\n${facts.trim()}` }];
  if (photo) parts.push({ inlineData: photo });
  parts.push({ text: message });
  return { role: "user", parts };
}

// --- explicit cache (off by default) -----------------------------------------
let cacheName: string | null = null;
let cacheKey: string | null = null;
let cacheExpires = 0;
let cacheFailedUntil = 0;

async function sha(text: string): Promise<string> {
  const d = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(text));
  return [...new Uint8Array(d)].slice(0, 8).map((b) => b.toString(16).padStart(2, "0")).join("");
}

/** The name of a stored cache of the rulebook and tools, or null (off, failed, or too soon after a failure). Never throws. */
export async function explicitCacheFor(o: { model: string; key: string; rules: string; tools: unknown[]; fetchImpl?: typeof fetch; now?: number; enabled?: boolean }): Promise<string | null> {
  const enabled = o.enabled ?? (typeof Deno !== "undefined" && Deno.env.get("COACH_EXPLICIT_CACHE") === "on");
  if (!enabled) return null;
  const now = o.now ?? Date.now();
  if (now < cacheFailedUntil) return null;
  try {
    const k = await sha(o.model + o.rules + JSON.stringify(o.tools));
    if (cacheName && cacheKey === k && now < cacheExpires - 60_000) return cacheName;
    const r = await (o.fetchImpl ?? fetch)(`https://generativelanguage.googleapis.com/v1beta/cachedContents?key=${o.key}`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ model: `models/${o.model}`, displayName: `coach-${k}`, systemInstruction: { parts: [{ text: o.rules }] }, tools: [{ functionDeclarations: o.tools }], ttl: "3600s" }),
    });
    if (!r.ok) { console.log(`cache create failed status=${r.status}`); cacheFailedUntil = now + 10 * 60_000; return null; }
    const j = await r.json();
    if (typeof j?.name !== "string") { cacheFailedUntil = now + 10 * 60_000; return null; }
    cacheName = j.name; cacheKey = k; cacheExpires = now + 3600_000;
    console.log(`cache created name=${cacheName}`);
    return cacheName;
  } catch (e) {
    console.log(`cache create failed ${e instanceof Error ? e.message : String(e)}`);
    cacheFailedUntil = now + 10 * 60_000;
    return null;
  }
}

/** A cached call refused (expired, evicted): forget it so the next call sends the plain request. */
export function forgetExplicitCache(): void {
  cacheName = null; cacheKey = null; cacheExpires = 0;
}

// --- what the turn needs -------------------------------------------------------
/** The conversation window: the last six messages whole, older ones cut short (the running summary holds the rest). */
export const HISTORY_FULL_TURNS = 6;
export const HISTORY_OLD_CHARS = 600;
const ALLERGY_WORDS = /\b(?:allerg\w*|anaphyla\w*|epi-?pen|adrenaline pen|intoleran\w*|coeliac|celiac|nut-free|gluten-free)\b/i;

/** One message of the history as the coach sees it: an older one is cut to its first 600 characters, EXCEPT one that
 *  touches an allergy, pain, a symptom, pregnancy or anything medical, which is always kept whole (the lead's safety
 *  review, 6 Dec 2026: the cut must never drop the sentence that made a later answer safe). */
export function historyText(content: string, old: boolean): string {
  if (!old || content.length <= HISTORY_OLD_CHARS) return content;
  if (ALLERGY_WORDS.test(content) || touchesMedicalBand({ message: content })) return content;
  return `${content.slice(0, HISTORY_OLD_CHARS)} [...]`;
}

const TRAINING_WORDS = /\b(?:sets?|reps?|squats?|bench|deadlifts?|lifts?|lifting|exercises?|workouts?|sessions?|train(?:ing)?|warm[- ]?ups?|form|tempo|rest|run(?:ning)?|cardio|gym|press|rows?|pull[- ]?ups?|push[- ]?ups?|curls?|lunges?|plank|stretch\w*|mobility|deload|block|weights?|kg|rpe|intervals?|rounds?)\b/i;
const FOOD_WORDS = /\b(?:eat\w*|ate|food|meals?|protein|carbs?|calories?|kcal|breakfast|lunch|dinner|tea|snacks?|shop\w*|grocer\w*|list|diet|hungry|drinks?|water|fuel|supplements?|creatine|fat|macros?|cook\w*|recipe|fasted|coffee|caffeine|hydrat\w*|weight loss|lose weight)\b/i;

/** A message about training and nothing to do with food: the coming days' meals and his favourite meals are not sent
 *  (his ruling (A): "send only what the turn needs"). Today's meals always are (fuel before a session). A short reply
 *  ("yes", "ok") depends on the conversation, so it always gets everything. */
export function trainingOnlyTurn(message: string): boolean {
  const m = (message ?? "").trim();
  if (m.length < 15) return false;
  return TRAINING_WORDS.test(m) && !FOOD_WORDS.test(m);
}

/** Leave the meal extras out of a training-only turn's facts. Returns the line the facts carry instead, or "". */
export function factsForTurn(context: Record<string, unknown>, message: string): string {
  if (!trainingOnlyTurn(message)) return "";
  const had = !!context.upcoming_meal_summary || !!context.favorites_summary;
  context.upcoming_meal_summary = null;
  context.favorites_summary = null;
  return had ? "(The coming days' meals and their favourite meals are not in these facts: this message is about training. Never say they have none.)" : "";
}
