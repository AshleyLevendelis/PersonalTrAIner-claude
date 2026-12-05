// ---------------------------------------------------------------------------
// DESIGN MOCK-UPS ONLY (Builder N1, batch 1, 4 Dec 2026): logging food, a drink and water yourself on Nutrition.
// Not the app. Drawn with the app's own stylesheet, tokens, rings and tab bar, and the food figures are the app's own
// food table (FOOD_DB) so every number on these pictures is one the build would print. Nothing here is wired to a
// store. ?screen=food-search | food-amount | food-not-listed | food-logged | water
// ---------------------------------------------------------------------------
import { StrictMode, type ReactNode } from 'react'
import { createRoot } from 'react-dom/client'
import { Search, X, Plus, Minus, Clock, MessageCircle, Pencil, ChevronRight, Check, Droplet, Trash2 } from 'lucide-react'
import { FOOD_DB } from '@/lib/food-db'
import { BottomTabBar } from '@/components/BottomTabBar'
import { NestedRings, RING_COLOR } from '@/components/nutrition/NutritionRings'
import { TODAY_RINGS, TODAY_RING_SIZE, ringShares } from '@/lib/nutrition-week'
import { AppearanceProvider } from '@/hooks/useAppearance'
import '@/index.css'

document.documentElement.style.overflow = 'hidden'
document.documentElement.style.scrollbarGutter = 'auto'
document.body.style.overflow = 'hidden'

const screen = new URLSearchParams(location.search).get('screen') ?? 'food-search'

function food(name: string) {
  const f = FOOD_DB.find(x => x.name === name)
  if (!f) throw new Error(`no food ${name}`)
  return f
}
function cost(name: string, grams: number) {
  const p = food(name).per100g
  const k = grams / 100
  return { kcal: Math.round(p.kcal * k), protein: +(p.protein * k).toFixed(1), carbs: Math.round(p.carbs * k), fat: +(p.fat * k).toFixed(1) }
}

const TARGETS = { calories: 2600, protein: 165, carbs: 300, fat: 80 }
const EATEN = { calories: 1240, protein: 92, carbs: 131, fat: 41 }

/** The Nutrition page behind a sheet: header, the real rings card, the meals header. */
function NutritionBehind({ waterMl = 1250, extraKcal = 0, children }: { waterMl?: number; extraKcal?: number; children?: ReactNode }) {
  const eaten = { ...EATEN, calories: EATEN.calories + extraKcal }
  return (
    <div className="flex flex-col gap-[18px] px-4 pt-4 pb-28">
      <div className="flex items-end justify-between">
        <h1 className="text-[1.75rem] font-bold leading-none">Nutri<span className="text-primary-text">tion</span></h1>
        <span className="text-[0.75rem] text-text-tertiary">Thu 4 Dec</span>
      </div>
      <div className="rounded-[24px] p-5" style={{ background: 'radial-gradient(120% 90% at 100% 0%, rgba(var(--glow-rgb), .20), rgba(var(--glow-rgb), 0) 55%), var(--surface-deep)', border: '1px solid rgba(var(--glow-rgb), .30)' }}>
        <div className="flex items-center justify-between">
          <span className="text-[0.625rem] font-semibold uppercase tracking-[.12em] text-primary-text">Today · 2 of 4 meals</span>
          <span className="flex h-8 items-center rounded-full px-3 text-[0.75rem] font-semibold" style={{ border: '1px solid color-mix(in srgb, var(--chart-3) 60%, transparent)', color: 'color-mix(in srgb, var(--chart-3) 60%, var(--foreground))' }}>+ Water</span>
        </div>
        <div className="mt-4 flex justify-center">
          <NestedRings size={TODAY_RING_SIZE} rings={TODAY_RINGS} shares={ringShares(eaten, TARGETS, { ml: waterMl, targetMl: 2500 })} label="">
            <span className="tabular-mono text-[1rem] font-bold leading-none text-primary-text">{(TARGETS.calories - eaten.calories).toLocaleString('en-GB')}</span>
            <span className="mt-1 text-[0.59375rem] text-text-tertiary">kcal left</span>
          </NestedRings>
        </div>
      </div>
      {children}
    </div>
  )
}

