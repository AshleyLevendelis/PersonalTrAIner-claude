// ---------------------------------------------------------------------------
// Appearance preferences. Turn 9 ("Rounded again — colour system kept,
// themes moved into Settings") replaces the old 2-option canvas
// (Lifted/Deep) with 4 full themes, each carrying its own canvas/surface/
// text tokens AND a default accent hue — plus an independent accent
// override so the user can pick a hue without changing the theme. Both
// resolve to data-attributes on <html>; index.css does the rest. Glow is
// unchanged from the prior round.
//
// DELIBERATE DEVIATION from the fitplan_<domain>_v1:<profileId> convention
// used by active-session-store.ts / timer-store.ts: this key carries NO
// profile suffix. Appearance is a device-level display preference, not
// per-profile data, and a global key is what lets main.tsx apply it
// synchronously before React mounts — a per-profile key couldn't be read
// until the profile resolved, which would mean a visible flash of the wrong
// theme on every cold load. Precedent: `fitplan_dev_mode` in dev-clock.ts.
// ---------------------------------------------------------------------------

import { PALETTE_THEME_IDS, PALETTE_LIGHT_IDS, type PaletteThemeName } from './palette-theme-ids'

const KEY = 'fitplan_appearance_v2'
const LEGACY_KEY = 'fitplan_appearance_v1'

export type GlowLevel = 'off' | 'subtle' | 'full'
/** The five violet themes (27 Nov 2026) and his twenty-six palettes (19 Dec 2026, generated). */
export type ThemeName = 'nightshift' | 'ruby' | 'amethyst' | 'sapphire' | 'emerald' | PaletteThemeName
/** 'theme' means "use the active theme's own default accent" — not an override. */
export type AccentOverride =
  | 'theme' | 'mint' | 'coral' | 'violet' | 'sky' | 'lime' | 'amber' | 'rose' | 'gold'

export interface AppearanceRecord {
  glow: GlowLevel
  theme: ThemeName
  accent: AccentOverride
}

/** Nightshift (deep violet · mint) at full glow, no accent override — the shipped default, matching turn 3/9's Lifted-canvas values verbatim. */
export const DEFAULT_APPEARANCE: AppearanceRecord = { glow: 'full', theme: 'nightshift', accent: 'theme' }

const GLOW_VALUES: GlowLevel[] = ['off', 'subtle', 'full']
const THEME_VALUES: ThemeName[] = ['nightshift', 'ruby', 'amethyst', 'sapphire', 'emerald', ...PALETTE_THEME_IDS]

/**
 * Themes that paint on paper. A SET, not a name check, because four rules key off it: the accent's fill step, its
 * words step, its ink, and the glow clamp. Light themes came back 19 Dec 2026 (his "All 20, light and dark").
 */
const LIGHT_THEMES: ReadonlySet<ThemeName> = new Set<ThemeName>(PALETTE_LIGHT_IDS)

export function isLightTheme(theme: ThemeName): boolean {
  return LIGHT_THEMES.has(theme)
}

/**
 * The glow actually applied, which is not always the glow stored. A halo on paper is a grey smudge, so a light theme
 * caps glow at 'subtle'. Resolved here, never written back: Full comes back the moment a dark theme is picked.
 */
export function resolveGlow(record: AppearanceRecord): GlowLevel {
  if (isLightTheme(record.theme) && record.glow === 'full') return 'subtle'
  return record.glow
}

/** What "Match system" picks: the default of each kind. Teal Mint keeps the app's mint on paper. */
export const SYSTEM_DARK_THEME: ThemeName = 'nightshift'
export const SYSTEM_LIGHT_THEME: ThemeName = 'teal'

/**
 * THE EIGHT THEMES THAT WENT, and where each lands. Ashley, 27 Nov 2026: keep Nightshift, replace the rest with
 * violet-backed themes in red, purple, blue and green ("B: each leans"). A stored old theme moves to the new one
 * nearest its accent rather than snapping back to Nightshift unasked; Daylight had no violet twin and goes to the
 * default, and the other two light ones go to their accent's family.
 */
const THEME_MIGRATIONS: Record<string, ThemeName> = {
  ember: 'ruby', rosewood: 'ruby',
  graphite: 'amethyst',
  midnight: 'sapphire',
  field: 'emerald',
  // The three light themes of September go back to paper now there is paper again (19 Dec 2026): Daylight (mint) to
  // Teal Mint, Linen (warm) to Amber Sunset, Frost (cobalt) to Nordic Blue. A phone that never re-saved still holds
  // the old name, so it opens light again.
  daylight: 'teal', linen: 'sunset', frost: 'nordic',
}

