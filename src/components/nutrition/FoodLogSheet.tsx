// ---------------------------------------------------------------------------
// "LOG FOOD OR A DRINK" — Nutrition's round + (batch 1, 4 Dec 2026, his "Build as shown"; design
// docs/design/logging/food-*.png). Search the foods the app can count, quick chips, recent items; an amount in the
// food's own units; the meal he picks; the numbers before the tap. "It's not listed" asks the coach to estimate it
// (his 15 Nov "estimate when asked") or takes numbers he types (calories required, the rest optional).
//
// The same sheet edits an extra already logged (amount, meal) and removes it. Every write is meal-store's: an extra
// is an 'extra' event on the queue the chat's log_meal uses, so it works offline and the coach's totals see it.
// ---------------------------------------------------------------------------
import { useMemo, useState } from 'react'
import { Search, X, Plus, Minus, Clock, MessageCircle, ChevronRight } from 'lucide-react'
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription } from '@/components/ui/dialog'
import {
  QUICK_FOODS, searchFoods, pickerUnits, defaultAmount, amountStep, costFood, amountLabel, extraName, ownExtraName,
  readOwnNumbers, readRecent, rememberRecent, estimateAsk, findFood, defaultSlotFor, readExtraName, type RecentItem,
} from '@/lib/food-quick-log'
import { logExtraFood, queueVoidMealEvent, type MealEventRecord, type MealMacros, type MealSlotName } from '@/lib/meal-store'
import { SLOT_ORDER, SLOT_LABEL } from '@/components/MealPlan'
import { RING_COLOR } from '@/components/nutrition/NutritionRings'
import { setChatPrefill } from '@/lib/chat-prefill-store'
import { setFoodLogHandoff } from '@/lib/food-log-handoff'
import { tabHash } from '@/lib/app-route'

const cap = (s: string) => s.replace(/^./, c => c.toUpperCase())

import { onceUndo, type FoodLogDone } from '@/lib/food-log-line'

type Step = { kind: 'search' } | { kind: 'amount'; food: string } | { kind: 'own' }

