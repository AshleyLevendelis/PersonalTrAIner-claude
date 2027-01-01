// THE MOST TELLING OF THE REVIEW'S PEOPLE: each one found something the three written months could not.
import type { P } from './world'

const MWF = ['Monday', 'Wednesday', 'Friday']
// `key` also seeds the plan and the reps, so changing one makes another person.
export const PEOPLE = {
  moved: { key: 'moved', title: '6am for three weeks, then tells Profile evenings and trains at half six', profile: {}, days: MWF, weeks: 6, hour: '06:00', timeAnswer: 'morning', answer: 0.9, change: { from: '2027-01-25', hour: '18:30', answer: 'evening' } },
  drifted: { key: 'drifted', title: '6am for three weeks, then half six, and says nothing', profile: {}, days: MWF, weeks: 6, hour: '06:00', timeAnswer: 'morning', answer: 0.9, change: { from: '2027-01-25', hour: '18:30' } },
  paused: { key: 'paused', title: 'pauses the plan for a fortnight', profile: {}, days: MWF, weeks: 7, hour: '18:00', pause: ['2027-02-01', '2027-02-15'], answer: 0.9 },
  heavy: { key: 'weak', title: 'a lifter the app takes for stronger than he is, who says so', profile: {}, days: ['Monday', 'Tuesday', 'Thursday', 'Friday'], weeks: 8, hour: '18:00', strong: 0.7, effortP: 0.9 },
  mover: { key: 'mover', title: 'moves, deletes and does workouts of his own', profile: {}, days: MWF, weeks: 6, hour: '17:00', moveP: 0.3, own: 0.3, delP: 0.08, shortP: 0.15, answer: 0.8 },
  pregnant: { key: 'pregnant', title: 'pregnant, and short of the card more often than not', profile: { gender: 'female', age: 31, weight_kg: 72, health_conditions: ['pregnancy'], due_date: '2027-04-12' } as never, days: ['Tuesday', 'Thursday', 'Saturday'], weeks: 5, hour: '09:30', strong: 0.7, shortP: 0.4, answer: 0.9 },
  walker: { key: 'walker', title: 'the walking plan, some days not done', profile: { start_preference: 'move_more', training_experience: 'beginner', age: 58, activity_level: 'sedentary', fitness_goal: 'fat_loss' } as never, days: ['Monday', 'Wednesday', 'Friday', 'Sunday'], weeks: 6, hour: '10:00', miss: 0.25, answer: 0.9 },
  quiet: { key: 'quiet', title: 'no notifications, opens the app only to train', profile: {}, days: MWF, weeks: 5, hour: '18:00', phone: false, answer: 0.8 },
  late: { key: 'late', title: 'trains at quarter to eleven at night', profile: {}, days: MWF, weeks: 4, hour: '22:45', jitter: 5, answer: 0.9 },
  runner: { key: 'runner', title: 'one lifting day and a 10k goal', profile: { running_goal: '10k', training_experience: 'novice', fitness_goal: 'fat_loss' } as never, days: ['Monday', 'Wednesday', 'Saturday'], weeks: 8, hour: '07:00', timeAnswer: 'morning', answer: 0.9 },
  sunday: { key: 'sunday', title: 'trains Tuesday, Thursday and Sunday, so the lighter week ends the day before the new block', profile: {}, days: ['Tuesday', 'Thursday', 'Sunday'], weeks: 9, hour: '18:00', answer: 0.9 },
  sydney: { key: 'sydney', title: 'trains at 5am in Sydney, the day before by UTC', profile: {}, days: ['Monday', 'Tuesday', 'Thursday', 'Friday'], weeks: 7, hour: '05:00', timeAnswer: 'morning', zone: 'Australia/Sydney', phone: false, answer: 0.8 },
  // (Fourteen weeks since 28 Dec 2026: one stream of dice throws his reps and his missed days, so a plan with a set more on two days moved which days he missed, and ten weeks held four sessions.)
  onOff: { key: 'onOff', title: 'trains one planned day in three', profile: { health_conditions: ['high_blood_pressure'] } as never, days: ['Monday', 'Thursday'], weeks: 14, hour: '18:00', miss: 0.6, answer: 0.9 },
  stopped: { key: 'stopped', title: 'stops in week 6 of 16, and still opens the app', profile: {}, days: ['Monday', 'Thursday'], weeks: 18, hour: '18:00', stop: '2027-02-15', opens: ['12:30'], answer: 0.8 },
  bad: { key: 'badShoulder', title: 'a shoulder on the list, and last sets that fall short', profile: { injuries: ['shoulder'] } as never, days: ['Monday', 'Tuesday', 'Thursday', 'Saturday'], weeks: 7, hour: '18:00', shortP: 0.5, answer: 0.8 },
} satisfies Record<string, P>