function readTheme(raw: unknown): ThemeName {
  if (THEME_VALUES.includes(raw as ThemeName)) return raw as ThemeName
  if (typeof raw === 'string' && raw in THEME_MIGRATIONS) return THEME_MIGRATIONS[raw]
  return DEFAULT_APPEARANCE.theme
}
const ACCENT_VALUES: AccentOverride[] = ['theme', 'mint', 'coral', 'violet', 'sky', 'lime', 'amber', 'rose', 'gold']

/**
 * The old accent set was four of the other themes' own accents plus blue — an
 * axis that looked like five choices and offered one. The replacements are
 * picked to work across all five canvases, so two names change meaning and
 * two disappear.
 *
 * Anything unrecognised lands on 'theme' rather than a hue: a stored value we
 * cannot read is not evidence the user wanted any particular colour, and
 * 'theme' is the only option that is right by definition.
 */
const ACCENT_MIGRATIONS: Record<string, AccentOverride> = {
  orange: 'coral',
  yellowgreen: 'lime',
  blue: 'sky',
  purple: 'violet',
  mint: 'mint',
}

function readAccent(raw: unknown): AccentOverride {
  if (ACCENT_VALUES.includes(raw as AccentOverride)) return raw as AccentOverride
  if (typeof raw === 'string' && raw in ACCENT_MIGRATIONS) return ACCENT_MIGRATIONS[raw]
  return DEFAULT_APPEARANCE.accent
}

/** Pre-turn-9 shape, read once for migration. */
interface LegacyAppearanceRecord {
  glow?: unknown
  canvas?: unknown
}

/**
 * Both `canvas: 'lifted'` and `canvas: 'deep'` migrate to theme 'nightshift'
 * — turn 9's Settings mockup has no "Deep" equivalent at all, so this is the
 * simplest safe fallback rather than inventing a mapping the design never
 * specified. Glow carries over unchanged.
 */
function migrateLegacy(): AppearanceRecord | null {
  if (typeof localStorage === 'undefined') return null
  try {
    const raw = localStorage.getItem(LEGACY_KEY)
    if (!raw) return null
    const parsed: unknown = JSON.parse(raw)
    if (!parsed || typeof parsed !== 'object') return null
    const rec = parsed as LegacyAppearanceRecord
    const glow = GLOW_VALUES.includes(rec.glow as GlowLevel) ? (rec.glow as GlowLevel) : DEFAULT_APPEARANCE.glow
    return { glow, theme: 'nightshift', accent: 'theme' }
  } catch {
    return null
  }
}

export function getAppearance(): AppearanceRecord {
  if (typeof localStorage === 'undefined') return DEFAULT_APPEARANCE
  try {
    const raw = localStorage.getItem(KEY)
    if (raw) {
      const parsed: unknown = JSON.parse(raw)
      if (parsed && typeof parsed === 'object') {
        const rec = parsed as Partial<AppearanceRecord>
        // Field-by-field validation rather than a blanket cast: a stale or
        // hand-edited value must fall back to the default, never reach the
        // DOM as an unknown data-attribute that matches no rule.
        return {
          glow: GLOW_VALUES.includes(rec.glow as GlowLevel) ? (rec.glow as GlowLevel) : DEFAULT_APPEARANCE.glow,
          theme: readTheme(rec.theme),
          accent: readAccent(rec.accent),
        }
      }
    }
    const migrated = migrateLegacy()
    if (migrated) {
      saveAppearance(migrated)
      return migrated
    }
    return DEFAULT_APPEARANCE
  } catch {
    return DEFAULT_APPEARANCE
  }
}

export function saveAppearance(record: AppearanceRecord): void {
  try {
    localStorage.setItem(KEY, JSON.stringify(record))
  } catch {
    // Quota/private-mode failures are non-fatal — the in-memory state still
    // drives this session, it just won't survive a reload.
  }
}

/**
 * Writes all three axes onto <html>. Called from main.tsx before render (so
 * there is no flash) and again from useAppearance on every change.
 */
export function applyAppearance(record: AppearanceRecord): void {
  if (typeof document === 'undefined') return
  const el = document.documentElement
  el.setAttribute('data-glow', resolveGlow(record))
  el.setAttribute('data-theme', record.theme)
  el.setAttribute('data-accent', record.accent)
  // One flag, not a theme name, so index.css resolves every accent to its paper step with one rule pair.
  if (isLightTheme(record.theme)) el.setAttribute('data-canvas', 'light')
  else el.removeAttribute('data-canvas')
  // The phone's own bar and the installed app's frame follow the canvas, so a light theme is not framed in violet.
  const canvas = typeof getComputedStyle === 'function' ? getComputedStyle(el).getPropertyValue('--background').trim() : ''
  const meta = document.querySelector('meta[name="theme-color"]')
  if (meta && canvas) meta.setAttribute('content', canvas)
}
