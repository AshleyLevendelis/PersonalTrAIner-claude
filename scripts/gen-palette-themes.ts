/**
 * THE TWENTY-SIX PALETTE THEMES (his ruling 19 Dec 2026, "All 20, light and dark", then six more dark ones).
 *
 * He sent poster palettes: six colours each, darkest to lightest. A poster palette is not a screen palette, so this
 * script is the DESIGN, written down: it maps each palette onto the app's theme tokens and then moves a colour's
 * LIGHTNESS ONLY (OKLCH L, hue and chroma kept where sRGB allows) until every floor holds:
 *
 *   dark  canvas = the darkest colour, cards a step toward the mid tone, words the lightest, the accent the brightest
 *         mid tone (glowing). The canvas darkens until every word token and every action colour clears its floor.
 *   light canvas = the lightest colour, cards white, words the darkest, the accent (a FILL) the most saturated mid
 *         tone. On paper the accent splits in two, as Daylight did: the fill only has to be found (3:1) and carry its
 *         ink (4.5:1); the WORDS step (--primary-text) is the same hue taken down until it reads at 4.5:1.
 *
 * Every adjustment is listed (ADJUSTMENTS) and printed. Run it to rewrite the generated block in src/index.css and
 * src/lib/palette-themes.ts; `--check` fails when either is out of date (test:palette-themes runs that).
 */
import { readFileSync, writeFileSync } from 'fs'
import { join, dirname } from 'path'
import { fileURLToPath } from 'url'

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..')

type Kind = 'dark' | 'light'
interface Source { id: string; label: string; kind: Kind; colours: [string, string, string, string, string, string] }

