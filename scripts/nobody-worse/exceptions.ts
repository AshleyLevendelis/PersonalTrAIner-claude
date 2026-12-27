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
  { who: ['d252'], why: '120 to 140 kg with no kit: chair dips are held back like the floor push-up, and nothing else there is a triceps move, so the triceps are trained by an extra push-up he can do',
    figures: ['h_triceps', 'thinnest'] },
  { who: ['d110', 'd172', 'd242', 'd279', 'd350', 'heavy130-minimalist'], why: 'a beginner or a heavy novice: the dumbbell lunge waits a block or two, and his kit has no weighted step-up or split squat to take its place; the squats keep their weight and the sets of squat and lunge are the same',
    figures: ['loaded_legs', 'b2_legs'] },
  { who: ['d99'], why: 'a sore shoulder: a floor press with a shoulder on the injuries list goes up from his log, never on the calendar (it was two such lifts before, one now)',
    figures: ['stuck'] },
  { who: ['d346', 'd77'], why: 'a joint on the injuries list is loaded by this lift, so its weight stops at the app\'s estimate until the log says more',
    figures: ['end_overhead', 'end_legs', 'b2_hinge'] },
  { who: ['heart-beginner-full_gym', 'bp-advanced'], why: 'a health condition: no block of heavy low-rep sets, effort 8 at most, a new lift climbs from its testing week and never starts at the estimate, and the weight goes up by what one easy step allows',
    figures: ['b2_overhead', 'b2_pulldown', 'end_legs', 'end_pulldown', 'end_hinge'] },
  { who: ['diabetes-cond'], why: 'diabetes on its own is treated like the other conditions, on purpose: the same reps, and a smaller step up each week (62.5 kg for 75 on the deadlift in week 13). A cost, and the careful side; his log moves it faster',
    figures: ['end_legs', 'end_hinge'] },
  // 26 Dec 2026, the coaches' re-mark (test:remark-safety).
  { who: ['d23', 'd101', 'd185', 'd347', 'd47', 'd53', 'heavy130-knee-gym'], why: 'the heaviest leg number was a hack or belt squat priced as a leg press (115 kg where the squat is about 60): it now opens near the squat, and the sets and the leg press itself are the same',
    figures: ['end_legs', 'b2_legs'] },
  { who: ['d233', 'd143'], why: 'a sore back: the leg press opened at two and a half times the squat (260 kg); it now opens at 1.3 times and climbs from there',
    figures: ['end_legs', 'b2_legs'] },
  { who: ['d68'], why: 'a sore back: what fell is the half share of shoulder a loaded woodchop is counted for; the slot holds a brace for the same sets, and pressing and raises are the same',
    figures: ['h_shoulders'] },
  { who: ['preg-30wk'], why: 'over 28 weeks pregnant from the first week: a new block no longer adds sets, and its new version of a row or pulldown holds the weight she was on instead of opening heavier',
    figures: ['h_biceps', 'p_hinge', 'sets', 'end_row', 'b2_row', 'b2_pulldown'] },
  // 27 Dec 2026, each muscle's week (docs/plans/weekly-volume-owner.md), each traced and accepted by the lead.
  { who: ['light52-cond'], why: 'what fell is shrugs, which the old count read as back work: her rows and pulldowns are as they were',
    figures: ['m_back'] },
  { who: ['d142'], why: 'quads were at nine sets and the hamstrings short: a set and a half moved across, quads still over their aim',
    figures: ['m_quads'] },
  { who: ['d319'], why: 'her quads were far over the ceiling: the glute, shoulder and arm sets that fell are the halves that came with those sets',
    figures: ['h_shoulders', 'h_triceps', 'h_glutes'] },
  { who: ['r145'], why: 'the overhead press is a new lift that climbs from its testing price where the old one opened at the estimate',
    figures: ['end_overhead', 'b2_overhead'] },
  { who: ['d276'], why: 'no kit, sore elbows and a cap of eighteen sets on a beginner: twenty-four short days beside mobility became six, and no set is free to fill those',
    figures: ['idle'] },
]
