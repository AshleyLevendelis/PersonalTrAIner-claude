// ---------------------------------------------------------------------------
// THE EXTRAS UNDER A MEAL (batch 1, 4 Dec 2026, his "a logged food goes under the meal he picks"): each food or drink
// he logged himself from Nutrition's +, with its amount and calories, and a pencil that opens the same sheet to change
// the amount, move it to another meal or remove it; what it did is said in Nutrition's one read-back line, with Undo. Reads the meal store's own snapshot, so a log
// from the + or a void from anywhere moves these rows in the same tick.
// ---------------------------------------------------------------------------
import { Suspense, useEffect, useState } from 'react'
import { Pencil } from 'lucide-react'
import { lazyWithReload } from '@/lib/chunk-reload'
import { extrasBySlot, getLedgerSnapshot, subscribeMealStore, type MealEventRecord, type MealSlotName } from '@/lib/meal-store'
import { RING_COLOR } from '@/components/nutrition/NutritionRings'
import { setFoodLogLine } from '@/lib/food-log-line'

const FoodLogSheet = lazyWithReload(() => import('./FoodLogSheet').then(m => ({ default: m.FoodLogSheet })))

/** The day's extras by meal, kept current from the store's snapshot. */
export function useExtras(profileId: string | undefined, date: string | undefined): Partial<Record<MealSlotName, MealEventRecord[]>> {
  const read = () => {
    const snap = profileId && date ? getLedgerSnapshot(profileId, date) : null
    return snap ? extrasBySlot(snap.events) : {}
  }
  const [extras, setExtras] = useState(read)
  useEffect(() => {
    setExtras(read())
    return subscribeMealStore(() => setExtras(read()))
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [profileId, date])
  return extras
}

export function ExtrasRows({ profileId, date, slot, slots, events }: {
  profileId: string
  date: string
  slot: MealSlotName
  slots: MealSlotName[]
  events: MealEventRecord[]
}) {
  const [editing, setEditing] = useState<MealEventRecord | null>(null)
  if (events.length === 0 && !editing) return null
  return (
    <div data-extras-for={slot}>
      {events.map(e => {
        const at = e.mealName.lastIndexOf(' · ')
        const name = at < 0 ? e.mealName : e.mealName.slice(0, at)
        const said = at < 0 ? '' : e.mealName.slice(at + 3)
        return (
          <div key={e.clientId} className="flex min-h-[52px] items-center gap-3 pl-[38px] pr-1" style={{ borderTop: '1px solid var(--hairline)' }} data-extra-row={e.clientId}>
            <span className="min-w-0 flex-1">
              <span className="block truncate text-[0.875rem] font-semibold">+ {name}</span>
              <span className="block truncate text-[0.71875rem] text-text-tertiary">Extra{said ? ` · ${said}` : ''}</span>
            </span>
            <span className="tabular-mono flex items-center gap-1.5 text-[0.8125rem]"><span className="size-2 rounded-[3px]" style={{ background: RING_COLOR.calories }} aria-hidden />{Math.round(e.macros.kcal)} kcal</span>
            <button type="button" onClick={() => setEditing(e)} aria-label={`Change or remove ${name}`} data-extra-edit
              className="flex size-11 shrink-0 items-center justify-center rounded-full" style={{ background: 'var(--surface-raised)' }}>
              <Pencil className="size-3.5" aria-hidden />
            </button>
          </div>
        )
      })}
      {editing && (
        <Suspense fallback={null}>
          <FoodLogSheet open onOpenChange={o => { if (!o) setEditing(null) }} profileId={profileId} date={date} slots={slots}
            editingEvent={editing}
            onDone={setFoodLogLine} />
        </Suspense>
      )}
    </div>
  )
}
