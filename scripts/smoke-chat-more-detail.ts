// THE COACH'S COST AND DEPTH, THROUGH THE REAL HANDLER (Builder E14, 6 Dec 2026; his rulings (A) "trim the rulebook and
// make sure it's cached" and (B) "a short answer and a longer answer if the user asks for more detail").
// The real chat-gemini handler in Deno, a fake model that answers by what it is asked, an empty fake database:
//   A. CACHED PREFIX: every call sends the same rulebook and the same tool list, whoever is asking and whatever the
//      turn; nothing about the person is in the rulebook; a tools-off leg keeps the tool list and says mode NONE.
//   B. SHORT ANSWER: an advice question is answered with thinking off and the ordinary caps, and carries a
//      "More detail" button; "tips" plural keeps several tips in the edit's instructions.
//   C. MORE DETAIL: the button (or "tell me more") is answered with thinking on, a bigger cap, no tool, the facts
//      saying what to expand, and the edit asked for three to six points.
//   D. NEVER ON A SYMPTOM: a pain question gets no button, and "more detail" after one takes the ordinary route.
//   E. THE USAGE LINE is logged on every call, with the cached count.
//   F. EXPLICIT CACHE (off by default): when switched on it is named in the request, and a failure to make or use it
//      falls back to the plain request, never an error.
// Run with: npm run verify:chat-more-detail
type Req = { url: string; body: any };
let reqs: Req[] = [];
let cacheCreateStatus = 200;
let cachedUseStatus = 200;
const logs: string[] = [];
const realFetch = globalThis.fetch;
const DRAFT_TIPS = "Three things will help most this week.\n1. Keep your squat rest at three minutes, so every set is a real set.\n2. Eat your protein target on training days, because that is when the repair happens.\n3. Get to bed by eleven before Thursday's legs, since sleep is where the strength comes back.";
const DRAFT_DETAIL = "Here's the fuller version.\n1. Rest three minutes between squat sets, so the last set is as strong as the first.\n2. Add one rep a week on your main lifts, because small steady jumps keep progress going.\n3. Hit your protein target every day, since muscle repair runs on it.\n4. Sleep before heavy days, because sleep is where strength comes back.";
globalThis.fetch = async (input: any, init?: any) => {
  const url = typeof input === "string" ? input : input.url;
  if (url.includes("generativelanguage")) {
    let body: any = {};
    try { body = JSON.parse(init.body); } catch { /* */ }
    reqs.push({ url, body });
    if (url.includes("/cachedContents")) {
      return cacheCreateStatus === 200
        ? new Response(JSON.stringify({ name: "cachedContents/fake123" }), { headers: { "Content-Type": "application/json" } })
        : new Response("{}", { status: cacheCreateStatus });
    }
    if (body.cachedContent && cachedUseStatus !== 200) return new Response("{\"error\":{}}", { status: cachedUseStatus });
    const text = JSON.stringify(body.contents ?? []);
    const editing = !body.systemInstruction && !body.cachedContent && /You edit messages for a fitness/.test(text);
    const detail = body.generationConfig?.thinkingConfig?.thinkingBudget > 0 || /THIS TURN IS \\"MORE DETAIL\\"/.test(text);
    const reply = editing ? (/three to six numbered points/.test(text) ? DRAFT_DETAIL : "Keep your squat rest at three minutes so every set counts.\nHit your protein on training days, because that is when the repair happens.")
      : detail ? DRAFT_DETAIL
      : /knee/.test(text) ? "Sorry to hear that. Sharp pain on squats needs a physio to look at it, so stop squatting until then."
      : DRAFT_TIPS;
    return new Response(JSON.stringify({ candidates: [{ content: { role: "model", parts: [{ text: reply }] }, finishReason: "STOP" }], usageMetadata: { promptTokenCount: 50000, cachedContentTokenCount: 41000, candidatesTokenCount: 80, totalTokenCount: 50080 } }), { headers: { "Content-Type": "application/json" } });
  }
  if (url.startsWith("http://fake-supabase")) return new Response("[]", { headers: { "Content-Type": "application/json" } });
  return realFetch(input, init);
};
Deno.env.set("GEMINI_KEY", "x"); Deno.env.set("SUPABASE_URL", "http://fake-supabase"); Deno.env.set("SUPABASE_SERVICE_ROLE_KEY", "k");
const origLog = console.log;
console.log = (...a: unknown[]) => { logs.push(a.map(String).join(" ")); };
console.error = () => {};
let handler: ((r: Request) => Promise<Response>) | null = null;
(Deno as any).serve = (h: any) => { handler = h; return {} as any; };
await import("../supabase/functions/chat-gemini/index.ts");
const base = JSON.parse(await Deno.readTextFile("scripts/exam-cases/_base-context.json"));