// His palettes, verbatim, in his order. The last five dark names are the lead's (they came unnamed), his to change.
export const SOURCES: Source[] = [
  { id: 'glacier', label: 'Glacier Blue', kind: 'dark', colours: ['#0A1F44', '#0D3E7C', '#1579E6', '#5BAFF9', '#B9DEFF', '#EAF6FF'] },
  { id: 'pistachio', label: 'Pistachio', kind: 'dark', colours: ['#1B3B1A', '#2E5D2C', '#5B8F43', '#8FCF6A', '#C7E9A5', '#F3FBE6'] },
  { id: 'lavender', label: 'Lavender', kind: 'dark', colours: ['#4B2E83', '#6C44D9', '#9671F6', '#BCA6FF', '#DDD0FF', '#F5F2FF'] },
  { id: 'aqua', label: 'Tropical Aqua', kind: 'dark', colours: ['#004D4D', '#007E7A', '#00B3A6', '#34DCC7', '#A6F4EA', '#E8FFFB'] },
  { id: 'rubyred', label: 'Ruby Red', kind: 'dark', colours: ['#5B0A14', '#8F0417', '#E11D3A', '#FF4757', '#FFA3AE', '#FFE8EB'] },
  { id: 'desert', label: 'Desert Sand', kind: 'dark', colours: ['#3E2A1F', '#6B4426', '#A0673A', '#D9A870', '#F4D9B6', '#FFF6E8'] },
  { id: 'cyan', label: 'Electric Cyan', kind: 'dark', colours: ['#001F2E', '#003E5C', '#007EA7', '#00C2FF', '#7BEFFF', '#E6FCFF'] },
  { id: 'olive', label: 'Olive Luxe', kind: 'dark', colours: ['#2B3A0A', '#4D6B17', '#7A9F2A', '#B4D658', '#D9EC9A', '#F5FAE6'] },
  { id: 'peach', label: 'Peach Sorbet', kind: 'dark', colours: ['#7A2E1E', '#C24D33', '#FF7A59', '#FFA98A', '#FFD6C2', '#FFF4EF'] },
  { id: 'cherry', label: 'Cherry Cola', kind: 'dark', colours: ['#2B010B', '#540012', '#8F001A', '#D4193C', '#FF6B7A', '#FFE7EA'] },
  { id: 'forest', label: 'Forest Sage', kind: 'dark', colours: ['#17251F', '#344B3A', '#65745A', '#A6A078', '#D6C99A', '#F1EBDD'] },
  { id: 'mocha', label: 'Mocha Rose', kind: 'dark', colours: ['#211B1A', '#382A28', '#60433D', '#916B60', '#C1A094', '#E8D8CE'] },
  { id: 'merlot', label: 'Merlot', kind: 'dark', colours: ['#1D1015', '#421B29', '#702B40', '#A64C61', '#D28B96', '#F1DDE0'] },
  { id: 'slate', label: 'Midnight Slate', kind: 'dark', colours: ['#111522', '#1E263B', '#303D59', '#536684', '#98A9C4', '#DCE3EF'] },
  { id: 'dusk', label: 'Dusk Violet', kind: 'dark', colours: ['#0D0B14', '#1E1829', '#352E46', '#6B5F84', '#B8AFCC', '#F4F2FA'] },
  { id: 'blush', label: 'Blush Pink', kind: 'light', colours: ['#9D174D', '#DB2777', '#F472B6', '#FDA4AF', '#FBCFE8', '#FFF1F6'] },
  { id: 'crimson', label: 'Crimson Rose', kind: 'light', colours: ['#7F1D1D', '#DC2626', '#F87171', '#FCA5A5', '#FEE2E2', '#FFF5F5'] },
  { id: 'teal', label: 'Teal Mint', kind: 'light', colours: ['#0B3D3B', '#115E59', '#14B8A6', '#5EEAD4', '#CFFAFE', '#F0FDFA'] },
  { id: 'sunset', label: 'Amber Sunset', kind: 'light', colours: ['#7C2D12', '#EA580C', '#F59E0B', '#FCD34D', '#FEF3C7', '#FFFDF4'] },
  { id: 'nordic', label: 'Nordic Blue', kind: 'light', colours: ['#0F172A', '#1D4ED8', '#3B82F6', '#93C5FD', '#DBEAFE', '#F8FAFF'] },
  { id: 'royal', label: 'Royal Violet', kind: 'light', colours: ['#4C1D95', '#7C3AED', '#A78BFA', '#C4B5FD', '#EDE9FE', '#FAF5FF'] },
  { id: 'neutral', label: 'Modern Neutral', kind: 'light', colours: ['#111827', '#374151', '#6B7280', '#D1D5DB', '#E5E7EB', '#F9FAFB'] },
  { id: 'golden', label: 'Gold', kind: 'light', colours: ['#4D3200', '#B7791F', '#F4B400', '#FFD766', '#FFF1C2', '#FFFBE6'] },
  { id: 'emeraldgreen', label: 'Emerald Green', kind: 'light', colours: ['#064E3B', '#10B981', '#34D399', '#A7F3D0', '#D1FAE5', '#F0FDF4'] },
  { id: 'azure', label: 'Azure Blue', kind: 'light', colours: ['#0B2545', '#134E7C', '#3B82F6', '#93C5FD', '#DBEAFE', '#F8FAFF'] },
  { id: 'coralblush', label: 'Coral Blush', kind: 'light', colours: ['#7F1D3F', '#BE185D', '#F43F5E', '#FB7185', '#FED7AA', '#FFF7ED'] },
]

/** The app's eight accent overrides, as index.css has them (bright, deep). Every theme must carry every one. */
const ACCENTS: Record<string, [string, string]> = {
  mint: ['#5BE9C2', '#3ED3AA'], coral: ['#FF7A6B', '#E8493A'], violet: ['#B49BFF', '#7C5AE0'], sky: ['#6FB7FF', '#2E7FE0'],
  lime: ['#C6F24E', '#8FBE1F'], amber: ['#FF8A3D', '#E85F14'], rose: ['#FF8FA3', '#E85A78'], gold: ['#FFD166', '#E6B02E'],
}

