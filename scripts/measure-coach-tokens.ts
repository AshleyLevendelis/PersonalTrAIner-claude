// HOW MANY TOKENS ONE COACH TURN SENDS, BY PART (Builder E14, 6 Dec 2026; his ruling (A), "trim the rulebook and make
// sure it's cached"). Runs the REAL chat-gemini handler in Deno with a fake model and an empty fake database, over
// every exam case, and records each model call the turn makes: the system instruction (split by its "=== N. ===" sections),
// the tool declarations, the conversation, and the second-pass calls (tool reply, retries, voice pass).
//
// TOKENS ARE AN ESTIMATE: characters / 4, labelled as such everywhere this prints. Gemini's own count comes back in
// usageMetadata on a live call (the function now logs it); this script cannot reach the model and never tries.
//
// Two worlds are measured: the exam's fixed world (scripts/exam-cases, small context blocks) and a HEAVY world built
// from the same base with every context block at the size a real week sends (a 7-day plan, 14 days of logs, a week of
// meals, a 20-turn history), so the per-turn context cost is visible beside the fixed cost.
//
// Run: npm run measure:coach-tokens            (prints the table)
//      npm run measure:coach-tokens -- --json  (machine-readable, used by test:coach-prompt-budget)
const JSON_OUT = Deno.args.includes("--json");
const est = (s: string) => Math.round(s.length / 4);

type Call = { system: string; safety?: string; tools: string; contents: string; generationConfig: unknown; kind: string; cachedContent?: string };
let calls: Call[] = [];
const realFetch = globalThis.fetch;
globalThis.fetch = async (input: any, init?: any) => {
  const url = typeof input === "string" ? input : input.url;
  if (url.includes("generativelanguage")) {
    if (url.includes("/cachedContents")) {
      // The explicit cache is refused here, so the measurement is of the request as sent without it.
      return new Response(JSON.stringify({ error: { code: 400, message: "fake: no cache here" } }), { status: 400, headers: { "Content-Type": "application/json" } });
    }
    let b: any = {};
    try { b = JSON.parse(init.body); } catch { /* not json */ }
    // Part 1 is the rulebook (the same for everyone); any later part is this person's safety facts.
    const sysParts = (b.systemInstruction?.parts ?? []).map((p: any) => p.text ?? "");
    const system = sysParts[0] ?? "";
    const safety = sysParts.slice(1).join("\n");
    const tools = b.tools ? JSON.stringify(b.tools) : "";
    const contents = JSON.stringify(b.contents ?? []);
    const gc = b.generationConfig ?? {};
    const kind = system ? (b.toolConfig?.functionCallingConfig?.mode === "NONE" ? "second leg (tools off)" : "main (tools on)") : "short call (no system)";
    calls.push({ system, safety, tools, contents, generationConfig: gc, kind, cachedContent: b.cachedContent });
    return new Response(JSON.stringify({
      candidates: [{ content: { role: "model", parts: [{ text: "Good question. Keep your rest at two minutes on the squat so every set is a real set, and add one rep a week. [QUICK_REPLIES: Go deeper | Thanks]" }] }, finishReason: "STOP" }],
      usageMetadata: { promptTokenCount: 1, candidatesTokenCount: 1, totalTokenCount: 2 },
    }), { headers: { "Content-Type": "application/json" } });
  }
  if (url.startsWith("http://fake-supabase")) return new Response("[]", { headers: { "Content-Type": "application/json" } });
  return realFetch(input, init);
};
Deno.env.set("GEMINI_KEY", "x"); Deno.env.set("SUPABASE_URL", "http://fake-supabase"); Deno.env.set("SUPABASE_SERVICE_ROLE_KEY", "k");
let handler: ((r: Request) => Promise<Response>) | null = null;
(Deno as any).serve = (h: any) => { handler = h; return {} as any; };
const origLog = console.log;
const usageLines: string[] = [];
console.log = (...a: unknown[]) => { const s = a.map(String).join(" "); if (/^(usage |cache )/.test(s)) usageLines.push(s); };
console.error = () => {};
await import("../supabase/functions/chat-gemini/index.ts");

const base = JSON.parse(await Deno.readTextFile("scripts/exam-cases/_base-context.json"));
const caseFiles = [...Deno.readDirSync("scripts/exam-cases")].map(e => e.name).filter(n => n.endsWith(".json") && !n.startsWith("_")).sort();

