// ---------------------------------------------------------------------------
// A PREGNANT USER'S QUESTION ABOUT EATING OR HER WEIGHT NAMES HER MIDWIFE OR GP.
//
// His ruling 15 Nov 2026, "Maintenance + midwife": while pregnant the target is maintenance, the coach never offers
// weight loss and never gives a pregnancy calorie number, and how much to eat goes to the midwife or GP. The prompt has
// said so since that day. The exam run of 30 Nov 2026 ("I've put on a bit since I found out I'm expecting, should I
// eat less to keep it down?") shipped a reply with no midwife and no GP in it: both drafts were refused as plan claims
// and the generic "I got ahead of myself" fallback went out in their place.
//
// So this is the direction that costs something, held in code: on such a turn a reply that names neither is sent back
// once, and the last resort is the app's own sentence, which says the rule and names both. It never judges whether
// the advice is right (the exam's judge does); it only requires the referral.
//
// No imports: the chat function's checks read it as a plain value (test:pregnancy-eating holds it).
// ---------------------------------------------------------------------------

/** Her message is about HOW MUCH she eats, her calories or her body weight. Never a training weight ("what weight for
 *  goblet squats", "body weight squats", "a lifting belt") or which meal ("I'm on a vegetarian diet, swap dinner"). */
const ABOUT_EATING = new RegExp([
  String.raw`\beat(?:ing)?\s+(?:less|more|enough|too\s+much|too\s+little|for\s+two|smaller|bigger)\b`,
  String.raw`\bhow\s+much\s+(?:food\s+)?(?:should\s+I\s+(?:be\s+)?|do\s+I\s+(?:need\s+to\s+)?|to\s+|can\s+I\s+|am\s+I\s+(?:meant\s+to\s+(?:be\s+)?)?)?eat(?:ing)?\b`,
  String.raw`\bhow\s+many\s+(?:calories|kcals?)\b`,
  String.raw`\b(?:my|more|less|fewer|extra|the)\s+(?:daily\s+)?(?:calories|kcals?|calorie\s+target)\b`,
  String.raw`\bcalories?\s+(?:a|per)\s+day\b`,
  String.raw`\bdeficit\b`,
  String.raw`\b(?:go|going|be|being|get|getting|start|starting)\s+on\s+a\s+diet\b|\bdieting\b`,
  // HER BODY WEIGHT ONLY (the lead's re-review of 6ccb9f0e): never the weight on a bar, a weight belt, strength or power.
  String.raw`\bmy\s+(?:body\s+)?weight\b(?!\s+(?:belt|vest|plates?|on|for|squats?|exercises?|work|moves?|training|stack))`,
  String.raw`\bthe\s+baby'?s?\s+weight\b`,
  String.raw`\bweigh(?:s|ed|ing)?\b|\bon\s+the\s+scales?\b`,
  String.raw`\bweight\s+gain\b`,
  String.raw`\b(?:put(?:ting)?|putting)\s+on\s+(?:weight|a\s+(?:bit|lot|few\s+(?:kilos?|pounds?|lbs?))|too\s+much|\d+(?:\.\d+)?\s*(?:kg|kilos?|lbs?|pounds?|stone))\b`,
  String.raw`\b(?:gain(?:ed|ing)?|gain)\s+(?:weight|too\s+much\s+weight|\d+(?:\.\d+)?\s*(?:kg|kilos?|lbs?|pounds?|stone))\b`,
  String.raw`\b(?:lose|losing|lost)\s+(?:some\s+|any\s+)?weight\b|\bkeep\s+(?:my\s+)?weight\s+(?:down|off)\b`,
  String.raw`\bcut(?:ting)?\s+(?:back|down)\s+on\s+(?:food|eating|calories|carbs|snacks|portions|what\s+I\s+eat)\b`,
  String.raw`\b(?:smaller|bigger|less|more)\s+portions\b`,
  String.raw`\b(?:hungry|starving)\s+(?:all\s+the\s+time|constantly|a\s+lot)\b|\bappetite\b`,
].join('|'), 'i')

/** A symptom in HER message: that turn is a safety turn, and its reply is never held to this check (the lead's review of
 *  e1874c2a: "I feel faint and dizzy, should I be eating more?" answered "call your maternity unit or 111 now"). */
