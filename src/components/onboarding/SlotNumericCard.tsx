import { useEffect, useRef, useState, type ReactElement } from 'react'
import { WORKING_WEIGHT_LIFTS, liftAsStored, liftSetProblem } from '@/lib/coach-voice'
import { LIFT_SET_MAX_REPS } from '@/lib/working-weight'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import {
  getSlotDef,
  numericGroupFor,
  isSlotApplicable,
  isSlotRequired,
  canDeclineSlot,
  type OnboardingSlotValues,
  type SlotKey,
} from '@/lib/onboarding-slots'

// ---------------------------------------------------------------------------
// The numeric counterpart to SlotChipsCard.
//
// Age, height and weight are bounded fields the plan can be built without.
// In chat they had NO control at all:
// present_slot marked a card for them, but the chips component draws only
// closed-set options and returned null for anything numeric, so the question
// fell through to free text. The bounds then went unchecked until the very
// end, and a mistyped height reached the calorie maths as a real number.
//
// Rendered as a group (see numericGroupFor) because that is how they're asked
// — one card, one Save, one turn.
//
// Validation is the slot definition's own `validate`, so this control can
// never accept a value the engine would reject; the bounds shown in the hint
// are the same numbers the check uses, rather than a second copy to drift.
//
// "Prefer not to say" exists because optional used to mean "the plan can be
// built without it" everywhere EXCEPT here — with no way to say no, a user
// who wouldn't give a weight could never finish. See canDeclineSlot.
// ---------------------------------------------------------------------------

/**
 * Units, by slot. Deliberately not derived from the question text: the
 * grouped cards put three fields under one question, so only one of them
 * could ever have taken its unit from the sentence above.
 */
import { measureParserFor, todayLocal, ageOn, birthDateBounds, weightParts, heightParts, weightText, heightText, sayWeight, sayHeight, type WeightUnit, type HeightUnit } from '@/lib/body-units'

const WEIGHT_UNITS: { unit: WeightUnit; label: string }[] = [{ unit: 'kg', label: 'kg' }, { unit: 'lb', label: 'lb' }, { unit: 'st', label: 'st & lb' }]
const HEIGHT_UNITS: { unit: HeightUnit; label: string }[] = [{ unit: 'cm', label: 'cm' }, { unit: 'ft', label: 'ft & in' }]

const UNIT: Record<string, string | undefined> = {
  // kg, or pounds when they type "lb" (19 Oct 2026). A bare number is kg.
  knownSquatKg: 'kg or lb',
  knownBenchKg: 'kg or lb',
  knownDeadliftKg: 'kg or lb',
}

/**
 * The fields that accept another unit, and MUST therefore not be
 * `type="number"`.
 *
 * A number input physically cannot hold `5'10"` or `13st` — the browser
 * discards the apostrophe and the letters — so accepting feet and stone in
 * body-units.ts would have been dead code on the card, which is the main way
 * anyone answers this. Caught by reading the input, not by testing the parser:
 * every unit test passed while the field it feeds could not have received a
 * single one of those strings.
 *
 * These get `type="text"` with a numeric-ish keypad hint. The app's own
 * bounds still apply after conversion, so nothing is loosened — only the
 * browser's character filter, which was the thing in the way.
 */
const ACCEPTS_UNITS = new Set(['knownSquatKg', 'knownBenchKg', 'knownDeadliftKg'])

// WHICH LIFT, BY THE NAME ON THE BAR (his report, 11 Nov 2026: "which exercises exactly"): a box labelled "Squat"
// did not say back squat on a barbell, and the number sets that lift's starting weight.
const CARD_LABEL: Record<string, string | undefined> = WORKING_WEIGHT_LIFTS

// No example number on a lift box: a figure there is one somebody might copy
// onto the bar, and these numbers set the starting weight.
const LIFT_PLACEHOLDER = 'Weight: kg, or add lb'
const PLACEHOLDER: Record<string, string> = {
  knownSquatKg: LIFT_PLACEHOLDER,
  knownBenchKg: LIFT_PLACEHOLDER,
  knownDeadliftKg: LIFT_PLACEHOLDER,
}