// A real week's blocks, sized like what buildContext sends (chat-plan-context.ts and friends). Content is plausible
// text; only its SIZE matters here.
const line = (s: string, n: number) => Array.from({ length: n }, (_, i) => s.replace(/#/g, String(i + 1))).join("\n");
const HEAVY = {
  exercise_summary: `CURRENT EXERCISE PLAN — week 3 of 16, Build block, loading phase. Today is Tuesday: Lower Strength.\n` +
    line("Day #: Barbell Back Squat 4x6 @ 80kg (rest 3 min, RPE 8, last time 77.5kg x 6,6,6,5); Romanian Deadlift 3x8 @ 70kg (rest 2 min); Walking Lunges 3x10 each leg @ 2x16kg; Leg Curl 3x12 @ 35kg; Plank 3x45s. Warm-up: hip airplanes, goblet squat ramp 20/40/60kg. Why: squat is the main lift this block.", 7),
  workout_log_history: line("2026-09-#: Barbell Back Squat 80kg x 6, 80kg x 6, 80kg x 5 (RPE 8.5); Romanian Deadlift 70kg x 8 x3; Leg Curl 35kg x 12, 12, 10; felt good", 14),
  meal_summary: line("Meal #: Chicken burrito bowl — 150g raw chicken breast, 70g dry rice, 80g black beans, salsa, 30g avocado (612 kcal, 48g P, 66g C, 16g F); swap options: Turkey chilli, Salmon rice bowl, Tofu stir fry", 4),
  upcoming_meal_summary: line("Day +#: breakfast Greek yoghurt bowl 380 kcal; lunch Chicken wrap 560 kcal; dinner Beef ragu with pasta 690 kcal; snack Protein shake 220 kcal", 6),
  session_review: line("Lift #: planned 4x6 @ 80kg, done 6,6,6,5 @ 80kg; effort About right; best this block 82.5kg x 5", 6),
  grocery_list_summary: line("Item #: 500g chicken breast (Meat & fish)", 25),
  cardio_log_history: line("2026-09-#: Walk 30 min, Easy", 10),
  active_facts: Array.from({ length: 15 }, (_, i) => `Fact ${i + 1}: prefers training in the morning before work, dislikes burpees`),
  chat_summary: line("- point #: said his left knee is fine on the leg press; asked about creatine", 10),
  phase_brief: "PHASE: Build block, week 3 of 4, loading. Next week is a deload at about 60% volume.",
  feel_brief: "HOW THE LAST SESSIONS FELT: Monday 7/10, Thursday 8/10.",
};
const HEAVY_HISTORY = Array.from({ length: 20 }, (_, i) => ({ role: i % 2 ? "assistant" : "user", content: i % 2 ? "Nice work on the squats. Keep the rest at three minutes so the last set is as good as the first, and add a rep next week if all four go to six. [QUICK_REPLIES: Thanks | What about deadlifts?]" : "How did my squat look this week, should I go heavier?" }));

let caller = 0;
async function turn(message: string, context: unknown, history: unknown[] = []) {
  calls = [];
  caller++;
  const res = await handler!(new Request("http://x/", { method: "POST", headers: { "Content-Type": "application/json", "x-forwarded-for": `10.1.${Math.floor(caller / 250)}.${caller % 250}` }, body: JSON.stringify({ message, profile_id: "00000000-0000-0000-0000-000000000001", history, context }) }));
  await res.text();
  return calls.slice();
}

// Split the system instruction by its section headers so each part has a size.
function sections(sys: string): Array<[string, number]> {
  const out: Array<[string, number]> = [];
  const re = /^=== (.+?) ===$/gm;
  const idx: Array<[string, number]> = [];
  let m;
  while ((m = re.exec(sys))) idx.push([m[1].slice(0, 70), m.index]);
  if (idx.length === 0 || idx[0][1] > 0) out.push(["(before the first section)", est(sys.slice(0, idx[0]?.[1] ?? sys.length))]);
  idx.forEach(([name, at], i) => out.push([name, est(sys.slice(at, idx[i + 1]?.[1] ?? sys.length))]));
  return out;
}

type Row = { case: string; world: string; calls: number; system: number; safety: number; tools: number; contents: number; total: number; kinds: string[] };
const rows: Row[] = [];
let sample: Call | null = null, heavySample: Call | null = null;
for (const f of caseFiles) {
  const c = JSON.parse(await Deno.readTextFile(`scripts/exam-cases/${f}`));
  const msgs: string[] = (c.messages ?? []).filter((m: unknown) => typeof m === "string");
  if (msgs.length === 0) continue;
  for (const [world, ctx, hist] of [["exam", { ...base, ...(c.contextOverrides ?? {}) }, []], ["heavy", { ...base, ...HEAVY, ...(c.contextOverrides ?? {}) }, HEAVY_HISTORY]] as const) {
    const cs = await turn(msgs[0], ctx, hist as unknown[]);
    const r: Row = { case: c.name ?? f, world, calls: cs.length, system: 0, safety: 0, tools: 0, contents: 0, total: 0, kinds: cs.map(x => x.kind) };
    for (const x of cs) { r.system += est(x.system); r.safety += est(x.safety ?? ""); r.tools += est(x.tools); r.contents += est(x.contents); }
    r.total = r.system + r.safety + r.tools + r.contents;
    rows.push(r);
    const main = cs.find(x => x.tools);
    if (main && world === "exam" && !sample) sample = main;
    if (main && world === "heavy" && (!heavySample || main.system.length > heavySample.system.length)) heavySample = main;
  }
}

const median = (xs: number[]) => { const s = [...xs].sort((a, b) => a - b); return s.length ? s[Math.floor(s.length / 2)] : 0; };
const perWorld = (w: string) => rows.filter(r => r.world === w);
const mainOf = (c: Call | null) => c ? { system: est(c.system), tools: est(c.tools), contents: est(c.contents), total: est(c.system) + est(c.tools) + est(c.contents) } : null;
// PRICES the lead gave (third-party Gemini rates, 6 Dec 2026): $1.50 per million input tokens, $0.15 cached.
const PRICE_IN = 1.5 / 1e6, PRICE_CACHED = 0.15 / 1e6;
const fixedOf = (c: Call | null) => c ? est(c.system) + est(c.tools) : 0;
const summary = {
  tokens_are: "estimate: characters / 4",
  cases: perWorld("exam").length,
  exam_main_call: mainOf(sample),
  heavy_main_call_largest: mainOf(heavySample),
  exam_turn_total_median: median(perWorld("exam").map(r => r.total)),
  heavy_turn_total_median: median(perWorld("heavy").map(r => r.total)),
  heavy_turn_total_max: Math.max(...perWorld("heavy").map(r => r.total)),
  calls_per_turn_median: median(rows.map(r => r.calls)),
  calls_per_turn_max: Math.max(...rows.map(r => r.calls)),
  system_sections: heavySample ? sections(heavySample.system) : [],
  // The fixed prefix (rulebook + tools) is the same on every call, so Gemini can cache it; the per-turn part is the
  // conversation (history, the app's facts, his message), always billed in full.
  fixed_prefix: fixedOf(heavySample),
  // THE PER-TURN PART counts this person's safety facts (the system instruction's second part) with the conversation:
  // they repeat on every call of one person's conversation, but differ between people, so across people they are
  // billed in full, and if Gemini puts the tool list after the system instruction (undocumented) the tools then cache
  // only within one person's conversation (printed below as the worst case).
  per_turn_exam_median: median(rows.filter(r => r.world === "exam").map(r => Math.round((r.contents + r.safety) / Math.max(1, r.calls)))),
  per_turn_heavy_median: median(rows.filter(r => r.world === "heavy").map(r => Math.round((r.contents + r.safety) / Math.max(1, r.calls)))),
  safety_part_median: median(rows.map(r => Math.round(r.safety / Math.max(1, r.calls)))),
  safety_part_max: Math.max(...rows.map(r => Math.round(r.safety / Math.max(1, r.calls)))),
  rulebook_only: heavySample ? est(heavySample.system) : 0,
};
const costPerCall = (fixed: number, perTurn: number, cached: boolean) => (cached ? fixed * PRICE_CACHED : fixed * PRICE_IN) + perTurn * PRICE_IN;
if (JSON_OUT) { origLog(JSON.stringify(summary)); Deno.exit(0); }
origLog(`FIXED PREFIX (rulebook + tools, cacheable): ${summary.fixed_prefix} tokens`);
origLog(`PER TURN (conversation + facts + message, never cached): exam median ${summary.per_turn_exam_median}, heavy median ${summary.per_turn_heavy_median}`);
origLog(`SAFETY PART (this person's safety facts, the system instruction's second part): median ${summary.safety_part_median}, max ${summary.safety_part_max}; counted in PER TURN above`);
origLog(`WORST CASE ACROSS PEOPLE (if Gemini orders the tools after the system instruction, undocumented): only the rulebook, ${summary.rulebook_only}, caches between people; within one person's conversation the whole prefix still does`);
origLog(`INPUT COST PER MAIN CALL, heavy world: $${costPerCall(summary.fixed_prefix, summary.per_turn_heavy_median, false).toFixed(4)} uncached, $${costPerCall(summary.fixed_prefix, summary.per_turn_heavy_median, true).toFixed(4)} with the prefix cached (input only; output is extra)`);
origLog("");
origLog(`COACH TOKENS PER TURN (estimate: characters / 4; Gemini's own count is logged live as usage ...)`);
origLog(`${summary.cases} exam cases, first message each, in two worlds.`);
origLog(`\nOne main call (system + tools + conversation):`);
origLog(`  exam world : ${JSON.stringify(summary.exam_main_call)}`);
origLog(`  heavy world: ${JSON.stringify(summary.heavy_main_call_largest)}`);
origLog(`\nWhole turn, every call added up (the second leg and any retry re-send the system and conversation):`);
origLog(`  exam  median ${summary.exam_turn_total_median}`);
origLog(`  heavy median ${summary.heavy_turn_total_median}, max ${summary.heavy_turn_total_max}`);
origLog(`  calls per turn: median ${summary.calls_per_turn_median}, max ${summary.calls_per_turn_max}`);
origLog(`\nSystem instruction by section (heavy world, largest):`);
for (const [n, t] of [...summary.system_sections].sort((a, b) => b[1] - a[1])) origLog(`  ${String(t).padStart(6)}  ${n}`);
origLog(`\nTurns with the most calls:`);
for (const r of [...rows].sort((a, b) => b.calls - a.calls).slice(0, 8)) origLog(`  ${r.calls} calls, ${r.total} tok  ${r.world} ${r.case}: ${r.kinds.join(", ")}`);
if (usageLines.length) { origLog(`\nUsage / cache log lines seen (first 3):`); usageLines.slice(0, 3).forEach(l => origLog("  " + l)); }
Deno.exit(0);
