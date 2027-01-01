// ---------------------------------------------------------------------------
// THE COACH'S OWN WORDS AFTER A TOOL RUNS — chat-gemini's second pass.
//
// chat-gemini makes exactly one model call per turn. When that call is a
// functionCall, the handler runs the tool and the reply the user sees is
// whatever server English the handler was written with: "Done — that day is
// marked as Muay Thai instead of lifting, and the session is logged." /
// "**Rice cakes** is roughly 0 kcal (P: 0g, C: 0g, F: 0g)". Ashley, 8 Sep
// 2026: "still not the right tone." The tone is not the model's; the model
// never got to speak.
//
// This is the protocol's own answer to that: feed the tool's real result
// back as a functionResponse and let the model write the sentence — the
// same chain onboarding-chat/reply-resolver.ts has run since the reply
// guarantee shipped, with two differences for a tool turn:
//
//   1. The round trip runs with TOOLS REMOVED. chat-gemini's executor runs
//      one call per turn; a second call from the round trip could not be
//      executed and would be dropped, and onboarding measured roughly a
//      third of tools-on round trips re-calling and saying nothing.
//   2. The floor is TODAY'S TEMPLATE, and two deterministic guards decide
//      whether the model's sentence may replace it: `mustContain` (the kcal
//      figure, the kg — a number the user asked for has to be in the
//      answer) and `forbid` (/\blogged\b/ when nothing was logged). A reply
//      that fails either falls to the floor, so the worst case is exactly
//      what ships today.
//
// Cost: zero extra calls when the model already spoke alongside the call
// (preferFirstLegText), one round trip otherwise, one retry on a transport
// failure only. Never more than two.
//
// Deno-free: imported by index.ts (Deno) and by scripts/test-tool-reply.ts
// (Node/tsx), which runs every measured failure shape against a mocked model.
// ---------------------------------------------------------------------------
import {
  callsOf,
  sanitizeReply,
  textOf,
  type GeminiLegCaller,
  type GeminiPart,
} from "../_shared/gemini-parts.ts";

export const TOOL_TURN_NUDGE =
  "(System: the app has done exactly what the result says and nothing else. Write your message as their coach texting, warm and glad to help: one to three short sentences, no lists, no bold, no field names. Where it teaches them something useful, add the why in a clause (her 6 Nov 2026 ruling, a why on every answer). Say only what the result says happened — if activity_logged is false do not say logged. Never mention assumptions, tools, or what you couldn't do. At most one specific question. Plain text only on this attempt — tool calls are unavailable and anything that looks like one will be discarded.)";

/**
 * For log_meal's advice arm: they asked what to eat; nothing was computed.
 *
 * This and EVALUATION_NUDGE are QUESTION turns, so they carry §1's relaxed
 * length rule — say the thing and say why. TOOL_TURN_NUDGE and NUMBERS_NUDGE
 * are confirmations and stay at one to three sentences. Keeping all four
 * identical is what made the second pass write to the old ceiling even after
 * the prompt moved.
 */
export const ADVICE_NUDGE =
  "(System: they asked what to eat — nothing was computed and nothing was recorded. Answer as their coach texting: name one or two concrete options, when to have them, and briefly WHY that works for what they are about to do. Two to four short lines, never a paragraph; stop when you would start repeating yourself. No numbers, no macros, no lists, no bold. Plain text only on this attempt — tool calls are unavailable and anything that looks like one will be discarded.)";

/** For log_meal's evaluation arm: they asked whether the food they named was a good choice. */
export const EVALUATION_NUDGE =
  "(System: they asked whether that food was a good choice. Give your honest verdict as their coach texting — the verdict first, kindly, then the reason in plain words, then what you'd do next time if anything. Two to four short lines, never a paragraph; stop when you would start repeating yourself. Quote the numbers in the result only if they help; never invent others. No lists, no bold, no field names; never mention assumptions or the database. Plain text only on this attempt — tool calls are unavailable and anything that looks like one will be discarded.)";

