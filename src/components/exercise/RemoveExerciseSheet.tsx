// ---------------------------------------------------------------------------
// TAKING ONE EXERCISE OUT — and Ashley's ruling about the gap it leaves.
//
// Asked, 11 Sep 2026, what should happen when an exercise is removed: (A)
// shorten the session and be honest about the time; (B) fill the gap
// automatically with the best alternative; (C) ask each time. She chose (C),
// over my recommendation of (A). So removing is never one tap that silently
// decides: it is one entry point with two outcomes, stated plainly. A useful
// side effect is that swapping — which people did not always realise was
// there — becomes discoverable from the act of wanting something gone.
//
// The scope words are SwapDialog's and the coach's, to the letter ("Just today" /
// "Whole block", her "Match the coach", 31 Oct 2026), because a second vocabulary for the same idea is how two screens
// come to mean different things.
// ---------------------------------------------------------------------------
import { useState } from 'react'
import { EditReasonStep, type ReasonAnswer } from './EditReasonStep'
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription } from '@/components/ui/dialog'
import { Button } from '@/components/ui/button'
import { ArrowRightLeft, Trash2 } from 'lucide-react'
import type { SwapScope } from '@/lib/mesocycle-edit'

export interface RemoveTarget {
  dayName: string
  exIndex: number
  exerciseName: string
  /** The week being edited — the browsed week in the program view, else the live one. */
  weekNumber?: number
  /** A PAST day (the review, 28 Nov 2026): "Whole block" from it would reach weeks before and including this one, so
   * only that day is offered. */
  noBlock?: boolean
}

