// ---------------------------------------------------------------------------
// THE READINESS CHECK-IN, ON EXERCISE (his ruling 15 Dec 2026, "When signs look off"; readiness-controller.ts).
//
// ONE QUESTION, ONE TAP (his words 24 Dec 2026, of the four-question card this replaces: "Checking in with a user on how
// they are feeling is a good idea but I dont like this big wall of questioning. On the workout screen"). A strip under
// Start session, inside the session's own card: a line and three buttons. Drawn ONLY when the controller says the app
// already sees signs he may be run down, before today's session starts. No Skip: starting is an answer too.
//   Good             the strip goes. Nothing to read, nothing to dismiss.
//   A bit flat       in its place, the OFFER of a lighter session, the list behind Details; then one line with Undo.
//   Something hurts  the app's one pain triage (the Tightness sheet's hurt step).
// The coach's propose_readiness_lighter goes through the same controller.
// ---------------------------------------------------------------------------

import { useEffect, useRef, useState } from 'react'
import { Button } from '@/components/ui/button'
import type { ReadinessController, ReadinessTrial } from '@/lib/readiness-controller'
import { READINESS_WORDS as W } from '@/lib/coach-voice'

interface Props {
  readiness: ReadinessController
  /** Today's session has not started (no set logged, not running, not finished). */
  open: boolean
  /** "Something hurts": open the app's one pain triage. */
  onHurts: () => void
  /** A key that changes when the day changes, so a new day asks again. */
  dayKey: string
}

// The three stay on one row with the phone's text large: the words stop growing at 4% of the screen.
const CHIP = 'min-h-[44px] flex-auto whitespace-nowrap rounded-full border px-1 text-[min(0.8125rem,4vw)] font-semibold disabled:opacity-60'

export function ReadinessCheckin({ readiness, open, onHurts, dayKey }: Props) {
  const [reason, setReason] = useState<string | null>(null)
  const [trial, setTrial] = useState<ReadinessTrial | null>(null)
  const [details, setDetails] = useState(false)
  const [busy, setBusy] = useState(false)
  const [landed, setLanded] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [closed, setClosed] = useState(false)
  const asking = useRef(false)
  asking.current = reason !== null && !trial && !closed

  useEffect(() => {
    let live = true
    setReason(null); setTrial(null); setDetails(false); setLanded(null); setError(null); setClosed(false)
    if (!open) return
    void readiness.due().then(d => { if (live && d.ask) setReason(d.reason) })
    return () => { live = false }
  }, [dayKey, open]) // eslint-disable-line react-hooks/exhaustive-deps

  // HE STARTED INSTEAD: that is his answer, and it is not asked again today, whatever becomes of the session.
  const wasOpen = useRef(open)
  useEffect(() => {
    if (wasOpen.current && !open && asking.current) readiness.skip()
    wasOpen.current = open
  }, [open]) // eslint-disable-line react-hooks/exhaustive-deps

  if (closed || (reason === null && !landed)) return null

  if (landed) {
    return (
      <div className="mt-3 flex flex-wrap items-center gap-x-3" data-testid="readiness-landed">
        <p className="min-w-0 flex-1 text-[0.8125rem] leading-snug text-muted-foreground">{landed}</p>
        {readiness.canUndo() && (
          <button type="button" className="min-h-11 shrink-0 px-1 text-[0.8125rem] font-semibold text-primary-text" disabled={busy} data-testid="readiness-undo"
            onClick={() => { setBusy(true); void readiness.undo().then(r => { setLanded(r.ok ? r.text : null); setError(r.ok ? null : r.text); if (r.ok) setClosed(true) }).finally(() => setBusy(false)) }}>
            Undo
          </button>
        )}
        {error && <p className="w-full text-xs text-destructive" data-testid="readiness-error">{error}</p>}
      </div>
    )
  }

  if (trial) {
    return (
      <div className="mt-3" data-testid={trial.kind === 'offer' ? 'readiness-offer' : 'readiness-answer'}>
        <p className="text-[0.875rem] leading-snug">
          {trial.kind === 'offer' ? W.stripOffer : trial.text}
          {trial.kind === 'offer' && (
            <button type="button" aria-expanded={details} className="hit-slop-44 ml-1.5 whitespace-nowrap text-[0.8125rem] font-semibold text-primary-text" data-testid="readiness-details"
              onClick={() => setDetails(v => !v)}>{details ? W.hideDetails : W.details}</button>
          )}
        </p>
        {trial.kind === 'offer' && details && (
          <ul className="mt-2 space-y-0.5 text-[0.75rem] leading-snug text-muted-foreground" data-testid="readiness-lines">
            {trial.lines.map(l => <li key={l}>{l}</li>)}
          </ul>
        )}
        {trial.kind === 'offer' && (
          <div className="mt-2.5 flex flex-wrap gap-2">
            <Button variant="outline" className="h-auto min-h-11 flex-auto border-primary/60 text-primary-text" disabled={busy} data-testid="readiness-apply"
              onClick={() => {
                setBusy(true)
                void readiness.confirm(trial.key).then(r => { if (r.ok) setLanded(W.stripApplied); else setError(r.text) }).finally(() => setBusy(false))
              }}>
              {W.stripYes}
            </Button>
            <Button variant="outline" className="h-auto min-h-11 flex-auto" disabled={busy} data-testid="readiness-decline"
              onClick={() => { readiness.decline(); setClosed(true) }}>
              {W.stripNo}
            </Button>
          </div>
        )}
        {error && <p className="mt-1.5 text-xs text-destructive" data-testid="readiness-error">{error}</p>}
      </div>
    )
  }

  return (
    <div className="mt-3" data-testid="readiness-strip">
      <p className="text-[0.8125rem] leading-snug text-muted-foreground" data-testid="readiness-line">{reason} <span className="text-foreground">{W.ask}</span></p>
      <div className="mt-2 flex gap-1.5" role="group" aria-label={W.ask}>
        <button type="button" className={CHIP} disabled={busy} data-testid="readiness-good" onClick={() => { void readiness.answer('good'); setClosed(true) }}>{W.good}</button>
        <button type="button" className={CHIP} disabled={busy} data-testid="readiness-flat"
          onClick={() => { setBusy(true); void readiness.answer('flat').then(setTrial).finally(() => setBusy(false)) }}>{W.flat}</button>
        <button type="button" className={CHIP} disabled={busy} data-testid="readiness-hurts" onClick={() => { readiness.hurts(); setClosed(true); onHurts() }}>{W.hurts}</button>
      </div>
    </div>
  )
}
