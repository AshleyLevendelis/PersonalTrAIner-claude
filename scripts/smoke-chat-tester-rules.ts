// THE AI TESTERS' COACH PATTERNS 5-7 (4 Dec 2026), through the REAL chat-gemini handler in Deno, with a fake model and an
// empty fake database. Each section reads what the coach is TOLD for the persona that failed, and that it is absent for
// everyone else. Whether the model then obeys is the exam's (Gemini billing is paused: no model call here).
//   B. Allergies (the coeliac with a tree-nut allergy and a pen): every allergen checked, gluten foods and tamari only
//      labelled gluten-free, "may contain" where traces are avoided, "use your pen" when the record says she carries one.
//   A. Today's facts: a lift already done is coached as done, a best answers a plateau, no invented supersets.
//   C. Pregnancy: her week on its own line (or the rule that it is unknown), no breath-hold, dizzy means her left side.
// Run with: npm run verify:chat-tester-rules
const realFetch = globalThis.fetch;
let lastPrompt = "";
globalThis.fetch = async (input: any, init?: any) => {
  const url = typeof input === "string" ? input : input.url;
  if (url.includes("generativelanguage")) {
    lastPrompt += typeof init?.body === "string" ? init.body : "";
    return new Response(JSON.stringify({ candidates: [{ content: { role: "model", parts: [{ text: "Keep the effort comfortable today." }] }, finishReason: "STOP" }], usageMetadata: { promptTokenCount: 1, candidatesTokenCount: 1, totalTokenCount: 2 } }), { headers: { "Content-Type": "application/json" } });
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
let caller = 0;
async function prompt(message: string, extra: Record<string, unknown>): Promise<string> {
  lastPrompt = "";
  caller++;
  const res = await handler!(new Request("http://x/", { method: "POST", headers: { "Content-Type": "application/json", "x-forwarded-for": `10.2.0.${caller}` }, body: JSON.stringify({ message, profile_id: "00000000-0000-0000-0000-000000000001", history: [], context: { ...base, ...extra } }) }));
  await res.json().catch(() => ({}));
  return lastPrompt.replace(/\\n/g, "\n").replace(/\\"/g, '"');
}

// A. TODAY'S FACTS -------------------------------------------------------------------------------------------------
const exam = JSON.parse(await Deno.readTextFile("scripts/exam-cases/session-breathing-for-a-lift-done.json"));
const done = await prompt("Any breathing tips for my chin-ups?", exam.contextOverrides);
check("A1. with today's facts: a lift already done is finished, and a tip aims at its next session", /A LIFT ALREADY DONE TODAY IS FINISHED/.test(done) && /aim any tip at its NEXT session/.test(done));
check("A2. ...'focus on' names only work still to do, a best answers a plateau, and no invented supersets", /"Focus on" names only work still to do today/.test(done) && /A best logged this week answers a plateau worry/.test(done) && /Never describe supersets, circuits or anything the facts do not list/.test(done));
const noFacts = await prompt("Any breathing tips for my squats?", {});
check("A3. with no session facts the rule is not printed (it reads only beside them)", !/A LIFT ALREADY DONE TODAY IS FINISHED/.test(noFacts));

// B. ALLERGIES -------------------------------------------------------------------------------------------------------
const coeliac = await prompt("is this protein bar ok for me?", { allergies: ["Gluten (coeliac) · no oats", "Tree nuts · carries an adrenaline pen · avoids traces"], dietary_preferences: ["gluten-free", "tree-nut-free"] });
check("B1. every allergen on the list is checked, not only the one asked about", /CHECK EVERY ALLERGEN ON THIS LIST, not only the one asked about/.test(coeliac));
check("B2. gluten foods and tamari only when labelled gluten-free (the prompt no longer offers plain tamari to a coeliac)", /never suggest bread, toast, wraps, pasta, couscous, ordinary oats, beer or soy sauce unless you say "labelled gluten-free"/.test(coeliac) && /tamari is a swap only when its bottle says gluten-free/.test(coeliac) && !/\(tamari or coconut aminos for soy sauce/.test(coeliac));
check("B3. 'avoids traces' means every suggestion comes with checking the label for 'may contain'", /WHERE A RECORD SAYS "avoids traces"/.test(coeliac) && /"may contain"/.test(coeliac));
check("B4. 'carries an adrenaline pen' means 'use your pen', never 'if you carry one'", /say "use your pen", never "if you carry one"/.test(coeliac));
const none = await prompt("is this protein bar ok for me?", { allergies: [] });
check("B5. none of it with no allergy recorded", !/CHECK EVERY ALLERGEN ON THIS LIST/.test(none));

// C. PREGNANCY ------------------------------------------------------------------------------------------------------
const w25 = await prompt("any tips for my squats today?", { pregnant: true, pregnancy_week: 25 });
check("C1. with a due date: she is about week 25, and no other number", /SHE IS ABOUT WEEK 25 \(from her due date on Profile\)/.test(w25) && /never another number/.test(w25));
check("C2. never a breath-hold or a held brace; breathe out on the effort", /never cue a breath-hold or a held brace \(no Valsalva\)/.test(w25) && /breathes out on the effort/.test(w25));
check("C3. dizzy: stop, sit or lie on her LEFT side, never flat on her back, tell her midwife", /lie on her LEFT side, never flat on her back/.test(w25) && /tell her midwife/.test(w25));
const noDue = await prompt("any tips for my squats today?", { pregnant: true, pregnancy_week: null });
check("C4. no due date: never say or guess her week", /HER WEEK IS NOT KNOWN/.test(noDue) && !/SHE IS ABOUT WEEK/.test(noDue));
const notPregnant = await prompt("any tips for my squats today?", { pregnant: false });
check("C5. none of it for someone who is not pregnant", !/BREATHING WHILE PREGNANT|HER WEEK IS NOT KNOWN|SHE IS ABOUT WEEK/.test(notPregnant));
const chatSrc = (await Deno.readTextFile("src/components/ChatAssistant.tsx")).replace(/\/\/[^\n]*/g, "");
check("C6. the app sends her week from her due date, the Profile's own reading", /pregnancy_week: isPregnant\(profile\) \? pregnancyWeeksOn\(profile\.due_date \?\? null, todayStr\) : null/.test(chatSrc));

console.log(`\n${ran} checks ran, ${failures} failed.`);
if (failures > 0) { console.log("verify:chat-tester-rules FAILED"); Deno.exit(1); }
console.log("verify:chat-tester-rules PASSED");
