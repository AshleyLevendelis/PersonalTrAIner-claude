import { Suspense, useEffect, useState } from 'react'
import { lazyWithReload } from '@/lib/chunk-reload'
import { circuitLength, circuitScores, configOfRecord, scoreForLog, scoreLine, subscribeCircuitScores, syncCircuitScores, type CircuitScoreRecord } from '@/lib/circuit-score'
import { splitActivity } from '@/lib/cardio-lines'
import { shortDate } from '@/lib/day-labels'

const CircuitScoreSheet = lazyWithReload(() => import('./CircuitScoreSheet').then(m => ({ default: m.CircuitScoreSheet })))

/** The score behind a day's log, followed as it changes; read from the table once, for a phone that did not save it. */
function useScoreOf(profileId: string, log: { date: string; activity_name: string; notes?: string | null }): CircuitScoreRecord | null {
  const [, setAt] = useState(0)
  useEffect(() => {
    let live = true
    const again = () => { if (live) setAt(n => n + 1) }
    void syncCircuitScores(profileId).then(again)
    const off = subscribeCircuitScores(again)
    return () => { live = false; off() }
  }, [profileId])
  return scoreForLog(circuitScores(profileId), log)
}

type Props = {
  profileId: string
  log: { date: string; activity_name: string; notes?: string | null }
  /** A line for the screen to show: "Changed · ...", or "...: score deleted." */
  onSaid?: (line: string) => void
}

/**
 * A SAVED SCORE, OPENED AGAIN (the audit of 22 Dec 2026: it could be neither changed nor taken off, on any screen). Beside
 * a circuit's log wherever the log is read back; nothing at all when this phone does not know the score behind it.
 */
export function CircuitScoreChange({ profileId, log, onSaid }: Props) {
  const [open, setOpen] = useState(false)
  const r = useScoreOf(profileId, log)
  const config = r ? configOfRecord(r) : null
  if (!r || !config) return null
  return (
    <>
      <button type="button" onClick={() => setOpen(true)} data-testid="circuit-score-change"
        className="min-h-11 shrink-0 px-2 text-xs font-semibold text-primary-text" aria-label={`Change your score for ${splitActivity(r.name).name}`}>Change</button>
      {open && (
        <Suspense fallback={null}>
          <CircuitScoreSheet open onOpenChange={setOpen} profileId={profileId} config={config} summary={null} liveWeek={null} releaseTimer={false}
            title={splitActivity(r.name).name}
            onSaved={line => { setOpen(false); onSaid?.(line) }} onRemoved={line => { setOpen(false); onSaid?.(line) }} />
        </Suspense>
      )}
    </>
  )
}

/**
 * THE CIRCUIT BEHIND A LINE IN SESSION HISTORY, opened: its moves (with what he wrote down for each), the score, and every
 * other time he has done it, newest first, each with its length where it differs, so progress can be seen at last.
 */
export default function CircuitHistoryDetail({ profileId, log, onSaid }: Props) {
  const r = useScoreOf(profileId, log)
  if (!r) return <p className="pt-1 text-xs text-muted-foreground" data-testid="circuit-history-none">This phone doesn’t have the moves for this one.</p>
  const config = configOfRecord(r)
  const length = circuitLength(r.format, r.run)
  const others = circuitScores(profileId).filter(x => x.key === r.key && x.id !== r.id)
  const written = (name: string) => {
    const s = r.stations.find(x => x.name === name)
    if (!s || s.value == null) return null
    return s.unit === 'kg_reps' ? (s.kg ? `${s.kg} kg × ${s.value}` : `${s.value} reps`) : `${s.value} ${{ reps: 'reps', seconds: 'sec', kcal: 'kcal', metres: 'm' }[s.unit]}`
  }
  return (
    <div className="space-y-1.5 pb-1 pt-1" data-testid="circuit-history">
      <div className="flex items-center justify-between gap-2">
        <p className="min-w-0 text-[0.8125rem] font-medium">{[scoreLine(r.score), length].filter(Boolean).join(' · ')}</p>
        <CircuitScoreChange profileId={profileId} log={log} onSaid={onSaid} />
      </div>
      <ol className="space-y-0.5">
        {(config?.stations ?? r.stations.map(s => s.name)).map((name, k) => (
          <li key={`${name}-${k}`} className="flex justify-between gap-3 text-xs">
            <span className="min-w-0">{name}</span>
            <span className="tabular-mono shrink-0 text-muted-foreground">{written(name) ?? config?.targets?.[k] ?? (config ? `${config.workSeconds}s` : '')}</span>
          </li>
        ))}
      </ol>
      {others.length > 0 && (
        <div data-testid="circuit-history-others">
          <p className="pt-1 text-xs font-medium">Other times you did it</p>
          {others.slice(0, 8).map(o => {
            const its = circuitLength(o.format, o.run)
            return <p key={o.id} className="text-xs text-muted-foreground">{`${shortDate(o.date)} · ${scoreLine(o.score)}${its && its !== length ? ` (${its})` : ''}`}</p>
          })}
        </div>
      )}
    </div>
  )
}
