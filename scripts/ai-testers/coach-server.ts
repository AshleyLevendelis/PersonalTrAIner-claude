// ---------------------------------------------------------------------------
// AI TESTERS, LAYER 3: the REAL chat-gemini handler, served on localhost, talking to the REAL Gemini model.
//
// Started by run-coach.ts (Node), which plays the questions against it. Deno, like verify:chat-hello-dec4, because the
// function is Deno code; served over HTTP so the Node runner can use the coach exam's own Node-side functions (the
// app's answers before the coach, the hard rules) without a second copy.
//
// THE MODEL IS REAL; THE DATABASE IS NOT. Every request to generativelanguage.googleapis.com goes out through the
// session's proxy, which injects the key (the handler puts its key in the URL, so the placeholder query key is taken
// off; Google rejects a bad query key even when the header is good, measured 4 Dec 2026). Every database call goes to
// a fake that returns no rows: the handler's own reads (memory, chat summary) find nothing, and NOTHING is written
// anywhere. The context the app would send carries everything the coach is told about the person.
//
// A CALL CAP, so a runaway loop cannot spend money: past AI_MAX_MODEL_CALLS the fake answers 429 and the turn fails
// in transport, which the runner reports and stops on.
// ---------------------------------------------------------------------------
const PORT = Number(Deno.env.get("AI_COACH_PORT") ?? "8787");
const MAX_CALLS = Number(Deno.env.get("AI_MAX_MODEL_CALLS") ?? "400");
const realFetch = globalThis.fetch;
const stats = { modelCalls: 0, modelErrors: 0, refusedOverCap: 0, promptTokens: 0, cachedTokens: 0, outputTokens: 0, thinkingTokens: 0, dbCalls: 0 };
// EVERY MODEL CALL'S USAGE, in order (6 Dec 2026, the cost runlist): the runner reads the calls a turn made and keeps
// them on the turn, so a cost table is the model's own counts (cachedContentTokenCount included), never an estimate.
// `tools` marks the coach's main call (it sends the tool list); the rest are the short calls (voice pass, offers).
const calls: { i: number; tools: boolean; thinkingBudget: number | null; prompt: number; cached: number; output: number; thinking: number; status: number }[] = [];

globalThis.fetch = async (input: any, init?: any) => {
  const url = typeof input === "string" ? input : input instanceof URL ? input.href : input.url;
  if (url.includes("generativelanguage.googleapis.com")) {
    if (stats.modelCalls >= MAX_CALLS) {
      stats.refusedOverCap++;
      return new Response(JSON.stringify({ error: { code: 429, message: "ai-testers call cap reached" } }), { status: 429, headers: { "Content-Type": "application/json" } });
    }
    stats.modelCalls++;
    const u = new URL(url);
    u.searchParams.delete("key");
    let body: any = null;
    try { body = typeof init?.body === "string" ? JSON.parse(init.body) : null; } catch { /* not JSON */ }
    const res = await realFetch(u.href, init);
    if (!res.ok) stats.modelErrors++;
    try {
      const m = (await res.clone().json())?.usageMetadata ?? {};
      const rec = { i: calls.length, tools: Array.isArray(body?.tools) && body.tools.length > 0, thinkingBudget: body?.generationConfig?.thinkingConfig?.thinkingBudget ?? null,
        prompt: m.promptTokenCount ?? 0, cached: m.cachedContentTokenCount ?? 0, output: m.candidatesTokenCount ?? 0, thinking: m.thoughtsTokenCount ?? 0, status: res.status };
      calls.push(rec);
      stats.promptTokens += rec.prompt; stats.cachedTokens += rec.cached; stats.outputTokens += rec.output; stats.thinkingTokens += rec.thinking;
    } catch { calls.push({ i: calls.length, tools: false, thinkingBudget: null, prompt: 0, cached: 0, output: 0, thinking: 0, status: res.status }) }
    return res;
  }
  if (url.startsWith("http://fake-supabase")) {
    stats.dbCalls++;
    return new Response("[]", { headers: { "Content-Type": "application/json" } });
  }
  return realFetch(input, init);
};

Deno.env.set("GEMINI_KEY", "proxy-injected");
Deno.env.set("SUPABASE_URL", "http://fake-supabase");
Deno.env.set("SUPABASE_SERVICE_ROLE_KEY", "fake");
const realServe = Deno.serve;
let handler: ((r: Request) => Promise<Response>) | null = null;
(Deno as any).serve = (h: any) => { handler = h; return {} as any; };
await import("../../supabase/functions/chat-gemini/index.ts");
(Deno as any).serve = realServe;
if (!handler) { console.error("chat-gemini did not register a handler"); Deno.exit(1); }

realServe({ port: PORT, hostname: "127.0.0.1", onListen: () => console.log(`coach-server listening on ${PORT} (cap ${MAX_CALLS} model calls)`) }, async (req) => {
  const u = new URL(req.url);
  if (u.pathname === "/__stats") return new Response(JSON.stringify(stats), { headers: { "Content-Type": "application/json" } });
  if (u.pathname === "/__calls") return new Response(JSON.stringify(calls.slice(Number(u.searchParams.get("from") ?? "0"))), { headers: { "Content-Type": "application/json" } });
  return await handler!(req);
});
