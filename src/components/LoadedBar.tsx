import { greedyPlatesPerSide } from '@/lib/plate-math'

// ---------------------------------------------------------------------------
// THE BAR AS IT WILL LOOK ON THE RACK (the body look, 1 Jan 2027: the one drawing he picked out, "I like this").
// Real plates in the colours the gym paints them, heaviest inside, worked out by the plate calculator's own sum, so the
// picture and the words beside it can never disagree. A weight the plates do not make (or under the bar) draws nothing.
// ---------------------------------------------------------------------------

/** Colour and height for each plate; the small ones keep a minimum so they are seen. */
export const PLATE: Record<number, [color: string, tall: number]> = {
  25: ['#D93B41', 1], 20: ['#3A70E8', 1], 15: ['#F2B93B', .9], 10: ['#3FBF5F', .78], 5: ['#F2F2F5', .62], 2.5: ['#A9AFC0', .52], 1.25: ['#D5D5DE', .47],
}
/** White on the two dark plates, ink on the rest. */
export const INK = (p: number) => (p >= 20 ? '#FFFFFF' : '#141028')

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
  const W = 320, H = 82, MID = H / 2
  // WIDE ENOUGH TO READ (2 Jan 2027, his "its more obvious what plate is what"): each plate carries its weight. A heavy bar's
  // plates slim down together rather than running off the sleeve, and a long number on a slim plate is turned on its side.
  const wide = Math.min(29, 138 / Math.max(1, plates.length) - 2)
  const INNER = Math.max(74, 10 + plates.length * (wide + 2))
  let x = INNER
  return (
    <svg viewBox={`0 0 ${W} ${H}`} className={className} role="img" aria-label={`The bar at ${kg} kg. ${eachSideWords(kg, barKg)}`} data-loaded-bar={plates.join(',')}>
      <rect x={INNER - 8} y={MID - 3.5} width={W - 2 * INNER + 16} height="7" rx="3.5" fill="var(--body-bar)" />
      {[2, W - INNER - 2].map(s => <rect key={s} x={s} y={MID - 5} width={INNER} height="10" rx="4" fill="var(--body-bar)" />)}
      {[INNER + 1, W - INNER - 6].map(s => <rect key={s} x={s} y={MID - 9} width="5" height="18" rx="2" fill="var(--body-bar)" />)}
      {plates.map((p, i) => {
        const [color, tall] = PLATE[p] ?? PLATE[1.25]
        const h = (H - 2) * tall, long = String(p).length > 2, turned = long && wide < 26
        x -= wide + 2
        return [x, W - x - wide].map(at => (
          <g key={`${i}-${at}`}>
            <rect data-plate={p} x={at} y={MID - h / 2} width={wide} height={h} rx={Math.min(7, wide * .3)} fill={color} stroke="#fff" strokeOpacity=".28" strokeWidth="1" />
            <text data-plate-number x={at + wide / 2} y={MID} dy=".36em" textAnchor="middle" fontSize={turned ? 13 : long ? 13 : Math.min(18, wide * .74)} fontWeight="700" letterSpacing="-.3" fill={INK(p)} transform={turned ? `rotate(-90 ${at + wide / 2} ${MID})` : undefined}>{p}</text>
          </g>
        ))
      })}
    </svg>
  )
}
