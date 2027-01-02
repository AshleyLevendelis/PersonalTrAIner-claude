import { useShowNumbers } from '@/lib/show-numbers'
import { useId } from 'react'
import type * as React from 'react'
import { AlertTriangle } from 'lucide-react'
import { macroEnergySplit, type RingKey } from '@/lib/nutrition-week'
import type { DayBand } from '@/lib/meal-day-grade'

// ---------------------------------------------------------------------------
// THE NUTRITION WEEK'S DRAWN PARTS (his handoff of 11 Nov 2026): the day's circle of rings (his again since 2 Jan 2027), and a meal's split bar
// with its legend line. Tokens only, so all nine themes keep working; the sizes and shares come from
// nutrition-week.ts, which a gate can ask.
// ---------------------------------------------------------------------------

/** Each one's colour, the same on the day's ring and a meal's split bar. */
export const RING_COLOR: Record<RingKey, string> = {
  water: 'var(--chart-3)',
  calories: 'var(--primary)',
  protein: 'var(--chart-2)',
  carbs: 'var(--chart-4)',
  fat: 'var(--ring-fat)',
}

/**
 * THE CALORIES SWATCH (his comment, 12 Nov 2026): an 8px mint square before a meal's or a day's calories, so calories
 * carry their ring colour as protein, carbs and fat already do.
 */
export function KcalSwatch() {
  return <span aria-hidden className="block size-2 shrink-0 rounded-[3px]" style={{ background: RING_COLOR.calories }} data-kcal-swatch />
}

/** What each band is called aloud: the mark is a shape, so a screen reader hears the band in words. */
const BAND_WORD: Record<DayBand, string> = { green: 'Within range', amber: 'A little off', red: 'Well off' }

/**
 * THE DAY'S BAND AS A MARK (11 Dec 2026, the rulebook's Decision 4: green, amber and red bands, reported neutrally).
 * A SHAPE, NEVER THE AMBER OR RED COLOUR: his ruling 12 Nov 2026 (option 1) keeps a miss out of amber because the
 * warning amber reads as the carbs colour on this screen. Green is a mint dot (the colour "on target" already had);
 * amber an open ring in the text colour; red the warning triangle he already had for a miss.
 */
export function BandMark({ band }: { band: DayBand }) {
  if (band === 'red') return <AlertTriangle role="img" aria-label={BAND_WORD.red} className="size-[13px] shrink-0" strokeWidth={2.2} data-verdict-icon data-band-mark="red" />
  return (
    <span role="img" aria-label={BAND_WORD[band]} data-band-mark={band}
      className="block size-[9px] shrink-0 rounded-full"
      style={band === 'green' ? { background: 'var(--primary)' } : { border: '1.5px solid currentColor' }} />
  )
}

/**
 * A DAY'S VERDICT, as the grade words it (dayVerdictLabel, meal-day-grade.ts). Green in mint; amber and red in the
 * ordinary text colour, each with its own mark (BandMark). A line with no band (a freestyle day's own line) has no mark.
 */
export function DayVerdict({ label, band, ...rest }: { label: string; band?: DayBand | null; 'data-testid'?: string }) {
  const green = band === 'green'
  return (
    <span className="inline-flex items-center gap-1 whitespace-nowrap font-semibold" style={{ color: green ? 'var(--primary-text)' : 'var(--foreground)' }} data-verdict-miss={band ? (green ? 'no' : 'yes') : undefined} data-band={band ?? undefined}>
      {band && <BandMark band={band} />}
      <span data-testid={rest['data-testid']}>{label}</span>
    </span>
  )
}

/** The name of each ring as a row says it. */
export const RING_LABEL: Record<RingKey, string> = { water: 'Water', calories: 'Kcal', protein: 'Protein', carbs: 'Carbs', fat: 'Fat' }

/**
 * THE DAY IN RINGS (his comment on the design, 2 Jan 2027: "change these back to rings"; it replaces the tall bars of a day
 * earlier). One circle holding a ring each, outermost first, drawn from the top with what is eaten (or planned) over its
 * target and closed at the target. Each is named beside it with its number: the circle shows, the rows say. A ring with no
 * target is its track alone, `data-share="none"`.
 */
