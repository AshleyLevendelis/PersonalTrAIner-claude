// A SET TOLD WITHOUT A WEIGHT IS SAVED AT TODAY'S CARD'S WEIGHT (22 Dec 2026, prog-other-14: "did my bench, 4 sets of 8"
// was saved at last week's 60 kg under a card that said 62.5). Runs the REAL chat-gemini function in Deno with a fake model
// and a fake database, and reads the ROWS it writes. Run with: npm run verify:chat-log-weight
const realFetch = globalThis.fetch;
let script: Array<Record<string, unknown>> = [];
let logs: Record<string, unknown>[] = [];
let written: Record<string, any>[] = [];
let asked: string[] = [];
const WEEKS = [
  { week_number: 1, days: [{ day: "Monday", exercises: [{ name: "Barbell Bench Press", suggested_load_kg: 40 }, { name: "Lat Pulldown", suggested_load_kg: 30 }] }] },
  { week_number: 6, days: [{ day: "Monday", exercises: [{ name: "Barbell Bench Press", suggested_load_kg: 65 }, { name: "Lat Pulldown", suggested_load_kg: 50 }] }] },
];
globalThis.fetch = async (input: any, init?: any) => {
  const url = typeof input === "string" ? input : input.url;
  const json = (v: unknown, status = 200) => new Response(status === 201 ? null : JSON.stringify(v), { status, headers: { "Content-Type": "application/json" } });
  if (url.includes("generativelanguage")) {
    // The one-word health question beside the main call (health-check.ts): nothing about his health here.
    if (String(init?.body).includes("HEALTH CHECK ON ONE MESSAGE.")) return new Response(JSON.stringify({ candidates: [{ content: { parts: [{ text: "no" }] }, finishReason: "STOP" }] }), { headers: { "Content-Type": "application/json" } });
    const next = script.shift() ?? { text: "Good work." };
    const parts = "call" in next ? [{ functionCall: next.call }] : [{ text: next.text }];
    return json({ candidates: [{ content: { role: "model", parts }, finishReason: "STOP" }], usageMetadata: { promptTokenCount: 1, candidatesTokenCount: 1, totalTokenCount: 2 } });
  }
  if (!url.startsWith("http://fake-supabase")) return realFetch(input, init);
  asked.push(url);
  if (url.includes("/exercise_set_logs") && init?.method === "POST") { written.push(...JSON.parse(init.body)); return json(null, 201); }
  if (url.includes("/exercise_set_logs")) return json(logs);
  if (url.includes("/workout_sessions")) return json([{ id: "s1" }]);
  // The database's own filter: one week when one is asked for.
  if (url.includes("/mesocycle_weeks")) { const w = /week_number=eq\.(\d+)/.exec(url)?.[1]; return json(WEEKS.filter(x => !w || x.week_number === Number(w))); }
  return json([]);
};
Deno.env.set("GEMINI_KEY", "x"); Deno.env.set("SUPABASE_URL", "http://fake-supabase"); Deno.env.set("SUPABASE_SERVICE_ROLE_KEY", "k");
let handler: ((r: Request) => Promise<Response>) | null = null;
(Deno as any).serve = (h: any) => { handler = h; return {} as any; };
await import("../supabase/functions/chat-gemini/index.ts");
const base = JSON.parse(await Deno.readTextFile("scripts/exam-cases/_base-context.json"));

