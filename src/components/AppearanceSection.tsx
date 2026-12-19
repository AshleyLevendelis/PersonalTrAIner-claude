// ---------------------------------------------------------------------------
// The Appearance sheet.
//
// WHY IT IS SHAPED LIKE THIS. There are 31 themes x 9 accents x 3 glow levels
// (since 19 Dec 2026), and they used to be chosen from inside a dialog that
// covers the app it is repainting. You picked blind and found out afterwards.
// So the controls sit under a live preview of the real Home, painted from the
// tokens the choice actually sets — a bad pairing is visible before it is
// committed rather than after.
//
// THE BUG THIS ALSO FIXES. `accent: 'theme'` was the stored default and the
// type allowed it, but ACCENT_OPTIONS listed only the five hues, so there was
// no control anywhere that returned you to your theme's own accent. Tap one
// and it was permanent short of clearing localStorage. "Match theme" is now
// the first chip, and its swatch shows the CURRENT theme's accent, so it
// changes as the theme does.
// ---------------------------------------------------------------------------
import { Check, RotateCcw, AlertTriangle, Monitor } from 'lucide-react'
import type { GlowLevel } from '@/lib/appearance-store'
import { DEFAULT_APPEARANCE, isLightTheme, SYSTEM_DARK_THEME, SYSTEM_LIGHT_THEME } from '@/lib/appearance-store'
import {
  THEME_PREVIEWS, ACCENT_PREVIEWS, ACCENT_ORDER, DARK_THEME_ORDER, LIGHT_THEME_ORDER,
  resolveAccentColor, resolveInkOnAccent, contrastRatio, CONTRAST_FLOOR,
} from '@/lib/appearance-palette'

/**
 * What "Match system" picks (back 19 Dec 2026 with the light themes). The phone says one bit, light or dark, and the
 * honest answer to one bit is the default of each kind, said beside the button so nobody has to work out what it did.
 */
function systemTheme(): ThemeName {
  if (typeof window === 'undefined' || !window.matchMedia) return SYSTEM_DARK_THEME
  return window.matchMedia('(prefers-color-scheme: light)').matches ? SYSTEM_LIGHT_THEME : SYSTEM_DARK_THEME
}
import type { ThemeName } from '@/lib/appearance-store'
import type { AppearanceController } from '@/hooks/useAppearance'

const GLOW_LEVELS: GlowLevel[] = ['off', 'subtle', 'full']

/**
 * A static, representative sample of Home painted in the pending combination.
 *
 * Deliberately NOT the real Dashboard component: this must render five themes
 * it is not wearing, from explicit colours rather than from the cascade, and
 * pulling in the real one would drag the whole data layer into a settings
 * sheet. What it must get right is the RELATIONSHIPS — accent on canvas,
 * figure on surface, muted against both — because those are what a bad pair
 * breaks.
 */
