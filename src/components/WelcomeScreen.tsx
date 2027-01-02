import { Button } from '@/components/ui/button'
import { BodyPair } from '@/components/BodyPair'

// ---------------------------------------------------------------------------
// THE WELCOME PAGE (his request 24 Nov 2026, option 1, "build it. Make the one line good. Something that really sells
// it"). Shown whenever this phone holds no plan and no setup in progress: the very first open, and after signing out.
// Before it, the app dropped straight into the setup chat, with "Already have an account?" a small link under it.
//
// Every claim in WELCOME_LINE is something the app does today: the plan and the meals are built from his answers, the
// chat coach can be messaged at any time, and sessions and meals can be moved, swapped and resized when his week
// changes. Never a wall: Get started opens setup at once, and nobody must sign in.
// ---------------------------------------------------------------------------

export const WELCOME_HEADLINE = 'A personal trainer in your pocket'
export const WELCOME_LINE =
  'Workouts and meals built around you, a coach you can text any time, and a plan that changes when your week does.'

export function WelcomeScreen({ onStart, onSignIn }: { onStart: () => void; onSignIn: () => void }) {
  return (
    <div
      className="ob-canvas relative isolate min-h-[100dvh] flex flex-col px-6 pt-[calc(env(safe-area-inset-top,0px)+3rem)] pb-[calc(env(safe-area-inset-bottom,0px)+2rem)]"
      data-testid="welcome"
    >
      {/* The figures take the room the words leave, so they have faded where the words begin on any phone or text size. */}
      <div className="relative min-h-[11rem] flex-1"><BodyPair /></div>
      <div className="relative flex flex-col gap-3 max-w-sm w-full mx-auto pb-7">
        <p className="text-base font-semibold text-primary-text">Personal TrAIner</p>
        <h1 className="text-[min(2.5rem,10vw)] font-bold leading-[1.04] tracking-[-.035em] text-balance">{WELCOME_HEADLINE}</h1>
        <p className="text-base text-muted-foreground leading-relaxed">{WELCOME_LINE}</p>
      </div>
      <div className="relative max-w-sm w-full mx-auto flex flex-col gap-3">
        <Button className="body-go glow-mint-box w-full min-h-[56px] rounded-full text-[1.1875rem] font-bold" onClick={onStart} data-welcome-start>
          Get started
        </Button>
        <Button variant="outline" className="body-key w-full min-h-[50px] rounded-full border-0" onClick={onSignIn} data-welcome-signin>
          I already have an account
        </Button>
      </div>
    </div>
  )
}
