// ---------------------------------------------------------------------------
// THE EXERCISE CLIPS (his decision 1-2 Jan 2027, docs/plans/exercise-demonstrations-movekit.md).
//
// A short silent loop of the movement, and a still of it, for most exercises. The files are licensed: they may play in
// this app, offline too, and may never be published, so they live in a PRIVATE bucket (signed-in users only) and never in
// this repository, which is public (test:exercise-demos). Each is stored under OUR name for the exercise, so the app needs no
// list of the maker's files: scripts/exercise-demo-clips.json says which clip goes up as which exercise.
//
// KEPT ON THE PHONE once seen, and this week's fetched quietly ahead of time, because the gym is where there is no
// signal. In Cache Storage, which the phone app has too; public/sw.js leaves this cache alone when it tidies up.
//
// EVERY WAY THIS CAN FAIL ENDS IN "NO CLIP", never an error: no signal, not uploaded yet, no cache on this browser.
// A clip the server says it has not got is not asked for again until the app is next opened, so clips appear by
// themselves once they are uploaded.
//
// Loaded on demand (the sheet, the Exercise tab): no part of the app's first download.
// ---------------------------------------------------------------------------

import { supabase } from '@/lib/supabase'
import { withinTime } from '@/lib/time-limit'
import { EXERCISE_DATABASE } from '@/lib/exercise-db'

export type DemoFile = 'webp' | 'mp4'
export interface ExerciseDemoClip { clip: string; note?: string }

const BUCKET = 'exercise-demos'
/** A new set of clips under the same names needs a new name here, and sw.js keeps whatever starts "exercise-demos-". */
const CACHE = 'exercise-demos-v1'
const TYPES: Record<DemoFile, string> = { webp: 'image/webp', mp4: 'video/mp4' }
/** About 160 exercises, 11 MB: several plans' worth. Past it the longest-held go first. */
export const MOST_FILES_KEPT = 320
const DOWNLOAD_LIMIT_MS = 15_000
const AT_ONCE = 2
/** Clips not uploaded yet: after this many "not here" answers in a row the quiet fetch stops asking for the rest. */
const GIVE_UP_AFTER = 4

const notOnServer = new Set<string>()
const path = (clip: string, file: DemoFile) => `${clip}.${file}`
/** The name a file is kept under. Never fetched: no such page exists, it is only a key. */
const key = (p: string) => `/__exercise-demos/${p}`

/** Looked for, and no clip shows it properly: the YouTube button alone. A new exercise goes here or in the clips list. */
export const NO_CLIP: ReadonlySet<string> = new Set([
  'Landmine Press', 'Deficit Push-Ups', 'Backpack Row', 'Table Row', 'Chin-Ups', 'Reverse Hyper Machine',
  'Seated Band Leg Curl', 'Iso-Lateral Kneeling Leg Curl', 'Multi-Hip Machine', 'Sissy Squat', 'Spanish Squat',
  'Banded Terminal Knee Extension', 'Chair Leg Extension', 'Seated Short-Arc Quad Set', 'Overhead Carry',
  'Loaded Backpack Walk', 'Farmer Squat Hold (Isometric Carry)', 'Calf Raises (Bodyweight)', 'Tricep Dips',
  'Band Tricep Pushdown', 'Ab Wheel Rollout', 'Ankle Alphabet', 'Banded Ankle Dorsiflexion', 'Wrist Circles',
  'Banded Wrist Extension', 'Banded Wrist Flexion', 'Isometric Grip Squeeze', 'Side-Lying Hip Abduction',
  'Bodyweight Squat Marches', 'Band Pull-Aparts', 'Scapular Push-Ups', 'Single-Arm Band Pulldown',
  'Prone Hamstring Curl (Bodyweight)', 'Reverse Nordic Curl', 'Wall Sit March', 'Single-Leg Calf Raise Hold',
  'Cushion Chest Squeeze', 'Pike Push-Ups (Hands Raised)', 'Backpack Lateral Raise', 'Backpack Shrug',
  'Backpack Overhead Press', 'Backpack Front Raise', 'Cable Rear Delt Fly', 'Cable Y-Raise',
  'Single-Leg Leg Extension', 'Half-Kneeling Single-Arm Dumbbell Press', 'Push Press', 'Landmine Rotation',
  'Dumbbell Woodchop', 'Dumbbell Squeeze Press', 'Suitcase Deadlift', 'Smith Machine Romanian Deadlift',
  'Smith Machine Hip Thrust', 'Close-Grip Push-Ups',
])

