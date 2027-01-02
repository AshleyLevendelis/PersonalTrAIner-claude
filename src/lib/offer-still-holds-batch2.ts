import type { OfferCheckContext } from './offer-still-holds'
import { canonical } from './canonical'
import { isEatenEvent } from './meal-store'

// THE BATCH 2 CARDS, CHECKED AT THE TAP (the lead's review, 5 Dec 2026): the water target, a Profile answer, a set and a
// log taken off each describe a value or a log as it was when the card was made; one that has changed since turns stale
// rather than writing over it. Loaded from offerStillHolds only for these kinds (the first screen never downloads it).
export async function batch2OfferStillHolds(kind: string, payload: Record<string, unknown>, ctx: OfferCheckContext): Promise<boolean> {
  switch (kind) {
    case 'propose_water_target': {
      if (!ctx.liveProfile) return true
      const now = Number(ctx.liveProfile.water_target_ml ?? 2000)
      return now === Number(payload.before)
    }
    case 'propose_profile_answer': {
      if (!ctx.liveProfile) return true
      // Cuisines are worked out from the list at the tap, so a list changed since still holds.
      if (payload.cuisines) return true
      const before = (payload.before ?? {}) as Record<string, unknown>
      const col = Object.keys(before)[0]
      return !!col && canonical(ctx.liveProfile[col] ?? null) === canonical(before[col] ?? null)
    }
    case 'propose_set_delete': {
      if (payload.date !== ctx.today) return false
      if (!ctx.setLogsToday) return true
      const k = (payload.key ?? {}) as { exerciseId?: string; setNumber?: number; isWarmup?: boolean; dropIndex?: number }
      return ctx.setLogsToday.some(l => (l.exercise_id ?? '') === k.exerciseId && l.set_number === k.setNumber && !!l.is_warmup === !!k.isWarmup && (l.drop_index ?? 0) === (k.dropIndex ?? 0))
    }
    case 'propose_log_remove': {
      if (payload.date !== ctx.today) return false
      if (payload.what === 'meal') {
        const ids = ((payload.events ?? []) as { clientId?: string }[]).map(e => e.clientId)
        const events = ctx.mealEventsToday ? await ctx.mealEventsToday().catch(() => null) : null
        if (!events) return true
        const eaten = new Set(events.filter(isEatenEvent).map(e => e.clientId))
        return ids.length > 0 && ids.every(id => !!id && eaten.has(id))
      }
      const rows = ctx.waterRowsToday ? await ctx.waterRowsToday().catch(() => null) : null
      if (!rows) return true
      // Every entry the card named is still there ("the last 3 waters" names three).
      const named = Array.isArray(payload.rows) && payload.rows.length > 0 ? (payload.rows as { id?: string }[]) : [payload.row as { id?: string } | undefined]
      return named.every(n => !!n?.id && rows.some(r => r.id === n.id))
    }
    default:
      return true
  }
}
