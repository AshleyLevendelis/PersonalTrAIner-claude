import { useState } from 'react'
import { heartZonesOn, setHeartZonesOn, zoneBasis, maxLine, EFFORT_ZONE, TALK_TEST, zoneRange } from '@/lib/heart-zones'
import { getLocalDateString, getAppNow } from '@/lib/dev-clock'
import type { UserProfile } from '@/lib/types'

// ---------------------------------------------------------------------------
// HEART-RATE ZONES, HIS SWITCH (Ashley, 10 Dec 2026: "I do want heart rates in that… know what zone you're in";
// heart-zones.ts). Off by default; on, a cardio session shows its zone beside its effort word and the talk test.
// Kept on this phone. Not offered with a health condition or while pregnant (his 14 Nov ruling: effort in words).
// ---------------------------------------------------------------------------
export function HeartZonesSection({ profile }: { profile: UserProfile }) {
  const id = profile.id ?? ''
  const [on, setOn] = useState(() => heartZonesOn(id))
  const blocked = (profile.health_conditions ?? []).length > 0
  const basis = zoneBasis({ on: true, age: profile.age, healthConditions: profile.health_conditions, today: getLocalDateString(getAppNow(id)) })
  const toggle = () => { const next = !on; setHeartZonesOn(id, next); setOn(next) }
  return (
    <div className="space-y-3" data-testid="hr-zones-section">
      {blocked ? (
        <p className="text-[0.8125rem] text-muted-foreground" data-testid="hr-zones-blocked">
          With what a doctor has said to watch, your cardio stays in effort words: heart rate can be held down by medication, so a zone could mislead.
        </p>
      ) : (
        <>
          <button
            type="button"
            role="switch"
            aria-checked={on}
            onClick={toggle}
            data-testid="hr-zones-switch"
            className="flex min-h-[50px] w-full items-center justify-between gap-3 text-left"
          >
            <span>
              <span className="block text-[0.875rem] font-semibold">Show heart-rate zones on cardio</span>
              <span className="block text-xs text-muted-foreground">Beside the effort word, with the talk test. A guide, not a target.</span>
            </span>
            <span className={`h-6 w-11 shrink-0 rounded-full ${on ? 'bg-primary' : 'bg-muted'}`} aria-hidden>
              <span className={`block size-5 translate-y-0.5 rounded-full bg-background transition-transform ${on ? 'translate-x-[22px]' : 'translate-x-0.5'}`} />
            </span>
          </button>
          {basis ? (
            <div className="space-y-1 text-[0.8125rem]" data-testid="hr-zones-basis">
              <p>{maxLine(basis)}</p>
              {(['easy', 'steady', 'hard'] as const).map(e => {
                const z = EFFORT_ZONE[e]
                const r = zoneRange(z, basis)
                return <p key={e} className="text-muted-foreground">Zone {z}, about {r.low}-{r.high}: {TALK_TEST[z]}.</p>
              })}
              <p className="text-xs text-muted-foreground">With three or more mornings of resting heart rate from your watch, the zones use your heart-rate reserve.</p>
            </div>
          ) : (
            <p className="text-[0.8125rem] text-muted-foreground" data-testid="hr-zones-no-age">Add your date of birth (Height & weight) so the app can estimate your maximum.</p>
          )}
        </>
      )}
    </div>
  )
}
