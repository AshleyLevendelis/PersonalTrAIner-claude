import { useEffect, useState } from 'react'
import { useActiveSession } from '@/hooks/useActiveSession'
import { useZoneBasis } from '@/hooks/useZoneBasis'
import { cardioZoneLine, heartZonesOn, wristIsIndicative, type ZoneBasis, type ZoneEffort } from '@/lib/heart-zones'

// ---------------------------------------------------------------------------
// THE ZONE UNDER A CARDIO SESSION'S NUMBERS (his 10 Dec 2026 "know what zone you're in"; heart-zones.ts). Nothing is
// read and nothing drawn unless he switched zones on (Profile, Training, Heart-rate zones). Then: his age and health
// answers, his recent mornings' resting heart rate and the highest reading of his recent sessions, each read once,
// every read naming him, through the ONE reader Profile's table uses (useZoneBasis), and a failed read is no line.
// ---------------------------------------------------------------------------
function useCardioZoneBasis(): ZoneBasis | null | undefined {
  const { profileId, date } = useActiveSession()
  const [on, setOn] = useState(() => heartZonesOn(profileId))
  useEffect(() => {
    const again = () => setOn(heartZonesOn(profileId))
    again()
    window.addEventListener('fitplan-hr-zones', again)
    return () => window.removeEventListener('fitplan-hr-zones', again)
  }, [profileId])
  return useZoneBasis(profileId, date, on)
}

export function CardioZoneLine({ effort, activity, hasRounds }: { effort: ZoneEffort | null; activity: string; hasRounds: boolean }) {
  const basis = useCardioZoneBasis()
  const line = cardioZoneLine(effort, basis ?? null, { indicative: wristIsIndicative(activity, hasRounds) })
  if (!line) return null
  return <p className="px-3 pb-3 text-[0.8125rem] text-muted-foreground" data-testid="cardio-zone-line">{line}</p>
}
