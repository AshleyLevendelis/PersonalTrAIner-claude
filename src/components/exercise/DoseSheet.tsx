// CHANGE SETS OR REPS (advise, then allow, item 12, 28 Nov 2026). He picks the numbers; what they cost is said under
// them before anything is saved, and "Just today" / "Whole block" save it (the swap's own words). The one refusal is a
// hard stop of his (the pregnancy rep floor), said where the buttons are.
import { useEffect, useState } from 'react'
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription } from '@/components/ui/dialog'
import { Button } from '@/components/ui/button'
import { Minus, Plus } from 'lucide-react'
import { plannedWeightCeiling } from '@/lib/weight-ceiling'
import { doseAdvice, readRepRange, unitWord, weightAdvice, writeRepRange, MAX_REPS, MAX_SETS, type RepRange } from '@/lib/exercise-dose'
import type { SwapScope } from '@/lib/mesocycle-edit'
import type { Exercise, UserProfile } from '@/lib/types'

export interface DoseTarget {
  dayName: string
  exercise: Exercise
  /** The weight the card shows now (the log's number on today's card, else the plan's); null for body weight. */
  shownKg: number | null
  /** A testing week: its weight is a search, so "Whole block" moves only this week (said before the tap). */
  testingWeek?: boolean
  /** The day's main lift, so more sets than it gets is said. */
  mainLift?: Exercise | null
  /** A deload week: the set-floor advice uses the role's own floor, not a loading week's (exercise-dose.ts). */
  deloadWeek?: boolean
  /** A PAST day (the review, 28 Nov 2026): "Whole block" from it would reach weeks before and including this one, so
   * only that day is offered. */
  noBlock?: boolean
}

const KG_STEP = 2.5

function Stepper({ label, value, min, max, onChange, testId, step = 1, unit = '' }: { label: string; value: number; min: number; max: number; onChange: (v: number) => void; testId: string; step?: number; unit?: string }) {
  return (
    <div className="flex items-center justify-between gap-3" data-testid={testId}>
      <span className="text-sm">{label}</span>
      <div className="flex items-center gap-2">
        <Button type="button" variant="outline" size="icon" className="size-11" aria-label={`Fewer ${label.toLowerCase()}`} disabled={value - step < min} onClick={() => onChange(Math.round((value - step) * 10) / 10)} data-step="down"><Minus className="size-4" /></Button>
        <span className="min-w-8 text-center text-lg font-semibold tabular-nums"><span data-value>{value}</span>{unit && <span className="text-xs font-normal text-muted-foreground"> {unit}</span>}</span>
        <Button type="button" variant="outline" size="icon" className="size-11" aria-label={`More ${label.toLowerCase()}`} disabled={value + step > max} onClick={() => onChange(Math.round((value + step) * 10) / 10)} data-step="up"><Plus className="size-4" /></Button>
      </div>
    </div>
  )
}