function HomePreview({ theme, accent, glow }: { theme: ThemeName; accent: typeof ACCENT_ORDER[number]; glow: GlowLevel }) {
  const t = THEME_PREVIEWS[theme]
  const a = resolveAccentColor(theme, accent)
  const strength = glow === 'off' ? 0 : glow === 'subtle' ? 0.5 : 1
  // On paper a halo is a smudge: the preview draws the app's drop shadow there, as the app does.
  const halo = isLightTheme(theme) ? (strength === 0 ? undefined : `0 6px 16px ${a}40`) : strength === 0 ? undefined : `0 0 ${Math.round(18 * strength)}px ${a}${Math.round(strength * 90).toString(16).padStart(2, '0')}`
  return (
    <div
      className="overflow-hidden rounded-xl p-3"
      style={{ background: t.canvas, color: t.text, border: `1px solid ${t.hairline}` }}
      aria-hidden="true"
    >
      <div className="flex items-center justify-between">
        <span className="text-[0.625rem] uppercase tracking-widest" style={{ color: t.muted }}>Wednesday</span>
        <span className="inline-flex items-center gap-1 rounded-full px-2 py-[3px] text-[0.625rem]" style={{ background: t.surface }}>
          <span className="inline-block size-[5px] rounded-full" style={{ background: a }} />
          <span style={{ color: t.text }}>9 of 12 weeks</span>
        </span>
      </div>
      <div className="mt-2 flex gap-[3px]">
        {['✓', '✓', '◐', '○', '–', '○', '·'].map((g, i) => (
          <span key={i} className="flex h-[18px] flex-1 items-center justify-center rounded-[5px] text-[0.5625rem]"
            style={{ background: i < 3 ? t.surface : 'transparent', border: `1px solid ${i === 2 ? a : 'transparent'}`, color: t.muted }}>{g}</span>
        ))}
      </div>
      <p className="mt-2.5 text-[0.9375rem] font-semibold" style={{ color: t.text }}>Full Body Power</p>
      <p className="text-[0.6875rem]" style={{ color: t.muted }}>6 exercises · ~52 min</p>
      <div className="mt-2 flex h-[30px] items-center justify-center rounded-[9px] text-[0.75rem] font-semibold"
        style={{ background: a, color: resolveInkOnAccent(theme, accent), boxShadow: halo }}>
        Start session
      </div>
      <div className="mt-2.5 flex items-baseline gap-1.5">
        <span className="text-[1.25rem] font-semibold tabular-nums" style={{ color: t.text }}>86.0</span>
        <span className="text-[0.625rem]" style={{ color: t.muted }}>kg · −1.2 since week 1</span>
      </div>
      <div className="mt-2 grid grid-cols-3 gap-1.5">
        {[['1,840', 'kcal'], ['1.4', 'litres'], ['5,720', 'steps']].map(([n, l], i) => (
          <div key={l} className="rounded-[9px] px-2 py-1.5" style={{ background: t.surface }}>
            <p className="text-[0.75rem] font-semibold tabular-nums" style={{ color: t.text }}>{n}</p>
            <p className="text-[0.5625rem]" style={{ color: t.muted }}>{l}</p>
            <div className="mt-1 h-[2px] rounded-full" style={{ background: t.hairline }}>
              {/* Water is --chart-3 everywhere and never moves with the accent:
                  status must not depend on a cosmetic choice. */}
              <div className="h-full rounded-full" style={{ width: '60%', background: i === 1 ? '#5AA9E6' : a }} />
            </div>
          </div>
        ))}
      </div>
    </div>
  )
}