let ran = 0, failures = 0, caller = 0;
const check = (name: string, ok: boolean, detail: unknown = "") => { ran++; if (ok) console.log(`ok: ${name}`); else { failures++; console.log(`FAIL: ${name} ${JSON.stringify(detail).slice(0, 400)}`); } };
const CARD = [{ name: "Barbell Bench Press", kg: 62.5 }, { name: "Pull-Ups", kg: null, added_kg: 5, belt: true }];
async function turn(message: string, call: Record<string, unknown>, extra: Record<string, unknown> = {}) {
  script = [{ call }]; written = []; asked = []; caller++;
  const context = { ...base, profile_id: "00000000-0000-0000-0000-000000000001", current_local_date: "2026-12-14", day_of_week: "Monday", today_card_weights: CARD, live_week: 6, ...extra };
  const res = await handler!(new Request("http://x/", { method: "POST", headers: { "Content-Type": "application/json", "x-forwarded-for": `10.2.0.${caller}` }, body: JSON.stringify({ message, history: [], profile_id: context.profile_id, context }) }));
  return await res.json().catch(() => ({})) as Record<string, any>;
}
const lastWeek = { exercise_name: "Barbell Bench Press", weight_kg: 60, drop_index: 0 };
const bench = { name: "log_workout_session", args: { logs: [{ exercise_name: "Barbell Bench Press", sets_completed: 4, reps_completed: 8 }] } };

logs = [lastWeek];
let r = await turn("did my bench, 4 sets of 8", bench);
check("four sets told with no weight are saved at the card's 62.5, not last week's 60", written.length === 4 && written.every(w => w.weight_kg === 62.5), written);
check("...and the reply says which weight and where it came from", /62\.5/.test(r.reply ?? "") , r.reply);
r = await turn("did set 1 of bench, 8 reps", { name: "log_workout_set", args: { exercise_name: "Barbell Bench Press", set_number: 1, reps: 8 } });
check("one set the same way", written.length === 1 && written[0].weight_kg === 62.5, written);
await turn("did my bench, 4 sets of 8 at 65", { name: "log_workout_session", args: { logs: [{ exercise_name: "Barbell Bench Press", sets_completed: 4, reps_completed: 8, weight_kg: 65 }] } });
check("a weight he gives is his", written.length === 4 && written.every(w => w.weight_kg === 65), written);

r = await turn("did set 2 of pull-ups, 8 reps", { name: "log_workout_set", args: { exercise_name: "Pull-Ups", set_number: 2, reps: 8 } });
check("a belted lift takes the belt the card has on, stored as the app stores it (0, bodyweight, +5)", written.length === 1 && written[0].weight_kg === 0 && written[0].is_bodyweight === true && written[0].added_load_kg === 5, written);
check("...and is said as a belt, never 0kg", /\+?5/.test(r.reply ?? "") && !/@ 0kg/.test(r.reply ?? ""), r.reply);
await turn("did set 2 of pull-ups, 8 reps with 10kg", { name: "log_workout_set", args: { exercise_name: "Pull-Ups", set_number: 2, reps: 8, weight_kg: 10 } });
check("a weight he gives on a belted lift is what he hung, never the weight of the lift", written[0]?.weight_kg === 0 && written[0]?.added_load_kg === 10, written);

