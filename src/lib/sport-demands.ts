// ---------------------------------------------------------------------------
// WHAT A NAMED SPORT ASKS OF THE BODY, ONE TABLE (the lead's review of 7132010, 11 Dec 2026, S4): setup reads a sport out
// of a sentence with it, Profile's "Other training" and the coach's card derive its movement demands from its NAME with
// demandsForSport, so the same sport counts the same way (a combat class is combat) whichever road it came by. The table
// is CSCS, mine (basis in BACKLOG, 7 Nov 2026); a name it does not know has no demands from here (the coach's own
// estimate, where it gave one, is kept beside it).
// ---------------------------------------------------------------------------
import type { ConcurrentActivity } from './types'

type Demand = ConcurrentActivity['movement_demands'][number]
export interface Sport { name: string; re: RegExp; demands: Demand[]; intensity: number; met: number }

/**
 * Named sports only: "class", "club" or "team" says nothing about the body, so
 * a sentence naming only those is left for the coach to ask about.
 */
export const SPORTS: readonly Sport[] = [
  { name: 'Muay Thai', re: /\bmuay thai\b|\bthai boxing\b/i, demands: ['striking', 'knee_dominant', 'hip_hinge', 'conditioning'], intensity: 0.8 , met: 8.0 },
  { name: 'Kickboxing', re: /\bkick ?boxing\b/i, demands: ['striking', 'knee_dominant', 'conditioning'], intensity: 0.8 , met: 8.0 },
  { name: 'Boxing', re: /(?<!kick ?|thai )\bboxing\b/i, demands: ['striking', 'conditioning'], intensity: 0.8 , met: 7.0 },
  { name: 'MMA', re: /\bmma\b|\bmixed martial arts\b/i, demands: ['striking', 'grappling', 'conditioning'], intensity: 0.85 , met: 8.5 },
  { name: 'BJJ', re: /\bbjj\b|\bjiu[- ]?jitsu\b/i, demands: ['grappling', 'horizontal_pull', 'hip_hinge', 'conditioning'], intensity: 0.8 , met: 7.5 },
  { name: 'Judo', re: /\bjudo\b/i, demands: ['grappling', 'horizontal_pull', 'hip_hinge', 'conditioning'], intensity: 0.8 , met: 7.5 },
  { name: 'Wrestling', re: /\bwrestling\b/i, demands: ['grappling', 'horizontal_pull', 'hip_hinge', 'conditioning'], intensity: 0.85 , met: 7.5 },
  { name: 'Karate', re: /\bkarate\b|\btaekwondo\b|\bkung fu\b/i, demands: ['striking', 'knee_dominant', 'conditioning'], intensity: 0.7 , met: 7.0 },
  { name: 'Football', re: /\bfootball\b|\bsoccer\b|\bfive[- ]a[- ]side\b|\b5[- ]a[- ]side\b/i, demands: ['running', 'knee_dominant', 'conditioning'], intensity: 0.75 , met: 7.0 },
  { name: 'Rugby', re: /\brugby\b/i, demands: ['running', 'knee_dominant', 'grappling', 'conditioning'], intensity: 0.85 , met: 8.3 },
  { name: 'Netball', re: /\bnetball\b/i, demands: ['running', 'knee_dominant', 'conditioning'], intensity: 0.7 , met: 6.5 },
  { name: 'Basketball', re: /\bbasketball\b/i, demands: ['running', 'knee_dominant', 'conditioning'], intensity: 0.75 , met: 6.5 },
  { name: 'Hockey', re: /\bhockey\b/i, demands: ['running', 'knee_dominant', 'conditioning'], intensity: 0.75 , met: 7.8 },
  { name: 'Tennis', re: /\btennis\b/i, demands: ['running', 'conditioning'], intensity: 0.6 , met: 6.8 },
  { name: 'Squash', re: /\bsquash\b|\bpadel\b|\bbadminton\b/i, demands: ['running', 'conditioning'], intensity: 0.7 , met: 7.3 },
  { name: 'Running', re: /\brunning\b|\bi run\b|\bgo (?:for a )?runs?\b|\bparkrun\b|\bjogging\b/i, demands: ['running', 'knee_dominant', 'conditioning'], intensity: 0.6 , met: 8.3 },
  { name: 'Cycling', re: /\bcycling\b|\bspin(?: class(?:es)?)?\b|\bi cycle\b|\bbike rides?\b/i, demands: ['knee_dominant', 'conditioning'], intensity: 0.6 , met: 7.0 },
  { name: 'Swimming', re: /\bswimming\b|\bi swim\b/i, demands: ['horizontal_pull', 'vertical_pull', 'conditioning'], intensity: 0.6 , met: 6.0 },
  { name: 'Climbing', re: /\bclimbing\b|\bbouldering\b/i, demands: ['vertical_pull', 'horizontal_pull'], intensity: 0.6 , met: 7.3 },
  { name: 'CrossFit', re: /\bcrossfit\b|\bhyrox\b/i, demands: ['conditioning', 'knee_dominant', 'hip_hinge', 'vertical_push'], intensity: 0.85 , met: 8.0 },
  { name: 'Rowing', re: /\browing\b/i, demands: ['horizontal_pull', 'hip_hinge', 'conditioning'], intensity: 0.7 , met: 7.0 },
  { name: 'Dance', re: /\bdanc(?:e|ing)\b/i, demands: ['conditioning'], intensity: 0.5 , met: 5.0 },
  { name: 'Yoga', re: /\byoga\b/i, demands: [], intensity: 0.3 , met: 2.5 },
  { name: 'Pilates', re: /\bpilates\b/i, demands: [], intensity: 0.3 , met: 3.0 },
]


