// ---------------------------------------------------------------------------
// THIRTY-ONE THEMES since 19 Dec 2026 (checks 1-2, 8-10 below); first written for THE FIVE THEMES (27 Nov 2026). Ashley: "keep the Nightshift theme, replace the other themes with the purplish
// background with red, purple, blue or green accents", and from two mock-ups, "B: each leans". Whole app
// (app-boot.html), real taps: Profile, Appearance shows exactly Nightshift, Ruby, Amethyst, Sapphire and Emerald, with
// no Dark/Light split and no "Match system" (every theme is dark); tapping a card repaints the APP, not only the card,
// and the choice survives a reload; a phone that saved a retired theme opens on its new one. PORT 9991.
// ---------------------------------------------------------------------------
import { startDriver } from './driver-kit.mjs'

const d = await startDriver({ port: 9991, page: 'app-boot.html', name: 'appearance-themes' })
const { ev, check, until, wait, go, clickAt, shoot, finish, send } = d
const btnText = re => `[...document.querySelectorAll('button,[role=menuitem]')].find(b => ${re}.test((b.getAttribute('aria-label') || '').trim()) || ${re}.test(b.textContent.trim()))`
const CANVAS = `getComputedStyle(document.body).backgroundColor`

async function openAppearance() {
  check('the app is up', (await until(() => ev(`!!document.querySelector('[data-testid="home-so-far"]')`), v => v === true, 120)) === true)
  await wait(1500)
  if (await ev(`!!(${btnText('/^Not now$/')})`)) { await clickAt(btnText('/^Not now$/')); await wait(500) }
  await clickAt(btnText('/Profile and settings/')); await wait(600)
  await clickAt(btnText('/^Profile$/')); await wait(1200)
  const ROW = `[...document.querySelectorAll('[data-profile-page] button')].find(b => b.textContent.trim().startsWith('Appearance'))`
  await ev(`(${ROW})?.scrollIntoView({ block: 'end' })`); await wait(400)
  await clickAt(ROW); await wait(900)
}
// The theme cards are the buttons whose name and subtitle both sit inside them (a card draws "<Name>" and "a · b").
const CARDS = `[...document.querySelectorAll('[data-profile-sheet] button[aria-pressed]')].filter(b => / · /.test(b.textContent) && b.querySelector('span.rounded-md'))`

await go('')
await openAppearance()
const cards = await ev(`${CARDS}.map(b => b.querySelector('span span')?.textContent.trim())`)
// THIRTY-ONE since 19 Dec 2026 (his "All 20, light and dark", then six more): the five violet themes, then his fifteen
// dark palettes, then his eleven light ones, in the order he sent them.
const WANT = ['Nightshift', 'Ruby', 'Amethyst', 'Sapphire', 'Emerald', 'Glacier Blue', 'Pistachio', 'Lavender', 'Tropical Aqua', 'Ruby Red', 'Desert Sand', 'Electric Cyan', 'Olive Luxe', 'Peach Sorbet', 'Cherry Cola', 'Forest Sage', 'Mocha Rose', 'Merlot', 'Midnight Slate', 'Dusk Violet',
  'Blush Pink', 'Crimson Rose', 'Teal Mint', 'Amber Sunset', 'Nordic Blue', 'Royal Violet', 'Modern Neutral', 'Gold', 'Emerald Green', 'Azure Blue', 'Coral Blush']
check('1. Appearance shows all 31 themes, Nightshift first, his palettes in his order', JSON.stringify(cards) === JSON.stringify(WANT), cards)
// Element by element: the sheet's whole text runs words together ("LightNightshift"), which a word match cannot see.
const groups = await ev(`[...document.querySelectorAll('[data-profile-sheet] [data-theme-group]')].map(n => [n.textContent.trim(), [...n.nextElementSibling.querySelectorAll('button[aria-pressed]')].length])`)
check('2. ...under Dark (20) and Light (11), with "Match system" back above them',
  JSON.stringify(groups) === JSON.stringify([['Dark', 20], ['Light', 11]]) && !!(await ev(`!!(${btnText('/^Match system/')})`)), groups)
check('2b. ...each card with its swatch (the card and the accent)', (await ev(`${CARDS}.every(b => b.querySelector('[data-theme-swatch]')?.children.length === 2)`)) === true)
const before = await ev(CANVAS)
await ev(`${CARDS}[0].scrollIntoView({ block: 'center' })`); await wait(300)
await shoot('appearance-themes-nightshift')

