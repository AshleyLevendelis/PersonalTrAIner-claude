import { Smartphone, Watch } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { watchLastSeen, watchSeenLine } from '@/lib/watch-seen'

// ---------------------------------------------------------------------------
// THE WATCH APP, EXPLAINED (his ruling 4 Dec 2026, "Build as recommended", item 1): until now nothing in the app, the
// tour or the coach said the watch app existed or how to get it (app map GAP-HOME-07 / GAP-PRO-06). A row on Profile,
// in "Phone & watch", opens this; the tour's Phone & watch stop opens it too. Every line is something the watch app
// does today (docs/plans/watch-app.md) and the install is the Google Play route his closed test uses: a Wear OS app
// with the phone app's id installs from the watch's own Play Store, "Apps on your phone", on the same Google account.
// No Home card (his "less is more"; the app cannot know who owns a watch).
// ---------------------------------------------------------------------------

/** The steps, as said on the sheet. Exported so the gate and the coach's app map read the same words. */
export const WATCH_INSTALL_STEPS = [
  'Have this app on your phone, from Google Play.',
  'On the watch, open Play Store and scroll to “Apps on your phone”.',
  'Tap Personal TrAIner, then Install. Use the same Google account as the phone.',
  'Open Exercise on the phone once a day, so the watch has today’s session.',
] as const

export const WATCH_APP_LINE = 'Your plan on your wrist. Log sets with one tap, the rest buzzes when it is up, and walks, runs and planned cardio record heart rate and steps. Everything lands in the app.'
export const WATCH_WORKS_WITH = 'Wear OS watches, such as a Galaxy Watch 4 or newer, paired to an Android phone. Not on Apple Watch yet.'
const PLAY_LISTING = 'https://play.google.com/store/apps/details?id=uk.co.personaltrainerapp'

export function WatchAppSection({ platform }: { platform: 'ios' | 'android' }) {
  return (
    <div className="space-y-4" data-testid="watch-app-section">
      <div className="flex gap-3 rounded-2xl px-3.5 py-3" style={{ background: 'var(--surface-raised)' }}>
        <Watch aria-hidden className="mt-0.5 size-6 shrink-0" style={{ color: 'var(--primary-text)' }} />
        <p className="text-[0.8125rem] leading-snug">{WATCH_APP_LINE}</p>
      </div>
      {platform === 'android' ? (
        <div className="space-y-2">
          <h3 className="ds-label">Get it on your watch</h3>
          <ol className="space-y-2.5 text-[0.8125rem] leading-snug" data-testid="watch-install-steps">
            {WATCH_INSTALL_STEPS.map((s, i) => (
              <li key={i} className="flex gap-2.5">
                <span aria-hidden className="flex size-6 shrink-0 items-center justify-center rounded-full text-[0.75rem] font-bold" style={{ background: 'rgba(var(--glow-rgb), .16)', color: 'var(--primary-text)' }}>{i + 1}</span>
                <span className="pt-0.5">{s}</span>
              </li>
            ))}
          </ol>
          <Button className="mt-1 h-11 w-full" onClick={() => { window.open(PLAY_LISTING, '_blank') }} data-testid="watch-open-play">Open on Google Play</Button>
        </div>
      ) : (
        <p className="text-[0.8125rem] leading-snug text-muted-foreground" data-testid="watch-not-iphone">The watch app is for Wear OS watches on Android. There is no Apple Watch app yet.</p>
      )}
      <div className="rounded-2xl px-3.5 py-3" style={{ background: 'var(--surface-raised)' }}>
        <p className="text-[0.8125rem] font-semibold">Works with</p>
        <p className="mt-1 text-[0.75rem] leading-snug text-muted-foreground">{WATCH_WORKS_WITH}</p>
        <p className="mt-2 text-[0.8125rem] font-semibold">This phone</p>
        <p className="mt-1 text-[0.75rem] leading-snug text-muted-foreground" data-testid="watch-seen">{watchSeenLine(watchLastSeen())}</p>
      </div>
    </div>
  )
}

/** On the website: the whole Phone & watch group is one row, opening this. */
export const PHONE_APP_LINE = 'These need the phone app: steps counted for you, heart rate from a watch or a chest strap, workouts and sleep from your watch, and the watch app itself.'
export function PhoneAppNeededSection() {
  return (
    <div className="space-y-4" data-testid="phone-app-needed">
      <div className="flex gap-3 rounded-2xl px-3.5 py-3" style={{ background: 'var(--surface-raised)' }}>
        <Smartphone aria-hidden className="mt-0.5 size-6 shrink-0" style={{ color: 'var(--primary-text)' }} />
        <p className="text-[0.8125rem] leading-snug">{PHONE_APP_LINE}</p>
      </div>
      <div className="rounded-2xl px-3.5 py-3" style={{ background: 'var(--surface-raised)' }}>
        <p className="text-[0.8125rem] font-semibold">Get the phone app</p>
        <p className="mt-1 text-[0.75rem] leading-snug text-muted-foreground">Android, from Google Play. Sign in with the same email and everything here comes with you. iPhone is not ready yet.</p>
      </div>
      <div className="rounded-2xl px-3.5 py-3" style={{ background: 'var(--surface-raised)' }}>
        <p className="text-[0.8125rem] font-semibold">The watch app</p>
        <p className="mt-1 text-[0.75rem] leading-snug text-muted-foreground">{WATCH_APP_LINE} {WATCH_WORKS_WITH}</p>
      </div>
    </div>
  )
}
