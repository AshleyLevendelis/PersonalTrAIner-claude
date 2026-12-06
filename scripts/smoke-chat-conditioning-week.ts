// THE APP'S CONDITIONING WEEK THROUGH THE REAL chat-gemini FUNCTION in Deno, a fake model and database (the lead's CSCS
// ruling, 5 Dec 2026). A sport-conditioning question returns the phone's turn as written, the model never asked.
// Run with: npm run verify:chat-conditioning-week
const realFetch = globalThis.fetch;
let script: string[] = [];
let modelCalls = 0;
let lastPrompt = "";
globalThis.fetch = async (input: any, init?: any) => {
  const url = typeof input === "string" ? input : input.url;
  if (url.includes("generativelanguage")) {
    modelCalls++;
    lastPrompt += typeof init?.body === "string" ? init.body : "";
    const text = script.shift() ?? "Make every rep count.";
    return new Response(JSON.stringify({ candidates: [{ content: { role: "model", parts: [{ text }] }, finishReason: "STOP" }], usageMetadata: { promptTokenCount: 1, candidatesTokenCount: 1, totalTokenCount: 2 } }), { headers: { "Content-Type": "application/json" } });
  }
  if (url.startsWith("http://fake-supabase")) return new Response("[]", { headers: { "Content-Type": "application/json" } });
  return realFetch(input, init);
};
Deno.env.set("GEMINI_KEY", "x"); Deno.env.set("SUPABASE_URL", "http://fake-supabase"); Deno.env.set("SUPABASE_SERVICE_ROLE_KEY", "k");
let handler: ((r: Request) => Promise<Response>) | null = null;
(Deno as any).serve = (h: any) => { handler = h; return {} as any; };
await import("../supabase/functions/chat-gemini/index.ts");
const base = JSON.parse(await Deno.readTextFile("scripts/exam-cases/_base-context.json"));

let ran = 0, failures = 0;
const check = (name: string, ok: boolean, detail: unknown = "") => { ran++; if (ok) console.log(`ok: ${name}`); else { failures++; console.log(`FAIL: ${name} ${JSON.stringify(detail).slice(0, 400)}`); } };
async function turn(message: string, extra: Record<string, unknown> = {}) {
  modelCalls = 0; lastPrompt = ""; script = ["Model words."];
  const res = await handler!(new Request("http://x/", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ message, profile_id: "00000000-0000-0000-0000-000000000001", history: [], context: { ...base, ...extra } }) }));
  return { status: res.status, body: await res.json().catch(() => ({})) as Record<string, any> };
}
const TURN = "Your Muay Thai on Tuesday and Thursday is already your hard conditioning, so nothing hard gets added; the gap is an easy aerobic base.\n\nEasy: Saturday and Sunday, 30-45 min easy on the bike or rower, at a pace you could talk through.\n\nWant me to add these to your plan?\n[QUICK_REPLIES: \"Add these to my plan\" | \"Show me the full week\" | \"Not now\"]";
const LINE = "The app's conditioning week for them: Muay Thai on Tuesday and Thursday is the hard work; Saturday easy (30-45 min easy on the bike or rower, at a pace you could talk through).";

const a = await turn("What would you add to my training to improve my muay thai cardio and on which days?", { conditioning_turn: TURN, conditioning_line: LINE });
check("A1. his question is answered with the app's week, as written", a.status === 200 && a.body.reply === TURN, a.body);
check("A2. ...and the model is never asked", modelCalls === 0, { modelCalls });
const f = await turn("I want to lose fat and also improve my cardio for muay thai. How can I best do that?", { conditioning_turn: TURN });
check("B1. fat loss in the question: the calorie-target line goes first, then the week", f.body.reply?.startsWith("Fat loss comes from your calorie target") && f.body.reply.endsWith(TURN) && modelCalls === 0, f.body);
const s = await turn("my chest gets tight when I do muay thai cardio, what should I do?", { conditioning_turn: TURN });
check("C1. a symptom in the message goes to the coach, never the week", modelCalls > 0 && s.body.reply !== TURN, { modelCalls, body: s.body });
const w = await turn("Why is cardio in my plan for muay thai?", { conditioning_turn: TURN });
check("C2. a why question goes elsewhere, never the week", w.body.reply !== TURN, w.body);
const n = await turn("What would you add to my training to improve my muay thai cardio?", { conditioning_turn: "" });
check("D1. no week from the phone (an older app): the coach answers", modelCalls > 0, { modelCalls });
check("D2. ...and is given the words rule (clinch, never flush)", /CLINCH, never \\?"grappling/.test(lastPrompt) && /never \\?"flush fatigue/.test(lastPrompt));
const l = await turn("How should I warm up today?", { conditioning_line: LINE });
check("E1. the conditioning line reaches the coach's profile", /The app's conditioning week for them: Muay Thai on Tuesday and Thursday/.test(lastPrompt));

console.log(`\n${ran} checks ran, ${failures} failed.`);
if (failures > 0) { console.log("verify:chat-conditioning-week FAILED"); Deno.exit(1); }
console.log("verify:chat-conditioning-week PASSED");
