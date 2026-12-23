/**
 * Chat-prompt app-reality drift gate — keeps chat-gemini's §1a-i screen/
 * feature list in lockstep with the app's actual routes so a renamed/added/
 * removed tab can't silently leave the coach describing a UI that no longer
 * exists (or missing one that now does). Root incident: the coach invented
 * "Subscription"/"Billing" screens and a "Social" tab that never existed —
 * root cause was the system prompt carrying zero grounding in the real tab
 * list at all. §1a-i fixed that with a hand-written list; this gate is what
 * keeps that list honest as app-route.ts changes, the same static-text-check
 * approach test-diet-tag-sync.ts already uses for the same reason (a Deno
 * edge function can't import across the src/lib boundary, so a shared
 * import isn't available — this is the next-best thing to "cannot drift").
 */
import { readFileSync } from 'fs'
import { join, dirname } from 'path'
import { fileURLToPath } from 'url'

const __dirname = dirname(fileURLToPath(import.meta.url))
const ROOT = join(__dirname, '..')

let failures = 0
function check(label: string, condition: boolean, extra?: unknown) {
  if (condition) {
    console.log(`  ok: ${label}`)
  } else {
    failures++
    console.error(`  FAIL: ${label}${extra !== undefined ? ` — ${JSON.stringify(extra)}` : ''}`)
  }
}

/** Extracts the text between two `=== HEADING ===` markers (exclusive of the next heading), matching this prompt's own section-delimiter convention. */
function extractSection(source: string, startMarker: string, endMarker: string): string {
  const start = source.indexOf(startMarker)
  if (start === -1) throw new Error(`section "${startMarker}" not found`)
  const end = source.indexOf(endMarker, start + startMarker.length)
  if (end === -1) throw new Error(`section "${startMarker}" never closes before "${endMarker}"`)
  return source.slice(start, end)
}

