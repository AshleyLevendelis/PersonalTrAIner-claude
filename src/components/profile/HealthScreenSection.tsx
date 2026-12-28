import { useState } from 'react'
import { Button } from '@/components/ui/button'
import { GpFirstMessage, GpHoldCard } from '@/components/GpHold'
import { CURRENT_TRAINING_OPTIONS, NONE_OF_THESE, SYMPTOM_CARD_OPTIONS, gpHoldState, symptomPatch, toggleSymptom, type CurrentTraining } from '@/lib/gp-hold'
import type { HealthScreenPatch } from '@/lib/gp-hold-store'
import type { UserProfile } from '@/lib/types'

const pill = (on: boolean) => ({ borderColor: on ? 'var(--primary)' : 'var(--border)', color: on ? 'var(--primary-text)' : 'var(--foreground)' })

/**
 * Setup's health screen on Profile (gp-hold.ts): the same question, saved when he taps Save. Somebody who set up before it was
 * asked sees "Not answered", and nothing about his plan changes unless he answers.
 */
export function SymptomsSection({ profile, today, walksAhead, onSave }: { profile: UserProfile; today: string; walksAhead?: boolean; onSave: (patch: HealthScreenPatch) => void }) {
  const state = gpHoldState(profile)
  // CLEARED, IT ASKS AGAIN FROM NOTHING (the third review): a sign that comes back is a new tick, and the old one was already lit.
  const saved = state === 'not_asked' || state === 'not_known' || state === 'cleared' ? [] : profile.health_symptoms?.length ? [...profile.health_symptoms] : [NONE_OF_THESE]
  const [draft, setDraft] = useState<string[] | null>(null)
  const picked = draft ?? saved
  const moved = draft !== null && [...draft].sort().join() !== [...saved].sort().join()
  return (
    <div className="space-y-4 pt-3" data-testid="profile-health-screen">
      <div className="space-y-2">
        <h3 className="ds-label">Do you ever get any of these?</h3>
        {state === 'not_asked' && draft === null && <p className="text-[0.75rem] text-muted-foreground" data-testid="hs-not-answered">Not answered</p>}
        <div className="flex flex-wrap gap-1.5">
          {SYMPTOM_CARD_OPTIONS.map(o => (
            <button key={o.value} type="button" aria-pressed={picked.includes(o.value)} data-symptom={o.value} className="min-h-11 rounded-full border px-3 text-[0.8125rem]" style={pill(picked.includes(o.value))}
              onClick={() => setDraft(toggleSymptom(picked, o.value))}>{o.label}</button>
          ))}
        </div>
        {moved && picked.some(s => s !== NONE_OF_THESE) && <GpFirstMessage />}
        {moved && picked.length > 0 && (
          <Button className="min-h-11 w-full" data-testid="hs-save" onClick={() => { onSave(symptomPatch(picked, today, new Date().toISOString(), profile)); setDraft(null) }}>Save</Button>
        )}
        {!moved && <GpHoldCard profile={profile} profileId={profile.id} walksAhead={walksAhead} onHealthCheck />}
      </div>
    </div>
  )
}

/** ...and how often he trains now. */
export function TrainingNowSection({ profile, onSave }: { profile: UserProfile; onSave: (patch: HealthScreenPatch) => void }) {
  return (
    <div className="pt-3" data-testid="profile-training-now">
      <div className="space-y-2">
        <h3 className="ds-label">How often are you training right now?</h3>
        <div className="flex flex-wrap gap-1.5" role="radiogroup" aria-label="How often are you training right now?">
          {CURRENT_TRAINING_OPTIONS.map(o => (
            <button key={o.value} type="button" role="radio" aria-checked={profile.current_training === o.value} data-training={o.value} className="min-h-11 rounded-full border px-3 text-[0.8125rem]" style={pill(profile.current_training === o.value)}
              onClick={() => { if (profile.current_training !== o.value) onSave({ current_training: o.value as CurrentTraining, current_training_at: new Date().toISOString() }) }}>{o.label}</button>
          ))}
        </div>
      </div>
    </div>
  )
}
