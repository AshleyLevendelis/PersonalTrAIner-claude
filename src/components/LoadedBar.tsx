import { greedyPlatesPerSide } from '@/lib/plate-math'

// ---------------------------------------------------------------------------
// THE BAR AS IT WILL LOOK ON THE RACK (the body look, 1 Jan 2027: the one drawing he picked out, "I like this").
// Real plates in the colours the gym paints them, heaviest inside, worked out by the plate calculator's own sum, so the
// picture and the words beside it can never disagree. A weight the plates do not make (or under the bar) draws nothing.
// ---------------------------------------------------------------------------

/** Colour and height for each plate; the small ones keep a minimum so they are seen. */
const PLATE: Record<number, [color: string, tall: number]> = {
  25: ['#E5484D', 1], 20: ['#3E7BFA', 1], 15: ['#F2B93B', .9], 10: ['#3FBF5F', .76], 5: ['#F2F2F5', .58], 2.5: ['#8C93A8', .48], 1.25: ['#C9CCD8', .4],
}

/** "Each side: 20, 10, 1.25", or null where the plates do not make it. */
export function eachSideWords(kg: number, barKg: number): string | null {
  const plates = platesOf(kg, barKg)
  return plates == null ? null : plates.length === 0 ? 'Just the bar' : `Each side: ${plates.join(', ')}`
}

function platesOf(kg: number, barKg: number): number[] | null {
  if (!(kg > 0)) return null
  const plates = greedyPlatesPerSide(kg, barKg)
  return Math.abs(plates.reduce((s, p) => s + p * 2, barKg) - kg) < 0.01 ? plates : null
}

export function LoadedBar({ kg, barKg, className }: { kg: number; barKg: number; className?: string }) {
  const plates = platesOf(kg, barKg)
  if (!plates) return null
  const W = 320, H = 72, MID = H / 2, INNER = 74
  // Ten plates a side still fit: they slim down together rather than running off the sleeve.
  const wide = Math.min(13, (INNER - 14) / Math.max(1, plates.length) - 2)
  let x = INNER
  return (
    <svg viewBox={`0 0 ${W} ${H}`} className={className} role="img" aria-label={`The bar at ${kg} kg. ${eachSideWords(kg, barKg)}`} data-loaded-bar={plates.join(',')}>
      <rect x="62" y={MID - 3.5} width={W - 124} height="7" rx="3.5" fill="var(--body-bar)" />
      {[6, W - 78].map(s => <rect key={s} x={s} y={MID - 5} width="72" height="10" rx="4" fill="var(--body-bar)" />)}
      {[INNER + 1, W - INNER - 6].map(s => <rect key={s} x={s} y={MID - 9} width="5" height="18" rx="2" fill="var(--body-bar)" />)}
      {plates.map((p, i) => {
        const [color, tall] = PLATE[p] ?? PLATE[1.25]
        const w = p >= 5 ? wide : wide * .78, h = (H - 4) * tall
        x -= w + 2
        return [x, W - x - w].map(at => <rect data-plate={plates[i]} key={`${i}-${at}`} x={at} y={MID - h / 2} width={w} height={h} rx={Math.min(4, w * .35)} fill={color} stroke="#fff" strokeOpacity=".28" strokeWidth="1" />)
      })}
    </svg>
  )
}