// --- colour maths ----------------------------------------------------------------------------------------------
const hexToRgb = (h: string): [number, number, number] => { const n = parseInt(h.slice(1), 16); return [(n >> 16) & 255, (n >> 8) & 255, n & 255] }
const rgbToHex = (r: number, g: number, b: number) => '#' + [r, g, b].map(v => Math.max(0, Math.min(255, Math.round(v))).toString(16).padStart(2, '0')).join('').toUpperCase()
const toLin = (v: number) => { const c = v / 255; return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4 }
const fromLin = (c: number) => 255 * (c <= 0.0031308 ? 12.92 * c : 1.055 * c ** (1 / 2.4) - 0.055)
export function luminance(hex: string) { const [r, g, b] = hexToRgb(hex).map(toLin); return 0.2126 * r + 0.7152 * g + 0.0722 * b }
export function contrast(a: string, b: string) { const x = luminance(a), y = luminance(b); return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05) }

function toOklab(hex: string): [number, number, number] {
  const [r, g, b] = hexToRgb(hex).map(toLin)
  const l = Math.cbrt(0.4122214708 * r + 0.5363325363 * g + 0.0514459929 * b)
  const m = Math.cbrt(0.2119034982 * r + 0.6806995451 * g + 0.1073969566 * b)
  const s = Math.cbrt(0.0883024619 * r + 0.2817188376 * g + 0.6299787005 * b)
  return [0.2104542553 * l + 0.793617785 * m - 0.0040720468 * s, 1.9779984951 * l - 2.428592205 * m + 0.4505937099 * s, 0.0259040371 * l + 0.7827717662 * m - 0.808675766 * s]
}
function fromOklab([L, A, B]: [number, number, number]): string {
  const l = (L + 0.3963377774 * A + 0.2158037573 * B) ** 3
  const m = (L - 0.1055613458 * A - 0.0638541728 * B) ** 3
  const s = (L - 0.0894841775 * A - 1.291485548 * B) ** 3
  return rgbToHex(fromLin(4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s), fromLin(-1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s), fromLin(-0.0041960863 * l - 0.7034186147 * m + 1.707614701 * s))
}
/** OKLab distance, for "are these two colours told apart?". 0.1 is clearly different; under 0.05 reads as one. */
export function deltaE(a: string, b: string) { const x = toOklab(a), y = toOklab(b); return Math.hypot(x[0] - y[0], x[1] - y[1], x[2] - y[2]) }
function withL(hex: string, L: number): string {
  // Keep the hue; shrink chroma only as far as the sRGB gamut forces.
  const [, a, b] = toOklab(hex)
  for (let k = 1; k >= 0; k -= 0.02) {
    const out = fromOklab([L, a * k, b * k]); const back = toOklab(out)
    if (Math.abs(back[0] - L) < 0.004) return out
  }
  return fromOklab([L, 0, 0])
}
const lightness = (hex: string) => toOklab(hex)[0]
export function mix(a: string, b: string, t: number) { const x = toOklab(a), y = toOklab(b); return fromOklab([x[0] + (y[0] - x[0]) * t, x[1] + (y[1] - x[1]) * t, x[2] + (y[2] - x[2]) * t]) }
/** sRGB mix (how a CSS gradient interpolates). */
function srgbMix(a: string, b: string, t: number) { const x = hexToRgb(a), y = hexToRgb(b); return rgbToHex(...(x.map((v, i) => v + (y[i] - v) * t) as [number, number, number])) }
/** The colour behind a button's words: the middle of its gradient, from the fill lifted 16% toward white (in oklab,
 * as the app's CSS does) to the deep end. */
export const buttonMid = (fill: string, deep: string) => srgbMix(mix(fill, '#FFFFFF', 0.16), deep, 0.5)
const rgbList = (hex: string) => hexToRgb(hex).join(', ')
const rgba = (hex: string, a: number) => `rgba(${rgbList(hex)}, ${a})`

