import { useEffect, useRef, useState } from 'react'
import { PLAN_UPDATE_WORDS, type PlanUpdateTrial } from '@/lib/plan-update'
import type { PlanUpdateController } from '@/lib/plan-version'
import type { MesocycleWeek } from '@/lib/types'

// ---------------------------------------------------------------------------
// "UPDATE MY PLAN TO THE LATEST VERSION" on the screen (plan-update.ts; his "yes add the update my plan button",
// 11 Dec 2026). Two shapes, one component, one controller:
//   line  the Exercise tab: a quiet one-line offer, drawn ONLY when the plan is older AND the trial shows something
//         would change. Never applied unasked.
//   row   Profile, Training ("Update my plan"): always there; a tap runs the trial, and an up-to-date plan says so.
// Tapping opens the card, read off the trial: what changes, his place, what stays, Apply / Not now. After Apply one
// line says so, with an Undo for as long as the controller allows it (ten minutes, while the plan is as it left it).
// ---------------------------------------------------------------------------

interface PlanUpdateLineProps {
  planUpdate: PlanUpdateController | null | undefined
  /** The plan the controller was built from: a new plan runs a new trial. */
  mesocycle?: MesocycleWeek[]
  variant?: 'line' | 'row'
  className?: string
}

export function PlanUpdateLine({ planUpdate, mesocycle, variant = 'line', className }: PlanUpdateLineProps) {
  const [trial, setTrial] = useState<PlanUpdateTrial | null>(null)
  const [open, setOpen] = useState(false)
  const [dismissed, setDismissed] = useState(false)
  const [busy, setBusy] = useState<null | 'plan' | 'apply' | 'undo'>(null)
  const [result, setResult] = useState<{ ok: boolean; text: string } | null>(null)
  const latest = useRef(planUpdate)
  latest.current = planUpdate
  const outdated = !!planUpdate?.outdated

  // THE LINE ASKS THE TRIAL FIRST: an older plan whose rebuild would change nothing is not offered anything.
  useEffect(() => {
    if (variant !== 'line' || !outdated) { setTrial(null); return }
    let cancelled = false
    void latest.current?.plan().then(t => { if (!cancelled) setTrial(t) })
    return () => { cancelled = true }
  }, [variant, outdated, mesocycle])

  if (!planUpdate) return null

  const openCard = async () => {
    setResult(null)
    setOpen(true)
    if (trial && variant === 'line') return
    setBusy('plan')
    try { setTrial(await planUpdate.plan()) } finally { setBusy(null) }
  }
  const apply = async (seedKey: string) => {
    setBusy('apply')
    try {
      const r = await planUpdate.confirm(seedKey)
      setResult(r)
      if (r.ok) { setOpen(false); setTrial(null) }
    } finally { setBusy(null) }
  }
  const undo = async () => {
    setBusy('undo')
    try {
      const r = await planUpdate.undo()
      setResult(r)
    } finally { setBusy(null) }
  }

  const offer = trial?.kind === 'offer' ? trial : null
  const showLine = variant === 'row' || (offer && !dismissed)
  if (!showLine && !result) return null

  return (
    <div className={className} data-testid={variant === 'row' ? 'plan-update-row' : 'plan-update-line'}>
      {variant === 'row' ? (
        <button type="button" className="flex min-h-11 w-full flex-col items-start rounded-lg px-3 py-2 text-left" data-testid="plan-update-open" disabled={!!busy} onClick={() => void openCard()}>
          <span className="font-medium text-foreground">{PLAN_UPDATE_WORDS.rowLabel}</span>
          <span className="text-xs text-muted-foreground">{PLAN_UPDATE_WORDS.rowDetail}</span>
        </button>
      ) : showLine && !open ? (
        <div className="flex items-center justify-between gap-3 rounded-lg border border-border bg-card/60 px-3 py-1 text-sm">
          <span className="min-w-0 text-foreground">{PLAN_UPDATE_WORDS.line}</span>
          <button type="button" className="min-h-11 shrink-0 px-2 font-medium text-primary underline-offset-2 hover:underline" data-testid="plan-update-open" onClick={() => void openCard()}>
            {PLAN_UPDATE_WORDS.lineButton}
          </button>
        </div>
      ) : null}

      {open && (
        <div className="mt-2 space-y-2 rounded-lg border border-border bg-card px-3 py-3 text-sm" data-testid="plan-update-card" role="region" aria-label={PLAN_UPDATE_WORDS.lead}>
          {busy === 'plan' || !trial ? (
            <p className="text-muted-foreground">Working out what would change…</p>
          ) : trial.kind !== 'offer' ? (
            <>
              <p className="text-foreground" data-testid="plan-update-status">{trial.text}</p>
              <button type="button" className="min-h-11 px-2 font-medium text-primary" onClick={() => setOpen(false)}>Close</button>
            </>
          ) : (
            <>
              <p className="font-medium text-foreground">{trial.lead}</p>
              <p className="text-muted-foreground">{trial.why}</p>
              <p className="text-foreground" data-testid="plan-update-position">{trial.position}</p>
              <ul className="list-disc space-y-1 pl-5 text-foreground" data-testid="plan-update-changes">
                {trial.lines.map(l => <li key={l}>{l}</li>)}
              </ul>
              <p className="text-foreground" data-testid="plan-update-stays">{trial.stays}</p>
              <div className="flex gap-2 pt-1">
                <button type="button" className="min-h-11 rounded-full border border-primary px-4 font-medium text-primary disabled:opacity-50" data-testid="plan-update-apply" disabled={!!busy} onClick={() => void apply(trial.seedKey)}>
                  {busy === 'apply' ? 'Updating…' : PLAN_UPDATE_WORDS.apply}
                </button>
                <button type="button" className="min-h-11 rounded-full border border-border px-4 text-muted-foreground disabled:opacity-50" data-testid="plan-update-not-now" disabled={!!busy} onClick={() => { setOpen(false); setDismissed(true) }}>
                  {PLAN_UPDATE_WORDS.notNow}
                </button>
              </div>
            </>
          )}
        </div>
      )}

      {result && (
        <div className="mt-2 flex items-center justify-between gap-3 px-1 text-sm" data-testid="plan-update-result" role="status">
          <span className={result.ok ? 'text-foreground' : 'text-destructive'}>{result.text}</span>
          {result.ok && planUpdate.canUndo() && (
            <button type="button" className="min-h-11 shrink-0 px-2 font-medium text-primary disabled:opacity-50" data-testid="plan-update-undo" disabled={!!busy} onClick={() => void undo()}>
              {busy === 'undo' ? 'Undoing…' : 'Undo'}
            </button>
          )}
        </div>
      )}
    </div>
  )
}
