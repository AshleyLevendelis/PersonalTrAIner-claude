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

// BY MEANING, NOT PHRASING (6 Dec 2026, his live chat: "I want to fit some cardio in to improve my mauy thai cardio" was
// read as NOT a sport-conditioning ask, because the reader wanted a question and spelled sports right, so the coach
// carded a session that replaced Wednesday's assault bike with itself). It is now four facts, each by meaning:
//   1. CONDITIONING: cardio, conditioning, fitness, stamina, endurance, gas (tank), engine, wind, lungs, aerobic base.
//   2. HE WANTS MORE OF IT: a question, or a want, need, help, improve, build, fit in, add, or a lack ("I gas out").
//   3. FOR HIS SPORT: a sport named (spelt any way within one or two letters of a known sport or of HIS OWN recorded
//      sports: "mauy thai", "muaythai", "thai boxing"), "my sport / classes / fights", or simply adding cardio when the
//      app knows his sport's days.
//   4. NOT something else: never a "why", never a symptom or pain, never a log of what he did, never "how many cardio
//      days" (the cardio-days answer's), and never ONE session with its day and kind ("put a 20 min jog on Friday"),
//      which is the single-session card's.
// Zero imports (the coach's server has a generated copy).

const CONDITIONING = /\b(cardio|conditioning|fitness|fitter|gas(?: ?tank)?|stamina|endurance|engine|my wind|winded|lungs|aerobic(?: base)?|out of breath|gassed|gassing|gas(?:s|ses)? out|blow(?:ing|n)? out|gets? fit|get fitter)\b/i
const SPORTS = /\b(muay ?thai|thai ?boxing|kick ?boxing|boxing|bjj|jiu[- ]?jitsu|ju[- ]?jitsu|grappling|mma|judo|wrestling|karate|taekwondo|football|soccer|rugby|hockey|basketball|netball|tennis|squash|padel|badminton|running(?! out)|my sport|my classes|my class|my fights?|my matches|my games|my rounds|sparring|in the ring|on the mat|on the pitch|matches|fights?)\b/i
/** Sport names the typo reader compares against, besides his own (letters only, no spaces). */
const KNOWN_SPORTS = ['muaythai', 'thaiboxing', 'kickboxing', 'boxing', 'jiujitsu', 'jujitsu', 'grappling', 'wrestling', 'football', 'basketball', 'netball', 'taekwondo', 'badminton', 'karate', 'hockey', 'rugby', 'tennis', 'squash', 'soccer', 'judo', 'padel']
/** He wants more of it, or is short of it. */
const WANTS = /\?|\b(want|wanna|would like|'d like|like to|need|needs|needed|trying to|looking to|keen to|hoping to|aiming to|plan(?:ning)? to|going to|gonna|help(?: me)?|can (?:you|we|i)|could (?:you|we|i)|should i|how (?:can|do|should|would|could) i|what (?:would|should|can|do|could) (?:you|i)|best way|tips|ideas|advice|suggest|recommend|let'?s|improve|improving|build|building|boost|increase|raise|work on|better|develop|fit (?:some|more|in|a bit)|fit\b[^.?!]{0,30}\bin\b|squeeze|add|adding|bring up|more|extra|top up|sort out|struggl\w*|lacking|terrible|crap|rubbish|poor|weak|bad|gas(?:s|ses)? out|gassed|gassing|run out of|running out of|die|dying|blow(?:ing|n)? out)\b/i
/** Something he did, said as done ("I did 20 min of cardio after muay thai"). */
const DONE = /\b(i (?:did|went|just did|just finished|finished|had|ran|rode|cycled|swam|walked|trained|smashed|got through)|did (?:some|my|a|an)|log(?:ged)? (?:it|this|that|my)|log (?:my|a|an|some)|this morning i|yesterday i|earlier i|last night i)\b/i
/** Wanting MORE, said forward: a done-log with only a lack word ("I gassed out") is still a want only with one of these. */
const FORWARD = /\?|\b(want|wanna|would like|'d like|need|trying to|looking to|keen to|hoping to|help|can (?:you|we|i)|could (?:you|we|i)|should i|how (?:can|do|should|would|could) i|what (?:would|should|can|do|could) (?:you|i)|improve|build|boost|work on|fit (?:some|more|in)|add)\b/i
const PAIN = /\b(pain|painful|hurts?|hurting|sore (?:knee|back|shoulder|hip|ankle|neck|elbow|wrist)|tight|dizzy|faint|sick|breathless|chest|injur\w*|niggle|tweak\w*|pulled|strain\w*)\b/i
const ONE_KIND = String.raw`(?:jog|run(?! out)|ride|cycle|bike|swim|row|rower|walk|hike|spin|intervals?|sprints?|hiit|skipping|assault bike|treadmill|\d+ ?(?:min|mins|minutes|k|km)\b)`
const DAY_WORD = String.raw`(?:monday|tuesday|wednesday|thursday|friday|saturday|sunday|today|tonight|tomorrow|this (?:morning|afternoon|evening))`
/** One session with its day and kind in the same clause, either way round (no comma or full stop between). */
const ONE_SESSION = new RegExp(String.raw`\b${ONE_KIND}[^.?!,]{0,25}\b${DAY_WORD}\b|\b${DAY_WORD}\b[^.?!,]{0,25}\b${ONE_KIND}\b`, 'i')

const letters = (s: string) => s.toLowerCase().replace(/[^a-z]/g, '')

/** Edits (insert, delete, change, swap two neighbours) to turn a into b, stopping early past `max`. */
function editDistance(a: string, b: string, max: number): number {
  if (Math.abs(a.length - b.length) > max) return max + 1
  const d: number[][] = Array.from({ length: a.length + 1 }, (_, i) => Array.from({ length: b.length + 1 }, (_, j) => (i === 0 ? j : j === 0 ? i : 0)))
  for (let i = 1; i <= a.length; i++) {
    for (let j = 1; j <= b.length; j++) {
      const cost = a[i - 1] === b[j - 1] ? 0 : 1
      d[i][j] = Math.min(d[i - 1][j] + 1, d[i][j - 1] + 1, d[i - 1][j - 1] + cost)
      if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) d[i][j] = Math.min(d[i][j], d[i - 2][j - 2] + 1)
    }
  }
  return d[a.length][b.length]
}