export function MacroRings({ rings, size, label, ...rest }: {
  rings: { k: RingKey; share: number | null | undefined; value?: string; of?: string; left?: string | null; over?: boolean; extra?: React.ReactNode }[]
  /** Pixels across, at most: 204 for today, less for a day ahead, 46 for a week row (the circle alone, no words). */
  size: number
  /** What the circle shows, for a screen reader where no rows say it. */
  label?: string
  'data-testid'?: string
}) {
  const id = useId().replace(/[^\w-]/g, '')
  const words = rings.some(r => r.value != null)
  const step = rings.length > 1 ? Math.min(24, 80 / rings.length) : 24, wide = step * (words ? 0.75 : 0.72)
  const circle = (
    <svg viewBox="0 0 200 200" className={words ? 'block h-auto min-w-[7.5rem] shrink' : 'block shrink-0'} style={{ width: size, ...(words ? { flexBasis: size } : { height: size }) }} fill="none"
      {...(label ? { role: 'img', 'aria-label': label } : { 'aria-hidden': true })}>
      {rings.map((r, i) => {
        const radius = 100 - wide / 2 - i * step, round = 2 * Math.PI * radius
        const fill = Math.max(0, Math.min(1, r.share ?? 0))
        // The round end adds to the line: short of the target, the ring keeps a gap he can see, and closes only at it.
        const drawn = fill < 1 ? Math.min(round * fill, round - wide * 1.5) : round
        return (
          <g key={r.k} style={{ '--ring-c': RING_COLOR[r.k] } as React.CSSProperties}>
            <linearGradient id={`${id}${r.k}`} x1="0" y1="0" x2="1" y2="1"><stop offset="0" className="macro-ring-from" /><stop offset="1" className="macro-ring-to" /></linearGradient>
            <circle cx="100" cy="100" r={radius} strokeWidth={wide} className="macro-ring-track" />
            <circle cx="100" cy="100" r={radius} strokeWidth={wide} strokeLinecap="round" transform="rotate(-90 100 100)" className="macro-ring"
              stroke={`url(#${id}${r.k})`} strokeDasharray={round} strokeDashoffset={round - drawn} style={fill === 0 ? { opacity: 0 } : undefined}
              data-ring={r.k} data-share={r.share == null ? 'none' : fill.toFixed(3)} />
          </g>
        )
      })}
    </svg>
  )
  if (!words) return circle
  return (
    <div className="flex w-full flex-wrap items-center gap-x-5 gap-y-4" data-testid={rest['data-testid']}>
      {circle}
      {/* Beside the circle; under it where large text leaves no room. */}
      <div className="flex min-w-[7.5rem] flex-1 flex-col gap-2">
        {rings.map(r => (
          <div key={r.k} className="relative flex items-start gap-2.5" data-ring-key-row={r.k}>
            <span aria-hidden className="mt-[.3rem] block size-3 shrink-0 rounded-full" style={{ background: RING_COLOR[r.k] }} />
            <div className="min-w-0">
              <p className="flex flex-wrap items-baseline gap-x-1.5 text-[0.875rem] font-semibold leading-tight">
                {RING_LABEL[r.k]}
                {r.left && <span className={`tabular-mono text-[0.75rem] ${r.over ? 'text-foreground' : 'font-normal text-text-tertiary'}`} data-ring-left={r.k}>{r.left}</span>}
              </p>
              <p className="tabular-mono mt-0.5 flex flex-wrap items-baseline gap-x-1.5 leading-tight">
                <span className="text-[1.25rem] font-bold tracking-[-.02em]" data-bar-value>{r.value}</span>
                {r.of && <span className="tabular-mono whitespace-nowrap text-[0.78125rem] text-muted-foreground">{r.of}</span>}
              </p>
            </div>
            {r.extra}
          </div>
        ))}
      </div>
    </div>
  )
}

/**
 * M2: A MEAL'S SPLIT BAR. 8px, fully rounded, 2px between segments, each sized by that macro's share of the meal's
 * energy (protein and carbs x4, fat x9). Under it the grams with their words: "■ 42g protein ■ 92g carbs ■ 18g fat".
 */
export function MealMacros({ protein, carbs, fat, className }: { protein: number; carbs: number; fat: number; className?: string }) {
  // THE STARTER TIER (slice 4b): no macros.
  if (!useShowNumbers()) return null
  const split = macroEnergySplit(protein, carbs, fat)
  const parts = [
    { key: 'protein' as const, grams: protein, word: 'protein' },
    { key: 'carbs' as const, grams: carbs, word: 'carbs' },
    { key: 'fat' as const, grams: fat, word: 'fat' },
  ]
  return (
    <span className={`flex flex-col gap-1.5 ${className ?? ''}`} data-meal-macros>
      {split && (
        <span aria-hidden className="flex h-2 w-full gap-[2px]" data-meal-split>
          {parts.filter(p => split[p.key] > 0).map(p => (
            <span key={p.key} className="block h-2 rounded-full" data-split={p.key} data-share={split[p.key].toFixed(3)}
              style={{ flexGrow: split[p.key], flexBasis: 0, background: RING_COLOR[p.key] }} />
          ))}
        </span>
      )}
      <span className="flex flex-wrap items-center gap-x-3 gap-y-0.5">
        {parts.map(p => (
          <span key={p.key} className="flex items-center gap-1.5 whitespace-nowrap" data-macro={p.key}>
            <span aria-hidden className="size-2 shrink-0 rounded-[2px]" style={{ background: RING_COLOR[p.key] }} />
            <span className="tabular-nums text-[0.875rem] font-bold text-foreground">{Math.round(p.grams)}g</span>{' '}
            <span className="text-[0.8125rem] text-text-tertiary">{p.word}</span>
          </span>
        ))}
      </span>
    </span>
  )
}
