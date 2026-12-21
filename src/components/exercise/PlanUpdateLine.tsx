import { useEffect, useRef, useState } from 'react'
import { PLAN_UPDATE_WORDS, type PlanUpdateTrial } from '@/lib/plan-update'
import { PLAN_ENGINE_VERSION, type PlanUpdateController } from '@/lib/plan-version'
import type { MesocycleWeek } from '@/lib/types'

// ---------------------------------------------------------------------------
// "UPDATE MY PLAN TO THE LATEST VERSION" on the screen (plan-update.ts; his "yes add the update my plan button",
// 11 Dec 2026). Two shapes, one component, one controller:
//   line  the Exercise tab: a quiet one-line offer, drawn ONLY when the plan is older AND the trial is an offer. Never
//         applied unasked. "Not now" is remembered on this phone until the version changes.
//   row   Profile, Training ("Update my plan"): always there; a tap runs the trial, and an up-to-date plan says so.
// Tapping opens the card, read off the trial: what changes, his place, what stays, Apply / Not now. After Apply one
// line says so, with an Undo, for as long as the CONTROLLER keeps it (ten minutes, while the plan is as it left it):
// the line is read from the controller, so it survives a change of tab and agrees with the coach's card.
// ---------------------------------------------------------------------------

interface PlanUpdateLineProps {
  planUpdate: PlanUpdateController | null | undefined
  /** The plan the controller was built from: a new plan asks the (cached) trial again. */
  mesocycle?: MesocycleWeek[]
  profileId?: string
  variant?: 'line' | 'row'
  className?: string
}

const dismissKey = (profileId: string | undefined) => `fitplan_plan_update_not_now:${profileId ?? 'anon'}`
function dismissedForThisVersion(profileId: string | undefined): boolean {
  try { return localStorage.getItem(dismissKey(profileId)) === String(PLAN_ENGINE_VERSION) } catch { return false }
}
function rememberNotNow(profileId: string | undefined): void {
  try { localStorage.setItem(dismissKey(profileId), String(PLAN_ENGINE_VERSION)) } catch { /* this phone keeps nothing */ }
}

export function PlanUpdateLine({ planUpdate, mesocycle, profileId, variant = 'line', className }: PlanUpdateLineProps) {
  const [trial, setTrial] = useState<PlanUpdateTrial | null>(null)
  const [open, setOpen] = useState(false)
  const [details, setDetails] = useState(false)
  const [dismissed, setDismissed] = useState(() => variant === 'line' && dismissedForThisVersion(profileId))
  const [busy, setBusy] = useState<null | 'plan' | 'apply' | 'undo'>(null)
  const [said, setSaid] = useState<{ ok: boolean; text: string } | null>(null)
  const latest = useRef(planUpdate)
  latest.current = planUpdate
  const outdated = !!planUpdate?.outdated

  // THE LINE ASKS THE TRIAL FIRST (the controller works it out once a day per plan): an older plan whose trial is not
  // an offer is not offered anything.
  useEffect(() => {
    if (variant !== 'line' || !outdated || dismissed) { setTrial(null); return }
    let cancelled = false
    void latest.current?.plan().then(t => { if (!cancelled) setTrial(t) })
    return () => { cancelled = true }
  }, [variant, outdated, dismissed, mesocycle])

  if (!planUpdate) return null

  const applied = planUpdate.lastApplied()
  const openCard = async () => {
    setSaid(null)
    setOpen(true)
    if (trial && variant === 'line') return
    setBusy('plan')
    try { setTrial(await planUpdate.plan()) } finally { setBusy(null) }
  }
  const apply = async (seedKey: string) => {
    setBusy('apply')
    try {
      const r = await planUpdate.confirm(seedKey)
      setSaid(r.ok ? null : r)
      if (r.ok) { setOpen(false); setTrial(null) }
    } finally { setBusy(null) }
  }
  const undo = async () => {
    setBusy('undo')
    try { setSaid(await planUpdate.undo()) } finally { setBusy(null) }
  }

  const offer = trial?.kind === 'offer' ? trial : null
  const showLine = variant === 'row' || (offer && !dismissed)
  if (!showLine && !applied && !said) return null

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
              {/* ONE LINE, NUMBERS ON TAP (his 17 Nov ruling, asked again by his live report of 20 Dec 2026): what changes
                  overall and the counts; the why and every day's detail behind Details. */}
              <p className="font-medium text-foreground">{trial.lead}</p>
              <p className="text-foreground" data-testid="plan-update-summary">{trial.summary}</p>
              <p className="text-muted-foreground" data-testid="plan-update-counts">{trial.counts}</p>
              <p className="text-muted-foreground" data-testid="plan-update-position">{trial.position} {trial.stays}</p>
              <button type="button" className="min-h-11 px-0 font-medium text-primary" aria-expanded={details} data-testid="plan-update-details" onClick={() => setDetails(d => !d)}>
                {details ? PLAN_UPDATE_WORDS.hideDetails : PLAN_UPDATE_WORDS.details}
              </button>
              {details && (
                <div className="space-y-2" data-testid="plan-update-detail-list">
                  <p className="text-muted-foreground">{trial.why}</p>
                  <ul className="list-disc space-y-1 pl-5 text-foreground" data-testid="plan-update-changes">
                    {trial.lines.map(l => <li key={l}>{l}</li>)}
                  </ul>
                </div>
              )}
              <div className="flex gap-2 pt-1">
                <button type="button" className="min-h-11 rounded-full border border-primary px-4 font-medium text-primary disabled:opacity-50" data-testid="plan-update-apply" disabled={!!busy} onClick={() => void apply(trial.seedKey)}>
                  {busy === 'apply' ? 'Updating…' : PLAN_UPDATE_WORDS.apply}
                </button>
                <button
                  type="button"
                  className="min-h-11 rounded-full border border-border px-4 text-muted-foreground disabled:opacity-50"
                  data-testid="plan-update-not-now"
                  disabled={!!busy}
                  onClick={() => { setOpen(false); if (variant === 'line') { rememberNotNow(profileId); setDismissed(true) } }}
                >
                  {PLAN_UPDATE_WORDS.notNow}
                </button>
              </div>
            </>
          )}
        </div>
      )}

      {(applied || said) && (
        <div className="mt-2 flex items-center justify-between gap-3 px-1 text-sm" data-testid="plan-update-result" role="status">
          <span className={said && !said.ok ? 'text-destructive' : 'text-foreground'}>{said?.text ?? applied}</span>
          {applied && planUpdate.canUndo() && (
            <button type="button" className="min-h-11 shrink-0 px-2 font-medium text-primary disabled:opacity-50" data-testid="plan-update-undo" disabled={!!busy} onClick={() => void undo()}>
              {busy === 'undo' ? 'Undoing…' : 'Undo'}
            </button>
          )}
        </div>
      )}
    </div>
  )
}
