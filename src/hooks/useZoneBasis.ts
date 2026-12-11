import { useEffect, useState } from 'react'
import { supabase } from '@/lib/supabase'
import { addDays } from '@/lib/session-move'
import { zoneBasis, type ZoneBasis } from '@/lib/heart-zones'

// ---------------------------------------------------------------------------
// ONE ZONE SOURCE (the lead's review, 11 Dec 2026, S3): Profile's table and the cardio card both draw from THIS, the
// same reads and the same function, so the numbers he reads on Profile are the numbers under his session. Every read
// names him. FAILS SAFE (H1): a failed or empty profile read, or a failed read of his sessions, is no basis, never "no
// conditions": a pregnant user or one with high blood pressure must never see a zone because a read went wrong.
// ---------------------------------------------------------------------------
const PEAK_DAYS = 84

export async function readZoneBasis(profileId: string, date: string): Promise<ZoneBasis | null> {
  const prof = await supabase.from('fitness_profiles').select('*').eq('id', profileId).maybeSingle()
  if (prof.error || !prof.data) return null
  const resting = await supabase.from('daily_resting_heart_rate').select('*').eq('profile_id', profileId).gte('date', addDays(date, -8)).lte('date', date)
  const cardio = await supabase.from('cardio_logs').select('*').eq('user_id', profileId).gte('date', addDays(date, -PEAK_DAYS)).lte('date', date)
  if (cardio.error) return null
  const p = prof.data as { age?: number | null; health_conditions?: string[] | null }
  return zoneBasis({
    on: true,
    age: p.age,
    healthConditions: p.health_conditions,
    sessionPeaksBpm: ((cardio.data ?? []) as { max_heart_rate?: number | null }[]).map(r => Number(r.max_heart_rate)).filter(n => n > 0),
    // A failed resting read only loses the reserve: the zones fall back to a share of the maximum, never wrong for him.
    resting: resting.error ? [] : ((resting.data ?? []) as { date: string; bpm: number }[]),
    today: date,
  })
}

/** The basis, read once per (him, day): undefined while reading, null when off or when anything went wrong. */
export function useZoneBasis(profileId: string | null | undefined, date: string, on: boolean): ZoneBasis | null | undefined {
  const [basis, setBasis] = useState<ZoneBasis | null | undefined>(undefined)
  useEffect(() => {
    let live = true
    if (!on || !profileId) { setBasis(null); return }
    setBasis(undefined)
    readZoneBasis(profileId, date).then(b => { if (live) setBasis(b) }, () => { if (live) setBasis(null) })
    return () => { live = false }
  }, [on, profileId, date])
  return basis
}
