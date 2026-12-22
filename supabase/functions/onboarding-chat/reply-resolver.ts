// ---------------------------------------------------------------------------
// The reply guarantee for onboarding-chat: whatever the model does — answers
// with bare tool calls, returns an empty candidate, leaks tool-call syntax as
// text, or fails an HTTP leg — the resolved turn ALWAYS carries non-empty
// reply text. The client's dead-air fallback (printing a slot's raw form
// question) still exists as defense in depth, but nothing the model can emit
// reaches it any more.
//
// Why this is code and not prompt: a previous session measured that the
// prompt's "react every turn" rule was the only thing keeping the model
// emitting text at all — loosening it for voice made 4 of 7 turns come back
// with zero text. The rule was load-bearing for RELIABILITY, not tone. This
// module carries that load instead, so the prompt is free to stop demanding
// a graded reaction to every answer (see docs/PLAN-guaranteed-reply-text.md).
//
// This file is imported by index.ts (Deno) AND by
// scripts/test-onboarding-reply-guarantee.ts (Node/tsx), which is the whole
// point of it being a separate module: the recovery chain is gate-tested
// against every measured failure shape with a mocked model, something the
// Deno.serve handler can't be. Keep it free of Deno APIs and jsr imports.
// ---------------------------------------------------------------------------

export {
  callsOf,
  sanitizeReply,
  textOf,
  type GeminiFunctionCall,
  type GeminiLegCaller,
  type GeminiLegResult,
  type GeminiPart,
} from "../_shared/gemini-parts.ts";
import { cleanSetupReply } from "../_shared/setup-reply-clean.ts";
import {
  callsOf,
  sanitizeReply,
  textOf,
  type GeminiLegCaller,
  type GeminiPart,
} from "../_shared/gemini-parts.ts";

export interface ClientAction {
  name: string;
  args: Record<string, unknown>;
}

export interface SlotCatalogEntry {
  key: string;
  question: string;
  control: string;
  required: boolean;
  /** True when this slot can never hold a plan up. See the client-side
   *  SlotCatalogEntry in src/lib/onboarding-slots.ts for why it exists. */
  neverBlocks?: boolean;
  values?: { value: string; label: string }[];
  min?: number;
  max?: number;
}

// The part vocabulary, the leg shape, textOf/callsOf and sanitizeReply moved
// to _shared/gemini-parts.ts on 8 Sep 2026 so chat-gemini's tool-reply.ts
// shares one copy; re-exported above so nothing that imported them from
// here has to change.

const RECORDED_NUDGE =
  "(System: the answers are recorded and the app has already shown the user a confirmation for each. NO CHIPS ARE ON SCREEN YET — a present_slot you called without saying anything was not shown, because chips only ever appear under a question you ask in words. Now write your actual turn to them — pick the conversation up and carry it forward. Two to four sentences, one paragraph, no lists, no \"let me know\" ending, and do not repeat the recorded values back at them. If your turn asks a closed-set question, call present_slot in this same turn for THAT question — the one your sentence asks, not the one you had in mind a moment ago.)";

// What a present_slot is told when the leg that called it said nothing. The
// other calls are simply "recorded"; this one is not, and saying so is what
// gives the next leg a reason to ask for the chips that fit its own words.
const PRESENT_NOT_SHOWN =
  "not shown — chips only appear under a question you ask in words. Ask the question, and call present_slot again in this same turn for the question you actually ask.";

// The text-only leg has no tools, so a "call present_slot" sentence could
// only be obeyed by leaking call syntax as text — these say the opposite.
// It cannot ask for chips itself. The chips an earlier, silent leg asked for
// are still forwarded (after any from the leg that spoke — see resolveReply),
// and the CLIENT shows them only if this leg's sentence asks that question
// (src/lib/onboarding-chip-match.ts); there is no second model call to
// recover them. Two variants because the leg is reached from two different
// situations: after a round trip whose calls are already confirmed to the
// user, or after a first turn that carried nothing at all.
const TEXT_ONLY_RECORDED_NUDGE =
  "(System: plain text only on this attempt — tool calls are unavailable and anything that looks like one will be discarded. Anything you already recorded has been confirmed to the user by the app. Write your turn to them now: pick the conversation up and carry it forward. Two to four sentences, one paragraph, no lists, and do not repeat recorded values back at them.)";

