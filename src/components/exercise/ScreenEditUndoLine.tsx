import { useEffect, useRef, useState } from 'react'
import { CheckCircle2 } from 'lucide-react'
import type { MesocycleWeek } from '@/lib/types'
import { RECEIPTS_UNDONE } from '@/lib/coach-voice'
import { currentScreenEditId, forgetScreenEdit, lastScreenEdit, onMenuUndoRequest, publishScreenEdit, saveWeeksFor, takeMenuUndoRequest, undoScreenEdit, useScreenEdit, type ScreenEditRecord } from '@/lib/screen-edit-undo'

/** How long the line stays: long enough to read an exercise name or two, short enough not to sit over the session. */
const SCREEN_UNDO_LINE_MS = 8000
/** Working sets logged today when each change landed, by record: kept outside the component so a tab trip keeps it. */
const loggedAtChange = new Map<number, number>()

/**
 * "Swapped Lat Pulldown for Seated Cable Row. · Undo" (QA walk T7, 8 Nov 2026), above the tab bar after an exercise
 * is swapped, removed, moved or added on the Exercise screen. His "Undo line" shape, the shopping list's bar. Undo
 * puts back only what is still as the change left it (screen-edit-undo.ts), and a refusal says so in the coach
 * card's words.
 */
/** What the line says when Undo cannot run (exported for the gate). */
export const UNDO_NOT_READY = "Couldn't undo that yet: your plan is still loading. Try again in a moment."
export const UNDO_GONE = 'That change has already been put back or replaced, so there is nothing to undo.'

export function ScreenEditUndoLine({
  mesocycle,
  profileId,
  onMesocycleUpdated,
  onPutBack,
  bottom,
  loggedToday,
}: {
  mesocycle: MesocycleWeek[] | null | undefined
  profileId: string | null | undefined
  onMesocycleUpdated?: (m: MesocycleWeek[]) => void
  /** Whatever re-reads the week after a put-back (the strip, Home, the coach). */
  onPutBack?: () => void
  bottom: string
  /** Working sets logged today, where the screen knows it. A set logged after the change refuses the Undo. */
  loggedToday?: number
}) {
  const record = useScreenEdit()
  const [shownId, setShownId] = useState<number | null>(null)
  const [note, setNote] = useState<{ text: string; undo: boolean } | null>(null)
  const [busy, setBusy] = useState(false)
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null)

  const arm = (ms = SCREEN_UNDO_LINE_MS) => {
    if (timer.current) clearTimeout(timer.current)
    timer.current = setTimeout(() => {
      setNote(null); setShownId(null)
      if (record && currentScreenEditId() === record.id) publishScreenEdit(null)
    }, ms)
  }

  // A NEW change shows its line; the same record re-rendered does not restart it. AND THE 8 SECONDS RUN FROM THE CHANGE,
  // NOT FROM THE MOUNT (QA round 2, 8 Nov 2026): the timer lived in this component, so every return to the tab mounted
  // a fresh one and the same "Moved Arm Circles later. · Undo" came back for another 8 seconds, for ever, even past
  // the 10-minute window. A line whose time is up is not shown again, and the store lets the record go.
  useEffect(() => {
    if (!record || record.id === shownId) return
    const left = SCREEN_UNDO_LINE_MS - (Date.now() - record.at)
    if (left <= 0) { publishScreenEdit(null); return }
    if (!loggedAtChange.has(record.id)) loggedAtChange.set(record.id, loggedToday ?? 0)
    setShownId(record.id)
    setNote({ text: record.note ? `${record.text} ${record.note}` : record.text, undo: true })
    arm(left)
  }, [record]) // eslint-disable-line react-hooks/exhaustive-deps

  // A CHANGE TAKEN OFF THE STORE BY SOMETHING ELSE (a deleted day, 5 Dec 2026) takes its line with it: an "Added Face
  // Pulls · Undo" left under a day that no longer holds it would describe a change that is gone.
  useEffect(() => { if (!record && note?.undo) { setNote(null); setShownId(null); if (timer.current) clearTimeout(timer.current) } }, [record]) // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => () => { if (timer.current) clearTimeout(timer.current) }, [])

  const undo = async (target: ScreenEditRecord) => {
    if (busy) return // a second tap while the first is putting it back
    // NEVER SILENT (the lead's review, 5 Dec 2026): with the plan not loaded yet, say so where the line speaks.
    if (!profileId || !mesocycle) { setNote({ text: UNDO_NOT_READY, undo: false }); arm(); return }
    setBusy(true)
    const loggedSince = loggedToday != null && loggedToday > (loggedAtChange.get(target.id) ?? loggedToday)
    const out = await undoScreenEdit(target, mesocycle, Date.now(), saveWeeksFor(profileId, mesocycle), loggedSince)
    setBusy(false)
    if (out.ok) {
      onMesocycleUpdated?.(out.mesocycle)
      publishScreenEdit(null)
      forgetScreenEdit(target.id)
      onPutBack?.()
      setNote({ text: RECEIPTS_UNDONE.detail(target.text), undo: false })
    } else {
      setNote({ text: out.refusal, undo: out.keep })
    }
    arm()
  }
  const runUndo = async () => { const target = record ?? lastScreenEdit(); if (target) await undo(target) }

  // THE ⋮ MENU'S UNDO (tidy-up item 8, 4 Dec 2026): the menu asks, this line does it, with the same rules, and says
  // the outcome where the line always speaks. Today's card's line (which knows the sets logged since) answers first;
  // a line without that count answers only if nobody else has.
  const undoRef = useRef(undo)
  undoRef.current = undo
  useEffect(() => onMenuUndoRequest(() => {
    const go = () => {
      const id = takeMenuUndoRequest()
      if (id == null) return // another line took the request
      const target = lastScreenEdit()
      // The change the menu offered is gone (put back, or a newer one in its place): said, never a silent tap.
      if (!target || target.id !== id) { setNote({ text: UNDO_GONE, undo: false }); arm(); return }
      setShownId(target.id)
      void undoRef.current(target)
    }
    if (loggedToday != null) go(); else setTimeout(go, 0)
  }), [loggedToday != null]) // eslint-disable-line react-hooks/exhaustive-deps

  if (!note) return null

  return (
    <div
      role="status"
      data-testid="screen-edit-undo-line"
      className="fixed inset-x-3 z-50 flex min-h-12 items-center gap-2.5 rounded-[14px] bg-secondary py-1.5 pl-3.5 pr-1.5 shadow-[0_10px_30px_rgba(0,0,0,.4)]"
      style={{ bottom }}
    >
      <CheckCircle2 className="size-4 shrink-0 text-primary-text" aria-hidden />
      <span className="min-w-0 flex-1 text-[0.8125rem] leading-snug" data-testid="screen-edit-undo-text">{note.text}</span>
      {note.undo && (
        <button
          type="button"
          data-testid="screen-edit-undo"
          disabled={busy}
          onClick={runUndo}
          className="hit-slop-44 h-9 shrink-0 px-3 text-[0.8125rem] font-semibold text-primary-text disabled:opacity-50"
        >
          Undo
        </button>
      )}
    </div>
  )
}
