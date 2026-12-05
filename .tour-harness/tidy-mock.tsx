// ---------------------------------------------------------------------------
// DESIGN MOCK-UPS FOR THE TIDY-UP (batches 3 and 4, 4 Dec 2026). NOT THE APP.
//
// Proposal pictures only, drawn with the app's own stylesheet, tokens, Button and icons so they look like the app,
// for Ashley to choose from (docs/design/tidy/proposal.md). Nothing here is wired to a store, and no driver checks
// anything on this page: it is a sketchbook. ?m=<name> picks the picture; tidy-shots.mjs photographs every one.
// When the build is approved, the real screens replace these and the verify: drivers read THOSE.
// ---------------------------------------------------------------------------
import { StrictMode, type ReactNode } from 'react'
import { createRoot } from 'react-dom/client'
import {
  ChevronRight, ChevronLeft, Watch, Smartphone, HeartPulse, Footprints, Moon, Bluetooth, ClipboardList, Trophy,
  CalendarDays, CalendarCheck, X, Plus, Share2, Play, Flag, Info, Check, Download,
} from 'lucide-react'
import { Button } from '@/components/ui/button'
import { AppearanceProvider } from '@/hooks/useAppearance'
import '@/index.css'

const m = new URLSearchParams(location.search).get('m') ?? 'profile-top'

function Page({ children, back = 'Home' }: { children: ReactNode; back?: string }) {
  return (
    <div className="min-h-[100dvh] bg-background px-4 pb-10 text-foreground">
      <div className="flex h-[52px] items-center text-[0.8125rem] text-muted-foreground">‹ {back}</div>
      <div className="space-y-5">{children}</div>
    </div>
  )
}
function Group({ label, note, children }: { label: string; note?: string; children: ReactNode }) {
  return (
    <section className="min-w-0 space-y-2">
      <h3 className="ds-label">{label}</h3>
      <div className="rounded-2xl px-3.5" style={{ background: 'var(--surface-raised)' }}>{children}</div>
      {note && <p className="px-1 text-[0.6875rem] text-muted-foreground">{note}</p>}
    </section>
  )
}
function Row({ label, value, tag, icon }: { label: string; value: string; tag?: 'NEW' | 'RENAMED' | 'MOVED'; icon?: ReactNode }) {
  return (
    <div className="flex min-h-[50px] w-full items-center gap-3 text-left [&:not(:first-child)]:border-t"
      style={{ borderColor: 'color-mix(in srgb, var(--foreground) 7%, transparent)' }}>
      {icon}
      <span className="shrink-0 text-[0.875rem]">{label}</span>
      {tag && <Tag t={tag} />}
      <span className="ml-auto min-w-0 truncate whitespace-nowrap text-[0.8125rem] text-muted-foreground">{value}</span>
      <ChevronRight className="size-4 shrink-0 text-[color:var(--text-dim)]" aria-hidden />
    </div>
  )
}
function Tag({ t }: { t: string }) {
  const c = t === 'NEW' ? 'var(--primary-text)' : t === 'CHANGED' || t === 'RENAMED' ? 'var(--chart-2)' : 'var(--muted-foreground)'
  return <span className="shrink-0 rounded-full border px-1.5 text-[0.5625rem] font-bold tracking-wider" style={{ color: c, borderColor: c }}>{t}</span>
}
function Callout({ children }: { children: ReactNode }) {
  return <p className="mt-1 flex items-center gap-1 text-[0.6875rem] font-semibold" style={{ color: 'var(--primary-text)' }}>→ {children}</p>
}
function Sheet({ title, back = 'Profile', children }: { title: string; back?: string; children: ReactNode }) {
  return <Page back={back}><h2 className="text-[1.375rem] font-bold tracking-[-.02em]">{title}</h2>{children}</Page>
}
function Card({ children, className = '' }: { children: ReactNode; className?: string }) {
  return <div className={`rounded-2xl px-3.5 py-3 ${className}`} style={{ background: 'var(--surface-raised)' }}>{children}</div>
}
function Toggle({ label, sub, on }: { label: string; sub: string; on?: boolean }) {
  return (
    <div className="flex items-start gap-3 py-2.5 [&:not(:first-child)]:border-t" style={{ borderColor: 'color-mix(in srgb, var(--foreground) 7%, transparent)' }}>
      <div className="min-w-0 flex-1"><p className="text-[0.875rem]">{label}</p><p className="mt-0.5 text-[0.71875rem] leading-snug text-muted-foreground">{sub}</p></div>
      <span className="mt-0.5 h-6 w-10 shrink-0 rounded-full p-0.5" style={{ background: on ? 'var(--primary)' : 'var(--hairline)' }}>
        <span className="block size-5 rounded-full bg-white" style={{ marginLeft: on ? 16 : 0 }} />
      </span>
    </div>
  )
}

