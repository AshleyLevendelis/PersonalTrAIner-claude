// ---------------------------------------------------------------------------
// COACH REMINDERS — the switches for "the coach can reach you when the app is
// shut" (docs/plans/the-coach-can-reach-you.md, slices 2 and 3).
//
// Ashley, 17 Sep 2026: "Everything but the user should be able to toggle
// notifications on or off to reduce noise." So each kind of message has its
// own switch, all on to begin with. Since 22 Dec 2026 the screen also says
// when they usually train, and lets them change it.
//
// TWO DIFFERENT THINGS ARE SWITCHED HERE, and the screen keeps them apart:
//   - THIS PHONE, yes or no. A browser permission and a push subscription,
//     per device. The browser's prompt is only ever raised from her tap on
//     this switch — never on load (the plan's rule: an unasked prompt is the
//     one people decline, and a declined one cannot be asked again).
//   - WHICH MOMENTS. Stored on her profile, so they follow her between
//     phones.
//
// NOTHING IS OFFERED THAT IS NOT BUILT. Until the migration lands there is no
// column to save a switch into, so the section says it is not live yet and
// shows no control that would silently do nothing. The same for a phone that
// cannot be reached (iPhone outside the home screen), and a permission she
// has already refused: each says what is true and what would change it.
// ---------------------------------------------------------------------------
import { useEffect, useState } from 'react'
import {
  SWITCH_ROWS, COACH_REPLY_LABEL, REMINDER_FREQUENCIES, COACH_SETTINGS_EVENT, rowOn, frequencyLabel, frequencyOf, limitsSaid, remindersSummary,
  loadSwitches, saveSwitches, usualLine, usualKept, currentPushState, turnOnPush, turnOffPush,
  type PushState, type NotificationSettings, type ReminderFrequency,
} from '@/lib/coach-reach-out'
import { TRAINING_TIME_CHIPS, type TrainingAnswer } from '@/lib/coach-decide'
import { inPhoneApp } from '@/lib/native-push'

function Switch({ id, checked, disabled, label, onChange }: {
  id: string; checked: boolean; disabled?: boolean; label: string; onChange: (next: boolean) => void
}) {
  return (
    <button
      type="button"
      role="switch"
      id={id}
      aria-checked={checked}
      aria-label={label}
      disabled={disabled}
      onClick={() => onChange(!checked)}
      className="hit-slop-44 relative inline-flex h-6 w-10 shrink-0 items-center rounded-full transition-colors disabled:opacity-40"
      style={{ background: checked ? 'var(--primary)' : 'var(--muted)', border: '1px solid var(--hairline)' }}
    >
      <span
        aria-hidden
        className="inline-block h-4 w-4 rounded-full transition-transform"
        style={{
          background: checked ? 'var(--primary-foreground)' : 'var(--muted-foreground)',
          transform: checked ? 'translateX(1.125rem)' : 'translateX(0.25rem)',
        }}
      />
    </button>
  )
}

/** What the phone row says under its switch, per state. Plain words; hers to reword. */
const PHONE_NOTE: Partial<Record<PushState | 'not_live_yet' | 'failed', string>> = {
  blocked: "Notifications are blocked for this app in your phone's settings. Allow them there, then come back.",
  needs_home_screen: 'On iPhone, add the app to your home screen first (Share, then Add to Home Screen) and open it from there.',
  unsupported: "This browser can't show notifications from the app.",
  not_live_yet: "The reminder service isn't running yet, so this phone can't be signed up. Your choices below are saved.",
  failed: "Couldn't turn them on for this phone. Try again.",
}