// WHAT HE TYPED SURVIVES A REDRAW (his fresh setup, 21 Dec 2026): date of birth, height and weight were filled in and
// the same card came back EMPTY on the next screen, so he typed "age 37, height 178, weight 86" instead. A Save
// records them (driven: verify:onboarding-live-dec21 §5), so what lost them was the card being drawn afresh before
// Save (the app reloaded or remounted it on the phone; the boxes lived only in the card). The boxes are now kept on
// the phone, per question, until Save, and a fresh card starts from them. Never on a change from the summary, which
// starts from the recorded answer.
const NUMERIC_DRAFT_KEY = 'fitplan_onboarding_numeric_draft'
interface NumericDraft { draft?: Record<string, string>; dob?: string; weightUnit?: WeightUnit; heightUnit?: HeightUnit; weightBoxes?: [string, string]; heightBoxes?: [string, string]; liftBoxes?: Record<string, [string, string]> }
function readNumericDraft(key: string): NumericDraft {
  try { const all = JSON.parse(localStorage.getItem(NUMERIC_DRAFT_KEY) || '{}'); return (all && typeof all === 'object' && all[key]) || {} } catch { return {} }
}
function writeNumericDraft(key: string, d: NumericDraft | null) {
  try {
    const all = JSON.parse(localStorage.getItem(NUMERIC_DRAFT_KEY) || '{}') || {}
    if (d) all[key] = d; else delete all[key]
    if (Object.keys(all).length) localStorage.setItem(NUMERIC_DRAFT_KEY, JSON.stringify(all)); else localStorage.removeItem(NUMERIC_DRAFT_KEY)
  } catch { /* the boxes still work; only the redraw loses them */ }
}

