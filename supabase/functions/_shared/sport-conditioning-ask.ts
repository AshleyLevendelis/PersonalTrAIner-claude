// ===========================================================================
// GENERATED FILE — DO NOT EDIT.
//
// This is src/lib/sport-conditioning-ask.ts, copied here by scripts/sync-shared-code.mjs so the edge
// functions (Deno, which cannot import from src/) run the SAME code the app
// does. Change the source, then run:
//
//     npm run sync:shared
//
// A hand edit here is overwritten by the next sync, and test:food-db-parity
// fails for as long as this file differs from what the script would write.
// ===========================================================================

// ---------------------------------------------------------------------------
// "WHAT SHOULD I ADD FOR MY SPORT'S CARDIO?" — recognised, so the app's conditioning week answers it (the lead's
// ruling, 5 Dec 2026, his live report: the coach put hard rounds the day after sparring, gave no easy base, no single
// round count and no offer). Zero imports, so the chat function (Deno) reads the same file (synced to
// supabase/functions/_shared by `npm run sync:shared`); the caller also checks the shared symptom words.
// ---------------------------------------------------------------------------

const CONDITIONING = /\b(cardio|conditioning|fitness|fitter|gas ?tank|stamina|endurance|engine|wind|out of breath|gassed|gassing)\b/i
const SPORTS = /\b(muay ?thai|thai boxing|kick ?boxing|boxing|bjj|jiu[- ]?jitsu|mma|judo|wrestling|karate|taekwondo|football|soccer|rugby|hockey|basketball|netball|tennis|squash|padel|badminton|my sport|my classes|my class|my fights?|my matches|my games|sparring)\b/i
const ASKS = /\?\s*$|^\s*(what|how|which|should|best|where|when|can you suggest)\b|\b(what (would|should|can) (you|i)|how (can|do|should) i|best (way|exercises?)|what to add|add to my training)\b/i

/** Did he ask what to do for his sport's cardio? Never a "why is this in my plan", never with a symptom in it. */
export function asksSportConditioning(message: string): boolean {
  const m = (message ?? '').trim()
  if (!m || /^\s*why\b/i.test(m) || /\bin my plan\b/i.test(m)) return false
  if (/\b(pain|painful|hurts?|tight|dizzy|faint|sick|breathless|chest|injur\w*)\b/i.test(m)) return false
  return CONDITIONING.test(m) && SPORTS.test(m) && ASKS.test(m)
}

/** The buttons under the app's conditioning answer; a tap is answered by the app, never the coach. */
export const CONDITIONING_BUTTONS = { add: 'Add these to my plan', week: 'Show me the full week', no: 'Not now' } as const

const FAT_LOSS = /\b(?:lose|losing|lost|loss|burn|cut|cutting|lean|leaner|shred)\b[^.?!]{0,20}\b(?:fat|weight|kilos?|kg|pounds|lbs|belly)\b|\bfat[- ]?loss\b|\bweight[- ]?loss\b/i

/** Fat loss said in the same question: the answer's first line says what drives it (the lead's ruling, 5 Dec 2026). */
export function fatLossLineFor(message: string): string | null {
  return FAT_LOSS.test(message ?? '') ? "Fat loss comes from your calorie target: cardio helps, but it can't out-train the food, so keep your lifting to hold on to muscle." : null
}