/** Move a colour's lightness in one direction, by the smallest step, until `ok` holds. */
function nudge(hex: string, dir: 1 | -1, ok: (c: string) => boolean): string {
  if (ok(hex)) return hex
  let L = lightness(hex)
  for (let i = 0; i < 200; i++) { L += dir * 0.005; if (L <= 0 || L >= 1) break; const c = withL(hex, L); if (ok(c)) return c }
  return dir > 0 ? '#FFFFFF' : '#000000'
}

// --- the floors (the house's seven, from appearance-palette.ts) ------------------------------------------------
const F = { foreground: 12, tertiary: 7, muted: 4.5, primaryText: 4.5, numHero: 7, aiText: 4.5, ink: 4.5, fill: 3 }

export interface Theme {
  id: string; label: string; kind: Kind; source: string[]
  tokens: Record<string, string>
  adjustments: string[]
}

const note = (adj: string[], name: string, from: string, to: string) => { if (from.toUpperCase() !== to.toUpperCase()) adj.push(`${name} ${from.toUpperCase()} -> ${to}`) }

function darkTheme(s: Source): Theme {
  const [p0, , p2, p3, p4, p5] = s.colours
  const adj: string[] = []
  // The canvas darkens until the lightest colour reads at 12:1 on a card and every one of the eight action-colour
  // overrides reads as words at 4.5:1 on a card. His own accent lightens instead (below), so a muted palette keeps its
  // canvas and gets a brighter mid tone.
  const surfaces = (bg: string) => ({ bg, card: mix(bg, p2, 0.12), secondary: mix(bg, p2, 0.2) })
  const bg = nudge(p0, -1, c => {
    const { card, secondary } = surfaces(c)
    return contrast(p5, card) >= F.foreground
      && Object.values(ACCENTS).every(([b]) => contrast(b, card) >= F.primaryText && contrast(b, secondary) >= F.primaryText)
  })
  note(adj, 'canvas (darkest)', p0, bg)
  const { card, secondary } = surfaces(bg)
  const onAll = (floor: number) => (c: string) => contrast(c, bg) >= floor && contrast(c, card) >= floor
  const fg = nudge(p5, 1, onAll(F.foreground)); note(adj, 'words (lightest)', p5, fg)
  const tertiary = nudge(mix(p5, p4, 0.5), 1, onAll(F.tertiary))
  const muted = nudge(mix(p4, p3, 0.5), 1, c => onAll(F.muted)(c) && contrast(c, secondary) >= F.muted)
  const accent = nudge(p3, 1, c => onAll(F.primaryText)(c) && contrast(c, secondary) >= F.primaryText); note(adj, 'accent', p3, accent)
  // The ink printed on every fill this theme can wear: its own accent and both ends of every override.
  const fills = [accent, ...Object.values(ACCENTS).flat()]
  const accent2Raw = mix(p3, p2, 0.5)
  let ink = withL(p0, 0.2)
  ink = nudge(ink, -1, c => fills.every(f => contrast(c, f) >= F.ink))
  const accent2 = nudge(accent2Raw, 1, c => contrast(ink, c) >= F.ink && contrast(ink, buttonMid(accent, c)) >= F.ink)
  const numHero = nudge(mix(p5, p3, 0.12), 1, onAll(F.numHero))
  const aiText = nudge('#DAD5FA', 1, onAll(F.aiText))
  return {
    id: s.id, label: s.label, kind: 'dark', source: s.colours, adjustments: adj,
    tokens: {
      '--background': bg, '--foreground': fg, '--card': card, '--card-foreground': fg, '--popover': card, '--popover-foreground': fg,
      '--secondary': secondary, '--secondary-foreground': fg, '--muted': card, '--muted-foreground': muted,
      '--accent': secondary, '--accent-foreground': fg, '--border': mix(bg, p2, 0.42), '--input': card,
      '--text-tertiary': tertiary, '--text-dim': mix(bg, p2, 0.42), '--surface-deep': mix(bg, p2, 0.06),
      '--surface-raised': rgba(p2, 0.28), '--line-emphasis': mix(bg, p2, 0.52), '--hairline': rgba(fg, 0.11),
      '--grain-rgb': rgbList(fg), '--theme-primary': accent, '--theme-primary-2': accent2, '--theme-glow-rgb': rgbList(accent),
      '--primary-text': 'var(--theme-primary)', '--primary-foreground': ink, '--num-hero': numHero,
      '--role-ai-bg': 'rgba(139, 123, 255, .10)', '--role-ai-border': 'rgba(139, 123, 255, .25)', '--role-ai-text': aiText,
      '--hero-wash': rgba(accent, 0.14),
    },
  }
}

