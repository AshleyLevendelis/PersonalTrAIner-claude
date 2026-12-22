import { useLayoutEffect, useRef, type CSSProperties, type RefObject } from 'react'
import { X } from 'lucide-react'
import { restNextWords, type RestNext } from '@/lib/session-next'
import { holdPlaceWithout, releaseHeldPlace } from '@/lib/hold-place'

// ---------------------------------------------------------------------------
// THE REST, FROM START TO FINISH, IN ONE BOX (22 Dec 2026, his "fix how rest timers show ... when the rest timer has
// finished the message sits awkwardly in the middle of the screen until I dismiss it").
//
// One component for the three places a rest is read: the bar on the tab bar, the row under the set just ticked, and his
// own workout. The counting content always holds the box's size and the finished words are laid over it, so at zero
// nothing moves at any text size: the clock becomes "Rest done · Set 3" in the same box. The whole of it is a button to
// that set; a small x closes it early; nothing has to be tapped, because the rest clears itself (useActiveSession).
// It keeps no time: every number comes in.
// ---------------------------------------------------------------------------

/** One step for a rest, on every surface: 15 seconds. */
export const REST_STEP_SECONDS = 15

export function restClock(ms: number): string {
  const s = Math.max(0, Math.ceil(ms / 1000))
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`
}

/** "Rest done · Set 3". */
export function restDoneWords(next: RestNext | null): string {
  const what = restNextWords(next)
  return what ? `Rest done · ${what}` : 'Rest done'
}

/** The quiet line while it counts: "Rest · set 3 next · Barbell Squats". */
export function restCountingLine(next: RestNext | null): string {
  if (!next) return 'Rest'
  if (next.kind === 'lift') return `Rest · next: ${next.name}`
  const what = restNextWords(next)
  return what ? `Rest · ${what[0].toLowerCase()}${what.slice(1)} next · ${next.name}` : `Rest · ${next.name}`
}

/** Said once, politely, when the rest ends (BottomDock's live region). */
export function restDoneSpoken(next: RestNext | null): string {
  const what = restNextWords(next)
  return ['Rest done', what, next?.name].filter(Boolean).join('. ') + '.'
}

/** The big words fit their box whatever they say and however large the phone's text: never cut, never two lines. */
const fit = (words: string, aroundPx: number, maxRem: number): CSSProperties =>
  ({ fontSize: `min(${maxRem}rem, calc((100vw - ${aroundPx}px) / ${(words.length * 0.56).toFixed(2)}))` })

export interface RestBarProps {
  leftMs: number
  totalMs: number | null
  next: RestNext | null
  /** 'dock': the bar on the tab bar. 'thin': the same, on the keyboard. 'row': under the set. 'card': his own workout. */
  shape: 'dock' | 'thin' | 'row' | 'card'
  onAdjust: (seconds: number) => void
  /** Ends the rest: Skip while it counts, the x once it is done. */
  onEnd: () => void
  onGo: () => void
  skipWord?: string
  /** The small word above the row's clock. */
  title?: string
  boxRef?: RefObject<HTMLDivElement | null>
  testId: string
  kind?: 'warmup' | 'working'
}

export function RestBar({ leftMs, totalMs, next, shape, onAdjust, onEnd, onGo, skipWord = 'Skip', title = 'Rest', boxRef, testId, kind }: RestBarProps) {
  const own = useRef<HTMLDivElement | null>(null)
  const ref = boxRef ?? own
  const inList = shape === 'row' || shape === 'card'
  // WHEN IT GOES, NOTHING UNDER HIS THUMB MOVES (hold-place.ts): what is below it stays where it is on the screen.
  useLayoutEffect(() => {
    if (!inList) return
    releaseHeldPlace()
    const el = ref.current
    return () => { if (el) holdPlaceWithout(el) }
  }, [inList, ref])

  const over = leftMs <= 0
  const share = over ? 0 : totalMs && totalMs > 0 ? Math.min(1, leftMs / totalMs) : 0
  const words = restDoneWords(next)
  const step = 'flex h-11 min-w-11 items-center justify-center rounded-[12px] px-1.5 font-mono text-[0.75rem] font-semibold disabled:opacity-40'
  const stepStyle: CSSProperties = { background: 'var(--surface-raised)', color: 'var(--role-ai-text)' }
  const quiet = 'truncate text-xs leading-4 text-foreground/90'

  const buttons = shape === 'thin' ? null : (
    <span className="flex shrink-0 gap-1.5">
      {/* Not past zero on a tap that reads "a bit less". */}
      <button type="button" className={step} style={stepStyle} disabled={over || leftMs <= REST_STEP_SECONDS * 1000} onClick={() => onAdjust(-REST_STEP_SECONDS)} aria-label="Rest 15 seconds less">−15</button>
      <button type="button" className={step} style={stepStyle} disabled={over} onClick={() => onAdjust(REST_STEP_SECONDS)} aria-label="Rest 15 seconds more">+15</button>
      <button type="button" className={`${step} text-primary-text`} disabled={over} onClick={onEnd} data-testid={`${testId}-skip`}>{skipWord}</button>
    </span>
  )

  const counting = shape === 'row' ? (
    <>
      {/* Readable from a phone propped down the gym: the clock is the biggest thing on the card (about 3rem). */}
      <div className="min-w-fit flex-1">
        <span className="block text-[0.75rem] font-bold uppercase leading-4 tracking-[.14em] text-primary-text">{title}</span>
        <div className="mt-0.5 font-mono text-[3rem] font-bold leading-none tracking-[-.03em] text-primary-text" data-testid={`${testId}-clock`}>{restClock(leftMs)}</div>
        <div className="mt-2.5 h-2 overflow-hidden rounded-full" style={{ background: 'var(--hairline)' }}>
          <div className="h-2 rounded-full transition-[width] duration-1000 ease-linear motion-reduce:transition-none" data-testid={`${testId}-bar`} style={{ width: `${share * 100}%`, background: 'var(--primary)', boxShadow: '0 0 8px rgba(var(--glow-rgb), .8)' }} />
        </div>
      </div>
      {buttons}
    </>
  ) : shape === 'thin' ? (
    <p className="min-w-0 truncate text-base leading-6"><span className="tabular-mono text-xl font-bold text-primary-text" data-testid={`${testId}-clock`}>{restClock(leftMs)}</span> <span className="text-muted-foreground">{restCountingLine(next)}</span></p>
  ) : (
    <>
      <div className="min-w-0 flex-1 basis-[7rem]">
        <p className="tabular-mono text-[2.5rem] font-bold leading-none text-primary-text" data-testid={`${testId}-clock`}>{restClock(leftMs)}</p>
        <p className={`mt-0.5 ${quiet}`}>{shape === 'card' ? title : restCountingLine(next)}</p>
      </div>
      {buttons}
    </>
  )

  const pads = shape === 'row' ? 'gap-x-2.5 gap-y-2 py-3 pl-3.5 pr-2 flex-wrap' : shape === 'card' ? 'gap-x-2.5 gap-y-2 px-3 py-2 flex-wrap' : shape === 'thin' ? 'px-4' : 'gap-x-2.5 px-4 pb-2.5 pt-1'
  return (
    <div
      ref={ref}
      data-testid={testId}
      data-rest-state={over ? 'done' : 'counting'}
      data-rest-left={Math.max(0, Math.ceil(leftMs / 1000))}
      data-rest-kind={kind}
      className={inList ? `relative overflow-hidden rounded-2xl ${shape === 'row' ? 'mx-0.5 mb-2 mt-1' : ''}` : 'relative mx-auto max-w-6xl overflow-hidden'}
      style={inList
        ? { background: 'rgba(var(--glow-rgb), .08)', border: '1px solid rgba(var(--glow-rgb), .28)' }
        : {
            minHeight: shape === 'thin' ? 44 : 70,
            // --surface-raised is a 28% tint: composited over the opaque deep surface, or the page reads through the bar.
            background: 'linear-gradient(var(--surface-raised), var(--surface-raised)), var(--surface-deep)',
          }}
    >
      {!inList && (
        <div aria-hidden className="absolute inset-y-0 left-0 transition-[width] duration-1000 ease-linear motion-reduce:transition-none"
          style={{ width: `${(1 - share) * 100}%`, background: 'linear-gradient(90deg, rgba(var(--glow-rgb),.14), rgba(var(--glow-rgb),.2))' }} />
      )}
      {/* THE BOX IS ALWAYS THE COUNTING ONE'S SIZE: at zero its content is hidden in place, not taken away. */}
      <div role={over ? undefined : 'timer'} aria-label={over ? undefined : `Rest, ${restClock(leftMs)} left`} aria-hidden={over || undefined}
        className={`relative flex items-center ${pads} ${over ? 'invisible' : ''}`} style={{ minHeight: 'inherit' }}>
        {counting}
      </div>
      {over && (
        <div className="absolute inset-0 flex items-stretch" data-testid={`${testId}-done`}>
          <button type="button" onClick={onGo} data-testid={`${testId}-go`} className={`flex min-w-0 flex-1 flex-col justify-center pl-4 text-left ${shape === 'dock' ? 'pb-2' : ''}`}>
            <span className="whitespace-nowrap font-bold leading-tight text-primary-text" data-testid="rest-done-words"
              style={shape === 'row' ? fit(words, 130, 1.75) : shape === 'card' ? fit(words, 150, 1.5) : fit(words, 72, shape === 'thin' ? 1.125 : 1.625)}>{words}</span>
            {shape !== 'thin' && next?.name && <span className={`mt-0.5 ${quiet}`}>{next.name}</span>}
          </button>
          <button type="button" onClick={onEnd} aria-label="Close the rest message" data-testid={`${testId}-close`} className="flex min-w-11 shrink-0 items-center justify-center text-muted-foreground">
            <X className="size-4" aria-hidden />
          </button>
        </div>
      )}
    </div>
  )
}
