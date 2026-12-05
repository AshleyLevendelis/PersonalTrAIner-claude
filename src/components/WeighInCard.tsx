import { useState, useEffect, useCallback, useRef } from 'react'


import { Input } from '@/components/ui/input'
import { Button } from '@/components/ui/button'
import { Scale } from 'lucide-react'
import { getWeighInPicture, targetsToday, type WeighInPicture } from '@/lib/nutrition-targets'
import { upsertDailyMetric, restoreWeighIn } from '@/lib/daily-tracking'
import { lastSevenDays, dayWord, isOfferedDay, PAST_DAY_TOO_FAR } from '@/lib/past-day'
import { computeWeightTrend, weighInAverageLine } from '@/lib/weight-trend'
import { weighInQuestion, weighInQuestionText, weighInYesLabel, weighInHeldNote, WEIGH_IN_NO_LABEL, type WeighInQuestion } from '@/lib/weigh-in-check'
import { shortDate } from '@/lib/day-labels'

/**
 * Minimal weigh-in capture (M0 Part 5): one field, one save, last-7 history
 * with a 7-day average. Writes through the existing upsertDailyMetric helper
 * ((profile_id, date) unique — a second save today overwrites today's
 * entry). Trend LOGIC (target adjustment from the series) is M3; this only
 * captures and displays.
 *
 * Body-weight logging round: moved from the Nutrition tab to the Home/
 * Dashboard tab, next to the trend chart it feeds — a Fat Loss user tracking
 * progress looks at Dashboard first, and logging + seeing the trend in one
 * place beats a plan-detail screen (Nutrition) owning the write while
 * Dashboard only mirrored it read-only.
 */
