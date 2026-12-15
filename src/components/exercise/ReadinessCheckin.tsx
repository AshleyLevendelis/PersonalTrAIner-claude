// ---------------------------------------------------------------------------
// THE READINESS CHECK-IN, ON EXERCISE (his ruling 15 Dec 2026, "When signs look off"; readiness-controller.ts).
//
// Drawn ONLY when the controller says the app already sees signs he may be run down, before today's session starts, at
// most once a day. Four rows of one tap each, then the app's answer: train as planned, or the OFFER of a lighter session
// (Apply / Train as planned), then one line with Undo. "Something hurts" hands over to the app's one pain triage
// (the Tightness sheet's hurt step), never scored. The coach's propose_readiness_lighter goes through the same controller.
// ---------------------------------------------------------------------------

import { useEffect, useState } from 'react'
import { Button } from '@/components/ui/button'
import type { ReadinessController, ReadinessTrial } from '@/lib/readiness-controller'
import { READINESS_QUESTIONS, type ReadinessAnswers, type ReadinessQuestion } from '@/lib/readiness-record'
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

const CHIP = 'min-h-[44px] flex-1 rounded-full border px-2 text-[0.8125rem] font-medium'

export function ReadinessCheckin({ readiness, open, onHurts, dayKey }: Props) {
  const [intro, setIntro] = useState<string | null>(null)
  const [answers, setAnswers] = useState<Partial<ReadinessAnswers>>({})
  const [trial, setTrial] = useState<ReadinessTrial | null>(null)
  const [busy, setBusy] = useState(false)
  const [landed, setLanded] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [closed, setClosed] = useState(false)

  useEffect(() => {
    let live = true
    setIntro(null); setAnswers({}); setTrial(null); setLanded(null); setError(null); setClosed(false)
    if (!open) return
    void readiness.due().then(d => { if (live && d.ask) setIntro(d.intro) })
    return () => { live = false }
  }, [dayKey, open]) // eslint-disable-line react-hooks/exhaustive-deps

  if (closed || (!intro && !landed)) return null

  const pick = (q: ReadinessQuestion, v: string) => {
    const next = { ...answers, [q]: v } as Partial<ReadinessAnswers>
    setAnswers(next)
    if (READINESS_QUESTIONS.every(k => next[k])) {
      setBusy(true)
      void readiness.answer(next as ReadinessAnswers).then(setTrial).finally(() => setBusy(false))
    }
  }

  if (landed) {
    return (
      <div className="flex flex-wrap items-center gap-2 rounded-lg border border-border/60 p-3" data-testid="readiness-landed">
        <p className="flex-1 text-xs text-muted-foreground">{landed}</p>
        {readiness.canUndo() && (
          <Button size="sm" variant="outline" className="min-h-11" disabled={busy} data-testid="readiness-undo"
            onClick={() => { setBusy(true); void readiness.undo().then(r => { setLanded(r.ok ? r.text : null); setError(r.ok ? null : r.text); if (r.ok) setClosed(true) }).finally(() => setBusy(false)) }}>
            Undo
          </Button>
        )}
        {error && <p className="w-full text-xs text-destructive" data-testid="readiness-error">{error}</p>}
      </div>
    )
  }

  return (
    <section className="space-y-3 rounded-2xl border p-4" style={{ borderColor: 'color-mix(in srgb, var(--role-ai) 35%, transparent)' }} data-testid="readiness-card">
      <div>
        <p className="text-sm font-semibold">{W.title}</p>
        <p className="text-xs text-muted-foreground" data-testid="readiness-intro">{intro}</p>
      </div>
      {!trial && READINESS_QUESTIONS.map(q => {
        const spec = W.questions[q]
        return (
          <div key={q} className="space-y-1" data-testid={`readiness-q-${q}`}>
            <p className="text-[0.6875rem] font-semibold uppercase tracking-[.1em] text-text-tertiary">{spec.label}</p>
            <div className="flex gap-2" role="radiogroup" aria-label={spec.label}>
              {Object.entries(spec.options).map(([v, label]) => (
                <button key={v} type="button" role="radio" aria-checked={answers[q] === v} disabled={busy}
                  data-answer={v} className={CHIP}
                  style={answers[q] === v ? { background: 'var(--primary)', color: 'var(--primary-foreground)', borderColor: 'var(--primary)' } : undefined}
                  onClick={() => pick(q, v)}>
                  {label}
                </button>
              ))}
            </div>
          </div>
        )
      })}
      {!trial && (
        <div className="flex gap-2">
          <Button variant="ghost" size="sm" className="min-h-11" data-testid="readiness-hurts" onClick={() => { readiness.hurts(); setClosed(true); onHurts() }}>{W.hurts}</Button>
          <Button variant="ghost" size="sm" className="min-h-11 ml-auto" data-testid="readiness-skip" onClick={() => { readiness.skip(); setClosed(true) }}>{W.skip}</Button>
        </div>
      )}
      {trial && trial.kind === 'offer' && (
        <div className="space-y-2" data-testid="readiness-offer">
          <p className="text-sm">{trial.saw} {trial.change}</p>
          <ul className="space-y-0.5 text-xs text-muted-foreground" data-testid="readiness-lines">
            {trial.lines.map(l => <li key={l}>{l}</li>)}
          </ul>
          <div className="flex gap-2">
            <Button className="min-h-11 flex-1" disabled={busy} data-testid="readiness-apply"
              onClick={() => {
                setBusy(true)
                void readiness.confirm(trial.key).then(r => { if (r.ok) setLanded(r.text); else setError(r.text) }).finally(() => setBusy(false))
              }}>
              {trial.yes}
            </Button>
            <Button variant="outline" className="min-h-11 flex-1" disabled={busy} data-testid="readiness-decline"
              onClick={() => { readiness.decline(); setLanded(W.declined) }}>
              {trial.no}
            </Button>
          </div>
        </div>
      )}
      {trial && trial.kind !== 'offer' && (
        <div className="flex items-center gap-2" data-testid="readiness-answer">
          <p className="flex-1 text-sm">{trial.text}</p>
          <Button variant="ghost" size="sm" className="min-h-11" data-testid="readiness-done" onClick={() => setClosed(true)}>{W.done}</Button>
        </div>
      )}
      {error && <p className="text-xs text-destructive" data-testid="readiness-error">{error}</p>}
    </section>
  )
}