// A ROW THAT BUILDS UP is saved as it builds up, and a set by its own number (22 Dec 2026): squats 50 / 55 / 60 were saved at
// 50 three times, so the next card said 52.5 where tapping the sets gives 62.5.
const UP = { today_card_weights: [{ name: "Barbell Squats", kg: 50, per_set: [50, 55, 60] }] };
r = await turn("did my squats, 3 sets of 9", { name: "log_workout_session", args: { logs: [{ exercise_name: "Barbell Squats", sets_completed: 3, reps_completed: 9 }] } }, UP);
check("squats that build up 50 / 55 / 60, told as 3 sets of 9: saved at 50, 55 and 60", JSON.stringify(written.map(w => w.weight_kg)) === "[50,55,60]", written.map(w => w.weight_kg));
check("...and the reply says the three weights", /50, 55, 60kg/.test(String(r.reply ?? "")), r.reply);
await turn("did set 3 of squats, 9 reps", { name: "log_workout_set", args: { exercise_name: "Barbell Squats", set_number: 3, reps: 9 } }, UP);
check("...set 3 on its own: 60", written[0]?.weight_kg === 60, written);
await turn("did 5 sets of squats, 9 reps", { name: "log_workout_session", args: { logs: [{ exercise_name: "Barbell Squats", sets_completed: 5, reps_completed: 9 }] } }, UP);
check("...two more than the row has: at its top", JSON.stringify(written.map(w => w.weight_kg)) === "[50,55,60,60,60]", written.map(w => w.weight_kg));
await turn("3 sets of 9 at 45", { name: "log_workout_session", args: { logs: [{ exercise_name: "Barbell Squats", sets_completed: 3, reps_completed: 9, weight_kg: 45 }] } }, UP);
check("...a weight he states is his, every set", JSON.stringify(written.map(w => w.weight_kg)) === "[45,45,45]", written.map(w => w.weight_kg));
// A BELT IS A BELT ON ANY DAY: a rest day, his own workout, or a card not read in time holds no row for it.
const belted = (extra: Record<string, unknown> = {}) => ({ name: "log_workout_session", args: { logs: [{ exercise_name: "Pull-Ups", sets_completed: 3, reps_completed: 8, weight_kg: 10, ...extra }] } });
const REST = { today_card_weights: [], belt_lifts: ["Pull-Ups", "Chin-Ups", "Chest Dips"] };
await turn("3x8 pull-ups with 10kg on the belt", belted(), REST);
check("pull-ups with 10 kg on the belt, with no pull-ups on today's card: bodyweight and +10", written.length === 3 && written.every(w => w.weight_kg === 0 && w.is_bodyweight === true && w.added_load_kg === 10), written);
await turn("3x8 pull-ups with 10kg on the belt", belted({ is_bodyweight: true }), REST);
check("...and when the coach also marks it bodyweight, the 10 kg is kept", written.length === 3 && written.every(w => w.added_load_kg === 10), written);
await turn("3x8 pullups with 10kg", { name: "log_workout_session", args: { logs: [{ exercise_name: "pull ups", sets_completed: 3, reps_completed: 8, weight_kg: 10 }] } }, REST);
check("...however the lift is spelled", written.length === 3 && written.every(w => w.added_load_kg === 10), written);
await turn("3x8 bench at 60", { name: "log_workout_session", args: { logs: [{ exercise_name: "Barbell Bench Press", sets_completed: 3, reps_completed: 8, weight_kg: 60 }] } }, REST);
check("...and a lift that takes no belt keeps its weight", written.length === 3 && written.every(w => w.weight_kg === 60 && !w.added_load_kg), written);

logs = [{ weight_kg: 20, drop_index: 0, circuit: true }, { weight_kg: 47.5, drop_index: 0 }];
const pulldown = { name: "log_workout_set", args: { exercise_name: "Lat Pulldown", set_number: 1, reps: 10 } };
await turn("did set 1 of lat pulldown, 10 reps", pulldown);
check("a lift not on today's card: his last logged weight, a circuit's station read past", written[0]?.weight_kg === 47.5, written);
logs = [];
await turn("did set 1 of lat pulldown, 10 reps", pulldown);
check("...with nothing logged, the LIVE week's plan (50), never the testing week's 30", written[0]?.weight_kg === 50, written);
check("a set with no belt never names the belt's column", written.length === 1 && !("added_load_kg" in written[0]), written);

logs = [lastWeek];
await turn("did set 1 of bench, 8 reps", { name: "log_workout_set", args: { exercise_name: "Barbell Bench Press", set_number: 1, reps: 8 } }, { today_card_weights: undefined, live_week: undefined });
check("an older app that sends no card: as before, last logged (60)", written[0]?.weight_kg === 60, written);
r = await turn("did a warm-up set of bench, 8 reps", { name: "log_workout_set", args: { exercise_name: "Barbell Bench Press", set_number: 1, reps: 8, is_warmup: true } });
check("a warm-up with no weight is still asked about, never the card's working weight", written.length === 0, written);

console.log(`\n${ran} checks ran.`);
console.log(failures === 0 ? "All chat log-weight checks passed." : `${failures} FAILED`);
Deno.exit(failures === 0 ? 0 : 1);