function Sheet({ title, onTop, children }: { title: string; onTop?: ReactNode; children: ReactNode }) {
  return (
    <div className="fixed inset-0 z-40 flex flex-col justify-end" style={{ background: 'rgba(0,0,0,.55)' }}>
      {onTop}
      <div className="max-h-[86vh] overflow-hidden rounded-t-[24px] px-4 pt-2 pb-6" style={{ background: 'var(--surface-deep)', borderTop: '1px solid rgba(var(--glow-rgb), .30)' }}>
        <div className="mx-auto mb-3 h-1 w-10 rounded-full" style={{ background: 'var(--hairline)' }} />
        <div className="mb-3 flex items-center justify-between">
          <h2 className="text-[1.125rem] font-bold">{title}</h2>
          <span className="flex size-9 items-center justify-center rounded-full" style={{ background: 'var(--surface-raised)' }}><X className="size-4" /></span>
        </div>
        {children}
      </div>
    </div>
  )
}

const Label = ({ children }: { children: ReactNode }) => (
  <p className="mb-2 mt-4 text-[0.625rem] font-semibold uppercase tracking-[.12em] text-text-tertiary">{children}</p>
)
const Chip = ({ children, on, tone }: { children: ReactNode; on?: boolean; tone?: 'water' }) => (
  <span
    className="inline-flex h-11 items-center gap-1.5 whitespace-nowrap rounded-full px-4 text-[0.8125rem] font-semibold"
    style={tone === 'water'
      ? { background: on ? 'color-mix(in oklab, var(--chart-3) 30%, transparent)' : 'color-mix(in oklab, var(--chart-3) 13%, transparent)', color: 'var(--chart-3)', border: on ? '1px solid var(--chart-3)' : '1px solid transparent' }
      : { background: on ? 'rgba(var(--glow-rgb), .20)' : 'var(--surface-raised)', color: on ? 'var(--primary-text)' : 'var(--foreground)', border: on ? '1px solid rgba(var(--glow-rgb), .55)' : '1px solid var(--hairline)' }}
  >{children}</span>
)
const Primary = ({ children }: { children: ReactNode }) => (
  <span className="flex h-12 w-full items-center justify-center rounded-2xl bg-primary text-[0.9375rem] font-bold text-primary-foreground">{children}</span>
)
const Row = ({ left, sub, right, icon }: { left: ReactNode; sub?: ReactNode; right?: ReactNode; icon?: ReactNode }) => (
  <div className="flex min-h-[52px] items-center gap-3" style={{ borderTop: '1px solid var(--hairline)' }}>
    {icon}
    <div className="min-w-0 flex-1">
      <p className="truncate text-[0.875rem] font-semibold">{left}</p>
      {sub && <p className="truncate text-[0.71875rem] text-text-tertiary">{sub}</p>}
    </div>
    {right}
  </div>
)
const Kcal = ({ n }: { n: number }) => (
  <span className="tabular-mono flex items-center gap-1.5 text-[0.8125rem]"><span className="size-2 rounded-[3px]" style={{ background: RING_COLOR.calories }} />{n} kcal</span>
)
const AddDot = () => (
  <span className="flex size-9 shrink-0 items-center justify-center rounded-full" style={{ background: 'rgba(var(--glow-rgb), .12)', border: '1px solid rgba(var(--glow-rgb), .30)', color: 'var(--primary-text)' }}><Plus className="size-4" /></span>
)

