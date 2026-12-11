import { useEffect, useState } from 'react'
import { supabase } from '@/lib/supabase'
import { useActiveSession } from '@/hooks/useActiveSession'
import { cardioZoneLine, heartZonesOn, wristIsIndicative, zoneBasis, type ZoneBasis, type ZoneEffort } from '@/lib/heart-zones'

// ---------------------------------------------------------------------------
// THE ZONE UNDER A CARDIO SESSION'S NUMBERS (his 10 Dec 2026 "know what zone you're in"; heart-zones.ts). Nothing is
// read and nothing drawn unless he switched zones on (Profile, Training, Heart-rate zones). Then: his age and health
// answers, his recent mornings' resting heart rate and the highest reading of his recent sessions, each read once,
// every read naming him, and a failed read is simply no line.
// ---------------------------------------------------------------------------
const PEAK_DAYS = 84

function shift(date: string, days: number): string {
  return new Date(Date.parse(`${date}T12:00:00Z`) + days * 86_400_000).toISOString().slice(0, 10)
}

function useZoneBasis(): ZoneBasis | null {
  const { profileId, date } = useActiveSession()
  const [on, setOn] = useState(() => heartZonesOn(profileId))
  const [basis, setBasis] = useState<ZoneBasis | null>(null)
  useEffect(() => {
    const again = () => setOn(heartZonesOn(profileId))
    window.addEventListener('fitplan-hr-zones', again)
    return () => window.removeEventListener('fitplan-hr-zones', again)
  }, [profileId])
  useEffect(() => {
    let live = true
    if (!on || !profileId) { setBasis(null); return }
    ;(async () => {
      try {
        const { data: profile } = await supabase.from('profiles').select('*').eq('id', profileId).maybeSingle()
        const { data: resting } = await supabase.from('daily_resting_heart_rate').select('*').eq('profile_id', profileId).gte('date', shift(date, -8)).lte('date', date)
        const { data: cardio } = await supabase.from('cardio_logs').select('*').eq('user_id', profileId).gte('date', shift(date, -PEAK_DAYS)).lte('date', date)
        const peaks = ((cardio ?? []) as { max_heart_rate?: number | null }[]).map(r => Number(r.max_heart_rate)).filter(n => n > 0)
        const p = (profile ?? {}) as { age?: number | null; health_conditions?: string[] | null }
        const b = zoneBasis({ on: true, age: p.age, healthConditions: p.health_conditions, observedPeakBpm: peaks.length ? Math.max(...peaks) : null,
          resting: ((resting ?? []) as { date: string; bpm: number }[]), today: date })
        if (live) setBasis(b)
      } catch { if (live) setBasis(null) }
    })()
    return () => { live = false }
  }, [on, profileId, date])
  return on ? basis : null
}

export function CardioZoneLine({ effort, activity, hasRounds }: { effort: ZoneEffort | null; activity: string; hasRounds: boolean }) {
  const basis = useZoneBasis()
  const line = cardioZoneLine(effort, basis, { indicative: wristIsIndicative(activity, hasRounds) })
  if (!line) return null
  return <p className="px-3 pb-3 text-[0.8125rem] text-muted-foreground" data-testid="cardio-zone-line">{line}</p>
}