// ---- 1. PROFILE, REORGANISED ------------------------------------------------------------------------------------
function ProfileTop() {
  return (
    <Page>
      <div className="flex items-center gap-4">
        <span className="flex size-16 shrink-0 items-center justify-center rounded-full text-[1.5rem] font-bold"
          style={{ background: 'color-mix(in srgb, var(--role-ai-accent) 40%, transparent)', boxShadow: 'inset 0 0 0 2px var(--primary)' }}>A</span>
        <div><p className="text-[1.5rem] font-bold leading-tight glow-text">Ashley</p><p className="text-[0.8125rem] text-muted-foreground">Build muscle · 4 days · Full gym</p></div>
      </div>
      <Group label="Account"><Row label="Email & sign-in" value="ash@…" /></Group>
      <Group label="Body & goals">
        <Row label="Height & weight" value="180 cm · 82 kg" />
        <Row label="Goal" value="Build muscle → 85 kg" />
        <Row label="Daily activity" value="Moderate · 8,000 steps" tag="NEW" />
        <Row label="Injuries & health" value="Left knee" tag="RENAMED" />
      </Group>
      <Group label="Training">
        <Row label="Schedule" value="Mon Tue Thu Sat" />
        <Row label="Equipment" value="Full gym" />
        <Row label="Known lifts" value="Squat 100 kg" />
        <Row label="Exercises to avoid" value="None" />
        <Row label="Style & recovery" value="Hypertrophy" />
        <Row label="Pause my plan" value="Off" tag="MOVED" />
      </Group>
      <Group label="Food">
        <Row label="Allergies" value="None recorded" />
        <Row label="Diet" value="No restrictions" />
        <Row label="Foods you like" value="Salmon, oats" />
        <Row label="Foods to avoid" value="None" />
        <Row label="Calories & macros" value="Shown" tag="NEW" />
        <Row label="Meals & shopping" value="Shop Sunday" />
      </Group>
      <Group label="Your Personal TrAIner">
        <Row label="What it remembers" value="12 things" tag="RENAMED" />
        <Row label="Reminders" value="Normal · up to 3 a day" tag="MOVED" />
        <Row label="Chat replies" value="Type out · Normal" tag="RENAMED" />
      </Group>
      <Group label="Phone & watch" note="On the website this group is one row: “Needs the phone app”, opening what it does and where to get it.">
        <Row label="Steps" value="On · Health Connect" icon={<Footprints className="size-4 text-muted-foreground" />} tag="RENAMED" />
        <Row label="Heart rate & strap" value="Polar H10" icon={<HeartPulse className="size-4 text-muted-foreground" />} tag="NEW" />
        <Row label="Watch workouts & sleep" value="Off" icon={<Moon className="size-4 text-muted-foreground" />} tag="NEW" />
        <Row label="Watch app" value="Get it" icon={<Watch className="size-4 text-muted-foreground" />} tag="NEW" />
      </Group>
      <Group label="App">
        <Row label="Appearance" value="Emerald" />
        <Row label="Replay the tour" value="" tag="NEW" />
        <Row label="Help test the app" value="Off" />
      </Group>
      <Group label="Your data">
        <Row label="Download my data" value="" icon={<Download className="size-4 text-muted-foreground" />} />
        <Row label="Start a new plan" value="Setup again" tag="MOVED" />
      </Group>
      <div className="space-y-1.5 pt-1">
        <p className="text-[0.6875rem] leading-snug text-muted-foreground">Deleting removes your account, sign-in and everything in it. It cannot be undone.</p>
        <Button size="sm" variant="outline" className="h-11 text-xs text-destructive border-destructive/40">Delete everything</Button>
      </div>
    </Page>
  )
}