/** The light accent steps every override takes on paper: worst case over every light canvas. Filled below. */
export const LIGHT_ACCENT_STEPS: Record<string, { dark: string; text: string; on: string }> = {}

function lightTheme(s: Source): Theme {
  const [p0, p1, p2, p3, p4, p5] = s.colours
  const adj: string[] = []
  const bg = p5, card = '#FFFFFF', secondary = mix(p5, p4, 0.55)
  const onAll = (floor: number) => (c: string) => [bg, card, secondary].every(x => contrast(c, x) >= floor)
  const fg = nudge(p0, -1, onAll(F.foreground)); note(adj, 'words (darkest)', p0, fg)
  const tertiary = nudge(mix(p0, p1, 0.35), -1, onAll(F.tertiary))
  const muted = nudge(mix(p1, p2, 0.25), -1, onAll(F.muted))
  // The fill: the more saturated of the two mid tones, taken down until it is found on paper (3:1) and carries an
  // ink at 4.5:1 (white first, else the darkest colour taken down).
  const chroma = (h: string) => { const [, a, b] = toOklab(h); return Math.hypot(a, b) }
  const start = chroma(p2) > chroma(p1) ? p2 : p1
  const darkInk = withL(p0, 0.22)
  const inkFor = (f: string) => {
    const behind = [f, buttonMid(f, withL(f, Math.max(0.05, lightness(f) - 0.05)))]
    return behind.every(b => contrast('#FFFFFF', b) >= F.ink) ? '#FFFFFF' : behind.every(b => contrast(darkInk, b) >= F.ink) ? darkInk : null
  }
  const accent = nudge(start, -1, c => contrast(c, bg) >= F.fill && contrast(c, card) >= F.fill && inkFor(c) !== null)
  note(adj, 'accent fill', start, accent)
  const ink = inkFor(accent)!
  const accent2 = nudge(withL(accent, Math.max(0.05, lightness(accent) - 0.05)), -1, c => contrast(ink, c) >= F.ink || ink !== '#FFFFFF')
  const accent2Final = contrast(ink, accent2) >= F.ink ? accent2 : accent
  const primaryText = nudge(accent, -1, onAll(F.primaryText)); note(adj, 'accent words', accent, primaryText)
  const numHero = nudge(mix(p0, primaryText, 0.3), -1, onAll(F.numHero))
  const aiText = nudge('#3F2E8C', -1, onAll(F.aiText))
  return {
    id: s.id, label: s.label, kind: 'light', source: s.colours, adjustments: adj,
    tokens: {
      '--background': bg, '--foreground': fg, '--card': card, '--card-foreground': fg, '--popover': card, '--popover-foreground': fg,
      '--secondary': secondary, '--secondary-foreground': fg, '--muted': mix(p5, p4, 0.35), '--muted-foreground': muted,
      '--accent': secondary, '--accent-foreground': fg, '--border': mix(p4, p3, 0.35), '--input': card,
      '--text-tertiary': tertiary, '--text-dim': mix(p4, p3, 0.5), '--surface-deep': mix(p5, p4, 0.45),
      '--surface-raised': rgba(p1, 0.08), '--line-emphasis': mix(p4, p3, 0.6), '--hairline': rgba(fg, 0.14),
      '--grain-rgb': rgbList(fg), '--theme-primary': accent, '--theme-primary-2': accent2Final, '--theme-glow-rgb': rgbList(accent),
      '--primary-text': primaryText, '--primary-foreground': ink, '--num-hero': numHero,
      '--role-ai-bg': 'rgba(124, 90, 224, .10)', '--role-ai-border': 'rgba(124, 90, 224, .22)', '--role-ai-text': aiText,
      '--hero-wash': rgba(accent, 0.08),
    },
  }
}