async function main() {
  const { TABS } = await import('../src/lib/app-route')
  const chatGeminiSrc = readFileSync(join(ROOT, 'supabase/functions/chat-gemini/index.ts'), 'utf-8')
  const appRealityBlock = extractSection(
    chatGeminiSrc,
    '=== 1a-i. APP REALITY',
    '=== 1a. ANSWER WHAT WAS ASKED',
  )

  console.log('[1] Every real tab (app-route.ts TABS) is named in §1a-i, so a renamed/added tab cannot go silently ungrounded')
  check('TABS is non-empty (sanity check on the gate itself)', TABS.length > 0, TABS)
  // THE NAME THE USER SEES, not the route id. `dashboard` is labelled "Home"
  // in BottomTabBar, and the coach describing a "Dashboard tab" sends someone
  // looking for a tab that is not there — so the expected name is read from
  // the tab bar's own label table, and the chat FAB's label from its aria.
  const tabBar = readFileSync(join(ROOT, 'src/components/BottomTabBar.tsx'), 'utf-8')
  const labelFromBar = (tab: string) =>
    new RegExp(`tab: '${tab}', label: '([^']+)'`).exec(tabBar)?.[1]
  const TAB_LABEL: Record<string, string> = { chat: 'Chat' }
  for (const tab of TABS) {
    const label = TAB_LABEL[tab] ?? labelFromBar(tab)
    check(`the tab bar labels "${tab}" (sanity check on this check)`, !!label, label)
    if (!label) continue
    check(`§1a-i mentions "${label}"`, appRealityBlock.includes(label))
  }

  // -------------------------------------------------------------------------
  // [1b] EVERY CAPABILITY CLAIM IS TIED TO THE CODE THAT PROVIDES IT.
  //
  // Added 5 Sep 2026, and the reason is the whole point of this gate. §1a-i
  // said "Dashboard: … water logging, step-count logging …" for WEEKS after
  // both moved off the Dashboard — and every check in this file stayed GREEN,
  // because they only ever asserted that a tab was NAMED. Meanwhile
  // test:tab-ownership was asserting, correctly, that Home logs neither. Two
  // gates, two contradictory pictures of one app, both passing.
  //
  // The cost is not abstract: §1a-i opens "This is the complete, current list.
  // Nothing outside it exists", so the coach confidently sent people to a tab
  // that had no logger on it.
  //
  // Same fix as test-app-tour.ts's: tie the claim to the source fact, so the
  // NEXT time a control moves, the gate moves with it or goes red.
  // -------------------------------------------------------------------------
  console.log('\n[1b] A capability §1a-i claims for a tab is provided by that tab')
  {
    const bulletFor = (tab: string) => {
      const m = appRealityBlock.match(new RegExp(`^- ${tab}:.*$`, 'm'))
      return m ? m[0] : ''
    }
    const src = (rel: string) => readFileSync(join(ROOT, rel), 'utf-8')
    // Each row: the writer that PROVES the capability, and where it lives now.
    const CAPABILITIES: { label: string; claim: RegExp; writer: RegExp; file: string; tab: string }[] = [
      {
        label: 'step logging', claim: /step[- ]count logging/i, writer: /logStepsManual/,
        file: 'src/components/Dashboard.tsx', tab: 'Home',
      },
      // MOVED 6 Sep 2026, Nutrition -> Home (design_handoff_app_polish: the
      // day's quick log all lives on Home now). Same treatment steps got:
      // re-point the row, and the "no OTHER tab claims it" loop below turns
      // the leftover Nutrition claim into a failure instead of a second
      // truth. Nutrition still SETS the water target — it just doesn't log.
      // MOVED BACK 17 Oct 2026, Home -> Nutrition: the one-page layout puts the quick-adds behind
      // Nutrition's water cell (her ruling that day, "Tap the steps ring"; water on Nutrition).
      {
        // The writer is the water sheet "+ Water" opens on Nutrition (batch 1, 4 Dec 2026).
        label: 'water logging', claim: /water logging/i, writer: /logWater\b/,
        file: 'src/components/nutrition/WaterSheet.tsx', tab: 'Nutrition',
      },
    ]
    for (const c of CAPABILITIES) {
      // The component really does the writing — or this check is asserting
      // against a file that stopped being the owner and nobody noticed.
      check(`${c.label}: ${c.file} is the writer (sanity check on this check)`, c.writer.test(src(c.file)))
      check(`§1a-i credits ${c.label} to ${c.tab}`, c.claim.test(bulletFor(c.tab)), bulletFor(c.tab))
      // And no OTHER tab claims it. A move that only adds is a lie kept in
      // two places, which is exactly how the Dashboard line survived.
      // The tab's user-visible name is Home (BottomTabBar); APP_REALITY said
      // "Dashboard" until 6 Sep 2026, which is the code's name for it.
      for (const other of ['Home', 'Nutrition', 'Exercise', 'Tools', 'Chat']) {
        if (other === c.tab) continue
        check(`...and ${other} no longer claims ${c.label}`, !c.claim.test(bulletFor(other)), bulletFor(other))
      }
    }
    // The technique screen shipped 5 Sep 2026 and the coach must know it
    // exists, or it answers "where can I see how to do this?" with nothing.
    check('§1a-i names the per-exercise technique screen',
      /how to|form cues/i.test(bulletFor('Exercise')), bulletFor('Exercise'))
    check('...and the app really has one (sanity check on this check)',
      /form_cues/.test(src('src/components/exercise/ExerciseDetailDialog.tsx')))
  }

  console.log('\n[2] §1a-i names exactly as many tabs as TABS.length — catches a tab being silently dropped from the list even if the others still match')
  // Counts capitalized tab-name occurrences at the "- Name:" bullet position
  // specifically (not a bare substring count, which would also match the
  // tab name appearing again later in prose, e.g. "Chat" inside "Chat: this
  // thread.").
  const bulletNames = [...appRealityBlock.matchAll(/^- ([A-Za-z]+):/gm)].map(m => m[1])
  check(
    `${TABS.length} tab bullets found, one per real tab`,
    bulletNames.length === TABS.length,
    bulletNames,
  )

  console.log('\n[3] The Tools tab bullet describes what is actually on Tools — the most likely area to gain/lose a feature')
  const toolsBulletMatch = appRealityBlock.match(/^- Tools:.*$/m)
  check('a Tools bullet exists', toolsBulletMatch !== null)
  const toolsBullet = toolsBulletMatch?.[0] ?? ''
  // NEGATED SENTENCES DROPPED FIRST. The bullet now ends with "the rest timer
  // is NOT set up here", which satisfied a bare /timer/i test — so the check
  // stayed green through a mutation that removed the timer Tools actually has.
  // Same shape as the repo's rule about stripping comments before asserting a
  // string is absent: a sentence saying a thing is missing must not be able to
  // stand in for the thing being there.
  const affirmative = (text: string) =>
    text.split(/(?<=[.!?])\s+/).filter(sentence => !/\bNOT\b|\bisn'?t\b|\bdoes ?n'?o?t\b|\bno longer\b/.test(sentence)).join(' ')
  check('Tools bullet names the Timer as something Tools HAS', /timer/i.test(affirmative(toolsBullet)), toolsBullet)

  // RE-ANCHORED 13 Sep 2026, and the reason is worth keeping. This used to
  // assert `Tools bullet mentions Grocery`, which was true when it was written
  // and became false on 12 Sep when the shopping list left that tab for a
  // screen of its own. The gate did not catch the drift — it ENFORCED it: the
  // one check whose job is keeping the coach honest about the app was the
  // thing holding the stale sentence in place, and a corrected prompt failed
  // it. That is what pinning a mechanism (this bullet says this word) instead
  // of a property (the prompt says where the thing is) costs.
  //
  // The property, derived from the components rather than restated: whichever
  // surfaces link to the shopping list are the surfaces the prompt must name,
  // and the ones that do not must not claim it.
  const linksGrocery = (file: string) => /groceryHash\(\)/.test(readFileSync(join(ROOT, file), 'utf-8'))
  const toolsHasGrocery = linksGrocery('src/components/ToolsTab.tsx')
  const nutritionHasGrocery = linksGrocery('src/components/MealPlan.tsx')
  const homeHasGrocery = /ShopDayCard/.test(readFileSync(join(ROOT, 'src/components/Dashboard.tsx'), 'utf-8'))
  const claimsGroceryOnTools = /grocery|shopping list/i.test(toolsBullet)
  check(
    `Tools bullet claims the shopping list only if Tools actually opens it (it ${toolsHasGrocery ? 'does' : 'does not'})`,
    claimsGroceryOnTools === toolsHasGrocery,
    toolsBullet,
  )
  const shoppingLine = appRealityBlock.match(/^Shopping list:.*$/m)?.[0] ?? ''
  check('the prompt describes the shopping list somewhere', shoppingLine.length > 0, appRealityBlock.slice(0, 200))
  if (nutritionHasGrocery) check('...and says Nutrition opens it, because Nutrition does', /nutrition/i.test(shoppingLine), shoppingLine)
  // IN THE WORDS ON THE BUTTON (22 Dec 2026): both read "Shopping list" now while the map still said "Grocery list", so the
  // coach sent him to a control that is on no screen. The labels are read off the components, then looked for in the map.
  const doorLabel = (file: string) => { const src = readFileSync(join(ROOT, file), 'utf-8'); const i = src.lastIndexOf('groceryHash()'); return /\b(Shopping list|Grocery list|Groceries)\b/i.exec(src.slice(i, i + 900))?.[1] ?? /\b(Shopping list|Grocery list|Groceries)\b/i.exec(src.slice(Math.max(0, i - 500), i))?.[1] ?? '' }
  const doors = [['Nutrition', 'src/components/NutritionDisplay.tsx'], ['Tools', 'src/components/ToolsTab.tsx']] as const
  check('...in the words each button carries', doors.every(([, f]) => doorLabel(f) !== '' && appRealityBlock.includes(`"${doorLabel(f)}"`)) && !/"?\bGrocery list\b/.test(appRealityBlock.replace(new RegExp(doors.map(([, f]) => doorLabel(f)).join('|'), 'g'), '')), doors.map(([n, f]) => [n, doorLabel(f)]))
  if (homeHasGrocery) check('...and says Home does, because the shop-day card is there', /home/i.test(shoppingLine), shoppingLine)

  console.log('\n[4] Regression guard: the confirmed-fabricated features stay on the "does NOT exist" list, never reintroduced as real')
  const doesNotExistMatch = appRealityBlock.match(/These do NOT exist[^]*?(?=\n\nIf asked)/)
  check('a "does NOT exist" list is present', doesNotExistMatch !== null)
  const doesNotExistBlock = doesNotExistMatch?.[0] ?? ''
  for (const phrase of ['subscription', 'progress-photo', 'community']) {
    check(`"does NOT exist" list still names "${phrase}"`, doesNotExistBlock.toLowerCase().includes(phrase))
  }
  // DATA EXPORT IS REAL (runs 3-4, M37, 10 Oct 2026): this list named it as
  // fabricated, and this gate enforced that, while Profile > App carried
  // "Download my data". Derived from the screen: if Profile renders the
  // control, the prompt must name it and must not deny it.
  const profileSrc = readFileSync(join(ROOT, 'src/components/ProfileScreen.tsx'), 'utf8')
  const profileHasDownload = /Download my data/.test(profileSrc)
  check('Profile really has "Download my data" (the fact the next two read)', profileHasDownload)
  check('...so the "does NOT exist" list does not deny exporting data', !/data export|export/i.test(doesNotExistBlock))
  check('...and the app map names it, by its own label', appRealityBlock.includes('Download my data'))

  // THE APP MAP, REFRESHED 4 Dec 2026 (Builder E8, the app inventory GAP-CHT-15): three claims had gone stale and
  // nothing noticed. Each is held by what the app does now.
  check('the map names no Dynamic method picker (one calorie method since 25 Nov)', !/Standard\/Dynamic method picker/.test(chatGeminiSrc))
  check('the Exercise strip starts today and pages, not "this week\'s days" (his 15 Nov ruling)', /a strip of seven days starting TODAY/.test(chatGeminiSrc) && !/a strip of this week's days/.test(chatGeminiSrc))
  check('account deletion is Profile\'s Delete everything, never "nothing in the app does it" (his 1 Dec ruling)', /Delete everything \(typed confirmation, cannot be undone: it deletes everything they have logged AND their account and sign-in\)/.test(chatGeminiSrc) && !/nothing in the app does it/.test(chatGeminiSrc))
  check('the exercise sheet is "About this exercise", How to | Muscles | History (20 Nov)', /"About this exercise" from the row's menu with three tabs — How to/.test(chatGeminiSrc) && !/three tabs — Summary/.test(chatGeminiSrc))
  check('a meal row\'s circle is "I ate this", with an Undo (his 29 Nov ruling)', /the circle on a meal's row means "I ate this"/.test(chatGeminiSrc) && !/open a meal and tap Log; tap again to unlog/.test(chatGeminiSrc))

  if (failures > 0) {
    console.error(`\n${failures} chat-app-reality check(s) FAILED.`)
    process.exit(1)
  }
  console.log('\nAll chat-app-reality checks passed.')
}

main()
