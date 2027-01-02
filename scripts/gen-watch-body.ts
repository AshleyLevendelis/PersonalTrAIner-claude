// ---------------------------------------------------------------------------
// THE WATCH'S BODY DRAWINGS, written from the phone's own (the watch to match the phone, 1 Jan 2027). Run it when the
// phone's shapes change: `npx tsx scripts/gen-watch-body.ts`. test:body-look fails while the two differ.
// One line each: "crop|front|x y w h", then "front|chest|<svg path>".
// ---------------------------------------------------------------------------
import { writeFileSync } from 'node:fs'
import { BODY_CROP } from '../src/lib/body-crop'
import { BODY_SHAPES } from '../src/lib/body-paths'
import { FEMALE_BODY_SHAPES } from '../src/lib/body-paths-female'

/** A curve's two flags may be written against the next number ("0 01-.9"), which Android's reader cannot split: spaced out. */
export function spacedPath(d: string): string {
  return [...d.matchAll(/([a-zA-Z])([^a-zA-Z]*)/g)].map(([, cmd, rest]) => {
    const out: string[] = []
    let left = rest
    while (left.replace(/^[\s,]+/, '')) {
      left = left.replace(/^[\s,]+/, '')
      const flag = /a/i.test(cmd) && (out.length % 7 === 3 || out.length % 7 === 4)
      const n = (flag ? /^[01]/ : /^[-+]?(?:\d+\.?\d*|\.\d+)/).exec(left)?.[0]
      if (!n) throw new Error(`cannot read "${left}" in ${d}`)
      out.push(n)
      left = left.slice(n.length)
    }
    return cmd + out.join(' ')
  }).join('')
}

export const watchBodyText = (sex: 'male' | 'female') => (['front', 'back'] as const).flatMap(v => [
  `crop|${v}|${BODY_CROP[sex][v].join(' ')}`,
  ...(sex === 'male' ? BODY_SHAPES : FEMALE_BODY_SHAPES)[v].flatMap(([slug, paths]) => paths.map(d => `${v}|${slug}|${spacedPath(d)}`)),
]).join('\n') + '\n'
export const WATCH_BODY = (sex: string) => `android/wear/src/main/res/raw/body_${sex}.txt`

if (process.argv[1]?.endsWith('gen-watch-body.ts')) for (const s of ['male', 'female'] as const) writeFileSync(WATCH_BODY(s), watchBodyText(s))