export const THEMES: Theme[] = SOURCES.map(s => (s.kind === 'dark' ? darkTheme(s) : lightTheme(s)))

// The eight overrides on paper: one fill step and one words step per accent, good on EVERY light canvas.
{
  const lights = THEMES.filter(t => t.kind === 'light')
  const surfaces = lights.flatMap(t => [t.tokens['--background'], t.tokens['--card'], t.tokens['--secondary']])
  for (const [name, [bright]] of Object.entries(ACCENTS)) {
    // On paper an override's deep end IS its fill (the override rule), so the words sit on buttonMid(fill, fill).
    const inkFor = (f: string) => [f, buttonMid(f, f)].every(b => contrast('#FFFFFF', b) >= F.ink) ? '#FFFFFF' : [f, buttonMid(f, f)].every(b => contrast('#08281F', b) >= F.ink) ? '#08281F' : null
    const dark = nudge(bright, -1, c => surfaces.every(s => contrast(c, s) >= F.fill) && inkFor(c) !== null)
    const text = nudge(dark, -1, c => surfaces.every(s => contrast(c, s) >= F.primaryText))
    LIGHT_ACCENT_STEPS[name] = { dark, text, on: inkFor(dark)! }
  }
}

/** The tokens every light canvas overrides, theme-independent (the old Daylight values, re-measured). */
export const LIGHT_CANVAS_TOKENS: Record<string, string> = {
  '--destructive': '#B7264B',
  '--role-warn': '#A85F00',
  '--role-warn-text': '#8A3A08',
  '--role-ai-accent': '#6A58E8',
  '--role-ai-label': '#5644C9',
  '--chart-2': '#6A58E8',
  '--chart-3': '#2D7FD3',
  '--chart-4': '#B06E00',
  '--chart-5': '#2D7FD3',
  '--ramp-label': 'color-mix(in srgb, var(--role-ai) 72%, black)',
}

// --- writers ---------------------------------------------------------------------------------------------------
const START = '/* @palette-themes:start (generated by scripts/gen-palette-themes.ts; edit there) */'
const END = '/* @palette-themes:end */'

function cssBlock(): string {
  const out: string[] = [START]
  for (const t of THEMES) {
    out.push(`/* Theme: ${t.label} (${t.kind}) — from ${t.source.join(' ')} */`)
    out.push(`[data-theme="${t.id}"] {`)
    for (const [k, v] of Object.entries(t.tokens)) out.push(`  ${k}: ${v};`)
    out.push('}')
  }
  out.push('/* The eight action colours on paper: a fill step (found at 3:1, its ink at 4.5:1) and a words step (4.5:1). */')
  for (const [name, s] of Object.entries(LIGHT_ACCENT_STEPS)) out.push(`[data-canvas="light"][data-accent="${name}"] { --accent-dark: ${s.dark}; --accent-text: ${s.text}; --accent-on: ${s.on}; }`)
  out.push(`[data-theme="${THEMES.filter(t => t.kind === 'light').map(t => t.id).join('"], [data-theme="')}"] { color-scheme: light; }`)
  out.push(END)
  return out.join('\n')
}

