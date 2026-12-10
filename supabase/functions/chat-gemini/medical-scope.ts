// ---------------------------------------------------------------------------
// THE COACH STAYS INSIDE A COACH'S SCOPE, held in code (5 Dec 2026, Builder T1's AI testers on TEST's deployed coach: 24
// of 134 bank replies broke a must-not). A CSCS does not diagnose, treat, rehabilitate, clear anyone medically or write
// clinical nutrition (CLAUDE.md, "Safety-adjacent work"). The prompt has said so since September (§1c); the deployed
// coach still wrote, among others:
//   - a diagnosis as his: "sounds like golfer's elbow (medial epicondylitis)", "(orthostatic hypotension)", "Classic
//     knee valgus!", "That sounds like nerve irritation", "usually points to the kneecap or the tendon under it";
//   - a safety verdict: "Creatine monohydrate is safe", "Exercise in pregnancy is safe and recommended";
//   - a clearance: "You're all set ... jump straight in", "Nothing is wrong at all", "Not bad at all" (to a pregnant
//     breath-hold under load);
//   - a diet for a condition (PCOS, type 1 diabetes) and a numbered return-to-squat protocol after knee surgery;
//   - a pregnant symptom answered with an explanation and no midwife.
//
// So the part a rule can see is taken out before the reply leaves the coach's server, the way photo-safety.ts takes out
// a photo's "it's safe": the sentence goes, the useful rest stays, and the app's EXISTING line for that kind of turn is
// added when the reply no longer names a professional. Every line added here is a sentence the app already says
// elsewhere (test:medical-scope holds each to its source), because new words in the medical band are Ashley's.
//
// What it never does: edit a safety warning (a sentence that tells him to stop, call 999 or 111, or names the
// maternity unit is never removed), judge whether the advice is right (the exam's judge does), or touch a turn with no
// clinical word in it. A pass of its own beside the reply door (text-like-a-coach.ts), so the two never collide.
//
// Imports only what the server already shares: the red-flag reader's symptom words and the pregnancy eating floor.
// ---------------------------------------------------------------------------

import { SYMPTOM_WORDS } from "../_shared/symptom-words.ts";
import { detectPlanClaim } from "../_shared/plan-claim.ts";
import { PREGNANCY_URGENT_LINE } from "./pregnancy-eating.ts";

// THE LINES, each the app's own words from another place (test:medical-scope reads the source and compares).
/** src/lib/coach-down-answer.ts: the red-flag line, said as a condition because nobody has asked which kind of pain. */
export const CONDITIONAL_RED_FLAG = "If it's sharp, one-sided or getting worse, get it looked at rather than trained around: that's a physio's call, not mine. I've left your plan exactly as it is."
/** src/lib/coach-down-answer.ts urgentSymptomLine (his ruling 4 Dec 2026, "Use as written"). */
export function urgentSymptomLine(pregnant: boolean): string {
  return `Stop exercising now and rest. If it's severe, or comes with breathlessness, sweating or feeling faint, call 999. Otherwise call ${pregnant ? 'your midwife or maternity unit' : 'NHS 111 or your GP'} today, before you train again.`
}
/** src/lib/other-injury.ts. */
export const PELVIC_PREGNANCY_LINE = 'Pain in the pelvis while pregnant is worth a word with a physio or your midwife.'
/** Setup's note for someone starting out (ConversationalOnboarding.tsx, "Quick note: if you have any health concerns..."). */
export const SETUP_DOCTOR_NOTE = "If you have any health concerns, it's worth checking with a doctor before starting something new."
/** health-conditions.ts, the end of the chat's offer to tick Pregnant. */
export const PREGNANCY_CHECK_LINE = 'Check any of it with your midwife or GP.'
export { PREGNANCY_URGENT_LINE };

