/**
 * Gate for the appearance system.
 *
 * THE BUG IT STARTED FROM. `AccentOverride` included 'theme' and
 * DEFAULT_APPEARANCE.accent was 'theme', but ACCENT_OPTIONS listed only the
 * five hues — so there was no control anywhere returning you to your theme's
 * own accent. Tapping one was permanent short of clearing localStorage. The
 * type said the state existed; nothing let a person reach it.
 *
 * That shape — a value the model allows and the UI cannot produce — is what
 * §1 checks in both directions.
 *
 * §3 exists because appearance-palette.ts deliberately duplicates index.css:
 * the sheet has to paint a theme it is not wearing, and custom properties
 * cannot be read from a theme that is not applied. Duplication is only safe
 * while something asserts the copies agree.
 */
import { readFileSync } from 'fs'
import { join, dirname } from 'path'
import { fileURLToPath } from 'url'
import { DEFAULT_APPEARANCE, getAppearance, isLightTheme, resolveGlow, SYSTEM_LIGHT_THEME, SYSTEM_DARK_THEME, type ThemeName } from '../src/lib/appearance-store'
import {
  THEME_PREVIEWS, ACCENT_PREVIEWS, THEME_ORDER, ACCENT_ORDER, DARK_THEME_ORDER, LIGHT_THEME_ORDER,
  THEME_INKS, THEME_SHADES, CONTRAST_FLOORS, resolveAccentColor, resolveInkOnAccent,
  contrastRatio, luminance, CONTRAST_FLOOR,
} from '../src/lib/appearance-palette'
import { LIGHT_ACCENT_STEPS, PALETTE_THEME_IDS, RINGS } from '../src/lib/palette-themes'
import { mix as oklabMix, deltaE, RING_GAP } from './gen-palette-themes'

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..')
const css = readFileSync(join(ROOT, 'src/index.css'), 'utf8')
const store = readFileSync(join(ROOT, 'src/lib/appearance-store.ts'), 'utf8')
const sheet = readFileSync(join(ROOT, 'src/components/AppearanceSection.tsx'), 'utf8')
const profile = readFileSync(join(ROOT, 'src/components/ProfileScreen.tsx'), 'utf8')

/** sRGB mix, for the colour behind a button's words (the middle of its gradient). */
function mixHex(a: string, b: string, t: number): string {
  const p = (h: string) => [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16))
  const [x, y] = [p(a), p(b)]
  return '#' + x.map((v, i) => Math.round(v + (y[i] - v) * t).toString(16).padStart(2, '0')).join('')
}

let failures = 0
const check = (label: string, ok: boolean, extra?: unknown) => {
  if (ok) console.log(`  ok: ${label}`)
  else { failures++; console.error(`  FAIL: ${label}${extra !== undefined ? ` — ${JSON.stringify(extra).slice(0, 240)}` : ''}`) }
}

console.log('\n1. Every value the type allows is reachable, and vice versa\n')
check('"Match theme" is offered as a control', ACCENT_ORDER.includes('theme'))
check('...and it is FIRST, where a default belongs', ACCENT_ORDER[0] === 'theme')
check('...and it is the shipped default', DEFAULT_APPEARANCE.accent === 'theme')
check('every accent the type allows has a chip', ACCENT_ORDER.length === Object.keys(ACCENT_PREVIEWS).length,
  { order: ACCENT_ORDER.length, previews: Object.keys(ACCENT_PREVIEWS).length })
check('every theme the type allows has a card', THEME_ORDER.length === Object.keys(THEME_PREVIEWS).length)
// THIRTY-ONE themes since 19 Dec 2026: the five violet ones of 27 Nov and his twenty-six palettes (fifteen dark,
// eleven light), nine accent chips (8 hues + "Match theme"). Pinned so the number is a decision.
check('...and there are 31 themes (20 dark, 11 light) and nine accent chips (sanity check on this check)',
  THEME_ORDER.length === 31 && DARK_THEME_ORDER.length === 20 && LIGHT_THEME_ORDER.length === 11 && ACCENT_ORDER.length === 9,
  { themes: THEME_ORDER.length, dark: DARK_THEME_ORDER.length, light: LIGHT_THEME_ORDER.length, accents: ACCENT_ORDER.length })
