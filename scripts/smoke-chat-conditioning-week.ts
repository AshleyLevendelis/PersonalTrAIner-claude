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
    // The one-word health question beside the main call (health-check.ts): nothing about his health here.
    if (String(init?.body).includes("HEALTH CHECK ON ONE MESSAGE.")) return new Response(JSON.stringify({ candidates: [{ content: { parts: [{ text: "no" }] }, finishReason: "STOP" }] }), { headers: { "Content-Type": "application/json" } });
    modelCalls++;
    lastPrompt += typeof init?.body === "string" ? init.body : "";
    const text = script.shift() ?? "Make every rep count.";
    // "CALL:{...}" is a tool call the fake model makes (6 Dec 2026: the cardio card's own rounds).
    const part = text.startsWith("CALL:") ? { functionCall: JSON.parse(text.slice(5)) } : { text };
    return new Response(JSON.stringify({ candidates: [{ content: { role: "model", parts: [part] }, finishReason: "STOP" }], usageMetadata: { promptTokenCount: 1, candidatesTokenCount: 1, totalTokenCount: 2 } }), { headers: { "Content-Type": "application/json" } });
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
async function turn(message: string, extra: Record<string, unknown> = {}, said: string[] = ["Model words."]) {
  modelCalls = 0; lastPrompt = ""; script = [...said];
  const res = await handler!(new Request("http://x/", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ message, profile_id: "00000000-0000-0000-0000-000000000001", history: [], context: { ...base, ...extra } }) }));
  return { status: res.status, body: await res.json().catch(() => ({})) as Record<string, any> };
}
const TURN = "Your Muay Thai on Tuesday and Thursday is already your hard conditioning, so nothing hard gets added; the gap is an easy aerobic base.\n\nEasy: Saturday and Sunday, 30-45 min easy on the bike or rower, at a pace you could talk through.\n\nWant me to add these to your plan?\n[QUICK_REPLIES: \"Add these to my plan\" | \"Show me the full week\" | \"Not now\"]";
const LINE = "The app's conditioning week for them: Muay Thai on Tuesday and Thursday is the hard work; Saturday easy (30-45 min easy on the bike or rower, at a pace you could talk through).";

const a = await turn("What would you add to my training to improve my muay thai cardio and on which days?", { conditioning_turn: TURN, conditioning_line: LINE });
check("A1. his question is answered with the app's week, as written", a.status === 200 && a.body.reply === TURN, a.body);
check("A2. ...and the model is never asked", modelCalls === 0, { modelCalls });
// BY MEANING (6 Dec 2026, his live chat): his statement, with his typo, and his own sport's days on the phone.
const MT = [{ name: "Muay Thai", intensity: 0.85, days: ["Tuesday", "Thursday"], movement_demands: ["striking"] }];
const his = await turn("I want to fit some cardio in to improve my mauy thai cardio.", { conditioning_turn: TURN, concurrent_activities: MT });
check("A3. his statement with the typo is answered with the app's week, the model never asked", his.body.reply === TURN && modelCalls === 0, { modelCalls, body: his.body });
const plain = await turn("I want to add some cardio", { conditioning_turn: TURN, concurrent_activities: MT });
check("A4. \"I want to add some cardio\" with his sport's days known: the week", plain.body.reply === TURN && modelCalls === 0, { modelCalls, body: plain.body });
const noSport = await turn("I want to add some cardio", { conditioning_turn: TURN, concurrent_activities: [] });
check("A5. ...with no sport recorded: the coach", modelCalls > 0 && noSport.body.reply !== TURN, { modelCalls, body: noSport.body });
const one = await turn("put a 20 min jog on Friday for my muay thai cardio", { conditioning_turn: TURN, concurrent_activities: MT });
check("A6. one session with its day and kind is the coach's single-session card, never the week", modelCalls > 0 && one.body.reply !== TURN, { modelCalls, body: one.body });
const logged = await turn("I did 30 min of cardio after muay thai last night", { conditioning_turn: TURN, concurrent_activities: MT });
check("A7. a log of what he did is the coach's, never the week", modelCalls > 0 && logged.body.reply !== TURN, { modelCalls, body: logged.body });
// THE COACH'S OWN ROUNDS REACH THE CARD (6 Dec 2026: declared on the tool and dropped by the server).
const call = await turn("yes put the 5 rounds on Saturday", { conditioning_turn: "" }, [`CALL:${JSON.stringify({ name: "propose_cardio_session", args: { day: "Saturday", activity: "Assault bike", minutes: 20, target_rpe: 8, rounds: 5, work_seconds: 120, rest_seconds: 60, origin_verbatim_quote: "yes put the 5 rounds on Saturday" } })}`]);
const raw = call.body.proposal?.rawArgs ?? {};
check("F1. the cardio card carries the coach's rounds, work and rest", call.body.proposal?.kind === "propose_cardio_session" && raw.rounds === 5 && raw.work_seconds === 120 && raw.rest_seconds === 60, call.body);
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
