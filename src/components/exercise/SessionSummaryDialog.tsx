// ---------------------------------------------------------------------------
// The end-of-session moment (Part 1: explicit start/finish). The progression
// payoff — what next session will prescribe and why — is the centerpiece,
// not a footnote: it renders largest and first below the stat row, using
// each DoubleProgressionRecommendation's own `note` verbatim (already reads
// like "Hit 8 reps on every set last time — up to 62.5kg next time").
// ---------------------------------------------------------------------------

import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { Trophy } from 'lucide-react'
import type { SessionSummary } from '@/lib/session-derive'
import { readingFor, type SessionPRHit } from '@/lib/pr-engine'
import { bestFor } from '@/lib/hold-best'
import { BEST_SET_QUALIFIER, noSetsButCardio, extraSetsNote } from '@/lib/coach-voice'
import type { DoubleProgressionRecommendation } from '@/lib/progression-engine'
import { useEffect, useState } from 'react'
import { readSessionCalories, subscribeSessionCalories } from '@/lib/session-calories'
import { readCardioLogsForDate, subscribeCardioLogStore } from '@/lib/cardio-log-store'
import { cardioLine } from '@/lib/cardio-lines'
import { recordSessionEffort, readSessionEffort, effortWord, EFFORT_MIN, EFFORT_MAX } from '@/lib/session-feel'

export interface SessionSummaryData {
  summary: SessionSummary
  prs: SessionPRHit[]
  /**
   * Narrowed to what this dialog actually renders — a note and whether it
   * went up — so an ADDED-load progression (a belt, not a bar) can share the
   * line without this component having to know which kind it is. It never
   * shows the number itself, only the sentence, and both engines write their
   * own units into that sentence.
   */
  progressions: (readonly [string, { note: string; didProgress: boolean } | null])[]
  /**
   * The cardio logged today, one line each — "Brisk walk · 30 min · Easy".
   *
   * H21, 9 Oct 2026: the tester ticked the planned finisher, the row confirmed
   * it with Undo, and this card — built from set logs alone — did not mention
   * it. ITS OWN LINES, NOT FOLDED INTO THE TILES: Duration, Volume and Sets
   * are the lifting's. (Decided unprompted, reversible — BACKLOG, 9 Oct.)
   */
  cardio?: string[]
}