const TEXT_ONLY_EMPTY_NUDGE =
  "(System: your last turn came back empty — the user is looking at silence. Plain text only on this attempt: tool calls are unavailable and anything that looks like one will be discarded. Write your turn to them now — pick the conversation up and carry it forward. Two to four sentences, one paragraph, no lists.)";

/** "session_duration" and "sessionDuration" are one question: the model writes both, and the screen accepts both. */
const plainKey = (k: unknown) => String(k ?? "").replace(/_/g, "").toLowerCase();

const FLOOR_LEADS = [
  "Right, next thing I need —",
  "Let's keep going —",
  "One more for you —",
] as const;

/** Rotates the floor's opener so consecutive fallbacks don't read as a stuck record. */
const floorLead = (seed: number) => FLOOR_LEADS[Math.abs(seed) % FLOOR_LEADS.length];

/**
 * The deterministic floor: composes a reply from state alone, for the turn
 * where every model leg came back empty or failed. One warm clause plus the
 * slot's canonical question — near-form voice, deliberately: it must not
 * depend on the model, and it is reached only after three model attempts.
 *
 * The slot it asks about is pinned by any present_slot already collected
 * this turn (its chips will attach to this text — asking a DIFFERENT
 * question would put chips under the wrong words, which is worse than no
 * chips). Failing that, the first still-remaining slot, with present_slot
 * appended when that slot renders chips. With nothing left to ask, a
 * wrap-up line plus complete_onboarding — the client re-validates and
 * refuses an early completion, so this cannot skip a question; it exists
 * because a guaranteed-non-empty reply makes the client's own
 * "nothing-visible → finish anyway" branch unreachable, and finish must
 * stay reachable.
 */
export function floorReply(
  catalog: SlotCatalogEntry[],
  remaining: string[],
  actions: ClientAction[],
  variantSeed = 0,
): { reply: string; extraActions: ClientAction[] } {
  const entryOf = (key: unknown) =>
    typeof key === "string" ? catalog.find((c) => c.key === key) : undefined;
  const lead = floorLead(variantSeed);

  const presented = actions.find((a) => a.name === "present_slot");
  const presentedEntry = presented ? entryOf(presented.args?.slot_key) : undefined;
  if (presentedEntry) {
    return { reply: `${lead} ${presentedEntry.question}`, extraActions: [] };
  }

  const nextEntry = remaining.map(entryOf).find(Boolean);
  if (nextEntry) {
    const chippable = nextEntry.control === "single" || nextEntry.control === "multi";
    return {
      reply: `${lead} ${nextEntry.question}`,
      extraActions: chippable ? [{ name: "present_slot", args: { slot_key: nextEntry.key } }] : [],
    };
  }

  const alreadyCompleting = actions.some((a) => a.name === "complete_onboarding");
  return {
    reply: "That's everything I needed — let's take a look at what we've got.",
    extraActions: alreadyCompleting ? [] : [{ name: "complete_onboarding", args: {} }],
  };
}

