// A YouTube search for an exercise's form: what the How to tab's link and the chat's video button both open (his
// 17 Nov 2026 "YouTube search" ruling). Its own file, so the How to tab, on the first download, does not carry the
// chat's video matcher (exercise-video.ts) with it.
export function formVideoUrl(exercise: string): string {
  return `https://www.youtube.com/results?search_query=${encodeURIComponent(`${exercise} exercise form tutorial`)}`
}
