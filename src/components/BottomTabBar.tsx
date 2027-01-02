import { LayoutDashboard, Utensils, Flame, Timer, MessageCircle } from 'lucide-react'
import { useViewportInset } from '@/hooks/useViewportInset'
import type { Tab } from '@/lib/app-route'

// ---------------------------------------------------------------------------
// Primary navigation, moved from the top TabsList to a fixed bottom bar —
// the standard mobile pattern, with Chat raised as the centre action. Drives
// the exact same activeTab/onTabChange App.tsx already threads into the top
// Tabs component; this is a second UI for that one piece of state, not a
// second routing mechanism.
//
// Hides entirely while the keyboard is open (a focused set-input row has no
// use for navigation, and freeing the space keeps BottomDock's collapsed
// thin-line state from having to share the floor with anything). BottomDock
// sits directly above this bar when the keyboard is closed — see
// TAB_BAR_HEIGHT_PX, which BottomDock.tsx imports to compute its own offset.
// ---------------------------------------------------------------------------

export const TAB_BAR_HEIGHT_PX = 72

/**
 * `data-tour` keys for the app tour's nav stops (AppTour.tsx). Derived from
 * the tab rather than passed in per call site: the tour needs to spotlight
 * the REAL tab button so the user's own tap does the navigating, and a key
 * that is computed here cannot be forgotten when a tab is added.
 */
const TOUR_KEY: Record<Tab, string> = {
  dashboard: 'navHome',
  nutrition: 'navNutrition',
  exercise: 'navExercise',
  tools: 'navTools',
  chat: 'chatfab',
}

// THE ICONS SAY WHAT IS BEHIND THEM. Ashley chose these on the Tab Icons board
// (option 2a, 4 Nov 2026): Home a layout grid, Nutrition a knife and fork,
// Exercise a flame, Tools a timer. They replace the 27 Sep set (a trend line,
// the knife and fork, a dumbbell, a wrench).
const SIDE_TABS: { tab: Tab; label: string; icon: typeof LayoutDashboard }[] = [
  { tab: 'dashboard', label: 'Home', icon: LayoutDashboard },
  { tab: 'nutrition', label: 'Nutrition', icon: Utensils },
  { tab: 'exercise', label: 'Exercise', icon: Flame },
  { tab: 'tools', label: 'Tools', icon: Timer },
]

