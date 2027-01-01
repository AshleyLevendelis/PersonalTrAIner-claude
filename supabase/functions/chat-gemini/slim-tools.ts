// THE SHORT COACH'S TOOLS (docs/plans/slim-coach.md). Two things, both thin:
//   - every kept tool has ONE short description here; its name, parameters, types and required list stay today's;
//   - tools that were one action split by detail are merged, and `toTodaysCall` turns a merged call back into today's
//     name and arguments BEFORE anything reads it, so the cards, Undo, the words checks and the health, pain and GP
//     holds all see exactly the call they see now.
type Param = { type: string; description?: string; enum?: unknown[]; items?: { properties?: Record<string, Param>; [k: string]: unknown }; [k: string]: unknown };
import { isWorkingOut } from "./slim-coach.ts";
export type Decl = { name: string; description: string; parameters: { type: string; properties: Record<string, Param>; required?: string[] } };
type Args = Record<string, unknown>;

/** One line each: what it does and when it is the one. */
const ABOUT: Record<string, string> = {
  propose_meal_swap: "Card: switch a planned meal to another of their saved options for that meal. Omit new_item and the app picks.",
  propose_meal_addition: "Card: put a new dish in the plan, when they ask for it or accept one you suggested. Give ingredients with everyday names and rough amounts in g, ml, tbsp, tsp or counts; the app sizes and checks it. If they only asked how much to have, call it too: the app answers with portions.",
  propose_custom_meal: "Card: make a meal from their own foods at their own amounts, kept as said. Ask once for a missing amount. cooked_for_me when someone else cooks it: estimate ordinary portions.",
  propose_eating_out: "Card: mark a meal as eaten out, today or the next six days. Call at once; the app asks how big.",
  propose_meal_refit: "Card: resize the day's meals back onto the targets, same dishes.",
  propose_meal_top_up: "Card: get more meal options, when they ask for more variety or agree to it. Not for a complaint alone.",
  propose_fat_loss_change: "Card: the one small change the FAT-LOSS TREND line names, when they pick it. Only if that line is in the facts.",
  propose_exercise_swap: "Card: replace one exercise. Name the replacement exactly as the swap options or EXERCISES THAT FIT THEM write it. scope permanent only if they said for good. Not for joint pain until they have said which kind.",
  propose_exercise_remove: "Card: take one exercise out of a session. This is not a ban.",
  propose_exercise_add: "Card: add an exercise to a planned session, today or for the block. It makes the session longer.",
  propose_exercise_reorder: "Card: move an exercise earlier or later in today's session, before or after one you name.",
  propose_exercise_dose: "Card: change one exercise's sets, reps or weight, using only numbers they gave.",
  ban_exercise: "Card: never give them this exercise again, in any plan. Only for never again.",
  propose_equipment_adaptation: "Card: plan with different kit for a number of days (travel, gym shut); it goes back by itself. bodyweight means no kit at all. Needs the kit and the days; ask for what is missing.",
  propose_kit_change: "Card: remember for good what kit they own or do not own. Only items they named.",
  propose_volume_change: "Card: make sessions lighter or heavier from now on, or one named day. Direction only, never a number of sets. For a bad day today use change_today.",
  propose_session_length: "Card: how long their sessions are from now on. Only today is change_today.",
  propose_schedule_change: "Card: which days they train from now on. Send the complete new week. A single day is propose_session_move.",
  propose_style_change: "Card: how they train from now on: functional, bodybuilding or hybrid.",
  propose_goal_change: "Card: what they are training for. It rebuilds the training and moves the food targets.",
  propose_running_goal: "Card: set, change or remove a running goal; the plan is rebuilt round it. Ask for the race date once if they mention a race. Nothing longer than a half marathon.",
  propose_concurrent_activity: "Card: a sport or class they do every week outside the plan; the plan is built round it. Needs its name and days. A one-off goes to mark_day or propose_cardio_log.",
  propose_cardio_session: "Card: put a cardio session on one day of the plan, once they have asked or said yes to it. Use the minutes, effort and intervals you agreed.",
  propose_session_move: "Card: put one of this week's planned sessions on another day, today included, busy or not: the two days trade places, or both go on one day when they ask for both. Use it for doing a named session today (push day, Friday's session), a missed day, or swapping two days. Read both dates from the schedule.",
  propose_train_today: "Card: do one of this week's planned weights sessions today when today is a rest day.",
  propose_own_workout: "Card: a workout outside the plan, now (start) or for a day (plan). Use it for a body-part session the plan does not have (list the items yourself, three to six exercises that fit them, with sets and reps), for a circuit, intervals, AMRAP, EMOM or for time, and for anywhere without their usual kit (design no_kit, or designed with the kit in items). The app builds it when you send a design.",
  propose_lift_effort: "Card: record how one lift felt, when they say so about a lift they did.",
  propose_meals_elsewhere: "Card: a meal that is cooked for them on the same weekdays every week (work canteen).",
  propose_freestyle_day: "Card: leave one day's meals open for them to fill, or put the plan back.",
  propose_circuit_score: "Card: save the score of a circuit, AMRAP or timed workout they finished.",
  propose_circuit_log: "Card: log a workout they did that was made of timed blocks. Only numbers they stated.",
  propose_cardio_log: "Card: log cardio they already did, as extra. If it was instead of the session use mark_day.",
  move_logged_sets: "Card: sets were logged under the wrong exercise; move them to the right one.",
  log_workout: "Log lifting they say they did. Copy their words; leave out anything they did not say. Today unless they name another day. corrects_previous when they are fixing sets already logged: then give the whole set again from the log, written like \"1 x 8 @ 65kg\", with only the wrong part changed.",
  log_workout_set: "Log one set, or a warm-up or drop set. Only what they stated.",
  log_weight: "Log a weigh-in in kg.",
  log_meal: "Food they ate (intent logging) or asked about (intent question). One entry per food with its amount in g, ml, spoons or counts, only foods they named, each specific enough to look up. Note any portion or type you assumed. Not for 'what should I eat' and never for an allergy question.",
  record_fact: "Remember a lasting like, dislike, timing rule or day they cannot train, clearly said about themselves. Not kit (propose_kit_change), pain, or a passing mood.",
  record_goal: "Remember a target they stated, such as a body weight or a lift.",
  record_context_fact: "Remember something about their life that should shape how you talk to them. Kind, plain words; never a medical label.",
  set_display_name: "What they want to be called.",
  record_session_feel: "Save how the session named in UNREVIEWED SESSION felt, in their words.",
  log_water: "Log water they drank, in ml (glass or cup 250, bottle 500, pint 568).",
  log_steps: "Card: the day's total steps. Ask if you do not know the total.",
};

