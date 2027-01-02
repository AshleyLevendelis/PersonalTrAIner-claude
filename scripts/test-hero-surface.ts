// ---------------------------------------------------------------------------
// Gate: Home's ambient surface (two defects Ashley photographed).
//
// 1. A HARD-EDGED RECTANGLE BEHIND THE SESSION NAME. `glow-text` is a 26px
//    text-shadow; `truncate` is overflow:hidden. Together the shadow is
//    clipped flat at the element's box, so the soft halo becomes a lighter
//    RECTANGLE with vertical edges. The two must never be combined.
//
// 2. THE WASH AND GRAIN STOPPING SHORT OF THE SCREEN. Both are absolutely
//    positioned inside <main>'s px-4 and a -mx-1 wrapper, so inset-x-0 left
//    them 12px shy on each side — a textured panel with plain background
//    either side, rather than a page-wide wash.
//
// Both were pre-existing, and both are the kind of thing a screenshot finds
// and a test suite never does — so they get a test.
// ---------------------------------------------------------------------------

import { readFileSync, readdirSync, statSync } from 'fs'
import { join, dirname } from 'path'
import { fileURLToPath } from 'url'

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..')
let failures = 0
const check = (name: string, ok: boolean, detail?: unknown) => {
  if (ok) console.log(`  ✓ ${name}`)
  else { failures++; console.error(`  ✗ ${name}${detail !== undefined ? ` — ${JSON.stringify(detail)}` : ''}`) }
}

console.log('\n1. A glow is never clipped by its own box')
{
  // Every component, not just Dashboard: the combination is the bug, wherever
  // it appears. Comments stripped so this file's own explanation of the rule
  // cannot satisfy it.
  const files: string[] = []
  const walk = (d: string) => {
    for (const f of readdirSync(join(ROOT, d))) {
      const rel = join(d, f)
      if (statSync(join(ROOT, rel)).isDirectory()) walk(rel)
      else if (/\.tsx$/.test(f)) files.push(rel)
    }
  }
  walk('src/components')

  const offenders: string[] = []
  for (const f of files) {
    const src = readFileSync(join(ROOT, f), 'utf8')
      .replace(/\/\*[\s\S]*?\*\//g, '').replace(/\{\/\*[\s\S]*?\*\/\}/g, '')
    // Only className strings, so a comment mentioning both words is not a hit.
    for (const m of src.matchAll(/className="([^"]*)"/g)) {
      const cls = m[1]
      const glows = /\bglow-text\b|\bglow-mint\b|\bglow-mint-lg\b/.test(cls)
      const clips = /\btruncate\b|\boverflow-hidden\b/.test(cls)
      if (glows && clips) offenders.push(`${f}: ${cls}`)
    }
  }
  check('no element both glows and clips', offenders.length === 0, offenders)
  // Proof the scan can see the thing it is looking for.
  const dash = readFileSync(join(ROOT, 'src/components/Dashboard.tsx'), 'utf8')
  // The session's name moved from Home's hero to Exercise's (one-page layout, 17 Oct 2026): Home shows the
  // session as a row now, and the glowing, unclipped name lives in TodayPanel's hero.
  const panel = readFileSync(join(ROOT, 'src/components/exercise/TodayPanel.tsx'), 'utf8')
  // (1 Jan 2027, the body look: no session name glows any more, so the scan proves itself on a made-up offender below.)
  const scan = (cls: string) => /\bglow-text\b|\bglow-mint\b|\bglow-mint-lg\b/.test(cls) && /\btruncate\b|\boverflow-hidden\b/.test(cls)
  check('...and the scan reads real files and sees an offender', files.length > 50 && scan('glow-text truncate') && !scan('glow-text break-words'))
  // FLIPPED 6 Sep 2026 by design_handoff_app_polish, which specifies the
  // focus name WITH the glow and explicitly NOT truncated. That resolves the
  // conflict this check recorded — the old fix dropped the glow to keep the
  // clamp; the handoff drops the clamp and keeps the glow, so a long name
  // wraps instead of being cut. §1's generic scan above is what now protects
  // it: glow + clip on one element still fails.
  // RE-ANCHORED 31 Oct 2026 (tab polish, Exercise 2a): the name's LAST WORD is lit, so the glow sits on that word
  // inside the name; the name itself still wraps rather than clipping.
  {
    const at = panel.indexOf('data-testid="hero-focus"')
    const open = panel.lastIndexOf('<p ', at)
    const name = at < 0 ? '' : panel.slice(open, panel.indexOf('</p>', at))
    check('the session name is whole: it wraps, and never clips (the body look: plain over the figure, its halo from .on-body)',
      /\{focusWords\.join\(' '\)\}/.test(name) && /\bon-body\b/.test(name) && !/truncate|line-clamp/.test(name) && /break-words/.test(name), name.slice(0, 200))
  }
}

console.log('\n2. The ambient surface is gone with the cards')
{
  // WHAT THIS SECTION USED TO PIN, and why it does the opposite now. Home had
  // two radial washes and a grain overlay pulled 12px past the gutter, and
  // this section pinned that geometry — including the px-4 / -mx-1 pair the
  // -12 depended on. design_handoff_app_polish removes all three: with no
  // cards left there is no panel edge for a texture to sit inside, and the
  // section headings carry the structure the wash used to imply. The checks
  // are kept, inverted, rather than deleted, so re-adding a wash without
  // re-deciding the direction fails here with a sentence.
  const dash = readFileSync(join(ROOT, 'src/components/Dashboard.tsx'), 'utf8')
  const app = readFileSync(join(ROOT, 'src/App.tsx'), 'utf8')
  // RE-DECIDED 10 Oct 2026 by design handoff 2a, as this note asked: the
  // hero is a PANEL again, and its wash is the panel's own background — a
  // radial over --surface-raised, clipped by the panel's corners — never a
  // layer pulled past the gutter (the next two checks still hold that).
  // ONE-PAGE HOME (17 Oct 2026): no hero panel at all — the rings are the hero — so no wash on Home.
  check('Home carries no hero wash (the one-page hero is the rings, not a panel)',
    !/var\(--hero-wash\)/.test(dash))
  check('...and so is the grain', !/grain-overlay/.test(dash))
  check('...and nothing replaced them with a full-bleed layer', !/pointer-events-none absolute inset-x-0/.test(dash))
  check('the page gutter is still px-4', /max-w-6xl mx-auto px-4/.test(app))
  check('...and nothing on Home is pulled past the gutter', !/-mx-\d/.test(dash))
}

if (failures > 0) { console.error(`\n${failures} failure(s)`); process.exit(1) }
console.log('\nAll hero-surface checks passed.')