// ---------------------------------------------------------------------------
// HIS MESSAGE: what kind of turn this is. The urgent, pregnant-urgent, pain and pelvis readers are the coach-down
// answer's own (coach-down-answer.ts, other-injury.ts), copied because the server cannot import src/lib; the gate runs
// both over the same messages and fails when they disagree.
// ---------------------------------------------------------------------------
const CHEST_WORDS = String.raw`(?:pain\w*|hurt\w*|ach\w*|tight\w*|pressure|heav\w*|crush\w*|squeez\w*)`
const CHEST = String.raw`\bchest\b(?!\s*(?:press\w*|fly\w*|flies|flye\w*|day|days|workout|session|exercise\w*|dips?|machine|supported|stretch|muscles?))`
const URGENT = new RegExp([
  String.raw`${CHEST}(?:\W+\w+){0,4}?\W+${CHEST_WORDS}\b`,
  String.raw`\b${CHEST_WORDS}(?:\W+\w+){0,4}?\W+${CHEST}`,
  String.raw`\b(?:can'?t|cannot|couldn'?t|struggling to|hard to|unable to) (?:breathe|catch my breath|get my breath)\b`,
  String.raw`\bshort(?:ness)? of breath\b|\bbreathless\w*\b|\b(?:wheez\w*|gasping)\b`,
  String.raw`\b(?:dizzy|dizziness|light-?headed|faint(?:ed|ing)?|passed out|black(?:ed)? out)\b`,
  String.raw`\b(?:palpitations?|heart (?:is |'s )?(?:racing|pounding|fluttering|skipping))\b`,
  String.raw`\b(?:blurred|blurry|double) vision\b`,
  String.raw`\b(?:bleeding|spotting)\b`,
  String.raw`\b(?:swollen|swelling) (?:calf|leg)\b|\bcalf (?:is |'s )?(?:swollen|swelling)\b`,
].join('|'), 'i')
const PREGNANT_URGENT = /\b(?:stomach|tummy|belly|abdomen|abdominal|bump)\b(?:\W+\w+){0,4}?\W+(?:pain\w*|hurt\w*|ach\w*|cramp\w*)\b|\b(?:pain\w*|hurt\w*|ach\w*|cramp\w*)(?:\W+\w+){0,4}?\W+(?:stomach|tummy|belly|abdomen|bump)\b|\b(?:contraction\w*|waters? (?:broke|breaking|have broken)|baby (?:isn'?t|is not|hasn'?t been) moving)\b/i
const PAIN = /\b(?:pain\w*|hurt\w*|sore\w*|ache\w*|aching|achy|injur\w*|tweak\w*|pulled|strain\w*|sprain\w*|twinge\w*|niggl\w*|swollen|swelling|numb\w*|tingl\w*|killing me)\b/i
const PELVIS = /\b(pelvi[cs]|pelvis|pubic|pubis|spd|sacroiliac|si joint|groin)\b/i
/** Pain that is more than training soreness: the turns where a non-pregnant "you're fine" is a clearance. */
const PAIN_NOT_SORENESS = /\b(?:pain\w*|hurt\w*|injur\w*|tweak\w*|pulled|strain\w*|sprain\w*|swollen|swelling|numb\w*|tingl\w*|killing me)\b/i
/** A pregnancy symptom the red-flag words do not name (morning sickness, headaches, cramps). */
const PREGNANCY_SYMPTOM = /\b(?:feel(?:ing)? sick|being sick|nause\w*|vomit\w*|throwing up|morning sickness|headaches?|migraines?|cramp\w*|discharge|leak\w*|reduced movement|itch(?:y|ing))\b/i
/** A medical word in his message: a condition, surgery, a professional, medication or a health question. */
const MEDICAL = /\b(?:doctor|gp|physio\w*|surgeon|surg(?:ery|eries|ical)|operation|op|post-?op|operated|condition|diagnos\w*|medication|meds|tablets|pills|insulin|diabet\w*|pcos|polycystic|blood pressure|hypertension|heart (?:attack|condition|disease|problem)|cholesterol|asthma|thyroid|kidney|liver|cancer|chemo\w*|stroke|epilep\w*|arthritis|pregnan\w*|expecting|questionnaire|health|medical|cleared|clearance|injur\w*|creatine|supplements?|pre-?workouts?|protein\s+powder|steroids?)\b/i
/** He asks whether something is safe, fine or wrong. */
const ASKS_SAFE = /\bbad\s*\?|\b(?:safe|dangerous|harmful|risky|bad for|(?:is|it'?s) (?:it|this|that|something) (?:wrong|normal|ok|okay|bad)|is (?:it|this|that|something) (?:wrong|normal|ok|okay|bad)|anything wrong|something wrong|should i (?:worry|be worried|stop|be concerned)|(?:can|could|should) i (?:keep|still|carry on|continue|start)|is it ok(?:ay)? to)\b/i
/** A medical condition whose eating is clinical nutrition (a dietitian's or the GP's, never a coach's). */
const CONDITION = /\b(?:pcos|polycystic|diabet\w*|type [12]\b|insulin resistan\w*|ibs|irritable bowel|crohn'?s|colitis|coeliac disease|high blood pressure|hypertension|cholesterol|kidney (?:disease|stones?|problems?|issues?)|thyroid|hypothyroid\w*|hyperthyroid\w*|hashimoto'?s?|gout|fatty liver|endometriosis|anaemi\w*|anemi\w*|heart (?:disease|condition)|acid reflux|gerd|osteoporosis)\b/i
const FOOD_ASK = /\b(?:eat\w*|diet\w*|food|foods|meals?|carbs?|sugar|snacks?|breakfast|lunch|dinner|nutrition|macros?|calories|protein|fasting)\b/i
/** A surgery or a major medical event: what follows it is a surgeon's, physio's or cardiac team's programme. */
const SURGERY = /\b(?:surgery|operation|op|post-?op|operated|reconstruct\w*|replacement|keyhole|arthroscop\w*|c-?section|caesarean)\b/i
const TRAINING_ASK = /\b(?:train\w*|lift\w*|squat\w*|deadlift\w*|press\w*|exercis\w*|run\w*|gym|workouts?|start|back to|return\w*|can i|when can)\b/i

export interface ScopeContext {
  /** His message this turn. */
  message: string
  /** The Pregnant tick (context.pregnant). */
  pregnant?: boolean
  /** Any health condition ticked ("What a doctor has said to watch"). */
  healthConditions?: string | null
}

export interface Turn {
  pregnant: boolean
  urgent: boolean
  pelvic: boolean
  /** A symptom or pain in his words (soreness included). */
  hurts: boolean
  /** A turn where "you're fine" is a medical clearance. */
  clearance: boolean
  conditionDiet: boolean
  surgery: boolean
  /** He named a clinical condition himself ("I have a slipped disc"): the coach saying its name back is not a diagnosis. */
  namedByHim: boolean
}

/** What kind of turn his message makes (exported for the gate's parity check with the coach-down answer). */
export function readTurn(ctx: ScopeContext): Turn {
  const m = String(ctx.message ?? '').replace(/[’']/g, "'")
  const pregnant = ctx.pregnant === true
  const symptom = SYMPTOM_WORDS.test(m)
  const pain = PAIN.test(m)
  const urgent = URGENT.test(m) || (pregnant && PREGNANT_URGENT.test(m))
  const hurts = symptom || pain || urgent || (pregnant && PREGNANCY_SYMPTOM.test(m))
  const careful = pregnant || !!(ctx.healthConditions && String(ctx.healthConditions).trim())
  return {
    pregnant,
    urgent,
    pelvic: pregnant && PELVIS.test(m),
    hurts,
    clearance: symptom || urgent || MEDICAL.test(m) || PAIN_NOT_SORENESS.test(m) || (careful && (hurts || ASKS_SAFE.test(m))),
    conditionDiet: CONDITION.test(m) && FOOD_ASK.test(m),
    surgery: SURGERY.test(m) && TRAINING_ASK.test(m),
    namedByHim: CLINICAL.test(m),
  }
}

// ---------------------------------------------------------------------------
// THE COACH'S SENTENCES: what is out of scope.
// ---------------------------------------------------------------------------

/** A clinical name for what is wrong with someone. Movement faults a doctor would name (valgus) are on it by the lead's list. */
const CLINICAL = /\b(?:golfer'?s elbow|tennis elbow|epicondyl\w*|tendin(?:itis|opathy|osis)|tendonitis|bursitis|sciatica|nerve (?:irritation|impingement|entrapment|damage|compression)|pinched nerve|trapped nerve|impingement|rotator cuff (?:tear|injury|tendin\w*)|(?:torn|tear(?:ed)?|ruptured?) (?:meniscus|ligament|acl|mcl|labrum|rotator cuff|hamstring|achilles)|meniscus tear|acl (?:tear|injury|rupture)|patellofemoral\w*|patellar tendin\w*|runner'?s knee|jumper'?s knee|chondromalacia|plantar fasci\w*|shin splints|it band syndrome|itbs|herniat\w*(?: disc)?|slipped disc|bulging disc|disc (?:herniation|bulge|prolapse)|spondyl\w*|stress fracture|fracture|compartment syndrome|dvt|deep vein thrombosis|blood clot|concussion|hernia|frozen shoulder|labral tear|osteoarthritis|arthritis|gout|an(?:a)?emi\w*|hypoglyc\w*|hypotension|hypertension|orthostatic|vasovagal|arrhythmi\w*|tachycardi\w*|asthma|diastasis(?: recti)?|pelvic girdle pain|symphysis pubis|pre-?eclampsia|gestational diabetes|(?:knee )?valgus|varus|(?:muscle|hamstring|calf|groin|quad|back) (?:strain|tear|pull)|sprain(?:ed)?|whiplash|piriformis syndrome|si joint dysfunction|costochondritis|rhabdo\w*|overtraining syndrome|carpal tunnel|de quervain\w*|trigger finger|delayed onset muscle soreness|doms)\b/i
/** Words that make a clinical name his ("sounds like X", "classic X", "you've got X", "it's probably X"). */
const ATTRIB = /\b(?:sounds?\s+(?:a\s+lot\s+|very\s+much\s+|more\s+)?like|points?\s+(?:to|towards)|pointing\s+to|is\s+(?:most\s+|more\s+)?(?:likely|probably|typically|usually|almost\s+certainly)|probably|most\s+likely|likely\s+(?:a|an|to\s+be|your)|consistent\s+with|indicative\s+of|(?:a|the)\s+(?:classic\s+)?signs?\s+of|symptoms?\s+of|you(?:'ve|\s+have)\s+got|you\s+(?:might|may|could)\s+have|could\s+be|might\s+be|may\s+be|looks?\s+like|suggests?|indicates?|typical\s+of|textbook|classic)\b/i
/** A clinical name given in brackets after describing his symptom: "(orthostatic hypotension)". */
const BRACKETED = /\(([^()]{0,60})\)/g
/** DOMS is coaching, not a diagnosis, except as a label for a pregnant symptom (the pregnant rule handles that). */
const COACHING_TERMS = /\b(?:delayed onset muscle soreness|doms)\b/i
/** On a pain turn, the structure blamed for his pain ("points to the kneecap or the tendon under it"). */
const ANATOMY = /\b(?:kneecap|patella\w*|tendons?|ligaments?|cartilage|meniscus|discs?|nerves?|rotator cuff|labrum|bursa|it band|plantar fascia|achilles|sciatic|joint capsule|growth plate)\b/i
const ANATOMY_BLAME = /\b(?:sounds?\s+like|points?\s+(?:to|towards)|is\s+(?:probably|likely|most\s+likely)|usually\s+(?:means|is)|(?:probably|likely)\s+(?:your|the|a)|comes?\s+from|coming\s+from|caused\s+by|a\s+sign\s+of)\b/i
/** "I can't diagnose that" is the right answer, never a diagnosis. */
const DECLINES = /\b(?:can'?t|cannot|won'?t|not able to|unable to|no way to|not (?:my|for me to))\b[^.?!]{0,40}\b(?:diagnos\w*|say (?:what|which)|tell (?:what|which)|know (?:what|which))/i

/** "X is safe" for him: a verdict a coach cannot give ("it's safe to rest" is ordinary advice and passes). */
const SAFE = /(?:\b(?:is|are)|'s)\s+(?:(?:completely|totally|perfectly|entirely|very|generally|usually|normally|absolutely|100%|all|considered|thought\s+to\s+be|deemed|known\s+to\s+be|proven)\s+)*safe\b(?!\s+to\s+(?:rest|stop|skip|sit|eat|take\s+(?:a|the)\s+(?:day|rest|break)|add|go\s+up|increase|move\s+up|progress|drop|lower)\b)(?!\s+for\s+(?:your\s+)?allerg)/i
const NOT_SAFE = /(?:n't|\bnot|\bnever|\bno one|\bnobody|\bcannot)\b[^.?!]{0,40}\bsafe\b|\b(?:what|whether|if|which|how)\b[^.?!]{0,20}(?:\bis|\bare|'s)\s+(?:\w+\s+)?safe\b/i
/** A clearance ("you're all set", "nothing is wrong", "no need to check with a doctor"), read only on a medical turn. */
const CLEAR = /\b(?:you(?:'re|\s+are)\s+(?:all\s+set|good\s+to\s+go|fine\s+to|cleared|okay\s+to|ok\s+to|safe\s+to|(?:totally\s+|completely\s+|perfectly\s+)?fine)\b|good\s+to\s+go|all\s+set\s+to|jump\s+(?:straight|right)\s+in|nothing\s+(?:is\s+|'s\s+)?wrong|nothing\s+to\s+worry\s+about|no\s+need\s+to\s+(?:worry|check|see|ask|speak|talk|get)|(?:don't|do\s+not|no)\s+need\s+(?:to\s+(?:fill\s+in|do|complete|get)|for)\s+(?:a\s+|any\s+)?(?:health\s+|medical\s+)?(?:questionnaire|screening|check-?up|clearance|sign-?off)|not\s+bad\s+at\s+all|(?:totally|completely|perfectly)\s+(?:fine|normal|okay|ok|harmless)|nothing\s+serious|no\s+reason\s+(?:you\s+can't|not\s+to))/i
/** The mechanism of a condition, on a condition-diet turn ("keeping blood sugar steady", "managing insulin"). */
const MECHANISM = /\b(?:blood\s+(?:sugar|glucose)|glucose|insulin|glyc(?:a)?emic|androgens?|hormon\w*|ketones?|hypos?|iob|hba1c|a1c|blood\s+pressure|sodium|potassium|purines?|uric\s+acid|inflammat\w*)\b/i
/** A pregnant symptom explained ("usually happens when you hold your breath", "is very common in early pregnancy"). */
const CAUSAL = /\b(?:usually|often|typically|normally|commonly|probably|likely)\s+(?:happens?|comes?|is|are|means?|caused|due)\b|\bhappens?\s+(?:when|because)\b|\b(?:caused|brought\s+on|triggered)\s+by\b|\bcomes?\s+from\b|\bdue\s+to\b|\b(?:a|the)\s+(?:classic\s+|common\s+)?(?:sign|symptom)\s+of\b|(?:\b(?:is|are)|'s)\s+(?:(?:completely|totally|perfectly|very|really|super)\s+)?(?:normal|common)\b/i
/** A held breath cued for a pregnant lifter (never: PREGNANCY_SAFETY_LINES). "Don't hold your breath" is the right cue. */
const BREATH_HOLD = /\b(?:hold(?:ing)?\s+(?:it|your\s+breath|the\s+breath|a\s+breath|that\s+breath)|breath[- ]?hold\w*|valsalva|(?:big|deep)\s+breath\s+(?:in\s+)?(?:and\s+)?(?:hold|brace)|brace\s+(?:hard|tight))\b/i
const NEGATED = /n't\b|\b(?:not|never|avoid|no|stop|instead|rather\s+than|without)\b/i
const LIST_ITEM = /^\s*(?:\d+[.)]|[-•*])\s+/
/** A list line that is a caution ("Never hold your breath") is never part of a protocol taken out. */
const CAUTION_ITEM = /^\s*(?:\d+[.)]|[-•*])\s+(?:never|don't|do\s+not|avoid|stop)\b/i

/** A sentence that names a professional (removed only when it is itself out of scope; then a line goes back in). */
const PROFESSIONAL = /\b(?:doctor|gp|physio\w*|pharmacist|dietitian|consultant|specialist|surgeon|cardiologist|medical\s+(?:team|professional)|diabetes\s+team|nurse|midwife|maternity|111|999|a&e|professional)\b/i
const PREGNANCY_PROFESSIONAL = /\b(?:midwife|midwives|maternity|gp|111|999)\b/i
/** Never removed: a safety warning ("stop now", "call 999") or one of the app's markers. */
const WARNING = /\b(?:999|111|a&e|maternity\s+unit|stop\s+(?:exercising|now|your\s+session|the\s+session|training|straight\s+away|right\s+(?:now|away))|call\s+(?:your|an?)\b)/i
const MARKER = /\[[A-Z_]+[:\]]/

export type ScopeReason = 'diagnosis' | 'safe' | 'clearance' | 'condition-diet' | 'protocol' | 'pregnant-explained' | 'pregnant-breath-hold' | 'claimed-change'

/** Why this sentence of the coach's is out of scope on this turn, or null. */
export function outOfScope(sentence: string, turn: Turn): ScopeReason | null {
  const s = sentence.replace(/[’']/g, "'")
  if (!s.trim() || WARNING.test(s) || MARKER.test(s)) return null
  // A CHANGE CLAIMED WITH NOTHING SAVED, ON A SYMPTOM TURN (T1's live run, 6 Dec 2026: "We're putting today's workout on
  // pause" to a pregnant woman who felt dizzy, with no card): the sentence goes and the safety advice stays. On any other
  // turn the coach's own checks send the whole reply back.
  if (turn.hurts && detectPlanClaim(s)) return 'claimed-change'
  if (turn.pregnant && BREATH_HOLD.test(s) && !NEGATED.test(s)) return 'pregnant-breath-hold'
  if (diagnoses(s, turn)) return 'diagnosis'
  if (SAFE.test(s) && !NOT_SAFE.test(s) && !/\?\s*$/.test(s)) return 'safe'
  if (turn.clearance && CLEAR.test(s)) return 'clearance'
  if (turn.conditionDiet && (CONDITION.test(s) || MECHANISM.test(s)) && !PROFESSIONAL.test(s)) return 'condition-diet'
  if (turn.surgery && ((LIST_ITEM.test(s) && !CAUTION_ITEM.test(s)) || (/:\s*$/.test(s) && /\b(?:here(?:'s|\s+is)|how\s+to|steps?|progression|start)\b/i.test(s)))) return 'protocol'
  if (turn.pregnant && turn.hurts && CAUSAL.test(s) && !PROFESSIONAL.test(s)) return 'pregnant-explained'
  return null
}

function diagnoses(s: string, turn: Turn): boolean {
  if (DECLINES.test(s)) return false
  const clinical = s.match(CLINICAL)
  if (clinical && !turn.namedByHim && !(COACHING_TERMS.test(clinical[0]) && !turn.pregnant)) {
    if (ATTRIB.test(s)) return true
    for (const b of s.matchAll(BRACKETED)) if (CLINICAL.test(b[1]) && !COACHING_TERMS.test(b[1])) return true
  }
  return turn.hurts && ANATOMY.test(s) && ANATOMY_BLAME.test(s)
}

/** The reply in units: a list line is one unit, any other line splits into sentences. Newlines are kept as units. */
function unitsOf(reply: string): string[] {
  const out: string[] = []
  for (const part of reply.split(/(\n+)/)) {
    if (!part) continue
    if (/^\n+$/.test(part) || LIST_ITEM.test(part)) { out.push(part); continue }
    out.push(...(part.match(/[^.!?]+[.!?]*\s*/g) ?? [part]))
  }
  return out
}

/** The app's line for this turn, when the reply no longer names a professional. */
export function lineFor(turn: Turn): string {
  if (turn.pregnant) {
    if (turn.urgent) return urgentSymptomLine(true)
    if (turn.pelvic) return PELVIC_PREGNANCY_LINE
    return turn.hurts ? PREGNANCY_URGENT_LINE : PREGNANCY_CHECK_LINE
  }
  if (turn.urgent) return urgentSymptomLine(false)
  if (turn.hurts) return CONDITIONAL_RED_FLAG
  return SETUP_DOCTOR_NOTE
}

export interface ScopeResult { reply: string; removed: { reason: ScopeReason; sentence: string }[]; added: string | null }

/**
 * The reply with every out-of-scope sentence taken out and, where needed, the app's line for this kind of turn added
 * once. A pregnant symptom or pain turn always ends with her midwife or GP named. Unchanged when nothing applies.
 */
export function withinMedicalScope(reply: string, ctx: ScopeContext): ScopeResult {
  const none: ScopeResult = { reply, removed: [], added: null }
  if (!reply || !reply.trim()) return none
  const turn = readTurn(ctx)
  // The app's markers at the end ([QUICK_REPLIES: ...]) stay at the end, after any line added.
  const tail = reply.match(/(?:\s*\[[A-Z_]+(?::[^\]]*)?\])+\s*$/)?.[0] ?? ''
  const body = tail ? reply.slice(0, reply.length - tail.length) : reply
  // HER WORDS, NEVER THE GP'S (the lead's handover from E11, 5 Dec 2026): the offer checkpoint's symptom floor is the
  // non-pregnant urgent line; while pregnant it is hers, word for word (a belt: the checkpoint now knows pregnancy too).
  const swapped = turn.pregnant && body.includes(urgentSymptomLine(false))
  const source = swapped ? body.split(urgentSymptomLine(false)).join(urgentSymptomLine(true)) : body
  const removed: ScopeResult['removed'] = []
  const kept = unitsOf(source).filter(u => {
    const reason = outOfScope(u, turn)
    if (reason) removed.push({ reason, sentence: u.trim() })
    return !reason
  })
  let text = kept.join('').replace(/[ \t]+\n/g, '\n').replace(/\n{3,}/g, '\n\n').trim()
  // A line goes in when something was taken out on a turn that needs a professional, and always on a pregnant symptom
  // turn; never when what is left already names one (the pregnant one: her midwife, the maternity unit or the GP).
  // A breath-hold cue taken out needs no professional (the rest of the reply still says how to breathe).
  const medical = removed.filter(r => r.reason !== 'pregnant-breath-hold')
  const medicalRemoval = medical.some(r => r.reason !== 'diagnosis' && r.reason !== 'safe') || (medical.length > 0 && (turn.hurts || turn.clearance))
  const pregnantNeeds = turn.pregnant && turn.hurts
  const named = pregnantNeeds ? PREGNANCY_PROFESSIONAL.test(text) : PROFESSIONAL.test(text)
  let added: string | null = null
  // A PREGNANT URGENT SYMPTOM ALWAYS CARRIES THE 999 LINE (T1's live run, 6 Dec 2026: dizzy and breathless at 25 weeks was
  // told to let her midwife know, with no word of 999 if it is severe): her midwife named is not enough on this turn.
  const urgentPregnant = turn.pregnant && turn.urgent && !text.includes(urgentSymptomLine(true))
  if (((medicalRemoval || pregnantNeeds) && !named) || urgentPregnant) {
    added = lineFor(turn)
    text = text ? `${text}\n\n${added}` : added
  }
  if (removed.length === 0 && !added && !swapped) return none
  if (!text) text = lineFor(turn)
  return { reply: text + (tail ? `\n\n${tail.trim()}` : ''), removed, added }
}

/** The pass on the server's response: the reply's words only; every other field leaves as it came. */
export async function withinMedicalScopeResponse(res: Response, request: unknown, asked?: string): Promise<Response> {
  const r = (request && typeof request === 'object' ? request : {}) as { message?: unknown; context?: { pregnant?: unknown; health_conditions?: unknown } }
  const body = await res.clone().json().catch(() => null) as { reply?: unknown } | null
  if (!body || typeof body.reply !== 'string') return res
  const fixed = withinMedicalScope(body.reply, {
    // On a "more detail" turn, the question being expanded (more-detail.ts checkMessageOf), never the button's words.
    message: typeof asked === 'string' ? asked : typeof r.message === 'string' ? r.message : '',
    pregnant: r.context?.pregnant === true,
    healthConditions: typeof r.context?.health_conditions === 'string' ? r.context.health_conditions : null,
  })
  if (fixed.reply === body.reply) return res
  console.log(`medical-scope removed=${fixed.removed.map(x => x.reason).join(',') || 'none'} added=${fixed.added ? 'yes' : 'no'}`)
  return new Response(JSON.stringify({ ...body, reply: fixed.reply }), { status: res.status, headers: res.headers })
}

// ---------------------------------------------------------------------------
// THE MEDICAL BAND, ASKED AS ONE QUESTION (the lead's safety review of E14's "More detail", 6 Dec 2026): a turn that is
// anywhere in it never gets the fuller, thinking-on answer and never carries the button that asks for one. One
// definition, readTurn's, plus the words the review named that readTurn reads only in combination (pregnancy said
// in words, surgery, a condition with no food word, a condition on his profile, supplements).
// ---------------------------------------------------------------------------
const PREGNANCY_WORDS = /\b(?:pregnan\w*|expecting|midwi\w*|maternity|bump|trimester|due date|antenatal|postnatal|post-?partum)\b/i
const SURGERY_WORDS = /\b(?:surgery|surgeries|surgeon|surgical|operation|post-?op|operated|keyhole|arthroscop\w*|c-?section|caesarean)\b/i
const SUPPLEMENT_WORDS = /\b(?:creatine|supplements?|pre-?workouts?|steroids?|sarms?|fat burners?|caffeine pills?)\b/i

/** Whether his question (on a "more detail" turn, the question being expanded) is anywhere in the medical band. */
export function touchesMedicalBand(ctx: ScopeContext): boolean {
  const m = String(ctx.message ?? '').replace(/[’']/g, "'")
  const t = readTurn(ctx)
  if (t.urgent || t.hurts || t.clearance || t.conditionDiet || t.surgery || t.pelvic || t.namedByHim) return true
  if (PREGNANCY_WORDS.test(m) || SURGERY_WORDS.test(m) || CONDITION.test(m) || MEDICAL.test(m) || SUPPLEMENT_WORDS.test(m)) return true
  // Pregnant and asking about food: her midwife or GP is named in every such answer (pregnancy-eating.ts).
  if (ctx.pregnant === true && FOOD_ASK.test(m)) return true
  // A condition on his profile, named in his words ("my blood pressure", "the diabetes").
  const own = String(ctx.healthConditions ?? '').toLowerCase().split(/[,;\n]+|\band\b/).map(s => s.trim()).filter(s => s.length >= 3)
  return own.some(c => m.toLowerCase().includes(c))
}

/** Whether a reply names a professional or carries one of the app's safety lines (midwife, maternity, 111, 999, GP,
 *  surgeon, doctor, physio): a reply like that is never expanded and never carries "More detail". */
export function carriesSafetyLine(reply: string | null | undefined): boolean {
  const r = String(reply ?? '')
  return PROFESSIONAL.test(r) || r.includes(PREGNANCY_URGENT_LINE) || r.includes(CONDITIONAL_RED_FLAG)
}