export function WeighInCard({ profileId, onWeightLogged }: { profileId: string; onWeightLogged?: () => void | Promise<void> }) {
  // THE UNDO LINE (the testers' report, 4 Dec 2026; his "Undo line" rulings of 8 Nov): after a save, one line says it with
  // an Undo that puts the day back as it was, and the targets re-derive. A sign-up-day weigh-in that corrected the setup
  // weight needs nothing more: the day's own weigh-in comes back, and the same-day rule sets the setup weight from it
  // (verify:setup-weight-correction; an explicit second road was built and measured inert by mutation, so removed).
  // ONE Undo for a save on any of the last seven days and for a delete (tidy-up item 11): `text` is the line, `kg` the
  // reading written (null for a delete), `previousKg` what Undo puts back (null: no row).
  const [undo, setUndo] = useState<{ text: string; date: string; kg: number | null; previousKg: number | null; previousUpdatedAt?: string | null } | null>(null)
  const [undoLine, setUndoLine] = useState<string | null>(null)
  const [input, setInput] = useState('')
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState<string | null>(null)
  // The last fourteen weigh-ins, the weights the targets have been set from,
  // and which weigh-ins the target is following — one read, the same one the
  // targets themselves make (nutrition-targets.ts), so the card and the target
  // cannot disagree about what is held.
  const [picture, setPicture] = useState<WeighInPicture | null>(null)
  // ASHLEY'S RULING, 9 Oct 2026 — "Ask, and hold the target". A weigh-in far
  // from the last one is not saved until she says it is right: one tap for
  // yes, one tap to go back and correct it. While this is set nothing has
  // been written.
  const [asking, setAsking] = useState<{ kg: number; question: WeighInQuestion } | null>(null)
  // What the check made of the last weight typed here — on the card's root
  // for verify:weigh-in to read ("the check was asked" is otherwise invisible
  // when the answer is "fine").
  const [lastVerdict, setLastVerdict] = useState<'ok' | 'surprising' | null>(null)
  const inputRef = useRef<HTMLInputElement>(null)
  // ANY DAY OF THE LAST WEEK, AND A WRONG ONE PUT RIGHT (tidy-up item 11, his ruling 4 Dec 2026): the day the box saves
  // to (today unless a chip says otherwise), the reading being edited, and the Undo for the last save or delete.
  const today = targetsToday(profileId)
  // The day PICKED on a chip, or null for today, so a card left open over midnight saves to the new today, not the old.
  const [pickedDay, setPickedDay] = useState<string | null>(null)
  const day = pickedDay ?? today
  const setDay = (d: string) => setPickedDay(d === today ? null : d)
  const [editing, setEditing] = useState<string | null>(null)
  /** "today" / "yesterday" / "Mon", inside a sentence. */
  const dayIn = (d: string) => { const w = dayWord(d, today); return w === 'Today' || w === 'Yesterday' ? w.toLowerCase() : w }

  // A READ THAT FAILS KEEPS WHAT WAS SHOWN AND SAYS SO (QA round 2, 8 Nov 2026): the past weigh-ins vanished offline,
  // which read as never having weighed in.
  const [readFailed, setReadFailed] = useState(false)
  const refresh = useCallback(async () => {
    try {
      const next = await getWeighInPicture(profileId, { strict: true })
      setPicture(next)
      setReadFailed(false)
      return next
    } catch (err) {
      setReadFailed(true)
      throw err
    }
  }, [profileId])

  useEffect(() => { refresh().catch(() => {}) }, [refresh])

  const history = (picture?.recent ?? []).slice(0, 7)

  const save = async (kg: number, read: WeighInPicture | null = readFailed ? null : picture) => {
    setSaving(true)
    try {
      // Local calendar date on the app's clock, not UTC — the same "today" the
      // targets read (targetsToday), so the row and the 7-day window agree. A chip moves it to an earlier day.
      const date = day
      // THE WEEK'S BOUND, AT THE SAVE (the lead's review, 5 Dec 2026): never further back than the chips offer, read on
      // today's clock now, whatever was picked before midnight or opened from an older row.
      if (!isOfferedDay(date, targetsToday(profileId))) { setError(PAST_DAY_TOO_FAR); return }
      // KNOWN ONLY FROM A READ THAT WORKED (the lead's review): after a failed read the earlier weight is unknown, and an
      // Undo would delete the day's row, so none is offered.
      const known = !!read && read.today === today
      const previousRow = read?.recent.find(w => w.date === date)
      const previousKg = previousRow?.weight_kg ?? null
      await upsertDailyMetric({ profile_id: profileId, date, weight_kg: kg })
      const text = date === today ? `Saved ${kg} kg for today.`
        : editing === date && previousKg != null ? `${dayWord(date, today)}: ${previousKg} kg changed to ${kg} kg.`
        : `Saved ${kg} kg for ${dayIn(date)}.`
      setInput('')
      setAsking(null)
      setEditing(null)
      setDay(today)
      // Saved: a re-read that fails afterwards is said by the card's own line, never as a failed save.
      await refresh().catch(() => {})
      await onWeightLogged?.()
      setUndo(known ? { text, date, kg, previousKg, previousUpdatedAt: previousRow?.updated_at ?? null } : null)
      setUndoLine(null)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Save failed — try again')
    } finally {
      setSaving(false)
    }
  }

  const handleUndo = async () => {
    if (!undo) return
    setSaving(true)
    try {
      await restoreWeighIn(profileId, undo.date, undo.previousKg, undo.previousUpdatedAt)
      const was = undo
      setUndo(null)
      await refresh().catch(() => {})
      await onWeightLogged?.()
      setUndoLine(was.kg == null ? `${dayWord(was.date, today)}'s ${was.previousKg} kg is back.`
        : was.previousKg == null ? `${was.kg} kg taken off ${dayIn(was.date)}.` : `Back to ${was.previousKg} kg for ${dayIn(was.date)}.`)
    } catch (err) {
      console.error('Undoing the weigh-in failed:', err)
      setUndoLine("Couldn't undo that — check your connection and tap Undo again.")
    } finally {
      setSaving(false)
    }
  }

  const handleSave = async () => {
    const kg = parseFloat(input)
    if (!Number.isFinite(kg) || kg < 25 || kg > 350) {
      setError('Enter a weight between 25 and 350 kg')
      return
    }
    setError(null)
    // Read fresh, not from what the card loaded with: the coach may have
    // logged a weigh-in since, and "the last one" has to be the last one.
    setSaving(true)
    let current: WeighInPicture
    try { current = await refresh() } catch {
      setError("Couldn't check your last weigh-in, so this wasn't saved. Check your connection and try again.")
      return
    } finally { setSaving(false) }
    // The check reads the day being saved against the reading before it (its own old figure left out when correcting it).
    if (!isOfferedDay(day, current.today)) { setError(PAST_DAY_TOO_FAR); return }
    const question = weighInQuestion(kg, day, current.recent.filter(w => day === current.today || w.date !== day).map(w => ({ date: w.date, kg: w.weight_kg, backfilled: w.backfilled })), current.anchors, { backfilled: day < current.today })
    setLastVerdict(question ? 'surprising' : 'ok')
    if (question) { setAsking({ kg, question }); return }
    await save(kg, current)
  }

  /**
   * Take a reading off; Undo writes back EXACTLY the row that was deleted (the lead's review, 5 Dec 2026: the card's
   * last-loaded figure was put back, wrong when the coach had logged a new one since). The row is read fresh first;
   * with no good read nothing is deleted, because what Undo would restore is unknown. Never past the week's bound.
   */
  const remove = async (date: string) => {
    if (!isOfferedDay(date, targetsToday(profileId))) { setError(PAST_DAY_TOO_FAR); return }
    setSaving(true)
    try {
      let fresh: WeighInPicture
      try { fresh = await refresh() } catch {
        setError("Couldn't check that weigh-in, so nothing was deleted. Check your connection and try again.")
        return
      }
      const row = fresh.recent.find(w => w.date === date)
      // Nothing there now (taken off elsewhere): said, never a silent tap (the lead's review, nit 11).
      if (!row) { setEditing(null); setInput(''); setPickedDay(null); setUndo(null); setUndoLine(`Nothing to delete for ${dayIn(date)}.`); return }
      await restoreWeighIn(profileId, date, null)
      setEditing(null)
      setInput('')
      setPickedDay(null)
      setUndo({ text: `${dayWord(date, today)}'s weigh-in of ${row.weight_kg} kg deleted.`, date, kg: null, previousKg: row.weight_kg, previousUpdatedAt: row.updated_at ?? null })
      setUndoLine(null)
      await refresh().catch(() => {})
      await onWeightLogged?.()
    } catch {
      setError("Couldn't delete it — check your connection and try again.")
    } finally {
      setSaving(false)
    }
  }
  const startEdit = (date: string, kg: number) => {
    setEditing(date); setDay(date); setInput(String(kg)); setAsking(null); setError(null)
    inputRef.current?.focus()
  }

  /** "No, change it": nothing was saved; the figure is back under her thumb to retype. */
  const handleCorrect = () => {
    setAsking(null)
    inputRef.current?.focus()
    inputRef.current?.select()
  }

  // The SAME average the targets are computed from: the last 7 days on the
  // app's calendar, over the weigh-ins the target is following. A held one is
  // listed below like any other and is not in this figure.
  const averageLine = weighInAverageLine(computeWeightTrend(
    (picture?.standing.trusted ?? []).map(w => ({ date: w.date, weightKg: w.kg })),
    targetsToday(profileId),
    null,
  ))
  const held = picture?.heldLatest ?? null

  // Density pass 3a: a single raised row rather than a titled card — the
  // placeholder carries the label, so the heading is redundant chrome.
  return (
    <div
      className="space-y-2"
      data-testid="weigh-in-card"
      data-weigh-in-check={lastVerdict ?? undefined}
      data-weigh-in-difference={asking ? asking.question.differenceKg : undefined}
      data-weigh-in-held={held ? held.kg : undefined}
    >
      <div className="flex items-center gap-2.5 rounded-xl bg-[color:var(--surface-raised)] px-3.5 py-2.5">
        <Scale className="size-4 shrink-0 text-muted-foreground" />
        <Input
          type="number"
          inputMode="decimal"
          step="0.1"
          min={25}
          max={350}
          placeholder={day === today ? "Log today's weigh-in — kg" : `Weigh-in for ${dayWord(day, today) === 'Yesterday' ? 'yesterday' : dayWord(day, today)} — kg`}
          ref={inputRef}
          value={input}
          // Retyping withdraws the question: it was about the old figure.
          onChange={e => { setInput(e.target.value); setAsking(null) }}
          onKeyDown={e => { if (e.key === 'Enter') handleSave() }}
          className="h-7 min-w-0 flex-1 border-0 bg-transparent px-0 text-[0.8125rem] shadow-none focus-visible:ring-0"
        />
        <button
          onClick={handleSave}
          disabled={saving || !input || asking != null}
          className="hit-slop-44 shrink-0 text-[0.8125rem] font-semibold text-primary-text glow-mint disabled:opacity-40 disabled:[text-shadow:none]"
        >
          {saving ? 'Saving…' : 'Save'}
        </button>
      </div>
      <div className="flex gap-1.5 overflow-x-auto pb-0.5 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden" role="radiogroup" aria-label="Which day" data-testid="weigh-in-days">
        {lastSevenDays(today).map(d => (
          <button key={d.date} type="button" role="radio" aria-checked={day === d.date} data-day={d.date}
            onClick={() => { setDay(d.date); setAsking(null); if (editing && editing !== d.date) { setEditing(null); setInput('') } }}
            className="hit-slop-44 shrink-0 whitespace-nowrap rounded-full border px-3 py-1 text-[0.75rem]"
            style={day === d.date ? { borderColor: 'var(--primary)', color: 'var(--primary-text)' } : { borderColor: 'var(--hairline)', color: 'var(--muted-foreground)' }}>
            {d.label}
          </button>
        ))}
      </div>
      {editing && (
        <div className="flex items-center gap-3 text-[0.75rem]" data-testid="weigh-in-editing">
          <span className="text-muted-foreground">Changing {dayWord(editing, today) === 'Today' ? "today's" : `${dayWord(editing, today)}'s`} weigh-in.</span>
          <button type="button" className="hit-slop-44 font-semibold text-destructive" data-testid="weigh-in-delete" disabled={saving}
            onClick={() => void remove(editing)}>Delete</button>
          <button type="button" className="hit-slop-44 text-muted-foreground" onClick={() => { setEditing(null); setInput(''); setDay(today) }}>Cancel</button>
        </div>
      )}
      {error && <p className="text-xs text-destructive">{error}</p>}
      {asking && (
        <div role="group" aria-label="Check this weigh-in" data-testid="weigh-in-question" className="space-y-2.5 rounded-xl border border-border bg-[color:var(--surface-raised)] px-3.5 py-3">
          <p className="text-[0.8125rem] leading-snug text-foreground" aria-live="polite">{weighInQuestionText(asking.question, asking.kg)}</p>
          <div className="flex gap-2">
            <Button size="sm" className="h-11 flex-1 text-[0.8125rem]" data-testid="weigh-in-yes" disabled={saving} onClick={() => { void save(asking.kg) }}>
              {saving ? 'Saving…' : weighInYesLabel(asking.kg)}
            </Button>
            <Button size="sm" variant="outline" className="h-11 flex-1 text-[0.8125rem]" data-testid="weigh-in-no" disabled={saving} onClick={handleCorrect}>
              {WEIGH_IN_NO_LABEL}
            </Button>
          </div>
        </div>
      )}
      {held && !asking && (
        <p className="text-[0.75rem] leading-snug text-foreground/90" data-testid="weigh-in-held">{weighInHeldNote(held.kg)}</p>
      )}
      {undo && (
        <p className="flex min-h-11 items-center justify-between gap-3 text-[0.75rem]" data-testid="weigh-in-saved" role="status">
          <span>{undo.text}</span>
          <button type="button" className="hit-slop-44 shrink-0 font-semibold text-primary-text" data-testid="weigh-in-undo" disabled={saving} onClick={() => void handleUndo()}>Undo</button>
        </p>
      )}
      {undoLine && <p className="text-[0.75rem]" data-testid="weigh-in-undone" role="status">{undoLine}</p>}
      {readFailed && <p className="text-[0.6875rem] text-[color:var(--role-warn-text)]" data-testid="weigh-in-read-failed">{history.length > 0 ? 'Couldn\u2019t load your weigh-ins just now — the ones below are from earlier.' : 'Couldn\u2019t load your weigh-ins just now.'}</p>}
      <p className="text-[0.6875rem] text-muted-foreground/85" data-testid="weigh-in-average">{averageLine}</p>
      {history.length > 0 && (
        <div className="space-y-1">
          {history.map(h => (
            <div key={h.date} className="flex items-center justify-between gap-3 rounded-md px-0.5 text-[0.8125rem]" data-weigh-in-row={h.date}>
              <span className="text-muted-foreground">{shortDate(h.date, picture?.today)}</span>
              <span className="ml-auto font-medium">{h.weight_kg} kg</span>
              {isOfferedDay(h.date, today) && <button type="button" className="hit-slop-44 text-[0.75rem] font-semibold text-primary-text" onClick={() => startEdit(h.date, h.weight_kg)} aria-label={`Change or delete the weigh-in of ${shortDate(h.date, picture?.today)}`} data-testid="weigh-in-edit">Edit</button>}
            </div>
          ))}
        </div>
      )}
    </div>
  )
}
