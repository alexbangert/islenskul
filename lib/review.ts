import type { Skill } from "./content/schema"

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
 * Whether a skill comes back for review. The nominative of a noun is the word
 * itself, which is reviewed anyway. To be reconsidered once adjectives join in.
 */
export const isReviewed = (skill: Skill) => skill !== "NFET"
