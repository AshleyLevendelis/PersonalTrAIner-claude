import { useEffect, useRef, useState } from 'react'
import { Play } from 'lucide-react'

// ---------------------------------------------------------------------------
// THE MOVEMENT, MOVING: a silent loop at the top of How to (his decision 1-2 Jan 2027). The still first, then the clip
// over it in the same box, so nothing below jumps. A tap pauses and plays. Someone who asked their phone for less motion
// gets the still and a play button.
//
// NOTHING IS DRAWN WHERE THERE IS NO CLIP: an exercise without one, no signal and not held, not uploaded yet. No
// message either: the YouTube button under it is always there.
// ---------------------------------------------------------------------------

interface Shown { clip: string; note: string | null; still: string | null; video: string | null; waiting: boolean }

const wantsLessMotion = () => typeof window !== 'undefined' && !!window.matchMedia?.('(prefers-reduced-motion: reduce)').matches

export function ExerciseDemo({ exerciseName }: { exerciseName: string }) {
  const [shown, setShown] = useState<Shown | null>(null)
  const [playing, setPlaying] = useState(false)
  const video = useRef<HTMLVideoElement>(null)

  useEffect(() => {
    let gone = false
    const urls: string[] = []
    const urlOf = (blob: Blob | null) => {
      if (!blob || gone) return null
      const url = URL.createObjectURL(blob)
      urls.push(url)
      return url
    }
    setShown(null)
    setPlaying(false)
    void (async () => {
      const demos = await import('@/lib/exercise-demos')
      const demo = demos.demoFor(exerciseName)
      if (!demo || gone) return
      // The box is held open while there is a signal to fill it; with none, only what the phone holds is drawn.
      if (navigator.onLine !== false) setShown({ clip: demo.clip, note: demo.note ?? null, still: null, video: null, waiting: true })
      const still = demos.demoFile(demo.clip, 'webp').then(b => {
        const url = urlOf(b)
        if (url) setShown(s => ({ clip: demo.clip, note: demo.note ?? null, video: s?.video ?? null, waiting: s?.waiting ?? true, still: url }))
      })
      const clip = demos.demoFile(demo.clip, 'mp4').then(b => {
        const url = urlOf(b)
        if (url) setShown(s => ({ clip: demo.clip, note: demo.note ?? null, still: s?.still ?? null, waiting: s?.waiting ?? true, video: url }))
      })
      await Promise.all([still, clip])
      if (!gone) setShown(s => s && { ...s, waiting: false })
    })().catch(() => { if (!gone) setShown(null) })
    return () => { gone = true; for (const u of urls) URL.revokeObjectURL(u) }
  }, [exerciseName])

  const src = shown?.video ?? null
  useEffect(() => {
    const v = video.current
    if (!v || !src) return
    // React sets `muted` as a property only after the element exists, and a phone refuses to start a clip with sound.
    v.muted = true
    if (!wantsLessMotion()) v.play().catch(() => { /* the phone said no (low power): the play button stays */ })
  }, [src])

  if (!shown || (!shown.waiting && !shown.still && !shown.video)) return null

  /** A file that will not draw is taken away, and off the phone. */
  const drop = (file: 'still' | 'video') => {
    setShown(s => s && { ...s, [file]: null })
    void import('@/lib/exercise-demos').then(m => m.dropDemoFile(shown.clip, file === 'still' ? 'webp' : 'mp4')).catch(() => {})
  }
  const toggle = () => {
    const v = video.current
    if (!v) return
    if (v.paused) v.play().catch(() => {}); else v.pause()
  }

  return (
    <figure className="mb-4" data-testid="exercise-demo">
      <div
        className="relative overflow-hidden rounded-xl"
        style={{ aspectRatio: '640 / 354', background: 'var(--surface-raised)', border: '1px solid var(--hairline)' }}
      >
        {shown.still && (
          <img src={shown.still} alt={`${exerciseName}, shown by a figure`} onError={() => drop('still')} className="absolute inset-0 size-full object-cover" />
        )}
        {src && (
          <>
            <video
              ref={video}
              src={src}
              muted
              loop
              playsInline
              disablePictureInPicture
              preload="auto"
              aria-hidden
              onPlay={() => setPlaying(true)}
              onPause={() => setPlaying(false)}
              onError={() => drop('video')}
              className="absolute inset-0 size-full object-cover"
            />
            <button
              type="button"
              onClick={toggle}
              aria-label={playing ? `Pause the ${exerciseName} clip` : `Play the ${exerciseName} clip`}
              data-testid="exercise-demo-toggle"
              className="absolute inset-0 flex size-full items-center justify-center"
            >
              {!playing && (
                <span className="flex size-12 items-center justify-center rounded-full bg-primary text-primary-foreground shadow-lg">
                  <Play className="size-5 translate-x-px" fill="currentColor" aria-hidden />
                </span>
              )}
            </button>
          </>
        )}
      </div>
      {shown.note && <figcaption className="mt-1.5 text-[0.75rem] leading-[1.45] text-muted-foreground">{shown.note}</figcaption>}
    </figure>
  )
}