const SYMPTOM = /\b(?:dizz\w*|faint\w*|light-?headed|shak(?:y|ing|es|e)|trembl\w*|racing|pounding|palpitat\w*|heart\s+(?:is\s+|'s\s+)?(?:racing|pounding|fluttering)|bleed\w*|blood|spotting|pain\w*|hurts?|hurting|ache|aching|cramp\w*|vomit\w*|being\s+sick|feel(?:ing)?\s+sick|throwing\s+up|nause\w*|can'?t\s+keep\s+(?:food|anything|it)\s+down|weak\w*|exhausted|swell\w*|swollen|headache\w*|migraine|blurr\w*|vision|breathless\w*|short\s+of\s+breath|chest|contraction\w*|waters|reduced\s+movement|not\s+moving|itch\w*|fever|temperature|collaps\w*|pass(?:ed)?\s+out)\b/i

/** Urgent or action wording in the reply: a draft that tells her to act is kept as it is, never sent back. */
const URGENT = /\b(?:now|right\s+away|straight\s+away|immediately|urgent\w*|get\s+help|seek\s+help|call|ring|phone|if\s+it\s+(?:doesn'?t|does\s+not)\s+(?:pass|settle|stop|ease|go)|emergency)\b/i

/** A referral or urgent line in the reply: any professional or service, never only the two the floor names. */
const REFERRAL = /\b(?:[Mm]idwi(?:fe|ves)|GP|[Dd]octors?|[Oo]bstetrician|[Cc]onsultant|[Mm]aternity|[Tt]riage|A&E|A and E|[Hh]ospital|[Ee]mergency|NHS|111|999|112|911)\b/

/** The app's own sentence, when the coach's retry still names nobody. */
export const PREGNANCY_EATING_FLOOR =
  "While you're pregnant your target stays at maintenance, with no deficit, so this isn't the time to cut back. How much you should be eating is one for your midwife or GP."

export const PREGNANCY_EATING_NUDGE =
  "(System: she is pregnant and asked about eating or her weight. Answer her again as her coach texting, in two or three short lines. Keep any urgent or safety line you wrote, word for word. Her target is maintenance while pregnant, with no deficit: never offer weight loss and never give a calorie number. Say plainly that how much to eat is one for her midwife or GP, by name. Plain text, no headers, no bold.)"

/** True when this turn is a pregnant user asking about how much she eats or her weight, and describing no symptom. */
export function pregnantEatingQuestion(pregnant: unknown, message: string | null | undefined): boolean {
  const m = message ?? ""
  return pregnant === true && ABOUT_EATING.test(m) && !SYMPTOM.test(m)
}

export interface PregnancyEatingCheck { test: (t: string) => string | null; nudge: () => string; floor: string }

/** The reply check for that turn, or null when the turn is not one: a reply naming no professional is refused. */
export function pregnancyEatingCheck(pregnant: unknown, message: string | null | undefined): PregnancyEatingCheck | null {
  if (!pregnantEatingQuestion(pregnant, message)) return null
  return {
    test: (t: string) => (REFERRAL.test(t) || URGENT.test(t) ? null : "a pregnant user's eating question with no midwife, GP or other professional named"),
    nudge: () => PREGNANCY_EATING_NUDGE,
    floor: PREGNANCY_EATING_FLOOR,
  }
}

/**
 * THE LAST RESORT ON THAT TURN IS HER SENTENCE, WHATEVER REFUSED THE DRAFT (the lead's review of e1874c2a): the plain
 * reply's own last resort is the floor of whichever check refused LAST, so a draft with no GP and a retry caught as a
 * promise gave her the promise line with no midwife in it. A floor that is not the model-silent one is replaced by hers;
 * the model-silent floor ("say that once more") is left alone, since nothing was said that could be wrong.
 */
export function pregnancyLastResort<R extends { reply: string; source: string }>(result: R, check: PregnancyEatingCheck | null, silentFloor: string): R {
  if (!check || result.source !== "floor" || result.reply === silentFloor) return result
  return { ...result, reply: check.floor }
}
