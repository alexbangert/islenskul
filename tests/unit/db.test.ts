import "fake-indexeddb/auto"
import { beforeEach, describe, expect, it } from "vitest"
import type { Word } from "@/lib/content/schema"
import { db, enrolWords, exportData, importData, recordAttempt, saveProgress } from "@/lib/db"

const word = (is: string, lesson = "a1-01", de = `de ${is}`): Word => ({ id: `${is}.adv`, is, pos: "adv", de, lesson, binId: null })
const WORDS = [..."abcdef"].map((w) => word(w))

beforeEach(async () => {
  await Promise.all(db.tables.map((table) => table.clear()))
})

describe("enrolling words", () => {
  it("only takes completed lessons and spreads the words over three days", async () => {
    await enrolWords(WORDS)
    expect(await db.reviews.count()).toBe(0)
    await saveProgress("a1-01", { completedAt: 1 })
    await enrolWords([...WORDS, word("x", "a1-02"), word("Anna", "a1-01", "Anna")])
    const rows = await db.reviews.toArray()
    expect(rows).toHaveLength(6)
    const perDay = Map.groupBy(rows, (r) => r.due)
    expect([...perDay.values()].map((d) => d.length)).toEqual([2, 2, 2])
  })
  it("keeps what is already scheduled", async () => {
    await saveProgress("a1-01", { completedAt: 1 })
    await db.reviews.put({ id: "a.adv", lessonId: "a1-01", box: 4, due: 5 })
    await enrolWords(WORDS)
    await enrolWords(WORDS)
    expect(await db.reviews.get("a.adv")).toMatchObject({ box: 4, due: 5 })
    expect(await db.reviews.count()).toBe(6)
  })
})

describe("attempts", () => {
  it("recognition stops at the middle box, typing goes on", async () => {
    const outcome = { exerciseId: "a.adv", lessonId: "a1-01", type: "word", format: "choose", verdict: "correct", tags: [] } as const
    for (let i = 0; i < 6; i++) await recordAttempt({ ...outcome, tags: [] }, "review", true)
    expect((await db.reviews.get("a.adv"))?.box).toBe(2)
    await recordAttempt({ ...outcome, format: "type", tags: [] }, "review", false)
    expect((await db.reviews.get("a.adv"))?.box).toBe(3)
  })
  it("restores a backup from before formats existed", async () => {
    const old = {
      format: "islenska-backup-1",
      attempts: [{ id: 1, exerciseId: "a1-01-e02", lessonId: "a1-01", type: "translate", verdict: "correct", tags: [], at: 1 }],
      reviews: [{ id: "a1-01-e02", lessonId: "a1-01", box: 1, due: 1 }],
      lessonProgress: [], reports: [], settings: [{ id: "settings", gender: "f", slow: true }],
    }
    await importData(JSON.stringify(old))
    expect(JSON.parse(await exportData())).toEqual(old)
  })
})
