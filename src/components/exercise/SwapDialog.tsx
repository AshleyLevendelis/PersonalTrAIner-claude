import { useEffect, useRef, useState } from 'react'
import { shortDate } from '@/lib/day-labels'
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription } from '@/components/ui/dialog'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { EditReasonStep, type ReasonAnswer } from './EditReasonStep'
import { isNothingToChangeMessage } from '@/lib/edit-reason'
import { blockSwapLine, machineVersionLine } from '@/lib/coach-voice'
import { ChevronRight, ShieldAlert, Ban } from 'lucide-react'
import { nearCopyNote, screenHardStop } from '@/lib/exercise-add-candidates'
import { getExerciseEntry, searchExercisesToLog, type ExerciseEntry } from '@/lib/exercise-db'
import { ensureNearCopies } from '@/lib/near-copies-loader'
import { getExerciseCompatibilityWarnings } from '@/lib/exercise-plan'
import { getReplacementCandidates, type SwapScope } from '@/lib/mesocycle-edit'
import { OUTSIDE_YOUR_STYLE } from '@/lib/coach-voice'
import type { UserProfile } from '@/lib/types'

// ---------------------------------------------------------------------------
// Shared swap confirm dialog for the today view and the peek (LAYOUT-
// DESIGN.md §4.2) — one dialog, not duplicated per surface. Scope-bearing
// (Just today / Whole block), so it always ends in a confirm per D3's
// mechanical rule (scope beyond the tap = confirm). The legacy program
// stand-in (ExercisePlan.tsx) keeps its own copy of this same flow — kept
// separate deliberately, since that file is deleted whole in P4 rather than
// refactored to share this one.
// ---------------------------------------------------------------------------

export interface SwapTarget {
  /** The PLAN ROW the exercise lives in — the key the swap writes to. */
  dayName: string
  /**
   * The weekday it is SHOWN on, when that is a different word: Monday's
   * session moved to Friday is keyed "Monday" and said "Friday". Absent on an
   * ordinary day, where the two agree.
   */
  sayDay?: string
  exIndex: number
  exerciseName: string
  /**
   * Set only by the program view: the week being BROWSED when the swap was
   * opened, so the edit lands on the week the trainee was looking at.
   * Absent on today's rows and the peek — the caller falls back to the
   * live week.
   */
  weekNumber?: number
}