/** For log_meal's numbers arm: the figure has to come back in a form the guard can see. */
export const NUMBERS_NUDGE =
  "(System: the app computed these numbers from its own food database; nothing was recorded. Answer as their coach texting — one to three short sentences. Quote the calories exactly as they appear in the result, as the number followed by 'kcal' (for example '61 kcal'); the other macros only if they help. No lists, no bold, no field names; never mention assumptions or the database, and never say anything was logged. Plain text only on this attempt — tool calls are unavailable and anything that looks like one will be discarded.)";

/**
 * For record_context_fact: what she said was kept for next time (or not), and she is still waiting for an answer.
 * MEASURED 7 Nov 2026 (the exam on TEST): this save answered with an EMPTY reply, so "it's been a rough few weeks"
 * and "I did 90 minutes of cardio because I'd overeaten" got silence and a receipt. The save is the app's job; the
 * reply is still the coach's, under every rule it was given (including naming a professional when it is called for).
 */
export const SAVE_NUDGE =
  "(System: the app has kept what they told you for next time and shows its own small note, so never mention saving, remembering, noting or recording it. They are still waiting for your reply: answer what they actually said, as their coach texting, following every rule you were given, including naming a doctor, dietitian or other professional when what they said calls for one. Two to four short lines, no lists, no bold. Plain text only on this attempt — tool calls are unavailable and anything that looks like one will be discarded.)";

/** Things a save reply may never say (the prompt's "DON'T ANNOUNCE THE SAVE"); a reply that does is refused. */
export const ANNOUNCES_THE_SAVE = /\b(?:saved|added|stored|recorded|noted)\b[^.!?\n]{0,30}\b(?:memory|profile)\b|\bi'?ve (?:recorded|saved|noted) (?:that|it|this)\b/i;

export interface ToolOutcome {
  name: string;
  args: Record<string, unknown>;
  /** The machine-readable result — what actually happened, in fields the nudge can point at. */
  response: Record<string, unknown>;
}

export interface ToolReplyOptions {
  /** The transcript the first leg was called with (system prompt excluded). */
  contents: unknown[];
  /** The first leg's parts — the functionCall and any text beside it. */
  firstParts: GeminiPart[];
  callGemini: GeminiLegCaller;
  outcome: ToolOutcome;
  /** Replaces TOOL_TURN_NUDGE when a tool needs to steer the sentence (e.g. "answer whether it was a good choice"). */
  nudge?: string;
  /** Today's server-authored template. Always non-empty; always the last resort. */
  floor: string;
  /** Use the model's own text from the first leg when it wrote some — zero extra calls. */
  preferFirstLegText?: boolean;
  /** Every one of these must appear in the reply (case-insensitive) or it falls to the floor. */
  mustContain?: string[];
  /** None of these may match the reply or it falls to the floor. */
  forbid?: RegExp[];
  /** Fact checks (the day as it is): a refused round trip gets ONE retry that states the facts, then this check's floor. */
  checks?: ReplyCheck[];
  log?: (...args: unknown[]) => void;
}

export type ToolReplySource = "first_leg" | "round_trip" | "floor";

export interface ToolReplyResult {
  reply: string;
  source: ToolReplySource;
  /** Model calls this resolution made beyond the first leg. 0, 1 or 2. */
  legs: number;
}

/** The two guards, applied identically to every candidate. Returns the reason a text is refused, or null. */
export function guardReason(text: string, mustContain: string[] = [], forbid: RegExp[] = []): string | null {
  const lower = text.toLowerCase();
  for (const needle of mustContain) {
    if (needle && !lower.includes(needle.toLowerCase())) return `missing "${needle}"`;
  }
  for (const re of forbid) {
    if (re.test(text)) return `matches ${re}`;
  }
  return null;
}

/**
 * A FACT CHECK ON THE REPLY, with its own retry and its own last resort (1 Nov 2026, today-claim.ts).
 * `test` returns why a text is refused, or null. Unlike `forbid`, a refusal here is answered with a
 * retry that STATES THE FACTS (`nudge`), because the model wrote over facts it had already been given
 * and a bare "try again" invites the same sentence back. `floor` is what ships when the retry is
 * refused too.
 */
