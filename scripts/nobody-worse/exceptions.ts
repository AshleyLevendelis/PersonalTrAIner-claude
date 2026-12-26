/**
 * WHO READS LOWER THAN BEFORE THE WAVE, AND WHY A COACH WOULD STILL SIGN IT (25 Dec 2026). One reason a line, by name and by
 * figure: a second figure falling for the same person is not covered. test:nobody-worse fails on a line nobody needs.
 */
export const EXCEPTIONS: { who: string[]; figures: string[]; why: string }[] = [
  { who: ['d55', 'd103', 'd218', 'd301', 'd315', 'seven-cardio2-man'], why: 'asked to train all seven days and now has one day of rest; what fell is that day\'s work',
    figures: ['days', 'sets', 'm_chest', 'm_back', 'h_shoulders', 'h_triceps', 'h_biceps', 'p_push', 'p_overhead', 'p_row', 'p_pulldown', 'd_overhead', 'd_push', 'loaded_overhead', 'loaded_row', 'loaded_pulldown', 'cardio'] },
  { who: ['r258'], why: 'the same, for an advanced lifter with two of her days cardio: four lifting days for five, squats and hinges still on two of them each (before the fix the hinge fell to 3.8 sets on one day)',
    figures: ['days', 'sets', 'm_back', 'm_hams', 'h_shoulders', 'h_biceps', 'h_glutes', 'p_overhead', 'p_pulldown', 'p_hinge', 'd_overhead', 'loaded_overhead', 'cardio'] },
  { who: ['six-cardio2'], why: 'six days with two of them cardio: a full-body day took the second pulling day\'s place, so squats and hinges come twice a week instead of once and pulling is a fifth less',
    figures: ['m_back', 'h_biceps', 'd_pulldown'] },
  { who: ['d250'], why: 'low recovery trains about three quarters of the same person\'s high-recovery week, and that week now has a rest day in it, so his gives up one more small move: Sunday\'s lateral raises. He trains the same days for the same sets',
    figures: ['h_shoulders'] },
  { who: ['d13', 'd217', 'd115'], why: 'sore wrists or shoulders and a week with no chest work at all before; it now has 6 to 8 sets of it, in the same time, and the overhead, arm and squat work that was over its floor gave the room',
    figures: ['h_biceps', 'p_overhead', 'd_overhead', 'm_quads', 'p_legs'] },
  { who: ['r53'], why: 'sore wrists and no chest work before: six or seven sets of it now, inside the same 18-set day, and it cost one set of hinging and one of squatting, never more',
    figures: ['p_hinge'] },
  { who: ['d216', 'r178'], why: '120 and 105 kg: the shoulder work inside floor push-ups, full pike push-ups and shoulder taps she cannot do yet is gone; direct pressing sets are the same',
    figures: ['h_shoulders'] },
  { who: ['d216', 'heavy125-bb5', 'heavy140-bb5', 'd252'], why: '120 to 140 kg with no kit: chair dips are held back like the floor push-up, and nothing else there is a triceps move, so the triceps are trained by an extra push-up he can do',
    figures: ['h_triceps', 'thinnest'] },
  { who: ['d110', 'd135', 'd172', 'd242', 'd279', 'd314', 'd334', 'd350', 'heavy105-minimalist', 'heavy130-minimalist', 'mini3'], why: 'a beginner or a heavy novice: the dumbbell lunge waits a block or two, and his kit has no weighted step-up or split squat to take its place; the squats keep their weight and the sets of squat and lunge are the same',
    figures: ['loaded_legs', 'b2_legs'] },
  { who: ['d99'], why: 'a sore shoulder: a floor press with a shoulder on the injuries list goes up from his log, never on the calendar (it was two such lifts before, one now)',
    figures: ['stuck'] },
  { who: ['d346', 'd77', 'd292'], why: 'a joint on the injuries list is loaded by this lift, so its weight stops at the app\'s estimate until the log says more',
    figures: ['end_overhead', 'end_legs', 'b2_hinge'] },
  { who: ['light40-home', 'light45-home'], why: '40 to 45 kg: an empty bar on her back is over the app\'s estimate in every block, so she keeps the held squat, which now climbs a real step a block (6, 8, 10, 12 kg)',
    figures: ['end_legs'] },
  { who: ['heart-beginner-full_gym', 'bp-advanced'], why: 'a health condition: no block of heavy low-rep sets, effort 8 at most, a new lift climbs from its testing week and never starts at the estimate, and the weight goes up by what one easy step allows',
    figures: ['b2_overhead', 'b2_pulldown', 'end_legs', 'end_pulldown', 'end_hinge'] },
  { who: ['diabetes-cond'], why: 'diabetes on its own is treated like the other conditions, on purpose: the same reps, and a smaller step up each week (62.5 kg for 75 on the deadlift in week 13). A cost, and the careful side; his log moves it faster',
    figures: ['end_legs', 'end_hinge'] },
]