export function RemindersSection({ profileId, onSummary }: { profileId: string; onSummary?: (summary: string) => void }) {
  const [switches, setSwitches] = useState<NotificationSettings>({})
  const [live, setLive] = useState<boolean | null>(null)
  const [phone, setPhone] = useState<PushState | null>(null)
  const [phoneNote, setPhoneNote] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const [saveNote, setSaveNote] = useState<string | null>(null)
  const [readFailed, setReadFailed] = useState(false)

  useEffect(() => {
    let cancelled = false
    loadSwitches(profileId).then(r => {
      if (cancelled) return
      setSwitches(r.switches); setLive(r.live)
      onSummary?.(remindersSummary(r.live ? { notification_switches: r.switches } : null))
    }).catch(() => { if (!cancelled) setReadFailed(true) })
    currentPushState().then(s => { if (!cancelled) setPhone(s) }).catch(() => { if (!cancelled) setPhone('unsupported') })
    return () => { cancelled = true }
  }, [profileId])

  // ABSENT MEANS THE DEFAULT, for how often as for every switch: Normal.
  const frequency: ReminderFrequency = frequencyOf(switches)
  const replyOn = switches.coach_reply ?? true
  const answer = switches.training_time?.answer ?? null

  async function change(patch: NotificationSettings) {
    const before = switches
    setSwitches({ ...before, ...patch })
    setSaveNote(null)
    // Read fresh and merged: the chat writes its own keys here too, and a stale copy would drop them.
    const held = await loadSwitches(profileId).then(r => r.switches).catch(() => null)
    const after = { ...(held ?? before), ...patch }
    const outcome = held ? await saveSwitches(profileId, after) : 'failed'
    if (outcome === 'saved') {
      setSwitches(after)
      onSummary?.(remindersSummary({ notification_switches: after }))
      window.dispatchEvent(new Event(COACH_SETTINGS_EVENT))
      return
    }
    // Never leave a switch showing a choice that did not save.
    setSwitches(before)
    if (outcome === 'not_live_yet') { setLive(false); onSummary?.(remindersSummary(null)) }
    else setSaveNote("Couldn't save that — try again.")
  }

  async function togglePhone(next: boolean) {
    setBusy(true)
    setPhoneNote(null)
    try {
      if (next) {
        const outcome = await turnOnPush(profileId)
        if (outcome === 'on') setPhone('on')
        else if (outcome === 'blocked') setPhone('blocked')
        else if (outcome === 'unsupported') setPhone('unsupported')
        else setPhoneNote(PHONE_NOTE[outcome] ?? null)
      } else {
        const ok = await turnOffPush()
        if (ok) setPhone('off')
        else setPhoneNote("Couldn't turn them off for this phone. Try again.")
      }
    } finally {
      setBusy(false)
    }
  }

  const phoneCanToggle = phone === 'on' || phone === 'off'
  // The iPhone app has no route yet (Apple's push key is not set up): say that, not "this browser".
  const stateNote = phone && !phoneCanToggle
    ? (phone === 'unsupported' && inPhoneApp() ? "Notifications in the iPhone app aren't built yet." : PHONE_NOTE[phone])
    : null

  return (
    <div className="space-y-2" data-testid="reminders-section">
      <h3 className="ds-label">Coach reminders</h3>
      {live === null && readFailed ? (
        <p className="text-[0.6875rem] leading-snug text-muted-foreground/70" data-testid="reminders-read-failed">
          Couldn't load your reminder settings just now. Check your connection and open this again.
        </p>
      ) : live === null ? (
        <p className="text-[0.6875rem] leading-snug text-muted-foreground/70">Loading…</p>
      ) : !live ? (
        <p className="text-[0.6875rem] leading-snug text-muted-foreground/70" data-testid="reminders-not-live">
          Not live yet. Once it is, the coach can message your phone when the app is shut, and you'll choose which messages here.
        </p>
      ) : (
        <div className="space-y-3 text-sm">
          <div className="space-y-1.5" data-testid="reminders-usual">
            <p className="text-sm leading-snug">{usualLine(usualKept(profileId), answer)}</p>
            <div role="radiogroup" aria-label="When you usually train" className="grid grid-cols-4 gap-1.5">
              {TRAINING_TIME_CHIPS.map(({ chip, answer: a }) => (
                <button
                  key={a}
                  type="button"
                  role="radio"
                  aria-checked={answer === a}
                  data-training-time={a}
                  // Their own answer times the messages until three real sessions say otherwise.
                  onClick={() => { if (answer !== a) void change({ training_time: { answer: a as TrainingAnswer, at: new Date().toISOString() } }) }}
                  className="min-h-11 rounded-xl px-1 text-center text-[0.8125rem] leading-tight transition-colors"
                  style={{ border: `1px solid ${answer === a ? 'var(--primary)' : 'var(--hairline)'}`, background: answer === a ? 'color-mix(in srgb, var(--primary) 14%, transparent)' : 'transparent' }}
                >
                  {chip}
                </button>
              ))}
            </div>
          </div>

          <p className="text-[0.6875rem] leading-snug text-muted-foreground/70" data-testid="reminders-limits">
            {limitsSaid(frequency)}
          </p>

          {/* HOW OFTEN: her ruling 6 Nov 2026, "Three levels", so nobody is overwhelmed. One tap; the sentence
              above follows it. Replies to her own messages are never counted. */}
          <div role="radiogroup" aria-label="How often the coach messages you" className="grid grid-cols-2 gap-1.5" data-testid="reminders-frequency">
            {REMINDER_FREQUENCIES.map(f => {
              const on = f === frequency
              const { name, detail } = frequencyLabel(f)
              return (
                <button
                  key={f}
                  type="button"
                  role="radio"
                  aria-checked={on}
                  data-frequency={f}
                  // Their own tap: a level the app once turned down is no longer in the way.
                  onClick={() => { if (!on) void change({ frequency: f, frequency_dropped_at: null }) }}
                  className="min-h-11 rounded-xl px-2 py-1.5 text-center leading-tight transition-colors"
                  style={{
                    border: `1px solid ${on ? 'var(--primary)' : 'var(--hairline)'}`,
                    background: on ? 'color-mix(in srgb, var(--primary) 14%, transparent)' : 'transparent',
                  }}
                >
                  <span className="block text-sm font-medium">{name}</span>
                  <span className="block text-[0.6875rem] text-muted-foreground">{detail}</span>
                </button>
              )
            })}
          </div>

          <div className="space-y-1">
            <div className="flex min-h-11 items-center justify-between gap-3">
              <label htmlFor="reminders-phone" className="text-sm">On this phone</label>
              <Switch
                id="reminders-phone"
                label="Coach reminders on this phone"
                checked={phone === 'on'}
                disabled={busy || !phoneCanToggle}
                onChange={togglePhone}
              />
            </div>
            {(phoneNote ?? stateNote) && (
              <p className="text-[0.6875rem] leading-snug text-muted-foreground" data-testid="reminders-phone-note">{phoneNote ?? stateNote}</p>
            )}
          </div>

          <div className="space-y-0.5 pt-2" style={{ borderTop: '1px solid var(--hairline)' }}>
            <p className="text-[0.6875rem] leading-snug text-muted-foreground/70 pb-1">Which messages — for every phone you've turned on.</p>
            <div className="flex min-h-11 items-center justify-between gap-3">
              <label htmlFor="reminder-coach_reply" className="text-sm leading-snug">{COACH_REPLY_LABEL}</label>
              <Switch id="reminder-coach_reply" label={COACH_REPLY_LABEL} checked={replyOn} onChange={next => change({ coach_reply: next })} />
            </div>
            {SWITCH_ROWS.map(row => (
              <div key={row.id} className="flex min-h-11 items-center justify-between gap-3">
                <label htmlFor={`reminder-${row.id}`} className="text-sm leading-snug">{row.label}</label>
                <Switch id={`reminder-${row.id}`} label={row.label} checked={rowOn(switches, row)} onChange={next => change(Object.fromEntries(row.keys.map(k => [k, next])))} />
              </div>
            ))}
            {saveNote && <p className="text-[0.6875rem] leading-snug text-destructive">{saveNote}</p>}
          </div>
        </div>
      )}
    </div>
  )
}
