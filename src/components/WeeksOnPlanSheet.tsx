import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { weeksOnPlanSentence } from '@/lib/coach-voice'
import { WEEKS_LOOKED_BACK, type WeeksOnPlan } from '@/lib/consistency'

// ---------------------------------------------------------------------------
// WHAT HOME'S "9 OF 12 WEEKS" PILL MEANS (tidy-up, his "Build as recommended", 4 Dec 2026): the pill looked tappable
// and did nothing. It opens this: what counts, said once, and the weeks themselves, oldest on the left. His 13 Nov
// "Replace" ruling stands: a count of weeks, never a run, so no week here is drawn as breaking anything.
// ---------------------------------------------------------------------------

/** The rule, in words. Exported so the gate reads the same sentence. */
export const WEEKS_RULE_LINE = 'A week counts as on plan when you train three quarters of its sessions. A missed week never resets it, and planned rest never counts against you.'

export function WeeksOnPlanSheet({ open, onOpenChange, weeks }: { open: boolean; onOpenChange: (o: boolean) => void; weeks: WeeksOnPlan }) {
  const list = [...(weeks.weeks ?? [])].reverse()
  const title = weeksOnPlanSentence(weeks) ?? 'Weeks on plan'
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-sm" data-testid="weeks-on-plan-sheet">
        <DialogHeader>
          <DialogTitle className="text-left">{title[0].toUpperCase() + title.slice(1)}</DialogTitle>
          <DialogDescription className="text-left">{WEEKS_RULE_LINE}</DialogDescription>
        </DialogHeader>
        {list.length > 0 && (
          <div>
            <div className="flex gap-1" role="list" aria-label={`The last ${list.length} finished weeks, oldest first`}>
              {list.map((on, i) => (
                <span key={i} role="listitem" aria-label={on ? 'on plan' : 'not on plan'} data-week-on={on ? '1' : '0'}
                  className="h-6 flex-1 rounded" style={{ background: on ? 'var(--primary)' : 'var(--hairline)' }} />
              ))}
            </div>
            <div className="mt-1 flex justify-between text-[0.6875rem] text-muted-foreground"><span>{list.length === WEEKS_LOOKED_BACK ? '12 weeks ago' : 'First week'}</span><span>Last week</span></div>
          </div>
        )}
        <p className="text-[0.75rem] text-muted-foreground">This week is still running, so it is not counted yet.</p>
      </DialogContent>
    </Dialog>
  )
}
