import type { RecommendedCardio } from '@/lib/types'
import { PlannedCardioRow } from './CardioSetRow'
import { PlannedSessionStart, usePlannedTimerBusy } from './PlannedRoundsStart'
import { isSeparateSession } from '@/lib/session-duration'
import { useState } from 'react'
import { COOL_DOWN_WHY, type CoolDown } from '@/lib/cool-down'

// ---------------------------------------------------------------------------
// The PRESCRIBED cardio entry point (LAYOUT-DESIGN.md §1.7 F) — activity,
// duration and effort prefilled from the plan, one tap on the ✓ to log it.
// Distinct from AddUnplannedWork (§1.7 G), which is for anything NOT
// prescribed. Writes through the optimistic cardio-log-store wrapper (§7.6
// #5), never the old direct insertCardioLog network call.
//
// LOGGED LIKE A LIFTING SET since 24 Sep 2026 — Ashley's ruling, from three
// options, that every cardio log in the app should look like a set row. This
// was an amber strip with an outline "Log" button and a "Logged" that forgot
// itself on every tab change; the row, the read-back and the refusal all live
// in CardioSetRow now, shared with the rest day and unplanned work, so the
// three cannot drift apart again.
//
// THE PROTOCOL IS NOT AN AFTERTHOUGHT — Ashley, 14 Sep 2026: "the finisher
// title is truncated (Finisher · 11m Rowing Intervals — 6 rounds...), making
// it impossible to see the full description, round breakdown, or work/rest
// durations." The row still splits the plan's string at the dash and gives
// the rounds their own line; see splitActivity.
// ---------------------------------------------------------------------------

/**
 * What a same-day session that is NOT part of the lifting is called. The
 * engine makes the goal's cardio its own session for somebody on a strict
 * 30-45 minute window ("Scheduled as a separate session to preserve your
 * strict lifting window") — and until 9 Oct 2026 the screen then drew it under
 * "Finish" as that session's "Finisher", so 22 minutes of lifting read as 22
 * plus a 30-minute finisher against a stated 40.
 *
 * THE WORDS ARE ASHLEY'S TO CHANGE — decided unprompted, reversible here.
 */
export const SEPARATE_SESSION_LABEL = 'Separate session'
export const SEPARATE_SESSION_HEADING = 'Also today'
export const SEPARATE_SESSION_NOTE = 'Not part of your lifting time. Do it any time today.'
const SEPARATE_OPTIONAL_NOTE = 'Extra, if you have the time today. Skipping it misses nothing.'

/** `label` leads the row. "Finisher" unless the caller knows better — the
 *  mobility close-out on a day that already had its cardio says "Optional",
 *  because that is what it is, and a second row headed "Finisher" would read
 *  as a second thing the session requires. And a session the plan has set
 *  apart from the lifting is never a "Finisher" at all: FinishSection below
 *  decides, so no caller can get it wrong. */
export function FinisherRow({ cardio, onLogged, label = 'Finisher', testid, withTimer = false }: { cardio: RecommendedCardio; onLogged?: () => void; label?: string; testid?: string; withTimer?: boolean }) {
  // THE CONDITIONING AFTER LIFTING STARTS A TIMER TOO (his ruling 24 Nov 2026, "A"): rounds on the round timer, minutes
  // on a countdown, one effort tap at the end, as a planned cardio day. Not the optional mobility close-out.
  const busy = usePlannedTimerBusy(withTimer ? cardio : null)
  return (
    <PlannedCardioRow
      prescription={cardio}
      label={label}
      timer={withTimer ? <PlannedSessionStart planned={cardio} /> : undefined}
      hideEntry={busy}
      onLogged={onLogged}
      testid={testid ?? (label === 'Finisher' ? 'finisher-row' : `finisher-row-${label.toLowerCase()}`)}
    />
  )
}

/**
 * Everything that comes after the lifting, said as what it is:
 *   - "Finish": a finisher that is part of the session, and the optional
 *     mobility close-out;
 *   - "Also today": a session the plan has set apart from the lifting.
 * One component so the Exercise tab cannot head a separate walk "Finish".
 */
export function FinishSection({ cardio, mobilityFiller, coolDown }: { cardio?: RecommendedCardio | null; mobilityFiller?: RecommendedCardio | null; coolDown?: CoolDown | null }) {
  const separate = cardio && isSeparateSession(cardio) ? cardio : null
  const finisher = cardio && !separate ? cardio : null
  if (!cardio && !mobilityFiller && !coolDown) return null
  return (
    <>
      {(finisher || mobilityFiller || coolDown) && (
        <>
          <p className="ds-label-compact" data-testid="finish-heading">Finish</p>
          {/* A filler the engine added to use spare time is counted as
              "optional" in the day's length, so its row says the same word. */}
          {finisher && <FinisherRow cardio={finisher} label={finisher.is_filler ? 'Optional' : 'Finisher'} testid="finisher-row" withTimer={!finisher.is_filler} />}
          {/* The optional mobility close-out on a day that already had its
              cardio and still ran short — applyDurationFiller. Its own row,
              after the cardio, because that is the order to do them in. */}
          {mobilityFiller && <FinisherRow cardio={mobilityFiller} label="Optional" />}
          {/* THE COOL-DOWN, LAST (11 Dec 2026, cool-down.ts): open for a beginner and from 60, one tap for anyone else. */}
          {coolDown && <CoolDownRow coolDown={coolDown} />}
        </>
      )}
      {separate && (
        <>
          <p className="ds-label-compact" data-testid="separate-heading">{SEPARATE_SESSION_HEADING}</p>
          <FinisherRow cardio={separate} label={separate.is_filler ? 'Optional' : SEPARATE_SESSION_LABEL} testid="separate-session-row" withTimer />
          <p className="text-xs text-muted-foreground" data-testid="separate-note">{separate.is_filler ? SEPARATE_OPTIONAL_NOTE : SEPARATE_SESSION_NOTE}</p>
        </>
      )}
    </>
  )
}

/** The cool-down's row: its length, one tap to open, then each item with its dose and the one honest line. */
function CoolDownRow({ coolDown }: { coolDown: CoolDown }) {
  const [open, setOpen] = useState(coolDown.openByDefault)
  const minutes = Math.max(1, Math.round(coolDown.totalSeconds / 60))
  return (
    <div className="rounded-2xl border border-border/60 bg-card/60 px-4 py-3" data-testid="cool-down">
      <button
        type="button"
        className="flex min-h-[44px] w-full items-center justify-between gap-3 text-left"
        aria-expanded={open}
        data-testid="cool-down-toggle"
        onClick={() => setOpen(o => !o)}
      >
        <span className="text-[0.875rem] font-semibold">Cool-down · {minutes} min</span>
        <span className="text-xs text-muted-foreground">{open ? 'Hide' : 'Optional · Show'}</span>
      </button>
      {open && (
        <div data-testid="cool-down-items">
          <ul className="mt-1 space-y-1.5">
            {coolDown.items.map(item => (
              <li key={item.name} className="text-[0.8125rem]">
                <span className="font-medium">{item.name}</span>
                <span className="text-muted-foreground"> · {item.prescription}</span>
              </li>
            ))}
          </ul>
          <p className="mt-2 text-xs text-muted-foreground" data-testid="cool-down-why">{COOL_DOWN_WHY}</p>
        </div>
      )}
    </div>
  )
}
