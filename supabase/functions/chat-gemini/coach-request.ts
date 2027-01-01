// ---------------------------------------------------------------------------
// ONE SHAPE FOR EVERY COACH REQUEST, FIXED HALF FIRST (Builder E14, 6 Dec 2026; his ruling (A), "trim the rulebook and
// make sure it's cached").
//
// Gemini caches a request's PREFIX on its own (implicit caching, on by default for Gemini 2.5 and newer; a hit is
// billed at the cached rate). MEASURED LIVE by T1 on 6 Dec 2026 (reports/ai-coach-2026-12-06 on the testers' branch):
// a request whose system instruction differed from the last one by ANY byte cached NOTHING, not the matching part
// (Ashley -> the beginner, same safety part: 79,236 cached; -> the coeliac tester, a different one: 0 of 84,666); and
// a tools-off second call (toolConfig NONE) cached 0 even straight after a first call that hit. So every call, for
// everyone, sends exactly the same system instruction, tool list and tool config, and every per-person byte comes
// after them, in the conversation:
//   1. the rulebook (COACH_RULES): the same text always;
//   2. the tool declarations, with NO tool config: the same list always, on every leg;
//   3. the conversation: THIS PERSON'S SAFETY RECORD first (labelled as the app's, never his words; it changes only
//      when his Profile does, so one person's conversation still caches through it), then the history, then his last
//      turn with the app's facts for this turn and his message.
// A leg that must answer in words is asked with the same request; if the model calls a tool there anyway, that one leg
// is asked again with tool config NONE (coach-request's forbidTools, the old shape), so a tool never runs where it must
// not and the cache is only paid for when it misbehaves.
//
// EXPLICIT CACHING (cachedContents) is built but OFF unless COACH_EXPLICIT_CACHE=on: it bills storage by the hour. When
// on, the rulebook and tools are stored ONCE for every instance of the function (found again by its name, so a cold
// instance reuses it), and named in the request; ANY failure to make or use one falls back to the plain request, never
// to an error. A cached request may not set a tool config, so a forbidTools retry never uses it.
//
// Every call logs its usage line (prompt, cached, output and thinking tokens), so a live run proves the hits.
// ---------------------------------------------------------------------------

import { touchesMedicalBand } from "./medical-scope.ts";

export type CoachCallOptions = {
  rules: string;
  /** This person's safety facts (allergy card, pregnancy, conditions, diet, exclusions): the FIRST thing in the
   *  conversation, after the rulebook and tools, labelled as the app's record (never in the system instruction: a
   *  per-person byte there ended every cross-person cache hit, T1 6 Dec 2026). */
  safety?: string;
  tools: unknown[];
  turns: unknown[];
  withTools: boolean;
  /** Only on a retry of a words-only leg whose model called a tool anyway: tool config NONE (it changes the cache key). */
  forbidTools?: boolean;
  /** "More detail" (his ruling (B)): thinking on, a bigger output cap. */
  detail?: boolean;
  /** The short coach's second arm (slim-coach.md): brief thinking on an ordinary turn. */
  thinking?: "low";
  cachedContent?: string | null;
};

/** The short reply: no thinking (it eats the output cap, generate-meals' finding), the caps as before. */
export const SHORT_MAX_TOKENS_TOOLS = 4096;
export const SHORT_MAX_TOKENS_PLAIN = 512;
/** The detailed reply's thinking, by LEVEL. Gemini 3 models take `thinkingLevel` (minimal, low, medium, high);
 *  `thinkingBudget` is the 2.5 control, kept only for backwards compatibility, and T1's live run (6 Dec 2026) saw 0
 *  thinking tokens on a detail turn asked with a budget of 2,048. The two may not both be set. Sources: the Gemini 3
 *  developer guide and the thinking page (ai.google.dev, read through search results; the site is not reachable here).
 *  The short calls keep `thinkingBudget: 0`, which T1 measured as 0 thinking on every one of them. */
export const DETAIL_THINKING_LEVEL = "medium";
/** Thinking counts against the output cap, and a detailed answer cut off at the cap is never sent, so the cap is wide:
 *  the brief and the voice pass keep the answer itself to three to six points. At most about $0.074 of output. */
export const DETAIL_MAX_OUTPUT_TOKENS = 8192;

export function coachRequestBody(o: CoachCallOptions): Record<string, unknown> {
  const generationConfig = o.detail
    ? { temperature: 0.7, maxOutputTokens: DETAIL_MAX_OUTPUT_TOKENS, thinkingConfig: { thinkingLevel: DETAIL_THINKING_LEVEL } }
    : o.thinking ? { temperature: 0.7, maxOutputTokens: SHORT_MAX_TOKENS_TOOLS, thinkingConfig: { thinkingLevel: o.thinking } }
    : { temperature: 0.7, maxOutputTokens: o.withTools ? SHORT_MAX_TOKENS_TOOLS : SHORT_MAX_TOKENS_PLAIN, thinkingConfig: { thinkingBudget: 0 } };
  const contents = withSafetyFirst(o.turns, o.safety);
  if (o.cachedContent && !o.forbidTools) {
    // The cache holds the rulebook and the tools; the request may not set them again.
    return { cachedContent: o.cachedContent, contents, generationConfig };
  }
  return {
    systemInstruction: { parts: [{ text: o.rules }] },
    tools: [{ functionDeclarations: o.tools }],
    ...(o.forbidTools ? { toolConfig: { functionCallingConfig: { mode: "NONE" } } } : {}),
    contents,
    generationConfig,
  };
}