check('...his 26 palettes are all there, none twice', PALETTE_THEME_IDS.length === 26 && new Set(THEME_ORDER).size === 31)
check('...of which eight accents are hues and one is "Match theme"',
  ACCENT_ORDER.filter(a => a !== 'theme').length === 8)
check('...Nightshift first, then red, purple, blue, green in his order, then his dark palettes in the order he sent them',
  DARK_THEME_ORDER.join(',') === 'nightshift,ruby,amethyst,sapphire,emerald,glacier,pistachio,lavender,aqua,rubyred,desert,cyan,olive,peach,cherry,forest,mocha,merlot,slate,dusk', DARK_THEME_ORDER)
check('...and his light palettes in the order he sent them',
  LIGHT_THEME_ORDER.join(',') === 'blush,crimson,teal,sunset,nordic,royal,neutral,golden,emeraldgreen,azure,coralblush', LIGHT_THEME_ORDER)
check('every light theme is marked light, and only those', THEME_ORDER.every(t => isLightTheme(t) === LIGHT_THEME_ORDER.includes(t) && !!THEME_PREVIEWS[t].light === isLightTheme(t)))

console.log('\n2. Retired accent values migrate rather than vanishing\n')
// Read the map out of the source: importing it would need it exported purely
// for a test, and its correctness is what matters, not its visibility.
for (const [from, to] of [['orange', 'coral'], ['yellowgreen', 'lime'], ['blue', 'sky'], ['purple', 'violet'], ['mint', 'mint']]) {
  check(`${from} → ${to}`, new RegExp(`${from}:\\s*'${to}'`).test(store))
}
check('an unknown value falls back to theme, not to a hue',
  /return DEFAULT_APPEARANCE\.accent/.test(store) && DEFAULT_APPEARANCE.accent === 'theme')
check('the retired names are gone from the live set',
  !ACCENT_ORDER.some(a => (['orange', 'yellowgreen', 'blue', 'purple'] as string[]).includes(a)), ACCENT_ORDER)

// THE EIGHT RETIRED THEMES, read through the app's own reader off a stored record: each lands on the new theme of
// its accent's family, never on a value no rule paints. Daylight had no violet twin and goes to the default.
{
  const mem = new Map<string, string>()
  ;(globalThis as unknown as { localStorage: Storage }).localStorage = {
    getItem: k => mem.get(k) ?? null, setItem: (k, v) => { mem.set(k, v) }, removeItem: k => { mem.delete(k) },
    clear: () => mem.clear(), key: () => null, get length() { return mem.size },
  } as Storage
  const readAs = (theme: string) => { mem.clear(); mem.set('fitplan_appearance_v2', JSON.stringify({ glow: 'full', theme, accent: 'theme' })); return getAppearance().theme }
  // The three light themes of September open on paper again (19 Dec 2026): their nearest new light theme.
  for (const [from, to] of [
    ['ember', 'ruby'], ['rosewood', 'ruby'], ['linen', 'sunset'], ['graphite', 'amethyst'],
    ['midnight', 'sapphire'], ['frost', 'nordic'], ['field', 'emerald'], ['daylight', 'teal'],
  ] as const) check(`a saved ${from} opens as ${to}`, readAs(from) === to, readAs(from))
  check('a current theme reads back as itself', readAs('sapphire') === 'sapphire')
  check('an unknown theme falls back to Nightshift', readAs('neon') === 'nightshift')
}