export function BottomTabBar({
  activeTab,
  onTabChange,
  chatAttention = false,
  flatChatDisc = false,
}: {
  activeTab: Tab
  onTabChange: (tab: string) => void
  /**
   * Lay the chat button flat inside the bar (44px) instead of raising it 24px
   * proud. Raised, it stands in the middle of anything docked on the bar — the
   * chat's composer (design 2a) and the grocery add bar (design 3a) — so App
   * sets this on exactly those two screens.
   */
  flatChatDisc?: boolean
  /**
   * The coach has something that wants an answer — an unreviewed session or a
   * missed day (coach-opener.ts, `attention`), or a reply the trainee has not
   * read yet (chat-unread.ts). Draws a ring outside the disc, a pulse on the
   * disc's own halo, and the small dot. Still no count and no colour change:
   * it is a nudge, not a demand, and it goes away the moment the chat is
   * opened, whether or not they answer.
   *
   * The ring and the pulse REPLACE "one small dot and nothing else", which
   * was a deliberate decision recorded here until 6 Sep 2026. Ashley asked
   * for them by name after not finding them on her phone; the app-polish
   * handoff had specified them and deferred the keyframes to a chat handoff
   * that never arrived.
   *
   * THE DOT IS NOW A FALLBACK, NOT A COMPANION (7 Sep 2026). Ashley, seeing
   * both at once: "we no longer need the orange dot because the glowing outer
   * ring now does that job." It does — except at glow Off, where the ring and
   * the pulse are both scaled to nothing by --glow-strength and something has
   * to be left saying the coach has something. So the dot is hidden by CSS
   * wherever the ring is visible and shown only under [data-glow="off"]; see
   * .chat-attention-dot in index.css. One indicator at a time, in every
   * setting.
   *
   * Deliberately NOT lit for "today is a training day" — that is every other
   * day, and a signal that is always on is a signal nobody sees. The same
   * rule is why the client-composed opener does not count as unread.
   */
  chatAttention?: boolean
}) {
  const { isKeyboardOpen } = useViewportInset()
  if (isKeyboardOpen) return null

  // Chat sits in visual centre position (3rd of 5) despite being last in
  // SIDE_TABS-plus-chat ordering — split the four flanking tabs 2/2 around it.
  const [leftTabs, rightTabs] = [SIDE_TABS.slice(0, 2), SIDE_TABS.slice(2)]

  return (
    // Borderless: the top hairline is replaced by a fade from transparent into
    // --surface-deep, so the bar separates from the canvas by fill alone (3a/3b).
    <nav
      className="fixed inset-x-0 bottom-0 z-40"
      style={{
        paddingBottom: 'env(safe-area-inset-bottom)',
        background: 'linear-gradient(180deg, transparent 0%, var(--background) 42%)',
      }}
      aria-label="Primary"
    >
      {/* A FLOATING BAR (the body look, 1 Jan 2027): one rounded panel off the edges, the page fading out under it. */}
      <div className="mx-auto max-w-lg px-3" style={{ height: TAB_BAR_HEIGHT_PX }}>
      <div className="body-bar flex h-[64px] items-stretch rounded-full px-1" data-tab-bar>
        {leftTabs.map(t => (
          <SideTabButton key={t.tab} {...t} active={activeTab === t.tab} onClick={() => onTabChange(t.tab)} />
        ))}

        <div className="flex flex-1 items-center justify-center">
          <button
            type="button"
            data-tour={TOUR_KEY.chat}
            onClick={() => onTabChange('chat')}
            aria-label={chatAttention ? 'Chat — your Personal TrAIner has something for you' : 'Chat'}
            aria-current={activeTab === 'chat' ? 'page' : undefined}
            // The active-tab ring and the attention ring never co-occur:
            // App suppresses chatAttention while the chat is the open tab.
            // FLUSH WHERE SOMETHING IS DOCKED ON THE BAR (design 2a, 26 Sep;
            // design 3a, 27 Sep). Raised, the 56px disc stands 24px proud of
            // the bar — straight into the middle of a composer or add bar
            // sitting directly on it. Everywhere else it stays raised.
            className={`relative flex shrink-0 items-center justify-center rounded-full text-primary-foreground transition-shadow glow-mint-box ${
              flatChatDisc ? 'size-11' : 'size-[52px]'
            } ${
              chatAttention ? 'chat-unread' : ''
            } ${
              activeTab === 'chat' ? 'ring-2 ring-primary/40 ring-offset-2 ring-offset-[color:var(--surface-deep)]' : ''
            }`}
            style={{ background: 'linear-gradient(180deg, color-mix(in oklab, var(--primary) 84%, white), var(--primary-2))' }}
          >
            <MessageCircle className={flatChatDisc ? 'size-5' : 'size-6'} />
            {chatAttention && (
              <>
                <span data-testid="chat-unread-ring" aria-hidden="true" className="chat-unread-ring" />
                <span
                  data-testid="chat-attention-dot"
                  aria-hidden="true"
                  className="chat-attention-dot absolute -right-0.5 -top-0.5 size-3 rounded-full bg-[color:var(--background)] p-[2px]"
                >
                  <span className="block size-full rounded-full bg-amber-400" />
                </span>
              </>
            )}
          </button>
        </div>

        {rightTabs.map(t => (
          <SideTabButton key={t.tab} {...t} active={activeTab === t.tab} onClick={() => onTabChange(t.tab)} />
        ))}
      </div>
      </div>
    </nav>
  )
}

function SideTabButton({
  tab,
  label,
  icon: Icon,
  active,
  onClick,
}: {
  tab: Tab
  label: string
  icon: typeof LayoutDashboard
  active: boolean
  onClick: () => void
}) {
  return (
    <button
      type="button"
      data-tour={TOUR_KEY[tab]}
      onClick={onClick}
      aria-current={active ? 'page' : undefined}
      className={`relative flex min-w-0 flex-1 flex-col items-center justify-center gap-0.5 ${
        active ? 'text-primary-text glow-mint' : 'text-muted-foreground'
      }`}
    >
      {/* NO BAR ABOVE THE ACTIVE TAB: Ashley, 4 Nov 2026, "Remove that". The 31 Oct handoff's 18x3 mint bar is gone;
          the tab she is on reads by its mint, glowing icon and bold label alone. */}
      {/* A SOFT PILL behind the icon he is on (22 Dec 2026): in Mocha, Dusk, Slate and Blush the two icon colours are the
          same shade, so colour alone never said which tab this is. */}
      <span
        data-tab-pill={active ? '' : undefined}
        className="flex h-7 w-14 max-w-full items-center justify-center rounded-full"
        style={active ? { background: 'color-mix(in oklab, var(--primary) 26%, transparent)' } : undefined}
      >
        <Icon className={`size-5 ${active ? 'glow-icon' : ''}`} />
      </span>
      {/* FIVE NAMES SHARE ONE BAR: they grow with the phone's text only as far as its width allows (2 Jan 2027: at the largest
          setting "Tools" ran off the screen). */}
      <span className={`whitespace-nowrap text-[min(0.75rem,3.3vw)] leading-tight ${active ? 'font-bold' : 'font-medium'}`}>{label}</span>
    </button>
  )
}
