// ---------------------------------------------------------------------------
// WATER, ANY AMOUNT (batch 1, 4 Dec 2026, his "Build as shown"; design docs/design/logging/water.png). Ashley: "Can
// they log water that isn't 250 ml? ... What if they accidentally log 3 500 ml cups ... can they undo all 3? Can they
// change their water target?" Chips (150 / 250 = a cup / 330 / 500 ml), an amount in ml, cups, glasses (both 250 ml)
// or UK fl oz; today's water as a list, each entry with a remove; an Undo that steps back through the last few
// changes (several removals in a row are one step, and come back together); the daily target right here.
//
// Every log and remove is water-store's local-first queue (the coach's log_water writes the same table), so it works
// with no signal and the offline badge carries anything unsent. The target is the profile column, saved at once, put
// back and said when it does not save.
// ---------------------------------------------------------------------------
import { useState } from 'react'
import { Droplet, Minus, Plus, Trash2 } from 'lucide-react'
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription } from '@/components/ui/dialog'
import { logWater, deleteLog, restoreLog, type WaterLogRow } from '@/lib/water-store'
import {
  WATER_CHIPS_ML, WATER_UNIT_LABEL, readWaterAmount, stepTarget, targetLabel, cupsLine, type WaterUnit,
} from '@/lib/water-units'
import { litres } from '@/lib/nutrition-week'
import { useWaterUnit } from '@/lib/water-unit-store'

/** One step the Undo can take back. */
type WaterStep = { kind: 'add'; row: WaterLogRow } | { kind: 'remove'; rows: WaterLogRow[] }

export function stepLine(s: WaterStep): string {
  if (s.kind === 'add') return `${s.row.amount_ml} ml added`
  const same = s.rows.every(r => r.amount_ml === s.rows[0].amount_ml)
  return same && s.rows.length > 1 ? `${s.rows.length} × ${s.rows[0].amount_ml} ml removed` : s.rows.length === 1 ? `${s.rows[0].amount_ml} ml removed` : `${s.rows.length} removed (${s.rows.reduce((t, r) => t + r.amount_ml, 0)} ml)`
}

const timeOf = (iso: string) => {
  const d = new Date(iso)
  return Number.isNaN(d.getTime()) ? '' : d.toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' })
}