let ran = 0, failures = 0;
const check = (name: string, ok: boolean, detail: unknown = "") => { ran++; if (ok) origLog(`ok: ${name}`); else { failures++; origLog(`FAIL: ${name} ${JSON.stringify(detail).slice(0, 300)}`); } };
let caller = 0;
async function turn(message: string, context: unknown, history: unknown[] = [], extra: Record<string, unknown> = {}) {
  reqs = []; logs.length = 0; caller++;
  const res = await handler!(new Request("http://x/", { method: "POST", headers: { "Content-Type": "application/json", "x-forwarded-for": `10.2.0.${caller}` }, body: JSON.stringify({ message, profile_id: "00000000-0000-0000-0000-000000000001", history, context, ...extra }) }));
  return { status: res.status, body: await res.json().catch(() => ({})) as Record<string, any>, reqs: reqs.slice(), logs: logs.slice() };
}
const coachCalls = (rs: Req[]) => rs.filter(r => !r.url.includes("/cachedContents") && (r.body.systemInstruction || r.body.cachedContent));
const lastText = (r: Req | undefined) => JSON.stringify(r?.body.contents?.[r.body.contents.length - 1] ?? {});

// A. The fixed half is the same for everyone, every turn.
const TIPS = "give me some tips to get the most out of my training this week";
const t1 = await turn(TIPS, base);
const t2 = await turn("what should I have for dinner tonight?", { ...base, display_name: "Priya", profile: { ...base.profile, weight_kg: 91, age: 52 } });
const m1 = coachCalls(t1.reqs)[0], m2 = coachCalls(t2.reqs)[0];
check("A. two people, two turns: the rulebook sent is byte-for-byte the same", !!m1?.body.systemInstruction && m1?.body.systemInstruction?.parts?.[0]?.text === m2?.body.systemInstruction?.parts?.[0]?.text);
check("A. ...and so is the tool list", !!m1 && !!m2 && JSON.stringify(m1.body.tools) === JSON.stringify(m2.body.tools) && (JSON.stringify(m1?.body.tools) ?? "").length > 50000);
const rules = m1?.body.systemInstruction?.parts?.[0]?.text ?? "";
check("A. nothing about the person is in the rulebook (name, weight, plan, the message)", rules.length > 20000 && !/Ashley|Priya/.test(rules.replace(/Ashley's|Ashley,|Ashley ruled|Ashley:|\(Ashley|Ashley \(/g, "")) && !rules.includes(TIPS) && !/CURRENT EXERCISE PLAN —/.test(rules), rules.match(/Ashley[^'’,:(]/)?.[0]);
check("A. the person's facts ride in their last turn, labelled as the app's, before their message", /THE APP'S FACTS FOR THIS TURN/.test(lastText(m1!)) && /USER PROFILE/.test(lastText(m1!)) && m1?.body.contents?.at(-1)?.parts?.at(-1)?.text === TIPS);
check("A. the order is rulebook, tools, then the conversation", !!m1 && Object.keys(m1.body).join(",").startsWith("systemInstruction,tools") && Object.keys(m1.body).includes("contents"));

// B. The short answer.
check("B. the short answer has thinking off and the ordinary cap", m1?.body.generationConfig?.thinkingConfig?.thinkingBudget === 0 && m1?.body.generationConfig?.maxOutputTokens === 4096 && !m1?.body.toolConfig);
check("B. ...and carries the More detail button", t1.status === 200 && /\[QUICK_REPLIES:[^\]]*"More detail"/.test(t1.body.reply ?? "") && t1.body.detail_offered === true, t1.body);
const edit1 = t1.reqs.find(r => !r.body.systemInstruction && /You edit messages/.test(JSON.stringify(r.body.contents)));
check("B. 'tips' plural: the edit is told to keep two or three, never one plus a button", !!edit1 && /keep two or three, one short numbered line each/.test(JSON.stringify(edit1.body.contents)) && !/make the call: pick the one/.test(JSON.stringify(edit1.body.contents)));
check("B. a plain question with no tips: the edit still makes the call (one option)", (() => { const e = t2.reqs.find(r => !r.body.systemInstruction && /You edit messages/.test(JSON.stringify(r.body.contents))); return !e || /make the call: pick the one/.test(JSON.stringify(e.body.contents)); })());

// C. More detail.
const hist = [{ role: "user", content: TIPS }, { role: "assistant", content: "Keep your squat rest at three minutes so every set counts.\nHit your protein on training days, because that is when the repair happens." }];
const t3 = await turn("More detail", base, hist, { detail: true });
const d = coachCalls(t3.reqs)[0];
check("C. More detail thinks first (a thinking budget) with a bigger cap", (d?.body.generationConfig?.thinkingConfig?.thinkingBudget ?? 0) >= 1024 && (d?.body.generationConfig?.maxOutputTokens ?? 0) >= (d?.body.generationConfig?.thinkingConfig?.thinkingBudget ?? 0) + 1000, d?.body.generationConfig);
check("C. ...calls no tool (the tool list stays, mode NONE, so the cache still holds)", d?.body.toolConfig?.functionCallingConfig?.mode === "NONE" && JSON.stringify(d?.body.tools) === JSON.stringify(m1?.body.tools));
check("C. ...the facts say what to expand, and never to contradict it", /THIS TURN IS \\"MORE DETAIL\\"/.test(lastText(d!)) && /never contradict it/.test(lastText(d!)) && lastText(d!).includes(TIPS.slice(0, 40)));
check("C. ...the answer comes back marked detailed, three or more points", t3.body.detail === true && ((t3.body.reply ?? "").match(/^\d\./gm)?.length ?? 0) >= 3, t3.body);
const edit3 = t3.reqs.find(r => !r.body.systemInstruction && /You edit messages/.test(JSON.stringify(r.body.contents)));
check("C. ...a draft past the shape is edited to three to six points with the why", !edit3 || /three to six numbered points/.test(JSON.stringify(edit3.body.contents)));
check("C. ...and gets no second More detail button", !/"More detail"/.test(t3.body.reply ?? ""));
const t4 = await turn("tell me more", base, hist);
check("C. a typed 'tell me more' takes the same route", (coachCalls(t4.reqs)[0]?.body.generationConfig?.thinkingConfig?.thinkingBudget ?? 0) > 0 && t4.body.detail === true);
const t4b = await turn("tell me more about creatine", base, hist);
check("C. 'tell me more about creatine' is a new question: the ordinary route", coachCalls(t4b.reqs)[0]?.body.generationConfig?.thinkingConfig?.thinkingBudget === 0);

// D. Never on a symptom.
const PAIN = "my knee hurts when I squat, what should I do?";
const t5 = await turn(PAIN, base);
check("D. a pain question gets no More detail button", t5.status === 200 && !/More detail/.test(t5.body.reply ?? "") && !t5.body.detail_offered, t5.body);
const t6 = await turn("More detail", base, [{ role: "user", content: PAIN }, { role: "assistant", content: "Sorry to hear that. Sharp pain on squats needs a physio to look at it." }], { detail: true });
check("D. More detail after a pain question takes the ordinary route (no thinking, no detail edit)", coachCalls(t6.reqs)[0]?.body.generationConfig?.thinkingConfig?.thinkingBudget === 0 && t6.body.detail !== true);

// E. The usage line.
check("E. every coach call logs its usage, with the cached count", t1.logs.some(l => /^usage chat-main prompt=50000 cached=41000 output=80/.test(l)), t1.logs.filter(l => l.startsWith("usage")));

// G. The window: the last six messages whole, older ones cut short (the running summary holds the rest).
const longOld = "x".repeat(2000);
const histG = Array.from({ length: 10 }, (_, i) => ({ role: i % 2 ? "assistant" : "user", content: i === 0 ? `OLDEST ${longOld}` : i === 9 ? `NEWEST ${longOld}` : `turn ${i}` }));
const tg = await turn("what should I have for lunch?", base, histG);
const cg = coachCalls(tg.reqs)[0]?.body.contents ?? [];
const oldest = JSON.stringify(cg.find((c: any) => JSON.stringify(c).includes("OLDEST")) ?? "");
const newest = JSON.stringify(cg.find((c: any) => JSON.stringify(c).includes("NEWEST")) ?? "");
check("G. an old message is cut to its first 600 characters, the newest is whole", oldest.length > 0 && oldest.length < 800 && newest.length > 2000, { o: oldest.length, n: newest.length });

// H. A training-only question does not carry the coming days' meals; a food question does.
const meals = { ...base, upcoming_meal_summary: "Wednesday: Chicken bowl; Thursday: Salmon rice", favorites_summary: "Overnight oats" };
const th = await turn("how should I warm up for heavy squats today?", meals);
const tf = await turn("what should I have for lunch tomorrow?", meals);
const lt = (t: { reqs: Req[] }) => lastText(coachCalls(t.reqs)[0]!);
check("H. a training-only question leaves the coming meals out, and says so", !/Salmon rice/.test(lt(th)) && /not in these facts: this message is about training/.test(lt(th)));
check("H. ...a food question keeps them", /Salmon rice/.test(lt(tf)) && /Overnight oats/.test(lt(tf)));

// F. Explicit cache, switched on.
Deno.env.set("COACH_EXPLICIT_CACHE", "on");
const t7 = await turn("what should I have for lunch?", base);
const create = t7.reqs.find(r => r.url.includes("/cachedContents"));
const usedCache = t7.reqs.find(r => r.body.cachedContent);
check("F. switched on: the rulebook and tools are stored once and the request names the cache instead", !!create && create.body.systemInstruction?.parts?.[0]?.text === rules && !!usedCache && !usedCache.body.systemInstruction && !usedCache.body.tools && t7.status === 200);
cachedUseStatus = 404;
const t8 = await turn("what should I have for lunch?", base);
check("F. a cache that has gone falls back to the plain request and still answers", t8.status === 200 && t8.reqs.some(r => r.body.cachedContent) && t8.reqs.some(r => r.body.systemInstruction && r.body.tools) && typeof t8.body.reply === "string", t8.body);
Deno.env.delete("COACH_EXPLICIT_CACHE");
const t9 = await turn("what should I have for lunch?", base);
check("A. off (the default): no explicit cache is made or named, so the rulebook rides in the request", !t9.reqs.some(r => r.url.includes("/cachedContents") || r.body.cachedContent));

origLog(`\n${ran} checks ran, ${failures} failed.`);
if (failures > 0) { origLog("verify:chat-more-detail FAILED"); Deno.exit(1); }
origLog("verify:chat-more-detail PASSED");
Deno.exit(0);