/** (a1) The search sheet the round + opens. */
function FoodSearch() {
  const results = ['latte whole milk', 'milk semi skimmed', 'milk whole', 'oat milk'].filter(n => FOOD_DB.some(f => f.name === n))
  return (
    <Sheet title="Log food or a drink">
      <div className="flex h-12 items-center gap-2 rounded-2xl px-3" style={{ background: 'var(--surface-base)', border: '1px solid rgba(var(--glow-rgb), .45)' }}>
        <Search className="size-4 text-text-tertiary" />
        <span className="flex-1 text-[0.9375rem]">milk<span className="ml-0.5 inline-block h-4 w-px align-middle" style={{ background: 'var(--primary-text)' }} /></span>
        <X className="size-4 text-text-tertiary" />
      </div>
      <Label>Quick add</Label>
      <div className="flex flex-wrap gap-2">
        {['Coffee', 'Tea', 'Apple', 'Banana', 'Glass of milk', 'Protein bar'].map(q => <Chip key={q}>{q}</Chip>)}
      </div>
      <Label>Foods</Label>
      {results.map(n => {
        const f = food(n)
        const unit = f.units ? Object.entries(f.units)[0] : null
        const g = unit ? unit[1] : 100
        return <Row key={n} left={n.replace(/^./, c => c.toUpperCase())} sub={unit ? `1 ${unit[0]} · ${g} ml` : 'per 100 ml'} right={<><Kcal n={cost(n, g).kcal} /><AddDot /></>} />
      })}
      <Label>Recent</Label>
      <Row icon={<Clock className="size-4 text-text-tertiary" />} left="Black coffee" sub="1 cup · yesterday" right={<><Kcal n={cost('black coffee', 237).kcal} /><AddDot /></>} />
      <Row icon={<Clock className="size-4 text-text-tertiary" />} left="Banana" sub="1 banana · Tue" right={<><Kcal n={cost('banana', 118).kcal} /><AddDot /></>} />
      <div className="mt-3 flex min-h-[48px] items-center gap-2 rounded-2xl px-3 text-[0.8125rem]" style={{ border: '1px dashed var(--hairline)' }}>
        <span className="flex-1 text-text-tertiary">Can't find it?</span>
        <span className="font-semibold text-primary-text">It's not listed <ChevronRight className="inline size-4" /></span>
      </div>
    </Sheet>
  )
}

/** (a2) A food picked: how much, in its own units, which meal, the numbers, Log. */
function FoodAmount() {
  const c = cost('banana', 118)
  return (
    <Sheet title="Banana">
      <p className="-mt-2 text-[0.75rem] text-text-tertiary">From the app's food list</p>
      <Label>How much</Label>
      <div className="flex items-center gap-3">
        <span className="flex size-12 items-center justify-center rounded-2xl" style={{ background: 'var(--surface-raised)' }}><Minus className="size-5" /></span>
        <span className="tabular-mono flex h-12 flex-1 items-center justify-center rounded-2xl text-[1.375rem] font-bold" style={{ background: 'var(--surface-base)', border: '1px solid rgba(var(--glow-rgb), .45)' }}>1</span>
        <span className="flex size-12 items-center justify-center rounded-2xl" style={{ background: 'var(--surface-raised)' }}><Plus className="size-5" /></span>
      </div>
      <div className="mt-2 flex gap-2">
        <Chip on>banana (118 g)</Chip><Chip>½ banana</Chip><Chip>grams</Chip>
      </div>
      <Label>Add to</Label>
      <div className="flex flex-wrap gap-2">
        <Chip>Breakfast</Chip><Chip>Lunch</Chip><Chip on>Snack</Chip><Chip>Dinner</Chip>
      </div>
      <div className="mt-5 grid grid-cols-4 gap-2 rounded-2xl p-3" style={{ background: 'var(--surface-raised)' }}>
        {([['kcal', c.kcal, 'calories'], ['protein', `${c.protein}g`, 'protein'], ['carbs', `${c.carbs}g`, 'carbs'], ['fat', `${c.fat}g`, 'fat']] as const).map(([l, v, k]) => (
          <div key={l} className="flex flex-col items-center">
            <span className="tabular-mono text-[1rem] font-bold">{v}</span>
            <span className="flex items-center gap-1 text-[0.6875rem] text-text-tertiary"><span className="size-2 rounded-[3px]" style={{ background: RING_COLOR[k] }} />{l}</span>
          </div>
        ))}
      </div>
      <p className="mt-2 text-[0.71875rem] text-text-tertiary">Counted as extra. Your planned meals stay as they are.</p>
      <div className="mt-4"><Primary>Log 1 banana · {c.kcal} kcal</Primary></div>
    </Sheet>
  )
}

