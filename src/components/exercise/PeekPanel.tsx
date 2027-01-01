import { Button } from '@/components/ui/button'
import { X } from 'lucide-react'
import { withTypesStoodDown } from '@/lib/workout-types'
import { ReadOnlyDayList, type ReadOnlyDayListProps } from './ReadOnlyDayList'
import { whatYouDid } from '@/lib/session-derive'
import { splitActivity } from '@/lib/cardio-lines'
import { plannedSessionRow } from '@/lib/planned-rounds'
import { LoadBadgeView, SetBar, Swatch } from './ExerciseBar'
import type { ExerciseSetLog, PlannedActivity, WorkoutDay } from '@/lib/types'

// ---------------------------------------------------------------------------
// LAYOUT-DESIGN.md §2.2 — one other day's content, in place, one tap, one
// tap back. Read-only for logging: no set grid, no logSet reachable
// (asserted structurally — this component never imports SetGrid or the
// hook's write facade). progressedLoads is suppressed by construction: the
// caller passes plan-derived loads only, never the today-only progression
// map, so a peeked day never shows a 'logged' provenance it hasn't earned.
// Swap/ban stay available (they're plan edits, not session acts) via
// callbacks — the confirm dialog itself is owned by the caller (ExerciseTab)
// and shared with the main day's rows.
//
// LOOKS LIKE TODAY, DELIBERATELY. This used to render a stack of raised
// cards with every exercise forced open — ramp box, RPE line, per-set chips,
// two always-visible icons — while today's list was hairline-separated bare
// lines with a tier label and a mono "3×6-8 · 42.5kg" summary. Same data,
// same app, two visual languages, and nothing about being read-only required
// the difference: it was markup duplication, not a real constraint. The
// collapsed line and the tier label came from ExerciseLine, shared with
// today's rows so they could not drift apart again.
//
// THAT PROMISE HELD HERE AND MISSED THE THIRD SCREEN. Sharing the ROW was
// only ever half of it: the program view was still a data table with
// Exercise / Sets / Reps / Rest columns, because nothing shared the DAY. So
// the whole list moved to ReadOnlyDayList (31 Aug 2026) and this panel is now
// a header and a call to it. What stays different is only what genuinely
// differs — no set grid, no logged-set state, no calibration cue, no plate
// calculator.
// ---------------------------------------------------------------------------

/**
 * WHAT YOU DID, FIRST — a past day opened from the strip (run 5, M47). It
 * showed only the plan, even on a day with sets logged: the one thing she
 * opened it to see was the one thing it did not say. Read off that day's own
 * working sets, never the plan.
 */
export function PeekWhatYouDid({ logs }: { logs: ExerciseSetLog[] }) {
  const rows = whatYouDid(logs)
  if (rows.length === 0) return null
  return (
    <div className="rounded-xl bg-card px-4 py-3" data-testid="peek-what-you-did">
      <p className="text-[0.65625rem] uppercase tracking-[.2em] text-primary-text">What you did</p>
      <ul className="mt-2 space-y-1.5">
        {rows.map(r => (
          <li key={r.name} className="text-sm" data-testid="peek-did-row">
            <span className="font-medium">{r.name}</span>
            <span className="tabular-mono text-muted-foreground"> · {r.line}</span>
          </li>
        ))}
      </ul>
    </div>
  )
}