export function RemoveExerciseSheet({
  target,
  onClose,
  onDrop,
  onSwapInstead,
  balanceCost,
  onReason,
  onDislike,
  kit,
}: {
  target: RemoveTarget | null
  /** The kit, for good, from "I haven't got the kit" (H34). */
  kit?: import('./EditReasonStep').EditReasonKit
  onClose: () => void
  /** Drop it. Returns false when the edit was refused, so the sheet can say why. */
  onDrop: (scope: SwapScope) => Promise<string | null>
  /** Hand off to the existing swap dialog for the same slot. */
  onSwapInstead: () => void
  /**
   * What this removal would cost the week, and what the app will do about
   * it on other days. Computed by the caller by running the real edit as a
   * trial, so the sentences describe what will actually happen.
   */
  balanceCost?: (scope: SwapScope) => { cost: string | null; balancing: string | null }
  /**
   * WHY, BEFORE WHAT. Each answer routes to something that already exists;
   * the sheet does not decide what any of them mean. Returns a refusal string
   * or null, the same channel `onDrop` uses.
   */
  onReason?: (answer: ReasonAnswer) => Promise<string | null>
  /** "I don't like it" — opens the ban confirm for this exercise (M27). Absent, that answer falls through to the drop / swap choice as before. */
  onDislike?: () => void
}) {
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [choosing, setChoosing] = useState(false)
  // The reason step leads, and is skipped entirely when the caller has not
  // wired one — an unwired sheet keeps exactly its old behaviour rather than
  // showing chips that go nowhere.
  const [asked, setAsked] = useState(false)

  const close = () => { setBusy(false); setError(null); setChoosing(false); setAsked(false); onClose() }

  const drop = async (scope: SwapScope) => {
    setBusy(true); setError(null)
    const refusal = await onDrop(scope)
    setBusy(false)
    if (refusal) { setError(refusal); return }
    close()
  }

  const answer = async (a: ReasonAnswer) => {
    // Drop and swap keep their own steps — the reason only says which.
    // "I DON'T LIKE IT — AND NOT AGAIN" IS A BAN (M27, 9 Oct 2026). The words
    // on the chip promise it and the design's route table says it; this went
    // straight to "Today only / Rest of block", which is neither. It now
    // hands over to the same confirm the ⋮ menu's ban opens — which says what
    // takes its place and can be undone — and this sheet closes.
    if (a.type === 'reason' && a.reason === 'dislike' && onDislike) { close(); onDislike(); return }
    if (a.type === 'reason' && a.reason === 'dislike') { setError(null); setAsked(true); return }
    setBusy(true); setError(null)
    const refusal = await onReason?.(a) ?? null
    setBusy(false)
    if (refusal) { setError(refusal); return }
    close()
  }

  // THE SCOPE THAT IS ACTUALLY ON OFFER, not always 'today'.
  //
  // Fixed 15 Sep 2026: this read `balanceCost('today')` whatever the buttons
  // below said, so tapping "Rest of block" showed the cost of a one-week
  // change. Both are computed because both buttons are on screen at once and
  // each needs its own true sentence.
  const todayImpact = choosing && balanceCost ? balanceCost('today') : null
  const blockImpact = choosing && balanceCost ? balanceCost('permanent') : null

  return (
    <Dialog open={!!target} onOpenChange={open => { if (!open) close() }}>
      <DialogContent data-testid="remove-exercise-sheet">
        <DialogHeader>
          {/* pr-8 keeps a long exercise name clear of the shell's own close
              button, which is absolutely positioned at top-4 right-4. Read at
              390px: "Take out Romanian Deadlifts?" ran straight under the ×. */}
          <DialogTitle className="pr-8">Take out {target?.exerciseName}?</DialogTitle>
          <DialogDescription>{target?.dayName}</DialogDescription>
        </DialogHeader>

        {onReason && !asked && !choosing ? (
          <EditReasonStep
            kind="remove"
            exerciseName={target?.exerciseName ?? 'it'}
            busy={busy}
            onAnswer={answer}
            // AN ERROR BELONGS TO THE STEP THAT PRODUCED IT (M26). "I'm short on
            // time" could refuse, and its red line then sat under "Drop it"
            // and under the scope buttons, reading as if THEY had failed.
            onSkip={() => { setError(null); setAsked(true) }}
            onStepChange={() => setError(null)}
            kit={kit}
          />
        ) : !choosing ? (
          <div className="space-y-2">
            <Button variant="outline" className="w-full justify-start" disabled={busy} onClick={() => { setError(null); setChoosing(true) }} data-verb="drop">
              <Trash2 className="size-3.5" />
              Drop it — the session gets shorter
            </Button>
            <Button variant="outline" className="w-full justify-start" disabled={busy} onClick={() => { close(); onSwapInstead() }} data-verb="swap-instead">
              <ArrowRightLeft className="size-3.5" />
              Put something else there
            </Button>
          </div>
        ) : (
          <div className="space-y-2" data-testid="remove-scope">
            {/* BOTH SENTENCES, BEFORE THE TAP.

                The first is what the edit costs the week. The comment that
                stood here said the weekly balance passes "cannot be re-run on
                a single edit" — measured 13 Sep 2026, that was true of only
                one of the two. The reachable one now runs on every edit, so a
                cost line means the balancing tried and could not get the week
                back in band, which is rarer and worth more.

                The second is Ashley's ruling of the same day: a change to one
                day may touch another day to keep the week balanced, and the
                app says so before the tap. */}
            {todayImpact?.cost && <p className="text-xs text-[color:var(--role-warn-text)]" data-testid="remove-balance-cost">{todayImpact.cost}</p>}
            {todayImpact?.balancing && <p className="text-xs text-muted-foreground" data-testid="remove-balancing">{todayImpact.balancing}</p>}
            {/* THE QUESTION USES THE BUTTONS' WORDS (M26). It asked "just this
                week" over a button reading "Today only"; the buttons are the
                swap dialog's, to the letter, so the question follows them. */}
            <p className="text-sm" data-testid="remove-scope-question">{target?.noBlock ? 'That day only.' : 'Just today, or the rest of the block?'}</p>
            <Button className="w-full" disabled={busy} onClick={() => drop('today')} data-scope="today">Just today</Button>
            {!target?.noBlock && <Button variant="outline" className="w-full" disabled={busy} onClick={() => drop('permanent')} data-scope="permanent">Whole block</Button>}
            {blockImpact?.cost && <p className="text-xs text-[color:var(--role-warn-text)]" data-testid="remove-block-cost">For the block: {blockImpact.cost}</p>}
            <Button variant="ghost" size="sm" disabled={busy} onClick={() => { setError(null); setChoosing(false) }} data-testid="remove-scope-back">Back</Button>
          </div>
        )}

        {error && <p className="text-xs text-destructive" data-testid="remove-error">{error}</p>}
      </DialogContent>
    </Dialog>
  )
}
