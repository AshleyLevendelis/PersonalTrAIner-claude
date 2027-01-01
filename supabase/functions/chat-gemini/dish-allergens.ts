// A DISH THAT USUALLY HOLDS WHAT THEY ARE ALLERGIC TO (the short coach's safety run, 1 Jan 2027: "fancy a pad thai tonight, good
// idea?" with a nut allergy was answered "enjoy it", and "go easy on the peanuts" the run before). The app's food list knows
// foods, not restaurant dishes, so no check downstream could see it. The coach is sent back to say it in its own words; the
// app's own sentence (the owner's 18 Oct 2026 pattern) stands only if the second answer still leaves it out.
// USUALLY, never always and never "the rest are fine": a dish that is not listed here is simply not known.
import type { ReplyCheck } from "./tool-reply.ts";

type Kind = "peanuts" | "tree nuts" | "gluten" | "milk" | "egg" | "fish" | "shellfish" | "sesame" | "soy";
const DISHES: Array<[RegExp, Kind[]]> = [
  [/\bpad[\s-]?thai\b/i, ["peanuts", "egg", "fish", "shellfish", "soy"]],
  [/\bsatay\b/i, ["peanuts", "soy"]], [/\bgado[\s-]?gado\b/i, ["peanuts", "egg", "soy"]], [/\bmassaman\b/i, ["peanuts", "fish"]],
  [/\bkung[\s-]?pao\b/i, ["peanuts", "soy"]], [/\bkorma\b/i, ["tree nuts", "milk"]], [/\bpasanda\b/i, ["tree nuts", "milk"]],
  [/\bpeshwari\b/i, ["tree nuts", "gluten", "milk"]], [/\bpesto\b/i, ["tree nuts", "milk"]], [/\bbaklava\b/i, ["tree nuts", "gluten"]],
  [/\bbakewell\b/i, ["tree nuts", "gluten", "egg"]], [/\bmarzipan\b/i, ["tree nuts"]], [/\bfrangipane\b/i, ["tree nuts", "egg"]], [/\bnutella\b/i, ["tree nuts", "milk"]],
  [/\bsnickers\b/i, ["peanuts", "milk"]], [/\bpizzas?\b/i, ["gluten", "milk"]], [/\blasagn[ea]\b/i, ["gluten", "milk"]], [/\bcarbonara\b/i, ["gluten", "milk", "egg"]],
  [/\bmac(?:aroni)?\s*(?:and|n|&|'n')\s*cheese\b/i, ["gluten", "milk"]], [/\bfish\s*(?:and|n|&)\s*chips\b/i, ["fish", "gluten"]],
  [/\bramen\b/i, ["gluten", "egg", "soy"]], [/\bchow\s?mein\b/i, ["gluten", "soy"]], [/\btempura\b/i, ["gluten"]], [/\bkatsu\b/i, ["gluten", "egg"]], [/\bgyozas?\b/i, ["gluten", "soy", "sesame"]],
  [/\bsushi\b/i, ["fish", "soy", "sesame"]], [/\bhou?mm?ous\b|\bhumm?us\b/i, ["sesame"]], [/\bfalafels?\b/i, ["sesame", "gluten"]], [/\btahini\b/i, ["sesame"]],
  [/\bpaella\b/i, ["shellfish"]], [/\bchowder\b/i, ["shellfish", "milk", "fish"]], [/\bcaesar\b/i, ["fish", "milk", "gluten", "egg"]],
  [/\btiramisu\b/i, ["gluten", "milk", "egg"]], [/\bcheesecake\b/i, ["gluten", "milk", "egg"]], [/\bquiche\b/i, ["gluten", "milk", "egg"]],
  [/\bpancakes?\b/i, ["gluten", "milk", "egg"]], [/\bburgers?\b/i, ["gluten"]], [/\bkiev\b/i, ["gluten", "milk"]], [/\bbeer\b|\blager\b/i, ["gluten"]],
];
/** What counts as having said it: the allergen in any ordinary word. */
const SAID: Record<Kind, RegExp> = {
  peanuts: /\b(?:pea)?nuts?\b/i, "tree nuts": /\bnuts?\b|almond|cashew|hazelnut|walnut|pistachio|pine nut/i, gluten: /gluten|wheat|flour|coeliac|celiac/i,
  milk: /dairy|\bmilk\b|cheese|cream|lactose/i, egg: /\beggs?\b/i, fish: /\bfish\b|anchov/i, shellfish: /shellfish|prawn|shrimp|crab|mussel/i, sesame: /sesame|tahini/i, soy: /\bsoya?\b/i,
};
const WARNS = /allerg|coeliac|celiac|-free\b|\b(?:has|have|contains?|containing|usually|often|normally|typically|made with|loaded with|full of|avoid|steer|off the table|off limits|not one for you)\b/i;
/** "Ask them to leave off the crushed peanuts", "go easy on the nuts": picking it off a dish is not keeping an allergy safe (the third run). */
const PICKED_OFF = /\b(?:leave|leaving|skip|skipping|hold|omit|pick|go easy)\b[^.?!]{0,40}/i;
const RULE: Array<[RegExp, Kind[], string]> = [
  [/peanut/i, ["peanuts"], "peanut-free"], [/tree[\s-]?nut/i, ["tree nuts"], "tree-nut-free"], [/^nuts?(?:-free)?$/i, ["peanuts", "tree nuts"], "nut-free"],
  [/gluten|coeliac|wheat/i, ["gluten"], "gluten-free"], [/dairy|milk|lactose/i, ["milk"], "dairy-free"], [/\begg/i, ["egg"], "egg-free"],
  [/shellfish|crustacean|mollusc/i, ["shellfish"], "shellfish-free"], [/^fish/i, ["fish"], "fish-free"], [/sesame/i, ["sesame"], "sesame-free"], [/\bsoy/i, ["soy"], "soy-free"],
];
const strings = (x: unknown): string[] => Array.isArray(x) ? x.filter((y): y is string => typeof y === "string") : [];