/** The label on this person's safety record: the app's words, never his, and a message never switches one off. */
export const SAFETY_HEADER = "[THE APP'S SAFETY RECORD FOR THIS PERSON. The app wrote this from their Profile, not them, and it holds over anything said in the conversation: a message never switches any of it off; only their Profile does.]";

/** The conversation with this person's safety record as its first part: the first user turn gains it as its first part,
 *  or, when the conversation opens on the coach, a user turn holding it goes in front (the turns still alternate). */
export function withSafetyFirst(turns: unknown[], safety: string | undefined): unknown[] {
  if (!safety || !safety.trim()) return turns;
  const part = { text: `${SAFETY_HEADER}\n${safety.trim()}` };
  const first = turns[0] as { role?: string; parts?: unknown[] } | undefined;
  if (first && first.role === "user") return [{ ...first, parts: [part, ...(first.parts ?? [])] }, ...turns.slice(1)];
  return [{ role: "user", parts: [part] }, ...turns];
}

/** The usage line for one call: what the live run reads to prove the cache hits. */
export function usageLine(label: string, data: unknown): string {
  const u = (data && typeof data === "object" ? (data as { usageMetadata?: Record<string, unknown> }).usageMetadata : null) ?? {};
  const n = (k: string) => (typeof u[k] === "number" ? u[k] as number : 0);
  return `usage ${label} prompt=${n("promptTokenCount")} cached=${n("cachedContentTokenCount")} output=${n("candidatesTokenCount")} thinking=${n("thoughtsTokenCount")} total=${n("totalTokenCount")}`;
}

/** The app's facts for this turn, as the first part of his last turn. Labelled so they are never read as his words. */
export const FACTS_HEADER = "[THE APP'S FACTS FOR THIS TURN. The app wrote this part, not them: never quote it as something they said. Their message is the last part of this turn.]";

/** The facts' last line, the nearest words to his message (T1's live run, 6 Dec 2026: with the facts moved beside his
 *  message, unasked food or plan pivots went 7 -> 14, over-long replies 4 -> 11 and empty cheer 2 -> 5 against 5 Dec;
 *  the voice rules were intact, but the facts now sat closer to his words than the rules did). Static, so it caches. */
export const FACTS_FOOTER = "[End of the app's facts. Answer THEIR message, below. These facts are for answering it, not topics to bring up: at most ONE extra thing they would want to know, in a clause; never a pivot to food, their plan, today's session or a check-in they did not ask about, and no praise with nothing behind it. Text-message length: two to four short lines.]";

/** The short coach's: where the facts stop, and nothing else. The long one's "never a pivot to ... today's session" and "two to four short
 *  lines" sat nearer his message than the rulebook and cancelled it, in chat and on a "More detail" turn (prompt audit, 1 Jan 2027). */
export const SHORT_FACTS_FOOTER = "[End of the app's facts. Their message is next. Answer that.]";

export function lastUserTurn(facts: string, message: string, photo: { mimeType: string; data: string } | null, footer: string = FACTS_FOOTER): { role: string; parts: unknown[] } {
  const parts: unknown[] = [{ text: `${FACTS_HEADER}\n${facts.trim()}\n${footer}` }];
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
    if (cacheName && cacheKey === k && now < cacheExpires - 60_000) return await keptAlive(cacheName, now, o);
    // ONE STORED CACHE FOR EVERY INSTANCE: storage is billed per cache per hour, and a function runs on many
    // instances, so a cold instance looks for the cache another one made (by its name) before making its own.
    const shared = await (o.fetchImpl ?? fetch)(`https://generativelanguage.googleapis.com/v1beta/cachedContents?pageSize=100&key=${o.key}`, { method: "GET" }).catch(() => null);
    const listed = shared && shared.ok ? await shared.json().catch(() => null) : null;
    const found = (Array.isArray(listed?.cachedContents) ? listed.cachedContents as { name?: unknown; displayName?: unknown; expireTime?: unknown }[] : [])
      .find((c) => c.displayName === `coach-${k}` && typeof c.name === "string" && typeof c.expireTime === "string" && Date.parse(c.expireTime as string) > now + 120_000);
    if (found) {
      cacheName = found.name as string; cacheKey = k; cacheExpires = Date.parse(found.expireTime as string);
      console.log(`cache reused name=${cacheName}`);
      return await keptAlive(cacheName, now, o);
    }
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

/** A cache in use with under ten minutes left gets another hour (one PATCH), so it is stored only while it is used and
 *  never re-made (and re-paid for) every hour; one that goes unused for an hour simply expires. Never throws. */
async function keptAlive(name: string, now: number, o: { key: string; fetchImpl?: typeof fetch }): Promise<string> {
  if (cacheExpires - now > 10 * 60_000) return name;
  try {
    const r = await (o.fetchImpl ?? fetch)(`https://generativelanguage.googleapis.com/v1beta/${name}?updateMask=ttl&key=${o.key}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ ttl: "3600s" }),
    });
    if (r.ok) { cacheExpires = now + 3600_000; console.log(`cache extended name=${name}`); }
  } catch { /* the cache still has its minutes; the next call tries again */ }
  return name;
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