export function PeekPanel({
  workout,
  onExit,
  onSwap,
  onBan,
  onRemove,
  onMove,
  onAdd,
  onChangeDose,
  onOpenDetail,
  banBusyName,
  dayLabel,
  movedFromDayName,
  sessionLength,
  lighterWeek,
  rampFacts,
  typesFacts,
}: {
  /** What is already known about the lifter, so a ramp that will stand down is drawn stood down (L3). */
  rampFacts?: ReadOnlyDayListProps['rampFacts']
  /** His jump block and stations stood down as today's card stands them down (P3d item D). */
  typesFacts?: ReadOnlyDayListProps['typesFacts']
  workout: WorkoutDay
  onExit: () => void
  onSwap: (exIndex: number, exerciseName: string) => void
  onBan: (exerciseName: string) => void | Promise<void>
  /** The rest of the exercise menu on this day (fix 10): take out, move, add. Absent where the day cannot be edited. */
  onRemove?: (exIndex: number, exerciseName: string) => void
  onMove?: (exIndex: number, direction: -1 | 1) => void
  onAdd?: () => void
  onChangeDose?: (exIndex: number, exerciseName: string) => void
  /** Same technique panel the day view opens — one dialog, two entry points. */
  onOpenDetail?: (exerciseName: string) => void
  banBusyName: string | null
  /**
   * The day being LOOKED AT, which is not always the day the session is named
   * after. A session that moved carries its origin's weekday inside it, so
   * peeking Wednesday used to be headed "TUESDAY". Passed explicitly rather
   * than read off the workout for that reason.
   */
  dayLabel?: string
  /** Where a moved-in session came from, so the header can say so. */
  movedFromDayName?: string | null
  /**
   * THIS day's length, already worded by formatDayLength. The length left the
   * week row for the hero's meta line in 2c (10 Oct 2026), so the peek carries
   * its own — the L17 rule: the length shown is the day that is OPEN.
   */
  sessionLength?: string
  /** A deload day says so (1 Jan 2027): Monday's bench read 70 kg the day after Sunday's 100, with nothing saying why. */
  lighterWeek?: boolean
}) {
  const drawnCount = (typesFacts ? withTypesStoodDown(workout, typesFacts.profile, typesFacts.ctx) ?? workout : workout).exercises.length
  return (
    <div className="rounded-xl bg-card">
      {/* THE SAME HERO AS TODAY, and deliberately so.
       *
       * This was one small line — "Friday · Full Body Power" at text-sm —
       * while today's screen gave the focus a 36px bold headline. Ashley's
       * ask: "I want all days to look like that, but still make it obvious
       * which is the current day's plan." A day's focus is the one thing
       * that tells you what the session IS; it should read the same on
       * Friday as it does on Wednesday.
       *
       * WHAT STILL SEPARATES TODAY, now that the type matches — three
       * things, none of them the headline:
       *   1. the eyebrow. Today's reads "Today · Wednesday" in mint with a
       *      glow; a peeked day reads just "Friday", muted and unglowing.
       *      Same slot, same size, deliberately different colour, so the
       *      distinction sits exactly where the eye already goes.
       *   2. today has Start session. A peeked day has an X.
       *   3. today has the session-progress line under the title. A day
       *      that is not today has no progress to show.
       *
       * Kept a touch smaller than today's 36px (30px): identical size with
       * a different colour reads as a bug, whereas a clear step down reads
       * as a deliberate hierarchy — today first, this second. */}
      <div className="flex items-start justify-between gap-2.5 px-4 pt-3.5 pb-3 border-b">
        <div className="min-w-0">
          <span className="text-[0.65625rem] uppercase tracking-[.2em] text-muted-foreground">
            {dayLabel ?? workout.day}
            {movedFromDayName && <span className="normal-case tracking-normal"> · moved from {movedFromDayName}</span>}
          </span>
          <p className="mt-1.5 text-[1.875rem] font-bold leading-[1.05] tracking-[-.03em]">{workout.focus}</p>
          <p className="mt-1.5 text-[0.75rem] text-muted-foreground" data-testid="hero-meta">
            {drawnCount} exercise{drawnCount === 1 ? '' : 's'}{sessionLength ? ` · ${sessionLength}` : ''}{lighterWeek ? ' · lighter week' : ''}
          </p>
        </div>
        <Button variant="ghost" size="icon" className="size-7 shrink-0" onClick={onExit} aria-label="Close">
          <X className="size-3.5" />
        </Button>
      </div>
      <ReadOnlyDayList
        workout={workout}
        rampFacts={rampFacts}
        typesFacts={typesFacts}
        onSwap={onSwap}
        onBan={onBan}
        onRemove={onRemove}
        onMove={onMove}
        onAdd={onAdd}
        onChangeDose={onChangeDose}
        onOpenDetail={onOpenDetail}
        banBusyName={banBusyName}
        className="px-4 pb-2"
      />
    </div>
  )
}

