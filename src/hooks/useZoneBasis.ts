import { useEffect, useRef, useState } from 'react'
import { supabase } from '@/lib/supabase'
import { addDays } from '@/lib/session-move'
import { zoneBasis, type ZoneBasis } from '@/lib/heart-zones'
import { currentAge } from '@/lib/body-units'
import { withinTime } from '@/lib/time-limit'

// ---------------------------------------------------------------------------
// ONE ZONE SOURCE (the lead's review, 11 Dec 2026, S3): Profile's table and the cardio card both draw from THIS, the
// same reads and the same function, so the numbers he reads on Profile are the numbers under his session. Every read
// names him. FAILS SAFE (H1): a failed or empty profile read, or a failed read of his sessions, is no basis, never "no
// conditions": a pregnant user or one with high blood pressure must never see a zone because a read went wrong.
// ---------------------------------------------------------------------------
const PEAK_DAYS = 84

/** undefined: a read failed (NOT KNOWN). null: read, and no zones for him. */
async function readZoneBasis(profileId: string, date: string): Promise<ZoneBasis | null | undefined> {
  const prof = await supabase.from('fitness_profiles').select('*').eq('id', profileId).maybeSingle()
  if (prof.error || !prof.data) return undefined
  const resting = await supabase.from('daily_resting_heart_rate').select('*').eq('profile_id', profileId).gte('date', addDays(date, -8)).lte('date', date)
  const cardio = await supabase.from('cardio_logs').select('*').eq('user_id', profileId).gte('date', addDays(date, -PEAK_DAYS)).lte('date', date)
  if (cardio.error) return undefined
  const p = prof.data as { age?: number | null; date_of_birth?: string | null; health_conditions?: string[] | null }
  return zoneBasis({
    on: true,
    // The age from the birthday he picked, as every other reader works it out (the lead's review 1b), never a stale one.
    age: currentAge(p.date_of_birth, p.age, date),
    healthConditions: p.health_conditions,
    sessionPeaksBpm: ((cardio.data ?? []) as { max_heart_rate?: number | null }[]).map(r => Number(r.max_heart_rate)).filter(n => n > 0),
    // A failed resting read only loses the reserve: the zones fall back to a share of the maximum, never wrong for him.
    resting: resting.error ? [] : ((resting.data ?? []) as { date: string; bpm: number }[]),
    today: date,
  })
}

/** What the phone holds in memory about him: the fallback when the reads cannot be made (no signal). */
export interface ZoneFallback { age?: number | null; date_of_birth?: string | null; health_conditions?: readonly string[] | null }

/**
 * WHERE THE BASIS CAME FROM (the lead's review of batch 1, 1b). 'reading': not answered yet. 'read': the reads answered
 * (null basis: off, a condition, or no age: no zones, on purpose). 'fallback': the reads failed and the in-memory profile's
 * age estimate stands in, as before B5. 'failed': the reads failed and there is nothing in memory: NOT KNOWN, which a
 * drawer shows as no zones and the watch is never sent (it keeps its last good scale).
 */
export type ZoneReadState = 'reading' | 'read' | 'fallback' | 'failed'

/** The basis from the in-memory profile alone: the age estimate, his conditions as the phone holds them. */
export function fallbackZoneBasis(fallback: ZoneFallback | null | undefined, date: string): ZoneBasis | null | undefined {
  if (!fallback) return undefined
  return zoneBasis({ on: true, age: currentAge(fallback.date_of_birth, fallback.age, date), healthConditions: fallback.health_conditions, today: date })
}

/** The basis and where it came from, read once per (him, day). */
export function useZoneBasisRead(profileId: string | null | undefined, date: string, on: boolean, fallback?: ZoneFallback | null): { basis: ZoneBasis | null; state: ZoneReadState } {
  const [read, setRead] = useState<{ basis: ZoneBasis | null; state: ZoneReadState }>({ basis: null, state: 'reading' })
  // The fallback is read when a read fails, never a reason to read again.
  const fallbackRef = useRef(fallback)
  fallbackRef.current = fallback
  // READ AGAIN WHEN IT COULD NOW ANSWER (the lead's re-review, minor): the in-memory profile arriving after a failed read,
  // or the phone coming back online, is a reason to ask again; nothing else is.
  const hasFallback = !!fallback
  const [online, setOnline] = useState(() => typeof navigator === 'undefined' || navigator.onLine !== false)
  useEffect(() => {
    const on = () => setOnline(true), off = () => setOnline(false)
    globalThis.addEventListener?.('online', on)
    globalThis.addEventListener?.('offline', off)
    return () => { globalThis.removeEventListener?.('online', on); globalThis.removeEventListener?.('offline', off) }
  }, [])
  useEffect(() => {
    let live = true
    if (!on || !profileId) { setRead({ basis: null, state: 'read' }); return }
    setRead({ basis: null, state: 'reading' })
    const failed = () => {
      if (!live) return
      const b = fallbackZoneBasis(fallbackRef.current, date)
      setRead(b === undefined ? { basis: null, state: 'failed' } : { basis: b, state: 'fallback' })
    }
    // Past the limit, the in-memory profile (his report 13 Dec 2026: the cardio End card waited on this read for ever).
    withinTime(readZoneBasis(profileId, date)).then(b => { if (!live) return; if (b === undefined) failed(); else setRead({ basis: b, state: 'read' }) }, failed)
    return () => { live = false }
  }, [on, profileId, date, hasFallback, online])
  return read
}

/** The basis, read once per (him, day): undefined while reading, null when off or when nothing could be known. */
export function useZoneBasis(profileId: string | null | undefined, date: string, on: boolean, fallback?: ZoneFallback | null): ZoneBasis | null | undefined {
  const r = useZoneBasisRead(profileId, date, on, fallback)
  return r.state === 'reading' ? undefined : r.basis
}
