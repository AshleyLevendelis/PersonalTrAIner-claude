// ---------------------------------------------------------------------------
// THE COACH'S OWN "REASON" IS NEVER A LINE ON A CARD (his live report, 18 Dec 2026). A home-workout request got a card
// whose last line read "Can't make the gym, requests a 30-minute home workout": the model's `reason` argument, a note
// about him in the third person, drawn under the app's own words as if the app had said it. The meal swap card stopped
// doing this on 19 Oct 2026 (meal-swap-proposal.ts); about twenty other builders still passed `rawArgs.reason` through.
//
// One rule at the one place every coach card is stored (ChatAssistant, before createPendingAction), so a builder written
// tomorrow cannot bring it back: a rationale that IS the model's reason goes. What stays: the app's own sentences ("First
// on your swap list for ..."), and his own quoted words (origin_verbatim_quote, which are his, not the coach's). Every
// card keeps its lead, rows and the app's lines; the reason was never a card's only explanation (test:card-rationale).
// The tool's `reason` still reaches the payload where a builder stores it (a rest day's note); only the card line goes.
// ---------------------------------------------------------------------------
import type { ProposalDiff } from './pending-actions-store'

const norm = (t: string) => t.replace(/\s+/g, ' ').trim().toLowerCase()

/** The model's free-text arguments that describe him or the change in the coach's words. */
export const COACH_REASON_ARGS = ['reason'] as const

/** The card's diff with any rationale that came from the coach's own reason taken off. */
export function withoutCoachReason(diff: ProposalDiff, rawArgs: Record<string, unknown> | null | undefined): ProposalDiff {
  const line = typeof diff.rationale === 'string' ? norm(diff.rationale) : ''
  if (!line) return diff
  const fromCoach = COACH_REASON_ARGS.some(k => typeof rawArgs?.[k] === 'string' && norm(rawArgs[k] as string) === line)
  if (!fromCoach) return diff
  const { rationale: _gone, ...rest } = diff
  return rest
}