export function FoodLogSheet({ open, onOpenChange, profileId, date, slots, minutesIntoDay, editingEvent, onDone }: {
  open: boolean
  onOpenChange: (open: boolean) => void
  profileId: string
  date: string
  /** The meals his day serves, in order; the chips offer these. */
  slots: MealSlotName[]
  /** The clock, for the meal a new log opens on (defaultSlotFor), held to a meal the day serves. */
  minutesIntoDay?: number
  /** An extra already logged: the sheet opens on its amount and meal, and offers Remove. */
  editingEvent?: MealEventRecord
  onDone: (done: FoodLogDone) => void
}) {
  const clockSlot = defaultSlotFor(minutesIntoDay ?? 12 * 60)
  const defaultSlot = slots.length === 0 || slots.includes(clockSlot) ? clockSlot : slots[slots.length - 1]
  const read = editingEvent ? readExtraName(editingEvent.mealName) : null
  const editing = editingEvent ? { event: editingEvent, food: read?.food ?? null, amount: read?.amount ?? 1, unit: read?.unit ?? 'g' } : undefined
  const startFood = editing?.food ?? null
  const [step, setStep] = useState<Step>(startFood ? { kind: 'amount', food: startFood } : editing ? { kind: 'own' } : { kind: 'search' })
  const [query, setQuery] = useState('')
  const [amount, setAmount] = useState(editing?.amount ?? 1)
  const [unit, setUnit] = useState(editing?.unit ?? 'g')
  const [slot, setSlot] = useState<MealSlotName>(editing?.event.slot ?? defaultSlot)
  const [own, setOwn] = useState(() => editing && !startFood
    ? { name: editing.event.mealName.replace(/ · your numbers$/, ''), kcal: String(editing.event.macros.kcal), protein: String(editing.event.macros.protein || ''), carbs: String(editing.event.macros.carbs || ''), fat: String(editing.event.macros.fat || '') }
    : { name: '', kcal: '', protein: '', carbs: '', fat: '' })
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const results = useMemo(() => searchFoods(query), [query])
  const recent = useMemo(() => (open ? readRecent() : []), [open])
  const offeredSlots = SLOT_ORDER.filter(s => slots.includes(s) || s === slot)

  const pick = (food: string, preferredUnit?: string, preset?: { amount: number; unit: string }) => {
    const d = preset ?? defaultAmount(food, preferredUnit)
    setAmount(d.amount); setUnit(d.unit); setError(null); setStep({ kind: 'amount', food })
  }

  /**
   * The one write (batch 1 review, 4 Dec 2026). The new entry goes on FIRST and the old one's removal is queued after
   * it, so an edit that fails part way never loses what he had logged: if anything throws, the new entry comes off and
   * the old one stays. Both are local-first, so nothing here waits on the signal; the offline badge carries what has
   * not been sent. The Undo it hands back runs once, however many times it is tapped.
   */
  const write = (name: string, macros: MealMacros, recentItem: RecentItem) => {
    setBusy(true); setError(null)
    let rec: MealEventRecord | null = null
    try {
      rec = logExtraFood(profileId, date, slot, name, macros)
      if (editing) queueVoidMealEvent(editing.event.clientId)
      rememberRecent(recentItem)
      const line = editing ? `${name.replace(' · ', ', ')} · ${macros.kcal} kcal, now under ${SLOT_LABEL[slot]}` : `${name} · ${macros.kcal} kcal logged to ${SLOT_LABEL[slot]}`
      const prev = editing?.event
      const added = rec
      onDone({
        line,
        undo: onceUndo(() => {
          queueVoidMealEvent(added.clientId)
          if (prev) logExtraFood(profileId, prev.date, prev.slot ?? slot, prev.mealName, prev.macros)
        }),
      })
      onOpenChange(false)
    } catch (err) {
      console.error('Logging a food failed:', err)
      if (rec) { try { queueVoidMealEvent(rec.clientId) } catch { /* nothing more to take back */ } }
      setError(editing ? "That didn't change on this phone. Your entry is as it was. Try again." : "That didn't save on this phone. Try again.")
    } finally {
      setBusy(false)
    }
  }

  const remove = () => {
    if (!editing) return
    setError(null)
    const ev = editing.event
    try {
      queueVoidMealEvent(ev.clientId)
    } catch (err) {
      console.error('Removing a food failed:', err)
      setError("It's still logged: that didn't save on this phone. Try again.")
      return
    }
    onDone({
      line: `${ev.mealName.replace(' · ', ', ')} removed`,
      undo: onceUndo(() => { logExtraFood(profileId, ev.date, ev.slot ?? slot, ev.mealName, ev.macros) }),
    })
    onOpenChange(false)
  }

  const askCoach = (what: string) => {
    const ask = estimateAsk(what, SLOT_LABEL[slot])
    setFoodLogHandoff({ profileId, date, slot, ask })
    setChatPrefill(ask)
    onOpenChange(false)
    window.location.hash = tabHash('chat')
  }

  const slotChips = (
    <div className="flex flex-wrap gap-2" role="radiogroup" aria-label="Add to which meal" data-testid="food-log-slots">
      {offeredSlots.map(s => (
        <button key={s} type="button" role="radio" aria-checked={slot === s} onClick={() => setSlot(s)} data-slot-chip={s}
          className="inline-flex h-11 items-center rounded-full px-4 text-[0.8125rem] font-semibold"
          style={slot === s ? { background: 'rgba(var(--glow-rgb), .20)', color: 'var(--primary-text)', border: '1px solid rgba(var(--glow-rgb), .55)' } : { background: 'var(--surface-raised)', border: '1px solid var(--hairline)' }}>
          {SLOT_LABEL[s]}
        </button>
      ))}
    </div>
  )
  const label = (t: string) => <p className="mb-2 mt-4 text-[0.625rem] font-semibold uppercase tracking-[.12em] text-text-tertiary">{t}</p>
  const errorLine = error && <p role="alert" className="mt-3 text-[0.8125rem] text-[color:var(--role-warn-text)]" data-testid="food-log-error">{error}</p>
  const primary = 'mt-4 flex h-12 w-full items-center justify-center rounded-2xl bg-primary text-[0.9375rem] font-bold text-primary-foreground disabled:opacity-50'

  let title = 'Log food or a drink'
  let body: React.ReactNode
  if (step.kind === 'search') {
    body = (
      <>
        <label className="flex h-12 items-center gap-2 rounded-2xl px-3" style={{ background: 'var(--surface-base)', border: '1px solid rgba(var(--glow-rgb), .45)' }}>
          <Search className="size-4 text-text-tertiary" aria-hidden />
          <input autoFocus value={query} onChange={e => setQuery(e.target.value)} placeholder="Search foods and drinks" aria-label="Search foods and drinks"
            className="h-full min-w-0 flex-1 bg-transparent text-[0.9375rem] outline-none" data-testid="food-log-search" />
          {query && <button type="button" onClick={() => setQuery('')} aria-label="Clear search" className="hit-slop-44"><X className="size-4 text-text-tertiary" /></button>}
        </label>
        {!query && (<>
          {label('Quick add')}
          <div className="flex flex-wrap gap-2">
            {QUICK_FOODS.filter(q => findFood(q.food)).map(q => (
              <button key={q.label} type="button" onClick={() => pick(q.food, q.unit)} data-quick-food={q.food}
                className="inline-flex h-11 items-center rounded-full px-4 text-[0.8125rem] font-semibold" style={{ background: 'var(--surface-raised)', border: '1px solid var(--hairline)' }}>
                {q.label}
              </button>
            ))}
          </div>
        </>)}
        {query.trim().length >= 2 && (<>
          {label('Foods')}
          {results.length === 0 && <p className="text-[0.8125rem] text-muted-foreground" data-testid="food-log-nomatch">Nothing like "{query.trim()}" in the food list.</p>}
          {results.map(name => {
            const d = defaultAmount(name)
            const c = costFood(name, d.amount, d.unit)
            return (
              <button key={name} type="button" onClick={() => pick(name)} data-food-result={name}
                className="flex min-h-[52px] w-full items-center gap-3 text-left" style={{ borderTop: '1px solid var(--hairline)' }}>
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-[0.875rem] font-semibold">{cap(name)}</span>
                  <span className="block truncate text-[0.71875rem] text-text-tertiary">{amountLabel(name, d.amount, d.unit)}</span>
                </span>
                {c && <span className="tabular-mono flex items-center gap-1.5 text-[0.8125rem]"><span className="size-2 rounded-[3px]" style={{ background: RING_COLOR.calories }} />{c.macros.kcal} kcal</span>}
                <ChevronRight className="size-4 text-text-tertiary" aria-hidden />
              </button>
            )
          })}
        </>)}
        {!query && recent.length > 0 && (<>
          {label('Recent')}
          {recent.map(r => {
            const name = r.kind === 'food' ? cap(r.food) : r.name
            const sub = r.kind === 'food' ? amountLabel(r.food, r.amount, r.unit) : 'your numbers'
            const kcal = r.kind === 'food' ? costFood(r.food, r.amount, r.unit)?.macros.kcal : r.macros.kcal
            return (
              <button key={`${r.kind}:${name}`} type="button" data-recent-food={name}
                onClick={() => (r.kind === 'food' ? pick(r.food, undefined, { amount: r.amount, unit: r.unit }) : (setOwn({ name: r.name, kcal: String(r.macros.kcal), protein: String(r.macros.protein || ''), carbs: String(r.macros.carbs || ''), fat: String(r.macros.fat || '') }), setStep({ kind: 'own' })))}
                className="flex min-h-[52px] w-full items-center gap-3 text-left" style={{ borderTop: '1px solid var(--hairline)' }}>
                <Clock className="size-4 shrink-0 text-text-tertiary" aria-hidden />
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-[0.875rem] font-semibold">{name}</span>
                  <span className="block truncate text-[0.71875rem] text-text-tertiary">{sub}</span>
                </span>
                {kcal != null && <span className="tabular-mono text-[0.8125rem]">{kcal} kcal</span>}
              </button>
            )
          })}
        </>)}
        <button type="button" onClick={() => { setOwn(o => ({ ...o, name: o.name || query.trim() })); setStep({ kind: 'own' }) }} data-testid="food-log-not-listed"
          className="mt-4 flex min-h-[48px] w-full items-center gap-2 rounded-2xl px-3 text-left text-[0.8125rem]" style={{ border: '1px dashed var(--hairline)' }}>
          <span className="flex-1 text-text-tertiary">Can't find it?</span>
          <span className="font-semibold text-primary-text">It's not listed</span><ChevronRight className="size-4 text-primary-text" aria-hidden />
        </button>
      </>
    )
  } else if (step.kind === 'amount') {
    const food = step.food
    title = cap(food)
    const units = pickerUnits(food, unit)
    const c = costFood(food, amount, unit)
    body = (
      <>
        <DialogDescription className="-mt-1 text-[0.75rem] text-text-tertiary">From the app's food list</DialogDescription>
        {label('How much')}
        <div className="flex items-center gap-3">
          <button type="button" aria-label="Less" onClick={() => setAmount(a => Math.max(amountStep(unit), +(a - amountStep(unit)).toFixed(2)))} className="flex size-12 shrink-0 items-center justify-center rounded-2xl" style={{ background: 'var(--surface-raised)' }}><Minus className="size-5" /></button>
          <input inputMode="decimal" value={String(amount)} onChange={e => { const n = Number(e.target.value.replace(',', '.')); setAmount(Number.isFinite(n) ? n : 0) }} aria-label={`How much ${food}`} data-testid="food-log-amount"
            className="tabular-mono h-12 w-0 min-w-0 flex-1 rounded-2xl text-center text-[1.375rem] font-bold" style={{ background: 'var(--surface-base)', border: '1px solid rgba(var(--glow-rgb), .45)' }} />
          <button type="button" aria-label="More" onClick={() => setAmount(a => +(a + amountStep(unit)).toFixed(2))} className="flex size-12 shrink-0 items-center justify-center rounded-2xl" style={{ background: 'var(--surface-raised)' }}><Plus className="size-5" /></button>
        </div>
        <div className="mt-2 flex flex-wrap gap-2" role="radiogroup" aria-label="Unit" data-testid="food-log-units">
          {units.map(u => (
            <button key={u.key} type="button" role="radio" aria-checked={unit === u.key} data-unit={u.key}
              onClick={() => { if (u.key === unit) return; setAmount(u.key === 'g' ? Math.round((costFood(food, amount, unit)?.grams ?? 100)) || 100 : 1); setUnit(u.key) }}
              className="inline-flex h-11 items-center rounded-full px-4 text-[0.8125rem] font-semibold"
              style={unit === u.key ? { background: 'rgba(var(--glow-rgb), .20)', color: 'var(--primary-text)', border: '1px solid rgba(var(--glow-rgb), .55)' } : { background: 'var(--surface-raised)', border: '1px solid var(--hairline)' }}>
              {u.label}
            </button>
          ))}
        </div>
        {label('Add to')}
        {slotChips}
        {c && (
          <div className="mt-5 grid grid-cols-4 gap-2 rounded-2xl p-3" style={{ background: 'var(--surface-raised)' }} data-testid="food-log-numbers">
            {([['kcal', String(c.macros.kcal), 'calories'], ['protein', `${c.macros.protein}g`, 'protein'], ['carbs', `${c.macros.carbs}g`, 'carbs'], ['fat', `${c.macros.fat}g`, 'fat']] as const).map(([l, v, k]) => (
              <div key={l} className="flex flex-col items-center">
                <span className="tabular-mono text-[1rem] font-bold">{v}</span>
                <span className="flex items-center gap-1 text-[0.6875rem] text-text-tertiary"><span className="size-2 rounded-[3px]" style={{ background: RING_COLOR[k] }} />{l}</span>
              </div>
            ))}
          </div>
        )}
        <p className="mt-2 text-[0.71875rem] text-text-tertiary">Counted as extra. Your planned meals stay as they are.</p>
        {errorLine}
        <button type="button" disabled={!c || busy} className={primary} data-testid="food-log-confirm"
          onClick={() => c && write(extraName(food, amount, unit), c.macros, { kind: 'food', food, amount, unit })}>
          {c ? `${editing ? 'Save' : 'Log'} ${amountLabel(food, amount, unit)} · ${c.macros.kcal} kcal` : 'Type an amount'}
        </button>
        {editing && <button type="button" onClick={remove} disabled={busy} className="mt-2 flex h-11 w-full items-center justify-center text-[0.875rem] font-semibold text-[color:var(--role-warn-text)]" data-testid="food-log-remove">Remove it</button>}
        {!editing && <button type="button" onClick={() => setStep({ kind: 'search' })} className="mt-1 flex h-11 w-full items-center justify-center text-[0.8125rem] text-text-tertiary">Back to search</button>}
      </>
    )
  } else {
    title = editing ? 'Your food' : "It's not listed"
    const read = readOwnNumbers(own)
    const field = (k: 'kcal' | 'protein' | 'carbs' | 'fat', l: string) => (
      <label className="flex flex-col">
        <input inputMode="decimal" value={own[k]} onChange={e => setOwn(o => ({ ...o, [k]: e.target.value }))} aria-label={l} data-own-field={k}
          className="tabular-mono h-12 w-full min-w-0 rounded-2xl text-center text-[1rem] font-bold" style={{ background: 'var(--surface-base)', border: '1px solid var(--hairline)' }} />
        <span className="mt-1 text-center text-[0.6875rem] text-text-tertiary">{l}</span>
      </label>
    )
    body = (
      <>
        {!editing && (<>
          <DialogDescription className="-mt-1 text-[0.8125rem] text-muted-foreground">Two ways to log something the food list doesn't have:</DialogDescription>
          {/* As tall as its words: a height or a least height here is all the sheet's grid gives it once the text is large. */}
          <button type="button" onClick={() => askCoach(own.name || query)} data-testid="food-log-ask-coach"
            className="mt-3 flex w-full items-center gap-3 rounded-2xl px-3 py-2.5 text-left" style={{ background: 'rgba(var(--glow-rgb), .10)', border: '1px solid rgba(var(--glow-rgb), .35)' }}>
            <MessageCircle className="size-5 shrink-0 text-primary-text" aria-hidden />
            <span className="min-w-0 flex-1">
              <span className="block text-[0.875rem] font-semibold">Ask the coach to estimate it</span>
              <span className="block text-[0.71875rem] text-text-tertiary">It shows its estimate and what it assumed before anything is logged</span>
            </span>
            <ChevronRight className="size-4 shrink-0 text-text-tertiary" aria-hidden />
          </button>
          {label('Or type its numbers (from the pack or the menu)')}
        </>)}
        <div className="flex flex-col gap-2">
          <input value={own.name} onChange={e => setOwn(o => ({ ...o, name: e.target.value }))} placeholder="What it is" aria-label="What it is" data-own-field="name"
            className="h-12 w-full rounded-2xl px-3 text-[0.9375rem]" style={{ background: 'var(--surface-base)', border: '1px solid var(--hairline)' }} />
          <div className="grid grid-cols-4 gap-2">{field('kcal', 'kcal')}{field('protein', 'protein g')}{field('carbs', 'carbs g')}{field('fat', 'fat g')}</div>
          <p className="text-[0.71875rem] text-text-tertiary">Only calories are needed. Kept in Recent on this phone for next time.</p>
        </div>
        {label('Add to')}
        {slotChips}
        {(error || (!read.ok && own.kcal.trim() !== '')) && <p role="alert" className="mt-3 text-[0.8125rem] text-[color:var(--role-warn-text)]" data-testid="food-log-error">{error ?? (!read.ok ? read.reason : '')}</p>}
        <button type="button" disabled={!read.ok || busy} className={primary} data-testid="food-log-own-confirm"
          onClick={() => read.ok && write(ownExtraName(read.name), read.macros, { kind: 'own', name: read.name, macros: read.macros })}>
          {read.ok ? `${editing ? 'Save' : 'Log it'} · ${read.macros.kcal} kcal` : 'Add a name and calories'}
        </button>
        {editing && <button type="button" onClick={remove} disabled={busy} className="mt-2 flex h-11 w-full items-center justify-center text-[0.875rem] font-semibold text-[color:var(--role-warn-text)]" data-testid="food-log-remove">Remove it</button>}
        {!editing && <button type="button" onClick={() => setStep({ kind: 'search' })} className="mt-1 flex h-11 w-full items-center justify-center text-[0.8125rem] text-text-tertiary">Back to search</button>}
      </>
    )
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[88vh] overflow-y-auto" data-testid="food-log-sheet" data-step={step.kind}>
        <DialogHeader><DialogTitle>{title}</DialogTitle></DialogHeader>
        {step.kind === 'search' && <DialogDescription className="sr-only">Search the food list, or log something it doesn't have.</DialogDescription>}
        {body}
      </DialogContent>
    </Dialog>
  )
}
