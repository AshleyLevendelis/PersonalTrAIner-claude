import { Minus, Plus } from 'lucide-react'
import { eachSideWords, LoadedBar } from '@/components/LoadedBar'

// ---------------------------------------------------------------------------
// THE SET TO DO NOW, IN BIG (the body look, his pick 1 Jan 2027): its weight and its reps with − and + either side, and
// the bar as it should look. NOT A SECOND SET OF NUMBERS: it shows what the open row's boxes show and types into those
// same boxes, so the row, the tick and the "Log set 3 · 82.5 kg × 8" button always say one thing.
// ---------------------------------------------------------------------------

function Step({ label, onClick, disabled, children }: { label: string; onClick: () => void; disabled?: boolean; children: React.ReactNode }) {
  return (
    <button type="button" aria-label={label} onClick={onClick} disabled={disabled}
      className="body-key flex size-[52px] shrink-0 items-center justify-center rounded-full text-foreground transition-transform active:scale-95 disabled:opacity-35">
      {children}
    </button>
  )
}

export function SetStepper({ title, warm, weight, unit, stepKg, barKg, count, countWord, countStep, onWeight, onCount }: {
  /** "Set 3 of 4", "Warm-up 1". */
  title: string
  warm: boolean
  /** The open row's weight in kg, null before there is one; absent altogether on a lift with no weight to change. */
  weight?: number | null
  unit: string
  stepKg: number
  /** The bar it is loaded on, for a lift on a bar. */
  barKg?: number
  count: number | null
  countWord: string
  countStep: number
  onWeight: (kg: number) => void
  onCount: (n: number) => void
}) {
  const floor = barKg ?? 0
  // − STOPS BEFORE ZERO off a bar: an empty weight is "no weight yet", which turned both keys off with no way back but typing.
  const least = barKg ?? stepKg
  const up = (n: number) => Math.round(n * 100) / 100
  return (
    <div className="body-panel mb-2 mt-3 px-4 pb-4 pt-3.5" data-testid="set-stepper">
      <p className={`text-center text-[0.875rem] font-semibold ${warm ? 'text-[color:var(--ramp-label)]' : 'text-foreground'}`}>{title}</p>
      {weight !== undefined && (
        <>
          <div className="mt-1.5 flex items-center justify-between gap-2">
            <Step label={`${stepKg} kg less`} disabled={weight == null || weight <= least} onClick={() => onWeight(up(Math.max(floor, (weight ?? 0) - stepKg)))}><Minus className="size-[22px]" /></Step>
            <span className="min-w-0 text-center">
              <span className="tabular-mono text-[3.25rem] font-bold leading-none tracking-[-.045em]" data-testid="stepper-weight">{weight ?? '–'}</span>
              <span className="ml-1.5 text-[1rem] font-semibold text-muted-foreground">{unit}</span>
            </span>
            <Step label={`${stepKg} kg more`} disabled={weight == null} onClick={() => onWeight(up((weight ?? 0) + stepKg))}><Plus className="size-[22px]" /></Step>
          </div>
          {barKg != null && weight != null && eachSideWords(weight, barKg) && (
            <div className="my-2">
              <LoadedBar kg={weight} barKg={barKg} className="mx-auto block h-auto w-full max-w-[20rem]" />
              <p className="mt-1 text-center text-[0.8125rem] text-muted-foreground">{eachSideWords(weight, barKg)}</p>
            </div>
          )}
        </>
      )}
      <div className="mt-2 flex items-center justify-between gap-2">
        <Step label={`${countStep} ${countWord} fewer`} disabled={count == null || count <= countStep} onClick={() => onCount((count ?? 0) - countStep)}><Minus className="size-[22px]" /></Step>
        <span className="min-w-0 text-center">
          <span className="tabular-mono text-[2.75rem] font-bold leading-none tracking-[-.04em]" data-testid="stepper-count">{count ?? '–'}</span>
          <span className="ml-1.5 text-[1rem] font-semibold text-muted-foreground">{countWord}</span>
        </span>
        <Step label={`${countStep} ${countWord} more`} disabled={count == null} onClick={() => onCount((count ?? 0) + countStep)}><Plus className="size-[22px]" /></Step>
      </div>
    </div>
  )
}