export function AppearanceSection({ appearance }: { appearance: AppearanceController }) {
  const { theme, accent, glow } = appearance
  const t = THEME_PREVIEWS[theme]
  // TWO COLOURS on paper (19 Dec 2026, light themes back): `resolved` is the button and the glow sample, `ink` is what a
  // link, a best and the active tab are printed in. The guard measures the INK, the job that fails first.
  const resolved = resolveAccentColor(theme, accent)
  const ink = resolveAccentColor(theme, accent, /* forText */ true)
  const ratio = contrastRatio(ink, t.canvas)
  const lowContrast = ratio < CONTRAST_FLOOR
  const glowClamped = isLightTheme(theme) && glow === 'full'
  // What the preview must show: the glow applied, not the glow stored.
  const effectiveGlow: GlowLevel = glowClamped ? 'subtle' : glow
  const isDefault = theme === DEFAULT_APPEARANCE.theme && accent === DEFAULT_APPEARANCE.accent && glow === DEFAULT_APPEARANCE.glow

  return (
    <div className="space-y-2">
      <h3 className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">Appearance</h3>
      <div className="space-y-4 rounded-md bg-[color:var(--surface-deep)] p-3">

        <div>
          <p className="text-[0.6875rem] uppercase tracking-wide text-muted-foreground">Preview</p>
          <div className="mt-2">
            <HomePreview theme={theme} accent={accent} glow={effectiveGlow} />
          </div>
        </div>

        {/* THEME — cards, not chips. A 22px swatch cannot show what a theme
            does to text on a surface, which is the thing being chosen. */}
        <div>
          <p className="text-sm font-medium">Theme</p>
          <p className="mt-0.5 text-xs text-muted-foreground">
            Sets canvas, surfaces and text. Complete stays green and attention stays amber in every theme, so status never depends on your pick.
          </p>
          {/* MATCH SYSTEM, first: not a theme of its own, it picks the default of whichever kind the phone is in and says
              which. Then Dark and Light, each in his order (19 Dec 2026). */}
          <button
            type="button"
            onClick={() => appearance.setTheme(systemTheme())}
            className="hit-slop-44 mt-3 inline-flex min-h-[38px] items-center gap-2 rounded-full px-3 text-[0.75rem]"
            style={{ background: 'var(--surface-raised)' }}
          >
            <Monitor className="size-3.5" />
            Match system
            <span className="text-[color:var(--muted-foreground)]">· {THEME_PREVIEWS[systemTheme()].label}</span>
          </button>
          {[
            { label: 'Dark', names: DARK_THEME_ORDER },
            { label: 'Light', names: LIGHT_THEME_ORDER },
          ].map(group => (
          <div key={group.label}>
          <p className="ds-label mt-3" data-theme-group={group.label}>{group.label}</p>
          <div className="mt-2 grid grid-cols-3 gap-2">
            {group.names.map(name => {
              const p = THEME_PREVIEWS[name]
              const active = theme === name
              // Each card previews the theme WITH the accent currently chosen, so the pair is judged together. Its tick
              // and bar are fills; its NAME is words, which on paper take the deeper step.
              const cardAccent = resolveAccentColor(name, accent)
              const cardInk = resolveAccentColor(name, accent, /* forText */ true)
              return (
                <button
                  key={name}
                  type="button"
                  aria-pressed={active}
                  onClick={() => appearance.setTheme(name)}
                  className="rounded-xl p-2.5 text-left hit-slop-44"
                  style={{
                    background: p.canvas,
                    border: `1px solid ${active ? cardAccent : p.hairline}`,
                    boxShadow: active ? `0 0 0 1px ${cardAccent}` : undefined,
                  }}
                >
                  <span className="flex items-center justify-between gap-1">
                    <span className="text-[0.75rem] font-semibold leading-tight" style={{ color: active ? cardInk : p.text }}>{p.label}</span>
                    {active && (
                      <span className="flex size-[14px] shrink-0 items-center justify-center rounded-full" style={{ background: cardAccent }}>
                        <Check className="size-2" style={{ color: resolveInkOnAccent(name, accent) }} />
                      </span>
                    )}
                  </span>
                  {/* THE SWATCH: the theme's card on its canvas, its accent beside it. */}
                  <span className="mt-1.5 flex items-center gap-1.5" data-theme-swatch>
                    <span className="block h-[14px] flex-1 rounded-md" style={{ background: p.card ?? p.surface, border: `1px solid ${p.hairline}` }} />
                    <span className="size-[14px] shrink-0 rounded-[4px]" style={{ background: cardAccent }} />
                  </span>
                  <span className="mt-1.5 block text-[0.5625rem] leading-tight" style={{ color: p.muted }}>{p.subtitle}</span>
                </button>
              )
            })}
          </div>
          </div>
          ))}
        </div>

        {/* ACTION COLOUR — names visible, not aria-label-only. A row of
            unlabelled swatches asks you to remember which is which. */}
        <div>
          <p className="text-sm font-medium">Action colour</p>
          <p className="mt-0.5 text-xs text-muted-foreground">Buttons, links and the chat key. Defaults to your theme — override it here.</p>
          <div className="mt-3 flex flex-wrap gap-2">
            {ACCENT_ORDER.map(value => {
              const a = ACCENT_PREVIEWS[value]
              const active = accent === value
              // THE SWATCH SHOWS THE TEXT STEP, not the fill. People judge an
              // accent by what a link looks like, and on a light canvas those
              // are two different colours — a chip painted in the fill would
              // promise a brightness the words never have. 'theme' has no
              // colour of its own, so its swatch borrows the theme's and
              // moves when the theme does.
              const swatch = resolveAccentColor(theme, value, /* forText */ true)
              const glowRgb = a.glowRgb ?? '255,255,255'
              return (
                <button
                  key={value}
                  type="button"
                  aria-pressed={active}
                  onClick={() => appearance.setAccent(value)}
                  className="hit-slop-44 inline-flex min-h-[38px] items-center gap-2 rounded-full px-3 text-[0.75rem]"
                  style={{
                    background: active ? `rgba(${glowRgb},.14)` : 'var(--surface-raised)',
                    border: `1px solid ${active ? `rgba(${glowRgb},.65)` : 'transparent'}`,
                  }}
                >
                  <span className="size-[16px] shrink-0 rounded-full" style={{ background: swatch }} />
                  <span>{a.label}</span>
                </button>
              )
            })}
          </div>
        </div>

        {/* CONTRAST GUARD — warn, never block. It is their app; the app's job
            is to say what it can see, not to overrule taste. */}
        {lowContrast && (
          <p className="flex items-start gap-2 rounded-md p-2 text-[0.71875rem] leading-[1.5]"
             style={{ background: 'rgba(var(--role-warn-rgb, 245 158 11) / .10)', color: 'var(--role-warn-text)' }}>
            <AlertTriangle className="mt-[1px] size-3.5 shrink-0" />
            <span>
              {ACCENT_PREVIEWS[accent].label === 'Match theme' ? t.label : ACCENT_PREVIEWS[accent].label} reads at {ratio.toFixed(1)}:1 against {t.label}&apos;s canvas — under the {CONTRAST_FLOOR}:1 floor for text you have to read.
            </span>
          </p>
        )}

        {/* GLOW — with a live sample, because "subtle" and "full" are not
            words anyone can picture. */}
        <div>
          <p className="text-sm font-medium">Glow</p>
          <p className="mt-0.5 text-xs text-muted-foreground">
            Halos on the action button, active states and key numbers
            {glowClamped && <span className="text-[color:var(--role-warn-text)]"> — clamped to subtle on {t.label}</span>}
          </p>
          <div className="mt-3 flex items-center gap-2">
            <div className="flex flex-1 gap-[3px] rounded-xl bg-background p-[3px]">
              {GLOW_LEVELS.map(level => (
                <button
                  key={level}
                  type="button"
                  aria-pressed={glow === level}
                  onClick={() => appearance.setGlow(level)}
                  className={`hit-slop-44 h-[38px] flex-1 rounded-[9px] text-[0.8125rem] capitalize transition-colors ${
                    glow === level ? 'font-semibold text-[color:var(--primary-foreground)]' : 'text-muted-foreground'
                  }`}
                  style={glow === level ? { background: 'linear-gradient(180deg, color-mix(in oklab, var(--primary) 84%, white), var(--primary-2))' } : undefined}
                >
                  {level}
                </button>
              ))}
            </div>
            <span className="flex size-[38px] shrink-0 items-center justify-center rounded-xl" style={{ background: 'var(--surface-raised)' }}>
              <span
                className="size-[9px] rounded-full"
                style={{
                  background: resolved,
                  boxShadow: effectiveGlow === 'off' ? undefined
                    : `0 0 ${effectiveGlow === 'full' ? 14 : 7}px ${resolved}`,
                }}
              />
            </span>
          </div>
        </div>

        <div className="flex items-center justify-between gap-3 border-t pt-3" style={{ borderColor: 'var(--hairline)' }}>
          <p className="text-[0.71875rem] leading-[1.5] text-muted-foreground">
            {t.label} · {accent === 'theme' ? 'theme accent' : `${ACCENT_PREVIEWS[accent].label.toLowerCase()} accent`} · glow {effectiveGlow}
          </p>
          <button
            type="button"
            onClick={appearance.reset}
            disabled={isDefault}
            className="hit-slop-44 inline-flex min-h-[38px] shrink-0 items-center gap-1.5 rounded-full px-3 text-[0.75rem] text-muted-foreground disabled:opacity-40"
            style={{ background: 'var(--surface-raised)' }}
          >
            <RotateCcw className="size-3" />
            Reset
          </button>
        </div>
      </div>
    </div>
  )
}