export function DoseSheet({ target, profile, onClose, onSave }: {
  target: DoseTarget | null
  profile: UserProfile | null
  onClose: () => void
  /** Saves; a refusal or failure comes back as a sentence, null on success. */
  onSave: (sets: number, reps: RepRange | null, kg: number | null, scope: SwapScope) => Promise<string | null>
}) {
  const ex = target?.exercise
  const was = readRepRange(ex?.reps)
  const [sets, setSets] = useState(1)
  const [reps, setReps] = useState<RepRange | null>(null)
  const [kg, setKg] = useState<number | null>(null)
  const [kgTouched, setKgTouched] = useState(false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  // Reset only when a DIFFERENT exercise opens: a plan refresh behind the open sheet must not throw his numbers away.
  const key = target ? `${target.dayName}|${ex?.name}` : ''
  useEffect(() => {
    if (!ex) return
    setSets(ex.sets); setReps(readRepRange(ex.reps)); setKg(target?.shownKg ?? null); setKgTouched(false); setError(null); setBusy(false)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key])
  // The card's number can land after the sheet opened (the log's progression is read in the background): follow it
  // until he has moved the weight himself (the review, 28 Nov 2026).
  useEffect(() => { if (!kgTouched) setKg(target?.shownKg ?? null) }, [target?.shownKg]) // eslint-disable-line react-hooks/exhaustive-deps

  const doseChanged = !!ex && (sets !== ex.sets || (!!reps && !!was && (reps.low !== was.low || reps.high !== was.high)))
  const kgChanged = kg != null && kg !== (target?.shownKg ?? null)
  const changed = doseChanged || kgChanged
  // THE HARD STOP IS THE STEPPER'S END (QA walk Q3, 11 Dec 2026): + took a Cable Pull-Through from 37.5 to 287.5 kg
  // and only the save said "over 100 kg ... can't be saved". The plus stops at the plan's own ceiling for his kit (never
  // below the number the card already shows) and says so there, before any tap.
  const ceiling = ex && profile ? plannedWeightCeiling(ex.name, profile) : null
  const kgMax = ceiling?.known ? Math.max(ceiling.kg, target?.shownKg ?? 0) : 500
  const advice = ex && profile ? [...(doseChanged ? doseAdvice(ex, sets, reps, profile, target?.mainLift, !target?.testingWeek && !target?.deloadWeek) : []), ...(kgChanged && kg != null ? weightAdvice(ex.name, target?.shownKg ?? kg, kg) : [])] : []
  const save = async (scope: SwapScope) => {
    setBusy(true); setError(null)
    const refusal = await onSave(sets, reps, kgChanged ? kg : null, scope)
    setBusy(false)
    if (refusal) setError(refusal)
    else onClose()
  }

  return (
    <Dialog open={!!target} onOpenChange={open => { if (!open) onClose() }}>
      <DialogContent data-testid="dose-sheet">
        <DialogHeader>
          <DialogTitle className="pr-8">Change {ex?.name}</DialogTitle>
          <DialogDescription>{target?.dayName}: now {ex?.sets} × {ex?.reps}{target?.shownKg != null ? ` at ${target.shownKg} kg` : ''}</DialogDescription>
        </DialogHeader>
        <div className="space-y-3">
          <Stepper label="Sets" value={sets} min={1} max={MAX_SETS} onChange={setSets} testId="dose-sets" />
          {reps ? (
            <>
              <Stepper label="Reps, lowest" value={reps.low} min={1} max={reps.high} onChange={v => setReps({ ...reps, low: v })} testId="dose-reps-low" />
              <Stepper label="Reps, highest" value={reps.high} min={reps.low} max={MAX_REPS} onChange={v => setReps({ ...reps, high: v })} testId="dose-reps-high" />
            </>
          ) : (
            <p className="text-xs text-muted-foreground" data-testid="dose-no-reps">It's done for {ex?.reps}, so only its sets change here.</p>
          )}
          {kg != null && <Stepper label="Weight" value={kg} min={KG_STEP} max={kgMax} step={KG_STEP} unit={`kg${ex ? unitWord(ex.name) : ''}`} onChange={v => { setKgTouched(true); setKg(v) }} testId="dose-kg" />}
          {kg != null && ceiling?.known && kg + KG_STEP > kgMax && <p className="text-xs text-muted-foreground" data-testid="dose-kg-cap">{kgMax} kg is the most your plan would ever give {ex?.name} with your kit.</p>}
          {changed && <p className="text-sm font-medium" data-testid="dose-new">New: {sets} × {reps ? writeRepRange(reps) : ex?.reps}{kg != null ? ` at ${kg} kg${ex ? unitWord(ex.name) : ''}` : ''}</p>}
          {advice.map(a => <p key={a} className="text-xs text-[color:var(--role-warn-text)]" data-testid="dose-advice">{a}</p>)}
          {kgChanged && !target?.noBlock && (target?.testingWeek
            ? <p className="text-xs text-muted-foreground" data-testid="dose-block-weight">Whole block changes this week's weight only: it's your testing week, and the weeks after it are set from what you lift here.</p>
            : target?.shownKg != null && ex?.suggested_load_kg != null && target.shownKg !== ex.suggested_load_kg
              ? <p className="text-xs text-muted-foreground" data-testid="dose-block-weight">Whole block changes today's weight; the weeks after keep your plan's numbers, because today's {target.shownKg} kg came from your recent lifting.</p>
              : null)}
          {error && <p className="text-xs text-destructive" role="alert" data-testid="dose-error">{error}</p>}
          <div className="grid grid-cols-2 gap-2 pt-1">
            <Button disabled={!changed || busy} onClick={() => save('today')} data-scope="today">Just today</Button>
            {!target?.noBlock && <Button variant="outline" disabled={!changed || busy} onClick={() => save('permanent')} data-scope="permanent">Whole block</Button>}
          </div>
        </div>
      </DialogContent>
    </Dialog>
  )
}