export function WaterSheet({ open, onOpenChange, profileId, date, logs, onLogsChange, targetMl, onSaveTarget }: {
  open: boolean
  onOpenChange: (open: boolean) => void
  profileId: string
  date: string
  /** Today's logs as the screen holds them; the sheet changes them through onLogsChange after each write. */
  logs: WaterLogRow[]
  onLogsChange: (next: (logs: WaterLogRow[]) => WaterLogRow[]) => void
  targetMl: number
  /** Saves the target; resolves false when it did not save (the screen has put the old one back). */
  onSaveTarget: (ml: number) => Promise<boolean>
}) {
  const [amount, setAmount] = useState('')
  // HIS UNIT, CHOSEN ONCE (5 Dec 2026): the sheet opens on it, and picking another here changes the setting.
  const [unit, setUnit] = useWaterUnit()
  const [history, setHistory] = useState<WaterStep[]>([])
  const [error, setError] = useState<string | null>(null)
  const [targetError, setTargetError] = useState<string | null>(null)
  const total = logs.reduce((s, l) => s + l.amount_ml, 0)
  const typed = amount.trim() === '' ? null : readWaterAmount(amount, unit)

  const add = (ml: number) => {
    try {
      const row = logWater({ profileId, date, amountMl: ml, source: 'manual' })
      onLogsChange(ls => [...ls, row])
      setHistory(h => [...h, { kind: 'add', row }])
      setError(null)
    } catch (err) {
      console.error('Logging water failed:', err)
      setError("That didn't save on this phone. Try again.")
    }
  }
  const remove = (row: WaterLogRow) => {
    try {
      deleteLog(row)
      onLogsChange(ls => ls.filter(l => l.id !== row.id))
      // Removals in a row are one step: "3 × 500 ml removed · Undo" brings all three back.
      setHistory(h => {
        const last = h[h.length - 1]
        return last?.kind === 'remove' ? [...h.slice(0, -1), { kind: 'remove', rows: [...last.rows, row] }] : [...h, { kind: 'remove', rows: [row] }]
      })
      setError(null)
    } catch (err) {
      console.error('Removing water failed:', err)
      setError("That didn't come off. Try again.")
    }
  }
  const undo = () => {
    const last = history[history.length - 1]
    if (!last) return
    try {
      if (last.kind === 'add') {
        deleteLog(last.row)
        onLogsChange(ls => ls.filter(l => l.id !== last.row.id))
      } else {
        for (const r of last.rows) restoreLog(r)
        onLogsChange(ls => [...ls, ...last.rows].sort((a, b) => a.created_at.localeCompare(b.created_at)))
      }
      setHistory(h => h.slice(0, -1))
      setError(null)
    } catch (err) {
      console.error('Undoing water failed:', err)
      setError("That didn't undo. Try again.")
    }
  }
  const moveTarget = async (dir: 1 | -1) => {
    const next = stepTarget(targetMl, dir)
    if (next === targetMl) return
    setTargetError(null)
    if (!(await onSaveTarget(next))) setTargetError("Couldn't save that target. Check your connection and try again.")
  }

  const last = history[history.length - 1]
  const label = (t: string) => <p className="mb-2 mt-4 text-[0.625rem] font-semibold uppercase tracking-[.12em] text-text-tertiary">{t}</p>
  const water = 'var(--chart-3)'
  return (
    <Dialog open={open} onOpenChange={o => { if (!o) setHistory([]); onOpenChange(o) }}>
      <DialogContent className="max-h-[88vh] overflow-y-auto" data-testid="water-sheet">
        <DialogHeader><DialogTitle>Water</DialogTitle></DialogHeader>
        <div className="flex items-end justify-between gap-3">
          <p data-testid="water-total"><span className="tabular-mono text-[1.75rem] font-bold" style={{ color: water }}>{litres(total)}</span><span className="text-text-tertiary"> / {litres(targetMl)} L today</span></p>
          <DialogDescription className="pb-1 text-[0.75rem] text-text-tertiary">{cupsLine(total, targetMl)}</DialogDescription>
        </div>

        {label('Add')}
        <div className="flex flex-wrap gap-2" data-water-quick-add>
          {WATER_CHIPS_ML.map(ml => (
            <button key={ml} type="button" onClick={() => add(ml)} data-water-chip={ml}
              className="inline-flex h-11 items-center gap-1.5 rounded-full px-4 text-[0.8125rem] font-semibold"
              style={{ background: 'color-mix(in oklab, var(--chart-3) 15%, transparent)', color: water }}>
              <Droplet className="size-3.5" aria-hidden />+{ml} ml{ml === 250 ? ' · cup' : ''}
            </button>
          ))}
        </div>
        <div className="mt-3 flex gap-1 rounded-full p-1" style={{ background: 'var(--surface-base)', border: '1px solid var(--hairline)' }} role="radiogroup" aria-label="Unit" data-testid="water-units">
          {(Object.keys(WATER_UNIT_LABEL) as WaterUnit[]).map(u => (
            <button key={u} type="button" role="radio" aria-checked={unit === u} onClick={() => setUnit(u)} data-water-unit={u}
              className="flex h-10 min-w-0 flex-1 items-center justify-center rounded-full text-[0.8125rem] font-semibold"
              style={unit === u ? { background: 'color-mix(in oklab, var(--chart-3) 30%, transparent)', color: water } : { color: 'var(--text-tertiary)' }}>
              {WATER_UNIT_LABEL[u]}
            </button>
          ))}
        </div>
        <div className="mt-2 flex items-center gap-2">
          <input inputMode="decimal" value={amount} onChange={e => setAmount(e.target.value)} placeholder={`Amount in ${WATER_UNIT_LABEL[unit]}`} aria-label="Water amount" data-testid="water-amount"
            className="tabular-mono h-11 w-0 min-w-0 flex-1 rounded-2xl px-3 text-[1rem] font-bold" style={{ background: 'var(--surface-base)', border: '1px solid var(--hairline)' }} />
          <button type="button" disabled={!typed?.ok} data-testid="water-add-typed"
            onClick={() => { if (typed?.ok) { add(typed.ml); setAmount('') } }}
            className="flex h-11 shrink-0 items-center rounded-full px-5 text-[0.8125rem] font-bold disabled:opacity-40" style={{ background: water, color: '#0b1020' }}>
            Add
          </button>
        </div>
        <p className="mt-1 min-h-[1rem] text-[0.6875rem] text-text-tertiary" data-testid="water-typed-line">
          {typed ? (typed.ok ? typed.line : typed.reason) : unit === 'floz' ? 'UK fluid ounces, 28 ml each' : unit === 'cups' || unit === 'glasses' ? `A ${unit === 'cups' ? 'cup' : 'glass'} is 250 ml` : ''}
        </p>

        {last && (
          <div className="mt-2 flex min-h-[44px] items-center gap-2 rounded-2xl px-3 text-[0.8125rem]" style={{ background: 'color-mix(in oklab, var(--chart-3) 12%, transparent)' }} data-testid="water-undo-line" role="status">
            <span className="flex-1">{stepLine(last)}</span>
            <button type="button" onClick={undo} className="hit-slop-44 font-semibold underline" style={{ color: water }} data-water-undo>Undo</button>
          </div>
        )}
        {error && <p role="alert" className="mt-2 text-[0.8125rem] text-[color:var(--role-warn-text)]" data-testid="water-error">{error}</p>}

        {label('Today')}
        {logs.length === 0 && <p className="text-[0.8125rem] text-muted-foreground" data-testid="water-none">No water logged yet today.</p>}
        <ul data-testid="water-list">
          {logs.map(l => (
            <li key={l.id} className="flex min-h-[52px] items-center gap-3" style={{ borderTop: '1px solid var(--hairline)' }} data-water-log={l.amount_ml}>
              <Droplet className="size-4 shrink-0" style={{ color: water }} aria-hidden />
              <span className="min-w-0 flex-1">
                <span className="block text-[0.875rem] font-semibold">{l.amount_ml} ml</span>
                <span className="block text-[0.71875rem] text-text-tertiary">{timeOf(l.created_at)}{l.source === 'chat' ? ' · from the chat' : ''}</span>
              </span>
              <button type="button" onClick={() => remove(l)} aria-label={`Remove ${l.amount_ml} ml at ${timeOf(l.created_at)}`} data-water-remove
                className="flex size-11 shrink-0 items-center justify-center rounded-full" style={{ background: 'var(--surface-raised)' }}>
                <Trash2 className="size-4 text-text-tertiary" aria-hidden />
              </button>
            </li>
          ))}
        </ul>

        {label('Daily target')}
        <div className="flex items-center gap-3">
          <button type="button" aria-label="Lower the target by a cup" onClick={() => void moveTarget(-1)} data-water-target="down" className="flex size-11 items-center justify-center rounded-2xl" style={{ background: 'var(--surface-raised)' }}><Minus className="size-4" /></button>
          <span className="tabular-mono flex h-11 flex-1 items-center justify-center rounded-2xl text-[1rem] font-bold" style={{ background: 'var(--surface-base)' }} data-testid="water-target">{targetLabel(targetMl)}</span>
          <button type="button" aria-label="Raise the target by a cup" onClick={() => void moveTarget(1)} data-water-target="up" className="flex size-11 items-center justify-center rounded-2xl" style={{ background: 'var(--surface-raised)' }}><Plus className="size-4" /></button>
        </div>
        {targetError && <p role="alert" className="mt-2 text-[0.8125rem] text-[color:var(--role-warn-text)]" data-testid="water-target-error">{targetError}</p>}
      </DialogContent>
    </Dialog>
  )
}
