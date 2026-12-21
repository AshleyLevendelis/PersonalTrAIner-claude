import { useEffect, useMemo, useState } from 'react'
import { Minus, Plus, ChevronDown } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription } from '@/components/ui/dialog'
import { useActiveSession } from '@/hooks/useActiveSession'
import { useTimers } from '@/hooks/useTimers'
import { EFFORTS, type EffortKey } from '@/lib/cardio-effort'
import type { RoundConfig, RoundLogSummary } from '@/lib/timer-engine'
import {
  circuitFormatOf, sameWorkoutKey, scoreFromTimer, lastScoreFor, circuitScores, compareLine, scoreIsValid,
  stationEntriesFor, syncCircuitScores, STATION_UNIT_WORD, type CircuitScore, type StationEntry,
} from '@/lib/circuit-score'
import { saveCircuitScore } from '@/components/timers/circuit-score-save'
import { CIRCUIT_SCORE_WORDS as W } from '@/lib/circuit-score-words'

// ---------------------------------------------------------------------------
// THE SCORE AT THE END OF A DESIGNED CIRCUIT (his request 19 Dec 2026; circuit-score.ts). Opens where the timer's Log
// session used to ask "What was this block?" for a designed workout. ONE TAP saves: the score is pre-filled from the
// timer (the AMRAP's tally, the For Time's clock, the rounds done), last time's score for the same workout sits beside
// it with no judgement word, and each station can be written down in its own unit underneath, never required.
// Saving: the score (phone first, then the table), the circuit sets for kg × reps stations (marked, so progression
// skips them), and the workout's own cardio row under its name so the day reads done. The round is released only
// after that lands, as every Log session's is.
// ---------------------------------------------------------------------------

