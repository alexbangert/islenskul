/** Leitner boxes: days until an exercise comes back. */
export const INTERVALS = [1, 3, 7, 16, 35] as const
/** Recognition alone does not lift an item beyond this box. */
export const EASY_LIMIT = 2
const DAY = 24 * 60 * 60 * 1000

export interface ReviewState {
  box: number
  due: number
}

/** Due dates fall on the start of a local day, so reviews do not trickle in hourly. */
export function dueIn(days: number, now: number): number {
  const d = new Date(now + days * DAY)
  d.setHours(0, 0, 0, 0)
  return d.getTime()
}

/** First contact always lands in box 0, whether or not the answer was right. */
export function firstReview(now: number): ReviewState {
  return { box: 0, due: dueIn(INTERVALS[0], now) }
}

export function nextReview(
  state: ReviewState,
  correct: boolean,
  now: number,
  /** Answered by recognition only (choice or card). */
  easy = false
): ReviewState {
  const top = easy ? Math.max(state.box, EASY_LIMIT) : INTERVALS.length - 1
  const box = correct ? Math.min(state.box + 1, top) : 0
  return { box, due: dueIn(INTERVALS[box], now) }
}

/**
 * Exercises whose vocabulary is known. Ids start with the lesson they need;
 * the earliest lesson of a topic is the one that teaches it, so it is always open.
 */
export function unlocked<T extends { id: string }>(exercises: T[], completed: string[]): T[] {
  const lessonOf = (e: T) => e.id.slice(0, 5)
  const first = exercises.map(lessonOf).sort()[0]
  return exercises.filter((e) => lessonOf(e) === first || completed.includes(lessonOf(e)))
}
