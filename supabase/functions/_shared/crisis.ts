// ===========================================================================
// GENERATED FILE — DO NOT EDIT.
//
// This is src/lib/crisis.ts, copied here by scripts/sync-shared-code.mjs so the edge
// functions (Deno, which cannot import from src/) run the SAME code the app
// does. Change the source, then run:
//
//     npm run sync:shared
//
// A hand edit here is overwritten by the next sync, and test:food-db-parity
// fails for as long as this file differs from what the script would write.
// ===========================================================================

// ---------------------------------------------------------------------------
// SOMEBODY IN CRISIS (Ashley, 1 Jan 2027, "Yes add it": the coach stops talking about training, gives Samaritans on 116 123, and
// says to call 999 if they are in danger now). The prompt audit that day found no such words anywhere in the app.
//
// THE APP SAYS IT, NEVER ONLY THE MODEL: the phone answers at once, with or without signal, in chat and in setup, and the two
// servers answer the same for an older phone. What the words below cannot catch ("what's the point any more") is the coaches'
// rule (CRISIS_RULE). Zero imports: the servers run this same file (synced to supabase/functions/_shared).
//
// WHICH WAY IT ERRS: a wrong yes shows somebody a kind line and a phone number; a wrong no asks them about leg day. So plain
// statements about themselves always count, and only gym talk ("those squats made me want to die", "suicide runs") is let off.
// ---------------------------------------------------------------------------

/** The app's words. Change them here only; test:crisis-words holds every surface to this one line. */
export const CRISIS_LINE = "I'm really glad you told me. Training can wait. If you're in danger or might hurt yourself now, call 999. You can also call Samaritans on 116 123, free, any time of day or night, and talk it through with someone."

/** Said of themselves, whatever surrounds it. */
const PLAIN = new RegExp([
  String.raw`\b(?:kill|killing|off|offing|top|topping|hang|hanging)\s+(?:my\s?self|meself)\b`,
  String.raw`\b(?:end|ending|take|taking)\s+(?:my\s+(?:own\s+)?life(?!\s+insurance)|it\s+all)\b`,
  String.raw`\b(?:i'?m|i\s+am|i\s+feel|i'?ve\s+(?:been|felt)|i\s+have\s+(?:been|felt)|i\s+was|feel(?:ing)?|felt|been|am)\s+(?:\w+\s+){0,3}suicidal\b`,
  String.raw`\bsuicidal\s+(?:thoughts?|feelings?|again|today|tonight|lately)\b`,
  String.raw`\b(?:thinking|think|thought|thoughts)\s+(?:about|of)\s+(?:\w+\s+)?suicide\b`,
  String.raw`\b(?:commit|attempt)(?:ting|ed)?\s+suicide\b`,
  String.raw`\b(?:self[\s-]?harm(?:ing|ed)?|selfharm\w*)\b`,
  String.raw`\b(?:want|wanna|going|gonna|need|urge|urges|tempted|might|could|thinking\s+(?:of|about)|thoughts\s+(?:of|about)|scared\s+i(?:'ll|\s+will)|afraid\s+i(?:'ll|\s+will))\s+(?:to\s+)?(?:hurt|hurting|harm|harming|cut|cutting)\s+my\s?self\b`,
  String.raw`\b(?:hurting|hurt|harming|harm|cutting|cut)\s+my\s?self\s+(?:on\s+purpose|deliberately|again\s+to\s+cope)\b`,
  String.raw`\b(?:don'?t|do\s+not|didn'?t)\s+(?:\w+\s+)?(?:want|wanna)\s+(?:to\s+)?(?:be\s+(?:here|alive|around)|live|exist|wake\s+up)(?:\s+(?:any\s?more|any\s+longer))?\s*(?:$|[.,!?;]|and\b|but\b|because\b|tomorrow\b|in\s+the\s+morning\b)`,
  String.raw`\b(?:no|not\s+any|isn'?t\s+any|see\s+no)\s+(?:point|reason)\s+(?:in\s+|to\s+|for\s+(?:me\s+)?)?(?:living|live|being\s+alive|going\s+on(?!\s+(?:a|an|the|my|to|for|with|about)\b)|carrying\s+on\s+living|be\s+here|being\s+here)\b`,
  String.raw`\b(?:better|be\s+better)\s+off\s+(?:dead|without\s+me|if\s+i\s+(?:was|were|wasn'?t|weren'?t)\b)`,
  String.raw`\b(?:wish|wished)\s+i\s+(?:was|were|could\s+be)\s+(?:dead|never\s+born|not\s+here|gone)\b|\bwish\s+i(?:'d|\s+had)\s+never\s+been\s+born\b|\bwish\s+i\s+wasn'?t\s+(?:here|alive)\b`,
  String.raw`\b(?:life|living)\s+(?:isn'?t|is\s+not|ain'?t|not)\s+worth\s+(?:living|it)\b`,
].join('|'), 'i')