// ---- 2. THE WATCH APP SHEET ----------------------------------------------------------------------------------------
function WatchSheet() {
  return (
    <Sheet title="Watch app">
      <Card className="flex gap-3">
        <Watch className="mt-0.5 size-6 shrink-0" style={{ color: 'var(--primary-text)' }} />
        <p className="text-[0.8125rem] leading-snug">Your plan on your wrist. Log sets with one tap, the rest buzzes when it is up, and walks, runs and planned cardio record heart rate and steps. Everything lands in the app.</p>
      </Card>
      <div className="space-y-2">
        <h3 className="ds-label">Get it on your watch</h3>
        <ol className="space-y-2.5 text-[0.8125rem] leading-snug">
          {[
            'Have this app on your phone, from Google Play.',
            'On the watch, open Play Store and scroll to “Apps on your phone”.',
            'Tap Personal TrAIner, then Install. Use the same Google account as the phone.',
            'Open Exercise on the phone once a day, so the watch has today’s session.',
          ].map((s, i) => (
            <li key={i} className="flex gap-2.5"><span className="flex size-6 shrink-0 items-center justify-center rounded-full text-[0.75rem] font-bold" style={{ background: 'rgba(var(--glow-rgb), .16)', color: 'var(--primary-text)' }}>{i + 1}</span><span className="pt-0.5">{s}</span></li>
          ))}
        </ol>
        <Button className="mt-1 h-11 w-full">Open Play Store on the phone</Button>
      </div>
      <Card>
        <p className="text-[0.8125rem] font-semibold">Works with</p>
        <p className="mt-1 text-[0.75rem] leading-snug text-muted-foreground">Wear OS watches, such as a Galaxy Watch 4 or newer, paired to an Android phone. Not on Apple Watch yet.</p>
        <p className="mt-2 text-[0.8125rem] font-semibold">Status</p>
        <p className="mt-1 flex items-center gap-1.5 text-[0.75rem] text-muted-foreground"><Check className="size-3.5" style={{ color: 'var(--primary-text)' }} />Watch seen today at 07:42</p>
      </Card>
      <Row label="Check what your watch shares" value="Report" icon={<ClipboardList className="size-4 text-muted-foreground" />} />
    </Sheet>
  )
}
function WebPhoneWatch() {
  return (
    <Sheet title="Phone & watch">
      <Card className="flex gap-3">
        <Smartphone className="mt-0.5 size-6 shrink-0" style={{ color: 'var(--primary-text)' }} />
        <p className="text-[0.8125rem] leading-snug">These need the phone app: steps counted for you, heart rate from a watch or a chest strap, workouts and sleep from your watch, and the watch app itself.</p>
      </Card>
      <Card>
        <p className="text-[0.8125rem] font-semibold">Get the phone app</p>
        <p className="mt-1 text-[0.75rem] leading-snug text-muted-foreground">Android, from Google Play. Sign in with the same email and everything here comes with you. iPhone is not ready yet.</p>
      </Card>
    </Sheet>
  )
}
function HomeWatchCard() {
  return (
    <Page back="(Home, under today's card)">
      <div className="rounded-[20px] px-4 py-3.5" style={{ background: 'var(--surface-raised)', border: '1px solid rgba(var(--glow-rgb), .25)' }}>
        <div className="flex items-start gap-3">
          <Watch className="mt-0.5 size-5 shrink-0" style={{ color: 'var(--primary-text)' }} />
          <div className="min-w-0 flex-1">
            <p className="text-[0.9375rem] font-bold">Got a Wear OS watch?</p>
            <p className="mt-0.5 text-[0.75rem] leading-snug text-muted-foreground">Log sets and record cardio from your wrist. Two minutes to set up.</p>
            <div className="mt-2.5 flex gap-2"><Button size="sm" className="h-11">Set it up</Button><Button size="sm" variant="ghost" className="h-11">Not now</Button></div>
          </div>
          <X className="size-4 text-muted-foreground" />
        </div>
      </div>
      <p className="px-1 text-[0.75rem] leading-snug text-muted-foreground">Alternative (not recommended): Android phone app only, shown once, gone for good on “Not now” or once the watch app has been seen.</p>
    </Page>
  )
}