/**
 * ANOTHER DAY'S PLANNED CARDIO SESSION, DRAWN AS A WEIGHT DAY IS (his request 24 Nov 2026, with Thursday's "Squat &
 * Carry" beside it: "I want the cardio day to look similar to this before the day"). The same header (the day, the
 * title, the meta line, the X) and one row in the exercise row's own parts: the tag, the name, the effort where a
 * lift's weight sits, one bar segment per round and the legend. Read-only, like the peek above it; Start is on the
 * day itself (his "Keep it as is", the same night).
 */
export function PlannedActivityPeek({ dayName, focus, planned, onExit, optional }: {
  dayName: string; focus: string; planned: PlannedActivity; onExit: () => void
  /**
   * A REST DAY'S OPTIONAL CARDIO, DRAWN THE SAME WAY (25 Nov 2026, his "Optional cardio days are blank"): Saturday's
   * suggested ride was one grey sentence. It is the same preview, titled as the rest day it is and marked Optional.
   */
  optional?: boolean
}) {
  const row = plannedSessionRow(planned)
  return (
    <div className="rounded-xl bg-card" data-testid="peek-planned-activity">
      <div className="flex items-start justify-between gap-2.5 px-4 pt-3.5 pb-3 border-b">
        <div className="min-w-0">
          <span className="text-[0.65625rem] uppercase tracking-[.2em] text-muted-foreground">{dayName}</span>
          <p className="mt-1.5 text-[1.875rem] font-bold leading-[1.05] tracking-[-.03em]">{optional ? 'Rest day' : focus || row.name}</p>
          <p className="mt-1.5 text-[0.75rem] text-muted-foreground" data-testid="hero-meta">{row.meta}</p>
        </div>
        <Button variant="ghost" size="icon" className="size-7 shrink-0" onClick={onExit} aria-label="Close" data-testid="peek-planned-close">
          <X className="size-3.5" />
        </Button>
      </div>
      <div className="flex flex-col gap-2.5 px-4 py-3">
        <span className="ds-label-compact" data-testid="peek-planned-label-tag">{optional ? `Optional · ${row.label}` : row.label}</span>
        <div className="flex flex-col py-3">
          <span className="flex flex-wrap items-start justify-between gap-x-3 gap-y-1">
            <span className="min-w-[120px] flex-1 text-[0.96875rem] font-semibold leading-[1.3]" data-testid="peek-planned-line">{row.name}</span>
            {row.effort && <span className="ml-auto"><LoadBadgeView badge={{ value: row.effort, unit: '', qualifier: 'effort' }} /></span>}
          </span>
          <SetBar className="mt-2.5" rampTotal={0} rampDone={0} workingTotal={row.segments} workingDone={0} />
          <span className="mt-1.5 flex flex-wrap items-center gap-x-3 gap-y-0.5" data-testid="peek-planned-shape">
            <span className="flex items-center gap-1.5 whitespace-nowrap">
              <Swatch color="var(--working-track-done)" />
              <span className="tabular-mono text-[0.875rem] font-bold text-foreground">{row.dose}</span>
              <span className="text-[0.8125rem] text-text-tertiary">{row.doseWord}</span>
            </span>
            {row.rest && (
              <span className="flex items-center gap-1.5 whitespace-nowrap">
                <Swatch color="var(--working-track-pending)" />
                <span className="tabular-mono text-[0.875rem] font-bold text-foreground">{row.rest}</span>
                <span className="text-[0.8125rem] text-text-tertiary">rest</span>
              </span>
            )}
          </span>
          {/* HOW TO DO IT, when the name carries it ("conversational pace: you can talk in full sentences"): a steady session's protocol
              is the instruction, and the row above shows only the name. Intervals already show it as their shape. */}
          {row.label === 'Cardio' && splitActivity(planned.activity).protocol && (
            <p className="mt-2 text-[0.8125rem] leading-[1.45] text-foreground" data-testid="peek-planned-how">{splitActivity(planned.activity).protocol}</p>
          )}
          {planned.reason && <p className="mt-2.5 text-[0.8125rem] leading-[1.5] text-muted-foreground" data-testid="peek-planned-reason">{planned.reason}</p>}
        </div>
      </div>
    </div>
  )
}
