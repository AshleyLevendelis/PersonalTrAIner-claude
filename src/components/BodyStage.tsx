import { useId, useMemo } from 'react'
import { useBodyShapes, type BodySex } from '@/hooks/useBodyShapes'
import type { BodyView } from '@/lib/body-paths'
import { sessionFigure } from '@/lib/session-muscles'

// ---------------------------------------------------------------------------
// THE BODY BEHIND TODAY (his pick 1 Jan 2027, "Build the body look"; docs/plans/phone-body-look.md): the app's own
// anatomical figure, large, with today's muscles lit, and the light that falls on it. Home and Exercise stand on it.
//
// DECORATION, AND SAID SO: aria-hidden, never tappable, behind everything (the page that holds it is `isolate`). The
// session's name and lifts are words on the card, so nothing is said only by the picture. Every colour is the theme's,
// so a theme, light ones included, draws its own figure; the lit muscles' glow follows the Glow setting.
// ---------------------------------------------------------------------------

/** Each body cropped to itself, on the library's sheet (front on the left half, back on the right). */
const CROP: Record<BodySex, Record<BodyView, [number, number, number, number]>> = {
  male: { front: [40, 90, 646, 1260], back: [760, 90, 646, 1260] },
  female: { front: [-6, -6, 653, 1440], back: [816, -6, 653, 1440] },
}

export function BodyStage({ exercises, sex, place }: {
  /** The session it stands behind; none, and the body is drawn unlit. */
  exercises: Parameters<typeof sessionFigure>[0]
  sex: BodySex
  /** Home: the whole top of the page. Session: beside the session's name. */
  place: 'home' | 'session'
}) {
  // Worked out again only when the lifts or their sets change: these screens re-render every second while training.
  const key = (exercises ?? []).map(e => `${e.name}:${e.sets}:${e.tier ?? ''}`).join('|')
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const figure = useMemo(() => sessionFigure(exercises), [key])
  const id = useId().replace(/:/g, '')
  const { shapes } = useBodyShapes(sex)
  const [x, y, w, h] = CROP[sex][figure.view]
  const lit = figure.lit[figure.view]
  return (
    <div aria-hidden className="body-stage" data-place={place} data-region={figure.region} data-body-figure={figure.resting ? 'resting' : figure.view} data-sex={sex}>
      {shapes && (
        <svg viewBox={`${x} ${y} ${w} ${h}`} className="body-figure">
          <defs>
            <linearGradient id={`off${id}`} gradientUnits="userSpaceOnUse" x1="0" y1={y} x2="0" y2={y + h * 0.82}>
              <stop offset="0" style={{ stopColor: figure.resting ? 'var(--body-rest-hi)' : 'var(--body-off-hi)' }} />
              <stop offset="1" style={{ stopColor: figure.resting ? 'var(--body-rest-lo)' : 'var(--body-off-lo)' }} />
            </linearGradient>
            <linearGradient id={`on${id}`} x1="0" y1="0" x2="0" y2="1">
              <stop offset="0" style={{ stopColor: 'var(--body-on-hi)' }} />
              <stop offset="1" style={{ stopColor: 'var(--body-on-lo)' }} />
            </linearGradient>
            <filter id={`glow${id}`} x="-40%" y="-40%" width="180%" height="180%"><feGaussianBlur stdDeviation="22" /></filter>
          </defs>
          <g fill={`url(#off${id})`} className="body-edge">
            {shapes[figure.view].map(([slug, paths]) => lit[slug] ? null : paths.map((d, i) => <path key={`${slug}${i}`} d={d} />))}
          </g>
          <g className="body-dim">
            {shapes[figure.view].map(([slug, paths]) => lit[slug] !== 'secondary' ? null : paths.map((d, i) => <path key={`${slug}${i}`} d={d} data-lit="secondary" />))}
          </g>
          {!figure.resting && (['glow', 'on'] as const).map(layer => (
            <g key={layer} className={`body-${layer}`} {...(layer === 'glow' ? { filter: `url(#glow${id})` } : { fill: `url(#on${id})` })}>
              {shapes[figure.view].map(([slug, paths]) => lit[slug] !== 'primary' ? null : paths.map((d, i) => <path key={`${slug}${i}`} d={d} {...(layer === 'on' ? { 'data-lit': 'primary', 'data-slug': slug } : {})} />))}
            </g>
          ))}
        </svg>
      )}
    </div>
  )
}