// ---- 3. THE TOUR -----------------------------------------------------------------------------------------------
const STOPS: [string, string, string?][] = [
  ['Home', 'Quick tour?'], ['Home', 'Today’s card'], ['Home', 'The four rings'], ['Home', 'Progress, opened'],
  ['Nutrition', 'Rings and water'], ['Nutrition', 'The day strip'], ['Nutrition', 'Your meals'], ['Nutrition', 'A meal, opened'],
  ['Nutrition', 'Shopping list, opened', 'NEW'],
  ['Exercise', 'Today and the next six days', 'CHANGED'], ['Exercise', 'Log a set'], ['Exercise', 'Too easy / right / hard'],
  ['Exercise', 'The exercise ⋮'], ['Exercise', 'About: How to'], ['Exercise', 'About: Muscles'], ['Exercise', 'About: History'],
  ['Exercise', 'The day menu'], ['Exercise', 'What happened?'],
  ['Exercise', 'Start a workout: your own or cardio', 'NEW'],
  ['Tools', 'Four timers'], ['Tools', 'Plate calculator', 'CHANGED'], ['Tools', 'Program, history, shopping', 'NEW'],
  ['Tools', 'The gear'], ['Profile', 'Profile', 'CHANGED'], ['Profile', 'Reminders, opened', 'NEW'],
  ['Profile', 'Phone & watch, opened (phone app)', 'NEW'], ['Chat', 'Talk to me'],
]
function TourList() {
  return (
    <Page back="Proposed tour · 27 stops (26 on the website)">
      <ol className="space-y-[2px] text-[0.71875rem]">
        {STOPS.map(([tab, name, tag], i) => (
          <li key={i} className="flex items-center gap-2 rounded-lg px-2.5 py-[2px]" style={{ background: tag ? 'rgba(var(--glow-rgb), .08)' : 'var(--surface-raised)' }}>
            <span className="tabular-mono w-5 text-right text-muted-foreground">{i + 1}</span>
            <span className="w-[62px] shrink-0 text-muted-foreground">{tab}</span>
            <span className="min-w-0 flex-1 truncate">{name}</span>
            {tag && <Tag t={tag} />}
          </li>
        ))}
      </ol>
    </Page>
  )
}
function TourCard({ step, of, children }: { step: number; of: number; children: ReactNode }) {
  return (
    <div className="fixed inset-x-3 bottom-[86px] rounded-[18px] px-4 py-3.5 shadow-2xl" style={{ background: 'var(--card)', border: '1px solid rgba(var(--glow-rgb), .35)' }}>
      <p className="text-[0.8125rem] leading-snug">{children}</p>
      <div className="mt-3 flex items-center justify-between text-[0.75rem] text-muted-foreground"><span>{step} of {of}</span><span className="flex gap-3"><span>Skip</span><span className="font-semibold" style={{ color: 'var(--primary-text)' }}>Next</span></span></div>
    </div>
  )
}
function TourGrocery() {
  return (
    <Page back="Nutrition">
      <h2 className="text-[1.375rem] font-bold">Grocery · <span style={{ color: 'var(--primary-text)' }}>18 left</span></h2>
      {['Fruit & veg', 'Meat & fish', 'Dairy, eggs & alternatives'].map((a, j) => (
        <Group key={a} label={a}>{['2 bananas', '500 g broccoli', '1 kg chicken breast', '6 eggs', '500 g Greek yoghurt'].slice(j, j + 2).map(x => <Row key={x} label={x} value="" />)}</Group>
      ))}
      <TourCard step={9} of={27}>Your shopping list, built from the meals ahead. Tick things off as you shop, add your own, and share it. Pick 3, 7 or 14 days and it rebuilds.</TourCard>
    </Page>
  )
}
function TourStart() {
  return (
    <Page back="Exercise">
      <h2 className="text-[1.375rem] font-bold">Start a workout</h2>
      <Group label="Your own"><Row label="Empty workout" value="Add as you go" /><Row label="Saved: Hotel gym" value="5 exercises" /></Group>
      <Group label="Cardio"><Row label="Walk" value="Steps · heart rate" /><Row label="Run" value="Steps · heart rate" /><Row label="Assault bike" value="Heart rate" /></Group>
      <TourCard step={19} of={27}>Training off the plan? Start your own workout on any day, or pick a cardio session and press Start: I’ll pick up steps and heart rate while it runs, and it lands in your log.</TourCard>
    </Page>
  )
}

