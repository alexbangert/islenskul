import { describe, expect, it } from "vitest"
import { firstReview, INTERVALS, nextReview, unlocked } from "@/lib/review"

const now = new Date(2026, 11, 29, 15, 30).getTime()
const days = (due: number) =>
  Math.round((due - new Date(2026, 11, 29).getTime()) / 86_400_000)

describe("review schedule", () => {
  it("starts with one day", () => {
    expect(days(firstReview(now).due)).toBe(1)
  })
  it("climbs through all intervals and stays in the last box", () => {
    let s = firstReview(now)
    const seen = [days(s.due)]
    for (let i = 0; i < 5; i++) seen.push(days((s = nextReview(s, true, now)).due))
    expect(seen).toEqual([...INTERVALS, 35])
  })
  it("falls back to one day after a mistake", () => {
    const s = nextReview({ box: 3, due: now }, false, now)
    expect([s.box, days(s.due)]).toEqual([0, 1])
  })
})

describe("unlocked sentences", () => {
  const all = ["a1-02-b01", "a1-03-b01", "a1-07-b01"].map((id) => ({ id }))
  it("opens the topic's own lesson and completed later ones", () => {
    expect(unlocked(all, []).map((e) => e.id)).toEqual(["a1-02-b01"])
    expect(unlocked(all, ["a1-07"]).map((e) => e.id)).toEqual(["a1-02-b01", "a1-07-b01"])
  })
})

describe("easy formats", () => {
  it("lift to box 2 at most, but never lower an item", () => {
    const after = (box: number) => nextReview({ box, due: now }, true, now, true).box
    expect([0, 1, 2, 3, 4].map(after)).toEqual([1, 2, 2, 3, 4])
    expect(nextReview({ box: 3, due: now }, false, now, true).box).toBe(0)
  })
})