/**
 * Resolves the first Gemini leg's parts into a { reply, actions } pair whose
 * reply is guaranteed non-empty. At most 3 further model calls, in order:
 *
 *   1. Function-response round trip (only when the first leg made calls) —
 *      the protocol's own answer to a tool-calling turn with no prose:
 *      feed the calls' results back and let the model produce its
 *      natural-language turn. The calls are pure client instructions here
 *      (this function owns no state), so every response is simply
 *      "recorded" — the point of the round trip is the prose, not the
 *      payload. Further calls it makes are merged in (deduped — a repeated
 *      present_slot renders a second copy of the same question).
 *   2. Text-only leg, tools removed — given tools, the model can answer
 *      with calls again and still say nothing (measured at roughly a third
 *      of round-trip turns). Taking the tools away removes the option.
 *   3. One retry of the text-only leg, ONLY on a transport/HTTP failure —
 *      an ok-but-empty response is a model choice a same-input retry just
 *      repeats, so that is not retried.
 *
 * Then the deterministic floor. Every leg's text passes through
 * sanitizeReply before it counts as a reply, so a leak-shaped answer keeps
 * the chain going instead of shipping as silence.
 *
 * THE SAME-LEG RULE FOR CHIPS (9 Oct 2026, test log H14). The words and the
 * chips used to be merged into one flat list with no record of which leg
 * produced what, so leg 1's present_slot("mealsPerDay") ended up under leg
 * 2's "how old are you, and what are your current height and weight?". Now:
 *
 *   - a present_slot from the leg that WROTE THE REPLY comes first;
 *   - a present_slot from a leg that said nothing is answered "not shown"
 *     (so the next leg knows to ask again for its own question) and is
 *     forwarded only AFTER those, as a fallback;
 *   - the client reads the reply and shows a card only when the sentence asks
 *     that card's question. That check, not this ordering, is the guarantee:
 *     ordering decides which RIGHT chips win, never whether wrong ones show.
 *
 * The fallback is kept rather than dropped because a third of round trips
 * end on the tools-less leg, which cannot ask for chips at all; dropping the
 * earlier request there would lose chips that were right.
 */