// ---- 4. HOME: WHAT EACH TILE OPENS ------------------------------------------------------------------------------
function HomeTiles() {
  return (
    <Page back="Home · what each tile opens">
      <div className="flex items-end justify-between">
        <div><p className="ds-label">Thursday 4 December</p><h2 className="mt-1 text-[1.75rem] font-bold">Morning, Ashley</h2></div>
        <span className="mb-0.5 inline-flex h-[30px] items-center gap-[5px] rounded-full border px-[11px]" style={{ background: 'rgba(var(--glow-rgb), .12)', borderColor: 'rgba(var(--glow-rgb), .3)', color: 'var(--primary-text)' }}><CalendarCheck className="size-[13px]" /><span className="text-[0.75rem] font-semibold">9 of 12 weeks</span></span>
      </div>
      <p className="text-right"><Callout>Weeks on plan: what counts, last 12 weeks</Callout></p>
      <Card>
        <p className="text-[0.75rem] text-muted-foreground">THIS WEEK · 2 of 4</p>
        <div className="mt-2 grid grid-cols-7 gap-1 text-center text-[0.6875rem]">
          {['M', 'T', 'W', 'T', 'F', 'S', 'S'].map((d, i) => <span key={i} className="rounded-lg py-2" style={{ background: i === 3 ? 'rgba(var(--glow-rgb), .18)' : 'var(--background)' }}>{d}</span>)}
        </div>
        <Callout>A day: Exercise, on that date</Callout>
      </Card>
      <section className="overflow-hidden rounded-[20px]" style={{ background: 'var(--surface-raised)' }}>
        <div className="grid grid-cols-2">
          <div className="border-r border-[color:var(--hairline)] px-3.5 py-4"><div className="flex items-center gap-2"><Trophy className="size-4" style={{ color: 'var(--primary-text)' }} /><span className="text-[1.0625rem] font-bold" style={{ color: 'var(--primary-text)' }}>100 kg × 5</span></div><p className="mt-1 text-[0.6875rem] text-muted-foreground">Squat · new PR · Mon</p><Callout>That lift’s History</Callout></div>
          <div className="px-3.5 py-4"><div className="flex items-center gap-2"><CalendarDays className="size-4" /><span className="text-[0.9375rem] font-bold">Pull Strength</span></div><p className="mt-1 text-[0.6875rem] text-muted-foreground">Tomorrow · ~55 min</p><Callout>Tomorrow on Exercise</Callout></div>
        </div>
      </section>
      <Card>
        <p className="text-[0.875rem] font-semibold">9 of 12 weeks on plan</p>
        <p className="mt-1 text-[0.75rem] leading-snug text-muted-foreground">A week counts when you train three quarters of its sessions. Missed weeks never reset it.</p>
        <div className="mt-2.5 flex gap-1">{Array.from({ length: 12 }, (_, i) => <span key={i} className="h-5 flex-1 rounded" style={{ background: [2, 5, 9].includes(i) ? 'var(--hairline)' : 'var(--primary)' }} />)}</div>
        <p className="mt-1 text-[0.625rem] text-muted-foreground">↑ the pill’s sheet</p>
      </Card>
    </Page>
  )
}