console.log('\n3. The palette data and index.css agree\n')
for (const name of THEME_ORDER) {
  check(`${name} has a [data-theme] block`, new RegExp(`\\[data-theme="${name}"\\]`).test(css))
  const p = THEME_PREVIEWS[name]
  // The canvas is the one value a wrong preview would misrepresent most.
  check(`  ...and its --background matches the preview (${p.canvas})`,
    new RegExp(`\\[data-theme="${name}"\\][\\s\\S]{0,900}?--background:\\s*${p.canvas};`, 'i').test(css), p.canvas)
  // AND ITS ACCENT. Found by mutation: pinning only the canvas let index.css
  // and the preview disagree about --theme-primary without a word, which is
  // the exact drift this duplication was justified by a gate against — and
  // the exact value Ashley's ruling just changed in two files at once. The
  // preview would then paint a colour the app does not use, on the one screen
  // whose entire job is showing you what you are choosing.
  check(`  ...and its --theme-primary matches the preview (${p.accent})`,
    new RegExp(`\\[data-theme="${name}"\\][\\s\\S]{0,1400}?--theme-primary:\\s*${p.accent};`, 'i').test(css), p.accent)
  // A dark theme's words are its accent; on paper the words are their own deeper step (THEME_INKS.primaryText).
  check(`  ...and its --primary-text is ${isLightTheme(name) ? 'its words step' : 'its accent'}`,
    isLightTheme(name)
      ? new RegExp(`\\[data-theme="${name}"\\][\\s\\S]{0,1600}?--primary-text:\\s*${THEME_INKS[name].primaryText};`, 'i').test(css)
      : new RegExp(`\\[data-theme="${name}"\\][\\s\\S]{0,1600}?--primary-text:\\s*var\\(--theme-primary\\);`, 'i').test(css))
  check(`  ...and it defines --num-hero, --primary-foreground and the three role-ai tints`,
    ['--num-hero', '--primary-foreground', '--role-ai-bg', '--role-ai-border', '--role-ai-text'].every(tok =>
      new RegExp(`\\[data-theme="${name}"\\][\\s\\S]{0,1800}?${tok}:`, 'i').test(css)))
}
// ...AND NOTHING THEME-DEPENDENT IS LEFT IN :root. --role-ai-text lived there
// as one pale lilac for every canvas and measured 1.5:1 on paper; a token that
// has to change per theme cannot have a global default, or the theme that
// forgets to override it fails silently.
{
  const rootBlock = css.slice(css.indexOf(':root {'), css.indexOf('[data-glow="off"]'))
  for (const tok of ['--role-ai-text', '--role-ai-bg', '--role-ai-border']) {
    check(`${tok} no longer has a :root value`, !new RegExp(`^\\s*${tok}:`, 'm').test(rootBlock))
  }
  check('--role-ai itself stays global (the hue is not theme-dependent)', /^\s*--role-ai:/m.test(rootBlock))
}
for (const a of ACCENT_ORDER) {
  if (a === 'theme') {
    check('theme defines NO accent block, so the theme shows through',
      !/\[data-accent="theme"\]\s*\{/.test(css))
    continue
  }
  const bright = ACCENT_PREVIEWS[a].bright!
  check(`${a} block carries its bright value ${bright}`,
    new RegExp(`\\[data-accent="${a}"\\][^}]*--accent-bright:\\s*${bright};`, 'i').test(css))
}

console.log('\n4. Light canvases are back, keyed off one flag\n')
check('the store sets data-canvas="light" for a light theme and removes it otherwise',
  /if \(isLightTheme\(record\.theme\)\) el\.setAttribute\('data-canvas', 'light'\)/.test(store) && /else el\.removeAttribute\('data-canvas'\)/.test(store))
check('the paper override rule swaps every accent to its fill, words and ink steps',
  /\[data-canvas="light"\]\[data-accent\]:not\(\[data-accent="theme"\]\)\s*\{[^}]*--theme-primary:\s*var\(--accent-dark\)[^}]*--primary-text:\s*var\(--accent-text\)[^}]*--primary-foreground:\s*var\(--accent-on\)/.test(css))
