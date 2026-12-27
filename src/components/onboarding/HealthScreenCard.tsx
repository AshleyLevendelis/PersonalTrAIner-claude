import { useState } from 'react'
import { OptionPill, OptionCell } from './OptionRow'
import { Button } from '@/components/ui/button'
import { DAYS_OF_WEEK, DAYS_FULL } from '@/lib/onboarding-slots'
import { SYMPTOM_CARD_OPTIONS, CURRENT_TRAINING_OPTIONS, NONE_OF_THESE, toggleSymptom, type CurrentTraining } from '@/lib/gp-hold'
import { GpFirstMessage } from '@/components/GpHold'
import { demandsForSport } from '@/lib/sport-demands'
import type { ConcurrentActivity } from '@/lib/types'

// ---------------------------------------------------------------------------
// "QUICK CHECK BEFORE I PLAN ANYTHING" (his ruling 25 Dec 2026; docs/plans/setup-health-and-training-screen.md): one screen,
// three questions. The first two must be answered and nothing is chosen for him, so there is no Skip; the sport is optional.
// A sport already said earlier in setup is kept: this box adds one, and shows the first it knows.
// ---------------------------------------------------------------------------
export interface HealthScreenAnswer { symptoms: string[]; training: CurrentTraining; sport: ConcurrentActivity | null; sportCleared: boolean }

export function HealthScreenCard({ symptoms: startSymptoms, training: startTraining, sport: startSport, busy, typedSign = false, onDone }: {
  symptoms: string[]; training: CurrentTraining | null; sport: ConcurrentActivity | null; busy: boolean
  /** He typed a sign on this screen: the message sits under the question it answers, whatever is tapped. */
  typedSign?: boolean
  onDone: (a: HealthScreenAnswer) => void
}) {
  const [symptoms, setSymptoms] = useState<string[]>(startSymptoms)
  const [training, setTraining] = useState<CurrentTraining | null>(startTraining)
  const [name, setName] = useState(startSport?.name ?? '')
  const [days, setDays] = useState<string[]>(startSport?.days ?? [])
  const [hard, setHard] = useState<boolean | null>(startSport?.intensity == null ? null : startSport.intensity >= 0.7)
  const sportSaid = name.trim() !== ''
  const ticked = symptoms.some(s => s !== NONE_OF_THESE)
  const sportOpen = sportSaid && days.length === 0
  const ready = symptoms.length > 0 && training !== null && !sportOpen
  const heading = 'text-[1.0625rem] font-bold text-foreground'
  return (
    <div data-slot-card="healthSymptoms" data-tester-private data-no-log className={`mt-3 space-y-6 ${busy ? 'pointer-events-none opacity-60' : ''}`}>
      <section className="space-y-2.5">
        <h3 className={heading} id="hs-symptoms">Do you ever get any of these?</h3>
        <div role="group" aria-labelledby="hs-symptoms" className="flex flex-col items-start gap-2">
          {SYMPTOM_CARD_OPTIONS.map(o => (
            <OptionPill key={o.value} label={o.label} selected={symptoms.includes(o.value)} selectionRole="pressed" onClick={() => setSymptoms(s => toggleSymptom(s, o.value))} />
          ))}
        </div>
        {(ticked || typedSign) && <GpFirstMessage />}
      </section>
      <section className="space-y-2.5">
        <h3 className={heading} id="hs-training">How often are you training right now?</h3>
        <div role="radiogroup" aria-labelledby="hs-training" className="flex flex-wrap gap-2">
          {CURRENT_TRAINING_OPTIONS.map(o => (
            <OptionPill key={o.value} label={o.label} selected={training === o.value} selectionRole="radio" onClick={() => setTraining(o.value)} />
          ))}
        </div>
      </section>
      <section className="space-y-2.5">
        <h3 className={heading}><label htmlFor="hs-sport">Do you play a sport or go to classes?</label> <span className="text-[0.875rem] font-normal text-muted-foreground">Optional</span></h3>
        <input id="hs-sport" type="text" value={name} maxLength={40} onChange={e => setName(e.target.value)} placeholder="Football, spin class…"
          className="h-12 w-full rounded-xl border border-[color:var(--hairline)] bg-card px-3.5 text-[0.9375rem]" />
        {sportSaid && (
          <div data-testid="hs-sport-days" className="space-y-2">
            <div role="group" aria-label="Which days" className="grid grid-cols-7 gap-1 rounded-xl border border-[color:var(--hairline)] bg-card p-1">
              {DAYS_OF_WEEK.map((d, i) => (
                <OptionCell key={d} initial={d.slice(0, 1)} accessibleLabel={DAYS_FULL[i]} selected={days.includes(DAYS_FULL[i])}
                  onClick={() => setDays(v => (v.includes(DAYS_FULL[i]) ? v.filter(x => x !== DAYS_FULL[i]) : DAYS_FULL.filter(x => x === DAYS_FULL[i] || v.includes(x))))} />
              ))}
            </div>
            <div role="radiogroup" aria-label="How hard is it" className="flex gap-2">
              <OptionPill label="Easy" selected={hard === false} selectionRole="radio" onClick={() => setHard(false)} />
              <OptionPill label="Hard" selected={hard === true} selectionRole="radio" onClick={() => setHard(true)} />
            </div>
            {sportOpen && <p className="text-[0.8125rem] text-muted-foreground">Pick its days, or clear the box.</p>}
          </div>
        )}
      </section>
      <Button className="h-[54px] w-full text-[0.9375rem] font-semibold glow-mint-box" disabled={busy || !ready} data-slot-next
        onClick={() => ready && onDone({
          symptoms, training: training!, sportCleared: !sportSaid && !!startSport,
          sport: sportSaid ? { ...(startSport?.name === name.trim() ? startSport : {}), name: name.trim(), days, movement_demands: demandsForSport(name), ...(hard === null ? {} : { intensity: hard ? 0.8 : 0.4 }) } : null,
        })}>
        Next →
      </Button>
      {!ready && <p className="text-[0.8125rem] text-muted-foreground" data-testid="hs-needs">{symptoms.length === 0 || training === null ? 'The first two need an answer.' : ''}</p>}
    </div>
  )
}