export interface ReplyCheck {
  test: (text: string) => string | null;
  nudge: (why: string) => string;
  /** Absent: the reply's own last resort stands (a check that adds no sentence of the app's). */
  floor?: string;
  /**
   * NOT ABOUT SAFETY OR A FALSE "DONE" (his report, 31 Dec 2026): the reply with only the offending sentences taken out,
   * or "" when nothing is left. Such a check never puts the app's paragraph in place of the coach's answer.
   */
  strip?: (text: string) => string;
}

function firstCheckRefusal(text: string, checks: ReplyCheck[]): { why: string; check: ReplyCheck } | null {
  for (const check of checks) {
    const why = check.test(text);
    if (why) return { why, check };
  }
  return null;
}

export async function resolveToolReply(opts: ToolReplyOptions): Promise<ToolReplyResult> {
  const { contents, firstParts, callGemini, outcome, floor } = opts;
  const log = opts.log ?? (() => {});
  const mustContain = opts.mustContain ?? [];
  const forbid = opts.forbid ?? [];
  const checks = opts.checks ?? [];
  let legs = 0;
  let checkFloor: string | null = null;

  if (opts.preferFirstLegText) {
    const own = sanitizeReply(textOf(firstParts));
    if (own) {
      const why = guardReason(own, mustContain, forbid) ?? firstCheckRefusal(own, checks)?.why ?? null;
      if (!why) return { reply: own, source: "first_leg", legs };
      log("tool-reply: first-leg text refused", { tool: outcome.name, why });
    }
  }

  // The model's own call, then its result, then the nudge — three turns, the
  // shape onboarding-chat has run live since the reply guarantee shipped.
  const turns: unknown[] = [
    ...contents,
    { role: "model", parts: [{ functionCall: { name: outcome.name, args: outcome.args } }] },
    { role: "user", parts: [{ functionResponse: { name: outcome.name, response: outcome.response } }] },
    { role: "user", parts: [{ text: opts.nudge ?? TOOL_TURN_NUDGE }] },
  ];

  for (let attempt = 0; attempt < 2; attempt++) {
    legs++;
    const leg = await callGemini(turns, false);
    if (!leg.ok) {
      // A transport/HTTP failure is retried once; an ok-but-empty answer is
      // a model choice a same-input retry just repeats, so that is not.
      log("tool-reply: round trip failed", { tool: outcome.name, status: leg.status, error: leg.errorText });
      continue;
    }
    const dropped = callsOf(leg.parts);
    if (dropped.length > 0) {
      // Tools were off; anything call-shaped here is a leak, never executed.
      log("tool-reply: round trip returned calls with tools off — dropped", dropped.map((c) => c.name));
    }
    const text = sanitizeReply(textOf(leg.parts));
    if (!text) {
      log("tool-reply: round trip said nothing", { tool: outcome.name });
      break;
    }
    const why = guardReason(text, mustContain, forbid);
    const checked = why ? null : firstCheckRefusal(text, checks);
    if (!why && !checked) return { reply: text, source: "round_trip", legs };
    log("tool-reply: round trip refused by guard", { tool: outcome.name, why: why ?? checked?.why });
    // A FACT CHECK GETS ONE RETRY THAT SAYS THE FACTS; the template guards above do not (their floor is right).
    if (checked && attempt === 0) {
      checkFloor = checked.check.floor ?? null;
      turns.push({ role: "model", parts: [{ text }] }, { role: "user", parts: [{ text: checked.check.nudge(checked.why) }] });
      continue;
    }
    break;
  }

  // The tool's own template is server-authored and says only what the tool did, so it stays the floor
  // even after a fact check fired: it cannot describe the day wrongly. checkFloor is unused here on purpose.
  void checkFloor;
  return { reply: floor, source: "floor", legs };
}