for (const a of ACCENT_ORDER.filter(x => x !== 'theme')) {
  const st = LIGHT_ACCENT_STEPS[a]
  check(`${a} has its paper steps in index.css (${st.dark} / ${st.text} / ${st.on})`,
    new RegExp(`\\[data-canvas="light"\\]\\[data-accent="${a}"\\]\\s*\\{\\s*--accent-dark:\\s*${st.dark};\\s*--accent-text:\\s*${st.text};\\s*--accent-on:\\s*${st.on};`, 'i').test(css))
}
check('every light theme says color-scheme: light', LIGHT_THEME_ORDER.every(t => new RegExp(`\\[data-theme="${t}"\\][^{]*\\{\\s*color-scheme:\\s*light`).test(css) || new RegExp(`\\[data-theme="${t}"\\](,\\s*\\[data-theme="[a-z]+"\\])*\\s*\\{\\s*color-scheme:\\s*light`).test(css)))
check('the dark color-scheme rule leaves a light canvas alone (it would outrank the theme\'s own: same specificity, later)',
  /:root:not\(\[data-canvas="light"\]\)\s*\{\s*color-scheme:\s*dark/.test(css) && !/^\s*:root\s*\{\s*color-scheme:\s*dark/m.test(css))
check('the phone\'s bar colour follows the canvas', /getPropertyValue\('--background'\)[\s\S]{0,200}meta\[name="theme-color"\][\s\S]{0,120}setAttribute\('content', canvas\)/.test(store))
check('...and no dark one does', DARK_THEME_ORDER.every(t => !new RegExp(`\\[data-theme="${t}"\\][^{]{0,400}\\{\\s*color-scheme:\\s*light`).test(css)))
check('on paper a halo is clamped to subtle, and only on paper',
  resolveGlow({ glow: 'full', theme: 'teal', accent: 'theme' }) === 'subtle' && resolveGlow({ glow: 'full', theme: 'glacier', accent: 'theme' }) === 'full'
  && resolveGlow({ glow: 'off', theme: 'teal', accent: 'theme' }) === 'off')
check('...and the clamp is what the store applies', /setAttribute\('data-glow', resolveGlow\(record\)\)/.test(store))
check('"Match system" picks the default of each kind', SYSTEM_DARK_THEME === 'nightshift' && isLightTheme(SYSTEM_LIGHT_THEME) && /Match system/.test(sheet) && /setTheme\(systemTheme\(\)\)/.test(sheet))
check('the sheet groups the themes under Dark and Light', /label: 'Dark', names: DARK_THEME_ORDER/.test(sheet) && /label: 'Light', names: LIGHT_THEME_ORDER/.test(sheet))
check('an accent override resolves to its bright end on a dark canvas', resolveAccentColor('ruby', 'lime') === ACCENT_PREVIEWS.lime.bright)
check('...and to its paper steps on a light one', resolveAccentColor('teal', 'lime') === LIGHT_ACCENT_STEPS.lime.dark && resolveAccentColor('teal', 'lime', true) === LIGHT_ACCENT_STEPS.lime.text)
check('"Match theme" borrows the theme', THEME_ORDER.every(t => resolveAccentColor(t, 'theme') === THEME_PREVIEWS[t].accent))

console.log('\n5. The contrast guard measures rather than asserts\n')
check('black on white is 21:1', Math.round(contrastRatio('#000000', '#FFFFFF')) === 21)
check('a colour against itself is 1:1', Math.round(contrastRatio('#5BE9C2', '#5BE9C2')) === 1)
check('luminance is ordered', luminance('#FFFFFF') > luminance('#808080') && luminance('#808080') > luminance('#000000'))
// EVERY SHIPPED PAIR CLEARS THE FLOOR: nothing we ship asks a person to find a button they cannot see. (Until
// 27 Nov 2026 the light themes needed a separate, darker text step for this; every theme is dark now, so the
// accent the app paints is the one measured.)
const under: string[] = []
for (const th of THEME_ORDER) {
  for (const ac of ACCENT_ORDER) {
    const r = contrastRatio(resolveAccentColor(th, ac, true), THEME_PREVIEWS[th].canvas)
    if (r < CONTRAST_FLOOR) under.push(`${th}+${ac} ${r.toFixed(2)}:1`)
  }
}
check(`all ${THEME_ORDER.length * ACCENT_ORDER.length} shipped combinations clear ${CONTRAST_FLOOR}:1 AS TEXT`,
  under.length === 0, under)

// AND THE GUARD IS STILL REACHABLE — proven against a colour chosen to fail,
// not by requiring the shipped palette to contain one. Those are different
// claims, and conflating them is what made the first version of this check
// go red the moment the palette got better. A dormant guard on a safe palette
// is the goal; a guard that cannot fire at all is the defect.
check('the guard still fires on a colour that genuinely fails',
  contrastRatio('#3A2E6A', THEME_PREVIEWS.nightshift.canvas) < CONTRAST_FLOOR,
  contrastRatio('#3A2E6A', THEME_PREVIEWS.nightshift.canvas))

check('the guard exists and is a warning, not a block',
  /CONTRAST_FLOOR/.test(sheet) && !/disabled=\{lowContrast/.test(sheet))
check('the in-app guard measures the accent WORDS against the canvas (the job that fails first on paper)',
  /const ink = resolveAccentColor\(theme, accent, \/\* forText \*\/ true\)/.test(sheet) && /contrastRatio\(ink, t\.canvas\)/.test(sheet))

console.log('\n7. The sheet is wired, and chat settings left it\n')
check('ProfileScreen renders the section', /<AppearanceSection appearance=\{appearance\} \/>/.test(profile))
check('order is theme → action colour → glow',
  profile.indexOf('AppearanceSection') > 0 &&
  sheet.indexOf('>Theme<') < sheet.indexOf('>Action colour<') &&
  sheet.indexOf('>Action colour<') < sheet.indexOf('>Glow<'))
check('a live Home preview sits above the controls',
  sheet.indexOf('HomePreview') < sheet.indexOf('>Theme<'))
check('there is a reset back to the shipped default', /appearance\.reset/.test(sheet))
// Reveal speed is a chat behaviour. It must have LEFT appearance, not just
// exist somewhere.
//
// RE-ANCHORED 6 Sep 2026. This compared its position against the "Tone &
// context" heading, which the profile regrouping renamed and moved — so a
// correct screen went red on a heading string. The requirement was never
// about that heading: it is that the control is not inside AppearanceSection,
// which is what is checked now, by the component boundary rather than by a
// neighbouring word.
const revealAt = profile.indexOf('Chat reveal speed')
check('the reveal-speed control is in ProfileScreen at all (sanity check on this check)', revealAt > 0)
check('chat reveal speed moved out of Appearance',
  !/reveal|RevealSpeed/i.test(sheet), sheet.match(/.{0,40}reveal.{0,40}/i)?.[0])
check('...and still exists (not deleted in the move)', revealAt > 0)

console.log('\n8. Status colour never moves with a cosmetic choice\n')
check('water stays --chart-3 in the preview, not the accent', /#5AA9E6|--chart-3/.test(sheet))
check('the accent never overwrites --destructive or --role-warn',
  !/--destructive:\s*var\(--theme-primary/.test(css) && !/--role-warn[^:]*:\s*var\(--theme-primary/.test(css))

console.log('\n9. The seven contrast floors, measured for every theme\n')
// ---------------------------------------------------------------------------
// THE POINT OF THE WHOLE ROUND. Ashley: the light theme is hard to read. The
// cause was three tokens with no light value and an accent doing two jobs, and
// the way that stays fixed is a number per token per theme rather than an eye.
//
// Printed, not just asserted. A gate that says "ok" tells you nothing about
// how much room a value has; the table is what makes the next retune a
// decision instead of a guess.
// ---------------------------------------------------------------------------
{
  const COLS = [
    ['foreground', CONTRAST_FLOORS.foreground, (t: ThemeName) => [THEME_PREVIEWS[t].text, THEME_PREVIEWS[t].canvas]],
    ['tertiary', CONTRAST_FLOORS.textTertiary, (t: ThemeName) => [THEME_SHADES[t].textTertiary, THEME_PREVIEWS[t].canvas]],
    ['muted', CONTRAST_FLOORS.mutedForeground, (t: ThemeName) => [THEME_PREVIEWS[t].muted, THEME_PREVIEWS[t].canvas]],
    ['prim-text', CONTRAST_FLOORS.primaryText, (t: ThemeName) => [THEME_INKS[t].primaryText ?? THEME_PREVIEWS[t].accent, THEME_PREVIEWS[t].canvas]],
    ['num-hero', CONTRAST_FLOORS.numHero, (t: ThemeName) => [THEME_SHADES[t].numHero, THEME_PREVIEWS[t].canvas]],
    ['ai-text', CONTRAST_FLOORS.roleAiText, (t: ThemeName) => [THEME_SHADES[t].roleAiText, THEME_PREVIEWS[t].canvas]],
    ['on-fill', CONTRAST_FLOORS.primaryForeground, (t: ThemeName) => [THEME_INKS[t].primaryForeground, THEME_PREVIEWS[t].accent]],
  ] as const

  console.log('     theme      ' + COLS.map(c => `${c[0]}(${c[1]})`.padStart(14)).join(''))
  const below: string[] = []
  for (const t of THEME_ORDER) {
    const cells = COLS.map(([name, floor, pair]) => {
      const [fg, bg] = pair(t)
      const r = contrastRatio(fg, bg)
      if (r < floor) below.push(`${t}.${name} ${r.toFixed(2)} < ${floor}`)
      return `${r.toFixed(2)}${r < floor ? '!' : ' '}`.padStart(14)
    })
    console.log(`     ${t.padEnd(11)}${cells.join('')}`)
  }
  check(`all ${THEME_ORDER.length} themes clear all ${COLS.length} floors`, below.length === 0, below)

  // ...AND ON EVERY SURFACE, not only the canvas (19 Dec 2026): words sit on cards and on the secondary panel too. The
  // palette themes record both; the five violet ones are held by the canvas table above as before.
  const surfBelow: string[] = []
  for (const t of THEME_ORDER) {
    const p = THEME_PREVIEWS[t]
    for (const surf of [p.card, p.secondary].filter(Boolean) as string[]) {
      for (const [name, floor, pair] of COLS) {
        if (name === 'on-fill') continue
        const fg = pair(t)[0]
        const r = contrastRatio(fg, surf)
        if (r < (name === 'foreground' ? 7 : 4.5)) surfBelow.push(`${t}.${name} on ${surf} ${r.toFixed(2)}`)
      }
    }
  }
  check('every word token reads at 4.5:1 (words at 7:1) on each palette theme\'s card and secondary panel too', surfBelow.length === 0, surfBelow)
}

console.log('\n10. ...and every theme x accent pair, on every surface, with the worst pair printed\n')
// An accent override replaces the fill and its words; on paper it also carries its own ink. Three jobs per pair:
// WORDS on the canvas, card and secondary (4.5:1); the INK on the fill and on the gradient's far side (4.5:1); and on
// paper the FILL found against canvas and card (3:1, a control). No named exceptions.
{
  const textBelow: string[] = [], inkBelow: string[] = [], fillBelow: string[] = []
  const worst = { text: { r: 99, at: '' }, ink: { r: 99, at: '' }, fill: { r: 99, at: '' } }
  const note = (k: keyof typeof worst, r: number, at: string) => { if (r < worst[k].r) worst[k] = { r, at } }
  for (const t of THEME_ORDER) {
    const p = THEME_PREVIEWS[t]
    const surfaces = [p.canvas, p.card, p.secondary].filter(Boolean) as string[]
    for (const a of ACCENT_ORDER) {
      const words = resolveAccentColor(t, a, true), fill = resolveAccentColor(t, a), ink = resolveInkOnAccent(t, a)
      for (const sf of surfaces) {
        const r = contrastRatio(words, sf); note('text', r, `${t}+${a} words ${words} on ${sf}`)
        if (r < CONTRAST_FLOORS.primaryText) textBelow.push(`${t}+${a} ${r.toFixed(2)} on ${sf}`)
      }
      // A button is a gradient from the fill (lifted 16% toward white) to the deep end, and its words sit in the
      // MIDDLE, so the ink is measured on the fill and on the gradient's midpoint (the colour behind the words).
      const fill2 = a === 'theme' ? p.accent2 : isLightTheme(t) ? fill : ACCENT_PREVIEWS[a].deep!
      const mid = mixHex(oklabMix(fill, '#FFFFFF', 0.16), fill2, 0.5)
      for (const f of [fill, mid]) {
        const r = contrastRatio(ink, f); note('ink', r, `${t}+${a} ink ${ink} on ${f}`)
        if (r < CONTRAST_FLOORS.primaryForeground) inkBelow.push(`${t}+${a} ${r.toFixed(2)} on ${f}`)
      }
      if (isLightTheme(t)) for (const sf of [p.canvas, p.card ?? '#FFFFFF']) {
        const r = contrastRatio(fill, sf); note('fill', r, `${t}+${a} fill ${fill} on ${sf}`)
        if (r < 3) fillBelow.push(`${t}+${a} ${r.toFixed(2)} on ${sf}`)
      }
    }
  }
  for (const [k, w] of Object.entries(worst)) console.log(`     worst ${k}: ${w.r.toFixed(2)}:1 — ${w.at}`)
  const pairs = THEME_ORDER.length * ACCENT_ORDER.length
  check(`all ${pairs} pairs clear accent words >= ${CONTRAST_FLOORS.primaryText} on every surface`, textBelow.length === 0, textBelow)
  check(`all ${pairs} pairs clear the ink on both ends of the fill >= ${CONTRAST_FLOORS.primaryForeground}`, inkBelow.length === 0, inkBelow)
  check(`every light pair's fill is found at 3:1 against canvas and card`, fillBelow.length === 0, fillBelow)
  // The detector, proven on a pair that must fail: the bright mint as words on a white card.
  check('the pair check still fires on a pair that genuinely fails (bright mint words on white)', contrastRatio('#5BE9C2', '#FFFFFF') < CONTRAST_FLOORS.primaryText)
}

console.log('\n11. The ink table agrees with index.css\n')
// Same justification as §3: the floors above are measured on THEME_INKS, so a
// value that drifts from index.css would make every ratio a statement about a
// colour the app does not paint.
for (const t of THEME_ORDER) {
  const ink = { ...THEME_INKS[t], ...THEME_SHADES[t] }
  for (const [tok, want] of [
    ['--text-tertiary', ink.textTertiary], ['--num-hero', ink.numHero],
    ['--role-ai-text', ink.roleAiText], ['--primary-foreground', ink.primaryForeground],
    ...(isLightTheme(t) ? [['--primary-text', ink.primaryText!] as const] : []),
  ] as const) {
    check(`${t} ${tok} is ${want}`,
      new RegExp(`\\[data-theme="${t}"\\][\\s\\S]{0,1800}?${tok}:\\s*${want};`, 'i').test(css), want)
  }
}

console.log('\n12. The rings are told apart in every theme, and the flag is the only light switch\n')
// Nutrition's five rings (and their swatches on every meal row): calories is the theme's accent, the other four are
// per theme in index.css. Each pair at least RING_GAP apart in OKLab, each at 3:1 on canvas and card (graphics).
{
  const rings = readFileSync(join(ROOT, 'src/components/nutrition/NutritionRings.tsx'), 'utf8')
  check('the fat ring reads its own token, not the words colour', /fat: 'var\(--ring-fat\)'/.test(rings))
  check('water, protein and carbs read the chart tokens the themes set', /water: 'var\(--chart-3\)'/.test(rings) && /protein: 'var\(--chart-2\)'/.test(rings) && /carbs: 'var\(--chart-4\)'/.test(rings))
  const close: string[] = [], faint: string[] = [], drift: string[] = []
  let worst = { d: 9, at: '' }
  for (const t of THEME_ORDER) {
    const r = RINGS[t]
    if (!r) { drift.push(`${t}: no rings`); continue }
    if (r.calories !== THEME_PREVIEWS[t].accent) drift.push(`${t}: calories ${r.calories} is not its accent`)
    if (!new RegExp(`\\[data-theme="${t}"\\]\\s*\\{\\s*--chart-2:\\s*${r.protein};\\s*--chart-4:\\s*${r.carbs};\\s*--chart-3:\\s*${r.water};\\s*--chart-5:\\s*${r.water};\\s*--ring-fat:\\s*${r.fat};`, 'i').test(css)) drift.push(`${t}: index.css disagrees`)
    const e = Object.entries(r)
    for (let i = 0; i < e.length; i++) for (let j = i + 1; j < e.length; j++) {
      const d = deltaE(e[i][1], e[j][1])
      if (d < worst.d) worst = { d, at: `${t} ${e[i][0]}/${e[j][0]}` }
      if (d < RING_GAP) close.push(`${t} ${e[i][0]}/${e[j][0]} ${d.toFixed(3)}`)
    }
    const p = THEME_PREVIEWS[t]
    for (const [k, v] of e) for (const sf of [p.canvas, p.card].filter(Boolean) as string[]) if (contrastRatio(v, sf) < 3) faint.push(`${t} ${k} ${contrastRatio(v, sf).toFixed(2)} on ${sf}`)
  }
  console.log(`     closest pair of rings anywhere: ${worst.d.toFixed(3)} apart — ${worst.at}`)
  check('every theme has its rings, calories is its accent, and index.css carries the same four', drift.length === 0, drift)
  check(`in every theme each pair of rings is at least ${RING_GAP} apart`, close.length === 0, close)
  check('every ring colour reads at 3:1 on canvas and card', faint.length === 0, faint)
  check('the gap check still fires on two colours that are one (Sapphire\'s accent and the old water blue)', deltaE('#6FB7FF', '#6FB7FF') < RING_GAP)
}
console.log('\n13. Work and rest are told apart in every theme, with every accent\n')
// THE ROUND TIMER IS READ FROM ACROSS A ROOM (22 Dec 2026: on Golden work and rest were both brown). For every theme with
// every accent: the fill the running timer takes in work, the one it takes at rest, as index.css resolves them.
{
  const PHASE_GAP = 0.15
  const hex = (re: RegExp) => re.exec(css)?.[1] ?? ''
  const amber = { dark: hex(/:root[\s\S]*?--role-warn: (#\w{6});/), light: hex(/\n\[data-canvas="light"\] \{[^}]*?--role-warn: (#\w{6});/) }
  const ready = hex(/--phase-ready: (#\w{6});/), done = { dark: hex(/--destructive: (#\w{6});/), light: hex(/\n\[data-canvas="light"\] \{[^}]*?--destructive: (#\w{6});/) }
  // The two violet blocks: which themes (on their own accent) and which accents (on any theme) take it.
  const rule = (light: boolean) => [...css.matchAll(/\n([^{}/]+)\{\s*--phase-rest: (#\w{6});\s*--phase-rest-text: (#\w{6});\s*--phase-rest-ink: (#\w{6});/g)].find(m => m[1].includes('data-canvas="light"') === light)
  const takes = (m: RegExpMatchArray | undefined, t: string, a: string) => !!m && (a === 'theme' ? m[1].split('),\n')[0].includes(`data-theme="${t}"`) : m[1].includes(`data-accent="${a}"`))
  const near: string[] = [], unread: string[] = []
  let worst = { d: 9, at: '' }, pairs = 0
  const ink = { dark: hex(/--phase-rest-ink: (#\w{6});/), light: hex(/\n\[data-canvas="light"\] \{[^}]*?--phase-rest-ink: (#\w{6});/) }
  for (const t of THEME_ORDER) for (const a of ACCENT_ORDER) {
    const light = isLightTheme(t), k = light ? 'light' as const : 'dark' as const
    const work = a === 'theme' ? THEME_PREVIEWS[t].accent : light ? LIGHT_ACCENT_STEPS[a].dark : hex(new RegExp(`\\[data-accent="${a}"\\]\\s+\\{ --accent-bright: (#\\w{6});`))
    // A light theme's own list leaves out the dark ones, and the dark rule reaches both: the paper rule is the last word.
    const m = takes(rule(light), t, a) ? rule(light) : undefined
    const rest = m?.[2] ?? amber[k], on = m?.[4] ?? ink[k]
    pairs++
    for (const [what, other, gap] of [['work', work, PHASE_GAP], ['get ready', ready, 0.12], ['done', done[k], 0.12]] as const) {
      const d = deltaE(rest, other)
      if (what === 'work' && d < worst.d) worst = { d, at: `${t} + ${a}` }
      if (!(d >= gap)) near.push(`${t} + ${a}: rest ${rest} and ${what} ${other} ${d.toFixed(3)}`)
    }
    if (contrastRatio(on, rest) < 4.5) unread.push(`${t} + ${a}: ${on} on ${rest}`)
  }
  console.log(`     closest work and rest anywhere: ${worst.d.toFixed(3)} apart — ${worst.at}`)
  check(`WORK AND REST at least ${PHASE_GAP} apart, and rest clear of get-ready and done, in all ${pairs} theme and accent pairs`, pairs === 279 && near.length === 0, near.slice(0, 6))
  check('what is printed on rest reads at 4.5:1 in every one', unread.length === 0, unread.slice(0, 6))
  check('the gap check still fires on Golden as it was (both brown)', deltaE('#8E5400', '#A85F00') < PHASE_GAP)
  check('the timer, its card and its session strip all take rest from that one colour', ['RoundField', 'RoundCard', 'ProtocolChips', 'RoundTimerSheet', 'round-phase'].every(f => !/rest: [^\n]*--role-warn|(?:bg|background|boxShadow)[^\n]*(?<!12%[^\n]*)var\(--role-warn\)(?! 12%)/.test(readFileSync(join(ROOT, `src/components/timers/${f}.${f === 'round-phase' ? 'ts' : 'tsx'}`), 'utf8'))))
}
check('the paper rule no longer sets the ring colours (the theme does, after it)', !/\[data-canvas="light"\]\s*\{[^}]*--chart-[\w-]+\s*:/.test(css))

if (failures > 0) { console.error(`\n${failures} check(s) failed\n`); process.exit(1) }
console.log('\nAppearance: every value reachable, every preview honest.\n')
