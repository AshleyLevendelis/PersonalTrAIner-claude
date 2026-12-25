// ---------------------------------------------------------------------------
// Overall (not per-exercise) session history — date/name/duration/volume,
// newest first, tap through to what was actually logged. Reachable from
// WeekContextRow's "⋮" menu.
// ---------------------------------------------------------------------------

import { Suspense, useEffect, useState, type ReactNode } from 'react'
import { lazyWithReload } from '@/lib/chunk-reload'
import { readCircuitNote } from '@/lib/circuit-note'
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { ChevronDown, MoreVertical, Trash2 } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from '@/components/ui/dropdown-menu'
import { getSessionHistory, sessionLoadWords, sessionTitle, type SessionHistoryEntry } from '@/lib/exercise-history'
import { ownSessionMinutes, sessionName } from '@/lib/session-name'
import { loadOwnWorkouts } from '@/lib/own-workout'
import { getSetsForSession, prescriptionUnit } from '@/lib/set-log-store'
import { getExerciseEntry } from '@/lib/exercise-db'
import { formatCompletedSummary } from '@/lib/session-derive'
import { deleteSessionQuestion, deletedSessionLine } from '@/lib/session-delete-words'
import type { DeletedSession } from '@/lib/session-delete'
import type { ExerciseSetLog, MesocycleWeek } from '@/lib/types'
import { isTestingWeekDate } from '@/lib/calibration-anchor'

const CircuitHistoryDetail = lazyWithReload(() => import('@/components/timers/CircuitScoreOpener'))

/** A day's cardio, one line each; a scored circuit's line opens on its moves, its score and the other times he did it. */
/**
 * `heading`: a cardio day's name and date, so its only line says the rest. A circuit's heading is INSIDE its button (22 Dec
 * 2026: only the lower half of the row opened, where every lifting row opens on its name).
 */
function CardioLines({ entry, profileId, onChanged, heading }: { entry: SessionHistoryEntry; profileId?: string; heading?: ReactNode; onChanged: (line: string) => void }) {
  const [open, setOpen] = useState<number | null>(null)
  const alone = heading && entry.cardio.length === 1
  const opens = (i: number) => !!entry.cardioLogs?.[i] && !!profileId && !!readCircuitNote(entry.cardioLogs[i].notes)
  return (
    <>
      {heading && !(alone && opens(0)) && heading}
      {entry.cardio.map((whole, i) => {
        const line = alone ? whole.split(' · ').slice(1).join(' · ') : whole
        const log = entry.cardioLogs?.[i]
        if (!log || !profileId || !opens(i)) return <p key={i} className="text-xs text-muted-foreground" data-testid="history-cardio-line">{line}</p>
        return (
          <div key={log.id ?? log.clientId ?? i}>
            <button type="button" className="flex min-h-11 w-full items-center justify-between gap-2 text-left text-xs text-muted-foreground" aria-expanded={open === i}
              data-testid="history-circuit-line" onClick={() => setOpen(open === i ? null : i)}>
              <span className="min-w-0 flex-1">{alone && heading}{line}</span>
              <ChevronDown className={`size-4 shrink-0 transition-transform ${open === i ? 'rotate-180' : ''}`} aria-hidden />
            </button>
            {open === i && <Suspense fallback={null}><CircuitHistoryDetail profileId={profileId} log={log} onSaid={onChanged} /></Suspense>}
          </div>
        )
      })}
    </>
  )
}

