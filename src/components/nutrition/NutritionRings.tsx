import { useShowNumbers } from '@/lib/show-numbers'
import type * as React from 'react'
import { AlertTriangle } from 'lucide-react'
import { macroEnergySplit, type RingKey } from '@/lib/nutrition-week'
import type { DayBand } from '@/lib/meal-day-grade'

// ---------------------------------------------------------------------------
// THE NUTRITION WEEK'S DRAWN PARTS (his handoff of 11 Nov 2026): the day's tall bars (since 1 Jan 2027, in place of the nested rings), and a meal's split bar
// with its legend line. Tokens only, so all nine themes keep working; the sizes and shares come from
// nutrition-week.ts, which a gate can ask.
// ---------------------------------------------------------------------------

/** Each one's colour, the same on the day's bar and a meal's split bar. */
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

/** Where a bar's number ends when it stands at the top: a fill that comes this high has the number moved inside it. */
const NUMBER_FOOT_PX = 46

/**
 * THE DAY IN BARS (the body look, his pick 1 Jan 2027: it replaces the circle of five rings of 11 Nov). One bar each,
 * filling from the foot with what is eaten (or planned) over its target, full at the target. Its number stands at the
 * top in the page's ink until the fill would reach it, then just inside the fill in the ground's colour: never across the
 * edge, where it was cut in two. A bar with no target is empty, `data-share="none"`.
 */
export function MacroBars({ bars, tall, label, ...rest }: {
  bars: { k: RingKey; share: number | null | undefined; value?: string; of?: string; left?: string | null; over?: boolean; extra?: React.ReactNode }[]
  /** Pixels: 148 for today, less for a day ahead, 44 for a week row (bare bars, no words). */
  tall: number
  /** What the bars show, for a screen reader where they carry no words of their own. */
  label?: string
  'data-testid'?: string
}) {
  const words = bars.some(b => b.value != null)
  return (
    <div className={`flex ${words ? 'w-full flex-wrap gap-2.5' : 'shrink-0 gap-1'}`} data-testid={rest['data-testid']} {...(label ? { role: 'img', 'aria-label': label } : {})}>
      {bars.map(b => {
        const fill = Math.max(0, Math.min(1, b.share ?? 0))
        const inside = tall * (1 - fill) < NUMBER_FOOT_PX
        return (
          <div key={b.k} className={words ? 'relative min-w-[4.25rem] flex-1 text-center' : ''} data-ring-key-row={words ? b.k : undefined}>
            <div className="macro-bar" style={{ height: tall, width: words ? '100%' : 7, borderRadius: words ? 24 : 4, '--bar': RING_COLOR[b.k] } as React.CSSProperties}>
              <span aria-hidden className="macro-bar-fill" data-ring={b.k} data-share={b.share == null ? 'none' : fill.toFixed(3)} style={{ height: `${(fill * 100).toFixed(1)}%` }} />
              {b.value != null && <span className="macro-bar-number" data-bar-value data-inside={inside || undefined} style={inside ? { top: `calc(${((1 - fill) * 100).toFixed(1)}% + .6rem)` } : undefined}>{b.value}</span>}
            </div>
            {words && (
              <>
                <span className="mt-2 block text-[0.875rem] font-semibold leading-tight">{RING_LABEL[b.k]}</span>
                {b.of && <span className="tabular-mono mt-0.5 block text-[0.78125rem] leading-tight text-muted-foreground">{b.of}</span>}
                {b.left && <span className={`tabular-mono mt-0.5 block text-[0.75rem] leading-tight ${b.over ? 'font-semibold text-foreground' : 'text-text-tertiary'}`} data-ring-left={b.k}>{b.left}</span>}
              </>
            )}
            {b.extra}
          </div>
        )
      })}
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