/** (a3) Not listed: ask the coach (it estimates only when asked, his 15 Nov ruling) or type its numbers. */
function FoodNotListed() {
  return (
    <Sheet title="It's not listed">
      <p className="-mt-1 text-[0.8125rem] text-muted-foreground">"Flat white from Pret" isn't in the food list. Two ways to log it:</p>
      <div className="mt-3 flex min-h-[64px] items-center gap-3 rounded-2xl px-3" style={{ background: 'rgba(var(--glow-rgb), .10)', border: '1px solid rgba(var(--glow-rgb), .35)' }}>
        <MessageCircle className="size-5 text-primary-text" />
        <div className="flex-1">
          <p className="text-[0.875rem] font-semibold">Ask the coach to estimate it</p>
          <p className="text-[0.71875rem] text-text-tertiary">Shows its guess and what it assumed before anything is logged</p>
        </div>
        <ChevronRight className="size-4 text-text-tertiary" />
      </div>
      <Label>Or type its numbers (from the pack or the menu)</Label>
      <div className="flex flex-col gap-2">
        <div className="flex h-12 items-center rounded-2xl px-3 text-[0.9375rem]" style={{ background: 'var(--surface-base)', border: '1px solid var(--hairline)' }}>Flat white, Pret</div>
        <div className="grid grid-cols-4 gap-2">
          {[['kcal', '110'], ['protein g', '6'], ['carbs g', '9'], ['fat g', '6']].map(([l, v]) => (
            <div key={l} className="flex flex-col">
              <span className="tabular-mono flex h-12 items-center justify-center rounded-2xl text-[1rem] font-bold" style={{ background: 'var(--surface-base)', border: '1px solid var(--hairline)' }}>{v}</span>
              <span className="mt-1 text-center text-[0.6875rem] text-text-tertiary">{l}</span>
            </div>
          ))}
        </div>
        <p className="text-[0.71875rem] text-text-tertiary">Only calories are needed. Kept in Recent for next time.</p>
      </div>
      <Label>Add to</Label>
      <div className="flex flex-wrap gap-2"><Chip on>Breakfast</Chip><Chip>Lunch</Chip><Chip>Snack</Chip><Chip>Dinner</Chip></div>
      <div className="mt-4"><Primary>Log it · 110 kcal</Primary></div>
    </Sheet>
  )
}

/** (a4) After Log: the read-back line with Undo, and the extra in its meal. */
function FoodLogged() {
  const c = cost('banana', 118)
  return (
    <>
      <NutritionBehind extraKcal={c.kcal}>
        <div className="flex min-h-[48px] items-center gap-2 rounded-2xl px-3 text-[0.8125rem]" style={{ background: 'rgba(var(--glow-rgb), .10)', border: '1px solid rgba(var(--glow-rgb), .35)' }}>
          <Check className="size-4 text-primary-text" />
          <span className="flex-1">Banana · 1 · {c.kcal} kcal logged to Snack</span>
          <span className="font-semibold text-primary-text underline">Undo</span>
        </div>
        <div className="-mb-2 flex min-h-[44px] items-center justify-between px-1">
          <span className="text-[0.625rem] font-semibold uppercase tracking-[.12em] text-text-tertiary">Today's meals</span>
          <span className="flex size-9 items-center justify-center rounded-full" style={{ background: 'rgba(var(--glow-rgb), .12)', border: '1px solid rgba(var(--glow-rgb), .30)', color: 'var(--primary-text)' }}><Plus className="size-[18px]" /></span>
        </div>
        <div className="rounded-[20px] px-4 py-1" style={{ background: 'var(--surface-deep)' }}>
          <Row left="Snack · Greek yoghurt & berries" sub="Planned" right={<Kcal n={240} />} />
          <Row left="+ Banana" sub="Extra · 1 banana" right={<span className="flex items-center gap-2"><Kcal n={c.kcal} /><span className="flex size-9 items-center justify-center rounded-full" style={{ background: 'var(--surface-raised)' }}><Pencil className="size-3.5" /></span></span>} />
          <Row left="+ Black coffee" sub="Extra · 1 cup" right={<span className="flex items-center gap-2"><Kcal n={cost('black coffee', 237).kcal} /><span className="flex size-9 items-center justify-center rounded-full" style={{ background: 'var(--surface-raised)' }}><Pencil className="size-3.5" /></span></span>} />
        </div>
        <p className="px-1 text-[0.71875rem] text-text-tertiary">Tap ✎ on an extra to change the amount, move it to another meal or remove it.</p>
      </NutritionBehind>
      <Bar />
    </>
  )
}

