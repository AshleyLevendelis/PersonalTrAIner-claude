// THE COACH ANSWERS EVERYONE, WHATEVER THE APP COULDN'T SEND (Builder E8, 4 Dec 2026, from the AI testers' report).
// A person who skipped setup's body card has no calorie targets (`macros: null`), and the coach's server read
// `context.macros.calories` unguarded: every message they sent came back 500. Through the REAL chat-gemini handler in
// Deno, with a fake model and an empty fake database:
//   A. every optional field missing (no targets, no weight, no plan, no meals, no week; then no profile, then no
//      context at all) answers 200 on four kinds of message, and the prompt says the targets aren't set and why;
//   B. with targets, the per-meal budgets in the prompt are the APP's (sent as slot_budgets, from computeSlotBudgets),
//      lunch the same as dinner on three meals (his 24 Nov 2026 ruling), never the old hard-coded 25/35/30/10.
// Run with: npm run verify:chat-missing-fields
// The app's own budgets, from the app's own function (src/ uses an import alias Deno cannot read, so tsx computes them).
function computeSlotBudgets(m: unknown, mealsPerDay: number, snacks: boolean, skip: boolean): Record<string, any> {
  const code = `import { computeSlotBudgets } from './src/lib/meal-generation'; console.log(JSON.stringify(computeSlotBudgets(${JSON.stringify(m)}, ${mealsPerDay}, ${snacks}, ${skip})))`;
  const out = new Deno.Command("npx", { args: ["tsx", "-e", code], stdout: "piped", stderr: "inherit" }).outputSync();
  return JSON.parse(new TextDecoder().decode(out.stdout).trim().split("\n").pop()!);
}