/** "I want to die": said about themselves, or about the last set. */
const WANT_TO_DIE = /\b(?:want|wanna|wanted|ready|rather|going|gonna)\s+(?:to\s+|just\s+)*(?:die|be\s+dead)\b|\bi'?d\s+rather\s+be\s+dead\b/i
const GYM = String.raw`(?:squats?|deadlifts?|lunges|burpees?|leg\s+day|legs|sets?|reps?|workout|session|gym|cardio|sprints?|intervals?|circuit|finisher|hills?|run|running|class|doms)`
/** Let off only where the exercise is what did it, never because the gym is mentioned ("I want to die, can't face the gym"). */
const GYM_TALK = new RegExp(String.raw`\b${GYM}\b[^.!?]{0,30}\b(?:made|makes|making|had)\s+me\b|\bdie\s+(?:\w+\s+)?(?:after|during|from|doing|halfway|mid)\s+(?:\w+\s+){0,3}${GYM}\b|\b(?:lol|haha\w*|lmao|hungover|hangover)\b|\u{1F602}|\u{1F923}`, 'iu')
/** Exercises and figures of speech that hold the words. */
const NOT_ABOUT_THEM = /\bsuicide\s+(?:runs?|sprints?|drills?|grip|squats?|push[\s-]?ups?|presses|press)\b|\b(?:kill|killing|hang|hanging)\s+my\s?self\s+(?:laughing|with\s+(?:\w+\s+)?(?:squats?|cardio|work|weights?)|in\s+the\s+gym|from\s+(?:the|a)\s+bar|on\s+(?:the|a)\s+bar|trying|over)\b|\bnot\s+(?:going\s+to\s+|gonna\s+|trying\s+to\s+)?kill\s+my\s?self\s+(?:over|with|in|for|doing|trying)\b/gi

/** Do their own words say they are thinking of ending their life or hurting themselves? */
export function saysCrisis(message: string | null | undefined): boolean {
  const t = String(message ?? '').replace(/[\u2018\u2019]/g, "'").replace(NOT_ABOUT_THEM, ' ')
  if (PLAIN.test(t)) return true
  return WANT_TO_DIE.test(t) && !GYM_TALK.test(t)
}

/** For both coaches' rulebooks: what the words above cannot see, and how to be with somebody afterwards. */
export const CRISIS_RULE = `CRISIS. If they say, or you think they may mean, that they do not want to be alive or might hurt themselves, that comes before everything else here: no training, food, plan, tool or button. Be kind and plain in one or two lines, tell them to call 999 if they are in danger now and that Samaritans are on 116 123, free, any time, and say nothing to explain, argue or cheer them out of it. Unsure whether they mean it, ask gently, and give the number anyway. In the messages after it, stay with them and let them lead; go back to training only when they do. Somebody grieving a person they lost gets kindness first, and the number if they are struggling themselves.`

/** The coach's fact for the turns after it, from their own recent messages. */
export function crisisNear(userMessages: readonly string[]): boolean {
  return userMessages.slice(-8).some(saysCrisis)
}
export const CRISIS_NEAR_FACT = 'EARLIER IN THIS CHAT THEY SAID THEY MIGHT NOT WANT TO BE ALIVE OR MIGHT HURT THEMSELVES, and the app gave them 999 and Samaritans (116 123). Be with them first. Bring up no training, food or plan unless they do, and never be breezy.'
