import { useEffect, useState } from 'react'
import type { BODY_SHAPES } from '@/lib/body-paths'

// THE SHAPES ARE THEIR OWN CHUNKS, one a body, loaded the first time a figure is drawn: about 45 kB of path data each,
// so they stay off first paint. Still "drawn in the bundle, not fetched": the build lists every file it makes and the
// service worker saves them all to the phone (vite-asset-manifest.ts), so a figure is there with no signal. The
// `import(` calls below name own-bundle modules, never a host.
export type BodyShapes = typeof BODY_SHAPES
export type BodySex = 'male' | 'female'

const loaded: Partial<Record<BodySex, BodyShapes>> = {}
const loading: Partial<Record<BodySex, Promise<BodyShapes>>> = {}
function loadShapes(sex: BodySex): Promise<BodyShapes> {
  return (loading[sex] ??= (sex === 'female'
    ? import('@/lib/body-paths-female').then(m => m.FEMALE_BODY_SHAPES)
    : import('@/lib/body-paths').then(m => m.BODY_SHAPES)
  ).then(s => (loaded[sex] = s)))
}

/** The body drawn for someone: hers for a woman, the library's male body otherwise. */
export const bodyFor = (gender: string | null | undefined): BodySex => (gender === 'female' ? 'female' : 'male')

/** The shapes once the chunk is in, and `failed` if it could not be had (a stale tab, a cleared cache). */
export function useBodyShapes(sex: BodySex = 'male'): { shapes: BodyShapes | null; failed: boolean } {
  const [, redraw] = useState(0)
  const [failed, setFailed] = useState(false)
  useEffect(() => {
    if (loaded[sex]) return
    let live = true
    loadShapes(sex).then(() => { if (live) redraw(n => n + 1) }).catch(() => { delete loading[sex]; if (live) setFailed(true) })
    return () => { live = false }
  }, [sex])
  return { shapes: loaded[sex] ?? null, failed }
}