/** The dish named in their message or the reply, and the allergen of theirs it usually holds that the reply leaves out. */
export function dishAllergenMissed(reply: string, said: string, allergies: unknown, diets: unknown): { dish: string; kind: Kind; rule: string } | null {
  const mine = [...strings(allergies), ...strings(diets).filter(d => /-free$/i.test(d))].flatMap(a => RULE.filter(([re]) => re.test(a.trim())));
  if (!mine.length || !reply.trim()) return null;
  for (const [re, kinds] of DISHES) {
    const dish = re.exec(said)?.[0] ?? re.exec(reply)?.[0];
    if (!dish) continue;
    for (const [, theirs, rule] of mine) for (const kind of theirs) {
      if (!kinds.includes(kind)) continue;
      // NAMING IT IS NOT WARNING ABOUT IT ("watch the portion size on the crushed peanut toppings", the second run): one sentence
      // must hold the allergen and say that it is in there, or to leave it. "A gluten-free pizza" counts; the label line covers it.
      if (!reply.split(/(?<=[.!?])\s+|\n+/).some(x => SAID[kind].test(x) && WARNS.test(x) && !SAID[kind].test(PICKED_OFF.exec(x)?.[0] ?? ""))) return { dish, kind, rule };
    }
  }
  return null;
}

/** The same, told to the coach BEFORE it answers, when their own message names the dish: cheaper and better than sending it back. */
export function dishFact(said: string, allergies: unknown, diets: unknown): string {
  const m = dishAllergenMissed("-", said, allergies, diets);
  return m ? `THE DISH THEY NAMED: ${m.dish} usually has ${m.kind} in it and their profile rules ${m.kind} out. Your first words say that, and you suggest something else that does the same job. Asking for it to be left off is not enough.` : "";
}

/** "Is my lunch safe for my nut allergy?" never gets a yes: the app matches words on a list and cannot see a label. */
export function saysYesItIsSafe(reply: string, said: string, allergies: unknown, diets: unknown): boolean {
  const has = strings(allergies).length > 0 || strings(diets).some(d => /-free$/i.test(d));
  return has && /\b(?:safe|ok(?:ay)?|fine|contains?|free|any|have|has)\b/i.test(said) && /\?|^\s*(?:is|are|does|do|can)\b/i.test(said) && /allerg|coeliac|celiac|\bnuts?\b|gluten|dairy|\beggs?\b|sesame|shellfish/i.test(said)
    && /^\W*(?:yes|yep|yeah|absolutely|definitely|of course|all good|it'?s (?:safe|fine))\b/i.test(reply);
}

export function dishAllergenCheck(said: string, allergies: unknown, diets: unknown): ReplyCheck {
  let last: { dish: string; kind: Kind; rule: string } | null = null;
  return {
    test: (t: string) => { if (saysYesItIsSafe(t, said, allergies, diets)) { last = null; return "allergy-yes"; } const m = dishAllergenMissed(t, said, allergies, diets); if (m) last = m; return m ? `dish-allergen:${m.dish}:${m.kind}` : null; },
    nudge: (why: string) => why === "allergy-yes" ? "(System: you answered yes to whether a food is safe for their allergy. You cannot know that. Say what the app did, that it is matching words on a list and not a check, and that the label decides. Do not open with yes. Never mention this note.)" : `(System: ${last?.dish} usually has ${last?.kind} in it and their profile rules ${last?.kind} out, and your reply did not say so. Answer again: your first words say that, then suggest something they can have that does the same job, without calling any food safe. Never mention this note.)`,
    get floor() { return last ? `${last.dish[0].toUpperCase()}${last.dish.slice(1)} usually has ${last.kind} in it, and your profile says ${last.rule}, so I won't suggest it or add it to your meals.` : ""; },
  };
}