/** The table's sport for a name ("Muay Thai", "five-a-side", "Thai boxing"), or null. */
function sportNamed(name: string): Sport | null {
  const n = String(name ?? '').trim()
  return n ? SPORTS.find(s => s.re.test(n)) ?? null : null
}

/**
 * HOW HARD HE SAID IT IS, FROM HIS OWN WORDS ONLY (the lead's review of 8893e70, item 3, 12 Dec 2026): one reader for setup,
 * the chat's own offer and the coach's card, so the same words give the same answer on every road. The table's
 * `intensity` above is an ASSUMPTION about the sport, never his statement, and is not stored as one. Read from the
 * clause naming the sport ("hard sparring Muay Thai Tuesdays, and easy yoga Sundays": Muay Thai hard, yoga easy). The
 * same three steps Profile's Easy / Steady / Hard store (concurrent-activity.ts SPORT_EFFORT_INTENSITY). None said: undefined,
 * and the plan's rule for an unstated effort decides (concurrent-activity.ts activityCountsAsLoad).
 */
const SAID_HARD = /\b(?:hard|intense|sparring|spar|competitive|tough|brutal|full[- ]contact|heavy|all[- ]out)\b/i
const SAID_EASY = /\b(?:easy|light|gentle|casual|relaxed|social|chilled|beginners?)\b/i
const SAID_STEADY = /\b(?:steady|moderate|medium)\b/i
export function statedEffortFor(name: string, words: string): number | undefined {
  const re = sportNamed(name)?.re ?? new RegExp(`\\b${String(name ?? '').trim().replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}\\b`, 'i')
  const clauses = String(words ?? '').split(/[.;!?]|,|\band\b|\bbut\b/i).filter(c => re.test(c))
  for (const c of clauses) {
    if (SAID_HARD.test(c)) return 0.8
    if (SAID_EASY.test(c)) return 0.4
    if (SAID_STEADY.test(c)) return 0.6
  }
  return undefined
}

/** What the named sport asks of the body, in the plan's vocabulary; empty for a name the table does not know. */
export function demandsForSport(name: string): Demand[] {
  return [...(sportNamed(name)?.demands ?? [])]
}
