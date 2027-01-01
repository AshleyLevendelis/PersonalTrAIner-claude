// HIS LIVE REPORT OF 4 DEC 2026, through the REAL chat-gemini function in Deno, with a fake model and a fake database.
//   A. "Why is ankle alphabet a warm up on my upper pull & Core day?" with no reason about HIM: the APP answers (it
//      cannot see why, and offers the swap), and the model is never asked, so it cannot invent a story.
//   B. A reason about him (the main lift) goes to the model as the app's reason, in the prompt.
//   D. The coach is told the hello already asked (ALREADY ASKED TODAY); no code rewrites its reply (the lead's second review).
// Run with: npm run verify:chat-hello-dec4
const realFetch = globalThis.fetch;
let script: string[] = [];
let modelCalls = 0;
let lastPrompt = "";
globalThis.fetch = async (input: any, init?: any) => {
  const url = typeof input === "string" ? input : input.url;
  if (url.includes("generativelanguage")) {
    // The one-word health question beside the main call (health-check.ts): nothing about his health here.
    if (String(init?.body).includes("HEALTH CHECK ON ONE MESSAGE.")) return new Response(JSON.stringify({ candidates: [{ content: { parts: [{ text: "no" }] }, finishReason: "STOP" }] }), { headers: { "Content-Type": "application/json" } });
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
const check = (name: string, ok: boolean, detail: unknown = "") => { ran++; if (ok) console.log(`ok: ${name}`); else { failures++; console.log(`FAIL: ${name} ${JSON.stringify(detail).slice(0, 300)}`); } };
const WHY = [
  { name: "Ankle Alphabet", day: "Friday", focus: "Upper Pull & Core", reason: "Part of the warm-up, to get you ready for the work. Takes the ankle through its range in every direction without putting bodyweight on it.", specific: false },
  { name: "Chin-Ups", day: "Friday", focus: "Upper Pull & Core", reason: "The main lift of the day: the session is built around it, and it moves on week by week.", specific: true },
];
async function turn(message: string, replies: string[], extra: Record<string, unknown> = {}) {
  script = replies;
  modelCalls = 0;
  lastPrompt = "";
  const res = await handler!(new Request("http://x/", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ message, profile_id: "00000000-0000-0000-0000-000000000001", history: [], context: { ...base, why_in_plan: WHY, ...extra } }) }));
  return { status: res.status, body: await res.json().catch(() => ({})) as Record<string, any> };
}
const STORY = "Your ankles took a beating from yesterday's heavy squats, lunges, and suitcase carries. Getting blood moving through your feet aids overall recovery.";

const a = await turn("Why is ankle alphabet a warm up on my upper pull & Core day?", [STORY]);
check("A1. his question gets the app's answer: it can't see why, and won't guess", a.status === 200 && /doesn't say why it picked Ankle Alphabet for your Upper Pull & Core day/.test(a.body.reply ?? "") && /won't guess/.test(a.body.reply ?? ""), a.body);
check("A2. ...with the swap offered on a button", /\[QUICK_REPLIES: "Swap Ankle Alphabet" \| "Keep it"\]/.test(a.body.reply ?? ""), a.body);
check("A3. ...and the model was never asked, so no story", modelCalls === 0 && !/beating|blood|recovery/i.test(a.body.reply ?? ""), { modelCalls, reply: a.body.reply });

const b = await turn("Why are chin-ups in my plan today?", ["The main lift of the day: the session is built around chin-ups."], { day_of_week: "Friday" });
check("B1. a reason about him goes to the coach", modelCalls > 0 && b.status === 200, { modelCalls, body: b.body });
check("B2. ...as the app's own reason, in the prompt", /WHY CHIN-UPS IS IN HIS PLAN, the app's own reason/.test(lastPrompt) && /The main lift of the day/.test(lastPrompt));
check("B3. ...with the rule against a story of its own", /NEVER A STORY OF YOUR OWN FOR WHY AN EXERCISE IS IN THEIR PLAN/.test(lastPrompt));

const c = await turn("Why does ankle alphabet hurt in my warm up?", ["Stop if it's sharp. Where do you feel it?"]);
check("C1. a question about pain is never given the plan line: it reaches the coach", modelCalls > 0 && !/won't guess/.test(c.body.reply ?? ""), { modelCalls, body: c.body });

const REPEAT = "Today is about quality pulls: full hang on every Chin-Up. How's your energy feeling heading into this session?\n[QUICK_REPLIES: \"Feeling good\" | \"A bit tired\" | \"Short on time\"]";
const asked = { feeling_asked_today: { question: "Feeling good for it?", clock: "5:49 AM", answer: null } };
const d = await turn("What should I focus on today to get the most out of my workout?", [REPEAT], asked);
check("D1. the coach's reply leaves the real door as written: the exit-door feeling guard was removed (the lead's second review)", d.status === 200 && /energy/i.test(d.body.reply ?? "") && /full hang/.test(d.body.reply ?? ""), d.body);
check("D2. ...and the coach was told, in its CONTEXT", /ALREADY ASKED TODAY: at 5:49 AM today he was asked \\?"Feeling good for it\?/.test(lastPrompt));

const TIMER = "Starting a 40-second timer for you now. The stopwatch will run for 40 seconds — use it for your rest between sets or to time your side planks. How are the rest of your pulling sets feeling this morning?";
const f = await turn("can you time my rest between the chin up sets, 40 seconds", [TIMER], { feeling_asked_today: { question: "Feeling good for it?", clock: "5:49 AM", answer: "Feeling good" } });
check("E1. his 07:27 reply through the real door is not rewritten: the coach is told instead (the claim rewrite was removed)", f.status === 200 && /40-second timer/.test(f.body.reply ?? ""), f.body);
check("E2. ...and the coach is told the app starts timers", /THE APP STARTS TIMERS, NEVER YOU/.test(lastPrompt));

console.log(`\n${ran} checks ran, ${failures} failed.`);
if (failures > 0) { console.log("verify:chat-hello-dec4 FAILED"); Deno.exit(1); }
console.log("verify:chat-hello-dec4 PASSED");