function tsFile(): string {
  const previews = THEMES.map(t => {
    const k = t.tokens
    return `  ${t.id}: { label: ${JSON.stringify(t.label)}, subtitle: ${JSON.stringify(t.kind === 'dark' ? 'dark · glow' : 'light · paper')}, canvas: '${k['--background']}', surface: '${k['--surface-raised']}', text: '${k['--foreground']}', muted: '${k['--muted-foreground']}', hairline: '${k['--hairline']}', accent: '${k['--theme-primary']}', accent2: '${k['--theme-primary-2']}', card: '${k['--card']}', secondary: '${k['--secondary']}', light: ${t.kind === 'light'} },`
  })
  const inks = THEMES.map(t => {
    const k = t.tokens
    return `  ${t.id}: { textTertiary: '${k['--text-tertiary']}', numHero: '${k['--num-hero']}', roleAiText: '${k['--role-ai-text']}', primaryForeground: '${k['--primary-foreground']}', primaryText: '${k['--primary-text'].startsWith('#') ? k['--primary-text'] : k['--theme-primary']}' },`
  })
  return `// GENERATED by scripts/gen-palette-themes.ts (his 26 palettes, 19 Dec 2026). Do not edit by hand: change the script
// and run \`npx tsx scripts/gen-palette-themes.ts\`. test:palette-themes fails when this file is out of date.
export const PALETTE_THEME_IDS = ${JSON.stringify(THEMES.map(t => t.id))} as const
export type PaletteThemeName = typeof PALETTE_THEME_IDS[number]
export const PALETTE_DARK_IDS: PaletteThemeName[] = ${JSON.stringify(THEMES.filter(t => t.kind === 'dark').map(t => t.id))}
export const PALETTE_LIGHT_IDS: PaletteThemeName[] = ${JSON.stringify(THEMES.filter(t => t.kind === 'light').map(t => t.id))}

export const PALETTE_PREVIEWS = {
${previews.join('\n')}
} as const

export const PALETTE_INKS = {
${inks.join('\n')}
} as const

/** The light accent steps (fill, words, ink on the fill), as index.css carries them. */
export const LIGHT_ACCENT_STEPS: Record<string, { dark: string; text: string; on: string }> = ${JSON.stringify(LIGHT_ACCENT_STEPS)}

/** Where a palette colour moved to pass, per theme (lightness only, hue kept). */
export const PALETTE_ADJUSTMENTS: Record<string, string[]> = ${JSON.stringify(Object.fromEntries(THEMES.map(t => [t.id, t.adjustments])), null, 2)}
`
}

function main() {
  const check = process.argv.includes('--check')
  const cssPath = join(ROOT, 'src/index.css'), tsPath = join(ROOT, 'src/lib/palette-themes.ts')
  const css = readFileSync(cssPath, 'utf8')
  const a = css.indexOf(START), b = css.indexOf(END)
  if (a < 0 || b < 0) { console.error('index.css has no @palette-themes markers'); process.exit(1) }
  const nextCss = css.slice(0, a) + cssBlock() + css.slice(b + END.length)
  const nextTs = tsFile()
  let current = ''; try { current = readFileSync(tsPath, 'utf8') } catch { /* first run */ }
  if (check) {
    const stale = [nextCss !== css && 'src/index.css', nextTs !== current && 'src/lib/palette-themes.ts'].filter(Boolean)
    if (stale.length) { console.error(`  FAIL: out of date, re-run the generator: ${stale.join(', ')}`); process.exit(1) }
    console.log('  ok: the generated themes in index.css and palette-themes.ts are up to date')
    return
  }
  writeFileSync(cssPath, nextCss); writeFileSync(tsPath, nextTs)
  for (const t of THEMES) console.log(`${t.label.padEnd(16)} ${t.kind.padEnd(5)} ${t.adjustments.join('; ') || 'no change'}`)
  console.log('light accent steps:', JSON.stringify(LIGHT_ACCENT_STEPS))
}
if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) main()