/** What the model says above a card, asked for as a field because a call and free text rarely come together. */
const YOUR_LINE: Param = { type: "string", description: "One short line to them in your own words, shown above the card: your reaction to what they said, or your view. Do not describe the change, give a number, ask a question or say it is done." };
const QUOTE: Param = { type: "string", description: "Their exact words that ask for this, copied from their message." };
const DATE: Param = { type: "string", description: "YYYY-MM-DD. Omit for today." };
const s = (description: string, e?: string[]): Param => ({ type: "string", description, ...(e ? { enum: e } : {}) });
const n = (description: string): Param => ({ type: "number", description });
const SLOTS = ["breakfast", "lunch", "dinner", "snack"];

/** What the merged tools look like to the model. */
const MERGED: Decl[] = [
  { name: "change_today", description: "Card: change today's planned session (or a later day this week, with day). shorter: they are short of time; minutes, and ask how long they have if they did not say; 0 only when they want the shortest version that counts. lighter: tired, slept badly, sore muscles, stressed; today only, so for a later day say you will ease it on the day if they still need it. other_exercises: same kind of session, main lift kept, the rest changed. other_style: cardio, functional, bodybuilding or hybrid instead. Not for a body part (propose_own_workout), another day's session (propose_session_move), or pain.",
    parameters: { type: "object", properties: { how: s("Which change.", ["shorter", "lighter", "other_exercises", "other_style"]), minutes: n("shorter: the minutes they have."), style: s("other_style: which.", ["cardio", "functional", "bodybuilding", "hybrid"]), moves: { type: "array", items: { type: "string" }, description: "other_style: exercises they named, if any." } as Param, day: s("Weekday, only if not today."), origin_verbatim_quote: QUOTE }, required: ["how", "origin_verbatim_quote"] } },
  { name: "mark_day", description: "Card: record what happened to a day's session. rest: they are choosing to rest. missed: it did not happen. did_something_else: they did or will do an activity instead of it.",
    parameters: { type: "object", properties: { what: s("Which.", ["rest", "missed", "did_something_else"]), activity_name: s("did_something_else: what, in their words."), duration_minutes: n("Only if they said."), intensity_rpe: n("1-10, only if clear."), date: DATE, origin_verbatim_quote: QUOTE }, required: ["what", "origin_verbatim_quote"] } },
  { name: "injury", description: "Card, only once they have said which kind of pain. ease_off: a niggle; spare that area for a few days. lasting: there a while; every plan avoids it. recovered: it is better. Never for sharp, one-sided or worsening pain.",
    parameters: { type: "object", properties: { what: s("Which.", ["ease_off", "lasting", "recovered"]), affected_area: s("The area.", ["lower_back", "knees", "shoulders", "neck", "wrists", "hips", "ankles", "elbows"]), duration_days: n("ease_off: days, usually 5 to 7."), origin_verbatim_quote: QUOTE }, required: ["what", "affected_area", "origin_verbatim_quote"] } },
  { name: "plan_action", description: "Card. pause: they are not training for a while (holiday, illness). resume: back from a pause. restart: start again from week 1, only after about 12 weeks off. update: rebuild with the app's latest version. next_block: the facts offer repeating or moving on and they want it.",
    parameters: { type: "object", properties: { action: s("Which.", ["pause", "resume", "restart", "update", "next_block"]), origin_verbatim_quote: QUOTE }, required: ["action", "origin_verbatim_quote"] } },
  { name: "change_setting", description: "Card: a standing answer on their profile, when they ask for it changed from now on. value is what they asked for: a level, a number of cardio days, ml of water, a macro split (balanced, higher protein, lower carb, higher carb), types of training they enjoy to add or remove.",
    parameters: { type: "object", properties: { setting: s("Which.", ["experience", "recovery", "conditioning", "activity_level", "step_target", "meals_per_day", "snacks", "cooking_time", "cuisines", "breakfast_style", "cardio_days", "water_target", "macro_split", "enjoys_add", "enjoys_remove"]), value: s("The new value."), origin_verbatim_quote: QUOTE }, required: ["setting", "value", "origin_verbatim_quote"] } },
  { name: "change_food_in_meal", description: "Card: change one food inside a planned meal: add (with its amount in food, e.g. 1 banana), remove, replace (with_food) or resize (amount is the new amount).",
    parameters: { type: "object", properties: { action: s("Which.", ["add", "remove", "replace", "resize"]), meal_slot: s("Which meal.", SLOTS), food: s("The food, as written in the meal; for add, the food with its amount."), with_food: s("replace: the new food."), amount: s("resize: the new amount, with its unit."), date: DATE, origin_verbatim_quote: QUOTE }, required: ["action", "meal_slot", "food", "origin_verbatim_quote"] } },
  { name: "move_meal", description: "Card. slots: two of TODAY's meals trade places (not another day's). days: a meal trades places with one on another day. calories: make one meal smaller and another bigger.",
    parameters: { type: "object", properties: { how: s("Which.", ["slots", "days", "calories"]), from_slot: s("The meal it leaves.", SLOTS), to_slot: s("The other meal; omit for days when it is the same meal.", SLOTS), from_date: s("days: YYYY-MM-DD."), to_date: s("days: YYYY-MM-DD."), kcal: n("calories: how much, if they said."), date: DATE, origin_verbatim_quote: QUOTE }, required: ["how", "from_slot", "origin_verbatim_quote"] } },
  { name: "take_off_log", description: "Card: remove something already logged. session: a whole day's session. sets: one exercise's sets today. cardio: an activity. meal or water: today's.",
    parameters: { type: "object", properties: { what: s("Which.", ["session", "sets", "cardio", "meal", "water"]), item: s("The exercise, activity or food, in their words."), date: DATE, origin_verbatim_quote: QUOTE }, required: ["what", "origin_verbatim_quote"] } },
  { name: "shopping_list", description: "Change the shopping list: add items, tick ONE item off at a time, remove items, or add all of one day's meals (day, with date). Reading the list needs no tool.",
    parameters: { type: "object", properties: { action: s("Which.", ["add", "tick_off", "remove", "add_day"]), items: { type: "array", items: { type: "string" }, description: "The items, as they said them." } as Param, date: DATE, origin_verbatim_quote: QUOTE }, required: ["action", "origin_verbatim_quote"] } },
];