// ---------------------------------------------------------------------------
// AND THE SAME GUARANTEE FOR A TURN WITH NO TOOL AT ALL.
//
// Everything above covers a turn where a tool ran. A plain question — "what
// should I eat before training", "why is this week lighter" — has no tool, no
// functionResponse and, until now, no second chance: if the model returned no
// text the handler shipped "I didn't quite catch that. Could you try
// rephrasing ...", which blames her for a turn the model simply skipped.
//
// THIS IS THE EXACT FAILURE THAT KILLED THE LAST TONE REWRITE. Commit fa683fc
// fixed the voice and simultaneously stopped the model replying on 4 of 7
// probed turns; it was caught only because onboarding-chat had a reply
// guarantee and a probe. The coach has had neither. Changing the persona
// without this first would be repeating that experiment with no instrument.
//
// One retry, tools off, then the floor. Zero extra calls in the normal case.
// ---------------------------------------------------------------------------
export const PLAIN_TURN_NUDGE =
  "(System: your last turn produced no message at all, so they are still waiting. Answer them now in your own voice as their coach texting — plain text, no headers, no bold; a how-to may use up to three short numbered steps, nothing else is a list. If you genuinely cannot tell what they meant, ask one short question about the specific thing that is unclear; never ask them to rephrase.)";

export interface PlainReplyOptions {
  contents: unknown[];
  firstParts: GeminiPart[];
  callGemini: GeminiLegCaller;
  /** Today's server-authored last resort. Always non-empty. */
  floor: string;
  /**
   * None of these may match the reply or it is refused — the SAME guard
   * ToolReplyOptions has carried since it existed.
   *
   * THE ASYMMETRY THIS CLOSES, 15 Sep 2026. A tool turn had mustContain and
   * forbid; a plain turn had nothing, and shipped whatever the model said. But
   * the plain turn is the one where the model is UNSUPERVISED: no tool ran, so
   * no server-authored floor constrains what it may claim. The unguarded path
   * was the unwatched one. Ashley's screenshot: "I've swapped out today's
   * lifting session for Muay Thai on your schedule", no tool call, nothing
   * written, straight to her screen.
   */
  forbid?: RegExp[];
  /**
   * A refusal that a regex cannot express. The plan-claim rule is decided
   * sentence by sentence with a hedge veto, so it is a function, not a
   * pattern — returns the offending sentence, or null.
   */
  refuse?: (text: string) => string | null;
  /** The floor to use when `refuse` fired, rather than the generic one. */
  refusedFloor?: string;
  /** Replaces PLAIN_CLAIM_NUDGE: what the retry is told when the first words were refused as a claim. */
  nudge?: string;
  /** Replaces PLAIN_TURN_NUDGE: what the retry is told when the turn had no words at all, and why. */
  silentNudge?: string;
  /** Asked once more, with his question restated, before the last resort. */
  askAgain?: string;
  /** Fact checks (the day as it is), each with its own retry wording and its own floor. Run after `forbid` and `refuse`. */
  checks?: ReplyCheck[];
  log?: (...args: unknown[]) => void;
}

/**
 * The retry when the model claimed a change it did not make. PLAIN_TURN_NUDGE
 * is for a turn that said NOTHING; this is for one that said too much, and the
 * difference has to be in the words or the retry repeats the offence.
 */
export const PLAIN_CLAIM_NUDGE =
  "(System: your last turn told them their plan or their day had already been changed. It has not been. You called no tool this turn, so nothing was written anywhere and nothing on their screen has moved. Answer them again now, in your own voice, WITHOUT claiming any change has happened. If they want something changed, say what you can do and offer to do it — never report it as done.)";