/** Where the clip shows a harmless difference from ours, said under it in our words. */
export const CLIP_NOTES: Readonly<Record<string, string>> = {
  'Incline Machine Press': 'Your machine may look different. This one takes plates, and its handles finish a little higher.',
  'Face Pulls': 'Shown kneeling with the cable up high. Set yours at face height; standing is fine.',
  'Cable Shrug': 'Shown with the arms held out to the sides. Keep yours in front of your thighs.',
  'Dumbbell Hip Thrust': 'Shown with the heels raised. Keep your feet flat on the floor.',
  'Single-Leg Calf Raise (Bodyweight)': 'Shown holding dumbbells. You need no weight, and a hand on the wall is fine.',
  'Russian Twist': 'Shown without a ball. Hold yours at your chest and touch it down each side.',
  'Plyo Push-Ups': 'Push hard enough for both hands to leave the floor.',
  'Bodyweight Hip Hinge to Wall': 'Shown without the wall. Stand just in front of one and push your hips back to touch it.',
  'Wall Push-Ups (Fists)': 'Shown on flat palms. Do yours on your fists, wrists straight.',
  'Incline Push-Ups (Fists)': 'Shown on flat palms. Do yours on your fists, wrists straight.',
  'Push-Ups (Fists)': 'Shown on flat palms. Do yours on your fists, wrists straight.',
  'Chair Dips': 'Shown on a gym bench with straight legs. Use a solid chair, and bend your knees to make it easier.',
  'Tempo Air Squat': 'The speed is the point here: four seconds down, a short pause, then stand.',
  'Backpack Curl': 'Shown one arm at a time. Hold your pack in both hands.',
  'Single-Leg Dumbbell RDL': 'Shown with two dumbbells. Hold one, in the hand opposite the leg you stand on.',
}

/** The file name an exercise's clip is stored under (the upload command spells it the same way, held by the test). */
export const clipName = (exerciseName: string) => exerciseName.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '')

/** The clip for one of our own exercises, or null. A near-copy or a machine version never borrows its parent's: a wrong movement is worse than none. */
export function demoFor(exerciseName: string): ExerciseDemoClip | null {
  if (NO_CLIP.has(exerciseName) || !EXERCISE_DATABASE.some(e => e.name === exerciseName)) return null
  return { clip: clipName(exerciseName), note: CLIP_NOTES[exerciseName] }
}

async function openCache(): Promise<Cache | null> {
  try { return typeof caches === 'undefined' ? null : await caches.open(CACHE) } catch { return null }
}

const online = () => typeof navigator === 'undefined' || navigator.onLine !== false

async function signedIn(): Promise<boolean> {
  try { return !!(await supabase.auth.getSession()).data.session } catch { return false }
}

async function keep(cache: Cache, p: string, blob: Blob): Promise<void> {
  try {
    await cache.put(key(p), new Response(blob, { headers: { 'Content-Type': blob.type } }))
    const held = await cache.keys()
    for (const old of held.slice(0, Math.max(0, held.length - MOST_FILES_KEPT))) await cache.delete(old)
  } catch { /* the phone is full: it plays now and is asked for again next time */ }
}

/** One file, from the phone or else the server; null when neither can give it. Never throws. */
export async function demoFile(clip: string, file: DemoFile): Promise<Blob | null> {
  const p = path(clip, file)
  const cache = await openCache()
  try {
    const held = await cache?.match(key(p))
    if (held) return new Blob([await held.blob()], { type: TYPES[file] })
  } catch { /* unreadable: ask the server */ }
  if (notOnServer.has(p) || !online()) return null
  try {
    const { data, error } = await withinTime(supabase.storage.from(BUCKET).download(p), DOWNLOAD_LIMIT_MS)
    if (error || !data || data.size === 0) {
      // Only an ANSWER of "not here" is remembered. A lost signal is not an answer: the next look asks again. Nor is one
      // given while the sign-in was being renewed: storage tells a stranger "not here" about every file.
      const status = Number((error as { status?: number | string } | null)?.status)
      if ((status === 400 || status === 404) && await signedIn()) notOnServer.add(p)
      return null
    }
    const blob = new Blob([data], { type: TYPES[file] })
    if (cache) await keep(cache, p, blob)
    return blob
  } catch { return null }
}

/** A file that would not play is dropped, so a damaged copy is not shown for ever. */
export async function dropDemoFile(clip: string, file: DemoFile): Promise<void> {
  try { await (await openCache())?.delete(key(path(clip, file))) } catch { /* nothing held */ }
}

/** True on a phone asked to save data, or on a connection too slow to spend on something not asked for. */
function sparing(): boolean {
  const c = (navigator as Navigator & { connection?: { saveData?: boolean; effectiveType?: string } }).connection
  return !!c?.saveData || /2g$/.test(c?.effectiveType ?? '')
}

let run = 0
/**
 * Quietly put these exercises' clips on the phone, in the order given (today's first), a few at a time. What is held is
 * never fetched again; a newer call takes over from an older one.
 */
export async function keepDemos(exerciseNames: string[]): Promise<void> {
  const mine = ++run
  const cache = await openCache()
  if (!cache || !online() || sparing()) return
  const queue = [...new Set(exerciseNames.map(n => demoFor(n)?.clip).filter((c): c is string => !!c))]
  let missed = 0
  const worker = async () => {
    while (queue.length > 0 && mine === run && missed < GIVE_UP_AFTER && online()) {
      const clip = queue.shift()!
      for (const file of ['webp', 'mp4'] as const) {
        if (await cache.match(key(path(clip, file))).catch(() => undefined)) { missed = 0; continue }
        missed = (await demoFile(clip, file)) ? 0 : missed + 1
      }
    }
  }
  await Promise.all(Array.from({ length: AT_ONCE }, worker))
}
