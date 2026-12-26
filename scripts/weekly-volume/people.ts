// INVENTED people for the weekly-volume measure and gate, drawn from a number: nobody-worse's own draw, stepped by 37 over an
// index whose kit/level cycle is 36 (no shared factor), with fighters, health ticks and cardio-avoiders mixed in.
import { drawn } from '../nobody-worse/people'
const mul = (a: number) => () => { a |= 0; a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296 }
export function volumePerson(k: number): { id: string; profile: any } {
  const i = 5003 + 37 * k, p = drawn(i), r = mul(i * 104729 + 7)
  for (let j = 0; j < 4; j++) r()
  const profile: any = { ...p.profile, id: `vol-${k}` }
  const a = r(), b = r(), c = r()
  if (a < 0.12) profile.training_style = 'combat'
  if (b < 0.05) profile.health_conditions = ['high_blood_pressure']
  else if (b < 0.08 && profile.gender === 'female' && profile.age < 45) { profile.health_conditions = ['pregnancy']; profile.due_date = '2027-02-22' }
  if (c < 0.06) profile.conditioning_preference = 'avoid'
  return { id: `v${k}`, profile }
}