/** (b) Water: any amount, units, today's list with remove, undo several, the target right there. */
function Water() {
  const logs = [['07:40', 250, 'cup'], ['10:15', 500, 'bottle'], ['12:30', 330, 'can-size'], ['14:05', 250, 'glass']] as const
  return (
    <Sheet title="Water">
      <div className="flex items-end justify-between">
        <p><span className="tabular-mono text-[1.75rem] font-bold" style={{ color: 'var(--chart-3)' }}>1.33</span><span className="text-text-tertiary"> / 2.5 L today</span></p>
        <span className="text-[0.75rem] text-text-tertiary">about 5 of 10 cups</span>
      </div>
      <Label>Add</Label>
      <div className="flex flex-wrap gap-2">
        {['150 ml', '250 ml · cup', '330 ml', '500 ml'].map(v => <Chip key={v} tone="water"><Droplet className="size-3.5" />{v}</Chip>)}
      </div>
      <div className="mt-2 flex items-center gap-2">
        <span className="tabular-mono flex h-11 w-20 items-center justify-center rounded-2xl text-[1rem] font-bold" style={{ background: 'var(--surface-base)', border: '1px solid var(--hairline)' }}>2</span>
        <div className="flex flex-1 gap-1 rounded-full p-1" style={{ background: 'var(--surface-base)', border: '1px solid var(--hairline)' }}>
          {['ml', 'cups', 'glasses', 'fl oz'].map((u, i) => (
            <span key={u} className="flex h-9 flex-1 items-center justify-center rounded-full text-[0.75rem] font-semibold" style={i === 1 ? { background: 'color-mix(in oklab, var(--chart-3) 30%, transparent)', color: 'var(--chart-3)' } : { color: 'var(--text-tertiary)' }}>{u}</span>
          ))}
        </div>
        <span className="flex h-11 items-center rounded-full px-4 text-[0.8125rem] font-bold" style={{ background: 'var(--chart-3)', color: '#0b1020' }}>Add</span>
      </div>
      <p className="mt-1 text-[0.6875rem] text-text-tertiary">2 cups = 500 ml</p>
      <div className="mt-3 flex min-h-[44px] items-center gap-2 rounded-2xl px-3 text-[0.8125rem]" style={{ background: 'color-mix(in oklab, var(--chart-3) 12%, transparent)' }}>
        <span className="flex-1">3 × 500 ml removed</span><span className="font-semibold underline" style={{ color: 'var(--chart-3)' }}>Undo</span>
      </div>
      <Label>Today</Label>
      {logs.map(([t, ml]) => (
        <Row key={t} icon={<Droplet className="size-4" style={{ color: 'var(--chart-3)' }} />} left={`${ml} ml`} sub={t} right={<span className="flex size-10 items-center justify-center rounded-full" style={{ background: 'var(--surface-raised)' }}><Trash2 className="size-4 text-text-tertiary" /></span>} />
      ))}
      <Label>Daily target</Label>
      <div className="flex items-center gap-3">
        <span className="flex size-11 items-center justify-center rounded-2xl" style={{ background: 'var(--surface-raised)' }}><Minus className="size-4" /></span>
        <span className="tabular-mono flex h-11 flex-1 items-center justify-center rounded-2xl text-[1rem] font-bold" style={{ background: 'var(--surface-base)' }}>2.5 L · 10 cups</span>
        <span className="flex size-11 items-center justify-center rounded-2xl" style={{ background: 'var(--surface-raised)' }}><Plus className="size-4" /></span>
      </div>
    </Sheet>
  )
}

function Bar() {
  return <BottomTabBar activeTab="nutrition" onTabChange={() => {}} />
}

function Page() {
  const sheet = screen === 'food-search' ? <FoodSearch /> : screen === 'food-amount' ? <FoodAmount /> : screen === 'food-not-listed' ? <FoodNotListed /> : screen === 'water' ? <Water /> : null
  if (screen === 'food-logged') return <FoodLogged />
  return (<><NutritionBehind /><Bar />{sheet}</>)
}

createRoot(document.getElementById('root')!).render(
  <StrictMode><AppearanceProvider><Page /></AppearanceProvider></StrictMode>,
)
