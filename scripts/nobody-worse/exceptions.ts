/**
 * WHO READS LOWER THAN BEFORE THE WAVE, AND WHY A COACH WOULD STILL SIGN IT (25 Dec 2026). One reason a line, by name and by
 * figure: a second figure falling for the same person is not covered. test:nobody-worse fails on a line nobody needs.
 */
export const EXCEPTIONS: { who: string[]; figures: string[]; why: string }[] = [
  { who: ['d55', 'd103', 'd218', 'd301', 'd315', 'd250'], why: 'asked to train all seven days and now has one day of rest; what fell is that day\'s work',
    figures: ['days', 'sets', 'm_chest', 'm_back', 'h_shoulders', 'h_triceps', 'h_biceps', 'p_push', 'p_overhead', 'p_row', 'p_pulldown', 'd_overhead', 'd_push'] },
  { who: ['d13', 'd217', 'd241', 'd115'], why: 'sore wrists or shoulders and a week with no chest work at all before; it now has 6 to 8 sets of it, in the same time, and the overhead, arm and squat work that was over its floor gave the room',
    figures: ['h_biceps', 'p_overhead', 'd_overhead', 'm_quads', 'p_legs'] },
  { who: ['d216'], why: '120 kg with no kit: her pike push-up is the raised-hands one, so the shoulder work inside floor push-ups she could not do is gone; direct pressing sets are the same',
    figures: ['h_shoulders'] },
  { who: ['d99'], why: 'a sore shoulder: a floor press with a shoulder on the injuries list goes up from his log, never on the calendar (it was two such lifts before, one now)',
    figures: ['stuck'] },
  { who: ['d346', 'd77'], why: 'a joint on the injuries list is loaded by this lift, so its weight stops at the app\'s estimate until the log says more',
    figures: ['end_overhead', 'end_legs'] },
  { who: ['light40-home', 'light45-home'], why: '40 to 45 kg: an empty bar on her back is over the app\'s estimate in every block, so she keeps the held squat, which now climbs a real step a block (6, 8, 10, 12 kg)',
    figures: ['end_legs'] },
  { who: ['heart-beginner-full_gym', 'bp-advanced', 'diabetes-cond'], why: 'a health condition: no block of heavy low-rep sets, effort 8 at most, and the weight goes up by what one easy step allows',
    figures: ['end_legs', 'end_pulldown', 'end_hinge'] },
]