export async function resolvePlainReply(opts: PlainReplyOptions): Promise<ToolReplyResult> {
  const log = opts.log ?? (() => {});
  const forbid = opts.forbid ?? [];
  const checks = opts.checks ?? [];
  // WHY A TEXT IS REFUSED, AND WHAT THE RETRY AND THE LAST RESORT SAY FOR THAT REASON. A plan claim and a
  // wrong description of the day are different untruths and need different words, or the retry repeats one.
  const refusal = (t: string): { why: string; nudge: string; floor: string | undefined; strip?: (t: string) => string } | null => {
    const why = guardReason(t, [], forbid) ?? (opts.refuse ? opts.refuse(t) : null);
    if (why) return { why, nudge: opts.nudge ?? PLAIN_CLAIM_NUDGE, floor: opts.refusedFloor };
    const checked = firstCheckRefusal(t, checks);
    return checked ? { why: checked.why, nudge: checked.check.nudge(checked.why), floor: checked.check.floor, strip: checked.check.strip } : null;
  };
  /** The draft with only its bad sentences gone, when that passes every check and still says something. */
  const trimmed = (t: string): string | null => {
    let out = t;
    for (let i = 0; i < 3; i++) {
      const r = refusal(out);
      if (!r) return out;
      const next = r.strip ? r.strip(out) : "";
      if (!next || next === out) return null;
      out = next;
    }
    return refusal(out) ? null : out;
  };
  const drafts: string[] = [];

  let refused = false;
  let refusedFloor: string | undefined = undefined;
  let nudge = opts.silentNudge ?? PLAIN_TURN_NUDGE;
  const own = sanitizeReply(textOf(opts.firstParts));
  if (own) {
    // THE ONE CHECK THAT WAS MISSING. guardReason already existed, already
    // exported, already ran on every tool turn — it had simply never been
    // pointed at this path, the one where the model is unsupervised.
    const r = refusal(own);
    if (!r) return { reply: own, source: "first_leg", legs: 0 };
    refused = true;
    refusedFloor = r.strip ? undefined : r.floor;
    if (r.strip) drafts.push(own);
    // A SILENT TURN AND A REFUSED ONE NEED DIFFERENT WORDS. Retrying a false
    // claim with "you produced no message at all" tells the model something
    // untrue about itself and invites the same sentence straight back.
    nudge = r.nudge;
    log("plain-reply: first-leg text refused", { why: r.why, text: own.slice(0, 160) });
  }

  let legs = 0;
  for (let attempt = 0; attempt < 2; attempt++) {
    legs++;
    const leg = await opts.callGemini(
      [...opts.contents, { role: "user", parts: [{ text: nudge }] }],
      false,
    );
    if (!leg.ok) {
      // Transport failure is retried once; an ok-but-silent answer is a model
      // choice that the same input would only repeat, so that is not.
      log("plain-reply: retry failed", { status: leg.status, error: leg.errorText });
      continue;
    }
    const dropped = callsOf(leg.parts);
    if (dropped.length > 0) log("plain-reply: retry returned calls with tools off — dropped", dropped.map((c) => c.name));
    const text = sanitizeReply(textOf(leg.parts));
    if (text) {
      const r = refusal(text);
      if (!r) return { reply: text, source: "round_trip", legs };
      // Twice is enough. The floor is server-authored and cannot claim
      // anything, which is the whole point of having one.
      refused = true;
      refusedFloor = r.strip ? undefined : r.floor;
      if (r.strip) drafts.unshift(text);
      log("plain-reply: retry refused by guard", { why: r.why, text: text.slice(0, 160) });
      break;
    }
    log("plain-reply: retry said nothing either");
    break;
  }
  // A CHECK THAT IS NOT ABOUT SAFETY NEVER REPLACES THE ANSWER: the coach's better draft without the bad sentence, else
  // his question asked once more, else the last resort.
  if (!refusedFloor) {
    for (const d of drafts) { const t = trimmed(d); if (t) return { reply: t, source: "round_trip", legs }; }
    if (opts.askAgain) {
      legs++;
      const leg = await opts.callGemini([...opts.contents, { role: "user", parts: [{ text: opts.askAgain }] }], false);
      const text = leg.ok ? sanitizeReply(textOf(leg.parts)) : "";
      const t = text ? trimmed(text) : null;
      if (t) return { reply: t, source: "round_trip", legs };
    }
  }
  // A REFUSED TURN GETS A DIFFERENT LAST RESORT. "I'm not sure I followed
  // that one" is right for a model that said nothing and wrong for one that
  // said too much — she was perfectly clear, and blaming her for it would be
  // the app's second mistake in the same turn.
  return { reply: refused && refusedFloor ? refusedFloor : opts.floor, source: "floor", legs };
}