export async function resolveReply(opts: {
  firstParts: GeminiPart[];
  contents: unknown[];
  callGemini: GeminiLegCaller;
  catalog: SlotCatalogEntry[];
  remaining: string[];
  /** Varies the deterministic floor's opener between turns — pass the turn count. */
  variantSeed?: number;
  log?: (...args: unknown[]) => void;
}): Promise<{ reply: string; actions: ClientAction[] }> {
  const { firstParts, contents, callGemini, catalog, remaining, variantSeed = 0 } = opts;
  const log = opts.log ?? (() => {});
  // WHAT THE MODEL WROTE TO ITSELF NEVER REACHES HIM (his fresh setup, 21 Dec 2026: "STILL UNKNOWN: mealsPerDay, ...
  // (Wait, let me present gender)" on screen). Every leg's text is cleaned (setup-reply-clean.ts: internal labels and
  // names, stage directions, bullets, and every question after the first). A leg whose text was MOSTLY debris is not
  // trusted at all: the turn goes straight to the floor, which asks the app's own question for the slot.
  const slotKeys = catalog.map((c) => c.key);
  let debrisSeen = false;
  const sanitizeLeg = (raw: string): string => {
    const first = sanitizeReply(raw);
    if (!first) return "";
    const cleaned = cleanSetupReply(first, slotKeys);
    if (cleaned.mostlyDebris) {
      debrisSeen = true;
      log("onboarding-chat: reply was mostly internal notes; using the app's question", JSON.stringify(first).slice(0, 300));
      return "";
    }
    return cleaned.text;
  };

  // Unlike chat-gemini's per-tool dispatch, every functionCall here is a
  // pure instruction for the client (which owns validation and all writes)
  // — so the whole set passes through in order, alongside any text.
  let reply = sanitizeLeg(textOf(firstParts));
  const firstCalls = callsOf(firstParts);
  // One leg wrote the words and made the calls: nothing to reconcile.
  if (reply) return { reply, actions: firstCalls.map((c) => ({ name: c.name, args: c.args ?? {} })) };

  const isPresent = (c: { name: string }) => c.name === "present_slot";
  const actions: ClientAction[] = [];
  // present_slot requests, kept apart from everything else until the end:
  // `spoken` came from the leg whose words are the reply, `silent` from a leg
  // that said nothing.
  const spoken: ClientAction[] = [];
  const silent: ClientAction[] = [];
  const mergeCalls = (parts: GeminiPart[], wroteTheReply: boolean) => {
    for (const c of callsOf(parts)) {
      const action = { name: c.name, args: c.args ?? {} };
      if (isPresent(c)) {
        (wroteTheReply ? spoken : silent).push(action);
        continue;
      }
      // Drop what an earlier leg already asked for. Keyed on the slot for the
      // slot tools, and on the whole call for the ones that have no slot
      // (record_context_fact, record_goal): keying those on a slot_key they
      // do not carry made every later one look like a repeat of the first,
      // so a second, different fact from a later leg was silently lost.
      const dup = actions.some((a) =>
        a.name === action.name &&
        ("slot_key" in action.args || "slot_key" in a.args
          ? a.args.slot_key === action.args.slot_key
          : JSON.stringify(a.args) === JSON.stringify(action.args))
      );
      if (!dup) actions.push(action);
    }
  };
  mergeCalls(firstParts, false);
  /** The chips to forward, most trusted first, one per slot. */
  const presentsInOrder = (): ClientAction[] => {
    const seen = new Set<unknown>();
    return [...spoken, ...[...silent].reverse()].filter((a) => {
      if (seen.has(a.args.slot_key)) return false;
      seen.add(a.args.slot_key);
      return true;
    });
  };

  // The transcript the recovery legs continue from. With calls: the round
  // trip described above, then the with-tools leg. Without calls there is
  // nothing to resolve and nothing to round-trip — the model returned an
  // entirely empty turn (empty candidate, safety stop, or a "nothing to
  // say" judgement), which used to skip recovery altogether and ship "" —
  // so it goes straight to the text-only leg, with a nudge that says so.
  const baseTurns: unknown[] = firstCalls.length > 0
    ? [
      ...contents,
      { role: "model", parts: firstCalls.map((functionCall) => ({ functionCall })) },
      {
        role: "user",
        parts: firstCalls.map((c) => ({
          functionResponse: {
            name: c.name,
            response: { status: isPresent(c) ? PRESENT_NOT_SHOWN : "recorded" },
          },
        })),
      },
    ]
    : [...contents];
  const withNudge = (nudge: string): unknown[] => [
    ...baseTurns,
    { role: "user", parts: [{ text: nudge }] },
  ];

  if (firstCalls.length > 0 && !debrisSeen) {
    const followUp = await callGemini(withNudge(RECORDED_NUDGE), true);
    if (followUp.ok) {
      reply = sanitizeLeg(textOf(followUp.parts));
      mergeCalls(followUp.parts, !!reply);
    } else {
      log("onboarding-chat: follow-up leg failed", followUp.status, followUp.errorText);
    }
  }

  if (!reply && !debrisSeen) {
    const forcedTurns = withNudge(
      firstCalls.length > 0 ? TEXT_ONLY_RECORDED_NUDGE : TEXT_ONLY_EMPTY_NUDGE,
    );
    for (let attempt = 0; attempt < 2; attempt++) {
      const forced = await callGemini(forcedTurns, false);
      if (forced.ok) {
        reply = sanitizeLeg(textOf(forced.parts));
        break; // ok-but-empty is a model choice, not a fault — no retry.
      }
      log("onboarding-chat: text-only leg failed", forced.status, forced.errorText);
    }
  }

  if (!reply) {
    // The floor pins its own question to the first chips already asked for
    // (see floorReply), so it is handed them here and only that one request
    // goes out — its sentence asks exactly that question.
    // NEVER A QUESTION THIS TURN JUST ANSWERED (22 Dec 2026): `remaining` was counted before the turn's own set_slot, so
    // the floor asked "Where will you be training?" straight under the tick for "Full gym".
    const settled = new Set(actions.filter((a) => a.name === "set_slot" || a.name === "decline_slot").map((a) => plainKey(a.args.slot_key)));
    const held = presentsInOrder().filter((a) => !settled.has(plainKey(a.args.slot_key)));
    const floor = floorReply(catalog, remaining.filter((k) => !settled.has(plainKey(k))), [...actions, ...held], variantSeed);
    reply = floor.reply;
    // ...unless the floor had to ask something else (the request named a slot
    // the catalog does not have), in which case it brings its own.
    const floorAsksItsOwn = floor.extraActions.some(isPresent);
    actions.push(...(floorAsksItsOwn ? [] : held.slice(0, 1)), ...floor.extraActions);
    // Loud on purpose: every firing means three model legs produced nothing.
    // If this line shows up often in the function logs, the model or the
    // prompt has regressed and the floor is papering over it.
    log("onboarding-chat: deterministic reply floor used", {
      hadCalls: firstCalls.length > 0,
      remainingCount: remaining.length,
    });
    return { reply, actions };
  }

  return { reply, actions: [...actions, ...presentsInOrder()] };
}