export function SessionSummaryDialog({
  open,
  onOpenChange,
  data,
  nothingLogged = false,
  serverCloseFailed = false,
  savedCardio = [],
  effortFor,
}: {
  open: boolean
  onOpenChange: (open: boolean) => void
  data: SessionSummaryData | null
  /** Finish was tapped with no working set logged — the day was left open (useActiveSession.finishSession). */
  nothingLogged?: boolean
  /** The sets are saved but the session's completed stamp didn't reach the server. The app retries; this stops the dialog claiming it already worked. */
  serverCloseFailed?: boolean
  /** With `nothingLogged`: the cardio that WAS logged today, by name — so the card does not say "Nothing logged" over a walk it has saved. */
  savedCardio?: string[]
  /** Whose session and which day, for the 1-10 effort row (his ruling 18 Nov 2026, "Build the 1–10"). */
  effortFor?: { profileId: string; date: string }
}) {
  // The watch's calories for this session (his request 27 Nov 2026), read when the card opens and again when they land.
  const [calories, setCalories] = useState<number | null>(null)
  const who = effortFor?.profileId, day = effortFor?.date
  useEffect(() => {
    if (!open || !who || !day) return
    let live = true
    const load = () => { void readSessionCalories(who, day).then(k => { if (live) setCalories(k) }) }
    load()
    const off = subscribeSessionCalories(load)
    return () => { live = false; off() }
  }, [open, who, day])
  // THE DAY'S CARDIO AS IT STANDS (his report 27 Nov 2026: a second walk "doesn't get added"): the card's list was
  // saved at Finish, so a walk logged after it never appeared. Read again when the card opens and when a log lands.
  const [liveCardio, setLiveCardio] = useState<string[] | null>(null)
  useEffect(() => {
    if (!open || !who || !day) return
    let live = true
    const load = () => { void readCardioLogsForDate(who, day).then(r => { if (live) setLiveCardio(r.rows.map(cardioLine)) }).catch(() => {}) }
    load()
    const off = subscribeCardioLogStore(load)
    return () => { live = false; off() }
  }, [open, who, day])
  const cardioLines = liveCardio ?? data?.cardio ?? []
  const progressionLines = (data?.progressions ?? []).filter((entry): entry is readonly [string, { note: string; didProgress: boolean }] => entry[1] != null)

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-sm max-h-[85vh]">
        <DialogHeader>
          <DialogTitle>{nothingLogged ? (savedCardio.length > 0 ? 'No sets logged' : 'Nothing logged') : serverCloseFailed ? 'Session saved' : 'Session complete'}</DialogTitle>
        </DialogHeader>
        {serverCloseFailed && !nothingLogged && (
          // "Complete" is a claim about the record, and the record did not
          // take it. The sets are genuinely safe — they have their own offline
          // queue — so this says what IS true and what is still pending,
          // rather than either a false tick or an alarm about lost work.
          <p className="text-sm leading-[1.5] text-muted-foreground">
            Your sets are saved. Finishing the session hasn&apos;t synced yet — the app will
            keep trying, so there&apos;s nothing you need to do.
          </p>
        )}
        {nothingLogged && savedCardio.length > 0 && (
          <p className="text-sm leading-[1.5]" data-testid="summary-saved-cardio">{noSetsButCardio(savedCardio)}</p>
        )}
        {nothingLogged && (
          <p className="text-sm leading-[1.5] text-muted-foreground">
            No sets were logged, so this didn't count as a session and the day stays open.
            Log at least one set and tap Finish again once you've trained.
          </p>
        )}
        {data && (
          <div className="space-y-5">
            <div className="grid grid-cols-3 gap-2 text-center">
              <div className="rounded-lg bg-[color:var(--surface-deep)] p-2.5">
                <p className="tabular-mono text-lg font-bold">{data.summary.durationMinutes}<span className="text-xs font-normal text-muted-foreground">m</span></p>
                <p className="ds-label-compact mt-0.5">Training time</p>
              </div>
              <div className="rounded-lg bg-[color:var(--surface-deep)] p-2.5">
                {/* NO "0kg" FOR A BODYWEIGHT SESSION (QA walk, 10 Nov 2026): volume is the load moved, and a session with
                    no load moved has none to show, which a zero beside "kg" reads as a measurement of. */}
                <p className="tabular-mono text-lg font-bold" data-testid="summary-volume">
                  {data.summary.totalVolumeKg > 0
                    ? <>{Math.round(data.summary.totalVolumeKg).toLocaleString()}<span className="text-xs font-normal text-muted-foreground">kg</span></>
                    : <span className="text-sm font-semibold">Bodyweight</span>}
                </p>
                <p className="ds-label-compact mt-0.5">Volume</p>
              </div>
              <div className="rounded-lg bg-[color:var(--surface-deep)] p-2.5">
                {/* PLANNED over planned, and anything beyond the plan BESIDE it
                    (L29): "7/9" used to count an added exercise in the 7 and
                    not in the 9. The words come from the phrasebook. */}
                <p className="tabular-mono text-lg font-bold" data-testid="summary-sets">{data.summary.setsCompleted}<span className="text-xs font-normal text-muted-foreground">/{data.summary.setsPrescribed}</span></p>
                <p className="ds-label-compact mt-0.5" data-testid="summary-sets-label">Planned sets</p>
                {data.summary.extraSets > 0 && (
                  <p className="mt-0.5 text-[0.6875rem] text-muted-foreground" data-testid="summary-sets-extra">{extraSetsNote(data.summary.extraSets)}</p>
                )}
              </div>
            </div>

            {/* CALORIES FROM THE WATCH (his request 27 Nov 2026): for information, never a food target change. */}
            {calories != null && (
              <p className="text-[0.75rem] text-muted-foreground" data-testid="summary-calories">
                Calories <span className="tabular-mono font-semibold text-foreground">{calories.toLocaleString()}</span> · from your watch
              </p>
            )}

            {/* A WARM-UP MOVE LEFT UNDONE IS NAMED (his report 27 Nov 2026): the fraction counts working sets only, so a
                full one beside an untouched warm-up move read as everything done. "Not logged", never "skipped". */}
            {(data.summary.prepNotLogged?.length ?? 0) > 0 && (
              <p className="text-[0.75rem] text-muted-foreground" data-testid="summary-prep-not-logged">
                Not logged: {data.summary.prepNotLogged!.join(', ')} (warm-up {data.summary.prepNotLogged!.length === 1 ? 'move' : 'moves'})
              </p>
            )}

            {effortFor && open && <EffortRow profileId={effortFor.profileId} date={effortFor.date} />}

            {cardioLines.length > 0 && (
              <div className="space-y-1.5" data-testid="summary-cardio">
                <p className="ds-label-compact">Cardio</p>
                {cardioLines.map((line, i) => <p key={i} className="text-sm">{line}</p>)}
              </div>
            )}

            {data.prs.length > 0 && (
              <div className="space-y-1.5" data-testid="summary-prs">
                <p className="ds-label-compact">New PRs</p>
                {data.prs.map(pr => (
                  <p key={pr.exerciseName} className="flex items-center gap-1.5 text-sm">
                    <Trophy className="size-3.5 text-primary-text glow-mint shrink-0" />
                    <span className="font-medium">{pr.exerciseName}</span>
                    {/* `{pr.result.newWeight}kg` stood here, which printed
                        "0kg" for a bodyweight best and would have printed
                        "12kg" the moment reps records existed. The unit comes
                        from the phrasebook with the number now.
                        AND THE type === 'e1rm' CASE, 17 Sep 2026: that is a
                        best the ESTIMATE found — you lifted LESS weight for
                        more reps — so printing newWeight on its own told
                        someone whose best is 100kg that their new best was
                        95kg. The whole set goes on the row instead. */}
                    <span className="tabular-mono text-primary-text glow-mint">
                      {bestFor(pr.exerciseName, readingFor(pr.result))}
                    </span>
                    {pr.result.type === 'e1rm' && (
                      <span className="text-xs text-muted-foreground">· {BEST_SET_QUALIFIER}</span>
                    )}
                  </p>
                ))}
              </div>
            )}

            {progressionLines.length > 0 && (
              <div className="space-y-2 rounded-xl bg-[color:var(--surface-deep)] p-3.5">
                <p className="ds-label-compact text-primary-text glow-mint">Next session</p>
                <div className="space-y-2.5">
                  {progressionLines.map(([name, rec]) => (
                    <div key={name}>
                      <p className="text-[0.9375rem] font-semibold leading-tight">{name}</p>
                      <p className={`text-sm mt-0.5 ${rec.didProgress ? 'text-primary-text glow-mint' : 'text-muted-foreground'}`}>{rec.note}</p>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>
        )}
      </DialogContent>
    </Dialog>
  )
}

const SCORES = Array.from({ length: EFFORT_MAX - EFFORT_MIN + 1 }, (_, i) => EFFORT_MIN + i)

/**
 * HOW HARD WAS IT, 1 TO 10: one tap, saved at once, optional. Two rows of five so every number keeps a 44px target on
 * a phone. The words under it name the band; once he taps, the line says his number, its word and whether it saved.
 */
function EffortRow({ profileId, date }: { profileId: string; date: string }) {
  const [score, setScore] = useState<number | null>(null)
  const [state, setState] = useState<'idle' | 'saving' | 'saved' | 'failed'>('idle')
  useEffect(() => {
    let live = true
    readSessionEffort(profileId, date).then(n => { if (live && n != null) { setScore(n); setState('saved') } })
    return () => { live = false }
  }, [profileId, date])
  const pick = async (n: number) => {
    setScore(n)
    setState('saving')
    setState((await recordSessionEffort(profileId, date, n)) ? 'saved' : 'failed')
  }
  return (
    <div className="space-y-2" data-testid="summary-effort">
      <p className="ds-label-compact">How hard was it?</p>
      <div className="grid grid-cols-5 gap-1.5" role="radiogroup" aria-label="How hard was the session, 1 to 10">
        {SCORES.map(n => (
          <button
            key={n}
            type="button"
            role="radio"
            aria-checked={score === n}
            aria-label={`${n} of 10, ${effortWord(n)}`}
            data-testid={`effort-${n}`}
            disabled={state === 'saving'}
            onClick={() => pick(n)}
            className={`tabular-mono min-h-11 rounded-lg text-base font-semibold ${score === n ? 'bg-primary text-primary-foreground' : 'bg-[color:var(--surface-deep)] text-foreground'}`}
          >
            {n}
          </button>
        ))}
      </div>
      <p className="text-xs text-muted-foreground" data-testid="effort-line" aria-live="polite">
        {state === 'failed'
          ? "Couldn't save that. Check your connection and tap a number again."
          : score != null
            ? `${score} · ${effortWord(score)}${state === 'saved' ? ' · saved' : ''}`
            : '1-3 Easy · 4-6 Moderate · 7-8 Hard · 9-10 All-out'}
      </p>
    </div>
  )
}