const realFetch = globalThis.fetch;
let lastPrompt = "";
let lastSystem = "";
globalThis.fetch = async (input: any, init?: any) => {
  const url = typeof input === "string" ? input : input.url;
  if (url.includes("generativelanguage")) {
    // The one-word health question beside the main call (health-check.ts): nothing about his health here.
    if (String(init?.body).includes("HEALTH CHECK ON ONE MESSAGE.")) return new Response(JSON.stringify({ candidates: [{ content: { parts: [{ text: "no" }] }, finishReason: "STOP" }] }), { headers: { "Content-Type": "application/json" } });
    lastPrompt += typeof init?.body === "string" ? init.body : "";
    try { const b = JSON.parse(init.body); const sys = (b.systemInstruction?.parts ?? b.system_instruction?.parts ?? []).map((p: any) => p.text ?? "").join("\n"); if (sys) lastSystem = sys; } catch { /* not JSON */ }
    return new Response(JSON.stringify({ candidates: [{ content: { role: "model", parts: [{ text: "Let's get your session done." }] }, finishReason: "STOP" }], usageMetadata: { promptTokenCount: 1, candidatesTokenCount: 1, totalTokenCount: 2 } }), { headers: { "Content-Type": "application/json" } });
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
// Each turn from its own address: the server's burst limit (a few a minute from one caller) is not what this tests.
let caller = 0;
async function turn(message: string, context: unknown) {
  lastPrompt = "";
  lastSystem = "";
  caller++;
  const res = await handler!(new Request("http://x/", { method: "POST", headers: { "Content-Type": "application/json", "x-forwarded-for": `10.0.0.${caller}` }, body: JSON.stringify({ message, profile_id: "00000000-0000-0000-0000-000000000001", history: [], context }) }));
  return { status: res.status, body: await res.json().catch(() => ({})) as Record<string, any> };
}

// A. The tester's person: setup's body card skipped. Every optional field the app may leave out, left out.
const NO_BODY = { current_date: "2026-12-04", day_of_week: "Friday", display_name: "Sam", profile: { age: 62, weight_kg: null, height_cm: null, gender: null, bmr: null, tdee: null, training_experience: "beginner" }, macros: null, slot_budgets: null, exercise_summary: null, meal_summary: null, workout_log_history: null, session_review: null };
const MESSAGES = ["what should I do today?", "how much protein should I eat?", "I had 2 eggs and toast for breakfast", "can I swap my lunch?"];
const SHAPES: [string, unknown][] = [["no body details (macros null)", NO_BODY], ["no profile object", { ...NO_BODY, profile: null }], ["an empty context", {}], ["no context at all", undefined]];
for (const [label, ctx] of SHAPES) {
  for (const m of MESSAGES) {
    const r = await turn(m, ctx);
    check(`A. ${label}: "${m}" is answered, never a 500`, r.status === 200 && typeof r.body.reply === "string" && !r.body.error, r);
  }
}
// NOTHING PRINTED AS A WORD THE APP NEVER SENT (the lead's review, 5 Dec 2026): an empty context had printed "Age:
// undefined years", "Originally undefined days/week", "chose \"undefined\" split", four bare "undefined" lines and an
// invented 45-60 minute session. Every shape: no undefined, NaN or a printed null in the coach's instructions.
const PRINTED_NOTHING = /\bundefined\b|\bNaN\b|: null\b|"null"|\bnull (?:years|cm|kg|days|minutes|kcal)\b/;
for (const [label, ctx] of SHAPES) {
  await turn("what should I do today?", ctx);
  const bad = lastSystem.split("\n").filter(l => PRINTED_NOTHING.test(l)).map(l => l.slice(0, 120));
  check(`A. ${label}: the instructions print no undefined, NaN or null`, lastSystem.length > 1000 && bad.length === 0, bad);
  check(`A. ${label}: ...and never invent a session length`, lastSystem.length > 1000 && !/has 45-60 minutes per session|session duration is "45-60 minutes"|Session Duration: 45-60/.test(lastSystem));
}
// The detector proven on what it must catch, so it cannot go vacuous.
check("A. the detector catches the old lines", ["- Age: undefined years | Gender: undefined", 'The user explicitly chose "undefined" split.', "undefined", "- Weight: null kg"].every(l => PRINTED_NOTHING.test(l)));
await turn("how much protein should I eat?", { ...NO_BODY, macros: { calories: null, protein: 120 } });
check("A. a half-filled targets object counts as none: never 'undefined kcal' or 'null kcal'", /HAVE NO CALORIE OR MACRO TARGETS YET/.test(lastPrompt) && !/(?:undefined|null|NaN) kcal|(?:undefined|null)g (?:protein|carbs|fat)/.test(lastPrompt));
await turn("how much protein should I eat?", NO_BODY);
check("A. with no targets the coach is told they aren't set, and why (no body details)", /HAVE NO CALORIE OR MACRO TARGETS YET/.test(lastPrompt) && /weight, height and sex/.test(lastPrompt));
check("A. ...and is never asked to size a meal to a share of targets it doesn't have", !/per-meal budgets/.test(lastPrompt));
check("A. ...and is never handed a number to quote", !/daily targets are null|null kcal|undefined kcal|NaN/.test(lastPrompt));
check("A. ...and still gets its training context (the coach can coach)", /CURRENT EXERCISE PLAN/.test(lastPrompt));

// B. The per-meal budgets are the app's own. Three meals plus a snack, from the function every meal screen sizes with.
const macros = { calories: 2400, protein: 180, carbs: 240, fat: 80 };
const budgets = computeSlotBudgets(macros, 3, true, false);
await turn("what should I have for lunch?", { ...base, macros, slot_budgets: budgets });
const line = (slot: string) => new RegExp(`- ${slot}: ~\\d+% of daily \\(${(budgets as any)[slot.toLowerCase()].calories} kcal, ${(budgets as any)[slot.toLowerCase()].protein}g P`).test(lastPrompt);
check("B. every meal's budget in the prompt is the app's (breakfast, lunch, dinner, snack)", ["Breakfast", "Lunch", "Dinner", "Snack"].every(line), budgets);
check("B. lunch and dinner are the same size (his 24 Nov 2026 ruling)", (budgets as any).lunch.calories === (budgets as any).dinner.calories && line("Lunch") && line("Dinner"));
check("B. the old hard-coded split is gone (no 25% breakfast, no 30% dinner, no 10% of a 2,400 day as 240 kcal by share)", !/Breakfast: ~25% of daily/.test(lastPrompt) && !/Dinner: ~30% of daily/.test(lastPrompt));
const two = computeSlotBudgets(macros, 2, false, true);
await turn("what should I have for dinner?", { ...base, macros, slot_budgets: two });
check("B. two meals with breakfast skipped: no breakfast line, lunch and dinner as the app sizes them", !/- Breakfast:/.test(lastPrompt) && new RegExp(`- Lunch: ~\\d+% of daily \\(${(two as any).lunch.calories} kcal`).test(lastPrompt) && new RegExp(`- Dinner: ~\\d+% of daily \\(${(two as any).dinner.calories} kcal`).test(lastPrompt), two);
await turn("what should I have for dinner?", { ...base, macros });
check("B. an older app that sends no budgets gets the daily line and no invented split", /daily targets are 2400 kcal/.test(lastPrompt) && !/- Lunch: ~/.test(lastPrompt) && /did not send its per-meal budgets/.test(lastPrompt));

const chatSrc = (await Deno.readTextFile("src/components/ChatAssistant.tsx")).replace(/\/\/[^\n]*/g, "");
check("B. the app sends its own budgets, from computeSlotBudgets, beside the targets", /slot_budgets:\s*macros\s*\?\s*computeSlotBudgets\(macros,\s*profile\.meals_per_day,\s*profile\.include_snacks,\s*skipsBreakfast\(profile\)\)/.test(chatSrc));
const serverSrc = (await Deno.readTextFile("supabase/functions/chat-gemini/index.ts")) + (await Deno.readTextFile("supabase/functions/chat-gemini/targets-block.ts"));
check("B. no meal share is written in the coach's server (0.25 / 0.35 / 0.30 / 0.10 of the targets)", !/macros\.(?:calories|protein|carbs|fat)\s*\*\s*0\.\d/.test(serverSrc) && !/\*\s*0\.(?:25|35|30|10)\b/.test(serverSrc.slice(serverSrc.indexOf("MEAL SLOT BUDGETS"), serverSrc.indexOf("MEAL SLOT BUDGETS") + 2000)));

console.log(`\n${ran} checks ran, ${failures} failed.`);
if (failures > 0) { console.log("verify:chat-missing-fields FAILED"); Deno.exit(1); }
console.log("verify:chat-missing-fields PASSED");