export function CircuitScoreSheet({ open, onOpenChange, profileId, config, summary, liveWeek, onSaved, releaseTimer = true }: {
  open: boolean
  onOpenChange: (open: boolean) => void
  profileId: string
  config: RoundConfig
  summary: RoundLogSummary | null
  liveWeek: number | null
  onSaved: (line: string) => void
  /** Logged without the timer (the workout screen's own road): whatever timer is running is not his circuit, so it stays. */
  releaseTimer?: boolean
}) {
  const timers = useTimers()
  const session = useActiveSession()
  const name = config.planned?.activity ?? 'Circuit'
  const date = config.planned?.date ?? session.date
  const format = circuitFormatOf(config)
  const key = sameWorkoutKey(format, config.stations ?? [])
  // LAST TIME FROM ANY PHONE: the table is read once when the sheet opens, and the line follows when it lands.
  const [synced, setSynced] = useState(0)
  useEffect(() => { let live = true; void syncCircuitScores(profileId).then(() => { if (live) setSynced(n => n + 1) }); return () => { live = false } }, [profileId])
  const last = useMemo(() => lastScoreFor(circuitScores(profileId), key, date), [profileId, key, date, open, synced])
  const [score, setScore] = useState<CircuitScore>(() => scoreFromTimer(config, summary))
  const [entries, setEntries] = useState<StationEntry[]>(() => stationEntriesFor(config))
  const [stationsOpen, setStationsOpen] = useState(false)
  const [effort, setEffort] = useState<EffortKey | null>(null)
  const [failed, setFailed] = useState(false)

  const valid = scoreIsValid(score)
  const save = () => {
    if (!valid) return
    const minutes = summary?.durationMinutes ?? Math.max(1, Math.round(config.workSeconds * config.rounds / 60))
    // THE STATIONS ONLY WHEN HE OPENED THEM: a pre-filled number he never saw is the design's, not what he did.
    const saved = saveCircuitScore({
      profileId, date, name, config, score, entries: stationsOpen ? entries : [], effort, minutes, liveWeek,
      logs: session.logs, logSet: session.logSet, nowIso: new Date().toISOString(),
    })
    if (!saved) { setFailed(true); return }
    if (releaseTimer) timers.reset()
    onSaved(`${W.saved} · ${name} · ${saved.line}`)
  }

  const stepper = (label: string, value: number, onChange: (n: number) => void, testid: string, min = 0, max = 200) => (
    <div className="flex items-center justify-between gap-3" data-testid={testid}>
      <span className="text-[0.875rem]">{label}</span>
      <div className="flex items-center gap-2">
        <button type="button" aria-label={`${label}: one less`} disabled={value <= min} onClick={() => onChange(Math.max(min, value - 1))}
          className="flex size-11 items-center justify-center rounded-full border border-[color:var(--hairline)] disabled:opacity-40"><Minus className="size-4" aria-hidden /></button>
        <span className="tabular-mono w-10 text-center text-[1.25rem] font-semibold" data-testid={`${testid}-value`}>{value}</span>
        <button type="button" aria-label={`${label}: one more`} disabled={value >= max} onClick={() => onChange(Math.min(max, value + 1))}
          className="flex size-11 items-center justify-center rounded-full border border-[color:var(--hairline)] disabled:opacity-40"><Plus className="size-4" aria-hidden /></button>
      </div>
    </div>
  )

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent data-testid="circuit-score-sheet">
        <DialogHeader>
          <DialogTitle className="pr-8">{`${name} · ${W.yourScore}`}</DialogTitle>
          <DialogDescription>{W.ask(format)}</DialogDescription>
        </DialogHeader>

        <div className="flex min-w-0 flex-col gap-3">
          {score.kind === 'amrap' && (<>
            {stepper(W.rounds, score.rounds, n => setScore({ ...score, rounds: n }), 'score-rounds')}
            {stepper(W.extraReps, score.reps, n => setScore({ ...score, reps: n }), 'score-reps', 0, 500)}
          </>)}
          {score.kind === 'fortime' && !score.capped && (
            <div className="flex items-center justify-between gap-3" data-testid="score-time">
              <span className="text-[0.875rem]">{W.time}</span>
              <div className="flex items-center gap-1.5">
                <input aria-label={W.minutes} inputMode="numeric" className="h-11 w-14 rounded-lg border border-[color:var(--hairline)] bg-transparent text-center tabular-mono text-[1.125rem]"
                  value={Math.floor(score.seconds / 60)} onChange={e => { const m = Math.max(0, Math.min(240, Number(e.target.value.replace(/\D/g, '')) || 0)); setScore({ kind: 'fortime', seconds: m * 60 + (score.seconds % 60) }) }} />
                <span>:</span>
                <input aria-label={W.seconds} inputMode="numeric" className="h-11 w-14 rounded-lg border border-[color:var(--hairline)] bg-transparent text-center tabular-mono text-[1.125rem]"
                  value={String(score.seconds % 60).padStart(2, '0')} onChange={e => { const sec = Math.max(0, Math.min(59, Number(e.target.value.replace(/\D/g, '')) || 0)); setScore({ kind: 'fortime', seconds: Math.floor(score.seconds / 60) * 60 + sec }) }} />
              </div>
            </div>
          )}
          {score.kind === 'fortime' && score.capped && (<>
            <p className="text-[0.8125rem] text-muted-foreground" data-testid="score-capped">{W.capped(score.capSeconds)}</p>
            {stepper(W.roundsFinished, score.rounds, n => setScore({ ...score, rounds: n }), 'score-rounds', 0, 50)}
          </>)}
          {score.kind === 'rounds' && stepper(W.roundsDone, score.rounds, n => setScore({ ...score, rounds: n }), 'score-rounds', 0, score.of ?? 200)}

          {/* TODAY BESIDE LAST TIME, never a judgement; a first time names only today. */}
          <p data-testid="score-compare" className="rounded-xl px-3 py-2.5 text-[0.9375rem] font-medium" style={{ background: 'var(--surface-raised)' }}>
            {compareLine(last?.score ?? null, score)}
          </p>

          <div>
            <p className="mb-1.5 text-[0.75rem] text-muted-foreground">{W.howHard}</p>
            <div className="flex gap-2" role="group" aria-label={W.howHard}>
              {EFFORTS.map(e => (
                <button key={e.key} type="button" aria-pressed={effort === e.key} data-testid={`score-effort-${e.key}`}
                  onClick={() => setEffort(effort === e.key ? null : e.key)}
                  className="min-h-11 flex-1 rounded-full border text-[0.8125rem]"
                  style={{ borderColor: effort === e.key ? 'var(--primary)' : 'var(--hairline)', color: effort === e.key ? 'var(--primary-text)' : undefined }}>
                  {e.label}
                </button>
              ))}
            </div>
          </div>

          {/* EACH STATION, OPTIONAL, AFTER THE SCORE: pre-filled from the design, in its own unit, never required. */}
          {entries.length > 0 && (
            <div>
              <button type="button" data-testid="score-stations-toggle" aria-expanded={stationsOpen} onClick={() => setStationsOpen(o => !o)}
                className="flex min-h-11 w-full items-center justify-between text-[0.8125rem] text-[color:var(--primary-text)]">
                {W.stationsToggle}
                <ChevronDown className={`size-4 transition-transform ${stationsOpen ? 'rotate-180' : ''}`} aria-hidden />
              </button>
              {stationsOpen && (
                <div className="mt-1 flex flex-col gap-2" data-testid="score-stations">
                  <p className="text-[0.75rem] text-muted-foreground">{W.stationsHint}</p>
                  {entries.map((e, k) => (
                    <div key={`${e.name}-${k}`} className="flex items-center justify-between gap-2" data-testid="score-station">
                      <span className="min-w-0 flex-1 truncate text-[0.8125rem]">{e.name}</span>
                      {e.unit === 'kg_reps' && (<>
                        <input aria-label={`${e.name} kg`} inputMode="decimal" data-testid="score-station-kg"
                          className="h-11 w-16 rounded-lg border border-[color:var(--hairline)] bg-transparent text-center tabular-mono"
                          value={e.kg ?? ''} onChange={ev => { const v = ev.target.value.replace(/[^\d.]/g, ''); setEntries(es => es.map((x, j) => j === k ? { ...x, kg: v === '' ? null : Number(v) } : x)) }} />
                        <span className="text-[0.75rem] text-muted-foreground">{STATION_UNIT_WORD.kg_reps}</span>
                      </>)}
                      <input aria-label={`${e.name} ${STATION_UNIT_WORD[e.unit === 'kg_reps' ? 'reps' : e.unit]}`} inputMode="numeric" data-testid="score-station-value"
                        className="h-11 w-16 rounded-lg border border-[color:var(--hairline)] bg-transparent text-center tabular-mono"
                        value={e.value ?? ''} onChange={ev => { const v = ev.target.value.replace(/\D/g, ''); setEntries(es => es.map((x, j) => j === k ? { ...x, value: v === '' ? null : Number(v) } : x)) }} />
                      <span className="w-8 text-[0.75rem] text-muted-foreground">{e.unit === 'kg_reps' ? 'reps' : STATION_UNIT_WORD[e.unit]}</span>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}

          {failed && <p role="alert" className="text-[0.8125rem] text-[color:var(--role-warn)]">{W.failed}</p>}
          <Button data-testid="score-save" disabled={!valid} onClick={save} className="min-h-12">{W.save}</Button>
        </div>
      </DialogContent>
    </Dialog>
  )
}