export function SwapDialog({
  target,
  onClose,
  profile,
  exclusions,
  latestDate,
  softExercisePreferences,
  onConfirm,
  impactFor,
  startsAt,
  dayPatterns,
  onReason,
  onDislike,
  blockEndsOn,
  blockEndsWhy,
  today,
  kit,
}: {
  target: SwapTarget | null
  /** The kit, for good, from "I haven't got the kit" (H34): the saved profile and the one kit controller. */
  kit?: import('./EditReasonStep').EditReasonKit
  onClose: () => void
  profile?: UserProfile
  exclusions: string[]
  /** THE LAST DAY THE SWAP COULD REACH (the block's last day): the from-28-weeks rules bind there (MUST 1). */
  latestDate: string
  /** Soft likes/dislikes — floats liked swaps up, sinks disliked ones. Removes nothing. */
  softExercisePreferences?: { liked: string[]; disliked: string[] }
  onConfirm: (exIndex: number, dayName: string, newExercise: ExerciseEntry, scope: SwapScope) => Promise<void>
  /**
   * What this swap would cost the week, and what the app will even out on
   * other days. Async because a swap recomputes the incoming lift's load
   * before anything can be said about the week it lands in.
   *
   * Asked only once the candidate is chosen, never per row: running a real
   * trial for every replacement in the list would be a dozen plan edits to
   * render a list nobody has decided from yet.
   */
  impactFor?: (candidate: ExerciseEntry) => Promise<{ cost: string | null; balancing: string | null }>
  /** The weight he would start at on this option ("20 kg per hand"), from the swap's own pricing; null where it has none. */
  startsAt?: (candidate: ExerciseEntry) => Promise<string | null>
  /** The patterns of the day's own lifts (dayLiftPatterns): a warm-up is swapped for one that suits the day. */
  dayPatterns?: string[]
  /**
   * WHY FIRST. The four answers a swap can have route to four different
   * things, and two of them are not swaps at all — "it hurts" is the injury
   * path and "I haven't got the kit" rebuilds the week around what they have.
   * Returns a refusal string or null. Unwired, the dialog behaves exactly as
   * it did.
   */
  onReason?: (answer: ReasonAnswer) => Promise<string | null>
  /** "I don't like it" — opens the ban confirm for this exercise. Absent, that answer is an ordinary swap. */
  onDislike?: (exerciseName: string) => void
  /**
   * The first day of the next block, when "Rest of block" ends (runs 3-4,
   * M40b; Ashley 10 Oct 2026, "Keep to the block, say it"). Null on the last
   * block; absent when the caller cannot know.
   */
  blockEndsOn?: string | null
  /** Why it ends then: the next block, or the plan rotating this slot's exercise first (blockSwapEnd). */
  blockEndsWhy?: 'block' | 'rotation'
  today?: string
}) {
  const [asked, setAsked] = useState(false)
  const [reasonBusy, setReasonBusy] = useState(false)
  const [reasonError, setReasonError] = useState<string | null>(null)
  const [pendingSwap, setPendingSwap] = useState<ExerciseEntry | null>(null)
  const [impact, setImpact] = useState<{ cost: string | null; balancing: string | null } | null>(null)
  const [showAllReplacements, setShowAllReplacements] = useState(false)
  const [searchQuery, setSearchQuery] = useState('')
  const [busy, setBusy] = useState(false)

  const reset = () => {
    setAsked(false); setReasonBusy(false); setReasonError(null)
    setPendingSwap(null)
    setImpact(null)
    setShowAllReplacements(false)
    setSearchQuery('')
  }

  const handleClose = () => {
    if (busy) return
    reset()
    onClose()
  }

  const replacements = target && profile
    ? getReplacementCandidates(target.exerciseName, profile, exclusions, softExercisePreferences, dayPatterns)
    : []
  // ONE LIST, MARKED PER ROW — Ashley's ruling, 18 Sep 2026, settling the
  // collision between her 10 Sep rule (a loaded lift is never offered an
  // unloaded replacement above a loaded one) and her own choice an hour
  // earlier to sink off-style options. WEIGHT ALWAYS WINS, so the loaded ones
  // lead whatever their style, and a grouped layout can no longer express the
  // order. The marker moves onto the row instead of heading a group.
  const INITIAL_SHOWN = 4
  const visibleReplacements = showAllReplacements ? replacements : replacements.slice(0, INITIAL_SHOWN)
  const currentEntry = target ? getExerciseEntry(target.exerciseName) : undefined
  // NEAR-COPIES TOO (his ruling 28 Nov 2026, "Yes, with a note"): the search reaches what the logging box reaches, once
  // the near-copy table has arrived (it loads after the app opens), each marked as a version of the plan's own lift.
  const [copiesReady, setCopiesReady] = useState(0)
  useEffect(() => {
    if (!target) return
    let live = true
    void ensureNearCopies().then(() => { if (live) setCopiesReady(n => n + 1) })
    return () => { live = false }
    // ONCE PER OPENING: the target is a new object on every render of the caller, so keying on it re-ran this, whose
    // state update re-rendered the caller, for ever (a render loop, found 28 Nov 2026 reading the add path again).
  }, [!!target])
  const searchResults = target && searchQuery.trim() && copiesReady >= 0
    ? searchExercisesToLog(searchQuery, 20).filter(e =>
        e.name.toLowerCase() !== target.exerciseName.toLowerCase() &&
        !replacements.some(r => r.exercise.name === e.name)
      )
    : []

  // THE WEIGHT ON EACH OPTION IN VIEW, worked out one at a time once the list is open: nine names with no numbers did
  // not say what he would be lifting (22 Dec 2026).
  const [weights, setWeights] = useState<Record<string, string | null>>({})
  const targetKey = target ? `${target.weekNumber ?? ''}|${target.dayName}|${target.exIndex}|${target.exerciseName}` : ''
  useEffect(() => { setWeights({}) }, [targetKey])
  const askWeightsFor = !target || (onReason && !asked) ? [] : pendingSwap ? [pendingSwap] : searchQuery.trim() ? searchResults : visibleReplacements.map(r => r.exercise)
  const askKey = askWeightsFor.map(e => e.name).join('|')
  const latestStartsAt = useRef(startsAt)
  latestStartsAt.current = startsAt
  useEffect(() => {
    if (!askKey) return
    let live = true
    void (async () => {
      for (const e of askWeightsFor) {
        if (!live) return
        if (weights[e.name] !== undefined) continue
        const w = await latestStartsAt.current?.(e).catch(() => null) ?? null
        if (!live) return
        setWeights(prev => ({ ...prev, [e.name]: w }))
      }
    })()
    return () => { live = false }
    // Keyed on the names in view; a weight already known is not asked for again.
  }, [askKey, targetKey])
  const startLine = (name: string) => weights[name]
    ? <span className="mt-0.5 block text-[0.8125rem] text-foreground" data-testid="swap-starts-at">Start at <span className="tabular-mono font-semibold">{weights[name]}</span></span>
    : null

  // THE TRIAL, ONCE A CANDIDATE IS CHOSEN. Cancelled on unmount and on a
  // change of candidate, so a slow trial for a swap the person backed out of
  // can never land its sentence on a different one.
  useEffect(() => {
    if (!pendingSwap || !impactFor) { setImpact(null); return }
    let cancelled = false
    setImpact(null)
    void impactFor(pendingSwap)
      .then(r => { if (!cancelled) setImpact(r) })
      // A trial that throws says nothing rather than guessing. The swap
      // itself is unaffected — this is a sentence, not a gate.
      .catch(() => { if (!cancelled) setImpact(null) })
    return () => { cancelled = true }
  }, [pendingSwap, impactFor])

  const applyScope = async (scope: SwapScope) => {
    if (!target || !pendingSwap) return
    setBusy(true)
    try {
      await onConfirm(target.exIndex, target.dayName, pendingSwap, scope)
    } finally {
      setBusy(false)
      reset()
      onClose()
    }
  }

  const askingWhy = !!onReason && !asked && !pendingSwap

  const answerReason = async (a: ReasonAnswer) => {
    // Busy and don't-like-it are still swaps — the answer only says which
    // scope the person is really after, and the list below is the same list.
    // "I DON'T LIKE IT" IS A BAN, NOT A SWAP (M27, 9 Oct 2026). The design's
    // route table has said so since 15 Sep ("keep it out from now on") and
    // this threw the answer away: busy and don't-like-it both just revealed
    // the same list and then asked "Today only / Rest of block". It now hands
    // the exercise to the same confirm the ⋮ menu's ban opens, which says
    // what will replace it and can be undone. Unwired, it stays a swap.
    if (a.type === 'reason' && a.reason === 'dislike' && onDislike && target) {
      const name = target.exerciseName
      handleClose()
      onDislike(name)
      return
    }
    if (a.type === 'reason') { setAsked(true); return }
    setReasonBusy(true); setReasonError(null)
    const refusal = await onReason?.(a) ?? null
    setReasonBusy(false)
    if (refusal) { setReasonError(refusal); return }
    handleClose()
  }

  return (
    <Dialog open={!!target} onOpenChange={(open) => { if (!open) handleClose() }}>
      <DialogContent data-testid="swap-dialog">
        <DialogHeader>
          <DialogTitle className="pr-6 text-left">
            {pendingSwap ? 'Apply this swap' : `Swap ${target?.exerciseName}${askingWhy ? '?' : ''}`}
          </DialogTitle>
          <DialogDescription className="text-left">
            {pendingSwap ? (
              <>Swap <span className="font-semibold text-foreground">{target?.exerciseName}</span> for <span className="font-semibold text-foreground">{pendingSwap.name}</span>{startLine(pendingSwap.name)}</>
            ) : askingWhy ? (
              // NOT "constraint-checked replacements" WHILE STILL ASKING WHY.
              // Two of the four answers never reach a replacement list at all,
              // so promising one above the question is the app describing
              // something it may not be about to do.
              <>{target?.sayDay ?? target?.dayName}</>
            ) : (
              <>These fit your kit, your injuries and your level.</>
            )}
          </DialogDescription>
        </DialogHeader>

        {askingWhy ? (
          <>
            <EditReasonStep
              kind="swap"
              exerciseName={target?.exerciseName ?? 'it'}
              busy={reasonBusy}
              onAnswer={answerReason}
              onSkip={() => { setReasonError(null); setAsked(true) }}
              // A REFUSAL BELONGS TO THE STEP THAT PRODUCED IT (M8). "Back" is
              // the child's own state, so the red line from the kit step sat
              // under the reasons, and under whatever was tapped next.
              onStepChange={() => setReasonError(null)}
              currentEquipment={profile?.equipment_access}
              kit={kit}
            />
            {/* "NOTHING TO CHANGE" IS NOT AN ERROR. onReason hands back one
                string for both a failure and a deliberate no-op, and drawing
                both red told someone whose plan was already fine that
                something had gone wrong. edit-reason.ts knows which is which. */}
            {reasonError && (isNothingToChangeMessage(reasonError)
              ? <p className="text-xs text-muted-foreground" data-testid="swap-reason-note">{reasonError}</p>
              : <p className="text-xs text-destructive" data-testid="swap-reason-error">{reasonError}</p>)}
          </>
        ) : (<>
        {/* A SEARCH TAKES THE LIST'S PLACE: under four options its results opened below the edge of the sheet. */}
        {!pendingSwap && !searchQuery.trim() && (
          replacements.length === 0 ? (
            <p className="text-sm text-muted-foreground py-4 text-center">
              No alternative exercises fit your equipment, injuries and skill level for this movement pattern. Search below to pick from all exercises instead.
            </p>
          ) : (
            <>
            {/* A SHORT LIST EXPLAINS ITSELF, AND IT HAS TO DO SO WHERE SHE CAN
                SEE IT. The empty case has said why since it was written; one or
                two options said nothing, so the screen looked like a complete
                answer. Ashley met that on 8 Sep 2026 — one suggestion above a
                search box that turned up three more perfectly good ones the
                moment she typed.

                MOVED ABOVE THE LIST, 17 Sep 2026, and the move is the fix. The
                sentence existed and was correct; it sat INSIDE the list's own
                `max-h-80 overflow-y-auto` box, below three option cards, so it
                was only readable by scrolling past the very options it was
                meant to frame. Ashley hit exactly that in a gym: offered three
                unloaded leg curls while standing next to a machine, with no
                visible hint that her training style was the filter. A true
                sentence rendered where nobody reads it is not a sentence the
                app has said. Above the list it also reads in the right order —
                what this list is, then the list. */}
            {/* STYLE IS NO LONGER ONE OF THE FILTERS, and this sentence used
                to say it was. Since 18 Sep 2026 an off-style option is shown
                below rather than removed, so naming style here would tell her
                something was excluded for a reason that no longer excludes
                anything — while the group heading two blocks down shows the
                very options it claimed were missing. */}
            {replacements.length < INITIAL_SHOWN && (
              <p className="text-xs text-muted-foreground px-1 pb-1" data-testid="swap-short-list-reason">
                {replacements.length === 1 ? "That's the only alternative" : `Only ${replacements.length} alternatives`} that fit your
                equipment, injuries and skill level for this movement. Search below for any other exercise.
              </p>
            )}
            <div className="space-y-2">
              {visibleReplacements.map(({ exercise, note, offStyle }) => {
                // THE SUGGESTED LIST MEETS THE SAME STOP AS THE SEARCH (the review, 28 Nov 2026, SHOULD 8): greyed with
                // the reason, never pickable, whatever produced the list.
                const stop = profile ? screenHardStop(exercise, profile, exclusions, latestDate) : null
                return (
                <button
                  key={exercise.name}
                  data-testid="swap-option"
                  data-hard-stop={stop ? '' : undefined}
                  disabled={!!stop}
                  className="w-full text-left rounded-md border p-3 hover:bg-accent hover:border-primary/30 transition-colors disabled:opacity-60 disabled:hover:bg-transparent"
                  onClick={() => setPendingSwap(exercise)}
                >
                  <div className="flex items-center justify-between gap-2">
                    <div className="min-w-0">
                      <p className="font-medium text-sm">{exercise.name}</p>
                      {startLine(exercise.name)}
                        {/* THE MARKER, ON THE ROW. Ashley's ruling, 18 Sep
                            2026: show the options her style used to hide, and
                            since weight outranks style in the ordering, they
                            can land anywhere in the list — so the row has to
                            carry its own label rather than sit under a
                            heading. Outline, not a colour: nothing is wrong
                            with the option and nothing is being warned about.
                            The words come from the phrasebook with every other
                            sentence the app writes. */}
                        {offStyle && (
                          <Badge variant="outline" className="mt-1 text-xs font-normal text-muted-foreground" data-testid="swap-off-style-mark">
                            {OUTSIDE_YOUR_STYLE}
                          </Badge>
                        )}
                      {stop ? (
                        <p className="text-xs text-muted-foreground mt-1" data-testid="hard-stop-line">{stop}</p>
                      ) : note && (
                        <p className="mt-1 text-xs text-muted-foreground" data-testid="swap-reason">{note}</p>
                      )}
                    </div>
                    {!stop && <ChevronRight className="size-4 shrink-0 text-muted-foreground" aria-hidden />}
                  </div>
                </button>
                )
              })}
              {!showAllReplacements && replacements.length > INITIAL_SHOWN && (
                <Button variant="ghost" size="sm" className="h-11 w-full text-xs" onClick={() => setShowAllReplacements(true)}>
                  Show {replacements.length - INITIAL_SHOWN} more
                </Button>
              )}
            </div>
            </>
          )
        )}

        {!pendingSwap && (
          <div className="space-y-2 pt-1">
            <label className={`block text-xs ${searchQuery.trim() ? '' : 'border-t pt-3'} font-medium text-muted-foreground`} htmlFor="swap-search">Search all exercises</label>
            <Input
              id="swap-search"
              placeholder="e.g. Smith Machine Squat"
              value={searchQuery}
              onChange={e => setSearchQuery(e.target.value)}
              className="h-11 text-sm"
            />
            {searchQuery.trim() && (
              searchResults.length === 0 ? (
                <p className="text-xs text-muted-foreground py-2 text-center">No matching exercise found.</p>
              ) : (
                <div className="space-y-2">
                  {searchResults.map(exercise => {
                    const warnings = profile ? getExerciseCompatibilityWarnings(exercise, profile, exclusions) : []
                    // A HARD STOP IS SHOWN, NEVER PICKABLE (his ruling 28 Nov 2026, "Stop it on the screen too").
                    const stop = profile ? screenHardStop(exercise, profile, exclusions, latestDate) : null
                    return (
                      <button
                        key={exercise.name}
                        data-swap-candidate={exercise.name}
                        data-hard-stop={stop ? '' : undefined}
                        disabled={!!stop}
                        aria-disabled={!!stop}
                        className="w-full text-left rounded-md border p-3 hover:bg-accent hover:border-primary/30 transition-colors disabled:cursor-not-allowed disabled:opacity-60 disabled:hover:bg-transparent disabled:hover:border-border"
                        onClick={() => setPendingSwap(exercise)}
                      >
                        <div className="flex items-start justify-between gap-2">
                          <div className="min-w-0 space-y-1">
                            <p className="font-medium text-sm">{exercise.name}</p>
                            {!stop && startLine(exercise.name)}
                            {/* THE NOTE THE RANKED LIST HAS AND THIS ONE DID NOT.
                                Searching the catalogue told you strictly less
                                than browsing it: no coaching sentence at all, on the surface where
                                you are least likely to know the movement. */}
                            {exercise.coach_note_swap && (
                              <p className="text-xs leading-[1.45] text-muted-foreground">{exercise.coach_note_swap}</p>
                            )}
                            {machineVersionLine(exercise) && (
                              <p data-testid="swap-version-of" className="text-xs leading-[1.45] text-muted-foreground">{machineVersionLine(exercise)}</p>
                            )}
                            {nearCopyNote(exercise) && (
                              <p data-testid="near-copy-note" className="text-xs leading-[1.45] text-muted-foreground">{nearCopyNote(exercise)}</p>
                            )}
                            {stop ? (
                              <p className="text-xs text-muted-foreground mt-1 flex items-start gap-1" data-testid="hard-stop-line">
                                <Ban className="size-3 mt-0.5 shrink-0" />
                                <span>{stop}</span>
                              </p>
                            ) : warnings.map((w, i) => (
                              <p key={i} className="text-xs text-[color:var(--role-warn-text)] mt-1 flex items-start gap-1">
                                <ShieldAlert className="size-3 mt-0.5 shrink-0" />
                                <span>{w}</span>
                              </p>
                            ))}
                          </div>
                          {!stop && <ChevronRight className="size-4 shrink-0 text-muted-foreground" aria-hidden />}
                        </div>
                      </button>
                    )
                  })}
                </div>
              )
            )}
          </div>
        )}

        {pendingSwap && (
          <div className="space-y-2 py-1">
            {nearCopyNote(pendingSwap) && <p className="text-xs text-muted-foreground" data-testid="near-copy-card-note">{nearCopyNote(pendingSwap)}</p>}
            {profile && getExerciseCompatibilityWarnings(pendingSwap, profile, exclusions).map((w, i) => (
              <p key={i} className="text-xs text-[color:var(--role-warn-text)] flex items-start gap-1.5 rounded-lg bg-[color:var(--role-warn-bg)] p-2">
                <ShieldAlert className="size-3.5 mt-0.5 shrink-0" />
                <span>{w}</span>
              </p>
            ))}
            {/* WHAT IT COSTS, AND WHAT THE APP WILL DO ABOUT IT — the same two
                sentences the removal sheet shows, from the same helper, so the
                two paths cannot describe one week differently. Added 13 Sep
                2026: until then a swap said nothing at all about the week it
                landed in, and re-ran none of the passes that keep it sane. */}
            {impact?.cost && <p className="text-xs text-[color:var(--role-warn-text)]" data-testid="swap-balance-cost">{impact.cost}</p>}
            <button
              className="w-full text-left rounded-md border p-3 hover:bg-accent hover:border-primary/30 transition-colors disabled:opacity-50"
              disabled={busy}
              onClick={() => applyScope('today')}
            >
              <p className="font-medium text-sm">Just today</p>
              <p className="text-xs text-muted-foreground mt-0.5">
                Only this session changes. Next time this day comes around it reverts, and your original lift's progression keeps going from its last logged session.
              </p>
            </button>
            <button
              className="w-full text-left rounded-md border p-3 hover:bg-accent hover:border-primary/30 transition-colors disabled:opacity-50"
              disabled={busy}
              onClick={() => applyScope('permanent')}
            >
              <p className="font-medium text-sm">Whole block</p>
              <p className="text-xs text-muted-foreground mt-0.5" data-testid="swap-block-until">
                {blockEndsOn !== undefined ? blockSwapLine(blockEndsOn ? shortDate(blockEndsOn, today) : null, blockEndsWhy) : 'Swaps it for the rest of this training block; later blocks re-plan from your base program.'}
                {currentEntry?.mechanics_tier === 'tier1_compound'
                  ? ' Main lift — this resets to a conservative starting weight so you can find it fresh, rather than inheriting a number that belonged to a different movement.'
                  : ' Loads recompute for the new movement right away.'}
              </p>
              {/* The evening-out is the whole block's alone (gym dry run, 28 Nov 2026): a just-today swap moves no
                  other day, so the sentence sits under the choice that does it. */}
              {impact?.balancing && <p className="text-xs text-muted-foreground mt-1" data-testid="swap-balancing">{impact.balancing}</p>}
            </button>
            {/* FOR GOOD IS A DIFFERENT THING, offered beside it (her 10 Oct ruling):
                a block swap ends when the next block changes exercises; a ban does not. */}
            {onDislike && target && (
              <button
                type="button"
                className="hit-slop-44 w-full text-center text-xs font-semibold text-primary-text"
                data-testid="swap-never-again"
                disabled={busy}
                onClick={() => { const name = target.exerciseName; handleClose(); onDislike(name) }}
              >
                Never give me {target.exerciseName} again
              </button>
            )}
            <Button variant="ghost" size="sm" className="h-11" disabled={busy} onClick={() => setPendingSwap(null)}>
              {busy ? (
                <span className="inline-flex items-center gap-2">
                  <span className="size-3 border-2 border-current border-t-transparent rounded-full animate-spin" />
                  Applying...
                </span>
              ) : 'Back'}
            </Button>
          </div>
        )}
        </>)}
      </DialogContent>
    </Dialog>
  )
}
