import { useState } from 'react'
import { ChevronRight, Minus, Plus } from 'lucide-react'
import { eachSideWords, LoadedBar } from '@/components/LoadedBar'
import { stepPlateKg, clampPlateKg, PLATE_CARD_BAR_KG, PLATE_CARD_STEP_KG, PLATE_CARD_MIN_KG, PLATE_CARD_MAX_KG } from '@/lib/tools-card'

// ---------------------------------------------------------------------------
// THE PLATE CARD ON TOOLS — design handoff 2a (31 Oct 2026). A live answer to
// "what goes on the bar", one tap from the full calculator: a ±2.5 kg stepper
// started on her next barbell lift, and the bar drawn with its plates on, in
// competition colours (the body look, 2 Jan 2027; it was chips). The drawing and its words are plate-math's own greedy pass; the full
// PlateCalculator (every way to load it, any bar) is what the rest of the card
// opens. Changes nothing in the plan, so it is a tool, not an edit.
// ---------------------------------------------------------------------------

const fmtKg = (kg: number) => String(Math.round(kg * 100) / 100)

export function PlateCard({ liftName, startKg, onOpen }: {
  /** The next prescribed barbell lift's name, or null when the plan has none ahead (no name is shown then). */
  liftName: string | null
  /** Where the stepper starts: that lift's weight, or the default. */
  startKg: number
  /** Opens the full calculator on the weight the card is showing. */
  onOpen: (kg: number) => void
}) {
  const [kg, setKg] = useState(() => clampPlateKg(startKg))
  // A new lift (the plan moved on, a session was logged) starts the stepper
  // again; her own taps hold until then.
  const [lastStart, setLastStart] = useState(startKg)
  if (startKg !== lastStart) {
    setLastStart(startKg)
    setKg(clampPlateKg(startKg))
  }
  const key = 'body-key flex size-[min(3.5rem,56px)] shrink-0 items-center justify-center rounded-full disabled:opacity-40'

  return (
    <div data-plate-card className="body-panel p-5">
      {/* LARGE TEXT (22 Dec 2026): the lift's name wraps rather than runs under anything; the keys keep their own row. */}
      <button
        type="button"
        data-plate-open="title"
        onClick={() => onOpen(kg)}
        className="flex min-h-[44px] w-full flex-wrap items-center gap-x-3 text-left"
      >
        <span className="min-w-0 flex-1 basis-[9rem]">
          <span className="block text-[1.0625rem] font-semibold">Plate calculator</span>
          {/* Wraps rather than cuts: a lift name is never shown half-spelled. */}
          {liftName && <span data-plate-lift className="mt-0.5 block text-[0.8125rem] leading-[1.3] text-muted-foreground">{liftName}</span>}
        </span>
        <span className="flex shrink-0 items-center gap-1 whitespace-nowrap text-[0.8125rem] text-muted-foreground">{PLATE_CARD_BAR_KG} kg bar <ChevronRight className="size-3.5" aria-hidden /></span>
      </button>
      {/* The number takes what its two keys leave, so "102.5" never runs under the + (large text, narrow phones). */}
      <div data-plate-stepper className="@container mt-2 flex items-center justify-between gap-2">
        <button
          type="button"
          data-plate-step="down"
          aria-label={`${PLATE_CARD_STEP_KG} kg lighter`}
          disabled={kg <= PLATE_CARD_MIN_KG}
          onClick={() => setKg(k => stepPlateKg(k, -1))}
          className={key}
        >
          <Minus className="size-5" aria-hidden />
        </button>
        <p className="flex min-w-0 items-baseline gap-1.5">
          <span data-plate-kg className="tabular-mono text-[length:clamp(1.25rem,calc((100cqw-112px-3.25rem)/2.75),3.25rem)] font-bold leading-none tracking-[-.045em]">{fmtKg(kg)}</span>
          <span className="text-[1.0625rem] text-muted-foreground">kg</span>
        </p>
        <button
          type="button"
          data-plate-step="up"
          aria-label={`${PLATE_CARD_STEP_KG} kg heavier`}
          disabled={kg >= PLATE_CARD_MAX_KG}
          onClick={() => setKg(k => stepPlateKg(k, 1))}
          className={key}
        >
          <Plus className="size-5" aria-hidden />
        </button>
      </div>
      {/* THE BAR AS IT WILL LOOK (the one drawing he picked out, 1 Jan 2027: "I like this"); a tap opens every way to load it. */}
      <button
        type="button"
        data-plate-open="plates"
        onClick={() => onOpen(kg)}
        aria-label={`${eachSideWords(kg, PLATE_CARD_BAR_KG) ?? `${fmtKg(kg)} kg`}. Open the plate calculator`}
        className="mt-3 block min-h-[44px] w-full text-center"
      >
        <LoadedBar kg={kg} barKg={PLATE_CARD_BAR_KG} className="mx-auto block h-auto w-full max-w-[20rem]" />
        <span className="mt-2 block text-[0.875rem]" data-plate-chips>{eachSideWords(kg, PLATE_CARD_BAR_KG) ?? "See the closest plates"}</span>
      </button>
    </div>
  )
}
