import type { BodyView } from './body-paths'

/** Each body cropped to itself, on the library's sheet (front on the left half, back on the right): x, y, width, height. */
export const BODY_CROP: Record<'male' | 'female', Record<BodyView, [number, number, number, number]>> = {
  male: { front: [40, 90, 646, 1260], back: [760, 90, 646, 1260] },
  female: { front: [-6, -6, 653, 1440], back: [816, -6, 653, 1440] },
}