export function SessionHistoryDialog({
  open,
  onOpenChange,
  profileId,
  mesocycle,
  planCreatedAt,
}: {
  open: boolean
  onOpenChange: (open: boolean) => void
  profileId?: string
  /** The plan, so the delete question can say when a testing-week session's weights stay in it. */
  mesocycle?: MesocycleWeek[]
  planCreatedAt?: string
}) {
  const [entries, setEntries] = useState<SessionHistoryEntry[]>([])
  const [loading, setLoading] = useState(false)
  const [loadFailed, setLoadFailed] = useState(false)
  const [expandedSessionId, setExpandedSessionId] = useState<string | null>(null)
  const [expandedSets, setExpandedSets] = useState<ExerciseSetLog[]>([])
  // DELETE A WHOLE SESSION, WITH UNDO (his ruling 29 Nov 2026, "Delete, with Undo"): the ⋮ asks first, then the row's
  // line says it is gone with an Undo that writes back exactly what went. One library function for screen and chat.
  const [confirming, setConfirming] = useState<string | null>(null)
  const [working, setWorking] = useState(false)
  const [note, setNote] = useState<{ sessionId: string; text: string; undo: DeletedSession | null } | null>(null)
  const [reloads, setReloads] = useState(0)
  // What a circuit's score just became ("Changed · ..."), under its day.
  const [said, setSaid] = useState<{ date: string; line: string } | null>(null)

  useEffect(() => {
    if (!open || !profileId) return
    let cancelled = false
    setLoading(true)
    setLoadFailed(false)
    getSessionHistory(profileId)
      .then(result => { if (!cancelled) setEntries(result) })
      .catch(err => {
        console.error('SessionHistoryDialog: getSessionHistory failed', err)
        if (!cancelled) { setEntries([]); setLoadFailed(true) }
      })
      .finally(() => { if (!cancelled) setLoading(false) })
    return () => { cancelled = true }
  }, [open, profileId, reloads])

  useEffect(() => {
    if (!open) { setExpandedSessionId(null); setExpandedSets([]); setConfirming(null); setNote(null); setSaid(null) }
  }, [open])

  const doDelete = async (entry: SessionHistoryEntry) => {
    if (!profileId || working) return
    setWorking(true)
    try {
      const { deleteLoggedSession } = await import('@/lib/session-delete')
      const r = await deleteLoggedSession(profileId, entry.sessionId)
      setConfirming(null)
      if (!r.ok) { setNote({ sessionId: entry.sessionId, text: r.reason, undo: r.partial ?? null }); if (r.partial) setReloads(n => n + 1); return }
      if (expandedSessionId === entry.sessionId) { setExpandedSessionId(null); setExpandedSets([]) }
      setNote({ sessionId: entry.sessionId, text: deletedSessionLine(sessionTitle(entry)), undo: r.deleted })
      setReloads(n => n + 1)
    } finally { setWorking(false) }
  }
  const doUndo = async (d: DeletedSession, sessionId: string) => {
    if (working) return
    setWorking(true)
    try {
      const { restoreLoggedSession } = await import('@/lib/session-delete')
      const r = await restoreLoggedSession(d)
      setNote(r.ok ? null : { sessionId, text: r.reason, undo: d })
      setReloads(n => n + 1)
    } finally { setWorking(false) }
  }
  // The line about a deleted session sits where its row was, at the top of the list when the row has gone.
  const noteLine = note && (
    <p role="status" className="flex flex-wrap items-center gap-1 text-xs text-muted-foreground" data-testid="session-delete-line">
      {note.text}
      {note.undo && <> ·<button type="button" className="hit-slop-44 font-semibold text-primary-text" disabled={working} onClick={() => void doUndo(note.undo!, note.sessionId)} data-testid="session-delete-undo">Undo</button></>}
    </p>
  )

  const toggleExpand = (sessionId: string) => {
    if (expandedSessionId === sessionId) {
      setExpandedSessionId(null)
      setExpandedSets([])
      return
    }
    setExpandedSessionId(sessionId)
    getSetsForSession(sessionId).then(setExpandedSets).catch(err => {
      console.error(`SessionHistoryDialog: couldn't load sets for session ${sessionId}`, err)
      setExpandedSets([])
    })
  }

  // WHICH WORKOUT IT WAS LEADS, the date beside it (22 Dec 2026).
  const own = open && profileId ? loadOwnWorkouts(profileId) : []
  const heading = (entry: SessionHistoryEntry) => {
    const name = sessionName(entry, { mesocycle, planCreatedAt, own })
    return name ? (
      <span className="flex items-baseline justify-between gap-3 text-foreground" data-testid="history-heading">
        <span className="min-w-0 text-sm font-medium" data-testid="history-name">{name}</span>
        <span className="sr-only">, </span>
        <span className="shrink-0 text-xs text-muted-foreground" data-testid="history-date">{sessionTitle(entry).replace(/^(\w{3})\w*/, '$1')}</span>
      </span>
    ) : <span className="block text-sm font-medium text-foreground" data-testid="history-heading"><span data-testid="history-date">{sessionTitle(entry)}</span></span>
  }

  const byExercise = new Map<string, ExerciseSetLog[]>()
  for (const s of expandedSets) {
    if (s.is_warmup) continue
    const list = byExercise.get(s.exercise_name) ?? []
    list.push(s)
    byExercise.set(s.exercise_name, list)
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-sm max-h-[85vh]">
        <DialogHeader>
          <DialogTitle>Session history</DialogTitle>
        </DialogHeader>
        {loading ? (
          <p className="text-sm text-muted-foreground">Loading…</p>
        ) : loadFailed ? (
          <p className="text-sm text-destructive">Couldn't load session history — try again.</p>
        ) : entries.length === 0 ? (
          <div className="space-y-2">
            {/* The only session deleted leaves an empty list, and its Undo with it unless it is drawn here too (23 Dec 2026). */}
            {noteLine}
            <p className="text-sm text-muted-foreground">No completed sessions yet.</p>
          </div>
        ) : (
          <div className="space-y-2">
            {note && !entries.some(e => e.sessionId === note.sessionId) && noteLine}
            {entries.map(entry => entry.cardioOnly ? (
              // A DAY OF CARDIO AND NO LIFTING — a walk on a rest day. Not a
              // button: there are no sets behind it to open, and its lines are
              // the whole of it. (H7: before 9 Oct 2026 it was in no list.)
              <div key={entry.sessionId} className="border-t pt-2 first:border-t-0 first:pt-0" style={{ borderColor: 'var(--hairline)' }} data-testid="history-cardio-day" data-date={entry.date}>
                <CardioLines heading={heading(entry)} entry={entry} profileId={profileId} onChanged={line => { setSaid({ date: entry.date, line }); setReloads(n => n + 1) }} />
                {said?.date === entry.date && <p role="status" className="text-xs text-foreground" data-testid="circuit-history-said">{said.line}</p>}
              </div>
            ) : (
              <div key={entry.sessionId} className="border-t pt-2 first:border-t-0 first:pt-0" style={{ borderColor: 'var(--hairline)' }} data-testid="history-session" data-date={entry.date}>
                <div className="flex items-start gap-1">
                <button
                  type="button"
                  onClick={() => toggleExpand(entry.sessionId)}
                  className="flex min-h-11 min-w-0 flex-1 items-center justify-between gap-2 text-left"
                >
                  <div className="min-w-0 flex-1">
                    {heading(entry)}
                    <p className="text-xs text-muted-foreground tabular-mono">
                      {entry.loadError
                        ? <span className="text-destructive">Couldn't load this session's sets</span>
                        : <>{!entry.isCompleted ? 'not finished' : (entry.durationMinutes ?? ownSessionMinutes(entry, own)) != null ? `${entry.durationMinutes ?? ownSessionMinutes(entry, own)}m` : 'time not recorded'} · {sessionLoadWords(entry)} · {entry.totalSets} set{entry.totalSets === 1 ? '' : 's'}</>}
                    </p>
                    {/* THE DAY'S CARDIO, AS ITS OWN LINES under the lifting's
                        figures, never added into them (H21). */}
                    {entry.heart && <p className="text-xs text-muted-foreground tabular-mono" data-testid="history-heart">{entry.heart}</p>}
                    {!entry.cardioLogs?.some(l => readCircuitNote(l.notes)) && entry.cardio.map((line, i) => <p key={i} className="text-xs text-muted-foreground" data-testid="history-cardio-line">{line}</p>)}
                  </div>
                  <ChevronDown className={`size-4 shrink-0 text-muted-foreground transition-transform ${expandedSessionId === entry.sessionId ? 'rotate-180' : ''}`} />
                </button>
                {!entry.loadError && profileId && (
                  <DropdownMenu>
                    <DropdownMenuTrigger asChild>
                      <Button variant="ghost" size="icon" className="hit-slop-44 size-7 shrink-0" aria-label={`Options for ${sessionTitle(entry)}'s session`} data-testid="session-menu">
                        <MoreVertical className="size-3.5" />
                      </Button>
                    </DropdownMenuTrigger>
                    <DropdownMenuContent align="end">
                      <DropdownMenuItem onClick={() => { setNote(null); setConfirming(entry.sessionId) }} data-testid="session-delete">
                        <Trash2 className="size-3.5" />
                        Delete session
                      </DropdownMenuItem>
                    </DropdownMenuContent>
                  </DropdownMenu>
                )}
                </div>
                {/* A SCORED CIRCUIT'S LINE OPENS, so it sits under the row's own button and not inside it. */}
                {entry.cardioLogs?.some(l => readCircuitNote(l.notes)) && (
                  <CardioLines entry={entry} profileId={profileId} onChanged={line => { setSaid({ date: entry.date, line }); setReloads(n => n + 1) }} />
                )}
                {said?.date === entry.date && <p role="status" className="text-xs text-foreground" data-testid="circuit-history-said">{said.line}</p>}
                {confirming === entry.sessionId && (
                  <div className="mt-2 space-y-2 rounded-md p-2" style={{ background: 'var(--surface-2, transparent)' }} data-testid="session-delete-confirm">
                    <p className="text-xs">{deleteSessionQuestion(sessionTitle(entry), entry.totalSets, entry.cardio.length > 0, isTestingWeekDate(mesocycle, planCreatedAt, entry.date))}</p>
                    <div className="flex gap-2">
                      <Button size="sm" variant="destructive" className="min-h-[44px] flex-1" disabled={working} onClick={() => void doDelete(entry)} data-testid="session-delete-yes">Delete</Button>
                      <Button size="sm" variant="outline" className="min-h-[44px] flex-1" disabled={working} onClick={() => setConfirming(null)} data-testid="session-delete-no">Keep it</Button>
                    </div>
                  </div>
                )}
                {note?.sessionId === entry.sessionId && <div className="mt-1">{noteLine}</div>}
                {expandedSessionId === entry.sessionId && (
                  <div className="mt-2 space-y-1.5 pl-1">
                    {[...byExercise.entries()].map(([name, sets]) => (
                      <p key={name} className="text-xs">
                        <span className="font-medium">{name}</span>{' '}
                        <span className="tabular-mono text-muted-foreground">
                          {formatCompletedSummary(sets.map(s => ({ ...s, unit: s.unit ?? prescriptionUnit(getExerciseEntry(name)?.prescription_type) })))}
                        </span>
                      </p>
                    ))}
                  </div>
                )}
              </div>
            ))}
          </div>
        )}
      </DialogContent>
    </Dialog>
  )
}
