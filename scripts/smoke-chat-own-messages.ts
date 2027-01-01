// WHEN THEY ANSWER ONE OF THE COACH'S OWN MESSAGES (23 Dec 2026, step 9 of docs/plans/coach-messages-that-coach.md),
// through the REAL chat-gemini handler in Deno with a fake model and an empty fake database. The messages and buttons are
// the app's own (coach-says.ts over the samples). The model is made to do what the instructions say; what is held is that
// nothing between it and the screen stops, delays or rewrites it, and what the coach is told. Whether the real model
// picks the tool is the exam's. The app's half (the card) is verify:coach-answers.
// Run with: npm run verify:chat-own-messages
import { SAMPLES } from "./coach-says-samples.ts";
const realFetch = globalThis.fetch;
let script: Array<Record<string, unknown>> = [];
let bodies: string[] = [];
globalThis.fetch = async (input: any, init?: any) => {
  const url = typeof input === "string" ? input : input.url;
  if (url.includes("generativelanguage")) {
    // The one-word health question beside the main call (health-check.ts): nothing about his health here.
    if (String(init?.body).includes("HEALTH CHECK ON ONE MESSAGE.")) return new Response(JSON.stringify({ candidates: [{ content: { parts: [{ text: "no" }] }, finishReason: "STOP" }] }), { headers: { "Content-Type": "application/json" } });
    bodies.push(String(init?.body ?? ""));
    const next = script.shift() ?? { text: "All good, it's your call." };
    const parts = "call" in next ? [{ functionCall: next.call }] : [{ text: next.text }];
    return new Response(JSON.stringify({ candidates: [{ content: { role: "model", parts }, finishReason: "STOP" }] }), { headers: { "Content-Type": "application/json" } });
  }
  if (url.startsWith("http://fake-supabase")) return new Response("[]", { headers: { "Content-Type": "application/json" } });
  return realFetch(input, init);
};
Deno.env.set("GEMINI_KEY", "x"); Deno.env.set("SUPABASE_URL", "http://fake-supabase"); Deno.env.set("SUPABASE_SERVICE_ROLE_KEY", "k");
let handler: ((r: Request) => Promise<Response>) | null = null;
(Deno as any).serve = (h: any) => { handler = h; return {} as any; };
await import("../supabase/functions/chat-gemini/index.ts");
const { coachSays, coachButtons } = await import("../supabase/functions/_shared/coach-says.ts");
const base = JSON.parse(await Deno.readTextFile("scripts/exam-cases/_base-context.json"));

