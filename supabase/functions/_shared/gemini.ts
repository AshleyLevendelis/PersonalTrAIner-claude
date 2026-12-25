// Shared across every edge function that calls the Gemini API
// (chat-gemini, macro-calibration, generate-meals) — gemini-2.5-flash was
// retired for new API keys (404: "no longer available to new users"), so
// this is the one place to bump when Google retires the next one.
export const GEMINI_MODEL = "gemini-3.5-flash";

/**
 * ONE SHORT LINE FROM THE COACH: a reminder or the chat opener (her ruling
 * 6 Nov 2026, "Coach writes, app checks"). Never a throw: the caller sends its
 * fixed sentence instead, and reminder-writer.ts checks every word of whatever
 * comes back. A failure says WHY (22 Dec 2026, "how often and why"): no_key,
 * timeout, http_<code>, cut_off, empty or error.
 */
export async function coachLine(prompt: string, timeoutMs = 8000, opts: { maxTokens?: number; temperature?: number; model?: string } = {}): Promise<{ text: string | null; why?: string; cutOff?: boolean }> {
  const key = Deno.env.get("GEMINI_KEY") || Deno.env.get("VITE_GEMINI_KEY");
  if (!key) return { text: null, why: "no_key" };
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), timeoutMs);
  try {
    const res = await fetch(
      `https://generativelanguage.googleapis.com/v1beta/models/${opts.model ?? GEMINI_MODEL}:generateContent?key=${key}`,
      {
        method: "POST",
        signal: ctrl.signal,
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          contents: [{ role: "user", parts: [{ text: prompt }] }],
          // A short text: thinking off so it cannot eat the small budget (generate-meals' finding).
          generationConfig: { temperature: opts.temperature ?? 0.9, maxOutputTokens: opts.maxTokens ?? 200, thinkingConfig: { thinkingBudget: 0 } },
        }),
      },
    );
    if (!res.ok) return { text: null, why: `http_${res.status}` };
    const data = await res.json();
    // THE USAGE LINE (his ruling (A), 6 Dec 2026): the second-pass calls report theirs too. They carry no system
    // instruction and are well under the cache minimum, so `cached` is expected to read 0 here.
    const u = data?.usageMetadata ?? {};
    console.log(`usage short-call prompt=${u.promptTokenCount ?? 0} cached=${u.cachedContentTokenCount ?? 0} output=${u.candidatesTokenCount ?? 0} thinking=${u.thoughtsTokenCount ?? 0}`);
    const parts = data?.candidates?.[0]?.content?.parts ?? [];
    const text = parts.map((p: { text?: string }) => p.text ?? "").join("").trim();
    const cutOff = data?.candidates?.[0]?.finishReason === "MAX_TOKENS";
    if (!text) return { text: null, why: cutOff ? "cut_off" : "empty" };
    return { text, cutOff };
  } catch {
    return { text: null, why: ctrl.signal.aborted ? "timeout" : "error" };
  } finally {
    clearTimeout(timer);
  }
}

/** The words alone, or null: the second-pass callers (the editor, the summary), which have their own checks. */
export async function coachShortLine(prompt: string, timeoutMs = 8000, opts: { maxTokens?: number; temperature?: number; model?: string } = {}): Promise<string | null> {
  return (await coachLine(prompt, timeoutMs, opts)).text;
}

/** For a message sent as it stands (a reminder, the opener): half a sentence is a failure, not a message. */
export async function coachMessageLine(prompt: string, timeoutMs = 8000): Promise<{ text: string | null; why?: string }> {
  const r = await coachLine(prompt, timeoutMs);
  return r.cutOff ? { text: null, why: "cut_off" } : { text: r.text, why: r.why };
}
