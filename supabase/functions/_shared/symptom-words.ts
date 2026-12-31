// ===========================================================================
// GENERATED FILE — DO NOT EDIT.
//
// This is src/lib/symptom-words.ts, copied here by scripts/sync-shared-code.mjs so the edge
// functions (Deno, which cannot import from src/) run the SAME code the app
// does. Change the source, then run:
//
//     npm run sync:shared
//
// A hand edit here is overwritten by the next sync, and test:food-db-parity
// fails for as long as this file differs from what the script would write.
// ===========================================================================

// ---------------------------------------------------------------------------
// A SYMPTOM IN HIS OWN WORDS, written once (5 Dec 2026, the lead's review of the cardio why answer: the coach's server
// needed the red-flag reader's list and had only a reply-rewrite list). Zero imports, so the coach's server has a
// generated copy (scripts/sync-shared-code.mjs -> supabase/functions/_shared/symptom-words.ts).
// red-flag.ts reads it for the park-and-go-quiet rule; chat-gemini/why-in-plan-answer.ts reads it so a message naming
// one never gets the "why it's in your plan" explainer.
// ---------------------------------------------------------------------------

/** A symptom in his own words: a red flag in the coach's §1c sense, or something no coach should train through. */
export const SYMPTOM_WORDS = new RegExp([
  String.raw`\bchest (?:pain|pains|tight\w*|pressure)\b`,
  String.raw`\b(?:can'?t|cannot|couldn'?t|struggling to|hard to) (?:breathe|catch my breath)\b`,
  // Said with no pain word: "my chest feels tight", "my heart's been going funny", "a bit wobbly" (the re-review, 31 Dec 2026).
  String.raw`\bchest(?:['’]s| is| feels?| felt| has been| was| went| gets| got)(?: \w+){0,3} (?:tight\w*|heavy|funny|odd|weird|strange|squeez\w*|crush\w*|burning)\b`,
  String.raw`\bheart(?:['’]s| is| has| was| feels?| felt| keeps| kept| been| went)(?: \w+){0,4} (?:funny|odd|weird|strange|flutter\w*|rac(?:e|es|ed|ing)|pound(?:s|ed|ing)?|skip(?:s|ped|ping)?|jump(?:s|ed|ing|y)|irregular|missing|missed|stopp\w*)\b`,
  String.raw`\b(?:feel(?:s|ing)?|felt|i'?m|been|went|a bit|bit) (?:\w+ ){0,2}(?:wobbly|woozy|unsteady|giddy|shaky|lightheaded)\b`,
  String.raw`\bshort(?:ness)? of breath\b`,
  String.raw`\b(?:dizzy|dizziness|light-?headed|faint(?:ed|ing)?|passed out|black(?:ed)? out)\b`,
  String.raw`\b(?:numb|numbness|tingling|pins and needles)\b`,
  String.raw`\b(?:palpitations?|heart (?:racing|pounding|fluttering))\b`,
  String.raw`\b(?:sharp|stabbing|shooting|severe|searing) (?:\w+ )?pain\b`,
  String.raw`\bpain (?:that|which|and it)?\s*(?:is|'s)? ?(?:getting worse|worse and worse|won'?t go away)\b`,
  String.raw`\b(?:bleeding|spotting)\b`,
  String.raw`\b(?:blurred|blurry|double) vision\b`,
  String.raw`\b(?:pelvic|abdominal|stomach|groin) pain\b`,
  String.raw`\b(?:swollen|swelling) (?:calf|leg|ankle|knee|joint)\b`,
].join('|'), 'i')