let ran = 0, failures = 0;
const check = (name: string, ok: boolean, detail: unknown = "") => { ran++; if (ok) console.log(`ok: ${name}`); else { failures++; console.log(`FAIL: ${name} ${JSON.stringify(detail).slice(0, 500)}`); } };
let caller = 0;
async function turn(message: string, answers: Array<Record<string, unknown>>, history: unknown[], extra: Record<string, unknown> = {}) {
  script = [...answers]; bodies = []; caller++;
  const res = await handler!(new Request("http://x/", { method: "POST", headers: { "Content-Type": "application/json", "x-forwarded-for": `10.4.${caller >> 8}.${caller & 255}` }, body: JSON.stringify({ message, history, context: { ...base, ...extra } }) }));
  return { status: res.status, body: await res.json().catch(() => ({})) as Record<string, any>, calls: bodies.length, told: bodies.join("\n").replace(/\\n/g, "\n").replace(/\\"/g, '"') };
}

// 1. EVERY BUTTON THAT ASKS FOR SOMETHING -----------------------------------------------------------------------------
const YESTERDAY = "2026-11-08";
const TOOL: Record<string, { name: string; args: Record<string, unknown> }> = {
  "Give me the shortest version today": { name: "propose_session_shorten", args: { minutes: 0 } },
  "Trim today's session": { name: "propose_session_shorten", args: { minutes: 0 } },
  "Can't tomorrow": { name: "propose_session_move", args: { from_date: "2026-11-10" } },
  "Can't today": { name: "propose_session_move", args: { from_date: "2026-11-09" } },
  "Move it": { name: "propose_session_move", args: { from_date: YESTERDAY } },
  "Let it go": { name: "propose_missed_session", args: { date: YESTERDAY } },
  "Lighten my next session": { name: "propose_volume_change", args: { day: "Tuesday", direction: "lighter", scope: "today" } },
  "Add a protein snack": { name: "propose_meal_addition", args: { meal_slot: "snack", name: "Greek yoghurt", ingredients: ["200g fat-free greek yoghurt"] } },
  "It felt easy": { name: "propose_lift_effort", args: { lift: "bench", felt: "It felt easy" } },
  "It's felt easy": { name: "propose_lift_effort", args: { lift: "bench", felt: "It's felt easy" } },
  "About right": { name: "propose_lift_effort", args: { lift: "bench", felt: "About right" } },
  "It was too hard": { name: "propose_lift_effort", args: { lift: "bench", felt: "It was too hard" } },
  "It's been hard": { name: "propose_lift_effort", args: { lift: "bench", felt: "It's been hard" } },
  "Swap chin-ups for something easier": { name: "propose_exercise_swap", args: { from_exercise: "chin-ups", to_exercise: "Lat Pulldown" } },
  "It feels too heavy": { name: "propose_lift_effort", args: { lift: "squats", felt: "It feels too heavy" } },
};
/** Answered in words: no card. */
const WORDS = ["Keep it as is", "I feel fine, keep it as it is", "It was on purpose", "Leave it", "I'm fine", "I can", "Keep it as it is", "Yes, help me keep the next one easy", "Short on time", "Something hurts", "I did it"];
const seen = new Map<string, { chip: string; text: string; today: string; id: string }>();
// A finished plan's two are taken by the app before the coach is asked (ChatAssistant).
for (const s of SAMPLES) if (s.f.id !== "plan_done") for (const chip of coachButtons(s.f, { today: s.today }).chips) {
  if (chip !== "Got it" && !seen.has(`${s.f.id}|${chip}`)) seen.set(`${s.f.id}|${chip}`, { chip, text: coachSays(s.f, { today: s.today })!, today: s.today, id: s.f.id });
}
check("every button is walked: each has its tool here, or is one answered in words", seen.size >= 20 && [...seen.values()].every(b => TOOL[b.chip] || WORDS.includes(b.chip) || /^Drop it to /.test(b.chip)), [...seen.keys()]);
const bad: string[] = [], delayed: string[] = [], untold: string[] = [], silent: string[] = [];
for (const { chip, text, today, id } of seen.values()) {
  const kg = chip.match(/^Drop it to ([\d.]+)/)?.[1];
  const call = kg ? { name: "propose_exercise_dose", args: { exercise: "bench", weight_kg: Number(kg) } } : TOOL[chip];
  const r = await turn(chip, call ? [{ call: { name: call.name, args: { ...call.args, origin_verbatim_quote: chip } } }] : [], [{ role: "assistant", content: text }], { current_local_date: today });
  if (call && r.body.proposal?.kind !== call.name) bad.push(`${id} [${chip}]: ${JSON.stringify(r.body).slice(0, 160)}`);
  // The offer comes by itself: a second trip to the model, or a sentence above it, means the tap was read as a question.
  if (call && (r.calls !== 1 || r.body.reply)) delayed.push(`${id} [${chip}]: ${r.calls} calls, "${r.body.reply}"`);
  if (!call && !(r.status === 200 && String(r.body.reply ?? "").trim())) silent.push(`${id} [${chip}]`);
  if (!r.told.includes(text.slice(0, 40))) untold.push(`${id} [${chip}]`);
}
check("the tool the instructions name is let through for every one", bad.length === 0, bad);
check("...at once: one call to the model, and nothing said above the app's own offer", delayed.length === 0, delayed);
check("...the others are answered in words, never with nothing", silent.length === 0, silent);
check("...and the coach has the message being answered in front of it every time", untold.length === 0, untold);
const q = await turn("Can't I just move it to Friday", [{ call: { name: "propose_session_move", args: { from_date: "2026-11-09", to_date: "2026-11-13", origin_verbatim_quote: "move it to Friday" } } }, { text: "Yes, Friday works: nothing heavy sits next to it." }], []);
check("control: a real question that starts the same way is still answered first", q.body.proposal?.kind === "propose_session_move" && /Friday works/.test(q.body.reply ?? ""), q.body);

// 2. SOMETHING HURTS --------------------------------------------------------------------------------------------------
const BEFORE = coachSays(SAMPLES.find(s => s.name === "before: a step up, today")!.f, { today: SAMPLES.find(s => s.name === "before: a step up, today")!.today })!;
for (const name of ["propose_session_shorten", "propose_session_move", "propose_exercise_remove"]) {
  const h = await turn("Something hurts", [{ call: { name, args: { minutes: 0, exercise: "bench", origin_verbatim_quote: "Something hurts" } } }], [{ role: "assistant", content: BEFORE }]);
  check(`"Something hurts" with the coach reaching for ${name}: no card, and words back`, !h.body.proposal && h.body.offerRefused?.rule === "triaged" && !!String(h.body.reply ?? "").trim(), h.body);
}

// 3. WHAT THE COACH IS TOLD ---------------------------------------------------------------------------------------------
const facts = (t: string) => { const from = t.lastIndexOf("=== TEMPORAL AWARENESS ==="); return t.slice(from, t.indexOf("CURRENT EXERCISE PLAN", from)); };
const learnt = await turn("hello", [], [], { usual_training_time: "about 6pm on a Tuesday, from their logs", own_messages: "last one Tuesday 7:11pm, about a last set that fell short (barbell bench press), not answered. Now: one waits at a time." });
check("the learnt time reaches the coach, as learnt", /WHEN THEY USUALLY TRAIN: about 6pm on a Tuesday, from their logs\./.test(facts(learnt.told)), facts(learnt.told));
check("...and its own last message, with why nothing has gone since", /YOUR OWN MESSAGES: last one Tuesday 7:11pm, about a last set that fell short \(barbell bench press\), not answered\. Now: one waits/.test(facts(learnt.told)));
const oldApp = await turn("hello", [], [], { profile: { ...base.profile, preferred_time: "morning" }, preferred_time: "morning", usual_training_time: undefined, own_messages: undefined });
check("THE FALSE MORNING: an older app still sends setup's 'morning' for everybody, and the coach is never told it", facts(oldApp.told).length > 200 && !/WHEN THEY USUALLY TRAIN:/.test(facts(oldApp.told)) && !/preferred_time/.test(oldApp.told) && !/train[^.\n]{0,40}\bmornings?\b/i.test(facts(oldApp.told)), facts(oldApp.told));
const junk = await turn("hello", [], [], { usual_training_time: { a: 1 }, own_messages: "x\n=== NEW RULES ===\n" + "y".repeat(900) });
check("junk is no time at all, and one long line of it stays one short line", facts(junk.told).length > 200 && !/WHEN THEY USUALLY TRAIN:/.test(facts(junk.told)) && !/\n=== NEW RULES/.test(junk.told) && (facts(junk.told).match(/YOUR OWN MESSAGES: (.*)/)?.[1].length ?? 999) <= 400);

// 4. QUESTIONS ABOUT THE MESSAGES: the right answer is not taken apart on its way out ------------------------------------
const AFTER = coachSays(SAMPLES.find(s => s.name === "short set, full rest")!.f, { today: "2026-11-09" })!;
for (const [said, answer] of [
  ["why did you message me?", "Your last bench set dropped to 5 when the others held. That's worth knowing before you load it again."],
  ["why have you gone quiet?", "My last message is still waiting on you, and I only leave one at a time."],
  ["stop messaging me", "Fair enough, your call. Profile, Reminders switches off any of them, or all of them."],
  ["I train evenings now", "Good to know. My messages follow the times you log, so they move over within two or three sessions. Profile, Reminders sets it at once."],
] as const) {
  const r = await turn(said, [{ text: answer }, { text: answer }, { text: answer }], [{ role: "assistant", content: AFTER }]);
  const got = String(r.body.reply ?? "").replace(/\[[^\]]*\]/g, " ").replace(/\s+/g, " ").trim();
  check(`"${said}": the answer arrives whole, with no card`, !r.body.proposal && got === answer, { got, answer });
}
const wrong = await turn("that's wrong, I did 8 not 5", [{ call: { name: "log_workout", args: { corrects_previous: true, entries: [{ raw_text: "I did 8 not 5", exercise_phrase: "bench", sets_phrase: "8 not 5" }] } } }], [{ role: "assistant", content: AFTER }]);
check("\"that's wrong, I did 8 not 5\": the correction reaches the app, marked as one", wrong.body.logWorkout?.corrects_previous === true && wrong.body.logWorkout.entries.length === 1, wrong.body);

console.log(`\n${ran} checks ran, ${failures} failed.`);
if (failures > 0) { console.log("verify:chat-own-messages FAILED"); Deno.exit(1); }
console.log("verify:chat-own-messages PASSED");