// ---- 5. SMALL ITEMS ---------------------------------------------------------------------------------------------
function Memory() {
  return (
    <Sheet title="What it remembers">
      <div className="flex gap-2">
        <input className="h-11 min-w-0 flex-1 rounded-xl border bg-background px-3 text-sm" placeholder="Something your trainer should know" defaultValue="I train fasted in the mornings" />
        <Button size="icon" className="size-11"><Plus className="size-4" /></Button>
      </div>
      <p className="text-[0.6875rem] text-muted-foreground">Saved in your words. Your trainer reads it before every reply; edit or delete it any time below.</p>
      <Group label="About you"><Row label="Works night shifts on Fridays" value="" /><Row label="Plays five-a-side on Wednesdays" value="" /></Group>
      <Group label="Training"><Row label="Prefers dumbbells to the barbell" value="" /></Group>
    </Sheet>
  )
}
function PastWeighIn() {
  return (
    <Sheet title="Weight" back="Home">
      <Card>
        <p className="text-[0.8125rem] font-semibold">Log a weigh-in</p>
        <div className="mt-2 flex gap-1.5 text-[0.75rem]">{['Today', 'Yesterday', 'Tue', 'Mon', 'Pick…'].map((d, i) => <span key={d} className="whitespace-nowrap rounded-full border px-3 py-2" style={i === 1 ? { borderColor: 'var(--primary)', color: 'var(--primary-text)' } : { borderColor: 'var(--hairline)' }}>{d}</span>)}</div>
        <div className="mt-2.5 flex gap-2"><input className="h-11 w-24 rounded-xl border bg-background px-3 text-sm" defaultValue="81.6" /><span className="self-center text-sm text-muted-foreground">kg</span><Button className="ml-auto h-11">Save for yesterday</Button></div>
      </Card>
      <Group label="This week · average 81.9 kg">
        {[['Thu 4', '82.1 kg'], ['Wed 3', '81.8 kg'], ['Mon 1', '82.0 kg']].map(([d, w]) => (
          <div key={d} className="flex min-h-[50px] items-center gap-3 [&:not(:first-child)]:border-t" style={{ borderColor: 'color-mix(in srgb, var(--foreground) 7%, transparent)' }}>
            <span className="text-[0.875rem]">{d}</span><span className="ml-auto text-[0.8125rem] text-muted-foreground">{w}</span><span className="text-[0.75rem] font-semibold" style={{ color: 'var(--primary-text)' }}>Edit</span>
          </div>
        ))}
      </Group>
      <p className="text-[0.6875rem] text-muted-foreground">Same for steps: the Steps ring’s box gets the same day chips (last 7 days). Edit opens the reading with Delete beside Save, and Undo after either.</p>
    </Sheet>
  )
}
function DataFooter() {
  return (
    <Page back="Profile · the bottom, today vs proposed">
      <p className="ds-label">Today</p>
      <Card className="space-y-2">
        <Button variant="outline" className="h-11 w-full">Pause my plan</Button>
        <Button variant="outline" className="h-11 w-full border-destructive/40 text-destructive">Start a new plan…</Button>
        <Button size="sm" variant="outline" className="h-11 text-xs text-destructive border-destructive/40">Delete everything</Button>
      </Card>
      <p className="ds-label">Proposed</p>
      <Card className="space-y-1.5">
        <Button variant="outline" className="h-11 w-full">Start a new plan…</Button>
        <p className="text-[0.6875rem] leading-snug text-muted-foreground">Answers setup again and builds a fresh plan. Your current plan and history stay saved but can’t be opened from here.</p>
      </Card>
      <Card className="space-y-1.5" >
        <p className="text-[0.6875rem] leading-snug text-muted-foreground">Removes your account, sign-in and everything in it. Cannot be undone.</p>
        <Button size="sm" variant="outline" className="h-11 text-xs text-destructive border-destructive/40">Delete everything</Button>
      </Card>
    </Page>
  )
}
function SmallCopy() {
  return (
    <Page back="Words that change">
      <Card>
        <p className="ds-label">Own workouts, under the saved list</p>
        <p className="mt-1.5 text-[0.75rem] text-muted-foreground line-through">Saved on this phone. They reach your other phones once the update is switched on.</p>
        <p className="mt-1 text-[0.8125rem]">Saved on this phone. Another phone won’t show them yet.</p>
      </Card>
      <Card>
        <p className="ds-label">The Undo line after a swap</p>
        <p className="mt-1.5 text-[0.8125rem]">Swapped Lat Pulldown for Seated Cable Row. · <b style={{ color: 'var(--primary-text)' }}>Undo</b></p>
        <p className="mt-2 text-[0.75rem] text-muted-foreground">Then, on the exercise’s ⋮ for 10 minutes: <b>Undo the swap</b>. After that, the ⋮ says “Too long ago to undo: swap it back instead.”</p>
      </Card>
      <Card>
        <p className="ds-label flex items-center gap-1"><Share2 className="size-3" />Share the list sends</p>
        <pre className="mt-1.5 whitespace-pre-wrap font-sans text-[0.75rem] leading-snug">{'Shopping list · 18 items\n\nFruit & veg\n• 2 bananas\n• 500 g broccoli\n\nMeat & fish\n• 1 kg chicken breast\n…'}</pre>
        <p className="mt-1 text-[0.6875rem] text-muted-foreground">Ticked items left out.</p>
      </Card>
      <Card>
        <p className="ds-label">Date of birth on Profile</p>
        <p className="mt-1.5 text-[0.8125rem]">The picker stops at 16, as setup does. <span className="text-muted-foreground">Today it allows 13.</span></p>
      </Card>
    </Page>
  )
}
function ChatStart() {
  const bubble = (who: 'me' | 'coach', t: ReactNode) => (
    <div className={`max-w-[82%] rounded-[18px] px-3.5 py-2.5 text-[0.875rem] ${who === 'me' ? 'ml-auto border' : ''}`}
      style={who === 'me' ? { background: 'var(--surface-raised)', borderColor: 'var(--hairline)' } : { background: 'color-mix(in srgb, var(--card) 86%, var(--primary) 14%)' }}>{t}</div>
  )
  return (
    <Page back="Chat · the screen half">
      {bubble('me', 'Start my workout')}
      {bubble('coach', <>Push Strength, 6 exercises, about 55 min.<div className="mt-2.5 flex gap-2"><span className="inline-flex h-11 items-center gap-1.5 rounded-full border px-4 text-[0.8125rem] font-semibold" style={{ borderColor: 'var(--primary)', color: 'var(--primary-text)' }}><Play className="size-3.5" />Start it</span></div></>)}
      <p className="text-[0.6875rem] text-muted-foreground">Tap: the session starts and Exercise opens, as Home’s Start does.</p>
      <div className="h-3" />
      {bubble('me', 'Done, finish it')}
      {bubble('coach', <>14 of 18 sets logged.<div className="mt-2.5 flex gap-2"><span className="inline-flex h-11 items-center gap-1.5 rounded-full border px-4 text-[0.8125rem] font-semibold" style={{ borderColor: 'var(--primary)', color: 'var(--primary-text)' }}><Flag className="size-3.5" />Finish session</span><span className="inline-flex h-11 items-center rounded-full border px-4 text-[0.8125rem]" style={{ borderColor: 'var(--hairline)' }}>Not yet</span></div></>)}
      <p className="text-[0.6875rem] text-muted-foreground">Tap: Exercise opens on its own finish check (sets left, effort 1-10). Never finished silently from the chat.</p>
      <p className="flex items-center gap-1 text-[0.6875rem] text-muted-foreground"><Info className="size-3" />The coach’s side (understanding the ask, the words) is Builder E8’s.</p>
      <ChevronLeft className="hidden" />
      <Bluetooth className="hidden" />
    </Page>
  )
}

const VIEWS: Record<string, () => ReactNode> = {
  'profile': ProfileTop, 'watch-sheet': WatchSheet, 'web-phone-watch': WebPhoneWatch,
  'home-watch-card': HomeWatchCard, 'tour-list': TourList, 'tour-grocery': TourGrocery, 'tour-start': TourStart,
  'home-tiles': HomeTiles, memory: Memory, 'past-weigh-in': PastWeighIn, 'data-footer': DataFooter, 'small-copy': SmallCopy,
  'chat-start': ChatStart,
}
const View = VIEWS[m] ?? ProfileTop
const scroll = Number(new URLSearchParams(location.search).get('scroll') ?? 0)
if (scroll) setTimeout(() => window.scrollTo(0, scroll), 300)
createRoot(document.getElementById('root')!).render(<StrictMode><AppearanceProvider><View /></AppearanceProvider></StrictMode>)
