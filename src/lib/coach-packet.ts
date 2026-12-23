// ---------------------------------------------------------------------------
// THE FACTS SENT AHEAD, so the server can speak when the app is shut (docs/plans/coach-messages-that-coach.md, "What the
// server knows, and how stale it may be"). The app works them out (coach-findings.ts); the server reads them
// (coach-says.ts readPacket) and adds what it reads live. It travels in the live column `coach_moment_facts.days_ahead`
// under its own key, `coach`, beside the older keys, so neither side breaks before the other is updated. No migration.
//
// SLEEP AND HEART RATE NEVER TRAVEL (his 26 Nov ruling: read on the phone, never stored): this builder takes no such input,
// and lets through only the facts on PACKET_FACTS, which hold neither.
// ---------------------------------------------------------------------------
import { supabase } from './supabase'
import type { Finding, UsualResult } from './coach-decide'
import { PACKET_FACTS, type PacketFact } from './coach-says'
import { hasWeights, type DaysHeld } from './coach-findings'
import { addDays } from './session-move'
import { takeTurn, readDaysAhead } from './moment-facts'

export interface CoachPacket {
  v: 2
  at: string
  zone: string
  zoneSince: string | null
  usual: UsualResult['usual']
  days: Record<string, { session: string | null; weights?: boolean }>
  findings: Pick<Finding, 'id' | 'kind' | 'subject' | 'state' | 'forDate' | 'at' | 'data' | 'also' | 'small'>[]
  foodQuiet: boolean
}

/** Yesterday to a week ahead, by the person's own calendar. */
const FROM = -1
const TO = 7

export function buildPacket(input: { now: number; today: string; usual: UsualResult; days: DaysHeld; findings: readonly Finding[]; foodQuiet?: boolean }): CoachPacket {
  const days: CoachPacket['days'] = {}
  for (let i = FROM; i <= TO; i++) {
    const date = addDays(input.today, i)
    if (date in input.days) { const day = input.days[date]; days[date] = { session: day ? day.focus || 'session' : null, ...(day && hasWeights(day) ? { weights: true } : {}) } }
  }
  return {
    v: 2, at: new Date(input.now).toISOString(), zone: input.usual.zone, zoneSince: input.usual.zoneSince, usual: input.usual.usual, days,
    findings: input.findings.filter(f => (PACKET_FACTS as readonly string[]).includes(f.id as PacketFact))
      .map(({ id, kind, subject, state, forDate, at, data, also, small }) => ({ id, kind, subject, state, ...(forDate ? { forDate } : {}), ...(at != null ? { at } : {}), data, ...(also?.length ? { also } : {}), ...(small ? { small } : {}) })),
    foodQuiet: !!input.foodQuiet,
  }
}

/**
 * SENT AGAIN ONLY WHEN IT SAYS SOMETHING NEW: the packet without its time, and when he last trained. That second half
 * matters: the server drops every fact about a lift worked out before his last set, so a packet whose facts did not change
 * after a session must still be sent, with its new time.
 */
export function packetKey(packet: CoachPacket, lastTrainedAt: number | null): string {
  const { at: _at, ...rest } = packet
  void _at
  return JSON.stringify([lastTrainedAt, rest])
}

/** Writes the packet beside whatever the column already holds. A failed read or write is said, never thrown. */
export async function sendPacket(profileId: string, packet: CoachPacket): Promise<'sent' | 'failed'> {
  return takeTurn(async () => {
    try {
      // Not read is not empty: writing then could wipe the older keys the server still uses.
      const held = await readDaysAhead(profileId)
      if (!held) return 'failed' as const
      const wrote = await supabase.from('coach_moment_facts').upsert(
        { user_id: profileId, days_ahead: { ...held, coach: packet }, updated_at: new Date().toISOString() }, { onConflict: 'user_id' })
      return wrote.error ? 'failed' as const : 'sent' as const
    } catch {
      return 'failed' as const
    }
  })
}