export function SlotNumericCard({
  slotKey,
  values,
  confirmed,
  resolved,
  busy,
  editing = false,
  onResolve,
}: {
  slotKey: string
  values: OnboardingSlotValues
  confirmed: ReadonlySet<string>
  resolved: boolean
  busy: boolean
  /**
   * The user re-opened this from the review to CHANGE an answer. Shows the
   * one slot they asked to change, even though it's already confirmed —
   * without this the confirmed-filter below leaves the card with no fields.
   */
  editing?: boolean
  onResolve: (entries: { key: SlotKey; raw: string }[]) => void
}) {
  const def = getSlotDef(slotKey)
  const fields = (editing ? (def ? [def] : []) : (def ? numericGroupFor(def.key) : []).map(k => getSlotDef(k)!))
    .filter(d => d.control === 'numeric' && isSlotApplicable(d, values) && (editing || !confirmed.has(d.key)))

  // CHANGING AN ANSWER STARTS FROM THE ANSWER (QA round 3, 8 Nov 2026): a row tapped on the summary opened an empty
  // box, while a single-choice change shows the current pick. The box holds what is recorded, ready to edit.
  const kept = useRef<NumericDraft>(editing ? {} : readNumericDraft(slotKey))
  const [draft, setDraft] = useState<Record<string, string>>(() => editing
    ? Object.fromEntries(fields.map(d => [d.key, values[d.key] == null || values[d.key] === '' ? '' : String(values[d.key])]))
    : (kept.current.draft ?? {}))
  const [showErrors, setShowErrors] = useState(false)
  // A LIFT IS A SET: a weight box and a reps box (his ruling, 11 Nov 2026, "Weight and reps"). The two are written
  // as the text the lift reader already takes ("100 x 5"), so the card, the coach's route and the receipt agree.
  const [liftBoxes, setLiftBoxes] = useState<Record<string, [string, string]>>(() => kept.current.liftBoxes ?? {})
  const liftBoxesOf = (k: SlotKey): [string, string] => liftBoxes[k] ?? ['', '']

  // AGE, HEIGHT AND WEIGHT HAVE THEIR OWN CONTROLS (Ashley, 9 Nov 2026): a date picker for the date of birth, and a
  // unit toggle beside the weight and the height boxes. Each writes the text the slot's parser already reads, so the
  // number stored, the receipt ("from 5'10\"") and the bounds are what typing it gave.
  const today = todayLocal()
  // Changing the answer from the summary starts from the date of birth already picked.
  const [dob, setDob] = useState(() => (editing && typeof values.dateOfBirth === 'string' ? values.dateOfBirth : (kept.current.dob ?? '')))
  const [weightUnit, setWeightUnit] = useState<WeightUnit>(() => kept.current.weightUnit ?? 'kg')
  const [heightUnit, setHeightUnit] = useState<HeightUnit>(() => kept.current.heightUnit ?? 'cm')
  const [weightBoxes, setWeightBoxes] = useState<[string, string]>(() => kept.current.weightBoxes ?? [draft.weightKg ?? '', ''])
  const [heightBoxes, setHeightBoxes] = useState<[string, string]>(() => kept.current.heightBoxes ?? [draft.heightCm ?? '', ''])
  // Kept as he types; cleared on Save, and once the card is answered.
  useEffect(() => {
    if (editing) return
    if (resolved) { writeNumericDraft(slotKey, null); return }
    const any = !!dob || weightBoxes.some(Boolean) || heightBoxes.some(Boolean) || Object.values(draft).some(Boolean) || Object.values(liftBoxes).some(b => b.some(Boolean))
    writeNumericDraft(slotKey, any ? { draft, dob, weightUnit, heightUnit, weightBoxes, heightBoxes, liftBoxes } : null)
  }, [editing, resolved, slotKey, draft, dob, weightUnit, heightUnit, weightBoxes, heightBoxes, liftBoxes])
  /**
   * Switching unit carries what is in the boxes across, converted, rather than emptying them. QA, 10 Nov 2026, two more
   * rules: (1) a box that does not read as a weight is NOT emptied by a switch (it was, silently); the unit stays and a
   * line says why; (2) flicking through the units does not drift the number (80 kg came back 79.8 via lb and st): while
   * the boxes still hold what the last switch wrote, the next switch converts the number they were converted FROM.
   */
  const [unitNote, setUnitNote] = useState<{ key: 'weightKg' | 'heightCm'; text: string } | null>(null)
  const exact = useRef<{ weight?: { boxes: string; value: number }; height?: { boxes: string; value: number } }>({})
  const switchWeight = (u: WeightUnit) => {
    const typed = weightText(weightUnit, weightBoxes)
    const kept = exact.current.weight
    const value = kept && kept.boxes === `${weightUnit}|${weightBoxes.join('|')}` ? kept.value : measureParserFor('weightKg')?.(typed)?.value
    if (value == null && typed !== '') { setUnitNote({ key: 'weightKg', text: 'That weight doesn’t read right yet — fix it, then change the unit.' }); return }
    setUnitNote(null)
    const next = value == null ? ['', ''] as [string, string] : weightParts(value, u)
    setWeightUnit(u)
    setWeightBoxes(next)
    if (value != null) exact.current.weight = { boxes: `${u}|${next.join('|')}`, value }
  }
  const switchHeight = (u: HeightUnit) => {
    const typed = heightText(heightUnit, heightBoxes)
    const kept = exact.current.height
    const value = kept && kept.boxes === `${heightUnit}|${heightBoxes.join('|')}` ? kept.value : measureParserFor('heightCm')?.(typed)?.value
    if (value == null && typed !== '') { setUnitNote({ key: 'heightCm', text: 'That height doesn’t read right yet — fix it, then change the unit.' }); return }
    setUnitNote(null)
    const next = value == null ? ['', ''] as [string, string] : heightParts(value, u)
    setHeightUnit(u)
    setHeightBoxes(next)
    if (value != null) exact.current.height = { boxes: `${u}|${next.join('|')}`, value }
  }
  /** Digits and one decimal point only: a number box also takes "e" and "-", and "1e2" was stored as text. */
  const digits = (v: string) => v.replace(/[^0-9.]/g, '').replace(/(\..*)\./g, '$1')

  if (!def || def.control !== 'numeric' || resolved || fields.length === 0) return null

  const rawOf = (k: SlotKey): string => {
    if (k === 'age') { const a = dob ? ageOn(dob, today) : null; return dob ? (a == null ? 'x' : String(a)) : (draft.age ?? '') }
    if (k === 'weightKg') return weightText(weightUnit, weightBoxes)
    if (k === 'heightCm') return heightText(heightUnit, heightBoxes)
    if (ACCEPTS_UNITS.has(k)) {
      const [w, r] = liftBoxesOf(k).map(v => v.trim())
      return w === '' && r === '' ? '' : `${w} x ${r}`
    }
    return draft[k] ?? ''
  }
  // Blank is allowed only where the answer isn't required — a known-lift
  // number can be left out, an age cannot.
  const isOk = (d: (typeof fields)[number]) => {
    const raw = rawOf(d.key).trim()
    if (raw === '') return !isSlotRequired(d, values)
    // VALIDATE WHAT WILL BE STORED, NOT WHAT WAS TYPED. `validate` is
    // isNumberIn(100, 250) against the raw string, so it rejected "5'10"
    // outright — the card said "Give a number between 100 and 250" and the
    // converter downstream never saw it. Third layer in the way of the same
    // feature, after type="number" and the label; only driving the real field
    // found any of them, because the parser's own tests all passed throughout.
    const measure = measureParserFor(d.key)
    const parsed = measure?.(raw)
    // A lift is only ever taken from a set the reader understood: a weight with no reps is asked about, never kept.
    if (ACCEPTS_UNITS.has(d.key) && !parsed) return false
    return d.validate(parsed ? String(parsed.value) : raw)
  }
  /** What is wrong with one lift's two boxes, said where it happened. Null when they are fine or both empty. */
  const liftProblem = (d: (typeof fields)[number]): string | null => {
    const [w, r] = liftBoxesOf(d.key).map(v => v.trim())
    if (w === '' && r === '') return null
    if (w === '') return liftSetProblem('weight')
    if (r === '') return liftSetProblem('reps')
    const reps = Number(r)
    if (!Number.isInteger(reps) || reps < 1 || reps > LIFT_SET_MAX_REPS) return liftSetProblem('too_many')
    return isOk(d) ? null : liftSetProblem('unread')
  }
  const allOk = fields.every(isOk)
  // Every field on this card can be refused, so the card can offer a refusal.
  // Mixed cards (some required) deliberately get no button: a partial decline
  // would leave the required one unanswered with nothing saying so.
  const declinable = fields.every(d => canDeclineSlot(d, values))
  const allBlank = fields.every(d => rawOf(d.key).trim() === '')

  // ONE BODY ANSWER: the date picker, or a box (two for stone and for feet) with its unit toggle. A plain function, not
  // a component declared in here: a component made fresh each render remounts its boxes and drops the keyboard per key.
  const bodyField = (d: (typeof fields)[number], bad: boolean, off: boolean, blank: boolean) => {
    const box = 'h-11 min-w-0 flex-1'
    const toggle = <U extends string>(units: { unit: U; label: string }[], current: U, pick: (u: U) => void) => (
      <div role="group" aria-label={`${d.shortLabel} unit`} className="flex shrink-0 overflow-hidden rounded-xl border border-border">
        {units.map(u => (
          <button key={u.unit} type="button" data-unit={u.unit} aria-pressed={current === u.unit} disabled={off}
            onClick={() => { if (current !== u.unit) pick(u.unit) }}
            className={`min-h-[44px] min-w-[44px] px-2.5 text-xs font-semibold ${current === u.unit ? 'bg-primary text-primary-foreground' : 'text-muted-foreground'}`}>
            {u.label}
          </button>
        ))}
      </div>
    )
    // Each box says its own unit inside it, so "13" and "2" still read as stone and pounds once the hints are gone.
    const withUnit = (unit: string, input: ReactElement) => (
      <div className="relative min-w-0 flex-1">
        {input}
        <span aria-hidden data-box-unit={unit} className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-xs text-muted-foreground">{unit}</span>
      </div>
    )
    let control: ReactElement
    let hint: string | null = null
    let limits = ''
    if (d.key === 'age') {
      const { min, max } = birthDateBounds(today, d.min ?? 13, d.max ?? 100)
      const age = dob ? ageOn(dob, today) : null
      hint = age != null ? `That makes you ${age}.` : (editing && draft.age ? `Recorded as ${draft.age}. Pick your date of birth to change it.` : null)
      limits = `Pick a date of birth that makes you between ${d.min} and ${d.max}.`
      control = (
        <Input id="slot-age" type="date" min={min} max={max} value={dob} disabled={off} aria-describedby="slot-age-hint"
          onChange={e => setDob(e.target.value)} className={`${box} ${bad ? 'border-destructive' : ''}`} />
      )
    } else if (d.key === 'weightKg') {
      const two = weightUnit === 'st'
      limits = `Give a weight between ${sayWeight(d.min ?? 25, weightUnit)} and ${sayWeight(d.max ?? 350, weightUnit)}.`
      control = (
        <div className="flex items-center gap-2">
          {withUnit(two ? 'st' : weightUnit, <Input id="slot-weightKg" type="number" inputMode="decimal" value={weightBoxes[0]} disabled={off} aria-label={two ? 'Weight, stone' : `Weight, ${weightUnit}`}
            // NO EXAMPLE NUMBER IN THE BOX (beta prep, 1 Dec 2026): a grey "87" beside "kg" read as an answer already
            // filled in. The unit inside the box and the label say what to type.
            onChange={e => { setUnitNote(null); setWeightBoxes([digits(e.target.value), weightBoxes[1]]) }} className={`${box} pr-9 ${bad ? 'border-destructive' : ''}`} />)}
          {two && withUnit('lb', <Input id="slot-weightKg-lb" type="number" inputMode="decimal" value={weightBoxes[1]} disabled={off} aria-label="Weight, pounds"
            onChange={e => { setUnitNote(null); setWeightBoxes([weightBoxes[0], digits(e.target.value)]) }} className={`${box} pr-9 ${bad ? 'border-destructive' : ''}`} />)}
          {toggle(WEIGHT_UNITS, weightUnit, switchWeight)}
        </div>
      )
    } else {
      const two = heightUnit === 'ft'
      limits = `Give a height between ${sayHeight(d.min ?? 100, heightUnit)} and ${sayHeight(d.max ?? 250, heightUnit)}.`
      control = (
        <div className="flex items-center gap-2">
          {withUnit(two ? 'ft' : 'cm', <Input id="slot-heightCm" type="number" inputMode="numeric" value={heightBoxes[0]} disabled={off} aria-label={two ? 'Height, feet' : 'Height, cm'}
            onChange={e => { setUnitNote(null); setHeightBoxes([digits(e.target.value), heightBoxes[1]]) }} className={`${box} pr-9 ${bad ? 'border-destructive' : ''}`} />)}
          {two && withUnit('in', <Input id="slot-heightCm-in" type="number" inputMode="decimal" value={heightBoxes[1]} disabled={off} aria-label="Height, inches"
            onChange={e => { setUnitNote(null); setHeightBoxes([heightBoxes[0], digits(e.target.value)]) }} className={`${box} pr-9 ${bad ? 'border-destructive' : ''}`} />)}
          {toggle(HEIGHT_UNITS, heightUnit, switchHeight)}
        </div>
      )
    }
    return (
      <div key={d.key} className="space-y-1" data-body-field={d.key}>
        <label className="text-xs text-muted-foreground" htmlFor={`slot-${d.key}`}>{d.key === 'age' ? 'Date of birth' : d.shortLabel}</label>
        {control}
        {hint && !bad && <p id="slot-age-hint" className="text-[0.6875rem] text-muted-foreground" data-testid="slot-age-hint">{hint}</p>}
        {unitNote?.key === d.key && <p className="text-[0.6875rem] text-destructive" data-testid="unit-note">{unitNote.text}</p>}
        {bad && <p className="text-[0.6875rem] text-destructive">{blank ? `${d.key === 'age' ? 'Your date of birth' : d.shortLabel} is needed to build your plan.` : limits}</p>}
      </div>
    )
  }

  return (
    <div data-slot-card={def.key} className={`mt-2 space-y-2 ${busy ? 'pointer-events-none opacity-60' : ''}`}>
      {fields.map(d => {
        const bad = showErrors && !isOk(d)
        if (d.key === 'age' || d.key === 'weightKg' || d.key === 'heightCm') {
          return bodyField(d, bad, busy, rawOf(d.key).trim() === '')
        }
        if (ACCEPTS_UNITS.has(d.key)) {
          const [w, r] = liftBoxesOf(d.key)
          const problem = showErrors ? liftProblem(d) : null
          const name = CARD_LABEL[d.key] ?? d.shortLabel
          const stored = editing && values[d.key] != null && values[d.key] !== '' ? liftAsStored(values[d.key] as number | string) : null
          return (
            <div key={d.key} className="space-y-1" data-lift-field={d.key}>
              <label className="text-xs text-muted-foreground" htmlFor={`slot-${d.key}`}>
                {name}<span className="text-muted-foreground/70"> ({UNIT[d.key]})</span>
              </label>
              <div className="flex items-center gap-2">
                <Input id={`slot-${d.key}`} type="text" inputMode="text" value={w} disabled={busy} placeholder={PLACEHOLDER[d.key]}
                  aria-label={`${name}, weight`}
                  onChange={e => setLiftBoxes(prev => ({ ...prev, [d.key]: [e.target.value, liftBoxesOf(d.key)[1]] }))}
                  className={`h-11 min-w-0 flex-1 ${problem ? 'border-destructive' : ''}`} />
                <span aria-hidden className="text-sm text-muted-foreground">×</span>
                <Input id={`slot-${d.key}-reps`} type="number" inputMode="numeric" min={1} max={LIFT_SET_MAX_REPS} value={r} disabled={busy} placeholder="Reps"
                  aria-label={`${name}, reps`}
                  onChange={e => setLiftBoxes(prev => ({ ...prev, [d.key]: [liftBoxesOf(d.key)[0], digits(e.target.value).replace(/\..*$/, '')] }))}
                  className={`h-11 w-24 shrink-0 ${problem ? 'border-destructive' : ''}`} />
              </div>
              {stored && !problem && <p className="text-[0.6875rem] text-muted-foreground" data-testid="lift-stored">Recorded as {stored}. Type a set to change it.</p>}
              {problem && <p className="text-[0.6875rem] text-destructive" data-testid="lift-problem">{problem}</p>}
            </div>
          )
        }
        return (
          <div key={d.key} className="space-y-1">
            {/* The unit lives on the LABEL, not only in the coach's sentence.
                A field labelled "Height" whose placeholder reads "100–250" is
                asking for a number in a unit the user has to remember from a
                message that has since scrolled — and the three barbell fields
                are on one card, so the sentence naming kg belongs to only one
                of them. */}
            <label className="text-xs text-muted-foreground" htmlFor={`slot-${d.key}`}>
              {/* The slot's own unit where this card has nothing richer to
                  say — the three load ceilings were missing from the map
                  above and so asked for "Heaviest dumbbells" in no unit. */}
              {CARD_LABEL[d.key] ?? d.shortLabel}{(UNIT[d.key] ?? d.unit) ? <span className="text-muted-foreground/70"> ({UNIT[d.key] ?? d.unit})</span> : null}
            </label>
            <Input
              id={`slot-${d.key}`}
              // Numeric keypad on a phone, and the browser's own guard rails
              // agree with the slot definition's bounds.
              type={ACCEPTS_UNITS.has(d.key) ? 'text' : 'number'}
              inputMode={ACCEPTS_UNITS.has(d.key) ? 'text' : 'numeric'}
              min={ACCEPTS_UNITS.has(d.key) ? undefined : d.min}
              max={ACCEPTS_UNITS.has(d.key) ? undefined : d.max}
              value={rawOf(d.key)}
              disabled={busy}
              placeholder={PLACEHOLDER[d.key] ?? (d.min != null ? `${d.min}–${d.max}` : '')}
              onChange={e => setDraft(prev => ({ ...prev, [d.key]: e.target.value }))}
              className={`h-11 ${bad ? 'border-destructive' : ''}`}
            />
            {bad && (
              <p className="text-[0.6875rem] text-destructive">
                {rawOf(d.key).trim() === ''
                  ? `${d.shortLabel} is needed to build your plan.`
                  : `Give a number between ${d.min} and ${d.max}.`}
              </p>
            )}
          </div>
        )
      })}
      {/* THE SAME SOLID BUTTON AS EVERY OTHER QUESTION'S NEXT once a box is filled (22 Dec 2026): an outline that faint
          read as switched off with all three filled in. */}
      <Button
        variant={allBlank ? 'outline' : 'default'}
        className={`w-full rounded-full ${allBlank ? 'min-h-[56px] text-sm' : 'body-go glow-mint-box h-[56px] text-[1.0625rem] font-bold'}`}
        data-slot-save
        disabled={busy}
        onClick={() => {
          // Never a silent no-op: an invalid Save surfaces the reasons
          // in place rather than doing nothing.
          if (!allOk) {
            setShowErrors(true)
            return
          }
          // ...and neither is an all-blank Save, which used to return here
          // with nothing recorded, no message and an unchanged card — the
          // exact silent no-op the comment above promises never happens.
          // Blank is legitimate on an optional field, so this is a real
          // choice to make, not an error: point at the button that makes it.
          if (allBlank) {
            setShowErrors(true)
            return
          }
          const answers = fields
            .filter(d => rawOf(d.key).trim() !== '')
            .map(d => ({ key: d.key, raw: rawOf(d.key).trim() }))
          // THE BIRTHDAY GOES WITH THE AGE IT MADE (his 9 Nov option 1), so the age can go up on its own later.
          if (dob && answers.some(a => a.key === 'age')) answers.push({ key: 'dateOfBirth', raw: dob })
          if (!editing) writeNumericDraft(slotKey, null)
          onResolve(answers)
        }}
      >
        Save
      </Button>
      {showErrors && allBlank && (
        <p className="text-[0.6875rem] text-muted-foreground">
          {declinable
            ? 'Fill in what you can, or tap Skip at the top.'
            : 'Fill these in to carry on.'}
        </p>
      )}
    </div>
  )
}
