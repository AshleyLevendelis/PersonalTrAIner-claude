import { useState } from 'react'

// ---------------------------------------------------------------------------
// THE WEEKS AHEAD FOLLOWED HIS LOG (reforecast.ts; his ruling 17 Dec 2026, "Update automatically"). One quiet line on
// the Exercise tab saying what moved, with an Undo for ten minutes while the weeks are as it left them. Never an offer:
// it already happened, and the line only says so.
// ---------------------------------------------------------------------------

export interface ReforecastLineState {
  text: string
  /** Until when Undo is offered (ms since epoch): ten minutes from the re-forecast. */
  undoUntil: number
  /** The result of an Undo, once tapped (the line then says it and goes on the next re-forecast). */
  said?: string
}

interface ReforecastLineProps {
  line: ReforecastLineState | null | undefined
  onUndo: () => Promise<{ ok: boolean; text: string }>
  className?: string
}

export function ReforecastLine({ line, onUndo, className }: ReforecastLineProps) {
  const [busy, setBusy] = useState(false)
  if (!line) return null
  const canUndo = !line.said && Date.now() < line.undoUntil
  return (
    <div className={className} data-testid="reforecast-line" role="status">
      <div className="flex items-center justify-between gap-3 rounded-lg border border-border bg-card/60 px-3 py-1 text-sm">
        <span className="min-w-0 text-foreground" data-testid="reforecast-text">{line.said ?? line.text}</span>
        {canUndo && (
          <button
            type="button"
            className="min-h-11 shrink-0 px-2 font-medium text-primary underline-offset-2 hover:underline disabled:opacity-50"
            data-testid="reforecast-undo"
            disabled={busy}
            onClick={async () => { setBusy(true); try { await onUndo() } finally { setBusy(false) } }}
          >
            {busy ? 'Putting back…' : 'Undo'}
          </button>
        )}
      </div>
    </div>
  )
}
