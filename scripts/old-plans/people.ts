import { NAMED, daysOf, type Invented } from '../nobody-worse/people'
const like = (id: string, o: any): Invented => { const p = NAMED.find(x => x.id === 'light45-gym')!.profile; return { id, profile: { ...p, id: `old-${id}`, ...o } } }
/** Women new to training at 40 to 47 kg, whose app estimate for a squat is under the empty bar. */
export const OLD_PEOPLE: Invented[] = [
  like('f40-home', { weight_kg: 40, equipment_access: 'home_gym' }), like('f43-home4', { weight_kg: 43, equipment_access: 'home_gym', training_days: daysOf(4) }),
  like('f45-gym', { weight_kg: 45 }), like('f46-gym4', { weight_kg: 46, training_days: daysOf(4) }), like('f47-gym', { weight_kg: 47 }),
]