/** Today's tools the merged ones stand in for: never declared to the short coach. */
const REPLACED = new Set([
  "propose_session_shorten", "propose_readiness_lighter", "propose_session_rebuild", "propose_session_kind_today",
  "propose_rest_day", "propose_missed_session", "propose_session_activity_swap",
  "propose_injury_adaptation", "propose_injury_as_lasting", "propose_injury_recovered",
  "propose_plan_pause", "propose_plan_restart", "propose_plan_update", "propose_block_decision",
  "propose_profile_answer", "propose_cardio_days", "propose_water_target", "propose_macro_split", "propose_enjoyed_training",
  "propose_meal_food_add", "propose_meal_food_remove", "propose_meal_food_replace", "propose_meal_food_resize",
  "propose_meal_move", "propose_meal_day_move", "propose_meal_rebalance",
  "propose_session_delete", "propose_set_delete", "propose_cardio_remove", "propose_log_remove",
  "add_to_grocery_list", "check_off_grocery_item", "remove_from_grocery_list", "add_day_to_grocery_list",
  "log_workout_session", // deprecated in its own description; log_workout does it
]);

const drop = (o: Args): Args => Object.fromEntries(Object.entries(o).filter(([, v]) => v !== undefined && v !== null && v !== ""));

/** A merged call as today's tool name and arguments; any other call comes back untouched. */
export function toTodaysCall(name: string, a: Args = {}): { name: string; args: Args } {
  const q = { origin_verbatim_quote: a.origin_verbatim_quote };
  const go = (nm: string, args: Args) => ({ name: nm, args: drop({ ...args, ...q }) });
  const item = a.item ?? a.food;
  switch (name) {
    case "change_today": {
      const reason = { reason: a.origin_verbatim_quote };
      if (a.how === "lighter") return go("propose_readiness_lighter", {});
      if (a.how === "other_exercises") return go("propose_session_rebuild", { day: a.day, ...reason });
      if (a.how === "other_style") return go("propose_session_kind_today", { kind: a.style, day: a.day, moves: a.moves, ...reason });
      return go("propose_session_shorten", { day: a.day, minutes: typeof a.minutes === "number" ? a.minutes : undefined, ...reason });
    }
    case "mark_day":
      if (a.what === "missed") return go("propose_missed_session", { date: a.date });
      if (a.what === "did_something_else") return go("propose_session_activity_swap", { activity_name: a.activity_name, duration_minutes: a.duration_minutes, intensity_rpe: a.intensity_rpe, date: a.date });
      return go("propose_rest_day", { date: a.date });
    case "injury":
      if (a.what === "lasting") return go("propose_injury_as_lasting", { affected_area: a.affected_area });
      if (a.what === "recovered") return go("propose_injury_recovered", { affected_area: a.affected_area });
      return go("propose_injury_adaptation", { affected_area: a.affected_area, duration_days: typeof a.duration_days === "number" ? a.duration_days : 7 });
    case "plan_action":
      if (a.action === "restart") return go("propose_plan_restart", {});
      if (a.action === "update") return go("propose_plan_update", {});
      if (a.action === "next_block") return go("propose_block_decision", {});
      return go("propose_plan_pause", { action: a.action });
    case "change_setting": {
      const v = String(a.value ?? "");
      const num = Number(v.replace(/[^\d.]/g, ""));
      if (a.setting === "cardio_days") return go("propose_cardio_days", { days: num });
      if (a.setting === "water_target") return go("propose_water_target", num ? { ml: /\bl(?:it(?:er|re)s?)?\b/i.test(v) && num < 20 ? Math.round(num * 1000) : num } : {});
      if (a.setting === "macro_split") return go("propose_macro_split", { split: v.toLowerCase() });
      if (a.setting === "enjoys_add" || a.setting === "enjoys_remove") return go("propose_enjoyed_training", { [a.setting === "enjoys_add" ? "add" : "remove"]: v.toLowerCase().split(/\s*(?:,|\band\b)\s*/).filter(Boolean) });
      return go("propose_profile_answer", { field: a.setting, value: v });
    }
    case "change_food_in_meal": {
      const base = { meal_slot: a.meal_slot, date: a.date };
      if (a.action === "add") return go("propose_meal_food_add", { ...base, food_lines: [[a.amount, a.food].filter(Boolean).join(" ")] });
      if (a.action === "replace") return go("propose_meal_food_replace", { ...base, food: a.food, with_food: a.with_food });
      if (a.action === "resize") return go("propose_meal_food_resize", { ...base, food: a.food, amount: a.amount });
      return go("propose_meal_food_remove", { ...base, food: a.food });
    }
    case "move_meal":
      if (a.how === "days") return go("propose_meal_day_move", { meal_slot: a.from_slot, from_date: a.from_date, to_date: a.to_date, to_meal_slot: a.to_slot && a.to_slot !== a.from_slot ? a.to_slot : undefined });
      if (a.how === "calories") return go("propose_meal_rebalance", { from_slot: a.from_slot, to_slot: a.to_slot, kcal: a.kcal, date: a.date });
      return go("propose_meal_move", { from_slot: a.from_slot, to_slot: a.to_slot });
    case "take_off_log":
      if (a.what === "session") return go("propose_session_delete", { date: a.date });
      if (a.what === "sets") return go("propose_set_delete", { exercise: item });
      if (a.what === "cardio") return go("propose_cardio_remove", { activity: item ?? "cardio", date: a.date });
      return go("propose_log_remove", { what: a.what, item });
    case "shopping_list": {
      const items = Array.isArray(a.items) ? a.items : [];
      if (a.action === "add_day") return go("add_day_to_grocery_list", { date: a.date });
      if (a.action === "tick_off") return go("check_off_grocery_item", { item_phrase: items[0] });
      if (a.action === "remove") return go("remove_from_grocery_list", { item_phrases: items });
      return go("add_to_grocery_list", { items: items.map(i => typeof i === "string" ? { name: i } : i) });
    }
  }
  return { name, args: a };
}

