// ---------------------------------------------------------------------------
// KIT HE HASN'T GOT IS NEVER SUGGESTED (AI testers, 5 Dec 2026, Builder E13): the dumbbells-and-bench persona was told
// to do lat pulldowns, a trap bar deadlift, a block pull and leg curls on a machine. The coach IS given his kit and "the
// exercises that fit them, by movement" every turn, and wrote over both. So the reply is read against that list here.
//
// THE LIST IS THE APP'S OWN: `exercises_that_fit` is the plan's constrained pool (allowedEquipmentFor, his kit ticks,
// his injuries), sent by the phone. An implement word (barbell, trap bar, pulldown, cable, machine, Smith, leg press,
// kettlebell, pull-up bar...) that appears NOWHERE in that list is kit he has not got. A reply naming one is sent back
// once with his list and the movement it belongs to, so the nearest exercise from HIS list replaces it (the list is
// already ranked by the swap ranker's own pool order); the last resort drops the sentences that name it.
//
// Not flagged: a word HE used this turn (he asked about a barbell); a sentence saying he does NOT need it ("no machine
// needed", "instead of a barbell"); a profile with no list sent (nothing to read against). Zero imports.
//
// AND NEVER ON A FULL GYM, OR ON KIT HIS OWN PLAN OR LOGS ALREADY USE (T1's live run, 6 Dec 2026): the list is the top
// few of each movement, so a full-gym lifter's "low row machine" and "cable face pulls" (in his own logged session) read
// as kit he lacked, and "Tell me which movement you're after..." was tacked onto two replies about rest and progress.
// Kit his plan prescribes or his logs show him using is kit he has.
// ---------------------------------------------------------------------------

const IMPLEMENTS: { key: string; re: RegExp; inList: RegExp }[] = [
  { key: 'a barbell', re: /\bbarbells?\b|\brack the bar\b|\bblock pulls?\b|\brack pulls?\b|\bbench press(?:ing)? (?:with )?a bar\b/i, inList: /\bbarbell|\bt-bar|\blandmine/i },
  { key: 'a trap bar', re: /\btrap[- ]bars?\b|\bhex[- ]bars?\b/i, inList: /\btrap bar/i },
  { key: 'a lat pulldown', re: /\blat[- ]?pull-?downs?\b|\bpull-?down machine\b/i, inList: /pulldown/i },
  { key: 'a cable stack', re: /\bcables?\b|\bface pulls?\b/i, inList: /\bcable|\bface pull/i },
  { key: 'a machine', re: /\bmachines?\b|\bleg press\b|\bhack squats?\b|\bpec decks?\b|\bseated leg curls?\b|\blying leg curls?\b|\bleg curl machine\b/i, inList: /machine|leg press|hack squat|pec deck/i },
  { key: 'a Smith machine', re: /\bsmith\b/i, inList: /\bsmith\b/i },
  { key: 'a kettlebell', re: /\bkettlebells?\b|\bkb swings?\b/i, inList: /kettlebell/i },
  { key: 'a pull-up bar', re: /\bpull-?ups?\b|\bchin-?ups?\b|\bhanging (?:leg|knee) raises?\b|\bpull-?up bar\b/i, inList: /pull-?up|chin-?up|hanging/i },
  { key: 'a dip station', re: /\bdip (?:bars?|station)\b|\bparallel bars?\b/i, inList: /dip/i },
]

const NOT_NEEDED = /\b(?:no|without|not|don'?t|doesn'?t|instead of|rather than|lack|haven'?t|skip|ditch|swap out)\b/i

function sentences(text: string): string[] {
  return (text ?? '').split(/(?<=[.!?])\s+|\n+/).map(s => s.trim()).filter(Boolean)
}

export type KitMiss = { kit: string; sentence: string }

/**
 * The kit a reply names that his list never does, with the sentence it is in; empty when none, when no list was sent,
 * or when he named that kit himself this turn.
 */
export type KitKnown = { equipment?: string | null; evidence?: string | null }

export function kitHeLacks(reply: string, fitList: string | null | undefined, userMessage: string | null | undefined, known: KitKnown = {}): KitMiss[] {
  const list = (fitList ?? '').trim()
  if (!list || list === 'not sent') return []
  if (known.equipment === 'full_gym') return []
  const seen = known.evidence ?? ''
  const said = userMessage ?? ''
  const out: KitMiss[] = []
  for (const s of sentences(reply)) {
    // A question asks what he has ("got a barbell?"); a "no machine needed" says he does not need it.
    if (s.endsWith('?') || NOT_NEEDED.test(s)) continue
    for (const imp of IMPLEMENTS) {
      if (!imp.re.test(s)) continue
      if (imp.inList.test(list)) continue
      if (imp.re.test(said) || imp.inList.test(said)) continue
      if (imp.re.test(seen) || imp.inList.test(seen)) continue
      out.push({ kit: imp.key, sentence: s })
    }
  }
  return out
}

/** The retry: what was named, and his own list to choose from, nearest movement first. */
export function kitNudge(misses: readonly KitMiss[], fitList: string): string {
  const kits = [...new Set(misses.map(m => m.kit))].join(', ')
  return `(System: your reply suggested exercises that need ${kits}, which this person has NOT got: "${misses.map(m => m.sentence).join(' ').slice(0, 300)}". Their plan is built only from these exercises, by movement: ${fitList.slice(0, 1600)}. Reply again: wherever you named something that needs ${kits}, name the nearest exercise for the SAME movement from that list instead, exactly as written there, and never mention kit they lack. Keep everything else you said.)`
}

/** The last resort: the reply without the sentences that need kit he lacks, and one line that offers the nearest. */
export function kitFloor(reply: string, misses: readonly KitMiss[]): string {
  const drop = new Set(misses.map(m => m.sentence))
  // Line by line, so a list keeps its lines (one item's sentence going never glues the rest into one paragraph).
  const kept = (reply ?? '').split('\n')
    .map(line => line.split(/(?<=[.!?])\s+/).filter(x => !drop.has(x.trim())).join(' ').trimEnd())
    .filter((line, i, all) => line.trim() || (i > 0 && all[i - 1].trim()))
    .join('\n').trim()
  const line = "Tell me which movement you're after and I'll name the nearest one your kit can do."
  return kept ? `${kept}\n\n${line}` : `That one needs kit you haven't got. ${line}`
}
