import { BodyStage } from '@/components/BodyStage'

// TWO PEOPLE, before the app knows who it is talking to (2 Jan 2027, his "now do profile and setup"): the welcome screen and
// the wait while a plan is built. Every lift here is one the plans hold. Decoration, like every figure: nothing is said by it.
export const PAIR_FRONT = ['Barbell Bench Press', 'Overhead Press', 'Barbell Squats'].map(name => ({ name, sets: 3 }))
export const PAIR_BACK = ['Pull-Ups', 'Romanian Deadlifts', 'Hip Thrust'].map(name => ({ name, sets: 3 }))

export function BodyPair({ building = false }: { building?: boolean }) {
  return (
    <div aria-hidden className="body-pair" data-building={building || undefined}>
      <BodyStage place="pair" side="back" sex="female" exercises={PAIR_BACK} />
      <BodyStage place="pair" side="front" sex="male" exercises={PAIR_FRONT} />
    </div>
  )
}