/**
 * A sport named in his words: spelt right, or (a name of seven letters or more, the first letter right) within two
 * letters of a known sport or one of his own: "mauy thai", "muay-thai", "muaythai", "muy thai", "kick boxing". One, two
 * or three words in a row are read together. A shorter name must be spelt right: one letter off "boxing" is "boring".
 */
export function namesASport(message: string, ownSports: readonly string[] = []): boolean {
  if (SPORTS.test(message)) return true
  const targets = [...new Set([...KNOWN_SPORTS, ...ownSports.map(letters).filter(t => t.length >= 4)])]
  const words = (message.toLowerCase().match(/[a-z]+/g) ?? [])
  for (let i = 0; i < words.length; i++) {
    for (let n = 1; n <= 3 && i + n <= words.length; n++) {
      const run = words.slice(i, i + n).join('')
      for (const t of targets) {
        if (run === t) return true
        // Seven letters or more, the same first letter: "boring" is never "boxing", "hockney" never "hockey".
        if (t.length >= 7 && run[0] === t[0] && editDistance(run, t, 2) <= 2) return true
      }
    }
  }
  return false
}

/**
 * Does he want more conditioning for his sport (or more cardio, with a sport the app knows the days of)? Questions and
 * statements alike. Never a "why is this in my plan", a symptom or pain, a log of what he did, "how many cardio days",
 * or one session he has given a day and a kind ("put a 20 min jog on Friday": the single-session card).
 * `ownSports` are his recorded sports' names; `sportDaysKnown` is true when the app has their days.
 */
export function asksSportConditioning(message: string, ownSports: readonly string[] = [], sportDaysKnown = false): boolean {
  const m = (message ?? '').trim()
  if (!m || /^\s*why\b/i.test(m) || /\bin my plan\b[^.?!]*\bwhy\b|\bwhy\b[^.?!]*\bin my plan\b/i.test(m)) return false
  if (PAIN.test(m)) return false
  if (!CONDITIONING.test(m)) return false
  if (/\bhow many\b[^.?!]{0,30}\b(days?|sessions?|times)\b/i.test(m)) return false
  // ONE SESSION, ITS DAY AND KIND GIVEN: the single-session card's ("put a 20 min jog on Friday", "can I swim tomorrow?").
  if (ONE_SESSION.test(m)) return false
  if (DONE.test(m) && !FORWARD.test(m)) return false
  if (!WANTS.test(m)) return false
  if (namesASport(m, ownSports)) return true
  // "I want to add some cardio": his sport is the reason the conditioning week exists, so only with its days known.
  return sportDaysKnown && /\b(cardio|conditioning)\b/i.test(m)
    && /\b(add|adding|squeeze|fit (?:some|more|in|a bit)|fit\b[^.?!]{0,30}\bin(?:to)?\b|more cardio|extra cardio|more conditioning)\b/i.test(m)
}

/** The buttons under the app's conditioning answer; a tap is answered by the app, never the coach. */
export const CONDITIONING_BUTTONS = { add: 'Add these to my plan', addOne: 'Add it to my plan', week: 'Show me the full week', no: 'Not now' } as const

/** The add button for this many sessions, matching the question above it ("Want me to add it / these to your plan?"):
 *  "it" for one, "these" for more (6 Dec 2026, Builder T1: one easy session was asked about as "it" under a "these"). */
export function conditioningAddLabel(sessions: number): string {
  return sessions === 1 ? CONDITIONING_BUTTONS.addOne : CONDITIONING_BUTTONS.add
}

/** Either of the app's add buttons, whichever count it was drawn for. */
export function isConditioningAdd(text: string): boolean {
  return text === CONDITIONING_BUTTONS.add || text === CONDITIONING_BUTTONS.addOne
}

const FAT_LOSS = /\b(?:lose|losing|lost|loss|burn|cut|cutting|lean|leaner|shred)\b[^.?!]{0,20}\b(?:fat|weight|kilos?|kg|pounds|lbs|belly)\b|\bfat[- ]?loss\b|\bweight[- ]?loss\b/i

/** Fat loss said in the same question: the answer's first line says what drives it (the lead's ruling, 5 Dec 2026). */
export function fatLossLineFor(message: string): string | null {
  return FAT_LOSS.test(message ?? '') ? "Fat loss comes from your calorie target: cardio helps, but it can't out-train the food, so keep your lifting to hold on to muscle." : null
}
