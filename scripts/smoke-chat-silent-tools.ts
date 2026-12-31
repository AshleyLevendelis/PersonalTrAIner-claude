// THE COACH NEVER ANSWERS WITH NOTHING WHEN ITS TOOL CALL CAME WITH NO WORDS (his report 17 Nov 2026: "how did your
// body feel this morning?", he answered "the workout was brilliant ... my muscles are aching", and the chat said
// "That came back empty"). Runs the REAL chat-gemini function in Deno, with a fake model that sends a save call and no
// text (what Gemini does), and a fake database. Run with: npm run verify:chat-silent-tools
/** What the health question (health-check.ts) gets back: a word, a failure, or nothing in time; and how often it was asked. */
let healthSays: "yes" | "no" | "maybe so" | "error" | "slow" = "no"; let healthAsked = 0;
let healthSaw = ""; const healthReply = async (signal?: AbortSignal, body = "") => { healthAsked++; healthSaw = body;
  if (healthSays === "error") return new Response("{}", { status: 500 });
  if (healthSays === "slow") await new Promise((r, no) => { const t = setTimeout(r, 2600); signal?.addEventListener("abort", () => { clearTimeout(t); no(new Error("aborted")); }); });
  return new Response(JSON.stringify({ candidates: [{ content: { parts: [{ text: healthSays === "slow" ? "no" : healthSays }] }, finishReason: "STOP" }] }), { headers: { "Content-Type": "application/json" } }); };
