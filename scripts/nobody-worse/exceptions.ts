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
  { who: ['d242', 'heavy130-minimalist'], why: 'a beginner or a heavy novice: the dumbbell lunge waits a block or two, and his kit has no weighted step-up or split squat to take its place; the squats keep their weight and the sets of squat and lunge are the same',
    figures: ['loaded_legs', 'b2_legs'] },
  { who: ['d99'], why: 'a sore shoulder: a floor press with a shoulder on the injuries list goes up from his log, never on the calendar (it was two such lifts before, one now)',
    figures: ['stuck'] },
  { who: ['d346', 'd77'], why: 'a joint on the injuries list is loaded by this lift, so its weight stops at the app\'s estimate until the log says more',
    figures: ['end_overhead', 'end_legs', 'b2_hinge'] },
  // 28 Dec 2026, items 7 and 8 of the paired mark (the lead's rules).
  { who: ['d161', 'd242'], why: 'a full-body week of two or three days: one lunge gave its three sets to the hamstrings, which had three; two quad exercises stay',
    figures: ['m_quads', 'p_legs', 'd_legs', 'loaded_legs'] },
  { who: ['d77'], why: 'sore ankles, and the lift that took a slot is priced as itself, never from what stood there before', figures: ['end_legs'] },
  // 28 Dec 2026 (the paired mark, the lead's rule): a loaded compound is priced with three to four reps left with high blood pressure.
  { who: ['bp-advanced'], why: 'high blood pressure: the overhead press leaves three to four reps where it left two to three, so it ends lighter; his log moves it',
    figures: ['end_overhead'] },
  { who: ['heart-beginner-full_gym', 'bp-advanced'], why: 'a health condition: no block of heavy low-rep sets, effort 8 at most, a new lift climbs from its testing week and never starts at the estimate, and the weight goes up by what one easy step allows',
    figures: ['b2_overhead', 'b2_pulldown', 'end_legs', 'end_pulldown', 'end_hinge'] },
  // 28 Dec 2026, the second review (the lead's rule, guessed-climb.ts): with nothing logged.
  { who: ['heart-beginner-full_gym', 'heart-intermediate-minimalist', 'bp-advanced', 'preg-nodate'], why: 'a health condition or a pregnancy ticked: a weight nobody has lifted yet goes up one smallest step a block, so the printed one ends lighter; the first sets logged move it',
    figures: ['b2_hinge', 'b2_legs', 'end_hinge', 'end_legs', 'b2_pulldown', 'end_pulldown'] },
  // 26 Dec 2026, the coaches' re-mark (test:remark-safety).
  { who: ['d23', 'd185', 'd347', 'd47', 'd53', 'heavy130-knee-gym'], why: 'the heaviest leg number was a hack or belt squat priced as a leg press (115 kg where the squat is about 60): it now opens near the squat, and the sets and the leg press itself are the same',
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
  { who: ['d77'], why: 'what fell is shrugs, which the old count read as back work: her rows and pulldowns are as they were',
    figures: ['m_back'] },
  { who: ['d129'], why: 'pulling was over its ceiling and came under it, and pushing followed so the two stay level: chest still gets 12 to 13 sets',
    figures: ['p_push'] },
  { who: ['d216'], why: 'trunk work was 26 sets a week and is 16: a chair dip and the shoulder and triceps halves inside planks and crawls went with it, and her push-ups are as they were',
    figures: ['h_shoulders', 'h_triceps', 'sets'] },
  { who: ['d1121'], why: 'chest was over its aim: one lot of knee push-ups gave its sets to shoulders, back and arms, and chest is still over its aim',
    figures: ['m_chest', 'p_push'] },
  { who: ['seven-cardio2-man'], why: 'his back was over its ceiling at 29 sets: it came down to 20 and pressing came down beside it, chest still at 12 or more',
    figures: ['loaded_push'] },
  { who: ['bar-m66'], why: 'what fell is the half share of shoulder the old count gave shrugs: his overhead press is as it was',
    figures: ['h_shoulders'] },
  { who: ['d263'], why: 'sore knees and shoulders, two full-body days: Tuesday opens with a hinge that is an accessory and changes at each block (a Smith deadlift, then good mornings), so the first weight of the day dips; the day\'s main lift, the barbell floor press, is the same in all four blocks and climbs',
    figures: ['fell'] },
  { who: ['d45'], why: 'a leg curl left her back day (spare time is no leg work on a day named for the upper body): the one leg day trains the hamstrings itself, what the glutes lost is the half shares, still at 10 to 11 sets over an aim of six; and work that fills time stops at twenty leg and hip sets on that day (it had 25), so her hinging is six sets a week over a floor of four',
    figures: ['h_glutes', 'p_hinge'] },
  { who: ['heavy140-bb5'], why: 'a leg curl left the Shoulders and Abs day, where the hamstrings no longer needed it: no kit, a beginner at 140 kg, and nothing of the upper body with room for its sets, so the time is optional mobility; every big muscle is over its floor',
    figures: ['sets'] },
]