/** Every function call in a model response, as today's calls. The coach's own line (YOUR_LINE, asked for beside every card)
 *  becomes the turn's text, where slim-coach.ts checks it. The response object is changed in place and returned. */
export function asTodaysResponse<T>(data: T): T {
  const parts = (data as { candidates?: { content?: { parts?: { text?: string; functionCall?: { name: string; args?: Args } }[] } }[] } | null)?.candidates?.[0]?.content?.parts;
  const said: string[] = [];
  for (const p of parts ?? []) {
    if (!p.functionCall) continue;
    const { your_line, ...args } = p.functionCall.args ?? {};
    if (typeof your_line === "string" && your_line.trim() && !isWorkingOut(your_line)) said.push(your_line.trim());
    Object.assign(p.functionCall, toTodaysCall(p.functionCall.name, args));
  }
  if (parts && said.length > 0 && !parts.some(p => p.text?.trim())) parts.unshift({ text: said[0] });
  return data;
}

/** A parameter's own note in a clause: today's first sentence, cut at 110 characters. Types, enums and shape are kept. */
function short(name: string, p: Param): Param {
  if (name === "origin_verbatim_quote") return { ...p, description: QUOTE.description };
  if (name === "reason") return { ...p, description: "The reason, in a few words." };
  const first = (p.description ?? "").replace(/\s+/g, " ").split(/(?<=[a-z)'"]{2}[.!?])\s|;\s| \u2014 /)[0];
  const out: Param = { ...p, ...(p.description ? { description: first.length > 150 ? `${first.slice(0, 150).replace(/\s\S*$/, "")}` : first } : {}) };
  if (p.items?.properties) out.items = { ...p.items, properties: Object.fromEntries(Object.entries(p.items.properties).map(([k, v]) => [k, short(k, v)])) };
  return out;
}

/** The short coach's tool list, built from today's declarations so a parameter can never drift from the real one. */
export function slimTools(todays: readonly unknown[]): Decl[] {
  const kept = (todays as Decl[]).filter(t => !REPLACED.has(t.name)).map(t => ({
    name: t.name,
    description: ABOUT[t.name] || t.description,
    parameters: { ...t.parameters, properties: Object.fromEntries(Object.entries(t.parameters.properties ?? {}).map(([k, v]) => [k, short(k, v)])) },
  }));
  return [...MERGED, ...kept].map(t => !t.description.startsWith("Card") ? t : {
    ...t, parameters: { ...t.parameters, properties: { your_line: YOUR_LINE, ...t.parameters.properties }, required: ["your_line", ...(t.parameters.required ?? [])] },
  });
}
/** The facts are shared with the long coach and name its tools; here each is called what this coach calls it. */
const NAMED_NOW: Record<string, string> = {
  propose_session_shorten: "change_today", propose_readiness_lighter: "change_today", propose_session_rebuild: "change_today", propose_session_kind_today: "change_today",
  propose_rest_day: "mark_day", propose_missed_session: "mark_day", propose_session_activity_swap: "mark_day",
  propose_injury_adaptation: "injury", propose_injury_as_lasting: "injury", propose_injury_recovered: "injury",
  propose_plan_restart: "plan_action", propose_plan_update: "plan_action", propose_plan_pause: "plan_action", propose_block_decision: "plan_action",
  propose_cardio_days: "change_setting", propose_water_target: "change_setting", propose_macro_split: "change_setting", propose_enjoyed_training: "change_setting", propose_profile_answer: "change_setting",
  propose_meal_food_add: "change_food_in_meal", propose_meal_food_remove: "change_food_in_meal", propose_meal_food_replace: "change_food_in_meal", propose_meal_food_resize: "change_food_in_meal",
  propose_meal_move: "move_meal", propose_meal_day_move: "move_meal", propose_meal_rebalance: "move_meal",
  propose_session_delete: "take_off_log", propose_set_delete: "take_off_log", propose_cardio_remove: "take_off_log", propose_log_remove: "take_off_log",
  add_to_grocery_list: "shopping_list", check_off_grocery_item: "shopping_list", remove_from_grocery_list: "shopping_list", add_day_to_grocery_list: "shopping_list",
};
export const inItsOwnToolNames = (facts: string): string => facts.replace(/\b[a-z]+(?:_[a-z]+)+\b/g, w => NAMED_NOW[w] ?? w);
export const everyReplacedToolIsNamed = (): string[] => [...REPLACED].filter(t => t !== "log_workout_session" && !NAMED_NOW[t]);

/** Today's tools with no short description yet (a new tool must get one before the short coach can use it well). */
export const withoutShortWords = (todays: readonly unknown[]): string[] => (todays as Decl[]).filter(t => !REPLACED.has(t.name) && !ABOUT[t.name]).map(t => t.name);