await clickAt(`${CARDS}.find(b => b.textContent.startsWith('Ruby'))`); await wait(600)
const ruby = await ev(`({ theme: document.documentElement.getAttribute('data-theme'), canvas: ${CANVAS}, pressed: ${CARDS}.find(b => b.getAttribute('aria-pressed') === 'true')?.textContent ?? '' })`)
check('4. tapping Ruby repaints the app (its page colour is #1E1430), not only the card',
  ruby.theme === 'ruby' && ruby.canvas === 'rgb(30, 20, 48)' && ruby.canvas !== before && ruby.pressed.startsWith('Ruby'), { ruby, before })
await shoot('appearance-themes-ruby')

await clickAt(`${CARDS}.find(b => b.textContent.startsWith('Emerald'))`); await wait(600)
check('5. ...and Emerald paints its own (#151B34)', (await ev(CANVAS)) === 'rgb(21, 27, 52)', await ev(CANVAS))
await shoot('appearance-themes-emerald')

// 6-7. THE CHOICE IS KEPT, AND A RETIRED ONE MOVES. Read off which card the sheet marks after a reload: this harness page
// does not run main.tsx, whose first line paints the saved theme (applyAppearance(getAppearance())), so the page colour
// after a reload here would measure the harness. The sheet reads the same record through the same getAppearance.
const pressedAfterReload = async () => { await go(''); await openAppearance(); return (await ev(`${CARDS}.find(b => b.getAttribute('aria-pressed') === 'true')?.textContent ?? ''`)) }
check('6. the choice survives a reload (Emerald is still the one chosen)', (await pressedAfterReload()).startsWith('Emerald'))
await ev(`localStorage.setItem('fitplan_appearance_v2', JSON.stringify({ glow: 'full', theme: 'midnight', accent: 'theme' }))`)
const moved = await pressedAfterReload()
check('7. a phone that saved the retired Midnight opens on Sapphire', moved.startsWith('Sapphire'), moved)


// 8-10. PAPER. Tapping a light theme repaints the app on paper AND flags it, so the accent's paper steps apply; a dark
// one takes the flag off again. And Match system picks the default of the phone's kind and says which.
await go(''); await openAppearance()
await clickAt(`${CARDS}.find(b => b.textContent.startsWith('Teal Mint'))`); await wait(600)
const teal = await ev(`({ canvas: ${CANVAS}, flag: document.documentElement.getAttribute('data-canvas'), glow: document.documentElement.getAttribute('data-glow') })`)
check('8. tapping Teal Mint paints the app on paper (#F0FDFA), flagged light, its glow held to subtle',
  teal.canvas === 'rgb(240, 253, 250)' && teal.flag === 'light' && teal.glow === 'subtle', teal)
await ev(`${CARDS}.find(b => b.textContent.startsWith('Teal Mint')).scrollIntoView({ block: 'center' })`); await wait(300)
await shoot('appearance-themes-teal')
await clickAt(`${CARDS}.find(b => b.textContent.startsWith('Glacier Blue'))`); await wait(600)
const glacier = await ev(`({ canvas: ${CANVAS}, flag: document.documentElement.getAttribute('data-canvas'), glow: document.documentElement.getAttribute('data-glow') })`)
check('9. ...and Glacier Blue takes the flag off and the full glow back', glacier.flag === null && glacier.glow === 'full' && glacier.canvas !== teal.canvas, glacier)
// The phone's kind is set, not assumed (headless Chromium reports light): each kind's default, said and then picked.
const matchSystem = async scheme => {
  await send('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-color-scheme', value: scheme }] })
  await go(''); await openAppearance()
  const said = await ev(`(${btnText('/^Match system/')})?.textContent ?? ''`)
  await clickAt(btnText('/^Match system/')); await wait(600)
  return { said, picked: await ev(`${CARDS}.find(b => b.getAttribute('aria-pressed') === 'true')?.textContent ?? ''`), flag: await ev(`document.documentElement.getAttribute('data-canvas')`) }
}
const onDark = await matchSystem('dark'), onLight = await matchSystem('light')
check('10. Match system says and picks Nightshift on a dark phone, and Teal Mint (on paper) on a light one',
  /Nightshift/.test(onDark.said) && onDark.picked.startsWith('Nightshift') && onDark.flag === null
  && /Teal Mint/.test(onLight.said) && onLight.picked.startsWith('Teal Mint') && onLight.flag === 'light', { onDark, onLight })
await send('Emulation.setEmulatedMedia', { features: [] })

await ev(`localStorage.removeItem('fitplan_appearance_v2')`)
await finish('verify:appearance-themes PASSED')