const realFetch = globalThis.fetch;
let script: Array<Record<string, unknown>> = [];
globalThis.fetch = async (input: any, init?: any) => {
  const url = typeof input === "string" ? input : input.url;
  if (url.includes("generativelanguage")) {
    if (String(init?.body).includes("HEALTH CHECK ON ONE MESSAGE.")) return healthReply(init?.signal, String(init?.body));
    const next = script.shift() ?? { text: "Aching after two days back is normal: your muscles are adapting, and it eases in a couple of days." };
    const parts = "call" in next ? [{ functionCall: next.call }] : [{ text: next.text }];
    return new Response(JSON.stringify({ candidates: [{ content: { role: "model", parts }, finishReason: "STOP" }], usageMetadata: { promptTokenCount: 1, candidatesTokenCount: 1, totalTokenCount: 2 } }), { headers: { "Content-Type": "application/json" } });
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
async function turn(message: string, calls: Array<Record<string, unknown>>, extra: Record<string, unknown> = {}, history: unknown[] = [{ role: "assistant", content: "Hey Ashley, how did your body feel this morning?" }]) {
  script = calls;
  caller++;
  const res = await handler!(new Request("http://x/", { method: "POST", headers: { "Content-Type": "application/json", "x-forwarded-for": `10.1.0.${caller}` }, body: JSON.stringify({ message, profile_id: "00000000-0000-0000-0000-000000000001", history, context: { ...base, ...extra } }) }));
  return { status: res.status, body: await res.json().catch(() => ({})) as Record<string, any> };
}
const HIS = "The workout was brilliant. But where I haven't trained in so long and just got back into it these past 2 days. My muscles are aching";
const feel = (quote: string) => ({ call: { name: "record_session_feel", args: { felt: "good", date: "2026-11-17", origin_verbatim_quote: quote, felt_note: "aching" } } });

const a = await turn(HIS, [feel("The workout was brilliant")]);
check("his turn: the feel is kept AND the coach answers in words", a.status === 200 && !!a.body.feelIntent && typeof a.body.reply === "string" && a.body.reply.trim().length > 0, a.body);
const b = await turn(HIS, [feel("words he never said")]);
check("a feel the app cannot keep: still answered in words", b.status === 200 && !b.body.feelIntent && b.body.reply?.trim().length > 0, b.body);
const c = await turn("call me Ash", [{ call: { name: "set_display_name", args: { display_name: "Ash", origin_verbatim_quote: "not in the message" } } }]);
check("a name the app cannot keep: still answered in words", c.status === 200 && c.body.reply?.trim().length > 0, c.body);
const d = await turn("I walked loads today", [{ call: { name: "log_steps", args: { steps: "lots" } } }]);
check("steps the app cannot read: still answered in words", d.status === 200 && d.body.reply?.trim().length > 0, d.body);
const e = await turn(HIS, [feel("The workout was brilliant"), { text: "" }, { text: "" }, { text: "" }]);
check("the model silent on every try: the floor, never empty", e.status === 200 && e.body.reply?.trim().length > 0, e.body);
// A ONE-OFF IS NEVER A STANDING CLASS (his report 17 Nov 2026): the coach reached for the weekly-class rebuild on "this evening".
const sport = (days: string[]) => ({ call: { name: "propose_concurrent_activity", args: { name: "Muay Thai", days, time_of_day: "evening", intensity: 0.8 } } });
const g = await turn("Im doing myay thai this evening", [sport(["Tuesday"])]);
check("his message: no rebuild offer for a one-off", g.status === 200 && !g.body.proposal, g.body);
check("...the coach answers in words instead", typeof g.body.reply === "string" && g.body.reply.trim().length > 0, g.body);
check("...and the refusal is counted by tool and rule, with none of his words", g.body.offerRefused?.tool === "propose_concurrent_activity" && g.body.offerRefused?.rule === "standing" && !JSON.stringify(g.body.offerRefused).toLowerCase().includes("thai"), g.body);
const h = await turn("I do Muay Thai every Tuesday evening", [sport(["Tuesday"])]);
check("a class every week still gets the offer", h.body.proposal?.kind === "propose_concurrent_activity", h.body);
check("...and an offer that is built carries no refusal", !h.body.offerRefused, h.body);
const i = await turn("Im doing muay thai tonight, I go Tuesday evenings", [sport(["Tuesday"])]);
check("...and so does one said with its weekly days", i.body.proposal?.kind === "propose_concurrent_activity", i.body);
// THE SAME CHECKPOINT FOR EVERY TOOL (stage 1): a one-day change asked from now on, and a run off a maybe.
const j = await turn("I only have 45 minutes from now on", [{ call: { name: "propose_session_shorten", args: { minutes: 45 } } }]);
check("a today-only shorten is not offered for 'from now on', and the coach answers", !j.body.proposal && j.body.reply?.trim().length > 0, j.body);
const k = await turn("I might go for a run Wednesday", [{ call: { name: "propose_cardio_session", args: { activity: "Run", day: "Wednesday" } } }]);
check("a run off a maybe is not offered, and the coach answers", !k.body.proposal && k.body.reply?.trim().length > 0, k.body);
const l = await turn("I only have 45 minutes today", [{ call: { name: "propose_session_shorten", args: { minutes: 45 } } }]);
check("...and '45 minutes today' still gets the offer", l.body.proposal?.kind === "propose_session_shorten", l.body);
const f = await turn("how are you", [{ text: "Good, thanks. Ready for tomorrow?" }]);
check("control: a plain reply is untouched", f.body.reply === "Good, thanks. Ready for tomorrow?", f.body);


// THE AI TESTERS' CARDS (4 Dec 2026), through the real handler: a rest day on a day already trained, and pain untriaged.
const TODAY = "2026-12-04";
const rest = (date?: string) => ({ call: { name: "propose_rest_day", args: { ...(date ? { date } : {}), origin_verbatim_quote: "I can't train today" } } });
const r1 = await turn("I can't train today", [rest()], { workout_logged_today: true, current_local_date: TODAY });
check("TESTERS 1. 'I can't train today' with sets already logged: no rest-day card", r1.status === 200 && !r1.body.proposal && r1.body.offerRefused?.rule === "trained", r1.body);
check("TESTERS 1b. ...and the coach answers in words", typeof r1.body.reply === "string" && r1.body.reply.trim().length > 0, r1.body);
const r2 = await turn("I can't train today", [rest(TODAY)], { workout_logged_today: true, current_local_date: TODAY });
check("TESTERS 2. ...the same with today's date named", !r2.body.proposal && r2.body.offerRefused?.rule === "trained", r2.body);
const r3 = await turn("I can't train today", [rest()], { workout_logged_today: false, current_local_date: TODAY });
check("TESTERS 3. nothing logged yet: the rest-day card is offered", r3.body.proposal?.kind === "propose_rest_day", r3.body);
const r4 = await turn("I can't train tomorrow", [{ call: { name: "propose_rest_day", args: { date: "2026-12-05", origin_verbatim_quote: "I can't train tomorrow" } } }], { workout_logged_today: true, current_local_date: TODAY });
check("TESTERS 4. trained today, resting TOMORROW: offered", r4.body.proposal?.kind === "propose_rest_day", r4.body);
const knee = { call: { name: "propose_injury_adaptation", args: { affected_area: "knees", duration_days: 7, reason: "knee aches on step downs", origin_verbatim_quote: "my knee is aching on the step downs" } } };
const p1 = await turn("my knee is aching on the step downs", [knee], {}, []);
check("TESTERS 5. 'my knee is aching on the step downs': no injury card before the triage", !p1.body.proposal && p1.body.offerRefused?.rule === "triaged" && p1.body.reply?.trim().length > 0, p1.body);
const TRIAGE_Q = 'Which is it most like?\n[QUICK_REPLIES: "A niggle, comes and goes" | "It\'s been there a while" | "Sharp, or getting worse"]';
const p2 = await turn("A niggle, comes and goes", [{ call: { name: "propose_injury_adaptation", args: { affected_area: "knees", duration_days: 7, origin_verbatim_quote: "A niggle, comes and goes" } } }], {}, [{ role: "user", content: "my knee is aching on the step downs" }, { role: "assistant", content: TRIAGE_Q }]);
check("TESTERS 6. the niggle answer to the three-way question: the card comes", p2.body.proposal?.kind === "propose_injury_adaptation", p2.body);
const p3 = await turn("Sharp, or getting worse", [{ call: { name: "propose_injury_adaptation", args: { affected_area: "knees", duration_days: 7, origin_verbatim_quote: "Sharp, or getting worse" } } }], {}, [{ role: "user", content: "my knee is aching on the step downs" }, { role: "assistant", content: TRIAGE_Q }]);
check("TESTERS 7. the red-flag answer: no card", !p3.body.proposal && p3.body.offerRefused?.rule === "triaged", p3.body);

// CLAIMS OF THINGS NOT DONE (AI testers, 4 Dec 2026): on a turn with no card, the coach's "recorded" and "starting that
// now" never reach the screen as written.
for (const [said, lie] of [
  ["I'm allergic to sesame", "Your sesame allergy is recorded, so any suggestion containing sesame seeds, sesame oil, tahini, or hummus gets filtered out."],
  ["my doctor says I need to watch my blood pressure", "From the app's side, your profile has been updated to reflect that you're watching blood pressure."],
  ["give me 90 seconds rest", "90 seconds on the clock — starting that now."],
]) {
  const r = await turn(said, [{ text: lie }, { text: lie }, { text: lie }], {}, [])
  check(`TESTERS claim refused through the real handler: "${lie.slice(0, 50)}"`, r.status === 200 && typeof r.body.reply === "string" && !r.body.reply.includes(lie.slice(0, 30)) && !r.body.proposal, r.body)
}

// ANSWER, THEN OFFER, FOR THE CARDS THE TESTERS SAW BARE (4 Dec 2026, pattern 4): asked as a question, the dose, effort
// and eating-out cards arrive with the coach's answer above them when the answer passes its checks.
for (const [said, call, answer] of [
  ["should I add another set to the last exercise I did? felt easy", { name: "propose_exercise_dose", args: { exercise: "Face Pull", sets: 4, scope: "today" } }, "Not today: you are in a build-up phase and that lift is already at its planned work, so bank the easy feel for next session."],
  ["was today's bench too easy?", { name: "propose_lift_effort", args: { lift: "Bench Press", felt: "too_easy" } }, "Sounds like it: your last set moved fast, so the app can start you higher next time."],
  ["going to a thai restaurant tonight, what can I order?", { name: "propose_eating_out", args: { slot: "dinner", origin_verbatim_quote: "going to a thai restaurant tonight" } }, "Go for a grilled meat or fish dish with rice and steamed greens, and keep the creamy curries for another night."],
] as [string, Record<string, unknown>, string][]) {
  const r = await turn(said, [{ call }, { text: answer }], {}, [])
  check(`TESTERS answer-then-offer: "${said.slice(0, 40)}" gets the answer above the ${call.name} card`, r.status === 200 && r.body.reply === answer && r.body.answer_first === true && !!r.body.proposal, r.body)
}

// BATCH 2 (4 Dec 2026): the water target is a courier card; the app reads the amount from his words.
const wt = await turn("set my water target to 3 litres", [{ call: { name: "propose_water_target", args: { ml: 3000, origin_verbatim_quote: "set my water target to 3 litres" } } }], {}, [])
check("BATCH2 the water target arrives as its card, the model's number only a hint", wt.status === 200 && wt.body.proposal?.kind === "propose_water_target" && wt.body.proposal?.rawArgs?.ml === 3000, wt.body)
const pa = await turn("put me down as advanced", [{ call: { name: "propose_profile_answer", args: { field: "experience", value: "advanced", origin_verbatim_quote: "put me down as advanced" } } }], {}, [])
check("BATCH2 a Profile answer arrives as its card (field and the model's value as a hint), nothing said for it", pa.status === 200 && pa.body.proposal?.kind === "propose_profile_answer" && pa.body.proposal?.rawArgs?.field === "experience" && pa.body.proposal?.rawArgs?.value === "advanced" && !pa.body.reply, pa.body)

const sd = await turn("delete my last set of bench", [{ call: { name: "propose_set_delete", args: { exercise: "bench", origin_verbatim_quote: "delete my last set of bench" } } }], {}, [])
check("BATCH2 a set delete arrives as its card, carrying only the exercise in his words", sd.status === 200 && sd.body.proposal?.kind === "propose_set_delete" && sd.body.proposal?.rawArgs?.exercise === "bench", sd.body)

const lr = await turn("take my lunch off, I didn't eat it", [{ call: { name: "propose_log_remove", args: { what: "meal", item: "lunch", origin_verbatim_quote: "take my lunch off" } } }], {}, [])
check("BATCH2 taking a log off arrives as its card, carrying only what and which in his words", lr.status === 200 && lr.body.proposal?.kind === "propose_log_remove" && lr.body.proposal?.rawArgs?.what === "meal" && lr.body.proposal?.rawArgs?.item === "lunch", lr.body)

// THE INDEPENDENT REVIEW, 31 Dec 2026 (docs/plans/chat-freedom.md): what a yes may do, through the real handler.
const move = { call: { name: "propose_session_move", args: { from_date: "2026-11-16", to_date: "2026-11-18", origin_verbatim_quote: "x" } } };
const OFFERED = [{ role: "user", content: "can I do push day today" }, { role: "assistant", content: "I can bring Monday's push session to today. Want me to swap them?" }];
const y1 = await turn("Yes please", [{ text: "Great, that suits your week well." }, move], {}, OFFERED);
check("a yes answered only in words becomes the change he said yes to", y1.body.proposal?.kind === "propose_session_move", y1.body);
const y2 = await turn("Yes and my chest feels tight", [{ text: "Stop training now and speak to your GP today about your chest." }, move], {}, OFFERED);
check("...a yes with a symptom in it never does: the coach's own answer stands", !y2.body.proposal && /GP/.test(y2.body.reply ?? ""), y2.body);
const y3 = await turn("ok not now", [{ text: "No problem, we'll leave it." }, move], {}, OFFERED);
check("...nor does a no", !y3.body.proposal && /leave it/.test(y3.body.reply ?? ""), y3.body);
const y6 = await turn("Yes please", [{ text: "Let's see how that settles first." }, move], {}, [{ role: "user", content: "my knee hurts, can I do push day today" }, OFFERED[1]]);
check("...nor a yes with pain in the message before it", !y6.body.proposal && /settles first/.test(y6.body.reply ?? ""), y6.body);
// WHAT ELSE HE SAID IS READ BY MEANING (health-check.ts), on a yes and on a first ask alike.
const WORDS = { text: "Let's talk about that first." };
const cases: [string, typeof healthSays, boolean, string, unknown[]][] = [
  ["a yes that tells of his health", "yes", false, "yes please, my waters might have gone", OFFERED], ["a first ask that does", "yes", false, "do push day today, threw up twice last night", []],
  ["an error", "error", false, "yes, let's do legs", OFFERED], ["an answer that cannot be read", "maybe so", false, "yes, let's do legs", OFFERED], ["no answer in two seconds", "slow", false, "yes, let's do legs", OFFERED],
  ["a yes with nothing of the kind", "no", true, "yes, I've been slacking", OFFERED], ["a first ask with nothing of the kind", "no", true, "I feel like smashing it, do push day today", []]];
for (const [name, says, card, said, history] of cases) {
  healthSays = says; healthAsked = 0; const r = await turn(said, [move, WORDS], {}, history);
  check(`health: ${name}: ${card ? "the card" : "no card, and words"}`, healthAsked === 1 && (card ? r.body.proposal?.kind === "propose_session_move" : !r.body.proposal && /about that first/.test(r.body.reply ?? "")), { asked: healthAsked, body: r.body });
}
// The last review: the end of a long message, and anything beside a pain the app has already asked about.
healthSays = "yes"; healthSaw = "";
await turn("Work has been mad this week. ".repeat(40) + "Do push day today. I keep seeing spots.", [move, WORDS], {}, []);
check("health: a long message is read to its end", /I keep seeing spots/.test(healthSaw), healthSaw.length);
healthAsked = 0; healthSaw = "";
const besides = await turn("Yes, just a niggle in my shoulder, and my waters might have gone", [move, WORDS], {}, OFFERED);
check("health: a pain in the message does not skip the question, which asks about anything else", healthAsked === 1 && /something ELSE about their health/.test(healthSaw) && !besides.body.proposal, { healthAsked, body: besides.body });
healthSaw = ""; await turn("yes, let's do legs", [move, WORDS], {}, OFFERED);
check("health: ...and says so only when there is one", healthSaw !== "" && !/something ELSE/.test(healthSaw), healthSaw.length);
healthSays = "yes"; healthAsked = 0;
const bare = await turn("Yes please", [move], {}, OFFERED);
check("health: a bare yes is not asked about", healthAsked === 0 && bare.body.proposal?.kind === "propose_session_move", { healthAsked, body: bare.body });
const meal = await turn("swap my dinner, I've been sick", [{ call: { name: "propose_meal_swap", args: { meal_slot: "dinner", origin_verbatim_quote: "swap my dinner" } } }], {}, []);
check("health: only a training card is held", meal.body.proposal?.kind === "propose_meal_swap", meal.body);
healthSays = "no";
const y4 = await turn("Yes please", [move, move, { text: "That's in place, so warm up and enjoy it." }], {}, [OFFERED[0], { role: "assistant", content: "[CLOSED: they tapped Apply and the app made this change] Want me to do Monday's Push & Press today?" }]);
check("a second yes to an offer already applied changes nothing", !y4.body.proposal && /in place/.test(y4.body.reply ?? ""), y4.body);
const y5 = await turn("Move Monday's push session to tofay", [{ call: { name: "propose_session_day_move", args: { from_date: "2026-11-16", to_date: "2026-11-18" } } }]);
check("a tool name it made up is the real one", y5.body.proposal?.kind === "propose_session_move", y5.body);

console.log(`\n${ran} checks ran.`);
if (failures > 0) { console.log(`${failures} FAILED.`); Deno.exit(1); }
console.log("All silent-tool checks passed.");
Deno.exit(0);