/**
 * WHAT EACH OF THEM WAS ACCEPTED AT (27 Dec 2026, the lead's ruling): the figure the day the line was agreed, by person and figure. A line
 * excuses the fall that was read, not a further one: past its value test:nobody-worse fails again and it is read afresh.
 */
export const ACCEPTED: Record<string, number> = {
  'd161|m_quads': 7.5, 'd161|p_legs': 7.5, 'd161|d_legs': 1.3, 'd242|loaded_legs': 3.6, 'd77|end_legs': 38.3,
  'd23|end_legs': 78.6, 'd23|b2_legs': 71.8,
  'd45|h_glutes': 10.4, 'd45|p_hinge': 6,
  'd68|h_shoulders': 10.5,
  'd77|m_back': 8,
  'd99|stuck': 1,
  'd103|days': 5,
  'd129|p_push': 13.3,
  'd142|m_quads': 7.3,
  'd185|end_legs': 29, 'd185|b2_legs': 23.7,
  'd216|h_shoulders': 7, 'd216|h_triceps': 6, 'd216|sets': 64.3,
  'd233|end_legs': 161.9, 'd233|b2_legs': 149.7,
  'd252|thinnest': 7,
  'd276|idle': 24,
  'd319|h_shoulders': 10.5, 'd319|h_triceps': 8.8, 'd319|h_glutes': 12.7,
  'd346|end_overhead': 52.4,
  'd347|b2_legs': 135.8,
  'd47|end_legs': 48.9, 'd47|b2_legs': 42,
  'd53|end_legs': 62.5, 'd53|b2_legs': 62.1,
  'd143|end_legs': 43.9, 'd143|b2_legs': 35.8,
  'd263|fell': 1,
  'd55|sets': 95.4, 'd55|days': 6,
  'd218|m_chest': 7.9, 'd218|h_shoulders': 10, 'd218|h_biceps': 5, 'd218|p_push': 7.9, 'd218|sets': 74.8, 'd218|days': 5,
  'd301|sets': 48.8, 'd301|days': 4, 'd301|d_push': 1,
  'd315|days': 6, 'd315|d_overhead': 1,
  'd1121|m_chest': 6.4, 'd1121|p_push': 6.4,
  'light52-cond|m_back': 6.8,
  'heavy130-minimalist|b2_legs': 20.1,
  'heavy130-knee-gym|end_legs': 79.4, 'heavy130-knee-gym|b2_legs': 70.3,
  'heavy140-bb5|sets': 57.2,
  'heart-beginner-full_gym|b2_overhead': 17.9, 'heart-beginner-full_gym|end_legs': 53.4, 'heart-beginner-full_gym|end_hinge': 55.3, 'heart-beginner-full_gym|b2_hinge': 48.8, 'heart-beginner-full_gym|b2_legs': 51.2,
  'heart-intermediate-minimalist|b2_hinge': 51.6, 'preg-nodate|b2_hinge': 52,
  'bp-advanced|end_overhead': 54, 'bp-advanced|end_pulldown': 73.7, 'bp-advanced|b2_pulldown': 68.3, 'bp-advanced|end_legs': 100.4, 'bp-advanced|b2_legs': 97.3,
  'preg-30wk|sets': 48,
  'r145|end_overhead': 46.9, 'r145|b2_overhead': 40.1,
  'r258|cardio': 70, 'r258|days': 4, 'r258|d_overhead': 1.1,
  'seven-cardio2-man|m_chest': 12.1, 'seven-cardio2-man|h_biceps': 10.3, 'seven-cardio2-man|p_push': 12.6, 'seven-cardio2-man|loaded_push': 11.6, 'seven-cardio2-man|days': 4, 'seven-cardio2-man|d_overhead': 1,
  'six-cardio2|d_pulldown': 1,
  'bar-m66|h_shoulders': 5.2,
}
const MORE_IS_WORSE = ['idle', 'fell', 'stuck', 'over', 'held']
/** Is this figure no worse than the one that was accepted? Nothing recorded: no. */
export const withinAccepted = (who: string, f: { figure: string; was: number; now: number }, accepted: Record<string, number> = ACCEPTED): boolean => {
  const at = accepted[`${who}|${f.figure}`]
  return at != null && (MORE_IS_WORSE.includes(f.figure) ? f.now <= at + 0.05 : f.now >= at - 0.05)
}
